"use strict";
// Read-only, no credentials, never follows redirects. Checks known provider script
// signatures only, not all possible trackers or authenticated privacy.
const routes = [
  "/seja-afiliada",
  "/consultar-candidatura",
  "/acompanhar-inscricao",
  "/acesso-equipe-afiliadas",
  "/admin/afiliadas",
];
const limit = 2 * 1024 * 1024;
async function boundedBody(response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("missing_html_body");
  const decoder = new TextDecoder();
  let size = 0,
    html = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw Error("html_size_limit");
      html += decoder.decode(value, { stream: true });
    }
    return html + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
async function inspect(fetcher, origin, route, method) {
  const result = { route, method, issues: [] };
  let response;
  try {
    response = await fetcher(origin + route, {
      method,
      redirect: "manual",
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    result.status = response.status;
    result.serverReleaseMarker = response.headers.get("x-vonix-affiliate-release");
    if (response.redirected || response.status !== 200) {
      result.issues.push("unexpected_status_or_redirect");
      return result;
    }
    if (route !== routes[0]) {
      const h = response.headers;
      const cache = (h.get("cache-control") ?? "")
        .toLowerCase()
        .split(",")
        .map((x) => x.trim());
      const robots = (h.get("x-robots-tag") ?? "")
        .toLowerCase()
        .split(",")
        .map((x) => x.trim());
      if (h.get("referrer-policy")?.trim().toLowerCase() !== "no-referrer")
        result.issues.push("referrer_policy");
      if (
        !cache.includes("private") ||
        !cache.includes("no-store") ||
        cache.includes("public") ||
        cache.some((x) => /^s-maxage\s*=/.test(x))
      )
        result.issues.push("cache_policy");
      if (
        !["noindex", "nofollow", "noarchive"].every((x) => robots.includes(x)) ||
        ["index", "follow", "archive"].some((x) => robots.includes(x))
      )
        result.issues.push("robots_policy");
    }
    if (method === "GET") {
      if (!/^text\/html(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
        result.issues.push("not_html");
        return result;
      }
      const html = await boundedBody(response);
      result.entry = html.match(/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1] ?? null;
      if (!result.entry) result.issues.push("missing_app_entry");
      // Deliberately fail closed on known injected script/path tokens even in inline markup.
      if (/(?:\/|\\\/)__l5e(?:\/|\\\/)/i.test(html))
        result.issues.push("provider_telemetry_signature");
      if (/googletagmanager\.com\/gtag\/js|connect\.facebook\.net\/|clarity\.ms\/tag\//i.test(html))
        result.issues.push("commercial_tracker_signature");
    }
  } catch (e) {
    result.issues.push(
      e?.message === "html_size_limit" ? "html_size_limit" : "request_or_read_failed",
    );
  } finally {
    try {
      if (response?.body && !response.bodyUsed) await response.body.cancel();
    } catch {}
  }
  return result;
}
async function audit(fetcher, origin, expectedEntry, expectedMarker) {
  if (expectedEntry !== undefined && !/^index-[A-Za-z0-9_-]+\.js$/.test(expectedEntry))
    throw Error("invalid_expected_entry");
  if (expectedMarker !== undefined && !/^r77-[a-f0-9]{64}$/.test(expectedMarker))
    throw Error("invalid_expected_marker");
  // Only explicitly supplied exact origin, not a URL to arbitrary route or query.
  const u = new URL(origin);
  if (u.protocol !== "https:" || u.origin !== origin || u.username || u.password)
    throw Error("invalid_origin");
  const rows = [];
  for (const route of routes)
    for (const method of ["GET", "HEAD"]) rows.push(await inspect(fetcher, origin, route, method));
  const getRows = rows.filter((r) => r.method === "GET");
  const observed = getRows.find((r) => r.route === routes[0])?.entry;
  for (const r of getRows) {
    if (r.entry && observed && r.entry !== observed) r.issues.push("inconsistent_app_entry");
    if (expectedEntry && r.entry !== expectedEntry) r.issues.push("candidate_entry_mismatch");
  }
  if (expectedMarker !== undefined) {
    for (const r of rows)
      if (r.serverReleaseMarker !== expectedMarker)
        r.issues.push("candidate_server_marker_mismatch");
  }
  const findings = {};
  for (const r of rows) for (const i of r.issues) findings[i] = (findings[i] ?? 0) + 1;
  return {
    status: rows.every((r) => r.issues.length === 0)
      ? "KNOWN_SIGNATURES_AND_HTTP_GATE_PASSED"
      : "BLOCKED",
    rows,
    findings,
    candidateEntryMatched:
      expectedEntry !== undefined && getRows.every((r) => r.entry === expectedEntry),
    candidateMarkerMatched:
      expectedMarker !== undefined &&
      rows.length === 10 &&
      rows.every((r) => r.status === 200 && r.serverReleaseMarker === expectedMarker),
    productionApproved: false,
    limitations: [
      "Known script signatures only",
      "No account or notification acceptance",
      "Entry filename is not cryptographic deployed revision proof",
    ],
  };
}
module.exports = { audit, routes, boundedBody };

// Manual deployment gate: exact public origin only. Never runs automatically against production.
if (require.main === module) {
  const args = process.argv.slice(2);
  const entries = args.filter((x) => x.startsWith("--expected-entry="));
  const markers = args.filter((x) => x.startsWith("--expected-marker="));
  const expected = entries[0]?.slice("--expected-entry=".length);
  const marker = markers[0]?.slice("--expected-marker=".length);
  if (
    entries.length > 1 ||
    markers.length > 1 ||
    entries.length + markers.length !== args.length ||
    (entries.length && !expected) ||
    (markers.length && !marker)
  ) {
    console.error("Invalid argument");
    process.exitCode = 1;
  } else
    audit(globalThis.fetch, "https://vonixhair.com", expected, marker)
      .then((report) => {
        console.log(JSON.stringify(report, null, 2));
        if (report.status === "BLOCKED" || !report.candidateEntryMatched) process.exitCode = 1;
      })
      .catch(() => {
        console.error("Hosting privacy verification failed");
        process.exitCode = 1;
      });
}
