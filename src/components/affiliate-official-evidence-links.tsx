import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { AffiliateStorefrontProof } from "@/components/affiliate-storefront-proof";
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  EDITORIAL_REFERENCE_LIMIT,
  editorialReferenceDownload,
  moveEditorialReference,
  resolveEditorialReferences,
  toggleEditorialReference,
} from "@/lib/affiliate-editorial-references";
import { affiliateSearchTerms, matchesAffiliateSearch } from "@/lib/affiliate-catalog-search";
import {
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
  Download,
  Bookmark,
  Check,
  Film,
  Images,
  MessageSquareText,
  Search,
  Star,
} from "lucide-react";
import { getProduct, isProOnly, OUT_OF_STOCK, vitrine } from "@/lib/store";
import { AffiliateProductImage } from "@/components/affiliate-product-image";
import { affiliateCatalogPhotoSources } from "@/lib/affiliate-catalog-photos";
import { canPrepareStarterProduct } from "@/components/affiliate-starter-week";
import { SOLD } from "@/lib/sales";
import publishedMedia from "@/data/provas-em-video.json";
import reviews from "@/data/reviews.json";
import packagingImages from "@/data/sacolinhas.json";
import { trackAffiliateFunnel } from "@/lib/affiliate-funnel";
import { summarizeAffiliateProductReviews } from "@/lib/affiliate-review-summary";
import { affiliateInstitutionalEvidence } from "@/lib/affiliate-brand-evidence";

/** Public release fallback: link to first-party source pages, do not republish
 * customer names, quotes, thumbnails, or video files until rights are documented. */
const videoProducts = [
  { slug: "kit-banana-e-mel", idea: "Apresente uma rotina de cuidados com shampoo e máscara." },
  {
    slug: "botox-vonix",
    idea: "Explore a embalagem e explique como consultar as instruções oficiais.",
  },
  {
    slug: "progressiva-fio-de-luz",
    idea: "Mostre a linha profissional e incentive a leitura das orientações de uso.",
  },
  { slug: "kit-desmaia", idea: "Crie um roteiro sobre as etapas de uma rotina capilar." },
  { slug: "kit-monovonix", idea: "Mostre os produtos da linha e suas apresentações." },
  { slug: "kit-cachos", idea: "Inspire um conteúdo sobre a rotina de cuidados com cachos." },
] as const;

// Additional first-party catalog pages, not customer media republication.
const additionalVideoProducts = [
  {
    slug: "shampoo-fio-de-luz-anti-residuo",
    idea: "Mostre a apresentação e as instruções oficiais da linha.",
  },
  {
    slug: "botox-vonix-matizador",
    idea: "Apresente a versão matizadora e oriente a leitura do rótulo.",
  },
  { slug: "botox-line", idea: "Explore a embalagem e a página de informações." },
  { slug: "botox-line-matizador", idea: "Mostre as apresentações disponíveis no catálogo." },
  {
    slug: "mascara-efeito-teia-desmaia-cabelo",
    idea: "Crie um roteiro de apresentação da máscara.",
  },
  {
    slug: "shampoo-hidratante-desmaia-cabelo",
    idea: "Apresente o shampoo e os cuidados indicados na loja.",
  },
  { slug: "shampoo-monovonix", idea: "Mostre a apresentação do shampoo da linha." },
  { slug: "mascara-monovonix", idea: "Explore a apresentação da máscara e as instruções de uso." },
] as const;

// Product sales are first-party catalog data, not affiliate sales or earnings.
const marketEvidence = [
  "progressiva-fio-de-luz",
  "shampoo-fio-de-luz-anti-residuo",
  "botox-vonix",
].flatMap((slug) => {
  const product = vitrine.find((item) => item.slug === slug);
  const units = SOLD[slug] ?? 0;
  return product && Number.isSafeInteger(units) && units > 0
    ? [{ slug, name: product.name, units }]
    : [];
});

export function AffiliateOfficialEvidenceLinks({
  variant,
  referenceSelection,
  onPlanProduct,
  onPrepareProduct,
}: {
  variant: "teaser" | "preview" | "reviews" | "videos";
  referenceSelection?: readonly [string[], Dispatch<SetStateAction<string[]>>];
  onPlanProduct?: (slug: string) => void;
  onPrepareProduct?: ((slug: string) => void) | undefined;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const selectedReferences = referenceSelection?.[0] ?? [];
  const selectedItems = resolveEditorialReferences(selectedReferences);
  const selectedCount = selectedItems.length;
  const referenceDownload = editorialReferenceDownload(selectedReferences);
  const [expanded, setExpanded] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(12);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [currentOnly, setCurrentOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [order, setOrder] = useState<"featured" | "videos" | "name">("featured");
  const [packagingView, setPackagingView] = useState(false);
  const [failedPackaging, setFailedPackaging] = useState<string[]>([]);
  const [photoAttempts, setPhotoAttempts] = useState<Record<string, number>>({});
  const videos = variant === "videos";
  const compact = variant === "teaser";
  const id =
    variant === "preview" || compact
      ? "avaliacoes-rapidas"
      : variant === "reviews"
        ? "avaliacoes-produtos"
        : videos
          ? "catalogo-em-video"
          : undefined;
  const { allProducts, orderedProducts, featuredProducts, categories } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const media of publishedMedia) {
      for (const slug of new Set(media.slugs)) counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
    const currentSlugs = new Set(vitrine.map((item) => item.slug));
    const catalogProducts = (items: readonly { slug: string; idea: string }[]) =>
      items.flatMap(({ slug, idea }) => {
        const product = getProduct(slug);
        const count = counts.get(slug) ?? 0;
        return product && !OUT_OF_STOCK.has(slug) && count > 0
          ? [
              {
                slug,
                name: product.name,
                category: product.categoryLabel,
                count,
                current: currentSlugs.has(slug),
                idea,
                professional: isProOnly(slug),
                // The official Kit Monovonix bag shows different label colors than the
                // current product photo. Keep the catalog photo until the brand confirms it.
                packaging:
                  slug === "kit-monovonix"
                    ? undefined
                    : (packagingImages as Record<string, string>)[slug],
              },
            ]
          : [];
      });
    const products = catalogProducts(videoProducts);
    // Automatically discover eligible first-party associations, while retaining editorial ordering.
    const knownSlugs = new Set<string>(
      [...videoProducts, ...additionalVideoProducts].map(({ slug }) => slug),
    );
    const discovered = [...new Set(publishedMedia.flatMap((media) => media.slugs))]
      .filter((slug) => !knownSlugs.has(slug) && /^[a-z0-9-]+$/.test(slug))
      .map((slug) => ({
        slug,
        idea: "Consulte a apresentação e as orientações oficiais antes de criar seu conteúdo.",
      }));
    const additionalProducts = catalogProducts([...additionalVideoProducts, ...discovered]);
    const allProducts = [...products, ...additionalProducts];
    // Current catalog first; stable editorial order within each group.
    // Historical official demonstrations remain accessible in the expanded library.
    const orderedProducts = [
      ...allProducts.filter((product) => product.current),
      ...allProducts.filter((product) => !product.current),
    ];
    const featuredProducts = orderedProducts.slice(0, 6);
    const categories = [...new Set(allProducts.map((product) => product.category))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    );
    return { allProducts, orderedProducts, featuredProducts, categories };
  }, []);
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const nextFocusIndex = useRef<number | null>(null);
  useEffect(() => {
    const index = nextFocusIndex.current;
    nextFocusIndex.current = null;
    if (index !== null) {
      gridRef.current?.querySelectorAll<HTMLAnchorElement>("article > a")[index]?.focus();
    }
  }, [visibleLimit]);
  const currentCount = allProducts.filter((product) => product.current).length;
  const selectedVideoCount = allProducts.filter((product) =>
    selectedReferences.includes(product.slug),
  ).length;
  const searching = Boolean(
    affiliateSearchTerms(query).length ||
    category ||
    currentOnly ||
    savedOnly ||
    order !== "featured",
  );
  const filteredProducts = searching
    ? orderedProducts.filter(
        (product) =>
          (!currentOnly || product.current) &&
          (!savedOnly || selectedReferences.includes(product.slug)) &&
          (!category || product.category === category) &&
          matchesAffiliateSearch(product.name + " " + product.category + " " + product.slug, query),
      )
    : expanded
      ? orderedProducts
      : featuredProducts;
  const matchingProducts =
    order === "featured"
      ? filteredProducts
      : [...filteredProducts].sort((a, b) =>
          order === "videos"
            ? b.count - a.count || a.name.localeCompare(b.name, "pt-BR")
            : a.name.localeCompare(b.name, "pt-BR"),
        );
  const visibleProducts = matchingProducts.slice(0, visibleLimit);
  const currentFeatured = featuredProducts.filter((product) => product.current).slice(0, 3);
  const summary = summarizeAffiliateProductReviews(reviews, "botox-vonix");
  const reviewCount = summary.count;
  const reviewMedia = reviews.filter((review) => review.slug === "botox-vonix");
  const videoReviewCount = reviewMedia.filter((review) => review.media.type === "video").length;
  const photoReviewCount = reviewMedia.filter((review) => review.media.type === "image").length;
  const ratingLabel = summary.average?.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <section
      id={id}
      data-testid={"affiliate-c156-source-" + variant}
      className={
        compact
          ? "scroll-mt-32 bg-[var(--vx-surface)] px-5 py-5 sm:py-8"
          : "scroll-mt-32 border-y border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-8 sm:py-12"
      }
      aria-label={
        videos ? "Demonstrações no catálogo oficial" : "Avaliações de produtos na loja oficial"
      }
    >
      <div className="mx-auto max-w-6xl rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[var(--vx-paper)] text-[var(--vx-ink)]">
            {videos ? <Film aria-hidden="true" /> : <MessageSquareText aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
              Direto da loja Vonix Hair
            </p>
            <h2 className="mt-1 font-display text-xl text-[var(--vx-ink)] sm:text-2xl">
              {videos
                ? "Inspire-se com os produtos em ação"
                : compact
                  ? "Uma marca real para seu próximo conteúdo"
                  : "Conheça as avaliações de quem usa Vonix"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">
              {videos
                ? "Encontre ideias de conteúdo por produto e veja as demonstrações na loja oficial. A vitrine atual aparece primeiro; materiais de linhas anteriores continuam disponíveis. São demonstrações de produto, não resultados de afiliadas."
                : compact
                  ? "Conheça o catálogo, a história da marca e as avaliações de clientes sobre produtos — não depoimentos de afiliadas nem promessa de ganhos."
                  : "Confira as avaliações de produto na página oficial do Botox Vonix. São opiniões de clientes sobre produtos, não depoimentos de afiliadas nem promessa de ganhos."}
            </p>
          </div>
        </div>
        {videos ? (
          <>
            <div className="mt-5 grid gap-3 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 sm:grid-cols-[1fr_auto] sm:p-4">
              <div className="min-w-0">
                <label
                  htmlFor="affiliate-media-search"
                  className="block text-xs font-bold text-[var(--vx-ink)]"
                >
                  Encontre inspirações por produto
                </label>
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3">
                  <Search aria-hidden="true" className="size-4 shrink-0 text-[var(--vx-muted)]" />
                  <input
                    ref={searchRef}
                    id="affiliate-media-search"
                    type="search"
                    value={query}
                    maxLength={80}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setVisibleLimit(12);
                    }}
                    placeholder="Ex.: cachos, Botox, shampoo"
                    className="min-h-12 w-full min-w-0 bg-transparent text-sm text-[var(--vx-ink)] focus-visible:outline-2"
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="affiliate-media-category"
                  className="block text-xs font-bold text-[var(--vx-ink)]"
                >
                  Categoria do catálogo
                </label>
                <select
                  id="affiliate-media-category"
                  value={category}
                  onChange={(event) => {
                    setCategory(event.target.value);
                    setVisibleLimit(12);
                  }}
                  className="mt-2 min-h-12 w-full max-w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm text-[var(--vx-ink)] focus-visible:outline-2"
                >
                  <option value="">Todas as categorias</option>
                  {categories.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button
                  type="button"
                  aria-pressed={currentOnly}
                  onClick={() => {
                    setCurrentOnly((value) => !value);
                    setVisibleLimit(12);
                  }}
                  className="min-h-11 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)] aria-pressed:border-[var(--vx-rule-strong)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Somente vitrine atual ({currentCount})
                </button>
                {referenceSelection && (
                  <button
                    type="button"
                    aria-pressed={savedOnly}
                    onClick={() => {
                      setSavedOnly((value) => !value);
                      setVisibleLimit(12);
                    }}
                    className="min-h-11 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)] aria-pressed:border-[var(--vx-rule-strong)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    Minhas referências ({selectedVideoCount})
                  </button>
                )}
                <span className="text-xs font-semibold text-[var(--vx-muted)]">
                  Ideias para começar:
                </span>
                {[
                  { label: "Rotina de cachos", term: "cachos" },
                  { label: "Conteúdo profissional", term: "progressiva" },
                  { label: "Resenha de Botox", term: "botox" },
                ].map(({ label, term }) => (
                  <button
                    key={term}
                    type="button"
                    aria-pressed={query === term && !category && !savedOnly}
                    onClick={() => {
                      const active = query === term && !category && !savedOnly;
                      setCategory("");
                      setSavedOnly(false);
                      setVisibleLimit(12);
                      setQuery(active ? "" : term);
                    }}
                    className="min-h-11 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)] aria-pressed:border-[var(--vx-rule-strong)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div
                role="group"
                aria-label="Ordenação do acervo"
                className="flex flex-wrap items-center gap-2 sm:col-span-2"
              >
                <span className="text-xs font-semibold text-[var(--vx-muted)]">Ordenar por:</span>
                {(
                  [
                    ["featured", "Destaques"],
                    ["videos", "Mais vídeos"],
                    ["name", "Nome A–Z"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={order === value}
                    onClick={() => {
                      setOrder(value);
                      setVisibleLimit(12);
                    }}
                    className="min-h-11 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)] aria-pressed:border-[var(--vx-rule-strong)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {searching && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCategory("");
                    setCurrentOnly(false);
                    setSavedOnly(false);
                    setOrder("featured");
                    setVisibleLimit(12);
                    searchRef.current?.focus();
                  }}
                  className="min-h-11 justify-self-start text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                >
                  Limpar filtros do acervo
                </button>
              )}
            </div>
            <p
              className="mt-4 text-xs font-semibold text-[var(--vx-muted)]"
              aria-live="polite"
              data-testid="affiliate-c157-video-count"
            >
              Mostrando {visibleProducts.length} de {matchingProducts.length} linhas.{" "}
              {matchingProducts.reduce((total, product) => total + product.count, 0)} vínculos de
              vídeos no resultado; {matchingProducts.filter((product) => product.current).length} na
              vitrine atual. As demonstrações abrem na loja, em outra aba.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 sm:p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[var(--vx-ink)]">
                  Explore a apresentação dos produtos
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                  Fotos de catálogo ou embalagens oficiais, para inspirar sua criação. Os destaques
                  priorizam a vitrine atual; referências anteriores continuam disponíveis no acervo.
                </p>
              </div>
              <button
                type="button"
                aria-pressed={packagingView}
                aria-controls="affiliate-c158-catalog-grid"
                data-testid="affiliate-c159-packaging"
                onClick={() => setPackagingView((value) => !value)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-2 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <Images aria-hidden="true" className="size-4" />
                {packagingView ? "Ver fotos dos produtos" : "Ver embalagens oficiais"}
              </button>
              {packagingView && (
                <p role="status" className="w-full text-xs leading-relaxed text-[var(--vx-muted)]">
                  Imagens de apresentação da loja. Produtos sem uma embalagem correspondente mantêm
                  a foto original. Não são kits de afiliadas, brindes ou promessa de recebimento.
                </p>
              )}
            </div>
            <div
              ref={gridRef}
              id="affiliate-c158-catalog-grid"
              className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {visibleProducts.map(
                ({ slug, name, category, count, current, idea, packaging, professional }) => {
                  const selectable = Boolean(
                    referenceSelection && resolveEditorialReferences([slug]).length,
                  );
                  const selected = selectedReferences.includes(slug);
                  const photoSources = affiliateCatalogPhotoSources(slug);
                  const photoAttempt = photoAttempts[slug] ?? 0;
                  const productPhoto = photoSources[photoAttempt];
                  const showPackaging =
                    packagingView &&
                    typeof packaging === "string" &&
                    /^\/images\/sacolinhas\/[a-z0-9-]+\.webp$/.test(packaging) &&
                    !failedPackaging.includes(slug);
                  return (
                    <article
                      key={slug}
                      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none"
                    >
                      <a
                        href={affiliateStorefrontHref("/produto/" + slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
                        className="group flex min-h-24 min-w-0 flex-1 items-start gap-3 rounded-2xl bg-[var(--vx-surface)] p-3 text-sm font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] sm:flex-col sm:gap-2 sm:p-4"
                      >
                        {showPackaging || productPhoto ? (
                          <img
                            src={showPackaging ? packaging : productPhoto}
                            onError={() => {
                              if (showPackaging) {
                                setFailedPackaging((previous) =>
                                  previous.includes(slug) ? previous : [...previous, slug],
                                );
                              } else {
                                setPhotoAttempts((previous) =>
                                  (previous[slug] ?? 0) === photoAttempt
                                    ? { ...previous, [slug]: photoAttempt + 1 }
                                    : previous,
                                );
                              }
                            }}
                            alt=""
                            width={480}
                            height={480}
                            loading="lazy"
                            decoding="async"
                            className="size-24 shrink-0 rounded-xl bg-[var(--vx-surface)] object-contain sm:aspect-square sm:h-auto sm:w-full"
                          />
                        ) : (
                          <span
                            className="grid size-24 shrink-0 place-items-center rounded-xl bg-[var(--vx-surface)] text-[var(--vx-muted)] sm:aspect-square sm:h-auto sm:w-full"
                            aria-hidden="true"
                          >
                            <Images className="size-8" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold normal-case tracking-normal text-[var(--vx-muted)]">
                            {category}
                          </span>
                          <span className="mt-1 block leading-tight sm:text-base">{name}</span>
                          <span className="mt-1 inline-block rounded-md border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-2 py-1 text-xs font-semibold text-[var(--vx-ink)]">
                            {current ? "Vitrine atual" : "Referência de linha anterior"}
                          </span>
                          {professional && (
                            <span className="mt-1 block text-xs font-semibold text-[var(--vx-muted)]">
                              Uso exclusivamente profissional
                            </span>
                          )}
                          <span className="mt-1 block text-xs font-semibold text-[var(--vx-muted)]">
                            {count} {count === 1 ? "vídeo associado" : "vídeos associados"}
                          </span>
                          <span className="mt-1 block text-xs font-normal leading-relaxed text-[var(--vx-muted)]">
                            {idea}
                          </span>
                          <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4">
                            Ver demonstrações na loja (nova aba){" "}
                            <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                          </span>
                        </span>
                      </a>
                      {selectable && (
                        <button
                          type="button"
                          disabled={
                            !ready || (!selected && selectedCount >= EDITORIAL_REFERENCE_LIMIT)
                          }
                          aria-pressed={selected}
                          aria-label={
                            (selected ? "Remover " : "Adicionar ") +
                            name +
                            (selected ? " do planejamento" : " ao planejamento")
                          }
                          onClick={() =>
                            referenceSelection?.[1]((previous) =>
                              toggleEditorialReference(previous, slug),
                            )
                          }
                          className="mx-3 mb-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)] aria-pressed:border-[var(--vx-rule-strong)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] disabled:opacity-50 focus-visible:outline-2 sm:mx-4"
                        >
                          {selected ? (
                            <Check aria-hidden="true" className="size-4" />
                          ) : (
                            <Bookmark aria-hidden="true" className="size-4" />
                          )}
                          {selected ? "No seu planejamento" : "Salvar como referência"}
                        </button>
                      )}
                      {onPrepareProduct && canPrepareStarterProduct(slug) && (
                        <a
                          href="#primeira-semana"
                          onClick={(event) => {
                            if (
                              !event.defaultPrevented &&
                              event.button === 0 &&
                              !event.ctrlKey &&
                              !event.metaKey &&
                              !event.shiftKey &&
                              !event.altKey
                            )
                              onPrepareProduct(slug);
                          }}
                          className="mx-3 mb-3 inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2 sm:mx-4"
                          aria-label={"Preparar semana com " + name}
                        >
                          Preparar minha semana
                        </a>
                      )}
                      {referenceSelection && !selectable && (
                        <p className="mx-3 mb-3 rounded-lg bg-[var(--vx-surface)] p-2 text-xs leading-relaxed text-[var(--vx-muted)] sm:mx-4">
                          Acervo de linhas anteriores. Consulte como inspiração; a lista de
                          planejamento aceita apenas itens da vitrine atual.
                        </p>
                      )}
                    </article>
                  );
                },
              )}
            </div>
            {matchingProducts.length > visibleProducts.length && (
              <button
                type="button"
                aria-controls="affiliate-c158-catalog-grid"
                onClick={() => {
                  nextFocusIndex.current = visibleProducts.length;
                  setVisibleLimit((limit) => limit + 12);
                }}
                className="mt-4 min-h-12 w-full rounded-xl border border-[var(--vx-rule)] px-4 py-3 text-sm font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                Mostrar mais {Math.min(12, matchingProducts.length - visibleProducts.length)} linhas
              </button>
            )}
            {referenceSelection && (
              <section
                aria-labelledby="affiliate-research-basket-title"
                className="mt-4 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3
                      id="affiliate-research-basket-title"
                      className="font-display text-xl text-[var(--vx-ink)]"
                    >
                      Minha lista de inspiração
                    </h3>
                    <p
                      aria-live="polite"
                      className="mt-1 text-sm font-semibold text-[var(--vx-ink)]"
                    >
                      {selectedCount} de {EDITORIAL_REFERENCE_LIMIT} referências selecionadas.
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                      Organize os produtos que pretende pesquisar. Esta lista não é um pedido, kit
                      recebido nem inscrição. {selectedVideoCount} referências têm demonstrações
                      neste acervo.
                    </p>
                  </div>
                  {selectedCount > 0 && (
                    <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                      {referenceDownload && (
                        <a
                          {...referenceDownload}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2"
                        >
                          <Download aria-hidden="true" className="size-4" /> Baixar referências
                          (.txt)
                        </a>
                      )}
                      <a
                        href="#planejamento-criativo"
                        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--vx-accent)] px-4 text-sm font-bold text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-4"
                      >
                        Abrir meu planejamento{" "}
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                      </a>
                    </div>
                  )}
                </div>
                {selectedCount > selectedVideoCount && (
                  <a
                    href="#vitrine-afiliadas"
                    className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4"
                  >
                    Ver referências sem demonstração na vitrine{" "}
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </a>
                )}
                {selectedItems.length ? (
                  <ul
                    aria-label="Referências em ordem de prioridade"
                    className="mt-4 grid gap-2 sm:grid-cols-2"
                  >
                    {selectedItems.map((item, index) => (
                      <li
                        key={item.slug}
                        className="flex min-w-0 items-center gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="mb-1 block text-xs font-semibold text-[var(--vx-muted)]">
                            Prioridade {index + 1}
                          </span>
                          <a
                            href={affiliateStorefrontHref(item.href)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 break-words text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                          >
                            {item.name}{" "}
                            <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                            <span className="sr-only"> (nova aba)</span>
                          </a>
                          <p className="mt-1 text-xs text-[var(--vx-muted)]">
                            {item.category}
                            {item.professional ? " · Uso exclusivamente profissional" : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            aria-label={"Subir prioridade: " + item.name}
                            onClick={() =>
                              referenceSelection[1]((previous) =>
                                moveEditorialReference(previous, item.slug, -1),
                              )
                            }
                            className="grid size-11 place-items-center rounded-lg border border-[var(--vx-rule)] disabled:opacity-40 focus-visible:outline-2"
                          >
                            <ArrowUp aria-hidden="true" className="size-4" />
                          </button>
                          <button
                            type="button"
                            disabled={index === selectedItems.length - 1}
                            aria-label={"Descer prioridade: " + item.name}
                            onClick={() =>
                              referenceSelection[1]((previous) =>
                                moveEditorialReference(previous, item.slug, 1),
                              )
                            }
                            className="grid size-11 place-items-center rounded-lg border border-[var(--vx-rule)] disabled:opacity-40 focus-visible:outline-2"
                          >
                            <ArrowDown aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                        <button
                          type="button"
                          aria-label={"Remover referência: " + item.name}
                          onClick={() =>
                            referenceSelection[1]((previous) =>
                              previous.filter((slug) => slug !== item.slug),
                            )
                          }
                          className="min-h-11 shrink-0 rounded-lg border border-[var(--vx-rule)] px-2 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2"
                        >
                          Remover
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-[var(--vx-muted)]">
                    Selecione produtos do catálogo para montar sua lista.
                  </p>
                )}
              </section>
            )}
            {searching && visibleProducts.length === 0 && (
              <p className="mt-4 rounded-xl bg-[var(--vx-surface)] p-4 text-sm text-[var(--vx-muted)]">
                {savedOnly
                  ? "Nenhuma referência corresponde aos filtros. Salve produtos ou limpe os filtros."
                  : "Nenhuma inspiração encontrada. Tente outro produto ou categoria."}
              </p>
            )}
            {!searching && allProducts.length > featuredProducts.length && (
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls="affiliate-c158-catalog-grid"
                onClick={() => {
                  setExpanded((value) => !value);
                  setVisibleLimit(12);
                }}
                className="mt-4 min-h-12 w-full rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-3 text-sm font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {expanded
                  ? "Mostrar apenas as linhas em destaque"
                  : `Explorar mais ${allProducts.length - featuredProducts.length} produtos do acervo`}
              </button>
            )}
          </>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span
              className="inline-flex min-h-11 flex-wrap items-center gap-3 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)]"
              data-testid="affiliate-c157-review-count"
            >
              <img
                src="/images/products/botox-vonix-480.webp"
                alt=""
                width={44}
                height={44}
                loading="lazy"
                decoding="async"
                className="size-11 shrink-0 rounded-lg object-contain"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold normal-case tracking-wide">
                  Botox Vonix; avaliações do produto
                </span>
                {ratingLabel !== undefined && (
                  <span
                    data-testid="affiliate-c160-rating"
                    className="mt-1 flex items-center gap-1.5 text-base font-bold"
                  >
                    <Star
                      aria-hidden="true"
                      className="size-4 fill-[var(--vx-muted)] text-[var(--vx-muted)]"
                    />
                    <span>{ratingLabel} de 5</span>
                  </span>
                )}
                <span className="mt-0.5 block">
                  {reviewCount}{" "}
                  {reviewCount === 1 ? "avaliação publicada" : "avaliações publicadas"} no catálogo
                </span>
              </span>
            </span>
            <a
              href={affiliateStorefrontHref("/produto/botox-vonix")}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackAffiliateFunnel("affiliate_review_source_open")}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--vx-accent)] px-5 py-2 text-sm font-bold text-[var(--vx-on-accent)] hover:bg-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              Ver avaliações na loja oficial (nova aba){" "}
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
            {(videoReviewCount > 0 || photoReviewCount > 0) && (
              <p className="w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-3 text-sm leading-relaxed text-[var(--vx-ink)]">
                No catálogo editorial: {videoReviewCount} avaliações com vídeo e {photoReviewCount}{" "}
                com foto. Consulte a página oficial para assistir e conferir os comentários
                originais.
              </p>
            )}
            {compact && (
              <div
                data-testid="affiliate-c170-early-brand-evidence"
                className="grid w-full min-w-0 gap-3 sm:grid-cols-2"
              >
                <article className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-3 sm:p-4">
                  <img
                    src="/images/sacolinhas/botox-vonix-480.webp"
                    alt=""
                    width={480}
                    height={480}
                    loading="lazy"
                    decoding="async"
                    className="size-20 shrink-0 rounded-xl bg-[var(--vx-surface)]/80 object-contain sm:size-28"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                      A história da Vonix
                    </p>
                    <strong className="mt-1 block font-display text-3xl leading-none text-[var(--vx-ink)] sm:text-4xl">
                      {affiliateInstitutionalEvidence.minimumLabel}
                    </strong>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                      {affiliateInstitutionalEvidence.description}, segundo a marca. Não é número de
                      afiliadas.
                    </p>
                    <a
                      href={affiliateStorefrontHref(affiliateInstitutionalEvidence.sourceHref)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                    >
                      Conhecer a história (nova aba)
                      <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                    </a>
                  </div>
                </article>
                {allProducts.length > 0 && (
                  <article className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 sm:p-4">
                    <img
                      src="/images/products/combo-finalizacao-serum-480.webp"
                      alt=""
                      width={480}
                      height={480}
                      loading="lazy"
                      decoding="async"
                      className="size-20 shrink-0 rounded-xl bg-[var(--vx-surface)] object-contain sm:size-28"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                        Inspiração para criar
                      </p>
                      <strong className="mt-1 block font-display text-2xl leading-tight text-[var(--vx-ink)] sm:text-3xl">
                        {allProducts.length} linhas do acervo
                      </strong>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                        {allProducts.reduce((total, product) => total + product.count, 0)} vínculos
                        de vídeos nas páginas de produtos, para explorar ideias.
                      </p>
                      <a
                        href="#catalogo-em-video"
                        className="mt-1 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                      >
                        Explorar inspirações
                        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                      </a>
                      <a
                        href="#vitrine-afiliadas"
                        className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                      >
                        Ver vitrine atual
                        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                      </a>
                    </div>
                  </article>
                )}
              </div>
            )}
            {compact && currentFeatured.length > 0 && (
              <section
                aria-labelledby="affiliate-current-ideas-title"
                className="w-full border-t border-[var(--vx-rule)] pt-5"
              >
                <h3
                  id="affiliate-current-ideas-title"
                  className="font-display text-xl text-[var(--vx-ink)] sm:text-2xl"
                >
                  Ideias para o seu próximo conteúdo
                </h3>
                <p className="mt-1 text-sm text-[var(--vx-muted)]">
                  Produtos da vitrine atual com demonstrações oficiais. Pesquise antes de criar; não
                  é necessário simular o uso.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {currentFeatured.map((product) => (
                    <article
                      key={product.slug}
                      className="flex min-w-0 flex-col border-b border-[var(--vx-rule)] pb-3"
                    >
                      <a
                        href={affiliateStorefrontHref("/produto/" + product.slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
                        className="group grid min-w-0 flex-1 grid-cols-[5rem_minmax(0,1fr)] items-center gap-3 py-3 text-[var(--vx-ink)] hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-4 sm:grid-cols-1 sm:items-start"
                      >
                        <AffiliateProductImage
                          slug={product.slug}
                          className="aspect-square w-full rounded-xl bg-[var(--vx-surface)] object-contain"
                        />
                        <span className="min-w-0">
                          <span className="block font-display text-lg leading-tight">
                            {product.name}
                          </span>
                          {product.professional && (
                            <span className="mt-1 block text-xs font-semibold text-[var(--vx-muted)]">
                              Uso exclusivamente profissional
                            </span>
                          )}
                          <span className="mt-1 block text-xs leading-relaxed text-[var(--vx-muted)]">
                            {product.idea}
                          </span>
                          <span className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-bold underline underline-offset-4">
                            Ver produto na loja{" "}
                            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                          </span>
                        </span>
                      </a>
                      {onPlanProduct && resolveEditorialReferences([product.slug]).length > 0 && (
                        <a
                          href="#planejamento-criativo"
                          aria-label={"Planejar conteúdo com " + product.name}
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
                            onPlanProduct(product.slug);
                          }}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-2"
                        >
                          <Bookmark aria-hidden="true" className="size-4" /> Planejar conteúdo
                        </a>
                      )}
                    </article>
                  ))}
                </div>
                <a
                  href="#catalogo-em-video"
                  className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
                >
                  Explorar todas as inspirações{" "}
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </a>
              </section>
            )}
            {compact && <AffiliateStorefrontProof />}
            {compact && marketEvidence.length > 0 && (
              <a
                href="#avaliacoes-produtos"
                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-3 text-sm font-bold text-[var(--vx-ink)] hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span>Veja os dados de vendas dos produtos e as avaliações do catálogo</span>
                <ArrowUpRight aria-hidden="true" className="size-5 shrink-0" />
              </a>
            )}
            {variant === "reviews" && marketEvidence.length > 0 && (
              <section
                aria-labelledby="affiliate-market-evidence-title"
                data-testid="affiliate-market-evidence"
                className="w-full rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-5"
              >
                <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                  Conheça a presença dos produtos no mercado
                </p>
                <h3
                  id="affiliate-market-evidence-title"
                  className="mt-1 font-display text-xl text-[var(--vx-ink)]"
                >
                  Produtos com vendas registradas no catálogo
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
                  Dados de unidades vendidas informados pela própria loja. Não representam vendas,
                  ganhos ou desempenho de afiliadas, nem uma previsão de resultados.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {marketEvidence.map(({ slug, name, units }) => (
                    <a
                      key={slug}
                      href={affiliateStorefrontHref("/produto/" + slug)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-w-0 flex-col rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-[var(--vx-ink)] hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <strong className="font-display text-3xl text-[var(--vx-ink)]">
                        {units.toLocaleString("pt-BR")}
                      </strong>
                      <span className="text-xs font-medium">
                        unidades vendidas · 23/09 a 03/12/2026
                      </span>
                      <span className="mt-2 text-sm font-bold leading-tight">{name}</span>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold underline underline-offset-4">
                        Consultar fonte (nova aba)
                        <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}
            {!compact && summary.count > 0 && (
              <div
                data-testid="affiliate-c160-rating-distribution"
                className="w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 sm:p-4"
              >
                <p className="text-xs font-bold text-[var(--vx-ink)]">
                  Distribuição das notas do catálogo
                </p>
                <div className="mt-2 grid gap-1.5">
                  {summary.distribution.map(({ stars, count }) => (
                    <div
                      key={stars}
                      className="flex items-center gap-2 text-xs text-[var(--vx-muted)]"
                    >
                      <span className="w-16 shrink-0">
                        {stars} {stars === 1 ? "estrela" : "estrelas"}
                      </span>
                      <progress
                        aria-label={stars + (stars === 1 ? " estrela" : " estrelas")}
                        value={count}
                        max={summary.count}
                        className="h-2 min-w-0 flex-1 accent-[var(--vx-focus)]"
                      />
                      <span className="w-5 text-right tabular-nums">{count}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
                  Resumo das avaliações de Botox Vonix incluídas no catálogo editorial. A página da
                  loja pode ter avaliações adicionais. Não é uma avaliação do programa de afiliadas.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
