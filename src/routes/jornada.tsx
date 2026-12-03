import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { LOGO } from "@/components/site";
import { getJornada } from "@/lib/jornada.functions";
import type { PassoNaTela, PedidoNaTela, Visita } from "@/lib/jornada.server";
import { brl } from "@/lib/store";

export const Route = createFileRoute("/jornada")({
  head: () => ({ meta: [{ title: "Vonix Jornada" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: Jornada,
});

const NOMES: Record<string, string> = {
  pagina: "Abriu a página",
  view_item: "Viu o produto",
  add_to_cart: "Pôs no carrinho",
  view_cart: "Abriu o carrinho",
  begin_checkout: "Começou o checkout no site",
  add_shipping_info: "Escolheu o frete",
  add_payment_info: "Escolheu o pagamento",
  purchase: "Compra no checkout do site",
  saiu_para_pagamento: "Foi pagar na YouShop",
  aviso_checkout_iniciado: "YouShop: iniciou o checkout",
  aviso_carrinho_abandonado: "YouShop: carrinho abandonado",
  aviso_pix_gerado: "YouShop: gerou o Pix",
  aviso_pago: "YouShop: PAGOU",
  aviso_rastreio: "YouShop: rastreio atualizado",
  aviso_cancelado: "YouShop: cancelado",
  aviso_outro: "YouShop: outro aviso",
};

const SITUACOES: Record<string, string> = {
  checkout_iniciado: "No checkout",
  carrinho_abandonado: "Abandonou",
  pix_gerado: "Pix gerado",
  pago: "Pago",
  cancelado: "Cancelado",
  outro: "Outro",
};

const hora = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

const origem = (utm?: Record<string, string>) =>
  utm && Object.keys(utm).length ? [utm["utm_source"], utm["utm_medium"], utm["utm_campaign"], utm["utm_content"]].filter(Boolean).join(" · ") || "com marcação" : "sem marcação";

function Passos({ passos }: { passos: PassoNaTela[] }) {
  if (!passos.length) return <p className="text-muted-foreground">Nenhum passo do site ligado a este pedido.</p>;
  return (
    <ol className="grid gap-2">
      {passos.map((p, i) => (
        <li key={i} className="flex flex-wrap gap-x-3 border-l-2 border-foreground/30 pl-3">
          <span className="tabular-nums text-muted-foreground">{hora(p.criado_em)}</span>
          <strong>{NOMES[p.tipo] ?? p.tipo}</strong>
          <span>{[p.produto?.replace(/^VONIX-/, ""), p.caminho, typeof p.valor === "number" ? brl(p.valor) : ""].filter(Boolean).join(" · ")}</span>
        </li>
      ))}
    </ol>
  );
}

type Dados = { pedidos: PedidoNaTela[]; visitas: Visita[] };

function Jornada() {
  const [password, setPassword] = useState("");
  const [days, setDays] = useState(7);
  const [dados, setDados] = useState<Dados | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [aba, setAba] = useState<"pedidos" | "visitas">("visitas");
  const [term, setTerm] = useState("");
  const [achado, setAchado] = useState<Visita | null | undefined>(undefined);
  const [aberto, setAberto] = useState("");
  const [lido, setLido] = useState("");

  const load = useCallback(
    async (d: number, silencioso = false) => {
      if (!silencioso) setLoading(true);
      try {
        const r = await getJornada({ data: { password, days: d } });
        if (r.ok) {
          setDados({ pedidos: r.pedidos, visitas: r.visitas });
          setError("");
          setLido(new Date().toLocaleTimeString("pt-BR"));
        } else {
          setError(r.reason);
          if (!silencioso) setDados(null);
        }
      } catch {
        setError("Falha ao carregar. Tente de novo.");
      }
      if (!silencioso) setLoading(false);
    },
    [password],
  );

  const buscar = async () => {
    const codigo = /(?:vx_)?([a-z0-9]{16})/.exec(term.trim())?.[1];
    if (!codigo) return setAchado(null);
    try {
      const r = await getJornada({ data: { password, days, codigo } });
      if (r.ok) setAchado(r.achado ?? null);
      else setError(r.reason);
    } catch {
      setError("Falha ao buscar. Tente de novo.");
    }
  };

  const aberta = dados !== null;
  useEffect(() => {
    if (!aberta) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(days, true);
    }, 20_000);
    return () => clearInterval(t);
  }, [aberta, days, load]);

  const pill = "inline-flex h-11 items-center justify-center rounded-full bg-foreground px-8 text-small font-semibold text-background disabled:opacity-50";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="container-site flex h-16 items-center justify-between">
          <img src={LOGO} alt="Vonix Hair" className="h-10 w-auto" />
          {dados && (
            <button onClick={() => { setDados(null); setPassword(""); setAberto(""); setTerm(""); setAchado(undefined); }} className="inline-flex h-10 items-center rounded-full border border-foreground px-5 text-small font-semibold">
              Sair
            </button>
          )}
        </div>
      </header>

      <main className="container-site py-8">
        <h1 className="font-display text-h1">Passos do cliente</h1>
        <p className="mt-1 text-muted-foreground">O que cada pessoa fez na loja, antes de pagar. Pedido, pagamento e entrega você vê na YouShop, em Vendas. Atualiza sozinho a cada 20 segundos.</p>

        {!dados && (
          <form onSubmit={(e) => { e.preventDefault(); void load(days); }} className="mt-8 grid max-w-md gap-4 rounded-2xl border border-dashed border-border p-6">
            <label className="grid gap-1 text-small">
              Senha do painel
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="h-12 rounded-xl border border-border bg-card px-4 text-body" />
            </label>
            {error && <p role="alert" className="text-small text-red-700">{error}</p>}
            <button type="submit" disabled={loading || !password} className={pill}>{loading ? "Carregando…" : "Ver passos"}</button>
          </form>
        )}

        {dados && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <select aria-label="Período dos pedidos" value={days} onChange={(e) => { const d = Number(e.target.value); setDays(d); void load(d); }} className="h-11 rounded-full border border-border bg-card px-4 text-small font-semibold">
                <option value={1}>Hoje e ontem (24 h)</option>
                <option value={7}>Últimos 7 dias</option>
                <option value={30}>Últimos 30 dias</option>
                <option value={90}>Últimos 90 dias</option>
              </select>
              <span className="text-small text-muted-foreground">Lido às {lido}</span>
              {error && <span role="alert" className="text-small text-red-700">{error}</span>}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); void buscar(); }} className="mt-4 grid gap-2 rounded-2xl border border-border bg-card p-4">
              <label className="grid gap-1 text-small">
                Passos de uma venda: cole o campo term (YouShop, Vendas, Ver detalhes, aba Tracking)
                <input value={term} onChange={(e) => { setTerm(e.target.value); setAchado(undefined); }} placeholder="vx_..." className="h-12 rounded-xl border border-border bg-background px-4 text-body" />
              </label>
              <button type="submit" disabled={!term.trim()} className={pill}>Buscar passos</button>
              {achado === null && <p role="status" className="text-small">Nenhum passo com esse código. Quem recusa o aviso ou vai direto à YouShop não tem registro.</p>}
              {achado && (
                <div className="mt-2 text-small">
                  <p className="mb-2 text-muted-foreground">Origem: {origem(achado.passos.at(-1)?.utm)}</p>
                  <Passos passos={achado.passos} />
                </div>
              )}
            </form>

            {dados.pedidos.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1.5">
              {([["visitas", `Visitas, 24 h (${dados.visitas.length})`], ["pedidos", `Avisos de pedido (${dados.pedidos.length})`]] as const).map(([k, nome]) => (
                <button key={k} onClick={() => { setAba(k); setAberto(""); }} aria-pressed={aba === k} className={`min-h-12 rounded-xl px-2 text-small font-semibold ${aba === k ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
                  {nome}
                </button>
              ))}
            </div>
            )}

            <div className="mt-6 grid gap-3">
              {dados.pedidos.length === 0 && <h2 className="font-display text-h2">Visitas das últimas 24 horas</h2>}
              {aba === "pedidos" &&
                dados.pedidos.map((p) => (
                  <div key={p.pedido} className="rounded-2xl border border-border bg-card">
                    <button onClick={() => setAberto(aberto === p.pedido ? "" : p.pedido)} aria-expanded={aberto === p.pedido} className="grid w-full gap-1 p-4 text-left">
                      <div className="flex items-center justify-between gap-3">
                        <strong>Pedido {p.pedido}</strong>
                        <span className="rounded-full bg-action px-3 py-1 text-small text-action-foreground">{SITUACOES[p.situacao] ?? p.situacao}</span>
                      </div>
                      <div className="text-small">{p.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(", ") || "itens não informados"}</div>
                      <div className="text-small text-muted-foreground">
                        {hora(p.atualizado_em)} · {origem(p.utm)} · {p.primeiraCompra === null ? "não dá para saber se é a 1ª compra" : p.primeiraCompra ? "1ª compra registrada aqui" : "já comprou antes"}
                      </div>
                      {p.valor !== null && <div className="font-display text-price">{brl(p.valor)}</div>}
                    </button>
                    {aberto === p.pedido && (
                      <div className="border-t border-border bg-muted/50 p-4 text-small">
                        {!p.ligado && <p className="mb-2">Este pedido veio sem o código do site: a pessoa recusou o aviso ou foi direto para a YouShop.</p>}
                        <Passos passos={p.passos} />
                        <p className="mt-3 text-muted-foreground">Nome, telefone e endereço: procure o pedido {p.pedido} na YouShop.</p>
                      </div>
                    )}
                  </div>
                ))}
              {aba === "visitas" && dados.visitas.length === 0 && <p className="text-muted-foreground">Nenhuma visita registrada nas últimas 24 horas.</p>}
              {aba === "visitas" &&
                dados.visitas.map((v) => (
                  <div key={v.visitante} className="rounded-2xl border border-border bg-card">
                    <button onClick={() => setAberto(aberto === v.visitante ? "" : v.visitante)} aria-expanded={aberto === v.visitante} className="grid w-full gap-1 p-4 text-left">
                      <strong>Visitante {v.visitante}</strong>
                      <div className="text-small">{NOMES[v.passos.at(-1)?.tipo ?? ""] ?? ""} · {v.passos.length} {v.passos.length === 1 ? "passo" : "passos"}</div>
                      <div className="text-small text-muted-foreground">{hora(v.ultimo)} · {origem(v.passos.at(-1)?.utm)}</div>
                    </button>
                    {aberto === v.visitante && (
                      <div className="border-t border-border bg-muted/50 p-4 text-small">
                        <Passos passos={v.passos} />
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
