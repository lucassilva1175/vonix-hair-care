import { env } from "./env.server";
import { criarSelo, gravarLigacao, lerLigacao, seloVale } from "./loja-ligacoes.server";
import type { AnuncioMeta } from "./meta-gasto.server";
import { diaBR } from "./painel-metricas";

/**
 * Gasto dos anúncios do TikTok, só leitura, para o painel /jornada: anúncios comuns e campanhas GMV Max da TikTok Shop.
 * App "Vonix Painel" no TikTok API for Business. O App ID não é segredo; o Secret fica só nos Secrets do Lovable
 * (TIKTOK_APP_SECRET). A chave de leitura nasce quando o dono autoriza a conta de anúncios (botão Conectar TikTok)
 * e fica no banco (loja_ligacoes), nunca na tela nem no log.
 */
const APP_ID = "7700553121982119957";
/** Igual ao "Advertiser redirect URL" do app. O domínio antigo manda para vonixhair.com com o mesmo caminho e ?auth_code. */
const RETORNO = "https://vonixhaircosmeticos.com.br/api/public/tiktok-ads/callback";
/** O TikTok avisa no changelog quando aposenta uma versão: conferir quando a leitura parar. */
const API = "https://business-api.tiktok.com/open_api/v1.3";
const NOME = "tiktok_ads";
const PROPOSITO = "tiktok-ads-oauth";
const GUARDA = 5 * 60_000;

export const tiktokAppId = () => env("TIKTOK_APP_ID").trim() || APP_ID;
export const tiktokTemApp = () => Boolean(env("TIKTOK_APP_SECRET").trim());

export type LigacaoTiktok = { access: string; anunciantes: string[] };
export type CampanhaLoja = {
  id: string;
  nome: string;
  tipo: "Produto" | "LIVE";
  /** Mesmos códigos da Meta (ACTIVE, PAUSED), para a tela mostrar igual. */
  situacao: string;
  gasto: number;
  pedidos: number | null;
  faturamento: number | null;
};
export type LojaTiktok = {
  gasto: number;
  pedidos: number | null;
  faturamento: number | null;
  campanhas: CampanhaLoja[];
};
export type GastoTiktok = {
  conta: string;
  moeda: string;
  /** Anúncios comuns mais as campanhas da TikTok Shop, sem contar a mesma campanha duas vezes. */
  total: number;
  anuncios: AnuncioMeta[];
  /** null: a conta não tem TikTok Shop ligada para campanhas GMV Max. */
  loja: LojaTiktok | null;
};
export type LeituraTiktok = { gasto: GastoTiktok | null; aviso: string; autorizar: boolean };

export const criarSeloTiktok = (agora = Date.now()) => criarSelo(PROPOSITO, agora);
export const seloTiktokVale = (selo: string, agora = Date.now()) =>
  seloVale(PROPOSITO, selo, agora);

/** Tela de autorização da conta de anúncios no TikTok. Só vai para quem já entrou no painel. */
export const linkTiktok = () =>
  `https://business-api.tiktok.com/portal/auth?${new URLSearchParams({
    app_id: tiktokAppId(),
    state: criarSeloTiktok(),
    redirect_uri: env("TIKTOK_REDIRECT_URI").trim() || RETORNO,
  })}`;

type Resposta<T> = { code?: number; message?: string; data?: T };

/** Texto do TikTok para a tela: sem chave, sem nada comprido que pareça uma e sem marcação. */
const limpo = (texto: unknown, segredos: string[]) => {
  if (typeof texto !== "string") return "";
  let t = texto;
  for (const s of segredos) if (s) t = t.split(s).join("…");
  return t
    .replace(/[A-Za-z0-9_|%-]{30,}/g, "…")
    .replace(/[<>&"']/g, "")
    .slice(0, 160);
};

let lembrado = new Map<string, { quando: number; leitura: LeituraTiktok }>();
export const limparGastoTiktok = () => {
  lembrado = new Map();
};

export type TrocaTiktok =
  { ok: true } | { ok: false; erro: "segredo" | "banco" | "tiktok"; motivo: string };

/** Troca o código da volta da autorização pela chave de leitura (não vence) e guarda no banco. */
export async function trocarCodigoTiktok(codigo: string): Promise<TrocaTiktok> {
  const secret = env("TIKTOK_APP_SECRET").trim();
  if (!secret) return { ok: false, erro: "segredo", motivo: "falta TIKTOK_APP_SECRET" };
  try {
    const r = await fetch(`${API}/oauth2/access_token/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ app_id: tiktokAppId(), secret, auth_code: codigo }),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json().catch(() => null)) as Resposta<{
      access_token?: unknown;
      advertiser_ids?: unknown;
    }> | null;
    const access = typeof j?.data?.access_token === "string" ? j.data.access_token : "";
    if (!r.ok || j?.code !== 0 || !access) {
      const explicacao = limpo(j?.message, [secret, codigo]);
      return {
        ok: false,
        erro: "tiktok",
        motivo: `código ${j?.code ?? r.status}${explicacao && `: ${explicacao}`}`,
      };
    }
    const ids = Array.isArray(j.data?.advertiser_ids) ? j.data.advertiser_ids : [];
    const anunciantes = ids.map(String).filter((id) => /^\d{5,25}$/.test(id));
    if (!(await gravarLigacao(NOME, { access, anunciantes } satisfies LigacaoTiktok)))
      return { ok: false, erro: "banco", motivo: "não gravou" };
    limparGastoTiktok();
    return { ok: true };
  } catch {
    return { ok: false, erro: "tiktok", motivo: "sem resposta" };
  }
}

class ErroTiktok extends Error {
  constructor(
    message: string,
    readonly explicacao = "",
  ) {
    super(message);
  }
}

async function chamar<T>(
  caminho: string,
  consulta: Record<string, string>,
  chave: string,
): Promise<T> {
  const r = await fetch(`${API}${caminho}?${new URLSearchParams(consulta)}`, {
    headers: { "Access-Token": chave },
    signal: AbortSignal.timeout(8000),
  });
  const j = (await r.json().catch(() => null)) as Resposta<T> | null;
  // Só o número do erro vai para o log: o texto do TikTok pode repetir o que foi enviado.
  if (!r.ok || !j || j.code !== 0 || !j.data)
    throw new ErroTiktok(`código ${j?.code ?? r.status}`, limpo(j?.message, [chave]));
  return j.data;
}

type Pagina<L> = { list?: L[]; page_info?: { total_page?: number } };

/** Até 10 páginas de 1000 linhas. */
async function todas<L>(
  caminho: string,
  consulta: Record<string, string>,
  chave: string,
): Promise<L[]> {
  const linhas: L[] = [];
  for (let pagina = 1; pagina <= 10; pagina++) {
    const d = await chamar<Pagina<L>>(
      caminho,
      { ...consulta, page: String(pagina), page_size: "1000" },
      chave,
    );
    linhas.push(...(d.list ?? []));
    if (pagina >= (d.page_info?.total_page ?? 1)) break;
  }
  return linhas;
}

const centavos = (v: number) => Math.round(v * 100) / 100;
const numero = (v: unknown) =>
  v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
const valor = (v: unknown) => numero(v) ?? 0;
const lista = (v: string[]) => JSON.stringify(v);

/** Situação do anúncio no TikTok nos códigos da Meta, que a tela já sabe mostrar. */
export function situacaoTiktok(secundaria = "", ligado = ""): string {
  const s = secundaria.toUpperCase();
  if (s.endsWith("DELIVERY_OK")) return "ACTIVE";
  if (s.includes("AUDIT_DENY") || s.includes("REJECT")) return "DISAPPROVED";
  if (s.includes("AUDIT")) return "PENDING_REVIEW";
  if (s.includes("DELETE")) return "DELETED";
  if (s.includes("DISABLE")) return "PAUSED";
  if (s.includes("BALANCE")) return "NO_BALANCE";
  if (s.endsWith("_DONE")) return "COMPLETED";
  return ligado === "ENABLE" ? "ACTIVE" : ligado === "DISABLE" ? "PAUSED" : "";
}

type LinhaRelatorio = {
  dimensions?: Record<string, string | undefined>;
  metrics?: Record<string, string | undefined>;
};

async function lerLoja(
  periodo: Record<string, string>,
  chave: string,
): Promise<{ loja: LojaTiktok | null; falhou: boolean }> {
  try {
    const { store_list = [] } = await chamar<{ store_list?: { store_id?: string }[] }>(
      "/gmv_max/store/list/",
      { advertiser_id: periodo["advertiser_id"]! },
      chave,
    );
    const lojas = store_list.map((s) => String(s.store_id ?? "")).filter(Boolean);
    if (!lojas.length) return { loja: null, falhou: false };
    const base = { ...periodo, store_ids: lista(lojas) };
    const porCampanha = (tipo: "PRODUCT" | "LIVE") =>
      todas<LinhaRelatorio>(
        "/gmv_max/report/get/",
        {
          ...base,
          dimensions: lista(["campaign_id"]),
          metrics: lista(["campaign_name", "operation_status", "cost", "orders", "gross_revenue"]),
          filtering: JSON.stringify({ gmv_max_promotion_types: [tipo] }),
        },
        chave,
      );
    // Cada leitura falha sozinha: o que vier ainda aparece, com o aviso de que faltou parte.
    let faltou = false;
    const ouVazio = (p: Promise<LinhaRelatorio[]>) =>
      p.catch((e: Error) => {
        console.error("[tiktok-ads] loja", e.message);
        faltou = true;
        return null;
      });
    const [daConta, produto, live] = await Promise.all([
      ouVazio(
        todas<LinhaRelatorio>(
          "/gmv_max/report/get/",
          {
            ...base,
            dimensions: lista(["advertiser_id"]),
            metrics: lista(["cost", "orders", "gross_revenue"]),
          },
          chave,
        ),
      ),
      ouVazio(porCampanha("PRODUCT")),
      ouVazio(porCampanha("LIVE")),
    ]);
    if (!daConta && !produto && !live) return { loja: null, falhou: true };
    const campanha = (l: LinhaRelatorio, tipo: CampanhaLoja["tipo"]): CampanhaLoja => ({
      id: String(l.dimensions?.["campaign_id"] ?? ""),
      nome: l.metrics?.["campaign_name"] || String(l.dimensions?.["campaign_id"] ?? ""),
      tipo,
      situacao: situacaoTiktok("", l.metrics?.["operation_status"] ?? ""),
      gasto: centavos(valor(l.metrics?.["cost"])),
      pedidos: numero(l.metrics?.["orders"]),
      faturamento: numero(l.metrics?.["gross_revenue"]),
    });
    const campanhas = [
      ...(produto ?? []).map((l) => campanha(l, "Produto")),
      ...(live ?? []).map((l) => campanha(l, "LIVE")),
    ].filter((c) => c.id);
    // O total da conta inclui campanha apagada, que a lista por campanha pode não trazer.
    const fonte: Record<string, string | undefined>[] = daConta?.length
      ? daConta.map((l) => l.metrics ?? {})
      : campanhas.map((c) => ({
          cost: String(c.gasto),
          orders: String(c.pedidos ?? 0),
          gross_revenue: String(c.faturamento ?? 0),
        }));
    const soma = (campo: string) => centavos(fonte.reduce((s, m) => s + valor(m[campo]), 0));
    if (!campanhas.length && !soma("cost")) return { loja: null, falhou: faltou };
    return {
      loja: {
        gasto: soma("cost"),
        pedidos: soma("orders"),
        faturamento: soma("gross_revenue"),
        campanhas,
      },
      falhou: faltou,
    };
  } catch (e) {
    console.error("[tiktok-ads] loja", (e as Error).message);
    return { loja: null, falhou: true };
  }
}

async function lerConta(conta: string, desde: string, ate: string, chave: string) {
  const periodo = { advertiser_id: conta, start_date: desde, end_date: ate };
  const [linhas, { loja, falhou }] = await Promise.all([
    todas<LinhaRelatorio>(
      "/report/integrated/get/",
      {
        ...periodo,
        report_type: "BASIC",
        data_level: "AUCTION_AD",
        dimensions: lista(["ad_id"]),
        metrics: lista([
          "spend",
          "impressions",
          "clicks",
          "ad_name",
          "campaign_name",
          "campaign_id",
        ]),
      },
      chave,
    ),
    lerLoja(periodo, chave),
  ]);
  // Campanha GMV Max já entra pela loja: aqui só os anúncios comuns.
  const daLoja = new Set(loja?.campanhas.map((c) => c.id));
  const anuncios: AnuncioMeta[] = linhas
    .filter((l) => !daLoja.has(String(l.metrics?.["campaign_id"] ?? "")))
    .filter((l) => valor(l.metrics?.["spend"]) > 0 || valor(l.metrics?.["impressions"]) > 0)
    .map((l) => {
      const id = String(l.dimensions?.["ad_id"] ?? "");
      return {
        id,
        nome: l.metrics?.["ad_name"] || id,
        campanha: l.metrics?.["campaign_name"] ?? "",
        situacao: "",
        gasto: centavos(valor(l.metrics?.["spend"])),
        impressoes: numero(l.metrics?.["impressions"]),
        cliques: numero(l.metrics?.["clicks"]),
      };
    });
  if (anuncios.length) {
    const estados = await todas<{
      ad_id?: string;
      secondary_status?: string;
      operation_status?: string;
    }>(
      "/ad/get/",
      { advertiser_id: conta, fields: lista(["ad_id", "secondary_status", "operation_status"]) },
      chave,
    ).catch(() => []);
    const porId = new Map(
      estados.map((a) => [
        String(a.ad_id ?? ""),
        situacaoTiktok(a.secondary_status, a.operation_status),
      ]),
    );
    for (const a of anuncios) a.situacao = porId.get(a.id) ?? "";
  }
  return { anuncios, loja, falhou };
}

const juntarLojas = (lojas: LojaTiktok[]): LojaTiktok | null =>
  lojas.length
    ? {
        gasto: centavos(lojas.reduce((s, l) => s + l.gasto, 0)),
        pedidos: lojas.reduce((s, l) => s + (l.pedidos ?? 0), 0),
        faturamento: centavos(lojas.reduce((s, l) => s + (l.faturamento ?? 0), 0)),
        campanhas: lojas.flatMap((l) => l.campanhas),
      }
    : null;

export async function lerGastoTiktok(dias: number, agora = Date.now()): Promise<LeituraTiktok> {
  if (!tiktokTemApp()) return { gasto: null, aviso: "", autorizar: false };
  const ate = diaBR(agora);
  const desde = diaBR(agora - (Math.max(1, dias) - 1) * 86_400_000);
  const memoria = `${desde}:${ate}`;
  const antes = lembrado.get(memoria);
  if (antes && agora - antes.quando < GUARDA) return antes.leitura;

  const ligacao = await lerLigacao<LigacaoTiktok>(NOME);
  if (!ligacao?.access) return { gasto: null, aviso: "", autorizar: true };
  const contas = (ligacao.anunciantes ?? []).slice(0, 5);
  if (!contas.length)
    return {
      gasto: null,
      aviso:
        "A autorização do TikTok não trouxe nenhuma conta de anúncios. Clique em Conectar TikTok e marque a conta da Vonix.",
      autorizar: true,
    };

  const chave = ligacao.access;
  try {
    const [info, ...porConta] = await Promise.all([
      chamar<{ list?: { name?: string; currency?: string }[] }>(
        "/advertiser/info/",
        { advertiser_ids: lista(contas), fields: lista(["name", "currency"]) },
        chave,
      ).catch(() => null),
      ...contas.map((c) => lerConta(c, desde, ate, chave)),
    ]);
    const anuncios = porConta.flatMap((c) => c.anuncios);
    const loja = juntarLojas(porConta.flatMap((c) => (c.loja ? [c.loja] : [])));
    const moeda = [
      ...new Set((info?.list ?? []).map((i) => i.currency ?? "").filter(Boolean)),
    ].join(", ");
    const avisos = [
      porConta.some((c) => c.falhou) &&
        "Parte das campanhas da TikTok Shop (GMV Max) não veio: o total pode não bater com o do TikTok.",
      moeda &&
        moeda !== "BRL" &&
        `A conta do TikTok está em ${moeda}: os valores estão nessa moeda.`,
    ].filter(Boolean);
    const leitura: LeituraTiktok = {
      gasto: {
        conta: (info?.list ?? [])
          .map((i) => i.name ?? "")
          .filter(Boolean)
          .join(", "),
        moeda,
        total: centavos(anuncios.reduce((s, a) => s + a.gasto, 0) + (loja?.gasto ?? 0)),
        anuncios,
        loja,
      },
      aviso: avisos.join(" "),
      autorizar: false,
    };
    lembrado.set(memoria, { quando: agora, leitura });
    return leitura;
  } catch (e) {
    const motivo = /^código \d+$/.test((e as Error).message)
      ? (e as Error).message
      : "sem resposta";
    const explicacao = e instanceof ErroTiktok ? e.explicacao : "";
    console.error("[tiktok-ads]", motivo);
    return {
      gasto: null,
      aviso: `O TikTok não respondeu o gasto (${motivo}). Se a autorização foi retirada, clique em Conectar TikTok de novo.${explicacao && ` O TikTok disse: ${explicacao}`}`,
      autorizar: true,
    };
  }
}
