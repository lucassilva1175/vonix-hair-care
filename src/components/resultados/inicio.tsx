import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Cartao, NA_HOME } from "@/lib/resultados";
import { medir } from "@/lib/resultados-eventos";
import { Capa } from "./capa";
import { EnviarMaterial } from "./envio";

const seta =
  "absolute top-[38%] z-10 grid h-[44px] w-[44px] -translate-y-1/2 place-items-center rounded-full border border-border bg-background/95 shadow-sm disabled:hidden";

/** "Resultados reais com Vonix", na página inicial: até seis capas, sem tocar nada sozinho. */
export function ResultadosNoInicio({
  itens,
  className = "",
}: {
  itens: Cartao[];
  className?: string;
}) {
  const trilho = useRef<HTMLUListElement>(null);
  const [falhas, setFalhas] = useState<string[]>([]);
  const [lado, setLado] = useState({ antes: false, depois: false });
  const visiveis = itens.filter((c) => !falhas.includes(c.id)).slice(0, NA_HOME);

  const conferir = useCallback(() => {
    const t = trilho.current;
    if (t)
      setLado({
        antes: t.scrollLeft > 4,
        depois: t.scrollLeft + t.clientWidth < t.scrollWidth - 4,
      });
  }, []);
  useEffect(() => {
    conferir();
    addEventListener("resize", conferir);
    return () => removeEventListener("resize", conferir);
  }, [conferir, visiveis.length]);
  useEffect(() => {
    const t = trilho.current;
    if (!t || typeof IntersectionObserver === "undefined") return;
    const o = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        medir("destaque_visto", { tela: "inicio", quantidade: t.children.length }, "inicio");
        o.disconnect();
      },
      { threshold: 0.4 },
    );
    o.observe(t);
    return () => o.disconnect();
  }, [visiveis.length]);
  const andar = (d: 1 | -1) => {
    const t = trilho.current;
    t?.scrollBy({
      left: d * t.clientWidth * 0.85,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <section
      aria-labelledby="resultados-titulo"
      data-testid="resultados-inicio"
      className={className}
    >
      <div className="mb-5 flex items-end justify-between gap-6">
        <h2 id="resultados-titulo">Resultados reais com Vonix</h2>
        <EnviarMaterial
          tela="inicio"
          className="hidden max-w-[22rem] text-right min-[960px]:block"
        />
      </div>
      {visiveis.length > 0 && (
        <div className="relative min-w-0">
          <button
            type="button"
            aria-label="Ver os anteriores"
            disabled={!lado.antes}
            onClick={() => andar(-1)}
            className={`${seta} left-1`}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <ul
            ref={trilho}
            onScroll={conferir}
            className="flex snap-x snap-mandatory gap-[12px] overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:none] min-[1200px]:gap-[16px] [&::-webkit-scrollbar]:hidden"
          >
            {visiveis.map((c, i) => (
              <li
                key={c.id}
                className="shrink-0 snap-start basis-[calc((100%-24px)/2.25)] p-[3px] min-[640px]:basis-[calc((100%-24px)/3)] min-[960px]:basis-[calc((100%-36px)/4)] min-[1200px]:basis-[calc((100%-80px)/6)]"
              >
                <Capa
                  c={c}
                  sizes="(min-width: 1200px) 210px, (min-width: 960px) 24vw, (min-width: 640px) 32vw, 42vw"
                  onAbrir={() =>
                    medir("abrir_midia", {
                      id: c.id,
                      posicao: i + 1,
                      formato: c.formato,
                      tela: "inicio",
                    })
                  }
                  onFalha={(id) => setFalhas((f) => [...f, id])}
                />
              </li>
            ))}
          </ul>
          <button
            type="button"
            aria-label="Ver os próximos"
            disabled={!lado.depois}
            onClick={() => andar(1)}
            className={`${seta} right-1`}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="mt-6 text-center">
        <Link
          to="/resultados"
          onClick={() => medir("abrir_galeria", { tela: "inicio" })}
          className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-foreground px-7 text-body font-medium text-background"
        >
          Ver todos os resultados
        </Link>
        <EnviarMaterial tela="inicio" className="mt-3 min-[960px]:hidden" />
      </div>
    </section>
  );
}
