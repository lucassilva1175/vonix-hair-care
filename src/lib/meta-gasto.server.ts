import { env } from "./env.server";
import { diaBR } from "./painel-metricas";

/**
 * Gasto com anúncios lido da Meta (só leitura, permissão ads_read), para o painel /jornada.
 * Secrets no Lovable: META_ADS_TOKEN e META_AD_ACCOUNT_ID. A chave vai no cabeçalho, nunca no endereço.
 */
export type AnuncioMeta = {
  id: string;
  nome: string;
  campanha: string;
  /** effective_status da Meta; vazio quando ela não informa. */
  situacao: string;
  gasto: number;
  /** null: a Meta não mandou o número (a tela mostra traço, nunca zero). */
  impressoes: number | null;
  cliques: number | null;
};
export type GastoMeta = { total: number; porAnuncio: Record<string, number>; anuncios?: AnuncioMeta[] };
export type LeituraGasto = { gasto: GastoMeta | null; aviso: string };

/** Conta que não é da Vonix: nunca entra no painel. */
const CONTA_PROIBIDA = "274685547248682";
/** A Meta aposenta versões da API de anúncios em cerca de um ano: conferir o changelog quando o gasto parar. */
const VERSAO = "v27.0";
const GUARDA = 5 * 60_000;
const lembrado = new Map<string, { quando: number; leitura: LeituraGasto }>();

type Linha = { ad_id?: string; ad_name?: string; campaign_name?: string; spend?: string; impressions?: string; inline_link_clicks?: string; id?: string; effective_status?: string };
type Resposta = { data?: Linha[]; paging?: { next?: string } };

/** Texto de erro da Meta para a tela do dono: sem a chave nem nada comprido que pareça uma. */
const semChave = (texto: unknown, chave: string) =>
  typeof texto === "string" ? texto.split(chave).join("…").replace(/[A-Za-z0-9_|%-]{30,}/g, "…").slice(0, 220) : "";

export const limparGastoLembrado = () => {
  lembrado.clear();
  totalLembrado = null;
};

let totalLembrado: { quando: number; conta: string; valor: number } | null = null;
const GUARDA_TOTAL = 30 * 60_000;

/**
 * Tudo o que a conta já gastou, sem depender do filtro de período (date_preset=maximum; a Meta guarda até 37 meses).
 * null quando não há chave ou a Meta não respondeu: a tela mostra um traço, nunca zero.
 */
export async function lerGastoTotalMeta(agora = Date.now()): Promise<number | null> {
  const chave = env("META_ADS_TOKEN").trim();
  const conta = env("META_AD_ACCOUNT_ID").trim().replace(/^act_/, "");
  if (!chave || !/^\d{5,25}$/.test(conta) || conta === CONTA_PROIBIDA) return null;
  if (totalLembrado?.conta === conta && agora - totalLembrado.quando < GUARDA_TOTAL) return totalLembrado.valor;
  try {
    const consulta = new URLSearchParams({ level: "account", fields: "spend", date_preset: "maximum" });
    const r = await fetch(`https://graph.facebook.com/${VERSAO}/act_${conta}/insights?${consulta}`, {
      headers: { authorization: `Bearer ${chave}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`resposta ${r.status}`);
    const corpo = (await r.json()) as Resposta;
    if (!Array.isArray(corpo.data)) throw new Error("sem dados");
    const valor = Math.round(corpo.data.reduce((s, l) => s + (Number(l.spend) || 0), 0) * 100) / 100;
    totalLembrado = { quando: agora, conta, valor };
    return valor;
  } catch (e) {
    const motivo = /^resposta \d+$/.test((e as Error).message) ? (e as Error).message : "sem resposta";
    console.error("[meta-gasto] total", motivo);
    return null;
  }
}

const centavos = (v: number) => Math.round(v * 100) / 100;
const numero = (v?: string) => (v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

/** Leitura que completa a lista: se a Meta negar, o painel segue sem ela. */
async function extra(caminho: string, consulta: Record<string, string>, chave: string): Promise<Linha[] | null> {
  try {
    let url: string | undefined = `https://graph.facebook.com/${VERSAO}/${caminho}?${new URLSearchParams(consulta)}`;
    const linhas: Linha[] = [];
    for (let pagina = 0; url && pagina < 10; pagina++) {
      const r: Response = await fetch(url, { headers: { authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return null;
      const corpo = (await r.json()) as Resposta;
      if (!Array.isArray(corpo.data)) return null;
      linhas.push(...corpo.data);
      const proxima: string | undefined = corpo.paging?.next;
      url = proxima?.startsWith("https://graph.facebook.com/") ? proxima : undefined;
    }
    return linhas;
  } catch {
    return null;
  }
}

export async function lerGastoMeta(dias: number, agora = Date.now()): Promise<LeituraGasto> {
  const chave = env("META_ADS_TOKEN").trim();
  const conta = env("META_AD_ACCOUNT_ID").trim().replace(/^act_/, "");
  if (!chave || !conta) return { gasto: null, aviso: "" };
  if (!/^\d{5,25}$/.test(conta) || conta === CONTA_PROIBIDA) return { gasto: null, aviso: "O número da conta de anúncios nos Secrets não é o da Vonix. Confira META_AD_ACCOUNT_ID." };

  const ate = diaBR(agora);
  const desde = diaBR(agora - (Math.max(1, dias) - 1) * 86_400_000);
  const memoria = `${conta}:${desde}:${ate}`;
  const antes = lembrado.get(memoria);
  if (antes && agora - antes.quando < GUARDA) return antes.leitura;

  let explicacao = "";
  try {
    const consulta = new URLSearchParams({ level: "ad", fields: "ad_id,ad_name,campaign_name,spend,impressions,inline_link_clicks", time_range: JSON.stringify({ since: desde, until: ate }), limit: "500" });
    let url: string | undefined = `https://graph.facebook.com/${VERSAO}/act_${conta}/insights?${consulta}`;
    const porAnuncio: Record<string, number> = {};
    let total = 0;
    const anuncios: AnuncioMeta[] = [];
    for (let pagina = 0; url && pagina < 10; pagina++) {
      const r: Response = await fetch(url, { headers: { authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) {
        // Só o número do erro: o texto da Meta pode repetir o que foi enviado.
        const erro = ((await r.json().catch(() => null)) as { error?: { code?: unknown; message?: unknown } } | null)?.error;
        const codigo = erro?.code;
        explicacao = semChave(erro?.message, chave);
        throw new Error(typeof codigo === "number" ? `código ${codigo}` : `resposta ${r.status}`);
      }
      const corpo = (await r.json()) as Resposta;
      for (const l of corpo.data ?? []) {
        const valor = Number(l.spend) || 0;
        total += valor;
        if (l.ad_name) porAnuncio[l.ad_name] = Math.round(((porAnuncio[l.ad_name] ?? 0) + valor) * 100) / 100;
        if (l.ad_id) anuncios.push({ id: l.ad_id, nome: l.ad_name || l.ad_id, campanha: l.campaign_name ?? "", situacao: "", gasto: centavos(valor), impressoes: numero(l.impressions), cliques: numero(l.inline_link_clicks) });
      }
      const proxima: string | undefined = corpo.paging?.next;
      url = proxima?.startsWith("https://graph.facebook.com/") ? proxima : undefined;
    }
    // O total da conta inclui o que a lista por anúncio pode não trazer (anúncio apagado).
    const [daConta, estados] = await Promise.all([
      extra(`act_${conta}/insights`, { level: "account", fields: "spend", time_range: JSON.stringify({ since: desde, until: ate }) }, chave),
      anuncios.length ? extra(`act_${conta}/ads`, { fields: "id,effective_status", limit: "500" }, chave) : null,
    ]);
    const situacoes = new Map((estados ?? []).map((l) => [l.id ?? "", l.effective_status ?? ""]));
    for (const a of anuncios) a.situacao = situacoes.get(a.id) ?? "";
    const oficial = daConta?.length ? numero(daConta[0]!.spend) : null;
    const leitura = { gasto: { total: centavos(oficial ?? total), porAnuncio, anuncios }, aviso: "" };
    lembrado.set(memoria, { quando: agora, leitura });
    return leitura;
  } catch (e) {
    const motivo = /^(código|resposta) \d+$/.test((e as Error).message) ? (e as Error).message : "sem resposta";
    console.error("[meta-gasto]", motivo);
    return { gasto: null, aviso: `A Meta não respondeu o gasto (${motivo}). Confira se a chave ainda vale e tem a permissão de leitura de anúncios.${explicacao && ` A Meta disse: ${explicacao}`}` };
  }
}
