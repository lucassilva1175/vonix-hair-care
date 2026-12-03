const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  groups,
  validators,
  inventory,
  verifyManifest,
  digest,
  privateHeaders,
  safeSerializedError,
  message,
} = require("./qa-affiliate-compiled-privacy.cjs");
const sources = Object.fromEntries(
  Object.entries(groups).map(([file, names]) => [
    file,
    names
      .map(
        (fn) =>
          "export const " +
          fn +
          ' = createServerFn({ method: "POST" })' +
          (file.endsWith("/affiliate-functions.ts") && validators.has(fn)
            ? ".validator("
            : file.endsWith("/jornada.functions.ts")
              ? ".inputValidator("
              : ".handler("),
      )
      .join("\n"),
  ]),
);
const entries = inventory((p) => sources[p]);
const manifest = entries
  .map(
    (e) =>
      '"' +
      e.id +
      '": {functionName:"' +
      e.fn +
      '_createServerFn_handler",importer:()=>import("./_ssr/' +
      e.file.split("/").pop().replace(/\.ts$/, "") +
      '-12345678.mjs") }',
  )
  .join(",\n");
const h = {
  "referrer-policy": "no-referrer",
  "cache-control": "private, no-store, max-age=0",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "x-tss-serialized": "true",
};
test("exact source inventory and compiled IDs", () => {
  assert.equal(entries.length, 38);
  assert.equal(entries.filter((e) => e.affiliate && e.validator).length, 17);
  assert.doesNotThrow(() => verifyManifest(manifest, entries));
  assert.equal(entries[0].id, digest(entries[0].file, entries[0].fn));
});
test("missing source function", () =>
  assert.throws(
    () =>
      inventory((p) =>
        p.endsWith("/affiliate-functions.ts")
          ? sources[p].split("\n").slice(1).join("\n")
          : sources[p],
      ),
    /source_inventory_count/,
  ));
test("unreviewed additional source function", () =>
  assert.throws(
    () =>
      inventory(
        (p) => sources[p] + '\nexport const newFn = createServerFn({ method: "GET" }).handler(',
      ),
    /source_inventory_count/,
  ));
test("changed validator boundary", () =>
  assert.throws(
    () => inventory((p) => sources[p].replace(".validator(", ".handler(")),
    /validator_inventory/,
  ));
test("missing compiler entry", () =>
  assert.throws(
    () => verifyManifest(manifest.split("\n").slice(1).join("\n"), entries),
    /compiled_inventory_count/,
  ));
test("unrecognized compiler format", () =>
  assert.throws(
    () => verifyManifest(manifest + '\nfunctionName: "unknown"', entries),
    /compiled_inventory_count/,
  ));
test("changed compiler ID", () =>
  assert.throws(
    () => verifyManifest(manifest.replace(entries[0].id, "0".repeat(64)), entries),
    /compiled_inventory_identity/,
  ));
test("duplicate compiled ID", () =>
  assert.throws(
    () => verifyManifest(manifest.replace(entries[1].id, entries[0].id), entries),
    /compiled_inventory_identity/,
  ));
test("changed compiled source chunk", () =>
  assert.throws(
    () =>
      verifyManifest(
        manifest.replace("affiliate-functions-12345678", "checkout.functions-12345678"),
        entries,
      ),
    /compiled_inventory_identity/,
  ));
test("private header contract", () => {
  assert.equal(privateHeaders(new Response(null, { headers: h })), true);
  assert.equal(
    privateHeaders(new Response(null, { headers: { ...h, "referrer-policy": "origin" } })),
    false,
  );
});
const decode = () => ({ error: new Error(message), context: {} });
test("safe serialized result", () =>
  assert.equal(safeSerializedError(new Response(null, { headers: h }), "{}", decode), true));
test("rejects raw validation data and oversize response", () => {
  for (const body of ['{"detail":"invalid_type"}', "x".repeat(2049)])
    assert.equal(safeSerializedError(new Response(null, { headers: h }), body, decode), false);
});
test("rejects missing serialized header", () =>
  assert.equal(
    safeSerializedError(
      new Response(null, { headers: { ...h, "x-tss-serialized": "false" } }),
      "{}",
      decode,
    ),
    false,
  ));
test("rejects wrong error and attached cause", () => {
  for (const error of [new Error("different"), new Error(message, { cause: new Error("detail") })])
    assert.equal(
      safeSerializedError(new Response(null, { headers: h }), "{}", () => ({ error })),
      false,
    );
});
test("rejects success pretending to be error", () =>
  assert.equal(
    safeSerializedError(new Response(null, { headers: h }), "{}", () => ({
      result: { ok: true },
      error: new Error(message),
    })),
    false,
  ));
test("rejects invalid JSON and non-200 status", () => {
  assert.equal(safeSerializedError(new Response(null, { headers: h }), "not JSON", decode), false);
  assert.equal(
    safeSerializedError(new Response(null, { status: 500, headers: h }), "{}", decode),
    false,
  );
});

test("rejects added envelope, context or error properties", () => {
  for (const result of [
    { ...decode(), diagnostic: "QA only" },
    { ...decode(), context: { detail: "QA only" } },
    { ...decode(), error: Object.assign(new Error(message), { detail: "QA only" }) },
  ])
    assert.equal(
      safeSerializedError(new Response(null, { headers: h }), "{}", () => result),
      false,
    );
});


test("new password-protected jornada remains a private RPC", () => {
  const entry = entries.find((e) => e.fn === "getJornada");
  assert.ok(entry);
  assert.equal(entry.affiliate, false);
  assert.equal(entry.privateRpc, true);
  assert.equal(entry.method, "POST");
  assert.equal(entry.validator, true);
  assert.throws(
    () => inventory((p) => p.endsWith("/jornada.functions.ts") ? sources[p].replace(".inputValidator(", ".handler(") : sources[p]),
    /jornada_validator_boundary/,
  );
});
