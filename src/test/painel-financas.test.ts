import { describe, expect, it } from "vitest";
import { analisar, calcular, naMeta, CUSTOS_VAZIOS } from "@/lib/painel-financas";
import { diasSemRegistro, montarPainel, type PedidoBruto, type Venda } from "@/lib/painel-metricas";

const venda = (extra: Partial<Venda> = {}): Venda => ({
  pedido: "1",
  quando: "2026-12-05T12:00:00Z",
  situacao: "pago",
  valor: 200,
  forma: "pix",
  itens: "1× A (1L)",
  linhas: [{ nome: "A (1L)", quantidade: 1 }],
  anuncio: "x",
  origem: "meta",
  clienteId: null,
  uf: "",
  ...extra,
});
const custos = {
  ...CUSTOS_VAZIOS,
  produtos: { "A (1L)": { custo: 60, embalagem: 4 } },
  frete: 16,
  taxaPix: 1,
  taxaCartao: 5,
  imposto: 6,
  fixasMes: 300,
};

describe("financeiro do painel", () => {
  it("calcula líquido, margem de contribuição, lucro, ROAS, CPA e ponto de equilíbrio", () => {
    const f = calcular([venda()], custos, 50, 3);
    expect(f).toMatchObject({
      bruto: 200,
      taxas: 2,
      impostos: 12,
      liquido: 186,
      produtos: 60,
      embalagens: 4,
      fretes: 16,
      contribuicao: 106,
      fixas: 30,
      lucro: 26,
      completo: true,
      roas: 4,
      cpa: 50,
      ticket: 200,
    });
    expect(f.margem).toBeCloseTo(0.13);
    expect(f.pontoEquilibrio).toBeCloseTo(150.94, 1);
    expect(f.porPedido[0]!.lucro).toBe(106);
    expect(f.porProduto[0]).toMatchObject({
      nome: "A (1L)",
      unidades: 1,
      receita: 200,
      margem: 106,
    });
  });

  it("não inventa lucro quando falta custo ou gasto", () => {
    const f = calcular([venda({ linhas: [{ nome: "B", quantidade: 1 }] })], custos, 50, 1);
    expect(f).toMatchObject({
      completo: false,
      semCusto: ["B"],
      margem: null,
      roi: null,
      pontoEquilibrio: null,
    });
    expect(f.porPedido[0]!.lucro).toBeNull();
    expect(calcular([venda()], custos, null, 1)).toMatchObject({
      completo: false,
      roas: null,
      cpa: null,
    });
  });

  it("compara com a meta só quando ela existe e aponta orçamento sem venda", () => {
    expect(naMeta(3, 0)).toBeUndefined();
    expect(naMeta(3, 2)).toBe("bom");
    expect(naMeta(60, 50, true)).toBe("ruim");
    const a = analisar(
      [{ anuncio: "x", visitantes: 20, carrinho: 3, vendas: 0 }],
      { x: 66 },
      calcular([], custos, 66, 7),
      [20, 10, 9, 9, 0],
    );
    expect(a.map((i) => i.titulo)).toEqual([
      expect.stringContaining("Orçamento sem venda"),
      "Problema no pagamento",
    ]);
  });

  it("filtra por plataforma e produto, mantendo as opções", () => {
    const t = Date.parse("2026-12-05T12:00:00Z");
    const em = new Date(t - 60_000).toISOString();
    const passos = [
      {
        visitante: "aaaaaa1",
        tipo: "view_item",
        produto: "P1",
        utm: { utm_source: "meta" },
        criado_em: em,
      },
      { visitante: "bbbbbb2", tipo: "view_item", produto: "P2", utm: {}, criado_em: em },
    ];
    const pedidos: PedidoBruto[] = [
      {
        pedido: "9",
        visitante: "bbbbbb2",
        situacao: "pago",
        valor: 10,
        forma: "pix",
        itens: [{ nome: "Dois (1L)", quantidade: 1 }],
        utm: {},
        comprador: null,
        criado_em: em,
        atualizado_em: em,
      },
    ];
    const meta = montarPainel(passos, pedidos, 1, t, { origem: "meta" });
    expect(meta).toMatchObject({
      visitantes: 1,
      vendas: 0,
      opcoes: { origens: ["direto", "meta"], produtos: ["P1", "P2"] },
    });
    const dois = montarPainel(passos, pedidos, 1, t, { produto: { id: "P2", nome: "Dois" } });
    expect(dois).toMatchObject({ visitantes: 1, vendas: 1, faturamento: 10 });
    expect(dois.origens).toEqual([{ origem: "direto", visitantes: 1, vendas: 1, faturamento: 10 }]);
  });
});

describe("gasto mais antigo que o registro", () => {
  it("conta os dias do período anteriores ao primeiro registro", () => {
    const t = Date.parse("2026-12-05T12:00:00Z");
    expect(diasSemRegistro("2026-12-02T12:00:00Z", 30, t)).toBe(27);
    expect(diasSemRegistro("2026-12-02T12:00:00Z", 1, t)).toBe(0);
    expect(diasSemRegistro("2026-09-01T00:00:00Z", 90, t)).toBe(0);
    expect(diasSemRegistro("", 7, t)).toBe(7);
  });
});
