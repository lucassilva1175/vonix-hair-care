import { createHash } from "node:crypto";
import { PRIVATE_RPC_FAILURE_MESSAGE } from "./affiliate-function-errors";
export { PRIVATE_RPC_FAILURE_MESSAGE } from "./affiliate-function-errors";

/**
 * The pinned TanStack production compiler hashes relative source path and
 * generated handler name. Keep only the verified existing commerce functions
 * outside the conservative RPC privacy boundary. New or unknown IDs default
 * to private diagnostics; never infer classification from caller headers.
 *
 * This is NOT authentication or authorization. The original dispatcher and
 * its validators, CSRF, sessions and rate limits remain authoritative.
 */
export const commerceServerFunctions = {
  "src/lib/reviews.functions.ts": ["listReviews", "reviewSummary", "submitReview"],
  "src/lib/painel.functions.ts": ["getPedido", "getPainel"],
  "src/lib/checkout.functions.ts": [
    "lookupCoupon",
    "quoteShipping",
    "getOrderStatus",
    "createPayment",
    "getPaymentConfig",
  ],
  "src/lib/address.functions.ts": ["lookupAddress"],
  "src/lib/leads.functions.ts": ["registerCartLead", "registerLead", "registerWhatsappLead"],
} as const;

const base = "/_serverFn/";
const commerceIds = new Set(
  Object.entries(commerceServerFunctions).flatMap(([file, names]) =>
    names.map((name) =>
      createHash("sha256")
        .update(file + "--" + name + "_createServerFn_handler")
        .digest("hex"),
    ),
  ),
);

export function isPrivateServerFunctionPath(pathname: string): boolean {
  // An exact known production commerce ID is the only diagnostic exception.
  // Do not grant it to alternate encodings, suffixes or malformed paths.
  if (pathname.startsWith(base) && commerceIds.has(pathname.slice(base.length))) return false;
  const isRpc = (p: string) => {
    const normalized = p.toLowerCase();
    return (
      normalized === base.toLowerCase().slice(0, -1) || normalized.startsWith(base.toLowerCase())
    );
  };
  if (isRpc(pathname)) return true;
  try {
    return isRpc(decodeURIComponent(pathname));
  } catch {
    return false;
  }
}

/** Do not forward arbitrary provider/framework failure bodies or serialization metadata.
 * The pinned client throws on non-OK text responses; success and 4xx stay intact.
 * An HTTP 5xx does not establish whether a mutation was committed.
 */
function sanitizePrivateRpcFailure(request: Request, response: Response): Response {
  if (response.status < 500) return response;
  const headers = new Headers({ "content-type": "text/plain; charset=utf-8" });
  for (const name of ["content-security-policy", "permissions-policy"]) {
    const value = response.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  for (const cookie of response.headers.getSetCookie()) headers.append("set-cookie", cookie);
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter !== null && /^\d{1,6}$/.test(retryAfter)) headers.set("retry-after", retryAfter);
  // Discard rather than decode a possibly large or sensitive upstream stream.
  if (response.body && !response.body.locked) void response.body.cancel().catch(() => {});
  return new Response(request.method === "HEAD" ? null : PRIVATE_RPC_FAILURE_MESSAGE, {
    status: response.status,
    headers,
  });
}

export function applyPrivateServerFunctionHeaders(request: Request, response: Response): Response {
  if (!isPrivateServerFunctionPath(new URL(request.url).pathname)) return response;
  const sanitized = sanitizePrivateRpcFailure(request, response);
  const out = new Response(sanitized.body, sanitized);
  out.headers.set("referrer-policy", "no-referrer");
  out.headers.set("cache-control", "private, no-store, max-age=0");
  out.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  return out;
}
