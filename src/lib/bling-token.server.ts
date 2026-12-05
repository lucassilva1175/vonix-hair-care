import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/** Onde a ligação do Bling fica guardada (tabela de supabase/bling.sql) e o selo do pedido de autorização. */
export type TokenBling = { refresh: string; access: string; expiraEm: number };

const bancoLigado = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));

function banco(caminho: string, init: RequestInit = {}) {
  const chave = env("SUPABASE_SERVICE_ROLE_KEY");
  return fetch(`${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1/${caminho}`, {
    ...init,
    headers: {
      ...cabecalhosDoBanco(chave),
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(8000),
  });
}

/** null quando não há banco, tabela ou ligação guardada. */
export async function lerTokenBling(): Promise<TokenBling | null> {
  if (!bancoLigado()) return null;
  try {
    const r = await banco("loja_ligacoes?nome=eq.bling&select=dados&limit=1");
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    const linhas = (await r.json()) as { dados?: TokenBling }[];
    return linhas[0]?.dados?.refresh ? linhas[0].dados : null;
  } catch (e) {
    console.error("[bling] ler ligação", (e as Error).message.slice(0, 100));
    return null;
  }
}

export async function gravarTokenBling(dados: TokenBling): Promise<boolean> {
  if (!bancoLigado()) return false;
  try {
    const r = await banco("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ nome: "bling", dados, atualizado_em: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    return true;
  } catch (e) {
    // Só o código do erro: o corpo pode repetir a chave enviada.
    console.error("[bling] gravar ligação", (e as Error).message.slice(0, 100));
    return false;
  }
}

/** O pedido de autorização sai do painel já assinado e vale 15 minutos. */
const VALIDADE = 15 * 60_000;
const assinar = (ate: number) =>
  createHmac("sha256", `${env("PANEL_PASSWORD")}\n${env("SUPABASE_SERVICE_ROLE_KEY")}`)
    .update(`bling-oauth:${ate}`)
    .digest("base64url");

export const criarSeloBling = (agora = Date.now()) =>
  `${agora + VALIDADE}.${assinar(agora + VALIDADE)}`;

export function seloBlingVale(selo: string, agora = Date.now()) {
  const [prazo = "", assinatura = ""] = selo.split(".");
  const ate = Number(prazo);
  if (!env("PANEL_PASSWORD") || !Number.isSafeInteger(ate) || ate <= agora) return false;
  const a = Buffer.from(assinatura);
  const b = Buffer.from(assinar(ate));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Tela de autorização do Bling. Só vai para quem já entrou no painel. */
export const linkBling = () =>
  `https://www.bling.com.br/Api/v3/oauth/authorize?${new URLSearchParams({
    response_type: "code",
    client_id: env("BLING_CLIENT_ID"),
    state: criarSeloBling(),
  })}`;
