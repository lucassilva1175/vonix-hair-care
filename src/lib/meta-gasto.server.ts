import { env } from "./env.server";
import { diaBR } from "./painel-metricas";

/**
 * Gasto com anúncios lido da Meta (só leitura, permissão ads_read), para o painel /jornada.
 * Secrets no Lovable: META_ADS_TOKEN e META_AD_ACCOUNT_ID. A chave vai no cabeçalho, nunca no endereço.
 */
export type GastoMeta = { total: number; porAnuncio: Record<string, number> };
export type LeituraGasto = { gasto: GastoMeta | null; aviso: string };

/** Conta que não é da Vonix: nunca entra no painel. */
const CONTA_PROIBIDA = "274685547248682";
/** A Meta aposenta versões da API de anúncios em cerca de um ano: conferir o changelog quando o gasto parar. */
const VERSAO = "v27.0";
const GUARDA = 5 * 60_000;
const lembrado = new Map<string, { quando: number; leitura: LeituraGasto }>();

type Linha = { ad_name?: string; spend?: string };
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
    const consulta = new URLSearchParams({ level: "ad", fields: "ad_name,spend", time_range: JSON.stringify({ since: desde, until: ate }), limit: "500" });
    let url: string | undefined = `https://graph.facebook.com/${VERSAO}/act_${conta}/insights?${consulta}`;
    const porAnuncio: Record<string, number> = {};
    let total = 0;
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
      }
      const proxima: string | undefined = corpo.paging?.next;
      url = proxima?.startsWith("https://graph.facebook.com/") ? proxima : undefined;
    }
    const leitura = { gasto: { total: Math.round(total * 100) / 100, porAnuncio }, aviso: "" };
    lembrado.set(memoria, { quando: agora, leitura });
    return leitura;
  } catch (e) {
    const motivo = /^(código|resposta) \d+$/.test((e as Error).message) ? (e as Error).message : "sem resposta";
    console.error("[meta-gasto]", motivo);
    return { gasto: null, aviso: `A Meta não respondeu o gasto (${motivo}). Confira se a chave ainda vale e tem a permissão de leitura de anúncios.${explicacao && ` A Meta disse: ${explicacao}`}` };
  }
}
