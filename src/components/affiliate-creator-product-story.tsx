import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpenCheck,
  Clapperboard,
  ClipboardCopy,
  Download,
  Images,
} from "lucide-react";
import { buildCreativeBrief } from "@/lib/affiliate-creative-brief";
import { affiliateCreatorProductStories } from "@/data/affiliate-creator-product-stories";

type ProductStory = (typeof affiliateCreatorProductStories)[number];

/**
 * Curated editorial idea, not a product-use testimonial or a promise that
 * applicants receive products. Everything in this component is local/read-only.
 */
export function AffiliateCreatorProductStory({
  story,
  plannerAvailable = true,
  onRecommend,
}: {
  story: ProductStory;
  plannerAvailable?: boolean;
  onRecommend?: ((profile: ProductStory["profileId"], slug: string) => void) | undefined;
}) {
  const [imageAttempt, setImageAttempt] = useState(0);
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "failed">("idle");
  const copying = useRef(false);
  const photo = [story.image, story.fallback][imageAttempt];
  const brief =
    buildCreativeBrief({
      name: story.name + " · " + story.eyebrow,
      opening: story.intro,
      takes: story.takes.map((take) => take.label + ": " + take.text),
    }) +
    "\n\nFonte oficial: https://vonixhair.com" +
    story.href;
  async function copyStory() {
    if (copying.current) return;
    copying.current = true;
    setCopyState("copying");
    try {
      await navigator.clipboard.writeText(brief);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    } finally {
      copying.current = false;
    }
  }
  return (
    <section
      data-testid="affiliate-c113-product-story"
      aria-label={"Inspiração editorial com " + story.name}
      className="mt-3 overflow-hidden rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none"
    >
      <div className="grid min-w-0 gap-0 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="relative isolate flex min-h-60 min-w-0 flex-col justify-between overflow-hidden bg-[var(--vx-paper)] p-5 sm:min-h-72 sm:p-7">
          <span className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)]/90 px-3 py-1.5 text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
            <BookOpenCheck aria-hidden="true" className="size-3.5" />
            Produto real · catálogo Vonix
          </span>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {photo ? (
              <img
                data-testid="affiliate-c113-official-product-image"
                src={photo}
                onError={() =>
                  setImageAttempt((previous) =>
                    previous === imageAttempt ? previous + 1 : previous,
                  )
                }
                alt={story.alt}
                loading="lazy"
                decoding="async"
                width={600}
                height={600}
                className="h-full w-full object-contain px-12 pb-10 pt-12 drop-shadow-none sm:px-16"
              />
            ) : (
              <span
                role="img"
                aria-label={"Foto indisponível de " + story.name}
                className="text-[var(--vx-muted)]"
              >
                <Images aria-hidden="true" className="size-16" />
              </span>
            )}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[var(--vx-paper)]"
          />
          <div className="relative z-10 self-end rounded-xl border border-[var(--vx-rule)]/80 bg-[var(--vx-surface)]/90 px-3 py-2 text-right text-xs font-semibold text-[var(--vx-ink)] shadow-none">
            Acervo oficial da marca
          </div>
        </div>
        <div className="min-w-0 px-5 py-6 text-[var(--vx-ink)] sm:px-7 sm:py-7">
          <p className="inline-flex items-center gap-2 text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
            <Clapperboard aria-hidden="true" className="size-4" /> Seu primeiro roteiro visual
          </p>
          <h4 className="mt-2 font-display text-2xl leading-tight sm:text-3xl">
            {story.eyebrow}
            <span className="text-[var(--vx-ink)]">.</span>
          </h4>
          <p className="mt-2 text-sm leading-[1.6] text-[var(--vx-ink)]">{story.intro}</p>
          <ol data-testid="affiliate-c113-story-steps" className="mt-5 grid gap-2 sm:grid-cols-3">
            {story.takes.map((take, index) => (
              <li
                key={take.label}
                className="min-w-0 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3.5"
              >
                <span className="block text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                  0{index + 1} / {take.label}
                </span>
                <span className="mt-2 block text-xs leading-[1.6] text-[var(--vx-ink)]">
                  {take.text}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <a
              data-testid="affiliate-c113-official-product-link"
              href={affiliateStorefrontHref(story.href)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--vx-rule-strong)] bg-[var(--vx-surface)] px-4 py-2.5 text-sm font-bold text-[var(--vx-ink)] transition-colors hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
            >
              Conhecer {story.name} na loja
              <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
            </a>
            <button
              type="button"
              onClick={() => void copyStory()}
              disabled={copyState === "copying"}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--vx-accent)] px-4 py-2.5 text-sm font-bold text-[var(--vx-on-accent)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              <ClipboardCopy aria-hidden="true" className="size-4" />
              {copyState === "copying" ? "Copiando..." : "Copiar roteiro com fonte"}
            </button>
            <a
              href={"data:text/plain;charset=utf-8," + encodeURIComponent(brief)}
              download={"vonix-roteiro-" + story.profileId + ".txt"}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--vx-rule)] px-4 py-2.5 text-sm font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              <Download aria-hidden="true" className="size-4" />
              Baixar roteiro
            </a>
            {plannerAvailable && (
              <a
                href="#planejamento-criativo"
                onClick={(event) => {
                  if (
                    !event.defaultPrevented &&
                    event.button === 0 &&
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.shiftKey &&
                    !event.altKey
                  )
                    onRecommend?.(story.profileId, story.href.slice("/produto/".length));
                }}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
              >
                Montar minha semana criativa <ArrowUpRight aria-hidden="true" className="size-4" />
              </a>
            )}
          </div>
          {copyState === "copied" && (
            <p role="status" className="mt-3 text-xs font-semibold text-[var(--vx-muted)]">
              Roteiro e link oficial copiados.
            </p>
          )}
          {copyState === "failed" && (
            <div className="mt-3">
              <p role="status" className="text-xs font-semibold">
                Cópia automática indisponível. Selecione o roteiro abaixo.
              </p>
              <textarea
                readOnly
                value={brief}
                rows={6}
                aria-label="Roteiro com fonte para copiar"
                onFocus={(event) => event.currentTarget.select()}
                className="mt-2 w-full rounded-lg border border-[var(--vx-rule)] p-3 text-sm focus-visible:outline-2"
              />
            </div>
          )}
        </div>
      </div>
      <p className="border-t border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-3 text-xs leading-[1.6] text-[var(--vx-muted)] sm:px-7">
        Inspiração editorial com fotos do catálogo da Vonix Hair, não publicação de afiliada ou
        testemunho de uso. Não é necessário comprar produtos para se candidatar; nenhum kit, cupom,
        aprovação ou remuneração é garantido.
      </p>
    </section>
  );
}
