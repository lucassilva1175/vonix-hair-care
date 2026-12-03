"use strict";
// Only the exact ID returned by this run's Docker create command is eligible.
async function cleanupOwnedContainer(
  docker,
  id,
  pause = (ms) => new Promise((r) => setTimeout(r, ms)),
) {
  if (!/^[a-f0-9]{64}$/.test(id ?? "")) return { cleaned: false, reason: "invalid_id" };
  const stop = docker(["stop", "--time", "5", id]);
  for (let attempt = 1; attempt <= 5; attempt++) {
    const list = docker(["ps", "-a", "--no-trunc", "--filter", "id=" + id, "--format", "{{.ID}}"]);
    if (list.status === 0 && typeof list.stdout === "string" && list.stdout.trim() === "") {
      return { cleaned: true, stopExit: stop.status, absenceVerified: true, attempts: attempt };
    }
    if (attempt < 5) await pause(250);
  }
  return { cleaned: false, stopExit: stop.status, absenceVerified: false };
}
module.exports = { cleanupOwnedContainer };
