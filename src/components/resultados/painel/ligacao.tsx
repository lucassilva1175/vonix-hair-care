import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import * as Dialogo from "@radix-ui/react-dialog";
import { fraco } from "@/components/painel/pecas";
import { type Papel, motivo } from "@/lib/resultados-painel";

export class ErroDoPainel extends Error {
  constructor(readonly codigo: string) {
    super(motivo(codigo));
  }
}
export type Pedir = <T>(acao: string, dados?: unknown) => Promise<T>;
export type Ligacao = {
  pedir: Pedir;
  papel: Papel;
  nome: string;
  ir: (tela: string, filtro?: Record<string, unknown>) => void;
  abrir: (id: string) => void;
  versao: number;
  mudou: () => void;
};
export const LigacaoDoPainel = createContext<Ligacao | null>(null);
export const usePainel = () => useContext(LigacaoDoPainel)!;

/** Leitura que refaz sozinha quando algo muda e ignora resposta atrasada. */
export function useLer<T>(acao: string, dados: unknown) {
  const { pedir, versao } = usePainel();
  const [r, setR] = useState<{ valor: T | null; erro: string; lendo: boolean }>({
    valor: null,
    erro: "",
    lendo: true,
  });
  const [vez, setVez] = useState(0);
  const chave = JSON.stringify([acao, dados]);
  const ultima = useRef("");
  useEffect(() => {
    let vivo = true;
    const outra = ultima.current !== chave;
    ultima.current = chave;
    setR((x) => ({ valor: outra ? null : x.valor, erro: "", lendo: true }));
    pedir<T>(acao, dados).then(
      (valor) => {
        if (vivo) setR({ valor, erro: "", lendo: false });
      },
      (e: Error) => {
        if (vivo) setR((x) => ({ ...x, erro: e.message, lendo: false }));
      },
    );
    return () => {
      vivo = false;
    };
  }, [chave, versao, vez, pedir]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...r, refazer: () => setVez((v) => v + 1) };
}

export const Campo = ({
  rotulo,
  ajuda,
  children,
}: {
  rotulo: string;
  ajuda?: string;
  children: ReactNode;
}) => (
  <label className="grid content-start gap-1 text-small font-semibold">
    {rotulo}
    {children}
    {ajuda && <span className={`font-normal ${fraco}`}>{ajuda}</span>}
  </label>
);
export const Marcar = ({
  rotulo,
  valor,
  mudar,
  desligado,
}: {
  rotulo: string;
  valor: boolean;
  mudar: (v: boolean) => void;
  desligado?: boolean;
}) => (
  <label
    className={`flex min-h-[44px] items-center gap-3 text-small ${desligado ? "opacity-50" : "cursor-pointer"}`}
  >
    <input
      type="checkbox"
      checked={valor}
      disabled={desligado}
      onChange={(e) => mudar(e.target.checked)}
      className="h-5 w-5 shrink-0 accent-[#ff3ea5]"
    />{" "}
    {rotulo}
  </label>
);
export const Aviso = ({
  children,
  tom = "ruim",
}: {
  children: ReactNode;
  tom?: "ruim" | "bom" | "neutro";
}) => (
  <div
    role={tom === "ruim" ? "alert" : "status"}
    className={`rounded-xl border p-3 text-small ${tom === "ruim" ? "border-[#ff9a3c] bg-[#ff9a3c]/15" : tom === "bom" ? "border-[#39ff9f]/60 bg-[#39ff9f]/10" : "border-white/20 bg-white/5"}`}
  >
    {children}
  </div>
);

/** Janela por cima do painel, com foco preso e Esc. */
export function Janela({
  titulo,
  fechar,
  larga,
  children,
  rodape,
}: {
  titulo: string;
  fechar: () => void;
  larga?: boolean;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  return (
    <Dialogo.Root
      open
      onOpenChange={(a) => {
        if (!a) fechar();
      }}
    >
      <Dialogo.Portal>
        <Dialogo.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <Dialogo.Content
          aria-describedby={undefined}
          className={`fixed inset-0 z-50 m-auto flex h-dvh flex-col bg-[#140a26] text-white outline-none [color-scheme:dark] sm:h-fit sm:max-h-[92dvh] sm:rounded-2xl sm:border sm:border-white/15 ${larga ? "sm:max-w-[1080px]" : "sm:max-w-[620px]"}`}
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2">
            <Dialogo.Title className="font-display text-h3">{titulo}</Dialogo.Title>
            <Dialogo.Close
              aria-label="Fechar"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/10"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Dialogo.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
          {rodape && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 p-3">
              {rodape}
            </div>
          )}
        </Dialogo.Content>
      </Dialogo.Portal>
    </Dialogo.Root>
  );
}
export const diaHora = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
export const dia = (iso: string | null) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "";
export const baixarTexto = (nome: string, texto: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
