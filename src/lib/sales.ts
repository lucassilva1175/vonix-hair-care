import raw from "@/data/vendas.json";

/** Real units sold per product (from Bling orders, see src/data/vendas.json). Products with no sales return 0, never an estimate. */
export const SOLD: Record<string, number> = raw.unidades;

/** Compras pagas no site depois do último acerto do dono: chegam do servidor (ver use-vendidos.ts) e somam ao número fixo. */
let extra: Record<string, number> = {};
export const definirExtraDoSite = (e: Record<string, number>) => {
  extra = e;
};
export const soldFor = (slug: string) => (SOLD[slug] ?? 0) + (extra[slug] ?? 0);
