import { execFileSync, spawnSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  createAffiliateAdminSession,
  affiliateAdminSessionAuthorized,
  affiliateAdminMayErase,
  prepareAffiliateAdminSessionReplacement,
  affiliateLegacyAdminSessionAuthorized,
  destroyAffiliateAdminSession,
} from "@/lib/affiliate-admin-session.server";
import {
  createAffiliateMemberSession,
  affiliateMemberSessionNotRevoked,
} from "@/lib/affiliate-member-session.server";
const enabled = process.env["VONIX_QA_OPERATIONS_SQL"] === "1";
const id = process.env["VONIX_QA_OPERATIONS_CONTAINER_ID"] ?? "";
const origin = "https://dedicated-db.example.invalid";
const cookies = new Map<string, string>();
const legacy = "__Host-vonix-affiliates-admin",
  member = "__Host-vonix-affiliate-member";
function confirmFixture() {
  if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Invalid isolated fixture");
  const actual = execFileSync(
    "docker",
    [
      "inspect",
      "--format",
      '{{.Id}}|{{.Name}}|{{.HostConfig.NetworkMode}}|{{index .Config.Labels "vonix.qa"}}|{{.Config.Image}}',
      id,
    ],
    { encoding: "utf8", timeout: 10000 },
  ).trim();
  if (
    actual !==
    id + "|/vonix-r31-operational-qa-20261201|none|affiliate-operational-r31-20261201|postgres:16"
  )
    throw Error("Untrusted fixture");
}
function sql(statement: string) {
  const r = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      id,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "vonix_r31_qa",
    ],
    {
      input: "SET ROLE service_role;\n" + statement + "\n",
      encoding: "utf8",
      timeout: 15000,
      windowsHide: true,
    },
  );
  if (r.status !== 0) throw Error("Isolated session SQL failed");
  return r.stdout.trim();
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  cookies.clear();
});
describe.skipIf(!enabled)("R31 actual session handlers and durable PostgreSQL revocation", () => {
  it("rejects replayed legacy and member cookies against the real RPC, allows independent fresh sessions, fails closed on outage", async () => {
    confirmFixture();
    vi.stubEnv("AFFILIATE_ADMIN_SESSION_SECRET", "synthetic-r31-session-secret-1234567890");
    vi.stubEnv("AFFILIATE_ADMIN_PASSWORD", "synthetic-r31-admin-password");
    vi.stubEnv("AFFILIATE_ADMIN_TOTP_SECRET", "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    vi.stubEnv("NODE_ENV", "test");
    c.getRequest.mockReturnValue({
      url: "https://vonixhair.com/admin/afiliadas",
      headers: new Headers({ origin: "https://vonixhair.com" }),
    });
    c.getCookie.mockImplementation((name: string) => cookies.get(name));
    c.setCookie.mockImplementation((name: string, value: string) => cookies.set(name, value));
    c.deleteCookie.mockImplementation((name: string) => cookies.delete(name));
    c.db.mockReturnValue({
      url: origin,
      headers: { apikey: "synthetic-only", "content-type": "application/json" },
    });
    c.rate.mockResolvedValue(true);
    let unavailable = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init: RequestInit) => {
        const u = new URL(input);
        if (u.origin !== origin || init.method !== "POST" || init.redirect !== "manual")
          throw Error("Unexpected transport");
        const fn = u.pathname.split("/").at(-1);
        if (fn !== "vonix_affiliate_session_not_revoked" && fn !== "vonix_affiliate_revoke_session")
          throw Error("Unexpected RPC");
        const body = JSON.parse(String(init.body));
        const fingerprint = body.p_fingerprint,
          expiry = body.p_expires_at;
        if (
          !/^[a-f0-9]{64}$/.test(fingerprint) ||
          typeof expiry !== "string" ||
          !Number.isFinite(Date.parse(expiry))
        )
          throw Error("Invalid synthetic input");
        if (unavailable) return Response.json({}, { status: 503 });
        const safeExpiry = new Date(expiry).toISOString();
        return Response.json(
          sql(
            "SELECT public." + fn + "('" + fingerprint + "','" + safeExpiry + "'::timestamptz);",
          ) === "t",
        );
      }),
    );
    expect(await createAffiliateAdminSession()).toBe(true);
    expect(
      await createAffiliateMemberSession({ email: "qa-owner@example.invalid", role: "owner" }),
    ).toBe(true);
    const oldLegacy = cookies.get(legacy)!,
      oldMember = cookies.get(member)!;
    expect(await affiliateLegacyAdminSessionAuthorized()).toBe(true);
    expect(await affiliateMemberSessionNotRevoked()).toBe(true);
    expect(await destroyAffiliateAdminSession()).toBe(true);
    expect(cookies.size).toBe(0);
    cookies.set(legacy, oldLegacy);
    cookies.set(member, oldMember);
    expect(await affiliateLegacyAdminSessionAuthorized()).toBe(false);
    expect(await affiliateMemberSessionNotRevoked()).toBe(false);
    expect(sql("SELECT count(*) FROM public.vonix_affiliate_session_revocations;")).toBe("2");
    cookies.clear();
    expect(await createAffiliateAdminSession()).toBe(true);
    expect(await affiliateLegacyAdminSessionAuthorized()).toBe(true);
    expect(
      await createAffiliateMemberSession({ email: "qa-owner@example.invalid", role: "owner" }),
    ).toBe(true);
    const conflictingLegacy = cookies.get(legacy)!,
      conflictingMember = cookies.get(member)!;
    expect(await affiliateAdminSessionAuthorized()).toBe(false);
    expect(affiliateAdminMayErase()).toBe(false);
    expect(await prepareAffiliateAdminSessionReplacement("legacy")).toBe(true);
    expect(cookies.has(member)).toBe(false);
    expect(sql("SELECT count(*) FROM public.vonix_affiliate_session_revocations;")).toBe("4");
    expect(await createAffiliateAdminSession()).toBe(true);
    expect(await affiliateAdminSessionAuthorized()).toBe(true);
    const replacement = cookies.get(legacy)!;
    cookies.set(legacy, conflictingLegacy);
    expect(await affiliateLegacyAdminSessionAuthorized()).toBe(false);
    cookies.delete(legacy);
    cookies.set(member, conflictingMember);
    expect(await affiliateMemberSessionNotRevoked()).toBe(false);
    cookies.clear();
    cookies.set(legacy, replacement);
    expect(await affiliateAdminSessionAuthorized()).toBe(true);
    unavailable = true;
    expect(await affiliateLegacyAdminSessionAuthorized()).toBe(false);
    expect(await destroyAffiliateAdminSession()).toBe(false);
    expect(cookies.size).toBe(0);
  });
});
