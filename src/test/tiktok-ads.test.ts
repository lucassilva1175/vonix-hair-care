import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSeloBling } from "@/lib/bling-token.server";
import {
  criarSeloTiktok,
  lerGastoTiktok,
  limparGastoTiktok,
  linkTiktok,
  seloTiktokVale,
  situacaoTiktok,
  trocarCodigoTiktok,
} from "@/lib/tiktok-ads.server";
import { Route } from "@/routes/api.public.tiktok-ads.callback";

const AGORA = Date.UTC(2026, 11, 11, 15);
const CHAVE = "chave-de-leitura-do-tiktok-que-nao-pode-aparecer";

type Chamada = { url: string; init?: RequestInit };
let chamadas: Chamada[] = [];
let guardado: unknown = null;

const ok = (data: unknown) => Response.json({ code: 0, message: "OK", data });
const pagina = (list: unknown[]) => ok({ list, page_info: { page: 1, total_page: 1 } });

/** Responde como o banco e o TikTok. `tiktok` decide a resposta de cada caminho da API. */
function simular(tiktok: (caminho: string, consulta: URLSearchParams) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url, ...(init ? { init } : {}) });
      if (url.includes("loja_ligacoes")) {
        if (init?.method === "POST") {
          guardado = JSON.parse(String(init.body));
          return new Response(null, { status: 201 });
        }
        return Response.json(guardado ? [{ dados: (guardado as { dados: unknown }).dados }] : []);
      }
      const u = new URL(url);
      return tiktok(u.pathname.replace("/open_api/v1.3", ""), u.searchParams);
    }),
  );
}

const relatorioCompleto = (caminho: string, q: URLSearchParams) => {
  if (caminho === "/advertiser/info/")
    return ok({ list: [{ name: "Vonix Hair", currency: "BRL" }] });
  if (caminho === "/report/integrated/get/")
    return pagina([
      {
        dimensions: { ad_id: "1" },
        metrics: {
          spend: "10.00",
          impressions: "1000",
          clicks: "20",
          ad_name: "video-a",
          campaign_name: "Site",
          campaign_id: "c1",
        },
      },
      {
        dimensions: { ad_id: "2" },
        metrics: {
          spend: "50.50",
          impressions: "9000",
          clicks: "0",
          ad_name: "gmv",
          campaign_name: "GMV",
          campaign_id: "gmv1",
        },
      },
      {
        dimensions: { ad_id: "3" },
        metrics: {
          spend: "0",
          impressions: "0",
          clicks: "0",
          ad_name: "parado",
          campaign_name: "Site",
          campaign_id: "c1",
        },
      },
    ]);
  if (caminho === "/ad/get/")
    return pagina([
      { ad_id: "1", secondary_status: "AD_STATUS_DELIVERY_OK", operation_status: "ENABLE" },
    ]);
  if (caminho === "/gmv_max/store/list/") return ok({ store_list: [{ store_id: "loja1" }] });
  if (caminho === "/gmv_max/report/get/") {
    const filtro = q.get("filtering") ?? "";
    if (q.get("dimensions") === '["advertiser_id"]')
      return pagina([
        {
          dimensions: { advertiser_id: "111" },
          metrics: { cost: "50.50", orders: "3", gross_revenue: "300" },
        },
      ]);
    if (filtro.includes("PRODUCT"))
      return pagina([
        {
          dimensions: { campaign_id: "gmv1" },
          metrics: {
            campaign_name: "GMV Max produtos",
            operation_status: "ENABLE",
            cost: "50.50",
            orders: "3",
            gross_revenue: "300",
          },
        },
      ]);
    return pagina([]);
  }
  return Response.json({ code: 40002, message: "caminho inesperado" });
};

beforeEach(() => {
  chamadas = [];
  guardado = null;
  limparGastoTiktok();
  vi.stubEnv("PANEL_PASSWORD", "senha-de-teste");
  vi.stubEnv("SUPABASE_URL", "https://banco.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
  vi.stubEnv("TIKTOK_APP_SECRET", "segredo-do-app");
  vi.stubEnv("TIKTOK_APP_ID", "");
  vi.stubEnv("TIKTOK_REDIRECT_URI", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("TikTok Ads no painel", () => {
  it("sem o Secret do app não chama ninguém e não oferece autorizar", async () => {
    vi.stubEnv("TIKTOK_APP_SECRET", "");
    simular(() => ok({}));
    expect(await lerGastoTiktok(7, AGORA)).toEqual({ gasto: null, aviso: "", autorizar: false });
    expect(chamadas).toHaveLength(0);
  });

  it("com o Secret e sem autorização guardada, pede para conectar", async () => {
    simular(() => ok({}));
    expect(await lerGastoTiktok(7, AGORA)).toEqual({ gasto: null, aviso: "", autorizar: true });
  });

  it("soma anúncios comuns e TikTok Shop sem contar a campanha GMV Max duas vezes", async () => {
    guardado = { dados: { access: CHAVE, anunciantes: ["111"] } };
    simular(relatorioCompleto);
    const r = await lerGastoTiktok(7, AGORA);
    expect(r.aviso).toBe("");
    expect(r.gasto).toMatchObject({ conta: "Vonix Hair", moeda: "BRL", total: 60.5 });
    expect(r.gasto?.anuncios).toEqual([
      {
        id: "1",
        nome: "video-a",
        campanha: "Site",
        situacao: "ACTIVE",
        gasto: 10,
        impressoes: 1000,
        cliques: 20,
      },
    ]);
    expect(r.gasto?.loja).toEqual({
      gasto: 50.5,
      pedidos: 3,
      faturamento: 300,
      campanhas: [
        {
          id: "gmv1",
          nome: "GMV Max produtos",
          tipo: "Produto",
          situacao: "ACTIVE",
          gasto: 50.5,
          pedidos: 3,
          faturamento: 300,
        },
      ],
    });
    const relatorio = chamadas.find((c) => c.url.includes("/report/integrated/get/"))!;
    expect(relatorio.url).toContain("start_date=2026-12-05");
    expect(relatorio.url).toContain("end_date=2026-12-11");
    // A chave vai só no cabeçalho, nunca no endereço.
    expect(chamadas.some((c) => c.url.includes(CHAVE))).toBe(false);
    expect((relatorio.init?.headers as Record<string, string>)["Access-Token"]).toBe(CHAVE);
  });

  it("guarda a leitura por 5 minutos", async () => {
    guardado = { dados: { access: CHAVE, anunciantes: ["111"] } };
    simular(relatorioCompleto);
    await lerGastoTiktok(7, AGORA);
    const antes = chamadas.length;
    await lerGastoTiktok(7, AGORA + 60_000);
    expect(chamadas).toHaveLength(antes);
  });

  it("se a TikTok Shop falhar, mostra os anúncios e avisa que o total pode estar menor", async () => {
    guardado = { dados: { access: CHAVE, anunciantes: ["111"] } };
    simular((caminho, q) =>
      caminho.startsWith("/gmv_max/")
        ? Response.json({ code: 40001, message: "sem permissão" })
        : relatorioCompleto(caminho, q),
    );
    const r = await lerGastoTiktok(7, AGORA);
    expect(r.gasto?.loja).toBeNull();
    expect(r.gasto?.total).toBe(60.5);
    expect(r.aviso).toContain("TikTok Shop");
  });

  it("se só a parte de LIVE falhar, a loja aparece com aviso", async () => {
    guardado = { dados: { access: CHAVE, anunciantes: ["111"] } };
    simular((caminho, q) =>
      (q.get("filtering") ?? "").includes("LIVE")
        ? Response.json({ code: 40001, message: "sem LIVE" })
        : relatorioCompleto(caminho, q),
    );
    const r = await lerGastoTiktok(7, AGORA);
    expect(r.gasto?.loja).toMatchObject({ gasto: 50.5, pedidos: 3, faturamento: 300 });
    expect(r.gasto?.total).toBe(60.5);
    expect(r.aviso).toContain("TikTok Shop");
  });

  it("erro do TikTok vira aviso sem a chave e oferece conectar de novo", async () => {
    guardado = { dados: { access: CHAVE, anunciantes: ["111"] } };
    simular((caminho, q) =>
      caminho === "/report/integrated/get/"
        ? Response.json({ code: 40105, message: `Access token ${CHAVE} is invalid` })
        : relatorioCompleto(caminho, q),
    );
    const r = await lerGastoTiktok(7, AGORA);
    expect(r.gasto).toBeNull();
    expect(r.autorizar).toBe(true);
    expect(r.aviso).toContain("código 40105");
    expect(r.aviso).not.toContain(CHAVE);
  });

  it("autorização sem conta de anúncios pede para marcar a conta", async () => {
    guardado = { dados: { access: CHAVE, anunciantes: [] } };
    simular(relatorioCompleto);
    const r = await lerGastoTiktok(7, AGORA);
    expect(r).toMatchObject({ gasto: null, autorizar: true });
    expect(r.aviso).toContain("marque a conta");
  });

  it("traduz a situação do anúncio para os códigos que a tela mostra", () => {
    expect(situacaoTiktok("AD_STATUS_DELIVERY_OK")).toBe("ACTIVE");
    expect(situacaoTiktok("AD_STATUS_CAMPAIGN_DISABLE")).toBe("PAUSED");
    expect(situacaoTiktok("AD_STATUS_AUDIT_DENY")).toBe("DISAPPROVED");
    expect(situacaoTiktok("AD_STATUS_REAUDIT")).toBe("PENDING_REVIEW");
    expect(situacaoTiktok("AD_STATUS_BALANCE_EXCEED")).toBe("NO_BALANCE");
    expect(situacaoTiktok("AD_STATUS_DONE")).toBe("COMPLETED");
    expect(situacaoTiktok("", "DISABLE")).toBe("PAUSED");
    expect(situacaoTiktok("", "")).toBe("");
  });
});

describe("ligação do TikTok", () => {
  it("o selo vale 15 minutos e o do Bling não serve para o TikTok", () => {
    const selo = criarSeloTiktok(1000);
    expect(seloTiktokVale(selo, 2000)).toBe(true);
    expect(seloTiktokVale(selo, 1000 + 16 * 60_000)).toBe(false);
    expect(seloTiktokVale(criarSeloBling(1000), 2000)).toBe(false);
  });

  it("o link usa o app Vonix Painel e o endereço de volta cadastrado nele", () => {
    const link = new URL(linkTiktok());
    expect(link.origin + link.pathname).toBe("https://business-api.tiktok.com/portal/auth");
    expect(link.searchParams.get("app_id")).toBe("7700553121982119957");
    expect(link.searchParams.get("redirect_uri")).toBe(
      "https://vonixhaircosmeticos.com.br/api/public/tiktok-ads/callback",
    );
    expect(seloTiktokVale(link.searchParams.get("state") ?? "")).toBe(true);
  });

  it("troca o código pela chave e guarda no banco com as contas autorizadas", async () => {
    simular((caminho) =>
      caminho === "/oauth2/access_token/"
        ? ok({ access_token: "chave-nova", advertiser_ids: ["7123456789", "x"] })
        : ok({}),
    );
    expect(await trocarCodigoTiktok("codigo-1")).toEqual({ ok: true });
    const pedido = chamadas.find((c) => c.url.endsWith("/oauth2/access_token/"))!;
    expect(JSON.parse(String(pedido.init?.body))).toEqual({
      app_id: "7700553121982119957",
      secret: "segredo-do-app",
      auth_code: "codigo-1",
    });
    expect(guardado).toMatchObject({
      nome: "tiktok_ads",
      dados: { access: "chave-nova", anunciantes: ["7123456789"] },
    });
  });

  it("código recusado não guarda nada e não repete o segredo", async () => {
    simular(() =>
      Response.json({ code: 40110, message: "auth_code codigo-1 expired for segredo-do-app" }),
    );
    const r = await trocarCodigoTiktok("codigo-1");
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain("segredo-do-app");
    expect(JSON.stringify(r)).not.toContain("codigo-1");
    expect(guardado).toBeNull();
  });

  it("a volta da autorização recusa selo vencido e conecta com selo válido", async () => {
    simular((caminho) =>
      caminho === "/oauth2/access_token/"
        ? ok({ access_token: "chave-nova", advertiser_ids: ["7123456789"] })
        : ok({}),
    );
    const GET = (
      Route as unknown as {
        options: { server: { handlers: { GET: (a: { request: Request }) => Promise<Response> } } };
      }
    ).options.server.handlers.GET;
    const base = "https://vonixhair.com/api/public/tiktok-ads/callback";
    const ruim = await GET({ request: new Request(`${base}?auth_code=c&state=1.x`) });
    expect(ruim.status).toBe(400);
    expect(guardado).toBeNull();
    const bom = await GET({
      request: new Request(
        `${base}?auth_code=c&code=c&state=${encodeURIComponent(criarSeloTiktok())}`,
      ),
    });
    expect(bom.status).toBe(200);
    expect(await bom.text()).toContain("TikTok conectado");
    expect(guardado).toMatchObject({ nome: "tiktok_ads" });
  });
});
