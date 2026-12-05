import { useState } from "react";
import { naMeta, type Custos, type Metas } from "@/lib/painel-financas";
import { brl, products } from "@/lib/store";
import { Analises, type Dados, type Regras } from "./dashboard";
import { Barras } from "./graficos";
import {
  Bloco,
  botao,
  CampoNumero,
  fraco,
  hora,
  Numero,
  ouTraco,
  pct,
  Tabela,
  vermelho,
  verde,
  vezes,
} from "./pecas";

const catalogo = products.flatMap((p) => p.variants.map((v) => `${p.name} (${v.label})`));
const colorido = (v: number | null) =>
  v === null ? (
    <span className={fraco}>falta custo</span>
  ) : (
    <span className={v >= 0 ? verde : vermelho}>{brl(v)}</span>
  );

export function Financeiro({
  dados,
  salvarCustos,
  demo,
}: {
  dados: Dados;
  salvarCustos: (c: Custos) => void;
  demo: boolean;
}) {
  const { fin, custos } = dados;
  const [todos, setTodos] = useState(false);
  const vendidos = fin.porProduto.map((p) => p.nome);
  const cadastrados = Object.keys(custos.produtos);
  const nomes = [...new Set([...vendidos, ...cadastrados, ...(todos ? catalogo : [])])];
  const geral = (chave: Exclude<keyof Custos, "produtos">, rotulo: string) => (
    <CampoNumero
      key={chave}
      rotulo={rotulo}
      valor={custos[chave]}
      mudar={(v) => salvarCustos({ ...custos, [chave]: v })}
    />
  );
  const item = (nome: string, chave: "custo" | "embalagem", v: number) => {
    const antes = custos.produtos[nome] ?? { custo: 0, embalagem: 0 };
    salvarCustos({ ...custos, produtos: { ...custos.produtos, [nome]: { ...antes, [chave]: v } } });
  };
  const linhas: [string, number | null, boolean?][] = [
    ["Faturamento bruto", fin.bruto, true],
    ["Taxas de pagamento", -fin.taxas],
    ["Impostos", -fin.impostos],
    ["Comissões de afiliadas", -fin.comissoes],
    ["Faturamento líquido", fin.liquido, true],
    ["Custo dos produtos", -fin.produtos],
    ["Embalagens", -fin.embalagens],
    ["Fretes", -fin.fretes],
    ["Outras despesas variáveis", -fin.variaveis],
    ["Margem de contribuição", fin.contribuicao, true],
    ["Tráfego pago", fin.anuncios === null ? null : -fin.anuncios],
    ["Despesas fixas do período", -fin.fixas],
    [
      fin.completo ? "Lucro líquido" : "Lucro líquido (incompleto)",
      fin.completo ? fin.lucro : null,
      true,
    ],
  ];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero
          brilho
          titulo="Lucro líquido"
          valor={ouTraco(fin.completo ? fin.lucro : null)}
          tom={!fin.completo || !fin.lucro ? undefined : fin.lucro > 0 ? "bom" : "ruim"}
        />
        <Numero
          titulo="Margem de contribuição"
          valor={brl(fin.contribuicao)}
          nota={fin.semCusto.length ? "parcial: falta custo" : undefined}
        />
        <Numero
          titulo="Ponto de equilíbrio"
          valor={ouTraco(fin.pontoEquilibrio)}
          nota="quanto vender para empatar no período"
        />
        <Numero titulo="ROAS" valor={ouTraco(fin.roas, vezes)} />
      </div>
      <Bloco
        titulo="Do bruto ao lucro"
        ajuda={
          fin.semCusto.length
            ? `Falta o custo de: ${fin.semCusto.join(", ")}.`
            : "Calculado com os custos cadastrados abaixo."
        }
      >
        <dl className="grid gap-1 text-small">
          {linhas.map(([nome, v, forte]) => (
            <div
              key={nome}
              className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 ${forte ? "bg-white/10 text-body font-semibold" : ""}`}
            >
              <dt>{nome}</dt>
              <dd className={`tabular-nums ${v !== null && v < 0 ? "text-[#ffb3bf]" : ""}`}>
                {ouTraco(v)}
              </dd>
            </div>
          ))}
        </dl>
      </Bloco>
      <Bloco
        titulo="Custos registrados"
        ajuda={
          demo
            ? "EXEMPLO: custos inventados. Mexa à vontade, nada é salvo."
            : "Ficam salvos só neste aparelho."
        }
        acao={
          <button type="button" className={botao} onClick={() => setTodos(!todos)}>
            {todos ? "Mostrar só vendidos" : "Mostrar todo o catálogo"}
          </button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {geral("frete", "Frete pago por pedido (R$)")}
          {geral("taxaPix", "Taxa do Pix (%)")}
          {geral("taxaCartao", "Taxa do cartão (%)")}
          {geral("taxaFixa", "Taxa fixa por pedido (R$)")}
          {geral("imposto", "Impostos (%)")}
          {geral("comissao", "Comissão de afiliada (%)")}
          {geral("fixasMes", "Despesas fixas por mês (R$)")}
          {geral("variaveis", "Outras variáveis por pedido (R$)")}
        </div>
        <ul className="mt-4 grid gap-2">
          {nomes.map((nome) => (
            <li
              key={nome}
              className="grid items-end gap-2 rounded-xl bg-black/30 p-3 sm:grid-cols-[1fr_9rem_9rem]"
            >
              <span className="min-w-0 break-words text-small">{nome}</span>
              <CampoNumero
                rotulo="Custo (R$)"
                valor={custos.produtos[nome]?.custo ?? 0}
                mudar={(v) => item(nome, "custo", v)}
              />
              <CampoNumero
                rotulo="Embalagem (R$)"
                valor={custos.produtos[nome]?.embalagem ?? 0}
                mudar={(v) => item(nome, "embalagem", v)}
              />
            </li>
          ))}
        </ul>
        {nomes.length === 0 && (
          <p className={`mt-3 text-small ${fraco}`}>
            Nenhum item vendido ainda. Toque em “Mostrar todo o catálogo” para cadastrar.
          </p>
        )}
      </Bloco>
      <Bloco
        titulo="Lucro por produto"
        ajuda="Antes de anúncio e despesa fixa. Em pedido com vários itens, o valor é dividido pelas unidades."
      >
        <Tabela
          vazio="Nenhuma venda paga no período."
          cabeca={["Produto", "Unidades", "Receita", "Custos", "Margem"]}
          linhas={fin.porProduto.map((p) => [
            p.nome,
            p.unidades,
            brl(p.receita),
            p.margem === null ? "–" : brl(p.custos),
            colorido(p.margem),
          ])}
        />
      </Bloco>
      <Bloco titulo="Lucro por pedido" ajuda="Antes de anúncio e despesa fixa.">
        <Tabela
          vazio="Nenhuma venda paga no período."
          cabeca={["Pedido", "Quando", "Itens", "Valor", "Taxas e impostos", "Custos", "Lucro"]}
          linhas={fin.porPedido
            .slice(0, 60)
            .map((p) => [
              p.pedido || "–",
              hora(p.quando),
              p.itens || "–",
              brl(p.valor),
              brl(p.taxas),
              p.lucro === null ? "–" : brl(p.custos),
              colorido(p.lucro),
            ])}
        />
      </Bloco>
    </>
  );
}

export function TelaMetas({ dados, salvar }: { dados: Dados; salvar: (m: Metas) => void }) {
  const { metas, fin, painel, dias } = dados;
  const campo = (chave: keyof Metas, rotulo: string) => (
    <CampoNumero
      key={chave}
      rotulo={rotulo}
      valor={metas[chave]}
      mudar={(v) => salvar({ ...metas, [chave]: v })}
    />
  );
  const andamento: [string, number | null, number, (n: number) => string, boolean?][] = [
    ["Vendas no período", painel.vendas, metas.vendasDia * dias, String],
    ["Faturamento no período", fin.bruto, (metas.faturamentoMes * dias) / 30, brl],
    ["ROAS", fin.roas, metas.roas, vezes],
    ["CPA (quanto menor, melhor)", fin.cpa, metas.cpa, brl, true],
    ["Margem de lucro", fin.margem, metas.margem / 100, pct],
    ["Conversão", painel.visitantes ? painel.conversao : null, metas.conversao / 100, pct],
  ];
  return (
    <>
      <Bloco titulo="Suas metas" ajuda="Zero quer dizer sem meta. Ficam salvas neste aparelho.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {campo("vendasDia", "Vendas por dia")}
          {campo("faturamentoMes", "Faturamento por mês (R$)")}
          {campo("roas", "ROAS mínimo (ex.: 3)")}
          {campo("cpa", "CPA máximo (R$)")}
          {campo("margem", "Margem mínima (%)")}
          {campo("conversao", "Conversão mínima (%)")}
        </div>
      </Bloco>
      <Bloco titulo="Andamento">
        <Barras
          teto={1}
          vazio="Cadastre uma meta acima."
          itens={andamento
            .filter(([, , meta]) => meta > 0)
            .map(([nome, valor, meta, formato, menor]) => {
              const parte =
                valor === null
                  ? 0
                  : menor
                    ? Math.min(1, meta / Math.max(valor, 0.01))
                    : Math.min(1, valor / meta);
              const estado = naMeta(valor, meta, menor);
              return {
                nome,
                valor: parte,
                texto: `${ouTraco(valor, formato)} de ${formato(meta)}`,
                nota:
                  estado === "bom"
                    ? "Na meta ✓"
                    : estado === "ruim"
                      ? "Abaixo do esperado"
                      : "Sem número ainda",
              };
            })}
        />
      </Bloco>
    </>
  );
}

export function TelaRegras({ dados, salvar }: { dados: Dados; salvar: (r: Regras) => void }) {
  return (
    <>
      <Bloco
        titulo="Regras de aviso"
        ajuda="As regras só avisam aqui no painel. Nenhuma campanha, orçamento ou preço muda sozinho."
      >
        <div className="grid max-w-md gap-3">
          <CampoNumero
            rotulo="Avisar quando um anúncio gastar a partir de (R$) sem vender"
            valor={dados.regras.gastoSemVenda}
            mudar={(v) => salvar({ ...dados.regras, gastoSemVenda: v })}
          />
          <p className={`text-small ${fraco}`}>
            Também avisam: CPA, ROAS e conversão fora das metas cadastradas na aba Metas, e queda
            forte no pagamento.
          </p>
        </div>
      </Bloco>
      <Analises dados={dados} />
    </>
  );
}
