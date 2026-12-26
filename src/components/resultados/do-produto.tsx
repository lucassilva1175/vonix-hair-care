import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { type Cartao, NO_PRODUTO } from "@/lib/resultados";
import { medir } from "@/lib/resultados-eventos";
import { modoResultados } from "@/lib/resultados-modo";
import { Capa } from "./capa";

/** "Resultados com [produto]": até quatro publicações confirmadas deste produto. Sem nenhuma, não aparece nada. */
export function ResultadosDoProduto({ slug, nome }: { slug: string; nome: string }) {
  const [itens, setItens] = useState<Cartao[]>([]);
  const marca = useRef<HTMLDivElement>(null);
  const ligado = modoResultados() === "ligado";
  useEffect(() => {
    setItens([]);
    if (!ligado || !marca.current) return;
    const parar = new AbortController();
    const buscar = () =>
      // Carregado só aqui: com a galeria desligada, a página do produto não leva nada dela.
      void import("@/lib/resultados.functions")
        .then((m) => m.resultadosDoProduto({ data: { slug }, signal: parar.signal }))
        .then((r) => {
          if (!parar.signal.aborted) setItens(r);
        })
        .catch(() => undefined);
    // Só pergunta ao banco quando a pessoa chega perto: não pesa na área de compra.
    const o = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          o.disconnect();
          buscar();
        }
      },
      { rootMargin: "800px 0px" },
    );
    o.observe(marca.current);
    return () => {
      parar.abort();
      o.disconnect();
    };
  }, [slug, ligado]);
  if (!ligado) return null;
  return (
    <div ref={marca}>
      {itens.length > 0 && (
        <section
          aria-labelledby="resultados-produto"
          data-testid="resultados-produto"
          className="mt-16"
        >
          <h2 id="resultados-produto" className="mb-5">
            Resultados com {nome}
          </h2>
          <ul className="grid grid-cols-2 gap-[12px] min-[640px]:grid-cols-4 min-[960px]:gap-[20px]">
            {itens.slice(0, NO_PRODUTO).map((c, i) => (
              <li key={c.id}>
                <Capa
                  c={c}
                  sizes="(min-width: 640px) 24vw, 46vw"
                  onAbrir={() =>
                    medir("abrir_midia", {
                      id: c.id,
                      posicao: i + 1,
                      formato: c.formato,
                      tela: "produto",
                    })
                  }
                  onFalha={(id) => setItens((l) => l.filter((x) => x.id !== id))}
                />
              </li>
            ))}
          </ul>
          <Link
            to="/resultados"
            search={{ produto: slug }}
            onClick={() => medir("abrir_galeria", { tela: "produto", produto: slug })}
            className="mt-5 inline-flex min-h-[44px] items-center rounded-full border border-foreground px-5 text-body font-medium"
          >
            Ver todos deste produto
          </Link>
        </section>
      )}
    </div>
  );
}
