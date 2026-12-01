import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Images,
  Sparkles,
} from "lucide-react";
import {
  officialProductReviewCount,
  officialProductVideoReviewCount,
} from "@/components/affiliate-verified-review-preview";
import { Button } from "@/components/ui/button";
import { AffiliateProgramShare } from "@/components/affiliate-program-share";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import reviews from "@/data/reviews.json";
import { vitrine } from "@/lib/store";

export type RecruitmentStatus = "loading" | "open" | "limited" | "closed" | "unavailable";

/**
 * Product photographs are published by the Vonix Hair store itself.
 * This is catalogue imagery, NOT UGC, influencer photography or evidence
 * of an existing affiliate relationship. The links are product sources.
 */
const products = [
  {
    name: "Combo Banana e Mel",
    caption: "Rotina e cuidado capilar",
    slug: "kit-banana-e-mel",
    href: "/produto/kit-banana-e-mel",
    background: "bg-[var(--vx-paper)]",
  },
  {
    name: "Máscara Nutri Repair",
    caption: "Nutrição dos fios",
    slug: "mascara-reparacao-nutri-repair",
    href: "/produto/mascara-reparacao-nutri-repair",
    background: "bg-[var(--vx-paper)]",
  },
  {
    name: "Botox Vonix",
    caption: "Catálogo profissional",
    slug: "botox-vonix",
    href: "/produto/botox-vonix",
    background: "bg-[var(--vx-paper)]",
  },
] as const;

/** Fast first-fold visual preview; all three sources are official store product assets. */
type CatalogItem = {
  name: string;
  caption: string;
  slug: string;
  href: string;
  background: string;
};
const currentChoices = [
  {
    slug: "combo-botox-vonix-nutri-repair",
    caption: "Combinação de cuidados",
    background: "bg-[var(--vx-paper)]",
  },
  {
    slug: "combo-fio-de-luz-completo",
    caption: "Catálogo profissional",
    background: "bg-[var(--vx-paper)]",
  },
  {
    slug: "combo-finalizacao-serum",
    caption: "Finalização e apresentação",
    background: "bg-[var(--vx-paper)]",
  },
];
const currentProducts: CatalogItem[] = currentChoices.flatMap((choice) => {
  const item = vitrine.find((product) => product.slug === choice.slug);
  return item ? [{ ...choice, name: item.name, href: "/produto/" + item.slug }] : [];
});

/** Only photographic media already published alongside CUSTOMER product reviews.
 * Names and media paths are sourced from the actual reviews dataset.
 * This is not affiliate UGC, purchase verification or creator income proof.
 */
const authenticReviewPosters = ["Mariana Andrade", "Ayla Muniz", "Ana Paula"]
  .flatMap((author) =>
    reviews
      .filter((review) => review.slug === "botox-vonix" && review.author === author)
      .slice(0, 1)
      .map((review) => ({
        author: review.author,
        src:
          review.media.type === "video"
            ? "poster" in review.media
              ? review.media.poster
              : null
            : "src" in review.media
              ? review.media.src
              : null,
      })),
  )
  .filter(
    (review): review is { author: string; src: string } =>
      typeof review.src === "string" && review.src.startsWith("/depoimentos/"),
  )
  .map((review) => ({
    ...review,
    thumb: review.src,
  }));

function CatalogCard({ item, featured = false }: { item: CatalogItem; featured?: boolean }) {
  return (
    <a
      href={affiliateStorefrontHref(item.href)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="affiliate-c61-catalog-link"
      className={
        "group flex w-[68vw] max-w-[17.5rem] shrink-0 snap-start min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)] lg:w-auto lg:max-w-none lg:shrink " +
        (featured ? "lg:row-span-2" : "")
      }
      aria-label={item.name + " — conferir produto no catálogo oficial"}
    >
      <picture
        className={
          "flex min-h-0 flex-1 items-center justify-center " +
          item.background +
          (featured
            ? " aspect-[5/4] lg:aspect-auto lg:max-h-[26rem]"
            : " aspect-[5/4] lg:aspect-[5/3]")
        }
      >
        <source srcSet={`/images/products/${item.slug}.webp`} type="image/webp" />
        <img
          src={`/images/products/${item.slug}.jpg`}
          alt={item.name + ", embalagem do produto vendido na loja Vonix Hair"}
          width={640}
          height={640}
          loading="lazy"
          fetchPriority="low"
          decoding="async"
          className="h-full w-full object-contain p-3 transition-transform duration-300  sm:p-5"
        />
      </picture>
      <span className="flex min-w-0 items-center justify-between gap-2 border-t border-[var(--vx-rule)] px-3 py-3 sm:px-4">
        <span className="min-w-0">
          <span className="block text-xs leading-4 text-[var(--vx-muted)] sm:text-xs">
            {item.caption}
          </span>
          <span className="mt-1 block text-xs font-semibold leading-tight text-[var(--vx-ink)] sm:text-sm">
            {item.name}
          </span>
        </span>
        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-[var(--vx-ink)] sm:size-5" />
      </span>
    </a>
  );
}

/**
 * Reference: editorial creator-recruitment layout, not commercial claims
 * from Skence. Always keep the live intake status as source of truth.
 */
export function AffiliateEditorialHero({
  recruitmentStatus,
  onSafePreview,
  sourceLinked = false,
}: {
  recruitmentStatus: RecruitmentStatus;
  sourceLinked?: boolean;
  onSafePreview?: (() => void) | undefined;
}) {
  const isOpen = recruitmentStatus === "open";
  const heroProducts = sourceLinked && currentProducts.length === 3 ? currentProducts : products;
  const previewProducts = [heroProducts[2]!, heroProducts[0]!, heroProducts[1]!];
  const galleryRef = useRef<HTMLDivElement | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoNext, setCanGoNext] = useState(false);
  const [visibleProduct, setVisibleProduct] = useState(1);
  const [mobileCatalogExpanded, setMobileCatalogExpanded] = useState(false);

  const updateGallery = useCallback(() => {
    const gallery = galleryRef.current;
    if (!gallery) return;
    const overflow = gallery.scrollWidth > gallery.clientWidth + 2;
    const maxScroll = Math.max(0, gallery.scrollWidth - gallery.clientWidth);
    const atEnd = gallery.scrollLeft >= maxScroll - 3;
    setCanGoBack(overflow && gallery.scrollLeft > 3);
    setCanGoNext(overflow && !atEnd);
    const first = gallery.querySelector<HTMLElement>('[data-testid="affiliate-c61-catalog-link"]');
    const step = (first?.getBoundingClientRect().width ?? gallery.clientWidth * 0.68) + 12;
    const position =
      atEnd && overflow
        ? products.length
        : Math.min(products.length, 1 + Math.round(gallery.scrollLeft / Math.max(step, 1)));
    setVisibleProduct(Math.max(1, position));
  }, []);

  useEffect(() => {
    const gallery = galleryRef.current;
    if (!gallery) return;
    updateGallery();
    const frame = window.requestAnimationFrame(updateGallery);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateGallery) : null;
    observer?.observe(gallery);
    gallery.querySelectorAll('[data-testid="affiliate-c61-catalog-link"]').forEach((item) => {
      observer?.observe(item);
    });
    window.addEventListener("resize", updateGallery);
    window.addEventListener("load", updateGallery);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", updateGallery);
      window.removeEventListener("load", updateGallery);
    };
  }, [updateGallery, mobileCatalogExpanded]);

  function moveGallery(direction: -1 | 1) {
    const gallery = galleryRef.current;
    if (!gallery) return;
    const first = gallery.querySelector<HTMLElement>('[data-testid="affiliate-c61-catalog-link"]');
    const step = (first?.getBoundingClientRect().width ?? gallery.clientWidth * 0.68) + 12;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    gallery.scrollBy({ left: direction * step, behavior: reduceMotion ? "instant" : "smooth" });
  }

  return (
    <section
      data-testid="vonix-affiliate-hero"
      aria-labelledby="vonix-affiliate-title"
      className="vx-hero overflow-hidden border-b border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-5 sm:py-8 lg:py-10"
    >
      <div className="vx-hero-grid mx-auto grid max-w-7xl min-w-0 items-center gap-3 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,.92fr)] lg:items-start lg:gap-8 xl:gap-12">
        <div className="vx-hero-copy flex min-w-0 flex-col lg:py-0">
          <div
            data-testid="affiliate-c89-hair-editorial"
            className="vx-hero-plate order-1 relative isolate min-h-[16rem] min-w-0 overflow-hidden rounded-[1.6rem] border border-[var(--vx-rule)] bg-[var(--vx-accent)] shadow-none sm:min-h-[19rem] lg:min-h-[21rem] lg:rounded-[1.8rem]"
          >
            <img
              src="/images/categorias/cachos.jpg"
              alt="Fotografia editorial de cabelos da categoria Cachos do catálogo Vonix Hair; não identifica uma afiliada"
              width={480}
              height={480}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              data-testid="affiliate-c94-editorial-photo"
              className="vx-hero-photo absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="vx-hero-photo-overlay"
            />
            <div className="vx-hero-title relative flex min-h-[16rem] flex-col justify-between gap-3 px-4 py-4 text-[var(--vx-on-accent)] sm:min-h-[19rem] sm:gap-4 sm:p-6 lg:min-h-[21rem] lg:gap-3 lg:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--vx-rule)]/55 bg-[var(--vx-ink)]/55 px-3 py-1.5 text-xs font-bold normal-case tracking-normal text-[var(--vx-on-accent)]  sm:px-3.5 sm:py-2">
                  Inscrição gratuita, seleção individual
                </span>
                <span className="rounded-full border border-[var(--vx-rule)]/55 bg-[var(--vx-ink)]/45 px-3 py-1.5 text-xs font-semibold text-[var(--vx-on-accent)]  sm:px-3.5 sm:py-2">
                  Acervo oficial Vonix Hair
                </span>
              </div>
              <div className="max-w-[28rem] lg:max-w-[34rem]">
                <p className="mb-2 text-xs font-bold normal-case tracking-normal text-[var(--vx-on-accent)]/90">
                  Vonix Hair: Programa de afiliadas
                </p>
                <h1
                  id="vonix-affiliate-title"
                  
                  className="font-display text-[clamp(2.1rem,5vw,4.25rem)] leading-[1.05] tracking-tight text-[var(--vx-on-accent)] sm:text-[clamp(2.5rem,5vw,4.25rem)] lg:text-[clamp(2.75rem,3.7vw,3.6rem)]"
                >
                  Seja afiliada{" "}
                  <span className="mt-1 block text-[var(--vx-on-accent)]">Vonix Hair.</span>
                </h1>
                <p className="mt-2 text-sm font-medium leading-snug text-[var(--vx-on-accent)] sm:text-base">
                  Seu jeito de criar. Nossa paixão por cabelos.
                </p>
                <p className="mt-3 text-sm font-semibold text-[var(--vx-on-accent)]">
                  Afiliada aprovada divulga; a Vonix vende e entrega.
                </p>
                <p className="mt-2 text-xs leading-[1.5] text-[var(--vx-on-accent)]/90">
                  Foto editorial do catálogo da loja. Não retrata afiliada nem comprova parceria.
                </p>
              </div>
            </div>
          </div>
          <p className="vx-hero-lede order-5 mt-2 max-w-xl text-sm leading-[1.55] text-[var(--vx-ink)] sm:order-4 sm:mt-3 sm:text-base lg:order-2 lg:mt-2 lg:leading-[1.55]">
            Cria conteúdo sobre cabelos ou quer começar? Não precisa montar portfólio para dar o
            primeiro passo. Apresente seu Instagram à Vonix Hair: candidatura gratuita, sem compra
            obrigatória, com análise individual de cada perfil.
          </p>
          <div
            role="status"
            aria-live="polite"
            data-testid="affiliate-c94-intake-status"
            className="vx-hero-intake order-2 mt-3 mb-0 inline-flex max-w-lg flex-wrap items-center gap-2 self-start rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2 text-xs font-semibold leading-5 text-[var(--vx-ink)] sm:px-4 sm:py-3 lg:order-3 lg:mt-3 lg:mb-0"
          >
            <span
              aria-hidden="true"
              className={
                "vx-status-dot size-2.5 shrink-0 rounded-full " +
                (isOpen
                  ? "bg-[var(--vx-success)]"
                  : recruitmentStatus === "loading"
                    ? "bg-[var(--vx-warning)]"
                    : "bg-[var(--vx-accent)]")
              }
            />
            {isOpen
              ? "Candidaturas abertas para análise"
              : recruitmentStatus === "loading"
                ? "Consultando disponibilidade de inscrição"
                : recruitmentStatus === "limited"
                  ? "Inscrição temporariamente limitada nesta conexão"
                  : recruitmentStatus === "unavailable"
                    ? "Não foi possível consultar a disponibilidade das inscrições"
                    : "Conheça o formulário enquanto as inscrições estão em preparação"}
          </div>
          <div className="vx-hero-actions order-3 mt-2 flex flex-wrap items-center gap-2 lg:order-4 lg:mt-2 lg:gap-3">
            <Button
              asChild
              className="h-auto min-h-12 w-full justify-center whitespace-normal rounded-xl bg-[var(--vx-accent)] px-6 py-3 text-sm font-bold text-[var(--vx-on-accent)] shadow-none transition-colors hover:bg-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)] sm:w-auto"
            >
              <AffiliateApplyLink recruitmentOpen={isOpen} onSafePreview={onSafePreview}>
                {isOpen ? "Quero ser afiliada Vonix" : "Conhecer a inscrição"}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </AffiliateApplyLink>
            </Button>
            {sourceLinked && (
              <a
                href="/consultar-candidatura"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-xs font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Já me inscrevi
                <ArrowRight aria-hidden="true" className="size-4" />
              </a>
            )}
          </div>
          <ul
            data-testid="affiliate-c118-hero-benefits"
            aria-label="Condições e informações da candidatura"
            className="vx-hero-benefits order-4 mt-2 grid min-w-0 grid-cols-2 gap-2 text-[var(--vx-ink)] sm:order-5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 lg:mt-3"
          >
            <li
              data-testid="affiliate-c118-commission"
              className="col-span-2 flex min-w-0 items-center gap-3 rounded-xl border border-[var(--vx-rule-strong)] bg-[var(--vx-accent)] px-3 py-2.5 text-[var(--vx-on-accent)] shadow-none sm:col-span-1 sm:px-4"
            >
              <strong className="shrink-0 font-display text-[2rem] leading-none tabular-nums">
                8%
              </strong>{" "}
              <span className="min-w-0 text-xs font-semibold leading-[1.45] sm:text-xs">
                sobre vendas após aprovação
                <span className="mt-0.5 block text-xs font-normal text-[var(--vx-on-accent)]">
                  Vendas elegíveis e confirmadas
                </span>
                <span className="mt-1 block text-xs font-normal text-[var(--vx-on-accent)]">
                  Exemplo: R$ 100 em vendas elegíveis confirmadas = R$ 8 de comissão.
                </span>
              </span>
            </li>
            {["Sem estoque próprio", "Inscrição gratuita"].map((statement) => (
              <li
                key={statement}
                className="col-span-1 flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-2 py-2 text-center text-xs font-bold leading-tight text-[var(--vx-ink)] shadow-none sm:px-3 sm:text-xs"
              >
                <Check aria-hidden="true" className="size-4 shrink-0 text-[var(--vx-ink)]" />
                {statement}
              </li>
            ))}
          </ul>
          <p className="vx-hero-disclosure order-6 mt-1.5 max-w-lg text-xs leading-[1.5] text-[var(--vx-ink)] sm:text-xs lg:mt-3 lg:leading-[1.7]">
            A candidatura não garante aprovação, benefícios ou vínculo comercial. Não exige estoque
            nem compra de produtos para se candidatar.{" "}
            {!isOpen && (
              <span className="font-semibold text-[var(--vx-ink)]">
                Ao clicar em “Conhecer a inscrição”, você abre apenas uma prévia segura, sem enviar
                dados.
              </span>
            )}{" "}
            <a
              href="#candidatura-etapas"
              className="vx-hero-steps-link font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Entenda as três etapas da candidatura
            </a>
          </p>
          <div className="vx-hero-secondary order-7 mt-2 grid grid-cols-2 items-start gap-x-2 gap-y-1 border-t border-[var(--vx-rule)] pt-2 sm:flex sm:flex-wrap sm:gap-x-3 [&>[data-testid=vonix-c67-public-share]]:col-span-2">
            <Button asChild variant="link" className="h-auto min-h-11 whitespace-normal px-1">
              <a href="#ganhos">
                Conhecer as condições
                <ArrowDownRight aria-hidden="true" className="size-4" />
              </a>
            </Button>
            {sourceLinked && (
              <a
                href="#vitrine-afiliadas"
                className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Montar minha lista de referências
                <ArrowDownRight aria-hidden="true" className="size-4" />
              </a>
            )}
            {sourceLinked && (
              <a
                href="#planejamento-criativo"
                className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Planejar conteúdo da semana <ArrowDownRight aria-hidden="true" className="size-4" />
              </a>
            )}
            <AffiliateProgramShare />
          </div>
        </div>

        <figure
          data-testid="affiliate-c61-hero-catalog"
          className="vx-hero-catalog mx-auto w-full max-w-[540px] min-w-0 lg:max-w-none lg:pl-2 lg:pt-1"
          aria-label="Vitrine de produtos reais do catálogo Vonix Hair"
        >
          <div
            data-testid="affiliate-c98-mobile-catalog-summary"
            className="mb-2 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-2.5 shadow-none sm:p-3 lg:hidden"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                data-testid="affiliate-c128-product-peek"
                aria-hidden="true"
                className="flex shrink-0 -space-x-3 sm:-space-x-3.5"
              >
                {previewProducts.map((item) => (
                  <span
                    key={item.slug}
                    className={
                      "flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--vx-rule)] shadow-none sm:size-12 " +
                      item.background
                    }
                  >
                    <img
                      src={`/images/products/${item.slug}-480.webp`}
                      alt=""
                      width={96}
                      height={96}
                      loading="lazy"
                      decoding="async"
                      className="size-full object-contain p-1"
                    />
                  </span>
                ))}
              </span>
              <button
                type="button"
                data-testid="affiliate-c98-mobile-catalog-toggle"
                aria-expanded={mobileCatalogExpanded}
                aria-controls="affiliate-c98-products-panel"
                onClick={() => setMobileCatalogExpanded((previous) => !previous)}
                className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg py-1 text-left text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]"
              >
                <span className="min-w-0">
                  <strong className="block text-sm font-bold leading-snug">
                    3 produtos do catálogo Vonix
                  </strong>
                  <span className="mt-1 block text-xs leading-snug text-[var(--vx-muted)]">
                    {mobileCatalogExpanded
                      ? "Recolher vitrine"
                      : "Ver a vitrine de produtos (opcional)"}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={
                    "size-5 shrink-0 text-[var(--vx-ink)] transition-transform motion-reduce:transition-none " +
                    (mobileCatalogExpanded ? "rotate-180" : "")
                  }
                />
              </button>
            </div>
            <p className="mt-2 text-xs leading-[1.5] text-[var(--vx-muted)]">
              Imagens de produtos oficiais, não fotografias de afiliadas ou parcerias.
            </p>
          </div>
          <div
            id="affiliate-c98-products-panel"
            data-testid="affiliate-c98-products-panel"
            className={mobileCatalogExpanded ? "block" : "hidden lg:block"}
          >
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <p className="font-display text-xl text-[var(--vx-ink)] sm:text-2xl">
                {sourceLinked
                  ? "Conheça os combos atuais da Vonix"
                  : "Conheça produtos e inspirações Vonix"}
              </p>
              <a
                href={affiliateStorefrontHref("/loja")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
              >
                Ver catálogo <ArrowUpRight aria-hidden="true" className="size-4" />
              </a>
            </div>
            <div
              data-testid="vonix-c83-gallery-toolbar"
              className="mb-3 flex min-w-0 items-center justify-between gap-3 lg:hidden"
            >
              <p
                data-testid="vonix-c73-gallery-swipe-hint"
                className="min-w-0 text-xs font-semibold leading-snug text-[var(--vx-ink)] lg:hidden"
              >
                Deslize para explorar os produtos <span aria-hidden="true">→</span>
              </p>
              <div
                role="group"
                aria-label="Navegação dos produtos Vonix Hair"
                className="flex shrink-0 items-center gap-2"
              >
                <span
                  data-testid="vonix-c83-gallery-position"
                  aria-live="polite"
                  className="min-w-9 text-center text-xs font-bold tabular-nums text-[var(--vx-ink)]"
                >
                  {visibleProduct} / {products.length}
                </span>
                <button
                  type="button"
                  data-testid="vonix-c83-gallery-back"
                  aria-label="Ver produtos anteriores"
                  disabled={!canGoBack}
                  onClick={() => moveGallery(-1)}
                  className="grid size-11 place-items-center rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] text-[var(--vx-ink)] transition-colors hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </button>
                <button
                  type="button"
                  data-testid="vonix-c83-gallery-next"
                  aria-label="Ver próximos produtos"
                  disabled={!canGoNext}
                  onClick={() => moveGallery(1)}
                  className="grid size-11 place-items-center rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] text-[var(--vx-ink)] transition-colors hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowRight aria-hidden="true" className="size-5" />
                </button>
              </div>
            </div>
            <div
              ref={galleryRef}
              onScroll={updateGallery}
              role="region"
              tabIndex={0}
              aria-label="Vitrine de três produtos reais Vonix Hair, deslize horizontalmente para explorar no celular"
              data-testid="vonix-c73-hero-products-region"
              className="-mx-5 flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-5 pb-3 scroll-px-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] sm:mx-0 sm:px-0 lg:grid lg:grid-cols-[1.03fr_.97fr] lg:grid-rows-[repeat(2,minmax(0,1fr))] lg:gap-3 lg:overflow-visible lg:pb-0"
            >
              <CatalogCard item={heroProducts[0]!} featured />
              <CatalogCard item={heroProducts[1]!} />
              <CatalogCard item={heroProducts[2]!} />
            </div>
            <figcaption className="mt-4 text-xs leading-relaxed text-[var(--vx-ink)]">
              Fotos reais dos produtos à venda na loja oficial. Não são imagens de afiliadas,
              campanhas com criadoras ou prova de resultados.{" "}
              <a
                href="#conheca-a-vonix"
                className="font-semibold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]"
              >
                Conhecer a marca por trás da seleção
              </a>
            </figcaption>
          </div>
          {officialProductReviewCount > 0 && (
            <a
              href="#avaliacoes-rapidas"
              data-testid="vonix-c78-real-review-cta"
              className="group mt-2 flex min-h-14 items-center gap-2 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2 text-left text-[var(--vx-ink)] shadow-none transition-colors hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)] lg:mt-4 lg:min-h-16 lg:gap-3 lg:px-4 lg:py-3"
            >
              {!sourceLinked && authenticReviewPosters.length === 3 ? (
                <span
                  data-testid="affiliate-c128-authentic-review-mosaic"
                  aria-hidden="true"
                  className="flex shrink-0 -space-x-3.5 sm:-space-x-3"
                >
                  {authenticReviewPosters.map((review) => (
                    <img
                      key={review.author}
                      src={review.thumb}
                      data-original-source={review.src}
                      alt=""
                      width={80}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="size-8 rounded-lg border-2 border-[var(--vx-rule)] bg-[var(--vx-paper)] object-cover shadow-none sm:size-10"
                    />
                  ))}
                </span>
              ) : (
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--vx-paper)] text-[var(--vx-ink)]">
                  <Images aria-hidden="true" className="size-6" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <strong className="block text-sm font-bold leading-snug">
                  {officialProductReviewCount} avaliações de clientes no catálogo Vonix
                </strong>
                <span className="mt-1 block text-xs leading-snug text-[var(--vx-muted)]">
                  São {officialProductVideoReviewCount} vídeos e{" "}
                  {officialProductReviewCount - officialProductVideoReviewCount} foto de clientes —
                  não são depoimentos de afiliadas.
                </span>
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="size-5 shrink-0 text-[var(--vx-ink)] transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </a>
          )}
        </figure>
      </div>
    </section>
  );
}
