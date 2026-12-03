import { ArrowUpRight, Check, Sparkles } from "lucide-react";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";

/**
 * Terms authorized by the Vonix storefront, only applicable AFTER approval.
 * This is editorial information, not a simulator, contract, promise or signup.
 */
const terms = [
  {
    value: "8%",
    label: "Comissão",
    detail: "Por venda confirmada.",
    condition: "Para afiliadas aprovadas",
  },
  {
    value: "+ R$ 500",
    label: "Bônus por meta",
    detail: "A cada R$ 10 mil vendidos.",
    condition: "Após metas e elegibilidade",
  },
  {
    value: "4%",
    label: "Supervisão possível",
    detail: "Em média na equipe, após metas.",
    condition: "Sujeita à avaliação da equipe",
  },
] as const;

const entryFacts = [
  "Candidatura gratuita",
  "Seleção individual",
  "Maiores de 18 anos",
  "TikTok opcional",
] as const;

/**
 * The main commission must remain legible on 320–390 px screens. Bonuses are
 * secondary/conditional, not an equal-to-income promise. On desktop all three
 * factual cards are equal-width without a hidden carousel or extra clicks.
 */
export function AffiliateEarlyValueBand({
  recruitmentOpen = false,
  onSafePreview,
}: {
  recruitmentOpen?: boolean;
  onSafePreview?: (() => void) | undefined;
} = {}) {
  return (
    <section
      data-testid="affiliate-c61-eligibility-facts"
      aria-labelledby="affiliate-c102-value-title"
      className="relative isolate overflow-hidden border-b border-[var(--vx-rule-strong)] bg-[var(--vx-ink)] px-4 py-5 text-[var(--vx-on-accent)] sm:px-5 sm:py-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-28 size-64 rounded-full border-[45px] border-[var(--vx-rule)]/[.035] sm:right-6"
      />
      <div className="relative mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold normal-case tracking-normal text-[var(--vx-on-accent)]">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Conheça as condições do programa
            </p>
            <h2
              id="affiliate-c102-value-title"
              className="mt-1 min-w-0 font-display text-xl leading-tight tracking-tight sm:text-2xl"
            >
              Para afiliadas aprovadas
            </h2>
          </div>
          <nav
            aria-label="Escolha como continuar no programa Vonix"
            className="flex min-w-0 flex-wrap items-center gap-2"
          >
            <AffiliateApplyLink
              recruitmentOpen={recruitmentOpen}
              onSafePreview={onSafePreview}
              data-testid="affiliate-c140-value-apply"
              data-availability={recruitmentOpen ? "open" : "preview-only"}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-2.5 text-center text-xs font-bold leading-snug text-[var(--vx-ink)] shadow-none transition-colors hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-rule)]"
            >
              {recruitmentOpen ? "Fazer inscrição" : "Ver prévia sem envio"}
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </AffiliateApplyLink>
            <a
              href="#ganhos"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[var(--vx-rule)]/50 px-3 text-xs font-bold text-[var(--vx-on-accent)] underline-offset-4 transition-colors hover:bg-[var(--vx-surface)]/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-rule)]"
            >
              Ver regras
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
            <a
              href="#simular-comissoes"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-[var(--vx-rule)]/50 px-3 text-xs font-bold text-[var(--vx-on-accent)] transition-colors hover:bg-[var(--vx-surface)]/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-rule)]"
            >
              Simular comissão
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
          </nav>
        </div>

        <ul
          data-testid="affiliate-c102-commercial-terms"
          aria-label="Condições comerciais para afiliadas aprovadas"
          className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3"
        >
          {terms.map((term, index) => {
            const featured = index === 0;
            return (
              <li
                key={term.label}
                data-testid="affiliate-c114-term-card"
                data-priority={featured ? "primary" : "conditional"}
                className={
                  "relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3.5 shadow-none sm:p-5 " +
                  (featured
                    ? "col-span-2 border-[var(--vx-rule)] bg-[var(--vx-surface)] text-[var(--vx-ink)] sm:col-span-1"
                    : "col-span-1 border-[var(--vx-rule-strong)] bg-[var(--vx-surface)]/[.10] text-[var(--vx-on-accent)] ")
                }
              >
                <div className="min-w-0">
                  <span
                    className={
                      "inline-flex items-center gap-1.5 text-xs font-bold normal-case tracking-normal " +
                      (featured ? "text-[var(--vx-ink)]" : "text-[var(--vx-on-accent)]")
                    }
                  >
                    {featured && <Check aria-hidden="true" className="size-3.5" />}
                    {term.condition}
                  </span>
                  <strong
                    className={
                      "mt-2 block font-display leading-none tabular-nums " +
                      (featured
                        ? "text-[clamp(2.5rem,10vw,3.25rem)] text-[var(--vx-ink)] sm:text-[2rem]"
                        : "text-[clamp(1.35rem,5vw,2rem)] text-[var(--vx-on-accent)] sm:text-[2rem]")
                    }
                  >
                    {term.value}
                  </strong>
                  <span className="mt-2 block text-sm font-bold leading-tight sm:text-base">
                    {term.label}
                  </span>
                  <span
                    className={
                      "mt-1.5 block text-xs leading-relaxed sm:text-sm " +
                      (featured ? "text-[var(--vx-ink)]" : "text-[var(--vx-on-accent)]")
                    }
                  >
                    {term.detail}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <ul
          aria-label="Requisitos e informações da candidatura"
          className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold leading-snug sm:text-xs"
        >
          {entryFacts.map((fact) => (
            <li key={fact} className="inline-flex min-w-0 items-center gap-1.5">
              <Check aria-hidden="true" className="size-3.5 shrink-0 text-[var(--vx-on-accent)]" />
              {fact}
            </li>
          ))}
        </ul>
        <p className="mt-2 max-w-5xl text-xs leading-[1.6] text-[var(--vx-on-accent)] sm:text-xs">
          Sem comprar produto para se candidatar. Bônus e supervisão exigem metas e avaliação;
          nenhuma remuneração é garantida pela inscrição.
        </p>
      </div>
    </section>
  );
}
