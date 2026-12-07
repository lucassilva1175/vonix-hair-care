import { useRef } from "react";
import { ArrowLeftRight, Check, Plus } from "lucide-react";
import { toItem, track } from "@/lib/analytics";
import { webp } from "@/lib/images";
import { brl, getProduct, incluidosNosCombos, lineTotals, pixPrice, useCart, useHydrated, type Offer, type Product } from "@/lib/store";
import { upsellPlan } from "@/lib/upsell";

/** O combo (ou o kit) oferecido já traz este produto: somar os dois faria a pessoa pagar o mesmo item duas vezes. */
export const jaTraz = (oferta: Product, item: Product) => incluidosNosCombos([oferta.slug]).has(item.slug) || (item.category === "avulsos" && item.kit === oferta.slug);

/** O que uma unidade da linha custa no cartão e no Pix, pelas mesmas regras do carrinho. */
function unidade(price: number, slug: string, offer?: Offer) {
  const t = lineTotals(price, 1, offer, slug);
  return { cartao: t.net, pix: t.combo || t.net === t.gross ? pixPrice(t.net) : t.net };
}

type Saiu = { slug: string; variant: string; offer?: Offer | undefined; nome: string; cartao: number; pix: number };

/**
 * Order bump do checkout: UMA sugestão que combina com o que já está no carrinho (mesma lógica do "Leve também"),
 * adicionada com um toque, sem sair da tela de pagamento. A sugestão é escolhida uma vez, quando o carrinho carrega,
 * para o cartão não trocar de produto depois que a pessoa adiciona.
 */
export function OrderBump() {
  const c = useCart();
  const hydrated = useHydrated();
  const pick = useRef<{ slug: string; reason: string } | null>(null);
  /** Itens que saíram do carrinho na troca, para dar para desfazer. */
  const trocados = useRef<Saiu[]>([]);
  if (hydrated && !pick.current && c.lines.length) {
    const first = upsellPlan(c.lines.map((l) => l.slug), 1).items[0];
    if (first) pick.current = { slug: first.product.slug, reason: first.reason };
  }
  if (!hydrated || !c.lines.length || !pick.current) return null;
  const extra = getProduct(pick.current.slug);
  if (!extra) return null;
  const v = extra.variants[0]!;
  const linha = c.lines.find((l) => l.slug === extra.slug && l.variant === v.label && !l.offer);
  const on = !!linha;
  if (!on) trocados.current = [];
  // Uma unidade de cada produto do carrinho que a oferta já traz.
  const repetidos: Saiu[] = [];
  for (const l of [...c.lines].sort((x, y) => Number(!!x.offer) - Number(!!y.offer)))
    if (l.slug !== extra.slug && jaTraz(extra, l.product) && !repetidos.some((r) => r.slug === l.slug))
      repetidos.push({ slug: l.slug, variant: l.variant, offer: l.offer, nome: l.product.name, ...unidade(l.price, l.slug, l.offer) });
  const saem = on ? trocados.current : repetidos;
  const ehTroca = saem.length > 0;
  const preco = unidade(v.price, extra.slug);
  const diferenca = (forma: "pix" | "cartao") => (Math.round(preco[forma] * 100) - saem.reduce((s, r) => s + Math.round(r[forma] * 100), 0)) / 100;
  const vemCom = [...incluidosNosCombos([extra.slug])].map((s) => getProduct(s)?.name).filter(Boolean).join(" + ");
  const nomesQueSaem = saem.map((r) => r.nome).join(" e ");
  const toggle = () => {
    if (linha) {
      c.setQty(extra.slug, v.label, linha.qty - 1);
      for (const r of trocados.current) c.add(r.slug, r.variant, 1, r.offer);
      trocados.current = [];
      return;
    }
    trocados.current = repetidos;
    for (const r of repetidos) {
      const atual = c.lines.find((l) => l.slug === r.slug && l.variant === r.variant && l.offer === r.offer);
      if (atual) c.setQty(r.slug, r.variant, atual.qty - 1, r.offer);
    }
    c.add(extra.slug, v.label, 1);
    track("add_to_cart", { value: preco.cartao, items: [toItem(extra, v.label, preco.cartao)] });
  };
  return (
    <section
      aria-label="Oferta para completar o pedido"
      data-testid="order-bump"
      className={`min-w-0 rounded-[14px] border-2 border-dashed p-3 transition-colors ${on ? "border-emerald-500 bg-emerald-50" : "border-[#c9a45c] bg-[#fffaf0]"}`}
    >
      <p className="text-small font-bold uppercase tracking-wide text-[#7a5a2e]">{ehTroca ? "Troque pelo combo" : "Aproveite e leve também"}</p>
      <div className="mt-2 grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3">
        <img src={webp(extra.images[0]!)} alt={extra.name} width={64} height={64} loading="lazy" className="h-16 w-16 rounded-lg bg-white object-contain p-1" />
        <div className="min-w-0">
          <b className="block break-words text-body font-semibold leading-snug">{extra.name} <span className="font-medium text-muted-foreground">• {v.label}</span></b>
          {ehTroca ? (
            <p className="text-small text-muted-foreground">Já vem com {vemCom || nomesQueSaem}.</p>
          ) : (
            <p className="line-clamp-2 text-small text-muted-foreground">{pick.current.reason}</p>
          )}
          {preco.pix < preco.cartao && ehTroca ? (
            <p className="text-body"><b className="money">{brl(preco.pix)}</b> no Pix <span className="text-small text-muted-foreground">ou {brl(preco.cartao)} no cartão</span></p>
          ) : (
            <b className="money block text-body">{brl(preco.cartao)}</b>
          )}
        </div>
      </div>
      {ehTroca && (
        <p className="mt-2 text-small font-semibold" data-testid="order-bump-troca">
          {on ? "Saiu do carrinho" : "Sai do carrinho"}: 1 {nomesQueSaem}.{" "}
          {diferenca("pix") > 0 ? <>Você paga {on ? "só " : ""}{brl(diferenca("pix"))} a mais no Pix ({brl(diferenca("cartao"))} no cartão).</> : null}
        </p>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        className={`mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 text-body font-semibold transition-transform active:scale-[.98] ${on ? "bg-black text-white" : "bg-[#2c6e55] text-white"}`}
      >
        {on ? <Check className="h-4 w-4" aria-hidden="true" /> : ehTroca ? <ArrowLeftRight className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
        {ehTroca ? (on ? "Trocado (toque para desfazer)" : "Trocar pelo combo") : on ? "Adicionado (toque para tirar)" : "Sim, quero adicionar"}
      </button>
    </section>
  );
}
