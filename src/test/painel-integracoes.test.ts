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
