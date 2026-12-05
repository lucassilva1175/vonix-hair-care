import { linkConversa, type PedidoNoCaminho } from "@/lib/recuperar";
import { brl } from "@/lib/store";
import { botao, fraco, hora, verde } from "./pecas";

export const telefone = (f: string) => `(${f.slice(0, 2)}) ${f.slice(2, -4)}-${f.slice(-4)}`;

/** Quem é, o que pediu e no que deu. */
export function PedidoDoCaminho({ p, demo }: { p: PedidoNoCaminho; demo: boolean }) {
  return (
    <div className="grid content-start gap-1 rounded-2xl border border-white/10 bg-black/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{p.nome}</strong>
        <span
          className={`rounded-full px-3 py-1 text-small font-semibold ${p.pago ? "bg-[#39ff9f]/20 text-[#39ff9f]" : "bg-[#ff9a3c]/20 text-[#ffd0a3]"}`}
        >
          {p.resultado}
        </span>
      </div>
      <span className="tabular-nums">{telefone(p.whatsapp)}</span>
      <span className="break-words text-small">{p.produto || "Produto não informado"}</span>
      <span className="text-small">
        {p.valor !== null && <strong className={verde}>{brl(p.valor)}</strong>}
        {p.frete !== null && ` · frete ${p.frete > 0 ? brl(p.frete) : "grátis"}`}
        {p.forma && ` · ${p.forma}`}
      </span>
      <span className={`text-small ${fraco}`}>
        {hora(p.quando)}
        {p.pedido && ` · pedido ${p.pedido}`}
      </span>
      {p.motivo && (
        <span className="break-words text-small text-[#ffc2cb]">Motivo: {p.motivo}</span>
      )}
      {demo ? (
        <span className={`mt-2 justify-self-start ${botao} opacity-60`}>
          Abrir WhatsApp (exemplo)
        </span>
      ) : (
        <a
          className={`mt-2 justify-self-start ${botao}`}
          href={linkConversa(p)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir WhatsApp
        </a>
      )}
    </div>
  );
}
