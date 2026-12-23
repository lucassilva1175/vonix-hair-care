import { jornadaEnabled, lerPedidosPagosDesde } from "./jornada.server";
import { incluidosNosCombos, products } from "./store";
import { PRIMEIRO_DIA, vendasDeFora, type Venda } from "./vendas-fora.server";

/** Fim do período provado de src/data/vendas.json (23/09 a 03/12/2026); conta pelo criado_em e ignora pedido de teste ou de valor baixo (menos de R$ 10): compras pagas no site depois dela somam ao número. */
export const VENDAS_DO_SITE_DESDE = `${PRIMEIRO_DIA}T00:00:00-03:00`;

/** Vendas do site conferidas em 19/12/2026: valem quando o banco não responde e ainda não houve leitura boa. */
const CONFERIDAS: Venda[] = [
  { pedido: "135979940", itens: { "botox-vonix": 1 } },
  { pedido: "136668809", itens: { "perfume-capilar-vonix-azul": 1 } },
  { pedido: "137009954", itens: { "combo-fio-de-luz-shampoo-anti-residuo": 1 } },
];

/** Tira " (tamanho)" do fim do nome do item do pedido e acha o produto do catálogo. */
export function slugDoItem(nome: string): string | null {
  const corte = nome.lastIndexOf(" (");
  const base = corte > 0 ? nome.slice(0, corte) : nome;
  return products.find((p) => p.name === base || (p.slug === "botox-vonix" && base === "Botox Vonix sem formol"))?.slug ?? null;
}

/** Unidades por produto de um pedido do site. Item que não está no catálogo é ignorado. */
export function itensPorProduto(itens: { nome: string; quantidade: number }[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const i of itens ?? []) {
    const slug = typeof i?.nome === "string" ? slugDoItem(i.nome) : null;
    const n = Number(i?.quantidade);
    if (slug && Number.isInteger(n) && n > 0 && n < 1000) total[slug] = (total[slug] ?? 0) + n;
  }
  return total;
}

/** Soma as unidades por produto. A mesma venda (pelo número do pedido) conta uma vez só. O combo soma nele e em cada produto de dentro. */
export function contarVendas(vendas: Venda[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const itens of new Map(vendas.map((v) => [v.pedido, v.itens])).values())
    for (const [slug, n] of Object.entries(itens))
      for (const s of [slug, ...incluidosNosCombos([slug])]) total[s] = (total[s] ?? 0) + n;
  return total;
}

let ultimas: Venda[] | null = null;

/** Pedidos pagos no checkout do site. Só número da Appmax: a YouShop conta pelo Bling, para não somar duas vezes. */
async function vendasDoSite(): Promise<Venda[]> {
  if (!jornadaEnabled()) return CONFERIDAS;
  try {
    const pedidos = await lerPedidosPagosDesde(VENDAS_DO_SITE_DESDE);
    ultimas = pedidos.filter((p) => /^\d+$/.test(p.pedido)).map((p) => ({ pedido: p.pedido, itens: itensPorProduto(p.itens) }));
  } catch (e) {
    console.error("[vendidos] leitura falhou", (e as Error).message);
  }
  return ultimas ?? CONFERIDAS;
}

let guardado: { em: number; dados: Record<string, number> } | null = null;

/** Unidades vendidas desde o último acerto, no site e fora dele. Guarda o resultado por 2 minutos para não pesar no banco. */
export async function vendidosDesdeOAcerto(): Promise<Record<string, number>> {
  if (guardado && Date.now() - guardado.em < 120_000) return guardado.dados;
  const dados = contarVendas((await Promise.all([vendasDoSite(), vendasDeFora()])).flat());
  guardado = { em: Date.now(), dados };
  return dados;
}
