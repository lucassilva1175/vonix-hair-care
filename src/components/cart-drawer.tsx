import { useEffect, useSyncExternalStore } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { thumb } from "@/lib/images";
import { CarrinhoGuardado } from "@/components/carrinho-guardado";
import { CartFreeShipping } from "@/components/cart-free-shipping";
import { brl, useCart } from "@/lib/store";
import { useCartYouShopCheckout } from "@/lib/youshop";
import { appmaxNoSite } from "@/lib/appmax-no-site";

/** Gaveta da sacola: abre do lado direito quando a pessoa adiciona um produto. */
let isOpen = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const openCartDrawer = () => {
  isOpen = true;
  emit();
};
const closeCartDrawer = () => {
  isOpen = false;
  emit();
};
const useDrawerOpen = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    () => isOpen,
    () => false,
  );

export function CartDrawer() {
  const open = useDrawerOpen();
  const c = useCart();
  const nav = useNavigate();
  const linkYouShop = useCartYouShopCheckout(c.lines, open);
  const youshop = !appmaxNoSite.ligada || Boolean(linkYouShop);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeCartDrawer();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;
  const items = c.lines.reduce((s, l) => s + l.qty, 0);
  const checkout = () => {
    closeCartDrawer();
    // Da sacola vai direto ao pagamento, sem passar pela página do carrinho (pedido do dono, 04/12/2026).
    void nav({ to: "/checkout" });
  };
  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-black/50" onClick={closeCartDrawer} data-testid="cart-drawer-overlay">
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Sacola"
        data-testid="cart-drawer"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <button type="button" aria-label="Fechar sacola" onClick={closeCartDrawer} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
          <b className="text-name">
            Sacola <span className="font-normal text-muted-foreground">({items} {items === 1 ? "item" : "itens"})</span>
          </b>
          <span className="h-9 w-9" aria-hidden="true" />
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <CartFreeShipping youshop={youshop} />
          {c.lines.length === 0 ? (
            <p className="py-10 text-center text-body text-muted-foreground">Sua sacola está vazia.</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {c.lines.map((l) => (
                <li key={l.slug + l.variant + (l.offer ?? "")} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 p-3">
                  <img src={thumb(l.product.images[0]!)} alt={l.product.name} width={72} height={72} className="h-[72px] w-[72px] rounded-lg bg-white object-contain p-1" />
                  <div className="min-w-0">
                    <b className="line-clamp-2 text-body font-semibold leading-snug">
                      {l.product.name} <span className="font-normal text-muted-foreground">• {l.variant}</span>
                    </b>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="money text-name font-bold">{brl(l.net)}</span>
                      <div className="inline-flex items-center rounded-full border border-border" role="group" aria-label={`Quantidade de ${l.product.name}`}>
                        <button
                          type="button"
                          aria-label={l.qty <= 1 ? "Remover item" : "Diminuir quantidade"}
                          onClick={() => (l.qty <= 1 ? c.remove(l.slug, l.variant, l.offer) : c.setQty(l.slug, l.variant, l.qty - 1, l.offer))}
                          className="grid h-8 w-8 place-items-center"
                        >
                          {l.qty <= 1 ? <Trash2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                        </button>
                        <span className="min-w-6 text-center text-body font-semibold">{l.qty}</span>
                        <button
                          type="button"
                          aria-label="Aumentar quantidade"
                          onClick={() => c.setQty(l.slug, l.variant, l.qty + 1, l.offer)}
                          className="grid h-8 w-8 place-items-center"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <CarrinhoGuardado />

          <dl className="space-y-2 rounded-xl bg-muted p-4 text-body">
            <div className="flex justify-between gap-3">
              <dt>Frete</dt>
              <dd className="text-right text-muted-foreground">
                {youshop ? "Calculado na YouShop" : "Grátis acima de R$ 179,90 · R$ 15 abaixo"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="money">{brl(c.netSubtotal)}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-name font-bold">
              <dt>Total (sem frete)</dt>
              <dd className="money">{brl(c.netSubtotal)}</dd>
            </div>
          </dl>
        </div>

        <footer className="border-t border-border p-4">
          <button
            type="button"
            onClick={checkout}
            disabled={c.lines.length === 0}
            className="btn-compra flex h-12 w-full items-center justify-center rounded-full text-body font-semibold"
          >
            Finalizar compra · {brl(c.netSubtotal)} →
          </button>
          <button type="button" onClick={closeCartDrawer} className="mt-2 w-full text-center text-small underline">
            Continuar comprando
          </button>
        </footer>
      </aside>
    </div>
  );
}
