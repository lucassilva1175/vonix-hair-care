import { createHmac } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { env } from "@/lib/env.server";
import { AFFILIATE_RELEASE_MARKER } from "@/lib/affiliate-release-id.server";
import { secureEqual, processAffiliateEmails } from "@/lib/affiliate-applications.server";

import {
  affiliateMailWorkerPrivateHeaders as privateHeaders,
  unsupportedAffiliateMailWorkerMethod,
} from "@/lib/affiliate-mail-worker-http";

export async function receiveAffiliateMailWorker(request: Request): Promise<Response> {
  const unsupported = unsupportedAffiliateMailWorkerMethod(request.method);
  if (unsupported) return unsupported;
  const secret = env("AFFILIATE_WORKER_SECRET");
  const header = request.headers.get("authorization");
  // The legacy worker accepts only Bearer. A distinct scheme prevents a v2
  // request from being processed by that worker after a mid-flight rollback.
  const expected = secret
    ? "VonixWorkerV2 " +
      createHmac("sha256", secret)
        .update("vonix-affiliate-worker:v2:" + request.method + ":" + AFFILIATE_RELEASE_MARKER)
        .digest("hex")
    : "";
  if (
    !secret ||
    secret.length < 24 ||
    /\s/.test(secret) ||
    !header ||
    !secureEqual(header, expected)
  ) {
    return new Response("unauthorized", { status: 401, headers: privateHeaders });
  }
  if (request.headers.get("x-vonix-worker-release") !== AFFILIATE_RELEASE_MARKER) {
    return new Response("worker revision mismatch", { status: 409, headers: privateHeaders });
  }
  // An authenticated HEAD confirms the deployment and secret without claiming
  // any mail, reading applicant data or contacting the provider.
  if (request.method === "HEAD") {
    return new Response(null, {
      status: 204,
      headers: {
        ...privateHeaders,
        "x-vonix-worker-probe": "authenticated-v2",
        "x-vonix-worker-release": AFFILIATE_RELEASE_MARKER,
      },
    });
  }
  try {
    const result = await processAffiliateEmails(5);
    return Response.json(result, {
      headers: { ...privateHeaders, "x-vonix-worker-release": AFFILIATE_RELEASE_MARKER },
    });
  } catch {
    return new Response("worker unavailable", { status: 503, headers: privateHeaders });
  }
}

export const Route = createFileRoute("/api/internal/affiliate-mail-worker")({
  server: {
    handlers: {
      POST: ({ request }) => receiveAffiliateMailWorker(request),
      HEAD: ({ request }) => receiveAffiliateMailWorker(request),
      GET: ({ request }) => receiveAffiliateMailWorker(request),
      OPTIONS: ({ request }) => receiveAffiliateMailWorker(request),
    },
  },
});
