import { useState } from "react";
import type { LeituraGa4 } from "@/lib/analytics-ga4.server";
import type { AnuncioMeta, GastoMeta } from "@/lib/meta-gasto.server";
import { juntarAnuncios, situacaoNaTela } from "@/lib/painel-anuncios-meta";
import {
  duracao,
  SEM_ANUNCIO,
  VISITAS_PARA_JULGAR,
  type LinhaAnuncio,
  type Painel,
} from "@/lib/painel-metricas";
import { brl } from "@/lib/store";
import type { GastoTiktok } from "@/lib/tiktok-ads.server";
import type { LeiturasLojas } from "@/lib/vendas-lojas.server";
import type { Dados } from "./dashboard";
import { Barras, Calor, Funil, VendasNoTempo } from "./graficos";
import {
  ativo,
  Bloco,
  botao,
  campo,
  FOTOS,
  fraco,
  hora,
  NOMES,
  Numero,
  ouTraco,
  pct,
  produtoNome,
  Tabela,
  Vazio,
  vezes,
} from "./pecas";
import { EscolhaDeCanal, LojaEmVendas, useCanal } from "./lojas";
import { ListaVendas } from "./vendas";

const SELOS: Record<LinhaAnuncio["selo"], [string, string]> = {
  melhor: ["Melhor cliente", "bg-[#39ff9f] text-[#06210f]"],
  bom: ["Em andamento", "bg-[#22d3ee]/25"],
  fraco: ["Não põe no carrinho", "bg-[#ff6b81]/30 text-[#ffd6dc]"],
  poucos: ["Poucas visitas ainda", "bg-white/10 text-white/60"],
};

function Anuncios({
  linhas,
  porAnuncio,
}: {
  linhas: LinhaAnuncio[];
  porAnuncio: Record<string, number> | null;
}) {
  if (!linhas.length) return <Vazio>Nenhuma visita no período.</Vazio>;
  return (
    <ol className="grid gap-3">
      {linhas.map((a, i) => {
        const gasto = porAnuncio?.[a.anuncio];
        return (
          <li
            key={a.anuncio}
            className={`rounded-2xl border bg-black/30 p-4 ${a.selo === "melhor" ? "border-[#39ff9f] shadow-[0_0_24px_-10px_#39ff9f]" : "border-white/10"}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <strong className="break-words">
                  {i + 1}. {a.anuncio}
                </strong>
                {a.campanha && a.campanha !== a.anuncio && (
                  <div className={`text-small ${fraco}`}>Campanha: {a.campanha}</div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {a.anuncio !== SEM_ANUNCIO && (
                  <span
                    className={`rounded-full px-3 py-1 text-small font-semibold ${SELOS[a.selo][1]}`}
                  >
                    {SELOS[a.selo][0]}
                  </span>
                )}
                <span className="text-small">
                  Nota <strong>{a.nota}</strong>
                </span>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-small md:grid-cols-7">
              {[
                ...(gasto !== undefined
                  ? [
                      ["Gastou", brl(gasto)],
                      ["Cada venda custou", a.vendas ? brl(gasto / a.vendas) : "sem venda"],
                    ]
                  : []),
                ["Visitantes", a.visitantes],
                ["Viram produto", a.viram],
                ["Carrinho", a.carrinho],
                ["Pagamento", a.pagamento],
                ["Vendas", a.vendas],
                ["Vendeu", brl(a.faturamento)],
                ["Tempo médio", duracao(a.tempoMedio)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className={fraco}>{k}</dt>
                  <dd className="font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ol>
  );
}

const inteiro = (n: number) => n.toLocaleString("pt-BR");

/** Anúncios de uma plataforma (Meta ou TikTok), com as visitas do site que batem pelo nome ou número. */
function ListaDeAnuncios({
  anuncios,
  linhas,
  total,
  vazio,
  teste,
}: {
  anuncios: AnuncioMeta[];
  linhas: LinhaAnuncio[];
  /** Total oficial da conta: quando passa da soma da lista, a diferença aparece como anúncio fora da lista. */
  total?: number;
  vazio: string;
  teste: string;
}) {
  const lista = juntarAnuncios(anuncios, linhas);
  const soma = Math.round(lista.reduce((s, a) => s + a.gasto, 0) * 100) / 100;
  const fora = total === undefined ? 0 : Math.round((total - soma) * 100) / 100;
  return (
    <>
      {total !== undefined && (
        <p className="mb-3 text-small">
          Total da conta no período: <strong>{brl(total)}</strong>
          {fora >= 0.01 && ` (anúncios abaixo: ${brl(soma)}; fora da lista, como anúncio apagado: ${brl(fora)})`}
        </p>
      )}
      {!lista.length ? (
        <Vazio>{vazio}</Vazio>
      ) : (
        <ol className="grid gap-3">
          {lista.map((a) => (
            <li key={a.nome} className="rounded-2xl border border-white/10 bg-black/30 p-4" data-testid={teste}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <strong className="break-words">{a.nome}</strong>
                  {a.quantos > 1 && <span className={`text-small ${fraco}`}> ({a.quantos} anúncios com este nome)</span>}
                  {a.campanha && <div className={`text-small ${fraco}`}>Campanha: {a.campanha}</div>}
                </div>
                {a.situacao && <span className="rounded-full bg-white/10 px-3 py-1 text-small">{a.situacao}</span>}
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-small md:grid-cols-6">
                {[
                  ["Gastou", brl(a.gasto)],
                  ["Impressões", ouTraco(a.impressoes, inteiro)],
                  ["Cliques no link", ouTraco(a.cliques, inteiro)],
                  ...(a.site
                    ? [
                        ["Visitantes", a.site.visitantes],
                        ["Vendas", a.site.vendas],
                        ["Vendeu", brl(a.site.faturamento)],
                      ]
                    : []),
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className={fraco}>{k}</dt>
                    <dd className="font-semibold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              {!a.site && <p className="mt-2 text-small text-[#ffd0a3]">Sem visita registrada no site.</p>}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

const voltou = (gasto: number, faturamento: number | null) =>
  gasto > 0 && faturamento !== null ? faturamento / gasto : null;

/**
 * O lado TikTok Shop de Campanhas: o resumo, as campanhas GMV Max (vendem dentro da TikTok Shop)
 * e os outros anúncios do TikTok, como os de LIVE.
 */
function NaTiktokShop({
  tiktok,
  aviso,
  filtrado,
  linhas,
}: {
  tiktok: GastoTiktok | null;
  aviso: string;
  filtrado: boolean;
  linhas: LinhaAnuncio[];
}) {
  const ver = filtrado ? null : tiktok;
  const loja = ver?.loja ?? null;
  const campanhas = [...(loja?.campanhas ?? [])].sort((a, b) => b.gasto - a.gasto);
  return (
    <>
      <Bloco
        titulo="TikTok Shop"
        ajuda="O gasto vem do TikTok (atualiza a cada 5 minutos). Pedidos e faturamento são os que o TikTok liga às campanhas GMV Max."
      >
        {aviso && (
          <p role="status" className="mb-3 text-small text-[#ffd0a3]">
            {aviso}
          </p>
        )}
        {tiktok && filtrado && <Vazio>Tire o filtro de origem ou produto para ver o TikTok.</Vazio>}
        {ver && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero titulo="Investimento" valor={brl(ver.total)} nota={ver.conta || "GMV Max e outros anúncios"} />
            <Numero titulo="Pedidos na TikTok Shop" valor={ouTraco(loja?.pedidos ?? null, inteiro)} nota="que o TikTok liga ao anúncio" />
            <Numero titulo="Faturamento na TikTok Shop" valor={ouTraco(loja?.faturamento ?? null)} />
            <Numero titulo="Cada R$ 1 voltou" valor={ouTraco(loja ? voltou(loja.gasto, loja.faturamento) : null, vezes)} nota="só nas campanhas GMV Max" />
          </div>
        )}
      </Bloco>
      {campanhas.length > 0 && (
        <Bloco titulo="Campanhas GMV Max" ajuda="Vendem dentro da TikTok Shop. Pedidos e faturamento de cada uma vêm do TikTok.">
          <ol className="grid gap-3">
            {campanhas.map((c) => (
              <li key={c.id} className="rounded-2xl border border-white/10 bg-black/30 p-4" data-testid="campanha-tiktok-shop">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="break-words">{c.nome}</strong>
                    <div className={`text-small ${fraco}`}>
                      GMV Max {c.tipo === "LIVE" ? "de LIVE" : "de produto"}
                    </div>
                  </div>
                  {situacaoNaTela(c.situacao) && (
                    <span className="rounded-full bg-white/10 px-3 py-1 text-small">{situacaoNaTela(c.situacao)}</span>
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-small md:grid-cols-4">
                  {[
                    ["Gastou", brl(c.gasto)],
                    ["Pedidos", ouTraco(c.pedidos, inteiro)],
                    ["Faturamento", ouTraco(c.faturamento)],
                    ["Cada R$ 1 voltou", ouTraco(voltou(c.gasto, c.faturamento), vezes)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className={fraco}>{k}</dt>
                      <dd className="font-semibold tabular-nums">{v}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        </Bloco>
      )}
      {ver && (ver.anuncios.length > 0 || !loja) && (
        <Bloco
          titulo="Outros anúncios no TikTok"
          ajuda="Anúncios que não são GMV Max, como os de LIVE. Gasto, impressões e cliques vêm do TikTok; visitas e vendas só aparecem quando o anúncio leva ao site."
        >
          <ListaDeAnuncios
            anuncios={ver.anuncios}
            linhas={linhas}
            vazio="O TikTok não devolveu nenhum anúncio com entrega neste período."
            teste="anuncio-tiktok"
          />
        </Bloco>
      )}
    </>
  );
}

type Lado = "site" | "tiktok";
const LADOS: [Lado, string][] = [
  ["site", "Site"],
  ["tiktok", "TikTok Shop"],
];

type Manual = { texto: string; mudar: (v: string) => void };

type PropsCampanhas = {
  ga4?: LeituraGa4 | undefined;
  dados: Dados;
  manual: Manual;
  meta: GastoMeta | null;
  aviso: string;
  filtrado?: boolean;
  tiktok?: GastoTiktok | null;
  tiktokAviso?: string;
};

/** Campanhas em duas partes: o que vende no site (Meta, Google e as visitas) e o que vende na TikTok Shop. */
export function Campanhas({ tiktok = null, tiktokAviso = "", ...site }: PropsCampanhas) {
  const [escolha, setEscolha] = useState<Lado>("site");
  // Sem TikTok ligado não há o que escolher: a tela é só a do site.
  const temTiktok = Boolean(tiktok || tiktokAviso);
  const lado = temTiktok ? escolha : "site";
  return (
    <>
      {temTiktok && (
        <div role="group" aria-label="Ver as campanhas de" className="flex flex-wrap gap-2">
          {LADOS.map(([valor, nome]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={lado === valor}
              onClick={() => setEscolha(valor)}
              className={`${botao} ${lado === valor ? ativo : ""}`}
            >
              {nome}
            </button>
          ))}
        </div>
      )}
      {lado === "site" ? (
        <NoSite {...site} />
      ) : (
        <NaTiktokShop
          tiktok={tiktok}
          aviso={tiktokAviso}
          filtrado={site.filtrado ?? false}
          linhas={site.dados.painel.anuncios}
        />
      )}
    </>
  );
}

function NoSite({
  dados,
  manual,
  meta,
  aviso,
  filtrado = false,
  ga4,
}: Omit<PropsCampanhas, "tiktok" | "tiktokAviso">) {
  const { painel, gasto, porAnuncio, fin } = dados;
  return (
    <>
      <Bloco
        titulo="O anúncio está pagando?"
        ajuda={
          meta
            ? "O gasto vem da Meta (atualiza a cada 5 minutos)."
            : "Sem leitura da Meta: escreva quanto gastou neste período."
        }
      >
        {!meta && (
          <label className="grid max-w-xs gap-1 text-small">
            Gasto com anúncios (R$)
            <input
              inputMode="decimal"
              value={manual.texto}
              onChange={(e) => manual.mudar(e.target.value)}
              placeholder="Ex.: 47,82"
              className={campo}
            />
          </label>
        )}
        {aviso && (
          <p role="status" className="mt-2 text-small text-[#ffd0a3]">
            {aviso}
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Numero titulo="Investimento" valor={ouTraco(gasto)} />
          <Numero titulo="Cada R$ 1 voltou" valor={ouTraco(fin.roas)} nota="ROAS" />
          <Numero titulo="Cada venda custou" valor={ouTraco(fin.cpa)} nota="CPA" />
          <Numero
            titulo="Sobra depois do anúncio"
            valor={ouTraco(gasto === null ? null : fin.bruto - gasto)}
            nota="antes de produto e frete"
          />
        </div>
      </Bloco>
      {meta?.anuncios && (
        <Bloco titulo="Cada anúncio na Meta" ajuda="Gasto, impressões e cliques vêm da Meta. Visitas e vendas são só as registradas no site (vendas desde 03/12).">
          {filtrado ? (
            <Vazio>Tire o filtro de origem ou produto para ver cada anúncio.</Vazio>
          ) : (
            <ListaDeAnuncios
              anuncios={meta.anuncios}
              linhas={painel.anuncios}
              total={meta.total}
              vazio="A Meta não devolveu nenhum anúncio com entrega neste período."
              teste="anuncio-meta"
            />
          )}
        </Bloco>
      )}
      {ga4?.dados && (
        <Bloco titulo="Google Analytics" ajuda="Números do Google no mesmo período, sem os filtros do painel. Podem diferir dos registrados pela loja.">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero titulo="Usuários" valor={ga4.dados.usuarios.toLocaleString("pt-BR")} />
            <Numero titulo="Sessões" valor={ga4.dados.sessoes.toLocaleString("pt-BR")} />
            <Numero titulo="Compras" valor={ga4.dados.compras.toLocaleString("pt-BR")} />
            <Numero titulo="Receita" valor={brl(ga4.dados.receita)} />
          </div>
          <div className="mt-3">
            <Tabela vazio="Sem origem registrada no período." cabeca={["De onde veio", "Sessões", "Compras"]} linhas={ga4.dados.origens.map((o) => [o.origem, o.sessoes, o.compras])} />
          </div>
        </Bloco>
      )}
      <Bloco titulo="Por campanha">
        <Tabela
          vazio="Nenhuma campanha com visita no período."
          cabeca={["Campanha", "Gasto", "Visitantes", "Pagamento", "Vendas", "Vendeu", "ROAS"]}
          linhas={painel.campanhas.map((c) => {
            const conhecido = porAnuncio && c.anuncios.some((a) => porAnuncio[a] !== undefined);
            const g = conhecido ? c.anuncios.reduce((s, a) => s + (porAnuncio[a] ?? 0), 0) : null;
            return [
              c.campanha,
              ouTraco(g),
              c.visitantes,
              c.pagamento,
              c.vendas,
              brl(c.faturamento),
              ouTraco(g ? c.faturamento / g : null, vezes),
            ];
          })}
        />
      </Bloco>
      <Bloco
        titulo="Qual anúncio traz o melhor cliente"
        ajuda={`A nota (0 a 100) sobe quando a visita vê produto, põe no carrinho, vai ao pagamento e compra. O selo só aparece com ${VISITAS_PARA_JULGAR} visitas ou mais.`}
      >
        <Anuncios linhas={painel.anuncios} porAnuncio={porAnuncio} />
      </Bloco>
    </>
  );
}

export function Vendas({
  painel,
  abrir,
  lojas = null,
  filtrado = false,
}: {
  painel: Painel;
  abrir: (id: string) => void;
  lojas?: LeiturasLojas | null;
  filtrado?: boolean;
}) {
  const { canais, canal, mudar } = useCanal(lojas);
  return (
    <>
      <EscolhaDeCanal canais={canais} canal={canal} mudar={mudar} rotulo="Ver as vendas de" />
      {canal !== "Site" ? (
        <LojaEmVendas loja={canal} leitura={lojas?.[canal]} filtrado={filtrado} />
      ) : (
        <>
          <Bloco titulo="Quando as vendas acontecem">
            <VendasNoTempo painel={painel} />
          </Bloco>
          <Bloco
            titulo={`Pix e pedidos sem pagar (${painel.pendentes.length})`}
            ajuda="Nome e telefone estão na Appmax, pelo número do pedido."
          >
            <ListaVendas vendas={painel.pendentes} vazio="Nada pendente no período." abrir={abrir} />
          </Bloco>
          <Bloco titulo={`Vendas pagas (${painel.vendas})`}>
            <ListaVendas vendas={painel.pagos} vazio="Nenhuma venda paga no período." abrir={abrir} />
          </Bloco>
        </>
      )}
    </>
  );
}

export function Produtos({ dados }: { dados: Dados }) {
  const { painel, fin } = dados;
  return (
    <>
      <Bloco titulo="Produtos mais vistos">
        {painel.produtos.length === 0 ? (
          <Vazio>Ninguém viu produto no período.</Vazio>
        ) : (
          <ul className="grid gap-3 text-small sm:grid-cols-2 xl:grid-cols-3">
            {painel.produtos.map((p) => (
              <li
                key={p.produto}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/30 p-2 transition hover:border-[#ff3ea5]"
              >
                {FOTOS.get(p.produto) && (
                  <img
                    src={FOTOS.get(p.produto)}
                    alt=""
                    loading="lazy"
                    className="h-16 w-16 shrink-0 rounded-xl bg-white object-cover"
                  />
                )}
                <span className="min-w-0">
                  <strong className="block">{produtoNome(p.produto)}</strong>
                  <span className={fraco}>
                    {p.viram} viram · {p.carrinho} no carrinho
                    {p.viram ? ` (${pct(p.carrinho / p.viram)})` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Bloco>
      <Bloco titulo="Receita por item vendido">
        <Barras
          vazio="Nenhuma venda paga no período."
          itens={fin.porProduto.map((p) => ({
            nome: p.nome,
            valor: p.receita,
            texto: brl(p.receita),
            nota: `${p.unidades} unidade(s)${p.margem === null ? " · falta custo" : ` · margem ${brl(p.margem)}`}`,
          }))}
        />
      </Bloco>
    </>
  );
}

const FILTROS_EVENTO = [
  ["", "Todos"],
  ["view_item", "Viu produto"],
  ["add_to_cart", "Carrinho"],
  ["begin_checkout", "Pagamento"],
  ["purchase", "Compra"],
] as const;

export function Eventos({ painel, abrir }: { painel: Painel; abrir: (id: string) => void }) {
  const [tipo, setTipo] = useState("");
  const lista = painel.eventos.filter((e) => !tipo || e.tipo === tipo);
  return (
    <Bloco
      titulo="Eventos da loja"
      ajuda="Os registros mais recentes do período (até 150), do mais novo para o mais antigo."
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTROS_EVENTO.map(([k, nome]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tipo === k}
            onClick={() => setTipo(k)}
            className={`${botao} ${tipo === k ? ativo : ""}`}
          >
            {nome}
          </button>
        ))}
      </div>
      <Tabela
        vazio="Nenhum evento nesse filtro."
        cabeca={["Quando", "O que fez", "Onde", "Anúncio", "Visitante"]}
        linhas={lista.map((e) => [
          hora(e.quando),
          <strong key="t">{NOMES[e.tipo] ?? e.tipo}</strong>,
          e.produto ? produtoNome(e.produto) : e.caminho,
          e.anuncio,
          <button
            key="v"
            type="button"
            className="underline decoration-[#22d3ee] underline-offset-4"
            onClick={() => abrir(e.clienteId)}
          >
            {e.clienteId}
          </button>,
        ])}
      />
    </Bloco>
  );
}

export function MapaDeCalor({ painel }: { painel: Painel }) {
  return (
    <>
      <Bloco
        titulo="Quando o cliente chega"
        ajuda="Dia da semana × hora (Brasília). Quanto mais forte o rosa, mais gente chegou."
      >
        <Calor calor={painel.calor} />
      </Bloco>
      <Bloco titulo="Onde o cliente para">
        <Funil funil={painel.funil} />
      </Bloco>
      <p className={`text-small ${fraco}`}>
        Mapa de cliques dentro da página ainda não é coletado pela loja.
      </p>
    </>
  );
}

export function TestesAB({ painel }: { painel: Painel }) {
  const lista = painel.anuncios;
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const um = lista.find((x) => x.anuncio === a) ?? lista[0];
  const dois = lista.find((x) => x.anuncio === b) ?? lista[1];
  const escolha = (rotulo: string, valor: string, mudar: (v: string) => void) => (
    <label className="grid gap-1 text-small">
      {rotulo}
      <select value={valor} onChange={(e) => mudar(e.target.value)} className={campo}>
        {lista.map((x) => (
          <option key={x.anuncio}>{x.anuncio}</option>
        ))}
      </select>
    </label>
  );
  const taxa = (x: LinhaAnuncio, n: number) => (x.visitantes ? pct(n / x.visitantes) : "–");
  return (
    <>
      <Bloco titulo="Testes A/B">
        <Vazio>
          Nenhum teste A/B rodando: a loja ainda não sorteia versões de página. Abaixo dá para
          comparar dois anúncios pelos números reais.
        </Vazio>
      </Bloco>
      <Bloco titulo="Comparar dois anúncios">
        {!um || !dois ? (
          <Vazio>É preciso ter visitas de pelo menos dois anúncios no período.</Vazio>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {escolha("Anúncio A", um.anuncio, setA)}
              {escolha("Anúncio B", dois.anuncio, setB)}
            </div>
            <div className="mt-3">
              <Tabela
                vazio=""
                cabeca={["Medida", "A", "B"]}
                linhas={[
                  ["Visitantes", um.visitantes, dois.visitantes],
                  ["Viram produto", taxa(um, um.viram), taxa(dois, dois.viram)],
                  ["Puseram no carrinho", taxa(um, um.carrinho), taxa(dois, dois.carrinho)],
                  ["Foram ao pagamento", taxa(um, um.pagamento), taxa(dois, dois.pagamento)],
                  ["Compraram", taxa(um, um.vendas), taxa(dois, dois.vendas)],
                ]}
              />
            </div>
            {Math.min(um.visitantes, dois.visitantes) < 100 && (
              <p className="mt-2 text-small text-[#ffd0a3]">
                Poucas visitas para declarar um vencedor; trate como pista.
              </p>
            )}
          </>
        )}
      </Bloco>
    </>
  );
}
