import { isJt } from "@/lib/shipping-pick";
import { useSyncExternalStore } from "react";
import raw from "@/data/products.json";
import teste from "@/data/teste-precos.json";
import { bfPct, vipPct } from "@/lib/black-friday";
import { soldFor } from "@/lib/sales";

export type Variant = { label: string; price: number };
export type Product = {
  slug: string;
  name: string;
  category: string;
  categoryLabel: string;
  short: string;
  description: string;
  images: string[];
  variants: [Variant, ...Variant[]];
  compareBase: number | null;
  reviews: number;
  /** Só nas unidades avulsas: slug do kit de onde a unidade veio. */
  kit?: string;
};

/** Produtos sem estoque por enquanto, ou que a Vonix não vende mais (Shampoo Hidratante Dep Tóc e os 4 combos que levam ele, 16 e 17/12/2026, pedido do dono): saem da loja, do sitemap e do catálogo da Meta. Para voltar, é só remover o slug daqui. */
export const OUT_OF_STOCK = new Set<string>(["plex-vonix", "perfume-capilar-vonix", "shampoo-hidratante-dep-toc", "combo-botox-vonix-shampoo", "combo-sos-shampoo", "combo-sos-reconstrutor", "combo-trio-shampoos-hidratantes"]);

/**
 * Teste de preços (13/11 a 20/11/2026): até "fim" valem os preços de teste-precos.json;
 * depois dessa data (prazo real) voltam sozinhos os preços de products.json. O preço é lido na hora, então vale também no servidor.
 */
export const TESTE_FIM = new Date(teste.fim);
export const testeAtivo = (now: Date = new Date()) => now < TESTE_FIM;
const testePrecos = teste.precos as Record<string, Record<string, number>>;
const comPrecoDeTeste = (p: Product): Product => ({
  ...p,
  variants: p.variants.map((v) => {
    const promo = testePrecos[p.slug]?.[v.label];
    if (promo === undefined) return v;
    const regular = v.price;
    return Object.defineProperty({ label: v.label }, "price", { enumerable: true, get: () => (testeAtivo() ? promo : regular) });
  }) as Product["variants"],
});
export const products = (raw as unknown as Product[])
  .filter((p) => !OUT_OF_STOCK.has(p.slug))
  .map(comPrecoDeTeste);
export const getProduct = (slug: string) => products.find((p) => p.slug === slug);

/** Slugs dos produtos que já vêm dentro dos combos do carrinho (lidos da lista "O QUE VEM NO COMBO"). */
export function incluidosNosCombos(cartSlugs: string[]): Set<string> {
  const out = new Set<string>();
  for (const s of cartSlugs) {
    const c = products.find((p) => p.slug === s);
    if (!c || !c.slug.startsWith("combo-")) continue;
    for (const m of c.description.matchAll(/^\*\*(.+?) — /gm)) {
      const item = products.find((p) => p.name === m[1] && !p.slug.startsWith("combo-"));
      if (item) out.add(item.slug);
    }
  }
  return out;
}

/** Vitrine: combos novos + produtos solos (os kits antigos e as unidades avulsas deles ficam fora; o endereço de cada um continua valendo). */
/** Kits antigos que voltaram à vitrine: Ultra Blond (26/11/2026; saiu em 02/12 e voltou em 14/12/2026, pedido do dono), Desmaia e Coco Nutri (13/12/2026, pedido do dono). As unidades avulsas deles continuam fora. */
const KITS_NA_VITRINE = new Set(["kit-matizador-shampoo-e-mascara", "kit-desmaia", "kit-coco-nutri"]);
const SOLTOS_OCULTOS = (p: Product) =>
  p.category === "avulsos" || (p.category === "kits" && !p.slug.startsWith("combo-") && !KITS_NA_VITRINE.has(p.slug));
/** Linha Whey Protein fora da vitrine (24/11/2026): o dono não vende mais. */
const SEM_WHEY = (p: Product) => !/whey/i.test(p.slug);
/** Combos, kits e produtos que o dono mandou tirar (02 e 03/12/2026; Botox Line e Botox Line Matizador com formol em 14/12/2026): saem das listas e sugestões; a página de cada um continua abrindo. Para voltar, é só tirar daqui. */
export const COMBOS_FORA_DA_VITRINE: ReadonlySet<string> = new Set([
  "combo-fio-de-luz-completo", "combo-fio-de-luz-serum", "combo-diamond-shampoo-anti-residuo",
  "combo-diamond-defrizante", "combo-lift-em-gel-shampoo", "combo-lift-em-gel-serum", "combo-special-matizadora-shampoo",
  "combo-special-matizadora-reparador", "combo-botox-vonix-shampoo", "combo-botox-vonix-nutri-repair", "combo-botox-line-shampoo",
  "combo-sos-shampoo", "combo-sos-queratina-cistina", "combo-sos-reconstrutor", "combo-teia-coco-nutri-shampoo",
  "combo-teia-anabolizante-shampoo", "combo-queratina-em-massa-shampoo", "combo-selagem-diamond-shampoo", "combo-finalizacao-serum",
  "combo-perfume-e-serum", "combo-trio-shampoos-hidratantes", "botox-line", "botox-line-matizador",
]);
export const foraDaVitrine = (slug: string) => COMBOS_FORA_DA_VITRINE.has(slug);
/** Lista do catálogo da Meta: mantém os combos escondidos, para não quebrar anúncio antigo. */
export const vitrineCatalogo = products.filter((p) => !SOLTOS_OCULTOS(p) && SEM_WHEY(p));
export const vitrine = vitrineCatalogo.filter((p) => !foraDaVitrine(p.slug));

/** Parcelas sem juros: até 3x, igual ao que a YouShop cobra sem acréscimo (conferido em 02/12/2026). */
export const MAX_INSTALLMENTS = 3;
/** Desconto no Pix: 5% (volta em 16/11/2026), só em itens sem outra oferta e sem cupom por cima. */
export const PIX_DISCOUNT = 0.05;
export const WHATSAPP =
  "https://wa.me/5531971185662?text=Ol%C3%A1%21+Vim+pelo+SITE+vonixhair.com+e+preciso+de+ajuda.";

export const SITE_URL = "https://vonixhair.com";
export const INSTAGRAM ="https://www.instagram.com/vonixhairoficial";
/** Página oficial, confirmada pelo dono. */
export const FACEBOOK = "https://www.facebook.com/profile.php?id=61572904202038";

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const cents = (v: number) => Math.round(v * 100);

/** Centavos no Pix como a YouShop calcula: no desconto de 5%, o meio centavo arredonda para o par (R$ 173,90 vira R$ 165,20). */
function pixCents(c: number) {
  const raw = c * Math.round(PIX_DISCOUNT * 100);
  let off = Math.floor(raw / 100);
  const rest = raw % 100;
  if (rest > 50 || (rest === 50 && off % 2 === 1)) off += 1;
  return c - off;
}

/** Preço no Pix derivado do preço de venda (5% de desconto). */
export const pixPrice = (v: number) => pixCents(cents(v)) / 100;

/** Preço do complemento do carrinho (5% OFF no próprio item): regra própria, separada do Pix. */
export const complementPrice = (v: number) => Math.round((cents(v) * 95) / 100) / 100;

/** Parcela anunciada na vitrine e na página do produto, arredondada como a YouShop mostra. */
export const parcelaVitrine = (v: number) => Math.round(cents(v) / MAX_INSTALLMENTS) / 100;

/** Splits a total into up to MAX_INSTALLMENTS interest-free parcels; the first absorbs leftover cents. */
export function installments(total: number, n = MAX_INSTALLMENTS) {
  const t = cents(total);
  const base = Math.floor(t / n);
  const first = t - base * (n - 1);
  return { count: n, value: base / 100, first: first / 100 };
}

const CEP_KEY = "vonix-cep";
export const getSavedCep = () => (typeof window === "undefined" ? "" : (localStorage.getItem(CEP_KEY) ?? ""));
export const saveCep = (cep: string) => {
  if (typeof window !== "undefined") localStorage.setItem(CEP_KEY, cep);
};
export const maskCep = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};
/** What the customer gets in the item: kit piece count (from "O QUE VEM NO KIT") and/or the size(s). */
export function contentLabel(p: Product, short = false) {
  const sizes = [...new Set(p.variants.map((v) => v.label.replace(/^[^\d]*/, "").replace(/\s+/g, "").trim()).filter(Boolean))];
  const sizeText = sizes.join(" · ");
  if (p.category === "kits") {
    const block = p.description.match(/\*\*O QUE VEM NO (?:KIT|COMBO)\*\*\s*([\s\S]*?)\n---/)?.[1];
    const n = block ? block.split("\n").filter((l) => l.trim().startsWith("**")).length : 0;
    if (n) return `${short ? "" : "Kit com "}${n} produtos${sizeText ? ` · ${sizeText}` : ""}`;
    return sizeText ? `Kit · ${sizeText}` : "Kit";
  }
  return sizeText;
}

export const discountPct =(compare: number | null, price: number) =>
  compare && compare > price ? Math.round((1 - price / compare) * 100) : 0;

/* ---------- professional classification (explicit metadata) ---------- */
/**
 * Salon-only products: progressivas and the Fio de Luz line (user-confirmed),
 * plus items whose own description/short text confirms salon use.
 * Everything else is "both" (home + professional).
 */
export const PRO_ONLY = new Set([
  "combo-botox-vonix-anti-residuo",
  "combo-fio-de-luz-shampoo-anti-residuo", "combo-fio-de-luz-completo", "combo-fio-de-luz-serum", "combo-diamond-shampoo-anti-residuo", "combo-diamond-defrizante", "combo-lift-em-gel-shampoo", "combo-lift-em-gel-serum", "combo-special-matizadora-shampoo", "combo-special-matizadora-reparador", "combo-selagem-diamond-shampoo", "combo-botox-vonix-shampoo", "combo-botox-vonix-nutri-repair",
  "progressiva-fio-de-luz",
  "progressiva-diamond",
  "progressiva-lift-em-gel",
  "progressiva-vonix-special-matizadora",
  "shampoo-fio-de-luz-anti-residuo",
  "botox-vonix",
  "selagem-termica-diamond",
  "kit-cauterizacao",
]);
export const isProOnly = (slug: string) => PRO_ONLY.has(slug);

/* ---------- line offers: 5% cart complement, salon promotions 2un/12% and 3un/15% ---------- */
export type Offer = "comp5" | "kit2" | "kit3";
export const OFFER_LABEL: Record<Offer, string> = {
  comp5: "5% OFF neste item",
  kit2: "Kit 2 unidades",
  kit3: "Kit 3 unidades",
};

/** Desconto por quantidade (Leve 2 / Leve 3) retirado em 03/12/2026 a pedido do dono: levar mais unidades não muda o preço. */
export const volumePct = (_qty: number) => 0;

/** Desconto automático dos combos (25/11/2026): 5% no preço, e o Pix soma mais 5% por cima (total 10% no Pix). Vale para combo pronto e para combo montado (5% em cada item). */
export const COMBO_PCT = 5;
export const comboPct = (slug?: string) => (slug?.startsWith("combo-") ? COMBO_PCT : 0);

/** Desconto que vale na linha: o maior entre o "leve mais", o do combo e a Black Friday do produto (nunca somam). */
export const linePct = (qty: number, slug?: string, now?: Date) => Math.max(volumePct(qty), bfPct(slug, now), comboPct(slug));

/** Line totals in cents-safe math. Without an offer the volume discount follows qty; kit2/kit3 (old carts) count kits, comp5 is the 5% cart complement. */
export function lineTotals(price: number, qty: number, offer?: Offer, slug?: string, now?: Date) {
  const u = cents(price);
  /** Linha de combo (pronto ou montado): o Pix soma 5% por cima. Se o "leve mais" ou a Black Friday for maior, vale só o maior, sem Pix. */
  const combo = offer === "comp5" || (comboPct(slug) > 0 && comboPct(slug) >= Math.max(volumePct(qty), bfPct(slug, now)));
  if (offer === "kit2") {
    const kit = u * 2;
    return { gross: (u * 2 * qty) / 100, net: (kit * qty) / 100, units: 2 * qty, combo: false };
  }
  if (offer === "kit3") {
    const kit = u * 3;
    return { gross: (u * 3 * qty) / 100, net: (kit * qty) / 100, units: 3 * qty, combo: false };
  }
  if (offer === "comp5") {
    const unit = Math.round((u * 95) / 100);
    return { gross: (u * qty) / 100, net: (unit * qty) / 100, units: qty, combo };
  }
  const gross = u * qty;
  return { gross: gross / 100, net: Math.round((gross * (100 - linePct(qty, slug, now))) / 100) / 100, units: qty, combo };
}

/** A line is "on offer" when it carries a line offer OR the volume discount made it cheaper: then Pix 5% and coupons do not stack. */
export const lineHasOffer = (l: { net: number; gross: number; offer?: Offer | undefined }) => !!l.offer || l.net < l.gross;

/* ---------- persistent cart & favorites ---------- */
export type CartItem = { slug: string; variant: string; qty: number; offer?: Offer };

/**
 * Old carts kept "combos" (kit2/kit3 = N kits). Now the discount follows the quantity, so a combo becomes plain units
 * (merged with the same product's units) and the volume discount is recalculated from the total.
 */
export function migrateCart(items: CartItem[]): CartItem[] {
  const out: CartItem[] = [];
  if (!Array.isArray(items)) return out;
  for (const i of items) {
    if (!i || typeof i !== "object" || typeof i.slug !== "string" || !i.slug.trim() || typeof i.variant !== "string" || !i.variant.trim()) continue;
    const rawQty: unknown = i.qty;
    const qty = typeof rawQty === "number" ? rawQty : typeof rawQty === "string" && /^\d+$/.test(rawQty.trim()) ? Number(rawQty.trim()) : NaN;
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) continue;
    const safeQty = Math.min(99, qty);
    const units = i.offer === "kit2" ? safeQty * 2 : i.offer === "kit3" ? safeQty * 3 : safeQty;
    const offer: Offer | undefined = i.offer === "comp5" ? "comp5" : undefined;
    // Tamanho que mudou de nome no catálogo ("300ml" virou "1L"): troca já aqui, senão o frete e os botões não acham a linha.
    const tamanhos = getProduct(i.slug)?.variants;
    const variant = !tamanhos?.[0] || tamanhos.some((v) => v.label === i.variant) ? i.variant : tamanhos[0].label;
    const ex = out.find((o) => o.slug === i.slug && o.variant === variant && o.offer === offer);
    if (ex) ex.qty = Math.min(99, ex.qty + units);
    else out.push({ slug: i.slug, variant, qty: Math.min(99, units), ...(offer ? { offer } : {}) });
  }
  return out;
}

/** "session" storage forgets the choice when the visit ends, so the visitor chooses again next time. */
function createStore<T>(key: string, initial: T, kind: "local" | "session" = "local", migrate?: (s: T) => T) {
  let state = initial;
  let loaded = false;
  const subs = new Set<() => void>();
  const storage = () => (kind === "session" ? sessionStorage : localStorage);
  const load = () => {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      const s = storage().getItem(key);
      if (s) state = migrate ? migrate(JSON.parse(s)) : JSON.parse(s);
    } catch {
      /* ignore */
    }
  };
  return {
    get: () => {
      load();
      return state;
    },
    server: () => initial,
    set: (fn: (s: T) => T) => {
      load();
      state = fn(state);
      try {
        storage().setItem(key, JSON.stringify(state));
      } catch {
        /* Keep the in-memory cart usable even when browser storage is unavailable or full. */
      }
      subs.forEach((f) => f());
    },
    sub: (f: () => void) => {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

const cartStore = createStore<CartItem[]>("vonix-cart", [], "local", migrateCart);
/** O que estava no carrinho quando a pessoa apertou "Comprar" em outro produto: não vai junto nem some, e ela põe de volta se quiser. */
const guardadoStore = createStore<CartItem[]>("vonix-cart-guardado", [], "local", migrateCart);
const favStore = createStore<string[]>("vonix-favs", []);

const chaveItem = (i: { slug: string; variant: string; offer?: Offer | undefined }) => `${i.slug}|${i.variant}|${i.offer ?? ""}`;
/** O que há em `lista` e falta em `carrinho` (o mesmo item em quantidade maior também conta). */
const faltaNoCarrinho = (lista: CartItem[], carrinho: CartItem[]) =>
  lista.filter((i) => !carrinho.some((c) => chaveItem(c) === chaveItem(i) && c.qty >= i.qty));
/** Junta sem somar: do mesmo item fica a quantidade maior. */
const juntarSemSomar = (a: CartItem[], b: CartItem[]) => [...faltaNoCarrinho(a, b), ...b.filter((i) => !faltaNoCarrinho(a, b).some((x) => chaveItem(x) === chaveItem(i)))];

/** False while the page is server-rendered/hydrating, so pages that depend on localStorage don't flash an empty state. */
export const useHydrated = () => useSyncExternalStore(() => () => undefined, () => true, () => false);

/** Do carrinho, o que "Comprar" este item deixa de fora. O mesmo produto e tamanho, em quantidade igual ou menor, já está na compra. */
export const ficaDeFora = <T extends { slug: string; variant: string; qty: number }>(carrinho: T[], novo: { slug: string; variant: string; qty: number }) =>
  carrinho.filter((i) => i.slug !== novo.slug || i.variant !== novo.variant || i.qty > novo.qty);

/** Itens guardados com o produto, o preço de hoje e os descontos da linha. */
export const linhasDoCarrinho = (items: CartItem[]) =>
  items
    .map((i) => {
      const p = getProduct(i.slug);
      const v = p?.variants.find((x) => x.label === i.variant) ?? p?.variants[0];
      if (!p || !v) return null;
      const t = lineTotals(v.price, i.qty, i.offer, p.slug);
      const pct = t.gross > 0 ? Math.round((1 - t.net / t.gross) * 100) : 0;
      return { ...i, variant: v.label, product: p, price: v.price, gross: t.gross, net: t.net, units: t.units, total: t.net, pct, combo: t.combo };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

export function useCart() {
  const items = useSyncExternalStore(cartStore.sub, cartStore.get, cartStore.server);
  const lines = linhasDoCarrinho(items);
  const subtotal = cents(lines.reduce((s, l) => s + l.gross, 0)) / 100;
  const netSubtotal = cents(lines.reduce((s, l) => s + l.net, 0)) / 100;
  const count = lines.reduce((s, l) => s + l.units, 0);
  const key = chaveItem;
  /** Quem tira um item não quer que ele volte pelo quadro dos guardados. */
  const tirarDosGuardados = (sai: (i: CartItem) => boolean) => {
    if (guardadoStore.get().some(sai)) guardadoStore.set((g) => g.filter((i) => !sai(i)));
  };
  return {
    lines,
    subtotal,
    netSubtotal,
    count,
    add: (slug: string, variant: string, qty = 1, offer?: Offer) =>
      cartStore.set((s) => {
        const k = key({ slug, variant, offer });
        const ex = s.find((i) => key(i) === k);
        return ex
          ? s.map((i) => (key(i) === k ? { ...i, qty: Math.min(99, i.qty + qty) } : i))
          : [...s, { slug, variant, qty: Math.min(99, qty), ...(offer ? { offer } : {}) }];
      }),
    setQty: (slug: string, variant: string, qty: number, offer?: Offer) => {
      const k = key({ slug, variant, offer });
      if (qty <= 0) tirarDosGuardados((i) => key(i) === k);
      cartStore.set((s) =>
        qty <= 0 ? s.filter((i) => key(i) !== k) : s.map((i) => (key(i) === k ? { ...i, qty: Math.min(99, qty) } : i)),
      );
    },
    remove: (slug: string, variant: string, offer?: Offer) => {
      const k = key({ slug, variant, offer });
      tirarDosGuardados((i) => key(i) === k);
      cartStore.set((s) => s.filter((i) => key(i) !== k));
    },
    /** "Comprar": o carrinho passa a ter só este produto, na quantidade da tela. O resto fica guardado. */
    comprarSo: (slug: string, variant: string, qty: number) => {
      const novo: CartItem = { slug, variant, qty: Math.min(99, qty) };
      const resto = ficaDeFora(cartStore.get(), novo);
      // O que está sendo comprado agora também sai dos guardados, senão "Colocar de volta" traria em dobro.
      if (resto.length || guardadoStore.get().length) guardadoStore.set((g) => ficaDeFora(juntarSemSomar(g, resto), novo));
      cartStore.set(() => [novo]);
    },
    /** Paga só parte de uma linha: o resto dela, e o resto do carrinho, fica guardado. */
    comprarParte: (slug: string, variant: string, qty: number) => {
      const resto = cartStore.get().flatMap((i) => (i.slug !== slug || i.variant !== variant ? [i] : i.qty > qty ? [{ ...i, qty: i.qty - qty }] : []));
      if (resto.length || guardadoStore.get().length) guardadoStore.set((g) => juntarSemSomar(g.filter((i) => i.slug !== slug || i.variant !== variant), resto));
      cartStore.set(() => [{ slug, variant, qty }]);
    },
    /** Compra paga: tira o que foi pago (por padrão, o carrinho todo) daqui e dos guardados. */
    clear: (pagos: CartItem[] = cartStore.get()) => {
      const pago = (i: CartItem) => pagos.some((p) => p.slug === i.slug && p.variant === i.variant);
      tirarDosGuardados(pago);
      cartStore.set((s) => s.filter((i) => !pago(i)));
    },
  };
}

/** O que ficou guardado pelo botão "Comprar" e ainda não está no carrinho. */
export function useGuardados() {
  const carrinho = useSyncExternalStore(cartStore.sub, cartStore.get, cartStore.server);
  const guardado = useSyncExternalStore(guardadoStore.sub, guardadoStore.get, guardadoStore.server);
  return {
    itens: faltaNoCarrinho(guardado, carrinho).flatMap((i) => {
      const product = getProduct(i.slug);
      return product ? [{ ...i, product }] : [];
    }),
    devolver: () => {
      const volta = guardadoStore.get();
      cartStore.set((s) => juntarSemSomar(s, volta));
      guardadoStore.set(() => []);
    },
    esquecer: () => guardadoStore.set(() => []),
  };
}

export function useFavorites() {
  const favs = useSyncExternalStore(favStore.sub, favStore.get, favStore.server);
  return {
    favs,
    has: (s: string) => favs.includes(s),
    toggle: (s: string) =>
      favStore.set((f) => (f.includes(s) ? f.filter((x) => x !== s) : [...f, s])),
  };
}

export const NEEDS: Record<string, RegExp> = {
  "Hidratação": /hidrat/i,
  "Reconstrução": /reconstru|reparação|repair|queratina/i,
  "Controle de Frizz": /frizz/i,
  "Cabelos com Química": /química|quimica|loir|coloração|matiz/i,
  "Nutrição": /nutri/i,
};
export const TYPES: Record<string, (p: Product) => boolean> = {
  Progressiva: (p) => /progressiva/i.test(p.name),
  "Máscara": (p) => /máscara/i.test(p.name),
  Kits: (p) => p.category === "kits",
  Avulsos: (p) => p.category === "avulsos",
  Finalizadores: (p) => p.category === "finalizadores",
};
export const BEST_SELLERS = ["combo-fio-de-luz-shampoo-anti-residuo", "progressiva-fio-de-luz", "botox-vonix", "mascara-efeito-teia-coco-nutri"];

export const MAX_DISCOUNT = Math.max(...products.map((p) => discountPct(p.compareBase, p.variants[0].price)));

/**
 * Order totals in cents, line-aware.
 * - Free shipping: product subtotal BEFORE any discount strictly above R$ 150.
 * - Pix: PIX_DISCOUNT (5%) só nas linhas sem oferta de quantidade e só quando NÃO há cupom aplicado.
 * - Line offers (comp5/kit2/kit3) are already baked into each line's net and
 *   are NEVER cumulative: Pix 5% and coupons apply only to lines without an offer.
 */
export function checkoutTotals(
  lines: { gross: number; net: number; offer?: Offer | undefined; combo?: boolean | undefined; slug?: string }[],
  method: "pix" | "card" | "boleto",
  couponPct = 0,
  vip = false,
) {
  const gross = cents(lines.reduce((s, l) => s + l.gross, 0));
  const net = cents(lines.reduce((s, l) => s + l.net, 0));
  // Cupom VIP: cada produto da oferta fica no maior desconto (o da linha ou o VIP), sem somar e sem Pix por cima.
  const vipDisc = vip
    ? lines.reduce((s, l) => {
        const pct = vipPct(l.slug);
        return s + (pct ? Math.max(0, cents(l.net) - Math.round((cents(l.gross) * (100 - pct)) / 100)) : 0);
      }, 0)
    : 0;
  const normais = vip ? lines.filter((l) => !vipPct(l.slug)) : lines;
  const eligible = cents(normais.reduce((s, l) => s + (lineHasOffer(l) ? 0 : l.net), 0));
  // Linhas de combo aceitam o Pix por cima do desconto do combo (cupom continua só nas linhas sem oferta).
  const pixBase = eligible + cents(normais.reduce((s, l) => s + (l.combo && lineHasOffer(l) ? l.net : 0), 0));
  const couponDisc = vip ? vipDisc : Math.round(eligible * couponPct);
  const pixDisc =
    method === "pix" && couponPct === 0 ? pixCents(pixBase - (vip ? 0 : couponDisc)) - (pixBase - (vip ? 0 : couponDisc)) : 0;
  const total = net - couponDisc + pixDisc;
  return {
    gross: gross / 100,
    offerDiscount: (gross - net) / 100,
    couponDiscount: couponDisc / 100,
    pixDiscount: (-pixDisc + 0) / 100,
    discount: (gross - total) / 100,
    net: total / 100,
    hasOffers: lines.some(lineHasOffer),
  };
}

/* ---------- audience shortcut (casa / salão), persisted per browser ---------- */
export type Audience = "casa" | "salao" | null;
export const resolveAudience = (saved: Audience, uso?: string): Audience =>
  saved ?? (uso === "casa" || uso === "salao" ? uso : null);

export const hasProPromo = (_p: Product) => true;

/** Display only: price is always the catalog price; the buy-more promotions are chosen on the product page. */
export function cardPricing(p: Product, _audience: Audience) {
  const price = p.variants[0].price;
  return { professional: hasProPromo(p), price, pix: pixPrice(price), parcels: installments(price) };
}
const audienceStore = createStore<Audience>("vonix-audience", null, "session");

/** Chemical-service products (progressivas, botox, selagem): they go last in the home area. */
const isChemicalLine = (p: Product) => isProOnly(p.slug) || p.category === "quimica" || p.slug.startsWith("selagem");

/**
 * Both areas list every product; only the order changes (stable within each group):
 * - casa: home products first, the rest next, progressivas/botox at the end;
 * - salão: professional products first (by professional relevance), home products at the bottom.
 */
export const forAudience = (items: Product[], audience: Audience) => {
  if (audience === "casa") {
    const rank = (p: Product) => (USAGE["casa"]?.(p) ? 0 : isChemicalLine(p) ? 2 : 1);
    return [...items].sort((a, b) => rank(a) - rank(b));
  }
  if (audience === "salao") {
    const pro = professionalRelevance(items.filter((p) => USAGE["salao"]?.(p)));
    return [...pro, ...items.filter((p) => !USAGE["salao"]?.(p))];
  }
  return items;
};
/** Unidades avulsas de um kit, na ordem do kit. */
export const kitItems = (kitSlug: string): Product[] => products.filter((p) => p.category === "avulsos" && p.kit === kitSlug);

/** Ordem de vitrine do curso: o que mais vende vem primeiro (da esquerda para a direita). Avulsos herdam a venda do kit. Estável: empate mantém a ordem do catálogo. */
const saleRank = (p: Product) => soldFor(p.slug) || (p.kit ? soldFor(p.kit) : 0);
export const bySales = <T extends Product>(items: T[]): T[] =>
  items.map((p, i) => [p, i] as const).sort((a, b) => saleRank(b[0]) - saleRank(a[0]) || a[1] - b[1]).map(([p]) => p);

/** "Mais desejados" da home: o que mais vende (sem as unidades avulsas), já na ordem da área escolhida. */
export const HOME_FIRST = ["progressiva-fio-de-luz", "botox-vonix"]; // sempre os dois primeiros em "Mais desejados", só produtos solos (ordem do Lucas, 24/11/2026)
export const homeBestSellers = (audience: Audience, max = 8): Product[] => {
  const list = forAudience(bySales(vitrine.filter((p) => p.category !== "avulsos" && p.category !== "kits")), audience);
  // Em "Para mim" (casa) a regra antiga continua: química por último; nas demais telas os dois entram na frente.
  const pins = audience === "casa" ? [] : HOME_FIRST;
  const first = pins.map((slug) => list.find((p) => p.slug === slug)).filter((p): p is Product => !!p);
  return [...first, ...list.filter((p) => !pins.includes(p.slug))].slice(0, max);
};

export function useAudience() {
  const audience = useSyncExternalStore(audienceStore.sub, audienceStore.get, audienceStore.server);
  return { audience, set: (a: Audience) => audienceStore.set(() => a) };
}

/** Usage filters based only on indications confirmed in the catalog descriptions. */
/** Home / salon indications, fixed explicitly so editing a product's copy never changes where it is listed. */
const CASA_TEXT = new Set([
  "progressiva-fio-de-luz", "mascara-reparacao-nutri-repair", "kit-banana-e-mel", "kit-cronograma-capilar", "kit-whey-protein", "kit-desmaia",
  "mascara-hidratacao-lanolina-karite", "mascara-efeito-teia-tomba-cabelo", "mascara-hidratante-argan-cartamo-coco", "mascara-efeito-teia-coco-nutri", "mascara-efeito-teia-anabolizante",
  "kit-coco-nutri", "mousse-flash", "mascara-efeito-teia-desmaia-cabelo", "kit-matizador-shampoo-e-mascara", "shampoo-hidratante-dep-toc",
  "kit-cachos", "reparador-de-pontas", "serum-argan",
]);
const SALAO_TEXT = new Set([
  "progressiva-fio-de-luz", "botox-vonix", "mascara-reparacao-nutri-repair", "plex-vonix", "kit-cauterizacao", "mascara-hidratacao-lanolina-karite",
  "botox-line-matizador", "mascara-efeito-teia-tomba-cabelo", "mascara-hidratante-argan-cartamo-coco", "mascara-efeito-teia-coco-nutri", "mascara-efeito-teia-anabolizante", "botox-vonix-matizador",
  "mascara-whey-protein", "mousse-flash", "progressiva-diamond", "shampoo-diamond-anti-residuo", "mascara-efeito-teia-desmaia-cabelo",
  "kit-matizador-shampoo-e-mascara", "progressiva-lift-em-gel", "progressiva-vonix-special-matizadora", "kit-cachos", "defrizante", "serum-argan", "sos-reconstrutor-capilar",
]);
export const USAGE: Record<string, (p: Product) => boolean> = {
  casa: (p) => !isProOnly(p.slug) && (p.category === "kits" || p.category === "avulsos" || p.category === "finalizadores" || CASA_TEXT.has(p.slug)),
  salao: (p) => isProOnly(p.slug) || (p.category === "quimica" && p.slug.startsWith("botox-")) || p.category === "kits" || p.category === "avulsos" || SALAO_TEXT.has(p.slug),
};

/** Professional relevance only; stable families based on catalog identifiers, never kit text. */
export function professionalFamilyRank(p: Product) {
  if (p.category === "quimica" && p.slug.startsWith("progressiva-")) return 0;
  if (p.category === "quimica" && p.slug.startsWith("botox-")) return 1;
  if (p.category === "lavatorio" && p.slug.startsWith("shampoo-")) return 2;
  if (p.category === "finalizadores" && p.slug.startsWith("defrizante")) return 3;
  return 4;
}

export const professionalRelevance = (items: Product[]) =>
  [...items].sort((a, b) => professionalFamilyRank(a) - professionalFamilyRank(b));

/**
 * Contextual complement matrix: ordered rules keyed by what is already in the
 * cart, using only compatibilities confirmed in the catalog descriptions.
 * Never suggests a product already in the cart (any variant) nor kits
 * (kits don't get the 5% complement offer).
 */
/** Quem leva qualquer progressiva (solta ou em combo) sempre recebe shampoo, defrizante, finalizador e perfume (ordem do Lucas, 24/11/2026). */
const PROGRESSIVA_NO_CARRINHO = /progressiva|combo-(fio-de-luz|diamond|lift-em-gel|special-matizadora)/;
const shampooDaProgressiva = (cartSlugs: string[]) => (cartSlugs.some((s) => /fio-de-luz/.test(s)) ? "shampoo-fio-de-luz-anti-residuo" : "shampoo-diamond-anti-residuo");

const COMPLEMENT_RULES: [RegExp, string[]][] = [
  [/progressiva-fio-de-luz/, ["shampoo-fio-de-luz-anti-residuo", "serum-argan", "reparador-de-pontas"]],
  [/progressiva|botox|selagem|cauterizacao/, ["shampoo-diamond-anti-residuo", "defrizante", "mascara-efeito-teia-tomba-cabelo"]],
  [/kit-banana-e-mel|kit-cafe-verde|kit-coco-nutri|kit-cachos|kit-cronograma|kit-whey|kit-desmaia/, ["serum-argan", "defrizante", "perfume-capilar-vonix-rubi"]],
  [/cacho/, ["mascara-efeito-teia-coco-nutri", "defrizante", "serum-argan"]],
  [/mascara|hidrat|nutri|reconstru|queratina|whey/, ["reparador-de-pontas", "serum-argan", "ampola-de-hidratacao-mousse-flash"]],
  [/matiz/, ["kit-matizador-shampoo-e-mascara", "serum-argan"]],
];

export function complementsFor(cartSlugs: string[], max = 3): Product[] {
  const inCart = new Set([...cartSlugs, ...incluidosNosCombos(cartSlugs)]);
  const ordered: string[] = [];
  if (cartSlugs.some((s) => PROGRESSIVA_NO_CARRINHO.test(s))) {
    ordered.push(shampooDaProgressiva(cartSlugs), "defrizante", "reparador-de-pontas", "serum-argan", "perfume-capilar-vonix-rubi");
    max = Math.max(max, 5);
  }
  for (const [re, slugs] of COMPLEMENT_RULES) if (cartSlugs.some((s) => re.test(s))) ordered.push(...slugs);
  ordered.push(...BEST_SELLERS);
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const s of ordered) {
    if (seen.has(s) || inCart.has(s)) continue;
    seen.add(s);
    const p = getProduct(s);
    if (p && p.category !== "kits" && !foraDaVitrine(p.slug)) out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Texto de uma opção de frete na tela. Frete grátis: só "Frete grátis" (sem o nome da transportadora)
 * e prazo em faixa ("2 a 3 dias úteis"), sem nunca prometer menos do que o prazo real da cotação.
 */
export function shippingText(o: { company: string; name: string; days: number; free: boolean }) {
  if (!o.free) return { title: isJt(o.company) ? "J&T Express" : `${o.company} ${o.name}`, eta: o.days === 1 ? "até 1 dia útil" : `até ${o.days} dias úteis` };
  const eta = o.days <= 3 ? "2 a 3 dias úteis" : `${o.days - 1} a ${o.days} dias úteis`;
  return { title: "Frete grátis", eta };
}
