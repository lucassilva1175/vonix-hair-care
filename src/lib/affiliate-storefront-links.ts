import { AFFILIATE_PORTAL_ORIGIN } from "./affiliate-portal-urls";

// Official commerce site is independent of the recruitment origin.
// Only transform curated storefront paths. Not a general URL sanitizer.
const storefrontOrigin: string = "https://vonixhair.com";
const storefrontPath =
  /^\/(?:|loja|sobre|politica-de-privacidade|politica-de-frete|produto\/[a-z0-9-]+)$/;

export function affiliateStorefrontHref(href: string): string {
  if (AFFILIATE_PORTAL_ORIGIN === storefrontOrigin || !storefrontPath.test(href)) return href;
  return storefrontOrigin + href;
}
