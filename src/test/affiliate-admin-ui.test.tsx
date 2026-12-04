import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { summarizeNotificationCoverage } from "@/lib/affiliate-notification-coverage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  getAffiliateAdminSession: vi.fn(),
  getAffiliateApplications: vi.fn(),
  getAffiliateApplicationPrivateDetail: vi.fn(),
  resendAffiliateApplicantInvite: vi.fn(),
  loginAffiliateAdmin: vi.fn(),
  logoutAffiliateAdmin: vi.fn(),
  reviewAffiliateApplication: vi.fn(),
  eraseAffiliateApplicationAdmin: vi.fn(),
  getAffiliateOperationalReadiness: vi.fn(),
  getAffiliateRetentionPreview: vi.fn(),
  getPendingAffiliateOwnerActivations: vi.fn(),
  createPendingAffiliateOwnerActivationLink: vi.fn(),
  resendPendingAffiliateOwnerEmail: vi.fn(),
}));

vi.mock("@/lib/affiliate-functions", () => server);
vi.mock("@/components/site", () => ({ LOGO: "/logo-test.svg" }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (config: { component: React.ComponentType }) => config,
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));

import { AFFILIATE_ADMIN_IDLE_LOCK_MS, AffiliateAdminPage as Page } from "@/routes/admin.afiliadas";
const candidate = {
  id: "00000000-0000-4000-8000-000000000002",
  full_name: "Segredo da candidata",
  age: 25,
  city: "Belo Horizonte",
  state: "MG",
  hair_type: "Cacheado",
  email: "secret-candidate@example.invalid",
  instagram_url: "https://instagram.com/qa",
  tiktok_url: "https://tiktok.com/@qa",
  motivation: "Esta é uma motivação fictícia criada para verificar o painel em testes.",
  status: "pendente",
  created_at: "2026-11-09T12:00:00Z",
  reviewed_at: null,
  vonix_affiliate_mail_outbox: [],
};

function list(applications: unknown[] = [candidate]) {
  return {
    ok: true,
    applications,
    total: applications.length,
    stats: { pendente: applications.length, aprovada: 0, recusada: 0 },
    mailStats: { pendente: 0, processando: 0, enviado: 0, falhou: 0, incerto: 0 },
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  server.getAffiliateAdminSession.mockResolvedValue({ authenticated: true });
  server.getPendingAffiliateOwnerActivations.mockResolvedValue({ ok: false, owners: [] });
  server.logoutAffiliateAdmin.mockResolvedValue({ ok: true });
  server.loginAffiliateAdmin.mockResolvedValue({ ok: true });
  server.eraseAffiliateApplicationAdmin.mockResolvedValue({ ok: true });
  server.resendAffiliateApplicantInvite.mockResolvedValue({ ok: true });
  server.getAffiliateOperationalReadiness.mockResolvedValue({
    ok: true,
    recruitmentOpen: false,
    databaseResponding: true,
    governanceResponding: false,
    checks: [{ id: "migration", label: "Migração de governança atestada", ok: false }],
  });
  server.getAffiliateApplications.mockResolvedValue(list());
  server.getAffiliateRetentionPreview.mockResolvedValue({
    ok: true,
    pendingEligible: 5,
    rejectedEligible: 9,
    executedDeletions: 0,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Vonix affiliate private panel", () => {
  it("allows manual screen protection while retaining the queue position", async () => {
    const second = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000003",
      full_name: "Segunda candidata QA",
    };
    server.getAffiliateApplications.mockResolvedValue(list([candidate, second]));
    render(<Page />);
    await screen.findByText(candidate.full_name);
    fireEvent.click(screen.getByRole("button", { name: "Analisar uma por vez" }));
    fireEvent.click(screen.getByRole("button", { name: "Próxima candidatura" }));
    expect(screen.getByText(second.full_name)).toBeInTheDocument();
    const checks = server.getAffiliateAdminSession.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Proteger tela" }));
    expect(screen.getByText(/Tela protegida por solicitação da equipe/)).toBeInTheDocument();
    expect(screen.queryByText(second.full_name)).not.toBeInTheDocument();
    expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(checks);
    fireEvent.click(screen.getByRole("button", { name: "Retomar acesso seguro" }));
    await screen.findByText(second.full_name);
    expect(screen.getByText("Candidatura 2 de 2")).toBeInTheDocument();
    expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(checks + 1);
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  });

  it("locks an idle visible panel without polling and resumes only after explicit session verification", async () => {
    vi.useFakeTimers();
    try {
      await act(async () => {
        render(<Page />);
      });
      expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /^APROVAR$/ }));
      expect(screen.getByRole("button", { name: /^Confirmar aprovação$/ })).toBeInTheDocument();
      const checks = server.getAffiliateAdminSession.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AFFILIATE_ADMIN_IDLE_LOCK_MS);
      });
      expect(screen.queryByText(candidate.full_name)).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^Confirmar aprovação$/ }),
      ).not.toBeInTheDocument();
      expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(checks);
      fireEvent.focus(window);
      expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(checks);
      let finish!: (value: unknown) => void;
      server.getAffiliateAdminSession.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Retomar acesso seguro" }));
      });
      expect(screen.queryByText(candidate.full_name)).not.toBeInTheDocument();
      expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(checks + 1);
      await act(async () => {
        finish({ authenticated: true });
      });
      expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^Confirmar aprovação$/ }),
      ).not.toBeInTheDocument();
      expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
    } finally {
      cleanup();
      vi.useRealTimers();
    }
  });

  it("extends the idle window after deliberate activity and keeps an expired session concealed", async () => {
    vi.useFakeTimers();
    try {
      await act(async () => {
        render(<Page />);
      });
      expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AFFILIATE_ADMIN_IDLE_LOCK_MS - 1000);
      });
      fireEvent.keyDown(window, { key: "Tab" });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AFFILIATE_ADMIN_IDLE_LOCK_MS - 1000);
      });
      expect(screen.queryByText(candidate.full_name)).not.toBeInTheDocument();
      server.getAffiliateAdminSession.mockResolvedValueOnce({ authenticated: false });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Retomar acesso seguro" }));
      });
      expect(screen.queryByText(candidate.full_name)).not.toBeInTheDocument();
      expect(
        screen.getByText(/Sua sessão expirou ou sua permissão foi alterada/),
      ).toBeInTheDocument();
    } finally {
      cleanup();
      vi.useRealTimers();
    }
  });

  it("reviews one pending application at a time without automatic decisions or private reads", async () => {
    const second = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000003",
      full_name: "Segunda candidata fictícia",
    };
    server.getAffiliateApplications.mockResolvedValue(list([candidate, second]));
    render(<Page />);
    await screen.findByText(candidate.full_name);
    expect(screen.getByText(second.full_name)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Analisar uma por vez" }));
    expect(screen.getByText("Candidatura 1 de 2")).toBeInTheDocument();
    expect(screen.queryByText(second.full_name)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Próxima candidatura" }));
    expect(screen.getByText("Candidatura 2 de 2")).toBeInTheDocument();
    expect(screen.queryByText(candidate.full_name)).not.toBeInTheDocument();
    expect(screen.getByText(second.full_name)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Próxima candidatura" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Candidatura anterior" }));
    fireEvent.click(screen.getByRole("button", { name: "Exibir lista completa" }));
    expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
    expect(screen.getByText(second.full_name)).toBeInTheDocument();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
    expect(server.getAffiliateApplicationPrivateDetail).not.toHaveBeenCalled();
  });

  it("continues at the next pending candidate after confirming a focused decision", async () => {
    const second = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000003",
      full_name: "Segunda candidata QA",
    };
    const third = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000004",
      full_name: "Terceira candidata QA",
    };
    server.getAffiliateApplications.mockResolvedValue(list([candidate, second, third]));
    server.reviewAffiliateApplication.mockImplementationOnce(async () => {
      server.getAffiliateApplications.mockResolvedValue(list([candidate, third]));
      return { ok: true, notification: "queued" };
    });
    render(<Page />);
    await screen.findByText(candidate.full_name);
    fireEvent.click(screen.getByRole("button", { name: "Analisar uma por vez" }));
    fireEvent.click(screen.getByRole("button", { name: "Próxima candidatura" }));
    expect(screen.getByText(second.full_name)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^APROVAR$/ }));
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Confirmar aprovação$/ }));
    await screen.findByText(third.full_name);
    expect(screen.queryByText(candidate.full_name)).not.toBeInTheDocument();
    expect(screen.getByText("Candidatura 2 de 2")).toBeInTheDocument();
    expect(server.reviewAffiliateApplication).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Candidatura anterior" }));
    expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
  });
  it("discards a pending private response when moving to another focused candidate", async () => {
    const second = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000003",
      full_name: "Outra candidata fictícia",
    };
    server.getAffiliateApplications.mockResolvedValue(list([candidate, second]));
    let finish!: (value: unknown) => void;
    server.getAffiliateApplicationPrivateDetail.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<Page />);
    await screen.findByText(candidate.full_name);
    fireEvent.click(screen.getByRole("button", { name: "Analisar uma por vez" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as respostas" }));
    await waitFor(() => expect(server.getAffiliateApplicationPrivateDetail).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Próxima candidatura" }));
    await act(async () =>
      finish({
        ok: true,
        detail: {
          acceptedAt: "2026-11-09T12:00:00Z",
          answers: { street: "Rua sintética que não pode reaparecer" },
        },
      }),
    );
    expect(screen.getByText(second.full_name)).toBeInTheDocument();
    expect(screen.queryByText("Rua sintética que não pode reaparecer")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Candidatura anterior" }));
    expect(screen.queryByText("Rua sintética que não pode reaparecer")).not.toBeInTheDocument();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  });

  it("clears legacy administrative password and authenticator OTP when a background tab is hidden", async () => {
    server.getAffiliateAdminSession.mockResolvedValue({ authenticated: false });
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      render(<Page />);
      await screen.findByText("Acesso da equipe");
      const legacy = screen.getByText("Acesso antigo com aplicativo autenticador (uso restrito)");
      fireEvent.click(legacy);
      fireEvent.change(screen.getByLabelText("Senha administrativa"), {
        target: { value: "Synthetic-Secret-C35-Not-Real" },
      });
      fireEvent.change(screen.getByLabelText("Código do autenticador"), {
        target: { value: "123456" },
      });
      expect(screen.getByLabelText("Senha administrativa")).toHaveValue(
        "Synthetic-Secret-C35-Not-Real",
      );
      expect(screen.getByLabelText("Código do autenticador")).toHaveValue("123456");
      spy.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      expect(screen.getByLabelText("Senha administrativa")).toHaveValue("");
      expect(screen.getByLabelText("Código do autenticador")).toHaveValue("");
      expect(server.loginAffiliateAdmin).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it("C44 unlocks a new legacy login after backgrounding an indefinitely pending attempt", async () => {
    server.getAffiliateAdminSession.mockResolvedValue({ authenticated: false });
    let finishOld!: (value: { ok: boolean }) => void;
    let finishFresh!: (value: { ok: boolean; reason?: string }) => void;
    server.loginAffiliateAdmin
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishOld = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFresh = resolve;
          }),
      );
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      render(<Page />);
      await screen.findByText("Acesso da equipe");
      fireEvent.click(screen.getByText("Acesso antigo com aplicativo autenticador (uso restrito)"));
      const password = screen.getByLabelText("Senha administrativa");
      const otp = screen.getByLabelText("Código do autenticador");
      fireEvent.change(password, { target: { value: "Synthetic-Old-Admin-Password" } });
      fireEvent.change(otp, { target: { value: "123456" } });
      fireEvent.click(screen.getByRole("button", { name: /Acessar inscrições/ }));
      await waitFor(() => expect(server.loginAffiliateAdmin).toHaveBeenCalledTimes(1));
      expect(screen.getByRole("button", { name: /Verificando acesso/ })).toBeDisabled();
      visibility.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      visibility.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      expect(screen.queryByRole("button", { name: /Verificando acesso/ })).not.toBeInTheDocument();
      fireEvent.change(password, { target: { value: "Synthetic-New-Admin-Password" } });
      fireEvent.change(otp, { target: { value: "654321" } });
      expect(screen.getByRole("button", { name: /Acessar inscrições/ })).toBeEnabled();
      fireEvent.click(screen.getByRole("button", { name: /Acessar inscrições/ }));
      await waitFor(() => expect(server.loginAffiliateAdmin).toHaveBeenCalledTimes(2));
      await act(async () => {
        finishOld({ ok: true });
        await Promise.resolve();
      });
      // The old response must not release the new busy lock or clear new OTP.
      expect(screen.getByRole("button", { name: /Verificando acesso/ })).toBeDisabled();
      expect(password).toHaveValue("Synthetic-New-Admin-Password");
      expect(otp).toHaveValue("654321");
      expect(server.getAffiliateApplications).not.toHaveBeenCalled();
      await act(async () => {
        finishFresh({ ok: false, reason: "Synthetic invalid credentials" });
        await Promise.resolve();
      });
      expect(screen.getByText("Synthetic invalid credentials")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Verificando acesso/ })).not.toBeInTheDocument();
      expect(password).toHaveValue("");
      expect(otp).toHaveValue("");
    } finally {
      visibility.mockRestore();
    }
  });

  it("ignores a stale legacy administrator login error after the tab is hidden", async () => {
    server.getAffiliateAdminSession.mockResolvedValue({ authenticated: false });
    let rejectLogin!: (reason: Error) => void;
    const pending = new Promise<never>((_resolve, reject) => {
      rejectLogin = reject;
    });
    server.loginAffiliateAdmin.mockReturnValueOnce(pending);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      render(<Page />);
      await screen.findByText("Acesso da equipe");
      fireEvent.click(screen.getByText("Acesso antigo com aplicativo autenticador (uso restrito)"));
      fireEvent.change(screen.getByLabelText("Senha administrativa"), {
        target: { value: "Synthetic-Legacy-Password-Not-Real" },
      });
      fireEvent.change(screen.getByLabelText("Código do autenticador"), {
        target: { value: "123456" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Acessar inscrições/ }));
      await waitFor(() => expect(server.loginAffiliateAdmin).toHaveBeenCalledOnce());
      visibility.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await act(async () => {
        rejectLogin(new Error("synthetic network error"));
        try {
          await pending;
        } catch {
          /* synthetic rejection expected */
        }
      });
      expect(
        screen.queryByText("Não foi possível autenticar. Tente novamente."),
      ).not.toBeInTheDocument();
    } finally {
      visibility.mockRestore();
    }
  });

  it("supports Instagram, TikTok and email searches without exposing private applicant fields", async () => {
    render(<Page />);
    await screen.findByText("Segredo da candidata");
    const search = screen.getByRole("textbox", {
      name: "Buscar por nome, Instagram, TikTok ou e-mail",
    });
    expect(search).toHaveAttribute("placeholder", "Nome, Instagram, TikTok ou e-mail");
    fireEvent.change(search, { target: { value: "@qa" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenCalledWith({
        data: expect.objectContaining({ status: "pendente", search: "@qa" }),
      }),
    );
    expect(screen.queryByText("529.982.247-25")).not.toBeInTheDocument();
  });

  it("provides a keyboard-accessible skip link to the protected dashboard main region", () => {
    render(<Page />);
    expect(screen.getByRole("link", { name: "Pular para o painel de afiliadas" })).toHaveAttribute(
      "href",
      "#conteudo-admin-afiliadas",
    );
    expect(screen.getByRole("main")).toHaveAttribute("id", "conteudo-admin-afiliadas");
    expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
  });

  it("shows full confidential answers only after deliberate request and hides them again", async () => {
    server.getAffiliateApplicationPrivateDetail.mockResolvedValueOnce({
      ok: true,
      detail: {
        acceptedAt: "2026-11-09T12:00:00Z",
        answers: {
          cpf: "529.982.247-25",
          phone: "(31) 99999-9999",
          email: "secret-candidate@example.invalid",
          street: "Rua de Teste",
          number: "10",
        },
      },
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    expect(screen.queryByText("529.982.247-25")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as respostas" }));
    expect(await screen.findByText("529.982.247-25")).toBeInTheDocument();
    expect(screen.getByText("Rua de Teste")).toBeInTheDocument();
    expect(server.getAffiliateApplicationPrivateDetail).toHaveBeenCalledWith({
      data: { id: candidate.id },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ocultar respostas" }));
    expect(screen.queryByText("529.982.247-25")).not.toBeInTheDocument();
  });

  it("requires a second explicit confirmation and sends only the stored application ID", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reenviar acesso" }));
    expect(screen.getByText(/Solicitar novo convite para/)).toBeInTheDocument();
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar tentativa de convite" }));
    await waitFor(() =>
      expect(server.resendAffiliateApplicantInvite).toHaveBeenCalledWith({
        data: { id: candidate.id },
      }),
    );
    expect(await screen.findByText(/O Supabase aceitou uma nova tentativa/)).toBeInTheDocument();
    expect(
      screen.getByText(/A entrega do e-mail e a ativação do acesso ainda precisam/),
    ).toBeInTheDocument();
  });

  it("discards a delayed invite result when the reviewer logs out", async () => {
    let finish!: (value: { ok: true }) => void;
    server.resendAffiliateApplicantInvite.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reenviar acesso" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar tentativa de convite" }));
    await waitFor(() => expect(server.resendAffiliateApplicantInvite).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    await act(async () => finish({ ok: true }));
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText(/O Supabase aceitou uma nova tentativa/)).not.toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
  });

  it("allows cancelling an access resend without contacting the provider", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reenviar acesso" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar reenvio" }));
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();
    expect(screen.queryByText(/Solicitar novo convite para/)).not.toBeInTheDocument();
  });

  it("does not claim a recovery email was sent when the provider rejected it", async () => {
    server.resendAffiliateApplicantInvite.mockResolvedValueOnce({
      ok: false,
      reason: "O provedor não confirmou o convite.",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reenviar acesso" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar tentativa de convite" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O provedor não confirmou o convite.",
    );
    expect(screen.queryByText(/O Supabase aceitou uma nova tentativa/)).not.toBeInTheDocument();
  });

  it("returns to a populated page after approving the last pending candidate on the final page", async () => {
    const lastCandidate = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000041",
      full_name: "Última candidata fictícia",
      email: "last@example.invalid",
    };
    server.getAffiliateApplications
      .mockResolvedValueOnce({ ...list([candidate]), total: 41 })
      .mockResolvedValueOnce({ ...list([lastCandidate]), total: 41 })
      .mockResolvedValueOnce({ ...list([candidate]), total: 40 });
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: true,
      emailSent: false,
      notification: "queued",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    expect(await screen.findByText("Última candidata fictícia")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "pendente", page: 0, search: undefined, mailStatus: null },
      }),
    );
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
  });

  it("returns to the previous page after erasing the last candidate on the final page", async () => {
    const lastCandidate = {
      ...candidate,
      id: "00000000-0000-4000-8000-000000000041",
      full_name: "Última candidata fictícia",
      email: "last@example.invalid",
    };
    server.getAffiliateApplications
      .mockResolvedValueOnce({ ...list([candidate]), total: 41 })
      .mockResolvedValueOnce({ ...list([lastCandidate]), total: 41 })
      .mockResolvedValueOnce({ ...list([candidate]), total: 40 });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    expect(await screen.findByText("Última candidata fictícia")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Exclusão de dados/i }));
    fireEvent.change(screen.getByLabelText(/Confirme digitando o e-mail da candidata/i), {
      target: { value: lastCandidate.email },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar exclusão definitiva/i }));
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "pendente", page: 0, search: undefined, mailStatus: null },
      }),
    );
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
  });

  it("does not show stale applicant data while changing search filters", async () => {
    let finish!: (value: ReturnType<typeof list>) => void;
    server.getAffiliateApplications.mockResolvedValueOnce(list()).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Aprovadas/i }));
    expect(screen.getByText("Carregando inscrições...")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();
    await act(async () => finish(list([])));
    expect(screen.getByText("Nenhuma inscrição encontrada")).toBeInTheDocument();
  });

  it("distinguishes a failed list from a verified empty list and retries the same filter", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    server.getAffiliateApplications.mockRejectedValueOnce(new Error("synthetic outage"));
    fireEvent.click(screen.getByRole("button", { name: /Aprovadas/i }));
    expect(await screen.findByText("Não foi possível consultar as inscrições")).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma inscrição encontrada")).not.toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Aprovadas/i })).toHaveTextContent("—");
    server.getAffiliateApplications.mockResolvedValueOnce(list([]));
    fireEvent.click(screen.getByRole("button", { name: "Tentar consulta novamente" }));
    expect(await screen.findByText("Nenhuma inscrição encontrada")).toBeInTheDocument();
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "aprovada", page: 0, search: undefined, mailStatus: null },
    });
  });

  it("keeps the authenticated operator in the workspace after the initial list fails", async () => {
    server.getAffiliateApplications.mockRejectedValueOnce(new Error("synthetic outage"));
    render(<Page />);
    expect(await screen.findByText("Não foi possível consultar as inscrições")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
    expect(screen.queryByText("Entrar com sua conta pessoal")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar consulta novamente" }));
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    expect(server.loginAffiliateAdmin).not.toHaveBeenCalled();
  });

  it("keeps a failed decision message after refreshing the list", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: false,
      reason: "Inscrição já analisada. Atualize a lista.",
    });
    render(<Page />);
    await screen.findByText("Segredo da candidata");
    fireEvent.click(screen.getByRole("button", { name: /^APROVAR$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    expect(
      await screen.findByText("Inscrição já analisada. Atualize a lista."),
    ).toBeInTheDocument();
    expect(server.reviewAffiliateApplication).toHaveBeenCalledOnce();
  });

  it("does not restore candidate PII from a request that resolves after logout", async () => {
    let resolveStale!: (value: ReturnType<typeof list>) => void;
    const stale = new Promise<ReturnType<typeof list>>((resolve) => {
      resolveStale = resolve;
    });
    server.getAffiliateApplications.mockResolvedValueOnce(list()).mockReturnValueOnce(stale);

    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Aprovadas/i }));
    await waitFor(() => expect(server.getAffiliateApplications).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();

    await act(async () => {
      resolveStale(list());
    });
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();
  });

  it("clears candidate PII when authorization expires on an admin request", async () => {
    server.getAffiliateApplications
      .mockResolvedValueOnce(list())
      .mockResolvedValueOnce({ ok: false, reason: "Acesso negado. Faça login novamente." });

    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Aprovadas/i }));
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
  });

  it("does not restore a decision notice or private data when logout wins the race", async () => {
    let resolveDecision!: (value: { ok: true; emailSent: false }) => void;
    const pendingDecision = new Promise<{ ok: true; emailSent: false }>((resolve) => {
      resolveDecision = resolve;
    });
    server.reviewAffiliateApplication.mockReturnValueOnce(pendingDecision);

    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    await waitFor(() => expect(server.reviewAffiliateApplication).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();

    await act(async () => {
      resolveDecision({ ok: true, emailSent: false });
    });
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Inscrição aprovada.")).not.toBeInTheDocument();
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
  });

  it("does not promise an email was sent when the notification provider is unconfigured", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: true,
      emailSent: false,
      notification: "unconfigured",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    expect(await screen.findByText(/Provedor de e-mails não configurado/)).toBeInTheDocument();
    expect(screen.queryByText(/Notificação enviada/)).not.toBeInTheDocument();
  });

  it("uses the persisted notification outcome rather than a stale email in the list", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: true,
      emailSent: false,
      notification: "not_applicable",
    });
    render(<Page />);
    await screen.findByText("Segredo da candidata");
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    expect(
      await screen.findByText(/Sem e-mail cadastrado.*contato telefônico é manual/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Notificação registrada na fila/)).not.toBeInTheDocument();
  });

  it("distinguishes provider acceptance from actual delivery", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: true,
      emailSent: true,
      notification: "accepted",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "RECUSAR" }));
    expect(screen.getByLabelText("Motivo da recusa")).toHaveValue("seguidores_insuficientes");
    fireEvent.change(screen.getByLabelText("Motivo da recusa"), {
      target: { value: "engajamento_insuficiente" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar recusa" }));
    await waitFor(() =>
      expect(server.reviewAffiliateApplication).toHaveBeenCalledWith({
        data: { id: candidate.id, decision: "recusada", reason: "engajamento_insuficiente" },
      }),
    );
    expect(
      await screen.findByText(/Notificação aceita pelo provedor; entrega não confirmada/),
    ).toBeInTheDocument();
  });

  it("requires deliberate confirmation for each irreversible decision", async () => {
    server.reviewAffiliateApplication.mockResolvedValue({ ok: true, emailSent: false });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "RECUSAR" }));
    expect(screen.getByText(/Confirmar recusa de Segredo da candidata/)).toBeInTheDocument();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("button", { name: "Confirmar recusa" })).not.toBeInTheDocument();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "RECUSAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar recusa" }));
    await waitFor(() =>
      expect(server.reviewAffiliateApplication).toHaveBeenCalledWith({
        data: { id: candidate.id, decision: "recusada", reason: "seguidores_insuficientes" },
      }),
    );
    expect(server.reviewAffiliateApplication).toHaveBeenCalledTimes(1);
  });

  it("opens global uncertain mail triage with a database-backed filter and can clear it", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    const uncertain = screen.getByRole("button", { name: "Ver notificações: incertos" });
    fireEvent.click(uncertain);
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "todas", page: 0, search: undefined, mailStatus: "incerto" },
      }),
    );
    expect(uncertain).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(uncertain);
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "todas", page: 0, search: undefined, mailStatus: null },
      }),
    );
    expect(uncertain).toHaveAttribute("aria-pressed", "false");
  });

  it("calculates global decision coverage without interpreting absent rows as failed delivery", () => {
    const counts = { pendente: 1, processando: 1, enviado: 3, falhou: 1, incerto: 1 };
    expect(summarizeNotificationCoverage({ aprovada: 8, recusada: 6 }, counts)).toEqual({
      decided: 14,
      recorded: 7,
      missing: 7,
      attention: 2,
    });
    expect(summarizeNotificationCoverage({ aprovada: 2, recusada: 2 }, counts)).toBeNull();
    expect(summarizeNotificationCoverage({ aprovada: -1, recusada: 2 }, counts)).toBeNull();
    expect(
      summarizeNotificationCoverage(
        { aprovada: 0, recusada: 0 },
        { pendente: 0, processando: 0, enviado: 0, falhou: 0, incerto: 0 },
      ),
    ).toEqual({ decided: 0, recorded: 0, missing: 0, attention: 0 });
  });

  it("shows the reviewed decision queue and missing record guidance without sending email", async () => {
    const missing = { ...candidate, status: "aprovada", reviewed_at: "2026-11-10T12:00:00Z" };
    const noEmail = {
      ...missing,
      id: "00000000-0000-4000-8000-000000000003",
      full_name: "Candidata sintética sem email",
      email: null,
    };
    const reviewed = {
      ...list([missing, noEmail]),
      stats: { pendente: 0, aprovada: 8, recusada: 6 },
      mailStats: { pendente: 0, processando: 0, enviado: 8, falhou: 0, incerto: 0 },
    };
    server.getAffiliateApplications.mockResolvedValue(reviewed);
    render(<Page />);
    const operations = await screen.findByTestId("affiliate-c174-notification-operations");
    await within(operations).findByText("Sem registro na fila");
    expect(within(operations).getByText("6")).toBeInTheDocument();
    expect(within(operations).getByText(/Não significa falha de envio/)).toBeInTheDocument();
    expect(screen.getAllByTestId("affiliate-c174-mail-guidance")[0]).toHaveTextContent(
      "Reenviar acesso é um fluxo diferente",
    );
    expect(screen.getAllByTestId("affiliate-c174-mail-guidance")[1]).toHaveTextContent(
      "Sem e-mail cadastrado",
    );
    fireEvent.click(
      within(operations).getByRole("button", { name: "Ver todas as decisões analisadas" }),
    );
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "todas", page: 0, search: undefined, mailStatus: null },
      }),
    );
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  });

  it("requests contact reconciliation on demand, hides stale counts and never sends messages", async () => {
    const reviewed = {
      ...list([]),
      stats: { pendente: 0, aprovada: 8, recusada: 6 },
      mailStats: { pendente: 0, processando: 0, enviado: 8, falhou: 0, incerto: 0 },
    };
    server.getAffiliateApplications.mockResolvedValue(reviewed);
    render(<Page />);
    const operations = await screen.findByTestId("affiliate-c174-notification-operations");
    await within(operations).findByText("Sem registro na fila");
    expect(within(operations).queryByText("Com e-mail · revisar")).toBeNull();
    server.getAffiliateApplications.mockResolvedValueOnce({
      ...reviewed,
      contactBreakdown: { withEmail: 0, withoutEmail: 6 },
    });
    fireEvent.click(
      within(operations).getByRole("button", { name: "Conferir contagens por contato" }),
    );
    await within(operations).findByText("Com e-mail · revisar");
    expect(within(operations).getByText("Sem e-mail · contato distinto")).toBeInTheDocument();
    expect(server.getAffiliateApplications.mock.lastCall?.[0].data.includeContactBreakdown).toBe(
      true,
    );
    fireEvent.click(within(operations).getByRole("button", { name: "Atualizar notificações" }));
    await within(operations).findByText("Sem registro na fila");
    expect(within(operations).queryByText("Com e-mail · revisar")).toBeNull();
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  });

  it("C175 opens and clears the global missing-only filter without a textual search", async () => {
    const reviewed = {
      ...list([{ ...candidate, status: "aprovada", reviewed_at: "2026-11-10T12:00:00Z" }]),
      stats: { pendente: 0, aprovada: 1, recusada: 0 },
    };
    server.getAffiliateApplications.mockResolvedValue(reviewed);
    render(<Page />);
    const operations = await screen.findByTestId("affiliate-c174-notification-operations");
    await within(operations).findByText("Sem registro na fila");
    fireEvent.change(screen.getByRole("textbox", { name: /Buscar por nome/ }), {
      target: { value: "unsent draft" },
    });
    fireEvent.click(
      within(operations).getByRole("button", { name: "Ver somente decisões sem registro" }),
    );
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "todas", page: 0, search: undefined, mailStatus: "sem_registro" },
      }),
    );
    expect(await screen.findByText("Notificações — Sem registro")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Buscar por nome/ })).not.toBeInTheDocument();
    expect(
      within(operations).getByRole("button", { name: "Ver somente decisões sem registro" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(
      within(operations).getByRole("button", { name: "Ver somente decisões sem registro" }),
    );
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "todas", page: 0, search: undefined, mailStatus: null },
      }),
    );
    expect(await screen.findByRole("textbox", { name: /Buscar por nome/ })).toHaveValue("");
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();
  });

  it("opens separate globally paginated contact queues without triggering communications", async () => {
    server.getAffiliateApplications.mockResolvedValue({
      ...list([{ ...candidate, status: "aprovada", reviewed_at: "2026-11-10T12:00:00Z" }]),
      stats: { pendente: 0, aprovada: 1, recusada: 0 },
    });
    render(<Page />);
    const operations = await screen.findByTestId("affiliate-c174-notification-operations");
    for (const [label, filter] of [
      ["Sem registro · com e-mail", "sem_registro_com_email"],
      ["Sem registro · sem e-mail", "sem_registro_sem_email"],
    ] as const) {
      const button = await within(operations).findByRole("button", { name: label });
      fireEvent.click(button);
      await waitFor(() =>
        expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
          data: { status: "todas", page: 0, search: undefined, mailStatus: filter },
        }),
      );
      await waitFor(() =>
        expect(within(operations).getByRole("button", { name: label })).toHaveAttribute(
          "aria-pressed",
          "true",
        ),
      );
      expect(screen.queryByRole("textbox", { name: /Buscar por nome/ })).not.toBeInTheDocument();
    }
    expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  });

  it("does not show stale coverage after failed refresh or inconsistent totals", async () => {
    const result = {
      ...list(),
      stats: { pendente: 1, aprovada: 2, recusada: 1 },
      mailStats: { pendente: 0, processando: 0, enviado: 1, falhou: 0, incerto: 0 },
    };
    server.getAffiliateApplications.mockResolvedValue(result);
    render(<Page />);
    const operations = await screen.findByTestId("affiliate-c174-notification-operations");
    await within(operations).findByText("Sem registro na fila");
    server.getAffiliateApplications.mockRejectedValueOnce(new Error("synthetic network failure"));
    fireEvent.click(within(operations).getByRole("button", { name: "Atualizar notificações" }));
    expect(await within(operations).findByText(/Cobertura indisponível/)).toBeInTheDocument();
    expect(within(operations).queryByText("Sem registro na fila")).not.toBeInTheDocument();
    server.getAffiliateApplications.mockResolvedValueOnce({
      ...result,
      mailStats: { ...result.mailStats, enviado: 4 },
    });
    fireEvent.click(within(operations).getByRole("button", { name: "Atualizar notificações" }));
    expect(
      await within(operations).findByText(/Os totais não permitem conciliar/),
    ).toBeInTheDocument();
    expect(within(operations).queryByText("Sem registro na fila")).not.toBeInTheDocument();
  });

  it("mostra o diagnóstico privado sem expor segredos", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Verificar preparação" }));
    expect(await screen.findByText("Migração de governança atestada")).toBeInTheDocument();
    expect(screen.getByText("As inscrições permanecem bloqueadas.")).toBeInTheDocument();
    expect(server.getAffiliateOperationalReadiness).toHaveBeenCalledOnce();
  });

  it("shows only aggregate, read-only retention counts to authenticated administrators", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    expect(server.getAffiliateRetentionPreview).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Pendentes há pelo menos/i), {
      target: { value: "120" },
    });
    fireEvent.change(screen.getByLabelText(/Recusadas há pelo menos/i), {
      target: { value: "240" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
    await waitFor(() =>
      expect(server.getAffiliateRetentionPreview).toHaveBeenCalledWith({
        data: { pendingDays: 120, rejectedDays: 240 },
      }),
    );
    expect(await screen.findByText("5")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(
      screen.getByText(/Critérios desta consulta: pendentes há pelo menos 120/),
    ).toBeInTheDocument();
    expect(screen.getByText(/recusadas há pelo menos 240 dias/)).toBeInTheDocument();
    expect(screen.getByText(/Exclusões executadas por esta consulta: 0/)).toBeInTheDocument();
    expect(server.eraseAffiliateApplicationAdmin).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Pendentes há pelo menos/i), {
      target: { value: "121" },
    });
    expect(screen.queryByText(/Exclusões executadas por esta consulta: 0/)).not.toBeInTheDocument();
  });

  it("does not restore a stale retention preview after administrator logout", async () => {
    let finish!: (value: {
      ok: true;
      pendingEligible: number;
      rejectedEligible: number;
      executedDeletions: number;
    }) => void;
    const delayed = new Promise<{
      ok: true;
      pendingEligible: number;
      rejectedEligible: number;
      executedDeletions: number;
    }>((resolve) => {
      finish = resolve;
    });
    server.getAffiliateRetentionPreview.mockReturnValueOnce(delayed);
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
    await waitFor(() => expect(server.getAffiliateRetentionPreview).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    await act(async () => {
      finish({ ok: true, pendingEligible: 42, rejectedEligible: 11, executedDeletions: 0 });
    });
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Prévia de retenção LGPD")).not.toBeInTheDocument();
    expect(screen.queryByText(/Exclusões executadas por esta consulta/)).not.toBeInTheDocument();
  });

  it("does not link untrusted social profiles supplied by stored applications", async () => {
    server.getAffiliateApplications.mockResolvedValueOnce(
      list([
        {
          ...candidate,
          instagram_url: "https://someone:password@instagram.com/qa",
          tiktok_url: "https://tiktok.com/@qa?redirect=https://evil.invalid",
        },
      ]),
    );
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Instagram/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /TikTok/i })).not.toBeInTheDocument();
  });

  it("requires exact email confirmation before a candidate can be erased", async () => {
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Exclusão de dados/i }));
    const destructive = screen.getByRole("button", { name: /Confirmar exclusão definitiva/i });
    expect(destructive).toBeDisabled();
    const confirmation = screen.getByLabelText(/Confirme digitando o e-mail da candidata/i);
    fireEvent.change(confirmation, { target: { value: "wrong@example.com" } });
    expect(destructive).toBeDisabled();
    fireEvent.change(confirmation, { target: { value: "secret-candidate@example.invalid" } });
    expect(destructive).toBeEnabled();
    fireEvent.click(destructive);
    await waitFor(() =>
      expect(server.eraseAffiliateApplicationAdmin).toHaveBeenCalledWith({
        data: {
          id: candidate.id,
          emailConfirmation: candidate.email,
          reason: "solicitacao_titular",
        },
      }),
    );
    expect(screen.queryByText("Exclusão irreversível da candidatura")).not.toBeInTheDocument();
  });

  it("discards an outdated retention result after editing the intervals", async () => {
    let finishOld!: (value: {
      ok: true;
      pendingEligible: number;
      rejectedEligible: number;
      executedDeletions: number;
    }) => void;
    server.getAffiliateRetentionPreview
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishOld = resolve;
        }),
      )
      .mockResolvedValueOnce({
        ok: true,
        pendingEligible: 77,
        rejectedEligible: 88,
        executedDeletions: 0,
      });

    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
    await waitFor(() => expect(server.getAffiliateRetentionPreview).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText(/Pendentes há pelo menos/i), {
      target: { value: "120" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
    await waitFor(() =>
      expect(server.getAffiliateRetentionPreview).toHaveBeenLastCalledWith({
        data: { pendingDays: 120, rejectedDays: 180 },
      }),
    );
    expect(await screen.findByText("77")).toBeInTheDocument();

    await act(async () => {
      finishOld({ ok: true, pendingEligible: 999, rejectedEligible: 999, executedDeletions: 0 });
    });
    expect(screen.queryByText("999")).not.toBeInTheDocument();
    expect(screen.getByText("77")).toBeInTheDocument();
    expect(screen.getByText("88")).toBeInTheDocument();
  });

  it("does not display a stale retention error after changing the selected days", async () => {
    let finish!: (value: { ok: false; reason: string }) => void;
    server.getAffiliateRetentionPreview.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
    await waitFor(() => expect(server.getAffiliateRetentionPreview).toHaveBeenCalledOnce());
    fireEvent.change(screen.getByLabelText(/Recusadas há pelo menos/i), {
      target: { value: "215" },
    });
    await act(async () => {
      finish({ ok: false, reason: "Erro de consulta anterior" });
    });
    expect(screen.queryByText("Erro de consulta anterior")).not.toBeInTheDocument();
    expect(screen.queryByText(/Exclusões executadas por esta consulta/)).not.toBeInTheDocument();
  });

  it("C45 rechecks operational readiness after a hidden tab even if its previous probe never completes", async () => {
    let finishOld!: (value: unknown) => void;
    server.getAffiliateOperationalReadiness
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishOld = resolve;
        }),
      )
      .mockResolvedValueOnce({
        ok: true,
        recruitmentOpen: false,
        databaseResponding: true,
        governanceResponding: true,
        checks: [{ id: "current", label: "Nova conferência autorizada", ok: true }],
      });
    let visibilityState: DocumentVisibilityState = "visible";
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockImplementation(() => visibilityState);
    try {
      render(<Page />);
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Verificar preparação" }));
      await waitFor(() => expect(server.getAffiliateOperationalReadiness).toHaveBeenCalledOnce());
      visibilityState = "hidden";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
      visibilityState = "visible";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
      const retry = screen.getByRole("button", { name: "Verificar preparação" });
      expect(retry).toBeEnabled();
      fireEvent.click(retry);
      expect(await screen.findByText("Nova conferência autorizada")).toBeInTheDocument();
      expect(server.getAffiliateOperationalReadiness).toHaveBeenCalledTimes(2);
      await act(async () => {
        finishOld({
          ok: true,
          recruitmentOpen: true,
          databaseResponding: true,
          governanceResponding: true,
          checks: [{ id: "stale", label: "Sinalização privada antiga", ok: true }],
        });
        await Promise.resolve();
      });
      expect(screen.queryByText("Sinalização privada antiga")).not.toBeInTheDocument();
      expect(screen.getByText("Nova conferência autorizada")).toBeInTheDocument();
    } finally {
      visibility.mockRestore();
    }
  });

  it("C45 retries the read-only retention preview after returning from a hidden tab without stale completion", async () => {
    let finishOld!: (value: unknown) => void;
    server.getAffiliateRetentionPreview
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishOld = resolve;
        }),
      )
      .mockResolvedValueOnce({
        ok: true,
        pendingEligible: 73,
        rejectedEligible: 12,
        executedDeletions: 0,
      });
    let visibilityState: DocumentVisibilityState = "visible";
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockImplementation(() => visibilityState);
    try {
      render(<Page />);
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
      await waitFor(() => expect(server.getAffiliateRetentionPreview).toHaveBeenCalledOnce());
      visibilityState = "hidden";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      visibilityState = "visible";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
      const retry = screen.getByRole("button", { name: "Consultar prévia" });
      expect(retry).toBeEnabled();
      fireEvent.click(retry);
      expect(await screen.findByText("73")).toBeInTheDocument();
      await waitFor(() => expect(server.getAffiliateRetentionPreview).toHaveBeenCalledTimes(2));
      await act(async () => {
        finishOld({
          ok: true,
          pendingEligible: 999,
          rejectedEligible: 999,
          executedDeletions: 0,
        });
        await Promise.resolve();
      });
      expect(screen.queryByText("999")).not.toBeInTheDocument();
      expect(screen.getByText("73")).toBeInTheDocument();
    } finally {
      visibility.mockRestore();
    }
  });

  it("prevents duplicate private readiness probes and hides stale responses on logout", async () => {
    let finish!: (value: {
      ok: true;
      recruitmentOpen: boolean;
      databaseResponding: boolean;
      governanceResponding: boolean;
      checks: Array<{ id: string; label: string; ok: boolean }>;
    }) => void;
    server.getAffiliateOperationalReadiness.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Verificar preparação" }));
    const busy = screen.getByRole("button", { name: "Verificando preparação..." });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);
    expect(server.getAffiliateOperationalReadiness).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    await act(async () => {
      finish({
        ok: true,
        recruitmentOpen: false,
        databaseResponding: true,
        governanceResponding: true,
        checks: [{ id: "secret", label: "Informação privada atrasada", ok: true }],
      });
    });
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Informação privada atrasada")).not.toBeInTheDocument();
  });

  it("clears private data on expired session from readiness and retention endpoints", async () => {
    server.getAffiliateOperationalReadiness.mockResolvedValueOnce({
      ok: false,
      reason: "Acesso negado. Faça login novamente.",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Verificar preparação" }));
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(
      screen.getByText("Sua sessão expirou ou sua permissão foi alterada. Faça login novamente."),
    ).toBeInTheDocument();
  });

  it("clears private data when a retention preview returns access denied", async () => {
    server.getAffiliateRetentionPreview.mockResolvedValueOnce({
      ok: false,
      reason: "Acesso negado. Faça login novamente.",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Consultar prévia" }));
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();
    expect(screen.queryByText("Prévia de retenção LGPD")).not.toBeInTheDocument();
  });

  it("clears private data and avoids refetch after an expired decision", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: false,
      reason: "Acesso negado. Faça login novamente.",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1);
  });

  it("clears private data after access is denied on candidate erasure", async () => {
    server.eraseAffiliateApplicationAdmin.mockResolvedValueOnce({
      ok: false,
      reason: "Acesso negado. Faça login novamente.",
    });
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Exclusão de dados/i }));
    fireEvent.change(screen.getByLabelText(/Confirme digitando o e-mail da candidata/i), {
      target: { value: candidate.email },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar exclusão definitiva/i }));
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1);
  });

  it("never exposes confidential candidate cards when initially opened in a background tab", async () => {
    let visibility: DocumentVisibilityState = "hidden";
    const spy = vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    try {
      render(<Page />);
      await waitFor(() => expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1));
      expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
      expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();
      visibility = "visible";
      await act(async () => document.dispatchEvent(new Event("visibilitychange")));
      await waitFor(() => expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(2));
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });

  it("revalidates a background session even if visibility changes before the authorized listeners mount", async () => {
    let visibility: DocumentVisibilityState = "hidden";
    const spy = vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    let finishRecheck!: (value: { authenticated: boolean }) => void;
    server.getAffiliateAdminSession
      .mockResolvedValueOnce({ authenticated: true })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishRecheck = resolve;
          }),
      );
    server.getAffiliateApplications.mockImplementationOnce(async () => {
      // The initial list starts inside the promise callback, before React
      // commits the authorized state and attaches its visibility listener.
      visibility = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
      return list([candidate]);
    });
    try {
      render(<Page />);
      await waitFor(() => expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(2));
      expect(await screen.findByText("Protegendo dados das candidatas")).toBeInTheDocument();
      expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
      await act(async () => finishRecheck({ authenticated: true }));
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });

  it("hides private data as soon as the tab becomes hidden and rechecks it on return", async () => {
    const listenerSpy = vi.spyOn(document, "addEventListener");
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    await waitFor(() =>
      expect(listenerSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function)),
    );
    listenerSpy.mockRestore();
    let state: DocumentVisibilityState = "hidden";
    const visibilitySpy = vi
      .spyOn(document, "visibilityState", "get")
      .mockImplementation(() => state);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.getByText("Protegendo dados das candidatas")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();

    state = "visible";
    server.getAffiliateAdminSession.mockResolvedValueOnce({ authenticated: true });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.getByText("Segredo da candidata")).toBeInTheDocument();
    visibilitySpy.mockRestore();
  });

  it("masks applicant data during resumed-session verification and restores it only after success", async () => {
    const listenerSpy = vi.spyOn(window, "addEventListener");
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    await waitFor(() => expect(listenerSpy).toHaveBeenCalledWith("focus", expect.any(Function)));
    listenerSpy.mockRestore();
    let complete!: (value: { authenticated: boolean }) => void;
    server.getAffiliateAdminSession.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    act(() => window.dispatchEvent(new Event("focus")));
    expect(screen.getByText("Protegendo dados das candidatas")).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();
    await act(async () => {
      complete({ authenticated: true });
    });
    expect(screen.getByText("Segredo da candidata")).toBeInTheDocument();
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1);
  });

  it("C41 rechecks a resumed admin session even if its previous focus request remains unresolved", async () => {
    let resolveOld!: (result: { authenticated: boolean }) => void;
    let resolveFresh!: (result: { authenticated: boolean }) => void;
    const oldSession = new Promise<{ authenticated: boolean }>((resolve) => {
      resolveOld = resolve;
    });
    const freshSession = new Promise<{ authenticated: boolean }>((resolve) => {
      resolveFresh = resolve;
    });
    const visibility = vi.spyOn(document, "visibilityState", "get");
    const listener = vi.spyOn(window, "addEventListener");
    let state: DocumentVisibilityState = "visible";
    visibility.mockImplementation(() => state);
    try {
      render(<Page />);
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
      // The data can render before the passive focus listener is registered.
      await waitFor(() => expect(listener).toHaveBeenCalledWith("focus", expect.any(Function)));
      listener.mockRestore();
      server.getAffiliateAdminSession
        .mockReturnValueOnce(oldSession)
        .mockReturnValueOnce(freshSession);
      act(() => window.dispatchEvent(new Event("focus")));
      expect(screen.getByText("Protegendo dados das candidatas")).toBeInTheDocument();
      state = "hidden";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await act(async () => {
        await Promise.resolve();
      });
      state = "visible";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await waitFor(() => expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(3));
      await act(async () => {
        resolveOld({ authenticated: true });
        await oldSession;
      });
      expect(screen.getByText("Protegendo dados das candidatas")).toBeInTheDocument();
      expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
      await act(async () => {
        resolveFresh({ authenticated: false });
        await freshSession;
      });
      expect(screen.getByText("Acesso da equipe")).toBeInTheDocument();
      expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    } finally {
      listener.mockRestore();
      visibility.mockRestore();
    }
  });

  it("C41 ignores an obsolete failed admin session check after a fresh successful revalidation", async () => {
    let rejectOld!: (error: Error) => void;
    let resolveFresh!: (value: { authenticated: boolean }) => void;
    const oldSession = new Promise<{ authenticated: boolean }>((_resolve, reject) => {
      rejectOld = reject;
    });
    const freshSession = new Promise<{ authenticated: boolean }>((resolve) => {
      resolveFresh = resolve;
    });
    const visibility = vi.spyOn(document, "visibilityState", "get");
    let state: DocumentVisibilityState = "visible";
    visibility.mockImplementation(() => state);
    try {
      const listener = vi.spyOn(window, "addEventListener");
      render(<Page />);
      expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
      await waitFor(() => expect(listener).toHaveBeenCalledWith("focus", expect.any(Function)));
      listener.mockRestore();
      server.getAffiliateAdminSession
        .mockReturnValueOnce(oldSession)
        .mockReturnValueOnce(freshSession);
      act(() => window.dispatchEvent(new Event("focus")));
      await waitFor(() => expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(2));
      state = "hidden";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await act(async () => {
        await Promise.resolve();
      });
      state = "visible";
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await waitFor(() => expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(3));
      await act(async () => {
        rejectOld(new Error("synthetic abandoned session request"));
        await oldSession.catch(() => undefined);
      });
      expect(screen.getByText("Protegendo dados das candidatas")).toBeInTheDocument();
      expect(
        screen.queryByText(/Os dados continuam ocultos até uma nova verificação/),
      ).not.toBeInTheDocument();
      await act(async () => {
        resolveFresh({ authenticated: true });
        await freshSession;
      });
      expect(screen.getByText("Segredo da candidata")).toBeInTheDocument();
    } finally {
      visibility.mockRestore();
    }
  });

  it("keeps PII hidden after a network failure and allows rechecking without another login", async () => {
    const listenerSpy = vi.spyOn(window, "addEventListener");
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    await waitFor(() => expect(listenerSpy).toHaveBeenCalledWith("focus", expect.any(Function)));
    listenerSpy.mockRestore();
    server.getAffiliateAdminSession.mockRejectedValueOnce(new Error("synthetic network failure"));
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Os dados continuam ocultos até uma nova verificação/),
    ).toBeInTheDocument();
    server.getAffiliateAdminSession.mockResolvedValueOnce({ authenticated: true });
    fireEvent.click(screen.getByRole("button", { name: "Tentar verificar novamente" }));
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1);
  });

  it("requires a six-digit authenticator code before enabling sign-in", async () => {
    server.getAffiliateAdminSession.mockResolvedValueOnce({ authenticated: false });
    render(<Page />);
    expect(
      await screen.findByRole("link", { name: /Entrar com e-mail e senha pessoal/i }),
    ).toHaveAttribute("href", "/acesso-equipe-afiliadas?login=senha");
    expect(screen.getByText(/Os seis dígitos NÃO são enviados por e-mail/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Acesso antigo com aplicativo autenticador (uso restrito)"));
    expect(await screen.findByRole("heading", { name: "Acesso da equipe" })).toBeInTheDocument();
    const login = screen.getByRole("button", { name: /Acessar inscrições/i });
    fireEvent.change(screen.getByLabelText("Senha administrativa"), {
      target: { value: "synthetic-password" },
    });
    expect(login).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Código do autenticador"), {
      target: { value: "123456" },
    });
    expect(login).toBeEnabled();
    expect(server.loginAffiliateAdmin).not.toHaveBeenCalled();
  });

  it("revalidates the cookie on tab focus and hides candidates when it expires", async () => {
    const listenerSpy = vi.spyOn(window, "addEventListener");
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    await waitFor(() => expect(listenerSpy).toHaveBeenCalledWith("focus", expect.any(Function)));
    listenerSpy.mockRestore();
    server.getAffiliateAdminSession.mockResolvedValueOnce({ authenticated: false });
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(
      screen.getByText("Sua sessão expirou ou sua permissão foi alterada. Faça login novamente."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.queryByText("secret-candidate@example.invalid")).not.toBeInTheDocument();
  });

  it("ignores a delayed focus check after the administrator signs out", async () => {
    const listenerSpy = vi.spyOn(window, "addEventListener");
    let finish!: (value: { authenticated: boolean }) => void;
    render(<Page />);
    expect(await screen.findByText("Segredo da candidata")).toBeInTheDocument();
    await waitFor(() => expect(listenerSpy).toHaveBeenCalledWith("focus", expect.any(Function)));
    listenerSpy.mockRestore();
    server.getAffiliateAdminSession.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    act(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(server.getAffiliateAdminSession).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    await act(async () => {
      finish({ authenticated: false });
    });
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(
      screen.queryByText("Sua sessão expirou ou sua permissão foi alterada. Faça login novamente."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
  });

  it("does not display any applicant data before the session check succeeds", async () => {
    server.getAffiliateAdminSession.mockResolvedValue({ authenticated: false });
    render(<Page />);
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(server.getAffiliateApplications).not.toHaveBeenCalled();
    expect(screen.queryByText("Segredo da candidata")).not.toBeInTheDocument();
    expect(screen.queryByText("Prévia de retenção LGPD")).not.toBeInTheDocument();
  });
});

it("opens manual WhatsApp contact only after the administrator explicitly decrypts a valid applicant phone", async () => {
  server.getAffiliateApplicationPrivateDetail.mockResolvedValueOnce({
    ok: true,
    detail: {
      kind: "simple",
      acceptedAt: "2026-11-09T12:00:00Z",
      answers: { phone: "(31) 99999-9999", firstName: "Segredo da candidata" },
    },
  });
  render(<Page />);
  await screen.findByText("Segredo da candidata");
  expect(screen.queryByRole("link", { name: /Contatar pelo WhatsApp/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Ver todas as respostas" }));
  const link = await screen.findByRole("link", { name: /Contatar pelo WhatsApp/ });
  expect(link).toHaveAttribute(
    "href",
    expect.stringMatching(/^https:\/\/wa\.me\/5531999999999\?text=/),
  );
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", expect.stringContaining("noreferrer"));
  expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
  expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Ocultar respostas" }));
  expect(screen.queryByRole("link", { name: /Contatar pelo WhatsApp/ })).not.toBeInTheDocument();
});

it("does not offer an outbound WhatsApp link for invalid decrypted phone values", async () => {
  server.getAffiliateApplicationPrivateDetail.mockResolvedValueOnce({
    ok: true,
    detail: {
      kind: "simple",
      acceptedAt: "2026-11-09T12:00:00Z",
      answers: { phone: "https://attacker.invalid" },
    },
  });
  render(<Page />);
  await screen.findByText("Segredo da candidata");
  fireEvent.click(screen.getByRole("button", { name: "Ver todas as respostas" }));
  expect(await screen.findByText("https://attacker.invalid")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Contatar pelo WhatsApp/ })).not.toBeInTheDocument();
});

describe("C56 approved affiliate contact visibility without expanding access permissions", () => {
  const approvedWithoutEmail = {
    ...candidate,
    id: "00000000-0000-4000-8000-000000000056",
    full_name: "Candidata C56 de teste",
    email: null,
    status: "aprovada" as const,
    questionnaireSummary: {
      kind: "simple" as const,
      niche: "",
      otherNiche: null,
      instagramFollowers: "2.400",
      tiktokFollowers: "",
      municipalRegistration: "",
      dependents: "",
      preferredLine: "",
      couponSuggestion: "",
    },
  };

  it("clarifies missing historical e-mail and fetches encrypted phone/address ONLY after an authorized click", async () => {
    server.getAffiliateApplications.mockResolvedValue({
      ...list([approvedWithoutEmail]),
      stats: { pendente: 0, aprovada: 1, recusada: 0 },
    });
    server.getAffiliateApplicationPrivateDetail.mockResolvedValue({
      ok: true,
      detail: {
        kind: "simple",
        acceptedAt: "2026-11-12T12:00:00Z",
        answers: {
          firstName: "Candidata C56 de teste",
          email: "",
          phone: "(31) 98888-1234",
          postalCode: "30110-012",
          street: "Rua de teste",
          number: "123",
          district: "Centro",
          city: "Belo Horizonte",
          state: "MG",
          complement: "",
          instagramUsername: "perfil.de.teste",
          instagramFollowers: "2.400",
          tiktokUsername: "",
          tiktokFollowers: "",
        },
      },
    });
    render(<Page />);
    expect(await screen.findByText("Candidata C56 de teste")).toBeInTheDocument();
    expect(screen.getByText("Não informado no cadastro simplificado")).toBeInTheDocument();
    expect(screen.getByText("Dados e contatos da afiliada aprovada")).toBeInTheDocument();
    expect(server.getAffiliateApplicationPrivateDetail).not.toHaveBeenCalled();
    expect(screen.queryByText("(31) 98888-1234")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver contatos e respostas" }));
    await waitFor(() =>
      expect(server.getAffiliateApplicationPrivateDetail).toHaveBeenCalledWith({
        data: { id: approvedWithoutEmail.id },
      }),
    );
    expect(await screen.findByText("(31) 98888-1234")).toBeInTheDocument();
    expect(screen.getByText("Rua de teste")).toBeInTheDocument();
    expect(screen.getByText("Telefone de contato")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar respostas" }));
    expect(screen.queryByText("(31) 98888-1234")).not.toBeInTheDocument();
  });

  it("shows an existing stored e-mail to authenticated administrators without requesting confidential details", async () => {
    server.getAffiliateApplications.mockResolvedValue({
      ...list([{ ...approvedWithoutEmail, email: "synthetic.approved@example.invalid" }]),
      stats: { pendente: 0, aprovada: 1, recusada: 0 },
    });
    render(<Page />);
    expect(await screen.findByText("synthetic.approved@example.invalid")).toBeInTheDocument();
    expect(server.getAffiliateApplicationPrivateDetail).not.toHaveBeenCalled();
  });

  it("never loads or displays approved affiliate records for unauthenticated visitors", async () => {
    server.getAffiliateAdminSession.mockResolvedValue({ authenticated: false });
    render(<Page />);
    expect(await screen.findByText("Acesso da equipe")).toBeInTheDocument();
    expect(screen.queryByText("Candidata C56 de teste")).not.toBeInTheDocument();
    expect(server.getAffiliateApplications).not.toHaveBeenCalled();
    expect(server.getAffiliateApplicationPrivateDetail).not.toHaveBeenCalled();
  });
});

describe("Integrated operational safeguards", () => {
  it("opens global notification totals without retaining a previous search", async () => {
    render(<Page />);
    await screen.findByText("Segredo da candidata");
    fireEvent.change(screen.getByRole("textbox", { name: /Buscar por nome/ }), {
      target: { value: "@qa" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "pendente", page: 0, search: "@qa", mailStatus: null },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver notificações: falhas" }));
    await waitFor(() =>
      expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
        data: { status: "todas", page: 0, search: undefined, mailStatus: "falhou" },
      }),
    );
    expect(screen.getByRole("textbox", { name: /Buscar por nome/ })).toHaveValue("");
    expect(screen.getByText(/Consulta concluída às/)).toBeInTheDocument();
  });
  it("prevents a duplicate decision and blocks filter navigation while its result is pending", async () => {
    let finish!: (v: unknown) => void;
    server.reviewAffiliateApplication.mockReturnValueOnce(
      new Promise((r) => {
        finish = r;
      }),
    );
    render(<Page />);
    await screen.findByText("Segredo da candidata");
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    const confirm = screen.getByRole("button", { name: "Confirmar aprovação" });
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });
    expect(server.reviewAffiliateApplication).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Ver notificações: incertos" })).toBeDisabled();
    await act(async () => finish({ ok: true, notification: "queued" }));
    await screen.findByText(/Inscrição aprovada/);
    expect(screen.getByRole("button", { name: "Ver notificações: incertos" })).toBeEnabled();
  });
  it("closes sensitive confirmation drafts on tab change before any mutation", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      render(<Page />);
      await screen.findByText("Segredo da candidata");
      fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
      fireEvent.click(screen.getByRole("button", { name: "Reenviar acesso" }));
      fireEvent.click(screen.getByRole("button", { name: "Exclusão de dados (LGPD)" }));
      visibility.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      visibility.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await screen.findByText("Segredo da candidata");
      expect(screen.queryByRole("button", { name: "Confirmar aprovação" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Confirmar tentativa de convite" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Confirmar exclusão definitiva" })).toBeNull();
      expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
      expect(server.resendAffiliateApplicantInvite).not.toHaveBeenCalled();
      expect(server.eraseAffiliateApplicationAdmin).not.toHaveBeenCalled();
    } finally {
      visibility.mockRestore();
    }
  });
  it("refreshes the actual query after an uncertain decision rather than retrying the write", async () => {
    server.reviewAffiliateApplication.mockRejectedValueOnce(new Error("synthetic response lost"));
    render(<Page />);
    await screen.findByText("Segredo da candidata");
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    await screen.findByText(/Não foi possível concluir a decisão/);
    expect(server.reviewAffiliateApplication).toHaveBeenCalledTimes(1);
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(2);
  });
});

it("releases a stalled read after its local deadline and ignores a late list", async () => {
  vi.useFakeTimers();
  try {
    let finish!: (v: unknown) => void;
    server.getAffiliateApplications
      .mockReturnValueOnce(
        new Promise((r) => {
          finish = r;
        }),
      )
      .mockResolvedValueOnce(list([]));
    render(<Page />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(screen.getByText(/Não foi possível consultar as inscrições/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tentar consulta novamente" }));
    });
    expect(screen.getByText("Nenhuma inscrição encontrada")).toBeInTheDocument();
    await act(async () => finish(list()));
    expect(screen.queryByText("Segredo da candidata")).toBeNull();
    expect(server.getAffiliateApplications).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

describe("Admin browser history privacy", () => {
  it("conceals candidates at pagehide and revalidates a restored session before exposing any data", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    render(<Page />);
    await screen.findByText(candidate.full_name);
    let finish!: (x: { authenticated: boolean }) => void;
    server.getAffiliateAdminSession.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    // Browser lifecycle is outside React event batching. Assert the DOM is
    // already masked inside the same event turn, before a BFCache snapshot.
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      expect(screen.queryByText(candidate.full_name)).toBeNull();
    });
    expect(screen.queryByText(candidate.full_name)).toBeNull();
    act(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    expect(screen.getByText("Protegendo dados das candidatas")).toBeInTheDocument();
    expect(screen.queryByText(candidate.full_name)).toBeNull();
    await act(async () => finish({ authenticated: false }));
    expect(screen.queryByText(candidate.full_name)).toBeNull();
    expect(await screen.findByText(/Sua sessão expirou/)).toBeInTheDocument();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
    visibility.mockRestore();
  });
  it("masks a list response arriving after pagehide until the visible session is confirmed", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    let finishList!: (x: ReturnType<typeof list>) => void;
    let finishSession!: (x: { authenticated: boolean }) => void;
    server.getAffiliateApplications.mockImplementationOnce(
      () => new Promise((r) => (finishList = r)),
    );
    render(<Page />);
    await waitFor(() => expect(server.getAffiliateApplications).toHaveBeenCalledOnce());
    visibility.mockReturnValue("hidden");
    act(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    await act(async () => finishList(list()));
    expect(screen.queryByText(candidate.full_name)).toBeNull();
    server.getAffiliateAdminSession.mockImplementationOnce(
      () => new Promise((r) => (finishSession = r)),
    );
    visibility.mockReturnValue("visible");
    act(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    expect(screen.queryByText(candidate.full_name)).toBeNull();
    await act(async () => finishSession({ authenticated: true }));
    expect(await screen.findByText(candidate.full_name)).toBeInTheDocument();
  });
  it("clears unsubmitted legacy credentials on pagehide even before authorization", async () => {
    server.getAffiliateAdminSession.mockResolvedValue({ authenticated: false });
    render(<Page />);
    await screen.findByText("Acesso da equipe");
    fireEvent.change(screen.getByLabelText("Senha administrativa"), {
      target: { value: "synthetic-password" },
    });
    fireEvent.change(screen.getByLabelText("Código do autenticador"), {
      target: { value: "123456" },
    });
    act(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    expect(screen.getByLabelText("Senha administrativa")).toHaveValue("");
    expect(screen.getByLabelText("Código do autenticador")).toHaveValue("");
    expect(server.loginAffiliateAdmin).not.toHaveBeenCalled();
  });
});

describe("Pending queue navigation", () => {
  it("keeps the ordering control during a failed consultation and retries without stale results", async () => {
    render(<Page />);
    await screen.findByText(candidate.full_name);
    server.getAffiliateApplications.mockResolvedValueOnce({
      ok: false,
      reason: "Falha sintética da consulta",
    });
    fireEvent.click(screen.getByRole("button", { name: "Mais antigas primeiro" }));
    await screen.findByText("Fila pendente indisponível");
    expect(screen.queryByText(candidate.full_name)).toBeNull();
    expect(screen.getByRole("button", { name: "Mais antigas primeiro" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Tentar consulta novamente" }));
    await screen.findByText(candidate.full_name);
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "pendente", page: 0, search: undefined, mailStatus: null, order: "oldest" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Mais recentes primeiro" }));
    await screen.findByText(candidate.full_name);
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "pendente", page: 0, search: undefined, mailStatus: null },
    });
  });
  it("switches the whole queue to oldest-first, preserves ordering through pagination, and clears it on search", async () => {
    server.getAffiliateApplications.mockImplementation(async ({ data }) => {
      const rows = Array.from({ length: data.page === 1 ? 1 : 40 }, (_, i) => ({
        ...candidate,
        id: "synthetic-" + data.page + "-" + i,
        full_name:
          (data.order === "oldest" ? "Oldest" : "Recent") +
          " page " +
          data.page +
          " candidate " +
          i,
      }));
      return { ...list(rows), total: 41, stats: { pendente: 41, aprovada: 0, recusada: 0 } };
    });
    render(<Page />);
    await screen.findByText("Recent page 0 candidate 0");
    fireEvent.click(screen.getByRole("button", { name: "Mais antigas primeiro" }));
    await screen.findByText("Oldest page 0 candidate 0");
    expect(screen.getByRole("button", { name: "Mais antigas primeiro" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "pendente", page: 0, search: undefined, mailStatus: null, order: "oldest" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ir à página mais recente" }));
    await screen.findByText("Oldest page 1 candidate 0");
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "pendente", page: 1, search: undefined, mailStatus: null, order: "oldest" },
    });
    fireEvent.change(
      screen.getByRole("textbox", { name: "Buscar por nome, Instagram, TikTok ou e-mail" }),
      { target: { value: "QA" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await screen.findByText("Recent page 0 candidate 0");
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "pendente", page: 0, search: "QA", mailStatus: null },
    });
    expect(screen.queryByRole("button", { name: "Mais antigas primeiro" })).toBeNull();
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  }, 15000);
  it("jumps to the oldest page of the active pending query and returns to the first page", async () => {
    server.getAffiliateApplications.mockImplementation(async ({ data }) => {
      const rows = Array.from({ length: data.page === 2 ? 1 : 40 }, (_, i) => ({
        ...candidate,
        id: "synthetic-" + data.page + "-" + i,
        full_name: "QA page " + data.page + " candidate " + i,
      }));
      return { ...list(rows), total: 81, stats: { pendente: 81, aprovada: 0, recusada: 0 } };
    });
    render(<Page />);
    const queue = await screen.findByRole("complementary", {
      name: "Organização da fila pendente",
    });
    expect(queue).toHaveTextContent("Inscrições 1–40 de 81");
    expect(within(queue).getByRole("button", { name: "Voltar à primeira página" })).toBeDisabled();
    fireEvent.click(within(queue).getByRole("button", { name: "Ir à página mais antiga" }));
    await screen.findByText("Inscrições 81–81 de 81");
    expect(server.getAffiliateApplications).toHaveBeenLastCalledWith({
      data: { status: "pendente", page: 2, search: undefined, mailStatus: null },
    });
    expect(screen.getByText("QA page 2 candidate 0")).toBeInTheDocument();
    const oldest = screen.getByRole("complementary", { name: "Organização da fila pendente" });
    expect(within(oldest).getByRole("button", { name: "Ir à página mais antiga" })).toBeDisabled();
    fireEvent.click(within(oldest).getByRole("button", { name: "Voltar à primeira página" }));
    await screen.findByText("Inscrições 1–40 de 81");
    expect(server.reviewAffiliateApplication).not.toHaveBeenCalled();
  });
});

describe("Bounded staff mutation reconciliation", () => {
  const second = {
    ...candidate,
    id: "00000000-0000-4000-8000-000000000003",
    full_name: "Outra candidata sintética",
  };
  async function initialList() {
    render(<Page />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText(candidate.full_name)).toBeInTheDocument();
  }
  function card(name: string) {
    const element = screen.getByText(name).closest("article");
    if (!element) throw new Error("Candidate card missing");
    return within(element);
  }
  it("releases a stalled decision after 45 seconds, locks only the affected candidate and ignores late success", async () => {
    vi.useFakeTimers();
    let finish!: (v: unknown) => void;
    try {
      server.getAffiliateApplications.mockResolvedValue(list([candidate, second]));
      server.reviewAffiliateApplication.mockReturnValueOnce(
        new Promise((r) => {
          finish = r;
        }),
      );
      await initialList();
      fireEvent.click(card(candidate.full_name).getByRole("button", { name: "APROVAR" }));
      fireEvent.click(
        card(candidate.full_name).getByRole("button", { name: "Confirmar aprovação" }),
      );
      expect(server.reviewAffiliateApplication).toHaveBeenCalledOnce();
      await act(async () => vi.advanceTimersByTimeAsync(45000));
      expect(
        card(candidate.full_name).getByText(/Resultado da decisão não confirmado/),
      ).toBeInTheDocument();
      expect(card(candidate.full_name).getByRole("button", { name: "APROVAR" })).toBeDisabled();
      expect(card(candidate.full_name).getByRole("button", { name: "RECUSAR" })).toBeDisabled();
      expect(
        card(candidate.full_name).getByRole("button", { name: "Reenviar acesso" }),
      ).toBeDisabled();
      expect(card(second.full_name).getByRole("button", { name: "APROVAR" })).toBeEnabled();
      await act(async () => finish({ ok: true, emailSent: true, notification: "accepted" }));
      expect(screen.queryByText(/Inscrição aprovada\./)).not.toBeInTheDocument();
      expect(server.reviewAffiliateApplication).toHaveBeenCalledOnce();
      expect(server.getAffiliateApplications).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
  it("resolves an uncertain decision only from a fresh explicit terminal record", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: false,
      uncertain: true,
      reason: "Resultado não confirmado",
    });
    render(<Page />);
    await screen.findByText(candidate.full_name);
    fireEvent.click(card(candidate.full_name).getByRole("button", { name: "APROVAR" }));
    fireEvent.click(card(candidate.full_name).getByRole("button", { name: "Confirmar aprovação" }));
    await screen.findByText(/Resultado da decisão não confirmado/);
    expect(card(candidate.full_name).getByRole("button", { name: "APROVAR" })).toBeDisabled();
    server.getAffiliateApplications.mockResolvedValueOnce({
      ...list([]),
      stats: { pendente: 0, aprovada: 1, recusada: 0 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ver notificações: incertos" }));
    await screen.findByText("Nenhuma inscrição encontrada");
    expect(
      screen.getByText(/Operações com resultado pendente de confirmação: 1/),
    ).toBeInTheDocument();
    server.getAffiliateApplications.mockResolvedValueOnce({
      ...list([{ ...candidate, status: "aprovada", reviewed_at: "2026-11-28T12:00:00Z" }]),
      stats: { pendente: 0, aprovada: 1, recusada: 0 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ver notificações: falhas" }));
    await screen.findByText(candidate.full_name);
    expect(screen.queryByText(/Operações com resultado pendente de confirmação/)).toBeNull();
    expect(
      card(candidate.full_name).getByRole("button", { name: "Reenviar acesso" }),
    ).toBeEnabled();
    expect(server.reviewAffiliateApplication).toHaveBeenCalledOnce();
  });
  it("keeps an uncertain invitation guarded and never claims delivery on a late completion", async () => {
    vi.useFakeTimers();
    let finish!: (v: unknown) => void;
    try {
      server.resendAffiliateApplicantInvite.mockReturnValueOnce(
        new Promise((r) => {
          finish = r;
        }),
      );
      await initialList();
      fireEvent.click(screen.getByRole("button", { name: "Reenviar acesso" }));
      fireEvent.click(screen.getByRole("button", { name: "Confirmar tentativa de convite" }));
      await act(async () => vi.advanceTimersByTimeAsync(45000));
      expect(
        screen.getByText(/Resultado da solicitação de convite não confirmado/),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Reenviar acesso" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Ver notificações: incertos" })).toBeEnabled();
      await act(async () => finish({ ok: true }));
      expect(screen.queryByText(/O Supabase aceitou uma nova tentativa/)).toBeNull();
      expect(server.resendAffiliateApplicantInvite).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it("does not treat disappearance from a filtered page as confirmed deletion", async () => {
    server.eraseAffiliateApplicationAdmin.mockResolvedValueOnce({
      ok: false,
      uncertain: true,
      reason: "Não foi possível confirmar a exclusão",
    });
    server.getAffiliateApplications
      .mockResolvedValueOnce(list())
      .mockResolvedValueOnce(list([]))
      .mockResolvedValueOnce(list());
    render(<Page />);
    await screen.findByText(candidate.full_name);
    fireEvent.click(screen.getByRole("button", { name: /Exclusão de dados/i }));
    fireEvent.change(screen.getByLabelText(/Confirme digitando o e-mail da candidata/i), {
      target: { value: candidate.email },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar exclusão definitiva/i }));
    await screen.findByText("Nenhuma inscrição encontrada");
    expect(
      screen.getByText(/Operações com resultado pendente de confirmação: 1/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Candidatura excluída\./)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver notificações: incertos" }));
    await screen.findByText(candidate.full_name);
    expect(screen.getByText(/Resultado da exclusão não confirmado/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Exclusão de dados/i })).toBeDisabled();
    expect(server.eraseAffiliateApplicationAdmin).toHaveBeenCalledOnce();
  });
  it("does not lock a definitively rejected operation", async () => {
    server.reviewAffiliateApplication.mockResolvedValueOnce({
      ok: false,
      reason: "Inscrição já analisada ou não encontrada. Atualize a lista.",
    });
    render(<Page />);
    await screen.findByText(candidate.full_name);
    fireEvent.click(screen.getByRole("button", { name: "APROVAR" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    await screen.findByText(/Inscrição já analisada ou não encontrada/);
    expect(screen.queryByText(/Operações com resultado pendente de confirmação/)).toBeNull();
    expect(screen.getByRole("button", { name: "APROVAR" })).toBeEnabled();
  });
});
