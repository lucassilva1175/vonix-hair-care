import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAffiliateLaunch } from "./check-affiliate-launch.mjs";
const entry = "index-test.js";
function fixture(change = () => {}) {
  const calls = [];
  const fetchImpl = async (input, options) => {
    const url = new URL(input);
    calls.push({ url, options });
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    assert.ok(["GET", "HEAD"].includes(options.method));
    const alias = url.origin !== "https://vonixhair.com";
    if (alias)
      return new Response(null, {
        status: 301,
        headers: { location: "https://vonixhair.com" + url.pathname },
      });
    const worker = url.pathname === "/api/internal/affiliate-mail-worker";
    const headers = {
      "cache-control": "private, no-store, max-age=0",
      "x-robots-tag": "noindex, nofollow, noarchive",
      "referrer-policy": "no-referrer",
      allow: "POST, HEAD",
      "content-type": "text/html; charset=utf-8",
    };
    const row = {
      status: worker ? (options.method === "GET" ? 405 : 401) : 200,
      headers,
      body:
        worker || options.method === "HEAD"
          ? null
          : '<script src="/assets/' +
            entry +
            '"></script> Montar minha lista de referências Já me inscrevi',
    };
    change(row, url, options);
    return new Response(row.body, { status: row.status, headers: row.headers });
  };
  return { fetchImpl, calls };
}
test("requires both gates and exact matching revision, never approves production", async () => {
  const f = fixture();
  const r = await evaluateAffiliateLaunch({ expectedEntry: entry, fetchImpl: f.fetchImpl });
  assert.equal(r.status, "READY_FOR_AUTHORIZED_OPERATIONAL_ACCEPTANCE");
  assert.equal(r.productionApproved, false);
  assert.equal(r.realDeliveryTested, false);
  assert.equal(r.pendingOperationalEvidence.length, 6);
  assert.equal(f.calls.length, 46);
  assert.deepEqual(r.publicChecks, { release: true, privacy: true, revisionConsistent: true });
});
test("blocks known provider telemetry even when ordinary release audit passes", async () => {
  const f = fixture((row, url, options) => {
    if (row.body && url.pathname === "/admin/afiliadas")
      row.body += '<script src="/__l5e/events.js"></script>';
  });
  const r = await evaluateAffiliateLaunch({ expectedEntry: entry, fetchImpl: f.fetchImpl });
  assert.equal(r.publicChecks.release, true);
  assert.equal(r.publicChecks.privacy, false);
  assert.equal(r.status, "BLOCKED");
});
test("blocks worker-only divergence even when document privacy passes", async () => {
  const f = fixture((row, url) => {
    if (url.pathname === "/api/internal/affiliate-mail-worker")
      row.headers["referrer-policy"] = "origin";
  });
  const r = await evaluateAffiliateLaunch({ expectedEntry: entry, fetchImpl: f.fetchImpl });
  assert.equal(r.publicChecks.release, false);
  assert.equal(r.publicChecks.privacy, true);
  assert.equal(r.status, "BLOCKED");
});
test("blocks inconsistent page revision even with correct public recruitment revision", async () => {
  const f = fixture((row, url) => {
    if (row.body && url.pathname === "/admin/afiliadas")
      row.body = row.body.replace(entry, "index-stale.js");
  });
  const r = await evaluateAffiliateLaunch({ expectedEntry: entry, fetchImpl: f.fetchImpl });
  assert.equal(r.publicChecks.revisionConsistent, false);
  assert.equal(r.status, "BLOCKED");
});
test("rejects missing or invalid expected revision before network", async () => {
  const f = fixture();
  for (const expectedEntry of [
    undefined,
    "https://bad.invalid",
    "index-test.js?x",
    "../index-test.js",
  ])
    await assert.rejects(
      evaluateAffiliateLaunch({ expectedEntry, fetchImpl: f.fetchImpl }),
      /invalid_expected_entry/,
    );
  assert.equal(f.calls.length, 0);
});
test("fails closed on unavailable network", async () => {
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    fetchImpl: async () => {
      throw Error("offline");
    },
  });
  assert.equal(r.status, "BLOCKED");
  assert.equal(r.productionApproved, false);
});
