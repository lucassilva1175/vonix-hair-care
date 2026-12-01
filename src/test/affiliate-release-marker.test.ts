import { describe, expect, it } from "vitest";
import { applyAffiliateReleaseMarker } from "@/lib/affiliate-release-marker.server";
import { AFFILIATE_RELEASE_MARKER } from "@/lib/affiliate-release-id.server";
describe("Affiliate server revision signal", () => {
  it.each([
    "/seja-afiliada",
    "/admin/afiliadas",
    "/acesso-equipe-afiliadas",
    "/consultar-candidatura",
    "/acompanhar-inscricao",
  ])("marks successful HTML GET and HEAD on %s", async (path) => {
    for (const method of ["GET", "HEAD"]) {
      const original = new Response(method === "GET" ? "synthetic shell" : null, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "private, no-store",
          "set-cookie": "synthetic=fixture; HttpOnly",
          "x-vonix-affiliate-release": "old",
        },
      });
      const r = applyAffiliateReleaseMarker(
        new Request("https://vonixhair.com" + path, { method }),
        original,
      );
      expect(r.headers.get("x-vonix-affiliate-release")).toBe(AFFILIATE_RELEASE_MARKER);
      expect(AFFILIATE_RELEASE_MARKER).toMatch(/^r42-[a-f0-9]{64}$/);
      expect(r.headers.get("set-cookie")).toBe(original.headers.get("set-cookie"));
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(await r.text()).toBe(method === "GET" ? "synthetic shell" : "");
    }
  });
  it.each([
    ["/checkout", "GET", 200, "text/html"],
    ["/", "GET", 200, "text/html"],
    ["/admin/afiliadas", "POST", 200, "text/html"],
    ["/admin/afiliadas", "GET", 500, "text/html"],
    ["/admin/afiliadas", "GET", 200, "application/json"],
    ["/api/internal/affiliate-mail-worker", "GET", 200, "text/html"],
  ] as const)("leaves %s %s %i %s unmarked", (path, method, status, mime) => {
    const original = new Response("fixture", { status, headers: { "content-type": mime } });
    expect(
      applyAffiliateReleaseMarker(
        new Request("https://vonixhair.com" + path, { method }),
        original,
      ),
    ).toBe(original);
    expect(original.headers.has("x-vonix-affiliate-release")).toBe(false);
  });
});
