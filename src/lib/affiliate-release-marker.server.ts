import { isAffiliateDocumentPath } from "./affiliate-document-privacy";
import { AFFILIATE_RELEASE_MARKER } from "./affiliate-release-id.server";

/** Public, non-secret deployment signal, not remote code attestation. */
export function applyAffiliateReleaseMarker(request: Request, response: Response): Response {
  if (
    !["GET", "HEAD"].includes(request.method) ||
    !isAffiliateDocumentPath(new URL(request.url).pathname) ||
    response.status !== 200 ||
    !/^text\/html(?:;|$)/i.test(response.headers.get("content-type") ?? "")
  )
    return response;
  const result = new Response(response.body, response);
  result.headers.set("X-Vonix-Affiliate-Release", AFFILIATE_RELEASE_MARKER);
  return result;
}
