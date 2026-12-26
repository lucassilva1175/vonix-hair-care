import { Link, useNavigate } from "@tanstack/react-router";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { type Filtros, type Opcoes, temFiltro } from "@/lib/resultados";
import { opcoesDosFiltros } from "@/lib/resultados.functions";
import { medir } from "@/lib/resultados-eventos";
import { Capa } from "./capa";
import { EnviarMaterial } from "./envio";
import { BarraDeFiltros } from "./filtros";
import {
  type Contexto,
  ContextoDaGaleria,
  guardarAncora,
  type Semente,
  useGaleria,
} from "./usar-galeria";

const GRADE =
  "grid grid-cols-2 gap-x-[12px] gap-y-[20px] min-[640px]:grid-cols-3 min-[640px]:gap-x-[16px] min-[960px]:grid-cols-4 min-[960px]:gap-x-[20px] min-[960px]:gap-y-[28px] min-[1200px]:grid-cols-5";
const botao =
  "inline-flex min-h-[48px] items-center justify-center rounded-full border border-foreground bg-background px-7 text-body font-medium disabled:opacity-60";

let opcoesLidas: { em: number; valor: Opcoes } | null = null;

const Reserva = () => (
  <ul aria-hidden="true" className={GRADE}>
    {Array.from({ length: 10 }, (_, i) => (
      <li key={i}>
        <span className="block aspect-[4/5] animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
        <span className="mt-2 block h-4 w-3/4 rounded bg-muted" />
      </li>
    ))}
  </ul>
);

export function Galeria({
  filtros,
  busca,
  semente,
  opcoesIniciais,
  children,
}: {
  filtros: Filtros;
  busca: string;
  semente: Semente;
  opcoesIniciais: Opcoes | null;
  children?: ReactNode;
}) {
  const nav = useNavigate();
  const g = useGaleria(filtros, busca, semente);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(opcoesIniciais);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (opcoes) {
      opcoesLidas = { em: Date.now(), valor: opcoes };
      return;
    }
    if (opcoesLidas && Date.now() - opcoesLidas.em < 300_000) return setOpcoes(opcoesLidas.valor);
    let vivo = true;
    void opcoesDosFiltros()
      .then((o) => {
        if (vivo) setOpcoes(o);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [opcoes]);
  // A galeria acerta sozinha a posição quando troca páginas; o ajuste automático do navegador somaria em dobro.
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.style.setProperty("overflow-anchor", "none");
    return () => void raiz.style.removeProperty("overflow-anchor");
  }, []);

  // Último pedido da pessoa. Quem digita e já toca num filtro não pode perder nem o texto nem o filtro.
  const pedida = useRef({ filtros, busca });
  useEffect(() => {
    pedida.current = { filtros, busca };
  }, [filtros, busca]);
  const ir = useCallback(
    (f: Filtros, b: string, trocarEntrada = false) => {
      pedida.current = { filtros: f, busca: b };
      void nav({
        to: "/resultados",
        search: f,
        state: b ? { busca: b } : {},
        replace: trocarEntrada,
        resetScroll: false,
      });
    },
    [nav],
  );
  const mudarFiltros = (f: Filtros) => {
    medir("filtrar", {
      tela: "galeria",
      filtros:
        Object.entries(f)
          .filter(([, v]) => v)
          .map(([k]) => k)
          .join("+") || "nenhum",
    });
    ir(f, pedida.current.busca);
  };
  const copiar = () => {
    const url = new URL("/resultados", window.location.origin);
    for (const [k, v] of Object.entries(filtros)) if (v) url.searchParams.set(k, v);
    // Só quem recebe o link vê o texto no endereço, e a página o tira dali assim que abre.
    if (busca) url.searchParams.set("busca", busca);
    navigator.clipboard.writeText(url.href.replace(/%2C/g, ",")).then(
      () => {
        toast.success("Link copiado");
        medir("compartilhar", { tela: "galeria", meio: "copiar" });
      },
      () => toast.error("Não deu para copiar o link."),
    );
  };

  const mais = async () => {
    const novos = await g.mover("mais");
    if (novos.length) setAviso(`Mais ${novos.length} publicações carregadas.`);
    // O botão pode sumir na última página: o foco segue para o primeiro item novo.
    if (novos[0])
      requestAnimationFrame(() => {
        if (!document.activeElement || document.activeElement === document.body) foco(novos[0]!.id);
      });
  };
  const foco = (id: string) =>
    document.querySelector<HTMLElement>(`[data-resultado="${CSS.escape(id)}"]`)?.focus();

  const { itens, mover, temMais, temAntes } = g;
  const contexto = useMemo<Contexto>(() => {
    const lugar = (id: string) => itens.findIndex((c) => c.id === id);
    return {
      itens,
      temVizinho: (id, passo) => {
        const i = lugar(id);
        return i >= 0 && (!!itens[i + passo] || (passo > 0 ? temMais : temAntes));
      },
      vizinho: async (id, passo) => {
        const i = lugar(id);
        if (i < 0) return null;
        const perto = itens[i + passo];
        if (perto) return perto.id;
        const r = await mover(passo > 0 ? "mais" : "antes");
        return (passo > 0 ? r[0] : r[r.length - 1])?.id ?? null;
      },
    };
  }, [itens, mover, temMais, temAntes]);

  const nadaPublicado =
    !g.trocando && g.total === 0 && !temFiltro(filtros) && !filtros.formato && !busca;
  const vazio = !g.trocando && !g.ocupado && !g.erro && itens.length === 0;
  return (
    <ContextoDaGaleria.Provider value={contexto}>
      <div className="container-site max-md:!px-[16px] pb-16 pt-5" data-testid="galeria">
        <nav aria-label="Caminho" className="text-small text-muted-foreground">
          <Link
            to="/"
            className="inline-flex min-h-[32px] items-center underline-offset-4 hover:underline"
          >
            Início
          </Link>{" "}
          <span aria-hidden="true">/</span> <span aria-current="page">Resultados</span>
        </nav>
        <div className="mb-5 mt-1 flex flex-wrap items-end justify-between gap-x-6">
          <div>
            <h1>Resultados reais</h1>
            <p className="text-body text-muted-foreground">Fotos e vídeos da comunidade Vonix</p>
          </div>
          <EnviarMaterial tela="galeria" comAviso={false} />
        </div>
        {!nadaPublicado && (
          <BarraDeFiltros
            filtros={filtros}
            busca={busca}
            opcoes={opcoes}
            total={g.total}
            onFiltros={mudarFiltros}
            onBusca={(b) => ir(pedida.current.filtros, b, true)}
            onLimpar={() => ir(filtros.ordem ? { ordem: filtros.ordem } : {}, "")}
            onCopiar={copiar}
          />
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {g.trocando || g.ocupado
            ? "Carregando publicações"
            : aviso || (g.total !== null ? `${g.total} publicações` : "")}
        </p>

        <div className="mt-6" aria-busy={!!g.ocupado}>
          {g.erro === "nova" ? (
            <div role="alert" className="grid justify-items-center gap-3 py-12 text-center">
              <p className="text-body">Não conseguimos carregar as publicações agora.</p>
              <button type="button" onClick={g.tentar} className={botao}>
                Tentar novamente
              </button>
            </div>
          ) : itens.length === 0 && (g.trocando || g.ocupado) ? (
            <Reserva />
          ) : vazio ? (
            <div className="grid justify-items-center gap-3 py-12 text-center">
              {nadaPublicado ? (
                <>
                  <p className="text-name font-medium">Ainda não há publicações por aqui</p>
                  <EnviarMaterial tela="galeria" />
                </>
              ) : (
                <>
                  <p className="text-name font-medium">
                    Não encontramos resultados com esses filtros
                  </p>
                  <button type="button" onClick={() => ir({}, "")} className={botao}>
                    Limpar filtros
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {temAntes && (
                <div className="mb-6 text-center">
                  <button
                    type="button"
                    disabled={!!g.ocupado}
                    onClick={() => void g.mover("antes")}
                    className={botao}
                  >
                    {g.ocupado === "antes" ? "Carregando…" : "Ver anteriores"}
                  </button>
                </div>
              )}
              <ul
                className={`${GRADE} transition-opacity motion-reduce:transition-none ${g.trocando ? "pointer-events-none opacity-40" : ""}`}
              >
                {itens.map((c, i) => (
                  <li
                    key={c.id}
                    aria-setsize={g.total ?? -1}
                    aria-posinset={g.posicaoInicial + i + 1}
                    // 24 não divide por 5 colunas: sem isto, tirar uma página de cima trocaria todo mundo de coluna.
                    {...(i === 0 && g.posicaoInicial
                      ? {
                          style: { "--coluna": (g.posicaoInicial % 5) + 1 } as CSSProperties,
                          className: "min-[1200px]:[grid-column-start:var(--coluna)]",
                        }
                      : {})}
                  >
                    <Capa
                      c={c}
                      daGrade
                      busca={busca}
                      filtros={filtros}
                      sizes="(min-width: 1400px) 250px, (min-width: 1200px) 19vw, (min-width: 960px) 23vw, (min-width: 640px) 31vw, 46vw"
                      onAbrir={() => {
                        guardarAncora(c.id);
                        medir("abrir_midia", {
                          id: c.id,
                          posicao: g.posicaoInicial + i + 1,
                          formato: c.formato,
                          tela: "galeria",
                        });
                      }}
                      onFalha={g.falhou}
                    />
                  </li>
                ))}
              </ul>
              {(temMais || g.erro) && (
                <div className="mt-8 grid justify-items-center gap-3 text-center">
                  {g.erro && (
                    <p role="alert" className="text-body">
                      A conexão falhou. O que já estava na tela continua aqui.
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={!!g.ocupado}
                    onClick={() => void (g.erro === "antes" ? g.mover("antes") : mais())}
                    className={botao}
                  >
                    {g.ocupado === "mais"
                      ? "Carregando…"
                      : g.erro
                        ? "Tentar novamente"
                        : "Carregar mais"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {children}
    </ContextoDaGaleria.Provider>
  );
}
