import { useState } from "react";
import { Bloco, botao, botaoForte, campo, fraco, Tabela } from "@/components/painel/pecas";
import { type Autorizacao, motivo } from "@/lib/resultados-painel";
import { Aviso, Campo, dia, Janela, Marcar, useLer, usePainel } from "./ligacao";

const CANAIS = [
  ["site", "Site"],
  ["redes", "Redes sociais"],
  ["anuncios", "Anúncios pagos"],
] as const;
const SITUACAO = { pendente: "A comprovar", valida: "Comprovada", revogada: "Revogada" } as const;
const NOVA = {
  id: 0,
  referencia: "",
  situacao: "pendente" as Autorizacao["situacao"],
  obtidaEm: "",
  responsavel: "",
  pessoas: "",
  canais: [] as string[],
  validade: "",
  nome: false,
  restricoes: "",
  direitos: false,
  versao: 0,
};

/** Registro do que cada pessoa autorizou. O documento fica guardado fora do site; aqui vai só onde encontrar. */
export function Autorizacoes() {
  const { papel } = usePainel();
  const [texto, setTexto] = useState("");
  const { valor, erro } = useLer<Autorizacao[]>("autorizacoes", { texto });
  const [aberta, setAberta] = useState<typeof NOVA | null>(null);
  return (
    <Bloco
      titulo="Autorizações"
      ajuda="Clicar no WhatsApp não é autorização. Registre aqui onde está a comprovação (por exemplo, a data da conversa ou o número do termo)."
      acao={
        <button type="button" onClick={() => setAberta(NOVA)} className={botaoForte}>
          Nova autorização
        </button>
      }
    >
      <input
        aria-label="Procurar autorização"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Procurar pela referência"
        maxLength={80}
        className={`${campo} mb-3`}
      />
      {erro && <Aviso>{erro}</Aviso>}
      <Tabela
        cabeca={["Referência", "Situação", "Canais", "Vale até", "Publicações", ""]}
        vazio="Nenhuma autorização registrada."
        linhas={(valor ?? []).map((a) => [
          <span key="r" className="break-words font-medium">
            {a.referencia}
          </span>,
          SITUACAO[a.situacao],
          a.canais.map((c) => CANAIS.find(([k]) => k === c)?.[1]).join(", ") || "Nenhum",
          dia(a.validade) || "Sem prazo",
          a.publicacoes,
          <button
            key="b"
            type="button"
            onClick={() =>
              setAberta({ ...a, obtidaEm: a.obtidaEm ?? "", validade: a.validade ?? "" })
            }
            className="min-h-[44px] underline"
          >
            Abrir
          </button>,
        ])}
      />
      {valor && valor.length >= 200 && (
        <p className={`mt-2 text-small ${fraco}`}>
          Aparecem as 200 mais novas. Procure pela referência para achar as outras.
        </p>
      )}
      {aberta && (
        <Editar
          a={aberta}
          podeValer={papel !== "operador"}
          podeRevogar={papel === "administrador"}
          fechar={() => setAberta(null)}
        />
      )}
    </Bloco>
  );
}

function Editar({
  a,
  podeValer,
  podeRevogar,
  fechar,
}: {
  a: typeof NOVA;
  podeValer: boolean;
  podeRevogar: boolean;
  fechar: () => void;
}) {
  const { pedir, mudou } = usePainel();
  const [e, setE] = useState(a);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [revogando, setRevogando] = useState<string | null>(null);
  const p = <K extends keyof typeof NOVA>(k: K, v: (typeof NOVA)[K]) =>
    setE((x) => ({ ...x, [k]: v }));
  const travada = a.situacao === "revogada" || (!podeValer && a.situacao === "valida");
  const mandar = async (acao: string, dados: object) => {
    setOcupado(true);
    setErro("");
    try {
      const r = await pedir<{ ok: boolean; erro?: string }>(acao, dados);
      if (r.ok) {
        mudou();
        return fechar();
      }
      setErro(motivo(r.erro ?? ""));
    } catch (x) {
      setErro((x as Error).message);
    }
    setOcupado(false);
  };
  const { id, versao, situacao, ...resto } = e;
  const gravar = () => {
    // Só os campos do cadastro: contagem e outros que vieram na leitura não voltam.
    const {
      referencia,
      obtidaEm,
      responsavel,
      pessoas,
      canais,
      validade,
      nome,
      restricoes,
      direitos,
    } = resto;
    void mandar("autorizacao_salvar", {
      ...(id ? { id, versao } : {}),
      dados: {
        referencia,
        situacao,
        obtidaEm,
        responsavel,
        pessoas,
        canais,
        validade,
        nome,
        restricoes,
        direitos,
      },
    });
  };
  return (
    <Janela
      titulo={a.id ? "Autorização" : "Nova autorização"}
      fechar={fechar}
      rodape={
        travada ? (
          <button type="button" onClick={fechar} className={botao}>
            Fechar
          </button>
        ) : (
          <>
            {a.id > 0 && podeRevogar && revogando === null && (
              <button
                type="button"
                onClick={() => setRevogando("")}
                className={`${botao} mr-auto border-[#ff6b81]/60`}
              >
                Revogar
              </button>
            )}
            <button type="button" onClick={fechar} className={botao}>
              Fechar
            </button>
            <button
              type="button"
              disabled={ocupado || e.referencia.trim().length < 3}
              onClick={gravar}
              className={botaoForte}
            >
              {ocupado ? "Gravando…" : "Gravar"}
            </button>
          </>
        )
      }
    >
      <div className="grid gap-4">
        {a.situacao === "revogada" && <Aviso>Revogada. Nada ligado a ela aparece no site.</Aviso>}
        {revogando !== null && (
          <div className="grid gap-2 rounded-xl border border-[#ff6b81]/60 p-3">
            <Campo
              rotulo="Por que está sendo revogada"
              ajuda="Tudo o que depende dela sai do site na hora, em todas as telas e links."
            >
              <input
                value={revogando}
                maxLength={300}
                onChange={(x) => setRevogando(x.target.value)}
                className={campo}
              />
            </Campo>
            <button
              type="button"
              disabled={ocupado || revogando.trim().length < 3}
              onClick={() => void mandar("autorizacao_revogar", { id: a.id, motivo: revogando })}
              className={`${botao} justify-self-start border-[#ff6b81]`}
            >
              Confirmar a revogação
            </button>
          </div>
        )}
        <fieldset disabled={travada} className="grid gap-4 disabled:opacity-70">
          <Campo
            rotulo="Referência"
            ajuda="Onde está a comprovação. Não cole aqui documento, telefone nem endereço."
          >
            <input
              value={e.referencia}
              maxLength={200}
              onChange={(x) => p("referencia", x.target.value)}
              className={campo}
            />
          </Campo>
          <Campo rotulo="Situação">
            <select
              value={e.situacao}
              disabled={!podeValer}
              onChange={(x) => p("situacao", x.target.value as "valida")}
              className={campo}
            >
              <option value="pendente">A comprovar</option>
              <option value="valida">Comprovada</option>
              {e.situacao === "revogada" && <option value="revogada">Revogada</option>}
            </select>
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Data em que autorizou">
              <input
                type="date"
                value={e.obtidaEm}
                onChange={(x) => p("obtidaEm", x.target.value)}
                className={campo}
              />
            </Campo>
            <Campo rotulo="Vale até" ajuda="Deixe vazio se não há prazo.">
              <input
                type="date"
                value={e.validade}
                onChange={(x) => p("validade", x.target.value)}
                className={campo}
              />
            </Campo>
          </div>
          <Campo rotulo="Quem da equipe conferiu">
            <input
              value={e.responsavel}
              maxLength={120}
              onChange={(x) => p("responsavel", x.target.value)}
              className={campo}
            />
          </Campo>
          <Campo
            rotulo="Quem aparece"
            ajuda="Todas as pessoas retratadas, incluindo as clientes do salão."
          >
            <input
              value={e.pessoas}
              maxLength={300}
              onChange={(x) => p("pessoas", x.target.value)}
              className={campo}
            />
          </Campo>
          <fieldset>
            <legend className="text-small font-semibold">Onde pode aparecer</legend>
            <div className="grid sm:grid-cols-3">
              {CANAIS.map(([k, n]) => (
                <Marcar
                  key={k}
                  rotulo={n}
                  valor={e.canais.includes(k)}
                  mudar={(v) => p("canais", v ? [...e.canais, k] : e.canais.filter((c) => c !== k))}
                />
              ))}
            </div>
          </fieldset>
          <Marcar rotulo="Autorizou mostrar o nome" valor={e.nome} mudar={(v) => p("nome", v)} />
          <Marcar
            rotulo="Imagem das pessoas, conteúdo de terceiros e música foram conferidos"
            valor={e.direitos}
            mudar={(v) => p("direitos", v)}
          />
          <Campo rotulo="Restrições">
            <textarea
              value={e.restricoes}
              maxLength={500}
              rows={2}
              onChange={(x) => p("restricoes", x.target.value)}
              className={`${campo} h-auto py-2`}
            />
          </Campo>
        </fieldset>
        {erro && <Aviso>{erro}</Aviso>}
      </div>
    </Janela>
  );
}
