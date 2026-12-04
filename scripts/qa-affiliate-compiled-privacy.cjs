// Post-build contract: synthetic requests to a local compiled worker only.
// No deployment, real account, database, or valid mutation payload.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const cp = require("node:child_process");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");

const root = path.resolve(__dirname, "..");
const privateFile = "src/lib/affiliate-functions.ts";
const groups = {
  "src/lib/affiliate-functions.ts": [
    "getAffiliateRetentionPreview",
    "submitSimpleAffiliateApplication",
    "getAffiliateApplicationPrivateDetail",
    "provisionPendingAffiliateOwnerTemporaryPassword",
    "requestAffiliateAccessEmail",
    "logoutAffiliateAdmin",
    "getAffiliateStatusByCode",
    "submitAffiliateApplication",
    "loginAffiliateAdminMember",
    "getPendingAffiliateOwnerActivations",
    "reviewAffiliateApplication",
    "loginAffiliateAdmin",
    "getAffiliateAdminSession",
    "resendPendingAffiliateOwnerEmail",
    "createManualAffiliateAdmin",
    "getAffiliateApplications",
    "getAffiliateOperationalReadiness",
    "getAffiliateRecruitmentStatus",
    "createPendingAffiliateOwnerActivationLink",
    "inspectAffiliateOwnerSenderStatus",
    "issuePrivateAffiliateReceipt",
    "eraseAffiliateApplicationAdmin",
    "resendAffiliateApplicantInvite",
  ],
  "src/lib/reviews.functions.ts": ["listReviews", "reviewSummary", "submitReview"],
  "src/lib/painel.functions.ts": ["getPedido", "getPainel"],
  "src/lib/checkout.functions.ts": [
    "lookupCoupon",
    "quoteShipping",
    "getOrderStatus",
    "createPayment",
    "getPaymentConfig",
  ],
  "src/lib/address.functions.ts": ["lookupAddress"],
  "src/lib/jornada.functions.ts": ["getJornada"],
  "src/lib/leads.functions.ts": ["registerCartLead", "registerLead", "registerWhatsappLead"],
};
const validators = new Set([
  "requestAffiliateAccessEmail",
  "issuePrivateAffiliateReceipt",
  "submitSimpleAffiliateApplication",
  "createManualAffiliateAdmin",
  "getAffiliateStatusByCode",
  "submitAffiliateApplication",
  "resendAffiliateApplicantInvite",
  "resendPendingAffiliateOwnerEmail",
  "createPendingAffiliateOwnerActivationLink",
  "provisionPendingAffiliateOwnerTemporaryPassword",
  "loginAffiliateAdminMember",
  "loginAffiliateAdmin",
  "getAffiliateApplicationPrivateDetail",
  "getAffiliateApplications",
  "eraseAffiliateApplicationAdmin",
  "getAffiliateRetentionPreview",
  "reviewAffiliateApplication",
]);
const message =
  "Não foi possível confirmar a operação. Consulte o portal antes de tentar novamente.";
const origin = "https://vonix-qa.invalid";
const handlerSuffix = "_createServerFn_handler";
const digest = (file, fn) =>
  crypto
    .createHash("sha256")
    .update(file + "--" + fn + handlerSuffix)
    .digest("hex");
class ContractViolation extends Error {}
function invariant(condition, code) {
  if (!condition) throw new ContractViolation(code);
}

function inventory(readSource) {
  const entries = [];
  for (const [file, names] of Object.entries(groups)) {
    const source = readSource(file);
    const matches = [
      ...source.matchAll(
        /export const (\w+)\s*=\s*createServerFn\(\{\s*method:\s*"(GET|POST)"\s*\}\)\s*(\.(?:validator|inputValidator)\()?/g,
      ),
    ];
    invariant(matches.length === names.length, "source_inventory_count:" + file);
    const seen = new Set();
    for (const [, fn, method, validator] of matches) {
      invariant(names.includes(fn) && !seen.has(fn), "source_inventory_identity:" + file);
      seen.add(fn);
      const affiliate = file === privateFile;
      const jornada = file === "src/lib/jornada.functions.ts";
      if (jornada) invariant(method === "POST" && Boolean(validator), "jornada_validator_boundary");
      if (affiliate)
        invariant(Boolean(validator) === validators.has(fn), "validator_inventory:" + fn);
      entries.push({
        file,
        fn,
        method,
        affiliate,
        privateRpc: affiliate || jornada,
        validator: Boolean(validator),
        id: digest(file, fn),
      });
    }
  }
  invariant(
    entries.length === 38 &&
      entries.filter((e) => e.affiliate).length === 23 &&
      entries.filter((e) => e.affiliate && e.validator).length === 17,
    "inventory_totals",
  );
  return entries;
}

function verifyManifest(source, entries) {
  const rows = [
    ...source.matchAll(
      /"([a-f0-9]{64})":\s*\{\s*functionName:\s*"([^"]+)",\s*importer:\s*\(\)\s*=>\s*import\("\.\/_ssr\/([^"]+)\.mjs"\)/g,
    ),
  ];
  // Also count all functionName keys so an unfamiliar manifest entry cannot be silently skipped.
  invariant(
    rows.length === entries.length &&
      [...source.matchAll(/\bfunctionName\s*:/g)].length === entries.length,
    "compiled_inventory_count",
  );
  const expected = new Map(entries.map((e) => [e.id, e]));
  for (const [, id, handler, chunk] of rows) {
    const entry = expected.get(id);
    invariant(
      entry &&
        handler === entry.fn + handlerSuffix &&
        chunk.replace(/-[A-Za-z0-9_-]{8}$/, "") === path.basename(entry.file, ".ts"),
      "compiled_inventory_identity",
    );
    expected.delete(id);
  }
  invariant(expected.size === 0, "compiled_inventory_missing");
}

function privateHeaders(response) {
  return (
    response.headers.get("referrer-policy") === "no-referrer" &&
    response.headers.get("cache-control") === "private, no-store, max-age=0" &&
    response.headers.get("x-robots-tag") === "noindex, nofollow, noarchive"
  );
}
function safeSerializedError(response, text, decode) {
  if (
    response.status !== 200 ||
    response.headers.get("x-tss-serialized") !== "true" ||
    !privateHeaders(response) ||
    text.length > 2048 ||
    /invalid_type|invalid_value|too_small|_ssr\/|affiliate-function-errors|createServerFn\.js|QA_SYNTHETIC/.test(
      text,
    )
  )
    return false;
  try {
    const value = decode(JSON.parse(text));
    return (
      value?.error instanceof Error &&
      value.error.message === message &&
      value.error.cause === undefined &&
      value.result === undefined &&
      Object.keys(value).every((key) => ["result", "error", "context"].includes(key)) &&
      value.context !== null &&
      typeof value.context === "object" &&
      Object.keys(value.context).length === 0 &&
      Object.getOwnPropertyNames(value.error).every((key) => ["message", "stack"].includes(key))
    );
  } catch {
    return false;
  }
}

function childEnv() {
  const env = { CI: "true", NODE_ENV: "production", NO_COLOR: "1" };
  for (const k of [
    "PATH",
    "Path",
    "SystemRoot",
    "SYSTEMROOT",
    "WINDIR",
    "windir",
    "TEMP",
    "TMP",
    "COMSPEC",
    "PATHEXT",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "NUMBER_OF_PROCESSORS",
    "OS",
    "PROCESSOR_ARCHITECTURE",
  ])
    if (process.env[k] !== undefined) env[k] = process.env[k];
  return env;
}

async function main() {
  const entries = inventory((file) => fs.readFileSync(path.join(root, file), "utf8"));
  const server = path.join(root, ".output/server");
  const names = fs
    .readdirSync(server)
    .filter((n) => /^__23tanstack-start-server-fn-resolver-.*\.mjs$/.test(n));
  invariant(names.length === 1, "resolver_count");
  verifyManifest(fs.readFileSync(path.join(server, names[0]), "utf8"), entries);
  // Resolve the serializer from the framework that owns the protocol; no new dependency.
  const client = createRequire(require.resolve("@tanstack/react-start/package.json")).resolve(
    "@tanstack/start-client-core/package.json",
  );
  const clientRequire = createRequire(client);
  const { toJSONAsync, fromCrossJSON } = clientRequire("seroval");
  const { createDefaultSerovalPlugins } = clientRequire("@tanstack/router-core/ssr/client");
  const plugins = createDefaultSerovalPlugins();
  let externalFetchAttempts = 0;
  globalThis.fetch = async () => {
    externalFetchAttempts++;
    throw Error("QA_EXTERNAL_BLOCKED");
  };
  const app = (await import(pathToFileURL(path.join(server, "index.mjs")).href)).default;
  const rows = [];
  async function invoke(entry, method, options = {}) {
    const headers = { origin, "sec-fetch-site": "same-origin", "x-tsr-serverFn": "true" };
    if (options.region) headers["cf-ipcountry"] = "HK";
    const url = new URL(origin + "/_serverFn/" + entry.id);
    let body;
    if (options.invalid) {
      invariant(method === "POST" && entry.affiliate && validators.has(entry.fn), "unsafe_fixture");
      headers["content-type"] = "application/json";
      body = JSON.stringify(await toJSONAsync({ data: null }));
    }
    if (options.malformed) {
      invariant(method === "POST" && entry.affiliate, "unsafe_malformed_fixture");
      headers["content-type"] = "application/json";
      body = "QA_SYNTHETIC_INVALID_JSON";
    }
    const waits = [];
    const response = await app.fetch(
      new Request(url, { method, headers, body }),
      {},
      {
        waitUntil(p) {
          waits.push(Promise.resolve(p));
        },
        passThroughOnException() {},
      },
    );
    try {
      if (options.invalid)
        return {
          status: response.status,
          ok: safeSerializedError(response, await response.text(), (value) =>
            fromCrossJSON(value, { plugins }),
          ),
        };
      if (options.malformed)
        return {
          status: response.status,
          ok:
            response.status === 500 &&
            privateHeaders(response) &&
            !response.headers.has("x-tss-serialized") &&
            (await response.text()) === message,
        };
      return {
        status: response.status,
        ok:
          response.status === (options.region ? 403 : 405) &&
          (entry.privateRpc
            ? privateHeaders(response)
            : response.headers.get("referrer-policy") !== "no-referrer" &&
              response.headers.get("x-robots-tag") === null),
      };
    } finally {
      if (response.body && !response.bodyUsed) await response.body.cancel();
      await Promise.allSettled(waits);
    }
  }
  for (const entry of entries) {
    const wrong = entry.method === "POST" ? "GET" : "POST";
    for (const scenario of ["wrong-method", "region-blocked"]) {
      const r = await invoke(entry, wrong, { region: scenario === "region-blocked" });
      rows.push({ fn: entry.fn, scenario, ...r });
    }
    if (entry.affiliate && entry.validator) {
      const r = await invoke(entry, entry.method, { invalid: true });
      rows.push({ fn: entry.fn, scenario: "invalid-validator", ...r });
    }
  }
  for (const fn of ["issuePrivateAffiliateReceipt", "loginAffiliateAdminMember"]) {
    const r = await invoke(
      entries.find((e) => e.fn === fn && e.affiliate),
      "POST",
      { malformed: true },
    );
    rows.push({ fn, scenario: "malformed-json", ...r });
  }
  const failed = rows.filter((r) => !r.ok);
  const ok = rows.length === 95 && failed.length === 0 && externalFetchAttempts === 0;
  console.log(
    JSON.stringify({
      ok,
      compiledFunctions: entries.length,
      checks: rows.length,
      passed: rows.length - failed.length,
      externalFetchAttempts,
      failed,
    }),
  );
  if (!ok) process.exitCode = 1;
}
if (require.main === module) {
  // A fresh process gets only minimal OS variables, never inherited provider credentials.
  if (process.argv[2] === "--isolated-child") {
    const allowed = childEnv();
    // Windows adds these account/OS variables automatically when spawning Node.
    // Permit only their names on Windows, never provider or application variables.
    const windowsImplicit =
      process.platform === "win32"
        ? ["HOMEDRIVE", "HOMEPATH", "LOGONSERVER", "SYSTEMDRIVE", "USERDOMAIN", "USERNAME"]
        : [];
    invariant(
      Object.keys(process.env).every((k) =>
        [...Object.keys(allowed), ...windowsImplicit].some(
          (a) => a.toLowerCase() === k.toLowerCase(),
        ),
      ),
      "unexpected_environment",
    );
    main().catch((error) => {
      // Only our static invariant identifiers are safe to report; never provider errors.
      console.error("Compiled affiliate privacy contract failed." +
        (error instanceof ContractViolation ? " " + error.message : ""));
      process.exitCode = 1;
    });
  } else {
    const r = cp.spawnSync(process.execPath, [__filename, "--isolated-child"], {
      cwd: root,
      env: childEnv(),
      stdio: "inherit",
      timeout: 90000,
      windowsHide: true,
    });
    process.exitCode = r.status === 0 ? 0 : 1;
  }
}
module.exports = {
  groups,
  validators,
  inventory,
  verifyManifest,
  digest,
  privateHeaders,
  safeSerializedError,
  message,
};
