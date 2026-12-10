import { useState } from "react";
import { BookOpen, CheckCircle2, Download, Film, PenLine } from "lucide-react";
import { resolveEditorialReferences } from "@/lib/affiliate-editorial-references";
import { contentLabel, isProOnly, vitrine } from "@/lib/store";
import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { creativeBriefDownload } from "@/lib/affiliate-creative-brief";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import { AffiliateStarterProjectActions } from "@/components/affiliate-starter-project-actions";
import { AffiliateStarterLocalProgress } from "@/components/affiliate-starter-local-progress";
import { AffiliateProductImage } from "@/components/affiliate-product-image";

const officialTerms = "https://vonixhair.com/termos-de-uso";
const preferred = [
  "mascara-reparacao-nutri-repair",
  "sos-reconstrutor-capilar",
  "serum-argan",
  "reparador-de-pontas",
];
const eligible = vitrine.filter((product) => product.images[0] && !isProOnly(product.slug));
const products = [
  ...preferred.flatMap((slug) => eligible.filter((product) => product.slug === slug)),
  ...eligible
    .filter((product) => !preferred.includes(product.slug))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
];
const allowedSlugs = products.map((product) => product.slug);
export function canPrepareStarterProduct(slug: string) {
  return allowedSlugs.includes(slug);
}
const days = [
  { title: "Conheça o produto", task: "Leia a página oficial e anote o que consta no rótulo." },
  {
    title: "Defina seu público",
    task: "Escolha uma dúvida real sobre cuidados capilares que você consegue responder.",
  },
  {
    title: "Prepare sua ideia",
    task: "Escreva uma abertura e três cenas; use apenas materiais que tem autorização para usar.",
  },
  {
    title: "Crie uma peça",
    task: "Prepare um roteiro, foto própria ou vídeo autoral. Não simule uso ou resultados.",
  },
  {
    title: "Revise a comunicação",
    task: "Confira afirmações, direitos de imagem e identificação de publicidade quando aplicável.",
  },
  {
    title: "Organize sua rotina",
    task: "Escolha horários de criação e prepare respostas honestas para dúvidas do público.",
  },
  {
    title: "Prepare seu próximo passo",
    task: "Revise seu perfil e consulte a disponibilidade da candidatura. Não publique links de afiliada antes da aprovação.",
  },
] as const;

export function AffiliateStarterWeek({
  recruitmentOpen,
  onSafePreview,
  onPlanProduct,
  selection,
}: {
  recruitmentOpen: boolean;
  onSafePreview: () => void;
  onPlanProduct?: (slug: string) => void;
  selection?: readonly [string, (slug: string) => void];
}) {
  const localSelection = useState(products[0]?.slug ?? "");
  const [requestedSlug, setSlug] = selection ?? localSelection;
  const slug = canPrepareStarterProduct(requestedSlug) ? requestedSlug : (products[0]?.slug ?? "");
  const [completed, setCompleted] = useState<Record<string, number[]>>({});
  const product = products.find((item) => item.slug === slug);
  if (!product) return null;
  const done = completed[slug] ?? [];
  const started = products.filter((item) => (completed[item.slug]?.length ?? 0) > 0);
  const finished = started.filter((item) => completed[item.slug]?.length === days.length).length;
  const brief = [
    "Minha primeira semana de preparação — Vonix Hair",
    "Referência: " + product.name,
    "Categoria: " + product.categoryLabel,
    "Apresentação: " + (contentLabel(product) || "Consulte a página oficial"),
    "Fonte: " +
      new URL(affiliateStorefrontHref("/produto/" + product.slug), "https://vonixhair.com").href,
    "Termos de uso da marca: " + officialTerms,
    "",
    ...days.map(
      (day, index) =>
        (done.includes(index) ? "[x] " : "[ ] ") +
        "Dia " +
        (index + 1) +
        ": " +
        day.title +
        " — " +
        day.task,
    ),
    "",
    "Plano educativo, sem candidatura, aprovação, ganhos garantidos ou autorização de uso de mídia.",
  ].join("\n");
  return (
    <section
      id="primeira-semana"
      aria-labelledby="starter-week-title"
      className="scroll-mt-36 border-y border-[var(--vx-rule)] bg-[var(--vx-paper)] px-5 py-12 sm:py-16"
    >
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="min-w-0">
          <h2
            id="starter-week-title"
            className="font-display text-3xl leading-tight text-[var(--vx-ink)] sm:text-4xl"
          >
            Sua primeira semana começa aqui.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--vx-muted)]">
            Prepare seu conteúdo com produtos reais da marca, mesmo antes de se candidatar. Um plano
            pessoal, sem compromisso e sem envio de dados.
          </p>
          <label className="mt-6 block text-sm font-semibold text-[var(--vx-ink)]">
            Escolha um produto de referência
            <select
              value={slug}
              onChange={(event) => setSlug(event.currentTarget.value)}
              className="mt-2 block min-h-12 w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
            >
              {products.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <p className="mt-2 text-xs text-[var(--vx-muted)]">
            {products.length} referências da vitrine integrada para pesquisa editorial. Confirme
            disponibilidade na loja. Produtos de uso exclusivamente profissional não fazem parte
            desta seleção.
          </p>
          <div className="mt-4 flex items-center gap-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4">
            <AffiliateProductImage
              slug={product.slug}
              className="size-24 shrink-0 rounded-lg object-contain"
            />
            <div className="min-w-0">
              <p className="font-semibold text-[var(--vx-ink)]">{product.name}</p>
              <p className="mt-1 text-xs text-[var(--vx-muted)]">
                {product.categoryLabel}
                {contentLabel(product) ? " — " + contentLabel(product) : ""}
              </p>
              <a
                href={affiliateStorefrontHref("/produto/" + product.slug)}
                className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
              >
                <BookOpen className="size-4" aria-hidden="true" /> Consultar produto oficial
              </a>
            </div>
          </div>
          {onPlanProduct && resolveEditorialReferences([slug]).length > 0 && (
            <a
              href="#planejamento-criativo"
              onClick={(event) => {
                if (
                  event.defaultPrevented ||
                  event.button !== 0 ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.altKey ||
                  event.shiftKey
                )
                  return;
                onPlanProduct(slug);
              }}
              className="mt-3 flex min-h-11 w-fit items-center gap-2 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-2 text-sm font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
            >
              <PenLine className="size-4" aria-hidden="true" /> Levar produto ao meu planejamento
            </a>
          )}
          <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
            Consulte os{" "}
            <a className="underline underline-offset-4" href={officialTerms}>
              termos de uso da marca
            </a>{" "}
            antes de reutilizar fotografias, vídeos ou outros materiais em publicidade. A consulta
            ao acervo não concede licença comercial.
          </p>
          <a
            href="#catalogo-em-video"
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
          >
            <Film className="size-4" aria-hidden="true" /> Explorar vídeos do catálogo
          </a>
        </div>
        <div className="min-w-0 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 sm:p-7">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xl text-[var(--vx-ink)]">Meu plano de preparação</h3>
            <span role="status" className="text-sm font-semibold text-[var(--vx-muted)]">
              {done.length} de 7
            </span>
          </div>
          <progress
            value={done.length}
            max={7}
            aria-label="Etapas concluídas"
            className="mt-3 h-2 w-full accent-[var(--vx-accent)]"
          />
          <ol className="mt-3 divide-y divide-[var(--vx-rule)]">
            {days.map((day, index) => (
              <li key={day.title}>
                <label className="flex min-h-14 cursor-pointer items-start gap-3 py-3 text-[var(--vx-ink)]">
                  <input
                    type="checkbox"
                    checked={done.includes(index)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setCompleted((previous) => {
                        const current = previous[slug] ?? [];
                        return {
                          ...previous,
                          [slug]: checked
                            ? [...new Set([...current, index])]
                            : current.filter((item) => item !== index),
                        };
                      });
                    }}
                    className="mt-1 size-5 shrink-0 accent-[var(--vx-accent)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      Dia {index + 1}: {day.title}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-[var(--vx-muted)]">
                      {day.task}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ol>
          {done.length === 7 && (
            <p
              role="status"
              className="mt-3 flex items-center gap-2 text-sm font-semibold text-[var(--vx-ink)]"
            >
              <CheckCircle2 className="size-5" aria-hidden="true" /> Preparação concluída. Isso não
              representa aprovação.
            </p>
          )}
          <p className="mt-4 text-xs text-[var(--vx-muted)]">
            As marcações ficam nesta página até recarregar, a menos que você ative o salvamento
            local. Também é possível guardar um arquivo.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              {...creativeBriefDownload(brief, "primeira-semana-" + slug)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--vx-rule)] px-4 py-2 text-sm font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
            >
              <Download className="size-4" aria-hidden="true" /> Baixar meu plano
            </a>
            <AffiliateApplyLink
              recruitmentOpen={recruitmentOpen}
              onSafePreview={onSafePreview}
              className="inline-flex min-h-11 items-center rounded-lg bg-[var(--vx-accent)] px-4 py-2 text-sm font-semibold text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
            >
              {recruitmentOpen ? "Conhecer a candidatura" : "Explorar prévia sem envio"}
            </AffiliateApplyLink>
          </div>
          {started.length > 0 && (
            <details className="mt-5 border-t border-[var(--vx-rule)] pt-4">
              <summary className="min-h-11 cursor-pointer text-sm font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]">
                Meus produtos em preparação ({started.length})
              </summary>
              <p className="text-xs text-[var(--vx-muted)]">
                {finished} de {started.length} planos concluídos.
              </p>
              <ul className="mt-2 divide-y divide-[var(--vx-rule)]">
                {started.map((item) => (
                  <li key={item.slug}>
                    <button
                      type="button"
                      aria-current={item.slug === slug ? "true" : undefined}
                      onClick={() => setSlug(item.slug)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-xs font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]"
                    >
                      <span className="min-w-0 break-words">{item.name}</span>
                      <span className="shrink-0 tabular-nums text-[var(--vx-muted)]">
                        {completed[item.slug]!.length}/7 etapas
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <AffiliateStarterLocalProgress
            slug={slug}
            completed={completed}
            allowed={allowedSlugs}
            onRestore={(project) => {
              setSlug(project.slug);
              setCompleted(project.completed);
            }}
          />
          <AffiliateStarterProjectActions
            slug={slug}
            completed={completed}
            allowed={allowedSlugs}
            onRestore={(project) => {
              setSlug(project.slug);
              setCompleted(project.completed);
            }}
          />
        </div>
      </div>
    </section>
  );
}
