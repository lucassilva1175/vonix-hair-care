import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Clock, Flame, LayoutDashboard, Lightbulb, LogOut, Megaphone, QrCode, Route as Caminhos, ShoppingBag, Target, Trophy, Users, Wallet, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GloboVendas } from "@/components/globo-vendas";
import { LOGO } from "@/components/site";
import { catalogId } from "@/lib/analytics";
import { EQUIPE_KEY } from "@/lib/jornada";
import { getJornada } from "@/lib/jornada.functions";
import type { GastoMeta } from "@/lib/meta-gasto.server";
import { painelDemonstracao } from "@/lib/painel-demo";
import { conselhos, duracao, ETAPAS, maiorPerda, SEM_ANUNCIO, variacao, VISITAS_PARA_JULGAR, type Cliente, type LinhaAnuncio, type Painel, type Venda } from "@/lib/painel-metricas";
import { brl, getProduct, products } from "@/lib/store";

export const Route = createFileRoute("/jornada")({
  head: () => ({ meta: [{ title: "Vonix Jornada" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: Jornada,
});

const NOMES: Record<string, string> = {
  pagina: "Abriu uma página",
  view_item: "Viu o produto",
  add_to_cart: "Pôs no carrinho",
  view_cart: "Abriu o carrinho",
  begin_checkout: "Foi ao pagamento",
  add_shipping_info: "Escolheu o frete",
  add_payment_info: "Escolheu como pagar",
  purchase: "Comprou",
  saiu_para_pagamento: "Foi pagar na YouShop",
  aviso_checkout_iniciado: "YouShop: iniciou o checkout",
  aviso_carrinho_abandonado: "YouShop: carrinho abandonado",
  aviso_pix_gerado: "YouShop: gerou o Pix",
  aviso_pago: "YouShop: pagou",
};

const NOME_PRODUTO = new Map(products.map((p) => [catalogId(p.slug), p.name]));
const FOTOS = new Map(products.map((p) => [catalogId(p.slug), p.images[0]]));
const produtoNome = (id: string) => NOME_PRODUTO.get(id) ?? id.replace(/^VONIX-/, "").replace(/-/g, " ").toLowerCase();

const hora = (iso: string) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const FORMAS: Record<string, string> = { pix: "Pix", card: "Cartão", boleto: "Boleto" };

const PERIODOS = [
  [1, "Hoje (24 h)"],
  [7, "7 dias"],
  [30, "30 dias"],
  [90, "90 dias"],
] as const;
const ABAS = [
  ["painel", "Painel", LayoutDashboard],
  ["anuncios", "Anúncios", Megaphone],
  ["vendas", "Vendas", ShoppingBag],
  ["clientes", "Jornada do cliente", Caminhos],
] as const;
type Aba = (typeof ABAS)[number][0];
const FOTO = getProduct("combo-fio-de-luz-shampoo-anti-residuo")?.images[0];

const caixa = "rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 shadow-[0_18px_40px_-24px_rgba(0,0,0,.9)] backdrop-blur";
const fraco = "text-white/60";
const botao = "inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 px-4 text-small font-semibold hover:bg-white/10 disabled:opacity-40";
const botaoForte = "inline-flex min-h-12 items-center justify-center rounded-full bg-[#e8b04b] px-6 text-small font-semibold text-[#1a1018] disabled:opacity-50";
const ativo = "!border-[#e8b04b] bg-[#e8b04b] !text-[#1a1018] shadow-[0_0_24px_-6px_#e8b04b]";

function Numero({ titulo, valor, nota, destaque, icone: Icone, muda }: { titulo: string; valor: ReactNode; nota?: string; destaque?: boolean; icone?: LucideIcon; muda?: number | null }) {
  return (
    <div className={`${caixa} relative overflow-hidden ${destaque ? "!border-[#e8b04b]/60 !from-[#e8b04b]/20 !to-[#b8326e]/10" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className={`text-small ${fraco}`}>{titulo}</div>
        {Icone && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-[#e8b04b]">
            <Icone className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-1 font-display text-h2 tabular-nums">{valor}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-small">
        {typeof muda === "number" && (
          <span className={`inline-flex items-center gap-0.5 rounded-full px-2 font-semibold ${muda >= 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"}`}>
            {muda >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />}
            {pct(Math.abs(muda))}
          </span>
        )}
        {nota && <span className={fraco}>{nota}</span>}
      </div>
    </div>
  );
}

function Bloco({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <section className={caixa}>
      <h2 className="font-display text-h3">{titulo}</h2>
      {ajuda && <p className={`mt-1 text-small ${fraco}`}>{ajuda}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const Vazio = ({ children }: { children: ReactNode }) => <p className={`text-small ${fraco}`}>{children}</p>;

function Funil({ funil }: { funil: number[] }) {
  const perda = maiorPerda(funil);
  return (
    <>
      <ol className="grid gap-1.5">
        {ETAPAS.map((nome, i) => {
          const parte = funil[0] ? funil[i]! / funil[0] : 0;
          return (
            <li key={nome} className="grid gap-1">
              <div
                className={`mx-auto flex min-h-12 items-center justify-center rounded-xl bg-gradient-to-r px-3 text-center ${perda && perda.de + 1 === i ? "from-red-700 to-[#b8326e]" : "from-[#7a1f4f] via-[#b8326e] to-[#c98a35]"}`}
                style={{ width: `${Math.max(46, 100 - i * 4 - (1 - parte) * 34)}%` }}
              >
                <span className="text-small">
                  <strong className="mr-2 font-display text-price tabular-nums">{funil[i]}</strong>
                  {nome} · {pct(parte)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      {perda && (
        <p className="mt-4 rounded-xl bg-red-500/15 p-3 text-small">
          <strong>Maior perda:</strong> de “{ETAPAS[perda.de]}” para “{ETAPAS[perda.de + 1]}” saíram {perda.perdidos} pessoas ({pct(perda.taxa)}).
        </p>
      )}
    </>
  );
}

function Grafico({ dias, gasto }: { dias: Painel["porDia"]; gasto: number }) {
  const gastoDia = gasto / dias.length;
  const maximo = Math.max(1, gastoDia, ...dias.map((d) => d.faturamento));
  const L = 600, A = 180;
  const x = (i: number) => (dias.length > 1 ? (i / (dias.length - 1)) * L : L / 2);
  const y = (v: number) => A - (v / maximo) * (A - 14);
  const linha = dias.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.faturamento).toFixed(1)}`).join(" ");
  const rotulo = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  return (
    <>
      <div className={`mb-2 flex justify-between text-small ${fraco}`}>
        <span>Maior dia: {brl(Math.max(0, ...dias.map((d) => d.faturamento)))}</span>
        <span>
          <span className="text-[#ff7ab8]">● vendeu</span>
          {gasto > 0 && <span className="ml-3 text-white/70">┄ anúncio por dia</span>}
        </span>
      </div>
      <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" role="img" aria-label="Vendas por dia" className="h-48 w-full">
        <defs>
          <linearGradient id="area-vendas" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff4f9d" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ff4f9d" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <line key={g} x1="0" x2={L} y1={A * g - 1} y2={A * g - 1} stroke="white" strokeOpacity="0.08" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${linha} L${x(dias.length - 1)},${A} L${x(0)},${A} Z`} fill="url(#area-vendas)" />
        <path d={linha} fill="none" stroke="#ff4f9d" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {gasto > 0 && <line x1="0" x2={L} y1={y(gastoDia)} y2={y(gastoDia)} stroke="white" strokeOpacity="0.7" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="mt-1 flex justify-between gap-1 overflow-hidden text-small tabular-nums">
        {dias.length <= 8
          ? dias.map((d) => (
              <span key={d.dia} className={`text-center ${fraco}`}>
                {rotulo(d.dia)}
                <br />
                <strong className="text-white">{d.vendas}</strong>
              </span>
            ))
          : [dias[0]!, dias[Math.floor(dias.length / 2)]!, dias.at(-1)!].map((d) => <span key={d.dia} className={fraco}>{rotulo(d.dia)}</span>)}
      </div>
    </>
  );
}

function Estados({ lista }: { lista: Painel["estados"] }) {
  if (!lista.length) return <Vazio>O estado aparece nas vendas feitas a partir de agora.</Vazio>;
  return (
    <ul className="grid gap-3">
      {lista.slice(0, 6).map((e) => (
        <li key={e.uf} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 text-small">
          <strong>{e.uf}</strong>
          <span className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <span className="block h-full rounded-full bg-gradient-to-r from-[#b8326e] to-[#e8b04b]" style={{ width: `${(e.vendas / lista[0]!.vendas) * 100}%` }} />
          </span>
          <span className="tabular-nums">{e.vendas} · {brl(e.faturamento)}</span>
        </li>
      ))}
    </ul>
  );
}

function Horarios({ horas }: { horas: number[] }) {
  const maximo = Math.max(...horas);
  if (!maximo) return <Vazio>Sem visitas no período.</Vazio>;
  const pico = horas.indexOf(maximo);
  return (
    <>
      <div className="flex h-24 items-end gap-0.5">
        {horas.map((n, h) => (
          <div key={h} title={`${h}h: ${n} visitantes`} className={`flex-1 rounded-t ${h === pico ? "bg-[#e8b04b]" : "bg-[#b8326e]/60"}`} style={{ height: `${Math.max(3, (n / maximo) * 100)}%` }} />
        ))}
      </div>
      <div className={`mt-1 flex justify-between text-small ${fraco}`}><span>0h</span><span>12h</span><span>23h</span></div>
      <p className="mt-2 text-small">Mais gente chega às <strong>{pico}h</strong>: bom horário para postar.</p>
    </>
  );
}

function Capa({ painel }: { painel: Painel }) {
  const feito = painel.hoje.vendas >= 1;
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(Date.now()));
  return (
    <section className="relative overflow-hidden rounded-3xl border border-[#e8b04b]/40 bg-gradient-to-br from-[#6d1747] via-[#3a1030] to-[#1b0f22] p-5">
      <div aria-hidden="true" className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#e8b04b]/30 blur-3xl" />
      {FOTO && <img src={FOTO} alt="" className="absolute bottom-0 right-0 hidden h-full w-56 rounded-l-[40%] object-cover opacity-90 lg:block" />}
      <div className="relative grid gap-4 lg:pr-60">
        <div>
          <p className="text-small text-white/70">{h >= 5 && h < 12 ? "Bom dia" : h >= 12 && h < 18 ? "Boa tarde" : "Boa noite"}! Hoje na sua loja:</p>
          <p className="font-display text-h1 tabular-nums">{brl(painel.hoje.faturamento)}</p>
          <p className="text-small text-white/80">{painel.hoje.vendas} venda(s) · {painel.hoje.visitantes} visitante(s) · {painel.online} na loja agora</p>
        </div>
        <div className="max-w-md rounded-2xl bg-black/30 p-3">
          <div className="flex items-center justify-between gap-3 text-small">
            <span className="inline-flex items-center gap-2 font-semibold"><Target className="h-4 w-4 text-[#e8b04b]" aria-hidden="true" /> Meta: 1 venda por dia</span>
            <span>{feito ? "Batida hoje ✓" : "Falta 1"}</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${feito ? "bg-emerald-400" : "bg-[#e8b04b]"}`} style={{ width: feito ? "100%" : "6%" }} />
          </div>
          <p className="mt-2 inline-flex items-center gap-2 text-small text-white/80"><Flame className="h-4 w-4 text-orange-300" aria-hidden="true" /> {painel.sequencia} dia(s) seguidos vendendo</p>
        </div>
      </div>
    </section>
  );
}

function Conselhos({ painel, gasto, ir }: { painel: Painel; gasto: number; ir: (aba: Aba) => void }) {
  const lista = conselhos(painel, gasto);
  if (!lista.length) return null;
  const estilo = { alerta: ["border-red-400/40 bg-red-500/10", AlertTriangle], dica: ["border-amber-300/40 bg-amber-400/10", Lightbulb], bom: ["border-emerald-400/40 bg-emerald-500/10", Trophy] } as const;
  return (
    <section aria-label="O que fazer agora">
      <h2 className="font-display text-h3">O que fazer agora</h2>
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {lista.map((c) => {
          const [cor, Icone] = estilo[c.tom];
          return (
            <button key={c.titulo} type="button" onClick={() => ir(c.aba)} className={`flex gap-3 rounded-2xl border p-3 text-left hover:brightness-125 ${cor}`}>
              <Icone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="block">{c.titulo}</strong>
                <span className="text-small text-white/75">{c.texto}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AoVivo({ vendas, abrir }: { vendas: Venda[]; abrir: (id: string) => void }) {
  return (
    <aside className={`${caixa} content-start`} aria-label="Vendas ao vivo">
      <h2 className="flex items-center gap-2 font-display text-h3">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" /> Vendas ao vivo
      </h2>
      {vendas.length === 0 ? (
        <p className={`mt-3 text-small ${fraco}`}>Quando entrar um pedido, ele aparece aqui.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {vendas.map((v, i) => (
            <li key={`${v.pedido}-${i}`}>
              <button type="button" disabled={!v.clienteId} onClick={() => abrir(v.clienteId!)} className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left ${v.situacao === "pago" ? "border-emerald-400/30 bg-emerald-500/10" : "border-amber-300/30 bg-amber-400/10"}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/30">
                  {v.situacao === "pago" ? <Wallet className="h-4 w-4 text-emerald-300" aria-hidden="true" /> : <QrCode className="h-4 w-4 text-amber-200" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block tabular-nums">{v.situacao === "pago" ? "+" : ""}{brl(v.valor)}</strong>
                  <span className={`block truncate text-small ${fraco}`}>{[hora(v.quando), v.uf, v.situacao === "pago" ? "pago" : "sem pagar"].filter(Boolean).join(" · ")}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

function ListaVendas({ vendas, vazio, abrir }: { vendas: Venda[]; vazio: string; abrir: (id: string) => void }) {
  if (!vendas.length) return <Vazio>{vazio}</Vazio>;
  return (
    <ul className="grid gap-2">
      {vendas.map((v, i) => (
        <li key={`${v.pedido}-${i}`}>
          <button type="button" disabled={!v.clienteId} onClick={() => abrir(v.clienteId!)} className="grid w-full gap-1 rounded-xl border border-white/10 bg-black/20 p-3 text-left enabled:hover:border-[#e8b04b]/60">
            <span className="flex items-center justify-between gap-3">
              <strong className="font-display text-price tabular-nums">{brl(v.valor)}</strong>
              <span className={`rounded-full px-3 py-1 text-small ${v.situacao === "pago" ? "bg-emerald-500/25 text-emerald-200" : "bg-amber-500/25 text-amber-100"}`}>
                {v.situacao === "pago" ? "Pago" : v.situacao === "pix_gerado" ? "Pix sem pagar" : "Não concluído"}
              </span>
            </span>
            <span className="text-small">{v.itens || "itens não informados"}</span>
            <span className={`text-small ${fraco}`}>
              {[v.pedido && `Pedido ${v.pedido}`, hora(v.quando), FORMAS[v.forma] ?? v.forma, v.anuncio].filter(Boolean).join(" · ")}
              {v.clienteId ? " · ver o caminho →" : ""}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const SELOS: Record<LinhaAnuncio["selo"], [string, string]> = {
  melhor: ["Melhor cliente", "bg-[#e8b04b] text-[#1a1018]"],
  bom: ["Em andamento", "bg-white/15"],
  fraco: ["Não põe no carrinho", "bg-red-500/30 text-red-100"],
  poucos: ["Poucas visitas ainda", "bg-white/10 text-white/60"],
};

function Anuncios({ linhas, meta }: { linhas: LinhaAnuncio[]; meta?: GastoMeta | null | undefined }) {
  if (!linhas.length) return <Vazio>Nenhuma visita no período.</Vazio>;
  return (
    <ol className="grid gap-3">
      {linhas.map((a, i) => (
        <li key={a.anuncio} className={`rounded-xl border bg-black/20 p-4 ${a.selo === "melhor" ? "border-[#e8b04b]" : "border-white/10"}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <strong className="break-words">{i + 1}. {a.anuncio}</strong>
              {a.campanha && a.campanha !== a.anuncio && <div className={`text-small ${fraco}`}>Campanha: {a.campanha}</div>}
            </div>
            <div className="flex items-center gap-2">
              {a.anuncio !== SEM_ANUNCIO && <span className={`rounded-full px-3 py-1 text-small font-semibold ${SELOS[a.selo][1]}`}>{SELOS[a.selo][0]}</span>}
              <span className="text-small">Nota <strong>{a.nota}</strong></span>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-small md:grid-cols-7">
            {[
              ...(meta && meta.porAnuncio[a.anuncio] !== undefined
                ? [
                    ["Gastou", brl(meta.porAnuncio[a.anuncio]!)],
                    ["Cada venda custou", a.vendas ? brl(meta.porAnuncio[a.anuncio]! / a.vendas) : "sem venda"],
                  ]
                : []),
              ["Visitantes", a.visitantes],
              ["Viram produto", a.viram],
              ["Carrinho", a.carrinho],
              ["Pagamento", a.pagamento],
              ["Vendas", a.vendas],
              ["Vendeu", brl(a.faturamento)],
              ["Tempo médio", duracao(a.tempoMedio)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className={fraco}>{k}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}

const ondeParou = (c: Cliente) => (c.etapa >= 4 ? "Comprou" : `Parou em: ${ETAPAS[c.etapa]}`);

function Caminho({ c, voltar, anterior, proximo }: { c: Cliente; voltar: () => void; anterior?: (() => void) | undefined; proximo?: (() => void) | undefined }) {
  return (
    <section className={caixa}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-h3">Visitante {c.id}{c.pedido ? ` · pedido ${c.pedido}` : ""}</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botao} onClick={anterior} disabled={!anterior}>Anterior</button>
          <button type="button" className={botao} onClick={proximo} disabled={!proximo}>Próximo</button>
          <button type="button" className={`${botao} ${ativo}`} onClick={voltar}>Voltar à lista</button>
        </div>
      </div>
      <p className="mt-2 text-small">{ondeParou(c)}{c.valor !== null && c.etapa >= 4 ? ` · ${brl(c.valor)}` : ""}</p>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Numero titulo="Primeiro registro" valor={<span className="text-body">{hora(c.primeiro)}</span>} />
        <Numero titulo={c.tempoAteCompra !== null ? "Da chegada até comprar" : "Tempo na loja"} valor={<span className="text-body">{duracao(c.tempoAteCompra ?? c.tempoNaLoja)}</span>} />
        <Numero titulo="Anúncios clicados" valor={<span className="text-body">{c.anuncios.length || "nenhum"}</span>} />
        <Numero titulo="Compra desta pessoa" valor={<span className="text-body">{c.etapa < 4 ? "ainda não" : c.primeiraCompra === null ? "não dá para saber" : c.primeiraCompra ? "a primeira" : "já tinha comprado"}</span>} />
      </div>

      {c.anuncios.length > 0 && (
        <>
          <h3 className="mt-6 font-display text-h3">De qual anúncio veio</h3>
          <ul className="mt-2 grid gap-2">
            {c.anuncios.map((a, i) => (
              <li key={i} className="rounded-xl bg-black/20 p-3 text-small">
                <strong className="text-[#ffb3d1]">{a.anuncio}</strong>
                <div className={fraco}>{[hora(a.quando), a.campanha && `campanha ${a.campanha}`, a.origem].filter(Boolean).join(" · ")}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-6 font-display text-h3">Passo a passo</h3>
      <ol className="mt-2 grid gap-1">
        {c.passos.map((p, i) => (
          <li key={i} className="grid grid-cols-[2rem_1fr] gap-2 border-t border-white/10 py-2 text-small md:grid-cols-[2rem_7rem_12rem_1fr_9rem]">
            <span className={fraco}>{i + 1}</span>
            <span className={`tabular-nums ${fraco}`}>{hora(p.quando)}</span>
            <strong className="col-start-2 md:col-start-auto">{NOMES[p.tipo] ?? p.tipo}</strong>
            <span className="col-start-2 break-words md:col-start-auto">{[p.produto ? produtoNome(p.produto) : p.caminho, p.valor !== null ? brl(p.valor) : ""].filter(Boolean).join(" · ")}</span>
            <span className={`col-start-2 md:col-start-auto md:text-right ${fraco}`}>{p.depois === null ? "início" : `${duracao(p.depois)} depois`}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function useGasto(dias: number) {
  const chave = `vonix-painel-gasto-${dias}`;
  const [texto, setTexto] = useState("");
  useEffect(() => {
    try {
      setTexto(localStorage.getItem(chave) ?? "");
    } catch { /* sem armazenamento */ }
  }, [chave]);
  const mudar = (v: string) => {
    setTexto(v);
    try {
      localStorage.setItem(chave, v);
    } catch { /* sem armazenamento */ }
  };
  return { texto, mudar, valor: Number(texto.replace(/\./g, "").replace(",", ".")) || 0 };
}

function Gasto({ gasto, painel, meta, aviso }: { gasto: ReturnType<typeof useGasto>; painel: Painel; meta?: GastoMeta | null | undefined; aviso?: string | undefined }) {
  const g = meta ? meta.total : gasto.valor;
  return (
    <Bloco titulo="O anúncio está pagando?" ajuda={meta ? "O gasto vem sozinho da Meta (atualiza a cada 5 minutos)." : "Escreva quanto gastou na Meta neste período. As contas saem na hora."}>
      {meta ? (
        <p className="text-small">
          Gasto com anúncios: <strong className="font-display text-price tabular-nums">{brl(meta.total)}</strong>
        </p>
      ) : (
        <label className="grid max-w-xs gap-1 text-small">
          Gasto com anúncios (R$)
          <input inputMode="decimal" value={gasto.texto} onChange={(e) => gasto.mudar(e.target.value)} placeholder="Ex.: 47,82" className="h-12 rounded-xl border border-[#e8b04b]/50 bg-black/30 px-4 text-body" />
        </label>
      )}
      {aviso && <p role="status" className="mt-2 text-small text-amber-200">{aviso}</p>}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Numero titulo="Cada R$ 1 voltou" valor={g ? brl(painel.faturamento / g) : "–"} nota="ROAS" />
        <Numero titulo="Cada venda custou" valor={g && painel.vendas ? brl(g / painel.vendas) : "–"} nota="CPA" />
        <Numero titulo="Sobra depois do anúncio" valor={g ? brl(painel.faturamento - g) : "–"} nota="antes de produto e frete" />
      </div>
    </Bloco>
  );
}

const CRACHA_KEY = "vonix-painel-entrada";
const VISTA_KEY = "vonix-painel-vista";
const guardado = (chave: string) => {
  try {
    return localStorage.getItem(chave) ?? "";
  } catch {
    return "";
  }
};
const guardar = (chave: string, valor: string) => {
  try {
    if (valor) localStorage.setItem(chave, valor);
    else localStorage.removeItem(chave);
  } catch { /* sem armazenamento */ }
};

function Jornada() {
  const [password, setPassword] = useState("");
  const [dias, setDias] = useState(7);
  const [painel, setPainel] = useState<(Painel & { cortado?: boolean; gastoMeta?: GastoMeta | null; gastoAviso?: string }) | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [aba, setAba] = useState<Aba>("painel");
  const [aberto, setAberto] = useState("");
  const [soEtapa, setSoEtapa] = useState(0);
  const [lido, setLido] = useState("");
  const [contarEste, setContarEste] = useState(false);
  const [entrando, setEntrando] = useState(true);
  const sessao = useRef(0);
  const gasto = useGasto(dias);

  const load = useCallback(
    async (d: number, silencioso = false) => {
      if (!silencioso) setLoading(true);
      const minha = sessao.current;
      try {
        const r = await getJornada({ data: { password, cracha: guardado(CRACHA_KEY), days: d } });
        if (minha !== sessao.current) return; // saiu enquanto lia
        if (r.ok) {
          guardar(CRACHA_KEY, r.cracha);
          setPassword("");
          setPainel(r.painel);
          setError("");
          setLido(new Date().toLocaleTimeString("pt-BR"));
        } else {
          setError(r.reason);
          const venceu = "entrar" in r;
          if (venceu) guardar(CRACHA_KEY, "");
          if (!silencioso || venceu) setPainel(null);
        }
      } catch {
        setError("Falha ao carregar. Tente de novo.");
      }
      if (!silencioso) setLoading(false);
    },
    [password],
  );

  // Ao atualizar a tela: volta para a mesma seção e período, sem pedir a senha de novo.
  useEffect(() => {
    const [secao, periodoSalvo] = guardado(VISTA_KEY).split(":");
    const d = PERIODOS.some(([n]) => n === Number(periodoSalvo)) ? Number(periodoSalvo) : 7;
    if (ABAS.some(([k]) => k === secao)) setAba(secao as Aba);
    setDias(d);
    if (!guardado(CRACHA_KEY)) return setEntrando(false);
    void load(d).finally(() => setEntrando(false));
    // Só na abertura da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (painel && !demo) guardar(VISTA_KEY, `${aba}:${dias}`);
  }, [painel, demo, aba, dias]);

  const aberta = painel !== null && !demo;
  useEffect(() => {
    if (!aberta) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(dias, true);
    }, 30_000);
    return () => clearInterval(t);
  }, [aberta, dias, load]);

  // Quem abre o painel é a equipe: este aparelho sai dos números, a menos que se peça o contrário.
  useEffect(() => {
    if (!aberta) return;
    try {
      localStorage.setItem(EQUIPE_KEY, contarEste ? "0" : "1");
    } catch { /* sem armazenamento */ }
  }, [aberta, contarEste]);

  const periodo = (d: number) => {
    setDias(d);
    setAberto("");
    if (demo) setPainel(painelDemonstracao(d));
    else void load(d);
  };
  const sair = () => {
    sessao.current++;
    if (!demo) guardar(CRACHA_KEY, "");
    setLoading(false);
    setError("");
    setPainel(null);
    setDemo(false);
    setPassword("");
    setAberto("");
    setAba("painel");
  };
  const abrir = (id: string) => {
    setAba("clientes");
    setAberto(id);
    window.scrollTo({ top: 0 });
  };

  const filtrados = painel?.clientes.filter((c) => c.etapa >= soEtapa) ?? [];
  const i = filtrados.findIndex((c) => c.id === aberto);
  const cliente = i >= 0 ? filtrados[i] : painel?.clientes.find((c) => c.id === aberto);

  return (
    <div className="min-h-screen bg-[#120a16] bg-[radial-gradient(60rem_40rem_at_0%_0%,rgba(184,50,110,.28),transparent),radial-gradient(50rem_40rem_at_100%_10%,rgba(232,176,75,.16),transparent),radial-gradient(60rem_50rem_at_50%_100%,rgba(99,60,180,.2),transparent)] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <img src={LOGO} alt="Vonix Hair" className="h-10 w-auto rounded-lg bg-white p-1" />
            <h1 className="font-display text-h3">Jornada <span className="hidden text-[#e8b04b] sm:inline">· painel da loja</span></h1>
          </div>
          {painel && (
            <button type="button" onClick={sair} className={`${botao} gap-2`}>
              <LogOut className="h-4 w-4" aria-hidden="true" /> Sair
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[90rem] px-4 py-6">
        {!painel && entrando && <p role="status" className="mt-10 text-center">Abrindo seu painel…</p>}
        {!painel && !entrando && (
          <div className="mx-auto mt-6 max-w-md">
            <h2 className="font-display text-h2">Sua loja em um painel</h2>
            <p className={`mt-2 ${fraco}`}>Vendas, anúncios e o caminho de cada visitante.</p>
            <form onSubmit={(e) => { e.preventDefault(); void load(dias); }} className={`mt-6 grid gap-4 ${caixa}`}>
              <label className="grid gap-1 text-small">
                Senha do painel
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="h-12 rounded-xl border border-white/20 bg-black/30 px-4 text-body" />
              </label>
              {error && <p role="alert" className="text-small text-red-300">{error}</p>}
              <button type="submit" disabled={loading || !password} className={botaoForte}>{loading ? "Carregando…" : "Entrar"}</button>
              <button type="button" onClick={() => { setDemo(true); setError(""); setPainel(painelDemonstracao(dias)); }} className={botao}>Ver exemplo (números inventados)</button>
            </form>
          </div>
        )}

        {painel && (
          <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
            <nav aria-label="Seções do painel" className="flex flex-wrap gap-2 md:sticky md:top-4 md:flex-col md:self-start">
              {ABAS.map(([k, nome, Icone]) => (
                <button key={k} type="button" aria-current={aba === k ? "page" : undefined} onClick={() => { setAba(k); setAberto(""); }} className={`${botao} shrink-0 gap-2 md:min-h-12 md:justify-start md:rounded-2xl ${aba === k ? ativo : ""}`}>
                  <Icone className="h-4 w-4" aria-hidden="true" />
                  {nome}
                </button>
              ))}
            </nav>

            <div className="grid min-w-0 content-start gap-4">
              {demo && <p role="status" className="rounded-xl bg-[#b8326e] p-3 text-center text-small font-semibold">EXEMPLO: todos os números são inventados, só para mostrar o painel.</p>}
              <div className="flex flex-wrap items-center gap-2">
                {PERIODOS.map(([d, nome]) => (
                  <button key={d} type="button" aria-pressed={dias === d} onClick={() => periodo(d)} className={`${botao} ${dias === d ? ativo : ""}`}>{nome}</button>
                ))}
                {!demo && <button type="button" onClick={() => void load(dias)} disabled={loading} className={botao}>{loading ? "Lendo…" : "Atualizar"}</button>}
                {!demo && <span className={`text-small ${fraco}`}>Lido às {lido}</span>}
              </div>
              {error && <p role="alert" className="text-small text-red-300">{error}</p>}
              {painel.cortado && <p className="text-small text-amber-200">Há mais registros do que o painel lê de uma vez. Escolha um período menor.</p>}

              {aba === "painel" && (
                <div className="grid gap-4 xl:grid-cols-[1fr_19rem]">
                  <div className="grid min-w-0 content-start gap-4">
                    <Capa painel={painel} />
                    <Conselhos painel={painel} gasto={painel.gastoMeta?.total ?? gasto.valor} ir={(a) => { setAba(a); window.scrollTo({ top: 0 }); }} />
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                      <Numero destaque icone={Wallet} titulo="Vendeu" valor={brl(painel.faturamento)} muda={variacao(painel.faturamento, painel.anterior.faturamento)} />
                      <Numero destaque icone={ShoppingBag} titulo="Vendas pagas" valor={painel.vendas} muda={variacao(painel.vendas, painel.anterior.vendas)} nota={painel.vendas ? `média ${brl(painel.ticket)}` : ""} />
                      <Numero icone={Users} titulo="Visitantes" valor={painel.visitantes} muda={variacao(painel.visitantes, painel.anterior.visitantes)} />
                      <Numero icone={Target} titulo="De cada 100, compram" valor={(painel.conversao * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} />
                      <Numero icone={Clock} titulo="Tempo médio na loja" valor={duracao(painel.tempoMedio)} />
                      <Numero icone={QrCode} titulo="Pix sem pagar" valor={painel.pendentes.length} nota={brl(painel.pendentes.reduce((t, v) => t + v.valor, 0))} />
                    </div>
                    {dias > 1 && <Bloco titulo="Vendas dia a dia" ajuda="Embaixo de cada data, quantas vendas."><Grafico dias={painel.porDia} gasto={painel.gastoMeta?.total ?? gasto.valor} /></Bloco>}
                    <Bloco titulo="De onde veio a venda" ajuda="Cada ponto verde é um estado que comprou. Quanto maior, mais vendas.">
                      <div className="grid items-center gap-4 lg:grid-cols-2">
                        <GloboVendas estados={painel.estados} />
                        <Estados lista={painel.estados} />
                      </div>
                    </Bloco>
                    <div className="grid gap-4 lg:grid-cols-2">
                      <Bloco titulo="Onde o cliente para"><Funil funil={painel.funil} /></Bloco>
                      <Bloco titulo="Hora que o cliente chega"><Horarios horas={painel.porHora} /></Bloco>
                    </div>
                    <Gasto gasto={gasto} painel={painel} meta={painel.gastoMeta} aviso={painel.gastoAviso} />
                    <Bloco titulo="Produtos mais vistos">
                      {painel.produtos.length === 0 ? <Vazio>Ninguém viu produto no período.</Vazio> : (
                        <ul className="grid gap-3 text-small sm:grid-cols-2">
                          {painel.produtos.map((p) => (
                            <li key={p.produto} className="flex items-center gap-3 rounded-2xl bg-black/20 p-2">
                              {FOTOS.get(p.produto) && <img src={FOTOS.get(p.produto)} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl bg-white object-cover" />}
                              <span className="min-w-0">
                                <span className="block">{produtoNome(p.produto)}</span>
                                <span className={fraco}>{p.viram} viram · {p.carrinho} no carrinho</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Bloco>
                  </div>
                  <AoVivo vendas={[...painel.pagos, ...painel.pendentes].sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 12)} abrir={abrir} />
                </div>
              )}

              {aba === "anuncios" && (
                <Bloco titulo="Qual anúncio traz o melhor cliente" ajuda={`A nota (0 a 100) sobe quando a visita vê produto, põe no carrinho, vai ao pagamento e compra. O selo só aparece com ${VISITAS_PARA_JULGAR} visitas ou mais.`}>
                  <Anuncios linhas={painel.anuncios} meta={painel.gastoMeta} />
                </Bloco>
              )}

              {aba === "vendas" && (
                <>
                  <Bloco titulo={`Pix e pedidos sem pagar (${painel.pendentes.length})`} ajuda="Nome e telefone estão na Appmax, pelo número do pedido.">
                    <ListaVendas vendas={painel.pendentes} vazio="Nada pendente no período." abrir={abrir} />
                  </Bloco>
                  <Bloco titulo={`Vendas pagas (${painel.vendas})`}><ListaVendas vendas={painel.pagos} vazio="Nenhuma venda paga no período." abrir={abrir} /></Bloco>
                </>
              )}

              {aba === "clientes" && cliente && (
                <Caminho c={cliente} voltar={() => setAberto("")} anterior={i > 0 ? () => setAberto(filtrados[i - 1]!.id) : undefined} proximo={i >= 0 && i < filtrados.length - 1 ? () => setAberto(filtrados[i + 1]!.id) : undefined} />
              )}
              {aba === "clientes" && !cliente && (
                <Bloco titulo="Jornada do cliente" ajuda="Toque em uma pessoa para ver tudo o que ela fez.">
                  <div className="mb-3 flex flex-wrap gap-2">
                    {([[0, "Todos"], [2, "Puseram no carrinho"], [3, "Foram ao pagamento"], [4, "Compraram"]] as const).map(([e, nome]) => (
                      <button key={e} type="button" aria-pressed={soEtapa === e} onClick={() => setSoEtapa(e)} className={`${botao} ${soEtapa === e ? ativo : ""}`}>{nome}</button>
                    ))}
                  </div>
                  {filtrados.length === 0 ? <Vazio>Ninguém nesse filtro.</Vazio> : (
                    <ul className="grid gap-2">
                      {filtrados.map((c) => (
                        <li key={c.id + c.primeiro}>
                          <button type="button" onClick={() => setAberto(c.id)} className="grid w-full gap-1 rounded-xl border border-white/10 bg-black/20 p-3 text-left hover:border-[#e8b04b]/60">
                            <span className="flex flex-wrap items-center justify-between gap-2">
                              <strong>Visitante {c.id}</strong>
                              <span className={`rounded-full px-3 py-1 text-small ${c.etapa >= 4 ? "bg-emerald-500/25 text-emerald-200" : c.etapa >= 2 ? "bg-amber-500/25 text-amber-100" : "bg-white/10"}`}>{ondeParou(c)}</span>
                            </span>
                            <span className="text-small text-[#ffb3d1]">{c.anuncio}</span>
                            <span className={`text-small ${fraco}`}>{hora(c.ultimo)} · ficou {duracao(c.tempoNaLoja)} · {c.passos.length} {c.passos.length === 1 ? "passo" : "passos"}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Bloco>
              )}

              {!demo && (
                <label className={`flex items-center gap-2 text-small ${fraco}`}>
                  <input type="checkbox" checked={contarEste} onChange={(e) => setContarEste(e.target.checked)} />
                  Contar as visitas deste aparelho nos números
                </label>
              )}
              <p className={`text-small ${fraco}`}>Só aparece quem aceita o aviso de privacidade na loja. O painel não guarda nome, telefone nem CPF.</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
