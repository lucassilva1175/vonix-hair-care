import { useState } from "react";
import { Bloco, botao, botaoForte, campo, Tabela } from "@/components/painel/pecas";
import { motivo, NOME_PAPEL, O_QUE_FAZ, type Papel } from "@/lib/resultados-painel";
import { Aviso, Campo, diaHora, useLer, usePainel } from "./ligacao";

type Pessoa = { id: number; nome: string; papel: Papel; ativo: boolean; ultimo: string | null };
const PAPEIS = Object.keys(NOME_PAPEL) as Papel[];

/** Um código por pessoa. O código aparece uma vez só; o banco guarda apenas o resumo dele. */
export function Equipe() {
  const { pedir, mudou } = usePainel();
  const { valor, erro } = useLer<Pessoa[]>("equipe", {});
  const [nome, setNome] = useState("");
  const [papel, setPapel] = useState<Papel>("operador");
  const [codigo, setCodigo] = useState<{ nome: string; codigo: string } | null>(null);
  const [falha, setFalha] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const mandar = async (acao: string, dados: object) => {
    setOcupado(true);
    setFalha("");
    setCodigo(null);
    try {
      const r = await pedir<{ ok: boolean; erro?: string; nome: string; codigo?: string }>(
        acao,
        dados,
      );
      if (!r.ok) setFalha(motivo(r.erro ?? ""));
      else {
        if (r.codigo) setCodigo({ nome: r.nome, codigo: r.codigo });
        if (acao === "equipe_criar") setNome("");
        mudou();
      }
    } catch (e) {
      setFalha((e as Error).message);
    }
    setOcupado(false);
  };
  return (
    <div className="grid gap-4">
      <Bloco
        titulo="Dar acesso a uma pessoa"
        ajuda="Cada pessoa entra com o próprio código. Assim o histórico mostra quem fez o quê."
      >
        <div className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Campo rotulo="Nome">
            <input
              value={nome}
              maxLength={60}
              onChange={(e) => setNome(e.target.value)}
              className={campo}
            />
          </Campo>
          <Campo rotulo="O que pode fazer" ajuda={O_QUE_FAZ[papel]}>
            <select
              value={papel}
              onChange={(e) => setPapel(e.target.value as Papel)}
              className={campo}
            >
              {PAPEIS.map((p) => (
                <option key={p} value={p}>
                  {NOME_PAPEL[p]}
                </option>
              ))}
            </select>
          </Campo>
          <button
            type="button"
            disabled={ocupado || nome.trim().length < 2}
            onClick={() => void mandar("equipe_criar", { nome, papel })}
            className={`${botaoForte} sm:mt-6`}
          >
            Criar o código
          </button>
        </div>
        {codigo && (
          <div className="mt-3">
            <Aviso tom="bom">
              Código de {codigo.nome}:{" "}
              <strong data-testid="codigo" className="select-all text-body tracking-wider">
                {codigo.codigo}
              </strong>
              <br />
              Copie agora e entregue só a essa pessoa. Ele não aparece de novo.
            </Aviso>
          </div>
        )}
        {(falha || erro) && (
          <div className="mt-3">
            <Aviso>{falha || erro}</Aviso>
          </div>
        )}
      </Bloco>
      <Bloco
        titulo="Quem tem acesso"
        ajuda="Desligar ou trocar o código vale na hora, mesmo para quem está com o painel aberto."
      >
        <Tabela
          cabeca={["Nome", "Papel", "Última entrada", ""]}
          vazio="Só o dono, com a senha do painel."
          linhas={(valor ?? []).map((p) => [
            <span key="n" className={p.ativo ? "font-medium" : "line-through opacity-60"}>
              {p.nome}
            </span>,
            <select
              key="p"
              aria-label={`Papel de ${p.nome}`}
              value={p.papel}
              disabled={ocupado || !p.ativo}
              onChange={(e) => void mandar("equipe_mudar", { id: p.id, papel: e.target.value })}
              className={`${campo} w-auto`}
            >
              {PAPEIS.map((x) => (
                <option key={x} value={x}>
                  {NOME_PAPEL[x]}
                </option>
              ))}
            </select>,
            diaHora(p.ultimo) || "Nunca entrou",
            <span key="b" className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void mandar("equipe_trocar_codigo", { id: p.id })}
                className={botao}
              >
                {p.ativo ? "Trocar o código" : "Religar com código novo"}
              </button>
              {p.ativo && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => void mandar("equipe_mudar", { id: p.id, ativo: false })}
                  className={botao}
                >
                  Desligar
                </button>
              )}
            </span>,
          ])}
        />
      </Bloco>
    </div>
  );
}
