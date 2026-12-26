import { env } from "./env.server";
import { criarSelo, gravarLigacao, lerLigacao, lerLigacaoOuErro, seloVale } from "./loja-ligacoes.server";

/** Onde a ligação do Bling fica guardada (tabela de supabase/bling.sql) e o selo do pedido de autorização. */
export type TokenBling = { refresh: string; access: string; expiraEm: number };

/** null quando não há banco, tabela ou ligação guardada. */
export async function lerTokenBling(): Promise<TokenBling | null> {
  const dados = await lerLigacao<TokenBling>("bling");
  return dados?.refresh ? dados : null;
}

/** Para o pedido pago: com o banco fora do ar dá erro, em vez de parecer que o Bling está desligado. */
export async function lerTokenBlingOuErro(): Promise<TokenBling | null> {
  const dados = await lerLigacaoOuErro<TokenBling>("bling");
  return dados?.refresh ? dados : null;
}

export const gravarTokenBling = (dados: TokenBling): Promise<boolean> => gravarLigacao("bling", dados);

export const criarSeloBling = (agora = Date.now()) => criarSelo("bling-oauth", agora);

export const seloBlingVale = (selo: string, agora = Date.now()) => seloVale("bling-oauth", selo, agora);

/** Tela de autorização do Bling. Só vai para quem já entrou no painel. */
export const linkBling = () =>
  `https://www.bling.com.br/Api/v3/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: env("BLING_CLIENT_ID"),
    state: criarSeloBling(),
  })}`;
