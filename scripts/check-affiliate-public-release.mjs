import { pathToFileURL } from "node:url";

const official = "https://vonixhair.com";
const aliases = [
  "https://vonix-haircare-showcase.lovable.app",
  "https://vonixhaircosmeticos.com.br",
  "https://www.vonixhair.com",
  "https://www.vonixhaircosmeticos.com.br",
];
const worker = "/api/internal/affiliate-mail-worker";
const landing = "/seja-afiliada";
const privatePages = [
  "/consultar-candidatura",
  "/acompanhar-inscricao",
  "/acesso-equipe-afiliadas",
  "/admin/afiliadas",
];
const routes = [landing, ...privatePages, worker];
const entryPattern = /^index-[A-Za-z0-9_-]+\.js$/;
const directives = (value) => (value ?? "").split(",").map((x) => x.trim().toLowerCase());
const header = (response, name) => response.headers.get(name);
const isRedirect = (status) => [301, 302, 307, 308].includes(status);

const remediation = {
  edge_referrer_policy_mismatch:
    "Verificar a política de referenciador da hospedagem e comparar com a resposta do servidor compilado.",
  private_cache_missing:
    "Corrigir a política de cache privado no servidor e na hospedagem; nunca permitir cache compartilhado.",
  noindex_missing: "Restaurar o cabeçalho de não indexação nas rotas protegidas.",
  robots_privacy_incomplete: "Revisar as diretivas de robôs e remover diretivas contraditórias.",
  alias_not_canonical:
    "Configurar redirecionamento canônico do domínio alternativo preservando a rota.",
  unexpected_alias_redirect:
    "Corrigir o destino do redirecionamento sem encaminhar para outro domínio.",
  release_entry_mismatch:
    "Conferir a revisão publicada contra o identificador da compilação candidata.",
  domain_entry_mismatch: "Eliminar divergência de revisões entre os domínios.",
  release_marker_missing: "Conferir se a página publicada contém os marcadores da versão esperada.",
  server_release_marker_mismatch:
    "Conferir a versão do servidor em cada resposta HTML, inclusive HEAD.",
  worker_allow_missing: "Conferir o contrato HTTP de leitura do worker sem executar POST.",
  anonymous_worker_release_marker:
    "Preservar o identificador do worker somente nas respostas autenticadas.",
  anonymous_probe_marker:
    "Revisar o isolamento da sonda autenticada; não utilizar credenciais nesta auditoria.",
  unexpected_status: "Conferir o roteamento e a resposta HTTP da rota indicada.",
  unexpected_followed_redirect:
    "Revisar o transporte da auditoria para impedir seguimento automático de redirecionamentos.",
  request_or_validation_failed:
    "Repetir a consulta de leitura e verificar disponibilidade e conectividade.",
};

function summarizeReleaseGate(
  results,
  expectedEntry,
  deployedEntry,
  expectedMarker,
  candidateMarkerMatched,
  strictReferrer,
) {
  const blockers = new Map();
  for (const row of results) {
    for (const [severity, codes] of [
      ["blocker", row.issues],
      ["warning", row.warnings],
    ]) {
      for (const code of codes) {
        const key = row.domain + "|" + code + "|" + severity;
        const issue = blockers.get(key) ?? {
          domain: row.domain,
          code,
          severity,
          count: 0,
          routes: [],
          action: remediation[code] ?? "Revisar a evidência de leitura com o responsável.",
        };
        issue.count++;
        if (!issue.routes.includes(row.route)) issue.routes.push(row.route);
        blockers.set(key, issue);
      }
    }
  }
  const findings = [...blockers.values()];
  const missing = [];
  if (!strictReferrer) missing.push("strict_public_audit_not_requested");
  if (expectedEntry === undefined) missing.push("candidate_entry_not_provided");
  else if (expectedEntry !== deployedEntry) missing.push("candidate_entry_not_matched");
  if (expectedMarker === undefined) missing.push("candidate_marker_not_provided");
  else if (!candidateMarkerMatched) missing.push("candidate_marker_not_matched");
  const failed = results.some((row) => !row.ok);
  return {
    status:
      failed ||
      missing.includes("candidate_entry_not_matched") ||
      missing.includes("candidate_marker_not_matched")
        ? "BLOCKED"
        : missing.length
          ? "UNVERIFIED"
          : "READY_FOR_AUTHORIZED_ACCEPTANCE",
    missing,
    findings,
    realAcceptanceStillRequired: true,
  };
}
async function readLandingMarker(response) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  let text = "",
    bytes = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1024 * 1024) return null;
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const entry = text.match(/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1] ?? null;
    return {
      entry,
      shortlist: text.includes("Montar minha lista de referências"),
      tracking: text.includes("Já me inscrevi"),
    };
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Read-only release acceptance, not evidence of real application/notification delivery.
 * Fixed domains, no credentials, no redirects followed, no private response body retained.
 */
export async function checkAffiliatePublicRelease({
  fetchImpl = globalThis.fetch,
  expectedEntry,
  expectedMarker,
  strictReferrer = false,
} = {}) {
  if (expectedEntry !== undefined && !entryPattern.test(expectedEntry))
    throw new Error("invalid_expected_entry");
  if (expectedMarker !== undefined && !/^r77-[a-f0-9]{64}$/.test(expectedMarker))
    throw new Error("invalid_expected_marker");
  const results = [];
  let deployedEntry = null;
  for (const domain of [official, ...aliases]) {
    for (const route of routes) {
      for (const method of ["GET", "HEAD"]) {
        const row = { domain, route, method, ok: false, issues: [], warnings: [] };
        let response;
        try {
          response = await fetchImpl(domain + route, {
            method,
            redirect: "manual",
            cache: "no-store",
            credentials: "omit",
            signal: AbortSignal.timeout(12000),
          });
          row.status = response.status;
          if (response.redirected) row.issues.push("unexpected_followed_redirect");
          if (domain !== official && isRedirect(response.status)) {
            const location = header(response, "location");
            if (!location || new URL(location, domain).href !== official + route)
              row.issues.push("unexpected_alias_redirect");
            else row.canonicalRedirect = true;
          } else {
            // A separate direct-serving alias can create a second authentication realm.
            if (domain !== official)
              (strictReferrer ? row.issues : row.warnings).push("alias_not_canonical");
            const expected = route === worker ? (method === "GET" ? 405 : 401) : 200;
            if (response.status !== expected) row.issues.push("unexpected_status");
            if (route !== worker && response.status === 200) {
              row.serverReleaseMarker = header(response, "x-vonix-affiliate-release");
              if (expectedMarker && row.serverReleaseMarker !== expectedMarker)
                row.issues.push("server_release_marker_mismatch");
            }
            if (header(response, "referrer-policy")?.trim().toLowerCase() !== "no-referrer") {
              (strictReferrer ? row.issues : row.warnings).push("edge_referrer_policy_mismatch");
            }
            if (route !== landing) {
              const cache = directives(header(response, "cache-control"));
              if (
                !cache.includes("no-store") ||
                !cache.includes("private") ||
                cache.includes("public") ||
                cache.some((x) => /^s-maxage\s*=/.test(x))
              )
                row.issues.push("private_cache_missing");
              const robots = directives(header(response, "x-robots-tag"));
              if (!robots.includes("noindex")) row.issues.push("noindex_missing");
              if (
                !robots.includes("nofollow") ||
                !robots.includes("noarchive") ||
                robots.includes("index") ||
                robots.includes("follow") ||
                robots.includes("archive")
              )
                row.issues.push("robots_privacy_incomplete");
            }
            if (
              route === worker &&
              method === "GET" &&
              !directives(header(response, "allow")).includes("post")
            )
              row.issues.push("worker_allow_missing");
            if (route === worker && header(response, "x-vonix-worker-probe"))
              row.issues.push("anonymous_probe_marker");
            if (route === worker && header(response, "x-vonix-worker-release"))
              row.issues.push("anonymous_worker_release_marker");
            if (route === landing && method === "GET" && response.status === 200) {
              const marker = await readLandingMarker(response);
              row.marker = marker;
              if (!marker?.entry || !marker.shortlist || !marker.tracking)
                row.issues.push("release_marker_missing");
              if (expectedEntry && marker?.entry !== expectedEntry)
                row.issues.push("release_entry_mismatch");
              if (domain === official) deployedEntry = marker?.entry ?? null;
              else if (marker?.entry !== deployedEntry) row.issues.push("domain_entry_mismatch");
            }
          }
          row.ok = row.issues.length === 0;
        } catch {
          row.issues.push("request_or_validation_failed");
          row.ok = false;
        } finally {
          // Never read, store or log a private page or worker body.
          await response?.body?.cancel().catch(() => {});
        }
        results.push(row);
      }
    }
  }
  const candidateMarkerMatched =
    expectedMarker !== undefined &&
    results.filter((r) => r.domain === official && r.route !== worker).length === 10 &&
    results
      .filter((r) => r.domain === official && r.route !== worker)
      .every((r) => r.status === 200 && r.serverReleaseMarker === expectedMarker);
  return {
    ok: results.every((row) => row.ok),
    checked: results.length,
    domains: [official, ...aliases],
    strictReferrer,
    strictPublicChecksPassed: strictReferrer && results.every((row) => row.ok),
    candidateEntryMatched: expectedEntry !== undefined && expectedEntry === deployedEntry,
    candidateMarkerMatched,
    releaseGate: summarizeReleaseGate(
      results,
      expectedEntry,
      deployedEntry,
      expectedMarker,
      candidateMarkerMatched,
      strictReferrer,
    ),
    productionAcceptanceVerified: false,
    deployedEntry,
    warningCount: results.reduce((n, row) => n + row.warnings.length, 0),
    readOnly: true,
    realApplicationTested: false,
    realDeliveryTested: false,
    results,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    let expectedEntry;
    let expectedMarker;
    let strictReferrer = false;
    for (const arg of args) {
      if (arg === "--strict-referrer") strictReferrer = true;
      else if (arg.startsWith("--expected-entry=") && expectedEntry === undefined)
        expectedEntry = arg.slice("--expected-entry=".length);
      else if (arg.startsWith("--expected-marker=") && expectedMarker === undefined)
        expectedMarker = arg.slice("--expected-marker=".length);
      else throw new Error("invalid_argument");
    }
    const report = await checkAffiliatePublicRelease({
      expectedEntry,
      expectedMarker,
      strictReferrer,
    });
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch {
    console.error("Vonix public release audit: invalid input or verification failed.");
    process.exitCode = 1;
  }
}
