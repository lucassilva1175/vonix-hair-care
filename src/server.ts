import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { withRequestErrorContext } from "./lib/affiliate-error-context.server";
import {
  applyPrivateServerFunctionHeaders,
  isPrivateServerFunctionPath,
} from "./lib/affiliate-rpc-privacy.server";
import { renderErrorPage } from "./lib/error-page";
import { blockedResponse, isBlockedCountry } from "./lib/bot-block";
import { applyAffiliatePrivatePageHeaders } from "./lib/affiliate-private-page-headers";
import { applyAffiliateReleaseMarker } from "./lib/affiliate-release-marker.server";
import {
  isAffiliateDocumentPath,
  isPrivateAffiliateDocumentPath,
} from "./lib/affiliate-document-privacy";
import {
  applyAffiliateMailWorkerHeaders,
  isAffiliateMailWorkerRequest,
  unsupportedAffiliateMailWorkerMethod,
} from "./lib/affiliate-mail-worker-http";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
function isAffiliateErrorSurface(request: Request): boolean {
  return (
    isAffiliateMailWorkerRequest(request) ||
    isAffiliateDocumentPath(new URL(request.url).pathname) ||
    isPrivateServerFunctionPath(new URL(request.url).pathname)
  );
}

async function normalizeCatastrophicSsrResponse(
  request: Request,
  response: Response,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  const captured = consumeLastCapturedError();
  if (isAffiliateErrorSurface(request)) {
    // Do not replay captured exceptions, provider payloads or request data.
    console.error("[vonix-affiliate] catastrophic-ssr-error");
  } else {
    console.error(captured ?? new Error(`h3 swallowed SSR error: ${body}`));
  }
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Impede que o site seja embutido em sites de terceiros (clique escondido) e limita recursos do aparelho; não afeta GTM, Clarity, Pixel nem a Appmax.
// A prévia do editor da Lovable embute o site, por isso o domínio dela fica liberado (e não se usa X-Frame-Options, que não aceita lista).
const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy":
    "frame-ancestors 'self' https://lovable.dev https://*.lovable.dev https://*.lovable.app https://*.lovableproject.com",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(self)",
};

function withSecurityHeaders(response: Response): Response {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS))
    if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
}

// Keep the existing public storefront behavior for early errors, while
// protecting affiliate documents and worker responses even before SSR dispatch.
function protectAffiliateEarlyResponse(request: Request, response: Response): Response {
  const protectedSurface =
    isAffiliateMailWorkerRequest(request) ||
    isPrivateServerFunctionPath(new URL(request.url).pathname) ||
    (["GET", "HEAD"].includes(request.method) &&
      isPrivateAffiliateDocumentPath(new URL(request.url).pathname));
  return applyPrivateServerFunctionHeaders(
    request,
    applyAffiliatePrivatePageHeaders(
      request,
      applyAffiliateMailWorkerHeaders(
        request,
        protectedSurface ? withSecurityHeaders(response) : response,
      ),
    ),
  );
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    if (isBlockedCountry(request.headers.get("cf-ipcountry")))
      return protectAffiliateEarlyResponse(request, blockedResponse());
    // Do not allow a missing framework method handler to fall through to
    // the public storefront. No unsupported request reaches mail processing.
    if (isAffiliateMailWorkerRequest(request)) {
      const unsupported = unsupportedAffiliateMailWorkerMethod(request.method);
      if (unsupported) return withSecurityHeaders(unsupported);
    }
    return withRequestErrorContext(isAffiliateErrorSurface(request), async () => {
      try {
        const handler = await getServerEntry();
        const response = applyAffiliateReleaseMarker(
          request,
          await handler.fetch(request, env, ctx),
        );
        return applyPrivateServerFunctionHeaders(
          request,
          applyAffiliatePrivatePageHeaders(
            request,
            applyAffiliateMailWorkerHeaders(
              request,
              withSecurityHeaders(
                isPrivateServerFunctionPath(new URL(request.url).pathname)
                  ? response
                  : await normalizeCatastrophicSsrResponse(request, response),
              ),
            ),
          ),
        );
      } catch (error) {
        if (isAffiliateErrorSurface(request)) {
          console.error("[vonix-affiliate] dispatch-exception");
        } else {
          console.error(error);
        }
        return protectAffiliateEarlyResponse(
          request,
          new Response(renderErrorPage(), {
            status: 500,
            headers: { "content-type": "text/html; charset=utf-8" },
          }),
        );
      }
    });
  },
};
