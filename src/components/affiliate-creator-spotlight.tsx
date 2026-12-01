import { useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { affiliateCreatorPaths } from "@/data/affiliate-creator-paths";
import { affiliateCreatorProductStories } from "@/data/affiliate-creator-product-stories";
import { AffiliateCreatorProductStory } from "@/components/affiliate-creator-product-story";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import type { RecruitmentStatus } from "@/components/affiliate-editorial-hero";
import type { EditorialProfile } from "@/lib/affiliate-editorial-plan";

/** Editorial exploration only: not an eligibility test or a signup form. */
export function AffiliateCreatorSpotlight({
  recruitmentStatus = "loading",
  onSafePreview,
  plannerAvailable = true,
  onRecommend,
}: {
  recruitmentStatus?: RecruitmentStatus;
  onSafePreview?: (() => void) | undefined;
  plannerAvailable?: boolean;
  onRecommend?: (profile: EditorialProfile, slug: string) => void;
} = {}) {
  const isOpen = recruitmentStatus === "open";
  const [selected, setSelected] = useState<number | null>(null);
  const [mobileStylesExpanded, setMobileStylesExpanded] = useState(false);
  const current = selected === null ? null : affiliateCreatorPaths[selected];
  const currentStory = selected === null ? undefined : affiliateCreatorProductStories[selected];

  return (
    <section
      data-testid="affiliate-c100-creator-spotlight"
      aria-labelledby="affiliate-c100-title"
      className="border-b border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-6 text-[var(--vx-ink)] sm:py-9"
    >
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
              Seu estilo, sua história
            </p>
            <h2
              id="affiliate-c100-title"
              className="mt-2 font-display text-3xl leading-tight sm:text-4xl"
            >
              Três caminhos. <span className="not-italic text-[var(--vx-ink)]">Um começo possível.</span>
            </h2>
            <p className="mt-3 text-sm leading-[1.7] text-[var(--vx-ink)]">
              Escolha um estilo e veja um roteiro visual criado com produtos reais do catálogo.
              Nenhum estilo garante aprovação, parceria ou remuneração.
            </p>
          </div>
          <AffiliateApplyLink
            recruitmentOpen={isOpen}
            onSafePreview={onSafePreview}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            {isOpen ? "Ir direto à inscrição" : "Abrir prévia segura"}
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </AffiliateApplyLink>
        </div>
        <button
          type="button"
          data-testid="affiliate-c108-styles-toggle"
          aria-controls="affiliate-c100-path-options"
          aria-expanded={mobileStylesExpanded}
          onClick={() => {
            setMobileStylesExpanded((expanded) => !expanded);
            setSelected(null);
          }}
          className="mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2.5 text-left text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] sm:hidden"
        >
          <span>
            {mobileStylesExpanded
              ? "Ocultar ideias de conteúdo"
              : "Descobrir 3 estilos de conteúdo"}
          </span>
          <span
            aria-hidden="true"
            data-testid="affiliate-c113-mobile-product-peek"
            className="ml-auto flex shrink-0 -space-x-2"
          >
            {affiliateCreatorProductStories.map((product) => (
              <img
                key={product.profileId}
                src={product.image}
                alt=""
                aria-hidden="true"
                width={40}
                height={40}
                loading="lazy"
                decoding="async"
                className="size-9 rounded-full border-2 border-[var(--vx-rule)] bg-[var(--vx-paper)] object-contain p-1 shadow-none"
              />
            ))}
          </span>
          <ArrowRight
            aria-hidden="true"
            className={
              "size-4 shrink-0 transition-transform motion-reduce:transition-none " +
              (mobileStylesExpanded ? "rotate-90" : "")
            }
          />
        </button>
        <div
          id="affiliate-c100-path-options"
          role="group"
          aria-label="Escolha seu estilo de conteúdo"
          className={
            "mt-4 grid-cols-1 gap-2.5 sm:grid sm:grid-cols-3 sm:gap-4 " +
            (mobileStylesExpanded ? "grid" : "hidden")
          }
        >
          {affiliateCreatorPaths.map((path, index) => (
            <button
              key={path.id}
              type="button"
              data-testid="affiliate-c100-path-button"
              aria-pressed={selected === index}
              aria-controls={selected === index ? "affiliate-c100-selected-path" : undefined}
              onClick={() => setSelected((previous) => (previous === index ? null : index))}
              className={
                "group relative isolate flex min-h-36 min-w-0 overflow-hidden rounded-[1.35rem] border-2 text-left shadow-none transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-none motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)] sm:min-h-64 " +
                (selected === index ? "border-[var(--vx-rule-strong)]" : "border-transparent")
              }
            >
              <img
                data-testid="affiliate-c111-style-photo"
                src={path.image}
                alt={path.alt}
                width={480}
                height={480}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500  motion-reduce:transition-none"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 bg-[var(--vx-ink)]"
              />
              <span className="relative flex min-h-36 w-full flex-col justify-between gap-4 p-4 text-[var(--vx-on-accent)] sm:min-h-64 sm:p-5">
                <span className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-[var(--vx-rule)]/60 bg-[var(--vx-ink)]/50 px-3 py-1.5 text-xs font-bold tracking-normal">
                    0{index + 1} / 03
                  </span>
                  <span
                    aria-hidden="true"
                    className="rounded-full border border-[var(--vx-rule)]/60 bg-[var(--vx-ink)]/50 px-3 py-1.5 text-xs font-semibold"
                  >
                    {selected === index ? "Selecionado" : "Explorar"}
                  </span>
                </span>
                <span className="block">
                  <span className="block text-xs font-semibold normal-case tracking-normal text-[var(--vx-on-accent)]/85">
                    Uma ideia para seu perfil
                  </span>
                  <span className="mt-1 block font-display text-2xl leading-tight sm:text-[1.6rem]">
                    {path.shortLabel}
                  </span>
                  <span className="mt-2 block text-xs font-medium text-[var(--vx-on-accent)]/90">
                    {selected === index ? "Toque para recolher" : "Toque para descobrir"}
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
          Fotografias editoriais de categorias do site Vonix Hair. Não mostram afiliadas
          participantes nem comprovam uma parceria. Escolha apenas para explorar ideias.
        </p>
        {current && currentStory && (
          <>
            <div
              id="affiliate-c100-selected-path"
              data-testid="affiliate-c100-selected-path"
              className="mt-3 grid min-w-0 overflow-hidden rounded-[1.4rem] border border-[var(--vx-rule)] bg-[var(--vx-paper)] sm:grid-cols-[minmax(10rem,.6fr)_minmax(0,1.4fr)]"
            >
              <img
                src={current.image}
                alt={current.alt}
                width={500}
                height={300}
                loading="lazy"
                decoding="async"
                className="h-28 w-full object-cover object-center sm:h-full sm:min-h-52"
              />
              <div className="min-w-0 px-5 py-5 sm:px-7 sm:py-6">
                <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
                  {current.eyebrow}
                </p>
                <h3
                  aria-live="polite"
                  className="mt-2 font-display text-2xl leading-tight text-[var(--vx-ink)]"
                >
                  {current.title}
                </h3>
                <ul className="mt-3 grid gap-1.5 text-sm leading-[1.5] text-[var(--vx-ink)] sm:grid-cols-2">
                  {current.prompts.map((prompt) => (
                    <li key={prompt} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--vx-accent)]"
                      />
                      {prompt}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-wrap items-center gap-4">
                  <AffiliateApplyLink
                    recruitmentOpen={isOpen}
                    onSafePreview={onSafePreview}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--vx-accent)] px-5 py-3 text-sm font-bold text-[var(--vx-on-accent)] hover:bg-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
                  >
                    {isOpen ? "Conhecer o formulário" : "Abrir prévia segura"}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </AffiliateApplyLink>
                  <a
                    href="#perfis"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
                  >
                    Ver ideias completas <ArrowUpRight aria-hidden="true" className="size-4" />
                  </a>
                </div>
              </div>
            </div>
            <AffiliateCreatorProductStory
              key={currentStory.profileId}
              story={currentStory}
              plannerAvailable={plannerAvailable}
              onRecommend={onRecommend}
            />
            <p className="mt-3 text-xs leading-[1.7] text-[var(--vx-muted)]">
              As imagens são editoriais do catálogo oficial Vonix Hair, não retratos ou depoimentos
              de afiliadas. A candidatura é gratuita e a análise é individual.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
