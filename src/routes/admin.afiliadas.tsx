import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  LockKeyhole,
  Mail,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { LOGO } from "@/components/site";
import {
  affiliateRejectionReasons,
  affiliateRejectionLabel,
  type AffiliateRejectionReason,
} from "@/lib/affiliate-rejection";
import { AffiliateOwnerActivationPanel } from "@/components/affiliate-owner-activation-panel";
import { AffiliateManualRegistration } from "@/components/affiliate-manual-registration";
import { AffiliateReadinessActions } from "@/components/affiliate-readiness-actions";
import { AffiliateOperationalOverview } from "@/components/affiliate-operational-overview";
import {
  AffiliateDecisionMailGuidance,
  AffiliateNotificationOperations,
} from "@/components/affiliate-notification-operations";
import { affiliateWhatsAppContactUrl } from "@/lib/affiliate-whatsapp-contact";
import { pendingReviewAge, reviewPageRange } from "@/lib/affiliate-review-queue";
import {
  getAffiliateAdminSession,
  eraseAffiliateApplicationAdmin,
  getAffiliateApplications,
  getAffiliateApplicationPrivateDetail,
  resendAffiliateApplicantInvite,
  getAffiliateOperationalReadiness,
  getAffiliateRetentionPreview,
  loginAffiliateAdmin,
  logoutAffiliateAdmin,
  reviewAffiliateApplication,
} from "@/lib/affiliate-functions";
import type { AffiliatePrivateDetail } from "@/lib/affiliate-wizard-crypto.server";
import type {
  AffiliateApplicationRecord,
  AffiliateStatus,
  AffiliateMailStatus,
} from "@/lib/affiliate-application";
import type {
  AffiliateMailCounters,
  AffiliateContactBreakdown,
  AffiliateListStatus,
  AffiliateMailFilter as AffiliateQueueFilter,
} from "@/lib/affiliate-applications.server";

export const Route = createFileRoute("/admin/afiliadas")({
  head: () => ({
    meta: [
      { title: "Seleção de afiliadas | Vonix Hair" },
      { name: "robots", content: "noindex,nofollow,noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: AffiliateAdminPage,
});

const STATUS: { key: AffiliateListStatus; label: string }[] = [
  { key: "pendente", label: "Pendentes" },
  { key: "aprovada", label: "Aprovadas" },
  { key: "recusada", label: "Recusadas" },
  { key: "todas", label: "Notificações" },
];
const PER_PAGE = 40;
export const AFFILIATE_ADMIN_IDLE_LOCK_MS = 5 * 60 * 1000;
const MAIL_STATUS: { key: keyof AffiliateMailCounters; label: string; color: string }[] = [
  { key: "pendente", label: "Aguardando", color: "text-[var(--vx-muted)]" },
  { key: "processando", label: "Processando", color: "text-[var(--vx-muted)]" },
  { key: "enviado", label: "Aceitos", color: "text-[var(--vx-muted)]" },
  { key: "falhou", label: "Falhas", color: "text-[var(--vx-muted)]" },
  { key: "incerto", label: "Incertos", color: "text-[var(--vx-muted)]" },
];
const statusStyle: Record<AffiliateStatus, string> = {
  pendente: "bg-[var(--vx-warning-surface)] text-[var(--vx-warning)]",
  aprovada: "bg-[var(--vx-success-surface)] text-[var(--vx-success)]",
  recusada: "bg-[var(--vx-paper-2)] text-[var(--vx-muted)]",
};
const mailLabels: Record<AffiliateMailStatus, string> = {
  pendente: "E-mail aguardando envio",
  processando: "E-mail em processamento",
  enviado: "E-mail aceito pelo provedor (entrega não confirmada)",
  falhou: "Falha no envio — verificar",
  incerto: "Envio incerto — conciliar antes de reenviar",
};

const SIMPLE_PRIVATE_ANSWER_FIELDS: ReadonlyArray<{
  key: keyof AffiliatePrivateDetail["answers"];
  label: string;
}> = [
  { key: "firstName", label: "Nome completo" },
  { key: "email", label: "E-mail (se informado)" },
  { key: "phone", label: "Telefone de contato" },
  { key: "postalCode", label: "CEP" },
  { key: "street", label: "Rua / Avenida" },
  { key: "number", label: "Número" },
  { key: "district", label: "Bairro" },
  { key: "city", label: "Cidade" },
  { key: "state", label: "Estado" },
  { key: "complement", label: "Complemento" },
  { key: "instagramUsername", label: "Instagram" },
  { key: "instagramFollowers", label: "Seguidores no Instagram" },
  { key: "tiktokUsername", label: "TikTok" },
  { key: "tiktokFollowers", label: "Seguidores no TikTok" },
];

const PRIVATE_ANSWER_FIELDS: ReadonlyArray<{
  key: keyof AffiliatePrivateDetail["answers"];
  label: string;
}> = [
  { key: "firstName", label: "Nome" },
  { key: "lastName", label: "Sobrenome" },
  { key: "phone", label: "Celular" },
  { key: "email", label: "E-mail informado" },
  { key: "cpf", label: "CPF" },
  { key: "cnpj", label: "CNPJ (opcional)" },
  { key: "birthDate", label: "Data de nascimento" },
  { key: "birthCity", label: "Cidade de nascimento" },
  { key: "postalCode", label: "CEP" },
  { key: "city", label: "Cidade" },
  { key: "state", label: "Estado" },
  { key: "street", label: "Logradouro" },
  { key: "district", label: "Bairro" },
  { key: "number", label: "Número" },
  { key: "complement", label: "Complemento" },
  { key: "instagramUsername", label: "Usuário Instagram" },
  { key: "tiktokUsername", label: "Usuário TikTok" },
  { key: "xUsername", label: "Usuário X" },
  { key: "youtubeUsername", label: "Canal YouTube" },
  { key: "niche", label: "Nicho" },
  { key: "otherNiche", label: "Outro nicho" },
  { key: "instagramFollowers", label: "Seguidores Instagram" },
  { key: "tiktokFollowers", label: "Seguidores TikTok" },
  { key: "municipalRegistration", label: "Possui inscrição municipal" },
  { key: "municipalNumber", label: "Número inscrição municipal" },
  { key: "dependents", label: "Dependentes" },
  { key: "preferredLine", label: "Linha Vonix preferida" },
  { key: "couponSuggestion", label: "Nome sugerido para cupom" },
  { key: "hairType", label: "Tipo de cabelo" },
];

function safeProfileLink(value: string | null | undefined, platform: "instagram" | "tiktok") {
  try {
    if (!value) return null;
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (
      url.protocol !== "https:" ||
      host !== (platform === "instagram" ? "instagram.com" : "tiktok.com") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.port
    )
      return null;
    const validPath =
      platform === "instagram"
        ? /^\/[A-Za-z0-9._]{1,30}\/?$/.test(url.pathname)
        : /^\/@[A-Za-z0-9._]{2,30}\/?$/.test(url.pathname);
    if (!validPath) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Resolve document visibility at callback time: an await can resume after
// another tab change, and TypeScript must not freeze an earlier narrowing.
function legacyAdminTabHidden() {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

// Bound only the browser wait; this helper never retries or cancels a server transaction.
async function waitForAdminRead<T>(request: Promise<T>, delay = 30000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("affiliate-read-timeout")), delay);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

type UncertainAction = "decision" | "erase" | "invite";
const ADMIN_MUTATION_WAIT_MS = 45000;

export function AffiliateAdminPage() {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [sessionRechecking, setSessionRechecking] = useState(false);
  const [sessionRecheckFailed, setSessionRecheckFailed] = useState(false);
  const [sessionRecheckRetry, setSessionRecheckRetry] = useState(0);
  const [idleLocked, setIdleLocked] = useState(false);
  const idleLockedRef = useRef(false);
  const [manualLock, setManualLock] = useState(false);
  const lockScreenRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<AffiliateListStatus>("pendente");
  const [mailFilter, setMailFilter] = useState<AffiliateQueueFilter | null>(null);
  const [page, setPage] = useState(0);
  const [focusReview, setFocusReview] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const [queueOrder, setQueueOrder] = useState<"recent" | "oldest">("recent");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [applications, setApplications] = useState<AffiliateApplicationRecord[]>([]);
  const [stats, setStats] = useState<Record<AffiliateStatus, number>>({
    pendente: 0,
    aprovada: 0,
    recusada: 0,
  });
  const [mailStats, setMailStats] = useState<AffiliateMailCounters>({
    pendente: 0,
    processando: 0,
    enviado: 0,
    falhou: 0,
    incerto: 0,
  });
  const [notificationStatsFresh, setNotificationStatsFresh] = useState(false);
  const [contactBreakdown, setContactBreakdown] = useState<AffiliateContactBreakdown | null>(null);
  const [contactBreakdownRequested, setContactBreakdownRequested] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const mutationInFlight = useRef<string | null>(null);
  // A local timeout does not cancel a server transaction. Keep unresolved
  // mutations blocked per record, without retaining candidate data or credentials.
  const uncertainActionsRef = useRef<Record<string, UncertainAction>>({});
  const [uncertainActions, setUncertainActions] = useState<Record<string, UncertainAction>>({});
  const [listCheckedAt, setListCheckedAt] = useState<number | null>(null);
  const [pendingAccessInviteId, setPendingAccessInviteId] = useState<string | null>(null);
  const [privateDetail, setPrivateDetail] = useState<
    (AffiliatePrivateDetail & { id: string }) | null
  >(null);
  const [privateDetailLoading, setPrivateDetailLoading] = useState<string | null>(null);
  const [privateDetailError, setPrivateDetailError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [rejectionReason, setRejectionReason] = useState<AffiliateRejectionReason>(
    "seguidores_insuficientes",
  );
  const [pendingDecision, setPendingDecision] = useState<{
    id: string;
    decision: "aprovada" | "recusada";
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [erasureId, setErasureId] = useState<string | null>(null);
  const [readinessBusy, setReadinessBusy] = useState(false);
  const [readiness, setReadiness] = useState<{
    checks: Array<{ id: string; label: string; ok: boolean }>;
    databaseResponding: boolean;
    governanceResponding: boolean;
    recruitmentOpen: boolean;
    checkedAt?: number;
    releaseMarker?: string;
  } | null>(null);
  const [retentionPendingDays, setRetentionPendingDays] = useState(90);
  const [retentionRejectedDays, setRetentionRejectedDays] = useState(180);
  const [retentionBusy, setRetentionBusy] = useState(false);
  const [retentionError, setRetentionError] = useState("");
  const [retentionResult, setRetentionResult] = useState<{
    pendingEligible: number;
    rejectedEligible: number;
    executedDeletions: number;
    pendingDays: number;
    rejectedDays: number;
  } | null>(null);
  const [erasureEmail, setErasureEmail] = useState("");
  const [erasureReason, setErasureReason] = useState<
    "solicitacao_titular" | "retencao" | "correcao"
  >("solicitacao_titular");

  // Versions prevent any in-flight list or decision from restoring private data after logout.
  const sessionVersion = useRef(0);
  // Preserve the obligation to revalidate even if visibility changes before
  // the authorized effect has installed its listeners.
  const requiresVisibleSessionCheck = useRef(false);
  const loadVersion = useRef(0);
  // A preview becomes obsolete as soon as the operator changes either interval.
  const retentionVersion = useRef(0);
  // A backgrounded diagnostic may never complete. Its response cannot block
  // a fresh check, nor overwrite the current authorized diagnostic.
  const readinessVersion = useRef(0);
  const readinessInFlight = useRef<number | null>(null);
  // Invalidate pending confidential reads on logout, tab hide or filter changes.
  const privateDetailVersion = useRef(0);
  // Never retain a legacy TOTP or password across an inactive tab.
  const legacyLoginEpoch = useRef(0);
  // A provider request may never settle after backgrounding the tab. Keep
  // only the current login locked; obsolete callbacks cannot release it.
  const legacyLoginPending = useRef(false);

  const concealTransientData = useCallback(() => {
    requiresVisibleSessionCheck.current = true;
    // The always-installed listener must mask private rows even before the
    // authorized listener has committed, including the initial login/list race.
    privateDetailVersion.current++;
    setPrivateDetail(null);
    setPrivateDetailLoading(null);
    setPrivateDetailError(null);
    setSessionRechecking(true);
    setSessionRecheckFailed(false);
    legacyLoginEpoch.current++;
    readinessVersion.current++;
    readinessInFlight.current = null;
    retentionVersion.current++;
    setReadinessBusy(false);
    setReadiness(null);
    setRetentionBusy(false);
    setRetentionError("");
    setRetentionResult(null);
    setPendingDecision(null);
    setPendingAccessInviteId(null);
    setErasureId(null);
    setErasureEmail("");
    if (legacyLoginPending.current) {
      legacyLoginPending.current = false;
      setLoading(false);
    }
    setPassword("");
    setOtp("");
  }, []);

  useLayoutEffect(() => {
    // A page can enter BFCache before a scheduled React render commits.
    const onPageHide = () => flushSync(concealTransientData);
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") onPageHide();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [concealTransientData]);

  function clearPrivateData() {
    idleLockedRef.current = false;
    setIdleLocked(false);
    setManualLock(false);
    requiresVisibleSessionCheck.current = false;
    setSessionRechecking(false);
    setSessionRecheckFailed(false);
    setSessionRecheckRetry(0);
    privateDetailVersion.current++;
    setPrivateDetail(null);
    setPrivateDetailLoading(null);
    setPrivateDetailError(null);
    setApplications([]);
    setStatus("pendente");
    setQueueOrder("recent");
    setFocusReview(false);
    setFocusIndex(0);
    setPage(0);
    setMailFilter(null);
    setSearch("");
    setSearchText("");
    setStats({ pendente: 0, aprovada: 0, recusada: 0 });
    setMailStats({ pendente: 0, processando: 0, enviado: 0, falhou: 0, incerto: 0 });
    setNotificationStatsFresh(false);
    setContactBreakdown(null);
    setContactBreakdownRequested(false);
    setListError("");
    setTotal(0);
    mutationInFlight.current = null;
    setWorkingId(null);
    uncertainActionsRef.current = {};
    setUncertainActions({});
    setListCheckedAt(null);
    setPendingDecision(null);
    setPendingAccessInviteId(null);
    setNotice("");
    setErasureId(null);
    setErasureEmail("");
    readinessVersion.current += 1;
    readinessInFlight.current = null;
    setReadiness(null);
    setReadinessBusy(false);
    retentionVersion.current += 1;
    setRetentionBusy(false);
    setRetentionError("");
    setRetentionResult(null);
  }

  function sessionExpired(reason: string): boolean {
    if (reason !== "Acesso negado. Faça login novamente.") return false;
    sessionVersion.current += 1;
    loadVersion.current += 1;
    setAuthorized(false);
    setPassword("");
    setOtp("");
    clearPrivateData();
    setLoading(false);
    setError("Sua sessão expirou ou sua permissão foi alterada. Faça login novamente.");
    return true;
  }

  function invalidateRetentionPreview() {
    retentionVersion.current += 1;
    setRetentionResult(null);
    setRetentionError("");
    setRetentionBusy(false);
  }

  async function load(
    nextStatus = status,
    nextPage = page,
    nextSearch = search,
    nextMailFilter: AffiliateQueueFilter | null = mailFilter,
    internalAfterMutation = false,
    requestedOrder = queueOrder,
    includeContactBreakdown = false,
  ) {
    const nextOrder =
      nextStatus === "pendente" && !nextSearch.trim() && nextMailFilter === null
        ? requestedOrder
        : "recent";
    if (mutationInFlight.current && !internalAfterMutation) return;
    const requestId = ++loadVersion.current;
    const sessionId = sessionVersion.current;
    const isCurrent = () =>
      requestId === loadVersion.current && sessionId === sessionVersion.current;
    // Clear old applicant cards and confidential detail when filters change.
    privateDetailVersion.current++;
    setPrivateDetail(null);
    setPrivateDetailLoading(null);
    setPrivateDetailError(null);
    setApplications([]);
    setTotal(0);
    setNotificationStatsFresh(false);
    setContactBreakdown(null);
    setContactBreakdownRequested(includeContactBreakdown);
    setListCheckedAt(null);
    setListError("");
    setErasureId(null);
    setErasureEmail("");
    // Preserve the intended query even when the network fails, so retry targets the right view.
    setQueueOrder(nextOrder);
    // Keep the reviewer's position after a confirmed or uncertain mutation on
    // the same pending queue. Filtering, paging and ordering still reset it.
    if (
      !internalAfterMutation ||
      nextStatus !== status ||
      nextPage !== page ||
      nextSearch !== search ||
      nextMailFilter !== mailFilter ||
      nextOrder !== queueOrder
    ) {
      setFocusIndex(0);
    }
    if (nextStatus !== "pendente") setFocusReview(false);
    setStatus(nextStatus);
    setMailFilter(nextMailFilter);
    setPage(nextPage);
    setSearch(nextSearch);
    setPendingAccessInviteId(null);
    setLoading(true);
    setPendingDecision(null);
    setError("");
    try {
      const response = await waitForAdminRead(
        getAffiliateApplications({
          data: {
            status: nextStatus,
            page: nextPage,
            search: nextSearch || undefined,
            mailStatus: nextMailFilter,
            ...(nextOrder === "oldest" ? { order: "oldest" as const } : {}),
            ...(includeContactBreakdown ? { includeContactBreakdown: true } : {}),
          },
        }),
      );
      if (!isCurrent()) return;
      if (!response.ok) {
        if (!sessionExpired(response.reason)) setListError(response.reason);
        return;
      }
      // Deletions or decisions can empty the last page while another page
      // still contains records. Refresh the last *valid* page instead of
      // stranding the reviewer on an empty page with no pagination controls.
      const lastPage = Math.max(0, Math.ceil(response.total / PER_PAGE) - 1);
      if (nextPage > lastPage) {
        await load(
          nextStatus,
          lastPage,
          nextSearch,
          nextMailFilter,
          internalAfterMutation,
          nextOrder,
          includeContactBreakdown,
        );
        return;
      }
      setAuthorized(true);
      // A background tab may finish its initial list request before the
      // visibility listener is installed. Never expose candidate details
      // until the tab becomes visible and its signed session is revalidated.
      if (document.visibilityState === "hidden") requiresVisibleSessionCheck.current = true;
      if (requiresVisibleSessionCheck.current) setSessionRechecking(true);
      setStatus(nextStatus);
      setMailFilter(nextMailFilter);
      setPage(nextPage);
      setSearch(nextSearch);
      setApplications(response.applications);
      // Only a fresh, explicit terminal status resolves an uncertain decision.
      // Absence from this page is NOT proof of deletion or email delivery.
      const remaining = { ...uncertainActionsRef.current };
      let changed = false;
      for (const record of response.applications) {
        if (remaining[record.id] === "decision" && record.status !== "pendente") {
          delete remaining[record.id];
          changed = true;
        }
      }
      if (changed) {
        uncertainActionsRef.current = remaining;
        setUncertainActions(remaining);
      }
      setStats(response.stats);
      setMailStats(response.mailStats);
      setContactBreakdown(response.contactBreakdown ?? null);
      setNotificationStatsFresh(true);
      setListCheckedAt(Date.now());
      setTotal(response.total);
    } catch {
      if (isCurrent()) setListError("Não foi possível carregar os dados. Tente novamente.");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }

  function openOperationalQueue(
    nextStatus: AffiliateListStatus,
    nextMailFilter: AffiliateQueueFilter | null,
  ) {
    if (loading || mutationInFlight.current || document.visibilityState === "hidden") return;
    setNotice("");
    setSearchText("");
    void load(nextStatus, 0, "", nextMailFilter);
    document.getElementById("lista-afiliadas")?.scrollIntoView?.({ block: "start" });
  }

  useEffect(() => {
    let active = true;
    const sessionRef = sessionVersion;
    const loadRef = loadVersion;
    if (document.visibilityState === "hidden") requiresVisibleSessionCheck.current = true;
    void waitForAdminRead(getAffiliateAdminSession(), 20000)
      .then(async (session) => {
        if (active && session.authenticated) {
          if (document.visibilityState === "hidden") requiresVisibleSessionCheck.current = true;
          if (requiresVisibleSessionCheck.current) setSessionRechecking(true);
          setAuthorized(true);
          await load("pendente", 0, "");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
      // Invalidate work started by the initial session check when leaving this screen.
      sessionRef.current++;
      loadRef.current++;
    };
    // Session status is checked only on initial mount, not on each filter change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A tab left open can outlive the signed two-hour admin session. Recheck
  // authorization when it becomes active rather than leaving applicant data
  // visible until the operator attempts a new action.
  useLayoutEffect(() => {
    if (!authorized) return;
    let active = true;
    let inFlight = false;
    // Hidden tabs invalidate earlier session checks even if the network hangs.
    let visibilityVersion = 0;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let lastActivity = Date.now();

    function armIdleTimer() {
      if (idleTimer !== undefined) clearTimeout(idleTimer);
      idleTimer = undefined;
      if (!active || idleLockedRef.current) return;
      idleTimer = setTimeout(
        lockForInactivity,
        Math.max(0, AFFILIATE_ADMIN_IDLE_LOCK_MS - (Date.now() - lastActivity)),
      );
    }

    function lockForInactivity(force = false) {
      if (!active || idleLockedRef.current) return;
      if (!force && Date.now() - lastActivity < AFFILIATE_ADMIN_IDLE_LOCK_MS) {
        armIdleTimer();
        return;
      }
      idleLockedRef.current = true;
      setIdleLocked(true);
      setManualLock(force);
      // Clear unconfirmed actions and protected detail, but preserve the
      // in-flight mutation lock and uncertain-action ledger.
      concealTransientData();
      concealApplicantData();
      if (idleTimer !== undefined) clearTimeout(idleTimer);
      idleTimer = undefined;
    }

    function onActivity() {
      if (idleLockedRef.current || document.visibilityState !== "visible") return;
      // Timer throttling must never let a late click extend an expired window.
      if (Date.now() - lastActivity >= AFFILIATE_ADMIN_IDLE_LOCK_MS) {
        lockForInactivity();
        return;
      }
      if (requiresVisibleSessionCheck.current) return;
      lastActivity = Date.now();
      armIdleTimer();
    }

    async function verifyResumedSession() {
      if (!active || inFlight || idleLockedRef.current) return;
      inFlight = true;
      const sessionId = sessionVersion.current;
      const epoch = visibilityVersion;
      // Never render applicant PII before an active tab has revalidated the
      // signed cookie. A transient network failure must leave data concealed.
      requiresVisibleSessionCheck.current = true;
      setSessionRechecking(true);
      setSessionRecheckFailed(false);
      try {
        const session = await waitForAdminRead(getAffiliateAdminSession(), 20000);
        if (!active || sessionId !== sessionVersion.current || epoch !== visibilityVersion) return;
        if (!session.authenticated) {
          sessionExpired("Acesso negado. Faça login novamente.");
        } else if (document.visibilityState === "visible") {
          requiresVisibleSessionCheck.current = false;
          setSessionRechecking(false);
          lastActivity = Date.now();
          armIdleTimer();
        }
      } catch {
        // An uncertain session stays masked; the operator can retry without
        // discarding the page's state or exposing applicants.
        if (active && sessionId === sessionVersion.current && epoch === visibilityVersion)
          setSessionRecheckFailed(true);
      } finally {
        // Old callbacks cannot unlock a newer visibility cycle's request.
        if (epoch === visibilityVersion) inFlight = false;
      }
    }

    const onFocus = () => {
      if (Date.now() - lastActivity >= AFFILIATE_ADMIN_IDLE_LOCK_MS) lockForInactivity();
      if (document.visibilityState === "visible") void verifyResumedSession();
    };
    const concealApplicantData = () => {
      visibilityVersion++;
      requiresVisibleSessionCheck.current = true;
      inFlight = false;
      privateDetailVersion.current++;
      setPrivateDetail(null);
      setPrivateDetailLoading(null);
      setPrivateDetailError(null);
      setSessionRechecking(true);
      setSessionRecheckFailed(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") concealApplicantData();
      else if (document.visibilityState === "visible") onFocus();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        concealApplicantData();
        if (document.visibilityState === "visible") onFocus();
      }
    };
    lockScreenRef.current = () => lockForInactivity(true);
    armIdleTimer();
    window.addEventListener("pointerdown", onActivity, true);
    window.addEventListener("keydown", onActivity, true);
    window.addEventListener("wheel", onActivity, { capture: true, passive: true });
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", concealApplicantData);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    if (document.visibilityState === "visible" && requiresVisibleSessionCheck.current)
      void verifyResumedSession();
    return () => {
      active = false;
      lockScreenRef.current = null;
      if (idleTimer !== undefined) clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", onActivity, true);
      window.removeEventListener("keydown", onActivity, true);
      window.removeEventListener("wheel", onActivity, true);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", concealApplicantData);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // Session transitions, not ordinary list rendering, control the listener lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorized, sessionRecheckRetry]);

  function resumeIdleSession() {
    if (!idleLockedRef.current || document.visibilityState === "hidden") return;
    idleLockedRef.current = false;
    setIdleLocked(false);
    setManualLock(false);
    setSessionRecheckRetry((previous) => previous + 1);
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    const epoch = legacyLoginEpoch.current;
    event.preventDefault();
    if (loading || legacyLoginPending.current || legacyAdminTabHidden()) return;
    legacyLoginPending.current = true;
    setLoading(true);
    setError("");
    try {
      const result = await loginAffiliateAdmin({ data: { password, otp } });
      if (epoch !== legacyLoginEpoch.current || legacyAdminTabHidden()) return;
      setPassword("");
      setOtp("");
      if (!result.ok) {
        setError(result.reason);
        return;
      }
      // This login completed while visible and within the current login epoch.
      requiresVisibleSessionCheck.current = false;
      setSessionRechecking(false);
      setAuthorized(true);
      await load("pendente", 0, "");
    } catch {
      // Discard delayed errors when hiding the tab invalidated legacy login.
      if (epoch === legacyLoginEpoch.current && document.visibilityState === "visible")
        setError("Não foi possível autenticar. Tente novamente.");
    } finally {
      if (epoch === legacyLoginEpoch.current) {
        legacyLoginPending.current = false;
        setLoading(false);
      }
    }
  }

  async function signOut() {
    if (loading && !authorized) return;
    // Clear sensitive information immediately, not after a network round-trip.
    sessionVersion.current++;
    loadVersion.current++;
    setAuthorized(false);
    setPassword("");
    setOtp("");
    clearPrivateData();
    setMailFilter(null);
    setLoading(true);
    setError("");
    try {
      const result = await logoutAffiliateAdmin();
      if (!result.ok) {
        setError(
          "Não foi possível confirmar a saída. Feche esta aba; a sessão expira em até 2 horas.",
        );
      }
    } catch {
      setError(
        "Não foi possível confirmar a saída. Feche esta aba; a sessão expira em até 2 horas.",
      );
    } finally {
      setLoading(false);
    }
  }

  function startMutation(id: string) {
    if (
      !authorized ||
      loading ||
      sessionRechecking ||
      requiresVisibleSessionCheck.current ||
      legacyAdminTabHidden() ||
      mutationInFlight.current ||
      uncertainActionsRef.current[id]
    )
      return false;
    mutationInFlight.current = id;
    privateDetailVersion.current++;
    setPrivateDetail(null);
    setPrivateDetailLoading(null);
    setPrivateDetailError(null);
    setWorkingId(id);
    setPendingDecision(null);
    setPendingAccessInviteId(null);
    setErasureId(null);
    setErasureEmail("");
    setError("");
    setNotice("");
    return true;
  }

  function markUncertain(id: string, action: UncertainAction) {
    const next = { ...uncertainActionsRef.current, [id]: action };
    uncertainActionsRef.current = next;
    setUncertainActions(next);
  }

  function finishMutation(id: string, sessionId: number) {
    if (sessionVersion.current === sessionId && mutationInFlight.current === id) {
      mutationInFlight.current = null;
      setWorkingId(null);
    }
  }

  async function decide(app: AffiliateApplicationRecord, decision: "aprovada" | "recusada") {
    if (
      workingId ||
      app.status !== "pendente" ||
      !authorized ||
      pendingDecision?.id !== app.id ||
      pendingDecision.decision !== decision
    )
      return;
    const sessionId = sessionVersion.current;
    if (!startMutation(app.id)) return;
    try {
      const result = await waitForAdminRead(
        reviewAffiliateApplication({
          data: { id: app.id, decision, reason: decision === "recusada" ? rejectionReason : null },
        }),
        ADMIN_MUTATION_WAIT_MS,
      );
      if (sessionVersion.current !== sessionId) return;
      if (!result.ok) {
        if (sessionExpired(result.reason)) return;
        if ("uncertain" in result && result.uncertain) markUncertain(app.id, "decision");
        await load(status, page, search, mailFilter, true);
        if (sessionVersion.current === sessionId) setError(result.reason);
        return;
      } else {
        const mailNotice =
          result.notification === "not_applicable"
            ? " Sem e-mail cadastrado. O resultado está disponível no acompanhamento por código; contato telefônico é manual."
            : result.notification === "accepted"
              ? " Notificação aceita pelo provedor; entrega não confirmada."
              : result.notification === "unconfigured"
                ? " Provedor de e-mails não configurado. A notificação aguarda configuração."
                : result.notification === "review"
                  ? " Envio não confirmado. Confira a fila antes de tentar novamente."
                  : result.notification === "queued"
                    ? " Notificação registrada na fila, ainda sem confirmação de envio."
                    : " Situação da notificação não confirmada. Confira a fila.";
        setNotice(
          (decision === "aprovada" ? "Inscrição aprovada." : "Inscrição recusada.") + mailNotice,
        );
      }
      await load(status, page, search, mailFilter, true);
    } catch {
      if (sessionVersion.current === sessionId) {
        // A network exception may occur after the decision commits. Never
        // automatically repeat a mutation; reconcile using the current query.
        markUncertain(app.id, "decision");
        await load(status, page, search, mailFilter, true);
        if (sessionVersion.current === sessionId)
          setError(
            "Não foi possível concluir a decisão. Confira o status antes de tentar novamente.",
          );
      }
    } finally {
      finishMutation(app.id, sessionId);
    }
  }

  async function retryApplicantAccess(app: AffiliateApplicationRecord) {
    if (
      !authorized ||
      sessionRechecking ||
      workingId ||
      loading ||
      pendingAccessInviteId !== app.id
    )
      return;
    const sessionId = sessionVersion.current;
    if (!startMutation(app.id)) return;
    try {
      const result = await waitForAdminRead(
        resendAffiliateApplicantInvite({ data: { id: app.id } }),
        ADMIN_MUTATION_WAIT_MS,
      );
      if (sessionId !== sessionVersion.current) return;
      if (!result.ok) {
        if (sessionExpired(result.reason)) return;
        if ("uncertain" in result && result.uncertain) markUncertain(app.id, "invite");
        setError(result.reason);
      } else {
        setNotice(
          "O Supabase aceitou uma nova tentativa de convite. A entrega do e-mail e a ativação do acesso ainda precisam ser confirmadas pela candidata.",
        );
      }
    } catch {
      if (sessionId === sessionVersion.current) {
        markUncertain(app.id, "invite");
        setError("Não foi possível confirmar o convite. Verifique o recebimento antes de repetir.");
      }
    } finally {
      finishMutation(app.id, sessionId);
    }
  }

  async function eraseCandidate(app: AffiliateApplicationRecord) {
    if (
      !authorized ||
      workingId ||
      erasureId !== app.id ||
      erasureEmail.trim().toLowerCase() !== (app.email ?? app.full_name).toLowerCase()
    )
      return;
    const sessionId = sessionVersion.current;
    if (!startMutation(app.id)) return;
    try {
      const result = await waitForAdminRead(
        eraseAffiliateApplicationAdmin({
          data: {
            id: app.id,
            emailConfirmation: erasureEmail.trim().toLowerCase(),
            reason: erasureReason,
          },
        }),
        ADMIN_MUTATION_WAIT_MS,
      );
      if (sessionId !== sessionVersion.current) return;
      if (!result.ok) {
        if (sessionExpired(result.reason)) return;
        if ("uncertain" in result && result.uncertain) {
          markUncertain(app.id, "erase");
          await load(status, page, search, mailFilter, true);
        }
        if (sessionId === sessionVersion.current) setError(result.reason);
      } else {
        setErasureId(null);
        setErasureEmail("");
        setNotice(
          "Candidatura excluída. Dados, questionário criptografado e notificações pendentes foram eliminados.",
        );
        await load(status, Math.max(0, page), search, mailFilter, true);
      }
    } catch {
      if (sessionId === sessionVersion.current) {
        markUncertain(app.id, "erase");
        await load(status, page, search, mailFilter, true);
        if (sessionId === sessionVersion.current)
          setError("Falha na exclusão. Nenhum resultado foi confirmado.");
      }
    } finally {
      finishMutation(app.id, sessionId);
    }
  }

  async function inspectPrivateAnswers(app: AffiliateApplicationRecord) {
    if (
      !authorized ||
      sessionRechecking ||
      workingId ||
      loading ||
      legacyAdminTabHidden() ||
      requiresVisibleSessionCheck.current
    )
      return;
    if (privateDetail?.id === app.id) {
      privateDetailVersion.current++;
      setPrivateDetail(null);
      setPrivateDetailError(null);
      return;
    }
    const requestId = ++privateDetailVersion.current;
    const sessionId = sessionVersion.current;
    const isCurrent = () =>
      requestId === privateDetailVersion.current &&
      sessionId === sessionVersion.current &&
      document.visibilityState === "visible";
    setPrivateDetail(null);
    setPrivateDetailError(null);
    setPrivateDetailLoading(app.id);
    try {
      const result = await waitForAdminRead(
        getAffiliateApplicationPrivateDetail({ data: { id: app.id } }),
      );
      if (!isCurrent()) return;
      if (!result.ok) {
        if (sessionExpired(result.reason)) return;
        setPrivateDetailError({ id: app.id, message: result.reason });
        return;
      }
      setPrivateDetail({ id: app.id, ...result.detail });
    } catch {
      if (isCurrent())
        setPrivateDetailError({
          id: app.id,
          message: "Falha ao consultar dados protegidos. A candidatura permanece no banco.",
        });
    } finally {
      if (isCurrent()) setPrivateDetailLoading(null);
    }
  }

  async function inspectReadiness() {
    if (
      !authorized ||
      loading ||
      readinessInFlight.current !== null ||
      document.visibilityState === "hidden"
    )
      return;
    const sessionId = sessionVersion.current;
    const requestId = ++readinessVersion.current;
    readinessInFlight.current = requestId;
    const isCurrent = () =>
      sessionId === sessionVersion.current &&
      requestId === readinessVersion.current &&
      document.visibilityState === "visible";
    setReadinessBusy(true);
    setReadiness(null);
    setError("");
    try {
      const result = await waitForAdminRead(getAffiliateOperationalReadiness());
      if (!isCurrent()) return;
      if (!result.ok) {
        if (!sessionExpired(result.reason)) setError(result.reason);
        return;
      }
      setReadiness(result);
    } catch {
      if (isCurrent()) setError("Não foi possível verificar a preparação do programa.");
    } finally {
      if (readinessInFlight.current === requestId) {
        readinessInFlight.current = null;
        setReadinessBusy(false);
      }
    }
  }

  async function inspectRetention(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authorized || retentionBusy || document.visibilityState === "hidden") return;
    if (
      !Number.isInteger(retentionPendingDays) ||
      retentionPendingDays < 30 ||
      retentionPendingDays > 3650 ||
      !Number.isInteger(retentionRejectedDays) ||
      retentionRejectedDays < 30 ||
      retentionRejectedDays > 3650
    ) {
      setRetentionError("Informe prazos inteiros entre 30 e 3.650 dias.");
      setRetentionResult(null);
      return;
    }

    const sessionId = sessionVersion.current;
    const requestId = ++retentionVersion.current;
    const isCurrent = () =>
      sessionId === sessionVersion.current &&
      requestId === retentionVersion.current &&
      document.visibilityState === "visible";
    setRetentionBusy(true);
    setRetentionError("");
    setRetentionResult(null);
    try {
      const response = await waitForAdminRead(
        getAffiliateRetentionPreview({
          data: { pendingDays: retentionPendingDays, rejectedDays: retentionRejectedDays },
        }),
      );
      if (!isCurrent()) return;
      if (!response.ok) {
        if (!sessionExpired(response.reason)) setRetentionError(response.reason);
        return;
      }
      setRetentionResult({
        pendingEligible: response.pendingEligible,
        rejectedEligible: response.rejectedEligible,
        executedDeletions: response.executedDeletions,
        pendingDays: retentionPendingDays,
        rejectedDays: retentionRejectedDays,
      });
    } catch {
      if (isCurrent()) setRetentionError("Não foi possível consultar a prévia de retenção.");
    } finally {
      if (isCurrent()) setRetentionBusy(false);
    }
  }

  const visiblePage =
    notificationStatsFresh && !loading && !listError
      ? reviewPageRange(total, page, PER_PAGE, applications.length)
      : null;

  const focusActive = focusReview && status === "pendente";
  const activeReviewIndex = Math.min(focusIndex, Math.max(0, applications.length - 1));
  const displayedApplications = focusActive
    ? applications.slice(activeReviewIndex, activeReviewIndex + 1)
    : applications;
  const reviewNavigationDisabled =
    loading ||
    !notificationStatsFresh ||
    Boolean(listError) ||
    workingId !== null ||
    sessionRechecking ||
    Boolean(pendingDecision || erasureId || pendingAccessInviteId);
  function changeReviewView(enabled: boolean, index: number) {
    if (
      reviewNavigationDisabled ||
      !authorized ||
      requiresVisibleSessionCheck.current ||
      document.visibilityState === "hidden" ||
      mutationInFlight.current
    )
      return;
    // Moving between cards must invalidate confidential reads and confirmation state.
    privateDetailVersion.current++;
    setPrivateDetail(null);
    setPrivateDetailLoading(null);
    setPrivateDetailError(null);
    setPendingDecision(null);
    setPendingAccessInviteId(null);
    setErasureId(null);
    setErasureEmail("");
    setFocusIndex(Math.max(0, Math.min(index, applications.length - 1)));
    setFocusReview(enabled);
  }

  async function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mailFilter?.startsWith("sem_registro") || mutationInFlight.current || loading) return;
    await load(status, 0, searchText.trim());
  }

  return (
    <div className="vx-shell vx-admin min-h-screen bg-[var(--vx-surface)] text-[var(--vx-ink)]">
      <a
        href="#conteudo-admin-afiliadas"
        className="sr-only rounded-md bg-[var(--vx-surface)] px-4 py-2 text-[var(--vx-ink)] focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90]"
      >
        Pular para o painel de afiliadas
      </a>
      <header className="vx-masthead border-b border-[var(--vx-rule)] bg-[var(--vx-surface)]">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-5">
          <a href={affiliateStorefrontHref("/")} aria-label="Voltar para Vonix Hair">
            <img src={LOGO} alt="Vonix Hair" className="h-11 w-auto" />
          </a>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)] sm:block">
              Gestão de afiliadas
            </span>
            {authorized && !sessionRechecking && (
              <button
                type="button"
                aria-label="Proteger tela"
                onClick={() => lockScreenRef.current?.()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--vx-rule)] px-3 text-xs font-semibold hover:bg-[var(--vx-paper)] focus-visible:outline-2"
              >
                <LockKeyhole aria-hidden="true" className="size-4" />
                Bloquear
              </button>
            )}
            {authorized && (
              <button
                onClick={() => void signOut()}
                disabled={loading && !authorized}
                className="rounded-full border border-[var(--vx-rule)] px-5 py-2 text-sm font-semibold hover:bg-[var(--vx-surface)]"
              >
                Sair
              </button>
            )}
          </div>
        </div>
      </header>

      <main
        id="conteudo-admin-afiliadas"
        tabIndex={-1}
        className="vx-admin-workspace mx-auto max-w-7xl px-5 py-10 sm:py-14"
      >
        <div className="vx-admin-intro mb-9">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[var(--vx-paper)] px-4 py-2 text-xs font-semibold normal-case tracking-normal text-[var(--vx-ink)]">
            <ShieldCheck className="h-4 w-4" /> Acesso restrito
          </div>
          <h1 className="font-display text-4xl sm:text-5xl">Seleção de afiliadas</h1>
          <p className="mt-3 text-sm text-[var(--vx-muted)]">
            Analise inscrições, visite os perfis e acompanhe as decisões da equipe Vonix Hair.
          </p>
        </div>

        {checkingSession ? (
          <div
            role="status"
            className="rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-12 text-sm text-[var(--vx-muted)]"
          >
            Verificando acesso da equipe...
          </div>
        ) : !authorized ? (
          <div className="vx-admin-login max-w-lg space-y-5">
            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[var(--vx-error-surface)] bg-[var(--vx-error-surface)] p-4 text-sm text-[var(--vx-error)]"
              >
                {error}
              </p>
            )}
            <section className="rounded-[2rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-7 shadow-none sm:p-10">
              <ShieldCheck className="mb-5 h-9 w-9 text-[var(--vx-ink)]" />
              <h2 className="font-display text-3xl">Entrar com sua conta pessoal</h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--vx-muted)]">
                Se você já ativou seu convite, entre usando seu próprio e-mail e sua senha pessoal.
                Não é necessário receber outro código por e-mail. Não compartilhe a conta de outra
                pessoa: cada membro da equipe deve usar o próprio convite.
              </p>
              <a
                href="/acesso-equipe-afiliadas?login=senha"
                className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--vx-ink)] px-6 text-center text-sm font-bold text-[var(--vx-on-accent)]"
              >
                Entrar com e-mail e senha pessoal <ArrowRight className="h-4 w-4" />
              </a>
              <p className="mt-4 text-sm text-[var(--vx-muted)]">
                Ainda não criou sua senha?{" "}
                <Link
                  to="/acesso-equipe-afiliadas"
                  className="font-semibold text-[var(--vx-ink)] underline underline-offset-4"
                >
                  Ativar convite ou recuperar acesso
                </Link>
                .
              </p>
            </section>
            <details className="vx-legacy-disclosure rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)]">
              <summary className="cursor-pointer px-7 py-5 text-sm font-semibold text-[var(--vx-muted)] sm:px-10">
                Acesso antigo com aplicativo autenticador (uso restrito)
              </summary>
              <form
                onSubmit={(e) => void login(e)}
                className="border-t border-[var(--vx-rule)] p-7 pt-6 sm:p-10"
              >
                <LockKeyhole className="mb-5 h-9 w-9 text-[var(--vx-ink)]" />
                <h2 className="font-display text-3xl">Acesso da equipe</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">
                  Este acesso legado exige a senha administrativa e um código TOTP do aplicativo
                  autenticador previamente configurado. Os seis dígitos NÃO são enviados por e-mail.
                  Se você possui uma conta individual, use a opção principal acima.
                </p>
                <label className="mt-7 block text-sm font-semibold" htmlFor="admin-password">
                  Senha administrativa
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-2 min-h-12 w-full rounded-xl border border-[var(--vx-rule)] px-4 outline-none focus:ring-2 focus:ring-[var(--vx-focus)]"
                />
                <label className="mt-5 block text-sm font-semibold" htmlFor="admin-otp">
                  Código do autenticador
                </label>
                <input
                  id="admin-otp"
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  placeholder="6 dígitos obrigatórios"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="mt-2 min-h-12 w-full rounded-xl border border-[var(--vx-rule)] px-4 tracking-[.3em] outline-none focus:ring-2 focus:ring-[var(--vx-focus)]"
                />
                <button
                  type="submit"
                  disabled={loading || !password || otp.length !== 6}
                  className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--vx-ink)] px-6 font-semibold text-[var(--vx-on-accent)] disabled:opacity-50"
                >
                  {loading ? "Verificando acesso..." : "Acessar inscrições"}{" "}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
                <p className="mt-6 text-center text-sm text-[var(--vx-muted)]">
                  Foi convidado para a equipe?{" "}
                  <Link
                    to="/acesso-equipe-afiliadas"
                    className="font-semibold underline underline-offset-4"
                  >
                    Ativar ou acessar sua conta pessoal
                  </Link>
                </p>
              </form>
            </details>
          </div>
        ) : sessionRechecking ? (
          <section
            role="status"
            aria-live="polite"
            className="max-w-xl rounded-[2rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-7 py-10 shadow-none"
          >
            <LockKeyhole aria-hidden="true" className="mb-4 h-8 w-8 text-[var(--vx-ink)]" />
            <h2 className="font-display text-2xl">Protegendo dados das candidatas</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--vx-muted)]">
              {idleLocked
                ? manualLock
                  ? "Tela protegida por solicitação da equipe. Retome o acesso para confirmar sua sessão e continuar de onde parou."
                  : "O painel foi protegido após 5 minutos sem atividade. Retome o acesso para confirmar sua sessão e continuar de onde parou."
                : sessionRecheckFailed
                  ? "Não foi possível confirmar sua sessão. Os dados continuam ocultos até uma nova verificação."
                  : "Confirmando a validade do acesso antes de mostrar dados pessoais."}
            </p>
            {idleLocked && (
              <button
                type="button"
                className="mt-5 min-h-11 rounded-full bg-[var(--vx-ink)] px-6 text-sm font-semibold text-[var(--vx-on-accent)]"
                onClick={resumeIdleSession}
              >
                Retomar acesso seguro
              </button>
            )}
            {!idleLocked && sessionRecheckFailed && (
              <button
                type="button"
                className="mt-5 min-h-11 rounded-full bg-[var(--vx-ink)] px-6 text-sm font-semibold text-[var(--vx-on-accent)]"
                onClick={() => setSessionRecheckRetry((previous) => previous + 1)}
              >
                Tentar verificar novamente
              </button>
            )}
          </section>
        ) : (
          <>
            <nav
              aria-label="Atalhos da operação"
              className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
            >
              <a
                href="#lista-afiliadas"
                className="inline-flex min-h-11 items-center rounded-full bg-[var(--vx-ink)] px-5 text-sm font-bold text-[var(--vx-on-accent)]"
              >
                Consultar inscrições
              </a>
              <a
                href="#indicadores-afiliadas"
                onClick={() => {
                  const panel = document.getElementById("indicadores-afiliadas");
                  if (panel instanceof HTMLDetailsElement) panel.open = true;
                }}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--vx-rule)] px-4 text-sm font-semibold text-[var(--vx-ink)]"
              >
                Indicadores
              </a>
              <a
                href="#notificacoes-afiliadas"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--vx-rule)] px-4 text-sm font-semibold text-[var(--vx-ink)]"
              >
                Notificações
              </a>
              <a
                href="#ferramentas-afiliadas"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--vx-rule)] px-4 text-sm font-semibold text-[var(--vx-ink)]"
              >
                Cadastro manual e equipe
              </a>
              <a
                href="#preparacao-afiliadas"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--vx-rule)] px-4 text-sm font-semibold text-[var(--vx-ink)]"
              >
                Preparação
              </a>
              <a
                href="#retencao-afiliadas"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--vx-rule)] px-4 text-sm font-semibold text-[var(--vx-ink)]"
              >
                Retenção LGPD
              </a>
            </nav>
            <div
              id="triagem-afiliadas"
              className="scroll-mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              {STATUS.map((item) => (
                <button
                  key={item.key}
                  onClick={() => {
                    setNotice("");
                    setSearchText("");
                    void load(item.key, 0, "", null);
                  }}
                  disabled={loading || workingId !== null}
                  aria-pressed={status === item.key}
                  className={
                    "flex items-center justify-between rounded-2xl border p-5 text-left transition " +
                    (status === item.key
                      ? "border-[var(--vx-rule-strong)] bg-[var(--vx-surface)] shadow-none"
                      : "border-[var(--vx-rule)] bg-[var(--vx-surface)] hover:border-[var(--vx-rule)]")
                  }
                >
                  <div>
                    <div className="text-xs font-semibold normal-case tracking-normal text-[var(--vx-muted)]">
                      {item.label}
                    </div>
                    <div className="mt-2 font-display text-4xl">
                      {notificationStatsFresh
                        ? item.key === "todas"
                          ? stats.aprovada + stats.recusada
                          : stats[item.key]
                        : "—"}
                    </div>
                  </div>
                  {item.key === "pendente" ? (
                    <Clock3 className="h-6 w-6 text-[var(--vx-warning)]" />
                  ) : item.key === "aprovada" ? (
                    <CheckCircle2 className="h-6 w-6 text-[var(--vx-success)]" />
                  ) : item.key === "todas" ? (
                    <Mail className="h-6 w-6 text-[var(--vx-muted)]" />
                  ) : (
                    <XCircle className="h-6 w-6 text-[var(--vx-muted)]" />
                  )}
                </button>
              ))}
            </div>

            <AffiliateOperationalOverview
              stats={stats}
              mail={mailStats}
              fresh={notificationStatsFresh}
              checkedAt={listCheckedAt}
              loading={loading || workingId !== null}
              onPending={() => openOperationalQueue("pendente", null)}
              onDecisions={() => openOperationalQueue("todas", null)}
              onMissing={() => openOperationalQueue("todas", "sem_registro")}
              contactBreakdown={contactBreakdown}
              onMissingWithEmail={() => openOperationalQueue("todas", "sem_registro_com_email")}
              onMissingWithoutEmail={() => openOperationalQueue("todas", "sem_registro_sem_email")}
              onUncertain={() => openOperationalQueue("todas", "incerto")}
              onFailed={() => openOperationalQueue("todas", "falhou")}
            />
            <section
              id="notificacoes-afiliadas"
              aria-labelledby="affiliate-mail-summary"
              className="scroll-mt-6 mt-6 rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 sm:p-6"
            >
              <div className="flex items-start gap-3">
                <Mail className="mt-1 h-5 w-5 shrink-0 text-[var(--vx-muted)]" aria-hidden="true" />
                <div>
                  <h2 id="affiliate-mail-summary" className="font-display text-xl">
                    Notificações das candidatas
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                    Os e-mails aceitos pelo provedor não são necessariamente entregues. Em caso de
                    envio incerto, confira o provedor antes de tentar novamente. Clique em um status
                    abaixo para localizar notificações que precisam de atenção.
                  </p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {MAIL_STATUS.map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    disabled={loading || workingId !== null}
                    aria-pressed={status === "todas" && mailFilter === item.key}
                    aria-label={`Ver notificações: ${item.label.toLowerCase()}`}
                    onClick={() => {
                      setNotice("");
                      setSearchText("");
                      void load(
                        "todas",
                        0,
                        "",
                        status === "todas" && mailFilter === item.key ? null : item.key,
                      );
                    }}
                    className={
                      "rounded-xl border px-4 py-3 text-left transition disabled:opacity-50 " +
                      (status === "todas" && mailFilter === item.key
                        ? "border-[var(--vx-rule-strong)] bg-[var(--vx-surface)] shadow-none"
                        : "border-[var(--vx-rule)] bg-[var(--vx-surface)] hover:border-[var(--vx-rule)] hover:bg-[var(--vx-surface)]")
                    }
                  >
                    <p className="text-xs font-medium text-[var(--vx-muted)]">{item.label}</p>
                    <p className={"mt-1 font-display text-3xl " + item.color}>
                      {notificationStatsFresh ? mailStats[item.key] : "—"}
                    </p>
                  </button>
                ))}
              </div>
              <AffiliateNotificationOperations
                decisions={stats}
                mail={mailStats}
                fresh={notificationStatsFresh}
                loading={loading || workingId !== null}
                checkedAt={listCheckedAt}
                onRefresh={() => void load(status, page, search, mailFilter)}
                contactBreakdown={contactBreakdown}
                contactBreakdownRequested={contactBreakdownRequested}
                onCheckContactBreakdown={() => {
                  if (loading || mutationInFlight.current || document.visibilityState === "hidden")
                    return;
                  void load(status, page, search, mailFilter, false, queueOrder, true);
                }}
                missingSelected={mailFilter === "sem_registro"}
                missingWithEmailSelected={mailFilter === "sem_registro_com_email"}
                missingWithoutEmailSelected={mailFilter === "sem_registro_sem_email"}
                onReviewMissingWithEmail={() => {
                  setSearchText("");
                  setNotice("");
                  void load(
                    "todas",
                    0,
                    "",
                    mailFilter === "sem_registro_com_email" ? null : "sem_registro_com_email",
                  );
                }}
                onReviewMissingWithoutEmail={() => {
                  setSearchText("");
                  setNotice("");
                  void load(
                    "todas",
                    0,
                    "",
                    mailFilter === "sem_registro_sem_email" ? null : "sem_registro_sem_email",
                  );
                }}
                onReviewMissing={() => {
                  setSearchText("");
                  setNotice("");
                  void load("todas", 0, "", mailFilter === "sem_registro" ? null : "sem_registro");
                }}
                onReviewAll={() => {
                  setSearchText("");
                  setNotice("");
                  void load("todas", 0, "", null);
                }}
              />
            </section>

            <div
              id="lista-afiliadas"
              className="scroll-mt-6 mt-8 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <h2 className="font-display text-2xl">
                  {STATUS.find((item) => item.key === status)?.label}
                  {status === "todas" &&
                    mailFilter &&
                    " — " +
                      (mailFilter === "sem_registro"
                        ? "Sem registro"
                        : mailFilter === "sem_registro_com_email"
                          ? "Sem registro · com e-mail"
                          : mailFilter === "sem_registro_sem_email"
                            ? "Sem registro · sem e-mail"
                            : MAIL_STATUS.find((item) => item.key === mailFilter)?.label)}
                </h2>
                <p className="mt-1 text-xs text-[var(--vx-muted)]">
                  {loading
                    ? "Consultando inscrições…"
                    : listError
                      ? "Consulta indisponível"
                      : notificationStatsFresh
                        ? total + " inscrição(ões) nesta consulta · " + PER_PAGE + " por página"
                        : "Aguardando consulta"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={loading || workingId !== null}
                  onClick={() => void load(status, page, search, mailFilter)}
                  className="min-h-11 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-sm font-semibold text-[var(--vx-ink)] disabled:opacity-50"
                >
                  Atualizar inscrições
                </button>
                {(search || mailFilter) && (
                  <button
                    type="button"
                    disabled={loading || workingId !== null}
                    onClick={() => {
                      setSearchText("");
                      setNotice("");
                      void load(status, 0, "", null);
                    }}
                    className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--vx-ink)] underline underline-offset-4"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
              {mailFilter?.startsWith("sem_registro") ? (
                <p className="max-w-sm text-xs leading-relaxed text-[var(--vx-muted)]">
                  Fila global paginada, sem busca textual. Para buscar uma candidata pelo nome ou
                  perfil, use todas as decisões analisadas.
                </p>
              ) : (
                <form
                  onSubmit={(event) => void applySearch(event)}
                  className="flex w-full max-w-sm gap-2"
                >
                  <input
                    aria-label="Buscar por nome, Instagram, TikTok ou e-mail"
                    value={searchText}
                    disabled={workingId !== null}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Nome, Instagram, TikTok ou e-mail"
                    maxLength={70}
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-sm outline-none focus:ring-2 focus:ring-[var(--vx-focus)]"
                  />
                  <button
                    aria-label="Buscar"
                    type="submit"
                    disabled={loading || workingId !== null}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--vx-ink)] text-[var(--vx-on-accent)]"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>

            {status === "pendente" && (
              <aside
                aria-label="Organização da fila pendente"
                className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
              >
                <div>
                  <p className="text-sm font-bold text-[var(--vx-ink)]">
                    {visiblePage
                      ? `Inscrições ${visiblePage.first}–${visiblePage.last} de ${total}`
                      : loading
                        ? "Atualizando fila pendente…"
                        : listError
                          ? "Fila pendente indisponível"
                          : notificationStatsFresh && total === 0
                            ? "Nenhuma inscrição pendente neste filtro"
                            : "Aguardando consulta da fila pendente"}
                  </p>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--vx-muted)]">
                    {queueOrder === "oldest"
                      ? "As inscrições mais antigas aparecem primeiro em toda a fila."
                      : search || mailFilter
                        ? "A busca usa a ordem das mais recentes. Limpe os filtros para ordenar toda a fila pelas mais antigas."
                        : "A consulta mostra as mais recentes primeiro. Alterne a ordenação para priorizar as mais antigas."}{" "}
                    O tempo de espera é calculado na última consulta, sem prazo de análise
                    presumido.
                  </p>
                </div>
                {!search && !mailFilter && (
                  <div
                    role="group"
                    aria-label="Ordenação da fila pendente"
                    className="flex flex-wrap gap-2"
                  >
                    {(["recent", "oldest"] as const).map((order) => (
                      <button
                        key={order}
                        type="button"
                        disabled={workingId !== null || loading}
                        aria-pressed={queueOrder === order}
                        onClick={() => {
                          if (queueOrder !== order)
                            void load("pendente", 0, "", null, false, order);
                        }}
                        className="min-h-11 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-xs font-bold text-[var(--vx-ink)] aria-pressed:bg-[var(--vx-ink)] aria-pressed:text-[var(--vx-on-accent)] disabled:opacity-50 focus-visible:outline-2"
                      >
                        {order === "recent" ? "Mais recentes primeiro" : "Mais antigas primeiro"}
                      </button>
                    ))}
                  </div>
                )}
                {visiblePage && (
                  <div className="w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--vx-ink)]">Modo de análise</p>
                        <p className="mt-1 text-xs text-[var(--vx-muted)]">
                          Analise uma candidatura por vez. Nenhuma decisão é tomada automaticamente.
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-pressed={focusActive}
                        disabled={reviewNavigationDisabled}
                        onClick={() => changeReviewView(!focusActive, 0)}
                        className="min-h-11 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-xs font-bold text-[var(--vx-ink)] aria-pressed:bg-[var(--vx-ink)] aria-pressed:text-[var(--vx-on-accent)] disabled:opacity-50 focus-visible:outline-2"
                      >
                        {focusActive ? "Exibir lista completa" : "Analisar uma por vez"}
                      </button>
                    </div>
                    {focusActive && (
                      <div
                        className="mt-3 flex flex-wrap items-center gap-2"
                        role="group"
                        aria-label="Navegação de análise individual"
                      >
                        <span
                          aria-live="polite"
                          className="mr-auto text-xs font-semibold text-[var(--vx-muted)]"
                        >
                          Candidatura {visiblePage.first + activeReviewIndex} de {total}
                        </span>
                        <button
                          type="button"
                          disabled={reviewNavigationDisabled || activeReviewIndex === 0}
                          onClick={() => changeReviewView(true, activeReviewIndex - 1)}
                          className="min-h-11 rounded-lg border border-[var(--vx-rule)] px-3 text-xs font-bold disabled:opacity-40"
                        >
                          Candidatura anterior
                        </button>
                        <button
                          type="button"
                          disabled={
                            reviewNavigationDisabled || activeReviewIndex + 1 >= applications.length
                          }
                          onClick={() => changeReviewView(true, activeReviewIndex + 1)}
                          className="min-h-11 rounded-lg border border-[var(--vx-rule)] px-3 text-xs font-bold disabled:opacity-40"
                        >
                          Próxima candidatura
                        </button>
                      </div>
                    )}
                    {focusActive &&
                      activeReviewIndex + 1 === applications.length &&
                      visiblePage.pages > page + 1 && (
                        <p className="mt-2 text-xs text-[var(--vx-muted)]">
                          Fim desta página. Use a paginação para continuar a análise.
                        </p>
                      )}
                  </div>
                )}
                {visiblePage && visiblePage.pages > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={workingId !== null || page === 0}
                      onClick={() => void load(status, 0, search, mailFilter)}
                      className="min-h-11 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-xs font-bold text-[var(--vx-ink)] disabled:opacity-50"
                    >
                      Voltar à primeira página
                    </button>
                    <button
                      type="button"
                      disabled={workingId !== null || page === visiblePage.pages - 1}
                      onClick={() => void load(status, visiblePage.pages - 1, search, mailFilter)}
                      className="min-h-11 rounded-lg bg-[var(--vx-ink)] px-4 text-xs font-bold text-[var(--vx-on-accent)] disabled:opacity-50"
                    >
                      {queueOrder === "oldest"
                        ? "Ir à página mais recente"
                        : "Ir à página mais antiga"}
                    </button>
                  </div>
                )}
              </aside>
            )}

            {Object.keys(uncertainActions).length > 0 && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 text-sm text-[var(--vx-ink)]"
              >
                <p className="font-bold">
                  Operações com resultado pendente de confirmação:{" "}
                  {Object.keys(uncertainActions).length}
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  A ausência de uma candidatura na lista filtrada não confirma exclusão ou entrega
                  de e-mail. Consulte o resultado com a equipe responsável antes de repetir. O
                  bloqueio local não substitui a confirmação no servidor.
                </p>
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="mt-5 rounded-xl border border-[var(--vx-success-surface)] bg-[var(--vx-success-surface)] p-4 text-sm font-medium text-[var(--vx-success)]"
              >
                {notice}
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-[var(--vx-error-surface)] bg-[var(--vx-error-surface)] p-4 text-sm text-[var(--vx-error)]"
              >
                {error}
              </div>
            )}
            {loading && (
              <p role="status" className="mt-8 text-sm text-[var(--vx-muted)]">
                Carregando inscrições...
              </p>
            )}
            {!loading && listError && (
              <section
                role="alert"
                className="mt-6 rounded-2xl border border-[var(--vx-warning-surface)] bg-[var(--vx-warning-surface)] p-6 text-[var(--vx-warning)]"
              >
                <h3 className="font-display text-xl">Não foi possível consultar as inscrições</h3>
                <p className="mt-2 text-sm">
                  {listError} Nenhum total ou resultado vazio foi confirmado.
                </p>
                <button
                  type="button"
                  onClick={() => void load(status, page, search, mailFilter)}
                  className="mt-4 min-h-11 rounded-full bg-[var(--vx-ink)] px-5 text-sm font-semibold text-[var(--vx-on-accent)]"
                >
                  Tentar consulta novamente
                </button>
              </section>
            )}
            {!loading && !listError && notificationStatsFresh && applications.length === 0 && (
              <div className="mt-6 rounded-2xl border border-dashed border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-16 text-center">
                <p className="font-display text-2xl">Nenhuma inscrição encontrada</p>
                <p className="mt-2 text-sm text-[var(--vx-muted)]">
                  Tente outro status ou ajuste sua busca.
                </p>
              </div>
            )}

            <div className="mt-6 grid gap-5">
              {displayedApplications.map((app) => {
                const instagram = safeProfileLink(app.instagram_url, "instagram");
                const tiktok = safeProfileLink(app.tiktok_url, "tiktok");
                const mail = app.vonix_affiliate_mail_outbox?.[0];
                const uncertainAction = uncertainActions[app.id];
                const waitAge =
                  app.status === "pendente"
                    ? pendingReviewAge(app.created_at, listCheckedAt)
                    : null;
                // No phone is fetched or exposed until explicit confidential
                // detail access by the currently authenticated admin.
                const manualWhatsApp =
                  authorized && !sessionRechecking && privateDetail?.id === app.id
                    ? affiliateWhatsAppContactUrl(privateDetail.answers.phone)
                    : null;
                return (
                  <article
                    key={app.id}
                    className="overflow-hidden rounded-[1.75rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--vx-rule)] px-6 py-6">
                      <div>
                        <h3 className="font-display text-2xl">{app.full_name}</h3>
                        <p className="mt-1 text-xs text-[var(--vx-muted)]">
                          Inscrita em {new Date(app.created_at).toLocaleString("pt-BR")}
                        </p>
                        {waitAge && (
                          <p className="mt-2 text-xs font-semibold text-[var(--vx-ink)]">
                            {waitAge}
                          </p>
                        )}
                      </div>
                      <span
                        className={
                          "rounded-full px-4 py-2 text-xs font-bold normal-case tracking-wide " +
                          statusStyle[app.status]
                        }
                      >
                        {app.status}
                      </span>
                    </div>
                    {uncertainAction && (
                      <p
                        role="status"
                        className="border-b border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-4 text-xs leading-relaxed text-[var(--vx-ink)]"
                      >
                        Resultado da{" "}
                        {uncertainAction === "decision"
                          ? "decisão"
                          : uncertainAction === "erase"
                            ? "exclusão"
                            : "solicitação de convite"}{" "}
                        não confirmado. As ações desta candidatura permanecem bloqueadas nesta
                        sessão. Confira o resultado com a equipe responsável antes de repetir;
                        outras candidaturas continuam disponíveis.
                      </p>
                    )}
                    <div className="grid gap-6 px-6 py-6 md:grid-cols-[1fr_1.1fr]">
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-5 text-sm">
                        {app.age !== null && (
                          <div>
                            <dt className="text-xs text-[var(--vx-muted)]">Idade</dt>
                            <dd className="mt-1 font-semibold">{app.age} anos</dd>
                          </div>
                        )}
                        {app.hair_type && (
                          <div>
                            <dt className="text-xs text-[var(--vx-muted)]">Tipo de cabelo</dt>
                            <dd className="mt-1 font-semibold">{app.hair_type}</dd>
                          </div>
                        )}
                        <div className="col-span-2">
                          <dt className="text-xs text-[var(--vx-muted)]">Localização</dt>
                          <dd className="mt-1 font-semibold">
                            {app.city} / {app.state}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-xs text-[var(--vx-muted)]">E-mail</dt>
                          <dd className="mt-1 break-all font-semibold">
                            {app.email ||
                              (app.questionnaireSummary?.kind === "simple"
                                ? "Não informado no cadastro simplificado"
                                : "Não informado nesta candidatura")}
                          </dd>
                          {app.status === "aprovada" && (
                            <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                              Telefone e endereço ficam em “Ver contatos e respostas” abaixo,
                              acessíveis somente à equipe administrativa autenticada.
                            </p>
                          )}
                        </div>
                        <div className="col-span-2 flex flex-wrap gap-2">
                          {instagram && (
                            <a
                              target="_blank"
                              rel="noopener noreferrer"
                              href={instagram}
                              className="inline-flex items-center gap-2 rounded-full border border-[var(--vx-rule)] px-4 py-2 text-xs font-semibold text-[var(--vx-ink)] hover:bg-[var(--vx-surface)]"
                            >
                              Instagram <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {tiktok && (
                            <a
                              target="_blank"
                              rel="noopener noreferrer"
                              href={tiktok}
                              className="inline-flex items-center gap-2 rounded-full border border-[var(--vx-rule)] px-4 py-2 text-xs font-semibold text-[var(--vx-ink)] hover:bg-[var(--vx-surface)]"
                            >
                              TikTok <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </dl>
                      {app.motivation && (
                        <div className="rounded-2xl bg-[var(--vx-surface)] p-5">
                          <h4 className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                            Motivação
                          </h4>
                          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--vx-ink)]">
                            {app.motivation}
                          </p>
                        </div>
                      )}
                    </div>
                    {app.questionnaireSummary && (
                      <section
                        aria-label="Respostas do questionário"
                        className="border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-6"
                      >
                        <h4 className="font-display text-2xl text-[var(--vx-ink)]">
                          Perfil da candidatura
                        </h4>
                        <p className="mt-1 text-xs text-[var(--vx-muted)]">
                          Resumo para triagem. Documentos pessoais e endereço completo permanecem
                          criptografados e não são exibidos aqui.
                        </p>
                        <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                          {(app.questionnaireSummary.kind === "simple"
                            ? ([
                                [
                                  "Seguidores no Instagram",
                                  app.questionnaireSummary.instagramFollowers || "0",
                                ],
                                ["Seguidores no TikTok", app.questionnaireSummary.tiktokFollowers],
                              ] as const)
                            : ([
                                [
                                  "Nicho de conteúdo",
                                  app.questionnaireSummary.otherNiche ||
                                    app.questionnaireSummary.niche,
                                ],
                                [
                                  "Seguidores no Instagram",
                                  app.questionnaireSummary.instagramFollowers || "Não informado",
                                ],
                                ["Seguidores no TikTok", app.questionnaireSummary.tiktokFollowers],
                                [
                                  "Inscrição municipal",
                                  app.questionnaireSummary.municipalRegistration === "sim"
                                    ? "Sim"
                                    : "Não",
                                ],
                                ["Dependentes", app.questionnaireSummary.dependents],
                                ["Linha preferida", app.questionnaireSummary.preferredLine],
                                [
                                  "Nome sugerido para cupom",
                                  app.questionnaireSummary.couponSuggestion,
                                ],
                              ] as const)
                          ).map(([label, answer]) => (
                            <div key={label}>
                              <dt className="text-xs font-semibold text-[var(--vx-muted)]">
                                {label}
                              </dt>
                              <dd className="mt-1 break-words font-semibold text-[var(--vx-ink)]">
                                {answer}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    )}
                    <section
                      aria-label={"Consulta protegida de " + app.full_name}
                      className="border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="text-sm font-bold text-[var(--vx-ink)]">
                            {app.status === "aprovada"
                              ? "Dados e contatos da afiliada aprovada"
                              : "Questionário completo"}
                          </h4>
                          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--vx-muted)]">
                            {app.questionnaireSummary?.kind === "simple"
                              ? "Contato e endereço são carregados apenas sob demanda. O cadastro simplificado não coleta CPF ou CNPJ."
                              : "Dados do questionário histórico, incluindo documentos quando informados, são carregados apenas sob demanda."}{" "}
                            Acesso exige sessão administrativa autenticada. Não compartilhe estes
                            dados.
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-expanded={privateDetail?.id === app.id}
                          disabled={privateDetailLoading !== null || loading || workingId !== null}
                          onClick={() => void inspectPrivateAnswers(app)}
                          className="min-h-11 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 text-sm font-semibold text-[var(--vx-ink)] hover:bg-[var(--vx-paper)] disabled:opacity-50"
                        >
                          {privateDetailLoading === app.id
                            ? "Carregando respostas..."
                            : privateDetail?.id === app.id
                              ? "Ocultar respostas"
                              : app.status === "aprovada"
                                ? "Ver contatos e respostas"
                                : "Ver todas as respostas"}
                        </button>
                      </div>
                      {privateDetailError?.id === app.id && (
                        <p role="alert" className="mt-4 text-sm text-[var(--vx-error)]">
                          {privateDetailError.message}
                        </p>
                      )}
                      {privateDetail?.id === app.id && (
                        <div
                          className="mt-5 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5"
                          aria-label={"Respostas confidenciais de " + app.full_name}
                        >
                          <p className="mb-4 text-xs font-bold normal-case tracking-wide text-[var(--vx-muted)]">
                            Informações confidenciais · Inscrição enviada em{" "}
                            {new Date(privateDetail.acceptedAt).toLocaleString("pt-BR")}
                          </p>
                          <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                            {(privateDetail.kind === "simple"
                              ? SIMPLE_PRIVATE_ANSWER_FIELDS
                              : PRIVATE_ANSWER_FIELDS
                            ).map(({ key, label }) => (
                              <div
                                key={key}
                                className="min-w-0 border-b border-[var(--vx-rule)] pb-3"
                              >
                                <dt className="text-xs font-semibold text-[var(--vx-muted)]">
                                  {label}
                                </dt>
                                <dd className="mt-1 whitespace-pre-wrap break-words font-medium text-[var(--vx-ink)]">
                                  {privateDetail.answers[key] || "Não informado"}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          {manualWhatsApp && (
                            <div className="mt-5 border-t border-[var(--vx-rule)] pt-4">
                              <a
                                href={manualWhatsApp}
                                target="_blank"
                                rel="noopener noreferrer"
                                referrerPolicy="no-referrer"
                                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 text-sm font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-paper)]"
                              >
                                Contatar pelo WhatsApp{" "}
                                <ExternalLink aria-hidden="true" className="h-4 w-4" />
                              </a>
                              <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
                                Abre uma conversa externa com mensagem pronta, sem enviá-la. Revise
                                o destinatário e só envie após confirmar que se trata da candidata.
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                    {app.email && (
                      <section
                        aria-label={"Acesso de acompanhamento de " + app.full_name}
                        className="border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-bold text-[var(--vx-ink)]">
                              Acesso à candidatura
                            </h4>
                            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--vx-muted)]">
                              O acompanhamento continua disponível mesmo após aprovação ou recusa.
                              Se um convite falhou, solicite um novo envio após verificar o e-mail.
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-expanded={pendingAccessInviteId === app.id}
                            disabled={
                              workingId !== null ||
                              loading ||
                              sessionRechecking ||
                              Boolean(uncertainAction)
                            }
                            onClick={() =>
                              setPendingAccessInviteId(
                                pendingAccessInviteId === app.id ? null : app.id,
                              )
                            }
                            className="min-h-11 rounded-full border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)] hover:bg-[var(--vx-surface)] disabled:opacity-50"
                          >
                            {workingId === app.id
                              ? "Processando..."
                              : pendingAccessInviteId === app.id
                                ? "Cancelar reenvio"
                                : "Reenviar acesso"}
                          </button>
                        </div>
                        {pendingAccessInviteId === app.id && (
                          <div
                            role="group"
                            aria-label="Confirmar tentativa de convite da candidata"
                            className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5"
                          >
                            <p className="text-sm font-semibold text-[var(--vx-ink)]">
                              Solicitar novo convite para {app.email}?
                            </p>
                            <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
                              O envio usa exclusivamente o e-mail já armazenado nesta inscrição. A
                              resposta do provedor não comprova a entrega. Se a candidata já possuir
                              conta, ela pode pedir um código diretamente no portal.
                            </p>
                            <div className="mt-4 flex flex-wrap gap-3">
                              <button
                                type="button"
                                disabled={workingId !== null || loading || Boolean(uncertainAction)}
                                onClick={() => void retryApplicantAccess(app)}
                                className="min-h-11 rounded-full bg-[var(--vx-ink)] px-5 text-sm font-bold text-[var(--vx-on-accent)] disabled:opacity-50"
                              >
                                Confirmar tentativa de convite
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingAccessInviteId(null)}
                                className="min-h-11 rounded-full border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)]"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        )}
                      </section>
                    )}
                    {app.status === "pendente" ? (
                      <div className="flex flex-wrap gap-3 border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-5">
                        <button
                          type="button"
                          disabled={workingId !== null || loading || Boolean(uncertainAction)}
                          onClick={() => setPendingDecision({ id: app.id, decision: "aprovada" })}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--vx-accent)] px-6 text-sm font-bold text-[var(--vx-on-accent)] hover:bg-[var(--vx-ink)] disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />{" "}
                          {workingId === app.id ? "Processando..." : "APROVAR"}
                        </button>
                        <button
                          type="button"
                          disabled={workingId !== null || loading || Boolean(uncertainAction)}
                          onClick={() => {
                            setRejectionReason("seguidores_insuficientes");
                            setPendingDecision({ id: app.id, decision: "recusada" });
                          }}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--vx-rule-strong)] px-6 text-sm font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-surface)] disabled:opacity-50"
                        >
                          <XCircle className="h-4 w-4" /> RECUSAR
                        </button>
                        {pendingDecision?.id === app.id && (
                          <div
                            role="group"
                            aria-label="Confirmar decisão da candidatura"
                            className="w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5"
                          >
                            <p className="text-sm font-semibold text-[var(--vx-ink)]">
                              {pendingDecision.decision === "aprovada"
                                ? "Confirmar aprovação"
                                : "Confirmar recusa"}{" "}
                              de {app.full_name}?
                            </p>
                            <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
                              Esta decisão é definitiva no painel e poderá gerar uma notificação por
                              e-mail. Confira a candidatura antes de confirmar.
                            </p>
                            {pendingDecision.decision === "recusada" && (
                              <div className="mt-4">
                                <label
                                  htmlFor={"rejection-reason-" + app.id}
                                  className="block text-sm font-bold text-[var(--vx-ink)]"
                                >
                                  Motivo da recusa *
                                </label>
                                <select
                                  id={"rejection-reason-" + app.id}
                                  aria-label="Motivo da recusa"
                                  value={rejectionReason}
                                  onChange={(event) =>
                                    setRejectionReason(
                                      event.target.value as AffiliateRejectionReason,
                                    )
                                  }
                                  className="mt-2 min-h-12 w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-sm"
                                >
                                  {affiliateRejectionReasons.map(({ value, label }) => (
                                    <option key={value} value={value}>
                                      {label}
                                    </option>
                                  ))}
                                </select>
                                <p className="mt-2 text-xs text-[var(--vx-muted)]">
                                  A candidata poderá ver este motivo com o código privado e se
                                  inscrever novamente.
                                </p>
                              </div>
                            )}
                            <div className="mt-4 flex flex-wrap gap-3">
                              <button
                                type="button"
                                disabled={workingId !== null || loading || Boolean(uncertainAction)}
                                onClick={() => void decide(app, pendingDecision.decision)}
                                className="min-h-11 rounded-full bg-[var(--vx-ink)] px-5 text-sm font-bold text-[var(--vx-on-accent)] disabled:opacity-50"
                              >
                                {pendingDecision.decision === "aprovada"
                                  ? "Confirmar aprovação"
                                  : "Confirmar recusa"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDecision(null)}
                                className="min-h-11 rounded-full border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)]"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-4 text-sm">
                        {app.status === "recusada" && (
                          <p className="mb-3 font-semibold text-[var(--vx-ink)]">
                            Motivo: {affiliateRejectionLabel(app.rejection_reason)}
                            <span className="mt-1 block text-xs font-normal text-[var(--vx-muted)]">
                              Nova candidatura permitida após a recusa. Não compartilhe dados da
                              candidata publicamente.
                            </span>
                          </p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--vx-ink)]">
                            {app.reviewed_at
                              ? "Analisada em " + new Date(app.reviewed_at).toLocaleString("pt-BR")
                              : "Inscrição analisada"}
                          </span>
                          <span
                            className={
                              "rounded-lg px-3 py-2 text-xs font-semibold " +
                              (mail?.status === "enviado"
                                ? "bg-[var(--vx-success-surface)] text-[var(--vx-success)]"
                                : "bg-[var(--vx-warning-surface)] text-[var(--vx-warning)]")
                            }
                          >
                            {mail ? mailLabels[mail.status] : "Sem registro de e-mail"}
                          </span>
                        </div>
                        <AffiliateDecisionMailGuidance
                          status={mail?.status}
                          hasEmail={Boolean(app.email)}
                        />
                      </div>
                    )}
                    <div className="border-t border-[var(--vx-rule)] px-6 py-4">
                      <button
                        type="button"
                        disabled={workingId !== null || loading || Boolean(uncertainAction)}
                        onClick={() => {
                          setErasureId(erasureId === app.id ? null : app.id);
                          setErasureEmail("");
                          setErasureReason("solicitacao_titular");
                        }}
                        aria-expanded={erasureId === app.id}
                        className="text-xs font-semibold text-[var(--vx-muted)] underline disabled:opacity-50"
                      >
                        {erasureId === app.id
                          ? "Cancelar solicitação de exclusão"
                          : "Exclusão de dados (LGPD)"}
                      </button>
                      {erasureId === app.id && (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void eraseCandidate(app);
                          }}
                          className="mt-4 rounded-xl border border-[var(--vx-error-surface)] bg-[var(--vx-error-surface)] p-5"
                        >
                          <h4 className="font-semibold text-[var(--vx-error)]">
                            Exclusão irreversível da candidatura
                          </h4>
                          <p className="mt-2 text-xs leading-relaxed text-[var(--vx-error)]">
                            Só execute após verificar a identidade da solicitante ou aprovar
                            formalmente a política de retenção. O banco apagará o questionário,
                            contatos e mensagens ainda não enviadas. E-mails já entregues a
                            provedores externos não podem ser apagados por este botão. Envios em
                            processamento bloqueiam a exclusão.
                          </p>
                          <label
                            htmlFor={"erase-reason-" + app.id}
                            className="mt-4 block text-xs font-semibold"
                          >
                            Motivo documentado
                          </label>
                          <select
                            id={"erase-reason-" + app.id}
                            value={erasureReason}
                            onChange={(event) =>
                              setErasureReason(event.target.value as typeof erasureReason)
                            }
                            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--vx-error-surface)] bg-[var(--vx-surface)] px-3 text-sm"
                          >
                            <option value="solicitacao_titular">
                              Solicitação da titular verificada
                            </option>
                            <option value="retencao">
                              Retenção expirada após aprovação da política
                            </option>
                            <option value="correcao">Correção de cadastro</option>
                          </select>
                          <label
                            htmlFor={"erase-email-" + app.id}
                            className="mt-4 block text-xs font-semibold"
                          >
                            Confirme digitando{" "}
                            {app.email ? "o e-mail da candidata" : "o nome completo da candidata"}:{" "}
                            {app.email ?? app.full_name}
                          </label>
                          <input
                            id={"erase-email-" + app.id}
                            type={app.email ? "email" : "text"}
                            autoComplete="off"
                            value={erasureEmail}
                            onChange={(event) => setErasureEmail(event.target.value)}
                            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--vx-error-surface)] bg-[var(--vx-surface)] px-3 text-sm"
                          />
                          <button
                            type="submit"
                            disabled={
                              workingId !== null ||
                              Boolean(uncertainAction) ||
                              erasureEmail.trim().toLowerCase() !==
                                (app.email ?? app.full_name).toLowerCase()
                            }
                            className="mt-4 min-h-11 rounded-full bg-[var(--vx-error)] px-6 text-sm font-bold text-[var(--vx-on-accent)] disabled:opacity-40"
                          >
                            Confirmar exclusão definitiva
                          </button>
                        </form>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            {total > PER_PAGE && (
              <div className="mt-7 flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={loading || workingId !== null || page === 0}
                  onClick={() => void load(status, page - 1, search)}
                  className="rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-3 text-sm font-semibold disabled:opacity-40"
                >
                  Anterior
                </button>
                <span className="text-sm text-[var(--vx-muted)]">
                  Página {page + 1} de {Math.ceil(total / PER_PAGE)}
                </span>
                <button
                  type="button"
                  disabled={loading || workingId !== null || (page + 1) * PER_PAGE >= total}
                  onClick={() => void load(status, page + 1, search)}
                  className="rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-3 text-sm font-semibold disabled:opacity-40"
                >
                  Próxima
                </button>
              </div>
            )}
            <div id="ferramentas-afiliadas" className="mt-12 scroll-mt-6">
              <h2 className="mb-4 font-display text-2xl text-[var(--vx-ink)]">
                Ferramentas de gestão
              </h2>
              <fieldset disabled={workingId !== null} className="min-w-0 border-0 p-0">
                <legend className="sr-only">Cadastro e acessos da equipe</legend>
                <AffiliateOwnerActivationPanel />
                <AffiliateManualRegistration onCreated={() => void load("pendente", 0, "", null)} />
              </fieldset>
              <section
                id="preparacao-afiliadas"
                aria-label="Preparação do programa"
                className="scroll-mt-6 mb-6 rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl">Preparação para abertura</h2>
                    <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--vx-muted)]">
                      Diagnóstico privado de configuração. A presença de uma chave não confirma que
                      o envio de e-mails, a migração ou os requisitos jurídicos estejam homologados.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void inspectReadiness()}
                    disabled={readinessBusy || loading}
                    className="min-h-11 rounded-full border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)] disabled:opacity-50"
                  >
                    {readinessBusy ? "Verificando preparação..." : "Verificar preparação"}
                  </button>
                </div>
                {readiness && (
                  <div className="mt-5">
                    <p role="status" className="text-sm font-semibold text-[var(--vx-ink)]">
                      {readiness.recruitmentOpen
                        ? "A configuração autoriza abertura; confira a homologação operacional."
                        : "As inscrições permanecem bloqueadas."}
                    </p>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {readiness.checks.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--vx-rule)] p-3 text-sm"
                        >
                          <span>{item.label}</span>
                          <span
                            className={
                              item.ok
                                ? "font-semibold text-[var(--vx-success)]"
                                : "font-semibold text-[var(--vx-warning)]"
                            }
                          >
                            {item.id === "launch"
                              ? item.ok
                                ? "Habilitada"
                                : "Fechada"
                              : item.ok
                                ? "Configurado"
                                : "Pendente"}
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--vx-rule)] p-3 text-sm">
                        <span>Consulta de banco</span>
                        <span
                          className={
                            readiness.databaseResponding
                              ? "font-semibold text-[var(--vx-success)]"
                              : "font-semibold text-[var(--vx-warning)]"
                          }
                        >
                          {readiness.databaseResponding ? "Respondeu" : "Não confirmada"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--vx-rule)] p-3 text-sm">
                        <span>RPC de governança</span>
                        <span
                          className={
                            readiness.governanceResponding
                              ? "font-semibold text-[var(--vx-success)]"
                              : "font-semibold text-[var(--vx-warning)]"
                          }
                        >
                          {readiness.governanceResponding ? "Respondeu" : "Não confirmada"}
                        </span>
                      </div>
                    </div>
                    <AffiliateReadinessActions readiness={readiness} />
                    <p className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-xs leading-relaxed text-[var(--vx-muted)]">
                      Este diagnóstico não envia mensagens nem confirma o agendamento do worker, a
                      entrega na caixa de entrada ou a homologação de uma conta pessoal. Confira
                      esses itens em ambiente de teste autorizado.
                    </p>
                  </div>
                )}
              </section>
              <section
                id="retencao-afiliadas"
                aria-labelledby="affiliate-retention-title"
                className="scroll-mt-6 mb-6 rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 sm:p-6"
              >
                <div className="flex items-start gap-3">
                  <ShieldCheck
                    className="mt-1 h-5 w-5 shrink-0 text-[var(--vx-muted)]"
                    aria-hidden="true"
                  />
                  <div>
                    <h2 id="affiliate-retention-title" className="font-display text-2xl">
                      Prévia de retenção LGPD
                    </h2>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--vx-muted)]">
                      Consulte apenas quantidades de inscrições antigas para revisão pela equipe.
                      Esta consulta não mostra CPF, endereço ou e-mail e não executa exclusões. Os
                      prazos são exemplos de planejamento, não uma política aprovada.
                    </p>
                  </div>
                </div>
                <form
                  onSubmit={(event) => void inspectRetention(event)}
                  className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
                >
                  <label
                    htmlFor="retention-pending"
                    className="text-sm font-semibold text-[var(--vx-ink)]"
                  >
                    Pendentes há pelo menos (dias)
                    <input
                      id="retention-pending"
                      type="number"
                      min={30}
                      max={3650}
                      step={1}
                      required
                      value={retentionPendingDays}
                      onChange={(event) => {
                        setRetentionPendingDays(Number(event.target.value));
                        invalidateRetentionPreview();
                      }}
                      className="mt-2 min-h-11 w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-base"
                    />
                  </label>
                  <label
                    htmlFor="retention-rejected"
                    className="text-sm font-semibold text-[var(--vx-ink)]"
                  >
                    Recusadas há pelo menos (dias)
                    <input
                      id="retention-rejected"
                      type="number"
                      min={30}
                      max={3650}
                      step={1}
                      required
                      value={retentionRejectedDays}
                      onChange={(event) => {
                        setRetentionRejectedDays(Number(event.target.value));
                        invalidateRetentionPreview();
                      }}
                      className="mt-2 min-h-11 w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-base"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={retentionBusy}
                    className="min-h-11 rounded-full border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)] disabled:opacity-50"
                  >
                    {retentionBusy ? "Consultando..." : "Consultar prévia"}
                  </button>
                </form>
                {retentionError && (
                  <p role="alert" className="mt-3 text-sm text-[var(--vx-error)]">
                    {retentionError}
                  </p>
                )}
                {retentionResult && (
                  <div role="status" className="mt-5 grid gap-3 sm:grid-cols-2">
                    <p className="text-xs font-medium text-[var(--vx-ink)] sm:col-span-2">
                      Critérios desta consulta: pendentes há pelo menos{" "}
                      {retentionResult.pendingDays} dias; recusadas há pelo menos{" "}
                      {retentionResult.rejectedDays} dias.
                    </p>
                    <div className="rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4">
                      <p className="text-xs text-[var(--vx-muted)]">
                        Candidaturas pendentes para revisão
                      </p>
                      <p className="mt-2 font-display text-3xl text-[var(--vx-ink)]">
                        {retentionResult.pendingEligible}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4">
                      <p className="text-xs text-[var(--vx-muted)]">
                        Candidaturas recusadas para revisão
                      </p>
                      <p className="mt-2 font-display text-3xl text-[var(--vx-ink)]">
                        {retentionResult.rejectedEligible}
                      </p>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--vx-muted)] sm:col-span-2">
                      Exclusões executadas por esta consulta: {retentionResult.executedDeletions}.
                      Nenhuma candidatura aprovada é incluída nesta prévia. Qualquer exclusão exige
                      análise jurídica, confirmação do titular e ação individual autorizada.
                    </p>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
