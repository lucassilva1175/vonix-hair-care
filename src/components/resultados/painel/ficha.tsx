import { type RefObject, useEffect, useRef, useState } from "react";
import { botao, botaoForte, campo, fraco } from "@/components/painel/pecas";
import { catalogo, TIPOS } from "@/lib/resultados";
import { ACOES_NOME, type Autorizacao, type Ficha, motivo } from "@/lib/resultados-painel";
import { nomeDoProduto, Selo } from "./acervo";
import { Aviso, Campo, diaHora, Janela, Marcar, useLer, usePainel } from "./ligacao";
import { Etiquetas, Lote } from "./lote";

type Edicao = {
  tipo: string;
  legenda: string;
  relato: string;
  alt: string;
  transcricao: string;
  tempoUso: string;
  vinculo: string;
  parValidado: boolean;
  parProva: string;
  foco: [number, number];
  capaId: number | null;
  bloqueios: string[];
  anotacao: string;
  destaque: boolean;
  prioridade: number;
  autorizacaoId: number | null;
  papeis: { arquivo: number; papel: string }[];
  produtos: Ficha["produtos"];
  origem: string[];
  objetivo: string[];
  textura: string[];
  autoria: { chave: string; nome: string; credito: string; anonima: boolean };
};
const daFicha = (f: Ficha): Edicao => ({
  tipo: f.tipo,
  legenda: f.legenda,
  relato: f.relato,
  alt: f.alt,
  transcricao: f.transcricao,
  tempoUso: f.tempoUso,
  vinculo: f.vinculo,
  parValidado: f.parValidado,
  parProva: f.parProva,
  foco: f.foco,
  capaId: f.capaId,
  bloqueios: f.bloqueios,
  anotacao: f.anotacao,
  destaque: f.destaque,
  prioridade: f.prioridade,
  autorizacaoId: f.autorizacao?.id ?? null,
  papeis: f.arquivos.map((a) => ({ arquivo: a.id, papel: a.papel })),
  produtos: f.produtos,
  origem: f.etiquetas.filter((e) => e.grupo === "origem").map((e) => e.valor),
  objetivo: f.etiquetas.filter((e) => e.grupo === "objetivo").map((e) => e.valor),
  textura: f.etiquetas.filter((e) => e.grupo === "textura").map((e) => e.valor),
  autoria: f.autoriaFicha ?? { chave: "", nome: "", credito: "", anonima: true },
});
const NOME_CAMPO: Record<string, string> = {
  tipo: "Tipo",
  legenda: "Legenda",
  relato: "Relato",
  alt: "Descrição da imagem",
  transcricao: "Transcrição",
  tempoUso: "Tempo de uso",
  vinculo: "Relação com a Vonix",
  foco: "Ponto de foco",
  capaId: "Capa",
  anotacao: "Anotação",
  papeis: "Lado de cada foto",
  produtos: "Produtos",
  origem: "Origem",
  objetivo: "Objetivo",
  textura: "Tipo de cabelo",
  autoria: "Crédito",
  parProva: "Prova da sequência",
};
const BLOQUEIOS = [
  ["sensivel", "Conteúdo sensível"],
  ["menor", "Aparece menor de idade"],
  ["titularidade", "Dúvida sobre de quem é"],
  ["musica", "Música sem licença"],
] as const;

export function FichaDaPublicacao({ id, fechar }: { id: string; fechar: () => void }) {
  const { valor, erro } = useLer<Ficha | null>("ficha", { id });
  const [f, setF] = useState<Ficha | null>(null);
  const [aviso, setAviso] = useState<Recado>(null);
  // Com coisa por gravar, a ficha aberta não é trocada por uma leitura nova.
  const porGravar = useRef(false);
  useEffect(() => {
    if (valor && !porGravar.current) setF(valor);
  }, [valor]);
  return (
    <Janela titulo={`Publicação ${id}`} fechar={fechar} larga>
      {erro && <Aviso>{erro}</Aviso>}
      {!f && !erro && <p className={fraco}>Abrindo…</p>}
      {f && (
        <Editar
          key={`${f.id}-${f.versao}`}
          f={f}
          fechar={fechar}
          aviso={aviso}
          setAviso={setAviso}
          porGravar={porGravar}
        />
      )}
    </Janela>
  );
}

type Recado = { tom: "bom" | "ruim"; texto: string } | null;
function Editar({
  f,
  fechar,
  aviso,
  setAviso,
  porGravar,
}: {
  f: Ficha;
  fechar: () => void;
  aviso: Recado;
  setAviso: (a: Recado) => void;
  porGravar: RefObject<boolean>;
}) {
  const { pedir, papel, mudou } = usePainel();
  const [original] = useState(() => daFicha(f));
  const [e, setE] = useState(original);
  const [ocupado, setOcupado] = useState(false);
  const [lote, setLote] = useState("");
  const [novoProduto, setNovoProduto] = useState("");
  const autorizacoes = useLer<Autorizacao[]>("autorizacoes", {});
  const revisor = papel !== "operador";
  const p = <K extends keyof Edicao>(k: K, v: Edicao[K]) => setE((x) => ({ ...x, [k]: v }));
  const mudados = Object.fromEntries(
    Object.entries(e).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify(original[k as keyof Edicao]),
    ),
  );
  const mudancas = Object.keys(mudados).length;
  // Fechar a aba com coisa por gravar avisa antes.
  useEffect(() => {
    porGravar.current = mudancas > 0;
    return () => {
      porGravar.current = false;
    };
  }, [mudancas, porGravar]);
  useEffect(() => {
    if (!mudancas) return;
    const g = (x: BeforeUnloadEvent) => x.preventDefault();
    window.addEventListener("beforeunload", g);
    return () => window.removeEventListener("beforeunload", g);
  }, [mudancas]);

  const salvar = async (dados: object, usouProposta = false) => {
    setOcupado(true);
    setAviso(null);
    try {
      const r = await pedir<{ ok: boolean; erro?: string; proposta?: boolean }>("salvar", {
        id: f.id,
        versao: f.versao,
        dados,
        usouProposta,
      });
      if (!r.ok) setAviso({ tom: "ruim", texto: motivo(r.erro ?? "") });
      else {
        porGravar.current = false;
        setAviso({
          tom: "bom",
          texto: r.proposta
            ? "Pedido de mudança enviado. A versão que está no ar continua igual até o revisor aceitar."
            : "Gravado.",
        });
        mudou();
      }
    } catch (x) {
      setAviso({ tom: "ruim", texto: (x as Error).message });
    }
    setOcupado(false);
  };
  const aut = autorizacoes.valor?.find((a) => a.id === e.autorizacaoId);
  const capa =
    f.arquivos.find((a) => a.id === e.capaId) ??
    f.arquivos.find((a) => a.papel === "depois") ??
    f.arquivos[0];
  const travada = f.situacao === "retirado";
  const mostrar = (k: string, v: unknown) =>
    (k === "produtos"
      ? (v as Ficha["produtos"]).map((x) => nomeDoProduto(x.slug)).join(", ")
      : Array.isArray(v)
        ? v
            .map((x) => (typeof x === "object" ? Object.values(x as object).join(" ") : x))
            .join(", ")
        : typeof v === "object" && v
          ? Object.values(v).join(" ")
          : String(v ?? "")) || "vazio";

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Selo s={f.situacao} />
        {f.publicadoEm && (
          <span className={`text-small ${fraco}`}>No ar desde {diaHora(f.publicadoEm)}</span>
        )}
        <span className="flex-1" />
        {mudancas > 0 && (
          <span className="text-small text-[#ffc48f]">Grave antes de mudar a situação.</span>
        )}
        {f.situacao !== "retirado" &&
          ["rascunho", "rejeitado", "arquivado"].includes(f.situacao) && (
            <button
              type="button"
              disabled={mudancas > 0}
              onClick={() => setLote("enviar_revisao")}
              className={botao}
            >
              Mandar para revisão
            </button>
          )}
        {revisor && f.situacao === "em_revisao" && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("aprovar")}
            className={botao}
          >
            Aprovar
          </button>
        )}
        {revisor && f.situacao === "em_revisao" && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("rejeitar")}
            className={botao}
          >
            Rejeitar
          </button>
        )}
        {revisor && f.situacao === "aprovado" && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("publicar")}
            className={botao}
          >
            Publicar
          </button>
        )}
        {revisor && f.situacao === "publicado" && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("despublicar")}
            className={botao}
          >
            Tirar do ar
          </button>
        )}
        {revisor && !["arquivado", "retirado"].includes(f.situacao) && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("arquivar")}
            className={botao}
          >
            Arquivar
          </button>
        )}
        {papel === "administrador" && f.situacao !== "retirado" && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("retirar")}
            className={`${botao} border-[#ff6b81]/60`}
          >
            Retirar
          </button>
        )}
        {papel === "administrador" && f.situacao === "retirado" && (
          <button
            type="button"
            disabled={mudancas > 0}
            onClick={() => setLote("restaurar")}
            className={botao}
          >
            Restaurar
          </button>
        )}
      </div>
      {f.motivo && <Aviso tom="neutro">{motivo(f.motivo)}</Aviso>}
      {!travada && f.impedimentos.length > 0 && (
        <Aviso>Ainda não pode ir ao ar: {f.impedimentos.map(motivo).join(" ")}</Aviso>
      )}
      {f.antigo?.ocorrencias && (
        <Aviso tom="neutro">
          Veio da grade antiga. Lá levava a{" "}
          {f.antigo.ocorrencias.map((o) => o.destino || "nenhum produto").join(", ")}.
          {f.antigo.inconsistencias?.length
            ? ` Conferir: ${f.antigo.inconsistencias.join("; ")}.`
            : ""}
        </Aviso>
      )}
      {f.propostaDados && (
        <section className="grid gap-2 rounded-xl border border-[#7b3cff] p-3 text-small">
          <h3 className="text-body font-semibold">
            {f.propostaPor || "A equipe"} pediu estas mudanças
          </h3>
          <ul className="grid gap-1">
            {Object.entries(f.propostaDados).map(([k, v]) => (
              <li key={k} className="break-words">
                <strong>{NOME_CAMPO[k] ?? k}:</strong>{" "}
                <span className={fraco}>{mostrar(k, original[k as keyof Edicao])}</span> →{" "}
                {mostrar(k, v)}
              </li>
            ))}
          </ul>
          {revisor && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void salvar(f.propostaDados!, true)}
                className={botaoForte}
              >
                Aceitar as mudanças
              </button>
              <button type="button" onClick={() => setLote("descartar_proposta")} className={botao}>
                Descartar
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          {f.arquivos.map((a) => (
            <figure key={a.id} className="grid gap-2">
              {a.formato === "video" && a.cheia ? (
                <video
                  controls
                  preload="none"
                  poster={a.mini}
                  src={a.cheia}
                  className="max-h-[420px] w-full rounded-xl bg-black object-contain"
                />
              ) : a.cheia ? (
                <img
                  src={a.cheia}
                  alt=""
                  className="max-h-[420px] w-full rounded-xl bg-black/40 object-contain"
                />
              ) : (
                <Aviso>
                  {a.nome}: {motivo(a.erro) || "o arquivo ainda não está pronto."}
                </Aviso>
              )}
              <figcaption className={`break-all text-small ${fraco}`}>
                {a.nome}
                {a.usos > 1 && ` · usado em ${a.usos} publicações`}
                {a.largura ? ` · ${a.largura}×${a.altura}` : ""}
              </figcaption>
              {f.arquivos.length > 1 && (
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label={`Lado de ${a.nome}`}
                    value={e.papeis.find((x) => x.arquivo === a.id)?.papel}
                    onChange={(x) =>
                      p(
                        "papeis",
                        e.papeis.map((y) =>
                          y.arquivo === a.id ? { ...y, papel: x.target.value } : y,
                        ),
                      )
                    }
                    className={`${campo} w-auto`}
                  >
                    <option value="principal">Principal</option>
                    <option value="antes">Antes</option>
                    <option value="depois">Depois</option>
                    <option value="extra">Extra</option>
                  </select>
                  <label className="flex min-h-[44px] items-center gap-2 text-small">
                    <input
                      type="radio"
                      name="capa"
                      checked={capa?.id === a.id}
                      onChange={() => p("capaId", a.id)}
                      className="h-5 w-5 accent-[#ff3ea5]"
                    />{" "}
                    Usar como capa
                  </label>
                </div>
              )}
            </figure>
          ))}
          {capa?.mini && (
            <div>
              <p className="text-small font-semibold">Ponto de foco da capa</p>
              <p className={`text-small ${fraco}`}>Toque na parte que não pode ser cortada.</p>
              <div className="mt-2 flex items-start gap-3">
                <button
                  type="button"
                  aria-label={`Ponto de foco: ${e.foco[0]}% da esquerda, ${e.foco[1]}% do topo. Use as setas.`}
                  className="relative w-28 shrink-0 cursor-crosshair overflow-hidden rounded-lg"
                  onClick={(x) => {
                    if (!x.detail) return;
                    const r = x.currentTarget.getBoundingClientRect();
                    p("foco", [
                      Math.round(((x.clientX - r.left) / r.width) * 100),
                      Math.round(((x.clientY - r.top) / r.height) * 100),
                    ]);
                  }}
                  onKeyDown={(x) => {
                    const d = (
                      {
                        ArrowLeft: [-5, 0],
                        ArrowRight: [5, 0],
                        ArrowUp: [0, -5],
                        ArrowDown: [0, 5],
                      } as Record<string, [number, number]>
                    )[x.key];
                    if (d) {
                      x.preventDefault();
                      p("foco", [
                        Math.min(100, Math.max(0, e.foco[0] + d[0])),
                        Math.min(100, Math.max(0, e.foco[1] + d[1])),
                      ]);
                    }
                  }}
                >
                  <img src={capa.mini} alt="" className="block w-full" />
                  <span
                    className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_#000]"
                    style={{ left: `${e.foco[0]}%`, top: `${e.foco[1]}%` }}
                  />
                </button>
                <span className="block aspect-[4/5] w-28 overflow-hidden rounded-lg">
                  <img
                    src={capa.mini}
                    alt="Como a capa vai aparecer"
                    className="h-full w-full object-cover"
                    style={{ objectPosition: `${e.foco[0]}% ${e.foco[1]}%` }}
                  />
                </span>
              </div>
            </div>
          )}
        </div>

        <fieldset
          disabled={travada && papel !== "administrador"}
          className="grid min-w-0 content-start gap-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Tipo">
              <select value={e.tipo} onChange={(x) => p("tipo", x.target.value)} className={campo}>
                {TIPOS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Relação com a Vonix">
              <select
                value={e.vinculo}
                onChange={(x) => p("vinculo", x.target.value)}
                className={campo}
              >
                <option value="desconhecido">Ainda não sei (não publica)</option>
                <option value="nenhum">Nenhuma</option>
                <option value="afiliada">Afiliada</option>
                <option value="recebido">Recebeu o produto</option>
                <option value="afiliada_recebido">Afiliada e recebeu o produto</option>
                <option value="pago">Paga</option>
              </select>
            </Campo>
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-small font-semibold">Produtos</legend>
            {e.produtos.map((x, i) => {
              const troca = (n: Partial<(typeof e.produtos)[number]>) =>
                p(
                  "produtos",
                  e.produtos.map((y, j) => (j === i ? { ...y, ...n } : y)),
                );
              return (
                <div
                  key={x.slug}
                  className="flex flex-wrap items-center gap-x-3 rounded-xl bg-white/5 px-3 py-1"
                >
                  <span className="min-w-0 flex-1 break-words text-small font-medium">
                    {nomeDoProduto(x.slug)}
                  </span>
                  <select
                    aria-label={`Como ${nomeDoProduto(x.slug)} aparece`}
                    value={x.uso}
                    onChange={(y) => troca({ uso: y.target.value as "usado" })}
                    className={`${campo} w-auto`}
                  >
                    <option value="usado">Foi usado</option>
                    <option value="apresentado">Só aparece</option>
                  </select>
                  <Marcar
                    rotulo="Confirmado"
                    valor={x.confirmado}
                    mudar={(v) => troca({ confirmado: v })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      p(
                        "produtos",
                        e.produtos.filter((_, j) => j !== i),
                      )
                    }
                    className="min-h-[44px] px-2 text-small underline"
                  >
                    Tirar
                  </button>
                </div>
              );
            })}
            <select
              aria-label="Juntar produto"
              value={novoProduto}
              onChange={(x) => {
                const s = x.target.value;
                setNovoProduto("");
                if (s && !e.produtos.some((y) => y.slug === s))
                  p("produtos", [
                    ...e.produtos,
                    {
                      slug: s,
                      uso: e.tipo === "recebido" ? "apresentado" : "usado",
                      confirmado: false,
                    },
                  ]);
              }}
              className={campo}
            >
              <option value="">Juntar produto ou combo…</option>
              {catalogo.map((x) => (
                <option key={x.slug} value={x.slug}>
                  {x.name}
                </option>
              ))}
            </select>
            <p className={`text-small ${fraco}`}>
              Só o produto confirmado aparece no site e na busca.
            </p>
          </fieldset>
          <Etiquetas
            valor={{ origem: e.origem, objetivo: e.objetivo, textura: e.textura }}
            mudar={(v) =>
              setE((x) => ({
                ...x,
                origem: v["origem"]!,
                objetivo: v["objetivo"]!,
                textura: v["textura"]!,
              }))
            }
          />
          <Campo rotulo="Legenda pública">
            <textarea
              value={e.legenda}
              maxLength={600}
              rows={2}
              onChange={(x) => p("legenda", x.target.value)}
              className={`${campo} h-auto py-2`}
            />
          </Campo>
          <Campo
            rotulo="Relato da pessoa"
            ajuda="Copie como a pessoa escreveu. Não complete nem melhore."
          >
            <textarea
              value={e.relato}
              maxLength={3000}
              rows={3}
              onChange={(x) => p("relato", x.target.value)}
              className={`${campo} h-auto py-2`}
            />
          </Campo>
          <Campo
            rotulo="Descrição da imagem"
            ajuda="Para quem não enxerga: diga o que aparece, sem adivinhar quem é a pessoa."
          >
            <input
              value={e.alt}
              maxLength={300}
              onChange={(x) => p("alt", x.target.value)}
              className={campo}
            />
          </Campo>
          <Campo rotulo="Tempo de uso" ajuda="Só se a pessoa confirmou.">
            <input
              value={e.tempoUso}
              maxLength={80}
              onChange={(x) => p("tempoUso", x.target.value)}
              className={campo}
            />
          </Campo>
          {f.formato === "video" && (
            <Campo rotulo="Transcrição do que é falado">
              <textarea
                value={e.transcricao}
                maxLength={20000}
                rows={4}
                onChange={(x) => p("transcricao", x.target.value)}
                className={`${campo} h-auto py-2`}
              />
            </Campo>
          )}
          {e.tipo === "comparacao" && (
            <div className="grid gap-2 rounded-xl border border-white/15 p-3">
              <Campo rotulo="Como sabemos que é a mesma pessoa e a mesma sequência">
                <input
                  value={e.parProva}
                  maxLength={300}
                  onChange={(x) => p("parProva", x.target.value)}
                  className={campo}
                />
              </Campo>
              <Marcar
                rotulo="Conferi: antes e depois são da mesma pessoa e da mesma sequência"
                valor={e.parValidado}
                mudar={(v) => p("parValidado", v)}
                desligado={!revisor}
              />
            </div>
          )}
          <fieldset className="grid gap-3 rounded-xl border border-white/15 p-3">
            <legend className="px-1 text-small font-semibold">Quem enviou</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo
                rotulo="Identificação interna"
                ajuda="Só a equipe vê. A mesma pessoa usa sempre a mesma."
              >
                <input
                  value={e.autoria.chave}
                  maxLength={80}
                  onChange={(x) =>
                    p("autoria", { ...e.autoria, chave: x.target.value, nome: x.target.value })
                  }
                  className={campo}
                />
              </Campo>
              <Campo
                rotulo="Nome que aparece no site"
                ajuda="Só sai se a autorização permitir o nome."
              >
                <input
                  value={e.autoria.credito}
                  maxLength={80}
                  disabled={e.autoria.anonima}
                  onChange={(x) => p("autoria", { ...e.autoria, credito: x.target.value })}
                  className={`${campo} disabled:opacity-50`}
                />
              </Campo>
            </div>
            <Marcar
              rotulo="Publicar sem nome"
              valor={e.autoria.anonima}
              mudar={(v) => p("autoria", { ...e.autoria, anonima: v })}
            />
          </fieldset>
          <fieldset
            disabled={!revisor}
            className="grid gap-3 rounded-xl border border-white/15 p-3 disabled:opacity-60"
          >
            <legend className="px-1 text-small font-semibold">
              Direitos e destaque {!revisor && "(só revisão)"}
            </legend>
            <Campo rotulo="Autorização">
              <select
                value={e.autorizacaoId ?? ""}
                onChange={(x) => p("autorizacaoId", x.target.value ? Number(x.target.value) : null)}
                className={campo}
              >
                <option value="">Nenhuma (não publica)</option>
                {autorizacoes.valor?.map((a) => (
                  <option key={a.id} value={a.id} disabled={a.situacao === "revogada"}>
                    {a.referencia} (
                    {a.situacao === "valida"
                      ? "comprovada"
                      : a.situacao === "revogada"
                        ? "revogada"
                        : "a comprovar"}
                    )
                  </option>
                ))}
              </select>
            </Campo>
            {aut && (
              <p className={`text-small ${fraco}`}>
                {aut.pessoas || "Pessoas não informadas"} · canais:{" "}
                {aut.canais.join(", ") || "nenhum"} · nome{" "}
                {aut.nome ? "autorizado" : "não autorizado"}
                {aut.restricoes && ` · restrição: ${aut.restricoes}`}
              </p>
            )}
            <div className="grid sm:grid-cols-2">
              {BLOQUEIOS.map(([k, n]) => (
                <Marcar
                  key={k}
                  rotulo={n}
                  valor={e.bloqueios.includes(k)}
                  mudar={(v) =>
                    p("bloqueios", v ? [...e.bloqueios, k] : e.bloqueios.filter((x) => x !== k))
                  }
                  desligado={!revisor}
                />
              ))}
            </div>
            <Marcar
              rotulo="Pode ir para a página inicial"
              valor={e.destaque}
              mudar={(v) => p("destaque", v)}
              desligado={!revisor}
            />
            <Campo
              rotulo="Prioridade na galeria (0 a 100)"
              ajuda="Quanto maior, mais perto do começo em “Em destaque”."
            >
              <input
                type="number"
                min={0}
                max={100}
                value={e.prioridade}
                onChange={(x) =>
                  p(
                    "prioridade",
                    Math.min(100, Math.max(0, Math.round(Number(x.target.value) || 0))),
                  )
                }
                className={`${campo} w-28`}
              />
            </Campo>
          </fieldset>
          <Campo rotulo="Anotação da equipe">
            <textarea
              value={e.anotacao}
              maxLength={1000}
              rows={2}
              onChange={(x) => p("anotacao", x.target.value)}
              className={`${campo} h-auto py-2`}
            />
          </Campo>
        </fieldset>
      </div>
      <details className="text-small">
        <summary className="min-h-[44px] cursor-pointer py-3 font-semibold">Histórico</summary>
        <ul className="grid gap-1">
          {f.historico.map((h, i) => (
            <li key={i}>
              <span className={fraco}>{diaHora(h.em)}</span> · {h.quem}{" "}
              {ACOES_NOME[h.acao] ?? h.acao}
              {h.motivo && `: ${motivo(h.motivo)}`}
            </li>
          ))}
        </ul>
      </details>
      <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-[#140a26] p-3">
        {aviso && (
          <div className="min-w-0 flex-1">
            <Aviso tom={aviso.tom}>{aviso.texto}</Aviso>
          </div>
        )}
        <button type="button" onClick={fechar} className={botao}>
          Fechar
        </button>
        <button
          type="button"
          disabled={!mudancas || ocupado}
          onClick={() => void salvar(mudados)}
          className={botaoForte}
        >
          {ocupado
            ? "Gravando…"
            : !revisor && ["aprovado", "publicado"].includes(f.situacao)
              ? "Pedir mudança"
              : "Gravar"}
        </button>
      </div>
      {lote && (
        <Lote itens={[f]} comecar={lote} fechar={() => setLote("")} pronto={() => undefined} />
      )}
    </div>
  );
}
