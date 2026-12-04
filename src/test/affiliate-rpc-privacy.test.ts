import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  commerceServerFunctions,
  PRIVATE_RPC_FAILURE_MESSAGE,
  isPrivateServerFunctionPath,
  applyPrivateServerFunctionHeaders,
} from "@/lib/affiliate-rpc-privacy.server";

const id = (file: string, name: string) =>
  createHash("sha256")
    .update(file + "--" + name + "_createServerFn_handler")
    .digest("hex");
const rpc = "/_serverFn/";
const affiliate = rpc + id("src/lib/affiliate-functions.ts", "submitSimpleAffiliateApplication");
const checkout = rpc + id("src/lib/checkout.functions.ts", "createPayment");
const req = (path: string, method = "GET", headers: HeadersInit = {}) =>
  new Request("https://vonix.invalid" + path, { method, headers });
const strict = (r: Response) => {
  expect(r.headers.get("referrer-policy")).toBe("no-referrer");
  expect(r.headers.get("cache-control")).toBe("private, no-store, max-age=0");
  expect(r.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
};

describe("server function privacy classification", () => {
  it("matches all fourteen pinned commerce functions without changing their responses", () => {
    const paths = Object.entries(commerceServerFunctions).flatMap(([file, names]) =>
      names.map((name) => rpc + id(file, name)),
    );
    expect(new Set(paths).size).toBe(14);
    for (const p of paths) {
      expect(isPrivateServerFunctionPath(p)).toBe(false);
      const r = new Response("synthetic commerce", { headers: { "cache-control": "no-store" } });
      expect(applyPrivateServerFunctionHeaders(req(p), r)).toBe(r);
    }
  });
  it.each([
    affiliate,
    rpc + "unknown",
    rpc,
    "/_serverFn",
    "/_SERVERFN/unknown",
    "/%5FserverFn/unknown",
    "/_serverFn/%ZZ",
    checkout + "/extra",
    checkout.replace("/_serverFn/", "/%5FserverFn/"),
    rpc + "cached-old-id",
    rpc + checkout.slice(rpc.length).toUpperCase(),
  ])("treats unclassified or affiliate RPC as private: %s", (p) => {
    expect(isPrivateServerFunctionPath(p)).toBe(true);
    const r = applyPrivateServerFunctionHeaders(req(p), new Response("synthetic"));
    strict(r);
  });
  it.each([
    "/",
    "/checkout",
    "/carrinho",
    "/seja-afiliada",
    "/_serverFn-preview/a",
    "/assets/index.js",
    "/api/internal/affiliate-mail-worker",
  ])("does not classify unrelated route %s", (p) => {
    const r = new Response("public");
    expect(isPrivateServerFunctionPath(p)).toBe(false);
    expect(applyPrivateServerFunctionHeaders(req(p), r)).toBe(r);
  });
  it("ignores spoofed headers and query parameters", () => {
    const r = applyPrivateServerFunctionHeaders(
      req(affiliate + "?path=/checkout", "POST", {
        referer: "https://vonix.invalid/checkout",
        "x-tsr-serverFn": "false",
      }),
      new Response("synthetic", { status: 401 }),
    );
    strict(r);
    expect(r.status).toBe(401);
  });
  it.each([200, 302, 400, 401, 403, 405, 429])(
    "preserves body, status and response headers: %s",
    async (status) => {
      const headers = new Headers({
        "content-type": "application/json",
        "x-tss-serialized": "true",
        allow: "POST",
        location: "/checkout",
      });
      headers.append("set-cookie", "synthetic_a=1; Path=/; HttpOnly");
      headers.append("set-cookie", "synthetic_b=2; Path=/; HttpOnly");
      const r = applyPrivateServerFunctionHeaders(
        req(affiliate, "POST"),
        new Response('{"synthetic":true}', { status, headers }),
      );
      strict(r);
      expect(r.status).toBe(status);
      expect(r.headers.get("x-tss-serialized")).toBe("true");
      expect(r.headers.get("allow")).toBe("POST");
      expect(r.headers.get("location")).toBe("/checkout");
      expect(r.headers.getSetCookie()).toEqual(headers.getSetCookie());
      expect(await r.text()).toBe('{"synthetic":true}');
    },
  );
  it.each([500, 502, 503, 504])(
    "redacts private RPC HTTP %s while preserving cookie and retry semantics",
    async (status) => {
      const headers = new Headers({
        "content-type": "application/json",
        "x-tss-serialized": "true",
        "x-tss-raw": "true",
        "content-encoding": "gzip",
        "x-debug-detail": "SYNTHETIC_PRIVATE",
        "retry-after": "60",
        "content-security-policy": "frame-ancestors 'self'",
      });
      headers.append("set-cookie", "synthetic_a=1; Path=/; HttpOnly");
      headers.append("set-cookie", "synthetic_b=2; Path=/; HttpOnly");
      const upstream = new Response("SYNTHETIC_PRIVATE", {
        status,
        statusText: "SYNTHETIC_PRIVATE",
        headers,
      });
      const r = applyPrivateServerFunctionHeaders(req(affiliate, "POST"), upstream);
      strict(r);
      expect(r.status).toBe(status);
      expect(r.statusText).not.toContain("SYNTHETIC_PRIVATE");
      expect(r.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      for (const name of ["x-tss-serialized", "x-tss-raw", "content-encoding", "x-debug-detail"])
        expect(r.headers.get(name)).toBeNull();
      expect(r.headers.getSetCookie()).toEqual(headers.getSetCookie());
      expect(r.headers.get("retry-after")).toBe("60");
      expect(r.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
      expect(await r.text()).toBe(PRIVATE_RPC_FAILURE_MESSAGE);
    },
  );
  it("does not read a potentially unbounded failure body and cancels it", async () => {
    let cancelled = false;
    const stream = new ReadableStream({
      cancel() {
        cancelled = true;
      },
    });
    const r = applyPrivateServerFunctionHeaders(
      req(affiliate),
      new Response(stream, { status: 500 }),
    );
    expect(await r.text()).toBe(PRIVATE_RPC_FAILURE_MESSAGE);
    expect(cancelled).toBe(true);
  });
  it("does not return a HEAD failure body or untrusted retry metadata", async () => {
    const r = applyPrivateServerFunctionHeaders(
      req(affiliate, "HEAD"),
      new Response(null, { status: 503, headers: { "retry-after": "SYNTHETIC_PRIVATE" } }),
    );
    strict(r);
    expect(r.headers.get("retry-after")).toBeNull();
    expect(await r.text()).toBe("");
  });
  it("leaves a known commerce failure unmodified", () => {
    const response = new Response("synthetic commerce failure", {
      status: 500,
      headers: { "x-tss-serialized": "true" },
    });
    expect(applyPrivateServerFunctionHeaders(req(checkout), response)).toBe(response);
  });

  it("preserves HEAD/204 bodylessness", async () => {
    const r = applyPrivateServerFunctionHeaders(
      req(affiliate, "HEAD"),
      new Response(null, { status: 204 }),
    );
    strict(r);
    expect(r.status).toBe(204);
    expect(await r.text()).toBe("");
  });
});
