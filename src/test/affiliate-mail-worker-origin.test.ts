import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { isPrivateAffiliateErrorContext } from "@/lib/affiliate-error-context.server";
const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  blocked: vi.fn(),
  errorPage: vi.fn(),
  captured: vi.fn(),
}));
vi.mock("@tanstack/react-start/server-entry", () => ({
  default: { fetch: mocks.dispatch },
}));
vi.mock("@/lib/error-capture", () => ({ consumeLastCapturedError: mocks.captured }));
vi.mock("@/lib/error-page", () => ({ renderErrorPage: mocks.errorPage }));
vi.mock("@/lib/bot-block", () => ({
  isBlockedCountry: mocks.blocked,
  blockedResponse: () => new Response("blocked", { status: 403 }),
}));
import server from "../server";

const path = "/api/internal/affiliate-mail-worker";
const req = (method: string, suffix = path) =>
  new Request("https://vonixhair.com" + suffix, { method });

describe("Affiliate notification boundary through actual server entry", () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.blocked.mockReset().mockReturnValue(false);
    mocks.errorPage.mockReset().mockReturnValue("generic error page");
    mocks.captured.mockReset().mockReturnValue(undefined);
  });
  it.each(["GET", "OPTIONS", "PUT", "PATCH", "DELETE"])(
    "rejects %s before framework dispatch",
    async (method) => {
      const res = await server.fetch(req(method), {}, {});
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST, HEAD");
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
      expect(mocks.dispatch).not.toHaveBeenCalled();
    },
  );
  it.each(["POST", "HEAD"])(
    "preserves the framework's private authorization response for %s",
    async (method) => {
      mocks.dispatch.mockResolvedValue(new Response(null, { status: 401 }));
      const res = await server.fetch(req(method), {}, {});
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
      expect(mocks.dispatch).toHaveBeenCalledTimes(1);
    },
  );
  it("protects a framework failure without leaking its body or exception", async () => {
    mocks.dispatch.mockResolvedValue(
      Response.json({ unhandled: true, message: "HTTPError" }, { status: 500 }),
    );
    const res = await server.fetch(req("POST"), {}, {});
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(await res.text()).toBe("generic error page");
  });
  it("does not intercept the public checkout, landing or similarly named route", async () => {
    for (const target of ["/checkout", "/seja-afiliada", path + "-other"]) {
      mocks.dispatch.mockResolvedValueOnce(
        new Response("public", { headers: { "cache-control": "public,max-age=60" } }),
      );
      const res = await server.fetch(req("GET", target), {}, {});
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("public,max-age=60");
      expect(res.headers.get("x-robots-tag")).toBeNull();
    }
    expect(mocks.dispatch).toHaveBeenCalledTimes(3);
  });
  it.each([
    "/consultar-candidatura",
    "/acompanhar-inscricao",
    "/acesso-equipe-afiliadas",
    "/admin/afiliadas",
    "/ADMIN%2Fafiliadas/",
    "/api/internal/affiliate-mail-worker",
  ])("protects early regional rejection on %s for GET and HEAD", async (route) => {
    mocks.blocked.mockReturnValue(true);
    for (const method of ["GET", "HEAD"]) {
      const response = await server.fetch(req(method, route), {}, {});
      expect(response.status).toBe(403);
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
      expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
      expect(response.headers.get("content-security-policy")).toContain("frame-ancestors");
    }
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
  it.each([
    "/consultar-candidatura",
    "/acompanhar-inscricao",
    "/acesso-equipe-afiliadas",
    "/admin/afiliadas",
    path,
  ])("protects catastrophic dispatch failure on %s", async (route) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mocks.dispatch.mockRejectedValueOnce(new Error("synthetic failure"));
      const response = await server.fetch(req("HEAD", route), {}, {});
      expect(response.status).toBe(500);
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
      expect(response.headers.get("cache-control")).toContain("private, no-store");
      expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
      expect(response.headers.get("content-security-policy")).toContain("frame-ancestors");
    } finally {
      log.mockRestore();
    }
  });
  it.each([
    "/seja-afiliada",
    "/consultar-candidatura",
    "/acompanhar-inscricao",
    "/acesso-equipe-afiliadas",
    "/ADMIN%2Fafiliadas/",
    path,
  ])("logs only fixed error categories on %s", async (route) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const sensitive = new Error("SYNTHETIC_PRIVATE_MARKER", {
      cause: new Error("SYNTHETIC_CAUSE"),
    });
    const method = route === path ? "POST" : "GET";
    try {
      mocks.dispatch.mockRejectedValueOnce(sensitive);
      const failed = await server.fetch(req(method, route + "?opaque=SYNTHETIC_QUERY"), {}, {});
      expect(failed.status).toBe(500);
      expect(await failed.text()).toBe("generic error page");
      expect(log.mock.calls).toEqual([["[vonix-affiliate] dispatch-exception"]]);
      log.mockClear();
      mocks.captured.mockReturnValueOnce(sensitive);
      mocks.dispatch.mockResolvedValueOnce(
        Response.json(
          { unhandled: true, message: "HTTPError", detail: "SYNTHETIC_BODY" },
          { status: 500 },
        ),
      );
      const swallowed = await server.fetch(req(method, route), {}, {});
      expect(swallowed.status).toBe(500);
      expect(await swallowed.text()).toBe("generic error page");
      expect(mocks.captured).toHaveBeenCalledOnce();
      expect(log.mock.calls).toEqual([["[vonix-affiliate] catastrophic-ssr-error"]]);
    } finally {
      log.mockRestore();
    }
  });
  it("keeps existing storefront diagnostic behavior outside the affiliate routes", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("synthetic storefront failure");
    try {
      mocks.dispatch.mockRejectedValueOnce(error);
      expect((await server.fetch(req("GET", "/checkout"), {}, {})).status).toBe(500);
      expect(log.mock.calls).toEqual([[error]]);
      log.mockClear();
      mocks.captured.mockReturnValueOnce(error);
      mocks.dispatch.mockResolvedValueOnce(
        Response.json({ unhandled: true, message: "HTTPError" }, { status: 500 }),
      );
      expect((await server.fetch(req("GET", "/checkout"), {}, {})).status).toBe(500);
      expect(log.mock.calls).toEqual([[error]]);
    } finally {
      log.mockRestore();
    }
  });
  it.each(["submitSimpleAffiliateApplication", "getAffiliateStatusByCode", "unknown"])(
    "protects RPC %s before framework dispatch and on failures",
    async (name) => {
      const route =
        "/_serverFn/" +
        createHash("sha256")
          .update("src/lib/affiliate-functions.ts--" + name + "_createServerFn_handler")
          .digest("hex");
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        mocks.dispatch.mockImplementationOnce(async () => {
          await Promise.resolve();
          expect(isPrivateAffiliateErrorContext()).toBe(true);
          return new Response("synthetic RPC response", {
            status: 401,
            headers: { "x-tss-serialized": "true" },
          });
        });
        const success = await server.fetch(req("POST", route), {}, {});
        expect(success.status).toBe(401);
        expect(success.headers.get("referrer-policy")).toBe("no-referrer");
        expect(success.headers.get("cache-control")).toContain("no-store");
        expect(success.headers.get("x-tss-serialized")).toBe("true");
        expect(await success.text()).toBe("synthetic RPC response");
        expect(isPrivateAffiliateErrorContext()).toBe(false);
        mocks.dispatch.mockRejectedValueOnce(new Error("SYNTHETIC_RPC_PRIVATE"));
        const failure = await server.fetch(req("POST", route), {}, {});
        expect(failure.status).toBe(500);
        expect(failure.headers.get("referrer-policy")).toBe("no-referrer");
        expect(log.mock.calls).toEqual([["[vonix-affiliate] dispatch-exception"]]);
        mocks.blocked.mockReturnValue(true);
        const denied = await server.fetch(req("POST", route), {}, {});
        expect(denied.status).toBe(403);
        expect(denied.headers.get("referrer-policy")).toBe("no-referrer");
        expect(mocks.dispatch).toHaveBeenCalledTimes(2);
      } finally {
        log.mockRestore();
      }
    },
  );
  it("preserves known checkout RPC diagnostics and response semantics", async () => {
    const route =
      "/_serverFn/" +
      createHash("sha256")
        .update("src/lib/checkout.functions.ts--createPayment_createServerFn_handler")
        .digest("hex");
    mocks.dispatch.mockImplementationOnce(async () => {
      await Promise.resolve();
      expect(isPrivateAffiliateErrorContext()).toBe(false);
      return new Response("synthetic checkout", { headers: { "cache-control": "no-store" } });
    });
    const response = await server.fetch(req("POST", route), {}, {});
    expect(response.status).toBe(200);
    expect(response.headers.get("referrer-policy")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("synthetic checkout");
  });

  it("preserves public storefront early errors without adding affiliate-specific policy", async () => {
    mocks.blocked.mockReturnValue(true);
    for (const route of ["/", "/checkout", "/admin/afiliadas-preview"]) {
      const response = await server.fetch(req("GET", route), {}, {});
      expect(response.status).toBe(403);
      expect(response.headers.get("referrer-policy")).toBeNull();
      expect(response.headers.get("x-robots-tag")).toBeNull();
    }
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
  it.each(["GET", "HEAD"])(
    "keeps recruitment public but protects its referrer on early %s errors",
    async (method) => {
      mocks.blocked.mockReturnValue(true);
      const response = await server.fetch(req(method, "/seja-afiliada"), {}, {});
      expect(response.status).toBe(403);
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
      expect(response.headers.get("x-robots-tag")).toBeNull();
      expect(mocks.dispatch).not.toHaveBeenCalled();
    },
  );
  it("preserves pre-existing country blocking and does not process requests", async () => {
    mocks.blocked.mockReturnValue(true);
    const res = await server.fetch(req("GET"), {}, {});
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });
});
