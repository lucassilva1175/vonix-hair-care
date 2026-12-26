import { createContext, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type Cartao,
  chaveDaConsulta,
  type Filtros,
  type Opcoes,
  type Pagina,
} from "@/lib/resultados";
import { listarResultados } from "@/lib/resultados.functions";

declare module "@tanstack/history" {
  interface HistoryState {
    /** Texto da busca: fica no histórico da aba, e não no endereço, para não chegar às ferramentas de medição. */
    busca?: string;
    /** O detalhe foi aberto a partir da grade: fechar é voltar. */
    grade?: boolean;
  }
}

/** Páginas guardadas e montadas ao mesmo tempo. Passou disso, a mais distante sai da tela e volta por um botão. */
export const JANELA = 8;
const GUARDADO = "vonix-resultados";

export type Semente = { chave: string; pagina: Pagina } | null;
type Estado = {
  chave: string;
  cursores: (string | undefined)[];
  inicio: number;
  paginas: Cartao[][];
  total: number | null;
};
type Ocupado = "" | "nova" | "mais" | "antes";

/** Só no navegador: no servidor, a memória seria a mesma para todo mundo. */
const memoria = new Map<string, Estado>();
export const estaNaMemoria = (chave: string) => typeof window !== "undefined" && memoria.has(chave);
export const esquecerGaleria = () => memoria.clear();
const lembrar = (e: Estado) => {
  memoria.delete(e.chave);
  memoria.set(e.chave, e);
  if (memoria.size > 4) memoria.delete(memoria.keys().next().value!);
  try {
    sessionStorage.setItem(
      GUARDADO,
      JSON.stringify({
        chave: e.chave,
        cursores: e.cursores,
        inicio: e.inicio,
        quantas: e.paginas.length,
        total: e.total,
      }),
    );
  } catch {
    /* sem armazenamento: só não restaura depois de recarregar */
  }
};
/** Item em que a pessoa estava, para voltar a ele depois de recarregar a página. */
export const guardarAncora = (id: string) => {
  try {
    sessionStorage.setItem(`${GUARDADO}-ancora`, id);
  } catch {
    /* segue */
  }
};

const primeira = (chave: string, p: Pagina): Estado => ({
  chave,
  cursores: [undefined, ...(p.proximo ? [p.proximo] : [])],
  inicio: 0,
  paginas: [p.itens],
  total: p.total,
});
const semRepetir = (paginas: Cartao[][]) => {
  const v = new Set<string>();
  return paginas.map((p) => p.filter((c) => !v.has(c.id) && v.add(c.id)));
};

export function useGaleria(filtros: Filtros, busca: string, semente: Semente) {
  const chave = chaveDaConsulta(filtros, busca);
  const [e, setE] = useState<Estado | null>(
    () =>
      (typeof window === "undefined" ? undefined : memoria.get(chave)) ??
      (semente?.chave === chave ? primeira(chave, semente.pagina) : null),
  );
  const [ocupado, setOcupado] = useState<Ocupado>(e ? "" : "nova");
  const [erro, setErro] = useState<Ocupado>("");
  const [tentativa, setTentativa] = useState(0);
  // Lido antes de qualquer gravação desta visita: é o lugar em que a pessoa estava quando recarregou.
  const [deAntes] = useState(() =>
    typeof window === "undefined" || estaNaMemoria(chave) ? null : daSessao(chave),
  );
  const restaurou = useRef(false);
  const pedido = useRef<AbortController | null>(null);
  const atual = useRef(e);
  atual.current = e;

  const pedir = useCallback(
    async (cursor: string | undefined, sinal: AbortSignal) =>
      listarResultados({ data: { filtros, busca, ...(cursor ? { cursor } : {}) }, signal: sinal }),
    // "chave" já representa filtros e busca; o objeto muda a cada desenho da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chave],
  );
  const comecar = () => {
    pedido.current?.abort();
    return (pedido.current = new AbortController());
  };

  useEffect(() => {
    if (e) lembrar(e);
  }, [e]);
  // Tirar ou pôr itens acima não pode mexer no que a pessoa está vendo: acerta a rolagem antes de a tela pintar.
  const segura = useRef<{ el: HTMLElement; topo: number } | null>(null);
  useLayoutEffect(() => {
    const s = segura.current;
    segura.current = null;
    const d = s?.el.isConnected ? s.el.getBoundingClientRect().top - s.topo : 0;
    if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: "instant" });
  }, [e]);
  useEffect(() => {
    if (atual.current?.chave === chave) {
      // A página foi recarregada no meio da lista: refaz as páginas que estavam abertas e volta ao item.
      const guardada = restaurou.current ? null : deAntes;
      if (!guardada || guardada.chave !== chave || atual.current.paginas.length > 1) return;
      const p = comecar();
      void Promise.all(
        guardada.cursores
          .slice(guardada.inicio, guardada.inicio + guardada.quantas)
          .map((c) => pedir(c, p.signal)),
      )
        .then((r) => {
          if (p.signal.aborted) return;
          restaurou.current = true;
          setE({
            chave,
            cursores: guardada.cursores,
            inicio: guardada.inicio,
            paginas: semRepetir(r.map((x) => x.itens)),
            total: guardada.total,
          });
          const ancora = sessionStorage.getItem(`${GUARDADO}-ancora`);
          if (ancora)
            setTimeout(
              () =>
                document
                  .querySelector(`[data-resultado="${CSS.escape(ancora)}"]`)
                  ?.scrollIntoView({ block: "center" }),
              60,
            );
        })
        .catch(() => undefined);
      return () => p.abort();
    }
    const pronta = memoria.get(chave);
    setErro("");
    if (pronta) {
      setE(pronta);
      setOcupado("");
      return;
    }
    const p = comecar();
    setOcupado("nova");
    pedir(undefined, p.signal).then(
      (r) => {
        if (!p.signal.aborted) {
          setE(primeira(chave, r));
          setOcupado("");
        }
      },
      () => {
        if (!p.signal.aborted) {
          setErro("nova");
          setOcupado("");
        }
      },
    );
    return () => p.abort();
  }, [chave, tentativa, pedir]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Traz a página seguinte ou a anterior e devolve o que chegou. */
  const mover = useCallback(
    async (para: "mais" | "antes"): Promise<Cartao[]> => {
      const a = atual.current;
      if (!a || a.chave !== chave) return [];
      const n = para === "mais" ? a.inicio + a.paginas.length : a.inicio - 1;
      if (n < 0 || n >= a.cursores.length) return [];
      const p = comecar();
      setOcupado(para);
      setErro("");
      try {
        const r = await pedir(a.cursores[n], p.signal);
        if (p.signal.aborted) return [];
        const cursores = [...a.cursores];
        if (r.proximo) cursores[n + 1] = r.proximo;
        let paginas = para === "mais" ? [...a.paginas, r.itens] : [r.itens, ...a.paginas];
        let inicio = para === "mais" ? a.inicio : n;
        if (paginas.length > JANELA) {
          paginas = para === "mais" ? paginas.slice(1) : paginas.slice(0, JANELA);
          if (para === "mais") inicio++;
        }
        const ref = [...document.querySelectorAll<HTMLElement>("[data-resultado]")].find(
          (x) =>
            x.getBoundingClientRect().bottom > 0 &&
            paginas.some((l) => l.some((c) => c.id === x.dataset["resultado"])),
        );
        segura.current = ref ? { el: ref, topo: ref.getBoundingClientRect().top } : null;
        setE({ ...a, cursores, inicio, paginas: semRepetir(paginas) });
        setOcupado("");
        return r.itens;
      } catch {
        if (!p.signal.aborted) {
          setErro(para);
          setOcupado("");
        }
        return [];
      }
    },
    [chave, pedir],
  );

  const falhou = useCallback(
    (id: string) =>
      setE((x) => (x ? { ...x, paginas: x.paginas.map((l) => l.filter((c) => c.id !== id)) } : x)),
    [],
  );
  // Enquanto a consulta nova não chega, a lista anterior continua na tela, apagada.
  return {
    itens: e?.paginas.flat() ?? [],
    total: e?.chave === chave ? e.total : null,
    temMais: !!e && e.chave === chave && e.inicio + e.paginas.length < e.cursores.length,
    temAntes: !!e && e.chave === chave && e.inicio > 0,
    posicaoInicial: (e?.inicio ?? 0) * 24,
    trocando: e?.chave !== chave,
    ocupado,
    erro,
    mover,
    falhou,
    tentar: () => setTentativa((t) => t + 1),
  };
}

function daSessao(chave: string) {
  try {
    const g = JSON.parse(sessionStorage.getItem(GUARDADO) ?? "null") as {
      chave: string;
      cursores: (string | null)[];
      inicio: number;
      quantas: number;
      total: number | null;
    } | null;
    if (
      !g ||
      g.chave !== chave ||
      g.quantas < 2 ||
      g.quantas > JANELA ||
      g.inicio + g.quantas > g.cursores.length
    )
      return null;
    return { ...g, cursores: g.cursores.map((c) => c ?? undefined) };
  } catch {
    return null;
  }
}

export type Contexto = {
  itens: Cartao[];
  /** Vizinho dentro do conjunto filtrado; busca a página seguinte quando a lista acaba. */
  vizinho: (id: string, passo: 1 | -1) => Promise<string | null>;
  temVizinho: (id: string, passo: 1 | -1) => boolean;
};
/** Presente quando a grade está atrás do detalhe. */
export const ContextoDaGaleria = createContext<Contexto | null>(null);
export type { Opcoes };
