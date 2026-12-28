import { Link } from "@tanstack/react-router";
import { Shell } from "@/components/site";
import { brl, lineTotals, useCart } from "@/lib/store";
import { WHATSAPP_NUMERO } from "@/lib/whatsapp-lead";
import { ofertaDoCarrinho } from "@/lib/youshop";

type Linha = ReturnType<typeof useCart>["lines"][number];

/** Quantas unidades desta linha têm link pronto na YouShop, pelo mesmo preço: todas, 1, ou nenhuma (0). */
function unidadesComLink(l: Linha): { qty: number; valor: number } {
  const preco = l.product.variants.find((v) => v.label === l.variant)?.price;
  if (preco === undefined) return { qty: 0, valor: 0 };
  for (const qty of l.qty > 1 ? [l.qty, 1] : [1]) {
    const { gross, net } = lineTotals(preco, qty, undefined, l.slug);
    const link = ofertaDoCarrinho([{ slug: l.slug, variant: l.variant, qty, gross, net }]);
    if (link && link.priceCents === Math.round(net * 100)) return { qty, valor: net };
  }
  return { qty: 0, valor: 0 };
}

/** O /checkout sem a Appmax: abre a YouShop ou, se não há link para o carrinho inteiro, um produto por vez. */
export function PagamentoYouShop({ lines, link }: { lines: Linha[]; link: string | undefined }) {
  const cart = useCart();
  if (link)
    return (
      <Shell>
        <div className="container-site min-h-[50vh] py-20 text-center">
          <p>Abrindo o pagamento…</p>
          <a href={link} className="mt-4 inline-block underline">
            Se não abrir, toque aqui
          </a>
        </div>
      </Shell>
    );
  return (
    <Shell>
      <div className="container-site max-w-xl py-10" data-testid="um-por-vez">
        <h1 className="font-display text-h2">Pagamento</h1>
        <p className="mt-2 text-body">
          {lines.some((l) => unidadesComLink(l).qty > 0)
            ? "Esses itens são pagos um de cada vez, e o frete é calculado em cada compra. O que você não pagar agora fica guardado."
            : "O pagamento deste pedido é combinado pelo WhatsApp."}
        </p>
        <ul className="mt-6 space-y-3">
          {lines.map((l) => {
            const pode = unidadesComLink(l);
            return (
              <li key={`${l.slug}|${l.variant}|${l.offer ?? ""}`} className="rounded-xl border p-4">
                <p className="text-body font-bold">{l.product.name}</p>
                {l.offer && <p className="text-small text-muted-foreground">O desconto antigo deste item não vale mais.</p>}
                {pode.qty > 0 ? (
                  <>
                    <p className="text-small text-muted-foreground">
                      {pode.qty} {pode.qty > 1 ? "unidades" : "unidade"} · {brl(pode.valor)}
                    </p>
                    <button
                      type="button"
                      onClick={() => cart.comprarParte(l.slug, l.variant, pode.qty)}
                      className="mt-3 flex min-h-11 w-full items-center justify-center rounded-full bg-[#5a0e4d] px-4 font-bold text-white"
                    >
                      Pagar {pode.qty > 1 ? `as ${pode.qty} unidades` : "1 unidade"}
                    </button>
                  </>
                ) : (
                  <a
                    href={`https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(`Olá! Quero comprar pelo site: ${l.product.name}`)}`}
                    className="mt-2 inline-block underline"
                  >
                    Pedir este pelo WhatsApp
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        <Link to="/carrinho" className="mt-6 inline-block underline">
          Voltar ao carrinho
        </Link>
      </div>
    </Shell>
  );
}
