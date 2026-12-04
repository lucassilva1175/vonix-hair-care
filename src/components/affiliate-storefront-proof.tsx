import { ArrowUpRight, Film } from "lucide-react";
import { trackAffiliateFunnel } from "@/lib/affiliate-funnel";

// First-party public storefront snapshot, checked 2026-12-03.
// These are product sales reported by the store, not affiliate earnings.
const products = [
  {
    name: "Progressiva Fio de Luz",
    slug: "progressiva-fio-de-luz",
    units: 128,
    idea: "Conheça a apresentação da linha profissional e as demonstrações da loja.",
  },
  {
    name: "Botox Vonix sem formol",
    slug: "botox-vonix",
    units: 58,
    idea: "Explore a embalagem, as informações oficiais e as opiniões sobre o produto.",
  },
] as const;

export function AffiliateStorefrontProof() {
  return (
    <section
      data-testid="affiliate-r60-storefront-proof"
      aria-labelledby="affiliate-r60-proof-title"
      className="vx-storefront-proof w-full min-w-0 border-y border-[var(--vx-rule)] bg-[var(--vx-paper)] px-4 py-6 sm:px-6 sm:py-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <p className="text-xs font-bold text-[var(--vx-muted)]">
            Produtos reais. Fontes abertas.
          </p>
          <h3
            id="affiliate-r60-proof-title"
            className="mt-1 font-display text-xl text-[var(--vx-ink)] sm:text-2xl"
          >
            Conheça os produtos que você poderá apresentar
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
            Vendas de produtos informadas na loja em 03/12/2026. Não são vendas de afiliadas,
            garantia de ganhos ou contadores em tempo real.
          </p>
        </div>
        <a
          href="https://vonixhair.com/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-2 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Film aria-hidden="true" className="size-4 shrink-0" /> Explorar a loja oficial
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </a>
      </div>
      <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
        {products.map(({ name, slug, units, idea }) => (
          <article
            key={slug}
            className="vx-proof-product grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-center gap-3 border-b border-[var(--vx-rule)] pb-4 sm:gap-5"
          >
            <img
              src={"/images/products/" + slug + "-480.webp"}
              alt=""
              width={480}
              height={480}
              loading="lazy"
              decoding="async"
              onError={(event) => {
                const image = event.currentTarget;
                if (!image.dataset.fallback) {
                  image.dataset.fallback = "true";
                  image.src = "/images/products/" + slug + ".webp";
                } else {
                  image.style.visibility = "hidden";
                }
              }}
              className="aspect-square w-full min-w-0 bg-[var(--vx-surface)] object-contain"
            />
            <div className="min-w-0 flex-1">
              <h4 className="font-display text-lg leading-tight text-[var(--vx-ink)] sm:text-2xl">
                {name}
              </h4>
              <p className="mt-2 text-base font-semibold tabular-nums text-[var(--vx-accent)]">
                {units.toLocaleString("pt-BR")} unidades vendidas
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">{idea}</p>
              <a
                href={"https://vonixhair.com/produto/" + slug}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={"Consultar fonte oficial: " + name}
                onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
                className="mt-1 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Consultar fonte <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
              </a>
            </div>
          </article>
        ))}
      </div>
      <a
        href="https://vonixhair.com/produto/combo-botox-vonix-anti-residuo"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackAffiliateFunnel("affiliate_catalog_source_open")}
        className="mt-3 flex min-h-11 flex-wrap items-center gap-2 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Conheça também o combo Botox Vonix + Shampoo Anti-Resíduo
        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
      </a>
      <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
        A galeria pertence à loja; fotos e vídeos de clientes permanecem nas fontes originais.
        Consulte o rótulo e as orientações de uso profissional.
      </p>
    </section>
  );
}
