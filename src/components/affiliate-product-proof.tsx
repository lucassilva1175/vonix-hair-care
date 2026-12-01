import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { ArrowUpRight, ChevronDown, MessageSquareQuote } from "lucide-react";
import { useEffect, useRef } from "react";
import storeReviews from "@/data/reviews.json";

/**
 * Single source of truth is the public store review dataset. Never invent
 * a reviewer, pair an unrelated video with a quote, or claim that these
 * product comments prove affiliate-program participation or earnings.
 */
const monthFormatter = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const customerComments = storeReviews
  .filter((review) => review.slug === "botox-vonix")
  .map((review) => {
    const base = {
      name: review.author,
      month: monthFormatter.format(new Date(review.date + "T12:00:00Z")),
      quote: review.comment,
    };
    if (review.media.type === "video") {
      if (!("poster" in review.media) || typeof review.media.poster !== "string") return null;
      return {
        ...base,
        mediaType: "video" as const,
        mediaSrc: review.media.src,
        poster: review.media.poster,
      };
    }
    if (review.media.type === "image") {
      return { ...base, mediaType: "image" as const, mediaSrc: review.media.src, poster: null };
    }
    return null;
  })
  .filter((review): review is NonNullable<typeof review> => review !== null);

/** Factual product proof close to the opening, without inventing creator proof. */
export function AffiliateProductProof() {
  const fullReviewsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    // Links can be followed safely once React has attached the hash/click listeners.
    const detailsNode = fullReviewsRef.current;
    detailsNode?.setAttribute("data-interactive", "true");
    const openForHash = () => {
      if (window.location.hash === "#avaliacoes-produtos" && detailsNode) detailsNode.open = true;
    };
    let frame = 0;
    const openForPreviewLink = (event: MouseEvent) => {
      const element = event.target;
      const link =
        element instanceof Element
          ? element.closest<HTMLAnchorElement>('a[href="#avaliacoes-produtos"]')
          : null;
      if (
        !link ||
        !detailsNode ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      detailsNode.open = true;
      const author = link.dataset["reviewAuthor"];
      if (!author) return;
      const target = Array.from(
        detailsNode.querySelectorAll<HTMLElement>("[data-review-card-author]"),
      ).find((card) => card.dataset["reviewCardAuthor"] === author);
      if (!target) return;
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (!target.isConnected || !detailsNode.open) return;
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ block: "center", behavior: "instant" });
      });
    };
    const reviewVideos = () =>
      Array.from(
        document.querySelectorAll<HTMLVideoElement>(
          '[data-testid="affiliate-c107-review-video"], [data-testid="affiliate-c62-customer-video"]',
        ),
      );
    const pausePlaying = (except?: HTMLVideoElement) => {
      for (const video of reviewVideos()) {
        if (video !== except && !video.paused) video.pause();
      }
    };
    const onPlay = (event: Event) => {
      const player = event.target;
      if (player instanceof HTMLVideoElement && reviewVideos().includes(player))
        pausePlaying(player);
    };
    const onToggle = () => {
      if (detailsNode?.open) return;
      detailsNode?.querySelectorAll<HTMLVideoElement>("video").forEach((video) => {
        if (!video.paused) video.pause();
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") pausePlaying();
    };
    openForHash();
    window.addEventListener("hashchange", openForHash);
    document.addEventListener("click", openForPreviewLink);
    document.addEventListener("play", onPlay, true);
    document.addEventListener("visibilitychange", onVisibility);
    detailsNode?.addEventListener("toggle", onToggle);
    return () => {
      detailsNode?.removeAttribute("data-interactive");
      window.removeEventListener("hashchange", openForHash);
      document.removeEventListener("click", openForPreviewLink);
      document.removeEventListener("play", onPlay, true);
      document.removeEventListener("visibilitychange", onVisibility);
      detailsNode?.removeEventListener("toggle", onToggle);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section
      id="avaliacoes-produtos"
      aria-labelledby="vonix-product-reviews-title"
      data-testid="vonix-c53-real-product-reviews"
      className="scroll-mt-40 border-y border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-8 sm:py-11"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid items-end gap-4 border-b border-[var(--vx-rule)] pb-5 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="text-sm font-semibold text-[var(--vx-ink)]">
              Avaliações publicadas no catálogo oficial
            </p>
            <h2
              id="vonix-product-reviews-title"
              className="mt-2 max-w-3xl font-display text-3xl leading-tight text-[var(--vx-ink)] sm:text-4xl"
            >
              Produtos que já têm histórias.{" "}
              <span className="not-italic text-[var(--vx-ink)]">A sua ainda pode começar.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--vx-ink)] sm:text-base">
              Estes comentários foram publicados por clientes sobre o Botox Vonix na loja oficial.{" "}
              <strong className="font-semibold">Não são depoimentos de afiliadas</strong> ou
              resultados de quem participa do programa.
            </p>
          </div>
          <a
            href={affiliateStorefrontHref("/produto/botox-vonix")}
            className="inline-flex min-h-12 items-center gap-2 self-start font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 lg:self-end"
          >
            Conferir avaliações na loja
            <ArrowUpRight aria-hidden="true" className="size-5 shrink-0" />
          </a>
        </div>

        <details
          ref={fullReviewsRef}
          data-testid="affiliate-c93-review-disclosure"
          className="group mt-5 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)]/95 shadow-none"
        >
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)] [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[var(--vx-ink)] sm:text-base">
                Ver as {customerComments.length} avaliações completas
              </span>
              <span className="mt-1 block text-xs leading-5 text-[var(--vx-muted)]">
                As mesmas quatro avaliações da prévia · 3 vídeos e 1 foto, não oito depoimentos
                diferentes
              </span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className="size-5 shrink-0 text-[var(--vx-ink)] transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="border-t border-[var(--vx-rule)] px-4 pb-6 pt-3 sm:px-6">
            <div className="mt-4 grid gap-5 lg:grid-cols-[.78fr_1.22fr] lg:gap-7">
              <figure className="flex min-w-0 flex-col overflow-hidden rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)]">
                <picture className="block min-h-0 flex-1 bg-[var(--vx-surface)]">
                  <source srcSet="/images/products/botox-vonix.webp" type="image/webp" />
                  <img
                    src="/images/products/botox-vonix.jpg"
                    alt="Embalagem oficial do Botox Vonix sem formol, produto do catálogo Vonix Hair"
                    width={768}
                    height={768}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[5/4] w-full object-contain p-5 sm:p-7 lg:aspect-square"
                  />
                </picture>
                <figcaption className="border-t border-[var(--vx-rule)] px-6 py-4">
                  <p className="font-display text-xl text-[var(--vx-ink)]">Botox Vonix</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--vx-ink)]">
                    Fotografia do produto comercializado pela Vonix Hair; não retrata candidatas.
                  </p>
                </figcaption>
              </figure>

              <div className="grid min-w-0 gap-3">
                {customerComments.map(({ name, month, quote, mediaType, mediaSrc, poster }) => (
                  <blockquote
                    key={name}
                    tabIndex={-1}
                    data-review-card-author={name}
                    className="scroll-mt-36 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] gap-4 rounded-[1.3rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:px-6"
                  >
                    {mediaType === "video" ? (
                      <video
                        data-testid="affiliate-c62-customer-video"
                        className="aspect-[3/4] w-full min-w-0 self-start rounded-xl bg-[var(--vx-ink)] object-contain"
                        controls
                        preload="none"
                        playsInline
                        poster={poster ?? undefined}
                        aria-label={
                          "Vídeo publicado na loja junto à avaliação sobre Botox Vonix de " + name
                        }
                      >
                        <source src={mediaSrc} type="video/mp4" />
                        Seu navegador não reproduz este vídeo. Consulte o link da avaliação na loja.
                      </video>
                    ) : (
                      <img
                        data-testid="affiliate-c86-customer-photo"
                        src={mediaSrc}
                        alt={"Foto publicada junto à avaliação de " + name + " sobre Botox Vonix"}
                        width={160}
                        height={220}
                        loading="lazy"
                        decoding="async"
                        className="aspect-[3/4] w-full min-w-0 self-start rounded-xl bg-[var(--vx-ink)] object-cover"
                      />
                    )}
                    <div className="flex min-w-0 flex-col justify-between">
                      <div>
                        <p className="inline-flex items-start gap-2 text-xs font-semibold leading-relaxed text-[var(--vx-ink)]">
                          <MessageSquareQuote
                            aria-hidden="true"
                            className="mt-px size-4 shrink-0"
                          />
                          {mediaType === "video"
                            ? "Comentário publicado no produto"
                            : "Avaliação de produto com foto"}
                        </p>
                        <p className="mt-3 font-display text-lg leading-snug text-[var(--vx-ink)] sm:text-2xl">
                          “{quote}”
                        </p>
                      </div>
                      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--vx-rule)] pt-3">
                        <span className="text-sm font-semibold text-[var(--vx-ink)]">{name}</span>
                        <span className="text-xs text-[var(--vx-muted)]">Cliente · {month}</span>
                      </footer>
                    </div>
                  </blockquote>
                ))}
              </div>
            </div>

            <p className="mt-6 max-w-4xl text-xs leading-6 text-[var(--vx-ink)]">
              Os três vídeos, a foto e os comentários escritos estão associados às avaliações de
              produto publicadas na loja. O comentário não é uma transcrição integral do áudio.
              Estes comentários documentam experiências com produtos da Vonix Hair. Eles não
              representam renda, vendas, comissões ou participação no programa de afiliadas. A
              candidatura é gratuita, passa por seleção e não garante parceria.
            </p>
          </div>
        </details>
      </div>
    </section>
  );
}
