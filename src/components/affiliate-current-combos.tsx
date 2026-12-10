import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  EDITORIAL_REFERENCE_LIMIT,
  editorialReferenceAvailability,
  resolveEditorialReferences,
  toggleEditorialReference,
} from "@/lib/affiliate-editorial-references";
import { affiliateSearchTerms, matchesAffiliateSearch } from "@/lib/affiliate-catalog-search";
import {
  ArrowUpRight,
  Search,
  PackageOpen,
  Bookmark,
  Check,
  X,
  ClipboardCopy,
  Download,
  Images,
} from "lucide-react";
import { isProOnly, vitrine as currentStorefront, vitrineCatalogo as vitrine } from "@/lib/store";
import { canPrepareStarterProduct } from "@/components/affiliate-starter-week";
import {
  affiliateCatalogPhotoSources,
  affiliateCatalogShowsComboItem,
} from "@/lib/affiliate-catalog-photos";
import packagingImages from "@/data/sacolinhas.json";
import { trackAffiliateFunnel } from "@/lib/affiliate-funnel";

const featured = [
  "combo-botox-vonix-nutri-repair",
  "combo-sos-reconstrutor",
  "combo-fio-de-luz-completo",
  "combo-finalizacao-serum",
  "combo-trio-shampoos-hidratantes",
  "combo-teia-coco-nutri-shampoo",
];

export function AffiliateCurrentCombos({
  referenceSelection,
  onPrepareProduct,
}: {
  referenceSelection?: readonly [string[], Dispatch<SetStateAction<string[]>>];
  onPrepareProduct?: ((slug: string) => void) | undefined;
} = {}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"combos" | "products">("combos");
  const [currentOnly, setCurrentOnly] = useState(false);
  const currentSlugs = new Set(currentStorefront.map((p) => p.slug));
  const [category, setCategory] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [usage, setUsage] = useState<"" | "professional" | "other">("");
  const [packaging, setPackaging] = useState(false);
  const [failedPackaging, setFailedPackaging] = useState<string[]>([]);
  const [photoAttempts, setPhotoAttempts] = useState<Record<string, number>>({});
  const [downloadFeedback, setDownloadFeedback] = useState("");
  const localSelection = useState<string[]>([]);
  const [shortlist, setShortlist] = referenceSelection ?? localSelection;
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "failed">("idle");
  const shortlistCopyVersion = useRef(0);
  const shortlistCopying = useRef(false);
  // The perfume is currently excluded as a standalone product; do not promote
  // its combo until the brand confirms component availability.
  const combos = vitrine.filter(
    (p) => p.slug.startsWith("combo-") && p.slug !== "combo-perfume-e-serum",
  );
  const ordered = [...combos].sort((a, b) => {
    const availability = Number(currentSlugs.has(b.slug)) - Number(currentSlugs.has(a.slug));
    if (availability) return availability;
    const rank = (slug: string) =>
      featured.includes(slug) ? featured.indexOf(slug) : featured.length;
    return rank(a.slug) - rank(b.slug);
  });
  const searchRef = useRef<HTMLInputElement>(null);
  const individual = vitrine.filter((p) => !p.slug.startsWith("combo-"));
  const items = mode === "combos" ? ordered : individual;
  const selectedProducts = resolveEditorialReferences(shortlist).flatMap(({ slug }) => {
    const item = [...ordered, ...individual].find((p) => p.slug === slug);
    return item ? [item] : [];
  });
  const shortlistText = [
    "VONIX HAIR — referências de conteúdo",
    ...selectedProducts.map(
      (p) =>
        p.name +
        (isProOnly(p.slug) ? " (uso exclusivamente profissional)" : "") +
        "\n" +
        editorialReferenceAvailability(p.slug) +
        "\nhttps://vonixhair.com/produto/" +
        p.slug,
    ),
    "Lista editorial pessoal. Não é pedido, kit de inscrição ou garantia de parceria. Confira as orientações oficiais de uso.",
  ].join("\n\n");

  function downloadShortlist() {
    if (!selectedProducts.length) return;
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      url = URL.createObjectURL(new Blob([shortlistText], { type: "text/plain;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "vonix-minhas-referencias.txt";
      document.body.appendChild(anchor);
      anchor.click();
      setDownloadFeedback("Arquivo preparado para download.");
    } catch {
      setDownloadFeedback("Não foi possível preparar o download. Use a opção de copiar a lista.");
    } finally {
      anchor?.remove();
      if (url) {
        const saved = url;
        window.setTimeout(() => URL.revokeObjectURL(saved), 1000);
      }
    }
  }

  function invalidateCopy() {
    setDownloadFeedback("");
    shortlistCopyVersion.current++;
    // A clipboard write cannot be cancelled. Keep the lock until it settles
    // so an older write cannot overwrite a newer explicit copy.
    if (!shortlistCopying.current) setCopyState("idle");
  }
  // Changes made in the video gallery or planner must invalidate feedback here too.
  const shortlistKey = selectedProducts.map((item) => item.slug).join("|");
  useEffect(() => {
    shortlistCopyVersion.current++;
    if (!shortlistCopying.current) setCopyState("idle");
    setDownloadFeedback("");
  }, [shortlistKey]);
  function toggleShortlist(slug: string) {
    invalidateCopy();
    setShortlist((prev) => toggleEditorialReference(prev, slug));
  }
  async function copyShortlist() {
    if (!selectedProducts.length || shortlistCopying.current) return;
    const version = ++shortlistCopyVersion.current;
    shortlistCopying.current = true;
    setCopyState("copying");
    try {
      await navigator.clipboard.writeText(shortlistText);
      if (version === shortlistCopyVersion.current) setCopyState("copied");
    } catch {
      if (version === shortlistCopyVersion.current) setCopyState("failed");
    } finally {
      shortlistCopying.current = false;
      if (version !== shortlistCopyVersion.current) setCopyState("idle");
    }
  }
  const categories = [...new Set(individual.map((p) => p.categoryLabel))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const noun = mode === "combos" ? "combos" : "produtos";
  const search =
    affiliateSearchTerms(query).length > 0 || !!category || !!usage || savedOnly || currentOnly;
  const matches = items.filter(
    (p) =>
      (!savedOnly || shortlist.includes(p.slug)) &&
      (!currentOnly || currentSlugs.has(p.slug)) &&
      (!category || p.categoryLabel === category) &&
      (!usage || isProOnly(p.slug) === (usage === "professional")) &&
      matchesAffiliateSearch(p.name + " " + p.slug + " " + p.categoryLabel, query),
  );
  const visible = all || search ? matches : matches.slice(0, 6);
  const otherMode = mode === "combos" ? "products" : "combos";
  const otherMatches =
    affiliateSearchTerms(query).length || savedOnly
      ? (otherMode === "products" ? individual : ordered).filter(
          (p) =>
            (!savedOnly || shortlist.includes(p.slug)) &&
            (!currentOnly || currentSlugs.has(p.slug)) &&
            matchesAffiliateSearch(p.name + " " + p.slug + " " + p.categoryLabel, query),
        ).length
      : 0;
  function clearFilters() {
    setQuery("");
    setCategory("");
    setUsage("");
    setSavedOnly(false);
    setCurrentOnly(false);
    setAll(false);
    searchRef.current?.focus();
  }
  function switchMode(next: "combos" | "products") {
    setMode(next);
    setQuery("");
    setCategory("");
    setUsage("");
    setAll(false);
    setPackaging(false);
  }
  useEffect(() => {
    const reveal = () => {
      if (window.location.hash === "#vitrine-afiliadas") setOpen(true);
    };
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      if (event.target instanceof Element && event.target.closest('a[href="#vitrine-afiliadas"]'))
        setOpen(true);
    };
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", reveal);
    reveal();
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", reveal);
    };
  }, []);
  if (!combos.length && !individual.length) return null;
  return (
    <section
      id="vitrine-afiliadas"
      aria-labelledby="affiliate-c161-combos-title"
      data-testid="affiliate-c161-combos"
      data-interactive={ready ? "true" : "false"}
      className="scroll-mt-32 bg-[var(--vx-surface)] px-5 py-5 sm:py-8"
    >
      <div className="mx-auto max-w-6xl rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
              <PackageOpen aria-hidden="true" className="size-4" /> Vitrine atual da loja
            </p>
            <h2
              id="affiliate-c161-combos-title"
              className="mt-2 font-display text-2xl text-[var(--vx-ink)] sm:text-3xl"
            >
              Produtos reais para inspirar seu conteúdo
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">
              {combos.length} combos e {individual.length} produtos individuais no acervo de
              referência. A classificação usa a revisão do catálogo integrada ao portal, não estoque
              em tempo real. Confirme disponibilidade na loja oficial. São produtos comerciais, não
              brindes ou kits de inscrição.
            </p>
          </div>
          <button
            type="button"
            disabled={!ready}
            aria-expanded={open}
            aria-controls="affiliate-c161-combo-panel"
            onClick={() => setOpen((value) => !value)}
            className="min-h-[48px] rounded-full bg-[var(--vx-accent)] px-5 py-3 text-sm font-bold text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            {open ? "Recolher combos" : "Explorar novos combos"}
          </button>
        </div>
        <div id="affiliate-c161-combo-panel" hidden={!open}>
          {open && (
            <>
              <div
                role="group"
                aria-label="Tipo de catálogo"
                className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-[var(--vx-surface)] p-2"
              >
                {(["combos", "products"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => switchMode(value)}
                    className={
                      "min-h-[48px] rounded-lg px-3 py-2 text-xs font-bold focus-visible:outline-2 " +
                      (mode === value
                        ? "bg-[var(--vx-accent)] text-[var(--vx-on-accent)]"
                        : "bg-[var(--vx-surface)] text-[var(--vx-ink)]")
                    }
                  >
                    {value === "combos"
                      ? "Combos (" + combos.length + ")"
                      : "Produtos individuais (" + individual.length + ")"}
                  </button>
                ))}
              </div>
              <div
                data-testid="affiliate-reference-shortlist"
                className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-2 text-sm font-bold text-[var(--vx-ink)]">
                    <Bookmark aria-hidden="true" className="size-4" /> Minha lista de referências
                  </h3>
                  <span
                    aria-live="polite"
                    className="text-xs font-bold tabular-nums text-[var(--vx-muted)]"
                  >
                    {selectedProducts.length} de {EDITORIAL_REFERENCE_LIMIT} itens
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
                  Separe produtos para ideias de conteúdo. A lista fica apenas nesta página, sem
                  compra, cadastro ou armazenamento de dados.
                </p>
                {referenceSelection && (
                  <a
                    href="#planejamento-criativo"
                    className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4"
                  >
                    {selectedProducts.length
                      ? "Usar referências no planejamento"
                      : "Conhecer o planejamento semanal"}{" "}
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </a>
                )}
                {referenceSelection && selectedProducts.length > 0 && (
                  <a
                    href="#catalogo-em-video"
                    className="ml-0 mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 sm:ml-4"
                  >
                    Explorar demonstrações oficiais{" "}
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </a>
                )}
                {selectedProducts.length > 0 && (
                  <>
                    <ul
                      aria-label="Produtos selecionados"
                      className="mt-3 grid gap-2 sm:grid-cols-2"
                    >
                      {selectedProducts.map((p) => (
                        <li
                          key={p.slug}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <a
                              href={affiliateStorefrontHref("/produto/" + p.slug)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
                              className="text-xs font-bold text-[var(--vx-ink)] underline underline-offset-2"
                            >
                              {p.name}
                            </a>
                            <p className="text-xs leading-relaxed text-[var(--vx-muted)]">
                              {p.categoryLabel}
                              {isProOnly(p.slug) ? " · uso exclusivamente profissional" : ""}
                              <span className="block">
                                {editorialReferenceAvailability(p.slug)}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={"Remover " + p.name + " da lista"}
                            onClick={() => toggleShortlist(p.slug)}
                            className="grid size-[44px] shrink-0 place-items-center rounded-lg border border-[var(--vx-rule)] text-[var(--vx-ink)] focus-visible:outline-2"
                          >
                            <X aria-hidden="true" className="size-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={copyState === "copying"}
                        onClick={() => void copyShortlist()}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--vx-accent)] px-4 text-xs font-bold text-[var(--vx-on-accent)] disabled:opacity-50"
                      >
                        <ClipboardCopy aria-hidden="true" className="size-4" />
                        {copyState === "copying"
                          ? "Copiando lista..."
                          : "Copiar lista de referências"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          invalidateCopy();
                          setShortlist([]);
                        }}
                        className="min-h-[44px] rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)]"
                      >
                        Limpar minha lista
                      </button>
                      <button
                        type="button"
                        onClick={downloadShortlist}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2"
                      >
                        <Download aria-hidden="true" className="size-4" /> Baixar referências
                      </button>
                    </div>
                    {downloadFeedback && (
                      <p role="status" className="mt-2 text-xs font-semibold text-[var(--vx-ink)]">
                        {downloadFeedback}
                      </p>
                    )}
                    {copyState === "copied" && (
                      <p
                        role="status"
                        className="mt-2 text-xs font-semibold text-[var(--vx-muted)]"
                      >
                        Lista copiada com os links oficiais.
                      </p>
                    )}
                    {copyState === "failed" && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-[var(--vx-ink)]">
                          Selecione o texto para copiar manualmente.
                        </p>
                        <textarea
                          aria-label="Lista de referências para copiar manualmente"
                          readOnly
                          rows={5}
                          value={shortlistText}
                          onFocus={(event) => event.currentTarget.select()}
                          className="mt-1 w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-xs text-[var(--vx-ink)]"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={savedOnly}
                  onClick={() => setSavedOnly((value) => !value)}
                  className="min-h-11 rounded-full border border-[var(--vx-rule)] px-4 text-xs font-bold text-[var(--vx-ink)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2"
                >
                  Somente minhas referências ({selectedProducts.length})
                </button>
                <button
                  type="button"
                  aria-pressed={currentOnly}
                  onClick={() => setCurrentOnly((value) => !value)}
                  className="min-h-11 rounded-full border border-[var(--vx-rule)] px-4 text-xs font-bold text-[var(--vx-ink)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2"
                >
                  Somente vitrine atual
                </button>
                {savedOnly && (
                  <p className="text-xs text-[var(--vx-muted)]">
                    Alternar entre combos e produtos mantém a seleção.
                  </p>
                )}
              </div>
              <label
                className="mt-5 block text-xs font-bold text-[var(--vx-ink)]"
                htmlFor="affiliate-c161-combo-search"
              >
                {mode === "combos"
                  ? "Buscar pelo nome do combo"
                  : "Buscar pelo nome ou categoria do produto"}
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--vx-rule)] px-3">
                <Search aria-hidden="true" className="size-4 shrink-0 text-[var(--vx-muted)]" />
                <input
                  ref={searchRef}
                  id="affiliate-c161-combo-search"
                  type="search"
                  maxLength={80}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ex.: Botox, hidratação, Fio de Luz"
                  className="min-h-[48px] w-full min-w-0 bg-transparent text-sm text-[var(--vx-ink)] focus-visible:outline-2"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      searchRef.current?.focus();
                    }}
                    className="min-h-[44px] px-2 text-xs font-bold text-[var(--vx-ink)]"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {mode === "products" && (
                  <label className="block text-xs font-bold text-[var(--vx-ink)]">
                    Categoria
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 block min-h-[48px] w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm"
                    >
                      <option value="">Todas as categorias</option>
                      {categories.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="block text-xs font-bold text-[var(--vx-ink)]">
                  Orientação de uso
                  <select
                    value={usage}
                    onChange={(e) => setUsage(e.target.value as typeof usage)}
                    className="mt-1 block min-h-[48px] w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm"
                  >
                    <option value="">Todos os itens</option>
                    <option value="professional">Uso exclusivamente profissional</option>
                    <option value="other">Demais itens do catálogo</option>
                  </select>
                </label>
              </div>
              {mode === "products" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={packaging}
                    onClick={() => setPackaging((v) => !v)}
                    className="min-h-[44px] rounded-full border border-[var(--vx-rule)] px-4 text-xs font-bold text-[var(--vx-ink)]"
                  >
                    {packaging ? "Ver fotos dos produtos" : "Ver embalagens disponíveis"}
                  </button>
                  <span className="text-xs text-[var(--vx-muted)]">
                    Quando não houver embalagem cadastrada, mostramos a foto do produto.
                  </span>
                </div>
              )}
              {(category || usage || savedOnly || currentOnly) && matches.length > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-2 min-h-[44px] text-xs font-bold text-[var(--vx-ink)] underline"
                >
                  Limpar todos os filtros
                </button>
              )}
              <p aria-live="polite" className="mt-3 text-xs text-[var(--vx-muted)]">
                Mostrando {visible.length} de {matches.length} {noun} encontrados.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((p) => {
                  const photoSources = affiliateCatalogPhotoSources(p.slug);
                  const photoAttempt = photoAttempts[p.slug] ?? 0;
                  const showPackaging =
                    packaging &&
                    p.slug !== "kit-monovonix" &&
                    !failedPackaging.includes(p.slug) &&
                    Boolean((packagingImages as Record<string, string>)[p.slug]);
                  const photo = showPackaging
                    ? (packagingImages as Record<string, string>)[p.slug]
                    : photoSources[photoAttempt];
                  return (
                    <div key={p.slug} className="flex min-w-0 flex-col gap-1">
                      <a
                        href={affiliateStorefrontHref("/produto/" + p.slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
                        className="group flex min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 shadow-none transition-colors hover:border-[var(--vx-rule-strong)] hover:bg-[var(--vx-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-col sm:items-stretch sm:p-4"
                      >
                        {photo ? (
                          <img
                            src={photo}
                            onError={() => {
                              if (showPackaging)
                                setFailedPackaging((prev) =>
                                  prev.includes(p.slug) ? prev : [...prev, p.slug],
                                );
                              else
                                setPhotoAttempts((prev) =>
                                  (prev[p.slug] ?? 0) === photoAttempt
                                    ? { ...prev, [p.slug]: photoAttempt + 1 }
                                    : prev,
                                );
                            }}
                            alt=""
                            width={480}
                            height={480}
                            loading="lazy"
                            decoding="async"
                            className="size-24 shrink-0 rounded-xl bg-[var(--vx-surface)] object-contain sm:aspect-square sm:h-auto sm:w-full sm:p-3"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="grid size-24 shrink-0 place-items-center rounded-xl bg-[var(--vx-surface)] text-[var(--vx-muted)] sm:aspect-square sm:h-auto sm:w-full"
                          >
                            <Images className="size-8" />
                          </span>
                        )}
                        <span className="min-w-0 text-sm font-bold text-[var(--vx-ink)]">
                          <span className="block text-xs font-semibold normal-case tracking-wide text-[var(--vx-muted)]">
                            {p.categoryLabel}
                          </span>
                          <span className="mt-1 block leading-snug sm:text-base">{p.name}</span>
                          <span className="mt-1 block text-xs text-[var(--vx-muted)]">
                            {currentSlugs.has(p.slug)
                              ? "Na vitrine atual"
                              : "Referência histórica · consulte disponibilidade"}
                          </span>
                          {photo && !showPackaging && affiliateCatalogShowsComboItem(p.slug) && (
                            <span className="mt-1 block text-xs font-normal text-[var(--vx-muted)]">
                              Foto de um dos itens do combo · confira a composição.
                            </span>
                          )}
                          {isProOnly(p.slug) && (
                            <span className="mt-1 block text-xs text-[var(--vx-muted)]">
                              Uso profissional · consulte o rótulo
                            </span>
                          )}
                          <span className="mt-2 inline-flex items-center gap-1 text-xs underline underline-offset-4">
                            {mode === "combos"
                              ? "Ver composição (nova aba)"
                              : "Ver produto (nova aba)"}{" "}
                            <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                          </span>
                        </span>
                      </a>
                      <button
                        type="button"
                        aria-label={
                          (shortlist.includes(p.slug) ? "Remover " : "Adicionar ") +
                          p.name +
                          (shortlist.includes(p.slug)
                            ? " da lista de referências"
                            : " à lista de referências")
                        }
                        aria-pressed={shortlist.includes(p.slug)}
                        disabled={
                          !shortlist.includes(p.slug) &&
                          shortlist.length >= EDITORIAL_REFERENCE_LIMIT
                        }
                        onClick={() => toggleShortlist(p.slug)}
                        className={
                          "flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 text-xs font-bold focus-visible:outline-2 disabled:opacity-50 " +
                          (shortlist.includes(p.slug)
                            ? "border-[var(--vx-rule-strong)] bg-[var(--vx-paper)] text-[var(--vx-ink)]"
                            : "border-[var(--vx-rule)] bg-[var(--vx-surface)] text-[var(--vx-ink)]")
                        }
                      >
                        {shortlist.includes(p.slug) ? (
                          <Check aria-hidden="true" className="size-4" />
                        ) : (
                          <Bookmark aria-hidden="true" className="size-4" />
                        )}
                        {shortlist.includes(p.slug) ? "Na minha lista" : "Guardar referência"}
                      </button>
                      {onPrepareProduct && canPrepareStarterProduct(p.slug) && (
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
                              onPrepareProduct(p.slug);
                          }}
                          className="flex min-h-11 items-center justify-center rounded-lg border border-[var(--vx-rule)] px-3 text-xs font-semibold text-[var(--vx-ink)] focus-visible:outline-2"
                          aria-label={"Preparar primeira semana com " + p.name}
                        >
                          Preparar minha semana
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
              {!matches.length && (
                <div className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 text-sm text-[var(--vx-muted)]">
                  <p>
                    {savedOnly
                      ? "Nenhuma referência nesta seleção."
                      : mode === "combos"
                        ? "Nenhum combo encontrado."
                        : "Nenhum produto encontrado."}{" "}
                    Experimente outro nome ou filtro.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-2 min-h-[44px] font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                  >
                    Limpar todos os filtros
                  </button>
                  {otherMatches > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const term = query;
                        switchMode(otherMode);
                        setQuery(term);
                        searchRef.current?.focus();
                      }}
                      className="ml-0 block min-h-[44px] rounded-xl bg-[var(--vx-accent)] px-4 py-2 text-xs font-bold text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 sm:ml-3 sm:inline-flex sm:items-center"
                    >
                      Ver {otherMatches}{" "}
                      {otherMode === "products" ? "produtos individuais" : "combos"}{" "}
                      {savedOnly ? "da minha lista" : "com esta busca"}
                      <ArrowUpRight aria-hidden="true" className="ml-1 size-4" />
                    </button>
                  )}
                </div>
              )}
              {!search && matches.length > 6 && (
                <button
                  type="button"
                  onClick={() => setAll((value) => !value)}
                  aria-expanded={all}
                  className="mt-4 min-h-[48px] w-full rounded-full border border-[var(--vx-rule)] px-4 text-sm font-bold text-[var(--vx-ink)]"
                >
                  {all ? "Mostrar apenas destaques" : "Ver todos os " + matches.length + " " + noun}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
