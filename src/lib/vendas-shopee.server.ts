import * as bling from "./bling.server";
import { diaBR } from "./painel-metricas";

/**
 * Vendas da Shopee para o Dashboard e a tela Vendas do /jornada. Os pedidos chegam pelo Bling.
 * Ficam separadas do site: não entram no lucro, no ROAS nem no CPA da Meta.
 */
export type VendasShopee = {
  pedidos: bling.PedidoDaLoja[];
  /** Pedidos que não foram cancelados. */
  vendas: number;
  /** Soma dos pedidos não cancelados, antes das taxas da Shopee. */
  faturamento: number;
  canceladas: number;
  ticket: number | null;
};
export type LeituraShopee = { shopee: VendasShopee | null; aviso: string };

/** A tela relê a cada 30 s; o Bling é consultado no máximo a cada 2 minutos por período. */
const GUARDA = 2 * 60_000;
const lembrado = new Map<string, { quando: number; leitura: Promise<LeituraShopee> }>();

const comPrazo = <T>(p: Promise<T>, ms: number) =>
  Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("demorou demais")), ms).unref?.()),
  ]);

export function resumirShopee(pedidos: bling.PedidoDaLoja[]): VendasShopee {
  const validos = pedidos.filter((p) => !p.cancelado);
  const faturamento = validos.reduce((t, p) => t + p.total, 0);
  return {
    pedidos,
    vendas: validos.length,
    faturamento,
    canceladas: pedidos.length - validos.length,
    ticket: validos.length ? faturamento / validos.length : null,
  };
}

async function ler(desde: string, ate: string): Promise<LeituraShopee> {
  try {
    if (!(await bling.blingEnabled()))
      return { shopee: null, aviso: "Conecte o Bling na tela Integrações para ver as vendas da Shopee." };
    const pedidos = await comPrazo(bling.pedidosDaLoja("Shopee", desde, ate), 8000);
    if (pedidos) return { shopee: resumirShopee(pedidos), aviso: "" };
    return {
      shopee: null,
      aviso: bling.faltaPermissaoCanaisBling()
        ? "O Bling não deixou ler as lojas. Clique em Conectar Bling na tela Integrações."
        : bling.avisoCanaisBling()
          ? "Não consegui ler as lojas no Bling agora."
          : "A Shopee não está ligada no Bling. Ligue a loja no Bling e as vendas aparecem aqui.",
    };
  } catch (e) {
    console.error("[shopee] pedidos", (e as Error).message.slice(0, 300));
    return { shopee: null, aviso: "Não consegui ler os pedidos da Shopee no Bling agora." };
  }
}

/** Vendas da Shopee nos últimos `dias` dias (contando hoje), no horário de Brasília. Nunca lança erro. */
export function lerVendasShopee(dias: number, agora = Date.now()): Promise<LeituraShopee> {
  const ate = diaBR(agora);
  const desde = diaBR(agora - (Math.max(1, dias) - 1) * 86_400_000);
  const chave = `${desde}:${ate}`;
  const antes = lembrado.get(chave);
  if (antes && agora - antes.quando < GUARDA) return antes.leitura;
  for (const [k, v] of lembrado) if (agora - v.quando >= GUARDA) lembrado.delete(k);
  const leitura = ler(desde, ate);
  lembrado.set(chave, { quando: agora, leitura });
  // Só a leitura que deu certo fica guardada: sem ela, a próxima volta tenta de novo.
  void leitura.then((l) => {
    if (!l.shopee && lembrado.get(chave)?.leitura === leitura) lembrado.delete(chave);
  });
  return leitura;
}
