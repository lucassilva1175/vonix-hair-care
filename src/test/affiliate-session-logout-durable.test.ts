import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const c = vi.hoisted(() => ({
  getCookie: vi.fn(),
  setCookie: vi.fn(),
  deleteCookie: vi.fn(),
  getRequest: vi.fn(),
  db: vi.fn(),
  rate: vi.fn(),
}));
vi.mock("@tanstack/react-start/server", () => c);
vi.mock("@/lib/affiliate-database.server", () => ({ affiliateDatabaseConfig: c.db }));
vi.mock("@/lib/affiliate-throttle.server", () => ({
  affiliateRateLimitAllowed: c.rate,
  consumeAffiliateRateLimit: c.rate,
}));
import {
  affiliateAdminSessionAuthorized,
  affiliateAdminSessionValid,
  affiliateAdminMayErase,
  prepareAffiliateAdminSessionReplacement,
  affiliateLegacyAdminSessionAuthorized,
  createAffiliateAdminSession,
  destroyAffiliateAdminSession,
} from "@/lib/affiliate-admin-session.server";
import {
  createAffiliateMemberSession,
  affiliateMemberSessionProof,
  affiliateMemberSessionNotRevoked,
} from "@/lib/affiliate-member-session.server";
import { affiliateActivatedOwnerStillAuthorized } from "@/lib/affiliate-owner-activation.server";

const root = "https://dedicated-db.example.invalid";
const email = "qa-owner@example.invalid";
const activatedAt = "2026-11-10T12:00:00+00:00";
const legacy = "__Host-vonix-affiliates-admin";
const member = "__Host-vonix-affiliate-member";
const cookies = new Map<string, string>();
const revoked = new Map<string, string>();
let unavailable = false,
  rotation = false,
  responseOverride: unknown = undefined;
const calls: { path: string; body: unknown }[] = [];

async function mint(kind: "legacy" | "member") {
  expect(
    await (kind === "legacy"
      ? createAffiliateAdminSession()
      : createAffiliateMemberSession({ email, role: "owner" })),
  ).toBe(true);
  return cookies.get(kind === "legacy" ? legacy : member)!;
}
function alternateSignatureEncoding(token: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const i = alphabet.indexOf(token.at(-1)!);
  expect(i % 4).toBe(0);
  return token.slice(0, -1) + alphabet[i + 1];
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AFFILIATE_ADMIN_SESSION_SECRET", "unit-session-secret-min-32-characters-2026");
  vi.stubEnv("AFFILIATE_ADMIN_PASSWORD", "unit-long-admin-password");
  vi.stubEnv("AFFILIATE_ADMIN_TOTP_SECRET", "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  vi.stubEnv("NODE_ENV", "test");
  cookies.clear();
  revoked.clear();
  calls.length = 0;
  unavailable = false;
  rotation = false;
  responseOverride = undefined;
  c.getRequest.mockReturnValue({
    url: "https://vonixhair.com/admin/afiliadas",
    headers: new Headers({ origin: "https://vonixhair.com" }),
  });
  c.getCookie.mockImplementation((name: string) => cookies.get(name));
  c.setCookie.mockImplementation((name: string, token: string) => cookies.set(name, token));
  c.deleteCookie.mockImplementation((name: string) => cookies.delete(name));
  c.db.mockReturnValue({
    url: root,
    headers: { apikey: "synthetic-only", "content-type": "application/json" },
  });
  c.rate.mockResolvedValue(true);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      const url = new URL(input);
      expect(url.origin).toBe(root);
      expect(init.redirect).toBe("manual");
      const body = init.body ? JSON.parse(String(init.body)) : null;
      calls.push({ path: url.pathname, body });
      if (unavailable) return Response.json({ error: "unavailable" }, { status: 503 });
      if (
        url.pathname.endsWith("/vonix_affiliate_session_not_revoked") ||
        url.pathname.endsWith("/vonix_affiliate_revoke_session")
      ) {
        expect(init.method).toBe("POST");
        expect(Object.keys(body).sort()).toEqual(["p_expires_at", "p_fingerprint"]);
        expect(body.p_fingerprint).toMatch(/^[a-f0-9]{64}$/);
        expect(Date.parse(body.p_expires_at)).toBeGreaterThan(Date.now());
        expect(JSON.stringify(body)).not.toContain(email);
        if (responseOverride !== undefined) return Response.json(responseOverride);
        if (url.pathname.endsWith("/vonix_affiliate_revoke_session")) {
          revoked.set(body.p_fingerprint, body.p_expires_at);
          return Response.json(true);
        }
        return Response.json(!revoked.has(body.p_fingerprint));
      }
      if (url.pathname.endsWith("/vonix_affiliate_admin_invites")) {
        return Response.json([
          {
            email,
            role: "owner",
            password_set_at: activatedAt,
            ever_activated_at: activatedAt,
            must_rotate_password: rotation,
          },
        ]);
      }
      throw Error("Unexpected synthetic upstream");
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Durable server-side logout of signed affiliate admin sessions", () => {
  it("denies two valid cookies rather than inheriting privileges from either identity", async () => {
    await mint("legacy");
    await mint("member");
    const count = calls.length;
    expect(affiliateAdminSessionValid()).toBe(false);
    expect(affiliateAdminMayErase()).toBe(false);
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
    expect(await affiliateActivatedOwnerStillAuthorized()).toBe(false);
    expect(calls.length).toBe(count);
    expect(await destroyAffiliateAdminSession()).toBe(true);
    expect(revoked.size).toBe(2);
  });
  it.each(["legacy", "member"] as const)(
    "replaces both former tokens before issuing a new %s session",
    async (kind) => {
      const previousLegacy = await mint("legacy"),
        previousMember = await mint("member");
      expect(await prepareAffiliateAdminSessionReplacement(kind)).toBe(true);
      expect(revoked.size).toBe(2);
      expect(cookies.has(kind === "legacy" ? member : legacy)).toBe(false);
      const fresh = await mint(kind);
      expect(await affiliateAdminSessionAuthorized()).toBe(true);
      cookies.clear();
      cookies.set(legacy, previousLegacy);
      expect(await affiliateAdminSessionAuthorized()).toBe(false);
      cookies.clear();
      cookies.set(member, previousMember);
      expect(await affiliateAdminSessionAuthorized()).toBe(false);
      cookies.clear();
      cookies.set(kind === "legacy" ? legacy : member, fresh);
      expect(await affiliateAdminSessionAuthorized()).toBe(true);
    },
  );
  it("does not admit a replacement if revocation fails and clears both browser cookies", async () => {
    await mint("legacy");
    await mint("member");
    unavailable = true;
    expect(await prepareAffiliateAdminSessionReplacement("member")).toBe(false);
    expect(cookies.size).toBe(0);
    expect(revoked.size).toBe(0);
  });

  it.each(["legacy", "member"] as const)(
    "rejects a copied %s cookie after confirmed logout; a fresh session works",
    async (kind) => {
      const name = kind === "legacy" ? legacy : member;
      const old = await mint(kind);
      expect(await affiliateAdminSessionAuthorized()).toBe(true);
      expect(await destroyAffiliateAdminSession()).toBe(true);
      expect(cookies.size).toBe(0);
      expect(revoked.size).toBe(1);
      cookies.set(name, old);
      expect(await affiliateAdminSessionAuthorized()).toBe(false);
      const newToken = await mint(kind);
      expect(newToken).not.toBe(old);
      expect(await affiliateAdminSessionAuthorized()).toBe(true);
      expect(JSON.stringify(calls)).not.toContain(old);
    },
  );
  it.each(["legacy", "member"] as const)(
    "blocks equivalent signature encodings for %s sessions",
    async (kind) => {
      const name = kind === "legacy" ? legacy : member,
        old = await mint(kind),
        alias = alternateSignatureEncoding(old);
      cookies.set(name, alias);
      expect(await affiliateAdminSessionAuthorized()).toBe(true);
      cookies.set(name, old);
      expect(await destroyAffiliateAdminSession()).toBe(true);
      cookies.set(name, alias);
      expect(await affiliateAdminSessionAuthorized()).toBe(false);
    },
  );
  it("revokes both independent cookies and does not authorize via the other cookie", async () => {
    const a = await mint("legacy"),
      b = await mint("member");
    expect(await destroyAffiliateAdminSession()).toBe(true);
    expect(revoked.size).toBe(2);
    cookies.set(legacy, a);
    expect(await affiliateLegacyAdminSessionAuthorized()).toBe(false);
    cookies.delete(legacy);
    cookies.set(member, b);
    expect(await affiliateMemberSessionNotRevoked()).toBe(false);
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
    expect(await affiliateActivatedOwnerStillAuthorized()).toBe(false);
  });
  it("denies authorization during storage outage and reports logout unconfirmed while clearing local cookies", async () => {
    const old = await mint("member");
    unavailable = true;
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
    expect(await affiliateActivatedOwnerStillAuthorized()).toBe(false);
    expect(await destroyAffiliateAdminSession()).toBe(false);
    expect(cookies.size).toBe(0);
    expect(revoked.size).toBe(0);
    expect(JSON.stringify(calls)).not.toContain(old);
  });
  it.each([false, null, "true", { ok: true }, [true]])(
    "fails closed for nonliteral true response: %j",
    async (value) => {
      await mint("legacy");
      responseOverride = value;
      expect(await affiliateAdminSessionAuthorized()).toBe(false);
      expect(await destroyAffiliateAdminSession()).toBe(false);
    },
  );
  it("does not contact storage for absent or malformed cookies", async () => {
    expect(await destroyAffiliateAdminSession()).toBe(true);
    cookies.set(member, "invalid");
    cookies.set(legacy, "invalid");
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
    expect(await destroyAffiliateAdminSession()).toBe(true);
    expect(calls).toHaveLength(0);
  });
  it("owner activation requires an unrevoked session and no mandatory password rotation", async () => {
    await mint("member");
    expect(await affiliateActivatedOwnerStillAuthorized()).toBe(true);
    rotation = true;
    expect(await affiliateActivatedOwnerStillAuthorized()).toBe(false);
    rotation = false;
    const proof = affiliateMemberSessionProof()!;
    revoked.set(proof.fingerprint, proof.expiresAt);
    const prior = calls.length;
    expect(await affiliateActivatedOwnerStillAuthorized()).toBe(false);
    expect(calls.slice(prior).map((x) => x.path)).toEqual([
      "/rest/v1/rpc/vonix_affiliate_session_not_revoked",
    ]);
  });
  it("fails closed without dedicated configuration", async () => {
    await mint("member");
    c.db.mockReturnValue(null);
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
    expect(await destroyAffiliateAdminSession()).toBe(false);
    expect(
      calls.filter((x) => x.path.endsWith("/vonix_affiliate_session_not_revoked")),
    ).toHaveLength(1);
  });
});

describe("R8 session admission and bounded logout retry", () => {
  it.each(["legacy", "member"] as const)(
    "does not issue a %s cookie while revocation storage is unavailable",
    async (kind) => {
      unavailable = true;
      expect(
        await (kind === "legacy"
          ? createAffiliateAdminSession()
          : createAffiliateMemberSession({ email, role: "owner" })),
      ).toBe(false);
      expect(cookies.size).toBe(0);
      expect(
        calls.filter((x) => x.path.endsWith("/vonix_affiliate_session_not_revoked")),
      ).toHaveLength(1);
    },
  );
  it.each([false, null, "true", { ok: true }, [true]])(
    "rejects invalid readiness acknowledgement %j",
    async (reply) => {
      responseOverride = reply;
      expect(await createAffiliateMemberSession({ email, role: "owner" })).toBe(false);
      expect(cookies.size).toBe(0);
      expect(calls).toHaveLength(1);
    },
  );
  it("does not contact a missing dedicated store when minting", async () => {
    c.db.mockReturnValue(null);
    expect(await createAffiliateAdminSession()).toBe(false);
    expect(await createAffiliateMemberSession({ email, role: "owner" })).toBe(false);
    expect(cookies.size).toBe(0);
    expect(calls).toHaveLength(0);
  });
  it.each([502, 503, 504])(
    "retries one transient HTTP %i with the same fingerprint",
    async (status) => {
      const old = await mint("member");
      const previous = globalThis.fetch;
      let attempt = 0;
      const bodies: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          if (String(input).endsWith("/vonix_affiliate_revoke_session")) {
            bodies.push(String(init?.body));
            if (++attempt === 1) return Response.json({}, { status });
          }
          return previous(input, init);
        }),
      );
      expect(await destroyAffiliateAdminSession()).toBe(true);
      expect(attempt).toBe(2);
      expect(bodies[0]).toBe(bodies[1]);
      cookies.set(member, old);
      expect(await affiliateAdminSessionAuthorized()).toBe(false);
    },
  );
  it("recovers from a response lost after the first durable commit", async () => {
    const old = await mint("member");
    const previous = globalThis.fetch;
    let attempt = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith("/vonix_affiliate_revoke_session")) {
          const response = await previous(input, init);
          if (++attempt === 1) throw new TypeError("simulated lost response after commit");
          return response;
        }
        return previous(input, init);
      }),
    );
    expect(await destroyAffiliateAdminSession()).toBe(true);
    expect(attempt).toBe(2);
    expect(revoked.size).toBe(1);
    cookies.set(member, old);
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
  });
  it("stops after two transient failures, does not claim success", async () => {
    await mint("member");
    unavailable = true;
    const start = calls.length;
    expect(await destroyAffiliateAdminSession()).toBe(false);
    expect(
      calls.slice(start).filter((x) => x.path.endsWith("/vonix_affiliate_revoke_session")),
    ).toHaveLength(2);
    expect(cookies.size).toBe(0);
  });
  it.each([302, 400, 401, 403, 404, 429, 500])(
    "does not retry definitive HTTP %i",
    async (status) => {
      await mint("member");
      const f = vi.fn(async () => Response.json({}, { status }));
      vi.stubGlobal("fetch", f);
      expect(await destroyAffiliateAdminSession()).toBe(false);
      expect(f).toHaveBeenCalledTimes(1);
      expect(cookies.size).toBe(0);
    },
  );
  it("does not retry malformed successful response", async () => {
    await mint("member");
    const f = vi.fn(async () => new Response("not JSON", { status: 200 }));
    vi.stubGlobal("fetch", f);
    expect(await destroyAffiliateAdminSession()).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
