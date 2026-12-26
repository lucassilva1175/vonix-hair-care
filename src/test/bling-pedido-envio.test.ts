import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Aviso "Pedido pago" da Appmax com uma cliente inventada (nenhum dado de cliente de verdade). */
const aviso = (produtos: Record<string, unknown>[], extra: Record<string, unknown> = {}) => ({
  id: 900000002,
  total: 340,
  freight_value: 15,
  freight_type: "PAC",
  customer: {
    fullname: "Maria Teste",
    email: "maria@exemplo.com",
    telephone: "31999999999",
    document_number: "111.444.777-35",
    postcode: "30130-000",
    address_street: "Rua Exemplo",
    address_street_number: "100",
    address_street_complement: "",
    address_street_district: "Centro",
    address_city: "Belo Horizonte",
    address_state: "MG",
  },
  bundles: [{ products: produtos }],
  ...extra,
});
const FIO_KIT2 = {
  sku: "progressiva-fio-de-luz-kit2",
  name: "2x Progressiva Fio de Luz (1L)",
  price: "189.90",
  quantity: 1,
};
const COMBO = {
  sku: "combo-fio-de-luz-shampoo-anti-residuo",
  name: "1x Combo Progressiva Fio de Luz + Shampoo Anti-Resíduo (Kit)",
  price: "150.00",
  quantity: 1,
};
const VEZ = "envio-bling-900000002";

type Dados = { estado?: unknown; resultado?: unknown; [campo: string]: unknown };
type Linha = { dados: Dados; atualizado_em: string };
/** O que foi mandado ao banco ou ao Bling (os campos que os testes conferem). */
type Corpo = {
  nome?: unknown;
  dados?: unknown;
  atualizado_em?: unknown;
  numeroLoja?: unknown;
  contato?: unknown;
  itens?: unknown;
  desconto?: unknown;
  [campo: string]: unknown;
};
type Chamada = { metodo: string; url: URL; corpo: Corpo | undefined };
type Opcoes = {
  linhas?: Record<string, Linha>;
  contatos?: () => Response;
  produtos?: { id: number; codigo: string; nome: string; formato?: string }[];
  pedidoExiste?: boolean;
  criarPedido?: () => Response;
};

/** A tabela loja_ligacoes do banco, como o Supabase responde (insere sem repetir, troca só a linha que casa). */
function tabela(
  url: URL,
  metodo: string,
  corpo: Corpo | undefined,
  prefer: string,
  linhas: Record<string, Linha>,
) {
  const q = url.searchParams;
  const nome = (q.get("nome") ?? "").replace(/^eq\./, "") || String(corpo?.nome ?? "");
  const linha = linhas[nome];
  if (metodo === "GET") return Response.json(linha ? [{ dados: linha.dados }] : []);
  if (metodo === "POST") {
    if (prefer.includes("ignore-duplicates")) {
      if (linha) return Response.json([]);
      linhas[nome] = {
        dados: corpo?.dados as Linha["dados"],
        atualizado_em: String(corpo?.atualizado_em),
      };
      return Response.json([corpo], { status: 201 });
    }
    linhas[nome] = {
      dados: corpo?.dados as Linha["dados"],
      atualizado_em: String(corpo?.atualizado_em ?? new Date().toISOString()),
    };
    return new Response(null, { status: 201 });
  }
  const estado = q.get("dados->>estado")?.replace(/^eq\./, "");
  const antes = q.get("atualizado_em")?.replace(/^lt\./, "");
  if (
    !linha ||
    (estado && linha.dados.estado !== estado) ||
    (antes && !(linha.atualizado_em < antes))
  )
    return Response.json([]);
  Object.assign(linha, corpo);
  return prefer.includes("return=representation")
    ? Response.json([{ nome, ...linha }])
    : new Response(null, { status: 204 });
}

/** Banco e Bling de mentira. Guarda cada chamada para o teste conferir o que foi mandado. */
function lojaFalsa(op: Opcoes = {}) {
  const linhas: Record<string, Linha> = {
    bling: {
      dados: { refresh: "r", access: "a", expiraEm: Date.now() + 3_600_000 },
      atualizado_em: new Date().toISOString(),
    },
    ...op.linhas,
  };
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: string, init: RequestInit = {}) => {
      const metodo = init.method ?? "GET";
      const corpo = typeof init.body === "string" ? (JSON.parse(init.body) as Corpo) : undefined;
      const url = new URL(entrada);
      chamadas.push({ metodo, url, corpo });
      const prefer = String((init.headers as Record<string, string> | undefined)?.["prefer"] ?? "");
      if (url.hostname === "banco.test") return tabela(url, metodo, corpo, prefer, linhas);
      if (url.hostname === "www.bling.com.br")
        return Response.json({ access_token: "a", refresh_token: "r2", expires_in: 3600 });
      const caminho = url.pathname.replace("/Api/v3", "");
      if (metodo === "GET" && caminho === "/pedidos/vendas")
        return Response.json({ data: op.pedidoExiste ? [{ id: 1 }] : [] });
      if (metodo === "GET" && caminho === "/contatos")
        return op.contatos ? op.contatos() : Response.json({ data: [] });
      if (metodo === "POST" && caminho === "/contatos")
        return Response.json({ data: { id: 88 } }, { status: 201 });
      if (metodo === "GET" && caminho === "/produtos") {
        const pedidos = url.searchParams.getAll("codigos[]");
        return Response.json({
          data: (op.produtos ?? []).filter((p) => pedidos.includes(p.codigo)),
        });
      }
      if (metodo === "POST" && caminho === "/pedidos/vendas")
        return op.criarPedido
          ? op.criarPedido()
          : Response.json({ data: { id: 9001 } }, { status: 201 });
      if (metodo === "POST" && caminho === "/pedidos/vendas/9001/gerar-nfe")
        return Response.json({ data: { id: 7 } });
      if (metodo === "POST" && caminho === "/nfe/7/enviar") return Response.json({ data: {} });
      return new Response("{}", { status: 404 });
    }),
  );
  const noBling = (metodo: string, caminho: string) =>
    chamadas.filter(
      (c) =>
        c.url.hostname === "api.bling.com.br" &&
        c.metodo === metodo &&
        c.url.pathname === `/Api/v3${caminho}`,
    );
  return { chamadas, linhas, noBling };
}

describe("Bling: pedido pago do site entra sozinho", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("BLING_REFRESH_TOKEN", "");
    vi.stubEnv("BLING_LOJA_ID", "");
    // Os testes do envio ligam a nota para conferir o caminho inteiro; os casos com ela desligada estão no fim.
    vi.stubEnv("BLING_NFE_AUTO", "1");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("acha a cliente pelo CPF, liga o item ao produto e manda as unidades de verdade", async () => {
    const loja = lojaFalsa({
      contatos: () => Response.json({ data: [{ id: 77 }] }),
      produtos: [
        { id: 501, codigo: "progressiva-fio-de-luz", nome: "Progressiva Fio de Luz", formato: "S" },
      ],
    });
    const bling = await import("@/lib/bling.server");
    const r = await bling.sendPaidOrderFromWebhook(aviso([FIO_KIT2, COMBO]));
    expect(r).toBe("enviado; nota enviada para autorização; 1 item sem produto ligado no Bling");
    expect(loja.noBling("GET", "/contatos")[0]?.url.searchParams.get("numeroDocumento")).toBe(
      "11144477735",
    );
    expect(loja.noBling("POST", "/contatos")).toHaveLength(0);
    expect(loja.noBling("GET", "/produtos")[0]?.url.searchParams.getAll("codigos[]")).toEqual([
      "progressiva-fio-de-luz",
      "1737470395398981151",
      "combo-fio-de-luz-shampoo-anti-residuo",
    ]);
    const pedido = loja.noBling("POST", "/pedidos/vendas")[0]?.corpo;
    expect(pedido?.numeroLoja).toBe("900000002");
    expect(pedido?.contato).toEqual({ id: 77 });
    expect(pedido?.itens).toEqual([
      {
        produto: { id: 501 },
        codigo: "progressiva-fio-de-luz",
        descricao: "Progressiva Fio de Luz",
        quantidade: 2,
        valor: 94.95,
      },
      {
        descricao: "Combo Progressiva Fio de Luz + Shampoo Anti-Resíduo (Kit)",
        unidade: "UN",
        quantidade: 1,
        valor: 150,
      },
    ]);
    // 189,90 + 150 + 15 de frete - 340 pagos = 14,90 de desconto (o Pix).
    expect(pedido?.desconto).toEqual({ valor: 14.9, unidade: "REAL" });
    expect(loja.linhas[VEZ]?.dados).toEqual({ estado: "enviado", resultado: r });
  });

  it("cadastra a cliente quando o CPF ainda não está no Bling", async () => {
    const loja = lojaFalsa();
    const bling = await import("@/lib/bling.server");
    await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }));
    expect(loja.noBling("POST", "/contatos")[0]?.corpo).toEqual({
      nome: "Maria Teste",
      situacao: "A",
      tipo: "F",
      numeroDocumento: "11144477735",
      email: "maria@exemplo.com",
      celular: "31999999999",
      indicadorIe: 9,
      endereco: {
        geral: {
          endereco: "Rua Exemplo",
          numero: "100",
          complemento: "",
          bairro: "Centro",
          cep: "30130-000",
          municipio: "Belo Horizonte",
          uf: "MG",
        },
      },
    });
    expect(loja.noBling("POST", "/pedidos/vendas")[0]?.corpo?.contato).toEqual({ id: 88 });
  });

  it("usa o código da TikTok quando falta o do site, e o tamanho certo quando o produto tem mais de um", async () => {
    const loja = lojaFalsa({
      contatos: () => Response.json({ data: [{ id: 77 }] }),
      produtos: [
        {
          id: 601,
          codigo: "1737563166991484447",
          nome: "Botox Vonix 1kg - Regeneração Capilar",
          formato: "S",
        },
        { id: 602, codigo: "1737687771859027487", nome: "Defrizante 300ml", formato: "S" },
        { id: 603, codigo: "defrizante", nome: "Defrizante", formato: "S" },
      ],
    });
    const bling = await import("@/lib/bling.server");
    await bling.sendPaidOrderFromWebhook(
      aviso(
        [
          { sku: "botox-vonix-kit3", name: "3x Botox Vonix (1Kg)", price: "100.00", quantity: 1 },
          { sku: "defrizante", name: "1x Defrizante (300ml)", price: "40.00", quantity: 1 },
        ],
        { total: 155 },
      ),
    );
    expect(loja.noBling("GET", "/produtos")[0]?.url.searchParams.getAll("codigos[]")).not.toContain(
      "defrizante",
    );
    const pedido = loja.noBling("POST", "/pedidos/vendas")[0]?.corpo;
    expect(pedido?.itens).toEqual([
      {
        produto: { id: 601 },
        codigo: "1737563166991484447",
        descricao: "Botox Vonix 1kg - Regeneração Capilar",
        quantidade: 3,
        valor: 33.34,
      },
      {
        produto: { id: 602 },
        codigo: "1737687771859027487",
        descricao: "Defrizante 300ml",
        quantidade: 1,
        valor: 40,
      },
    ]);
    // 3 x 33,34 dá 2 centavos a mais que os 100 pagos: o desconto devolve, e o total fecha com a Appmax.
    expect(pedido?.desconto).toEqual({ valor: 0.02, unidade: "REAL" });
  });

  it("sem a permissão de Contatos, não cria o pedido e diz o que fazer (sem o CPF no motivo)", async () => {
    const loja = lojaFalsa({
      contatos: () =>
        Response.json({ error: { type: "FORBIDDEN", message: "Acesso negado" } }, { status: 403 }),
    });
    const bling = await import("@/lib/bling.server");
    const r = await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }));
    expect(r).toMatch(/^falhou: O app do site no Bling não tem a permissão de Contatos/);
    expect(r).not.toContain("11144477735");
    expect(loja.noBling("POST", "/pedidos/vendas")).toHaveLength(0);
    expect(loja.linhas[VEZ]?.dados.estado).toBe("falhou");
  });

  it("o motivo guardado diz qual campo o Bling recusou", async () => {
    lojaFalsa({
      contatos: () => Response.json({ data: [{ id: 77 }] }),
      criarPedido: () =>
        Response.json(
          {
            error: {
              type: "VALIDATION_ERROR",
              message: "Não foi possível salvar a venda",
              description: "A venda não pode ser salva.",
              fields: [
                {
                  code: 49,
                  msg: "O contato deve ser informado",
                  element: "contato",
                  namespace: "VENDAS",
                },
              ],
            },
          },
          { status: 400 },
        ),
    });
    const bling = await import("@/lib/bling.server");
    const r = await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }));
    expect(r).toBe(
      "falhou: Bling POST /pedidos/vendas 400: contato: O contato deve ser informado | A venda não pode ser salva.",
    );
  });

  it("dois avisos juntos do mesmo pedido criam um pedido só no Bling", async () => {
    const loja = lojaFalsa({ contatos: () => Response.json({ data: [{ id: 77 }] }) });
    const bling = await import("@/lib/bling.server");
    const [a, b] = await Promise.all([
      bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 })),
      bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 })),
    ]);
    expect(loja.noBling("POST", "/pedidos/vendas")).toHaveLength(1);
    expect([a, b].filter((r) => r.startsWith("enviado"))).toHaveLength(1);
    expect([a, b]).toContain("outro aviso está mandando este pedido ao Bling agora");
  });

  it("depois de uma falha o aviso seguinte tenta de novo; depois de enviado, não manda outra vez", async () => {
    const loja = lojaFalsa({
      contatos: () => Response.json({ data: [{ id: 77 }] }),
      linhas: {
        [VEZ]: {
          dados: { estado: "falhou", resultado: "Bling fora do ar" },
          atualizado_em: new Date().toISOString(),
        },
      },
    });
    const bling = await import("@/lib/bling.server");
    expect(await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }))).toMatch(
      /^enviado/,
    );
    expect(await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }))).toMatch(
      /^já está no Bling \(enviado; nota enviada/,
    );
    expect(loja.noBling("POST", "/pedidos/vendas")).toHaveLength(1);
  });

  it("a vez diz quem está retomando uma falha, e cada alerta sai uma vez por pedido", async () => {
    const loja = lojaFalsa();
    const { primeiroAlerta, reservarEtiqueta, concluirEtiqueta } = await import("@/lib/bling-envio.server");
    expect(await reservarEtiqueta(900000002)).toEqual({ livre: true });
    expect(await reservarEtiqueta(900000002)).toEqual({ livre: false, resultado: "" });
    await concluirEtiqueta(900000002, "falhou", "fora do ar");
    expect(await reservarEtiqueta(900000002)).toEqual({ livre: true, retomada: true });
    await concluirEtiqueta(900000002, "enviado", "liberada");
    expect(await reservarEtiqueta(900000002)).toEqual({ livre: false, resultado: "liberada" });
    expect([await primeiroAlerta("pago", 900000002), await primeiroAlerta("pago", 900000002)]).toEqual([true, false]);
    expect(await primeiroAlerta("itens", 900000002)).toBe(true);
    expect(loja.linhas["etiqueta-avisado-pago-900000002"]).toBeDefined();
  });

  it("envio parado há mais de 5 minutos é retomado; parado há pouco, espera", async () => {
    const parado = (min: number) => ({
      [VEZ]: {
        dados: { estado: "enviando" },
        atualizado_em: new Date(Date.now() - min * 60_000).toISOString(),
      },
    });
    let loja = lojaFalsa({
      contatos: () => Response.json({ data: [{ id: 77 }] }),
      linhas: parado(1),
    });
    let bling = await import("@/lib/bling.server");
    expect(await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }))).toBe(
      "outro aviso está mandando este pedido ao Bling agora",
    );
    expect(loja.chamadas.some((c) => c.url.hostname === "api.bling.com.br")).toBe(false);

    vi.resetModules();
    loja = lojaFalsa({ contatos: () => Response.json({ data: [{ id: 77 }] }), linhas: parado(10) });
    bling = await import("@/lib/bling.server");
    expect(await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }))).toMatch(
      /^enviado/,
    );
    expect(loja.noBling("POST", "/pedidos/vendas")).toHaveLength(1);
  });

  it("pedido que já está no Bling não é criado de novo", async () => {
    const loja = lojaFalsa({ pedidoExiste: true });
    const bling = await import("@/lib/bling.server");
    expect(await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }))).toBe(
      "já existe no Bling",
    );
    expect(loja.noBling("POST", "/pedidos/vendas")).toHaveLength(0);
    expect(loja.linhas[VEZ]?.dados.estado).toBe("enviado");
  });

  it("sem banco, manda do mesmo jeito (a conferida pelo número do pedido continua)", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("BLING_REFRESH_TOKEN", "rt");
    const loja = lojaFalsa({ contatos: () => Response.json({ data: [{ id: 77 }] }) });
    const bling = await import("@/lib/bling.server");
    expect(await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }))).toMatch(
      /^enviado/,
    );
    expect(loja.noBling("GET", "/pedidos/vendas")).toHaveLength(1);
    expect(loja.chamadas.some((c) => c.url.hostname === "banco.test")).toBe(false);
  });

  it("explica o erro do Bling pelos campos, inclusive os de dentro de uma lista", async () => {
    const { explicarErroBling } = await import("@/lib/bling.server");
    const texto = JSON.stringify({
      error: {
        message: "Não foi possível salvar a venda",
        fields: [
          {
            msg: "Itens inválidos",
            element: "itens",
            collection: [{ msg: "O produto não existe", element: "produto" }],
          },
        ],
      },
    });
    expect(explicarErroBling(texto)).toBe(
      "itens: Itens inválidos | produto: O produto não existe | Não foi possível salvar a venda",
    );
    expect(explicarErroBling("Bad Gateway")).toBe("Bad Gateway");
  });

  describe("nota fiscal: só sai sozinha com BLING_NFE_AUTO igual a 1", () => {
    const casos: [string, string | undefined, boolean][] = [
      ["sem a variável", undefined, false],
      ["com 0", "0", false],
      ["vazia", "", false],
      ["com outro valor", "sim", false],
      ["com 1", "1", true],
    ];
    it.each(casos)("%s", async (_nome, valor, emite) => {
      vi.stubEnv("BLING_NFE_AUTO", valor);
      if (valor === undefined) expect(process.env["BLING_NFE_AUTO"]).toBeUndefined();
      const loja = lojaFalsa({ contatos: () => Response.json({ data: [{ id: 77 }] }) });
      const bling = await import("@/lib/bling.server");
      const r = await bling.sendPaidOrderFromWebhook(aviso([COMBO], { total: 165 }));
      // O pedido entra no Bling nos dois jeitos.
      expect(loja.noBling("POST", "/pedidos/vendas")).toHaveLength(1);
      expect(loja.linhas[VEZ]?.dados.estado).toBe("enviado");
      const chamadasDeNota = loja.chamadas.filter((c) => /\/nfe|gerar-nfe/.test(c.url.pathname));
      if (emite) {
        expect(r).toMatch(/^enviado; nota enviada para autorização/);
        expect(loja.noBling("POST", "/pedidos/vendas/9001/gerar-nfe")).toHaveLength(1);
        expect(loja.noBling("POST", "/nfe/7/enviar")).toHaveLength(1);
      } else {
        expect(r).toMatch(/^enviado; nota à mão \(automática desligada\)/);
        expect(chamadasDeNota).toHaveLength(0);
      }
    });
  });
});
