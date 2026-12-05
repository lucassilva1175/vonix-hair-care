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
const GUARDA = 5 * 60_000;
const lembrado = new Map<string, { quando: number; leitura: LeituraGasto }>();

type Linha = { ad_name?: string; spend?: string };
type Resposta = { data?: Linha[]; paging?: { next?: string } };

export const limparGastoLembrado = () => lembrado.clear();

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

  try {
    const consulta = new URLSearchParams({ level: "ad", fields: "ad_name,spend", time_range: JSON.stringify({ since: desde, until: ate }), limit: "500" });
    let url: string | undefined = `https://graph.facebook.com/v21.0/act_${conta}/insights?${consulta}`;
    const porAnuncio: Record<string, number> = {};
    let total = 0;
    for (let pagina = 0; url && pagina < 10; pagina++) {
      const r: Response = await fetch(url, { headers: { authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`meta ${r.status}`);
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
    // Só o código do erro: a resposta da Meta pode repetir o que foi enviado.
    console.error("[meta-gasto]", (e as Error).message);
    return { gasto: null, aviso: "A Meta não respondeu o gasto. Confira se a chave ainda vale e tem a permissão de leitura de anúncios." };
  }
}
