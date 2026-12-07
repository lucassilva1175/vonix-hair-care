import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const markerPath = "src/lib/affiliate-release-id.server.ts";
const root = fileURLToPath(new URL("../", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 16 * 1024 * 1024 });

/** Hash exact Git tree entries (modes, blob IDs, paths), excluding the marker itself.
 * Use Git object names rather than working-tree bytes, so CRLF and sparse checkouts
 * cannot produce a different identity for the same tree. Never fetch media blobs.
 */
export function markerForManifest(manifest) {
  const input = Buffer.isBuffer(manifest) ? manifest : Buffer.from(manifest);
  const rows = input.toString("utf8").split("\0");
  if (rows.pop() !== "") throw Error("unterminated_manifest");
  const entries = [];
  const paths = new Set();
  for (const row of rows) {
    const match = /^(\d{6}) (blob|commit) ([a-f0-9]{40}|[a-f0-9]{64})\t([\s\S]+)$/.exec(row);
    if (!match) throw Error("invalid_tree_entry");
    const name = match[4];
    if (paths.has(name)) throw Error("duplicate_tree_path");
    paths.add(name);
    if (name !== markerPath) entries.push(row);
  }
  if (!paths.has(markerPath) || entries.length === 0) throw Error("incomplete_manifest");
  const hash = createHash("sha256");
  for (const entry of entries) hash.update(entry + "\0", "utf8");
  return "r77-" + hash.digest("hex");
}

export function markerSource(marker) {
  if (!/^r77-[a-f0-9]{64}$/.test(marker)) throw Error("invalid_marker");
  return (
    "// Generated from exact Git tree entries (excluding this file) by scripts/affiliate-candidate-marker.mjs.\n" +
    "// Public build identifier, not a credential or attestation.\n" +
    'export const AFFILIATE_RELEASE_MARKER =\n  "' +
    marker +
    '";\n'
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 1 || !["--write", "--check"].includes(args[0]))
      throw Error("usage: stage intended changes; --write; stage marker; commit; --check");
    const writing = args[0] === "--write";
    // A staged-tree operation is intentional. Never include an unstaged or
    // untracked source file silently. The marker itself may be regenerated.
    if (writing) {
      const changed = git("diff", "--name-only", "-z").toString("utf8").split("\0").filter(Boolean);
      const untracked = git("ls-files", "--others", "--exclude-standard", "-z").toString("utf8");
      if (changed.some((file) => file !== markerPath) || untracked)
        throw Error("stage_intended_changes_before_generation");
    }
    const tree = writing ? git("write-tree").toString("utf8").trim() : "HEAD";
    const marker = markerForManifest(git("ls-tree", "-r", "-z", tree));
    const expected = markerSource(marker);
    const destination = fileURLToPath(new URL("../" + markerPath, import.meta.url));
    if (writing) {
      writeFileSync(destination, expected, "utf8");
    } else {
      const committed = git("show", "HEAD:" + markerPath).toString("utf8");
      if (
        committed !== expected ||
        readFileSync(destination, "utf8").replace(/\r\n/g, "\n") !== expected
      )
        throw Error("marker_mismatch");
    }
    console.log(JSON.stringify({ marker, tree, mode: writing ? "write" : "check" }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "marker_failed");
    process.exitCode = 1;
  }
}
