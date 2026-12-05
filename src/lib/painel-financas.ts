/**
 * Contas do financeiro do painel (sem rede, para poder testar). Só entra o que o dono registrou:
 * custo que falta aparece como "falta cadastrar", nunca como zero escondido.
 */
import type { Venda } from "./painel-metricas";

export type Custos = {
  /** Por item, com o nome igual ao do pedido: "Produto (tamanho)". */
  produtos: Record<string, { custo: number; embalagem: number }>;
  /** Frete que a loja paga, em média, por pedido. */
  frete: number;
  taxaPix: number;
  taxaCartao: number;
  taxaFixa: number;
  imposto: number;
  comissao: number;
  fixasMes: number;
  /** Outras despesas variáveis, por pedido. */
  variaveis: number;
};

export const CUSTOS_VAZIOS: Custos = {
  produtos: {},
  frete: 0,
  taxaPix: 0,
  taxaCartao: 0,
  taxaFixa: 0,
  imposto: 0,
  comissao: 0,
  fixasMes: 0,
  variaveis: 0,
};

export type Metas = {
  vendasDia: number;
  faturamentoMes: number;
  roas: number;
  cpa: number;
  margem: number;
  conversao: number;
};
export const METAS_INICIAIS: Metas = {
  vendasDia: 1,
  faturamentoMes: 0,
  roas: 0,
  cpa: 0,
  margem: 0,
  conversao: 0,
};

export type ContaPedido = {
  pedido: string;
  quando: string;
  itens: string;
  valor: number;
  taxas: number;
  custos: number;
  lucro: number | null;
};
export type ContaProduto = {
  nome: string;
  unidades: number;
  receita: number;
  custos: number;
  margem: number | null;
};

export type Financas = {
  bruto: number;
  taxas: number;
  impostos: number;
  comissoes: number;
  liquido: number;
  produtos: number;
  embalagens: number;
  fretes: number;
  contribuicao: number;
  anuncios: number | null;
  fixas: number;
  variaveis: number;
  lucro: number;
  /** false: há item vendido sem custo, ou o gasto com anúncios não é conhecido. */
  completo: boolean;
  semCusto: string[];
  margem: number | null;
  roas: number | null;
  roi: number | null;
  cpa: number | null;
  ticket: number | null;
  pontoEquilibrio: number | null;
  porPedido: ContaPedido[];
  porProduto: ContaProduto[];
};

const c = (v: number) => Math.round(v * 100) / 100;

export function calcular(
  vendas: Venda[],
  custos: Custos,
  gasto: number | null,
  dias: number,
): Financas {
  const semCusto = new Set<string>();
  const porProduto = new Map<string, ContaProduto & { falta: boolean }>();
  let bruto = 0,
    taxas = 0,
    produtos = 0,
    embalagens = 0;
  let semItens = false;
  const porPedido = vendas.map((v): ContaPedido => {
    const taxa =
      v.valor * ((v.forma === "pix" ? custos.taxaPix : custos.taxaCartao) / 100) + custos.taxaFixa;
    const sobreVenda = v.valor * ((custos.imposto + custos.comissao) / 100);
    let mercadoria = 0,
      caixa = 0,
      falta = v.linhas.length === 0;
    if (falta) semItens = true;
    const unidades = v.linhas.reduce((s, l) => s + l.quantidade, 0);
    for (const l of v.linhas) {
      const x = custos.produtos[l.nome];
      if (!x || !(x.custo > 0)) {
        semCusto.add(l.nome);
        falta = true;
      }
      const custo = (x?.custo ?? 0) * l.quantidade;
      const emb = (x?.embalagem ?? 0) * l.quantidade;
      mercadoria += custo;
      caixa += emb;
      // Pedido não traz preço por item: com mais de um item, a receita é dividida pelas unidades.
      const parte = unidades ? l.quantidade / unidades : 0;
      const p = porProduto.get(l.nome) ?? {
        nome: l.nome,
        unidades: 0,
        receita: 0,
        custos: 0,
        margem: 0,
        falta: false,
      };
      p.unidades += l.quantidade;
      p.receita += v.valor * parte;
      p.custos += custo + emb + (taxa + sobreVenda + custos.frete + custos.variaveis) * parte;
      if (!x || !(x.custo > 0)) p.falta = true;
      porProduto.set(l.nome, p);
    }
    bruto += v.valor;
    taxas += taxa;
    produtos += mercadoria;
    embalagens += caixa;
    const todos = mercadoria + caixa + custos.frete + custos.variaveis;
    return {
      pedido: v.pedido,
      quando: v.quando,
      itens: v.itens,
      valor: v.valor,
      taxas: c(taxa + sobreVenda),
      custos: c(todos),
      lucro: falta ? null : c(v.valor - taxa - sobreVenda - todos),
    };
  });
  const impostos = bruto * (custos.imposto / 100);
  const comissoes = bruto * (custos.comissao / 100);
  const liquido = bruto - taxas - impostos - comissoes;
  const fretes = vendas.length * custos.frete;
  const variaveis = vendas.length * custos.variaveis;
  const contribuicao = liquido - produtos - embalagens - fretes - variaveis;
  const fixas = (custos.fixasMes * dias) / 30;
  const anuncios = gasto;
  const fora = (anuncios ?? 0) + fixas;
  const lucro = contribuicao - fora;
  const gastos = bruto - lucro;
  const completo = semCusto.size === 0 && !semItens && anuncios !== null;
  const taxaContribuicao = bruto ? contribuicao / bruto : 0;
  return {
    bruto: c(bruto),
    taxas: c(taxas),
    impostos: c(impostos),
    comissoes: c(comissoes),
    liquido: c(liquido),
    produtos: c(produtos),
    embalagens: c(embalagens),
    fretes: c(fretes),
    contribuicao: c(contribuicao),
    anuncios,
    fixas: c(fixas),
    variaveis: c(variaveis),
    lucro: c(lucro),
    completo,
    semCusto: [...semCusto].sort(),
    margem: completo && bruto ? lucro / bruto : null,
    roas: anuncios ? bruto / anuncios : null,
    roi: completo && gastos > 0 ? lucro / gastos : null,
    cpa: anuncios !== null && anuncios > 0 && vendas.length ? anuncios / vendas.length : null,
    ticket: vendas.length ? bruto / vendas.length : null,
    pontoEquilibrio:
      semCusto.size === 0 && taxaContribuicao > 0 ? c(fora / taxaContribuicao) : null,
    porPedido,
    porProduto: [...porProduto.values()]
      .map(({ falta, ...p }) => ({
        ...p,
        receita: c(p.receita),
        custos: c(p.custos),
        margem: falta ? null : c(p.receita - p.custos),
      }))
      .sort((a, b) => b.receita - a.receita),
  };
}

/** "bom"/"ruim" só quando há meta registrada e número para comparar. */
export const naMeta = (
  valor: number | null,
  meta: number,
  menorEMelhor = false,
): "bom" | "ruim" | undefined =>
  valor === null || !meta
    ? undefined
    : (menorEMelhor ? valor <= meta : valor >= meta)
      ? "bom"
      : "ruim";

export type Analise = { tom: "alerta" | "bom" | "dica"; titulo: string; texto: string };

/** Análise por regras sobre os próprios números. Só recomenda: nada altera anúncio nem preço. */
export function analisar(
  anuncios: { anuncio: string; visitantes: number; carrinho: number; vendas: number }[],
  gasto: Record<string, number>,
  fin: Financas,
  funil: number[],
  limite = 20,
): Analise[] {
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const lista: Analise[] = [];
  const semRetorno = Object.entries(gasto)
    .filter(
      ([nome, v]) => v > 0 && v >= limite && !anuncios.find((a) => a.anuncio === nome)?.vendas,
    )
    .sort((a, b) => b[1] - a[1]);
  if (semRetorno.length)
    lista.push({
      tom: "alerta",
      titulo: `Orçamento sem venda: ${brl(semRetorno.reduce((s, [, v]) => s + v, 0))}`,
      texto: `${semRetorno.length} anúncio(s) gastaram e não venderam. O que mais gastou: ${semRetorno[0]![0]} (${brl(semRetorno[0]![1])}).`,
    });
  if ((funil[3] ?? 0) >= 5 && (funil[4] ?? 0) / funil[3]! < 0.2)
    lista.push({
      tom: "alerta",
      titulo: "Problema no pagamento",
      texto: `${funil[3]} pessoas foram ao pagamento e ${funil[4]} compraram. Teste o checkout no celular: frete, Pix e cartão.`,
    });
  const melhor = fin.porProduto
    .filter((p) => p.margem !== null)
    .sort((a, b) => b.margem! - a.margem!)[0];
  if (melhor && melhor.margem! > 0)
    lista.push({
      tom: "bom",
      titulo: "Produto que mais deixa dinheiro",
      texto: `${melhor.nome}: ${brl(melhor.margem!)} de margem no período.`,
    });
  const campeao = anuncios
    .filter((a) => a.vendas > 0)
    .sort((a, b) => b.vendas / Math.max(1, b.visitantes) - a.vendas / Math.max(1, a.visitantes))[0];
  if (campeao)
    lista.push({
      tom: "bom",
      titulo: "Onde pode crescer",
      texto: `${campeao.anuncio} é o que mais converte. Vale testar variações dele antes de aumentar verba.`,
    });
  if (fin.semCusto.length)
    lista.push({
      tom: "dica",
      titulo: "Falta custo para saber o lucro",
      texto: `Cadastre o custo de: ${fin.semCusto.slice(0, 3).join(", ")}${fin.semCusto.length > 3 ? "…" : ""}.`,
    });
  return lista;
}
