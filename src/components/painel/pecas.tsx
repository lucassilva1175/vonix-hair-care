import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { catalogId } from "@/lib/analytics";
import { brl, products } from "@/lib/store";

export const NOMES: Record<string, string> = {
  pagina: "Abriu uma página",
  view_item: "Viu o produto",
  add_to_cart: "Pôs no carrinho",
  view_cart: "Abriu o carrinho",
  begin_checkout: "Abriu o checkout",
  add_shipping_info: "Frete calculado",
  preencheu_checkout: "Começou a preencher o pagamento",
  escolheu_frete: "Escolheu o frete",
  add_payment_info: "Escolheu como pagar",
  purchase: "Comprou",
  saiu_para_pagamento: "Foi pagar na YouShop",
  aviso_checkout_iniciado: "YouShop: iniciou o checkout",
  aviso_carrinho_abandonado: "YouShop: carrinho abandonado",
  aviso_pix_gerado: "YouShop: gerou o Pix",
  aviso_pago: "YouShop: pagou",
};

const NOME_PRODUTO = new Map(products.map((p) => [catalogId(p.slug), p.name]));
export const FOTOS = new Map(products.map((p) => [catalogId(p.slug), p.images[0]]));
export const produtoNome = (id: string) =>
  NOME_PRODUTO.get(id) ??
  id
    .replace(/^VONIX-/, "")
    .replace(/-/g, " ")
    .toLowerCase();

const PLATAFORMAS: Record<string, string> = {
  meta: "Meta Ads",
  facebook: "Facebook",
  fb: "Facebook",
  instagram: "Instagram",
  ig: "Instagram",
  google: "Google",
  tiktok: "TikTok",
  youshop: "YouShop",
  direto: "Direto / sem marcação",
};
export const plataforma = (origem: string) => PLATAFORMAS[origem] ?? origem;
export const ehMeta = (origem: string) =>
  ["meta", "facebook", "fb", "instagram", "ig"].includes(origem);

export const hora = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
export const pct = (v: number) =>
  `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const vezes = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`;
export const ouTraco = (v: number | null, formato: (n: number) => string = brl) =>
  v === null ? "–" : formato(v);
export const FORMAS: Record<string, string> = { pix: "Pix", card: "Cartão", boleto: "Boleto" };
export const situacaoNome = (s: string) =>
  s === "pago" ? "Aprovada" : s === "pix_gerado" ? "Pix pendente" : "Não concluída";

export const vidro =
  "rounded-2xl border border-white/10 bg-[#140a26]/75 p-4 shadow-[0_20px_50px_-28px_rgba(0,0,0,.95),inset_0_1px_0_rgba(255,255,255,.07)] backdrop-blur-xl";
/** Borda em degradê neon: o fundo escuro fica na área interna e o degradê só na borda. */
export const neon =
  "rounded-2xl border border-transparent [background:linear-gradient(#150b28,#150b28)_padding-box,linear-gradient(135deg,#ff3ea5,#7b3cff_45%,#22d3ee_75%,#ff9a3c)_border-box] shadow-[0_0_34px_-14px_#ff3ea5]";
export const fraco = "text-white/65";
export const botao =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] px-4 text-small font-semibold transition hover:border-[#22d3ee] hover:shadow-[0_0_18px_-4px_#22d3ee] disabled:opacity-40";
export const botaoForte =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-r from-[#ff3ea5] to-[#ff9a3c] px-6 text-small font-semibold text-[#16051f] shadow-[0_0_30px_-8px_#ff3ea5] disabled:opacity-50";
export const ativo =
  "!border-[#ff3ea5] bg-gradient-to-r from-[#ff3ea5]/35 to-[#7b3cff]/35 text-white shadow-[0_0_22px_-4px_#ff3ea5]";
export const campo =
  "h-11 w-full rounded-xl border border-white/20 bg-[#0d0619] px-3 text-body text-white focus:border-[#22d3ee]";
export const verde = "text-[#39ff9f]";
export const vermelho = "text-[#ff6b81]";

export type Tom = "bom" | "ruim" | undefined;

export function Numero({
  titulo,
  valor,
  nota,
  icone: Icone,
  muda,
  tom,
  brilho,
}: {
  titulo: string;
  valor: ReactNode;
  nota?: string | undefined;
  icone?: LucideIcon;
  muda?: number | null;
  tom?: Tom;
  brilho?: boolean;
}) {
  return (
    <div
      className={`${brilho ? `${neon} p-4` : vidro} min-w-0 animate-in fade-in slide-in-from-bottom-2 duration-500`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`text-small ${fraco}`}>{titulo}</div>
        {Icone && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#ff3ea5]/30 to-[#22d3ee]/30 text-white">
            <Icone className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div
        className={`mt-1 break-words font-display text-h2 font-bold tabular-nums ${tom === "bom" ? verde : tom === "ruim" ? vermelho : ""}`}
      >
        {valor}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-small">
        {typeof muda === "number" && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 font-semibold ${muda >= 0 ? "bg-[#39ff9f]/15 text-[#39ff9f]" : "bg-[#ff6b81]/15 text-[#ff6b81]"}`}
          >
            {muda >= 0 ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {pct(Math.abs(muda))}
          </span>
        )}
        {nota && <span className={fraco}>{nota}</span>}
      </div>
    </div>
  );
}

export function Bloco({
  titulo,
  ajuda,
  acao,
  children,
}: {
  titulo: string;
  ajuda?: string;
  acao?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`${vidro} min-w-0`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-h3">{titulo}</h2>
          {ajuda && <p className={`mt-1 text-small ${fraco}`}>{ajuda}</p>}
        </div>
        {acao}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export const Vazio = ({ children }: { children: ReactNode }) => (
  <p className={`rounded-xl border border-dashed border-white/15 p-4 text-small ${fraco}`}>
    {children}
  </p>
);

export function Tabela({
  cabeca,
  linhas,
  vazio,
}: {
  cabeca: string[];
  linhas: ReactNode[][];
  vazio: string;
}) {
  if (!linhas.length) return <Vazio>{vazio}</Vazio>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-left text-small">
        <thead>
          <tr className={fraco}>
            {cabeca.map((c) => (
              <th key={c} className="px-2 py-2 font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i} className="border-t border-white/10 transition-colors hover:bg-white/5">
              {l.map((c, j) => (
                <td key={j} className="px-2 py-2 align-top tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const guardado = (chave: string) => {
  try {
    return localStorage.getItem(chave) ?? "";
  } catch {
    return "";
  }
};
export const guardar = (chave: string, valor: string) => {
  try {
    if (valor) localStorage.setItem(chave, valor);
    else localStorage.removeItem(chave);
  } catch {
    /* sem armazenamento */
  }
};

/** Ajustes do dono (custos, metas, regras): ficam só neste aparelho. No exemplo, nada é lido nem salvo. */
export function useGuardado<T extends object>(chave: string, inicial: T, exemplo?: T | false) {
  const [valor, setValor] = useState<T>(inicial);
  const [doExemplo, setDoExemplo] = useState<T | null>(null);
  useEffect(() => {
    try {
      setValor({ ...inicial, ...(JSON.parse(guardado(chave) || "{}") as Partial<T>) });
    } catch {
      /* guardado estragado: fica o começo */
    }
    // `inicial` é constante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  const mudar = useCallback(
    (novo: T) => {
      if (exemplo) return setDoExemplo(novo);
      setValor(novo);
      guardar(chave, JSON.stringify(novo));
    },
    [chave, exemplo],
  );
  return [exemplo ? (doExemplo ?? exemplo) : valor, mudar] as const;
}

export const numero = (texto: string) =>
  Number(texto.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) || 0;

/** Campo de número que aceita vírgula. */
export function CampoNumero({
  rotulo,
  valor,
  mudar,
}: {
  rotulo: string;
  valor: number;
  mudar: (v: number) => void;
}) {
  const [texto, setTexto] = useState("");
  useEffect(() => {
    setTexto((t) => (numero(t) === valor ? t : valor ? String(valor).replace(".", ",") : ""));
  }, [valor]);
  return (
    <label className="grid content-end gap-1 text-small">
      {rotulo}
      <input
        inputMode="decimal"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          mudar(numero(e.target.value));
        }}
        placeholder="0"
        className={campo}
      />
    </label>
  );
}
