import { thumb } from "@/lib/images";
import { FREE_SHIPPING_MIN, temFreteGratis } from "@/lib/free-shipping-region";
import {
  brl,
  checkoutTotals,
  getProduct,
  incluidosNosCombos,
  lineTotals,
  useCart,
  vitrine,
  type Product,
  type Variant,
} from "@/lib/store";
import { ofertaDoCarrinho, temLinkPronto } from "@/lib/youshop";
import { appmaxNoSite } from "@/lib/appmax-no-site";

type CartLine = Parameters<typeof checkoutTotals>[0][number];
type Suggestion = { product: Product; variant: Variant; net: number };

const COM_FORMOL = new Set(["progressiva-diamond", "botox-line", "botox-line-matizador"]);
const DECLARA_FORMOL = /(?:\bcom\s+formol\b|\bcont[ée]m\s+formol\b|\bformulad[oa]\s+com\s+formol\b)/i;

/** Fora da sugestão por decisão do dono (24/12/2026), até ele confirmar. */
const FORA_DA_SUGESTAO = new Set(["selagem-termica-diamond"]);

/** Bloqueio da sugestão: produtos com formol, os segurados pelo dono e combos que tragam qualquer um deles. */
export function foraDaSugestao(p: Product): boolean {
  if (COM_FORMOL.has(p.slug) || FORA_DA_SUGESTAO.has(p.slug) || DECLARA_FORMOL.test(`${p.name}\n${p.description}`)) return true;
  for (const slug of incluidosNosCombos([p.slug])) {
    const incluido = getProduct(slug);
    if (incluido && foraDaSugestao(incluido)) return true;
  }
  return false;
}

/** Com a sugestão dentro, o carrinho continua com link pronto na YouShop, pelo mesmo preço? */
function mantemNaYouShop(lines: ReturnType<typeof useCart>["lines"], s: Suggestion): boolean {
  const { slug } = s.product;
  const variant = s.variant.label;
  const atual = lines.find((l) => l.slug === slug && l.variant === variant && !l.offer);
  const qty = (atual?.qty ?? 0) + 1;
  const nova = { slug, variant, qty, ...lineTotals(s.variant.price, qty, undefined, slug) };
  const novas = [...lines.filter((l) => l !== atual), nova];
  const oferta = ofertaDoCarrinho(novas);
  return !!oferta && oferta.priceCents === Math.round(novas.reduce((t, l) => t + l.net, 0) * 100);
}

/** Prefere a menor variante que alcança o mínimo; se nenhuma alcançar, mostra a mais barata. */
export function sugestaoFreteGratis(lines: CartLine[], catalogo: Product[] = vitrine, aceita: (s: Suggestion) => boolean = () => true): Suggestion | null {
  const total = checkoutTotals(lines, "card").net;
  if (temFreteGratis(total)) return null;
  const candidatos = catalogo
    .filter((p) => !foraDaSugestao(p))
    .flatMap((product) =>
      product.variants.map((variant) => ({
        product,
        variant,
        net: lineTotals(variant.price, 1, undefined, product.slug).net,
      })),
    )
    .filter(aceita)
    .sort((a, b) => a.net - b.net);
  return (
    candidatos.find((c) => Math.round((total + c.net) * 100) >= Math.round(FREE_SHIPPING_MIN * 100)) ??
    candidatos[0] ??
    null
  );
}

/**
 * A mesma conta do checkout: total dos produtos após os descontos das linhas, sem frete.
 * Vale também para o carrinho que paga na YouShop (mesmo mínimo); lá SP e MG não pagam frete, e o aviso diz isso.
 */
export function CartFreeShipping({ youshop = false }: { youshop?: boolean }) {
  const c = useCart();
  const total = checkoutTotals(c.lines, "card").net;
  const ganhou = temFreteGratis(total);
  const falta = Math.max(0, Math.round((FREE_SHIPPING_MIN - total) * 100) / 100);
  // Carrinho que paga na YouShop só recebe sugestão que continua com link pronto lá (pedido do dono, 28/12/2026).
  const sugestao = sugestaoFreteGratis(c.lines, vitrine, youshop ? (s) => mantemNaYouShop(c.lines, s) : undefined);
  const percentual = Math.min(100, Math.max(0, (total / FREE_SHIPPING_MIN) * 100));
  // Sem a Appmax, carrinho sem link pronto é pago um item por vez: a soma não vale para o frete grátis.
  if (!appmaxNoSite.ligada && c.lines.length > 0 && !temLinkPronto(c.lines))
    return (
      <section aria-label="Frete" data-testid="frete-por-compra" className="rounded-xl border border-border bg-card p-4">
        <p className="text-body">Esses itens são pagos um de cada vez, e o frete é calculado em cada compra.</p>
      </section>
    );
  return (
    <section aria-label="Frete grátis" data-testid="free-shipping-progress" className="rounded-xl border border-border bg-card p-4">
      <p aria-live="polite" className="text-body font-semibold">
        {ganhou ? "Você ganhou frete grátis" : <>Faltam {brl(falta)} para o frete grátis</>}
      </p>
      <div
        role="progressbar"
        aria-label="Progresso para o frete grátis"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentual)}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-primary/20"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percentual}%` }} />
      </div>
      {youshop && !ganhou && (
        <p className="mt-2 text-small text-muted-foreground">Para SP e MG, este carrinho já tem frete grátis.</p>
      )}
      {!ganhou && sugestao && (
        <div data-testid="free-shipping-suggestion" className="mt-4 grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 border-t border-border pt-4">
          <img
            src={thumb(sugestao.product.images[0]!)}
            alt=""
            width={56}
            height={56}
            className="h-14 w-14 rounded-lg bg-card-image object-contain"
          />
          <div className="min-w-0">
            <p className="line-clamp-2 text-small font-medium">{sugestao.product.name}</p>
            <p className="mt-0.5 text-small text-muted-foreground">
              {sugestao.variant.label} · {brl(sugestao.net)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => c.add(sugestao.product.slug, sugestao.variant.label, 1)}
            className="btn-compra min-h-11 rounded-full px-4 text-small font-semibold"
          >
            Adicionar
          </button>
        </div>
      )}
    </section>
  );
}
