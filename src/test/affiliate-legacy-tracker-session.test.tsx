import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  requestAffiliateAccessEmail: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: React.ComponentType }) => options,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@/components/affiliate-shell", () => ({
  AffiliateShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/lib/affiliate-functions", () => ({
  requestAffiliateAccessEmail: service.requestAffiliateAccessEmail,
}));
vi.mock("@/lib/vonix-affiliate-auth", () => ({
  vonixAffiliateAuth: {
    auth: {
      getUser: service.getUser,
      onAuthStateChange: service.onAuthStateChange,
      signOut: service.signOut,
      verifyOtp: service.verifyOtp,
    },
    from: service.from,
  },
}));

import { AffiliateApplicationTracker } from "@/routes/acompanhar-inscricao";

type Status = "pendente" | "aprovada" | "recusada";
function answer(status: Status) {
  return {
    data: [
      {
        application_id: "example-only",
        status,
        rejection_reason: status === "recusada" ? "seguidores_insuficientes" : null,
        submitted_at: "2026-11-11T12:00:00Z",
        reviewed_at: status === "pendente" ? null : "2026-11-11T13:00:00Z",
      },
    ],
    error: null,
  };
}
function identity(email: string) {
  return { data: { user: { email, email_confirmed_at: "2026-11-11T12:00:00Z" } }, error: null };
}
function deferred<T>() {
  let resolve!: (data: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
let authChanged: (() => void) | undefined;
beforeEach(() => {
  vi.resetAllMocks();
  authChanged = undefined;
  service.onAuthStateChange.mockImplementation((callback: () => void) => {
    authChanged = callback;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  service.signOut.mockResolvedValue({ error: null });
  service.getUser.mockResolvedValue({ data: { user: null }, error: null });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Legacy affiliate applicant tracker session consistency", () => {
  it("refuses a decision with no review timestamp, rather than implying approval", async () => {
    service.getUser.mockResolvedValue(identity("verified@example.invalid"));
    const invalid = answer("aprovada");
    invalid.data[0]!.reviewed_at = null;
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => invalid }) }),
    }));
    render(<AffiliateApplicationTracker />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível validar os dados da candidatura",
    );
    expect(screen.queryByText("Candidatura aprovada")).toBeNull();
  });

  it("refuses malformed legacy status timestamps rather than showing Invalid Date", async () => {
    service.getUser.mockResolvedValue(identity("verified@example.invalid"));
    const malformed = answer("aprovada");
    malformed.data[0]!.submitted_at = "not-an-ISO-date";
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => malformed }) }),
    }));
    render(<AffiliateApplicationTracker />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível validar os dados da candidatura",
    );
    expect(screen.queryByText("Candidatura aprovada")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("Invalid Date");
  });

  it.each([null, {}, [null], [answer("pendente").data[0], answer("aprovada").data[0]]])(
    "does not confuse malformed or oversized status results with verified emptiness: %j",
    async (data) => {
      service.getUser.mockResolvedValue(identity("verified@example.invalid"));
      service.from.mockImplementation(() => ({
        select: () => ({ order: () => ({ limit: async () => ({ data, error: null }) }) }),
      }));
      render(<AffiliateApplicationTracker />);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Não foi possível validar os dados da candidatura",
      );
      expect(screen.queryByText(/Nenhuma candidatura antiga foi localizada/)).toBeNull();
      expect(screen.queryByText("Candidatura aprovada")).toBeNull();
    },
  );
  it("conceals a verified email and decision when tab is hidden, then rechecks on resume", async () => {
    service.getUser.mockResolvedValue(identity("visible@example.invalid"));
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => answer("aprovada") }) }),
    }));
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      render(<AffiliateApplicationTracker />);
      await screen.findByText("Candidatura aprovada");
      expect(screen.getByText("visible@example.invalid")).toBeInTheDocument();
      spy.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      expect(screen.queryByText("Candidatura aprovada")).not.toBeInTheDocument();
      expect(screen.queryByText("visible@example.invalid")).not.toBeInTheDocument();
      spy.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await screen.findByText("Candidatura aprovada");
      expect(service.getUser).toHaveBeenCalledTimes(2);
      expect(service.from).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it("discards an in-flight status response and refuses hidden Auth refreshes", async () => {
    const pending = deferred<ReturnType<typeof answer>>();
    service.getUser.mockResolvedValue(identity("private@example.invalid"));
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: () => pending.promise }) }),
    }));
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      render(<AffiliateApplicationTracker />);
      await waitFor(() => expect(service.from).toHaveBeenCalledTimes(1));
      spy.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await act(async () => {
        pending.resolve(answer("aprovada"));
        await pending.promise;
        authChanged?.();
        await Promise.resolve();
      });
      expect(screen.queryByText("private@example.invalid")).not.toBeInTheDocument();
      expect(screen.queryByText("Candidatura aprovada")).not.toBeInTheDocument();
      expect(service.from).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("must not display a previous account's delayed private status under the next verified identity", async () => {
    const previousStatus = deferred<ReturnType<typeof answer>>();
    service.getUser
      .mockResolvedValueOnce(identity("first@example.invalid"))
      .mockResolvedValueOnce(identity("second@example.invalid"));
    service.from
      .mockImplementationOnce(() => ({
        select: () => ({ order: () => ({ limit: () => previousStatus.promise }) }),
      }))
      .mockImplementationOnce(() => ({
        select: () => ({ order: () => ({ limit: async () => answer("pendente") }) }),
      }));
    render(<AffiliateApplicationTracker />);
    await waitFor(() => expect(service.from).toHaveBeenCalledTimes(1));
    await act(async () => {
      authChanged?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText("second@example.invalid")).toBeInTheDocument());
    expect(screen.getByText("Candidatura em análise")).toBeInTheDocument();
    await act(async () => {
      previousStatus.resolve(answer("recusada"));
      await previousStatus.promise;
    });
    expect(screen.getByText("second@example.invalid")).toBeInTheDocument();
    expect(screen.getByText("Candidatura em análise")).toBeInTheDocument();
    expect(screen.queryByText("Candidatura não selecionada")).not.toBeInTheDocument();
  });

  it("must ignore an obsolete delayed getUser response after the user has signed out", async () => {
    const previousUser = deferred<ReturnType<typeof identity>>();
    service.getUser
      .mockImplementationOnce(() => previousUser.promise)
      .mockResolvedValueOnce({ data: { user: null }, error: null });
    render(<AffiliateApplicationTracker />);
    await waitFor(() => expect(service.getUser).toHaveBeenCalledTimes(1));
    await act(async () => {
      authChanged?.();
      await Promise.resolve();
    });
    await screen.findByLabelText("E-mail utilizado na inscrição");
    await act(async () => {
      previousUser.resolve(identity("old@example.invalid"));
      await previousUser.promise;
    });
    expect(screen.getByLabelText("E-mail utilizado na inscrição")).toBeInTheDocument();
    expect(screen.queryByText("old@example.invalid")).not.toBeInTheDocument();
    expect(service.from).not.toHaveBeenCalled();
  });
});

describe("Session logout and disposal", () => {
  it("does not claim logout succeeded when Auth rejects it and rechecks the same verified account", async () => {
    service.getUser.mockResolvedValue(identity("verified@example.invalid"));
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => answer("pendente") }) }),
    }));
    service.signOut.mockResolvedValue({ error: { message: "cannot revoke" } });
    render(<AffiliateApplicationTracker />);
    await screen.findByText("Candidatura em análise");
    expect(screen.getByText("verified@example.invalid")).toBeInTheDocument();
    await act(async () => {
      screen.getByRole("button", { name: "Sair" }).click();
    });
    await screen.findByText("verified@example.invalid");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível encerrar sua sessão",
    );
    expect(service.getUser).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Candidatura em análise")).toBeInTheDocument();
  });

  it("conceals private data while logout is slow and does not duplicate the signout", async () => {
    const pending = deferred<{ error: null }>();
    service.signOut.mockReturnValue(pending.promise);
    service.getUser
      .mockResolvedValueOnce(identity("private@example.invalid"))
      .mockResolvedValue({ data: { user: null }, error: null });
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => answer("aprovada") }) }),
    }));
    render(<AffiliateApplicationTracker />);
    await screen.findByText("Candidatura aprovada");
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "Sair" }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(screen.getByText(/O encerramento ainda não foi confirmado/)).toBeInTheDocument();
      expect(screen.queryByText("private@example.invalid")).toBeNull();
      expect(screen.queryByText("Candidatura aprovada")).toBeNull();
      expect(service.signOut).toHaveBeenCalledTimes(1);
      await act(async () => {
        pending.resolve({ error: null });
        await Promise.resolve();
      });
      expect(screen.getByLabelText("E-mail utilizado na inscrição")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
  it("does not recheck a private session after a delayed logout resolves on an unmounted page", async () => {
    const pending = deferred<{ error: null }>();
    service.signOut.mockReturnValue(pending.promise);
    service.getUser.mockResolvedValue(identity("private@example.invalid"));
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => answer("pendente") }) }),
    }));
    const { unmount } = render(<AffiliateApplicationTracker />);
    await screen.findByText("Candidatura em análise");
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    unmount();
    await act(async () => pending.resolve({ error: null }));
    expect(service.getUser).toHaveBeenCalledTimes(1);
    expect(service.signOut).toHaveBeenCalledTimes(1);
  });
  it("does not start a new Auth request from a queued callback after unmount", async () => {
    const delayedUser = deferred<ReturnType<typeof identity>>();
    service.getUser.mockReturnValueOnce(delayedUser.promise);
    const { unmount } = render(<AffiliateApplicationTracker />);
    await waitFor(() => expect(service.getUser).toHaveBeenCalledTimes(1));
    unmount();
    await act(async () => {
      authChanged?.();
      await Promise.resolve();
    });
    await act(async () => {
      delayedUser.resolve(identity("after@example.invalid"));
      await delayedUser.promise;
    });
    expect(service.getUser).toHaveBeenCalledTimes(1);
    expect(service.from).not.toHaveBeenCalled();
  });
});

describe("Legacy applicant access continuity", () => {
  it("describes the current form accurately and prevents same-tick duplicate requests", async () => {
    const pending = deferred<{ status: string }>();
    service.requestAffiliateAccessEmail.mockReturnValue(pending.promise);
    render(<AffiliateApplicationTracker />);
    const email = await screen.findByLabelText("E-mail utilizado na inscrição");
    expect(screen.getByText(/O e-mail e o telefone/)).toBeInTheDocument();
    fireEvent.change(email, { target: { value: "person@example.invalid" } });
    const form = screen.getByRole("button", { name: "Receber acesso por e-mail" }).closest("form")!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(service.requestAffiliateAccessEmail).toHaveBeenCalledTimes(1);
    expect(email).toBeDisabled();
    await act(async () => pending.resolve({ status: "requested" }));
    expect(screen.getByText(/Se este e-mail corresponde/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Código de verificação"), {
      target: { value: "123456" },
    });
    fireEvent.change(email, { target: { value: "different@example.invalid" } });
    expect(screen.getByPlaceholderText("Código de verificação")).toHaveValue("");
    expect(screen.queryByText(/Se este e-mail corresponde/)).toBeNull();
  });
  it("keeps the existing access attempt locked and offers an alternative after a slow response", async () => {
    const pending = deferred<{ status: string }>();
    service.requestAffiliateAccessEmail.mockReturnValue(pending.promise);
    render(<AffiliateApplicationTracker />);
    const email = await screen.findByLabelText("E-mail utilizado na inscrição");
    vi.useFakeTimers();
    try {
      fireEvent.change(email, { target: { value: "person@example.invalid" } });
      const form = screen
        .getByRole("button", { name: "Receber acesso por e-mail" })
        .closest("form")!;
      fireEvent.submit(form);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(screen.getByText(/O resultado não foi confirmado/)).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Usar acompanhamento por código privado" }),
      ).toHaveAttribute("href", "/consultar-candidatura");
      fireEvent.submit(form);
      expect(service.requestAffiliateAccessEmail).toHaveBeenCalledTimes(1);
      await act(async () => pending.resolve({ status: "requested" }));
      expect(screen.queryByText(/O resultado não foi confirmado/)).toBeNull();
      expect(email).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("validates only once and rejects obsolete background feedback", async () => {
    const pending = deferred<{ error: unknown }>();
    service.verifyOtp.mockReturnValue(pending.promise);
    render(<AffiliateApplicationTracker />);
    const email = await screen.findByLabelText("E-mail utilizado na inscrição");
    const otp = screen.getByPlaceholderText("Código de verificação");
    fireEvent.change(otp, { target: { value: "123456" } });
    expect(screen.getByRole("button", { name: "Validar código" })).toBeDisabled();
    fireEvent.change(email, { target: { value: "person@example.invalid" } });
    fireEvent.change(otp, { target: { value: "123456" } });
    const form = screen.getByRole("button", { name: "Validar código" }).closest("form")!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(service.verifyOtp).toHaveBeenCalledTimes(1);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    try {
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await act(async () => pending.resolve({ error: { message: "invalid" } }));
      visibility.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await screen.findByLabelText("E-mail utilizado na inscrição");
      expect(screen.queryByText("O código informado é inválido ou expirou.")).toBeNull();
      expect(screen.getByPlaceholderText("Código de verificação")).toHaveValue("");
    } finally {
      visibility.mockRestore();
    }
  });
});

it("distinguishes a failed legacy status query from a successful empty result", async () => {
  service.getUser.mockResolvedValue(identity("verified@example.invalid"));
  service.from
    .mockImplementationOnce(() => ({
      select: () => ({
        order: () => ({ limit: async () => ({ data: null, error: { message: "offline" } }) }),
      }),
    }))
    .mockImplementationOnce(() => ({
      select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }),
    }));
  render(<AffiliateApplicationTracker />);
  await screen.findByText(/Ainda não foi possível confirmar o resultado/);
  expect(screen.queryByText(/Nenhuma candidatura antiga foi localizada/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Atualizar acompanhamento" }));
  await screen.findByText(/Nenhuma candidatura antiga foi localizada/);
  expect(
    screen.getByRole("link", { name: "Consultar inscrição pelo código privado" }),
  ).toHaveAttribute("href", "/consultar-candidatura");
});

describe("Legacy tracker history and read recovery", () => {
  it("conceals identity on pagehide, ignores Auth callbacks while suspended and requires fresh session on history restore", async () => {
    service.getUser
      .mockResolvedValueOnce(identity("private@example.invalid"))
      .mockResolvedValueOnce({ data: { user: null }, error: null });
    service.from.mockImplementation(() => ({
      select: () => ({ order: () => ({ limit: async () => answer("aprovada") }) }),
    }));
    render(<AffiliateApplicationTracker />);
    await screen.findByText("Candidatura aprovada");
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      expect(screen.queryByText("private@example.invalid")).toBeNull();
      expect(screen.queryByText("Candidatura aprovada")).toBeNull();
    });
    expect(screen.queryByText("private@example.invalid")).toBeNull();
    expect(screen.queryByText("Candidatura aprovada")).toBeNull();
    await act(async () => {
      authChanged?.();
      await Promise.resolve();
    });
    expect(service.getUser).toHaveBeenCalledTimes(1);
    act(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await screen.findByLabelText("E-mail utilizado na inscrição");
    expect(service.getUser).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Candidatura aprovada")).toBeNull();
  });
  it("distinguishes identity lookup failure from a verified absent session and retries explicitly", async () => {
    service.getUser
      .mockResolvedValueOnce({ data: { user: null }, error: { name: "AuthRetryableFetchError" } })
      .mockResolvedValueOnce({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    render(<AffiliateApplicationTracker />);
    expect(await screen.findByText("Não foi possível confirmar sua sessão")).toBeInTheDocument();
    expect(screen.queryByLabelText("E-mail utilizado na inscrição")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Verificar sessão novamente" }));
    await screen.findByLabelText("E-mail utilizado na inscrição");
    expect(service.getUser).toHaveBeenCalledTimes(2);
    expect(service.from).not.toHaveBeenCalled();
  });
  it("times out stalled identity reads and ignores the old response after retry", async () => {
    vi.useFakeTimers();
    try {
      const previous = deferred<ReturnType<typeof identity>>();
      service.getUser
        .mockReturnValueOnce(previous.promise)
        .mockResolvedValueOnce({ data: { user: null }, error: null });
      render(<AffiliateApplicationTracker />);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(screen.getByText("Não foi possível confirmar sua sessão")).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Verificar sessão novamente" }));
      });
      expect(screen.getByLabelText("E-mail utilizado na inscrição")).toBeInTheDocument();
      await act(async () => previous.resolve(identity("obsolete@example.invalid")));
      expect(screen.queryByText("obsolete@example.invalid")).toBeNull();
      expect(service.from).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("clears entered email and OTP on history navigation and does not duplicate a pending access request", async () => {
    const pending = deferred<{ status: string }>();
    service.requestAffiliateAccessEmail.mockReturnValue(pending.promise);
    render(<AffiliateApplicationTracker />);
    const email = await screen.findByLabelText("E-mail utilizado na inscrição");
    fireEvent.change(email, { target: { value: "synthetic@example.invalid" } });
    fireEvent.click(screen.getByRole("button", { name: "Receber acesso por e-mail" }));
    act(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    act(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    const restored = await screen.findByLabelText("E-mail utilizado na inscrição");
    expect(restored).toHaveValue("");
    expect(restored).toBeDisabled();
    expect(screen.getByPlaceholderText("Código de verificação")).toHaveValue("");
    expect(service.requestAffiliateAccessEmail).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve({ status: "requested" }));
    expect(restored).toBeEnabled();
    expect(screen.queryByText(/Se este e-mail corresponde/)).toBeNull();
  });
});
