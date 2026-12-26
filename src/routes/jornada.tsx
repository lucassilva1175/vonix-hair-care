import { createFileRoute, Link } from "@tanstack/react-router";
import {
  MessageCircle,
  Activity,
  ChevronsLeft,
  ChevronsRight,
  Flame,
  FlaskConical,
  Gauge,
  Landmark,
  Images,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  Plug,
  Route as Caminhos,
  Settings,
  ShoppingBag,
  Target,
  Workflow,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LOGO } from "@/components/site";
import { Cenario } from "@/components/painel/cenario";
import { Dashboard, REGRAS_INICIAIS, type Dados } from "@/components/painel/dashboard";
import { Financeiro, TelaMetas, TelaRegras } from "@/components/painel/financeiro";
import { Caminho, ListaClientes } from "@/components/painel/jornada-cliente";
import {
  ativo,
  Bloco,
  botao,
  botaoForte,
  campo,
  ehMeta,
  fraco,
  guardado,
  guardar,
  neon,
  numero,
  plataforma,
  produtoNome,
  useGuardado,
  Vazio,
} from "@/components/painel/pecas";
import { Recuperar } from "@/components/painel/recuperar";
import { PedidoDoCaminho } from "@/components/painel/pedido-do-caminho";
import { Configuracoes, Integracoes, Uso } from "@/components/painel/sistema";
import type { Recuperacao } from "@/lib/recuperar.server";
import {
  Campanhas,
  Eventos,
  MapaDeCalor,
  Produtos,
  TestesAB,
  Vendas,
} from "@/components/painel/telas";
import { useNovas } from "@/components/painel/vendas";
import { EQUIPE_KEY } from "@/lib/jornada";
import { getJornada } from "@/lib/jornada.functions";
import type { GastoMeta } from "@/lib/meta-gasto.server";
import type { Ligacoes } from "@/lib/painel-integracoes.server";
import type { GastoTiktok } from "@/lib/tiktok-ads.server";
import type { LeiturasLojas } from "@/lib/vendas-lojas.server";
import { custosDemonstracao, gastoDemonstracao, totalMetaDemonstracao, painelDemonstracao, caminhoDemonstracao, recuperarDemonstracao } from "@/lib/painel-demo";
import { calcular, CUSTOS_VAZIOS, METAS_INICIAIS } from "@/lib/painel-financas";
import { diaBR, diasSemRegistro, type Filtro, type Painel } from "@/lib/painel-metricas";

export const Route = createFileRoute("/jornada")({
  head: () => ({
    meta: [{ title: "Vonix Jornada" }, { name: "robots", content: "noindex,nofollow" }],
  }),
  component: Jornada,
});

const PERIODOS = [
  [1, "Hoje (24 h)"],
  [7, "7 dias"],
  [30, "30 dias"],
  [90, "90 dias"],
] as const;
const ABAS = [
  ["painel", "Dashboard", LayoutDashboard],
  ["anuncios", "Campanhas", Megaphone],
  ["vendas", "Vendas", ShoppingBag],
  ["recuperar", "Recuperar vendas", MessageCircle],
  ["produtos", "Produtos", Package],
  ["eventos", "Eventos", Activity],
  ["clientes", "Jornada do cliente", Caminhos],
  ["calor", "Mapa de calor", Flame],
  ["ab", "Testes A/B", FlaskConical],
  ["integracoes", "Integrações", Plug],
  ["financeiro", "Financeiro", Landmark],
  ["regras", "Regras e automações", Workflow],
  ["metas", "Metas", Target],
  ["uso", "Uso e limites", Gauge],
  ["config", "Configurações", Settings],
] as const;
type Aba = (typeof ABAS)[number][0];

const CRACHA_KEY = "vonix-painel-entrada";
const VISTA_KEY = "vonix-painel-vista";
const MENU_KEY = "vonix-painel-menu";

type Lido = Painel & {
  cortado?: boolean;
  registroDesde?: string;
  gastoMeta?: GastoMeta | null;
  gastoAviso?: string;
  gastoTotalMeta?: number | null;
  ga4?: import("@/lib/analytics-ga4.server").LeituraGa4;
  ligacoes?: Ligacoes;
  recuperar?: Recuperacao;
  blingAutorizar?: string;
  gastoTiktok?: GastoTiktok | null;
  tiktokAviso?: string;
  tiktokAutorizar?: string;
  lojas?: LeiturasLojas;
  recorte?: string;
};

/** Gasto escrito à mão, para quando a Meta não responde. */
function useGastoManual(dias: number) {
  const chave = `vonix-painel-gasto-${dias}`;
  const [texto, setTexto] = useState("");
  useEffect(() => setTexto(guardado(chave)), [chave]);
  const mudar = (v: string) => {
    setTexto(v);
    guardar(chave, v);
  };
  return { texto, mudar, valor: numero(texto) };
}

const NOME_INICIAL = { nome: "" };
const EXEMPLO_CUSTOS = custosDemonstracao();

function Jornada() {
  const [password, setPassword] = useState("");
  const [dias, setDias] = useState(7);
  const [filtro, setFiltro] = useState<Filtro>({});
  const [painel, setPainel] = useState<Lido | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [aba, setAba] = useState<Aba>("painel");
  const [aberto, setAberto] = useState("");
  const [soEtapa, setSoEtapa] = useState(0);
  const [lido, setLido] = useState("");
  const [contarEste, setContarEste] = useState(false);
  const [entrando, setEntrando] = useState(true);
  const [recolhido, setRecolhido] = useState(false);
  const leitura = useRef(0);
  const manual = useGastoManual(dias);
  const [custos, salvarCustos] = useGuardado(
    "vonix-painel-custos",
    CUSTOS_VAZIOS,
    demo && EXEMPLO_CUSTOS,
  );
  const [metas, salvarMetas] = useGuardado("vonix-painel-metas", METAS_INICIAIS);
  const [regras, salvarRegras] = useGuardado("vonix-painel-regras", REGRAS_INICIAIS);
  const [ajustes, salvarAjustes] = useGuardado("vonix-painel-ajustes", NOME_INICIAL);

  const vendasVivas = painel
    ? [...painel.pagos, ...painel.pendentes]
        .sort((a, b) => b.quando.localeCompare(a.quando))
        .slice(0, 12)
    : [];
  const { novas, som, mudarSom } = useNovas(vendasVivas, demo ? "" : (painel?.recorte ?? ""));

  const load = useCallback(
    async (d: number, f: Filtro, silencioso = false) => {
      if (!silencioso) setLoading(true);
      const minha = ++leitura.current;
      try {
        const r = await getJornada({
          data: {
            password,
            cracha: guardado(CRACHA_KEY),
            days: d,
            ...(f.origem ? { origem: f.origem } : {}),
            ...(f.produto ? { produto: f.produto } : {}),
          },
        });
        if (minha !== leitura.current) return; // saiu ou pediu outra coisa enquanto lia
        if (r.ok) {
          guardar(CRACHA_KEY, r.cracha);
          setPassword("");
          setPainel({ ...r.painel, recorte: `${d}|${f.origem ?? ""}|${f.produto?.id ?? ""}` });
          setError("");
          setLido(new Date().toLocaleTimeString("pt-BR"));
        } else {
          setError(r.reason);
          if ("entrar" in r) {
            guardar(CRACHA_KEY, "");
            setPainel(null);
          }
        }
      } catch {
        if (minha !== leitura.current) return;
        setError("Falha ao carregar. Tente de novo.");
      }
      setLoading(false);
    },
    [password],
  );

  // Ao atualizar a tela: volta para a mesma seção e período, sem pedir a senha de novo.
  useEffect(() => {
    const [secao, periodoSalvo] = guardado(VISTA_KEY).split(":");
    const d = PERIODOS.some(([n]) => n === Number(periodoSalvo)) ? Number(periodoSalvo) : 7;
    if (ABAS.some(([k]) => k === secao)) setAba(secao as Aba);
    setDias(d);
    setRecolhido(guardado(MENU_KEY) === "1");
    if (!guardado(CRACHA_KEY)) return setEntrando(false);
    void load(d, {}).finally(() => setEntrando(false));
    // Só na abertura da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (painel && !demo) guardar(VISTA_KEY, `${aba}:${dias}`);
  }, [painel, demo, aba, dias]);

  const aberta = painel !== null && !demo;
  useEffect(() => {
    if (!aberta) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(dias, filtro, true);
    }, 30_000);
    return () => clearInterval(t);
  }, [aberta, dias, filtro, load]);

  // Quem abre o painel é a equipe: este aparelho sai dos números, a menos que se peça o contrário.
  useEffect(() => {
    if (aberta) guardar(EQUIPE_KEY, contarEste ? "0" : "1");
  }, [aberta, contarEste]);

  const recortar = (d: number, f: Filtro) => {
    setDias(d);
    setFiltro(f);
    setAberto("");
    if (demo) setPainel(painelDemonstracao(d, Date.now(), f));
    else void load(d, f);
  };
  const exemplo = () => {
    setDemo(true);
    setError("");
    setFiltro({});
    setPainel(painelDemonstracao(dias));
  };
  const sair = () => {
    leitura.current++;
    if (!demo) guardar(CRACHA_KEY, "");
    setLoading(false);
    setError("");
    setPainel(null);
    setDemo(false);
    setFiltro({});
    setPassword("");
    setAberto("");
    setAba("painel");
  };
  const ir = (k: Aba) => {
    setAba(k);
    setAberto("");
    window.scrollTo?.({ top: 0 });
  };
  const abrir = (id: string) => {
    setSoEtapa(0);
    ir("clientes");
    setAberto(id);
  };

  let dados: Dados | null = null;
  let meta: GastoMeta | null = null;
  if (painel) {
    meta = demo ? gastoDemonstracao(dias) : (painel.gastoMeta ?? null);
    const total = meta ? meta.total : manual.valor > 0 ? manual.valor : null;
    // A Meta não separa o gasto por produto da loja; fora da Meta não há gasto conhecido.
    const gasto = filtro.produto ? null : filtro.origem && !ehMeta(filtro.origem) ? 0 : total;
    const porAnuncio = filtro.produto ? null : (meta?.porAnuncio ?? null);
    dados = {
      painel,
      dias,
      gasto,
      porAnuncio,
      fin: calcular(painel.base, custos, gasto, dias),
      custos,
      metas,
      regras,
    };
  }

  const semRegistro =
    !demo && dados?.gasto && painel?.registroDesde !== undefined
      ? diasSemRegistro(painel.registroDesde, dias)
      : 0;
  const comeco = painel?.registroDesde ? diaBR(Date.parse(painel.registroDesde)) : "";

  const filtrados = painel?.clientes.filter((c) => c.etapa >= soEtapa) ?? [];
  const i = filtrados.findIndex((c) => c.id === aberto);
  const cliente = i >= 0 ? filtrados[i] : painel?.clientes.find((c) => c.id === aberto);
  const doCaminho = demo
    ? caminhoDemonstracao(painel?.clientes ?? [])
    : (painel?.recuperar?.pedidos ?? []);
  const visitas = new Set(painel?.clientes.map((c) => c.id));
  // Quem comprou sem aceitar o aviso não tem passos, mas não pode sumir da tela.
  const semVisita = doCaminho.filter(
    (p) => !visitas.has(p.visita) && Date.parse(p.quando) >= Date.now() - dias * 86_400_000,
  );
  const produtos = [
    ...new Set([
      ...(painel?.opcoes.produtos ?? []),
      ...(filtro.produto ? [filtro.produto.id] : []),
    ]),
  ];
  const origens = [
    ...new Set([...(painel?.opcoes.origens ?? []), ...(filtro.origem ? [filtro.origem] : [])]),
  ];

  return (
    <div className="relative isolate min-h-screen bg-[#0a0314] bg-[radial-gradient(60rem_40rem_at_0%_0%,rgba(123,60,255,.35),transparent),radial-gradient(50rem_40rem_at_100%_10%,rgba(255,62,165,.22),transparent)] text-white [color-scheme:dark]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-[70vh] opacity-40 [mask-image:linear-gradient(transparent,black_55%)]"
      >
        <Cenario className="h-full w-full" />
      </div>

      {!painel && (
        <main className="mx-auto grid min-h-screen max-w-3xl content-center gap-5 px-4 py-8">
          {entrando ? (
            <p role="status" className="text-center">
              Abrindo seu painel…
            </p>
          ) : (
            <>
              <div className={`${neon} overflow-hidden`}>
                <Cenario className="h-44 w-full sm:h-60" />
              </div>
              <div className="flex items-center gap-3">
                <img src={LOGO} alt="Vonix Hair" className="h-12 w-auto rounded-lg bg-white p-1" />
                <div>
                  <h1 className="font-display text-h2">Central de comando</h1>
                  <p className={`text-small ${fraco}`}>
                    Vendas, anúncios, dinheiro e o caminho de cada visitante.
                  </p>
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void load(dias, {});
                }}
                className={`${neon} grid gap-4 p-5`}
              >
                <label className="grid gap-1 text-small">
                  Senha do painel
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    className={campo}
                  />
                </label>
                {error && (
                  <p role="alert" className="text-small text-[#ffb3bf]">
                    {error}
                  </p>
                )}
                <button type="submit" disabled={loading || !password} className={botaoForte}>
                  {loading ? "Carregando…" : "Entrar"}
                </button>
                <button type="button" onClick={exemplo} className={botao}>
                  Ver exemplo (números inventados)
                </button>
              </form>
            </>
          )}
        </main>
      )}

      {painel && dados && (
        <div
          className={`grid md:min-h-screen ${recolhido ? "md:grid-cols-[4.75rem_1fr]" : "md:grid-cols-[16rem_1fr]"}`}
        >
          <aside className="min-w-0 border-b border-white/10 bg-[#0d0420]/85 backdrop-blur-xl md:sticky md:top-0 md:h-screen md:overflow-y-auto md:border-b-0 md:border-r md:border-r-[#ff3ea5]/40 md:shadow-[8px_0_40px_-22px_#ff3ea5]">
            <div className="flex items-center justify-between gap-2 p-3">
              <img
                src={LOGO}
                alt="Vonix Hair"
                className={`h-10 w-auto rounded-lg bg-white p-1 ${recolhido ? "md:hidden" : ""}`}
              />
              <button
                type="button"
                aria-label={recolhido ? "Abrir menu" : "Recolher menu"}
                onClick={() => {
                  setRecolhido(!recolhido);
                  guardar(MENU_KEY, recolhido ? "" : "1");
                }}
                className={`${botao} px-3 max-md:!hidden`}
              >
                {recolhido ? (
                  <ChevronsRight className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <nav
              aria-label="Seções do painel"
              className="flex gap-2 overflow-x-auto px-3 pb-3 md:flex-col"
            >
              {ABAS.map(([k, nome, Icone]) => (
                <button
                  key={k}
                  type="button"
                  aria-label={nome}
                  title={nome}
                  aria-current={aba === k ? "page" : undefined}
                  onClick={() => ir(k)}
                  className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl border px-3 text-left text-small font-semibold transition hover:border-[#22d3ee] hover:shadow-[0_0_18px_-6px_#22d3ee] ${aba === k ? ativo : "border-transparent"} ${recolhido ? "md:justify-center" : ""}`}
                >
                  <Icone className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className={recolhido ? "md:hidden" : ""}>{nome}</span>
                </button>
              ))}
              <Link
                to="/admin/resultados"
                aria-label="Resultados reais"
                title="Resultados reais"
                className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl border border-transparent px-3 text-left text-small font-semibold transition hover:border-[#22d3ee] ${recolhido ? "md:justify-center" : ""}`}
              >
                <Images className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className={recolhido ? "md:hidden" : ""}>Resultados reais</span>
              </Link>
            </nav>
          </aside>

          <main className="grid min-w-0 content-start gap-4 p-3 md:p-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="bg-gradient-to-r from-[#ff3ea5] via-[#ffb35c] to-[#22d3ee] bg-clip-text font-display text-h2 font-bold text-transparent">
                  {ABAS.find(([k]) => k === aba)![1]}
                </h1>
                <p className={`text-small ${fraco}`}>{demo ? "Modo exemplo" : `Lido às ${lido}`}</p>
              </div>
              <div className="flex gap-2">
                {!demo && (
                  <button
                    type="button"
                    onClick={() => void load(dias, filtro)}
                    disabled={loading}
                    className={botao}
                  >
                    {loading ? "Lendo…" : "Atualizar"}
                  </button>
                )}
                <button type="button" onClick={sair} className={`${botao} gap-2`}>
                  <LogOut className="h-4 w-4" aria-hidden="true" /> Sair
                </button>
              </div>
            </header>
            {demo && (
              <p
                role="status"
                className="rounded-xl bg-gradient-to-r from-[#ff3ea5] to-[#ff9a3c] p-3 text-center text-small font-semibold text-[#16051f]"
              >
                EXEMPLO: todos os números, gastos e custos são inventados, só para mostrar o painel.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {PERIODOS.map(([d, nome]) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={dias === d}
                  onClick={() => recortar(d, filtro)}
                  className={`${botao} ${dias === d ? ativo : ""}`}
                >
                  {nome}
                </button>
              ))}
              <select
                aria-label="Produto"
                value={filtro.produto?.id ?? ""}
                onChange={(e) =>
                  recortar(dias, {
                    ...filtro,
                    produto: e.target.value
                      ? { id: e.target.value, nome: produtoNome(e.target.value) }
                      : undefined,
                  })
                }
                className={`${campo} !w-auto max-w-full`}
              >
                <option value="">Todos os produtos</option>
                {produtos.map((p) => (
                  <option key={p} value={p}>
                    {produtoNome(p)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Plataforma"
                value={filtro.origem ?? ""}
                onChange={(e) => recortar(dias, { ...filtro, origem: e.target.value || undefined })}
                className={`${campo} !w-auto max-w-full`}
              >
                <option value="">Todas as plataformas</option>
                {origens.map((o) => (
                  <option key={o} value={o}>
                    {plataforma(o)}
                  </option>
                ))}
              </select>
              <select aria-label="Conta de anúncios" className={`${campo} !w-auto max-w-full`}>
                <option>Conta: BM- Vonix Hair</option>
              </select>
            </div>
            {filtro.produto && (
              <p className="text-small text-[#ffd0a3]">
                A Meta não separa o gasto por produto da loja: investimento, ROAS e lucro ficam em
                branco neste filtro.
              </p>
            )}
            {error && (
              <p role="alert" className="text-small text-[#ffb3bf]">
                {error}
              </p>
            )}
            {semRegistro > 0 && (
              <p
                role="status"
                className="rounded-xl border border-[#ff9a3c] bg-[#ff9a3c]/15 p-3 text-small"
              >
                <strong>Atenção ao lucro:</strong>{" "}
                {comeco
                  ? `o painel só registra vendas desde ${comeco.slice(8)}/${comeco.slice(5, 7)}, e o gasto com anúncios deste período inclui ${semRegistro} dia(s) de antes.`
                  : "o painel ainda não tem registro de vendas, e o gasto com anúncios cobre o período todo."}{" "}
                Por isso lucro, ROAS, ROI e CPA parecem piores do que são.
              </p>
            )}
            {painel.cortado && (
              <p className="text-small text-[#ffd0a3]">
                Há mais registros do que o painel lê de uma vez. Escolha um período menor.
              </p>
            )}

            <div
              key={aba}
              className="grid min-w-0 content-start gap-4 animate-in fade-in duration-300"
            >
              {aba === "painel" && (
                <Dashboard
                  dados={dados}
                  totalMeta={demo ? totalMetaDemonstracao : (painel.gastoTotalMeta ?? null)}
                  nome={ajustes.nome}
                  vivo={{ vendas: vendasVivas, novas, som, mudarSom, abrir }}
                  lojas={demo ? null : (painel.lojas ?? null)}
                  filtrado={!!(filtro.produto || filtro.origem)}
                />
              )}
              {aba === "anuncios" && (
                <Campanhas filtrado={!!(filtro.produto || filtro.origem)}
                  dados={dados}
                  manual={manual}
                  meta={meta}
                  aviso={painel.gastoAviso ?? ""}
                  ga4={demo ? undefined : painel.ga4}
                  tiktok={demo ? null : (painel.gastoTiktok ?? null)}
                  tiktokAviso={demo ? "" : (painel.tiktokAviso ?? "")}
                />
              )}
              {aba === "vendas" && (
                <Vendas
                  painel={painel}
                  abrir={abrir}
                  lojas={demo ? null : (painel.lojas ?? null)}
                  filtrado={!!(filtro.produto || filtro.origem)}
                />
              )}
              {aba === "produtos" && <Produtos dados={dados} />}
              {aba === "eventos" && <Eventos painel={painel} abrir={abrir} />}
              {aba === "clientes" && cliente && (
                <Caminho
                  c={cliente}
                  pedidos={doCaminho.filter((p) => p.visita === cliente.id)}
                  demo={demo}
                  voltar={() => setAberto("")}
                  anterior={i > 0 ? () => setAberto(filtrados[i - 1]!.id) : undefined}
                  proximo={
                    i >= 0 && i < filtrados.length - 1
                      ? () => setAberto(filtrados[i + 1]!.id)
                      : undefined
                  }
                />
              )}
              {aba === "clientes" && !cliente && (
                <Bloco
                  titulo="Jornada do cliente"
                  ajuda="Toque em uma pessoa para ver o passo a passo dela."
                >
                  <div className="mb-3 flex flex-wrap gap-2">
                    {(
                      [
                        [0, "Todos"],
                        [2, "Puseram no carrinho"],
                        [3, "Foram ao pagamento"],
                        [4, "Compraram"],
                      ] as const
                    ).map(([e, nome]) => (
                      <button
                        key={e}
                        type="button"
                        aria-pressed={soEtapa === e}
                        onClick={() => setSoEtapa(e)}
                        className={`${botao} ${soEtapa === e ? ativo : ""}`}
                      >
                        {nome}
                      </button>
                    ))}
                  </div>
                  {filtrados.length === 0 ? (
                    <Vazio>Ninguém nesse filtro.</Vazio>
                  ) : (
                    <ListaClientes clientes={filtrados} abrir={setAberto} pedidos={doCaminho} />
                  )}
                </Bloco>
              )}
              {aba === "clientes" && !cliente && semVisita.length > 0 && (
                <Bloco
                  titulo="Pedidos sem passos ligados"
                  ajuda="A pessoa não aceitou o aviso de privacidade (ou usou outro aparelho): temos o pedido, não o caminho."
                >
                  <div className="grid gap-3 lg:grid-cols-2">
                    {semVisita.map((p) => (
                      <PedidoDoCaminho key={p.pedido || p.whatsapp + p.quando} p={p} demo={demo} />
                    ))}
                  </div>
                </Bloco>
              )}
              {aba === "calor" && <MapaDeCalor painel={painel} />}
              {aba === "recuperar" && (
                <Recuperar
                  pessoas={demo ? recuperarDemonstracao() : (painel.recuperar?.pessoas ?? [])}
                  ligado={painel.recuperar?.ligado ?? false}
                  demo={demo}
                />
              )}
              {aba === "ab" && <TestesAB painel={painel} />}
              {aba === "integracoes" && (
                <Integracoes
                  painel={painel}
                  ligacoes={painel.ligacoes}
                  ga4={painel.ga4}
                  blingAutorizar={painel.blingAutorizar}
                  meta={meta}
                  aviso={painel.gastoAviso ?? ""}
                  tiktok={painel.gastoTiktok ?? null}
                  tiktokAviso={painel.tiktokAviso ?? ""}
                  tiktokAutorizar={painel.tiktokAutorizar}
                  lido={lido}
                  demo={demo}
                />
              )}
              {aba === "financeiro" && (
                <Financeiro dados={dados} salvarCustos={salvarCustos} demo={demo} />
              )}
              {aba === "regras" && <TelaRegras dados={dados} salvar={salvarRegras} />}
              {aba === "metas" && <TelaMetas dados={dados} salvar={salvarMetas} />}
              {aba === "uso" && <Uso painel={painel} cortado={Boolean(painel.cortado)} />}
              {aba === "config" && (
                <Configuracoes
                  nome={ajustes.nome}
                  salvarNome={(nome) => salvarAjustes({ nome })}
                  som={som}
                  mudarSom={mudarSom}
                  contar={contarEste}
                  mudarContar={setContarEste}
                  demo={demo}
                />
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
