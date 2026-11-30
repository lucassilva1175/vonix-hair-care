import { useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, MessageCircleMore, PlayCircle, X } from "lucide-react";
import reviews from "@/data/reviews.json";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";

/**
 * Genuine published PRODUCT reviews only. Preserve the author, comment and
 * original photo/video poster together; never imply these people are affiliates,
 * purchases were verified or their income is known.
 */
const reviewedAuthors = ["Mariana Andrade", "Ayla Muniz", "Fernanda Assis", "Ana Paula"] as const;
const productReviews = reviews.filter((review) => review.slug === "botox-vonix");
const selectedReviews = reviewedAuthors.flatMap((author) =>
  productReviews.filter(
    (review) =>
      review.author === author &&
      (review.media.type === "image" ||
        (review.media.type === "video" && typeof review.media.poster === "string")),
  ),
);

export function AffiliateCustomerVoiceTeaser({
  recruitmentOpen = false,
  onSafePreview,
}: { recruitmentOpen?: boolean; onSafePreview?: (() => void) | undefined } = {}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [videoOpen, setVideoOpen] = useState(false);
  const [mobileProofExpanded, setMobileProofExpanded] = useState(false);
  const videoTriggerRef = useRef<HTMLButtonElement>(null);
  const selected = selectedReviews[selectedIndex] ?? selectedReviews[0];
  if (!selected || selectedReviews.length !== reviewedAuthors.length) return null;

  const imageSrc = selected.media.type === "video" ? selected.media.poster : selected.media.src;
  const imageAlt =
    (selected.media.type === "video"
      ? "Imagem de prévia do vídeo publicado junto à avaliação de "
      : "Foto publicada junto à avaliação de ") +
    selected.author +
    " sobre Botox Vonix";

  return (
    <aside
      data-testid="affiliate-c101-customer-voice"
      aria-labelledby="affiliate-c101-title"
      className="border-b border-[var(--vx-rule)] bg-[var(--vx-paper)] px-5 py-2.5 text-[var(--vx-ink)] sm:py-6"
    >
      <button
        type="button"
        data-testid="affiliate-c116-mobile-proof-toggle"
        aria-expanded={mobileProofExpanded}
        aria-controls="affiliate-c116-proof-content"
        onClick={() => {
          setMobileProofExpanded((expanded) => !expanded);
          // Closing the panel must unmount a potentially playing video.
          setVideoOpen(false);
          setSelectedIndex(0);
        }}
        className="mx-auto flex min-h-[6.5rem] w-full max-w-5xl items-center gap-3 rounded-[1.15rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2.5 text-left shadow-none transition-colors hover:border-[var(--vx-rule-strong)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)] sm:hidden"
      >
        <span
          data-testid="affiliate-c116-mobile-review-poster"
          aria-hidden="true"
          style={{ backgroundImage: `url("${imageSrc}")` }}
          className="block size-[4.5rem] shrink-0 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] bg-contain bg-center bg-no-repeat"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
            Avaliações reais de produtos
          </span>
          <span
            data-testid="affiliate-c121-real-review-quote"
            className="mt-0.5 block line-clamp-2 font-display text-[15px] leading-[1.25] text-[var(--vx-ink)]"
          >
            “{selected.comment}”
          </span>
          <span
            data-testid="affiliate-c121-review-credit"
            className="mt-1 block truncate text-xs font-bold leading-snug text-[var(--vx-ink)]"
          >
            {selected.author} · cliente
          </span>
          <span className="mt-1 block text-xs leading-snug text-[var(--vx-ink)]">
            {mobileProofExpanded
              ? "Recolher comentários e vídeos de clientes"
              : `Ver ${selectedReviews.length} avaliações de produto com fotos e vídeos`}
          </span>
          <span className="mt-1 block text-xs leading-snug text-[var(--vx-muted)]">
            Opiniões sobre produtos, não relatos de afiliadas
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={
            "size-5 shrink-0 text-[var(--vx-ink)] transition-transform motion-reduce:transition-none " +
            (mobileProofExpanded ? "rotate-180" : "")
          }
        />
      </button>
      <div
        id="affiliate-c116-proof-content"
        data-testid="affiliate-c116-proof-content"
        className={
          "mx-auto max-w-5xl min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-4 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-2.5 sm:grid sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6 sm:px-5 sm:py-4 " +
          (mobileProofExpanded ? "mt-3 grid" : "hidden")
        }
      >
        <div className="relative min-w-0">
          <a
            href="#avaliacoes-produtos"
            data-review-author={selected.author}
            aria-label={"Ver avaliação completa de " + selected.author + " sobre Botox Vonix"}
            className="block overflow-hidden rounded-xl bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
          >
            <img
              data-testid="affiliate-c106-review-image"
              src={imageSrc}
              alt={imageAlt}
              width={240}
              height={300}
              loading="lazy"
              decoding="async"
              className="aspect-[3/4] w-full object-contain"
            />
          </a>
          {selected.media.type === "video" && (
            <button
              ref={videoTriggerRef}
              type="button"
              data-testid="affiliate-c107-video-toggle"
              aria-label={
                (videoOpen ? "Fechar" : "Assistir") +
                " vídeo da avaliação de produto de " +
                selected.author
              }
              aria-expanded={videoOpen}
              aria-controls={videoOpen ? "affiliate-c107-video-region" : undefined}
              onClick={() => setVideoOpen((open) => !open)}
              className="absolute bottom-1.5 right-1.5 grid size-11 place-items-center rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)]/95 text-[var(--vx-ink)] shadow-none transition-colors hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]"
            >
              {videoOpen ? (
                <X aria-hidden="true" className="size-5" />
              ) : (
                <PlayCircle aria-hidden="true" className="size-6" />
              )}
            </button>
          )}
        </div>
        <div id="affiliate-c106-review-panel" className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold leading-4 text-[var(--vx-ink)]">
            <MessageCircleMore aria-hidden="true" className="size-4 shrink-0" />
            Comentários da loja · Botox Vonix
          </p>
          <h2
            id="affiliate-c101-title"
            className="mt-1 font-display text-lg leading-tight text-[var(--vx-ink)] sm:text-xl"
          >
            Conheça experiências reais com o produto.
          </h2>
          <figure className="mt-1.5">
            <blockquote
              data-testid="affiliate-c106-active-comment"
              aria-live="polite"
              aria-atomic="true"
              className="text-sm font-medium leading-[1.45] text-[var(--vx-ink)]"
            >
              “{selected.comment}”
            </blockquote>
            <figcaption
              data-testid="affiliate-c106-active-author"
              className="mt-1 text-xs font-semibold text-[var(--vx-ink)]"
            >
              {selected.author} · avaliação publicada no catálogo
            </figcaption>
          </figure>
          <p className="mt-2 text-xs leading-[1.55] text-[var(--vx-muted)]">
            Avaliações de produto, não depoimentos de afiliadas. Não comprovam compra verificada,
            participação no programa ou ganhos.
          </p>
          <div className="mt-3 min-w-0 border-t border-[var(--vx-rule)] pt-3 sm:pt-4">
            <p className="text-xs font-semibold text-[var(--vx-ink)]">
              Explore as quatro avaliações do mesmo produto:
            </p>
            <div
              role="group"
              aria-label="Selecionar avaliações de clientes sobre Botox Vonix"
              data-testid="affiliate-c106-review-choices"
              className="mt-2 grid grid-cols-4 gap-1.5 sm:gap-2"
            >
              {selectedReviews.map((review, index) => (
                <button
                  key={review.author}
                  type="button"
                  aria-label={"Ver avaliação de produto de " + review.author}
                  aria-controls="affiliate-c106-review-panel"
                  aria-pressed={selectedIndex === index}
                  onClick={() => {
                    setVideoOpen(false);
                    setSelectedIndex(index);
                  }}
                  data-testid="affiliate-c106-review-choice"
                  className={
                    "min-h-11 min-w-0 rounded-lg border px-1.5 py-2 text-center text-xs font-semibold leading-snug transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] sm:px-3 sm:text-xs " +
                    (selectedIndex === index
                      ? "border-[var(--vx-rule-strong)] bg-[var(--vx-accent)] text-[var(--vx-on-accent)]"
                      : "border-[var(--vx-rule)] bg-[var(--vx-surface)] text-[var(--vx-ink)] hover:bg-[var(--vx-paper)]")
                  }
                >
                  <span
                    aria-hidden="true"
                    className="mx-auto mb-1.5 block aspect-square w-full max-w-16 rounded-md bg-[var(--vx-paper)] bg-contain bg-center bg-no-repeat"
                    style={{
                      backgroundImage: `url("${review.media.type === "video" ? review.media.poster : review.media.src}")`,
                    }}
                  />
                  <span className="block">
                    {review.author === "Mariana Andrade"
                      ? "Mariana"
                      : review.author === "Fernanda Assis"
                        ? "Fernanda"
                        : review.author}
                  </span>
                  <span className="mt-1 block text-xs font-medium">
                    {review.media.type === "video" ? "Vídeo" : "Foto"}
                  </span>
                </button>
              ))}
            </div>
            <nav
              aria-label="Ações relacionadas à avaliação de produto"
              className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-0"
            >
              <a
                href="#avaliacoes-produtos"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                Ver as {productReviews.length} avaliações completas
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
              </a>
              <AffiliateApplyLink
                recruitmentOpen={recruitmentOpen}
                onSafePreview={onSafePreview}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                {recruitmentOpen ? "Ir à inscrição" : "Abrir prévia segura"}
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
              </AffiliateApplyLink>
            </nav>
          </div>
        </div>
        {videoOpen && selected.media.type === "video" && (
          <div
            id="affiliate-c107-video-region"
            data-testid="affiliate-c107-video-region"
            className="col-span-2 min-w-0 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] px-3 py-3 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="max-w-xl text-xs leading-relaxed text-[var(--vx-ink)]">
                Vídeo publicado junto à avaliação de {selected.author} sobre Botox Vonix. É uma
                avaliação de produto, não um depoimento de afiliada.
              </p>
              <button
                type="button"
                onClick={() => {
                  setVideoOpen(false);
                  videoTriggerRef.current?.focus();
                }}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]"
              >
                <X aria-hidden="true" className="size-4" /> Fechar vídeo
              </button>
            </div>
            <video
              key={selected.media.src}
              data-testid="affiliate-c107-review-video"
              aria-label={"Vídeo publicado com a avaliação de produto de " + selected.author}
              controls
              playsInline
              preload="none"
              poster={selected.media.poster}
              src={selected.media.src}
              className="mx-auto block aspect-video max-h-[65vh] w-full max-w-[42rem] rounded-lg bg-[var(--vx-ink)] object-contain"
            >
              Seu navegador não permite reproduzir este vídeo. Veja a avaliação no catálogo.
            </video>
          </div>
        )}
      </div>
    </aside>
  );
}
