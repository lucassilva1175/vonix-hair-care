import test from "node:test";
import assert from "node:assert/strict";
import { checkAffiliatePublicRelease } from "./check-affiliate-public-release.mjs";
const official = "https://vonixhair.com";
const worker = "/api/internal/affiliate-mail-worker";
const entry = "index-synthetic.js";
const marker = "r77-" + "a".repeat(64);
function fixture(overrides = {}) {
  const calls = [];
  const fetchImpl = async (input, options) => {
    const url = new URL(input);
    calls.push({ url: input, method: options.method });
    assert.ok(
      [
        "vonixhair.com",
        "vonix-haircare-showcase.lovable.app",
        "vonixhaircosmeticos.com.br",
        "www.vonixhair.com",
        "www.vonixhaircosmeticos.com.br",
      ].includes(url.hostname),
    );
    assert.ok(["GET", "HEAD"].includes(options.method));
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers, undefined);
    const alias = url.origin !== official;
    const path = url.pathname;
    const special = overrides.response?.({
      alias,
      domain: url.origin,
      path,
      method: options.method,
    });
    if (special) return special;
    if (alias && !overrides.directAlias)
      return new Response(null, { status: 301, headers: { location: official + path } });
    if (path === "/seja-afiliada")
      return new Response(
        options.method === "HEAD"
          ? null
          : '<script src="/assets/' +
              (overrides.entry ?? entry) +
              '"></script> Montar minha lista de referências Já me inscrevi',
        {
          headers: {
            "referrer-policy": overrides.edge ?? "no-referrer",
            "x-vonix-affiliate-release": marker,
          },
        },
      );
    return new Response(null, {
      status: path === worker ? (options.method === "GET" ? 405 : 401) : 200,
      headers: {
        "cache-control": "private, no-store, max-age=0",
        "x-robots-tag": "noindex, nofollow, noarchive",
        "referrer-policy": overrides.edge ?? "no-referrer",
        allow: "POST, HEAD",
        ...(path !== worker ? { "x-vonix-affiliate-release": marker } : {}),
      },
    });
  };
  return { calls, fetchImpl };
}
test("read-only audit covers 60 requests and accepts exact canonical alias redirects", async () => {
  const f = fixture();
  const r = await checkAffiliatePublicRelease({
    fetchImpl: f.fetchImpl,
    expectedEntry: entry,
    expectedMarker: marker,
    strictReferrer: true,
  });
  assert.equal(r.ok, true);
  assert.equal(r.checked, 60);
  assert.equal(r.strictPublicChecksPassed, true);
  assert.equal(r.candidateEntryMatched, true);
  assert.equal(r.productionAcceptanceVerified, false);
  assert.equal(r.releaseGate.status, "READY_FOR_AUTHORIZED_ACCEPTANCE");
  assert.equal(r.releaseGate.realAcceptanceStillRequired, true);
  assert.deepEqual(r.releaseGate.findings, []);
  assert.equal(r.domains.length, 5);
  assert.equal(r.deployedEntry, entry);
  assert.equal(r.results.filter((x) => x.canonicalRedirect).length, 48);
  assert.equal(r.realApplicationTested, false);
  assert.equal(r.realDeliveryTested, false);
  assert.equal(f.calls.length, 60);
});
test("detects a stale release, worker fallback and wrong alias destination", async () => {
  const f = fixture({
    entry: "index-old.js",
    response: ({ alias, path, method }) => {
      if (alias && path === worker)
        return new Response(null, {
          status: 301,
          headers: { location: "https://untrusted.invalid/" },
        });
      if (!alias && path === worker && method === "GET") return new Response("generic fallback");
    },
  });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl, expectedEntry: entry });
  assert.equal(r.ok, false);
  assert.ok(r.results.some((x) => x.issues.includes("release_entry_mismatch")));
  assert.ok(r.results.some((x) => x.issues.includes("unexpected_status")));
  assert.ok(r.results.some((x) => x.issues.includes("unexpected_alias_redirect")));
});
test("treats hosting header divergence as warning or strict failure", async () => {
  const f = fixture({ edge: "strict-origin-when-cross-origin" });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl });
  assert.equal(r.ok, true);
  assert.equal(r.warningCount, 12);
  const strict = await checkAffiliatePublicRelease({
    fetchImpl: f.fetchImpl,
    strictReferrer: true,
  });
  assert.equal(strict.ok, false);
  assert.equal(strict.warningCount, 0);
  assert.equal(strict.releaseGate.status, "BLOCKED");
  const group = strict.releaseGate.findings.find((x) => x.code === "edge_referrer_policy_mismatch");
  assert.equal(group.domain, official);
  assert.equal(group.count, 12);
  assert.equal(group.routes.length, 6);
  assert.equal(group.severity, "blocker");
  assert.match(group.action, /hospedagem/);
  assert.equal(r.releaseGate.status, "UNVERIFIED");
});
test("requires private cache directives and no anonymous worker marker", async () => {
  const f = fixture({
    response: ({ alias, path, method }) =>
      !alias && path === worker && method === "HEAD"
        ? new Response(null, {
            status: 401,
            headers: {
              "cache-control": "private,x-no-store",
              "x-vonix-worker-probe": "authenticated-v1",
            },
          })
        : null,
  });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl });
  const row = r.results.find(
    (x) => x.domain === official && x.route === worker && x.method === "HEAD",
  );
  assert.ok(row.issues.includes("private_cache_missing"));
  assert.ok(row.issues.includes("anonymous_probe_marker"));
  assert.ok(row.issues.includes("noindex_missing"));
});
test("invalid expected asset never reaches network", async () => {
  const f = fixture();
  await assert.rejects(
    checkAffiliatePublicRelease({
      fetchImpl: f.fetchImpl,
      expectedEntry: "https://wrong.invalid/x.js",
    }),
  );
  assert.equal(f.calls.length, 0);
});
test("direct alias also requires the same release marker", async () => {
  const f = fixture({
    directAlias: true,
    response: ({ alias, path, method }) =>
      alias && path === "/seja-afiliada" && method === "GET"
        ? new Response(
            '<script src="/assets/index-other.js"></script> Montar minha lista de referências Já me inscrevi',
          )
        : null,
  });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl });
  assert.equal(r.ok, false);
  assert.ok(r.results.some((x) => x.issues.includes("domain_entry_mismatch")));
});

test("secondary custom domain is included and its redirects must preserve exact path", async () => {
  const f = fixture({
    response: ({ domain, path }) =>
      domain === "https://vonixhaircosmeticos.com.br" && path === worker
        ? new Response(null, {
            status: 301,
            headers: { location: official + path + "?unexpected=1" },
          })
        : null,
  });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl, strictReferrer: true });
  assert.equal(r.checked, 60);
  assert.equal(r.strictPublicChecksPassed, false);
  assert.equal(
    r.results.filter(
      (x) =>
        x.domain === "https://vonixhaircosmeticos.com.br" &&
        x.issues.includes("unexpected_alias_redirect"),
    ).length,
    2,
  );
});
test("strict acceptance refuses direct-serving alternate hosts even if their content matches", async () => {
  const f = fixture({ directAlias: true });
  const strict = await checkAffiliatePublicRelease({
    fetchImpl: f.fetchImpl,
    strictReferrer: true,
  });
  assert.equal(strict.strictPublicChecksPassed, false);
  assert.equal(strict.results.filter((x) => x.issues.includes("alias_not_canonical")).length, 48);
  const diagnostic = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl });
  assert.equal(diagnostic.ok, true);
  assert.equal(diagnostic.strictPublicChecksPassed, false);
  assert.equal(
    diagnostic.results.filter((x) => x.warnings.includes("alias_not_canonical")).length,
    48,
  );
});
test("rejects contradictory shared-cache and robot directives even when protective flags are present", async () => {
  const f = fixture({
    response: ({ alias, path, method }) =>
      !alias && path === "/consultar-candidatura" && method === "HEAD"
        ? new Response(null, {
            headers: {
              "cache-control": "private, no-store, public, s-maxage=120",
              "x-robots-tag": "noindex, nofollow, noarchive, index",
              "referrer-policy": "no-referrer",
            },
          })
        : null,
  });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl, strictReferrer: true });
  const row = r.results.find(
    (x) => x.domain === official && x.route === "/consultar-candidatura" && x.method === "HEAD",
  );
  assert.ok(row.issues.includes("private_cache_missing"));
  assert.ok(row.issues.includes("robots_privacy_incomplete"));
  assert.equal(r.strictPublicChecksPassed, false);
});

test("read-only green diagnostics cannot certify a candidate without an expected entry and strict checks", async () => {
  const f = fixture();
  const diagnostic = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl });
  assert.equal(diagnostic.ok, true);
  assert.equal(diagnostic.releaseGate.status, "UNVERIFIED");
  assert.deepEqual(diagnostic.releaseGate.missing, [
    "strict_public_audit_not_requested",
    "candidate_entry_not_provided",
    "candidate_marker_not_provided",
  ]);
  const strict = await checkAffiliatePublicRelease({
    fetchImpl: f.fetchImpl,
    strictReferrer: true,
  });
  assert.equal(strict.releaseGate.status, "UNVERIFIED");
  assert.deepEqual(strict.releaseGate.missing, [
    "candidate_entry_not_provided",
    "candidate_marker_not_provided",
  ]);
  assert.equal(strict.productionAcceptanceVerified, false);
});

test("strict release blocks missing recruitment policy independently of private routes", async () => {
  const f = fixture({
    response: ({ alias, path, method }) =>
      !alias && path === "/seja-afiliada" && method === "HEAD" ? new Response(null) : null,
  });
  const r = await checkAffiliatePublicRelease({ fetchImpl: f.fetchImpl, strictReferrer: true });
  assert.equal(r.strictPublicChecksPassed, false);
  assert.equal(r.releaseGate.status, "BLOCKED");
  const affected = r.results.filter((x) => x.issues.includes("edge_referrer_policy_mismatch"));
  assert.equal(affected.length, 1);
  assert.equal(affected[0].route, "/seja-afiliada");
  assert.equal(affected[0].method, "HEAD");
  assert.equal(
    r.results.some((x) => x.issues.includes("private_cache_missing")),
    false,
  );
});

for (const domain of ["https://www.vonixhair.com", "https://www.vonixhaircosmeticos.com.br"]) {
  test("rejects an incorrect www redirect on " + domain, async () => {
    const f = fixture({
      response: ({ domain: actual, path }) =>
        actual === domain && path === "/consultar-candidatura"
          ? new Response(null, { status: 301, headers: { location: official + "/seja-afiliada" } })
          : null,
    });
    const result = await checkAffiliatePublicRelease({
      fetchImpl: f.fetchImpl,
      strictReferrer: true,
    });
    assert.equal(result.checked, 60);
    assert.equal(result.releaseGate.status, "BLOCKED");
    const bad = result.results.filter((x) => x.issues.includes("unexpected_alias_redirect"));
    assert.equal(bad.length, 2);
    assert.ok(bad.every((x) => x.domain === domain && x.route === "/consultar-candidatura"));
  });
}

test("strict public gate cannot mark ready with an entry alone", async () => {
  const f = fixture();
  const r = await checkAffiliatePublicRelease({
    fetchImpl: f.fetchImpl,
    expectedEntry: entry,
    strictReferrer: true,
  });
  assert.equal(r.releaseGate.status, "UNVERIFIED");
  assert.deepEqual(r.releaseGate.missing, ["candidate_marker_not_provided"]);
});
test("strict public gate rejects stale server marker and anonymous worker revision", async () => {
  const f = fixture({
    response: ({ alias, path, method }) =>
      !alias && path === worker && method === "HEAD"
        ? new Response(null, {
            status: 401,
            headers: {
              "cache-control": "private,no-store",
              "x-robots-tag": "noindex,nofollow,noarchive",
              "referrer-policy": "no-referrer",
              "x-vonix-worker-release": marker,
            },
          })
        : null,
  });
  const r = await checkAffiliatePublicRelease({
    fetchImpl: f.fetchImpl,
    expectedEntry: entry,
    expectedMarker: "r77-" + "b".repeat(64),
    strictReferrer: true,
  });
  assert.equal(r.releaseGate.status, "BLOCKED");
  assert.ok(r.releaseGate.missing.includes("candidate_marker_not_matched"));
  assert.ok(r.results.some((x) => x.issues.includes("anonymous_worker_release_marker")));
});
