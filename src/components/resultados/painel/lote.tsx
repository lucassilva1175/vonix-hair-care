import { useState } from "react";
import { botao, botaoForte, campo } from "@/components/painel/pecas";
import { catalogo, OBJETIVOS, ORIGENS, TEXTURAS } from "@/lib/resultados";
import { type Autorizacao, type Item, motivo, type RespostaLote } from "@/lib/resultados-painel";
import { nomeDoProduto } from "./acervo";
import { Aviso, Campo, Janela, Marcar, useLer, usePainel } from "./ligacao";

const ACOES = [
  { id: "enviar_revisao", nome: "Mandar para revisão", papel: 1 },
  { id: "aprovar", nome: "Aprovar", papel: 2 },
  { id: "publicar", nome: "Publicar", papel: 2 },
  { id: "despublicar", nome: "Tirar do ar (volta para aprovado)", papel: 2 },
  { id: "rejeitar", nome: "Rejeitar", papel: 2, motivo: true },
  { id: "arquivar", nome: "Arquivar", papel: 2 },
  { id: "editar", nome: "Mudar produto, origem ou etiquetas", papel: 1 },
  { id: "autorizar", nome: "Ligar a uma autorização", papel: 2 },
  { id: "retirar", nome: "Retirar da galeria", papel: 3, motivo: true },
  { id: "restaurar", nome: "Restaurar para revisão", papel: 3, motivo: true },
] as const;
export const NIVEL = { operador: 1, revisor: 2, administrador: 3 } as const;

/** Ação em várias publicações: primeiro mostra o efeito em cada uma, depois confirma. */
export function Lote({
  itens,
  fechar,
  pronto,
  comecar = "",
}: {
  itens: Item[];
  fechar: () => void;
  pronto: () => void;
  comecar?: string;
}) {
  const { pedir, papel, mudou } = usePainel();
  const [acao, setAcao] = useState(comecar);
  const [texto, setTexto] = useState("");
  const [produto, setProduto] = useState("");
  const [uso, setUso] = useState<"usado" | "apresentado">("usado");
  const [confirmado, setConfirmado] = useState(false);
  const [confirmarTodos, setConfirmarTodos] = useState(false);
  const [vinculo, setVinculo] = useState("");
  const [destaque, setDestaque] = useState("");
  const [etiquetas, setEtiquetas] = useState<Record<string, string[]>>({
    origem: [],
    objetivo: [],
    textura: [],
  });
  const [autorizacao, setAutorizacao] = useState("");
  const [previa, setPrevia] = useState<RespostaLote | null>(null);
  const [feito, setFeito] = useState<RespostaLote | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const autorizacoes = useLer<Autorizacao[]>("autorizacoes", {});
  const a = ACOES.find((x) => x.id === acao);

  const dados = () => {
    if (acao === "autorizar") return { autorizacaoId: Number(autorizacao) };
    if (acao !== "editar") return {};
    const somar = Object.fromEntries(Object.entries(etiquetas).filter(([, v]) => v.length));
    return {
      ...(produto ? { somarProdutos: [{ slug: produto, uso, confirmado }] } : {}),
      ...(confirmarTodos && !produto ? { confirmarProdutos: true } : {}),
      ...(vinculo ? { vinculo } : {}),
      ...(destaque ? { destaque: destaque === "sim" } : {}),
      ...(Object.keys(somar).length ? { somarEtiquetas: somar } : {}),
    };
  };
  const falta =
    !a ||
    ("motivo" in a && texto.trim().length < 3) ||
    (acao === "autorizar" && !autorizacao) ||
    (acao === "editar" && !Object.keys(dados()).length);
  const rodar = async (simular: boolean) => {
    setOcupado(true);
    setErro("");
    try {
      const alvo = simular ? itens.map((i) => i.id) : previa!.filter((r) => r.ok).map((r) => r.id);
      const r = await pedir<RespostaLote>("mudar", {
        ids: alvo,
        acao,
        motivo: texto,
        dados: dados(),
        simular,
      });
      if (simular) setPrevia(r);
      else {
        setFeito([...r, ...previa!.filter((x) => !x.ok)]);
        pronto();
        mudou();
      }
    } catch (e) {
      setErro((e as Error).message);
    }
    setOcupado(false);
  };
  const mexer =
    <T,>(f: (v: T) => void) =>
    (v: T) => {
      f(v);
      setPrevia(null);
    };
  const lista = feito ?? previa;
  const boas = lista?.filter((r) => r.ok).length ?? 0;
  const titulo = (id: string) => {
    const i = itens.find((x) => x.id === id);
    return i?.legenda || i?.produtos.map((p) => nomeDoProduto(p.slug)).join(", ") || id;
  };

  return (
    <Janela
      titulo={`${itens.length} ${itens.length === 1 ? "publicação marcada" : "publicações marcadas"}`}
      fechar={fechar}
      rodape={
        feito ? (
          <button type="button" onClick={fechar} className={botaoForte}>
            Pronto
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={falta || ocupado}
              onClick={() => void rodar(true)}
              className={botao}
            >
              Ver o efeito
            </button>
            <button
              type="button"
              disabled={!previa || !boas || ocupado}
              onClick={() => void rodar(false)}
              className={botaoForte}
            >
              {ocupado ? "Aguarde…" : previa ? `Confirmar em ${boas}` : "Confirmar"}
            </button>
          </>
        )
      }
    >
      <div className="grid gap-4">
        {!feito && (
          <>
            <Campo rotulo="O que fazer">
              <select
                value={acao}
                onChange={(e) => mexer(setAcao)(e.target.value)}
                className={campo}
              >
                <option value="">Escolha</option>
                {ACOES.filter((x) => x.papel <= NIVEL[papel]).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nome}
                  </option>
                ))}
              </select>
            </Campo>
            {a && "motivo" in a && (
              <Campo rotulo="Motivo" ajuda="Fica no histórico, só para a equipe.">
                <input
                  value={texto}
                  maxLength={300}
                  onChange={(e) => mexer(setTexto)(e.target.value)}
                  className={campo}
                />
              </Campo>
            )}
            {acao === "retirar" && (
              <Aviso>
                Sai na hora de todas as telas e links. O arquivo e a chave não voltam por
                importação. O original continua guardado, em área privada.
              </Aviso>
            )}
            {acao === "autorizar" && (
              <Campo
                rotulo="Autorização"
                ajuda="Escolha só a que cobre todas as publicações marcadas. Ligar não aprova nada sozinho."
              >
                <select
                  value={autorizacao}
                  onChange={(e) => mexer(setAutorizacao)(e.target.value)}
                  className={campo}
                >
                  <option value="">Escolha</option>
                  {autorizacoes.valor
                    ?.filter((x) => x.situacao !== "revogada")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.referencia} ({x.situacao === "valida" ? "comprovada" : "a comprovar"})
                      </option>
                    ))}
                </select>
              </Campo>
            )}
            {acao === "editar" && (
              <div className="grid gap-4">
                <p className="text-small text-white/70">
                  Isto soma ao que cada publicação já tem. Nada é apagado.
                </p>
                <Marcar
                  rotulo="Confirmar os produtos que já estão ligados"
                  valor={confirmarTodos}
                  mudar={mexer(setConfirmarTodos)}
                  desligado={!!produto}
                />
                <Campo rotulo="Juntar um produto">
                  <select
                    value={produto}
                    onChange={(e) => mexer(setProduto)(e.target.value)}
                    className={campo}
                  >
                    <option value="">Nenhum</option>
                    {catalogo.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Campo>
                {produto && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      aria-label="Como o produto aparece"
                      value={uso}
                      onChange={(e) => mexer(setUso)(e.target.value as "usado")}
                      className={campo}
                    >
                      <option value="usado">Foi usado</option>
                      <option value="apresentado">Só aparece ou foi recebido</option>
                    </select>
                    <Marcar
                      rotulo="Confirmado com a pessoa"
                      valor={confirmado}
                      mudar={mexer(setConfirmado)}
                    />
                  </div>
                )}
                <Campo rotulo="Relação com a Vonix">
                  <select
                    value={vinculo}
                    onChange={(e) => mexer(setVinculo)(e.target.value)}
                    className={campo}
                  >
                    <option value="">Não mudar</option>
                    <option value="nenhum">Nenhuma</option>
                    <option value="afiliada">Afiliada</option>
                    <option value="recebido">Recebeu o produto</option>
                    <option value="afiliada_recebido">Afiliada e recebeu o produto</option>
                    <option value="pago">Paga</option>
                  </select>
                </Campo>
                <Etiquetas valor={etiquetas} mudar={mexer(setEtiquetas)} />
                {papel !== "operador" && (
                  <Campo rotulo="Pode ir para a página inicial">
                    <select
                      value={destaque}
                      onChange={(e) => mexer(setDestaque)(e.target.value)}
                      className={campo}
                    >
                      <option value="">Não mudar</option>
                      <option value="sim">Sim</option>
                      <option value="nao">Não</option>
                    </select>
                  </Campo>
                )}
              </div>
            )}
          </>
        )}
        {erro && <Aviso>{erro}</Aviso>}
        {lista && (
          <div data-testid="efeito" className="grid gap-2">
            <Aviso tom={boas ? "bom" : "ruim"}>
              {feito ? `Feito em ${boas}.` : `Vai valer para ${boas}.`}{" "}
              {lista.length - boas > 0 &&
                `${lista.length - boas} ${lista.length - boas === 1 ? "fica" : "ficam"} de fora, pelos motivos abaixo.`}
            </Aviso>
            <ul className="grid gap-1 text-small">
              {lista
                .filter((r) => !r.ok)
                .map((r) => (
                  <li key={r.id} className="rounded-lg bg-white/5 p-2">
                    <strong className="break-words">{titulo(r.id)}</strong>
                    <br />
                    {r.erros.map(motivo).join(" ")}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
    </Janela>
  );
}

export function Etiquetas({
  valor,
  mudar,
}: {
  valor: Record<string, string[]>;
  mudar: (v: Record<string, string[]>) => void;
}) {
  const grupo = (
    g: string,
    nome: string,
    opcoes: readonly { id: string; nome: string }[],
    ajuda = "",
  ) => (
    <fieldset>
      <legend className="text-small font-semibold">{nome}</legend>
      {ajuda && <p className="text-small text-white/65">{ajuda}</p>}
      <div className="mt-1 flex flex-wrap gap-2">
        {opcoes.map((o) => {
          const tem = valor[g]?.includes(o.id) ?? false;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={tem}
              onClick={() =>
                mudar({
                  ...valor,
                  [g]: tem ? valor[g]!.filter((x) => x !== o.id) : [...(valor[g] ?? []), o.id],
                })
              }
              className={`${botao} aria-pressed:border-[#ff3ea5] aria-pressed:bg-[#ff3ea5]/25`}
            >
              {o.nome}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
  return (
    <>
      {grupo(
        "origem",
        "Origem",
        ORIGENS,
        "Pode ser mais de uma: uma profissional também pode ser afiliada.",
      )}
      {grupo("objetivo", "Objetivo", OBJETIVOS)}
      {grupo(
        "textura",
        "Tipo de cabelo",
        TEXTURAS,
        "Só o que a pessoa informou. Não escolha pela aparência.",
      )}
    </>
  );
}
