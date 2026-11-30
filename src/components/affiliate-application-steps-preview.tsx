import { useState } from "react";
import { affiliateApplicationFacts } from "@/lib/affiliate-application-copy";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  LockKeyhole,
  SearchCheck,
} from "lucide-react";

const steps = [
  {
    eyebrow: "01 · Apresente seu perfil",
    title: "Um convite para sua criatividade.",
    text: "Apresente seu perfil gratuitamente.",
    detail:
      affiliateApplicationFacts.primaryRequirements +
      " " +
      affiliateApplicationFacts.optionalRequirement +
      " Não é preciso comprar produtos para se candidatar.",
    image: "/images/products/kit-banana-e-mel.webp",
    alt: "Fotografia do Kit Banana e Mel vendido no catálogo Vonix Hair",
    Icon: ClipboardCheck,
    tone: "bg-[var(--vx-paper)]",
  },
  {
    eyebrow: "02 · Guarde seu acesso",
    title: "Seu código é só seu.",
    text: "Se o envio for confirmado, guarde o código de acompanhamento.",
    detail:
      "Você poderá copiar ou baixar seu código privado ao terminar. Ele não é enviado por e-mail.",
    image: "/images/products/kit-cronograma-capilar.webp",
    alt: "Fotografia do Kit Cronograma Capilar vendido na loja Vonix Hair",
    Icon: LockKeyhole,
    tone: "bg-[var(--vx-paper)]",
  },
  {
    eyebrow: "03 · Acompanhe a seleção",
    title: "Análise individual, sem promessas.",
    text: "Consulte o andamento pelo código, sem prazo ou aprovação garantidos.",
    detail:
      "A equipe analisa sua candidatura. O cadastro não ativa um vínculo, comissão ou parceria automaticamente.",
    image: "/images/products/botox-vonix.webp",
    alt: "Fotografia da embalagem do Botox Vonix do catálogo oficial",
    Icon: SearchCheck,
    tone: "bg-[var(--vx-paper)]",
  },
] as const;

/**
 * Mobile/tablet: three compact disclosures, expanded only by the visitor.
 * Desktop: original illustrated catalog steps.
 * All labels and constraints come from the same source; no creator endorsements.
 */
export function AffiliateApplicationStepsPreview() {
  const [openMobileStep, setOpenMobileStep] = useState<number | null>(null);
  const [mobileJourneyExpanded, setMobileJourneyExpanded] = useState(false);

  return (
    <section
      id="candidatura-etapas"
      aria-labelledby="application-steps-preview-title"
      data-testid="vonix-c66-application-steps"
      className="scroll-mt-36 overflow-hidden border-b border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-4 text-[var(--vx-ink)] sm:py-6 lg:py-14"
    >
      <div id="como-funciona" className="mx-auto max-w-7xl scroll-mt-36">
        <div className="flex flex-wrap items-end justify-between gap-2 lg:gap-8">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-semibold normal-case tracking-normal text-[var(--vx-ink)] lg:text-xs lg:tracking-[.13em]">
              <CheckCircle2 aria-hidden="true" className="size-4" /> Passo a passo transparente
            </p>
            <h2
              id="application-steps-preview-title"
              className="mt-1 font-display text-2xl leading-tight sm:text-3xl lg:mt-3 lg:text-4xl"
            >
              Da sua ideia à sua candidatura.
            </h2>
            <p className="mt-1.5 max-w-xl text-xs leading-5 text-[var(--vx-ink)] sm:text-sm sm:leading-6 lg:mt-3 lg:leading-7">
              Conheça as três etapas antes de enviar seus dados. O programa não exige portfólio
              pronto e o envio não garante aprovação.
            </p>
          </div>
          <a
            href="/consultar-candidatura"
            className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 sm:text-sm"
          >
            Já se inscreveu? Acompanhe sua candidatura
            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
          </a>
        </div>
        <button
          type="button"
          data-testid="affiliate-c108-steps-toggle"
          aria-controls="vonix-affiliate-steps-rail"
          aria-expanded={mobileJourneyExpanded}
          onClick={() => {
            setMobileJourneyExpanded((expanded) => !expanded);
            setOpenMobileStep(null);
          }}
          className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2.5 text-left text-xs font-bold text-[var(--vx-ink)] shadow-none transition-colors hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] lg:hidden"
        >
          <span className="min-w-0">
            <span className="block text-xs font-semibold normal-case leading-4 text-[var(--vx-muted)]">
              3 etapas · sem portfólio obrigatório
            </span>
            <span className="mt-0.5 block leading-snug">
              {mobileJourneyExpanded
                ? "Ocultar detalhes do processo"
                : "Ver as 3 etapas antes de me candidatar"}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={
              "size-5 shrink-0 transition-transform motion-reduce:transition-none " +
              (mobileJourneyExpanded ? "rotate-180" : "")
            }
          />
        </button>
        <div
          id="vonix-affiliate-steps-rail"
          role="region"
          tabIndex={0}
          aria-label="Três etapas da candidatura Vonix"
          data-testid="vonix-c79-steps-rail"
          className={
            "mt-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] lg:mt-7 " +
            (mobileJourneyExpanded ? "block" : "hidden lg:block")
          }
        >
          <ol className="grid grid-cols-1 gap-2 lg:grid-cols-3 lg:gap-5">
            {steps.map(({ eyebrow, title, text, detail, image, alt, Icon, tone }, index) => (
              <li
                key={eyebrow}
                data-testid="vonix-c79-step-card"
                className="min-w-0 overflow-hidden rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] lg:rounded-[1.4rem] lg:shadow-none"
              >
                <div className="lg:hidden">
                  <button
                    type="button"
                    data-testid="affiliate-c104-step-toggle"
                    aria-expanded={openMobileStep === index}
                    aria-controls={"affiliate-c104-step-detail-" + (index + 1)}
                    onClick={() =>
                      setOpenMobileStep((previous) => (previous === index ? null : index))
                    }
                    className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]"
                  >
                    <span className={"grid size-10 shrink-0 place-items-center rounded-lg " + tone}>
                      <Icon aria-hidden="true" className="size-5 text-[var(--vx-ink)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                        {eyebrow}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold leading-snug text-[var(--vx-ink)] sm:text-sm">
                        {title}
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={
                        "size-4 shrink-0 text-[var(--vx-ink)] transition-transform motion-reduce:transition-none " +
                        (openMobileStep === index ? "rotate-180" : "")
                      }
                    />
                  </button>
                  <div
                    id={"affiliate-c104-step-detail-" + (index + 1)}
                    data-testid="affiliate-c104-step-detail"
                    hidden={openMobileStep !== index}
                    className="border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-3 text-xs leading-5 text-[var(--vx-ink)] sm:text-sm"
                  >
                    <p className="font-semibold text-[var(--vx-ink)]">{text}</p>
                    <p className="mt-1.5">{detail}</p>
                  </div>
                </div>
                <div className="hidden lg:block">
                  <div
                    className={
                      "relative flex h-20 items-center justify-center overflow-hidden sm:h-36 " +
                      tone
                    }
                  >
                    <img
                      src={image}
                      alt={alt}
                      width={440}
                      height={220}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain px-5 py-3"
                    />
                    <span className="absolute right-4 top-4 grid size-10 place-items-center rounded-xl border border-[var(--vx-rule)]/70 bg-[var(--vx-surface)]/90 text-[var(--vx-ink)]">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                  </div>
                  <div className="space-y-2.5 px-5 py-5">
                    <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                      {eyebrow}
                    </p>
                    <h3 className="font-display text-xl leading-tight sm:text-2xl">{title}</h3>
                    <p className="text-sm font-semibold leading-6 text-[var(--vx-ink)]">{text}</p>
                    <p className="text-xs leading-6 text-[var(--vx-muted)]">{detail}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-1 hidden text-xs leading-relaxed text-[var(--vx-muted)] lg:block">
          Imagens do catálogo oficial Vonix Hair. São fotos de produtos, não de afiliadas ou de
          parcerias.
        </p>
      </div>
    </section>
  );
}
