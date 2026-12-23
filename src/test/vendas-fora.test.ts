import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { produtoDoItem } from "@/lib/vendas-fora.server";

/** Códigos e nomes como chegam nos pedidos do Bling (lidos em 19/12/2026). */
const REAIS: [codigo: string, nome: string, slug: string | null][] = [
  // Shopee: o código é o endereço do produto no site.
  ["progressiva-fio-de-luz", "Progressiva Fio de Luz", "progressiva-fio-de-luz"],
  ["kit-matizador-shampoo-e-mascara", "Kit Matizador Ultra Blond - Shampoo e Máscara", "kit-matizador-shampoo-e-mascara"],
  ["queratina-em-gel", "Queratina em gel 500g — Reconstrutor de Massa Capilar", "queratina-em-gel"],
  ["", "Perfume Capilar Rubi — Fragrância Oriental de Inspiração Árabe", "perfume-capilar-vonix-rubi"],
  // YouShop: o nome é igual ao do site.
  ["CP0MDTOL90KU95RO", "Combo Progressiva Fio de Luz + Shampoo Anti-Resíduo", "combo-fio-de-luz-shampoo-anti-residuo"],
  // TikTok Shop: o código é um número dela, então vale o título.
  ["1737470395398981151", "Progressiva Fio de Luz", "progressiva-fio-de-luz"],
  ["1737472851591267871", "Reparador de Pontas 60ML - Proteção Brilho Extra", "reparador-de-pontas"],
  ["1737473036284954143", "Máscara Efeito Teia Tomba Cabelo 1kg - Hidratação Intensa", "mascara-efeito-teia-tomba-cabelo"],
  ["1737473113089934879", "Máscara Efeito Teia Desmaia Cabelo 1kg - Alta Densidade", "mascara-efeito-teia-desmaia-cabelo"],
  ["1737473149741860383", "Máscara Efeito Teia Côco Nutri 1kg - Máscara Nutritiva de Alta Densidade", "mascara-efeito-teia-coco-nutri"],
  ["1737473236497958431", "Máscara Nutri Repair 1kg - Reparação Nutritiva", "mascara-reparacao-nutri-repair"],
  ["1737473289613903391", "Máscara Efeito Teia Anabolizante 1kg - Fortalecedora de Alta Densidade", "mascara-efeito-teia-anabolizante"],
  ["", "Máscara de Hidratação Lanolina e Kanite 1kg - Nutrição Profunda", "mascara-hidratacao-lanolina-karite"],
  ["", "Máscara Desmaia Cabelo Vonix Hair 1kg - Anti Frizz e Anti Volume", "mascara-efeito-teia-desmaia-cabelo"],
  ["1737476002497725983", "Shampoo Fio de Luz Anti Resíduo 1L - Quelatador de Colágeno", "shampoo-fio-de-luz-anti-residuo"],
  ["1737476128533022239", "Shampoo Hidratante Desmaia Cabelo 1L - Limpeza Hidratante Redutora de Volume", "shampoo-hidratante-desmaia-cabelo"],
  ["1737476331303699999", "Shampoo Diamond Anti Resíduo 1L", "shampoo-diamond-anti-residuo"],
  ["1737707147514709535", "Shampoo Anabolizante Vonix Hair 1L - Nutrição e Fortalecimento", "shampoo-hidratante-anabolizante-capilar"],
  ["1737476721742153247", "Progressiva Vonix Special Matizadora 0% 1L - Alisante Realinhador", "progressiva-vonix-special-matizadora"],
  ["1737509990104532511", "Sérum de Argan 60ml — Finalizador de Brilho e Selagem", "serum-argan"],
  ["1737510701834995231", "SOS Reconstrutor 1L — Tratamento Intensivo de Recuperação", "sos-reconstrutor-capilar"],
  ["1737511539410568735", "Mousse Flash 500ml — Finalizador Leve com Proteção Térmica", "mousse-flash"],
  ["1737563166991484447", "Botox Vonix 1kg - Regeneração Capilar", "botox-vonix"],
  ["", "Botox Vonix Matizador - Keratina e D-Pantenol", "botox-vonix-matizador"],
  ["", "Botox Line – Reposição de Massa e Reconstrução", "botox-line"],
  ["", "Botox Line Matizador 1kg - Redução de Volume e Matização para Loiros", "botox-line-matizador"],
  ["1737687771859027487", "Defrizante - Alinhador com Proteção Térmica Variação:300ml", "defrizante"],
  ["1737706410306864671", "Queratina em Massa Vonix Hair 500g - Reconstrução Capilar", "queratina-em-massa"],
  ["", "Queratina Cistina 35ml — Ampola Reconstrutora Concentrada", "queratina-com-cistina-molecular"],
  ["1737510090612180511-1", "Perfumes Capilares 60ml — Fragrância Capilar Fragrância:Carolina Erreira", "perfume-capilar-vonix"],
  ["", "Kit Desmaia Cabelo — Shampoo e Máscara Redutores de Volume", "kit-desmaia"],
  ["", "Kit Coco Nutri Vonix Hair com Coconut Oil | Shampoo 300ml + Tratamento Capilar", "kit-coco-nutri"],
  ["", "Kit Banana e Mel Vonix Hair", "kit-banana-e-mel"],
  ["", "Kit Cronograma Capilar — Rotina Completa em 5 Passos", "kit-cronograma-capilar"],
  ["", "Kit Cauterização — Protocolo de Reconstrução em Etapas", "kit-cauterizacao"],
  ["", "Kit Café Verde Power — Rotina de Fortalecimento e Brilho", "kit-cafe-verde"],
  ["", "Kit Cachos Homecare — Definição e Nutrição da Curvatura", "kit-cachos"],
  // Títulos longos da Shopee, se um dia chegarem sem código.
  ["", "Botox Capilar Vonix Hair 1kg Máscara com Óleo de Argan Brilho e Maciez Uso Profissional", "botox-vonix"],
  ["", "Progressiva Fio de Luz Vonix Hair 1L Realinhamento Capilar Brilho e Menos Volume Uso Profissional", "progressiva-fio-de-luz"],
  // O que o site não vende, e o "A + B" que não é um combo do site, ficam de fora.
  ["1737510531388966431", "Plex Vonix 1L — Protetor de Fibra para Processos Químicos", null],
  ["1737475948470634015", "Shampoo Hidratante Dep Toc 1L", null],
  ["", "Progressiva Fio de Luz + Botox Vonix", null],
  ["", "Combo Fio de Luz Vonix 1L", null],
];

describe("o produto do site a partir do item de outra loja", () => {
  it.each(REAIS)("%s | %s", (codigo, nome, slug) => {
    expect(produtoDoItem(codigo, nome)).toBe(slug);
  });
});

/** Banco de mentira (tabela loja_ligacoes) e Bling de mentira, com a Shopee, a TikTok Shop e a YouShop. */
type Linha = Record<string, unknown>;
const TOKEN = { refresh: "r", access: "a", expiraEm: Date.now() + 86_400_000 };
const LOJAS_BLING = [
  { id: 1, descricao: "Vonix Hair", tipo: "TikTokShop", situacao: 1 },
  { id: 2, descricao: "Vonix Hair", tipo: "Shopee", situacao: 1 },
  { id: 3, descricao: "Integração YouShop", tipo: "Api", situacao: 1 },
];
type PedidoFalso = { id: number; loja: number; numeroLoja: string; total: number; situacao?: number; itens: [codigo: string, nome: string, quantidade: number][] };

function montar(pedidos: PedidoFalso[], inicio: Linha = {}) {
  const estado = { banco: { bling: TOKEN, ...inicio } as Linha, pedidos, chamadas: [] as string[], bancoLe: true, bancoGrava: true, blingFora: false };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      estado.chamadas.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("loja_ligacoes")) {
        if (init?.method === "POST") {
          if (!estado.bancoGrava) return new Response("", { status: 500 });
          const { nome, dados } = JSON.parse(String(init.body)) as { nome: string; dados: unknown };
          estado.banco[nome] = dados;
          return new Response(null, { status: 201 });
        }
        if (!estado.bancoLe) return new Response("", { status: 503 });
        const igual = /nome=eq\.([^&]+)/.exec(url)?.[1];
        const comeco = /nome=like\.([^&*]+)\*/.exec(url)?.[1];
        return Response.json(
          Object.entries(estado.banco)
            .filter(([nome]) => (igual ? nome === igual : nome.startsWith(comeco ?? "?")))
            .map(([nome, dados]) => ({ nome, dados })),
        );
      }
      if (url.includes("jornada_pedidos")) return Response.json([]);
      if (estado.blingFora) return new Response("fora", { status: 500 });
      if (url.includes("/canais-venda")) return Response.json({ data: LOJAS_BLING });
      const detalhe = /\/pedidos\/vendas\/(\d+)$/.exec(url)?.[1];
      if (detalhe) {
        const p = estado.pedidos.find((x) => x.id === Number(detalhe))!;
        return Response.json({ data: { contato: { nome: "Pessoa" }, itens: p.itens.map(([codigo, descricao, quantidade]) => ({ codigo, descricao, quantidade })) } });
      }
      const loja = Number(/idLoja=(\d+)/.exec(url)?.[1]);
      return Response.json({
        data: estado.pedidos
          .filter((p) => p.loja === loja)
          .map((p) => ({ id: p.id, numero: p.id, numeroLoja: p.numeroLoja, data: "2026-12-19", total: p.total, situacao: { id: p.situacao ?? 9 } })),
      });
    }),
  );
  return estado;
}
const FIO: PedidoFalso = { id: 66, loja: 2, numeroLoja: "261219B851XH1V", total: 189.9, itens: [["progressiva-fio-de-luz", "Progressiva Fio de Luz", 1]] };
const BLOND: PedidoFalso = { id: 43, loja: 2, numeroLoja: "2612078872XM1U", total: 91.1, itens: [["kit-matizador-shampoo-e-mascara", "Kit", 1]] };
const YOUSHOP: PedidoFalso = { id: 70, loja: 3, numeroLoja: "YOU1", total: 225.9, itens: [["CP0", "Combo Progressiva Fio de Luz + Shampoo Anti-Resíduo", 1]] };
const guardadas = (e: { banco: Linha }) => e.banco["vendas_fora"] as { tentouEm: number; lidoEm?: number; pedidos: Record<string, unknown> };
const detalhesLidos = (e: { chamadas: string[] }) => e.chamadas.filter((c) => /pedidos\/vendas\/\d+$/.test(c)).length;

const T0 = Date.parse("2026-12-19T21:00:00Z");
const MEIA_HORA = 30 * 60_000;

describe("vendas de fora do site entram sozinhas no número de vendidos", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: T0, shouldAdvanceTime: true, advanceTimeDelta: 400 });
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("BLING_REFRESH_TOKEN", "");
    vi.stubEnv("BLING_LOJA_ID", "");
    for (const m of ["error", "warn", "log"] as const) vi.spyOn(console, m).mockImplementation(() => {});
    vi.resetModules();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const carregar = async () => ({ ...(await import("@/lib/vendas-fora.server")), ...(await import("@/lib/vendidos.server")) });

  it("lê Shopee, TikTok Shop e YouShop; amostra, cancelado e teste ficam de fora", async () => {
    const e = montar([
      FIO,
      BLOND,
      YOUSHOP,
      { id: 71, loja: 1, numeroLoja: "T-amostra", total: 0, itens: [["1", "Botox Vonix 1kg", 1]] },
      { id: 72, loja: 2, numeroLoja: "S-cancelado", total: 80, situacao: 12, itens: [["botox-vonix", "Botox", 1]] },
      { id: 73, loja: 2, numeroLoja: "S-teste", total: 1.05, itens: [["botox-vonix", "Botox", 1]] },
      { id: 74, loja: 1, numeroLoja: "T-venda", total: 160, itens: [["1", "Botox Vonix 1kg - Regeneração Capilar", 2]] },
    ]);
    const m = await carregar();
    await m.atualizarVendasDeFora(T0);
    expect(guardadas(e)).toEqual({
      tentouEm: T0,
      lidoEm: T0,
      pedidos: {
        "261219B851XH1V": { loja: "Shopee", itens: { "progressiva-fio-de-luz": 1 } },
        "2612078872XM1U": { loja: "Shopee", itens: { "kit-matizador-shampoo-e-mascara": 1 } },
        "T-venda": { loja: "TikTok Shop", itens: { "botox-vonix": 2 } },
        YOU1: { loja: "YouShop", itens: { "combo-fio-de-luz-shampoo-anti-residuo": 1 } },
      },
    });
    // Só os pedidos que valem são abertos, e nada de cliente vai para o banco.
    expect(detalhesLidos(e)).toBe(4);
    expect(JSON.stringify(guardadas(e))).not.toContain("Pessoa");

    const total = await m.vendidosDesdeOAcerto();
    expect(total["progressiva-fio-de-luz"]).toBe(3); // Shopee + o combo da YouShop + o link de 22/12
    expect(total["shampoo-fio-de-luz-anti-residuo"]).toBe(1); // dentro do combo
    expect(total["combo-fio-de-luz-shampoo-anti-residuo"]).toBe(1);
    expect(total["botox-vonix"]).toBe(2);
    expect(total["kit-matizador-shampoo-e-mascara"]).toBe(1);
    expect(total["perfume-capilar-vonix"]).toBe(4); // links de pagamento conferidos à mão (18/12 e 20/12)
  });

  it("relê só a cada 30 minutos, abre só pedido novo e tira o que foi cancelado depois", async () => {
    const e = montar([FIO, BLOND]);
    const m = await carregar();
    await m.atualizarVendasDeFora(T0);
    expect(detalhesLidos(e)).toBe(2);
    const antes = e.chamadas.length;
    await m.atualizarVendasDeFora(T0 + 60_000);
    expect(e.chamadas.length).toBe(antes);
    await m.atualizarVendasDeFora(T0 + 10 * 60_000);
    expect(e.chamadas.slice(antes).some((c) => c.includes("bling.com.br"))).toBe(false);

    e.pedidos = [FIO, { ...BLOND, situacao: 12 }, YOUSHOP];
    await m.atualizarVendasDeFora(T0 + MEIA_HORA);
    expect(Object.keys(guardadas(e).pedidos).sort()).toEqual(["261219B851XH1V", "YOU1"]);
    expect(detalhesLidos(e)).toBe(3);
  });

  it("pedido cancelado e refeito com o mesmo número conta uma vez", async () => {
    const e = montar([{ ...FIO, id: 80, situacao: 12 }, FIO]);
    const m = await carregar();
    await m.atualizarVendasDeFora(T0);
    expect(Object.keys(guardadas(e).pedidos)).toEqual(["261219B851XH1V"]);
  });

  it("produto que não reconhece fica avisado no registro e é tentado de novo", async () => {
    const e = montar([{ ...FIO, itens: [["9", "Plex Vonix 1L", 1], ["botox-vonix", "Botox", 1]] }]);
    const m = await carregar();
    await m.atualizarVendasDeFora(T0);
    expect(guardadas(e).pedidos["261219B851XH1V"]).toEqual({ loja: "Shopee", itens: { "botox-vonix": 1 }, falta: true });
    expect(console.warn).toHaveBeenCalledWith("[vendidos] produto não reconhecido:", "Shopee", "Plex Vonix 1L");
    await m.atualizarVendasDeFora(T0 + MEIA_HORA);
    expect(detalhesLidos(e)).toBe(2);
  });

  it("se o banco não grava, não chega perto do Bling (a chave nova se perderia)", async () => {
    const e = montar([FIO]);
    e.bancoGrava = false;
    const m = await carregar();
    await m.atualizarVendasDeFora(T0);
    expect(e.chamadas.some((c) => c.includes("bling.com.br"))).toBe(false);
  });

  it("com o Bling fora do ar, guarda o que já tinha", async () => {
    const pedidos = { YOU1: { loja: "YouShop", itens: { "botox-vonix": 1 } } };
    const e = montar([FIO], { vendas_fora: { tentouEm: 1, lidoEm: 1, pedidos } });
    e.blingFora = true;
    const m = await carregar();
    await m.atualizarVendasDeFora(T0);
    expect(guardadas(e)).toEqual({ tentouEm: T0, lidoEm: 1, pedidos });
  });

  it("antes da primeira leitura, ou com o banco fora do ar, valem as vendas conferidas em 19/12 e 22/12, uma vez cada", async () => {
    const conferidas = {
      "botox-vonix": 1,
      "perfume-capilar-vonix-azul": 1,
      "combo-fio-de-luz-shampoo-anti-residuo": 1,
      "progressiva-fio-de-luz": 3,
      "shampoo-fio-de-luz-anti-residuo": 1,
      "kit-matizador-shampoo-e-mascara": 1,
      "perfume-capilar-vonix": 4,
    };
    const e = montar([]);
    e.bancoLe = false;
    const m = await carregar();
    // Sem as tabelas do painel, as do site também vêm da conferência.
    vi.mocked(fetch).mockImplementation(async () => new Response("", { status: 503 }));
    expect(await m.vendidosDesdeOAcerto()).toEqual(conferidas);
  });

  it("a leitura do Bling não soma de novo o que já estava conferido", async () => {
    montar([FIO, BLOND]);
    const m = await carregar();
    const antes = m.contarVendas(await m.vendasDeFora());
    await m.atualizarVendasDeFora(T0);
    expect(m.contarVendas(await m.vendasDeFora())).toEqual(antes);
  });
});

describe("link de pagamento da Appmax", () => {
  const aviso = { id: 140000001, payment_link_id: 5, total: 109.8, paid_at: "2026-12-21 10:00:00", products: [{ name: "Perfume Capilar 60ml", quantity: 2 }] };
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("guarda a venda avisada, sem dado de cliente, e ela soma no número", async () => {
    const e = montar([]);
    const m = await import("@/lib/vendas-fora.server");
    await m.guardarVendaDoLink(140000001, { ...aviso, customer: { name: "Pessoa" } }, false);
    expect(e.banco["venda_link_140000001"]).toEqual({ data: "2026-12-21", total: 109.8, itens: { "perfume-capilar-vonix": 2 } });
    expect((await m.vendasDeFora()).filter((v) => v.pedido === "140000001")).toEqual([
      { pedido: "140000001", data: "2026-12-21", total: 109.8, itens: { "perfume-capilar-vonix": 2 } },
    ]);
    expect((await m.lerVendasDoLink()).map((v) => v.pedido)).toEqual(["137404245", "140000001", "137178190", "136993596"]);
  });

  it("cancelada, de teste ou de antes de 04/12 não conta; a já conferida não conta duas vezes", async () => {
    montar([]);
    const m = await import("@/lib/vendas-fora.server");
    await m.guardarVendaDoLink(140000001, aviso, true);
    await m.guardarVendaDoLink(140000002, { ...aviso, total: 1.05 }, false);
    await m.guardarVendaDoLink(130000003, { ...aviso, paid_at: "2026-12-03 23:00:00" }, false);
    await m.guardarVendaDoLink(136993596, aviso, false);
    const destes = (v: { pedido: string }) => ["140000001", "140000002", "130000003", "136993596"].includes(v.pedido);
    expect((await m.vendasDeFora()).filter(destes).map((v) => [v.pedido, v.itens])).toEqual([["136993596", { "perfume-capilar-vonix": 2 }]]);
    await m.guardarVendaDoLink(136993596, { id: 136993596 }, true);
    expect((await m.vendasDeFora()).some((v) => v.pedido === "136993596")).toBe(false);
  });

  it("link de 2 frascos que diz quantidade 1 conta 2, só se o valor fecha no centavo com o preço do site", async () => {
    const m = await import("@/lib/vendas-fora.server");
    const { products } = await import("@/lib/store");
    const preco = (slug: string) => products.find((p) => p.slug === slug)!.variants[0]!.price;
    const perfume = preco("perfume-capilar-vonix-rubi");
    const fio = preco("progressiva-fio-de-luz");
    const pix = (v: number) => Math.round(v * 95) / 100;
    expect(m.frascosDoLink("perfume-capilar-vonix", 1, 2 * perfume)).toBe(2);
    expect(m.frascosDoLink("perfume-capilar-vonix", 1, pix(2 * perfume))).toBe(2);
    expect(m.frascosDoLink("perfume-capilar-vonix-azul", 1, 3 * perfume)).toBe(3);
    expect(m.frascosDoLink("progressiva-fio-de-luz", 1, fio)).toBe(1);
    expect(m.frascosDoLink("progressiva-fio-de-luz", 1, pix(fio))).toBe(1);
    expect(m.frascosDoLink("perfume-capilar-vonix", 1, 2 * perfume - 10)).toBe(1);
    expect(m.frascosDoLink("perfume-capilar-vonix", 2, 2 * perfume)).toBe(2);
    expect(m.frascosDoLink(null, 1, 2 * perfume)).toBe(1);
    expect(m.frascosDoLink("perfume-capilar-vonix", 1, Number.NaN)).toBe(1);
    const e = montar([]);
    const aviso = { id: 140000003, payment_link_id: 5, total: 2 * perfume + 15, paid_at: "2026-12-23 10:00:00", products: [{ name: "Perfume Capilar", quantity: 1, price: 2 * perfume }] };
    await m.guardarVendaDoLink(140000003, aviso, false);
    expect(e.banco["venda_link_140000003"]).toMatchObject({ itens: { "perfume-capilar-vonix": 2 } });
  });
});
