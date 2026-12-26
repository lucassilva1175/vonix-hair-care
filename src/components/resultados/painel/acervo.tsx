import { Film, ImageIcon, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { botao, botaoForte, campo, fraco, Vazio } from "@/components/painel/pecas";
import { catalogo, ORIGENS, ROTULO, TIPOS, type Vinculo } from "@/lib/resultados";
import { type Item, LIMITES, motivo, NOME_SITUACAO, type Situacao } from "@/lib/resultados-painel";
import { Aviso, dia, diaHora, usePainel } from "./ligacao";
import { Lote } from "./lote";

type Resposta = { total: number; antes: number | null; itens: Item[] };
export type FiltroDoAcervo = {
  situacoes?: Situacao[];
  problema?: string;
  formato?: string;
  produto?: string;
  origem?: string;
  texto?: string;
};

const PROBLEMAS = [
  ["", "Qualquer situação de cuidado"],
  ["sem_produto", "Sem produto confirmado"],
  ["duplicado", "Arquivo repetido"],
  ["quebrado", "Arquivo com erro"],
  ["sem_comprovacao", "Aguardando comprovação"],
  ["vencendo", "Autorização vence em 30 dias"],
  ["vencida", "Autorização vencida ou revogada"],
  ["proposta", "Com pedido de mudança"],
] as const;
const COR: Record<Situacao, string> = {
  rascunho: "bg-white/15",
  em_revisao: "bg-[#ff9a3c]/25 text-[#ffc48f]",
  aprovado: "bg-[#22d3ee]/20 text-[#8ceefc]",
  publicado: "bg-[#39ff9f]/15 text-[#39ff9f]",
  rejeitado: "bg-[#ff6b81]/20 text-[#ff9aa9]",
  arquivado: "bg-white/10 text-white/70",
  retirado: "bg-[#ff6b81]/20 text-[#ff9aa9]",
};
export const Selo = ({ s }: { s: Situacao }) => (
  <span
    className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-small font-semibold ${COR[s]}`}
  >
    {NOME_SITUACAO[s]}
  </span>
);
export const nomeDoProduto = (slug: string) =>
  catalogo.find((p) => p.slug === slug)?.name ?? `${slug} (fora do catálogo)`;

export function Miniatura({ item, className = "w-16" }: { item: Item; className?: string }) {
  const a = item.arquivos.find((x) => x.papel === "depois") ?? item.arquivos[0];
  const Icone = item.formato === "video" ? Film : ImageIcon;
  return (
    <span
      className={`relative grid aspect-[4/5] shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10 ${className}`}
    >
      {a?.mini ? (
        <img
          src={a.mini}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        <Icone className="h-6 w-6 text-white/40" aria-hidden="true" />
      )}
      {a?.mini && item.formato === "video" && (
        <Film
          className="absolute bottom-1 left-1 h-4 w-4 rounded bg-black/70 p-0.5"
          aria-hidden="true"
        />
      )}
    </span>
  );
}

export function Acervo({
  situacoes,
  inicial = {},
  vazio,
}: {
  situacoes: Situacao[];
  inicial?: FiltroDoAcervo | undefined;
  vazio: string;
}) {
  const { pedir, abrir, versao } = usePainel();
  const [f, setF] = useState<FiltroDoAcervo>(inicial);
  const [texto, setTexto] = useState(inicial.texto ?? "");
  const [r, setR] = useState<Resposta | null>(null);
  const [erro, setErro] = useState("");
  const [lendo, setLendo] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [lote, setLote] = useState(false);
  const consulta = JSON.stringify({
    situacoes: f.situacoes?.length ? f.situacoes : situacoes,
    formato: f.formato ?? "",
    produto: f.produto ?? "",
    origem: f.origem ?? "",
    problema: f.problema ?? "",
    texto: f.texto ?? "",
  });

  useEffect(() => {
    const t = setTimeout(() => setF((x) => (x.texto === texto ? x : { ...x, texto })), 300);
    return () => clearTimeout(t);
  }, [texto]);
  useEffect(() => {
    setMarcados(new Set());
  }, [consulta]);
  useEffect(() => {
    let vivo = true;
    setLendo(true);
    pedir<Resposta>("lista", JSON.parse(consulta)).then(
      (x) => {
        if (vivo) {
          setR(x);
          setErro("");
          setLendo(false);
        }
      },
      (e: Error) => {
        if (vivo) {
          setErro(e.message);
          setLendo(false);
        }
      },
    );
    return () => {
      vivo = false;
    };
  }, [consulta, versao, pedir]);
  const mais = async () => {
    setLendo(true);
    try {
      const x = await pedir<Resposta>("lista", { ...JSON.parse(consulta), antes: r!.antes });
      setR({ ...x, itens: [...r!.itens, ...x.itens] });
    } catch (e) {
      setErro((e as Error).message);
    }
    setLendo(false);
  };
  const marcar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (!n.delete(id) && n.size < LIMITES.porVez) n.add(id);
      return n;
    });
  const todos = r?.itens.length ? r.itens.every((i) => marcados.has(i.id)) : false;
  const escolher = (
    k: keyof FiltroDoAcervo,
    rotulo: string,
    opcoes: readonly (readonly [string, string])[],
  ) => (
    <select
      aria-label={rotulo}
      value={(k === "situacoes" ? f.situacoes?.[0] : (f[k] as string)) ?? ""}
      onChange={(e) =>
        setF({
          ...f,
          [k]:
            k === "situacoes"
              ? e.target.value
                ? [e.target.value as Situacao]
                : []
              : e.target.value,
        })
      }
      className={`${campo} sm:w-auto sm:max-w-[15rem]`}
    >
      {opcoes.map(([v, n]) => (
        <option key={v} value={v}>
          {n}
        </option>
      ))}
    </select>
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <label className="relative sm:min-w-[16rem] sm:flex-1">
          <span className="sr-only">Procurar no acervo</span>
          <Search
            className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-white/50"
            aria-hidden="true"
          />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Código, legenda, arquivo, pessoa ou autorização"
            className={`${campo} pl-10`}
          />
        </label>
        {situacoes.length > 1 &&
          escolher("situacoes", "Situação", [
            ["", "Todas as situações"],
            ...situacoes.map((s) => [s, NOME_SITUACAO[s]] as const),
          ])}
        {escolher("formato", "Formato", [
          ["", "Fotos e vídeos"],
          ["foto", "Só fotos"],
          ["video", "Só vídeos"],
        ])}
        {escolher("produto", "Produto", [
          ["", "Todos os produtos"],
          ...catalogo.map((p) => [p.slug, p.name] as const),
        ])}
        {escolher("origem", "Origem", [
          ["", "Todas as origens"],
          ...ORIGENS.map((o) => [o.id, o.nome] as const),
        ])}
        {escolher("problema", "Precisa de cuidado", PROBLEMAS)}
      </div>
      {erro && <Aviso>{erro}</Aviso>}
      {r && (
        <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-2">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-small">
            <input
              type="checkbox"
              checked={todos}
              disabled={!r.itens.length}
              onChange={() =>
                setMarcados(
                  todos ? new Set() : new Set(r.itens.slice(0, LIMITES.porVez).map((i) => i.id)),
                )
              }
              className="h-5 w-5 accent-[#ff3ea5]"
            />
            {marcados.size
              ? `${marcados.size} ${marcados.size === 1 ? "marcada" : "marcadas"}`
              : `${r.total.toLocaleString("pt-BR")} ${r.total === 1 ? "publicação" : "publicações"}`}
          </label>
          {marcados.size > 0 && (
            <button type="button" onClick={() => setLote(true)} className={botaoForte}>
              Mudar as marcadas
            </button>
          )}
        </div>
      )}
      {r && !r.itens.length && !lendo && <Vazio>{vazio}</Vazio>}
      <ul aria-busy={lendo} className={`grid gap-2 ${lendo ? "opacity-60" : ""}`}>
        {r?.itens.map((i) => (
          <li
            key={i.id}
            data-item={i.id}
            className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3"
          >
            <input
              type="checkbox"
              checked={marcados.has(i.id)}
              onChange={() => marcar(i.id)}
              aria-label={`Marcar ${i.id}`}
              className="mt-1 h-5 w-5 shrink-0 accent-[#ff3ea5]"
            />
            <Miniatura item={i} />
            <div className="min-w-0 flex-1 text-small">
              <div className="flex flex-wrap items-center gap-2">
                <Selo s={i.situacao} />
                {i.proposta && (
                  <span className="rounded-full bg-[#7b3cff]/40 px-2.5 py-0.5 font-semibold">
                    Pedido de mudança
                  </span>
                )}
                {i.arquivos.some((a) => a.usos > 1) && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5">Arquivo repetido</span>
                )}
                <span className={fraco}>{i.id}</span>
              </div>
              <p className="mt-1 break-words text-body font-medium">
                {i.produtos.length
                  ? i.produtos
                      .map((p) => `${nomeDoProduto(p.slug)}${p.confirmado ? "" : " (a confirmar)"}`)
                      .join(", ")
                  : TIPOS.find((t) => t.id === i.tipo)?.nome}
              </p>
              {i.legenda && <p className="mt-0.5 line-clamp-2 break-words">{i.legenda}</p>}
              <p className={`mt-1 break-words ${fraco}`}>
                {[
                  i.etiquetas
                    .filter((e) => e.grupo === "origem")
                    .map((e) => ORIGENS.find((o) => o.id === e.valor)?.nome)
                    .join(" e "),
                  ROTULO[i.vinculo as Vinculo],
                  i.autorizacao
                    ? `Autorização: ${i.autorizacao.referencia}${i.autorizacao.validade ? ` até ${dia(i.autorizacao.validade)}` : ""}`
                    : "",
                  `Entrou em ${diaHora(i.criadoEm)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {i.motivo && <p className="mt-1 break-words text-[#ffc48f]">{motivo(i.motivo)}</p>}
              {i.arquivos
                .filter((a) => a.erro)
                .map((a) => (
                  <p key={a.id} className="mt-1 break-words text-[#ff9aa9]">
                    {a.nome}: {motivo(a.erro)}
                  </p>
                ))}
              {i.situacao !== "retirado" && i.impedimentos.length > 0 && (
                <details className="mt-1">
                  <summary className="min-h-[32px] cursor-pointer text-[#ffc48f]">
                    Falta {i.impedimentos.length} {i.impedimentos.length === 1 ? "coisa" : "coisas"}{" "}
                    para poder ir ao ar
                  </summary>
                  <ul className="list-disc pl-5">
                    {i.impedimentos.map((m) => (
                      <li key={m}>{motivo(m)}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <button
              type="button"
              onClick={() => abrir(i.id)}
              className={`${botao} self-start max-sm:px-3`}
            >
              Abrir
            </button>
          </li>
        ))}
      </ul>
      {r?.antes && (
        <button
          type="button"
          disabled={lendo}
          onClick={() => void mais()}
          className={`${botao} justify-self-center`}
        >
          {lendo ? "Carregando…" : "Carregar mais"}
        </button>
      )}
      {lote && (
        <Lote
          itens={r!.itens.filter((i) => marcados.has(i.id))}
          fechar={() => setLote(false)}
          pronto={() => setMarcados(new Set())}
        />
      )}
    </div>
  );
}
