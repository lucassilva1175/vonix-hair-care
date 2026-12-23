import { Ban, Receipt, ShoppingBag, Wallet } from "lucide-react";
import { useState } from "react";
import { LINK_DE_PAGAMENTO, LOJAS_COM_VENDAS, type LojaComVendas } from "@/lib/lojas-bling";
import { brl } from "@/lib/store";
import type { LeituraLoja, LeiturasLojas } from "@/lib/vendas-lojas.server";
import { ativo, Bloco, botao, fraco, Numero, ouTraco, Vazio } from "./pecas";

type Props = { loja: LojaComVendas; leitura: LeituraLoja | null | undefined; filtrado?: boolean };

/** De onde vêm os números da tela: o site, uma loja do Bling ou o link de pagamento. */
export type Canal = "Site" | LojaComVendas;

/** "a Shopee", "na Shopee", "da Shopee"; o link de pagamento é masculino. */
const com = (letra: "" | "n" | "d", loja: LojaComVendas) =>
  loja === LINK_DE_PAGAMENTO ? `${letra}o link de pagamento` : `${letra}a ${loja}`;

/**
 * Escolha entre o site e cada canal (TikTok Shop, Shopee, YouShop, link de pagamento), no Dashboard e em Vendas, como em Campanhas.
 * A loja só aparece quando o painel tem leitura dela (números ou um aviso). Começa sempre no site.
 */
export function useCanal(lojas: LeiturasLojas | null | undefined) {
  const [escolhido, mudar] = useState<Canal>("Site");
  const canais: Canal[] = ["Site", ...LOJAS_COM_VENDAS.filter((loja) => lojas?.[loja])];
  return { canais, canal: canais.includes(escolhido) ? escolhido : ("Site" as Canal), mudar };
}

export function EscolhaDeCanal({
  canais,
  canal,
  mudar,
  rotulo,
}: {
  canais: Canal[];
  canal: Canal;
  mudar: (c: Canal) => void;
  rotulo: string;
}) {
  // Sem loja lida não há o que escolher: a tela é só a do site.
  if (canais.length < 2) return null;
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-2">
      {canais.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={canal === c}
          onClick={() => mudar(c)}
          className={`${botao} ${canal === c ? ativo : ""}`}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

const semFiltro = (loja: LojaComVendas) => `Tire o filtro de origem ou produto para ver ${com("", loja)}.`;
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

/** Números de um canal de fora do site no Dashboard. Ficam separados do site: não entram no lucro nem no ROAS da Meta. */
export function LojaNoDashboard({ loja, leitura, filtrado = false }: Props) {
  if (!leitura) return null;
  const r = filtrado ? null : leitura.resumo;
  return (
    <Bloco
      titulo={loja}
      ajuda={`${loja === LINK_DE_PAGAMENTO ? "Vendas pelo link de pagamento da Appmax." : "Pedidos que chegam pelo Bling."} O faturamento é o valor dos pedidos, antes das taxas ${com("d", loja)}. Pedido cancelado e amostra grátis não entram na conta.`}
    >
      <Aviso texto={leitura.aviso} />
      {leitura.resumo && filtrado && <Vazio>{semFiltro(loja)}</Vazio>}
      {r && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {/* Em Campanhas, a TikTok Shop mostra só os pedidos que o TikTok liga ao anúncio; aqui entram todos. */}
            <Numero icone={ShoppingBag} titulo={`Vendas ${com("n", loja)}`} valor={r.vendas} nota="todas, com ou sem anúncio" />
            <Numero
              icone={Wallet}
              titulo={`Faturamento ${com("n", loja)}`}
              valor={brl(r.faturamento)}
              nota={`antes das taxas ${com("d", loja)}`}
            />
            <Numero icone={Receipt} titulo={`Ticket médio ${com("n", loja)}`} valor={ouTraco(r.ticket)} />
            <Numero icone={Ban} titulo={`Canceladas ${com("n", loja)}`} valor={r.canceladas} />
          </div>
          {r.amostras > 0 && <p className={`mt-3 text-small ${fraco}`}>{sobreAmostras(r.amostras)}</p>}
        </>
      )}
    </Bloco>
  );
}

const sobreAmostras = (n: number) =>
  n === 1
    ? "1 amostra grátis no período (pedido de R$ 0,00). Ela não entra nas vendas."
    : `${n} amostras grátis no período (pedidos de R$ 0,00). Elas não entram nas vendas.`;

/** O que o selo do pedido diz: a amostra aparece como amostra, e não como venda atendida. */
const etiqueta = (p: { situacao: string; cancelado: boolean; amostra: boolean }) =>
  p.amostra && !p.cancelado ? "Amostra grátis" : p.situacao;

const cor = (selo: string) =>
  selo === "Atendido" || selo === "Pago"
    ? "bg-[#39ff9f]/20 text-[#39ff9f]"
    : selo === "Cancelado"
      ? "bg-[#ff6b81]/20 text-[#ff9aa8]"
      : selo === "Amostra grátis"
        ? "bg-[#8b5cf6]/20 text-[#c4b5fd]"
        : "bg-[#ff9a3c]/20 text-[#ffd0a3]";

/** Pedidos de uma loja na tela Vendas, do mais novo ao mais antigo. */
export function LojaEmVendas({ loja, leitura, filtrado = false }: Props) {
  if (!leitura) return null;
  const r = filtrado ? null : leitura.resumo;
  return (
    <Bloco
      titulo={`Pedidos ${com("d", loja)}${r ? ` (${r.todos})` : ""}`}
      ajuda={
        loja === LINK_DE_PAGAMENTO
          ? "Chegam pelo aviso da Appmax. Nome e endereço do cliente estão na Appmax, pelo número do pedido."
          : `Chegam pelo Bling. Pedido de R$ 0,00 é amostra grátis. Nome e endereço do cliente estão no Bling e na ${loja}, pelo número do pedido.`
      }
    >
      <Aviso texto={leitura.aviso} />
      {leitura.resumo && filtrado && <Vazio>{semFiltro(loja)}</Vazio>}
      {r &&
        (r.pedidos.length === 0 ? (
          <Vazio>{`Nenhum pedido ${com("d", loja)} no período.`}</Vazio>
        ) : (
          <>
            <ul className="grid gap-2">
              {r.pedidos.map((p) => (
                <li
                  key={p.id}
                  data-testid="pedido-loja"
                  className="grid gap-1 rounded-xl border border-white/10 bg-black/30 p-3"
                >
                  <span className="flex items-center justify-between gap-3">
                    <strong
                      className={`font-display text-price tabular-nums ${p.cancelado ? "line-through opacity-60" : ""}`}
                    >
                      {brl(p.total)}
                    </strong>
                    <span className={`rounded-full px-3 py-1 text-small ${cor(etiqueta(p))}`}>
                      {etiqueta(p)}
                    </span>
                  </span>
                  <span className={`text-small ${fraco}`}>
                    {[
                      diaMes(p.data),
                      p.numeroLoja && `Pedido ${loja === LINK_DE_PAGAMENTO ? "Appmax" : loja} ${p.numeroLoja}`,
                      p.numero && `Bling nº ${p.numero}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            {r.todos > r.pedidos.length && (
              <p className={`mt-3 text-small ${fraco}`}>
                Mostrando os {r.pedidos.length} mais recentes. As contas do Dashboard usam todos.
              </p>
            )}
          </>
        ))}
    </Bloco>
  );
}
