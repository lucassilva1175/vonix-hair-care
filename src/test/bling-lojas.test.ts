import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Pedidos de 4 lojas diferentes e 1 sem loja, como o Bling devolve em /pedidos/vendas. */
const pedidos = [206351171, 206351180, 300, 999, 0].map((loja, i) => ({
  id: i + 1,
  numero: 100 + i,
  data: "2026-12-10",
  total: 50,
  loja: { id: loja },
}));

/** Banco com a chave do Bling ainda válida, a lista de lojas (canais de venda) pedida e os pedidos. */
function blingFalso(canais: () => Response) {
  const chamadas: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      chamadas.push(url);
      if (url.includes("loja_ligacoes"))
        return Response.json([{ dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 } }]);
      if (url.includes("/canais-venda")) return canais();
      if (url.includes("/pedidos/vendas")) return Response.json({ data: pedidos });
      return new Response("{}", { status: 404 });
    }),
  );
  return chamadas;
}

describe("Bling: o nome de cada loja no painel", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("BLING_REFRESH_TOKEN", "");
    vi.stubEnv("BLING_LOJA_ID", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("dá o nome pela lista de canais de venda e lê essa lista uma vez por hora", async () => {
    const chamadas = blingFalso(() =>
      Response.json({
        data: [
          { id: 206351171, descricao: "Vonix Hair", tipo: "Shopee" },
          { id: 206351180, descricao: "Vonix Hair", tipo: "TikTokShop" },
          { id: 300, descricao: "Balcão", tipo: "Api" },
        ],
      }),
    );
    const bling = await import("@/lib/bling.server");
    const lista = await bling.listOrders(7);
    expect(lista.map((p) => p.canal)).toEqual(["Shopee", "TikTok Shop", "Balcão", "Loja 999", "Sem loja"]);
    expect(bling.avisoCanaisBling()).toBe("");
    await bling.listOrders(7);
    expect(chamadas.filter((u) => u.includes("/canais-venda"))).toHaveLength(1);
    expect(chamadas.some((u) => u.includes("/lojas"))).toBe(false);
  });

  it("a loja do site (BLING_LOJA_ID) e as lojas com nome do site viram Site Vonix", async () => {
    vi.stubEnv("BLING_LOJA_ID", "999");
    blingFalso(() => Response.json({ data: [{ id: 300, descricao: "Checkout Appmax", tipo: "Api" }] }));
    const bling = await import("@/lib/bling.server");
    const lista = await bling.listOrders(7);
    expect(lista.map((p) => p.canal)).toEqual(["Loja 206351171", "Loja 206351180", "Site Vonix", "Site Vonix", "Sem loja"]);
  });

  it("sem a permissão dos canais de venda, segue com a loja pelo número e diz o motivo", async () => {
    blingFalso(() => new Response('{"error":{"type":"FORBIDDEN"}}', { status: 403 }));
    const bling = await import("@/lib/bling.server");
    const lista = await bling.listOrders(7);
    expect(lista.map((p) => p.canal)).toEqual(["Loja 206351171", "Loja 206351180", "Loja 300", "Loja 999", "Sem loja"]);
    expect(bling.avisoCanaisBling()).toBe(
      "O nome das lojas não aparece porque o app do Bling não tem a permissão Canais de venda.",
    );
  });

  it("se o Bling falhar por outro motivo, o aviso é outro e os pedidos aparecem", async () => {
    blingFalso(() => new Response("erro", { status: 500 }));
    const bling = await import("@/lib/bling.server");
    expect(await bling.listOrders(7)).toHaveLength(5);
    expect(bling.avisoCanaisBling()).toBe("Não consegui ler o nome das lojas no Bling agora.");
  });
});
