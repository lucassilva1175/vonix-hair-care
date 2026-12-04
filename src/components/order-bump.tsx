import { useRef } from "react";
import { Check, Plus } from "lucide-react";
import { toItem, track } from "@/lib/analytics";
import { webp } from "@/lib/images";
import { brl, getProduct, useCart, useHydrated } from "@/lib/store";
import { upsellPlan } from "@/lib/upsell";

/**
 * Order bump do checkout: UMA sugestão que combina com o que já está no carrinho (mesma lógica do "Leve também"),
 * adicionada com um toque, sem sair da tela de pagamento. A sugestão é escolhida uma vez, quando o carrinho carrega,
 * para o cartão não trocar de produto depois que a pessoa adiciona.
 */
export function OrderBump() {
  const c = useCart();
  const hydrated = useHydrated();
  const pick = useRef<{ slug: string; reason: string } | null>(null);
  if (hydrated && !pick.current && c.lines.length) {
    const first = upsellPlan(c.lines.map((l) => l.slug), 1).items[0];
    if (first) pick.current = { slug: first.product.slug, reason: first.reason };
  }
  if (!hydrated || !c.lines.length || !pick.current) return null;
  const extra = getProduct(pick.current.slug);
  if (!extra) return null;
  const v = extra.variants[0]!;
  const on = c.lines.some((l) => l.slug === extra.slug && l.variant === v.label && !l.offer);
  const toggle = () => {
    if (on) return c.remove(extra.slug, v.label);
    c.add(extra.slug, v.label, 1);
    track("add_to_cart", { value: v.price, items: [toItem(extra, v.label, v.price)] });
  };
  return (
    <section
      aria-label="Oferta para completar o pedido"
      data-testid="order-bump"
      className={`min-w-0 rounded-[14px] border-2 border-dashed p-3 transition-colors ${on ? "border-emerald-500 bg-emerald-50" : "border-[#c9a45c] bg-[#fffaf0]"}`}
    >
      <p className="text-small font-bold uppercase tracking-wide text-[#7a5a2e]">Aproveite e leve também</p>
      <div className="mt-2 grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3">
        <img src={webp(extra.images[0]!)} alt={extra.name} width={64} height={64} loading="lazy" className="h-16 w-16 rounded-lg bg-white object-contain p-1" />
        <div className="min-w-0">
          <b className="block break-words text-body font-semibold leading-snug">{extra.name} <span className="font-medium text-muted-foreground">• {v.label}</span></b>
          <p className="line-clamp-2 text-small text-muted-foreground">{pick.current.reason}</p>
          <b className="money block text-body">{brl(v.price)}</b>
        </div>
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        className={`mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 text-body font-semibold transition-transform active:scale-[.98] ${on ? "bg-black text-white" : "bg-[#2c6e55] text-white"}`}
      >
        {on ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
        {on ? "Adicionado (toque para tirar)" : "Sim, quero adicionar"}
      </button>
    </section>
  );
}
