import { Ban, Receipt, ShoppingBag, Wallet } from "lucide-react";
import type { LeituraShopee } from "@/lib/vendas-shopee.server";
import { brl } from "@/lib/store";
import { Bloco, fraco, Numero, ouTraco, Vazio } from "./pecas";

type Props = { leitura: LeituraShopee | null; filtrado?: boolean };

const FILTRADO = "Tire o filtro de origem ou produto para ver a Shopee.";
/** "2026-12-05" vira "05/12". */
const diaMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function Aviso({ texto }: { texto: string }) {
  if (!texto) return null;
  return (
    <p role="status" className="mb-3 text-small text-[#ffd0a3]">
      {texto}
    </p>
  );
}

/** Resumo da Shopee no Dashboard. Fica separado do site: não entra no lucro nem no ROAS da Meta. */
export function ResumoShopee({ leitura, filtrado = false }: Props) {
  if (!leitura) return null;
  const s = filtrado ? null : leitura.shopee;
  return (
    <Bloco
      titulo="Shopee"
      ajuda="Pedidos que chegam pelo Bling. O faturamento é o valor dos pedidos, antes das taxas da Shopee. Pedido cancelado não entra na conta."
    >
      <Aviso texto={leitura.aviso} />
      {leitura.shopee && filtrado && <Vazio>{FILTRADO}</Vazio>}
      {s && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Numero icone={ShoppingBag} titulo="Vendas na Shopee" valor={s.vendas} />
          <Numero
            icone={Wallet}
            titulo="Faturamento na Shopee"
            valor={brl(s.faturamento)}
            nota="antes das taxas da Shopee"
          />
          <Numero icone={Receipt} titulo="Ticket médio na Shopee" valor={ouTraco(s.ticket)} />
          <Numero icone={Ban} titulo="Canceladas na Shopee" valor={s.canceladas} />
        </div>
      )}
    </Bloco>
  );
}

const cor = (situacao: string) =>
  situacao === "Atendido"
    ? "bg-[#39ff9f]/20 text-[#39ff9f]"
    : situacao === "Cancelado"
      ? "bg-[#ff6b81]/20 text-[#ff9aa8]"
      : "bg-[#ff9a3c]/20 text-[#ffd0a3]";

/** Pedidos da Shopee na tela Vendas, do mais novo ao mais antigo. */
export function PedidosShopee({ leitura, filtrado = false }: Props) {
  if (!leitura) return null;
  const s = filtrado ? null : leitura.shopee;
  return (
    <Bloco
      titulo={s ? `Pedidos da Shopee (${s.pedidos.length})` : "Pedidos da Shopee"}
      ajuda="Chegam pelo Bling. Nome e endereço do cliente estão no Bling e na Shopee, pelo número do pedido."
    >
      <Aviso texto={leitura.aviso} />
      {leitura.shopee && filtrado && <Vazio>{FILTRADO}</Vazio>}
      {s &&
        (s.pedidos.length === 0 ? (
          <Vazio>Nenhum pedido da Shopee no período.</Vazio>
        ) : (
          <ul className="grid gap-2">
            {s.pedidos.map((p) => (
              <li
                key={p.id}
                data-testid="pedido-shopee"
                className="grid gap-1 rounded-xl border border-white/10 bg-black/30 p-3"
              >
                <span className="flex items-center justify-between gap-3">
                  <strong
                    className={`font-display text-price tabular-nums ${p.cancelado ? "line-through opacity-60" : ""}`}
                  >
                    {brl(p.total)}
                  </strong>
                  <span className={`rounded-full px-3 py-1 text-small ${cor(p.situacao)}`}>
                    {p.situacao}
                  </span>
                </span>
                <span className={`text-small ${fraco}`}>
                  {[diaMes(p.data), p.numeroLoja && `Pedido Shopee ${p.numeroLoja}`, `Bling nº ${p.numero}`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        ))}
    </Bloco>
  );
}
