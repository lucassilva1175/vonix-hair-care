import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Bloco, botao, botaoForte, fraco, Vazio } from "@/components/painel/pecas";
import { type Item, motivo } from "@/lib/resultados-painel";
import { Miniatura, nomeDoProduto } from "./acervo";
import { Aviso, useLer, usePainel } from "./ligacao";

type Resposta = { ok: boolean; erro?: string; escolhidos: Item[]; inicio: Item[] };
const titulo = (i: Item) =>
  i.legenda || i.produtos.map((p) => nomeDoProduto(p.slug)).join(", ") || i.id;

/** As seis vagas da página inicial. O que não for escolhido aqui é completado sozinho com o que pode ir para lá. */
export function Destaques() {
  const { pedir, papel, mudou } = usePainel();
  const lido = useLer<Resposta>("destaques", {});
  const podem = useLer<{ total: number; itens: Item[] }>("lista", {
    situacoes: ["publicado"],
    problema: "destacavel",
    limite: 100,
  });
  const [lista, setLista] = useState<Item[] | null>(null);
  const [aviso, setAviso] = useState<{ tom: "bom" | "ruim"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const administrador = papel === "administrador";
  useEffect(() => {
    if (lido.valor) setLista(lido.valor.escolhidos);
  }, [lido.valor]);
  const atual = lista ?? [];
  const mudada =
    !!lido.valor &&
    JSON.stringify(atual.map((i) => i.id)) !==
      JSON.stringify(lido.valor.escolhidos.map((i) => i.id));
  const mover = (i: number, para: number) => {
    const n = [...atual];
    const [x] = n.splice(i, 1);
    n.splice(para, 0, x!);
    setLista(n);
    setAviso(null);
  };
  const gravar = async () => {
    setOcupado(true);
    try {
      const r = await pedir<Resposta>("destaques", { posicoes: atual.map((i) => i.id) });
      setAviso(
        r.ok
          ? { tom: "bom", texto: "Gravado. A página inicial já usa esta ordem." }
          : { tom: "ruim", texto: motivo(r.erro ?? "") },
      );
      if (r.ok) mudou();
    } catch (e) {
      setAviso({ tom: "ruim", texto: (e as Error).message });
    }
    setOcupado(false);
  };
  const foraDaLista = podem.valor?.itens.filter((i) => !atual.some((x) => x.id === i.id)) ?? [];

  return (
    <div className="grid gap-4">
      {(lido.erro || podem.erro) && <Aviso>{lido.erro || podem.erro}</Aviso>}
      <Bloco
        titulo="Página inicial"
        ajuda="Até seis publicações, nesta ordem. Vaga vazia é completada sozinha, com pessoas e produtos diferentes quando dá."
        acao={
          administrador ? (
            <button
              type="button"
              disabled={!mudada || ocupado}
              onClick={() => void gravar()}
              className={botaoForte}
            >
              {ocupado ? "Gravando…" : "Gravar a ordem"}
            </button>
          ) : undefined
        }
      >
        {!administrador && <Aviso tom="neutro">Só o administrador muda esta ordem.</Aviso>}
        {aviso && (
          <div className="mb-3">
            <Aviso tom={aviso.tom}>{aviso.texto}</Aviso>
          </div>
        )}
        {!atual.length ? (
          <Vazio>Nenhuma publicação escolhida à mão. A página inicial se completa sozinha.</Vazio>
        ) : (
          <ol className="grid gap-2" data-testid="destaques">
            {atual.map((i, n) => (
              <li
                key={i.id}
                data-destaque={i.id}
                className="flex items-center gap-3 rounded-xl bg-white/5 p-2 text-small"
              >
                <span className="w-5 text-center font-semibold tabular-nums">{n + 1}</span>
                <Miniatura item={i} className="w-12" />
                <span className="min-w-0 flex-1 break-words">
                  {titulo(i)}
                  {i.impedimentos.length > 0 && (
                    <span className="block text-[#ffc48f]">
                      Não está saindo: {i.impedimentos.map(motivo).join(" ")}
                    </span>
                  )}
                </span>
                {administrador && (
                  <span className="flex shrink-0">
                    <button
                      type="button"
                      disabled={!n}
                      onClick={() => mover(n, n - 1)}
                      aria-label={`Subir ${titulo(i)}`}
                      className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowUp className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={n === atual.length - 1}
                      onClick={() => mover(n, n + 1)}
                      aria-label={`Descer ${titulo(i)}`}
                      className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowDown className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLista(atual.filter((x) => x.id !== i.id));
                        setAviso(null);
                      }}
                      aria-label={`Tirar ${titulo(i)} dos destaques`}
                      className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </Bloco>
      <Bloco
        titulo="Como está agora na página inicial"
        ajuda="O que o cliente vê, já com as vagas completadas."
      >
        {lido.valor?.inicio.length ? (
          <div className="flex flex-wrap items-start gap-6">
            <figure>
              <figcaption className="mb-2 text-small">No celular</figcaption>
              <ul className="flex w-[220px] gap-2 overflow-x-auto rounded-2xl border border-white/20 p-2">
                {lido.valor.inicio.map((i) => (
                  <li key={i.id} title={titulo(i)} className="shrink-0">
                    <Miniatura item={i} className="w-[88px]" />
                  </li>
                ))}
              </ul>
            </figure>
            <figure>
              <figcaption className="mb-2 text-small">No computador</figcaption>
              <ul className="grid w-[520px] max-w-full grid-cols-6 gap-2 rounded-2xl border border-white/20 p-2">
                {lido.valor.inicio.map((i) => (
                  <li key={i.id} title={titulo(i)}>
                    <Miniatura item={i} className="w-full" />
                  </li>
                ))}
              </ul>
            </figure>
          </div>
        ) : (
          <Vazio>
            Nenhuma publicação pode ir para a página inicial ainda. Lá aparece só o convite para
            enviar resultado.
          </Vazio>
        )}
      </Bloco>
      <Bloco
        titulo="Podem ser escolhidas"
        ajuda="Estão no ar e marcadas como “pode ir para a página inicial”."
      >
        {podem.valor && !foraDaLista.length ? (
          <Vazio>Nenhuma outra. Marque “pode ir para a página inicial” na publicação.</Vazio>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {foraDaLista.map((i) => (
              <li
                key={i.id}
                className="flex items-center gap-3 rounded-xl bg-white/5 p-2 text-small"
              >
                <Miniatura item={i} className="w-12" />
                <span className="line-clamp-3 min-w-0 flex-1 break-words">{titulo(i)}</span>
                {administrador && (
                  <button
                    type="button"
                    disabled={atual.length >= 6}
                    onClick={() => {
                      setLista([...atual, i]);
                      setAviso(null);
                    }}
                    aria-label={`Pôr ${titulo(i)} nos destaques`}
                    className={botao}
                  >
                    Pôr
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {podem.valor && podem.valor.total > podem.valor.itens.length && (
          <p className={`mt-3 text-small ${fraco}`}>
            Mostrando as {podem.valor.itens.length} mais novas de{" "}
            {podem.valor.total.toLocaleString("pt-BR")}.
          </p>
        )}
      </Bloco>
    </div>
  );
}
