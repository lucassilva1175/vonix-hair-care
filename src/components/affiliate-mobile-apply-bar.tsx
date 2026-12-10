import { useEffect, useState } from "react";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import type { RecruitmentStatus } from "@/components/affiliate-editorial-hero";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";

/**
 * Only a scroll shortcut to the EXISTING form. No personal data, tracking,
 * navigation away from the page, status override, or submission is involved.
 * If intersection support/targets are missing, do not cover the application.
 */
export function AffiliateMobileApplyBar({
  recruitmentStatus,
  onSafePreview,
}: {
  recruitmentStatus: RecruitmentStatus;
  onSafePreview?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [visibility, setVisibility] = useState<{
    hero: boolean | null;
    form: boolean | null;
    preparation: boolean | null;
    planner: boolean | null;
  }>({ hero: null, form: null, preparation: null, planner: null });

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const hero = document.querySelector('[data-testid="vonix-affiliate-hero"]');
    const form = document.getElementById("inscricao");
    if (!hero || !form) return;
    const preparation = document.getElementById("primeira-semana");
    if (!preparation) setVisibility((previous) => ({ ...previous, preparation: false }));
    const planner = document.getElementById("planejamento-criativo");
    if (!planner) setVisibility((previous) => ({ ...previous, planner: false }));

    const observer = new IntersectionObserver(
      (entries) => {
        setVisibility((previous) => {
          let next = previous;
          for (const entry of entries) {
            if (entry.target === hero && previous.hero !== entry.isIntersecting) {
              next = { ...next, hero: entry.isIntersecting };
            }
            if (entry.target === form && next.form !== entry.isIntersecting) {
              next = { ...next, form: entry.isIntersecting };
            }
            if (entry.target === preparation && next.preparation !== entry.isIntersecting) {
              next = { ...next, preparation: entry.isIntersecting };
            }
            if (entry.target === planner && next.planner !== entry.isIntersecting)
              next = { ...next, planner: entry.isIntersecting };
          }
          return next;
        });
      },
      { threshold: 0 },
    );
    observer.observe(hero);
    observer.observe(form);
    if (preparation) observer.observe(preparation);
    if (planner) observer.observe(planner);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sync = (active: EventTarget | null) => {
      setEditing(
        active instanceof Element &&
          active.matches(
            "input:not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]",
          ),
      );
    };
    const onFocus = (event: FocusEvent) => sync(event.target);
    const onBlur = (event: FocusEvent) => sync(event.relatedTarget);
    sync(document.activeElement);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
    };
  }, []);

  // The fixed CTA must not reappear on blur over a preparation action before click completes.
  const show =
    !editing &&
    visibility.hero === false &&
    visibility.form === false &&
    visibility.preparation === false &&
    visibility.planner === false;

  if (!show) return null;

  const isOpen = recruitmentStatus === "open";
  const statusText = isOpen
    ? "Candidaturas abertas para análise"
    : recruitmentStatus === "loading"
      ? "Consultando disponibilidade"
      : recruitmentStatus === "limited"
        ? "Acesso temporariamente limitado"
        : recruitmentStatus === "unavailable"
          ? "Disponibilidade não confirmada"
          : "Inscrições em preparação";
  const actionLabel = isOpen
    ? "Fazer minha inscrição"
    : recruitmentStatus === "loading"
      ? "Ver prévia segura"
      : recruitmentStatus === "limited" || recruitmentStatus === "unavailable"
        ? "Ver prévia segura"
        : "Conhecer o formulário";

  return (
    <nav
      data-testid="affiliate-c76-mobile-apply"
      data-status={recruitmentStatus}
      aria-label="Atalho mobile da candidatura Vonix"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--vx-rule)] bg-[var(--vx-surface)]/95 px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 shadow-none  md:hidden"
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-bold leading-snug text-[var(--vx-ink)]">
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            Vonix Hair · afiliadas
          </p>
          <p className="mt-1 text-xs leading-snug text-[var(--vx-muted)]">{statusText}</p>
        </div>
        <AffiliateApplyLink
          recruitmentOpen={isOpen}
          onSafePreview={onSafePreview}
          className="inline-flex min-h-12 max-w-[55%] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--vx-accent)] px-4 py-3 text-center text-xs font-bold leading-snug text-[var(--vx-on-accent)] shadow-none transition-colors motion-reduce:transition-none hover:bg-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
        >
          {actionLabel}
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </AffiliateApplyLink>
      </div>
    </nav>
  );
}
