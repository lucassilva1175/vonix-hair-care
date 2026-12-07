import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const worker = vi.hoisted(() => ({ process: vi.fn() }));
vi.mock("@/lib/affiliate-applications.server", async (original) => ({
  ...(await original<typeof import("@/lib/affiliate-applications.server")>()),
  processAffiliateEmails: worker.process,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (config: unknown) => config,
}));
import { receiveAffiliateMailWorker } from "@/routes/api.internal.affiliate-mail-worker";
import { AFFILIATE_RELEASE_MARKER } from "@/lib/affiliate-release-id.server";
const secret = "synthetic-worker-secret-not-real";
const credential = (method = "POST", marker = AFFILIATE_RELEASE_MARKER) =>
  "VonixWorkerV2 " +
  createHmac("sha256", secret)
    .update("vonix-affiliate-worker:v2:" + method + ":" + marker)
    .digest("hex");
function request(
  auth?: string,
  method = "POST",
  release: string | null = AFFILIATE_RELEASE_MARKER,
) {
  return new Request("https://example.invalid/api/internal/affiliate-mail-worker", {
    method,
    headers: {
      ...(auth ? { authorization: auth } : {}),
      ...(release === null ? {} : { "x-vonix-worker-release": release }),
    },
  });
}
function privateResponse(response: Response) {
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(response.headers.get("x-robots-tag")).toContain("noindex");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
}
describe("C180 — authenticated notification worker boundary", () => {
  beforeEach(() => {
    vi.stubEnv("AFFILIATE_WORKER_SECRET", secret);
    worker.process.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());
  it("refuses missing, malformed or incorrect authorization and unsupported methods", async () => {
    for (const auth of [
      undefined,
      "Basic " + secret,
      "Bearer wrong",
      "Bearer " + secret,
      credential("HEAD"),
      credential("POST", "r77-" + "b".repeat(64)),
    ]) {
      const response = await receiveAffiliateMailWorker(request(auth));
      expect(response.status).toBe(401);
      privateResponse(response);
    }
    const method = await receiveAffiliateMailWorker(request("Bearer " + secret, "GET"));
    expect(method.status).toBe(405);
    expect(method.headers.get("allow")).toBe("POST, HEAD");
    privateResponse(method);
    expect(worker.process).not.toHaveBeenCalled();
  });
  it("fails closed if the configured secret is missing or too short", async () => {
    for (const value of ["", "short", "synthetic worker secret not real"]) {
      vi.stubEnv("AFFILIATE_WORKER_SECRET", value);
      const response = await receiveAffiliateMailWorker(request(credential()));
      expect(response.status).toBe(401);
      privateResponse(response);
    }
    expect(worker.process).not.toHaveBeenCalled();
  });
  it("runs a bounded batch only for valid authorization and returns aggregate counts", async () => {
    worker.process.mockResolvedValue({ sent: 2, failed: 1, configured: true });
    const response = await receiveAffiliateMailWorker(request(credential()));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-vonix-worker-release")).toBe(AFFILIATE_RELEASE_MARKER);
    privateResponse(response);
    expect(await response.json()).toEqual({ sent: 2, failed: 1, configured: true });
    expect(worker.process).toHaveBeenCalledExactlyOnceWith(5);
  });
  it("authenticates a HEAD probe without invoking mail processing", async () => {
    const denied = await receiveAffiliateMailWorker(request(undefined, "HEAD"));
    expect(denied.status).toBe(401);
    expect(denied.headers.get("x-vonix-worker-probe")).toBeNull();
    expect(denied.headers.get("x-vonix-worker-release")).toBeNull();
    const response = await receiveAffiliateMailWorker(request(credential("HEAD"), "HEAD"));
    expect(response.status).toBe(204);
    expect(response.headers.get("x-vonix-worker-probe")).toBe("authenticated-v2");
    expect(response.headers.get("x-vonix-worker-release")).toBe(AFFILIATE_RELEASE_MARKER);
    expect(await response.text()).toBe("");
    privateResponse(response);
    expect(worker.process).not.toHaveBeenCalled();
  });
  it("rejects a stale or absent revision before touching the mail queue", async () => {
    for (const release of [null, "r77-" + "0".repeat(64), "invalid"]) {
      const response = await receiveAffiliateMailWorker(request(credential(), "POST", release));
      expect(response.status).toBe(409);
      privateResponse(response);
      expect(response.headers.get("x-vonix-worker-release")).toBeNull();
    }
    expect(worker.process).not.toHaveBeenCalled();
  });
  it("rejects legacy authentication and a method-bound probe replay", async () => {
    for (const auth of ["Bearer " + secret, credential("HEAD")]) {
      const result = await receiveAffiliateMailWorker(request(auth, "POST"));
      expect(result.status).toBe(401);
      privateResponse(result);
    }
    expect(
      (await receiveAffiliateMailWorker(request(credential("HEAD"), "HEAD", null))).status,
    ).toBe(409);
    expect(worker.process).not.toHaveBeenCalled();
  });
  it("returns a generic private 503 without leaking provider errors", async () => {
    worker.process.mockRejectedValue(new Error("SYNTHETIC_PRIVATE_PROVIDER_DETAIL"));
    const response = await receiveAffiliateMailWorker(request(credential()));
    expect(response.status).toBe(503);
    privateResponse(response);
    expect(await response.text()).toBe("worker unavailable");
  });
});
