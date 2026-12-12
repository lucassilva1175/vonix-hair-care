/**
 * Marketplaces com vendas no Dashboard e na tela Vendas do /jornada. Os pedidos chegam pelo Bling.
 * A TikTok Shop vende mais, por isso vem primeiro. Fica fora de .server para a tela também poder usar.
 */
export const LOJAS_COM_VENDAS = ["TikTok Shop", "Shopee"] as const;
export type LojaComVendas = (typeof LOJAS_COM_VENDAS)[number];
