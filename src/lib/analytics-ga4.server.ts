import { env } from "./env.server";

/**
 * Números do Google Analytics 4 para o painel /jornada. Só leitura, por conta de serviço.
 * Secret no Lovable: GA4_SERVICE_ACCOUNT_JSON (o arquivo de chave inteiro). A conta de serviço precisa ser "Leitor" na propriedade.
 */
export type NumerosGa4 = {
  usuarios: number;
  sessoes: number;
  compras: number;
  receita: number;
  origens: { origem: string; sessoes: number; compras: number }[];
};
export type LeituraGa4 = { estado: "ok" | "erro" | "nao"; texto: string; dados: NumerosGa4 | null };

/** Propriedade da loja (não é segredo). */
const PROPRIEDADE = "557116983";
const GUARDA = 5 * 60_000;
const lembrado = new Map<number, { quando: number; leitura: LeituraGa4 }>();
export const limparGa4Lembrado = () => lembrado.clear();

const b64 = (v: ArrayBuffer) => Buffer.from(v).toString("base64url");

async function entrar(email: string, pem: string, agora: number) {
  const der = Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ""), "base64");
  const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const iat = Math.floor(agora / 1000);
  const corpo = `${Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ iss: email, scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 600 })).toString("base64url")}`;
  const selo = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(corpo));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${b64(selo)}` }),
    signal: AbortSignal.timeout(8000),
  });
  const token = r.ok ? ((await r.json()) as { access_token?: string }).access_token : "";
  if (!token) throw new Error(`entrada ${r.status}`);
  return token;
}

type Relatorio = { rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[] };

export async function lerGa4(dias: number, agora = Date.now()): Promise<LeituraGa4> {
  const bruto = env("GA4_SERVICE_ACCOUNT_JSON").trim();
  if (!bruto) return { estado: "nao", texto: "Falta a chave de leitura (GA4_SERVICE_ACCOUNT_JSON) nos Secrets.", dados: null };
  let conta: { client_email?: string; private_key?: string } = {};
  try {
    conta = JSON.parse(bruto);
  } catch {
    /* tratado abaixo */
  }
  if (!conta.client_email || !conta.private_key) return { estado: "erro", texto: "A chave do Analytics nos Secrets está incompleta. Cole o arquivo inteiro.", dados: null };
  const antes = lembrado.get(dias);
  if (antes && agora - antes.quando < GUARDA) return antes.leitura;
  try {
    const token = await entrar(conta.client_email, conta.private_key, agora);
    const periodo = [{ startDate: `${Math.max(1, dias) - 1}daysAgo`, endDate: "today" }];
    const pedir = async (corpo: object) => {
      const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPRIEDADE}:runReport`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ dateRanges: periodo, ...corpo }),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) throw new Error(`resposta ${r.status}`);
      return (await r.json()) as Relatorio;
    };
    const nomes = (n: string[]) => n.map((name) => ({ name }));
    const [geral, porOrigem] = await Promise.all([
      pedir({ metrics: nomes(["activeUsers", "sessions", "ecommercePurchases", "purchaseRevenue"]) }),
      pedir({ dimensions: nomes(["sessionSourceMedium"]), metrics: nomes(["sessions", "ecommercePurchases"]), orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 10 }),
    ]);
    // Sem linha nenhuma o período não teve registro: a resposta é válida e os números são zero.
    const [usuarios = 0, sessoes = 0, compras = 0, receita = 0] = (geral.rows?.[0]?.metricValues ?? []).map((m) => Number(m.value) || 0);
    const origens = (porOrigem.rows ?? []).map((l) => ({ origem: l.dimensionValues?.[0]?.value ?? "", sessoes: Number(l.metricValues?.[0]?.value) || 0, compras: Number(l.metricValues?.[1]?.value) || 0 }));
    const leitura: LeituraGa4 = { estado: "ok", texto: "Leitura da propriedade da loja.", dados: { usuarios, sessoes, compras, receita, origens } };
    lembrado.set(dias, { quando: agora, leitura });
    return leitura;
  } catch (e) {
    const motivo = /^(entrada|resposta) \d+$/.test((e as Error).message) ? (e as Error).message : "sem resposta";
    console.error("[ga4]", motivo);
    return { estado: "erro", texto: `O Google não respondeu (${motivo}). Confira a chave e se a conta de serviço é Leitor na propriedade.`, dados: null };
  }
}
