import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { legacyOwnApplicationSchema } from "@/lib/affiliate-private-status-contract";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  LockKeyhole,
  Mail,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { AffiliateShell } from "@/components/affiliate-shell";
import { AffiliateStatusGuidance } from "@/components/affiliate-status-guidance";
import { affiliateRejectionLabel, affiliateRejectionGuidance } from "@/lib/affiliate-rejection";
import { requestAffiliateAccessEmail } from "@/lib/affiliate-functions";
import { vonixAffiliateAuth } from "@/lib/vonix-affiliate-auth";

export const Route = createFileRoute("/acompanhar-inscricao")({
  head: () => ({
    meta: [
      { title: "Acompanhar candidatura | Vonix Hair" },
      {
        name: "description",
        content:
          "Área privada de acompanhamento da sua candidatura ao programa de afiliadas Vonix Hair.",
      },
      { name: "robots", content: "noindex,nofollow,noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: AffiliateApplicationTracker,
});

type ApplicationStatus = "pendente" | "aprovada" | "recusada";
type OwnApplication = {
  application_id: string;
  status: ApplicationStatus;
  rejection_reason: string | null;
  submitted_at: string;
  reviewed_at: string | null;
};

// Keep the public legacy portal resilient to stale or malformed API responses.
const ownApplicationSchema = legacyOwnApplicationSchema;

const statusUi = {
  pendente: {
    title: "Candidatura em análise",
    copy: "Recebemos sua inscrição. A equipe Vonix Hair avaliará as informações enviadas. Nenhuma aprovação é automática.",
    Icon: Clock3,
    tone: "bg-[var(--vx-warning-surface)] text-[var(--vx-warning)] border-[var(--vx-warning-surface)]",
  },
  aprovada: {
    title: "Candidatura aprovada",
    copy: "Seu perfil foi aprovado na etapa de seleção. Aguarde a comunicação oficial da equipe para conhecer as condições da eventual parceria.",
    Icon: CheckCircle2,
    tone: "bg-[var(--vx-success-surface)] text-[var(--vx-success)] border-[var(--vx-success-surface)]",
  },
  recusada: {
    title: "Candidatura não selecionada",
    copy: "Sua candidatura não foi selecionada nesta etapa. Você pode tentar novamente após desenvolver seu perfil.",
    Icon: XCircle,
    tone: "bg-[var(--vx-paper-2)] text-[var(--vx-muted)] border-[var(--vx-rule)]",
  },
} as const;

export const LEGACY_TRACKER_READ_WAIT_MS = 15000;
export const LEGACY_TRACKER_ACTION_NOTICE_MS = 15000;
const ownApplicationsSchema = z.array(ownApplicationSchema).max(1);
async function waitForTrackerRead<T>(request: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(request),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("legacy-read-timeout")),
          LEGACY_TRACKER_READ_WAIT_MS,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function trackerTabHidden() {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

export function AffiliateApplicationTracker() {
  const [signedEmail, setSignedEmail] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [accessDelayed, setAccessDelayed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutDelayed, setLogoutDelayed] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [application, setApplication] = useState<OwnApplication | null>(null);
  const [statusChecked, setStatusChecked] = useState(false);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const suspended = useRef(false);
  const mounted = useRef(false);
  const signOutInFlight = useRef(false);
  // A response from an old account must never render under a newer session.
  const refreshVersion = useRef(0);
  const accessInFlight = useRef(false);
  const accessVersion = useRef(0);
  const activeEmail = useRef("");

  const refresh = useCallback(async () => {
    const requestId = ++refreshVersion.current;
    if (suspended.current || trackerTabHidden() || signOutInFlight.current) return;
    setChecking(true);
    setError("");
    setSessionUnavailable(false);
    setApplication(null);
    setStatusChecked(false);
    setSignedEmail("");
    // Never refresh private status while the page is hidden. An Auth callback
    // can fire in the background, but resuming must revalidate the user anew.
    let identityVerified = false;
    try {
      // getUser checks the Auth server; do not trust an unvalidated local token.
      const userResult = await waitForTrackerRead(vonixAffiliateAuth.auth.getUser());
      if (refreshVersion.current !== requestId) return;
      if (trackerTabHidden()) return;
      const verified = userResult.data.user;
      if (userResult.error && userResult.error.name !== "AuthSessionMissingError") {
        setSessionUnavailable(true);
        setError("Não foi possível verificar sua sessão. Confira a conexão e tente novamente.");
        return;
      }
      if (userResult.error || !verified?.email || !verified.email_confirmed_at) {
        setSignedEmail("");
        return;
      }
      identityVerified = true;
      setSignedEmail(verified.email);
      // PostgreSQL RLS matches only the verified JWT e-mail. No names,
      // documents, phone numbers or other candidates' details are returned.
      const response = await waitForTrackerRead(
        vonixAffiliateAuth
          .from("vonix_affiliate_portal_status")
          .select("application_id,status,rejection_reason,submitted_at,reviewed_at")
          .order("submitted_at", { ascending: false })
          .limit(1),
      );
      if (refreshVersion.current !== requestId) return;
      if (trackerTabHidden()) return;
      if (response.error) {
        setError("Não foi possível consultar sua solicitação agora. Tente novamente.");
        return;
      }
      const parsed = ownApplicationsSchema.safeParse(response.data);
      if (!parsed.success) {
        setError("Não foi possível validar os dados da candidatura. Tente novamente mais tarde.");
        return;
      }
      setApplication(parsed.data[0] ?? null);
      setStatusChecked(true);
    } catch {
      if (refreshVersion.current === requestId && !trackerTabHidden() && !suspended.current) {
        if (!identityVerified) setSessionUnavailable(true);
        setError("Não foi possível estabelecer uma conexão segura para consultar sua candidatura.");
      }
    } finally {
      if (refreshVersion.current === requestId) setChecking(false);
    }
  }, []);

  useLayoutEffect(() => {
    let active = true;
    mounted.current = true;
    const versionRef = refreshVersion;
    const accessRef = accessVersion;
    void refresh();
    const {
      data: { subscription },
    } = vonixAffiliateAuth.auth.onAuthStateChange(() => {
      // Defer the Auth network request outside the SDK callback's lock.
      queueMicrotask(() => {
        if (active) void refresh();
      });
    });
    const conceal = () => {
      if (!active) return;
      ++versionRef.current;
      ++accessVersion.current;
      // An access email/OTP request cannot be cancelled by hiding the page.
      // Do not release its single-flight lock until its promise settles.
      setCode("");
      setLoginEmail("");
      activeEmail.current = "";
      setNotice("");
      setChecking(true);
      setStatusChecked(false);
      setSessionUnavailable(false);
      setApplication(null);
      setSignedEmail("");
      setError("");
    };
    const onVisibilityChange = () => {
      if (!active) return;
      if (trackerTabHidden()) flushSync(conceal);
      else if (!suspended.current) void refresh();
    };
    const onPageHide = () => {
      suspended.current = true;
      flushSync(conceal);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted && !suspended.current) return;
      suspended.current = false;
      flushSync(conceal);
      if (!trackerTabHidden()) void refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      mounted.current = false;
      ++versionRef.current;
      ++accessRef.current;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      subscription.unsubscribe();
    };
  }, [refresh]);

  // A slow mutation may still complete on the server. Keep the original lock
  // and provide a non-mutating alternative instead of encouraging a retry.
  useEffect(() => {
    setAccessDelayed(false);
    if (!loading) return;
    const timer = setTimeout(() => setAccessDelayed(true), LEGACY_TRACKER_ACTION_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [loading]);
  useEffect(() => {
    setLogoutDelayed(false);
    if (!signingOut) return;
    const timer = setTimeout(() => setLogoutDelayed(true), LEGACY_TRACKER_ACTION_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [signingOut]);

  async function requestLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || accessInFlight.current || suspended.current || trackerTabHidden()) return;
    const normalized = loginEmail.trim().toLowerCase();
    if (!z.string().email().safeParse(normalized).success) return;
    accessInFlight.current = true;
    const requestId = ++accessVersion.current;
    activeEmail.current = normalized;
    setCode("");
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const alternate = await requestAffiliateAccessEmail({
        data: { email: normalized, purpose: "applicant" },
      });
      if (accessVersion.current !== requestId || trackerTabHidden()) return;
      if (alternate.status === "requested") {
        setNotice(
          "Se este e-mail corresponde a uma inscrição, solicitamos o acesso. A mensagem pode trazer um código ou um link: digite o código aqui se estiver disponível ou abra apenas o link mais recente. Verifique entrada e spam; a entrega depende do provedor.",
        );
        return;
      }
      if (alternate.status === "rate-limited") {
        setError("Limite temporário de pedidos de acesso. Tente novamente mais tarde.");
        return;
      }
      if (alternate.status === "denied") {
        setError("Abra o portal oficial da Vonix Hair e solicite o acesso novamente.");
        return;
      }
      // Never let a client-side fallback bypass the persisted applicant roster.
      setError(
        "O envio de acesso está temporariamente indisponível. Tente novamente mais tarde ou contate a equipe Vonix.",
      );
    } catch {
      if (accessVersion.current === requestId && !trackerTabHidden())
        setError("Falha de conexão ao solicitar acesso.");
    } finally {
      accessInFlight.current = false;
      setLoading(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      loading ||
      accessInFlight.current ||
      suspended.current ||
      trackerTabHidden() ||
      !/^\d{6,8}$/.test(code)
    )
      return;
    const normalized = loginEmail.trim().toLowerCase();
    if (!z.string().email().safeParse(normalized).success) {
      setError("Informe o e-mail utilizado na inscrição antes de validar o código.");
      return;
    }
    accessInFlight.current = true;
    const requestId = ++accessVersion.current;
    setLoading(true);
    setError("");
    try {
      const { error: authError } = await vonixAffiliateAuth.auth.verifyOtp({
        email: normalized,
        token: code,
        type: "email",
      });
      if (accessVersion.current !== requestId || trackerTabHidden()) return;
      if (authError) setError("O código informado é inválido ou expirou.");
      else {
        setCode("");
        await refresh();
      }
    } catch {
      if (accessVersion.current === requestId && !trackerTabHidden())
        setError("Não foi possível validar o código. Tente novamente.");
    } finally {
      accessInFlight.current = false;
      setLoading(false);
    }
  }

  async function signOut() {
    if (signOutInFlight.current || suspended.current || trackerTabHidden()) return;
    signOutInFlight.current = true;
    ++refreshVersion.current;
    ++accessVersion.current;
    setSigningOut(true);
    setChecking(true);
    setApplication(null);
    setSignedEmail("");
    setLoginEmail("");
    activeEmail.current = "";
    setCode("");
    setNotice("");
    let signOutFailed = false;
    try {
      const result = await vonixAffiliateAuth.auth.signOut();
      signOutFailed = !!result.error;
    } catch {
      signOutFailed = true;
    }
    // Recheck the Auth server rather than claiming logout before it succeeds.
    signOutInFlight.current = false;
    if (!mounted.current) return;
    setSigningOut(false);
    if (suspended.current || trackerTabHidden()) return;
    await refresh();
    if (signOutFailed && !suspended.current && !trackerTabHidden())
      setError("Não foi possível encerrar sua sessão. Tente novamente.");
  }

  const show = application ? statusUi[application.status] : null;
  const Icon = show?.Icon;
  return (
    <AffiliateShell mode="account">
      <div className="vx-account-page relative isolate min-h-[75vh] bg-[var(--vx-surface)] px-4 py-8 text-[var(--vx-ink)] sm:px-5 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[var(--vx-paper)]"
        />
        <div className="vx-account-grid mx-auto max-w-3xl">
          <div className="vx-account-intro mb-8 text-center">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)]/80 px-4 py-2 text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
              <ShieldCheck aria-hidden="true" className="h-4 w-4" /> Área privativa de candidatas
            </div>
            <h1 className="mt-5 font-display text-4xl leading-tight sm:text-5xl">
              Acompanhe sua inscrição
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[var(--vx-muted)] sm:text-base">
              Um espaço exclusivo para quem já enviou uma candidatura à Vonix Hair. Sua solicitação
              continua disponível para acompanhamento, inclusive após uma decisão.
            </p>
          </div>
          <section className="vx-account-form rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 shadow-none sm:rounded-[2rem] sm:p-10">
            {checking ? (
              <div>
                <p role="status" className="flex items-center gap-3 text-sm text-[var(--vx-ink)]">
                  <Clock3 className="h-5 w-5" aria-hidden="true" />{" "}
                  {signingOut
                    ? "Confirmando o encerramento da sessão..."
                    : "Verificando sua sessão de maneira segura..."}
                </p>
                {signingOut && logoutDelayed && (
                  <div className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 text-sm text-[var(--vx-ink)]">
                    <p role="status">
                      O encerramento ainda não foi confirmado. Os dados desta tela estão ocultos;
                      não use este dispositivo compartilhado até confirmar a saída.
                    </p>
                    <a
                      href="/consultar-candidatura"
                      rel="noreferrer"
                      className="mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
                    >
                      Consultar pelo código privado
                    </a>
                  </div>
                )}
              </div>
            ) : sessionUnavailable ? (
              <div className="rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5">
                <h2 className="font-display text-2xl">Não foi possível confirmar sua sessão</h2>
                <p className="mt-2 text-sm text-[var(--vx-ink)]">
                  Uma falha de conexão não significa que sua candidatura foi perdida ou que você
                  saiu da conta.
                </p>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="mt-4 min-h-11 rounded-xl bg-[var(--vx-ink)] px-5 text-sm font-bold text-[var(--vx-on-accent)]"
                >
                  Verificar sessão novamente
                </button>
                <a
                  href="/consultar-candidatura"
                  className="mt-3 flex min-h-11 items-center text-sm font-bold underline underline-offset-4"
                >
                  Consultar pelo código privado
                </a>
              </div>
            ) : signedEmail ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold normal-case tracking-wide text-[var(--vx-muted)]">
                      Conta verificada
                    </p>
                    <p className="mt-1 break-all font-semibold">{signedEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="min-h-11 rounded-full border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)]"
                  >
                    Sair
                  </button>
                </div>
                {show && Icon ? (
                  <div className="mt-7">
                    <div
                      role="status"
                      className={"flex items-start gap-4 rounded-2xl border p-5 " + show.tone}
                    >
                      <Icon aria-hidden="true" className="mt-1 h-7 w-7 shrink-0" />
                      <div>
                        <h2 className="font-display text-2xl">{show.title}</h2>
                        <p className="mt-2 text-sm leading-relaxed">{show.copy}</p>
                        {application?.status === "recusada" && (
                          <>
                            <p className="mt-3 text-sm font-bold">
                              Motivo: {affiliateRejectionLabel(application.rejection_reason)}
                            </p>
                            <p className="mt-2 text-sm">
                              {affiliateRejectionGuidance(application.rejection_reason)}
                            </p>
                            <a
                              href="/seja-afiliada"
                              rel="noreferrer"
                              className="mt-4 inline-block font-bold underline"
                            >
                              Fazer nova inscrição
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                    <dl className="mt-6 grid gap-4 border-t border-[var(--vx-rule)] pt-6 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-[var(--vx-muted)]">Inscrição recebida</dt>
                        <dd className="mt-1 font-semibold">
                          {new Date(application!.submitted_at).toLocaleDateString("pt-BR")}
                        </dd>
                      </div>
                      {application!.reviewed_at && (
                        <div>
                          <dt className="text-[var(--vx-muted)]">Analisada em</dt>
                          <dd className="mt-1 font-semibold">
                            {new Date(application!.reviewed_at!).toLocaleDateString("pt-BR")}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {application && (
                      <AffiliateStatusGuidance status={application.status} mode="email" />
                    )}
                  </div>
                ) : statusChecked ? (
                  <div className="mt-7 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 text-sm text-[var(--vx-ink)]">
                    <p>Nenhuma candidatura antiga foi localizada para este e-mail verificado.</p>
                    <a
                      href="/consultar-candidatura"
                      className="mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
                    >
                      Consultar inscrição pelo código privado
                    </a>
                  </div>
                ) : (
                  <p className="mt-7 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 text-sm text-[var(--vx-ink)]">
                    Ainda não foi possível confirmar o resultado da consulta. Atualize o
                    acompanhamento antes de concluir que não existe uma inscrição.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--vx-ink)] px-6 text-sm font-bold text-[var(--vx-on-accent)]"
                >
                  Atualizar acompanhamento <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <div className="flex items-start gap-4">
                  <LockKeyhole
                    aria-hidden="true"
                    className="h-9 w-9 shrink-0 text-[var(--vx-muted)]"
                  />
                  <div>
                    <h2 className="font-display text-2xl">Entrar com o e-mail da candidatura</h2>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">
                      Somente uma conta vinculada a um formulário enviado pode exibir uma inscrição.
                      Enviaremos uma verificação ao e-mail cadastrado, sem usar o login da loja.
                    </p>
                  </div>
                </div>
                <p className="mt-5 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 text-sm leading-relaxed text-[var(--vx-ink)]">
                  <strong>Fez a inscrição pelo formulário atual?</strong> O e-mail e o telefone são
                  usados para contato. A consulta da nova candidatura usa o código privado recebido
                  ao concluir sua inscrição no{" "}
                  <a href="/consultar-candidatura" className="font-semibold underline">
                    acompanhamento por código
                  </a>
                  . O acesso por e-mail abaixo é exclusivo para candidaturas anteriores.
                </p>
                <form onSubmit={requestLogin} className="mt-7">
                  <label htmlFor="affiliate-tracker-email" className="text-sm font-semibold">
                    E-mail utilizado na inscrição
                  </label>
                  <input
                    id="affiliate-tracker-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={180}
                    value={loginEmail}
                    disabled={loading}
                    onChange={(event) => {
                      const next = event.target.value;
                      if (next.trim().toLowerCase() !== activeEmail.current) {
                        setCode("");
                        setNotice("");
                        setError("");
                      }
                      setLoginEmail(next);
                    }}
                    placeholder="seu@email.com"
                    className="mt-2 min-h-12 w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-focus)]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--vx-ink)] px-5 font-bold text-[var(--vx-on-accent)] disabled:opacity-60"
                  >
                    <Mail className="h-4 w-4" />{" "}
                    {loading ? "Enviando..." : "Receber acesso por e-mail"}
                  </button>
                </form>
                {loading && accessDelayed && (
                  <div className="mt-5 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 text-sm text-[var(--vx-ink)]">
                    <p role="status">
                      A solicitação ainda está em andamento. O resultado não foi confirmado; não
                      solicite outro envio enquanto esta tentativa estiver pendente.
                    </p>
                    <a
                      href="/consultar-candidatura"
                      rel="noreferrer"
                      className="mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4"
                    >
                      Usar acompanhamento por código privado
                    </a>
                  </div>
                )}
                {notice && (
                  <p
                    role="status"
                    className="mt-5 rounded-xl bg-[var(--vx-paper)] p-4 text-sm text-[var(--vx-ink)]"
                  >
                    {notice}
                  </p>
                )}
                <form onSubmit={verifyCode} className="mt-6 border-t border-[var(--vx-rule)] pt-5">
                  <label htmlFor="affiliate-tracker-code" className="text-sm font-semibold">
                    Recebeu um código no e-mail?
                  </label>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="affiliate-tracker-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6,8}"
                      minLength={6}
                      maxLength={8}
                      value={code}
                      disabled={loading}
                      onChange={(event) =>
                        setCode(event.target.value.replace(/\D/g, "").slice(0, 8))
                      }
                      placeholder="Código de verificação"
                      className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--vx-rule)] px-4"
                    />
                    <button
                      type="submit"
                      disabled={
                        loading ||
                        !z.string().email().safeParse(loginEmail.trim()).success ||
                        !/^\d{6,8}$/.test(code)
                      }
                      className="min-h-11 rounded-xl border border-[var(--vx-rule)] px-5 text-sm font-bold text-[var(--vx-ink)] disabled:opacity-50"
                    >
                      Validar código
                    </button>
                  </div>
                </form>
                <p className="mt-4 text-xs leading-relaxed text-[var(--vx-muted)]">
                  Se recebeu um link de acesso, abra-o neste navegador. Nunca forneça seus códigos a
                  terceiros.
                </p>
              </>
            )}
            {error && (
              <p
                role="alert"
                className="mt-5 rounded-xl bg-[var(--vx-error-surface)] p-4 text-sm text-[var(--vx-error)]"
              >
                {error}
              </p>
            )}
          </section>
          <p className="mt-6 text-center text-sm text-[var(--vx-muted)]">
            <Link
              to="/seja-afiliada"
              className="vx-return-link font-semibold underline underline-offset-4"
            >
              Voltar ao programa de afiliadas
            </Link>
          </p>
        </div>
      </div>
    </AffiliateShell>
  );
}
