import { createFileRoute, notFound } from "@tanstack/react-router";
import { Indisponivel } from "@/components/resultados/detalhe";
import { DetalhePagina } from "@/components/resultados/tela-detalhe";
import { capa, type Detalhe, lerFiltros, nomeDoFormato, tituloDoCartao } from "@/lib/resultados";
import { verResultado } from "@/lib/resultados.functions";
import { SITE_URL } from "@/lib/store";

export const Route = createFileRoute("/resultados/$id")({
  // No servidor a publicação já vem pronta (e a que não existe responde 404). No navegador a tela lê na hora de abrir.
  loader: async ({ params }): Promise<{ d: Detalhe | null }> => {
    if (typeof window !== "undefined") return { d: null };
    let d: Detalhe | null = null;
    try {
      d = await verResultado({ data: { id: params.id } });
    } catch {
      return { d: null }; // banco fora do ar: a tela oferece "Tentar novamente", sem dizer que a publicação não existe
    }
    if (!d) throw notFound();
    return { d };
  },
  head: ({ loaderData }) => {
    const d = loaderData?.d;
    // A galeria é a página que o Google mostra; o detalhe abre por link.
    const robots = { name: "robots", content: "noindex,follow" };
    if (!d) return { meta: [robots, { title: "Resultados reais | Vonix Hair" }] };
    const titulo = `${tituloDoCartao(d)}: ${nomeDoFormato(d)} da comunidade | Vonix Hair`;
    const descricao = d.alt || "Publicação da comunidade Vonix Hair.";
    const imagem = `${SITE_URL}${capa(d).src}`;
    return {
      meta: [
        robots,
        { title: titulo },
        { name: "description", content: descricao },
        { property: "og:title", content: titulo },
        { property: "og:description", content: descricao },
        { property: "og:url", content: `${SITE_URL}/resultados/${d.id}` },
        { property: "og:image", content: imagem },
        { name: "twitter:image", content: imagem },
      ],
    };
  },
  component: Publicacao,
  notFoundComponent: () => <Indisponivel />,
});

function Publicacao() {
  const { id } = Route.useParams();
  const { d } = Route.useLoaderData();
  const filtros = lerFiltros(Route.useSearch());
  return <DetalhePagina id={id} inicial={d} filtros={filtros} />;
}
