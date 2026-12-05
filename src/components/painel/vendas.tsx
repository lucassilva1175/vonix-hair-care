import { QrCode, Volume2, VolumeX, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Venda } from "@/lib/painel-metricas";
import { brl } from "@/lib/store";
import {
  botao,
  FORMAS,
  fraco,
  guardado,
  guardar,
  hora,
  neon,
  plataforma,
  situacaoNome,
  Vazio,
  verde,
} from "./pecas";

const SOM_KEY = "vonix-painel-som";
const chave = (v: Venda) => `${v.pedido}|${v.situacao}`;

/** Dois bipes curtos feitos no próprio navegador, sem arquivo de áudio. */
function tocar() {
  try {
    const ctx = new AudioContext();
    [880, 1318].forEach((f, i) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain(),
        t = ctx.currentTime + i * 0.13;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
    setTimeout(() => void ctx.close(), 900);
  } catch {
    /* navegador sem áudio */
  }
}

/** Quais pedidos apareceram desde a leitura anterior (a primeira leitura de um recorte não conta). */
export function useNovas(vendas: Venda[], recorte: string) {
  const antes = useRef<{ recorte: string; chaves: Set<string> } | null>(null);
  const [novas, setNovas] = useState<Set<string>>(new Set());
  const [som, setSom] = useState(false);
  const todas = vendas.map(chave).join("\n");
  useEffect(() => setSom(guardado(SOM_KEY) === "1"), []);
  useEffect(() => {
    if (!recorte) {
      antes.current = null;
      return;
    }
    const agora = new Set(todas.split("\n").filter(Boolean));
    if (antes.current?.recorte === recorte) {
      const chegaram = [...agora].filter((k) => !antes.current!.chaves.has(k));
      if (chegaram.length) {
        setNovas(new Set(chegaram));
        if (guardado(SOM_KEY) === "1") tocar();
      }
    } else setNovas(new Set());
    antes.current = { recorte, chaves: agora };
  }, [todas, recorte]);
  const mudarSom = () => {
    const ligar = !som;
    setSom(ligar);
    guardar(SOM_KEY, ligar ? "1" : "");
    if (ligar) tocar();
  };
  return { novas, som, mudarSom };
}

export function AoVivo({
  vendas,
  novas,
  som,
  mudarSom,
  abrir,
}: {
  vendas: Venda[];
  novas: Set<string>;
  som: boolean;
  mudarSom: () => void;
  abrir: (id: string) => void;
}) {
  return (
    <aside className={`${neon} min-w-0 self-start p-4`} aria-label="Vendas ao vivo">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-h3">
          <span
            className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#39ff9f] shadow-[0_0_10px_#39ff9f]"
            aria-hidden="true"
          />{" "}
          Vendas ao vivo
        </h2>
        <button
          type="button"
          onClick={mudarSom}
          aria-pressed={som}
          aria-label={som ? "Desligar som de venda" : "Ligar som de venda"}
          className={`${botao} px-3`}
        >
          {som ? (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {vendas.length === 0 ? (
        <div className="mt-3">
          <Vazio>Quando entrar um pedido, ele aparece aqui.</Vazio>
        </div>
      ) : (
        <ul className="mt-3 grid gap-2">
          {vendas.map((v, i) => (
            <li
              key={`${chave(v)}-${i}`}
              className={
                novas.has(chave(v))
                  ? "animate-in zoom-in-95 slide-in-from-right-10 duration-700"
                  : ""
              }
            >
              <button
                type="button"
                disabled={!v.clienteId}
                onClick={() => abrir(v.clienteId!)}
                className={`grid w-full grid-cols-[2.25rem_1fr] gap-2 rounded-2xl border p-2.5 text-left transition enabled:hover:brightness-125 ${v.situacao === "pago" ? "border-[#39ff9f]/40 bg-[#39ff9f]/10" : "border-[#ff9a3c]/40 bg-[#ff9a3c]/10"} ${novas.has(chave(v)) ? "shadow-[0_0_26px_-4px_#39ff9f]" : ""}`}
              >
                <span className="grid h-9 w-9 place-items-center rounded-full bg-black/40">
                  {v.situacao === "pago" ? (
                    <Wallet className="h-4 w-4 text-[#39ff9f]" aria-hidden="true" />
                  ) : (
                    <QrCode className="h-4 w-4 text-[#ff9a3c]" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 text-small">
                  <span className="flex flex-wrap items-center justify-between gap-x-2">
                    <strong
                      className={`text-body tabular-nums ${v.situacao === "pago" ? verde : ""}`}
                    >
                      {brl(v.valor)}
                    </strong>
                    <span className={fraco}>{hora(v.quando)}</span>
                  </span>
                  <span className="block truncate">{v.itens || "item não informado"}</span>
                  <span className={`block truncate ${fraco}`}>
                    {[plataforma(v.origem), situacaoNome(v.situacao), v.uf]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

export function ListaVendas({
  vendas,
  vazio,
  abrir,
}: {
  vendas: Venda[];
  vazio: string;
  abrir: (id: string) => void;
}) {
  if (!vendas.length) return <Vazio>{vazio}</Vazio>;
  return (
    <ul className="grid gap-2">
      {vendas.map((v, i) => (
        <li key={`${chave(v)}-${i}`}>
          <button
            type="button"
            disabled={!v.clienteId}
            onClick={() => abrir(v.clienteId!)}
            className="grid w-full gap-1 rounded-xl border border-white/10 bg-black/30 p-3 text-left transition enabled:hover:border-[#22d3ee]"
          >
            <span className="flex items-center justify-between gap-3">
              <strong className="font-display text-price tabular-nums">{brl(v.valor)}</strong>
              <span
                className={`rounded-full px-3 py-1 text-small ${v.situacao === "pago" ? "bg-[#39ff9f]/20 text-[#39ff9f]" : "bg-[#ff9a3c]/20 text-[#ffd0a3]"}`}
              >
                {situacaoNome(v.situacao)}
              </span>
            </span>
            <span className="text-small">{v.itens || "itens não informados"}</span>
            <span className={`text-small ${fraco}`}>
              {[
                v.pedido && `Pedido ${v.pedido}`,
                hora(v.quando),
                FORMAS[v.forma] ?? v.forma,
                plataforma(v.origem),
                v.anuncio,
              ]
                .filter(Boolean)
                .join(" · ")}
              {v.clienteId ? " · ver o caminho →" : ""}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
