import {
  AlertTriangle,
  BadgePercent,
  Banknote,
  Coins,
  Crosshair,
  Flame,
  Lightbulb,
  Megaphone,
  QrCode,
  Receipt,
  ShoppingBag,
  Target,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import {
  analisar,
  naMeta,
  type Analise,
  type Custos,
  type Financas,
  type Metas,
} from "@/lib/painel-financas";
import { variacao, type Painel } from "@/lib/painel-metricas";
import { brl } from "@/lib/store";
import type { LeiturasLojas } from "@/lib/vendas-lojas.server";
import { Cenario } from "./cenario";
import {
  Barras,
  EvolucaoLucro,
  FaturamentoInvestimento,
  Funil,
  Mapa,
  Plataformas,
  VendasNoTempo,
} from "./graficos";
import { Bloco, fraco, neon, Numero, ouTraco, pct, Vazio, vezes } from "./pecas";
import { EscolhaDeCanal, LojaNoDashboard, useCanal } from "./lojas";
import { AoVivo } from "./vendas";

export type Regras = { gastoSemVenda: number };
export const REGRAS_INICIAIS: Regras = { gastoSemVenda: 20 };

export type Dados = {
  painel: Painel;
  dias: number;
  gasto: number | null;
  porAnuncio: Record<string, number> | null;
  fin: Financas;
  custos: Custos;
  metas: Metas;
  regras: Regras;
};

/** Análise por regras: o que os números mostram, mais as metas que ficaram para trás. */
export function analises({ painel, porAnuncio, fin, metas, regras }: Dados): Analise[] {
  const lista = analisar(
    painel.anuncios,
    porAnuncio ?? {},
    fin,
    painel.funil,
    regras.gastoSemVenda,
  );
  const fora = (titulo: string, texto: string) => lista.unshift({ tom: "alerta", titulo, texto });
  if (naMeta(fin.cpa, metas.cpa, true) === "ruim")
    fora(
      "Venda saindo cara",
      `Cada venda custou ${brl(fin.cpa!)}; a meta é até ${brl(metas.cpa)}.`,
    );
  if (naMeta(fin.roas, metas.roas) === "ruim")
    fora(
      "ROAS abaixo da meta",
      `Voltou ${vezes(fin.roas!)} por real investido; a meta é ${vezes(metas.roas)}.`,
    );
  if (painel.visitantes >= 20 && naMeta(painel.conversao * 100, metas.conversao) === "ruim")
    fora(
      "Conversão abaixo da meta",
      `${pct(painel.conversao)} dos visitantes compraram; a meta é ${pct(metas.conversao / 100)}.`,
    );
  return lista;
}

export function Analises({ dados }: { dados: Dados }) {
  const lista = analises(dados);
  const estilo = {
    alerta: ["border-[#ff6b81]/50 bg-[#ff6b81]/10", AlertTriangle],
    dica: ["border-[#ff9a3c]/50 bg-[#ff9a3c]/10", Lightbulb],
    bom: ["border-[#39ff9f]/50 bg-[#39ff9f]/10", Trophy],
  } as const;
  return (
    <Bloco
      titulo="Análise automática"
      ajuda="Feita por regras sobre os seus próprios números. Só recomenda: não mexe em campanha, orçamento nem preço."
    >
      {lista.length === 0 ? (
        <Vazio>Ainda não há o que apontar com os dados deste período.</Vazio>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {lista.map((a) => {
            const [cor, Icone] = estilo[a.tom];
            return (
              <li key={a.titulo} className={`flex gap-3 rounded-2xl border p-3 ${cor}`}>
                <Icone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <strong className="block">{a.titulo}</strong>
                  <span className="break-words text-small text-white/80">{a.texto}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Bloco>
  );
}

function BoasVindas({ painel, metas, nome }: { painel: Painel; metas: Metas; nome: string }) {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(Date.now()),
  );
  const meta = Math.max(1, metas.vendasDia);
  const falta = Math.max(0, meta - painel.hoje.vendas);
  return (
    <section className={`${neon} relative overflow-hidden`}>
      <Cenario className="absolute inset-0 h-full w-full" />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#0c0418]/95 via-[#0c0418]/60 to-transparent"
        aria-hidden="true"
      />
      <div className="relative grid min-h-64 content-between gap-4 p-5">
        <div>
          <p className="text-small text-white/80">
            {h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite"}
            {nome ? `, ${nome}` : ""}! Hoje no seu império:
          </p>
          <p className="font-display text-h1 font-bold tabular-nums drop-shadow-[0_0_18px_#ff3ea5]">
            {brl(painel.hoje.faturamento)}
          </p>
          <p className="text-small">
            {painel.hoje.vendas} venda(s) · {painel.hoje.visitantes} visitante(s) ·{" "}
            <span className="text-[#39ff9f]">{painel.online} na loja agora</span>
          </p>
        </div>
        <div className="max-w-sm rounded-2xl border border-white/15 bg-black/50 p-3 backdrop-blur">
          <div className="flex items-center justify-between gap-3 text-small">
            <span className="inline-flex items-center gap-2 font-semibold">
              <Target className="h-4 w-4 text-[#ff9a3c]" aria-hidden="true" /> Missão do dia: {meta}{" "}
              venda(s)
            </span>
            <span>{falta ? `Falta ${falta}` : "Cumprida ✓"}</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-[width] duration-700 ${falta ? "bg-gradient-to-r from-[#ff3ea5] to-[#ff9a3c]" : "bg-[#39ff9f]"}`}
              style={{ width: `${Math.max(4, Math.min(100, (painel.hoje.vendas / meta) * 100))}%` }}
            />
          </div>
          <p className="mt-2 inline-flex items-center gap-2 text-small text-white/80">
            <Flame className="h-4 w-4 text-[#ff9a3c]" aria-hidden="true" /> {painel.sequencia}{" "}
            dia(s) seguidos vendendo
          </p>
        </div>
      </div>
    </section>
  );
}

export function Dashboard({
  dados,
  nome,
  vivo,
  totalMeta = null,
  lojas = null,
  filtrado = false,
}: {
  dados: Dados;
  /** Tudo o que a conta da Meta já gastou; não muda com o filtro. */
  totalMeta?: number | null;
  nome: string;
  vivo: React.ComponentProps<typeof AoVivo>;
  /** Vendas da TikTok Shop e da Shopee pelo Bling: cada loja tem o seu botão, sem entrar nas contas do site. */
  lojas?: LeiturasLojas | null;
  filtrado?: boolean;
}) {
  const { canais, canal, mudar } = useCanal(lojas);
  const escolha = <EscolhaDeCanal canais={canais} canal={canal} mudar={mudar} rotulo="Ver o Dashboard de" />;
  if (canal !== "Site")
    return (
      <div className="grid min-w-0 content-start gap-4">
        {escolha}
        <LojaNoDashboard loja={canal} leitura={lojas?.[canal]} filtrado={filtrado} />
      </div>
    );
  return <DoSite dados={dados} nome={nome} vivo={vivo} totalMeta={totalMeta} escolha={escolha} />;
}

/** O Dashboard do site: Appmax, Meta, visitas e metas. */
function DoSite({
  dados,
  nome,
  vivo,
  totalMeta,
  escolha,
}: {
  dados: Dados;
  nome: string;
  vivo: React.ComponentProps<typeof AoVivo>;
  totalMeta: number | null;
  escolha: React.ReactNode;
}) {
  const { painel, dias, gasto, fin, custos, metas } = dados;
  const semTaxas = !custos.taxaPix && !custos.taxaCartao && !custos.taxaFixa && !custos.imposto;
  const lucro = fin.completo ? fin.lucro : null;
  const motivo =
    fin.semCusto.length || (!fin.completo && fin.anuncios !== null)
      ? "falta cadastrar custo"
      : fin.anuncios === null
        ? "falta o gasto com anúncios"
        : "";
  const sinal = (v: number | null) =>
    v === null || v === 0 ? undefined : v > 0 ? ("bom" as const) : ("ruim" as const);
  const margemTom =
    fin.margem === null ? undefined : (naMeta(fin.margem * 100, metas.margem) ?? sinal(fin.margem));
  return (
    <div className="grid gap-4 2xl:grid-cols-[1fr_20rem]">
      <div className="grid min-w-0 content-start gap-4">
        {escolha}
        <BoasVindas painel={painel} metas={metas} nome={nome} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Numero
            brilho
            icone={Wallet}
            titulo="Faturamento bruto"
            valor={brl(fin.bruto)}
            muda={variacao(painel.faturamento, painel.anterior.faturamento)}
            tom={
              metas.faturamentoMes
                ? naMeta(fin.bruto, (metas.faturamentoMes * dias) / 30)
                : undefined
            }
          />
          <Numero
            brilho
            icone={Banknote}
            titulo="Faturamento líquido"
            valor={brl(fin.liquido)}
            nota={semTaxas ? "taxas ainda não cadastradas" : "já sem taxas e impostos"}
          />
          <Numero
            brilho
            icone={Megaphone}
            titulo="Investimento em anúncios"
            valor={ouTraco(gasto)}
            nota={gasto === null ? "sem gasto para este recorte" : undefined}
          />
          <Numero
            brilho
            icone={Megaphone}
            titulo="Total já gasto na Meta"
            valor={ouTraco(totalMeta)}
            nota={totalMeta === null ? "a Meta não informou" : "desde o começo da conta"}
          />
          <Numero
            brilho
            icone={Coins}
            titulo="Lucro líquido"
            valor={ouTraco(lucro)}
            tom={sinal(lucro)}
            nota={motivo || (semTaxas ? "sem taxas cadastradas" : undefined)}
          />
          <Numero
            icone={ShoppingBag}
            titulo="Vendas aprovadas"
            valor={painel.vendas}
            muda={variacao(painel.vendas, painel.anterior.vendas)}
            tom={naMeta(painel.vendas, metas.vendasDia * dias)}
          />
          <Numero
            icone={QrCode}
            titulo="Vendas pendentes"
            valor={painel.pendentes.length}
            nota={brl(painel.pendentes.reduce((t, v) => t + v.valor, 0))}
          />
          <Numero
            icone={TrendingUp}
            titulo="ROAS"
            valor={ouTraco(fin.roas, vezes)}
            tom={naMeta(fin.roas, metas.roas)}
            nota="volta por R$ 1 de anúncio"
          />
          <Numero
            icone={BadgePercent}
            titulo="ROI"
            valor={ouTraco(fin.roi, pct)}
            tom={sinal(fin.roi)}
            nota="lucro sobre tudo que gastou"
          />
          <Numero
            icone={Crosshair}
            titulo="CPA"
            valor={ouTraco(fin.cpa)}
            tom={naMeta(fin.cpa, metas.cpa, true)}
            nota="anúncio por venda"
          />
          <Numero icone={Receipt} titulo="Ticket médio" valor={ouTraco(fin.ticket)} />
          <Numero
            icone={Target}
            titulo="Taxa de conversão"
            valor={pct(painel.conversao)}
            tom={painel.visitantes ? naMeta(painel.conversao * 100, metas.conversao) : undefined}
            nota={`${painel.visitantes} visitante(s)`}
          />
          <Numero
            icone={BadgePercent}
            titulo="Margem de lucro"
            valor={ouTraco(fin.margem, pct)}
            tom={margemTom}
            nota={fin.margem === null ? motivo || "sem venda no período" : undefined}
          />
        </div>
        <p className={`text-small ${fraco}`}>
          Verde e vermelho seguem as metas cadastradas; sem meta, só lucro, ROI e margem mudam de
          cor pelo sinal.
        </p>
        <Analises dados={dados} />
        <div className="grid gap-4 xl:grid-cols-2">
          <Bloco titulo="Faturamento e investimento">
            <FaturamentoInvestimento painel={painel} gasto={gasto} />
          </Bloco>
          <Bloco titulo="Evolução do lucro líquido">
            <EvolucaoLucro painel={painel} vendas={painel.base} custos={custos} gasto={gasto} />
          </Bloco>
          <Bloco titulo="Quando as vendas acontecem">
            <VendasNoTempo painel={painel} />
          </Bloco>
          <Bloco titulo="Desempenho por produto">
            <Barras
              vazio="Nenhum produto vendido no período."
              itens={fin.porProduto.slice(0, 6).map((p) => ({
                nome: p.nome,
                valor: p.receita,
                texto: brl(p.receita),
                nota: `${p.unidades} unidade(s)`,
              }))}
            />
          </Bloco>
          <Bloco titulo="Desempenho por campanha">
            <Barras
              vazio="Nenhuma campanha com visita no período."
              itens={painel.campanhas.slice(0, 6).map((c) => ({
                nome: c.campanha,
                valor: c.visitantes,
                texto: `${c.vendas} venda(s)`,
                nota: `${c.visitantes} visitante(s) · ${brl(c.faturamento)}`,
              }))}
            />
          </Bloco>
          <Bloco titulo="Distribuição por plataforma">
            <Plataformas origens={painel.origens} />
          </Bloco>
        </div>
        <Bloco titulo="Funil de conversão">
          <Funil funil={painel.funil} />
        </Bloco>
        <Bloco titulo="Mapa das vendas" ajuda="Por estado e região.">
          <Mapa estados={painel.estados} />
        </Bloco>
      </div>
      <AoVivo {...vivo} />
    </div>
  );
}
