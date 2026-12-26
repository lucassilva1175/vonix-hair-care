import { Download, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { Bloco, botao, botaoForte, fraco, Tabela } from "@/components/painel/pecas";
import { type LinhaImportada, motivo } from "@/lib/resultados-painel";
import { escreverCsv, LIMITE_LINHAS, LIMITE_TEXTO, MODELO } from "@/lib/resultados-csv";
import { Aviso, baixarTexto, diaHora, useLer, usePainel } from "./ligacao";

type Resposta = {
  ok: boolean;
  erro?: string;
  importacao: number | null;
  resumo: Record<string, number>;
  linhas: LinhaImportada[];
  publicacoes: number;
};
const NOME: Record<string, string> = {
  importada: "Entra",
  vinculada: "Já existe ou completa",
  pendente: "Entra em revisão, com pendência",
  erro: "Não entra",
};
const FEITO: Record<string, string> = {
  importada: "Entrou",
  vinculada: "Já existia ou completou",
  pendente: "Em revisão, com pendência",
  erro: "Não entrou",
};
const ORDEM = ["importada", "vinculada", "pendente", "erro"];

const relatorio = (linhas: LinhaImportada[]) =>
  escreverCsv([
    ["linha", "chave_externa", "situacao", "motivo", "publicacao"],
    ...linhas.map((l) => [l.linha, l.chave, l.resultado, motivo(l.motivo), l.id ?? ""]),
  ]);

/** Planilha em dois tempos: primeiro mostra o que aconteceria, sem gravar nada; depois confirma. */
export function Planilha() {
  const { pedir, abrir, mudou } = usePainel();
  const [arquivo, setArquivo] = useState<{ nome: string; texto: string } | null>(null);
  const [previa, setPrevia] = useState<Resposta | null>(null);
  const [feito, setFeito] = useState<Resposta | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const rodar = async (a: { nome: string; texto: string }, simular: boolean) => {
    setOcupado(true);
    setErro("");
    try {
      const r = await pedir<Resposta>("importar", { texto: a.texto, nome: a.nome, simular });
      if (!r.ok) setErro(motivo(r.erro ?? ""));
      else if (simular) setPrevia(r);
      else {
        setFeito(r);
        mudou();
      }
    } catch (e) {
      setErro((e as Error).message);
    }
    setOcupado(false);
  };
  const escolher = async (f: File | undefined) => {
    setPrevia(null);
    setFeito(null);
    setErro("");
    setArquivo(null);
    if (!f) return;
    if (f.size > LIMITE_TEXTO) return setErro(motivo("planilha_grande"));
    let texto: string;
    // Salva em outra codificação, a planilha viraria texto com letras trocadas: melhor parar antes.
    try {
      texto = new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
    } catch {
      return setErro(
        "A planilha não está em UTF-8. No Excel, salve como “CSV UTF-8 (delimitado por vírgulas)”.",
      );
    }
    const a = { nome: f.name.slice(0, 120), texto };
    setArquivo(a);
    await rodar(a, true);
  };
  const r = feito ?? previa;
  const nomes = feito ? FEITO : NOME;
  const problemas =
    r?.linhas.filter((l) => l.resultado === "erro" || l.resultado === "pendente") ?? [];
  const entram = r ? r.linhas.length - (r.resumo["erro"] ?? 0) : 0;

  return (
    <Bloco
      titulo="Importar por planilha"
      ajuda={`Envie antes as fotos e vídeos. A planilha liga cada linha ao arquivo pelo nome. Até ${LIMITE_LINHAS.toLocaleString("pt-BR")} linhas por vez.`}
      acao={
        <button
          type="button"
          onClick={() => baixarTexto("modelo-resultados-vonix.csv", MODELO)}
          className={`${botao} gap-2`}
        >
          <Download className="h-4 w-4" aria-hidden="true" /> Baixar o modelo
        </button>
      }
    >
      <label className="flex min-h-[64px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-white/25 p-4 focus-within:border-[#22d3ee]">
        <FileSpreadsheet className="h-7 w-7 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words text-body font-semibold">
          {arquivo?.nome ?? "Escolher a planilha (CSV)"}
        </span>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            void escolher(e.target.files?.[0]);
            e.target.value = "";
          }}
          className="sr-only"
        />
      </label>
      {ocupado && (
        <p role="status" className={`mt-3 text-small ${fraco}`}>
          Conferindo linha por linha…
        </p>
      )}
      {erro && (
        <div className="mt-3">
          <Aviso>{erro}</Aviso>
        </div>
      )}
      {r && (
        <div data-testid={feito ? "importado" : "previa"} className="mt-4 grid gap-3">
          <Aviso tom={feito ? "bom" : "neutro"}>
            {feito ? "Importação gravada." : "Isto é só uma prévia. Nada foi gravado ainda."}
          </Aviso>
          <ul className="grid gap-2 text-small sm:grid-cols-4">
            {ORDEM.map((k) => (
              <li key={k} data-resumo={k} className="rounded-xl bg-white/5 p-3">
                <strong className="block text-h3 tabular-nums">{r.resumo[k] ?? 0}</strong>
                {nomes[k]}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {!feito && (
              <button
                type="button"
                disabled={ocupado || !entram}
                onClick={() => void rodar(arquivo!, false)}
                className={botaoForte}
              >
                Importar {entram} {entram === 1 ? "linha" : "linhas"}
              </button>
            )}
            <button
              type="button"
              onClick={() => baixarTexto("relatorio-importacao.csv", relatorio(r.linhas))}
              className={botao}
            >
              Baixar o relatório
            </button>
            {problemas.length > 0 && (
              <button
                type="button"
                onClick={() => baixarTexto("linhas-com-problema.csv", relatorio(problemas))}
                className={botao}
              >
                Só as linhas com problema ({problemas.length})
              </button>
            )}
          </div>
          {problemas.length > 0 && (
            <Tabela
              cabeca={["Linha", "Chave", "Situação", "O que resolver"]}
              vazio=""
              linhas={problemas.slice(0, 100).map((l) => [
                l.linha,
                <span key="c" className="break-all">
                  {l.chave}
                </span>,
                nomes[l.resultado],
                <span key="m">
                  {motivo(l.motivo)}{" "}
                  {l.id && (
                    <button type="button" onClick={() => abrir(l.id!)} className="underline">
                      Abrir
                    </button>
                  )}
                </span>,
              ])}
            />
          )}
          {problemas.length > 100 && (
            <p className={`text-small ${fraco}`}>
              Aqui aparecem as 100 primeiras. O relatório tem todas.
            </p>
          )}
        </div>
      )}
    </Bloco>
  );
}

type Importacao = {
  id: number;
  origem: string;
  nome: string;
  resumo: Record<string, number>;
  por: string;
  em: string;
};
export function HistoricoDeImportacoes() {
  const { pedir } = usePainel();
  const { valor, erro } = useLer<Importacao[]>("importacoes", {});
  const [falha, setFalha] = useState("");
  const baixar = async (i: Importacao) => {
    try {
      baixarTexto(
        `importacao-${i.id}.csv`,
        relatorio(await pedir<LinhaImportada[]>("importacoes", { id: i.id })),
      );
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  };
  return (
    <Bloco titulo="Importações feitas">
      {(erro || falha) && <Aviso>{erro || falha}</Aviso>}
      <Tabela
        cabeca={[
          "Quando",
          "De onde",
          "Quem",
          "Entraram",
          "Já existiam",
          "Com pendência",
          "Com erro",
          "",
        ]}
        vazio="Nenhuma importação ainda."
        linhas={(valor ?? []).map((i) => [
          diaHora(i.em),
          <span key="n" className="break-all">
            {i.origem === "legado" ? "Grade antiga do site" : i.nome || "Planilha"}
          </span>,
          i.por,
          ...ORDEM.map((k) => i.resumo[k] ?? 0),
          <button
            key="b"
            type="button"
            onClick={() => void baixar(i)}
            className="min-h-[44px] underline"
          >
            Relatório
          </button>,
        ])}
      />
    </Bloco>
  );
}
