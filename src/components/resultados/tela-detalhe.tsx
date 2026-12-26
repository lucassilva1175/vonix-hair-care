import * as Dialogo from "@radix-ui/react-dialog";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import { type Detalhe, type Filtros, midia } from "@/lib/resultados";
import { verResultado } from "@/lib/resultados.functions";
import { medir } from "@/lib/resultados-eventos";
import { ContextoDoDetalhe, Indisponivel, MidiaDoDetalhe, ProdutosDoDetalhe } from "./detalhe";
import { ContextoDaGaleria, guardarAncora } from "./usar-galeria";

type Lido = { id: string; d: Detalhe | null; falhou?: boolean };
/** Lê a publicação na hora de abrir, sem guardar cópia: o que foi retirado não reaparece. */
function useDetalhe(id: string, inicial: Detalhe | null) {
  const [lido, setLido] = useState<Lido | null>(inicial?.id === id ? { id, d: inicial } : null);
  const [vez, setVez] = useState(0);
  const pronto = lido?.id === id && !lido.falhou;
  useEffect(() => {
    if (pronto) return;
    const parar = new AbortController();
    verResultado({ data: { id }, signal: parar.signal }).then(
      (d) => {
        if (!parar.signal.aborted) setLido({ id, d });
      },
      () => {
        if (!parar.signal.aborted) setLido({ id, d: null, falhou: true });
      },
    );
    return () => parar.abort();
  }, [id, vez]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    lido: lido?.id === id ? lido : null,
    tentar: () => {
      setLido(null);
      setVez((v) => v + 1);
    },
  };
}

const Falhou = ({ tentar }: { tentar: () => void }) => (
  <div role="alert" className="grid justify-items-center gap-3 px-4 py-16 text-center">
    <p className="text-body">Não conseguimos abrir esta publicação agora.</p>
    <button
      type="button"
      onClick={tentar}
      className="min-h-[48px] rounded-full bg-foreground px-6 text-body font-medium text-background"
    >
      Tentar novamente
    </button>
  </div>
);

/** Endereço aberto direto (link recebido, página atualizada): página inteira, sem depender da galeria. */
export function DetalhePagina({
  id,
  inicial,
  filtros,
}: {
  id: string;
  inicial: Detalhe | null;
  filtros: Filtros;
}) {
  const { lido, tentar } = useDetalhe(id, inicial);
  const d = lido?.d;
  const visto = d?.id;
  useEffect(() => {
    if (visto) medir("abrir_midia", { id: visto, tela: "link" }, `link:${visto}`);
  }, [visto]);
  return (
    <div className="container-site max-md:!px-[16px] pb-16 pt-5" data-testid="detalhe-pagina">
      <nav aria-label="Caminho" className="mb-4 text-small text-muted-foreground">
        <Link to="/" className="inline-flex min-h-[32px] items-center hover:underline">
          Início
        </Link>{" "}
        <span aria-hidden="true">/</span>{" "}
        <Link to="/resultados" className="inline-flex min-h-[32px] items-center hover:underline">
          Resultados
        </Link>
      </nav>
      {lido?.falhou ? (
        <Falhou tentar={tentar} />
      ) : lido && !d ? (
        <Indisponivel />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
            <div className="grid min-h-[320px] place-items-center overflow-hidden rounded-xl bg-muted lg:h-[min(78vh,760px)]">
              {d ? (
                <MidiaDoDetalhe key={d.id} d={d} />
              ) : (
                <span role="status" className="text-body">
                  Carregando…
                </span>
              )}
            </div>
            {d && (
              <div className="grid content-start gap-5">
                <ContextoDoDetalhe d={d} titulo="h1" />
                <ProdutosDoDetalhe d={d} />
              </div>
            )}
          </div>
          <p className="mt-10 text-center">
            <Link
              to="/resultados"
              search={filtros}
              className="inline-flex min-h-[48px] items-center rounded-full border border-foreground px-7 text-body font-medium"
            >
              Ver todos os resultados
            </Link>
          </p>
        </>
      )}
    </div>
  );
}

const seta =
  "grid h-[44px] w-[44px] place-items-center rounded-full border border-border bg-background/95 disabled:opacity-35";

/** Aberto a partir da grade: por cima dela no computador, tela cheia no celular. Voltar fecha. */
export function DetalheDialogo({
  id,
  filtros,
  busca,
  daGrade,
}: {
  id: string;
  filtros: Filtros;
  busca: string;
  daGrade: () => boolean;
}) {
  const g = useContext(ContextoDaGaleria)!;
  const nav = useNavigate();
  const router = useRouter();
  const { lido, tentar } = useDetalhe(id, null);
  const [indo, setIndo] = useState(false);
  const cartao = g.itens.find((c) => c.id === id);
  const d = lido?.d;
  useEffect(() => guardarAncora(id), [id]);

  const fechar = () =>
    daGrade()
      ? router.history.back()
      : void nav({
          to: "/resultados",
          search: filtros,
          state: busca ? { busca } : {},
          resetScroll: false,
        });
  const andar = async (passo: 1 | -1) => {
    if (indo || !g.temVizinho(id, passo)) return;
    setIndo(true);
    const outro = await g.vizinho(id, passo);
    setIndo(false);
    if (!outro) return;
    medir("abrir_midia", { id: outro, tela: "detalhe" });
    // Troca a entrada do histórico: um Voltar só fecha, não importa quantos itens foram vistos.
    void nav({
      to: "/resultados/$id",
      params: { id: outro },
      search: filtros,
      state: { grade: daGrade(), ...(busca ? { busca } : {}) },
      replace: true,
      resetScroll: false,
    });
  };
  return (
    <Dialogo.Root
      open
      onOpenChange={(a) => {
        if (!a) fechar();
      }}
    >
      <Dialogo.Portal>
        <Dialogo.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <Dialogo.Content
          aria-describedby={undefined}
          data-testid="detalhe-dialogo"
          onKeyDown={(e) => {
            if ((e.target as HTMLElement).closest("video, input, select, textarea")) return;
            if (e.key === "ArrowRight") void andar(1);
            if (e.key === "ArrowLeft") void andar(-1);
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            const alvo = document.querySelector<HTMLElement>(
              `[data-resultado="${CSS.escape(id)}"]`,
            );
            alvo?.focus({ preventScroll: true });
            const r = alvo?.getBoundingClientRect();
            if (r && (r.top < 70 || r.bottom > innerHeight))
              alvo?.scrollIntoView({ block: "center" });
          }}
          className="vx-loja fixed inset-0 z-50 flex flex-col bg-background font-sans text-foreground outline-none lg:inset-auto lg:left-1/2 lg:top-1/2 lg:h-[min(88vh,800px)] lg:w-[min(94vw,1120px)] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:overflow-hidden lg:rounded-2xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-[12px] pb-1.5 pt-[max(6px,env(safe-area-inset-top))]">
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Publicação anterior"
                disabled={indo || !g.temVizinho(id, -1)}
                onClick={() => void andar(-1)}
                className={seta}
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Próxima publicação"
                disabled={indo || !g.temVizinho(id, 1)}
                onClick={() => void andar(1)}
                className={seta}
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <Dialogo.Close aria-label="Fechar" className={seta}>
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialogo.Close>
          </div>
          {!d && <Dialogo.Title className="sr-only">Publicação da galeria</Dialogo.Title>}
          {lido?.falhou ? (
            <Falhou tentar={tentar} />
          ) : lido && !d ? (
            <Indisponivel titulo="h2" filtros={filtros} />
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:overflow-hidden">
                <div className="grid place-items-center overflow-hidden bg-muted lg:h-full lg:min-h-0">
                  {d ? (
                    <MidiaDoDetalhe key={d.id} d={d} />
                  ) : cartao ? (
                    <img
                      src={midia(cartao, `capa-${cartao.capas[0] ?? 320}`)}
                      alt=""
                      className="max-h-full max-w-full object-contain opacity-70 max-lg:max-h-[62dvh]"
                    />
                  ) : (
                    <span role="status" className="p-10 text-body">
                      Carregando…
                    </span>
                  )}
                </div>
                {d && (
                  <div className="p-[16px] lg:grid lg:content-start lg:gap-5 lg:overflow-y-auto lg:p-6">
                    <ContextoComTitulo d={d} />
                    <div className="hidden lg:block">
                      <ProdutosDoDetalhe d={d} />
                    </div>
                    <div className="mt-5 lg:hidden">
                      <ProdutosDoDetalhe d={d} />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </Dialogo.Content>
      </Dialogo.Portal>
    </Dialogo.Root>
  );
}

const ContextoComTitulo = ({ d }: { d: Detalhe }) => (
  <>
    <Dialogo.Title className="sr-only">Publicação da galeria: {d.alt || "detalhe"}</Dialogo.Title>
    <ContextoDoDetalhe d={d} />
  </>
);
