import { affiliatePortalPaths } from "./affiliate-portal-urls";
/** Recruitment and private team documents must not share a browsing realm
 * with commerce marketing or session-replay scripts. Match only our own paths. */
export const affiliateDocumentPaths = [
  affiliatePortalPaths.recruitment,
  affiliatePortalPaths.receipt,
  affiliatePortalPaths.status,
  affiliatePortalPaths.team,
  affiliatePortalPaths.admin,
] as const;

/** Telas da equipe com dados de clientes: Clarity (que grava a tela), Meta e Google também não entram nelas. */
export const teamPanelPaths = ["/painel", "/jornada", "/admin/resultados"] as const;
const untrackedPaths = [...affiliateDocumentPaths, ...teamPanelPaths] as const;

function normalizeAffiliatePath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname).replace(/\/+$/, "").toLowerCase();
  } catch {
    return null;
  }
}

export function isAffiliateDocumentPath(pathname: string): boolean {
  const normalized = normalizeAffiliatePath(pathname);
  return normalized !== null && (affiliateDocumentPaths as readonly string[]).includes(normalized);
}

/** Every page that must stay free of third-party trackers: affiliate documents and the team panels. */
export function isUntrackedPath(pathname: string): boolean {
  const normalized = normalizeAffiliatePath(pathname);
  return normalized !== null && (untrackedPaths as readonly string[]).includes(normalized);
}

/** Recruitment is public, but candidate and team documents are never cacheable. */
export function isPrivateAffiliateDocumentPath(pathname: string): boolean {
  const normalized = normalizeAffiliatePath(pathname);
  return (
    normalized !== null &&
    normalized !== affiliatePortalPaths.recruitment &&
    (affiliateDocumentPaths as readonly string[]).includes(normalized)
  );
}

/** The same path policy in a trusted inline bootstrap, before hydration.
 * Only constant first-party routes are serialized, never URL/user content. */
export const affiliateDocumentCheckScript =
  "(function(){try{return " +
  JSON.stringify(untrackedPaths) +
  ".indexOf(decodeURIComponent(location.pathname).replace(/\\/+$/,'').toLowerCase())!==-1}catch(e){return false}})()";

/** Snapshot the initial browser document, not the current SPA route. */
const initialBrowserDocumentIsolated =
  typeof window === "undefined" ? null : isUntrackedPath(window.location.pathname);

export function affiliateDocumentNeedsReload(
  pathname: string,
  initial: boolean | null = initialBrowserDocumentIsolated,
) {
  return initial !== null && isUntrackedPath(pathname) !== initial;
}

export function affiliateTrackersAllowed(
  pathnames: readonly string[],
  initial: boolean | null = initialBrowserDocumentIsolated,
) {
  return initial !== true && !pathnames.some(isUntrackedPath);
}
