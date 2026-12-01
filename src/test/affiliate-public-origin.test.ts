import { beforeEach, describe, expect, it, vi } from "vitest";
import { setResponseHeader } from "@tanstack/react-start/server";

// Exercise the real server-function handler without creating any HTTP server,
// external request, database write, or applicant record.
const gates = vi.hoisted(() => ({
  open: vi.fn(),
  sameOrigin: vi.fn(),
  quota: vi.fn(),
  create: vi.fn(),
  createSimple: vi.fn(),
  list: vi.fn(),
  readiness: vi.fn(),
  retention: vi.fn(),
  session: vi.fn(),
  allowed: vi.fn(),
  decide: vi.fn(),
  readApplicantEmail: vi.fn(),
  invite: vi.fn(),
  email: vi.fn(),
  disposition: vi.fn(),
  authorized: vi.fn(),
  sendAuth: vi.fn(),
  sendManaged: vi.fn(),
  emailReady: vi.fn(),
  mayErase: vi.fn(),
  legacyOwner: vi.fn(),
  activeOwner: vi.fn(),
  erase: vi.fn(),
  memberLogin: vi.fn(),
  legacyLogin: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    validator(_schema: unknown) {
      return this;
    },
    handler(fn: (...args: unknown[]) => unknown) {
      return fn;
    },
  }),
}));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@/lib/affiliate-auth-delivery.server", () => ({
  affiliateCustomAuthEmailReady: gates.emailReady,
  affiliateEmailAuthorizedForPortal: gates.authorized,
  sendAffiliateAuthEmailWithResend: gates.sendAuth,
  sendAffiliateManagedAuthOtp: gates.sendManaged,
}));
vi.mock("@/lib/affiliate-invites.server", () => ({
  invitePersistedAffiliateApplicant: gates.invite,
}));
vi.mock("@/lib/affiliate-admin-auth.server", () => ({
  attemptAffiliateAdminLogin: gates.legacyLogin,
}));
vi.mock("@/lib/affiliate-member-auth.server", () => ({
  loginAffiliateTeamWithPassword: gates.memberLogin,
}));
vi.mock("@/lib/affiliate-admin-session.server", () => ({
  affiliateAdminSameOrigin: gates.sameOrigin,
  affiliateMutationSameOrigin: gates.sameOrigin,
  affiliateAdminSessionAuthorized: gates.session,
  destroyAffiliateAdminSession: gates.destroy,
  affiliateAdminMayErase: gates.mayErase,
  affiliateLegacyAdminSessionAuthorized: gates.legacyOwner,
}));
vi.mock("@/lib/affiliate-owner-activation.server", () => ({
  affiliateActivatedOwnerStillAuthorized: gates.activeOwner,
  generatePendingAffiliateOwnerActivationLink: vi.fn(),
  diagnoseAffiliateOwnerSender: vi.fn(),
  listPendingAffiliateOwnerActivations: vi.fn(),
  sendPendingAffiliateOwnerActivationEmail: vi.fn(),
}));
vi.mock("@/lib/affiliate-throttle.server", () => ({
  affiliateRateLimitAllowed: gates.allowed,
  consumeAffiliateRateLimit: gates.quota,
}));
vi.mock("@/lib/affiliate-applications.server", () => ({
  affiliateRecruitmentOpen: gates.open,
  affiliateOperatorIntakeEnabled: gates.open,
  affiliateOperationalReadiness: gates.readiness,
  eraseAffiliateApplication: gates.erase,
  // retention mock is provided below via gates.retention
  createAffiliateApplication: gates.create,
  createSimpleAffiliateApplication: gates.createSimple,
  decideAffiliateApplication: gates.decide,
  listAffiliateApplications: gates.list,
  previewAffiliateRetention: gates.retention,
  processAffiliateEmails: gates.email,
  readAffiliateDecisionMailDisposition: gates.disposition,
  readAffiliateApplicantEmailForAccessRecovery: gates.readApplicantEmail,
}));

import {
  requestAffiliateAccessEmail,
  issuePrivateAffiliateReceipt,
  reviewAffiliateApplication,
  getAffiliateApplications,
  getAffiliateOperationalReadiness,
  getAffiliateRetentionPreview,
  eraseAffiliateApplicationAdmin,
  resendAffiliateApplicantInvite,
  submitAffiliateApplication,
  submitSimpleAffiliateApplication,
  loginAffiliateAdminMember,
  loginAffiliateAdmin,
  getAffiliateAdminSession,
  logoutAffiliateAdmin,
} from "@/lib/affiliate-functions";

// Validation takes place in the framework before the handler. These synthetic
// values only exercise whether the side-effect is reached, never external I/O.
const submit = submitSimpleAffiliateApplication as unknown as (args: {
  data: Record<string, unknown>;
}) => Promise<{ ok: boolean; reason?: string }>;

const legacySubmit = submitAffiliateApplication as unknown as (args: {
  data: Record<string, unknown>;
}) => Promise<{ ok: boolean; reason?: string }>;

beforeEach(() => {
  vi.resetAllMocks();
  gates.open.mockReturnValue(true);
  gates.sameOrigin.mockReturnValue(true);
  gates.quota.mockResolvedValue(true);
  gates.create.mockResolvedValue({ ok: true });
  gates.createSimple.mockResolvedValue({ ok: true });
  gates.list.mockResolvedValue({ rows: [{ full_name: "Pessoa Exemplo" }], total: 1 });
  gates.readiness.mockResolvedValue({ checks: [] });
  gates.retention.mockResolvedValue({ pending_eligible: 0, rejected_eligible: 0 });
  gates.session.mockReturnValue(true);
  gates.allowed.mockResolvedValue(true);
  gates.decide.mockResolvedValue(true);
  gates.email.mockResolvedValue({ sent: 0, failed: 0, configured: false });
  gates.disposition.mockResolvedValue("pendente");
  gates.authorized.mockResolvedValue(true);
  gates.sendAuth.mockResolvedValue(true);
  gates.sendManaged.mockResolvedValue(true);
  gates.emailReady.mockReturnValue(true);
  gates.mayErase.mockReturnValue(true);
  gates.legacyOwner.mockReturnValue(false);
  gates.activeOwner.mockResolvedValue(true);
  gates.erase.mockResolvedValue(true);
  gates.memberLogin.mockResolvedValue({ ok: true });
  gates.legacyLogin.mockResolvedValue({ ok: true });
  gates.destroy.mockResolvedValue(true);
});

describe("Server receipt issuance access boundary", () => {
  const issue = issuePrivateAffiliateReceipt as unknown as (args: {
    data: { scope: "public" | "staff" };
  }) => Promise<{ ok: boolean; trackingCode?: string; trackingProof?: string }>;
  it("denies foreign origins and closed enrollment before generating a public ticket", async () => {
    gates.sameOrigin.mockReturnValue(false);
    expect(await issue({ data: { scope: "public" } })).toEqual({ ok: false });
    expect(gates.open).not.toHaveBeenCalled();
    gates.sameOrigin.mockReturnValue(true);
    gates.open.mockReturnValue(false);
    expect(await issue({ data: { scope: "public" } })).toEqual({ ok: false });
    expect(gates.allowed).not.toHaveBeenCalled();
    expect(gates.createSimple).not.toHaveBeenCalled();
  });
  it("requires a staff session and separate available quota", async () => {
    gates.session.mockReturnValue(false);
    expect(await issue({ data: { scope: "staff" } })).toEqual({ ok: false });
    expect(gates.allowed).not.toHaveBeenCalled();
    gates.session.mockReturnValue(true);
    gates.allowed.mockResolvedValue(false);
    expect(await issue({ data: { scope: "staff" } })).toEqual({ ok: false });
    expect(gates.allowed).toHaveBeenCalledWith("admin");
    expect(gates.createSimple).not.toHaveBeenCalled();
  });
  it("issues random scoped tickets without collecting candidate data or spending write quota", async () => {
    vi.stubEnv("AFFILIATE_QUESTIONNAIRE_KEY", "0123456789abcdef".repeat(4));
    try {
      const first = await issue({ data: { scope: "public" } });
      const second = await issue({ data: { scope: "public" } });
      const staff = await issue({ data: { scope: "staff" } });
      for (const t of [first, second, staff])
        expect(t).toMatchObject({
          ok: true,
          trackingCode: expect.stringMatching(/^[A-Za-z0-9_-]{32}$/),
          trackingProof: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
        });
      expect(new Set([first.trackingCode, second.trackingCode, staff.trackingCode]).size).toBe(3);
      expect(gates.allowed).toHaveBeenCalledWith("submit");
      expect(gates.allowed).toHaveBeenCalledWith("admin");
      expect(gates.quota).not.toHaveBeenCalled();
      expect(gates.createSimple).not.toHaveBeenCalled();
      expect(gates.sendAuth).not.toHaveBeenCalled();
      expect(setResponseHeader).toHaveBeenCalledWith(
        "Cache-Control",
        "private, no-store, max-age=0",
      );
      expect(setResponseHeader).toHaveBeenCalledWith("Referrer-Policy", "no-referrer");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("Public simplified affiliate submission origin policy", () => {
  it("refuses cross-site submissions before quota and database writes", async () => {
    gates.sameOrigin.mockReturnValue(false);
    const result = await submit({ data: { fullName: "Exemplo" } });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/formulário oficial/);
    expect(gates.quota).not.toHaveBeenCalled();
    expect(gates.createSimple).not.toHaveBeenCalled();
  });

  it("preserves the closed-by-default launch gate", async () => {
    gates.open.mockReturnValue(false);
    const result = await submit({ data: { fullName: "Exemplo" } });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/inscrições ainda não estão disponíveis/i);
    expect(gates.sameOrigin).not.toHaveBeenCalled();
    expect(gates.createSimple).not.toHaveBeenCalled();
  });

  it("checks rate limiting and forwards only the simplified submission", async () => {
    const data = { fullName: "Pessoa Exemplo", instagramFollowers: 100 };
    const result = await submit({ data });
    expect(result.ok).toBe(true);
    expect(gates.quota).toHaveBeenCalledWith("submit");
    expect(gates.createSimple).toHaveBeenCalledWith(data);
    expect(gates.create).not.toHaveBeenCalled();
  });

  it("fails closed when distributed quota rejects the request", async () => {
    gates.quota.mockResolvedValue(false);
    const result = await submit({ data: { fullName: "Exemplo" } });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/Muitas tentativas/);
    expect(gates.createSimple).not.toHaveBeenCalled();
  });

  it("retires the old five-stage endpoint without contacting storage", async () => {
    const result = await legacySubmit({ data: { wizard: { firstName: "Exemplo" } } });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/cadastro antigo foi encerrado/);
    expect(gates.quota).not.toHaveBeenCalled();
    expect(gates.create).not.toHaveBeenCalled();
    expect(gates.createSimple).not.toHaveBeenCalled();
    expect(gates.sendAuth).not.toHaveBeenCalled();
  });
});

describe("Private Auth delivery recovery", () => {
  const requestAccess = requestAffiliateAccessEmail as unknown as (args: {
    data: { email: string; purpose: "applicant" | "owner" };
  }) => Promise<{ status: string }>;

  it("rejects cross-origin access requests before contacting the email provider", async () => {
    gates.sameOrigin.mockReturnValue(false);
    expect(
      await requestAccess({
        data: { email: "candidate@example.invalid", purpose: "applicant" },
      }),
    ).toMatchObject({ status: "denied" });
    expect(gates.quota).not.toHaveBeenCalled();
    expect(gates.sendAuth).not.toHaveBeenCalled();
  });

  it("sends an Auth code only after verifying the recipient belongs to the portal", async () => {
    expect(
      await requestAccess({
        data: { email: "owner@example.invalid", purpose: "owner" },
      }),
    ).toMatchObject({ status: "requested" });
    expect(gates.authorized).toHaveBeenCalledWith("owner@example.invalid", "owner");
    expect(gates.sendAuth).toHaveBeenCalledWith("owner@example.invalid", "owner");
  });

  it("routes a missing corporate provider through the server-only, roster-verified Supabase fallback", async () => {
    gates.emailReady.mockReturnValue(false);
    expect(
      await requestAccess({ data: { email: "owner@example.invalid", purpose: "owner" } }),
    ).toMatchObject({ status: "requested" });
    expect(gates.authorized).toHaveBeenCalledWith("owner@example.invalid", "owner");
    expect(gates.sendManaged).toHaveBeenCalledExactlyOnceWith("owner@example.invalid", "owner");
    expect(gates.sendAuth).not.toHaveBeenCalled();
    expect(gates.quota).toHaveBeenCalledWith("admin");
  });

  it("does not send Supabase fallback mail to non-invited addresses, with indistinguishable response", async () => {
    gates.emailReady.mockReturnValue(false);
    gates.authorized.mockResolvedValueOnce(false);
    expect(
      await requestAccess({ data: { email: "stranger@example.invalid", purpose: "owner" } }),
    ).toMatchObject({ status: "requested" });
    expect(gates.sendManaged).not.toHaveBeenCalled();
    expect(gates.sendAuth).not.toHaveBeenCalled();
  });

  it("fails closed before managed fallback when same-origin or quota denies access", async () => {
    gates.emailReady.mockReturnValue(false);
    gates.sameOrigin.mockReturnValue(false);
    expect(
      await requestAccess({ data: { email: "owner@example.invalid", purpose: "owner" } }),
    ).toMatchObject({ status: "denied" });
    gates.sameOrigin.mockReturnValue(true);
    gates.quota.mockResolvedValue(false);
    expect(
      await requestAccess({ data: { email: "owner@example.invalid", purpose: "owner" } }),
    ).toMatchObject({ status: "rate-limited" });
    expect(gates.authorized).not.toHaveBeenCalled();
    expect(gates.sendManaged).not.toHaveBeenCalled();
  });

  it("never contacts the provider for an unknown email", async () => {
    gates.authorized.mockResolvedValueOnce(false);
    expect(
      await requestAccess({
        data: { email: "random@example.invalid", purpose: "applicant" },
      }),
    ).toMatchObject({ status: "requested" });
    expect(gates.sendAuth).not.toHaveBeenCalled();
  });

  it("blocks repeated requests when the shared IP throttle is exhausted", async () => {
    gates.quota.mockResolvedValueOnce(false);
    expect(
      await requestAccess({
        data: { email: "candidate@example.invalid", purpose: "applicant" },
      }),
    ).toMatchObject({ status: "rate-limited" });
    expect(gates.sendAuth).not.toHaveBeenCalled();
  });
});

describe("Admin decision notification semantics", () => {
  const review = reviewAffiliateApplication as unknown as (args: {
    data: { id: string; decision: "aprovada" | "recusada" };
  }) => Promise<{
    ok: boolean;
    emailSent?: boolean;
    notification?: string;
  }>;

  const data = { id: "00000000-0000-4000-8000-000000000999", decision: "aprovada" as const };

  it("does not tell the operator an unconfigured email sender delivered a decision", async () => {
    gates.email.mockResolvedValueOnce({ sent: 0, failed: 0, configured: false });
    expect(await review({ data })).toMatchObject({
      ok: true,
      emailSent: false,
      notification: "unconfigured",
    });
    expect(gates.decide).toHaveBeenCalledOnce();
    expect(gates.email).toHaveBeenCalledWith(1, data.id);
  });

  it("distinguishes acceptance, queued and uncertain notification outcomes", async () => {
    for (const [mail, outcome] of [
      [{ sent: 1, failed: 0, configured: true }, "accepted"],
      [{ sent: 0, failed: 0, configured: true }, "queued"],
      [{ sent: 0, failed: 1, configured: true }, "review"],
    ] as const) {
      gates.email.mockResolvedValueOnce(mail);
      expect((await review({ data })).notification).toBe(outcome);
    }
    gates.email.mockRejectedValueOnce(new Error("synthetic provider outage"));
    expect(await review({ data })).toMatchObject({
      ok: true,
      notification: "review",
      emailSent: false,
    });
    expect(gates.decide).toHaveBeenCalledTimes(4);
  });

  it("does not invent a queue row when a committed decision has no email or a missing outbox", async () => {
    gates.email.mockResolvedValue({ sent: 0, failed: 0, configured: true });
    for (const [disposition, notification] of [
      ["not_applicable", "not_applicable"],
      ["missing", "review"],
      ["incerto", "review"],
      ["enviado", "accepted"],
      ["processando", "queued"],
    ] as const) {
      gates.disposition.mockResolvedValueOnce(disposition);
      expect(await review({ data })).toMatchObject({
        ok: true,
        notification,
        emailSent: notification === "accepted",
      });
    }
    gates.disposition.mockRejectedValueOnce(new Error("synthetic read failure"));
    expect(await review({ data })).toMatchObject({
      ok: true,
      notification: "review",
      emailSent: false,
    });
  });

  it("requires same origin and signed admin session before recording decisions", async () => {
    gates.session.mockReturnValue(false);
    expect(await review({ data })).toMatchObject({ ok: false });
    expect(gates.decide).not.toHaveBeenCalled();
    gates.session.mockReturnValue(true);
    gates.sameOrigin.mockReturnValue(false);
    expect(await review({ data })).toMatchObject({ ok: false });
    expect(gates.decide).not.toHaveBeenCalled();
  });
});

describe("Privacy headers for the private submission receipt", () => {
  it("blocks browser and intermediary caching before returning a valid private tracking code", async () => {
    const receipt = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef";
    gates.createSimple.mockResolvedValueOnce({ ok: true, trackingCode: receipt });
    const result = (await submit({ data: { fullName: "Candidata Exemplo" } })) as {
      ok: boolean;
      trackingCode?: string;
    };
    expect(result).toEqual({ ok: true, trackingCode: receipt });
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
    expect(setResponseHeader).toHaveBeenCalledWith("Referrer-Policy", "no-referrer");
  });

  it("also sends privacy headers if a cross-origin submit is rejected", async () => {
    gates.sameOrigin.mockReturnValue(false);
    expect((await submit({ data: { fullName: "Exemplo" } })).ok).toBe(false);
    expect(gates.createSimple).not.toHaveBeenCalled();
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
    expect(setResponseHeader).toHaveBeenCalledWith("Referrer-Policy", "no-referrer");
  });

  it("keeps the same no-store policy for quota failures without issuing a receipt", async () => {
    gates.quota.mockResolvedValue(false);
    expect((await submit({ data: { fullName: "Exemplo" } })).ok).toBe(false);
    expect(gates.createSimple).not.toHaveBeenCalled();
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
  });
});

describe("Protected admin read responses never use public or browser caching", () => {
  const list = getAffiliateApplications as unknown as (args: {
    data: { status: "pendente" | "todas"; page: number };
  }) => Promise<{ ok: boolean; rows?: Array<{ full_name: string }> }>;

  const readiness = getAffiliateOperationalReadiness as unknown as () => Promise<{ ok: boolean }>;
  const retention = getAffiliateRetentionPreview as unknown as (args: {
    data: { pendingDays: number; rejectedDays: number };
  }) => Promise<{ ok: boolean }>;

  it("prevents caching and referer propagation of the protected applicant roster", async () => {
    const result = await list({ data: { status: "pendente", page: 0 } });
    expect(result).toMatchObject({ ok: true, rows: [{ full_name: "Pessoa Exemplo" }] });
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
    expect(setResponseHeader).toHaveBeenCalledWith("Referrer-Policy", "no-referrer");
  });

  it("does not cache authorization failures or expose any list data", async () => {
    gates.session.mockReturnValue(false);
    expect(await list({ data: { status: "todas", page: 0 } })).toMatchObject({ ok: false });
    expect(gates.list).not.toHaveBeenCalled();
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
  });

  it("does not cache privileged operational configuration", async () => {
    expect(await readiness()).toMatchObject({ ok: true });
    expect(gates.readiness).toHaveBeenCalledOnce();
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
    expect(setResponseHeader).toHaveBeenCalledWith("Referrer-Policy", "no-referrer");
  });

  it("does not cache privileged data-retention estimates", async () => {
    expect(await retention({ data: { pendingDays: 90, rejectedDays: 180 } })).toMatchObject({
      ok: true,
    });
    expect(gates.retention).toHaveBeenCalledOnce();
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
  });
});

describe("LGPD erasure revocation gate", () => {
  const erase = eraseAffiliateApplicationAdmin as unknown as (args: {
    data: { id: string; emailConfirmation: string; reason: "solicitacao_titular" };
  }) => Promise<{ ok: boolean }>;
  const data = {
    id: "00000000-0000-4000-8000-000000000999",
    emailConfirmation: "example.invalid",
    reason: "solicitacao_titular" as const,
  };

  it("refuses irreversible deletion when a member owner's signed cookie survives roster revocation", async () => {
    gates.activeOwner.mockResolvedValue(false);
    expect((await erase({ data })).ok).toBe(false);
    expect(gates.erase).not.toHaveBeenCalled();
    expect(gates.activeOwner).toHaveBeenCalledOnce();
  });

  it("allows an activated owner after a fresh live allowlist check", async () => {
    expect(await erase({ data })).toEqual({ ok: true });
    expect(gates.activeOwner).toHaveBeenCalledOnce();
    expect(gates.erase).toHaveBeenCalledOnce();
  });

  it("keeps legacy TOTP owner support independent of an unrelated member cookie", async () => {
    gates.legacyOwner.mockReturnValue(true);
    gates.activeOwner.mockResolvedValue(false);
    expect(await erase({ data })).toEqual({ ok: true });
    expect(gates.activeOwner).not.toHaveBeenCalled();
    expect(gates.erase).toHaveBeenCalledOnce();
  });

  it("fails closed on a live roster outage instead of erasing data", async () => {
    gates.activeOwner.mockRejectedValue(new TypeError("upstream unavailable"));
    expect((await erase({ data })).ok).toBe(false);
    expect(gates.erase).not.toHaveBeenCalled();
  });

  it("never consults owner roster or erases on cross-origin and invalid sessions", async () => {
    gates.sameOrigin.mockReturnValue(false);
    expect((await erase({ data })).ok).toBe(false);
    gates.sameOrigin.mockReturnValue(true);
    gates.mayErase.mockReturnValue(false);
    expect((await erase({ data })).ok).toBe(false);
    expect(gates.activeOwner).not.toHaveBeenCalled();
    expect(gates.erase).not.toHaveBeenCalled();
  });
});

describe("C29: authenticated session endpoints do not expose cacheable credentials or state", () => {
  const member = loginAffiliateAdminMember as unknown as (args: {
    data: { email: string; password: string };
  }) => Promise<{ ok: boolean }>;
  const legacy = loginAffiliateAdmin as unknown as (args: {
    data: { password: string; otp: string };
  }) => Promise<{ ok: boolean }>;
  const session = getAffiliateAdminSession as unknown as () => Promise<{ authenticated: boolean }>;
  const logout = logoutAffiliateAdmin as unknown as () => Promise<{ ok: boolean }>;

  function privacyHeaders() {
    expect(setResponseHeader).toHaveBeenCalledWith("Cache-Control", "private, no-store, max-age=0");
    expect(setResponseHeader).toHaveBeenCalledWith("Referrer-Policy", "no-referrer");
  }

  it("disables caching for private member password-grant responses", async () => {
    expect(
      await member({ data: { email: "owner@example.invalid", password: "synthetic-test-only" } }),
    ).toEqual({ ok: true });
    expect(gates.memberLogin).toHaveBeenCalledOnce();
    privacyHeaders();
  });

  it("disables caching for legacy TOTP sign-in responses", async () => {
    expect(await legacy({ data: { password: "synthetic-test-only", otp: "123456" } })).toEqual({
      ok: true,
    });
    expect(gates.legacyLogin).toHaveBeenCalledOnce();
    privacyHeaders();
  });

  it("keeps signed session-check responses no-store and no-referrer", async () => {
    expect(await session()).toEqual({ authenticated: true });
    privacyHeaders();
  });

  it("prevents caching successful logout and clears the server cookie once", async () => {
    expect(await logout()).toEqual({ ok: true });
    expect(gates.destroy).toHaveBeenCalledOnce();
    privacyHeaders();
  });

  it("prevents caching cross-origin denied logout without altering server sessions", async () => {
    gates.sameOrigin.mockReturnValue(false);
    expect(await logout()).toEqual({ ok: false });
    expect(gates.destroy).not.toHaveBeenCalled();
    privacyHeaders();
  });

  it("does not allow caching or referrer propagation of an owner OTP request", async () => {
    const request = requestAffiliateAccessEmail as unknown as (args: {
      data: { email: string; purpose: "owner" };
    }) => Promise<{ status: string }>;
    expect(await request({ data: { email: "owner@example.invalid", purpose: "owner" } })).toEqual({
      status: "requested",
    });
    privacyHeaders();
  });
});

describe("Irreversible actions distinguish uncertain outcomes from definitive refusals", () => {
  const id = "00000000-0000-4000-8000-000000000999";
  it("does not tell operators to retry an unconfirmed decision or send mail prematurely", async () => {
    gates.decide.mockRejectedValueOnce(new Error("synthetic committed response lost"));
    expect(
      await reviewAffiliateApplication({ data: { id, decision: "aprovada", reason: null } }),
    ).toMatchObject({ ok: false, uncertain: true });
    expect(gates.email).not.toHaveBeenCalled();
    gates.decide.mockResolvedValueOnce(false);
    const refusal = await reviewAffiliateApplication({
      data: { id, decision: "aprovada", reason: null },
    });
    expect(refusal.ok).toBe(false);
    expect(refusal).not.toHaveProperty("uncertain");
  });
  it("distinguishes an ambiguous deletion from a confirmed negative result", async () => {
    const data = {
      id,
      emailConfirmation: "synthetic@example.invalid",
      reason: "solicitacao_titular" as const,
    };
    gates.erase.mockRejectedValueOnce(new Error("synthetic connection loss"));
    expect(await eraseAffiliateApplicationAdmin({ data })).toMatchObject({
      ok: false,
      uncertain: true,
    });
    gates.erase.mockResolvedValueOnce(false);
    const refusal = await eraseAffiliateApplicationAdmin({ data });
    expect(refusal.ok).toBe(false);
    expect(refusal).not.toHaveProperty("uncertain");
  });
  it("does not claim provider delivery or expose internal error details when invite outcome is ambiguous", async () => {
    gates.readApplicantEmail.mockResolvedValue("synthetic@example.invalid");
    gates.invite.mockRejectedValueOnce(new Error("SYNTHETIC_PRIVATE_PROVIDER_DETAIL"));
    const result = await resendAffiliateApplicantInvite({ data: { id } });
    expect(result).toMatchObject({ ok: false, uncertain: true });
    expect(JSON.stringify(result)).not.toContain("SYNTHETIC_PRIVATE_PROVIDER_DETAIL");
    gates.invite.mockResolvedValueOnce(false);
    expect(await resendAffiliateApplicantInvite({ data: { id } })).toMatchObject({
      ok: false,
      uncertain: true,
    });
    gates.readApplicantEmail.mockResolvedValueOnce(null);
    const absent = await resendAffiliateApplicantInvite({ data: { id } });
    expect(absent.ok).toBe(false);
    expect(absent).not.toHaveProperty("uncertain");
  });
});
