import type { AffiliateOperationsSummary } from "./affiliate-operational-overview";
import { validReadinessTime } from "./affiliate-readiness-worksheet";

export const operationalComparisonMetrics = [
  ["total", "Inscrições existentes"],
  ["pending", "Inscrições pendentes"],
  ["decided", "Decisões registradas"],
  ["approved", "Aprovadas"],
  ["rejected", "Não selecionadas"],
  ["missing", "Decisões sem registro na fila"],
  ["queued", "Aguardando processamento"],
  ["processing", "Em processamento"],
  ["accepted", "Aceitas pelo provedor"],
  ["failed", "Notificações com falha"],
  ["uncertain", "Notificações incertas"],
] as const;
type Metric = (typeof operationalComparisonMetrics)[number][0];
export type OperationsSnapshot = { checkedAt: number; counts: Record<Metric, number> };

/** Copies only allowlisted, reconciled aggregate counts; never applicant records. */
export function captureOperationsSnapshot(
  summary: AffiliateOperationsSummary | null,
  checkedAt: number | null,
): OperationsSnapshot | null {
  if (!summary || checkedAt === null || !validReadinessTime(checkedAt)) return null;
  const counts = Object.fromEntries(
    operationalComparisonMetrics.map(([key]) => [key, summary[key]]),
  ) as Record<Metric, number>;
  if (!Object.values(counts).every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  if (
    counts.total !== counts.pending + counts.decided ||
    counts.decided !== counts.approved + counts.rejected ||
    counts.decided !==
      counts.missing +
        counts.queued +
        counts.processing +
        counts.accepted +
        counts.failed +
        counts.uncertain
  )
    return null;
  return { checkedAt, counts };
}
export function compareOperationsSnapshots(base: OperationsSnapshot, current: OperationsSnapshot) {
  if (current.checkedAt <= base.checkedAt) return null;
  return operationalComparisonMetrics.map(([key, label]) => ({
    key,
    label,
    before: base.counts[key],
    after: current.counts[key],
    delta: current.counts[key] - base.counts[key],
  }));
}
export function formatOperationsDelta(delta: number) {
  return delta > 0 ? "+" + delta : String(delta);
}
export function operationsComparisonReport(base: OperationsSnapshot, current: OperationsSnapshot) {
  const rows = compareOperationsSnapshots(base, current);
  if (!rows) return null;
  return [
    "COMPARAÇÃO DE CONSULTAS AGREGADAS",
    "Referência (UTC): " + new Date(base.checkedAt).toISOString(),
    "Consulta posterior (UTC): " + new Date(current.checkedAt).toISOString(),
    ...rows.map(
      (row) =>
        row.label +
        ": " +
        row.before +
        " → " +
        row.after +
        " (" +
        formatOperationsDelta(row.delta) +
        ")",
    ),
    "Variações líquidas de registros existentes; não são volume de trabalho, novos cadastros, conversão, entregas ou causa comprovada de mudanças.",
    "",
  ].join("\n");
}
