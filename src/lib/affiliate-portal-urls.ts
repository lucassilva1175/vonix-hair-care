/** Trusted build-time portal destination. Never derive server-issued links from
 * Host, Referer, query parameters or a caller-supplied redirect.
 * A new origin requires a reviewed release and Auth allowlist/ingress acceptance.
 * Keep official product/catalog links on the storefront, not this contract.
 */
export const AFFILIATE_PORTAL_ORIGIN = "https://vonixhair.com";

export const affiliatePortalPaths = Object.freeze({
  recruitment: "/seja-afiliada",
  receipt: "/consultar-candidatura",
  status: "/acompanhar-inscricao",
  team: "/acesso-equipe-afiliadas",
  admin: "/admin/afiliadas",
} as const);

export const affiliatePortalUrls = Object.freeze({
  recruitment: AFFILIATE_PORTAL_ORIGIN + affiliatePortalPaths.recruitment,
  receipt: AFFILIATE_PORTAL_ORIGIN + affiliatePortalPaths.receipt,
  status: AFFILIATE_PORTAL_ORIGIN + affiliatePortalPaths.status,
  team: AFFILIATE_PORTAL_ORIGIN + affiliatePortalPaths.team,
  admin: AFFILIATE_PORTAL_ORIGIN + affiliatePortalPaths.admin,
});

export function affiliateAuthDestination(purpose: "owner" | "applicant"): string {
  return purpose === "owner" ? affiliatePortalUrls.team : affiliatePortalUrls.status;
}
