import {
  createFileRoute,
  notFound,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Galeria } from "@/components/resultados/galeria";
import { DetalheDialogo } from "@/components/resultados/tela-detalhe";
import { estaNaMemoria, type Semente } from "@/components/resultados/usar-galeria";
import { Shell } from "@/components/site";
import {
  chaveDaConsulta,
  lerBusca,
  lerEndereco,
  lerFiltros,
  type Opcoes,
  temFiltro,
} from "@/lib/resultados";
import { listarResultados, opcoesDosFiltros } from "@/lib/resultados.functions";
import { modoResultados } from "@/lib/resultados-modo";
import { SITE_URL } from "@/lib/store";

declare global {
  interface Window {
    /** Texto de busca que veio num link recebido, já tirado do endereço (ver __root). */
    __vonixBusca?: string | undefined;
  }
}

const TITULO = "Resultados reais de clientes e profissionais | Vonix Hair";
const DESCRICAO =
  "Fotos e vídeos enviados por clientes, profissionais de salão e afiliadas da Vonix Hair, com os produtos que cada publicação mostra.";

export const Route = createFileRoute("/resultados")({
  validateSearch: lerEndereco,
  beforeLoad: () => {
    // Galeria desligada: a página não existe, sem tela pela metade.
    if (modoResultados() !== "ligado") throw notFound();
  },
  loaderDeps: ({ search }) => lerFiltros(search),
  // A primeira página vem pronta do servidor. No navegador quem busca é a galeria, que guarda e cancela consultas.
  loader: async ({
    deps: filtros,
    location,
  }): Promise<{ semente: Semente; opcoes: Opcoes | null }> => {
    if (
      typeof window !== "undefined" ||
      location.pathname.replace(/\/$/, "") !== "/resultados" ||
      (location.search as { busca?: string }).busca
    )
      return { semente: null, opcoes: null };
    const [pagina, opcoes] = await Promise.all([
      listarResultados({ data: { filtros } }).catch(() => null),
      opcoesDosFiltros().catch(() => null),
    ]);
    return { semente: pagina ? { chave: chaveDaConsulta(filtros, ""), pagina } : null, opcoes };
  },
  head: ({ match, matches }) => {
    const noDetalhe = matches.some((m) => String(m.routeId) === "/resultados/$id");
    const f = lerFiltros(match.search);
    return {
      meta: [
        { title: TITULO },
        { name: "description", content: DESCRICAO },
        { property: "og:title", content: TITULO },
        { property: "og:description", content: DESCRICAO },
        { property: "og:url", content: `${SITE_URL}/resultados` },
        { property: "og:image", content: `${SITE_URL}/og-vonix.jpg` },
        { name: "twitter:image", content: `${SITE_URL}/og-vonix.jpg` },
        // Combinação de filtros serve para compartilhar, não para virar página no Google.
        ...(temFiltro(f) || f.formato || f.ordem
          ? [{ name: "robots", content: "noindex,follow" }]
          : []),
      ],
      links: noDetalhe ? [] : [{ rel: "canonical", href: `${SITE_URL}/resultados` }],
    };
  },
  component: Resultados,
});

function Resultados() {
  const endereco = Route.useSearch();
  const { semente, opcoes } = Route.useLoaderData();
  const { id } = useParams({ strict: false }) as { id?: string };
  const estado = useLocation({ select: (l) => l.state });
  const nav = useNavigate();
  const chave = JSON.stringify(lerFiltros(endereco));
  const filtros = useMemo(() => lerFiltros(JSON.parse(chave) as Record<string, unknown>), [chave]);
  const busca = lerBusca(estado.busca);

  // Link com texto de busca: o texto passa para a memória da aba e sai do endereço.
  const recebida = lerBusca(endereco.busca);
  useEffect(() => {
    const b = recebida || lerBusca(window.__vonixBusca);
    window.__vonixBusca = undefined;
    if (b && !id)
      void nav({
        to: "/resultados",
        search: lerFiltros(endereco),
        state: { busca: b },
        replace: true,
        resetScroll: false,
      });
  }, [recebida]); // eslint-disable-line react-hooks/exhaustive-deps

  // Depois que a grade foi montada, o detalhe abre por cima dela. Num link direto, o detalhe é a página.
  // Voltando do produto, a grade ainda está na memória: o detalhe reabre no mesmo lugar, por cima dela.
  const [comGrade, setComGrade] = useState(
    () => !id || (!!estado.grade && estaNaMemoria(chaveDaConsulta(filtros, busca))),
  );
  if (!id && !comGrade) setComGrade(true);
  const abertoDaGrade = useRef(false);
  abertoDaGrade.current = !!estado.grade;

  if (!comGrade)
    return (
      <Shell>
        <Outlet />
      </Shell>
    );
  return (
    <Shell>
      <Galeria filtros={filtros} busca={busca} semente={semente} opcoesIniciais={opcoes}>
        {id && (
          <DetalheDialogo
            id={id}
            filtros={filtros}
            busca={busca}
            daGrade={() => abertoDaGrade.current}
          />
        )}
      </Galeria>
    </Shell>
  );
}
