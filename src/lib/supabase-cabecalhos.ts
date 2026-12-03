/**
 * Cabeçalhos da API REST do banco. As chaves novas do Supabase (sb_secret_...) vão só em "apikey":
 * não são token JWT, e mandá-las como Bearer faz o banco recusar o pedido.
 */
export const cabecalhosDoBanco = (chave: string): Record<string, string> => ({
  apikey: chave,
  ...(chave.startsWith("sb_secret_") ? {} : { authorization: `Bearer ${chave}` }),
  "content-type": "application/json",
});
