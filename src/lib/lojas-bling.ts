/** As vendas do link de pagamento da Appmax não passam pelo Bling: chegam pelo aviso da própria Appmax. */
export const LINK_DE_PAGAMENTO = "Link de pagamento";
/**
 * Onde a Vonix vende fora do site, para o Dashboard e a tela Vendas do /jornada. Os pedidos das lojas chegam pelo Bling.
 * A TikTok Shop vende mais, por isso vem primeiro. Fica fora de .server para a tela também poder usar.
 */
export const LOJAS_COM_VENDAS = ["TikTok Shop", "Shopee", "YouShop", LINK_DE_PAGAMENTO] as const;
export type LojaComVendas = (typeof LOJAS_COM_VENDAS)[number];
