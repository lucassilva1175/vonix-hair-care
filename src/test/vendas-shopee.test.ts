import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 12/12/2026 ao meio-dia em Brasília. */
const AGORA = Date.parse("2026-12-12T15:00:00Z");

/** As duas lojas da Vonix no Bling, como /canais-venda devolve. */
const lojasVonix = () =>
  Response.json({
    data: [
      { id: 206351171, descricao: "Vonix Hair", tipo: "TikTokShop", situacao: 1 },
      { id: 206351180, descricao: "Vonix Hair", tipo: "Shopee", situacao: 1 },
    ],
  });

/** Pedidos da Shopee: atendido, em aberto, cancelado e um numa situação criada pelo dono. */
const PEDIDOS = [
  { id: 1, numero: 501, numeroLoja: "2412AAA", data: "2026-12-10", total: 100, situacao: { id: 9, valor: 1 } },
  { id: 2, numero: 502, numeroLoja: "2412BBB", data: "2026-12-12", total: 50.5, situacao: { id: 6, valor: 0 } },
  { id: 3, numero: 503, numeroLoja: "2412CCC", data: "2026-12-11", total: 80, situacao: { id: 12, valor: 2 } },
  { id: 4, numero: 504, numeroLoja: "2412DDD", data: "2026-12-12", total: 30, situacao: { id: 462581, valor: 0 } },
];

/** Banco com a chave do Bling ainda válida, a lista de lojas e os pedidos. */
function blingFalso({
  lojas = lojasVonix,
  pedidos = () => Response.json({ data: PEDIDOS }),
}: { lojas?: () => Response; pedidos?: () => Response } = {}) {
  const chamadas: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      chamadas.push(url);
      if (url.includes("loja_ligacoes"))
        return Response.json([{ dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 } }]);
      if (url.includes("/canais-venda")) return lojas();
      if (url.includes("/pedidos/vendas")) return pedidos();
      return new Response("{}", { status: 404 });
    }),
  );
  return chamadas;
}
const leiturasDePedidos = (chamadas: string[]) => chamadas.filter((u) => u.includes("/pedidos/vendas"));

describe("Shopee no Dashboard e em Vendas, pelo Bling", () => {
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

  it("lê só a loja da Shopee no período e não soma o pedido cancelado", async () => {
    const chamadas = blingFalso();
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    const l = await lerVendasShopee(7, AGORA);
    expect(l.aviso).toBe("");
    expect(l.shopee).toMatchObject({ vendas: 3, faturamento: 180.5, canceladas: 1 });
    expect(l.shopee?.ticket).toBeCloseTo(60.17, 2);
    expect(l.shopee?.pedidos.map((p) => [p.numero, p.numeroLoja, p.situacao, p.cancelado])).toEqual([
      [504, "2412DDD", "Outra situação", false],
      [502, "2412BBB", "Em aberto", false],
      [503, "2412CCC", "Cancelado", true],
      [501, "2412AAA", "Atendido", false],
    ]);
    const [url] = leiturasDePedidos(chamadas);
    expect(url).toContain("idLoja=206351180");
    expect(url).toContain("dataInicial=2026-12-06&dataFinal=2026-12-12");
    expect(url).not.toContain("206351171");
  });

  it("Hoje lê só o dia de hoje, e a leitura fica guardada por 2 minutos", async () => {
    const chamadas = blingFalso();
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    await lerVendasShopee(1, AGORA);
    await lerVendasShopee(1, AGORA + 60_000);
    expect(leiturasDePedidos(chamadas)).toHaveLength(1);
    expect(leiturasDePedidos(chamadas)[0]).toContain("dataInicial=2026-12-12&dataFinal=2026-12-12");
    await lerVendasShopee(1, AGORA + 3 * 60_000);
    expect(leiturasDePedidos(chamadas)).toHaveLength(2);
  });

  it("Integrações e Shopee ao mesmo tempo leem a lista de lojas uma vez só", async () => {
    const chamadas = blingFalso();
    const bling = await import("@/lib/bling.server");
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    await Promise.all([bling.listOrders(7), lerVendasShopee(7, AGORA)]);
    expect(chamadas.filter((u) => u.includes("/canais-venda"))).toHaveLength(1);
  });

  it("sem a Shopee no Bling, diz para ligar a loja e não procura pedido", async () => {
    const chamadas = blingFalso({
      lojas: () => Response.json({ data: [{ id: 206351171, descricao: "Vonix Hair", tipo: "TikTokShop", situacao: 1 }] }),
    });
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    expect(await lerVendasShopee(7, AGORA)).toEqual({
      shopee: null,
      aviso: "A Shopee não está ligada no Bling. Ligue a loja no Bling e as vendas aparecem aqui.",
    });
    expect(leiturasDePedidos(chamadas)).toHaveLength(0);
  });

  it("sem a permissão de ler as lojas, pede para conectar o Bling de novo", async () => {
    blingFalso({ lojas: () => new Response('{"error":{"type":"FORBIDDEN"}}', { status: 403 }) });
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    expect((await lerVendasShopee(7, AGORA)).aviso).toBe(
      "O Bling não deixou ler as lojas. Clique em Conectar Bling na tela Integrações.",
    );
  });

  it("com o Bling fora do ar, avisa e tenta de novo na próxima leitura", async () => {
    const chamadas = blingFalso({ pedidos: () => new Response("erro", { status: 500 }) });
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    expect(await lerVendasShopee(7, AGORA)).toEqual({
      shopee: null,
      aviso: "Não consegui ler os pedidos da Shopee no Bling agora.",
    });
    await lerVendasShopee(7, AGORA + 30_000);
    expect(leiturasDePedidos(chamadas)).toHaveLength(2);
  });

  it("com o Bling desligado, pede para conectar", async () => {
    vi.stubEnv("BLING_CLIENT_ID", "");
    const chamadas = blingFalso();
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    expect(await lerVendasShopee(7, AGORA)).toEqual({
      shopee: null,
      aviso: "Conecte o Bling na tela Integrações para ver as vendas da Shopee.",
    });
    expect(chamadas).toHaveLength(0);
  });

  it("quando o Bling pede para ir mais devagar (429), espera e tenta de novo uma vez", async () => {
    let vezes = 0;
    const chamadas = blingFalso({
      pedidos: () => (++vezes === 1 ? new Response("{}", { status: 429 }) : Response.json({ data: PEDIDOS })),
    });
    const { lerVendasShopee } = await import("@/lib/vendas-shopee.server");
    const l = await lerVendasShopee(7, AGORA);
    expect(l.shopee?.vendas).toBe(3);
    expect(leiturasDePedidos(chamadas)).toHaveLength(2);
  });
});
