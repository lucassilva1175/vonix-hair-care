import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/**
 * Ligações autorizadas pelo dono (Bling, TikTok Ads): ficam na tabela loja_ligacoes (supabase/bling.sql),
 * uma linha por nome. Só o servidor lê e escreve, com a chave de serviço. Nenhuma chave vai para o log.
 */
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

/** Igual a lerLigacao, mas banco fora do ar vira erro: "não consegui ler" é diferente de "não tem ligação". */
export async function lerLigacaoOuErro<T>(nome: string): Promise<T | null> {
  if (!bancoLigado()) return null;
  const r = await banco(`loja_ligacoes?nome=eq.${encodeURIComponent(nome)}&select=dados&limit=1`);
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  const linhas = (await r.json()) as { dados?: T }[];
  return linhas[0]?.dados ?? null;
}

/** null quando não há banco, tabela ou ligação guardada com esse nome. */
export async function lerLigacao<T>(nome: string): Promise<T | null> {
  try {
    return await lerLigacaoOuErro<T>(nome);
  } catch (e) {
    console.error(`[${nome}] ler ligação`, (e as Error).message.slice(0, 100));
    return null;
  }
}

/** Todas as linhas cujo nome começa com o prefixo, pelo nome. null quando não deu para ler (diferente de não ter nenhuma). */
export async function lerLigacoesComPrefixo(prefixo: string): Promise<Record<string, unknown> | null> {
  if (!bancoLigado()) return null;
  try {
    const r = await banco(`loja_ligacoes?nome=like.${encodeURIComponent(prefixo)}*&select=nome,dados&limit=1000`);
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    const linhas = (await r.json()) as { nome: string; dados: unknown }[];
    return Object.fromEntries(linhas.map((l) => [l.nome, l.dados]));
  } catch (e) {
    console.error(`[${prefixo}] ler ligações`, (e as Error).message.slice(0, 100));
    return null;
  }
}

export async function gravarLigacao(nome: string, dados: unknown): Promise<boolean> {
  if (!bancoLigado()) return false;
  try {
    const r = await banco("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ nome, dados, atualizado_em: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error(`supabase ${r.status}`);
    return true;
  } catch (e) {
    // Só o código do erro: o corpo pode repetir a chave enviada.
    console.error(`[${nome}] gravar ligação`, (e as Error).message.slice(0, 100));
    return false;
  }
}

/** O pedido de autorização sai do painel já assinado (selo no state) e vale 15 minutos. */
const VALIDADE = 15 * 60_000;
const assinar = (proposito: string, ate: number) =>
  createHmac("sha256", `${env("PANEL_PASSWORD")}\n${env("SUPABASE_SERVICE_ROLE_KEY")}`)
    .update(`${proposito}:${ate}`)
    .digest("base64url");

export const criarSelo = (proposito: string, agora = Date.now()) =>
  `${agora + VALIDADE}.${assinar(proposito, agora + VALIDADE)}`;

export function seloVale(proposito: string, selo: string, agora = Date.now()) {
  const [prazo = "", assinatura = ""] = selo.split(".");
  const ate = Number(prazo);
  if (!env("PANEL_PASSWORD") || !Number.isSafeInteger(ate) || ate <= agora) return false;
  const a = Buffer.from(assinatura);
  const b = Buffer.from(assinar(proposito, ate));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Tela curta que o navegador vê na volta de uma autorização. */
export const paginaDeRetorno = (titulo: string, corpo: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo}</title><style>body{font:16px/1.5 "Inter",system-ui,sans-serif;max-width:640px;margin:2rem auto;padding:0 1rem;color:#1c1712}</style></head><body>${corpo}</body></html>`,
    {
      status,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    },
  );
