import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, BarChart3, ChevronDown, Copy } from "lucide-react";
import { flushSync } from "react-dom";
import {
  captureOperationsSnapshot,
  compareOperationsSnapshots,
  formatOperationsDelta,
  operationsComparisonReport,
  type OperationsSnapshot,
} from "@/lib/affiliate-operational-comparison";
import type { AffiliateStatus } from "@/lib/affiliate-application";
import type {
  AffiliateContactBreakdown,
  AffiliateMailCounters,
} from "@/lib/affiliate-applications.server";
import {
  affiliateOperationsReport,
  formatAffiliatePercent,
  summarizeAffiliateOperations,
} from "@/lib/affiliate-operational-overview";

export function AffiliateOperationalOverview({
  stats,
  mail,
  fresh,
  checkedAt,
  loading,
  onPending,
  onDecisions,
  onMissing,
  contactBreakdown,
  onMissingWithEmail,
  onMissingWithoutEmail,
  onUncertain,
  onFailed,
}: {
  stats: Record<AffiliateStatus, number>;
  mail: AffiliateMailCounters;
  fresh: boolean;
  checkedAt: number | null;
  loading: boolean;
  onPending: () => void;
  onDecisions: () => void;
  onMissing: () => void;
  contactBreakdown?: AffiliateContactBreakdown | null;
  onMissingWithEmail?: () => void;
  onMissingWithoutEmail?: () => void;
  onUncertain: () => void;
  onFailed: () => void;
}) {
  const [baseline, setBaseline] = useState<OperationsSnapshot | null>(null);
  useEffect(() => {
    const clear = () => flushSync(() => setBaseline(null));
    const onVisibility = () => {
      if (document.visibilityState === "hidden") clear();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", clear);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", clear);
    };
  }, []);
  useEffect(() => {
    if (!fresh && !loading) setBaseline(null);
  }, [fresh, loading]);
  const [exportNotice, setExportNotice] = useState<{
    at: number;
    text: string;
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    setExportNotice(null);
  }, [fresh, checkedAt, loading, contactBreakdown, baseline]);
  const summary =
    fresh && checkedAt !== null
      ? summarizeAffiliateOperations(stats, mail, contactBreakdown)
      : null;
  const current = !loading ? captureOperationsSnapshot(summary, checkedAt) : null;
  const comparison = baseline && current ? compareOperationsSnapshots(baseline, current) : null;
  const baseReport =
    summary && checkedAt !== null ? affiliateOperationsReport(summary, checkedAt) : null;
  const comparisonReport =
    baseline && current ? operationsComparisonReport(baseline, current) : null;
  const report = baseReport && comparisonReport ? baseReport + "\n" + comparisonReport : baseReport;
  const activeReport = useRef({ report, checkedAt, loading });
  activeReport.current = { report, checkedAt, loading };
  const copying = useRef(false);
  const [copyBusy, setCopyBusy] = useState(false);
  async function copySummary() {
    if (
      !report ||
      checkedAt === null ||
      loading ||
      copying.current ||
      document.visibilityState === "hidden"
    )
      return;
    copying.current = true;
    setCopyBusy(true);
    const stillCurrent = () => {
      const current = activeReport.current;
      return (
        current.report === report &&
        current.checkedAt === checkedAt &&
        !current.loading &&
        document.visibilityState !== "hidden"
      );
    };
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(report);
      if (stillCurrent())
        setExportNotice({
          at: checkedAt,
          text: "Resumo agregado copiado. Compartilhe apenas com a equipe autorizada.",
        });
    } catch {
      if (stillCurrent())
        setExportNotice({
          at: checkedAt,
          text: "Não foi possível copiar automaticamente. Use o resumo agregado abaixo.",
          failed: true,
        });
    } finally {
      copying.current = false;
      setCopyBusy(false);
    }
  }
  function exportSummary() {
    if (!report || checkedAt === null || loading || document.visibilityState === "hidden") return;
    let url: string | undefined;
    try {
      url = URL.createObjectURL(new Blob([report], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "vonix-resumo-operacional-afiliadas.txt";
      document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
      }
      setExportNotice({
        at: checkedAt,
        text: "Download solicitado. Confira seus arquivos; compartilhe apenas com a equipe autorizada.",
      });
    } catch {
      setExportNotice({
        at: checkedAt,
        text: "Não foi possível iniciar o download. Copie o resumo agregado abaixo.",
        failed: true,
      });
    } finally {
      if (url) {
        const current = url;
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL?.(current);
          } catch {
            /* Browser restriction. */
          }
        }, 1000);
      }
    }
  }
  return (
    <details
      id="indicadores-afiliadas"
      data-testid="affiliate-operational-overview"
      className="group/overview scroll-mt-6 mt-6 rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)]"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-[1.5rem] p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)] sm:p-6 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <BarChart3 className="mt-1 size-5 shrink-0 text-[var(--vx-muted)]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-xl">Panorama da operação</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
              Indicadores gerais, prioridades da equipe e relatório interno sem dados individuais.
            </p>
          </div>
        </div>
        <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--vx-rule)] px-4 text-xs font-bold text-[var(--vx-ink)]">
          <span className="group-open/overview:hidden">Abrir indicadores</span>
          <span className="hidden group-open/overview:inline">Recolher indicadores</span>
          <ChevronDown className="size-4 group-open/overview:rotate-180" aria-hidden="true" />
        </span>
      </summary>
      <div className="border-t border-[var(--vx-rule)] p-5 sm:p-6">
        {!summary || !report ? (
          <p role="status" className="text-sm text-[var(--vx-muted)]">
            {loading
              ? "Atualizando panorama…"
              : "Panorama indisponível. Atualize a consulta antes de interpretar indicadores."}
          </p>
        ) : (
          <>
            <p className="text-xs text-[var(--vx-muted)]">
              Base: {summary.total} inscrições existentes na última consulta. Não representa uma
              janela de tempo, visitas ao site ou conversão comercial.
            </p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                [
                  "Análise das inscrições",
                  summary.reviewedPercent,
                  summary.decided,
                  summary.total,
                  "analisadas / existentes",
                ],
                [
                  "Aprovação entre analisadas",
                  summary.approvalPercent,
                  summary.approved,
                  summary.decided,
                  "aprovadas / analisadas",
                ],
                [
                  "Cobertura de notificações",
                  summary.notificationPercent,
                  summary.recorded,
                  summary.decided,
                  "com registro / decisões",
                ],
              ].map(([label, ratio, numerator, denominator, description]) => (
                <div
                  key={String(label)}
                  className="min-w-0 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
                >
                  <dt className="text-xs font-semibold text-[var(--vx-muted)]">{label}</dt>
                  <dd>
                    <span className="mt-1 block font-display text-2xl tabular-nums text-[var(--vx-ink)]">
                      {formatAffiliatePercent(ratio as number | null)}
                    </span>
                    <span className="mt-1 block text-xs text-[var(--vx-muted)]">
                      {numerator} de {denominator} · {description}
                    </span>
                    {typeof ratio === "number" && (
                      <span
                        aria-hidden="true"
                        className="mt-3 block h-1.5 overflow-hidden rounded-full bg-[var(--vx-paper)]"
                      >
                        <span
                          className="block h-full rounded-full bg-[var(--vx-accent)]"
                          style={{ width: ratio + "%" }}
                        />
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-5 text-sm font-bold text-[var(--vx-ink)]">
              Prioridades para a equipe
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { count: summary.pending, label: "Inscrições pendentes", action: onPending },
                { count: summary.uncertain, label: "Notificações incertas", action: onUncertain },
                { count: summary.failed, label: "Notificações com falha", action: onFailed },
                { count: summary.missing, label: "Decisões sem registro", action: onMissing },
                ...(summary.contactBreakdown && onMissingWithEmail && onMissingWithoutEmail
                  ? [
                      {
                        count: summary.contactBreakdown.withEmail,
                        label: "Sem registro com e-mail",
                        action: onMissingWithEmail,
                      },
                      {
                        count: summary.contactBreakdown.withoutEmail,
                        label: "Sem registro sem e-mail",
                        action: onMissingWithoutEmail,
                      },
                    ]
                  : []),
              ].map((item) => (
                <button
                  type="button"
                  key={item.label}
                  disabled={loading || !item.count}
                  onClick={item.action}
                  className="min-h-11 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2 text-left text-xs font-bold text-[var(--vx-ink)] disabled:opacity-60"
                >
                  {item.label}: {item.count}
                </button>
              ))}
              <button
                type="button"
                disabled={loading || !summary.decided}
                onClick={onDecisions}
                className="min-h-11 rounded-xl border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)] disabled:opacity-60"
              >
                Todas as decisões: {summary.decided}
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
              Priorize pendências e envios incertos. Decisões sem registro podem incluir pessoas sem
              e-mail; use a conciliação por contato em Notificações para separar os casos. Cobertura
              de registros não comprova entrega de e-mail.
            </p>
            <section
              aria-label="Comparar consultas operacionais"
              className="mt-5 rounded-xl border border-[var(--vx-rule)] p-4"
            >
              <h3 className="text-sm font-bold text-[var(--vx-ink)]">
                Acompanhar evolução da fila
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
                Marque a consulta atual como referência e atualize a lista para comparar os totais
                gerais. A referência fica apenas nesta tela e é descartada ao sair da aba.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!current}
                  onClick={() => {
                    if (current && document.visibilityState !== "hidden") setBaseline(current);
                  }}
                  className="min-h-11 rounded-xl border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold focus-visible:outline-2 disabled:opacity-50"
                >
                  {baseline
                    ? "Usar consulta atual como referência"
                    : "Marcar consulta como referência"}
                </button>
                {baseline && (
                  <button
                    type="button"
                    onClick={() => setBaseline(null)}
                    className="min-h-11 rounded-xl border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold focus-visible:outline-2"
                  >
                    Descartar referência
                  </button>
                )}
              </div>
              {baseline && (
                <p className="mt-3 text-xs text-[var(--vx-muted)]">
                  Referência: {new Date(baseline.checkedAt).toLocaleString("pt-BR")}.
                </p>
              )}
              {baseline && !comparison && (
                <p role="status" className="mt-2 text-xs text-[var(--vx-muted)]">
                  Aguardando uma consulta posterior válida para comparar.
                </p>
              )}
              {comparison && (
                <>
                  <p className="mt-3 text-xs text-[var(--vx-muted)]">
                    Consulta posterior: {new Date(current!.checkedAt).toLocaleString("pt-BR")}.
                    Variação líquida entre dois retratos; não mede produtividade, novos cadastros ou
                    entrega de mensagens.
                  </p>
                  <dl className="mt-3 divide-y divide-[var(--vx-rule)]">
                    {comparison.map((row) => (
                      <div
                        key={row.key}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2"
                      >
                        <dt className="text-xs font-semibold text-[var(--vx-ink)]">{row.label}</dt>
                        <dd className="text-right text-xs tabular-nums text-[var(--vx-ink)]">
                          {row.before} → {row.after}{" "}
                          <span className="ml-1 font-bold">
                            ({formatOperationsDelta(row.delta)})
                          </span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-2 text-xs text-[var(--vx-muted)]">
                    O resumo interno inclui esta comparação enquanto estiver visível.
                  </p>
                </>
              )}
            </section>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--vx-rule)] pt-4">
              <p className="max-w-lg text-xs leading-relaxed text-[var(--vx-muted)]">
                O relatório contém apenas contagens agregadas e o horário da consulta. Não inclui
                nomes, contatos, códigos ou identificadores.
              </p>
              <button
                type="button"
                disabled={loading || copyBusy}
                onClick={copySummary}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--vx-rule)] px-4 py-2 text-xs font-bold text-[var(--vx-ink)] disabled:opacity-50"
              >
                <Copy aria-hidden="true" className="size-4" />
                {copyBusy ? "Copiando…" : "Copiar resumo interno"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={exportSummary}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--vx-accent)] px-4 py-2 text-xs font-bold text-[var(--vx-on-accent)] disabled:opacity-50"
              >
                <ArrowDownToLine aria-hidden="true" className="size-4" />
                Baixar resumo interno (.txt)
              </button>
            </div>
            {!loading && exportNotice?.at === checkedAt && (
              <div className="mt-2">
                <p role="status" className="text-xs text-[var(--vx-ink)]">
                  {exportNotice.text}
                </p>
                {exportNotice.failed && (
                  <label className="mt-2 block text-xs font-semibold text-[var(--vx-ink)]">
                    Resumo interno para cópia manual
                    <textarea
                      readOnly
                      value={report}
                      rows={8}
                      onFocus={(event) => event.currentTarget.select()}
                      className="mt-2 block w-full rounded-lg border border-[var(--vx-rule)] p-3"
                    />
                  </label>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}
