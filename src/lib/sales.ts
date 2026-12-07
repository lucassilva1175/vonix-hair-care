import raw from "@/data/vendas.json";

/** Real units sold per product (from Bling orders, see src/data/vendas.json). Products with no sales return 0, never an estimate. */
export const SOLD: Record<string, number> = raw.unidades;

/** Compras pagas no site depois do último acerto do dono: chegam do servidor (ver use-vendidos.ts) e somam ao número fixo. */
let extra: Record<string, number> = {};
export const definirExtraDoSite = (e: Record<string, number>) => {
  extra = e;
};
/** Só estes 3 produtos têm venda provada (23/09 a 03/12/2026). Nos outros o número antigo fica no arquivo, mas não aparece no site. */
const PROVADOS = new Set(["progressiva-fio-de-luz", "shampoo-fio-de-luz-anti-residuo", "botox-vonix"]);
export const vendidosVisiveis = (slug: string) => (PROVADOS.has(slug) ? soldFor(slug) : 0);
/** Período do número mostrado; depois do corte, compras novas do site somam e o período vira "desde". */
export const periodoVendas = () => (Object.keys(extra).length > 0 ? "desde 23/09/2026" : "23/09 a 03/12/2026");
export const soldFor = (slug: string) => (SOLD[slug] ?? 0) + (extra[slug] ?? 0);
