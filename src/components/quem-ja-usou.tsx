import { useState } from "react";
import { Star } from "lucide-react";
import raw from "@/data/quem-ja-usou.json";

type Depoimento = { id: number; grupo: string; nome: string; textos: string[]; estrelas?: number; origem?: string };
const todos = raw as Depoimento[];

/**
 * Faixa "Quem já usou": textos de clientes reais, idênticos ao original, só com o primeiro nome (ou "Cliente").
 * Sem foto, @, print ou dado pessoal. Estrelas só onde existe nota real (3 avaliações 5 estrelas da Shopee, Fio de Luz).
 * Fonte: 5-Resultados/depoimentos/2026-12-06-depoimentos-reais.md.
 */
export function QuemJaUsou({ grupo, titulo = "Quem já usou", className = "" }: { grupo: "fio" | "botox" | "marca"; titulo?: string; className?: string }) {
  const [tudo, setTudo] = useState(false);
  const lista = todos.filter((d) => d.grupo === grupo);
  if (lista.length === 0) return null;
  const visiveis = tudo ? lista : lista.slice(0, 3);
  return (
    <section aria-label={titulo} className={`rounded-2xl border border-border bg-card p-3 ${className}`} data-testid={`quem-ja-usou-${grupo}`}>
      <p className="text-small font-semibold">{titulo}</p>
      {grupo === "fio" && (
        <p className="mt-1 flex items-center gap-1.5 text-small text-muted-foreground" data-testid="quem-ja-usou-shopee">
          <Estrelas n={5} /> 2 avaliações de 5 estrelas da Progressiva na Shopee
        </p>
      )}
      <ul className="mt-2 grid gap-2">
        {visiveis.map((d) => (
          <li key={d.id} className="rounded-xl bg-muted/60 p-3">
            {d.estrelas ? (
              <div className="mb-1 flex items-center gap-1.5 text-small text-muted-foreground">
                <Estrelas n={d.estrelas} /> {d.origem}
              </div>
            ) : null}
            {d.textos.map((t) => (
              <blockquote key={t} className="text-body leading-snug">“{t}”</blockquote>
            ))}
            <p className="mt-1 text-small font-semibold text-[#2f5d3a]">{d.nome}</p>
          </li>
        ))}
      </ul>
      {lista.length > 3 && (
        <button type="button" onClick={() => setTudo((v) => !v)} className="mt-2 min-h-11 w-full rounded-full border border-border text-small font-semibold" aria-expanded={tudo}>
          {tudo ? "Ver menos" : `Ver mais (${lista.length - 3})`}
        </button>
      )}
    </section>
  );
}

function Estrelas({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-0.5 text-[#e9b01f]" role="img" aria-label={`${n} de 5 estrelas`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} aria-hidden="true" className={`h-3.5 w-3.5 ${i < n ? "fill-current" : ""}`} strokeWidth={1.6} />
      ))}
    </span>
  );
}
