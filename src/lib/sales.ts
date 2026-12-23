import raw from "@/data/vendas.json";

/** Real units sold per product (src/data/vendas.json; a origem de cada número está em docs/VENDAS-FONTE.md, fora do site). Products with no sales return 0, never an estimate. */
export const SOLD: Record<string, number> = raw.unidades;

/** Vendas de 04/12/2026 em diante, do site e das outras lojas: chegam do servidor (ver vendidos.server.ts) e somam ao número fixo. */
let extra: Record<string, number> = {};
export const definirExtraDoSite = (e: Record<string, number>) => {
  extra = e;
};
/**
 * Só estes têm venda provada de 23/09 a 03/12/2026 (Appmax e etiquetas do Melhor Envio, ver docs/VENDAS-FONTE.md).
 * Nos outros o número antigo fica no arquivo e aparece só o que vendeu de 04/12 em diante.
 */
const PROVADOS = new Set([
  "progressiva-fio-de-luz",
  "shampoo-fio-de-luz-anti-residuo",
  "botox-vonix",
  "combo-fio-de-luz-shampoo-anti-residuo",
  "perfume-capilar-vonix-rubi",
  "reparador-de-pontas",
  "kit-banana-e-mel",
]);
const PERFUME = "perfume-capilar-vonix";
export const soldFor = (slug: string) => (SOLD[slug] ?? 0) + (extra[slug] ?? 0);
export const vendidosVisiveis = (slug: string) => (PROVADOS.has(slug) ? soldFor(slug) : (extra[slug] ?? 0));
/** Período do número mostrado; depois do corte, as vendas novas somam e o período vira "desde". */
export const periodoVendas = (slug?: string) => {
  if (slug && !PROVADOS.has(slug) && !slug.startsWith(PERFUME)) return "desde 04/12/2026";
  return Object.keys(extra).length > 0 ? "desde 23/09/2026" : "23/09 a 03/12/2026";
};
/**
 * O número em texto ("11 vendidos"), ou "" quando não há venda. O perfume mostra a linha inteira nas quatro páginas,
 * porque parte das vendas (link de pagamento, TikTok Shop) chega sem dizer qual é o cheiro.
 */
export function textoVendidos(slug: string): string {
  if (slug.startsWith(PERFUME)) {
    const linha = new Set([...PROVADOS, ...Object.keys(extra)].filter((s) => s.startsWith(PERFUME)));
    const n = [...linha].reduce((total, s) => total + vendidosVisiveis(s), 0);
    return n ? `${n} ${n === 1 ? "perfume vendido" : "perfumes vendidos"}` : "";
  }
  const n = vendidosVisiveis(slug);
  return n ? `${n} ${n === 1 ? "vendido" : "vendidos"}` : "";
}
