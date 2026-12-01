import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  affiliateOperationalReadiness,
  affiliateOperatorIntakeEnabled,
} from "@/lib/affiliate-applications.server";

const names = [
  "AFFILIATE_RECRUITMENT_OPEN",
  "AFFILIATE_GOVERNANCE_MIGRATED",
  "AFFILIATE_SUPABASE_URL",
  "AFFILIATE_SUPABASE_PROJECT_REF",
  "AFFILIATE_SUPABASE_SERVICE_ROLE_KEY",
  "AFFILIATE_TRAFFIC_PEPPER",
  "AFFILIATE_QUESTIONNAIRE_KEY",
  "AFFILIATE_TRUSTED_IP_HEADER",
] as const;
const old = new Map<string, string | undefined>();
beforeEach(() => {
  for (const name of names) old.set(name, process.env[name]);
  Object.assign(process.env, {
    AFFILIATE_RECRUITMENT_OPEN: "false",
    AFFILIATE_GOVERNANCE_MIGRATED: "true",
    AFFILIATE_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    AFFILIATE_SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
    AFFILIATE_SUPABASE_SERVICE_ROLE_KEY: "sb_secret_" + "A".repeat(48),
    AFFILIATE_TRAFFIC_PEPPER: "synthetic-test-pepper-".repeat(3),
    AFFILIATE_QUESTIONNAIRE_KEY: Buffer.from("0123456789abcdef0123456789abcdef").toString(
      "base64url",
    ),
    AFFILIATE_TRUSTED_IP_HEADER: "cf-connecting-ip",
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const name of names) {
    const value = old.get(name);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("Vonix owner-controlled recruitment switch", () => {
  it("reports the actual owner-enabled intake state in administrative launch readiness", async () => {
    const mock = vi.fn(async (url: string) => {
      if (url.includes("vonix_affiliate_operator_intake")) {
        return Response.json([
          { enabled: true, owner_acknowledged_at: "2026-11-10T16:00:00+00:00" },
        ]);
      }
      if (url.endsWith("/vonix_affiliate_session_not_revoked")) return Response.json(true);
      return Response.json({});
    });
    vi.stubGlobal("fetch", mock);
    const readiness = await affiliateOperationalReadiness();
    expect(readiness.recruitmentOpen).toBe(true);
    expect(readiness.checks.find((check) => check.id === "launch")?.ok).toBe(true);
    expect(mock.mock.calls.some(([url]) => url.includes("vonix_affiliate_operator_intake"))).toBe(
      true,
    );
  });

  it("fails closed unless the private database confirms operator consent", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json([{ enabled: false, owner_acknowledged_at: null }]))
      .mockResolvedValueOnce(Response.json([{ enabled: true, owner_acknowledged_at: null }]))
      .mockResolvedValueOnce(
        Response.json([
          {
            enabled: true,
            owner_acknowledged_at: "2026-11-10T16:00:00+00:00",
          },
        ]),
      )
      .mockResolvedValueOnce(Response.json(true));
    vi.stubGlobal("fetch", request);
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    expect(await affiliateOperatorIntakeEnabled()).toBe(true);
    expect(request).toHaveBeenCalledTimes(4);
    const [url, options] = request.mock.calls[0]!;
    expect(url).toContain("/vonix_affiliate_operator_intake?select=");
    expect(url).not.toContain("vonix_affiliate_applications");
    expect(options.redirect).toBe("manual");
    expect(options.headers.apikey).toMatch(/^sb_secret_/);
    expect(options.headers.authorization).toBeUndefined();
  });

  it.each([404, 503])("fails closed when session revocation RPC returns %i", async (status) => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes("vonix_affiliate_operator_intake"))
        return Response.json([
          { enabled: true, owner_acknowledged_at: "2026-11-10T16:00:00+00:00" },
        ]);
      if (url.endsWith("/vonix_affiliate_session_not_revoked"))
        return Response.json({}, { status });
      return Response.json({});
    });
    vi.stubGlobal("fetch", fetcher);
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    const readiness = await affiliateOperationalReadiness();
    expect(readiness.recruitmentOpen).toBe(false);
    expect(readiness.checks.find((x) => x.id === "session_revocation")?.ok).toBe(false);
  });

  it("diagnoses the revocation store without opening closed intake", async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes("vonix_affiliate_operator_intake"))
        return Response.json([{ enabled: false, owner_acknowledged_at: null }]);
      if (url.endsWith("/vonix_affiliate_session_not_revoked")) return Response.json(true);
      return Response.json({});
    });
    vi.stubGlobal("fetch", fetcher);
    const readiness = await affiliateOperationalReadiness();
    expect(readiness.recruitmentOpen).toBe(false);
    expect(readiness.checks.find((x) => x.id === "session_revocation")?.ok).toBe(true);
    fetcher.mockClear();
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    expect(fetcher.mock.calls.some(([url]) => url.includes("session_not_revoked"))).toBe(false);
  });

  it("refuses operation when encryption, migration or traffic protection are missing", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    delete process.env["AFFILIATE_QUESTIONNAIRE_KEY"];
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    process.env["AFFILIATE_QUESTIONNAIRE_KEY"] = Buffer.from(
      "0123456789abcdef0123456789abcdef",
    ).toString("base64url");
    delete process.env["AFFILIATE_TRAFFIC_PEPPER"];
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    process.env["AFFILIATE_TRAFFIC_PEPPER"] = "synthetic-test-pepper-".repeat(3);
    delete process.env["AFFILIATE_GOVERNANCE_MIGRATED"];
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it("refuses network failures and redirected responses without following them", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("network unavailable"))
      .mockResolvedValueOnce(
        new Response(null, { status: 302, headers: { Location: "https://example.invalid" } }),
      );
    vi.stubGlobal("fetch", request);
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
    expect(await affiliateOperatorIntakeEnabled()).toBe(false);
  });
});
