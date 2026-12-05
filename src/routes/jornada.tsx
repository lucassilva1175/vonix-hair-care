import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { LOGO } from "@/components/site";
import { catalogId } from "@/lib/analytics";
import { EQUIPE_KEY } from "@/lib/jornada";
import { getJornada } from "@/lib/jornada.functions";
import { painelDemonstracao } from "@/lib/painel-demo";
import { duracao, ETAPAS, maiorPerda, SEM_ANUNCIO, VISITAS_PARA_JULGAR, type Cliente, type LinhaAnuncio, type Painel, type Venda } from "@/lib/painel-metricas";
import { brl, products } from "@/lib/store";

export const Route = createFileRoute("/jornada")({
  head: () => ({ meta: [{ title: "Vonix Jornada" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: Jornada,
});

const NOMES: Record<string, string> = {
  pagina: "Abriu uma página",
  view_item: "Viu o produto",
  add_to_cart: "Pôs no carrinho",
  view_cart: "Abriu o carrinho",
  begin_checkout: "Foi ao pagamento",
  add_shipping_info: "Escolheu o frete",
  add_payment_info: "Escolheu como pagar",
  purchase: "Comprou",
  saiu_para_pagamento: "Foi pagar na YouShop",
  aviso_checkout_iniciado: "YouShop: iniciou o checkout",
  aviso_carrinho_abandonado: "YouShop: carrinho abandonado",
  aviso_pix_gerado: "YouShop: gerou o Pix",
  aviso_pago: "YouShop: pagou",
};

const NOME_PRODUTO = new Map(products.map((p) => [catalogId(p.slug), p.name]));
const produtoNome = (id: string) => NOME_PRODUTO.get(id) ?? id.replace(/^VONIX-/, "").replace(/-/g, " ").toLowerCase();

const hora = (iso: string) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const FORMAS: Record<string, string> = { pix: "Pix", card: "Cartão", boleto: "Boleto" };

const PERIODOS = [
  [1, "Hoje (24 h)"],
  [7, "7 dias"],
  [30, "30 dias"],
  [90, "90 dias"],
] as const;
const ABAS = [
  ["painel", "Painel"],
  ["anuncios", "Anúncios"],
  ["vendas", "Vendas"],
  ["clientes", "Jornada do cliente"],
] as const;
type Aba = (typeof ABAS)[number][0];

const caixa = "rounded-2xl border border-white/10 bg-white/[0.04] p-4";
const fraco = "text-white/60";
const botao = "inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 px-4 text-small font-semibold hover:bg-white/10 disabled:opacity-40";
const botaoForte = "inline-flex min-h-12 items-center justify-center rounded-full bg-[#e8b04b] px-6 text-small font-semibold text-[#1a1018] disabled:opacity-50";
const ativo = "!border-[#e8b04b] bg-[#e8b04b] !text-[#1a1018]";

function Numero({ titulo, valor, nota, destaque }: { titulo: string; valor: ReactNode; nota?: string; destaque?: boolean }) {
  return (
    <div className={`${caixa} ${destaque ? "!border-[#e8b04b]/60 bg-[#e8b04b]/10" : ""}`}>
      <div className={`text-small ${fraco}`}>{titulo}</div>
      <div className="mt-1 font-display text-h2 tabular-nums">{valor}</div>
      {nota && <div className={`mt-1 text-small ${fraco}`}>{nota}</div>}
    </div>
  );
}

function Bloco({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <section className={caixa}>
      <h2 className="font-display text-h3">{titulo}</h2>
      {ajuda && <p className={`mt-1 text-small ${fraco}`}>{ajuda}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const Vazio = ({ children }: { children: ReactNode }) => <p className={`text-small ${fraco}`}>{children}</p>;

function Funil({ funil }: { funil: number[] }) {
  const perda = maiorPerda(funil);
  return (
    <>
      <ol className="grid gap-3">
        {ETAPAS.map((nome, i) => (
          <li key={nome}>
            <div className="flex justify-between gap-3 text-small">
              <span>{nome}</span>
              <span className="tabular-nums">
                <strong>{funil[i]}</strong> <span className={fraco}>{funil[0] ? pct(funil[i]! / funil[0]) : "0%"}</span>
              </span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#b8326e] to-[#e8b04b]" style={{ width: `${funil[0] ? (funil[i]! / funil[0]) * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {perda && (
        <p className="mt-4 rounded-xl bg-[#b8326e]/25 p-3 text-small">
          <strong>Maior perda:</strong> de “{ETAPAS[perda.de]}” para “{ETAPAS[perda.de + 1]}” saíram {perda.perdidos} pessoas ({pct(perda.taxa)}).
        </p>
      )}
    </>
  );
}

function PorDia({ dias }: { dias: Painel["porDia"] }) {
  const maximo = Math.max(1, ...dias.map((d) => d.faturamento));
  const visitas = Math.max(1, ...dias.map((d) => d.visitantes));
  const rotulo = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  return (
    <>
      <div className="flex h-44 items-end gap-1">
        {dias.map((d) => (
          <div key={d.dia} className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5" title={`${rotulo(d.dia)}: ${d.visitantes} visitantes, ${d.vendas} vendas, ${brl(d.faturamento)}`}>
            <div className="w-1/3 rounded-t bg-white/25" style={{ height: `${(d.visitantes / visitas) * 100}%` }} />
            <div className="w-1/2 rounded-t bg-gradient-to-t from-[#b8326e] to-[#e8b04b]" style={{ height: `${(d.faturamento / maximo) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className={`mt-2 flex justify-between text-small ${fraco}`}>
        <span>{rotulo(dias[0]!.dia)}</span>
        <span>colorido: dinheiro · cinza: visitantes</span>
        <span>{rotulo(dias.at(-1)!.dia)}</span>
      </div>
    </>
  );
}

function ListaVendas({ vendas, vazio, abrir }: { vendas: Venda[]; vazio: string; abrir: (id: string) => void }) {
  if (!vendas.length) return <Vazio>{vazio}</Vazio>;
  return (
    <ul className="grid gap-2">
      {vendas.map((v, i) => (
        <li key={`${v.pedido}-${i}`}>
          <button type="button" disabled={!v.clienteId} onClick={() => abrir(v.clienteId!)} className="grid w-full gap-1 rounded-xl border border-white/10 bg-black/20 p-3 text-left enabled:hover:border-[#e8b04b]/60">
            <span className="flex items-center justify-between gap-3">
              <strong className="font-display text-price tabular-nums">{brl(v.valor)}</strong>
              <span className={`rounded-full px-3 py-1 text-small ${v.situacao === "pago" ? "bg-emerald-500/25 text-emerald-200" : "bg-amber-500/25 text-amber-100"}`}>
                {v.situacao === "pago" ? "Pago" : v.situacao === "pix_gerado" ? "Pix sem pagar" : "Não concluído"}
              </span>
            </span>
            <span className="text-small">{v.itens || "itens não informados"}</span>
            <span className={`text-small ${fraco}`}>
              {[v.pedido && `Pedido ${v.pedido}`, hora(v.quando), FORMAS[v.forma] ?? v.forma, v.anuncio].filter(Boolean).join(" · ")}
              {v.clienteId ? " · ver o caminho →" : ""}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const SELOS: Record<LinhaAnuncio["selo"], [string, string]> = {
  melhor: ["Melhor cliente", "bg-[#e8b04b] text-[#1a1018]"],
  bom: ["Em andamento", "bg-white/15"],
  fraco: ["Não põe no carrinho", "bg-red-500/30 text-red-100"],
  poucos: ["Poucas visitas ainda", "bg-white/10 text-white/60"],
};

function Anuncios({ linhas }: { linhas: LinhaAnuncio[] }) {
  if (!linhas.length) return <Vazio>Nenhuma visita no período.</Vazio>;
  return (
    <ol className="grid gap-3">
      {linhas.map((a, i) => (
        <li key={a.anuncio} className={`rounded-xl border bg-black/20 p-4 ${a.selo === "melhor" ? "border-[#e8b04b]" : "border-white/10"}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <strong className="break-words">{i + 1}. {a.anuncio}</strong>
              {a.campanha && a.campanha !== a.anuncio && <div className={`text-small ${fraco}`}>Campanha: {a.campanha}</div>}
            </div>
            <div className="flex items-center gap-2">
              {a.anuncio !== SEM_ANUNCIO && <span className={`rounded-full px-3 py-1 text-small font-semibold ${SELOS[a.selo][1]}`}>{SELOS[a.selo][0]}</span>}
              <span className="text-small">Nota <strong>{a.nota}</strong></span>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-small md:grid-cols-7">
            {[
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
      ))}
    </ol>
  );
}

const ondeParou = (c: Cliente) => (c.etapa >= 4 ? "Comprou" : `Parou em: ${ETAPAS[c.etapa]}`);

function Caminho({ c, voltar, anterior, proximo }: { c: Cliente; voltar: () => void; anterior?: (() => void) | undefined; proximo?: (() => void) | undefined }) {
  return (
    <section className={caixa}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-h3">Visitante {c.id}{c.pedido ? ` · pedido ${c.pedido}` : ""}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botao} onClick={anterior} disabled={!anterior}>Anterior</button>
          <button type="button" className={botao} onClick={proximo} disabled={!proximo}>Próximo</button>
          <button type="button" className={`${botao} ${ativo}`} onClick={voltar}>Voltar à lista</button>
        </div>
      </div>
      <p className="mt-2 text-small">{ondeParou(c)}{c.valor !== null && c.etapa >= 4 ? ` · ${brl(c.valor)}` : ""}</p>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Numero titulo="Primeiro registro" valor={<span className="text-body">{hora(c.primeiro)}</span>} />
        <Numero titulo={c.tempoAteCompra !== null ? "Da chegada até comprar" : "Tempo na loja"} valor={<span className="text-body">{duracao(c.tempoAteCompra ?? c.tempoNaLoja)}</span>} />
        <Numero titulo="Anúncios clicados" valor={<span className="text-body">{c.anuncios.length || "nenhum"}</span>} />
        <Numero titulo="Compra desta pessoa" valor={<span className="text-body">{c.etapa < 4 ? "ainda não" : c.primeiraCompra === null ? "não dá para saber" : c.primeiraCompra ? "a primeira" : "já tinha comprado"}</span>} />
      </div>

      {c.anuncios.length > 0 && (
        <>
          <h3 className="mt-6 font-display text-h3">De qual anúncio veio</h3>
          <ul className="mt-2 grid gap-2">
            {c.anuncios.map((a, i) => (
              <li key={i} className="rounded-xl bg-black/20 p-3 text-small">
                <strong className="text-[#ffb3d1]">{a.anuncio}</strong>
                <div className={fraco}>{[hora(a.quando), a.campanha && `campanha ${a.campanha}`, a.origem].filter(Boolean).join(" · ")}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-6 font-display text-h3">Passo a passo</h3>
      <ol className="mt-2 grid gap-1">
        {c.passos.map((p, i) => (
          <li key={i} className="grid grid-cols-[2rem_1fr] gap-2 border-t border-white/10 py-2 text-small md:grid-cols-[2rem_7rem_12rem_1fr_9rem]">
            <span className={fraco}>{i + 1}</span>
            <span className={`tabular-nums ${fraco}`}>{hora(p.quando)}</span>
            <strong className="col-start-2 md:col-start-auto">{NOMES[p.tipo] ?? p.tipo}</strong>
            <span className="col-start-2 break-words md:col-start-auto">{[p.produto ? produtoNome(p.produto) : p.caminho, p.valor !== null ? brl(p.valor) : ""].filter(Boolean).join(" · ")}</span>
            <span className={`col-start-2 md:col-start-auto md:text-right ${fraco}`}>{p.depois === null ? "início" : `${duracao(p.depois)} depois`}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Gasto({ dias, painel }: { dias: number; painel: Painel }) {
  const chave = `vonix-painel-gasto-${dias}`;
  const [texto, setTexto] = useState("");
  useEffect(() => {
    try {
      setTexto(localStorage.getItem(chave) ?? "");
    } catch { /* sem armazenamento */ }
  }, [chave]);
  const gasto = Number(texto.replace(/\./g, "").replace(",", ".")) || 0;
  return (
    <Bloco titulo="Anúncios: está pagando?" ajuda="Escreva quanto gastou na Meta neste período. As contas saem na hora.">
      <label className="grid max-w-xs gap-1 text-small">
        Gasto com anúncios (R$)
        <input
          inputMode="decimal"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            try {
              localStorage.setItem(chave, e.target.value);
            } catch { /* sem armazenamento */ }
          }}
          placeholder="Ex.: 47,82"
          className="h-12 rounded-xl border border-white/20 bg-black/30 px-4 text-body"
        />
      </label>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Numero titulo="Cada R$ 1 voltou" valor={gasto ? brl(painel.faturamento / gasto) : "–"} nota="ROAS" />
        <Numero titulo="Cada venda custou" valor={gasto && painel.vendas ? brl(gasto / painel.vendas) : "–"} nota="CPA" />
        <Numero titulo="Sobra depois do anúncio" valor={gasto ? brl(painel.faturamento - gasto) : "–"} nota="antes de produto e frete" />
      </div>
    </Bloco>
  );
}

function Jornada() {
  const [password, setPassword] = useState("");
  const [dias, setDias] = useState(7);
  const [painel, setPainel] = useState<(Painel & { cortado?: boolean }) | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [aba, setAba] = useState<Aba>("painel");
  const [aberto, setAberto] = useState("");
  const [soEtapa, setSoEtapa] = useState(0);
  const [lido, setLido] = useState("");
  const [contarEste, setContarEste] = useState(false);

  const load = useCallback(
    async (d: number, silencioso = false) => {
      if (!silencioso) setLoading(true);
      try {
        const r = await getJornada({ data: { password, days: d } });
        if (r.ok) {
          setPainel(r.painel);
          setError("");
          setLido(new Date().toLocaleTimeString("pt-BR"));
        } else {
          setError(r.reason);
          if (!silencioso) setPainel(null);
        }
      } catch {
        setError("Falha ao carregar. Tente de novo.");
      }
      if (!silencioso) setLoading(false);
    },
    [password],
  );

  const aberta = painel !== null && !demo;
  useEffect(() => {
    if (!aberta) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(dias, true);
    }, 30_000);
    return () => clearInterval(t);
  }, [aberta, dias, load]);

  // Quem abre o painel é a equipe: este aparelho sai dos números, a menos que se peça o contrário.
  useEffect(() => {
    if (!aberta) return;
    try {
      localStorage.setItem(EQUIPE_KEY, contarEste ? "0" : "1");
    } catch { /* sem armazenamento */ }
  }, [aberta, contarEste]);

  const periodo = (d: number) => {
    setDias(d);
    setAberto("");
    if (demo) setPainel(painelDemonstracao(d));
    else void load(d);
  };
  const sair = () => {
    setPainel(null);
    setDemo(false);
    setPassword("");
    setAberto("");
    setAba("painel");
  };
  const abrir = (id: string) => {
    setAba("clientes");
    setAberto(id);
    window.scrollTo({ top: 0 });
  };

  const filtrados = painel?.clientes.filter((c) => c.etapa >= soEtapa) ?? [];
  const i = filtrados.findIndex((c) => c.id === aberto);
  const cliente = i >= 0 ? filtrados[i] : painel?.clientes.find((c) => c.id === aberto);

  return (
    <div className="min-h-screen bg-[#140d14] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <img src={LOGO} alt="Vonix Hair" className="h-10 w-auto rounded-lg bg-white p-1" />
            <h1 className="font-display text-h3">Jornada</h1>
          </div>
          {painel && <button type="button" onClick={sair} className={botao}>Sair</button>}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {!painel && (
          <div className="mx-auto mt-6 max-w-md">
            <h2 className="font-display text-h2">Sua loja em um painel</h2>
            <p className={`mt-2 ${fraco}`}>Vendas, anúncios e o caminho de cada visitante.</p>
            <form onSubmit={(e) => { e.preventDefault(); void load(dias); }} className={`mt-6 grid gap-4 ${caixa}`}>
              <label className="grid gap-1 text-small">
                Senha do painel
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="h-12 rounded-xl border border-white/20 bg-black/30 px-4 text-body" />
              </label>
              {error && <p role="alert" className="text-small text-red-300">{error}</p>}
              <button type="submit" disabled={loading || !password} className={botaoForte}>{loading ? "Carregando…" : "Entrar"}</button>
              <button type="button" onClick={() => { setDemo(true); setError(""); setPainel(painelDemonstracao(dias)); }} className={botao}>Ver exemplo (números inventados)</button>
            </form>
          </div>
        )}

        {painel && (
          <div className="grid gap-4 md:grid-cols-[13rem_1fr]">
            <nav aria-label="Seções do painel" className="flex gap-2 overflow-x-auto md:flex-col">
              {ABAS.map(([k, nome]) => (
                <button key={k} type="button" aria-current={aba === k ? "page" : undefined} onClick={() => { setAba(k); setAberto(""); }} className={`${botao} shrink-0 md:justify-start ${aba === k ? ativo : ""}`}>
                  {nome}
                </button>
              ))}
            </nav>

            <div className="grid min-w-0 content-start gap-4">
              {demo && <p role="status" className="rounded-xl bg-[#b8326e] p-3 text-center text-small font-semibold">EXEMPLO: todos os números são inventados, só para mostrar o painel.</p>}
              <div className="flex flex-wrap items-center gap-2">
                {PERIODOS.map(([d, nome]) => (
                  <button key={d} type="button" aria-pressed={dias === d} onClick={() => periodo(d)} className={`${botao} ${dias === d ? ativo : ""}`}>{nome}</button>
                ))}
                {!demo && <button type="button" onClick={() => void load(dias)} disabled={loading} className={botao}>{loading ? "Lendo…" : "Atualizar"}</button>}
                {!demo && <span className={`text-small ${fraco}`}>Lido às {lido}</span>}
              </div>
              {error && <p role="alert" className="text-small text-red-300">{error}</p>}
              {painel.cortado && <p className="text-small text-amber-200">Há mais registros do que o painel lê de uma vez. Escolha um período menor.</p>}

              {aba === "painel" && (
                <>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                    <Numero destaque titulo="Vendeu" valor={brl(painel.faturamento)} />
                    <Numero destaque titulo="Vendas pagas" valor={painel.vendas} nota={painel.vendas ? `média de ${brl(painel.ticket)}` : ""} />
                    <Numero titulo="Visitantes" valor={painel.visitantes} nota={`${painel.online} na loja agora`} />
                    <Numero titulo="De cada 100, compram" valor={(painel.conversao * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} />
                    <Numero titulo="Tempo médio na loja" valor={duracao(painel.tempoMedio)} />
                    <Numero titulo="Pix sem pagar" valor={painel.pendentes.length} nota="dá para recuperar" />
                  </div>
                  <Bloco titulo="Onde o cliente para" ajuda="Cada barra mostra quantas pessoas chegaram até ali."><Funil funil={painel.funil} /></Bloco>
                  {dias > 1 && <Bloco titulo="Dia a dia"><PorDia dias={painel.porDia} /></Bloco>}
                  <Gasto dias={dias} painel={painel} />
                  <Bloco titulo="Últimas vendas"><ListaVendas vendas={painel.pagos.slice(0, 6)} vazio="Nenhuma venda paga no período." abrir={abrir} /></Bloco>
                  <Bloco titulo="Produtos mais vistos">
                    {painel.produtos.length === 0 ? <Vazio>Ninguém viu produto no período.</Vazio> : (
                      <ul className="grid gap-2 text-small">
                        {painel.produtos.map((p) => (
                          <li key={p.produto} className="flex justify-between gap-3 border-t border-white/10 pt-2">
                            <span>{produtoNome(p.produto)}</span>
                            <span className="shrink-0 tabular-nums">{p.viram} viram · {p.carrinho} carrinho</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Bloco>
                </>
              )}

              {aba === "anuncios" && (
                <Bloco titulo="Qual anúncio traz o melhor cliente" ajuda={`A nota (0 a 100) sobe quando a visita vê produto, põe no carrinho, vai ao pagamento e compra. O selo só aparece com ${VISITAS_PARA_JULGAR} visitas ou mais.`}>
                  <Anuncios linhas={painel.anuncios} />
                </Bloco>
              )}

              {aba === "vendas" && (
                <>
                  <Bloco titulo={`Pix e pedidos sem pagar (${painel.pendentes.length})`} ajuda="Nome e telefone estão na Appmax, pelo número do pedido.">
                    <ListaVendas vendas={painel.pendentes} vazio="Nada pendente no período." abrir={abrir} />
                  </Bloco>
                  <Bloco titulo={`Vendas pagas (${painel.vendas})`}><ListaVendas vendas={painel.pagos} vazio="Nenhuma venda paga no período." abrir={abrir} /></Bloco>
                </>
              )}

              {aba === "clientes" && cliente && (
                <Caminho c={cliente} voltar={() => setAberto("")} anterior={i > 0 ? () => setAberto(filtrados[i - 1]!.id) : undefined} proximo={i >= 0 && i < filtrados.length - 1 ? () => setAberto(filtrados[i + 1]!.id) : undefined} />
              )}
              {aba === "clientes" && !cliente && (
                <Bloco titulo="Jornada do cliente" ajuda="Toque em uma pessoa para ver tudo o que ela fez.">
                  <div className="mb-3 flex flex-wrap gap-2">
                    {([[0, "Todos"], [2, "Puseram no carrinho"], [3, "Foram ao pagamento"], [4, "Compraram"]] as const).map(([e, nome]) => (
                      <button key={e} type="button" aria-pressed={soEtapa === e} onClick={() => setSoEtapa(e)} className={`${botao} ${soEtapa === e ? ativo : ""}`}>{nome}</button>
                    ))}
                  </div>
                  {filtrados.length === 0 ? <Vazio>Ninguém nesse filtro.</Vazio> : (
                    <ul className="grid gap-2">
                      {filtrados.map((c) => (
                        <li key={c.id + c.primeiro}>
                          <button type="button" onClick={() => setAberto(c.id)} className="grid w-full gap-1 rounded-xl border border-white/10 bg-black/20 p-3 text-left hover:border-[#e8b04b]/60">
                            <span className="flex flex-wrap items-center justify-between gap-2">
                              <strong>Visitante {c.id}</strong>
                              <span className={`rounded-full px-3 py-1 text-small ${c.etapa >= 4 ? "bg-emerald-500/25 text-emerald-200" : c.etapa >= 2 ? "bg-amber-500/25 text-amber-100" : "bg-white/10"}`}>{ondeParou(c)}</span>
                            </span>
                            <span className="text-small text-[#ffb3d1]">{c.anuncio}</span>
                            <span className={`text-small ${fraco}`}>{hora(c.ultimo)} · ficou {duracao(c.tempoNaLoja)} · {c.passos.length} {c.passos.length === 1 ? "passo" : "passos"}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Bloco>
              )}

              {!demo && (
                <label className={`flex items-center gap-2 text-small ${fraco}`}>
                  <input type="checkbox" checked={contarEste} onChange={(e) => setContarEste(e.target.checked)} />
                  Contar as visitas deste aparelho nos números
                </label>
              )}
              <p className={`text-small ${fraco}`}>Só aparece quem aceita o aviso de privacidade na loja. O painel não guarda nome, telefone nem CPF.</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
