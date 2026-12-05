import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAffiliateLaunch } from "./check-affiliate-launch.mjs";
const entry = "index-test.js";
const marker = "r77-" + "a".repeat(64);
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
      "x-vonix-affiliate-release": marker,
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
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
  assert.equal(r.status, "READY_FOR_AUTHORIZED_OPERATIONAL_ACCEPTANCE");
  assert.equal(r.productionApproved, false);
  assert.equal(r.realDeliveryTested, false);
  assert.equal(r.pendingOperationalEvidence.length, 6);
  assert.equal(f.calls.length, 70);
  assert.deepEqual(r.publicChecks, { release: true, privacy: true, revisionConsistent: true });
});
test("blocks known provider telemetry even when ordinary release audit passes", async () => {
  const f = fixture((row, url, options) => {
    if (row.body && url.pathname === "/admin/afiliadas")
      row.body += '<script src="/__l5e/events.js"></script>';
  });
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
  assert.equal(r.publicChecks.release, true);
  assert.equal(r.publicChecks.privacy, false);
  assert.equal(r.status, "BLOCKED");
});
test("blocks worker-only divergence even when document privacy passes", async () => {
  const f = fixture((row, url) => {
    if (url.pathname === "/api/internal/affiliate-mail-worker")
      row.headers["referrer-policy"] = "origin";
  });
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
  assert.equal(r.publicChecks.release, false);
  assert.equal(r.publicChecks.privacy, true);
  assert.equal(r.status, "BLOCKED");
});
test("blocks inconsistent page revision even with correct public recruitment revision", async () => {
  const f = fixture((row, url) => {
    if (row.body && url.pathname === "/admin/afiliadas")
      row.body = row.body.replace(entry, "index-stale.js");
  });
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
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
      evaluateAffiliateLaunch({ expectedEntry, expectedMarker: marker, fetchImpl: f.fetchImpl }),
      /invalid_expected_entry/,
    );
  assert.equal(f.calls.length, 0);
});
test("fails closed on unavailable network", async () => {
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: async () => {
      throw Error("offline");
    },
  });
  assert.equal(r.status, "BLOCKED");
  assert.equal(r.productionApproved, false);
});

test("rejects missing or malformed server marker before any request", async () => {
  const f = fixture();
  for (const expectedMarker of [undefined, "r77-short", "r77-" + "z".repeat(64)]) {
    await assert.rejects(
      evaluateAffiliateLaunch({ expectedEntry: entry, expectedMarker, fetchImpl: f.fetchImpl }),
      /invalid_expected_marker/,
    );
  }
  assert.equal(f.calls.length, 0);
});
test("rejects mixed server builds even when client entry matches on every page", async () => {
  const f = fixture((row, url, options) => {
    if (url.pathname === "/admin/afiliadas" && options.method === "HEAD")
      row.headers["x-vonix-affiliate-release"] = "r77-" + "b".repeat(64);
  });
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
  assert.equal(r.status, "BLOCKED");
  assert.equal(r.publicChecks.revisionConsistent, false);
  assert.equal(r.release.candidateMarkerMatched, false);
  assert.equal(r.privacy.candidateMarkerMatched, false);
});
test("rejects missing marker on a private page without reading credentials", async () => {
  const f = fixture((row, url) => {
    if (url.pathname === "/consultar-candidatura") delete row.headers["x-vonix-affiliate-release"];
  });
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
  assert.equal(r.status, "BLOCKED");
  assert.equal(r.privacy.findings.candidate_server_marker_mismatch, 2);
});

test("blocks recruitment-only hosting override even with correct revision and private headers", async () => {
  const f = fixture((row, url) => {
    if (url.pathname === "/seja-afiliada")
      row.headers["referrer-policy"] = "strict-origin-when-cross-origin";
  });
  const r = await evaluateAffiliateLaunch({
    expectedEntry: entry,
    expectedMarker: marker,
    fetchImpl: f.fetchImpl,
  });
  assert.equal(r.publicChecks.revisionConsistent, true);
  assert.equal(r.publicChecks.release, false);
  assert.equal(r.publicChecks.privacy, false);
  assert.equal(r.privacy.findings.referrer_policy, 2);
  assert.equal(r.status, "BLOCKED");
});

import { markerForManifest, markerSource } from "./affiliate-candidate-marker.mjs";

test("candidate marker tracks exact tree entries without hashing itself", () => {
  const markerPath = "src/lib/affiliate-release-id.server.ts";
  const row = (path, hash = "a", mode = "100644") =>
    mode + " blob " + hash.repeat(40) + "\t" + path + "\0";
  const manifest = (markerHash = "a", assetHash = "b", mode = "100644") =>
    row("public/images/product.webp", assetHash, mode) + row(markerPath, markerHash);
  const original = markerForManifest(manifest());
  assert.match(original, /^r77-[a-f0-9]{64}$/);
  assert.equal(markerForManifest(manifest("c")), original);
  assert.notEqual(markerForManifest(manifest("a", "c")), original);
  assert.notEqual(markerForManifest(manifest("a", "b", "100755")), original);
  assert.notEqual(
    markerForManifest(row("public/images/other.webp", "b") + row(markerPath)),
    original,
  );
  assert.throws(() => markerForManifest(row(markerPath)), /incomplete_manifest/);
  assert.throws(() => markerForManifest(manifest() + row(markerPath)), /duplicate_tree_path/);
  assert.throws(() => markerForManifest(manifest().slice(0, -1)), /unterminated_manifest/);
  assert.match(markerSource(original), new RegExp(original));
  assert.throws(() => markerSource("bad"), /invalid_marker/);
});
