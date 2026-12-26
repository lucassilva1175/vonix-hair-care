import * as Dialogo from "@radix-ui/react-dialog";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CAMPOS,
  type CampoLista,
  catalogo,
  type Filtros,
  FORMATOS,
  lerBusca,
  lista,
  nomeDe,
  OBJETIVOS,
  type Opcoes,
  ORIGENS,
  TEXTURAS,
} from "@/lib/resultados";
import { semAcento } from "@/lib/sem-acento";

const pilula =
  "inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-4 text-body font-medium hover:border-foreground";

/** Opções que têm publicação no ar, mais as que já estão marcadas. */
function opcoesDe(campo: CampoLista, op: Opcoes | null, marcados: string[]) {
  const base =
    campo === "produto"
      ? catalogo.map((p) => ({ id: p.slug, nome: p.name }))
      : (
          { objetivo: OBJETIVOS, textura: [...TEXTURAS], origem: [...ORIGENS] } as Record<
            string,
            { id: string; nome: string }[]
          >
        )[campo]!;
  const vivos = op
    ? { produto: op.produtos, objetivo: op.objetivos, textura: op.texturas, origem: op.origens }[
        campo
      ]
    : [];
  return base.filter((o) => vivos.includes(o.id) || marcados.includes(o.id));
}
const trocar = (v: string | undefined, id: string) => {
  const l = lista(v);
  return (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]).sort().join(",") || undefined;
};

function Opcoes_({
  campo,
  nome,
  filtros,
  opcoes,
  onMudar,
}: {
  campo: CampoLista;
  nome: string;
  filtros: Filtros;
  opcoes: Opcoes | null;
  onMudar: (f: Filtros) => void;
}) {
  const [texto, setTexto] = useState("");
  const marcados = lista(filtros[campo]);
  const todas = opcoesDe(campo, opcoes, marcados);
  const achadas = texto ? todas.filter((o) => semAcento(o.nome).includes(semAcento(texto))) : todas;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-body font-semibold">{nome}</legend>
      {campo === "produto" && todas.length > 8 && (
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Procurar produto"
          placeholder="Procurar produto"
          className="mb-2 h-[44px] w-full rounded-lg border border-border bg-background px-3 text-body"
        />
      )}
      <div className={campo === "produto" ? "max-h-[40dvh] overflow-y-auto" : ""}>
        {achadas.map((o) => (
          <label
            key={o.id}
            className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-1 text-body hover:bg-muted"
          >
            <input
              type="checkbox"
              checked={marcados.includes(o.id)}
              onChange={() => onMudar({ ...filtros, [campo]: trocar(filtros[campo], o.id) })}
              className="h-5 w-5 shrink-0 accent-[#6b1e3a]"
            />
            {o.nome}
          </label>
        ))}
        {!achadas.length && (
          <p className="py-3 text-small text-muted-foreground">
            Nenhum produto com esse nome na galeria.
          </p>
        )}
      </div>
    </fieldset>
  );
}

export function BarraDeFiltros({
  filtros,
  busca,
  opcoes,
  total,
  onFiltros,
  onBusca,
  onLimpar,
  onCopiar,
}: {
  filtros: Filtros;
  busca: string;
  opcoes: Opcoes | null;
  total: number | null;
  onFiltros: (f: Filtros) => void;
  onBusca: (v: string) => void;
  onLimpar: () => void;
  onCopiar: () => void;
}) {
  const id = useId();
  const [texto, setTexto] = useState(busca);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enviada = useRef(busca);
  // Voltar no navegador ou limpar: o campo acompanha. Enquanto a pessoa digita, quem manda é ela.
  useEffect(() => {
    if (busca !== enviada.current) {
      enviada.current = busca;
      setTexto(busca);
    }
  }, [busca]);
  useEffect(() => () => clearTimeout(espera.current), []);
  const digitar = (v: string, ja = false) => {
    setTexto(v);
    clearTimeout(espera.current);
    const enviar = () => {
      const limpa = lerBusca(v).trim();
      if (limpa !== enviada.current) {
        enviada.current = limpa;
        onBusca(limpa);
      }
    };
    if (ja) enviar();
    else espera.current = setTimeout(enviar, 300);
  };

  const [painel, setPainel] = useState(false);
  const [rascunho, setRascunho] = useState<Filtros>(filtros);
  const campos = CAMPOS.filter(
    ({ campo }) => opcoesDe(campo, opcoes, lista(filtros[campo])).length > 0,
  );
  const etiquetas = CAMPOS.flatMap(({ campo }) =>
    lista(filtros[campo]).map((v) => ({ campo, v, nome: nomeDe(campo, v) })),
  );
  const algum = etiquetas.length > 0 || !!filtros.formato || !!busca;

  return (
    <div className="grid gap-3">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          digitar(texto, true);
        }}
        className="relative"
      >
        <label htmlFor={id} className="sr-only">
          Buscar produto ou resultado
        </label>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          id={id}
          value={texto}
          onChange={(e) => digitar(e.target.value)}
          maxLength={60}
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Buscar produto ou resultado"
          className="h-[48px] w-full rounded-full border border-border bg-card pl-12 pr-12 text-body min-[960px]:max-w-[560px]"
        />
        {texto && (
          <button
            type="button"
            aria-label="Limpar a busca"
            onClick={() => {
              digitar("", true);
              document.getElementById(id)?.focus();
            }}
            className="absolute left-[calc(100%-46px)] top-[2px] grid h-[44px] w-[44px] place-items-center rounded-full min-[960px]:left-[min(calc(100%-46px),514px)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div
          role="group"
          aria-label="Mostrar"
          className="-mx-[16px] flex max-w-[100vw] gap-2 overflow-x-auto px-[16px] py-[3px] [scrollbar-width:none] sm:mx-0 sm:px-[3px]"
        >
          {[{ id: undefined, nome: "Tudo" }, ...FORMATOS].map((f) => (
            <button
              key={f.nome}
              type="button"
              aria-pressed={filtros.formato === f.id}
              onClick={() => onFiltros({ ...filtros, formato: f.id })}
              className={`${pilula} max-sm:px-3.5 aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background`}
            >
              {f.nome}
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 max-sm:basis-full max-sm:justify-between">
          {campos.length > 0 && (
            <>
              <div className="hidden flex-wrap gap-2 min-[960px]:flex">
                {campos.map(({ campo, nome }) => (
                  <Popover key={campo}>
                    <PopoverTrigger className={pilula}>
                      {nome}
                      {lista(filtros[campo]).length > 0 &&
                        ` (${lista(filtros[campo]).length})`}{" "}
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] bg-card">
                      <Opcoes_
                        campo={campo}
                        nome={nome}
                        filtros={filtros}
                        opcoes={opcoes}
                        onMudar={onFiltros}
                      />
                    </PopoverContent>
                  </Popover>
                ))}
              </div>
              <Dialogo.Root
                open={painel}
                onOpenChange={(a) => {
                  setPainel(a);
                  if (a) setRascunho(filtros);
                }}
              >
                <Dialogo.Trigger className={`${pilula} min-[960px]:hidden`}>
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filtros
                  {etiquetas.length > 0 && ` (${etiquetas.length})`}
                </Dialogo.Trigger>
                <Dialogo.Portal>
                  <Dialogo.Overlay className="fixed inset-0 z-50 bg-black/60" />
                  <Dialogo.Content
                    aria-describedby={undefined}
                    className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-2xl bg-background text-foreground outline-none"
                  >
                    <div className="flex items-center justify-between border-b border-border px-[16px] py-2">
                      <Dialogo.Title className="text-price font-medium text-[#6b1e3a]">
                        Filtros
                      </Dialogo.Title>
                      <Dialogo.Close
                        aria-label="Fechar os filtros"
                        className="grid h-[44px] w-[44px] place-items-center rounded-full"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </Dialogo.Close>
                    </div>
                    <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-[16px] py-4">
                      {campos.map(({ campo, nome }) => (
                        <Opcoes_
                          key={campo}
                          campo={campo}
                          nome={nome}
                          filtros={rascunho}
                          opcoes={opcoes}
                          onMudar={setRascunho}
                        />
                      ))}
                    </div>
                    <div className="flex gap-3 border-t border-border px-[16px] pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          setRascunho({ formato: rascunho.formato, ordem: rascunho.ordem })
                        }
                        className="min-h-[48px] flex-1 rounded-full border border-foreground px-4 text-body font-medium"
                      >
                        Limpar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onFiltros(rascunho);
                          setPainel(false);
                        }}
                        className="min-h-[48px] flex-[2] rounded-full bg-foreground px-4 text-body font-medium text-background"
                      >
                        Aplicar filtros
                      </button>
                    </div>
                  </Dialogo.Content>
                </Dialogo.Portal>
              </Dialogo.Root>
            </>
          )}
          <label className="ml-auto flex items-center gap-2 text-body">
            <span className="max-sm:sr-only">Ordenar por</span>
            <select
              value={filtros.ordem ?? ""}
              onChange={(e) =>
                onFiltros({
                  ...filtros,
                  ordem: e.target.value === "recentes" ? "recentes" : undefined,
                })
              }
              className="h-[44px] rounded-full border border-border bg-card px-4 text-body"
            >
              <option value="">Em destaque</option>
              <option value="recentes">Mais recentes</option>
            </select>
          </label>
        </div>
      </div>

      {(algum || (total !== null && total > 0)) && (
        <div className="flex flex-wrap items-center gap-2">
          {etiquetas.map((t) => (
            <button
              key={`${t.campo}-${t.v}`}
              type="button"
              aria-label={`Remover o filtro ${t.nome}`}
              onClick={() => onFiltros({ ...filtros, [t.campo]: trocar(filtros[t.campo], t.v) })}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-muted px-4 text-left text-small font-medium"
            >
              {t.nome} <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {algum && (
            <button
              type="button"
              onClick={onLimpar}
              className="min-h-[44px] px-2 text-small font-medium underline underline-offset-4"
            >
              Limpar filtros
            </button>
          )}
          {algum && (
            <button
              type="button"
              onClick={onCopiar}
              className="min-h-[44px] px-2 text-small font-medium underline underline-offset-4"
            >
              Copiar link desta busca
            </button>
          )}
          {total !== null && total > 0 && (
            <p className="ml-auto text-small text-muted-foreground">
              {total.toLocaleString("pt-BR")} {total === 1 ? "publicação" : "publicações"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
