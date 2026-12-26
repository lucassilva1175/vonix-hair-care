import { Check, RotateCcw, UploadCloud, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bloco, botao, botaoForte, fraco, Tabela, vidro } from "@/components/painel/pecas";
import { ACEITOS, LIMITES, motivo, NOME_ESTADO } from "@/lib/resultados-painel";
import { enviarArquivo, FalhaNoEnvio, type Resultado } from "./enviar-arquivo";
import { Aviso, diaHora, useLer, usePainel } from "./ligacao";

type Linha = {
  chave: number;
  arquivo: File;
  estado: "fila" | "indo" | "pronto" | "falhou" | "cancelado";
  parte: number;
  etapa: string;
  erro: string;
  definitiva: boolean;
  resultado?: Resultado;
  publicacao?: string;
};
type Modo = "rascunho" | "par" | "guardar";
let proxima = 1;

/** Envio em lote: três arquivos por vez, cada um com o seu andamento. Mandar o mesmo arquivo de novo continua de onde parou. */
export function Enviar() {
  const { pedir, abrir, mudou } = usePainel();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [modo, setModo] = useState<Modo>("rascunho");
  const [sobre, setSobre] = useState(false);
  const [juntando, setJuntando] = useState("");
  const freios = useRef(new Map<number, AbortController>());
  const modoAtual = useRef(modo);
  modoAtual.current = modo;
  const mudar = useCallback(
    (chave: number, n: Partial<Linha>) =>
      setLinhas((l) => l.map((x) => (x.chave === chave ? { ...x, ...n } : x))),
    [],
  );

  const juntar = (arquivos: FileList | null) => {
    if (!arquivos?.length) return;
    // A lista do navegador esvazia junto com o campo: copia antes.
    const novas = [...arquivos].map((arquivo): Linha => ({
      chave: proxima++,
      arquivo,
      estado: "fila",
      parte: 0,
      etapa: "Na fila",
      erro: "",
      definitiva: false,
    }));
    setLinhas((l) => [...l, ...novas]);
  };
  const enviar = useCallback(
    async (l: Linha) => {
      const freio = new AbortController();
      freios.current.set(l.chave, freio);
      mudar(l.chave, { estado: "indo", etapa: "Começando", erro: "" });
      try {
        const r = await enviarArquivo(l.arquivo, pedir, freio.signal, (parte, etapa) =>
          mudar(l.chave, { parte, etapa }),
        );
        let publicacao = r.publicacoes[0];
        // Arquivo que já tem publicação não ganha outra.
        if (modoAtual.current === "rascunho" && !publicacao) {
          const s = await pedir<{ ok: boolean; id: string; erro?: string }>("salvar", {
            arquivos: [{ id: r.id, papel: "principal" }],
            dados: { tipo: "outro" },
          });
          if (!s.ok) throw new FalhaNoEnvio(s.erro ?? "banco_falhou");
          publicacao = s.id;
        }
        mudar(l.chave, {
          estado: "pronto",
          parte: 1,
          etapa: "",
          resultado: r,
          ...(publicacao ? { publicacao } : {}),
        });
      } catch (e) {
        if ((e as Error).name === "AbortError") mudar(l.chave, { estado: "cancelado", etapa: "" });
        else
          mudar(l.chave, {
            estado: "falhou",
            etapa: "",
            erro: e instanceof FalhaNoEnvio ? motivo(e.codigo) : (e as Error).message,
            definitiva: e instanceof FalhaNoEnvio && e.definitiva,
          });
      }
      freios.current.delete(l.chave);
    },
    [pedir, mudar],
  );

  const andando = linhas.filter((l) => l.estado === "indo").length;
  const naFila = linhas.filter((l) => l.estado === "fila");
  useEffect(() => {
    for (const l of naFila.slice(0, LIMITES.juntos - andando))
      if (!freios.current.has(l.chave)) void enviar(l);
  }); // a cada mudança da lista, ocupa as vagas livres
  const ocupado = andando + naFila.length > 0;
  const antes = useRef(false);
  useEffect(() => {
    if (antes.current && !ocupado) mudou();
    antes.current = ocupado;
  }, [ocupado, mudou]);
  useEffect(() => {
    if (!ocupado) return;
    const g = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", g);
    return () => window.removeEventListener("beforeunload", g);
  }, [ocupado]);
  const todosOsFreios = freios.current;
  useEffect(() => () => todosOsFreios.forEach((f) => f.abort()), [todosOsFreios]);

  const falhas = linhas.filter(
    (l) => (l.estado === "falhou" && !l.definitiva) || l.estado === "cancelado",
  );
  const prontas = linhas.filter((l) => l.estado === "pronto");
  const conta = (e: Linha["estado"]) => linhas.filter((l) => l.estado === e).length;
  const montarPar = async () => {
    const [a, b] = prontas;
    setJuntando("indo");
    try {
      const s = await pedir<{ ok: boolean; id: string; erro?: string }>("salvar", {
        arquivos: [
          { id: a!.resultado!.id, papel: "antes" },
          { id: b!.resultado!.id, papel: "depois" },
        ],
        dados: { tipo: "comparacao" },
      });
      setJuntando(s.ok ? "" : motivo(s.erro ?? ""));
      if (s.ok) {
        setLinhas([]);
        mudou();
        abrir(s.id);
      }
    } catch (e) {
      setJuntando((e as Error).message);
    }
  };

  return (
    <div className="grid gap-4">
      <Bloco
        titulo="Enviar fotos e vídeos"
        ajuda={`Fotos JPEG, PNG ou WebP até ${LIMITES.fotoMB} MB. Vídeos MP4 ou MOV até ${LIMITES.videoMB} MB e ${LIMITES.videoMin} minutos. Vão ${LIMITES.juntos} por vez. Nada vai ao ar sem revisão e autorização.`}
      >
        <fieldset disabled={ocupado} className="mb-4 grid gap-1 text-small">
          <legend className="font-semibold">Como estes arquivos entram</legend>
          {(
            [
              ["rascunho", "Um rascunho para cada arquivo"],
              ["par", "Antes e depois: dois arquivos numa publicação (primeiro o antes)"],
              ["guardar", "Só guardar: a planilha liga depois"],
            ] as const
          ).map(([k, n]) => (
            <label key={k} className="flex min-h-[44px] cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="modo"
                checked={modo === k}
                onChange={() => setModo(k)}
                className="h-5 w-5 accent-[#ff3ea5]"
              />{" "}
              {n}
            </label>
          ))}
        </fieldset>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setSobre(true);
          }}
          onDragLeave={() => setSobre(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSobre(false);
            juntar(e.dataTransfer.files);
          }}
          className={`grid cursor-pointer place-items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center focus-within:border-[#22d3ee] ${sobre ? "border-[#22d3ee] bg-[#22d3ee]/10" : "border-white/25"}`}
        >
          <UploadCloud className="h-8 w-8" aria-hidden="true" />
          <span className="text-body font-semibold">Escolher arquivos</span>
          <span className={`text-small ${fraco}`}>ou arraste para cá</span>
          <input
            type="file"
            multiple
            accept={ACEITOS}
            onChange={(e) => {
              juntar(e.target.files);
              e.target.value = "";
            }}
            className="sr-only"
          />
        </label>
        {linhas.length > 0 && (
          <div className="mt-4 grid gap-3">
            <div className="flex flex-wrap items-center gap-2 text-small">
              <p role="status" className="flex-1">
                {conta("pronto")} de {linhas.length} prontos
                {conta("falhou") > 0 && `, ${conta("falhou")} com falha`}
                {conta("cancelado") > 0 && `, ${conta("cancelado")} cancelados`}.
              </p>
              {ocupado && (
                <button
                  type="button"
                  onClick={() => {
                    setLinhas((l) =>
                      l.map((x) =>
                        x.estado === "fila" ? { ...x, estado: "cancelado", etapa: "" } : x,
                      ),
                    );
                    freios.current.forEach((f) => f.abort());
                  }}
                  className={botao}
                >
                  Cancelar tudo
                </button>
              )}
              {!ocupado && falhas.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setLinhas((l) =>
                      l.map((x) =>
                        falhas.some((y) => y.chave === x.chave)
                          ? { ...x, estado: "fila", parte: 0, etapa: "Na fila", erro: "" }
                          : x,
                      ),
                    )
                  }
                  className={botaoForte}
                >
                  Tentar de novo só o que faltou ({falhas.length})
                </button>
              )}
              {!ocupado && (
                <button type="button" onClick={() => setLinhas([])} className={botao}>
                  Limpar a lista
                </button>
              )}
            </div>
            {modo === "par" &&
              !ocupado &&
              prontas.length > 0 &&
              (prontas.length === 2 ? (
                <button
                  type="button"
                  disabled={juntando === "indo"}
                  onClick={() => void montarPar()}
                  className={`${botaoForte} justify-self-start`}
                >
                  Juntar como antes e depois
                </button>
              ) : (
                <Aviso>
                  Antes e depois precisa de exatamente dois arquivos prontos. Agora há{" "}
                  {prontas.length}.
                </Aviso>
              ))}
            {juntando && juntando !== "indo" && <Aviso>{juntando}</Aviso>}
            <ul
              tabIndex={0}
              aria-label="Arquivos escolhidos"
              className="grid max-h-[440px] gap-2 overflow-y-auto"
            >
              {linhas.map((l) => (
                <LinhaDoEnvio
                  key={l.chave}
                  l={l}
                  cancelar={() =>
                    l.estado === "fila"
                      ? mudar(l.chave, { estado: "cancelado", etapa: "" })
                      : freios.current.get(l.chave)?.abort()
                  }
                  abrir={abrir}
                />
              ))}
            </ul>
          </div>
        )}
      </Bloco>
      <Pendentes />
    </div>
  );
}

function LinhaDoEnvio({
  l,
  cancelar,
  abrir,
}: {
  l: Linha;
  cancelar: () => void;
  abrir: (id: string) => void;
}) {
  const [url, setUrl] = useState("");
  const foto = /^image\/(jpeg|png|webp)$/.test(l.arquivo.type);
  useEffect(() => {
    if (!foto) return;
    const u = URL.createObjectURL(l.arquivo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [l.arquivo, foto]);
  return (
    <li
      data-envio={l.arquivo.name}
      data-estado={l.estado}
      className="flex items-center gap-3 rounded-xl bg-white/5 p-2 text-small"
    >
      <span className="grid h-14 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10">
        {url ? (
          <img src={url} alt="" onError={() => setUrl("")} className="h-full w-full object-cover" />
        ) : foto ? (
          "foto"
        ) : (
          "vídeo"
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{l.arquivo.name}</p>
        {l.estado === "indo" || l.estado === "fila" ? (
          <>
            <div
              role="progressbar"
              aria-label={`Envio de ${l.arquivo.name}`}
              aria-valuenow={Math.round(l.parte * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="my-1 h-2 overflow-hidden rounded-full bg-white/10"
            >
              <div
                className="h-full bg-gradient-to-r from-[#ff3ea5] to-[#ff9a3c]"
                style={{ width: `${Math.max(3, l.parte * 100)}%` }}
              />
            </div>
            <p className={fraco}>{l.etapa}</p>
          </>
        ) : l.estado === "falhou" ? (
          <p className="text-[#ff9aa9]">{l.erro}</p>
        ) : l.estado === "cancelado" ? (
          <p className={fraco}>Cancelado</p>
        ) : (
          <p className={l.resultado?.estado === "pronto" ? "text-[#39ff9f]" : "text-[#ffc48f]"}>
            {l.resultado?.repetido
              ? "Já estava na galeria. Não entrou de novo."
              : l.resultado?.estado === "pronto"
                ? "Pronto"
                : motivo("formato_a_converter")}
          </p>
        )}
      </div>
      {(l.estado === "indo" || l.estado === "fila") && (
        <button
          type="button"
          onClick={cancelar}
          aria-label={`Cancelar ${l.arquivo.name}`}
          className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
      {l.estado === "pronto" &&
        (l.publicacao ? (
          <button type="button" onClick={() => abrir(l.publicacao!)} className={botao}>
            Abrir
          </button>
        ) : (
          <Check className="mr-3 h-5 w-5 text-[#39ff9f]" aria-hidden="true" />
        ))}
      {l.estado === "falhou" && !l.definitiva && (
        <RotateCcw className="mr-3 h-5 w-5 text-white/50" aria-hidden="true" />
      )}
    </li>
  );
}

type Arquivo = {
  id: number;
  nome: string;
  formato: string;
  estado: string;
  erro: string;
  bytes: number;
  em: string;
  usos: number;
};
function Pendentes() {
  const { valor, erro } = useLer<Arquivo[]>("arquivos", {});
  const soltos = useLer<Arquivo[]>("arquivos", { soltos: true });
  const tabela = (l: Arquivo[] | null, vazio: string) => (
    <Tabela
      cabeca={["Arquivo", "Situação", "O que fazer", "Entrou"]}
      vazio={vazio}
      linhas={(l ?? []).slice(0, 100).map((a) => [
        <span key="n" className="break-all">
          {a.nome}
        </span>,
        NOME_ESTADO[a.estado] ?? a.estado,
        motivo(a.erro) ||
          (a.estado === "aguardando_envio"
            ? motivo("envio_incompleto")
            : a.usos
              ? "Nada"
              : "Ligar pela planilha"),
        diaHora(a.em),
      ])}
    />
  );
  return (
    <>
      {erro && <Aviso>{erro}</Aviso>}
      {[
        ["Arquivos que ainda não estão prontos", valor, "Nenhum arquivo parado."] as const,
        [
          "Arquivos guardados sem publicação",
          soltos.valor,
          "Todo arquivo enviado já tem publicação.",
        ] as const,
      ].map(([titulo, lista, vazio]) => (
        <details key={titulo} className={vidro}>
          <summary className="min-h-[44px] cursor-pointer py-2 text-body font-semibold">
            {titulo} ({lista?.length ?? 0})
          </summary>
          <div className="mt-2 max-h-[440px] overflow-y-auto">{tabela(lista, vazio)}</div>
        </details>
      ))}
    </>
  );
}
