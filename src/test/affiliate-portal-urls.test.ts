import { describe, expect, it } from "vitest";
import {
  AFFILIATE_PORTAL_ORIGIN,
  affiliatePortalPaths,
  affiliatePortalUrls,
  affiliateAuthDestination,
} from "@/lib/affiliate-portal-urls";
import { affiliateDocumentPaths } from "@/lib/affiliate-document-privacy";
import { affiliateDecisionEmail } from "@/lib/affiliate-email";
import { affiliatePrivateReceiptText } from "@/lib/affiliate-private-receipt";
import { PUBLIC_AFFILIATE_PAGE, PUBLIC_AFFILIATE_WHATSAPP_URL } from "@/lib/affiliate-public-share";

describe("trusted portal destination contract", () => {
  it("keeps the production origin and all five routes exact", () => {
    expect(AFFILIATE_PORTAL_ORIGIN).toBe("https://vonixhair.com");
    expect(affiliatePortalPaths).toEqual({
      recruitment: "/seja-afiliada",
      receipt: "/consultar-candidatura",
      status: "/acompanhar-inscricao",
      team: "/acesso-equipe-afiliadas",
      admin: "/admin/afiliadas",
    });
    expect(affiliateDocumentPaths).toEqual(Object.values(affiliatePortalPaths));
    for (const key of Object.keys(affiliatePortalPaths) as (keyof typeof affiliatePortalPaths)[]) {
      const u = new URL(affiliatePortalUrls[key]);
      expect(u.origin).toBe(AFFILIATE_PORTAL_ORIGIN);
      expect(u.pathname).toBe(affiliatePortalPaths[key]);
      expect(u.search + u.hash + u.username + u.password).toBe("");
    }
  });
  it("keeps owner and applicant authentication destinations distinct", () => {
    expect(affiliateAuthDestination("owner")).toBe("https://vonixhair.com/acesso-equipe-afiliadas");
    expect(affiliateAuthDestination("applicant")).toBe(
      "https://vonixhair.com/acompanhar-inscricao",
    );
  });
  it("preserves public sharing, rejected decision and receipt destinations", () => {
    expect(PUBLIC_AFFILIATE_PAGE).toBe(affiliatePortalUrls.recruitment);
    expect(new URL(PUBLIC_AFFILIATE_WHATSAPP_URL).searchParams.get("text")).toContain(
      affiliatePortalUrls.recruitment,
    );
    expect(affiliateDecisionEmail("recusada").text).toContain(affiliatePortalUrls.status);
    expect(affiliatePrivateReceiptText("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef", true)).toContain(
      affiliatePortalUrls.receipt,
    );
  });
  it("does not expose a mutable route or destination registry", () => {
    expect(Object.isFrozen(affiliatePortalPaths)).toBe(true);
    expect(Object.isFrozen(affiliatePortalUrls)).toBe(true);
    expect(Reflect.set(affiliatePortalUrls, "team", "https://example.invalid")).toBe(false);
    expect(affiliateAuthDestination("owner")).toBe(affiliatePortalUrls.team);
  });
});
