import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lerLigacoes, limparLigacoes } from "@/lib/painel-integracoes.server";

describe("painel: situação das integrações", () => {
  beforeEach(() => {
    limparLigacoes();
    for (const k of ["MELHORENVIO_TOKEN", "BLING_CLIENT_ID", "META_CAPI_TOKEN", "RESEND_API_KEY"])
      vi.stubEnv(k, "");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sem chaves mostra não conectado e não chama ninguém", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const l = await lerLigacoes();
    expect([l.melhorEnvio.estado, l.bling.estado, l.capi.estado, l.email.estado]).toEqual([
      "nao",
      "nao",
      "nao",
      "nao",
    ]);
    expect(l.lojas.Shopee).toEqual({
      estado: "nao",
      texto: "Os pedidos chegam pelo Bling. Conecte o Bling primeiro.",
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("mostra o saldo do Melhor Envio, sem devolver a chave, e guarda por 5 minutos", async () => {
    vi.stubEnv("MELHORENVIO_TOKEN", "segredo-x");
    vi.stubEnv("META_CAPI_TOKEN", "segredo-y");
    const f = vi.fn(async () => new Response(JSON.stringify({ balance: 120, debts: 0 })));
    vi.stubGlobal("fetch", f);
    const l = await lerLigacoes();
    await lerLigacoes();
    expect(l.melhorEnvio).toEqual({ estado: "ok", texto: "Saldo para etiquetas: R$ 120,00." });
    expect(JSON.stringify(l)).not.toContain("segredo");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("Bling: mostra os pedidos por loja, diz por que a loja aparece só pelo número e mostra Conectar Bling", async () => {
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("loja_ligacoes"))
          return Response.json([{ dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 } }]);
        if (url.includes("/canais-venda")) return new Response("{}", { status: 403 });
        return Response.json({ data: [{ id: 1, numero: 1, data: "2026-12-10", total: 10, loja: { id: 206351180 } }] });
      }),
    );
    const l = await lerLigacoes();
    expect(l.bling).toEqual({
      estado: "ok",
      texto:
        "1 pedido(s) em 7 dias: Loja 206351180 1. O nome das lojas não aparece porque o app do Bling não tem a permissão Canais de venda. Marque essa permissão no app do Bling e clique em Conectar Bling.",
      autorizar: true,
    });
  });

  it("Shopee e TikTok Shop: conectadas pelos pedidos do Bling ou por estarem habilitadas lá", async () => {
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("loja_ligacoes"))
          return Response.json([{ dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 } }]);
        if (url.includes("/canais-venda"))
          return Response.json({
            data: [
              { id: 206351171, descricao: "Vonix Hair", tipo: "TikTokShop", situacao: 1 },
              { id: 206351180, descricao: "Vonix Hair", tipo: "Shopee", situacao: 1 },
              { id: 300, descricao: "Vonix Hair", tipo: "MercadoLivre", situacao: 2 },
            ],
          });
        const pedido = (id: number, loja: number) => ({ id, numero: id, data: "2026-12-10", total: 10, loja: { id: loja } });
        return Response.json({ data: [pedido(1, 206351171), pedido(2, 206351171), pedido(3, 0)] });
      }),
    );
    // Módulos novos: a lista de lojas guardada por outro teste não vale aqui.
    vi.resetModules();
    const { lerLigacoes: ler } = await import("@/lib/painel-integracoes.server");
    const l = await ler();
    expect(l.bling).toEqual({ estado: "ok", texto: "3 pedido(s) em 7 dias: TikTok Shop 2, Sem loja 1." });
    expect(l.lojas).toEqual({
      "TikTok Shop": { estado: "ok", texto: "Pedidos pelo Bling: 2 em 7 dias." },
      Shopee: { estado: "ok", texto: "Ligada no Bling. Nenhum pedido nos últimos 7 dias." },
      YouShop: {
        estado: "nao",
        texto: "Não está ligada no Bling. Ligue a loja no Bling e os pedidos aparecem aqui.",
      },
      "Mercado Livre": {
        estado: "nao",
        texto: "Não está ligada no Bling. Ligue a loja no Bling e os pedidos aparecem aqui.",
      },
    });
  });

  it("Bling fora do ar: os marketplaces dizem que os pedidos chegam por ele", async () => {
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("loja_ligacoes"))
          return Response.json([{ dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 } }]);
        if (url.includes("/canais-venda")) return Response.json({ data: [] });
        return new Response("fora do ar", { status: 500 });
      }),
    );
    vi.resetModules();
    const { lerLigacoes: ler } = await import("@/lib/painel-integracoes.server");
    const l = await ler();
    expect(l.bling.estado).toBe("erro");
    expect(l.lojas.Shopee).toEqual({ estado: "nao", texto: "Os pedidos chegam pelo Bling, que não respondeu agora." });
  });

  it("saldo baixo vira alerta e falha de leitura não quebra", async () => {
    vi.stubEnv("MELHORENVIO_TOKEN", "x");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ balance: 5 }))),
    );
    expect((await lerLigacoes()).melhorEnvio.estado).toBe("erro");
    limparLigacoes();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("não", { status: 403 })),
    );
    expect((await lerLigacoes()).melhorEnvio.estado).toBe("parte");
  });
});
