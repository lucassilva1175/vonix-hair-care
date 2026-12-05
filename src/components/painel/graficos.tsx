import { useState } from "react";
import { CAPITAIS, GloboVendas } from "@/components/globo-vendas";
import { calcular, type Custos } from "@/lib/painel-financas";
import { diaBR, ETAPAS, maiorPerda, type Painel, type Venda } from "@/lib/painel-metricas";
import { brl } from "@/lib/store";
import { ativo, botao, fraco, pct, plataforma, Vazio, verde, vermelho } from "./pecas";

const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const L = 600,
  A = 180;

function Linhas({
  series,
  rotulos,
  nome,
}: {
  series: { valores: number[]; cor: string; nome: string; area?: boolean; tracejada?: boolean }[];
  rotulos: string[];
  nome: string;
}) {
  const todos = series.flatMap((s) => s.valores);
  const maximo = Math.max(1, ...todos),
    minimo = Math.min(0, ...todos);
  const x = (i: number) => (rotulos.length > 1 ? (i / (rotulos.length - 1)) * L : L / 2);
  const y = (v: number) => A - 4 - ((v - minimo) / (maximo - minimo)) * (A - 18);
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-3 text-small">
        {series.map((s) => (
          <span key={s.nome} className="inline-flex items-center gap-2">
            <span className="h-1 w-5 rounded" style={{ background: s.cor }} />
            {s.nome}
          </span>
        ))}
        <span className={`ml-auto ${fraco}`}>Pico: {brl(Math.max(...todos))}</span>
      </div>
      <svg
        viewBox={`0 0 ${L} ${A}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={nome}
        className="h-48 w-full animate-in fade-in duration-700"
      >
        {[0.25, 0.5, 0.75].map((g) => (
          <line
            key={g}
            x1="0"
            x2={L}
            y1={A * g}
            y2={A * g}
            stroke="white"
            strokeOpacity="0.08"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line
          x1="0"
          x2={L}
          y1={y(0)}
          y2={y(0)}
          stroke="white"
          strokeOpacity="0.25"
          vectorEffect="non-scaling-stroke"
        />
        {series.map((s) => {
          const d = s.valores
            .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
            .join(" ");
          return (
            <g key={s.nome}>
              {s.area && (
                <path
                  d={`${d} L${x(s.valores.length - 1)},${y(0)} L${x(0)},${y(0)} Z`}
                  fill={s.cor}
                  fillOpacity="0.18"
                />
              )}
              <path
                d={d}
                fill="none"
                stroke={s.cor}
                strokeWidth="3"
                strokeLinejoin="round"
                strokeDasharray={s.tracejada ? "7 6" : undefined}
                vectorEffect="non-scaling-stroke"
                style={{ filter: `drop-shadow(0 0 6px ${s.cor})` }}
              />
              {s.valores.length === 1 && (
                <circle cx={x(0)} cy={y(s.valores[0]!)} r="5" fill={s.cor} />
              )}
            </g>
          );
        })}
      </svg>
      <div className={`mt-1 flex justify-between text-small tabular-nums ${fraco}`}>
        {(rotulos.length <= 8
          ? rotulos
          : [rotulos[0]!, rotulos[Math.floor(rotulos.length / 2)]!, rotulos.at(-1)!]
        ).map((r, i) => (
          <span key={`${r}-${i}`}>{r}</span>
        ))}
      </div>
    </>
  );
}

export function FaturamentoInvestimento({
  painel,
  gasto,
}: {
  painel: Painel;
  gasto: number | null;
}) {
  const dias = painel.porDia;
  return (
    <>
      <Linhas
        nome="Faturamento e investimento por dia"
        rotulos={dias.map((d) => dm(d.dia))}
        series={[
          {
            nome: "Faturamento",
            cor: "#ff3ea5",
            valores: dias.map((d) => d.faturamento),
            area: true,
          },
          ...(gasto
            ? [
                {
                  nome: "Anúncio (média por dia)",
                  cor: "#22d3ee",
                  valores: dias.map(() => gasto / dias.length),
                  tracejada: true,
                },
              ]
            : []),
        ]}
      />
      {gasto === null && (
        <p className={`mt-2 text-small ${fraco}`}>
          Sem gasto de anúncio conhecido para este recorte.
        </p>
      )}
    </>
  );
}

export function EvolucaoLucro({
  painel,
  vendas,
  custos,
  gasto,
}: {
  painel: Painel;
  vendas: Venda[];
  custos: Custos;
  gasto: number | null;
}) {
  const n = painel.porDia.length;
  const total = calcular(vendas, custos, gasto, n);
  if (!total.completo)
    return (
      <Vazio>
        Para desenhar o lucro faltam{" "}
        {total.semCusto.length
          ? "os custos dos produtos vendidos (aba Financeiro)"
          : "o gasto com anúncios deste recorte"}
        .
      </Vazio>
    );
  let soma = 0;
  const acumulado = painel.porDia.map(
    (d) =>
      (soma += calcular(
        vendas.filter((v) => diaBR(Date.parse(v.quando)) === d.dia),
        custos,
        gasto! / n,
        1,
      ).lucro),
  );
  return (
    <>
      <Linhas
        nome="Evolução do lucro líquido"
        rotulos={painel.porDia.map((d) => dm(d.dia))}
        series={[{ nome: "Lucro acumulado", cor: "#39ff9f", valores: acumulado, area: true }]}
      />
      <p className={`mt-2 text-small ${fraco}`}>
        O gasto com anúncio é dividido igualmente entre os dias.
      </p>
    </>
  );
}

export function Barras({
  itens,
  vazio,
  teto,
}: {
  itens: { nome: string; valor: number; texto: string; nota?: string }[];
  vazio: string;
  teto?: number;
}) {
  if (!itens.length) return <Vazio>{vazio}</Vazio>;
  const maximo = teto ?? Math.max(1, ...itens.map((i) => i.valor));
  return (
    <ul className="grid gap-3">
      {itens.map((i) => (
        <li key={i.nome} className="grid gap-1 text-small">
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0 break-words">{i.nome}</span>
            <strong className="shrink-0 tabular-nums">{i.texto}</strong>
          </span>
          <span className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <span
              className="block h-full rounded-full bg-gradient-to-r from-[#7b3cff] via-[#ff3ea5] to-[#ff9a3c] shadow-[0_0_12px_#ff3ea5] transition-[width] duration-700"
              style={{ width: `${(i.valor / maximo) * 100}%` }}
            />
          </span>
          {i.nota && <span className={fraco}>{i.nota}</span>}
        </li>
      ))}
    </ul>
  );
}

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CORTES = [
  ["hora", "Por hora"],
  ["dia", "Por dia"],
  ["semana", "Dia da semana"],
  ["mes", "Por mês"],
] as const;

export function VendasNoTempo({ painel }: { painel: Painel }) {
  const [corte, setCorte] = useState<(typeof CORTES)[number][0]>("hora");
  const grupos = new Map<string, number>();
  if (corte === "hora") painel.horasVenda.forEach((n, h) => grupos.set(`${h}h`, n));
  if (corte === "dia") painel.porDia.forEach((d) => grupos.set(dm(d.dia), d.vendas));
  if (corte === "semana") {
    SEMANA.forEach((s) => grupos.set(s, 0));
    painel.porDia.forEach((d) => {
      const s = SEMANA[new Date(`${d.dia}T12:00:00Z`).getUTCDay()]!;
      grupos.set(s, grupos.get(s)! + d.vendas);
    });
  }
  if (corte === "mes")
    painel.porDia.forEach((d) => {
      const m = `${d.dia.slice(5, 7)}/${d.dia.slice(0, 4)}`;
      grupos.set(m, (grupos.get(m) ?? 0) + d.vendas);
    });
  const lista = [...grupos];
  const maximo = Math.max(1, ...lista.map(([, n]) => n));
  const passo = Math.ceil(lista.length / 8);
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {CORTES.map(([k, nome]) => (
          <button
            key={k}
            type="button"
            aria-pressed={corte === k}
            onClick={() => setCorte(k)}
            className={`${botao} ${corte === k ? ativo : ""}`}
          >
            {nome}
          </button>
        ))}
      </div>
      {painel.vendas === 0 ? (
        <Vazio>Nenhuma venda paga neste período.</Vazio>
      ) : (
        <div className="flex h-40 items-end gap-0.5 pb-6">
          {lista.map(([nome, n], i) => (
            <div
              key={nome}
              title={`${nome}: ${n} venda(s)`}
              className="relative flex h-full min-w-0 flex-1 items-end"
            >
              <div
                className="w-full rounded-t-md bg-gradient-to-t from-[#7b3cff] to-[#22d3ee] transition-[height] duration-700"
                style={{
                  height: `${n ? Math.max(6, (n / maximo) * 100) : 2}%`,
                  opacity: n ? 1 : 0.25,
                }}
              />
              {i % passo === 0 && (
                <span className={`absolute -bottom-6 left-0 whitespace-nowrap text-small ${fraco}`}>
                  {nome}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const CORES = ["#ff3ea5", "#22d3ee", "#ff9a3c", "#39ff9f", "#7b3cff", "#fff27a"];

export function Plataformas({ origens }: { origens: Painel["origens"] }) {
  const total = origens.reduce((s, o) => s + o.visitantes, 0);
  if (!total) return <Vazio>Sem visitas no período.</Vazio>;
  let inicio = 0;
  const fatias = origens.slice(0, 6).map((o, i) => {
    const parte = o.visitantes / total;
    const f = { ...o, parte, inicio, cor: CORES[i]! };
    inicio += parte;
    return f;
  });
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg
        viewBox="0 0 42 42"
        role="img"
        aria-label="Visitantes por plataforma"
        className="h-36 w-36 -rotate-90"
      >
        <circle
          cx="21"
          cy="21"
          r="15.9"
          fill="none"
          stroke="white"
          strokeOpacity="0.1"
          strokeWidth="6"
        />
        {fatias.map((f) => (
          <circle
            key={f.origem}
            cx="21"
            cy="21"
            r="15.9"
            fill="none"
            stroke={f.cor}
            strokeWidth="6"
            pathLength="100"
            strokeDasharray={`${f.parte * 100} ${100 - f.parte * 100}`}
            strokeDashoffset={-f.inicio * 100}
          />
        ))}
      </svg>
      <ul className="grid min-w-40 flex-1 gap-2 text-small">
        {fatias.map((f) => (
          <li key={f.origem} className="flex items-start gap-2">
            <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: f.cor }} />
            <span>
              <strong>{plataforma(f.origem)}</strong> · {pct(f.parte)}
              <span className={`block ${fraco}`}>
                {f.visitantes} visitante(s) · {f.vendas} venda(s) · {brl(f.faturamento)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Funil({ funil }: { funil: number[] }) {
  const perda = maiorPerda(funil);
  return (
    <>
      <ol className="grid gap-1.5">
        {ETAPAS.map((nome, i) => {
          const parte = funil[0] ? funil[i]! / funil[0] : 0;
          return (
            <li key={nome}>
              <div
                className={`mx-auto flex min-h-12 items-center justify-center rounded-xl bg-gradient-to-r px-3 text-center transition-[width] duration-700 ${perda && perda.de + 1 === i ? "from-[#8f0f2f] to-[#ff3e6c] shadow-[0_0_22px_-6px_#ff3e6c]" : "from-[#4c1d95] via-[#a21caf] to-[#c2410c]"}`}
                style={{ width: `${Math.max(48, 100 - i * 4 - (1 - parte) * 34)}%` }}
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
        <p className="mt-4 rounded-xl border border-[#ff6b81]/40 bg-[#ff6b81]/10 p-3 text-small">
          <strong className={vermelho}>Maior perda:</strong> de “{ETAPAS[perda.de]}” para “
          {ETAPAS[perda.de + 1]}” saíram {perda.perdidos} pessoas ({pct(perda.taxa)}).
        </p>
      )}
    </>
  );
}

/** Mapa em quadrados: cada estado na sua posição aproximada, com a região. */
const QUADRADOS: Record<string, [coluna: number, linha: number, regiao: string]> = {
  RR: [2, 1, "Norte"],
  AP: [4, 1, "Norte"],
  AM: [2, 2, "Norte"],
  PA: [4, 2, "Norte"],
  MA: [5, 2, "Nordeste"],
  CE: [6, 2, "Nordeste"],
  RN: [7, 2, "Nordeste"],
  AC: [1, 3, "Norte"],
  RO: [2, 3, "Norte"],
  TO: [4, 3, "Norte"],
  PI: [5, 3, "Nordeste"],
  PE: [6, 3, "Nordeste"],
  PB: [7, 3, "Nordeste"],
  MT: [3, 4, "Centro-Oeste"],
  GO: [4, 4, "Centro-Oeste"],
  BA: [5, 4, "Nordeste"],
  SE: [6, 4, "Nordeste"],
  AL: [7, 4, "Nordeste"],
  MS: [3, 5, "Centro-Oeste"],
  DF: [4, 5, "Centro-Oeste"],
  MG: [5, 5, "Sudeste"],
  ES: [6, 5, "Sudeste"],
  PR: [3, 6, "Sul"],
  SP: [4, 6, "Sudeste"],
  RJ: [5, 6, "Sudeste"],
  RS: [3, 7, "Sul"],
  SC: [4, 7, "Sul"],
};
const REGIOES = ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"];

export function Mapa({ estados }: { estados: Painel["estados"] }) {
  const [escolhido, setEscolhido] = useState("");
  const maximo = Math.max(1, ...estados.map((e) => e.vendas));
  const de = (uf: string) => estados.find((e) => e.uf === uf);
  const regioes = REGIOES.map((r) => {
    const daqui = estados.filter((e) => QUADRADOS[e.uf]?.[2] === r);
    return {
      nome: r,
      vendas: daqui.reduce((s, e) => s + e.vendas, 0),
      faturamento: daqui.reduce((s, e) => s + e.faturamento, 0),
    };
  });
  const regiao = REGIOES.includes(escolhido) ? escolhido : "";
  const detalhe = regiao
    ? regioes.find((r) => r.nome === regiao)
    : escolhido
      ? (de(escolhido) ?? { vendas: 0, faturamento: 0 })
      : null;
  return (
    <div className="grid items-center gap-5 lg:grid-cols-2">
      <div>
        <div
          className="mx-auto grid max-w-sm grid-cols-7 gap-1"
          role="group"
          aria-label="Mapa das vendas por estado"
        >
          {Object.keys(CAPITAIS).map((uf) => {
            const [coluna, linha, r] = QUADRADOS[uf]!;
            const v = de(uf)?.vendas ?? 0;
            return (
              <button
                key={uf}
                type="button"
                onClick={() => setEscolhido(uf)}
                aria-pressed={escolhido === uf}
                aria-label={`${uf}: ${v} venda(s)`}
                className={`aspect-square rounded-lg border text-small font-semibold transition hover:scale-110 ${escolhido === uf || regiao === r ? "border-[#fff27a] shadow-[0_0_14px_#fff27a]" : "border-white/10"}`}
                style={{
                  gridColumn: coluna,
                  gridRow: linha,
                  background: v
                    ? `rgba(57,255,159,${0.28 + (v / maximo) * 0.62})`
                    : "rgba(123,60,255,.18)",
                  color: v / maximo > 0.45 ? "#06210f" : "white",
                }}
              >
                {uf}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {regioes.map((r) => (
            <button
              key={r.nome}
              type="button"
              aria-pressed={regiao === r.nome}
              onClick={() => setEscolhido(r.nome)}
              className={`${botao} ${regiao === r.nome ? ativo : ""}`}
            >
              {r.nome} · {r.vendas}
            </button>
          ))}
        </div>
        <p role="status" className="mt-3 text-center text-small">
          {detalhe ? (
            <>
              <strong>{escolhido}</strong>: {detalhe.vendas} venda(s) ·{" "}
              <span className={verde}>{brl(detalhe.faturamento)}</span>
            </>
          ) : estados.length ? (
            "Toque em um estado ou região."
          ) : (
            "O estado aparece quando houver venda paga com endereço."
          )}
        </p>
      </div>
      <GloboVendas estados={estados} />
    </div>
  );
}

export function Calor({ calor }: { calor: number[][] }) {
  const maximo = Math.max(0, ...calor.flat());
  if (!maximo) return <Vazio>Sem chegadas no período.</Vazio>;
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[40rem] grid-cols-[2.5rem_repeat(24,1fr)] gap-0.5 text-small">
        {calor.map((linha, d) => (
          <div key={d} className="contents">
            <span className={fraco}>{SEMANA[d]}</span>
            {linha.map((n, h) => (
              <span
                key={h}
                title={`${SEMANA[d]} ${h}h: ${n} chegada(s)`}
                className="h-7 rounded"
                style={{
                  background: n
                    ? `rgba(255,62,165,${0.18 + (n / maximo) * 0.82})`
                    : "rgba(255,255,255,.05)",
                  boxShadow: n === maximo ? "0 0 12px #ff9a3c" : undefined,
                }}
              />
            ))}
          </div>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className={fraco}>
            {h % 3 === 0 ? `${h}h` : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
