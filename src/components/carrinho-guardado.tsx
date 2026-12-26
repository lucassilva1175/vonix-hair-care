import { useCart, useGuardados, useHydrated } from "@/lib/store";

/** Antes do toque: com outro produto no carrinho, conta que "Comprar" leva só o da tela. */
export function AvisoSoEste({ slug, className = "", curto = false }: { slug: string; className?: string; curto?: boolean }) {
  const c = useCart();
  if (!useHydrated() || !c.lines.some((l) => l.slug !== slug)) return null;
  if (curto) return <div className="text-small text-muted-foreground">Leva só este produto</div>;
  return (
    <p data-testid="aviso-so-este" className={`mt-2 text-small text-muted-foreground ${className}`}>
      Comprar leva só este produto. O que já está no carrinho fica guardado.
    </p>
  );
}

/** Depois: o que "Comprar" deixou de fora, com um toque para voltar. Aparece na sacola, no carrinho e no resumo do pagamento. */
export function CarrinhoGuardado({ className = "" }: { className?: string }) {
  const g = useGuardados();
  if (!useHydrated() || !g.itens.length) return null;
  return (
    <div data-testid="carrinho-guardado" className={`rounded-xl border border-border bg-white px-3 pt-3 text-small ${className}`}>
      <p>
        <b>Guardado do seu carrinho:</b> {g.itens.map((i) => `${i.qty}x ${i.product.name}`).join(", ")}.
      </p>
      <div className="flex flex-wrap gap-x-5">
        <button type="button" onClick={g.devolver} className="min-h-11 font-semibold underline">Colocar de volta</button>
        <button type="button" onClick={g.esquecer} className="min-h-11 text-muted-foreground underline">Não quero mais</button>
      </div>
    </div>
  );
}
