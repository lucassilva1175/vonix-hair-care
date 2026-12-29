import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { BadgeCheck, Check, Heart, Minus, Plus, ShoppingCart, Truck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ProductGallery } from "@/components/product-gallery";
import { thumb, webp } from "@/lib/images";
import { ProductDetails } from "@/components/product-details";
import { ProductReviews, ReviewStrip, reviewsFor } from "@/components/reviews";
import { ResultadosDoProduto } from "@/components/resultados/do-produto";
import { ProvaSocial } from "@/components/prova-social";
import { QuemJaUsou } from "@/components/quem-ja-usou";
import { provaDe } from "@/lib/prova-social";
import { useVendidosDoSite } from "@/lib/use-vendidos";
import { PAGINAS_ANUNCIO, useRolou } from "@/lib/paginas-anuncio";
import { productGalleryImagesFor, productGalleryVideosFor } from "@/lib/product-media";
import { ShareButton } from "@/components/share-button";
import { Grid, PaymentMethods, SecuritySeal, Shell, Stars } from "@/components/site";
import { toItem, track } from "@/lib/analytics";
import { FaqSection } from "@/components/faq";
import { AvisoSoEste } from "@/components/carrinho-guardado";
import { jaTraz } from "@/components/order-bump";
import { FAQ_LOJA } from "@/lib/faq";
import { DIRECT_BUY_FROM_PRODUCT, temLinkPronto, useYouShopCheckout } from "@/lib/youshop";
import { appmaxNoSite } from "@/lib/appmax-no-site";
import { useServerFn } from "@tanstack/react-start";
import { lookupAddress } from "@/lib/address.functions";
import { quoteShipping } from "@/lib/checkout.functions";
import {
  WHATSAPP,
  brl,
  discountPct,
  ficaDeFora,
  getProduct,
  SITE_URL,
  forAudience,
  getSavedCep,
  installments,
  parcelaVitrine,
  pixPrice,
  kitItems,
  lineTotals,
  maskCep,
  products,
  vitrine,
  foraDaVitrine,
  saveCep,
  shippingText,
  useAudience,
  useCart,
  useFavorites,
  linePct,
  comboPct,
  useHydrated,
} from "@/lib/store";
import { getRef } from "@/lib/affiliate-ref";
import { getPrize } from "@/lib/coupons";

export const Route = createFileRoute("/produto/$slug")({
  loader: ({ params }) => {
    const p = getProduct(params.slug);
    if (!p) throw notFound();
    return p;
  },
  head: ({ loaderData: p }) => {
    if (!p)
      return {
        meta: [
          { title: "Produto indisponível — Vonix Hair" },
          { name: "robots", content: "noindex" },
        ],
        links: [],
        scripts: [],
      };
    // Prévia no WhatsApp/Facebook e Google exigem endereço completo da imagem.
    const images = productGalleryImagesFor(p.images).map((src) => (src.startsWith("http") ? src : `${SITE_URL}${src}`));
    const url = `${SITE_URL}/produto/${p.slug}`;
    const description = `${p.short || p.name} Frete grátis acima de R$ 179,90. Vonix Hair.`;
    return {
      meta: [
        { title: `${p.name} — Vonix Hair` },
        { name: "description", content: description },
        { property: "og:title", content: `${p.name} — Vonix Hair` },
        { property: "og:description", content: description },
        { property: "og:image", content: images[0] },
        { property: "og:url", content: url },
        { property: "og:type", content: "product" },
        { name: "twitter:image", content: images[0] },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: p.name,
            description: p.short || p.name,
            image: images,
            sku: p.slug,
            brand: { "@type": "Brand", name: "Vonix Hair" },
            offers: {
              "@type": "Offer",
              url,
              priceCurrency: "BRL",
              price: lineTotals(p.variants[0].price, 1, undefined, p.slug).net.toFixed(2),
              availability: "https://schema.org/InStock",
              itemCondition: "https://schema.org/NewCondition",
              hasMerchantReturnPolicy: {
                "@type": "MerchantReturnPolicy",
                applicableCountry: "BR",
                returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
                merchantReturnDays: 7,
                returnMethod: "https://schema.org/ReturnByMail",
              },
            },
          }),
        },
      ],
    };
  },
  component: ProductPage,
});

export function ShippingCalc({
  subtotal,
  slug,
  variant,
  qty,
}: {
  subtotal: number;
  slug: string;
  variant: string;
  qty: number;
}) {
  const [cep, setCep] = useState("");
  const [dest, setDest] = useState<{ city: string; uf: string } | null>(null);
  const [opts, setOpts] = useState<
    { id: number; name: string; company: string; price: number; days: number; free: boolean }[]
  >([]);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verTodas, setVerTodas] = useState(false);
  const request = useRef(0);
  const addressLookup = useServerFn(lookupAddress);
  const shippingLookup = useServerFn(quoteShipping);
  useEffect(() => {
    request.current += 1;
    setOpts([]);
    setDest(null);
    setLoading(false);
    setErr(null);
  }, [slug, variant, qty]);
  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );
  useEffect(() => {
    const saved = getSavedCep();
    if (saved) setCep(saved);
  }, []);
  const calc = async () => {
    const current = ++request.current;
    const d = cep.replace(/\D/g, "");
    setDest(null);
    setOpts([]);
    setErr(null);
    if (d.length !== 8) {
      setErr("Digite um CEP válido no formato 00000-000.");
      return;
    }
    setLoading(true);
    saveCep(cep);
    // Neither request depends on the other; freight survives address outages.
    await Promise.all([
      addressLookup({ data: { cep: d } })
        .then((r) => {
          if (current !== request.current) return;
          if (r.ok) setDest({ city: r.address.city, uf: r.address.uf });
          else setErr(r.message);
        })
        .catch(() => {
          if (current === request.current)
            setErr("Endereço indisponível. Você pode preenchê-lo manualmente no checkout.");
        }),
      shippingLookup({ data: { cep: d, items: [{ slug, variant, qty }] } })
        .then((q) => {
          if (current !== request.current) return;
          // A mais barata (ou grátis) vem primeiro: é a única visível antes de abrir as outras.
          setOpts(q.ok ? [...q.options].sort((a, b) => a.price - b.price || a.days - b.days) : []);
          if (!q.ok) setErr((old) => [old, q.message].filter(Boolean).join(" "));
        })
        .catch(() => {
          if (current === request.current)
            setErr((old) =>
              [old, "Não foi possível calcular o frete agora. Tente novamente."]
                .filter(Boolean)
                .join(" "),
            );
        }),
    ]);
    if (current === request.current) setLoading(false);
  };
  // Com os 8 números (digitados ou já salvos), busca sozinho; o botão fica para tentar de novo.
  const digitos = cep.replace(/\D/g, "");
  useEffect(() => {
    if (digitos.length === 8) void calc();
  }, [digitos, slug, variant, qty]);
  return (
    <div className="mt-3 rounded-xl border border-border bg-card p-3.5" data-testid="produto-frete">
      <div className="flex items-center gap-2 text-body font-medium">
        <Truck className="h-4 w-4" strokeWidth={1.5} />
        Calcular frete e prazo
      </div>
      <div className="mt-2 flex gap-2">
        <input
          inputMode="numeric"
          placeholder="00000-000"
          value={cep}
          onChange={(e) => {
            request.current += 1;
            setCep(maskCep(e.target.value));
            setDest(null);
            setOpts([]);
            setErr(null);
            setLoading(false);
          }}
          onKeyDown={(e) => e.key === "Enter" && calc()}
          aria-label="CEP de entrega"
          className="h-11 min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-body"
        />
        <button
          onClick={calc}
          disabled={loading}
          className="shrink-0 rounded-full border border-foreground bg-background px-5 text-body font-medium text-foreground disabled:opacity-60"
        >
          {loading ? "..." : "Calcular"}
        </button>
      </div>
      {err && <p className="mt-2 text-body text-destructive">{err}</p>}
      {(dest || opts.length > 0) && (
        <div className="mt-3 rounded-lg bg-muted p-3 text-body">
          <p className="text-muted-foreground">
            {dest
              ? `Entrega para ${dest.city}/${dest.uf}`
              : `Estimativa de frete para o CEP ${cep}`}
          </p>
          <p className="mt-1 font-medium">
            {opts.some((o) => o.free) ? "Frete grátis para o seu CEP." : "Frete R$ 15 (grátis a partir de R$ 179,90)."}
          </p>
          <ul className="mt-2 space-y-1">
            {(verTodas ? opts : opts.slice(0, 1)).map((o) => (
              <li key={o.id} className="flex justify-between gap-3">
                <span>
                  {shippingText(o).title}
                  {!o.free && <span className="text-muted-foreground"> · {shippingText(o).eta}</span>}
                </span>
                <b>{o.free ? "Grátis" : brl(o.price)}</b>
              </li>
            ))}
          </ul>
          {opts.length > 1 && (
            <button type="button" aria-expanded={verTodas} onClick={() => setVerTodas((x) => !x)} className="mt-1 min-h-11 w-full text-small font-semibold underline">
              {verTodas ? "Ocultar opções de frete" : `Ver todas as opções de frete (${opts.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Kit ↔ unidades. Na página do kit: "Prefere levar só um item?" com as unidades avulsas.
 * Na página de uma unidade avulsa: o kit completo como opção maior (upsell do curso: "kit mais vantajoso").
 */
function KitCross({ p }: { p: NonNullable<ReturnType<typeof getProduct>> }) {
  if (p.category === "kits") {
    const items = kitItems(p.slug);
    if (!items.length) return null;
    return (
      <section className="mt-16" data-testid="kit-avulsos">
        <h2 className="mb-2 [&_em]:not-italic">
          Prefere levar só <em>um item?</em>
        </h2>
        <p className="mb-4 text-body text-muted-foreground">As unidades deste kit também são vendidas separadas.</p>
        <Grid carousel items={items} />
      </section>
    );
  }
  const kit = p.kit ? getProduct(p.kit) : undefined;
  if (!kit || foraDaVitrine(kit.slug)) return null;
  const n = kitItems(kit.slug).length;
  const price = kit.variants[0]!.price;
  return (
    <section className="mt-16 rounded-2xl border border-border bg-card p-4 sm:p-6" data-testid="kit-completo">
      <div className="flex items-center gap-4">
        <img src={thumb(kit.images[0]!)} alt="" width={96} height={96} loading="lazy" decoding="async" className="h-24 w-24 shrink-0 rounded-xl bg-card-image object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-small uppercase tracking-[0.15em] text-muted-foreground">Esta unidade faz parte de um kit</p>
          <h2 className="font-display text-h2 leading-tight">{kit.name}</h2>
          <p className="mt-1 text-body text-muted-foreground">
            {n > 0 ? `Kit completo com ${n} produtos` : "Kit completo"} · <b className="money text-foreground">{brl(price)}</b> · cartão parcelado
          </p>
        </div>
      </div>
      <Link to="/produto/$slug" params={{ slug: kit.slug }} className="btn-compra mt-4 flex items-center justify-center rounded-md py-3 text-center font-bold">
        Ver o kit completo
      </Link>
    </section>
  );
}

/** Produto solo cujo combo ganha destaque logo abaixo do preço (os dois serviços começam pelo anti-resíduo). */
const COMBO_EM_DESTAQUE: Record<string, string> = {
  "progressiva-fio-de-luz": "combo-fio-de-luz-shampoo-anti-residuo",
  "botox-vonix": "combo-botox-vonix-anti-residuo",
};

export function ComboDestaque({ slug }: { slug: string }) {
  const cart = useCart();
  const nav = useNavigate();
  // Com cupom, o combo sai pelo preço cheio dele (nem o cupom nem o Pix entram): mostra esse valor e não a diferença no Pix.
  const hidratado = useHydrated();
  const temCupom = hidratado && !!(getRef() || getPrize());
  const alvo = COMBO_EM_DESTAQUE[slug];
  const combo = alvo ? getProduct(alvo) : undefined;
  const variante = combo?.variants[0];
  if (!combo || !variante) return null;
  const net = lineTotals(variante.price, 1, undefined, combo.slug).net;
  const solo = getProduct(slug)!.variants[0]!;
  const aMais = (Math.round(pixPrice(net) * 100) - Math.round(pixPrice(solo.price) * 100)) / 100;
  const deFora = ficaDeFora(cart.lines, { slug: combo.slug, variant: variante.label, qty: 1 }).some((l) => l.qty > 1 || !jaTraz(combo, l.product));
  // Um toque leva só o combo ao pagamento. O que ele já traz e estava avulso no carrinho sai (1 unidade), para não pagar em dobro; o resto fica guardado.
  const levar = () => {
    if (!cart.lines.some((l) => l.slug === combo.slug)) {
      const saiu = new Set<string>();
      for (const l of [...cart.lines].sort((x, y) => Number(!!x.offer) - Number(!!y.offer)))
        if (jaTraz(combo, l.product) && !saiu.has(l.slug)) {
          saiu.add(l.slug);
          cart.setQty(l.slug, l.variant, l.qty - 1, l.offer);
        }
      track("add_to_cart", { value: net, items: [toItem(combo, variante.label, net)] });
    }
    cart.comprarSo(combo.slug, variante.label, 1);
    void nav({ to: "/checkout" });
  };
  return (
    <div className="mt-3 rounded-xl border-2 border-[#c9a24b] bg-white p-3" data-testid="combo-destaque">
    <Link to="/produto/$slug" params={{ slug: combo.slug }} className="flex items-center gap-3">
      <img src={combo.images[0]} alt="" width={80} height={80} loading="lazy" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
      <span className="min-w-0">
        <span className="block text-small font-bold">Leve junto o Shampoo Anti-Resíduo</span>
        <span className="block text-small text-muted-foreground">É o primeiro passo antes {slug === "botox-vonix" ? "do botox" : "da progressiva"}.</span>
        <span className="mt-1 block text-body">
          <s className="text-muted-foreground">{brl(variante.price)}</s> <b className="money">{brl(temCupom ? net : pixPrice(net))}</b>{temCupom ? "" : " no Pix"}
        </span>
        <span className="block text-small font-semibold underline">Ver o combo</span>
      </span>
    </Link>
      {aMais > 0 && !temCupom && <p className="mt-3 text-center text-small font-bold text-emerald-700">+ {brl(aMais)} no Pix e o shampoo vai junto</p>}
      <button type="button" onClick={levar} className="mt-2 flex min-h-11 w-full items-center justify-center rounded-full border-2 border-[#7a5a14] bg-white px-4 text-body font-bold text-[#3f2c06]">
        Levar o combo
      </button>
      {hidratado && deFora && <p className="mt-2 text-center text-small text-muted-foreground">Leva só o combo. O resto do carrinho fica guardado.</p>}
    </div>
  );
}

function ProductPage() {
  const p = Route.useLoaderData();
  const cart = useCart();
  const fav = useFavorites();
  const { audience } = useAudience();
  const nav = useNavigate();
  const [vi, setVi] = useState(0);
  const [qty, setQty] = useState(1);
  const v = p.variants[vi] ?? p.variants[0]!;
  const sel = lineTotals(v.price, qty, undefined, p.slug);
  const youshopCheckout = useYouShopCheckout(p.slug, v.label, sel.net, DIRECT_BUY_FROM_PRODUCT && qty === 1 && cart.count === 0);
  const compare = vi === 0 ? p.compareBase : null;
  const off = discountPct(compare, v.price);
  const related = forAudience(
    vitrine.filter((x) => x.category === p.category && x.slug !== p.slug),
    audience,
  ).slice(0, 4);
  const discounted = sel.net < sel.gross;
  const unitPrice = sel.net / sel.units;
  useEffect(() => {
    // O preço que a cliente vê e paga: no combo já vem com o desconto.
    track("view_item", { value: unitPrice, items: [toItem(p, v.label, unitPrice)] });
  }, [p.slug]);
  const registrarAdd = () =>
    track("add_to_cart", {
      value: unitPrice * sel.units,
      items: [toItem(p, v.label, unitPrice, sel.units)],
    });
  const galleryVideos = productGalleryVideosFor(p.slug);
  const isComboLine = sel.combo;
  const total = sel.net;
  const anuncio = PAGINAS_ANUNCIO[p.slug];
  const rolou = useRolou();
  const soNoComputador = anuncio ? "max-lg:hidden" : "";
  useVendidosDoSite();
  const prova = provaDe(p);
  const selo = prova.selo && (
    <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#efe3cc] px-3 py-1 text-small font-semibold text-[#6b1e3a]" data-testid="prova-selo">
      <BadgeCheck className="h-4 w-4" aria-hidden="true" /> {prova.selo}{prova.vendidos >= 10 && !prova.selo.includes("unidades") ? ` · ${prova.vendidos} unidades vendidas` : ""}
    </p>
  );
  const escolhido = { slug: p.slug, variant: v.label, qty };
  const comprar = () => {
    // Leva só este produto, na quantidade da tela. Somar com o que ficou de outra visita mandava a cliente para a Appmax,
    // com produto que ela não pediu agora. O resto fica guardado e volta com um toque (CarrinhoGuardado).
    if (!cart.lines.some((l) => l.slug === p.slug && l.variant === v.label && !l.offer)) registrarAdd();
    cart.comprarSo(p.slug, v.label, qty);
    void nav({ to: "/checkout" });
  };
  const primeiraTela = anuncio && !youshopCheckout && (
    <div className="mt-2" data-testid="primeira-tela">
      <h1 className="font-display text-h2 leading-tight">{anuncio.titulo}</h1>
      <p className="mt-0.5 text-body font-bold">{anuncio.frase}</p>
      <p className="text-small text-muted-foreground">{anuncio.apoio}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <span className="money text-h1 font-bold leading-none">{brl(pixPrice(v.price))}</span>
        <span className="text-body">no Pix</span>
        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-small font-bold text-white">5% OFF</span>
      </div>
      <p className="mt-0.5 text-small text-muted-foreground">ou {brl(v.price)} em até {installments(v.price).count}x de {brl(parcelaVitrine(v.price))} sem juros</p>
      <p className="mt-1 flex items-center gap-1.5 text-small font-semibold text-emerald-700">
        <Truck className="h-4 w-4 shrink-0" aria-hidden="true" /> Frete grátis acima de R$ 179,90 · demais compras R$ 15 para todo o Brasil
      </p>
      <button type="button" onClick={comprar} className="btn-compra mt-2 w-full rounded-full py-3 text-body font-bold">
        Comprar
      </button>
      <AvisoSoEste item={escolhido} className="text-center" />
      <p className="mt-1 text-center text-small text-muted-foreground">{anuncio.uso}</p>
    </div>
  );
  return (
    <Shell>
      <div className={`container-site py-4 pb-28 sm:py-8 lg:pb-8 ${anuncio ? "max-lg:pt-2" : ""}`}>
        <nav className="mb-6 hidden text-small text-muted-foreground sm:block">
          <Link to="/">Início</Link> /{" "}
          <Link to="/loja" search={{ categoria: p.category }}>
            {p.categoryLabel}
          </Link>{" "}
          / {anuncio ? p.name.replace(/ sem formol/i, "") : p.name}
        </nav>
        <div className={`grid lg:grid-cols-2 lg:gap-10 ${anuncio ? "gap-4" : "gap-10"}`}>
          <ProductGallery noCelular={primeiraTela || undefined} key={p.slug} images={productGalleryImagesFor(p.images)} name={p.name} {...(galleryVideos ? { videos: galleryVideos } : {})} />
          <div className="min-w-0">
            {!anuncio && (comboPct(p.slug) > 0 || !youshopCheckout) && <span className="inline-block rounded-md bg-emerald-600 px-3 py-1.5 text-body font-bold text-white">{comboPct(p.slug) > 0 ? `${comboPct(p.slug)}% OFF no combo` : "5% OFF"}</span>}
            <h1 className={`mt-3 font-display text-h1 ${soNoComputador}`}>{anuncio?.titulo ?? p.name}</h1>
            {/* Nas páginas dos anúncios o número de vendidos aparece uma vez só, logo abaixo das fotos. */}
            {anuncio ? <>{selo}<Stars slug={p.slug} hideEmpty /></> : <Stars slug={p.slug} />}
            <ReviewStrip slug={p.slug} />
            {(p.slug === "progressiva-fio-de-luz" || p.slug === "botox-vonix") && <QuemJaUsou grupo={p.slug === "botox-vonix" ? "botox" : "fio"} className="mt-4" />}
            <div className={`mt-4 ${soNoComputador}`} data-testid="product-price-block">
              {youshopCheckout ? (
                <span className="money text-h1 font-bold leading-none">{brl(sel.net)}</span>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {comboPct(p.slug) > 0 ? (
                      <>
                        <span className="text-body text-muted-foreground line-through">{brl(v.price)}</span>
                        <span className="money text-h1 font-bold leading-none">{brl(pixPrice(lineTotals(v.price, 1, undefined, p.slug).net))}</span>
                        <span className="text-body">no Pix</span>
                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-small font-bold text-white">{comboPct(p.slug)}% + 5% OFF</span>
                      </>
                    ) : (
                      <>
                        <span className="money text-h1 font-bold leading-none">{brl(pixPrice(v.price))}</span>
                        <span className="text-body">no Pix</span>
                        <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-small font-bold text-white">5% OFF</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-small text-muted-foreground">
                    {comboPct(p.slug) > 0 ? <>Ou <b className="font-semibold">{brl(lineTotals(v.price, 1, undefined, p.slug).net)}</b> em até <b className="font-semibold">{installments(lineTotals(v.price, 1, undefined, p.slug).net).count}x de {brl(parcelaVitrine(lineTotals(v.price, 1, undefined, p.slug).net))}</b> sem juros. O desconto de 5% do combo já está no preço e o Pix dá mais 5%.</> : <>Ou <b className="font-semibold">{brl(v.price)}</b> em até <b className="font-semibold">{installments(v.price).count}x de {brl(parcelaVitrine(v.price))}</b> sem juros</>}
                  </p>
                </>
              )}
            </div>
            <p className={`mt-3 flex items-center gap-2 text-body font-semibold text-emerald-700 ${soNoComputador}`} data-testid="frete-no-preco">
              <Truck className="h-5 w-5 shrink-0" aria-hidden="true" /> Frete grátis acima de R$ 179,90 · demais compras R$ 15 para todo o Brasil
            </p>
            <ComboDestaque slug={p.slug} />
            {!anuncio && selo}
            {appmaxNoSite.ligada ? <ShippingCalc subtotal={sel.net} slug={p.slug} variant={v.label} qty={qty} /> : <p className="mt-4 text-body text-muted-foreground">Frete grátis a partir de R$ 179,90. O valor do frete aparece no pagamento.</p>}
            <div className="mt-3">
              <ShareButton
                compact
                url={`${SITE_URL}/produto/${p.slug}`}
                title={`${p.name} — Vonix Hair`}
                text={`Olha esse produto da Vonix Hair: ${p.name}.`}
                label="Compartilhar"
              />
            </div>
            {p.short && (
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-muted p-3 text-small" data-testid="product-benefit">
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-action font-display text-name font-bold text-action-foreground">V</span>
                <span className="leading-snug">{p.short}</span>
              </div>
            )}
            {
              <div className="mt-6">
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 rounded-2xl bg-[#faf6ee] px-4 py-3.5">
                  <div>
                    <div className="text-small text-muted-foreground">
                      Seu pedido · {sel.units} {sel.units === 1 ? "unidade" : "unidades"}
                      {discounted ? ` · ${linePct(qty, p.slug)}% OFF` : ""}
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      {discounted ? (
                        <span className="money text-muted-foreground line-through">
                          {brl(sel.gross)}
                        </span>
                      ) : compare && compare > v.price ? (
                        <span className="money text-muted-foreground line-through">
                          {brl(compare * sel.units)}
                        </span>
                      ) : null}
                      <span className="money text-h2 font-semibold leading-tight">
                        {brl(sel.net)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-start gap-1 sm:items-end">
                    {discounted ? (
                      <span className="money rounded-full bg-[#eef8f2] px-3 py-1 text-body font-semibold text-[#2c6e55]">
                        Você economiza {brl(sel.gross - sel.net)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            }
            {p.variants.length > 1 && (
              <div className="mt-6">
                <div className="mb-2 text-body font-medium">Tamanho</div>
                <div className="flex flex-wrap gap-2">
                  {p.variants.map((x, k) => (
                    <button
                      key={x.label}
                      onClick={() => setVi(k)}
                      className={`rounded-full border px-4 py-2 text-body ${k === vi ? "border-foreground bg-foreground text-background" : "border-border"}`}
                    >
                      {x.label} · {brl(x.price)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {p.variants.length === 1 && (
              <div className="mt-4 text-body text-muted-foreground">Tamanho: {v.label}</div>
            )}
            <div className="mt-6 flex items-center gap-3">
              <div className="flex items-center rounded-full border border-border">
                <button
                  aria-label="Diminuir"
                  className="p-3"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-8 text-center" data-testid="qty">
                  {qty}
                </span>
                <button
                  aria-label="Aumentar"
                  className="p-3"
                  // Sem a Appmax, só dá para escolher a quantidade que tem link de pagamento.
                  onClick={() => setQty((q) => (appmaxNoSite.ligada || temLinkPronto([{ slug: p.slug, variant: v.label, ...lineTotals(v.price, q + 1, undefined, p.slug), qty: q + 1 }]) ? Math.min(99, q + 1) : q))}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <span className="text-small text-muted-foreground">unidade(s)</span>
              <button
                aria-label="Favoritar"
                onClick={() => fav.toggle(p.slug)}
                className="rounded-full border border-border p-3"
              >
                <Heart className={`h-4 w-4 ${fav.has(p.slug) ? "fill-foreground" : ""}`} />
              </button>
            </div>
            <div className="mt-4 grid gap-3">
              {youshopCheckout ? (
                <a href={youshopCheckout} data-testid="youshop-buy-now" className="btn-compra rounded-md font-bold shadow-[0_10px_22px_-12px_rgba(0,0,0,0.6)] flex items-center justify-center py-3.5 text-center">
                  Comprar agora na YouShop
                </a>
              ) : (
                <button
                  className="btn-compra rounded-md font-bold shadow-[0_10px_22px_-12px_rgba(0,0,0,0.6)] py-3.5"
                  onClick={comprar}
                >
                  Comprar agora
                </button>
              )}
            </div>
            <AvisoSoEste item={escolhido} />
            {youshopCheckout && (
              <p className="mt-2 text-small text-muted-foreground">
                No Pix você tem 5% OFF. Confira o frete e as parcelas no checkout da YouShop.
              </p>
            )}
            {!youshopCheckout && (
              <>
                <div className="mt-4">
                  <PaymentMethods />
                </div>
                <div className="mt-3">
                  <SecuritySeal />
                </div>
              </>
            )}
            <ul className="mt-4 space-y-1 text-body text-muted-foreground">
              <li>
                Frete grátis acima de R$ 179,90 · demais compras R$ 15 para todo o Brasil
              </li>
              <li>
                <Link
                  to="/$page"
                  params={{ page: "politica-de-trocas-e-devolucoes" }}
                  className="underline"
                >
                  7 dias para desistir da compra, conforme a lei
                </Link>
              </li>
              <li>
                <a href={WHATSAPP} target="_blank" rel="noreferrer" className="underline">
                  Dúvidas? Fale com a gente no WhatsApp
                </a>
              </li>
            </ul>
            <div className="mt-8"><ProvaSocial p={p} semRotulos={!!anuncio} semSelo={!!anuncio} /></div>
          </div>
        </div>
        <KitCross p={p} />
        {p.description && (
          <section className="mt-16 grid overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-2" data-testid="product-description-block">
            <div className="hidden bg-muted lg:block">
              <img src={webp(productGalleryImagesFor(p.images).at(-1) ?? p.images[0]!)} alt={p.name} loading="lazy" decoding="async" className="sticky top-24 h-auto max-h-[560px] w-full object-contain" />
            </div>
            <div className="p-4 md:p-8">
              <ProductDetails p={p} />
            </div>
          </section>
        )}
        <FaqSection items={FAQ_LOJA} nested testId="product-faq" />
        <ProductReviews slug={p.slug} />
        <ResultadosDoProduto slug={p.slug} nome={p.name} />
        <section className="mt-16" data-testid="product-qa" aria-label="Perguntas e respostas">
          <h2 className="mb-3">Perguntas &amp; respostas</h2>
          <p className="mb-4 text-body text-muted-foreground">Ficou com alguma dúvida sobre este produto? Pergunte para a nossa equipe.</p>
          <a
            href={`${WHATSAPP.split("?")[0]}?text=${encodeURIComponent(`Olá! Tenho uma dúvida sobre o produto ${p.name}.`)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center rounded-lg border border-foreground px-5 text-body font-semibold"
          >
            Perguntar no WhatsApp
          </a>
        </section>
        {related.length > 0 && (
          <section className="mt-20">
            <h2 className="mb-6 [&_em]:not-italic">
              Você também pode <em>gostar</em>
            </h2>
            <Grid carousel items={related} />
          </section>
        )}
      </div>
      <div className={`fixed inset-x-0 bottom-[var(--aviso,0px)] z-40 flex items-center gap-3 border-t border-border bg-white p-3 lg:px-[max(1rem,calc((100vw-1400px)/2+2rem))] ${anuncio && !rolou ? "max-lg:hidden" : ""}`}>
        <div className="min-w-0 leading-tight">
          {(discounted ? sel.gross : total) > (youshopCheckout || (discounted && !isComboLine) ? total : pixPrice(total)) && <div className="text-small text-muted-foreground line-through">{brl(discounted ? sel.gross : total)}</div>}
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-h2 font-bold leading-tight">{brl(youshopCheckout || (discounted && !isComboLine) ? total : pixPrice(total))}</span>
            {!youshopCheckout && <span className="rounded bg-[#e7fbfa] px-1.5 py-px text-small font-semibold text-[#007979]">{discounted && !isComboLine ? `-${linePct(qty, p.slug)}%` : "-5% PIX"}</span>}
          </div>
          <AvisoSoEste item={escolhido} curto />
        </div>
        {youshopCheckout ? (
          <a href={youshopCheckout} data-testid="youshop-sticky-buy" className="btn-compra ml-auto flex h-12 shrink-0 items-center gap-2 rounded-full px-7 text-body font-semibold">
            <ShoppingCart className="h-5 w-5" aria-hidden="true" /> Comprar
          </a>
        ) : (
          <button
            className="btn-compra ml-auto flex h-12 shrink-0 items-center gap-2 rounded-full px-7 text-body font-semibold"
            onClick={comprar}
          >
            <ShoppingCart className="h-5 w-5" aria-hidden="true" /> Comprar
          </button>
        )}
      </div>
    </Shell>
  );
}
