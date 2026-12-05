import {
  CreditCard,
  Eye,
  Flag,
  Globe,
  MousePointerClick,
  PartyPopper,
  QrCode,
  ShoppingCart,
  Truck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { duracao, ETAPAS, type Cliente } from "@/lib/painel-metricas";
import type { PedidoNoCaminho } from "@/lib/recuperar";
import { brl } from "@/lib/store";
import { PedidoDoCaminho } from "./pedido-do-caminho";
import {
  ativo,
  botao,
  FOTOS,
  fraco,
  hora,
  neon,
  NOMES,
  Numero,
  produtoNome,
  verde,
  vidro,
} from "./pecas";

const ICONES: Record<string, [LucideIcon, string]> = {
  pagina: [Globe, "#a78bfa"],
  view_item: [Eye, "#22d3ee"],
  add_to_cart: [ShoppingCart, "#ff3ea5"],
  view_cart: [ShoppingCart, "#ff3ea5"],
  begin_checkout: [CreditCard, "#ff9a3c"],
  preencheu_checkout: [CreditCard, "#ff9a3c"],
  add_shipping_info: [Truck, "#ff9a3c"],
  escolheu_frete: [Truck, "#ff9a3c"],
  add_payment_info: [Wallet, "#fff27a"],
  purchase: [PartyPopper, "#39ff9f"],
  saiu_para_pagamento: [CreditCard, "#ff9a3c"],
  aviso_pix_gerado: [QrCode, "#fff27a"],
  aviso_pago: [PartyPopper, "#39ff9f"],
};

export const ondeParou = (c: Cliente) =>
  c.etapa >= 4 ? "Comprou" : `Parou em: ${ETAPAS[c.etapa]}`;

/** As cinco fases acesas até onde a pessoa chegou. */
export function Fases({ etapa, pequeno }: { etapa: number; pequeno?: boolean }) {
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label={`Chegou até: ${ETAPAS[etapa]}`}>
      {ETAPAS.map((nome, i) => (
        <li key={nome} className="grid content-start gap-1 text-center">
          <span
            className={`rounded-full ${pequeno ? "h-1.5" : "h-2.5"} ${i <= etapa ? (etapa >= 4 ? "bg-[#39ff9f] shadow-[0_0_10px_#39ff9f]" : "bg-gradient-to-r from-[#22d3ee] to-[#ff3ea5] shadow-[0_0_10px_#ff3ea5]") : "bg-white/10"}`}
          />
          {!pequeno && (
            <span className={`text-small ${i <= etapa ? "" : "text-white/40"}`}>{nome}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

function Parada({
  icone: Icone,
  cor,
  titulo,
  quando,
  depois,
  atraso = 0,
  children,
}: {
  icone: LucideIcon;
  cor: string;
  titulo: string;
  quando: string;
  depois?: string;
  atraso?: number;
  children: ReactNode;
}) {
  return (
    <li
      className="relative grid grid-cols-[3rem_1fr] items-start gap-3 animate-in fade-in slide-in-from-left-4 fill-mode-both duration-500"
      style={{ animationDelay: `${Math.min(atraso, 14) * 70}ms` }}
    >
      <span
        className="relative z-10 grid h-12 w-12 place-items-center rounded-full border-2 bg-[#150b28]"
        style={{ borderColor: cor, color: cor, boxShadow: `0 0 18px -2px ${cor}` }}
      >
        <Icone className="h-5 w-5" aria-hidden="true" />
      </span>
      <div
        className="min-w-0 rounded-2xl border border-white/10 bg-black/30 p-3 text-small transition hover:border-white/40"
        style={{ borderLeft: `3px solid ${cor}` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-body">{titulo}</strong>
          <span className="flex flex-wrap items-center gap-2">
            {depois && <span className="rounded-full bg-white/10 px-2">{depois}</span>}
            <span className={`tabular-nums ${fraco}`}>{quando}</span>
          </span>
        </div>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  );
}

export function Caminho({
  c,
  voltar,
  anterior,
  proximo,
  pedidos = [],
  demo = false,
}: {
  c: Cliente;
  /** Contato e pedidos ligados a este visitante, do mais novo ao mais antigo. */
  pedidos?: PedidoNoCaminho[] | undefined;
  demo?: boolean;
  voltar: () => void;
  anterior?: (() => void) | undefined;
  proximo?: (() => void) | undefined;
}) {
  const comprou = c.etapa >= 4;
  return (
    <div className="grid gap-4">
      <section className={`${neon} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-h3">
            {pedidos[0]?.nome ?? `Visitante ${c.id}`}
            {c.pedido ? ` · pedido ${c.pedido}` : ""}
          </h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={botao} onClick={anterior} disabled={!anterior}>
              Anterior
            </button>
            <button type="button" className={botao} onClick={proximo} disabled={!proximo}>
              Próximo
            </button>
            <button type="button" className={`${botao} ${ativo}`} onClick={voltar}>
              Voltar à lista
            </button>
          </div>
        </div>
        <p className={`mt-2 text-body font-semibold ${comprou ? verde : "text-[#ffb3d8]"}`}>
          {ondeParou(c)}
          {c.valor !== null && comprou ? ` · ${brl(c.valor)}` : ""}
        </p>
        <div className="mt-3">
          <Fases etapa={c.etapa} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero
          titulo="Primeiro registro"
          valor={<span className="text-body">{hora(c.primeiro)}</span>}
        />
        <Numero
          titulo={c.tempoAteCompra !== null ? "Da chegada até comprar" : "Tempo na loja"}
          valor={<span className="text-body">{duracao(c.tempoAteCompra ?? c.tempoNaLoja)}</span>}
        />
        <Numero
          titulo="Anúncios clicados"
          valor={<span className="text-body">{c.anuncios.length || "nenhum"}</span>}
        />
        <Numero
          titulo="Compra desta pessoa"
          valor={
            <span className="text-body">
              {!comprou
                ? "ainda não"
                : c.primeiraCompra === null
                  ? "não dá para saber"
                  : c.primeiraCompra
                    ? "a primeira"
                    : "já tinha comprado"}
            </span>
          }
        />
      </div>

      {pedidos.length > 0 && (
        <section className={vidro}>
          <h3 className="font-display text-h3">Pedido</h3>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {pedidos.map((p) => (
              <PedidoDoCaminho key={p.pedido || p.quando} p={p} demo={demo} />
            ))}
          </div>
        </section>
      )}

      <section className={vidro}>
        <h3 className="font-display text-h3">Passo a passo</h3>
        <ol className="relative mt-4 grid gap-4 before:absolute before:bottom-6 before:left-[1.35rem] before:top-6 before:w-1 before:rounded-full before:bg-gradient-to-b before:from-[#22d3ee] before:via-[#ff3ea5] before:to-[#ff9a3c] before:shadow-[0_0_16px_#ff3ea5]">
          {c.anuncios.map((a, i) => (
            <Parada
              key={`a${i}`}
              icone={MousePointerClick}
              cor="#22d3ee"
              titulo="Clicou no anúncio"
              quando={hora(a.quando)}
            >
              <strong className="break-words text-[#9ff3ff]">{a.anuncio}</strong>
              <span className={`block ${fraco}`}>
                {[a.campanha && `campanha ${a.campanha}`, a.origem].filter(Boolean).join(" · ")}
              </span>
            </Parada>
          ))}
          {c.passos.map((p, i) => {
            const [Icone, cor] = ICONES[p.tipo] ?? [Globe, "#a78bfa"];
            const foto = p.produto ? FOTOS.get(p.produto) : undefined;
            return (
              <Parada
                key={i}
                icone={Icone}
                cor={cor}
                titulo={NOMES[p.tipo] ?? p.tipo}
                quando={hora(p.quando)}
                depois={p.depois === null ? "início" : `${duracao(p.depois)} depois`}
                atraso={i}
              >
                <span className="flex items-center gap-3">
                  {foto && (
                    <img
                      src={foto}
                      alt=""
                      loading="lazy"
                      className="h-14 w-14 shrink-0 rounded-xl bg-white object-cover"
                    />
                  )}
                  <span className="min-w-0 break-words">
                    {p.produto ? produtoNome(p.produto) : p.caminho}
                    {p.valor !== null && (
                      <strong className={`block ${verde}`}>{brl(p.valor)}</strong>
                    )}
                  </span>
                </span>
              </Parada>
            );
          })}
          <Parada
            icone={comprou ? PartyPopper : Flag}
            cor={comprou ? "#39ff9f" : "#ff6b81"}
            titulo={comprou ? "Missão cumprida: virou cliente" : "Fim do caminho por enquanto"}
            quando={hora(c.ultimo)}
          >
            <span className={fraco}>
              {comprou
                ? `Levou ${duracao(c.tempoAteCompra ?? c.tempoNaLoja)} para comprar.`
                : `Não passou de “${ETAPAS[c.etapa]}”.`}
            </span>
          </Parada>
        </ol>
      </section>
    </div>
  );
}

export function ListaClientes({
  clientes,
  abrir,
  pedidos = [],
}: {
  clientes: Cliente[];
  abrir: (id: string) => void;
  pedidos?: PedidoNoCaminho[] | undefined;
}) {
  return (
    <ul className="grid gap-2">
      {clientes.map((c) => {
        const contato = pedidos.find((p) => p.visita === c.id);
        return (
        <li key={c.id + c.primeiro}>
          <button
            type="button"
            onClick={() => abrir(c.id)}
            className="grid w-full gap-2 rounded-2xl border border-white/10 bg-black/30 p-3 text-left transition hover:border-[#ff3ea5] hover:shadow-[0_0_22px_-8px_#ff3ea5]"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <strong>{contato ? contato.nome : `Visitante ${c.id}`}</strong>
              <span
                className={`rounded-full px-3 py-1 text-small ${c.etapa >= 4 ? "bg-[#39ff9f]/20 text-[#39ff9f]" : c.etapa >= 2 ? "bg-[#ff9a3c]/20 text-[#ffd0a3]" : "bg-white/10"}`}
              >
                {ondeParou(c)}
              </span>
            </span>
            <Fases etapa={c.etapa} pequeno />
            {contato && (
              <span className="break-words text-small">
                {contato.resultado}
                {contato.valor !== null && ` · ${brl(contato.valor)}`}
                {contato.forma && ` · ${contato.forma}`}
              </span>
            )}
            <span className="text-small text-[#9ff3ff]">{c.anuncio}</span>
            <span className={`text-small ${fraco}`}>
              {hora(c.ultimo)} · ficou {duracao(c.tempoNaLoja)} · {c.passos.length}{" "}
              {c.passos.length === 1 ? "passo" : "passos"}
            </span>
          </button>
        </li>
        );
      })}
    </ul>
  );
}
