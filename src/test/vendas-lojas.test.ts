import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 12/12/2026 ao meio-dia em Brasília. */
const AGORA = Date.parse("2026-12-12T15:00:00Z");
const TIKTOK_SHOP = "idLoja=206351171";
const SHOPEE = "idLoja=206351180";

/** As duas lojas da Vonix no Bling, como /canais-venda devolve. */
const lojasVonix = () =>
  Response.json({
    data: [
      { id: 206351171, descricao: "Vonix Hair", tipo: "TikTokShop", situacao: 1 },
      { id: 206351180, descricao: "Vonix Hair", tipo: "Shopee", situacao: 1 },
    ],
  });

/** Pedidos da Shopee: atendido, em aberto, cancelado e um numa situação criada pelo dono. */
const PEDIDOS_SHOPEE = [
  { id: 1, numero: 501, numeroLoja: "2412AAA", data: "2026-12-10", total: 100, situacao: { id: 9, valor: 1 } },
  { id: 2, numero: 502, numeroLoja: "2412BBB", data: "2026-12-12", total: 50.5, situacao: { id: 6, valor: 0 } },
  { id: 3, numero: 503, numeroLoja: "2412CCC", data: "2026-12-11", total: 80, situacao: { id: 12, valor: 2 } },
  { id: 4, numero: 504, numeroLoja: "2412DDD", data: "2026-12-12", total: 30, situacao: { id: 462581, valor: 0 } },
];
/**
 * Pedidos da TikTok Shop: atendido, em andamento, cancelado e duas amostras grátis (R$ 0,00), uma delas cancelada.
 * No Bling, a amostra chega sem valor e com a observação interna "Pedido de amostra".
 */
const PEDIDOS_TIKTOK = [
  { id: 11, numero: 601, numeroLoja: "579000000000000001", data: "2026-12-12", total: 120, situacao: { id: 9, valor: 1 } },
  { id: 12, numero: 602, numeroLoja: "579000000000000002", data: "2026-12-11", total: 89.9, situacao: { id: 15, valor: 3 } },
  { id: 13, numero: 603, numeroLoja: "579000000000000003", data: "2026-12-11", total: 70, situacao: { id: 12, valor: 2 } },
  { id: 14, numero: 604, numeroLoja: "579000000000000004", data: "2026-12-11", total: 0, situacao: { id: 9, valor: 1 } },
  { id: 15, numero: 605, numeroLoja: "579000000000000005", data: "2026-12-10", total: 0, situacao: { id: 12, valor: 2 } },
];
const porLoja = (url: string) =>
  Response.json({ data: url.includes(SHOPEE) ? PEDIDOS_SHOPEE : url.includes(TIKTOK_SHOP) ? PEDIDOS_TIKTOK : [] });

/** Banco com a chave do Bling ainda válida, a lista de lojas e os pedidos de cada loja. */
function blingFalso({
  lojas = lojasVonix,
  pedidos = porLoja,
}: { lojas?: () => Response; pedidos?: (url: string) => Response } = {}) {
  const chamadas: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      chamadas.push(url);
      if (url.includes("loja_ligacoes"))
        return Response.json([{ dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 } }]);
      if (url.includes("/canais-venda")) return lojas();
      if (url.includes("/pedidos/vendas")) return pedidos(url);
      return new Response("{}", { status: 404 });
    }),
  );
  return chamadas;
}
const leiturasDePedidos = (chamadas: string[], loja = "") =>
  chamadas.filter((u) => u.includes("/pedidos/vendas") && u.includes(loja));

describe("TikTok Shop e Shopee no Dashboard e em Vendas, pelo Bling", () => {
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
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    const l = await lerVendasLoja("Shopee", 7, AGORA);
    expect(l.aviso).toBe("");
    expect(l.resumo).toMatchObject({ todos: 4, vendas: 3, faturamento: 180.5, canceladas: 1, amostras: 0 });
    expect(l.resumo?.ticket).toBeCloseTo(60.17, 2);
    expect(l.resumo?.pedidos.map((p) => [p.numero, p.numeroLoja, p.situacao, p.cancelado, p.amostra])).toEqual([
      [504, "2412DDD", "Outra situação", false, false],
      [502, "2412BBB", "Em aberto", false, false],
      [503, "2412CCC", "Cancelado", true, false],
      [501, "2412AAA", "Atendido", false, false],
    ]);
    const [url] = leiturasDePedidos(chamadas);
    expect(url).toContain(SHOPEE);
    expect(url).toContain("dataInicial=2026-12-06&dataFinal=2026-12-12");
    expect(leiturasDePedidos(chamadas, TIKTOK_SHOP)).toHaveLength(0);
  });

  it("o painel lê a TikTok Shop e a Shopee, cada uma pela sua loja no Bling", async () => {
    const chamadas = blingFalso();
    const { lerVendasLojas } = await import("@/lib/vendas-lojas.server");
    const lojas = await lerVendasLojas(7, AGORA);
    expect(Object.keys(lojas)).toEqual(["TikTok Shop", "Shopee", "YouShop", "Link de pagamento"]);
    expect(lojas["TikTok Shop"].aviso).toBe("");
    // A amostra grátis não é venda nem venda cancelada; a amostra cancelada não entra em conta nenhuma.
    expect(lojas["TikTok Shop"].resumo).toMatchObject({ todos: 5, vendas: 2, canceladas: 1, amostras: 1 });
    expect(lojas["TikTok Shop"].resumo?.faturamento).toBeCloseTo(209.9, 2);
    expect(lojas["TikTok Shop"].resumo?.ticket).toBeCloseTo(104.95, 2);
    expect(lojas["TikTok Shop"].resumo?.pedidos.map((p) => [p.numero, p.situacao, p.amostra])).toEqual([
      [601, "Atendido", false],
      [604, "Atendido", true],
      [603, "Cancelado", false],
      [602, "Em andamento", false],
      [605, "Cancelado", true],
    ]);
    expect(lojas.Shopee.resumo).toMatchObject({ vendas: 3, faturamento: 180.5 });
    expect(leiturasDePedidos(chamadas, TIKTOK_SHOP)).toHaveLength(1);
    expect(leiturasDePedidos(chamadas, SHOPEE)).toHaveLength(1);
    expect(chamadas.filter((u) => u.includes("/canais-venda"))).toHaveLength(1);
  });

  it("a YouShop vem pela loja dela no Bling e o link de pagamento, pelas vendas avisadas pela Appmax", async () => {
    const chamadas = blingFalso({
      lojas: () => Response.json({ data: [{ id: 206381257, descricao: "Integração YouShop", tipo: "Api", situacao: 1 }] }),
      pedidos: () =>
        Response.json({ data: [{ id: 42, numero: 42, numeroLoja: "VJZX", data: "2026-12-03", total: 225.9, situacao: { id: 6, valor: 0 } }] }),
    });
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    const agora = Date.parse("2026-12-19T21:00:00Z");
    expect((await lerVendasLoja("YouShop", 30, agora)).resumo).toMatchObject({ vendas: 1, faturamento: 225.9 });
    expect(leiturasDePedidos(chamadas, "idLoja=206381257")).toHaveLength(1);

    const link = await lerVendasLoja("Link de pagamento", 7, agora);
    expect(link.aviso).toBe("");
    expect(link.resumo).toMatchObject({ vendas: 1, faturamento: 109.8, canceladas: 0, amostras: 0 });
    expect(link.resumo?.pedidos).toEqual([
      { id: 136993596, numero: 0, numeroLoja: "136993596", data: "2026-12-18", total: 109.8, situacao: "Pago", cancelado: false, amostra: false },
    ]);
    expect((await lerVendasLoja("Link de pagamento", 1, agora)).resumo?.vendas).toBe(0);
  });

  it("com muitos pedidos, lê todas as páginas para as contas e manda só os 50 mais recentes para a tela", async () => {
    const muitos = Array.from({ length: 120 }, (_, i) => ({
      id: 1000 + i,
      numero: 1000 + i,
      numeroLoja: `T${i}`,
      data: "2026-12-10",
      total: 10,
      situacao: { id: 9, valor: 1 },
    }));
    const chamadas = blingFalso({
      pedidos: (url) =>
        Response.json({
          data: url.includes(TIKTOK_SHOP) ? (url.includes("pagina=1&") ? muitos.slice(0, 100) : muitos.slice(100)) : [],
        }),
    });
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    const r = (await lerVendasLoja("TikTok Shop", 30, AGORA)).resumo;
    expect(r).toMatchObject({ todos: 120, vendas: 120, faturamento: 1200, canceladas: 0, amostras: 0 });
    expect(r?.pedidos).toHaveLength(50);
    expect(r?.pedidos[0]?.numero).toBe(1119);
    expect(leiturasDePedidos(chamadas, TIKTOK_SHOP)).toHaveLength(2);
  });

  it("Hoje lê só o dia de hoje, e a leitura fica guardada por 2 minutos", async () => {
    const chamadas = blingFalso();
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    await lerVendasLoja("Shopee", 1, AGORA);
    await lerVendasLoja("Shopee", 1, AGORA + 60_000);
    expect(leiturasDePedidos(chamadas)).toHaveLength(1);
    expect(leiturasDePedidos(chamadas)[0]).toContain("dataInicial=2026-12-12&dataFinal=2026-12-12");
    await lerVendasLoja("Shopee", 1, AGORA + 3 * 60_000);
    expect(leiturasDePedidos(chamadas)).toHaveLength(2);
  });

  it("Integrações e as lojas ao mesmo tempo leem a lista de lojas uma vez só", async () => {
    const chamadas = blingFalso();
    const bling = await import("@/lib/bling.server");
    const { lerVendasLojas } = await import("@/lib/vendas-lojas.server");
    await Promise.all([bling.listOrders(7), lerVendasLojas(7, AGORA)]);
    expect(chamadas.filter((u) => u.includes("/canais-venda"))).toHaveLength(1);
  });

  it("sem a Shopee no Bling, diz para ligar a loja e não procura pedido dela", async () => {
    const chamadas = blingFalso({
      lojas: () => Response.json({ data: [{ id: 206351171, descricao: "Vonix Hair", tipo: "TikTokShop", situacao: 1 }] }),
    });
    const { lerVendasLojas } = await import("@/lib/vendas-lojas.server");
    const lojas = await lerVendasLojas(7, AGORA);
    expect(lojas.Shopee).toEqual({
      resumo: null,
      aviso: "A Shopee não está ligada no Bling. Ligue a loja no Bling e as vendas aparecem aqui.",
    });
    expect(lojas["TikTok Shop"].resumo?.vendas).toBe(2);
    expect(leiturasDePedidos(chamadas, SHOPEE)).toHaveLength(0);
  });

  it("sem a permissão de ler as lojas, pede para conectar o Bling de novo", async () => {
    blingFalso({ lojas: () => new Response('{"error":{"type":"FORBIDDEN"}}', { status: 403 }) });
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    expect((await lerVendasLoja("TikTok Shop", 7, AGORA)).aviso).toBe(
      "O Bling não deixou ler as lojas. Clique em Conectar Bling na tela Integrações.",
    );
  });

  it("com o Bling fora do ar, avisa com o nome da loja e tenta de novo na próxima leitura", async () => {
    const chamadas = blingFalso({ pedidos: () => new Response("erro", { status: 500 }) });
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    expect(await lerVendasLoja("TikTok Shop", 7, AGORA)).toEqual({
      resumo: null,
      aviso: "Não consegui ler os pedidos da TikTok Shop no Bling agora.",
    });
    await lerVendasLoja("TikTok Shop", 7, AGORA + 30_000);
    expect(leiturasDePedidos(chamadas)).toHaveLength(2);
  });

  it("com o Bling desligado, pede para conectar", async () => {
    vi.stubEnv("BLING_CLIENT_ID", "");
    const chamadas = blingFalso();
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    expect(await lerVendasLoja("Shopee", 7, AGORA)).toEqual({
      resumo: null,
      aviso: "Conecte o Bling na tela Integrações para ver as vendas da Shopee.",
    });
    expect(chamadas).toHaveLength(0);
  });

  it("quando o Bling pede para ir mais devagar (429), espera e tenta de novo uma vez", async () => {
    let vezes = 0;
    const chamadas = blingFalso({
      pedidos: (url) => (++vezes === 1 ? new Response("{}", { status: 429 }) : porLoja(url)),
    });
    const { lerVendasLoja } = await import("@/lib/vendas-lojas.server");
    const l = await lerVendasLoja("Shopee", 7, AGORA);
    expect(l.resumo?.vendas).toBe(3);
    expect(leiturasDePedidos(chamadas)).toHaveLength(2);
  });
});
