import { jornadaEnabled, lerPedidosPagosDesde } from "./jornada.server";
import { products } from "./store";

/** Fim do período provado de src/data/vendas.json (23/09 a 03/12/2026); conta pelo criado_em e ignora pedido de teste ou de valor baixo (menos de R$ 10): compras pagas no site depois dela somam ao número. */
export const VENDAS_DO_SITE_DESDE = "2026-12-04T00:00:00-03:00";

/** Tira " (tamanho)" do fim do nome do item do pedido e acha o produto do catálogo. */
export function slugDoItem(nome: string): string | null {
  const corte = nome.lastIndexOf(" (");
  const base = corte > 0 ? nome.slice(0, corte) : nome;
  return products.find((p) => p.name === base || (p.slug === "botox-vonix" && base === "Botox Vonix sem formol"))?.slug ?? null;
}

/** Soma as unidades dos pedidos pagos por produto. Item que não está no catálogo é ignorado. */
export function somarUnidades(pedidos: { itens: { nome: string; quantidade: number }[] }[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const p of pedidos)
    for (const i of p.itens ?? []) {
      const slug = typeof i?.nome === "string" ? slugDoItem(i.nome) : null;
      const n = Number(i?.quantidade);
      if (slug && Number.isInteger(n) && n > 0 && n < 1000) total[slug] = (total[slug] ?? 0) + n;
    }
  return total;
}

let guardado: { em: number; dados: Record<string, number> } | null = null;

/** Unidades pagas pelo site desde o último acerto. Guarda o resultado por 2 minutos para não pesar no banco. */
export async function vendidosDoSite(): Promise<Record<string, number>> {
  if (!jornadaEnabled()) return {};
  if (guardado && Date.now() - guardado.em < 120_000) return guardado.dados;
  const dados = somarUnidades(await lerPedidosPagosDesde(VENDAS_DO_SITE_DESDE));
  guardado = { em: Date.now(), dados };
  return dados;
}
