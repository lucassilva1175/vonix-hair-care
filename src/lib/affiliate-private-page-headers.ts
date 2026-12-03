/** All affiliate documents suppress referrers, including public recruitment.
 * Only the four private surfaces receive no-store and noindex; recruitment
 * keeps its existing cache and indexing policy.
 */
import {
  isAffiliateDocumentPath,
  isPrivateAffiliateDocumentPath,
} from "./affiliate-document-privacy";

export function applyAffiliatePrivatePageHeaders(request: Request, response: Response): Response {
  if (request.method !== "GET" && request.method !== "HEAD") return response;
  const pathname = new URL(request.url).pathname;
  if (!isAffiliateDocumentPath(pathname)) return response;
  // Reuse body/status and preserve existing Set-Cookie and security headers.
  const result = new Response(response.body, response);
  result.headers.set("Referrer-Policy", "no-referrer");
  if (isPrivateAffiliateDocumentPath(pathname)) {
    result.headers.set("Cache-Control", "private, no-store, max-age=0");
    result.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return result;
}
