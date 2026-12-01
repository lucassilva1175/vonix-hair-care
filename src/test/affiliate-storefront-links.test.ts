import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/affiliate-portal-urls", () => ({
  AFFILIATE_PORTAL_ORIGIN: "https://vonix-qa.invalid",
}));
import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";

describe("storefront destinations from an isolated portal", () => {
  it.each([
    "/",
    "/loja",
    "/sobre",
    "/politica-de-privacidade",
    "/politica-de-frete",
    "/produto/botox-vonix",
    "/produto/kit-banana-e-mel",
  ])("keeps curated commerce links on the official host: %s", (p) => {
    expect(affiliateStorefrontHref(p)).toBe("https://vonixhair.com" + p);
  });
  it.each([
    "/seja-afiliada",
    "/consultar-candidatura",
    "/acompanhar-inscricao",
    "/acesso-equipe-afiliadas",
    "#inscricao",
    "https://example.invalid/reference",
    "/produto/../checkout",
    "/produto/foo?next=other",
    "//example.invalid",
    "/checkout",
  ])("does not reclassify other paths or external curated references: %s", (p) => {
    expect(affiliateStorefrontHref(p)).toBe(p);
  });
});
