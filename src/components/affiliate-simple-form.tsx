import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { ArrowRight, CheckCircle2, MapPin, Send, ShieldCheck, Instagram } from "lucide-react";
import {
  affiliateReceiptTicketSchema,
  affiliateSimpleBaseSchema,
  affiliateSimpleSchema,
} from "@/lib/affiliate-simple";
import {
  downloadAffiliatePrivateReceipt,
  releasePendingReceipt,
  pendingReceiptSessionKey,
  reservePendingReceipt,
  reserveOneTimeReceipt,
} from "@/lib/affiliate-private-receipt";
import { track } from "@/lib/analytics";
import { trackAffiliateFunnel } from "@/lib/affiliate-funnel";
import { createAffiliateIntakeDeadline } from "@/lib/affiliate-intake-deadline";
import {
  issuePrivateAffiliateReceipt,
  submitSimpleAffiliateApplication,
} from "@/lib/affiliate-functions";
import { WIZARD_BRAZIL_STATES, onlyDigits } from "@/lib/affiliate-wizard";

type Key =
  | "fullName"
  | "email"
  | "phone"
  | "postalCode"
  | "street"
  | "number"
  | "district"
  | "city"
  | "state"
  | "complement"
  | "instagram"
  | "instagramFollowers"
  | "tiktok"
  | "tiktokFollowers";

type ValidationKey = Key | "privacyAccepted";

const validationLabels: Record<ValidationKey, string> = {
  fullName: "Nome completo",
  email: "E-mail",
  phone: "Telefone com DDD",
  postalCode: "CEP",
  street: "Rua / Avenida",
  number: "Número",
  district: "Bairro",
  city: "Cidade",
  state: "Estado (UF)",
  complement: "Complemento",
  instagram: "Instagram",
  instagramFollowers: "Seguidores no Instagram",
  tiktok: "TikTok",
  tiktokFollowers: "Seguidores no TikTok",
  privacyAccepted: "Aceite da Política de Privacidade",
};

// The error summary follows the visible contact, social and address order.
const validationOrder: ValidationKey[] = [
  "fullName",
  "email",
  "phone",
  "instagram",
  "instagramFollowers",
  "tiktok",
  "tiktokFollowers",
  "postalCode",
  "street",
  "number",
  "district",
  "city",
  "state",
  "complement",
  "privacyAccepted",
];

/** Resolve visibility at callback time, not from TypeScript's earlier narrowing.
 * Clipboard and visibility events can complete between awaited operations.
 */
function receiptTabHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

const fields: Record<Key, string> = {
  fullName: "",
  email: "",
  phone: "",
  postalCode: "",
  street: "",
  number: "",
  district: "",
  city: "",
  state: "",
  complement: "",
  instagram: "",
  instagramFollowers: "",
  tiktok: "",
  tiktokFollowers: "",
};

const inputClass =
  "scroll-mt-40 min-h-12 w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-3 text-base text-[var(--vx-ink)] outline-none transition focus:border-[var(--vx-rule-strong)] focus:ring-2 focus:ring-[var(--vx-focus)] disabled:opacity-50";
const heading = "scroll-mt-40 font-display text-2xl text-[var(--vx-ink)]";
const help = "mt-1.5 text-sm text-[var(--vx-muted)]";

function normalizeSocial(value: string, platform: "instagram" | "tiktok") {
  const trimmed = value.trim();
  // Let users paste their public profile URL instead of just the @username.
  if (!/^https:\/\//i.test(trimmed)) return trimmed.replace(/^@/, "");
  try {
    const url = new URL(trimmed);
    const domain = url.hostname.toLowerCase().replace(/^www\./, "");
    if (
      url.protocol !== "https:" ||
      /* Official share-link query parameters are intentionally discarded. */
      /* A validated direct profile path is authoritative even with a fragment. */
      url.username ||
      url.password ||
      url.port ||
      domain !== (platform === "instagram" ? "instagram.com" : "tiktok.com")
    )
      return trimmed;
    const match =
      platform === "instagram"
        ? url.pathname.match(/^\/([A-Za-z0-9._]{1,30})\/?$/)
        : url.pathname.match(/^\/@([A-Za-z0-9._]{2,30})\/?$/);
    return match?.[1] ?? trimmed;
  } catch {
    return trimmed;
  }
}

function Field({
  id,
  label,
  value,
  onChange,
  error,
  placeholder,
  required = true,
  maxLength,
  inputMode,
  autoComplete,
  onBlur,
  type = "text",
  disabled = false,
}: {
  id: Key;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  inputMode?: "numeric" | "tel" | "text";
  autoComplete?: string;
  onBlur?: () => void;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <label htmlFor={"simple-" + id} className="mb-2 block text-sm font-semibold text-[var(--vx-ink)]">
        {label}
        {required ? (
          <span aria-label="obrigatório" className="ml-1 text-[var(--vx-muted)]">
            *
          </span>
        ) : null}
      </label>
      <input
        id={"simple-" + id}
        name={id}
        type={type}
        value={value}
        disabled={disabled}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "simple-error-" + id : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass + (error ? " border-[var(--vx-error-rule)]" : "")}
      />
      {error ? (
        <p
          role="alert"
          id={"simple-error-" + id}
          className="mt-1 text-xs font-semibold text-[var(--vx-error)]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AffiliateSimpleForm({
  preview: simulation = false,
  paused = false,
  onDraftChange,
}: {
  preview?: boolean;
  paused?: boolean;
  onDraftChange?: (hasDraft: boolean) => void;
}) {
  // A live draft paused by readiness is not a fictional preview. Preserve
  // its recovery controls while preventing new submission or analytics.
  const preview = simulation && !paused;
  const [values, setValues] = useState(fields);
  const [errors, setErrors] = useState<Partial<Record<ValidationKey, string>>>({});
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  const validationSummaryRef = useRef<HTMLDivElement | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [trap, setTrap] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [trackingCode, setTrackingCode] = useState("");
  const [trackingCopied, setTrackingCopied] = useState(false);
  // Async clipboard callbacks must never publish a result from a previous
  // receipt or a background tab. A synchronous guard prevents double-copy.
  const receiptCopyEpoch = useRef(0);
  const leavingWithVerifiedHandoff = useRef(false);
  const receiptCopying = useRef(false);
  const [receiptCopyBusy, setReceiptCopyBusy] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [codeRevealed, setCodeRevealed] = useState(false);
  const [trackingNavigationError, setTrackingNavigationError] = useState("");
  const attemptCode = useRef("");
  const attemptProof = useRef("");
  // A retry can reuse the private receipt only with exactly the same data.
  // Do not persist the applicant's sensitive form contents across sessions.
  const submittedPayload = useRef<string | null>(null);
  const [recoveredAttempt, setRecoveredAttempt] = useState(false);
  const [unconfirmedCode, setUnconfirmedCode] = useState("");
  const [unconfirmedCopied, setUnconfirmedCopied] = useState(false);
  const [unconfirmedHandoffError, setUnconfirmedHandoffError] = useState("");
  const [downloadFeedback, setDownloadFeedback] = useState("");
  const [discardRequested, setDiscardRequested] = useState(false);
  const [receiptSaved, setReceiptSaved] = useState(false);
  const [recoveryClosed, setRecoveryClosed] = useState(false);
  const [receiptCloseFeedback, setReceiptCloseFeedback] = useState("");

  useEffect(() => {
    // A non-submitting preview must not read or modify a live private receipt.
    // Do not reinterpret this page's own retry as a recovered visit.
    if (preview || attemptCode.current) return;
    try {
      const pending = window.sessionStorage.getItem(pendingReceiptSessionKey) ?? "";
      if (/^[A-Za-z0-9_-]{32}$/.test(pending)) {
        attemptCode.current = pending;
        setUnconfirmedCode(pending);
        setRecoveredAttempt(true);
      } else {
        window.sessionStorage.removeItem(pendingReceiptSessionKey);
      }
    } catch {
      // The form still works when browser storage is denied; the user must
      // keep this page open to copy the pending code after a network failure.
    }
  }, [preview]);

  // The receipt is a bearer token. Mask it again if a shared device changes tabs.
  useEffect(() => {
    const concealReceipt = () => {
      receiptCopyEpoch.current++;
      focusAfterSubmission.current = false;
      // The clipboard write itself cannot be cancelled on concealment.
      setCodeRevealed(false);
      setTrackingCopied(false);
      setUnconfirmedCopied(false);
      setDiscardRequested(false);
      setReceiptSaved(false);
      setDownloadFeedback("");
    };
    const onVisibilityChange = () => {
      if (receiptTabHidden()) concealReceipt();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) concealReceipt();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", concealReceipt);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", concealReceipt);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  function downloadCode(code: string, confirmed: boolean) {
    if (receiptTabHidden()) return;
    const initiated = downloadAffiliatePrivateReceipt(code, confirmed);
    setDownloadFeedback(
      initiated
        ? "Download solicitado. Confira seus arquivos e guarde o código em local privado."
        : "Este navegador não permitiu baixar o arquivo. Selecione e copie o código manualmente.",
    );
    if (!initiated)
      document
        .getElementById(confirmed ? "affiliate-confirmed-code" : "affiliate-unconfirmed-code")
        ?.focus();
  }

  async function copyUnconfirmedCode() {
    if (
      !/^[A-Za-z0-9_-]{32}$/.test(unconfirmedCode) ||
      receiptCopying.current ||
      receiptTabHidden()
    )
      return;
    const epoch = ++receiptCopyEpoch.current;
    receiptCopying.current = true;
    setReceiptCopyBusy(true);
    setUnconfirmedCopied(false);
    try {
      await navigator.clipboard.writeText(unconfirmedCode);
      if (epoch !== receiptCopyEpoch.current || receiptTabHidden()) return;
      setUnconfirmedCopied(true);
    } catch {
      if (epoch !== receiptCopyEpoch.current || receiptTabHidden()) return;
      setUnconfirmedCopied(false);
      const field = document.getElementById(
        "affiliate-unconfirmed-code",
      ) as HTMLInputElement | null;
      setDownloadFeedback(
        "Não foi possível copiar automaticamente. Mostre o código e selecione-o manualmente ou baixe o arquivo privado.",
      );
      if (field?.type === "text") {
        field.focus();
        field.select();
      }
    } finally {
      receiptCopying.current = false;
      setReceiptCopyBusy(false);
    }
  }

  function discardUnconfirmedCode(confirmed = false) {
    if (!confirmed && (submitting.current || receiptTabHidden())) return;
    const previous = attemptCode.current;
    if (!confirmed && releasePendingReceipt(previous) === "unavailable") {
      setUnconfirmedHandoffError(
        "Não foi possível apagar a tentativa salva nesta aba. Guarde o código e tente novamente.",
      );
      return;
    }
    receiptCopyEpoch.current++;
    setUnconfirmedHandoffError("");
    setDownloadFeedback("");
    attemptCode.current = "";
    attemptProof.current = "";
    submittedPayload.current = null;
    setRecoveredAttempt(false);
    setUnconfirmedCode("");
    setUnconfirmedCopied(false);
    setCodeRevealed(false);
    setDiscardRequested(false);
    // Keep a confirmed code recoverable in this tab until explicitly saved.
    // After reload it is treated as a code to consult, never as proof of success.
  }

  function handoffUnconfirmedCode(event: MouseEvent<HTMLAnchorElement>) {
    if (submitting.current || receiptTabHidden() || !/^[A-Za-z0-9_-]{32}$/.test(unconfirmedCode)) {
      event.preventDefault();
      return;
    }
    // Opening the public portal in another tab is not a one-time handoff in
    // this tab. Preserve native navigation without writing a stale transfer.
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    try {
      // The browser may throw OR silently ignore storage writes. Do not
      // navigate away with the only copy of this unconfirmed private token.
      if (!reserveOneTimeReceipt(unconfirmedCode)) throw new Error("Private handoff unavailable.");
      setUnconfirmedHandoffError("");
    } catch {
      event.preventDefault();
      setUnconfirmedHandoffError(
        "Copie e guarde o código da tentativa antes de abrir o acompanhamento. Este navegador não permitiu transferi-lo automaticamente.",
      );
      document.getElementById("affiliate-unconfirmed-code")?.focus();
    }
  }

  async function copyTrackingCode() {
    if (!trackingCode || receiptCopying.current || receiptTabHidden()) return;
    const epoch = ++receiptCopyEpoch.current;
    receiptCopying.current = true;
    setReceiptCopyBusy(true);
    setTrackingCopied(false);
    try {
      await navigator.clipboard.writeText(trackingCode);
      if (epoch !== receiptCopyEpoch.current || receiptTabHidden()) return;
      setTrackingCopied(true);
    } catch {
      if (epoch !== receiptCopyEpoch.current || receiptTabHidden()) return;
      setTrackingCopied(false);
      setDownloadFeedback(
        "Não foi possível copiar automaticamente. Mostre o código e selecione-o manualmente ou baixe o arquivo privado.",
      );
      document.getElementById("affiliate-confirmed-code")?.focus();
    } finally {
      receiptCopying.current = false;
      setReceiptCopyBusy(false);
    }
  }

  function finishReceiptRecovery() {
    if (!receiptSaved || receiptTabHidden() || !trackingCode || recoveryClosed) return;
    if (releasePendingReceipt(trackingCode) === "unavailable") {
      setReceiptCloseFeedback(
        "Não foi possível remover a cópia desta aba. Guarde o código e encerre a sessão quando terminar.",
      );
      return;
    }
    setRecoveryClosed(true);
    setCodeRevealed(false);
    setReceiptCloseFeedback(
      "Recuperação nesta aba encerrada. Sua candidatura continua registrada.",
    );
  }

  function openTrackingWithCode() {
    if (receiptTabHidden() || !/^[A-Za-z0-9_-]{32}$/.test(trackingCode)) return;
    try {
      if (!reserveOneTimeReceipt(trackingCode)) throw new Error("One-time handoff is unavailable.");
    } catch {
      // A confirmed receipt exists only in this UI if the browser denies storage.
      // Never navigate away while losing the only accessible private code.
      setTrackingNavigationError(
        "Este navegador bloqueou a transferência automática. Copie e guarde o código antes de abrir o acompanhamento pelo link abaixo.",
      );
      document.getElementById("affiliate-confirmed-code")?.focus();
      return;
    }
    setTrackingNavigationError("");
    leavingWithVerifiedHandoff.current = true;
    try {
      window.location.assign("/consultar-candidatura");
    } catch {
      leavingWithVerifiedHandoff.current = false;
      setTrackingNavigationError(
        "Não foi possível abrir o acompanhamento. Seu código permanece nesta tela.",
      );
    }
  }
  const [message, setMessage] = useState("");
  const [zipLoading, setZipLoading] = useState(false);
  const [zipFeedback, setZipFeedback] = useState("");
  const zipRequest = useRef(0);
  const activeZipRequest = useRef<number | null>(null);
  // Track only CEP-provided values. Never clear an applicant's manual edits.
  const zipAutoFilled = useRef<Partial<Record<"street" | "district" | "city" | "state", string>>>(
    {},
  );
  const submitting = useRef(false);
  const formElement = useRef<HTMLFormElement | null>(null);
  const confirmedReceiptHeading = useRef<HTMLHeadingElement>(null);
  const uncertainReceiptRegion = useRef<HTMLElement>(null);
  const focusAfterSubmission = useRef(false);
  const optionalTikTokRef = useRef<HTMLDetailsElement | null>(null);
  const formSeen = useRef(false);
  const formStarted = useRef(false);
  const dirty = Object.values(values).some(Boolean) || accepted || !!trap;
  const invalidKeys = validationOrder.filter((key) => Boolean(errors[key]));

  // Only focus outcomes of an explicit local submit, not a recovered visit or
  // a response received while the applicant is in another part of the page.
  // Commit focus before paint, together with the outcome DOM. A passive effect
  // can leave keyboard users on the old submit button for a rendered frame.
  useLayoutEffect(() => {
    if (sending || !focusAfterSubmission.current) return;
    focusAfterSubmission.current = false;
    if (receiptTabHidden()) return;
    const active = document.activeElement;
    if (active && active !== document.body && !formElement.current?.contains(active)) return;
    if (sent) confirmedReceiptHeading.current?.focus();
    else if (unconfirmedCode) uncertainReceiptRegion.current?.focus();
  }, [sending, sent, unconfirmedCode]);

  // Focus only after a new invalid submit, never while the applicant fixes a field.
  useEffect(() => {
    if (invalidAttempt > 0) validationSummaryRef.current?.focus();
  }, [invalidAttempt]);
  // Counts only whether required groups contain values; this is NOT
  // validation, a submitted application or a conversion event.
  // Applicant values never enter analytics, DOM attributes or persisted state.
  const completionGroups = [
    {
      label: "Contato",
      href: "#simple-contact-heading",
      filled: (["fullName", "email", "phone"] as const).every(
        (key) => values[key].trim().length > 0,
      ),
    },
    {
      label: "Instagram",
      href: "#simple-social-heading",
      filled: (["instagram", "instagramFollowers"] as const).every(
        (key) => values[key].trim().length > 0,
      ),
    },
    {
      label: "Endereço",
      href: "#simple-address-heading",
      filled: (["postalCode", "street", "number", "district", "city", "state"] as const).every(
        (key) => values[key].trim().length > 0,
      ),
    },
    {
      label: "Privacidade",
      href: "#simple-privacyAccepted",
      filled: accepted,
    },
  ];
  const filledGroups = completionGroups.filter(({ filled }) => filled).length;
  const requiredFields: readonly Key[] = [
    "fullName",
    "email",
    "phone",
    "instagram",
    "instagramFollowers",
    "postalCode",
    "street",
    "number",
    "district",
    "city",
    "state",
  ];
  const nextEmptyField = requiredFields.find((key) => !values[key].trim());
  const nextRequired: ValidationKey | undefined =
    nextEmptyField ?? (!accepted ? "privacyAccepted" : undefined);
  function focusRequiredField(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !nextRequired ||
      sending ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const target = document.getElementById("simple-" + nextRequired);
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: "center", behavior: "instant" });
  }

  // Count actual visible form exposure, not an offscreen render.
  // Never emit a stage for the non-submitting preview or a confirmed receipt.
  useEffect(() => {
    if (
      preview ||
      paused ||
      sent ||
      formSeen.current ||
      !formElement.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!active || formSeen.current || document.visibilityState !== "visible") return;
        if (entries.some((entry) => entry.isIntersecting)) {
          formSeen.current = true;
          trackAffiliateFunnel("affiliate_form_visible");
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(formElement.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [preview, paused, sent]);

  // A successful CEP lookup must clear errors for the address fields it actually
  // resolved, but leave unrelated or still-invalid fields for manual correction.
  useEffect(() => {
    const resolved = (["street", "district", "city", "state"] as const).filter(
      (key) =>
        zipAutoFilled.current[key] === values[key] &&
        affiliateSimpleBaseSchema.shape[key].safeParse(values[key]).success,
    );
    if (!resolved.length) return;
    setErrors((previous) => {
      if (!resolved.some((key) => previous[key])) return previous;
      const next = { ...previous };
      for (const key of resolved) delete next[key];
      return next;
    });
  }, [values]);

  // Address data returned by a third-party CEP provider must not silently
  // update a private application draft while the page is backgrounded.
  useEffect(() => {
    const requestVersion = zipRequest;
    const activeRequest = activeZipRequest;
    const invalidate = () => {
      requestVersion.current++;
      activeRequest.current = null;
      setZipLoading(false);
      setZipFeedback("");
    };
    const onVisibility = () => {
      if (receiptTabHidden()) invalidate();
    };
    if (paused) invalidate();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", invalidate);
    return () => {
      requestVersion.current++;
      activeRequest.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", invalidate);
    };
  }, [paused]);

  useEffect(() => {
    onDraftChange?.(dirty && !sent);
  }, [dirty, sent, onDraftChange]);

  useEffect(() => {
    if ((!dirty || sent) && !(sent && trackingCode && !receiptSaved && !recoveryClosed)) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (leavingWithVerifiedHandoff.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    const onPageShow = () => {
      leavingWithVerifiedHandoff.current = false;
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [dirty, sent, trackingCode, receiptSaved, recoveryClosed]);

  function update(key: Key, raw: string) {
    // Do not let the visible values drift away from an in-flight, signed receipt.
    if (submitting.current) return;
    // This event contains no field names or values; a preview never counts as a lead.
    if (!preview && !paused && !formStarted.current && raw.trim().length > 0) {
      formStarted.current = true;
      trackAffiliateFunnel("affiliate_form_started");
    }
    const value =
      key === "postalCode"
        ? onlyDigits(raw)
            .slice(0, 8)
            .replace(/^(\d{5})(\d)/, "$1-$2")
        : key === "instagram" || key === "tiktok"
          ? raw.slice(0, 240)
          : raw;
    if (key === "postalCode") {
      if (onlyDigits(value) !== onlyDigits(values.postalCode)) {
        // Old results can no longer overwrite a changed CEP; allow a new lookup.
        zipRequest.current++;
        activeZipRequest.current = null;
        setZipLoading(false);
        setZipFeedback("");
        const auto = zipAutoFilled.current;
        zipAutoFilled.current = {};
        setValues((prev) => ({
          ...prev,
          postalCode: value,
          street: auto.street && prev.street === auto.street ? "" : prev.street,
          district: auto.district && prev.district === auto.district ? "" : prev.district,
          city: auto.city && prev.city === auto.city ? "" : prev.city,
          state: auto.state && prev.state === auto.state ? "" : prev.state,
        }));
      }
    } else {
      if (key === "street" || key === "district" || key === "city" || key === "state") {
        delete zipAutoFilled.current[key];
      }
      setValues((prev) => ({ ...prev, [key]: value }));
    }
    setErrors((prev) => ({ ...prev, [key]: "" }));
    setMessage("");
  }

  async function lookupPostalCode() {
    const digits = onlyDigits(values.postalCode);
    if (
      digits.length !== 8 ||
      pausedRef.current ||
      zipLoading ||
      activeZipRequest.current !== null ||
      receiptTabHidden() ||
      submitting.current
    )
      return;
    if (preview) {
      setZipFeedback(
        "Na prévia, preencha um endereço fictício manualmente. Nenhum CEP é consultado externamente.",
      );
      return;
    }
    const request = ++zipRequest.current;
    activeZipRequest.current = request;
    setZipLoading(true);
    setZipFeedback("");
    try {
      const res = await fetch("https://viacep.com.br/ws/" + digits + "/json/", {
        signal: AbortSignal.timeout(5000),
        referrerPolicy: "no-referrer",
        credentials: "omit",
      });
      // A CEP response has no authority over a form hidden in another tab.
      if (zipRequest.current !== request || pausedRef.current || receiptTabHidden()) return;
      if (!res.ok) {
        if (zipRequest.current === request)
          setZipFeedback(
            "Não foi possível consultar o CEP. Você pode preencher o endereço manualmente.",
          );
        return;
      }
      const data: unknown = await res.json();
      if (zipRequest.current !== request || pausedRef.current || receiptTabHidden()) return;
      if (typeof data !== "object" || !data || "erro" in data) {
        setZipFeedback("CEP não encontrado. Preencha o endereço manualmente.");
        return;
      }
      const obj = data as Record<string, unknown>;
      const text = (key: string, limit: number) => {
        const v = obj[key];
        return typeof v === "string" && v.trim().length <= limit ? v.trim() : "";
      };
      const uf = text("uf", 2).toUpperCase();
      if (!WIZARD_BRAZIL_STATES.some((state) => state === uf)) {
        setZipFeedback("Não foi possível validar o endereço deste CEP. Preencha manualmente.");
        return;
      }
      setZipFeedback("CEP consultado. Confira os dados e complete o endereço.");
      setValues((prev) => {
        if (
          zipRequest.current !== request ||
          pausedRef.current ||
          receiptTabHidden() ||
          onlyDigits(prev.postalCode) !== digits
        )
          return prev;
        const suggested = {
          street: text("logradouro", 120),
          district: text("bairro", 90),
          city: text("localidade", 90),
          state: uf,
        };
        const next = { ...prev };
        for (const key of ["street", "district", "city", "state"] as const) {
          if (!prev[key] && suggested[key]) {
            next[key] = suggested[key];
            zipAutoFilled.current[key] = suggested[key];
          }
        }
        return next;
      });
    } catch {
      if (zipRequest.current === request && !pausedRef.current && !receiptTabHidden())
        setZipFeedback(
          "Não foi possível consultar o CEP. Você pode preencher o endereço manualmente.",
        );
    } finally {
      if (activeZipRequest.current === request) activeZipRequest.current = null;
      if (zipRequest.current === request) setZipLoading(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending || submitting.current || sent || receiptTabHidden()) return;
    if (paused) {
      setMessage(
        "Seu rascunho está preservado. Aguarde a confirmação de disponibilidade antes de enviar.",
      );
      return;
    }
    if (!preview && recoveredAttempt) {
      setMessage(
        "Esta tentativa foi recuperada de outra visita. Consulte o código anterior e descarte-o antes de iniciar uma nova inscrição.",
      );
      document.getElementById("affiliate-unconfirmed-code")?.focus();
      return;
    }
    const parsed = affiliateSimpleSchema.safeParse({
      ...values,
      instagram: normalizeSocial(values.instagram, "instagram"),
      tiktok: normalizeSocial(values.tiktok, "tiktok"),
      instagramFollowers: /^\d+$/.test(values.instagramFollowers)
        ? Number(values.instagramFollowers)
        : NaN,
      tiktokFollowers:
        values.tiktokFollowers.trim() === ""
          ? null
          : /^\d+$/.test(values.tiktokFollowers)
            ? Number(values.tiktokFollowers)
            : NaN,
      privacyAccepted: accepted,
      website: trap,
    });
    if (!parsed.success) {
      const failures: Partial<Record<ValidationKey, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as ValidationKey;
        if (!(key in validationLabels) || failures[key]) continue;
        const empty = key !== "privacyAccepted" && !values[key].trim();
        failures[key] =
          key === "privacyAccepted"
            ? "Confirme o aceite de privacidade e que você tem 18 anos ou mais."
            : key === "state" && empty
              ? "Selecione seu estado (UF)."
              : empty
                ? "Preencha este campo."
                : key === "email"
                  ? "Informe um e-mail válido para contato."
                  : (key === "instagramFollowers" || key === "tiktokFollowers") &&
                      !/^\d+$/.test(values[key])
                    ? "Use apenas números para informar os seguidores."
                    : /^(Invalid input|Too small|Too big)/i.test(issue.message)
                      ? "Confira o preenchimento deste campo."
                      : issue.message;
      }
      // Zod's final superRefine may not execute when another base field fails
      // with a non-continuable issue (for example, NaN followers). E-mail is
      // required in every new public application, so always surface it.
      if (!values.email.trim() && !failures.email) {
        failures.email = "Informe seu e-mail para contato sobre a candidatura.";
      }
      // Invalid optional fields must be revealed so the applicant can correct them.
      if (failures.tiktok || failures.tiktokFollowers) {
        if (optionalTikTokRef.current) optionalTikTokRef.current.open = true;
      }
      setErrors(failures);
      setMessage("");
      // Only a count of blocked attempts; no field names, values or preview events.
      if (!preview) trackAffiliateFunnel("affiliate_form_invalid");
      setInvalidAttempt((previous) => previous + 1);
      return;
    }
    setErrors({});
    if (preview) {
      setMessage("Esta é apenas uma prévia. Nenhuma candidatura foi enviada.");
      return;
    }
    const payload = JSON.stringify(parsed.data);
    if (attemptCode.current && submittedPayload.current !== payload) {
      setMessage(
        "Os dados foram alterados desde a tentativa anterior. Consulte o código existente e descarte-o antes de iniciar outra inscrição.",
      );
      document.getElementById("affiliate-unconfirmed-code")?.focus();
      return;
    }
    // Ignore any CEP response that arrives after submission starts.
    zipRequest.current++;
    activeZipRequest.current = null;
    setZipLoading(false);
    submitting.current = true;
    focusAfterSubmission.current = true;
    setCodeRevealed(false);
    setSending(true);
    setMessage("");
    const deadline = createAffiliateIntakeDeadline();
    try {
      // Reuse this 192-bit code on a retry. Without it a lost response might
      // create an unreachable application and a second submission conflict.
      if (!attemptCode.current) {
        const issueEpoch = receiptCopyEpoch.current;
        const issued = await deadline.wait("issue", () =>
          issuePrivateAffiliateReceipt({ data: { scope: "public" } }),
        );
        if (
          issueEpoch !== receiptCopyEpoch.current ||
          receiptTabHidden() ||
          !formElement.current ||
          pausedRef.current
        )
          return;
        const ticket =
          issued.ok &&
          affiliateReceiptTicketSchema.safeParse({
            trackingCode: issued.trackingCode,
            trackingProof: issued.trackingProof,
          });
        if (!ticket || !ticket.success) {
          setMessage(
            "Não foi possível preparar um código privado. Nenhuma inscrição foi enviada. Tente novamente.",
          );
          return;
        }
        const freshCode = ticket.data.trackingCode;
        const reservation = reservePendingReceipt(freshCode);
        if (reservation.status === "conflict") {
          attemptCode.current = reservation.code;
          setUnconfirmedCode(reservation.code);
          setRecoveredAttempt(true);
          setMessage(
            "Encontramos outra tentativa nesta aba. Consulte ou guarde o código anterior antes de iniciar uma nova inscrição.",
          );
          return;
        }
        attemptCode.current = freshCode;
        attemptProof.current = ticket.data.trackingProof;
        submittedPayload.current = payload;
        // If storage is unavailable, the code stays in memory for recovery.
      }
      const result = await deadline.wait("submit", () =>
        submitSimpleAffiliateApplication({
          data: {
            ...parsed.data,
            trackingCode: attemptCode.current,
            trackingProof: attemptProof.current || undefined,
          },
        }),
      );
      if (result.ok) {
        // A honeypot can acknowledge without saving a real application.
        // Never confirm success or fire a Meta Lead without a private receipt.
        const receipt =
          "trackingCode" in result &&
          typeof result.trackingCode === "string" &&
          /^[A-Za-z0-9_-]{32}$/.test(result.trackingCode)
            ? result.trackingCode
            : "";
        if (!receipt || receipt !== attemptCode.current) {
          setUnconfirmedCode(attemptCode.current);
          setMessage(
            "Não foi possível confirmar o recebimento. Guarde o código de tentativa e consulte o portal antes de tentar novamente.",
          );
          return;
        }
        discardUnconfirmedCode(true);
        trackAffiliateFunnel("affiliate_application_confirmed");
        track("sign_up", { method: "affiliate_application" });
        setTrackingCode(receipt);
        setSent(true);
        setValues({ ...fields });
        setAccepted(false);
      } else {
        setUnconfirmedCode(attemptCode.current);
        setMessage(result.reason);
      }
    } catch {
      if (attemptCode.current) setUnconfirmedCode(attemptCode.current);
      setMessage(
        attemptCode.current
          ? "Não foi possível confirmar o envio. A inscrição pode ter sido salva; guarde o código de tentativa e consulte o portal antes de reenviar."
          : "Não foi possível preparar um código privado. Nenhuma inscrição foi enviada. Tente novamente.",
      );
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  if (sent)
    return (
      <section
        role="status"
        className="rounded-[2rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-8 py-14 text-center shadow-none"
      >
        <CheckCircle2 aria-hidden="true" className="mx-auto h-14 w-14 text-[var(--vx-muted)]" />
        <h3
          ref={confirmedReceiptHeading}
          tabIndex={-1}
          className="mt-5 scroll-mt-40 font-display text-4xl text-[var(--vx-ink)]"
        >
          Inscrição recebida!
        </h3>
        <p className="mx-auto mt-4 max-w-lg text-[var(--vx-ink)]">
          Obrigada pelo interesse na Vonix Hair. Nossa equipe analisará seu Instagram e, se
          informado, seu TikTok e, caso necessário, entrará em contato pelos canais informados.
        </p>
        {trackingCode && (
          <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5">
            <p className="text-sm font-bold text-[var(--vx-ink)]">Guarde seu código de acompanhamento</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
              Este código é privado: com ele você consulta o resultado e o motivo de uma eventual
              recusa. Salve agora, pois este código não é enviado por e-mail nem recuperado pela
              equipe.
            </p>
            <input
              readOnly
              id="affiliate-confirmed-code"
              type={codeRevealed ? "text" : "password"}
              autoComplete="off"
              spellCheck={false}
              aria-label="Código privado de acompanhamento"
              value={trackingCode}
              onFocus={(event) => {
                if (event.currentTarget.type === "text") event.currentTarget.select();
              }}
              className="mt-3 w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-3 text-center font-semibold text-sm tracking-normal text-[var(--vx-ink)]"
            />
            <button
              type="button"
              aria-pressed={codeRevealed}
              onClick={() => setCodeRevealed((value) => !value)}
              className="mt-3 min-h-11 w-full rounded-full border border-[var(--vx-rule)] px-4 text-sm font-bold text-[var(--vx-ink)]"
            >
              {codeRevealed ? "Ocultar código privado" : "Mostrar código privado"}
            </button>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void copyTrackingCode()}
                disabled={receiptCopyBusy}
                aria-busy={receiptCopyBusy}
                className="min-h-12 rounded-full border border-[var(--vx-rule)] px-4 text-sm font-bold text-[var(--vx-ink)]"
              >
                {trackingCopied ? "Código copiado!" : "Copiar código"}
              </button>
              <button
                type="button"
                onClick={() => downloadCode(trackingCode, true)}
                className="min-h-12 rounded-full border border-[var(--vx-rule)] px-4 text-sm font-bold text-[var(--vx-ink)]"
              >
                Baixar código de acompanhamento
              </button>
              <button
                type="button"
                onClick={openTrackingWithCode}
                className="min-h-12 rounded-full bg-[var(--vx-ink)] px-4 text-sm font-bold text-[var(--vx-on-accent)]"
              >
                Acompanhar inscrição agora
              </button>
            </div>
            {downloadFeedback && (
              <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">{downloadFeedback}</p>
            )}
            {trackingNavigationError && (
              <p role="alert" className="mt-4 rounded-xl bg-[var(--vx-warning-surface)] p-4 text-sm text-[var(--vx-warning)]">
                {trackingNavigationError}
              </p>
            )}
            <div className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-left">
              <p className="text-xs leading-relaxed text-[var(--vx-muted)]">
                O código fica disponível para recuperação nesta aba, quando o navegador permite. Ao
                reabrir o formulário, consulte o resultado antes de tentar outra inscrição.
              </p>
              {!recoveryClosed && (
                <>
                  <label className="mt-3 flex items-start gap-2 text-xs font-semibold text-[var(--vx-ink)]">
                    <input
                      type="checkbox"
                      checked={receiptSaved}
                      onChange={(event) => setReceiptSaved(event.target.checked)}
                      className="mt-0.5 size-4 shrink-0 accent-[var(--vx-focus)]"
                    />
                    Já guardei meu código privado em local seguro.
                  </label>
                  <button
                    type="button"
                    disabled={!receiptSaved}
                    onClick={finishReceiptRecovery}
                    className="mt-2 min-h-11 rounded-lg border border-[var(--vx-rule)] px-3 text-xs font-bold text-[var(--vx-ink)] disabled:opacity-50"
                  >
                    Encerrar recuperação nesta aba
                  </button>
                </>
              )}
              {receiptCloseFeedback && (
                <p className="mt-2 text-xs text-[var(--vx-ink)]">{receiptCloseFeedback}</p>
              )}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
              O código também pode ser digitado mais tarde em{" "}
              <a href="/consultar-candidatura" className="font-semibold underline">
                vonixhair.com/consultar-candidatura
              </a>
              . O acompanhamento imediato usa este navegador e não coloca o código no endereço da
              página.
            </p>
          </div>
        )}
        <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--vx-muted)]">
          A candidatura não garante aprovação ou parceria. O código privado não é enviado por
          e-mail: guarde-o em local privado. Se não for selecionada, você poderá se candidatar
          novamente.
        </p>
      </section>
    );

  const field = (
    key: Key,
    label: string,
    options: {
      placeholder?: string;
      maxLength?: number;
      required?: boolean;
      inputMode?: "numeric" | "tel" | "text";
      autoComplete?: string;
      onBlur?: () => void;
    } = {},
  ) => (
    <Field
      id={key}
      type={key === "phone" ? "tel" : key === "email" ? "email" : "text"}
      label={label}
      value={values[key]}
      disabled={sending}
      onChange={(value) => update(key, value)}
      error={errors[key]}
      {...options}
    />
  );

  return (
    <form
      ref={formElement}
      aria-label="Formulário de candidatura Vonix Hair"
      noValidate
      aria-busy={sending}
      onSubmit={(e) => void submit(e)}
      className="overflow-hidden rounded-[2rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none"
    >
      <div className="bg-[var(--vx-surface)] px-6 py-7 sm:px-10">
        <span className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
          Inscrição Vonix Hair
        </span>
        <h3 className="mt-3 font-display text-3xl text-[var(--vx-ink)]">É simples participar.</h3>
        <p className={help}>Preencha seus dados e perfis sociais em um único formulário.</p>
        <div
          data-testid="affiliate-c70-form-progress"
          className="mt-5 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)]/85 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--vx-ink)]">
            <span>Seu preenchimento</span>
            <span aria-live="polite" data-testid="affiliate-c70-progress-count">
              {filledGroups} de {completionGroups.length} itens preparados
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso de preenchimento dos campos obrigatórios"
            aria-valuemin={0}
            aria-valuemax={completionGroups.length}
            aria-valuenow={filledGroups}
            className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--vx-paper)]"
          >
            <div
              className="h-full rounded-full bg-[var(--vx-accent)] transition-colors duration-200 motion-reduce:transition-none"
              style={{ width: (filledGroups / completionGroups.length) * 100 + "%" }}
            />
          </div>
          <ul
            className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
            aria-label="Etapas de preenchimento"
          >
            {completionGroups.map(({ label, href, filled }) => (
              <li key={label} className="min-w-0">
                <a
                  href={href}
                  data-testid="vonix-c79-group-jump"
                  className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-1.5 py-2 text-center text-xs leading-snug text-[var(--vx-ink)] hover:border-[var(--vx-rule-strong)] hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] sm:px-3"
                >
                  <span className="font-semibold">{label}</span>
                  <span className="inline-flex items-center gap-1">
                    {filled ? "Informado" : "Pendente"}
                    <ArrowRight aria-hidden="true" className="size-3 shrink-0" />
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {!sending && nextRequired ? (
            <a
              href={"#simple-" + nextRequired}
              onClick={focusRequiredField}
              data-testid="affiliate-next-required-field"
              className="mt-3 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-[var(--vx-paper)] px-3 py-2 text-xs font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <span>Continuar preenchendo: {validationLabels[nextRequired]}</span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
          ) : !sending ? (
            <p
              data-testid="affiliate-all-required-present"
              className="mt-3 rounded-xl bg-[var(--vx-paper)] px-3 py-2 text-xs font-semibold text-[var(--vx-ink)]"
            >
              Campos obrigatórios informados. Revise os dados antes de{" "}
              {preview ? "concluir a prévia" : "enviar"}.
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
            Toque em uma etapa para ir aos campos. Indica campos informados e aceite, não validação.
            A prévia nunca envia candidaturas.
          </p>
        </div>
      </div>

      {invalidKeys.length > 0 && (
        <div
          ref={validationSummaryRef}
          role="region"
          aria-live="polite"
          tabIndex={-1}
          aria-labelledby="vonix-c81-validation-title"
          data-testid="vonix-c81-validation-summary"
          className="mx-6 mt-5 scroll-mt-40 rounded-xl border-2 border-[var(--vx-rule-strong)] bg-[var(--vx-surface)] px-5 py-5 text-[var(--vx-ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--vx-focus)] sm:mx-10"
        >
          <h4 id="vonix-c81-validation-title" className="text-base font-bold">
            Revise {invalidKeys.length} {invalidKeys.length === 1 ? "campo" : "campos"} antes de
            enviar
          </h4>
          <p className="mt-2 text-sm">
            Use os links para ir diretamente aos campos que precisam de atenção.
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
            {invalidKeys.map((key) => (
              <li key={key}>
                <a
                  href={"#simple-" + key}
                  className="font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
                >
                  {validationLabels[key]}: {errors[key]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-9 px-6 py-8 sm:px-10 sm:py-10">
        <section aria-labelledby="simple-contact-heading" className="space-y-5">
          <div>
            <h4 id="simple-contact-heading" className={heading}>
              Seus dados
            </h4>
            <p className={help}>Como podemos identificar sua candidatura e entrar em contato.</p>
          </div>
          {field("fullName", "Nome completo", {
            placeholder: "Seu nome e sobrenome",
            maxLength: 120,
            autoComplete: "name",
          })}
          {field("email", "E-mail", {
            placeholder: "seu@email.com",
            maxLength: 180,
            autoComplete: "email",
            required: true,
          })}
          <p className="text-xs leading-relaxed text-[var(--vx-muted)]">
            O e-mail é obrigatório para contato sobre sua candidatura. Não enviaremos seu código de
            acompanhamento por e-mail: guarde-o ao concluir a inscrição.
          </p>
          {field("phone", "Telefone com DDD", {
            placeholder: "(31) 99999-9999",
            maxLength: 20,
            autoComplete: "tel",
            inputMode: "tel",
          })}
        </section>

        <section
          aria-labelledby="simple-social-heading"
          className="space-y-5 border-t border-[var(--vx-rule)] pt-8"
        >
          <div className="flex items-center gap-3">
            <Instagram aria-hidden="true" className="h-6 w-6 text-[var(--vx-muted)]" />
            <div>
              <h4 id="simple-social-heading" className={heading}>
                Redes sociais
              </h4>
              <p className={help}>
                Comece pelo Instagram e seus seguidores. O TikTok é opcional e pode ser informado
                abaixo, caso você tenha um perfil.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
            {field("instagram", "Instagram", {
              placeholder: "@seuperfil",
              maxLength: 240,
              autoComplete: "off",
            })}
            {field("instagramFollowers", "Seguidores no Instagram", {
              placeholder: "Ex.: 2500",
              inputMode: "numeric",
              maxLength: 10,
            })}
          </div>
          <details
            ref={optionalTikTokRef}
            data-testid="affiliate-c103-tiktok-optional"
            className="group rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)]"
          >
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]">
              <span>Também tem TikTok? Adicione seu perfil, se quiser.</span>
              <span className="shrink-0 rounded-full border border-[var(--vx-rule)] px-2.5 py-1 text-xs font-semibold">
                Opcional
              </span>
            </summary>
            <div className="border-t border-[var(--vx-rule)] px-4 py-4">
              <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
                {field("tiktok", "TikTok (opcional)", {
                  placeholder: "@seuperfil (se tiver)",
                  maxLength: 240,
                  autoComplete: "off",
                  required: false,
                })}
                {field("tiktokFollowers", "Seguidores no TikTok (opcional)", {
                  placeholder: "Ex.: 900 (se tiver)",
                  required: false,
                  inputMode: "numeric",
                  maxLength: 10,
                })}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
                Estes campos não são obrigatórios e não alteram o progresso da sua inscrição.
              </p>
            </div>
          </details>
        </section>

        <section
          aria-labelledby="simple-address-heading"
          className="space-y-5 border-t border-[var(--vx-rule)] pt-8"
        >
          <div className="flex items-center gap-3">
            <MapPin aria-hidden="true" className="h-6 w-6 text-[var(--vx-muted)]" />
            <div>
              <h4 id="simple-address-heading" className={heading}>
                Endereço completo
              </h4>
              <p className={help}>
                Por último, informe CEP e número do imóvel. Os dados serão usados somente para
                análise e contato relacionados à seleção.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            {field("postalCode", "CEP", {
              placeholder: "00000-000",
              maxLength: 9,
              inputMode: "numeric",
              autoComplete: "postal-code",
            })}
            <button
              type="button"
              onClick={() => void lookupPostalCode()}
              disabled={
                paused || sending || zipLoading || onlyDigits(values.postalCode).length !== 8
              }
              className="min-h-12 rounded-xl border border-[var(--vx-rule)] px-5 text-sm font-semibold text-[var(--vx-ink)] disabled:opacity-50"
            >
              {zipLoading ? "Buscando CEP..." : "Buscar CEP"}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[var(--vx-muted)]">
            {paused
              ? "A consulta externa está pausada enquanto verificamos a disponibilidade. Você pode preencher o endereço manualmente."
              : preview
                ? "Use um endereço fictício nesta prévia. Nenhuma consulta externa é feita."
                : "Buscar CEP é opcional: envia apenas o CEP informado ao serviço ViaCEP para sugerir o endereço. Você pode preencher todos os campos manualmente."}
          </p>
          {zipFeedback && (
            <p
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-3 text-sm text-[var(--vx-ink)]"
            >
              {zipFeedback}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            {field("street", "Rua / Avenida", {
              placeholder: "Nome do logradouro",
              maxLength: 120,
              autoComplete: "address-line1",
            })}
            {field("number", "Número", { placeholder: "123 ou s/n", maxLength: 15 })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("district", "Bairro", { maxLength: 90, autoComplete: "address-level3" })}
            {field("city", "Cidade", { maxLength: 90, autoComplete: "address-level2" })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="simple-state"
                className="mb-2 block text-sm font-semibold text-[var(--vx-ink)]"
              >
                Estado (UF) *
              </label>
              <select
                id="simple-state"
                name="state"
                disabled={sending}
                required
                className={inputClass}
                value={values.state}
                aria-invalid={Boolean(errors.state)}
                aria-describedby={errors.state ? "simple-error-state" : undefined}
                onChange={(e) => update("state", e.target.value)}
              >
                <option value="">Selecione o estado</option>
                {WIZARD_BRAZIL_STATES.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
              {errors.state ? (
                <p id="simple-error-state" role="alert" className="mt-1 text-xs text-[var(--vx-error)]">
                  {errors.state}
                </p>
              ) : null}
            </div>
            {field("complement", "Complemento (opcional)", {
              required: false,
              placeholder: "Apto, bloco, casa...",
              maxLength: 120,
              autoComplete: "address-line2",
            })}
          </div>
        </section>

        <div className="border-t border-[var(--vx-rule)] pt-7">
          {/* Mandatory LGPD consent is a legal acknowledgement, not an extra questionnaire. */}
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-[var(--vx-ink)]">
            <input
              id="simple-privacyAccepted"
              type="checkbox"
              disabled={sending}
              required
              aria-invalid={Boolean(errors.privacyAccepted)}
              aria-describedby={errors.privacyAccepted ? "simple-error-privacyAccepted" : undefined}
              checked={accepted}
              onChange={(e) => {
                setAccepted(e.target.checked);
                setErrors((old) => ({ ...old, privacyAccepted: "" }));
              }}
              className="mt-1 h-4 w-4 scroll-mt-40 accent-[var(--vx-focus)]"
            />
            Autorizo o uso destes dados para análise da candidatura e eventual contato sobre o
            programa de afiliadas, conforme a política de privacidade da Vonix Hair. Declaro ter 18
            anos ou mais.
          </label>
          <p className="mt-2 text-xs text-[var(--vx-muted)]">
            Leia nossa{" "}
            <a
              href={affiliateStorefrontHref("/politica-de-privacidade")}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
            >
              Política de Privacidade
            </a>
            .
          </p>
          {errors.privacyAccepted ? (
            <p
              id="simple-error-privacyAccepted"
              role="alert"
              className="mt-2 text-xs font-semibold text-[var(--vx-error)]"
            >
              {errors.privacyAccepted}
            </p>
          ) : null}
          <div aria-hidden="true" className="absolute -left-[9999px]">
            <label htmlFor="simple-website">Site</label>
            <input
              id="simple-website"
              type="text"
              disabled={sending}
              tabIndex={-1}
              autoComplete="off"
              value={trap}
              onChange={(e) => setTrap(e.target.value)}
            />
          </div>
          {message ? (
            <p role="alert" className="mt-4 rounded-xl bg-[var(--vx-surface)] p-4 text-sm text-[var(--vx-ink)]">
              {message}
            </p>
          ) : null}
          {!preview && unconfirmedCode ? (
            <section
              ref={uncertainReceiptRegion}
              tabIndex={-1}
              aria-label="Tentativa de inscrição não confirmada"
              className="mt-4 rounded-xl border border-[var(--vx-warning-rule)] bg-[var(--vx-warning-surface)] p-4 text-sm text-[var(--vx-ink)]"
            >
              <p className="font-bold">Guarde o código desta tentativa</p>
              <p className="mt-2">
                Ainda não temos confirmação de inscrição. Este código não comprova que ela foi
                salva, mas permite consultar o resultado caso a conexão tenha caído depois do
                registro. Não compartilhe com outras pessoas.
              </p>
              <input
                id="affiliate-unconfirmed-code"
                type={codeRevealed ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                aria-label="Código privado da tentativa não confirmada"
                readOnly
                value={unconfirmedCode}
                onFocus={(event) => {
                  if (event.currentTarget.type === "text") event.currentTarget.select();
                }}
                className="mt-3 w-full rounded-lg border border-[var(--vx-warning-surface)] bg-[var(--vx-surface)] p-3 text-center font-semibold tracking-wide"
              />
              <button
                type="button"
                aria-pressed={codeRevealed}
                onClick={() => setCodeRevealed((value) => !value)}
                className="mt-3 min-h-11 w-full rounded-full border border-[var(--vx-warning-rule)] px-4 text-sm font-bold text-[var(--vx-ink)]"
              >
                {codeRevealed ? "Ocultar código da tentativa" : "Mostrar código da tentativa"}
              </button>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void copyUnconfirmedCode()}
                  disabled={receiptCopyBusy}
                  aria-busy={receiptCopyBusy}
                  className="min-h-11 rounded-full border border-[var(--vx-rule)] px-4 font-bold"
                >
                  {unconfirmedCopied
                    ? "Código de tentativa copiado!"
                    : "Copiar código de tentativa"}
                </button>
                <button
                  type="button"
                  onClick={() => downloadCode(unconfirmedCode, false)}
                  className="min-h-11 rounded-full border border-[var(--vx-rule)] px-4 font-bold"
                >
                  Baixar código de tentativa
                </button>
                <a
                  href="/consultar-candidatura"
                  onClick={handoffUnconfirmedCode}
                  aria-disabled={sending}
                  className="inline-flex min-h-11 items-center rounded-full border border-[var(--vx-rule)] px-4 font-bold underline"
                >
                  Consultar código no portal
                </a>
                <button
                  type="button"
                  onClick={() => setDiscardRequested(true)}
                  disabled={sending || discardRequested}
                  className="min-h-11 px-4 text-xs underline disabled:opacity-50"
                >
                  Descartar código e iniciar nova tentativa
                </button>
              </div>
              {discardRequested && (
                <div
                  role="group"
                  aria-label="Confirmar descarte do código privado"
                  className="mt-3 rounded-lg border border-[var(--vx-warning-rule)] bg-[var(--vx-surface)] p-3"
                >
                  <p className="text-xs font-semibold">
                    Descartar este código não cancela uma candidatura que já tenha sido salva.
                    Consulte ou guarde o código antes de continuar.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => discardUnconfirmedCode()}
                      className="min-h-11 rounded-lg bg-[var(--vx-ink)] px-3 text-xs font-bold text-[var(--vx-on-accent)]"
                    >
                      Confirmar descarte do código
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscardRequested(false)}
                      className="min-h-11 rounded-lg border border-[var(--vx-warning-rule)] px-3 text-xs font-bold"
                    >
                      Manter código
                    </button>
                  </div>
                </div>
              )}
              {downloadFeedback && (
                <p className="mt-2 text-xs leading-relaxed">{downloadFeedback}</p>
              )}
              {unconfirmedHandoffError && (
                <p role="alert" className="mt-2 text-sm font-semibold text-[var(--vx-error)]">
                  {unconfirmedHandoffError}
                </p>
              )}
              <p className="mt-2 text-xs">
                {recoveredAttempt
                  ? "Esta tentativa foi recuperada de outra visita. Consulte o código antigo e descarte-o apenas quando tiver certeza de que quer iniciar outra inscrição. O formulário fica bloqueado para não associar dados de outra pessoa ao código anterior."
                  : "Ao repetir uma tentativa nesta página, o sistema mantém o mesmo código e exige os mesmos dados. Se precisar alterar a inscrição, consulte o código anterior antes de descartá-lo."}
              </p>
            </section>
          ) : null}
          {paused && (
            <p className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-sm font-semibold text-[var(--vx-ink)]">
              Envio temporariamente pausado. Você pode continuar preenchendo e recuperar o código de
              uma tentativa anterior.
            </p>
          )}
          {preview ? (
            <p role="status" className="mt-4 text-sm font-semibold text-[var(--vx-muted)]">
              Prévia: não envia nem armazena candidaturas.
            </p>
          ) : null}
          {sending && (
            <p
              role="status"
              data-testid="affiliate-c158-wait-guidance"
              className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-xs leading-relaxed text-[var(--vx-ink)]"
            >
              O envio aguarda até 45 segundos no total. Se o código ainda não tiver sido preparado,
              nenhuma inscrição será enviada. Se o envio já tiver começado, consulte o código da
              tentativa antes de reenviar.
            </p>
          )}
          <button
            type="submit"
            disabled={sending || paused || (!preview && recoveredAttempt)}
            className="mt-6 flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[var(--vx-ink)] px-6 py-4 text-base font-bold text-[var(--vx-on-accent)] shadow-none transition hover:bg-[var(--vx-accent)] disabled:opacity-50"
          >
            <Send aria-hidden="true" className="h-5 w-5" />
            {sending
              ? "Enviando candidatura..."
              : paused
                ? "Aguardando disponibilidade para enviar"
                : !preview && recoveredAttempt
                  ? "Resolva a tentativa anterior para continuar"
                  : preview
                    ? "Simular envio"
                    : "Enviar minha inscrição"}
          </button>
          <p className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-[var(--vx-muted)]">
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            Seus dados de contato e endereço são protegidos. O envio não garante aprovação.
          </p>
        </div>
      </div>
    </form>
  );
}
