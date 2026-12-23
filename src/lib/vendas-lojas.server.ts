import * as bling from "./bling.server";
import { LINK_DE_PAGAMENTO, LOJAS_COM_VENDAS, type LojaComVendas } from "./lojas-bling";
import { diaBR } from "./painel-metricas";
import { lerVendasDoLink } from "./vendas-fora.server";

/**
 * Vendas de fora do site (TikTok Shop, Shopee, YouShop e link de pagamento) para o Dashboard e a tela Vendas do /jornada.
 * Ficam separadas do site: não entram no lucro, no ROAS nem no CPA da Meta.
 */
export type ResumoLoja = {
  /** Os pedidos mais recentes do período (até MOSTRAR), do mais novo ao mais antigo, com as amostras. */
  pedidos: bling.PedidoDaLoja[];
  /** Todos os pedidos do período: vendas, canceladas e amostras. */
  todos: number;
  /** Pedidos com valor que não foram cancelados. */
  vendas: number;
  /** Soma das vendas, antes das taxas da loja. */
  faturamento: number;
  /** Vendas canceladas (amostra cancelada não conta). */
  canceladas: number;
  /** Amostras grátis enviadas (pedidos de R$ 0,00 não cancelados). Não são vendas. */
  amostras: number;
  ticket: number | null;
};
export type LeituraLoja = { resumo: ResumoLoja | null; aviso: string };
export type LeiturasLojas = Record<LojaComVendas, LeituraLoja>;

/** A tela Vendas mostra só os pedidos mais recentes; as contas usam todos os do período. */
export const MOSTRAR = 50;

/** A tela relê a cada 30 s; o Bling é consultado no máximo a cada 2 minutos por loja e período. */
const GUARDA = 2 * 60_000;
const lembrado = new Map<string, { quando: number; leitura: Promise<LeituraLoja> }>();

const comPrazo = <T>(p: Promise<T>, ms: number) =>
  Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("demorou demais")), ms).unref?.()),
  ]);

export function resumirLoja(pedidos: bling.PedidoDaLoja[]): ResumoLoja {
  const vendas = pedidos.filter((p) => !p.amostra && !p.cancelado);
  const faturamento = vendas.reduce((t, p) => t + p.total, 0);
  return {
    pedidos: pedidos.slice(0, MOSTRAR),
    todos: pedidos.length,
    vendas: vendas.length,
    faturamento,
    canceladas: pedidos.filter((p) => !p.amostra && p.cancelado).length,
    amostras: pedidos.filter((p) => p.amostra && !p.cancelado).length,
    ticket: vendas.length ? faturamento / vendas.length : null,
  };
}

/** As vendas do link no mesmo formato dos pedidos do Bling, para a tela ser uma só. Não há número do Bling. */
async function lerLink(desde: string, ate: string): Promise<LeituraLoja> {
  const vendas = (await lerVendasDoLink()).filter((v) => v.data >= desde && v.data <= ate);
  const pedidos = vendas.map(({ pedido, data, total, cancelada = false }) => ({
    id: Number(pedido),
    numero: 0,
    numeroLoja: pedido,
    data,
    total,
    situacao: cancelada ? "Cancelado" : "Pago",
    cancelado: cancelada,
    amostra: false,
  }));
  return { resumo: resumirLoja(pedidos), aviso: "" };
}

async function ler(loja: LojaComVendas, desde: string, ate: string): Promise<LeituraLoja> {
  if (loja === LINK_DE_PAGAMENTO) return lerLink(desde, ate);
  try {
    if (!(await bling.blingEnabled()))
      return { resumo: null, aviso: `Conecte o Bling na tela Integrações para ver as vendas da ${loja}.` };
    const pedidos = await comPrazo(bling.pedidosDaLoja(loja, desde, ate), 8000);
    if (pedidos) return { resumo: resumirLoja(pedidos), aviso: "" };
    return {
      resumo: null,
      aviso: bling.faltaPermissaoCanaisBling()
        ? "O Bling não deixou ler as lojas. Clique em Conectar Bling na tela Integrações."
        : bling.avisoCanaisBling()
          ? "Não consegui ler as lojas no Bling agora."
          : `A ${loja} não está ligada no Bling. Ligue a loja no Bling e as vendas aparecem aqui.`,
    };
  } catch (e) {
    console.error("[lojas] pedidos", loja, (e as Error).message.slice(0, 300));
    return { resumo: null, aviso: `Não consegui ler os pedidos da ${loja} no Bling agora.` };
  }
}

/** Vendas de uma loja nos últimos `dias` dias (contando hoje), no horário de Brasília. Nunca lança erro. */
export function lerVendasLoja(loja: LojaComVendas, dias: number, agora = Date.now()): Promise<LeituraLoja> {
  const ate = diaBR(agora);
  const desde = diaBR(agora - (Math.max(1, dias) - 1) * 86_400_000);
  const chave = `${loja}|${desde}:${ate}`;
  const antes = lembrado.get(chave);
  if (antes && agora - antes.quando < GUARDA) return antes.leitura;
  for (const [k, v] of lembrado) if (agora - v.quando >= GUARDA) lembrado.delete(k);
  const leitura = ler(loja, desde, ate);
  lembrado.set(chave, { quando: agora, leitura });
  // Só a leitura que deu certo fica guardada: sem ela, a próxima volta tenta de novo.
  void leitura.then((l) => {
    if (!l.resumo && lembrado.get(chave)?.leitura === leitura) lembrado.delete(chave);
  });
  return leitura;
}

/** Todas ao mesmo tempo, para o painel. */
export async function lerVendasLojas(dias: number, agora = Date.now()): Promise<LeiturasLojas> {
  const lidas = await Promise.all(LOJAS_COM_VENDAS.map((loja) => lerVendasLoja(loja, dias, agora)));
  return Object.fromEntries(LOJAS_COM_VENDAS.map((loja, i) => [loja, lidas[i]])) as LeiturasLojas;
}
