import { Link } from "@tanstack/react-router";
import { Columns2, Play } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  capa,
  type Cartao,
  type Filtros,
  nomeDoFormato,
  ROTULO,
  tempo,
  tituloDoCartao,
} from "@/lib/resultados";

export type Tela = "inicio" | "galeria" | "produto";

/** Uma publicação na grade: capa 4:5, formato, rótulo comercial e título. O toque abre o detalhe. */
export function Capa({
  c,
  sizes,
  daGrade,
  busca,
  filtros = {},
  onAbrir,
  onFalha,
}: {
  c: Cartao;
  sizes: string;
  /** Aberta da galeria: o detalhe vem por cima, sem sair do lugar. */
  daGrade?: boolean;
  busca?: string;
  filtros?: Filtros;
  onAbrir?: () => void;
  onFalha?: (id: string) => void;
}) {
  const titulo = tituloDoCartao(c);
  const rotulo = ROTULO[c.vinculo];
  const { src, srcSet } = capa(c);
  const img = useRef<HTMLImageElement>(null);
  // A imagem pode ter falhado antes de a página ficar pronta: nesse caso o aviso do navegador já passou.
  useEffect(() => {
    if (img.current?.complete && !img.current.naturalWidth) onFalha?.(c.id);
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Link
      to="/resultados/$id"
      params={{ id: c.id }}
      search={filtros}
      {...(daGrade
        ? { resetScroll: false, state: { grade: true, ...(busca ? { busca } : {}) } }
        : {})}
      preload={false}
      data-resultado={c.id}
      onClick={onAbrir}
      aria-label={[
        `Abrir ${nomeDoFormato(c)}: ${titulo}`,
        c.duracao ? `duração ${tempo(c.duracao)}` : "",
        rotulo,
      ]
        .filter(Boolean)
        .join(", ")}
      className="group block rounded-xl focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#6b1e3a]"
    >
      <span className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-muted">
        <img
          ref={img}
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={c.alt}
          width={640}
          height={800}
          loading="lazy"
          decoding="async"
          onError={() => onFalha?.(c.id)}
          style={{ objectPosition: `${c.foco[0]}% ${c.foco[1]}%` }}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        {c.formato === "video" && (
          <span
            aria-hidden="true"
            className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-small font-medium text-white"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> {c.duracao ? tempo(c.duracao) : "Vídeo"}
          </span>
        )}
        {c.tipo === "comparacao" && (
          <span
            aria-hidden="true"
            className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-small font-medium text-white"
          >
            <Columns2 className="h-3.5 w-3.5" /> Antes e depois
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="mt-2 block text-body font-medium leading-snug text-foreground group-hover:underline"
      >
        {titulo}
      </span>
      {rotulo && (
        <span aria-hidden="true" className="mt-0.5 block text-small text-muted-foreground">
          {rotulo}
        </span>
      )}
      {c.credito && (
        <span className="mt-0.5 block text-small text-muted-foreground">{c.credito}</span>
      )}
    </Link>
  );
}
