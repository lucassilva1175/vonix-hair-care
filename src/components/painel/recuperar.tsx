import { linkWhatsApp, type Pessoa } from "@/lib/recuperar";
import { brl } from "@/lib/store";
import { Bloco, botao, fraco, hora } from "./pecas";

const fone = (f: string) => `(${f.slice(0, 2)}) ${f.slice(2, -4)}-${f.slice(-4)}`;

export function Recuperar({
  pessoas,
  ligado,
  demo,
}: {
  pessoas: Pessoa[];
  ligado: boolean;
  demo: boolean;
}) {
  return (
    <Bloco
      titulo="Recuperar vendas"
      ajuda="Quem tentou comprar e não pagou. Quem pagou depois sai sozinho. Nada é enviado automaticamente."
    >
      {!demo && !ligado ? (
        <p className={fraco}>Ainda não ligado: falta criar a tabela de supabase/recuperar.sql.</p>
      ) : pessoas.length === 0 ? (
        <p className={fraco}>Ninguém para recuperar agora.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {pessoas.map((p) => (
            <li
              key={p.whatsapp}
              className="grid content-start gap-1 rounded-2xl border border-white/10 bg-black/30 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{p.nome}</strong>
                <span className="rounded-full bg-[#ff9a3c]/20 px-3 py-1 text-small font-semibold text-[#ffd0a3]">
                  {p.caso}
                </span>
              </div>
              <span className="tabular-nums">{fone(p.whatsapp)}</span>
              <span className={`break-words text-small ${fraco}`}>
                {p.produto || "Produto não informado"}
                {p.valor !== null && ` · ${brl(p.valor)}`}
              </span>
              <span className={`text-small ${fraco}`}>
                {hora(p.quando)} ·{" "}
                {p.tentativas === 0 ? "não gerou pedido" : `${p.tentativas} tentativa(s)`}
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
                  href={linkWhatsApp(p)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Abrir WhatsApp
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}
