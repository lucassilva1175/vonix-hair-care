import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArchiveX,
  BadgeCheck,
  FileCheck2,
  Images,
  LogOut,
  Star,
  Upload,
  UsersRound,
} from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  botao,
  botaoForte,
  campo,
  fraco,
  guardado,
  guardar,
  vidro,
} from "@/components/painel/pecas";
import { Acervo, type FiltroDoAcervo } from "@/components/resultados/painel/acervo";
import { Autorizacoes } from "@/components/resultados/painel/autorizacoes";
import { Destaques } from "@/components/resultados/painel/destaques";
import { Enviar } from "@/components/resultados/painel/enviar";
import { Equipe } from "@/components/resultados/painel/equipe";
import { FichaDaPublicacao } from "@/components/resultados/painel/ficha";
import {
  Aviso,
  ErroDoPainel,
  LigacaoDoPainel,
  type Pedir,
  useLer,
} from "@/components/resultados/painel/ligacao";
import { HistoricoDeImportacoes, Planilha } from "@/components/resultados/painel/planilha";
import {
  NOME_ESTADO,
  NOME_PAPEL,
  NOME_SITUACAO,
  type Papel,
  type Situacao,
  type Totais,
} from "@/lib/resultados-painel";
import { entrarNoPainel, pedirAoPainel } from "@/lib/resultados-painel.functions";

/** Gestão da galeria "Resultados reais". Funciona com a galeria ainda desligada para o público. */
export const Route = createFileRoute("/admin/resultados")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Resultados reais · Painel Vonix" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Painel,
});

const CRACHA_DONO = "vonix-painel-entrada";
const CRACHA_EQUIPE = "vonix-resultados-entrada";
const TELAS = [
  ["acervo", "Acervo", Images],
  ["revisao", "Revisão", BadgeCheck],
  ["destaques", "Destaques", Star],
  ["importacoes", "Importações", Upload],
  ["retiradas", "Retiradas", ArchiveX],
  ["autorizacoes", "Autorizações", FileCheck2],
  ["equipe", "Equipe", UsersRound],
] as const;
type Tela = (typeof TELAS)[number][0];
const VIVAS: Situacao[] = [
  "rascunho",
  "em_revisao",
  "aprovado",
  "publicado",
  "rejeitado",
  "arquivado",
];
const fundo =
  "min-h-screen bg-[#0a0314] text-white [color-scheme:dark] [background-image:radial-gradient(60rem_40rem_at_10%_-10%,#ff3ea52e,transparent),radial-gradient(50rem_40rem_at_100%_0%,#22d3ee1f,transparent)]";
const sairDaqui = () => {
  guardar(CRACHA_EQUIPE, "");
};

function Painel() {
  const [cracha, setCracha] = useState(() => guardado(CRACHA_EQUIPE) || guardado(CRACHA_DONO));
  const [quem, setQuem] = useState<{ nome: string; papel: Papel } | null>(null);
  const [conferindo, setConferindo] = useState(!!cracha);
  const [aviso, setAviso] = useState("");
  const [versao, setVersao] = useState(0);
  const [tela, setTela] = useState<Tela>("acervo");
  const [filtro, setFiltro] = useState<{ vez: number; f: FiltroDoAcervo }>({ vez: 0, f: {} });
  const [aberta, setAberta] = useState("");

  const pedir = useCallback<Pedir>(
    async (acao, dados) => {
      const r = await pedirAoPainel({ data: { cracha, acao, dados: dados ?? {} } }).catch(
        () => null,
      );
      if (!r) throw new ErroDoPainel("banco_falhou");
      if (!r.ok) {
        if ("entrar" in r && r.entrar) {
          sairDaqui();
          setQuem(null);
          setCracha("");
          setAviso(r.erro);
        }
        throw new ErroDoPainel(r.erro);
      }
      // O papel vem sempre do servidor: se mudou, a tela acompanha.
      setQuem((q) => (q?.nome === r.quem.nome && q.papel === r.quem.papel ? q : r.quem));
      return JSON.parse(r.json);
    },
    [cracha],
  );
  useEffect(() => {
    if (!cracha) return setConferindo(false);
    let vivo = true;
    pedir("quem")
      .catch((e: Error) => {
        if (vivo) setAviso(e.message);
      })
      .finally(() => {
        if (vivo) setConferindo(false);
      });
    return () => {
      vivo = false;
    };
  }, [cracha, pedir]);
  const mudou = useCallback(() => setVersao((v) => v + 1), []);
  const ir = useCallback((t: string, f: Record<string, unknown> = {}) => {
    setFiltro((x) => ({ vez: x.vez + 1, f }));
    setTela(t as Tela);
    window.scrollTo({ top: 0 });
  }, []);
  const ligacao = useMemo(
    () =>
      quem && { pedir, papel: quem.papel, nome: quem.nome, ir, abrir: setAberta, versao, mudou },
    [pedir, quem, ir, versao, mudou],
  );

  if (!ligacao)
    return conferindo ? (
      <div className={`${fundo} grid place-items-center`}>
        <p role="status" className={fraco}>
          Abrindo o painel…
        </p>
      </div>
    ) : (
      <Entrada
        aviso={aviso}
        pronto={(c, papel, nome) => {
          guardar(c.startsWith("eq.") ? CRACHA_EQUIPE : CRACHA_DONO, c);
          setAviso("");
          setQuem({ nome, papel });
          setCracha(c);
        }}
      />
    );
  const telas = TELAS.filter(([k]) => k !== "equipe" || ligacao.papel === "administrador");
  return (
    <LigacaoDoPainel.Provider value={ligacao}>
      <div className={fundo}>
        <div className="container-site grid gap-5 py-5">
          <header className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-h2">Resultados reais</h1>
              <p className={`text-small ${fraco}`}>
                {ligacao.nome} · {NOME_PAPEL[ligacao.papel]}
              </p>
            </div>
            {!cracha.startsWith("eq.") && (
              <Link to="/jornada" className={botao}>
                Voltar ao Dashboard
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                guardar(cracha.startsWith("eq.") ? CRACHA_EQUIPE : CRACHA_DONO, "");
                setQuem(null);
                setCracha("");
              }}
              className={`${botao} gap-2`}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sair
            </button>
          </header>
          <nav
            aria-label="Seções dos resultados"
            className="-mx-[16px] flex gap-2 overflow-x-auto px-[16px] pb-1"
          >
            {telas.map(([k, nome, Icone]) => (
              <button
                key={k}
                type="button"
                aria-current={tela === k ? "page" : undefined}
                onClick={() => ir(k)}
                className={`${botao} shrink-0 gap-2 aria-[current=page]:border-[#ff3ea5] aria-[current=page]:bg-[#ff3ea5]/25`}
              >
                <Icone className="h-4 w-4" aria-hidden="true" /> {nome}
              </button>
            ))}
          </nav>
          <main className="grid min-w-0 gap-5">
            {(tela === "acervo" || tela === "revisao") && <Resumo />}
            {tela === "acervo" && (
              <Acervo
                key={filtro.vez}
                situacoes={VIVAS}
                inicial={filtro.f}
                vazio="Nada por aqui com estes filtros."
              />
            )}
            {tela === "revisao" && (
              <Acervo
                key={filtro.vez}
                situacoes={["em_revisao", "aprovado"]}
                inicial={{ situacoes: ["em_revisao"], ...filtro.f }}
                vazio="Nada esperando revisão."
              />
            )}
            {tela === "destaques" && <Destaques />}
            {tela === "importacoes" && (
              <>
                <Enviar />
                <Planilha />
                <HistoricoDeImportacoes />
              </>
            )}
            {tela === "retiradas" && (
              <>
                <Aviso tom="neutro">
                  Retirada some na hora do site e dos links, e não volta por envio nem por planilha.
                  O original continua guardado em área privada. Apagar de vez é outra coisa: só com
                  pedido por escrito, pelo passo a passo do guia.
                </Aviso>
                <Acervo key={filtro.vez} situacoes={["retirado"]} vazio="Nada foi retirado." />
              </>
            )}
            {tela === "autorizacoes" && <Autorizacoes />}
            {tela === "equipe" && ligacao.papel === "administrador" && <Equipe />}
          </main>
        </div>
      </div>
      {aberta && <FichaDaPublicacao id={aberta} fechar={() => setAberta("")} />}
    </LigacaoDoPainel.Provider>
  );
}

function Resumo() {
  const { valor: t, erro } = useLer<Totais>("totais", {});
  if (erro) return <Aviso>{erro}</Aviso>;
  const n = (v: number | undefined) => (v ?? 0).toLocaleString("pt-BR");
  const gb = (v: number) => (v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const arquivos = Object.values(t?.arquivos ?? {}).reduce((a, b) => a + b, 0);
  return (
    <section aria-label="Números do acervo" className="grid gap-3 lg:grid-cols-[2fr_1fr]">
      <div className={vidro}>
        <h2 className="text-body font-semibold">Publicações</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-small sm:grid-cols-4">
          <Total nome="No site agora" valor={n(t?.noAr)} />
          {(Object.keys(NOME_SITUACAO) as Situacao[]).map((s) => (
            <Total key={s} nome={NOME_SITUACAO[s]} valor={n(t?.publicacoes[s])} />
          ))}
        </dl>
        {t && (t.publicacoes.publicado ?? 0) > t.noAr && (
          <p className="mt-3 text-small text-[#ffc48f]">
            {n((t.publicacoes.publicado ?? 0) - t.noAr)}{" "}
            {(t.publicacoes.publicado ?? 0) - t.noAr === 1
              ? "publicada não aparece"
              : "publicadas não aparecem"}{" "}
            no site porque perderam a autorização ou o arquivo.
          </p>
        )}
      </div>
      <div className={vidro}>
        <h2 className="text-body font-semibold">Cuidar agora</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-small">
          <Total nome="Aprovadas em 7 dias" valor={n(t?.aprovadasNaSemana)} />
          <Total nome="Pedidos de mudança" valor={n(t?.propostas)} />
          <Total nome="Autorização vence em 30 dias" valor={n(t?.vencendo)} />
          <Total
            nome="Arquivos fora do pronto"
            valor={n(arquivos - (t?.arquivos["pronto"] ?? 0))}
          />
        </dl>
      </div>
      <p className={`text-small lg:col-span-2 ${fraco}`}>
        {n(arquivos)} arquivos de foto e vídeo:{" "}
        {Object.entries(t?.arquivos ?? {})
          .map(([k, v]) => `${n(v)} ${(NOME_ESTADO[k] ?? k).toLowerCase()}`)
          .join(", ") || "nenhum"}
        . Originais: {gb(t?.bytes ?? 0)} GB. Cópias para o site: {gb(t?.bytesCopias ?? 0)} GB.
      </p>
    </section>
  );
}
const Total = ({ nome, valor }: { nome: string; valor: string }) => (
  <div>
    <dt className={fraco}>{nome}</dt>
    <dd className="font-display text-h2 font-bold tabular-nums">{valor}</dd>
  </div>
);

function Entrada({
  aviso,
  pronto,
}: {
  aviso: string;
  pronto: (cracha: string, papel: Papel, nome: string) => void;
}) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setErro("");
    const r = await entrarNoPainel({ data: { senha } }).catch(() => ({
      ok: false as const,
      reason: "O painel não respondeu. Tente de novo.",
    }));
    if (r.ok) return pronto(r.cracha, r.papel, r.nome);
    setErro(r.reason);
    setOcupado(false);
  };
  return (
    <div className={`${fundo} grid place-items-center p-4`}>
      <form onSubmit={(e) => void entrar(e)} className={`${vidro} grid w-full max-w-[420px] gap-4`}>
        <h1 className="font-display text-h2">Resultados reais</h1>
        <label className="grid gap-1 text-small font-semibold">
          Senha do painel ou seu código
          <input
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            className={campo}
          />
        </label>
        {(erro || aviso) && <Aviso>{erro || aviso}</Aviso>}
        <button type="submit" disabled={!senha || ocupado} className={botaoForte}>
          {ocupado ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
