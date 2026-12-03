"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cleanupOwnedContainer } = require("./qa-affiliate-container-cleanup.cjs");
const id = "a".repeat(64);
const noPause = async () => {};
function mock(responses) {
  const calls = [];
  return {
    calls,
    docker(args) {
      calls.push(args);
      return responses.shift() ?? { status: 1 };
    },
  };
}
test("reconciles auto-removed container even when stop reports failure", async () => {
  const m = mock([{ status: 1 }, { status: 0, stdout: "" }]);
  const r = await cleanupOwnedContainer(m.docker, id, noPause);
  assert.equal(r.cleaned, true);
  assert.equal(r.stopExit, 1);
  assert.deepEqual(m.calls[0], ["stop", "--time", "5", id]);
  assert.deepEqual(m.calls[1], [
    "ps",
    "-a",
    "--no-trunc",
    "--filter",
    "id=" + id,
    "--format",
    "{{.ID}}",
  ]);
});
test("does not confuse Docker failure with absence", async () => {
  const m = mock([{ status: 0 }, ...Array(5).fill({ status: 1, stdout: "" })]);
  assert.equal((await cleanupOwnedContainer(m.docker, id, noPause)).cleaned, false);
});
test("waits for exact container to disappear", async () => {
  const m = mock([{ status: 0 }, { status: 0, stdout: id + "\n" }, { status: 0, stdout: "" }]);
  assert.equal((await cleanupOwnedContainer(m.docker, id, noPause)).attempts, 2);
});
test("never stops a name or invalid identifier", async () => {
  const m = mock([]);
  assert.equal((await cleanupOwnedContainer(m.docker, "production", noPause)).cleaned, false);
  assert.equal(m.calls.length, 0);
});
test("refuses to certify a container still present", async () => {
  const m = mock([{ status: 0 }, ...Array(5).fill({ status: 0, stdout: id })]);
  assert.equal((await cleanupOwnedContainer(m.docker, id, noPause)).cleaned, false);
});
