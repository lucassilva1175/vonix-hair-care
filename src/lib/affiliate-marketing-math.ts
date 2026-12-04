/**
 * Arithmetic examples for the PUBLIC affiliate landing only.
 * Never use this function to determine eligibility or payable commissions.
 */
/** Parse unambiguous Brazilian real amounts. A dot is a thousands separator,
 * not a decimal separator. Blank and incomplete fractions are editing states. */
export function parseIllustrativeSales(value: string): number | null {
  const clean = value
    .trim()
    .replace(/^R\$\s*/, "")
    .trim();
  if (clean === "") return 0;
  if (!/^(?:\d{1,8}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{0,2})?$/.test(clean)) return null;
  const n = Number(clean.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function illustrativeEarnings(input: number) {
  const sales = Number.isFinite(input) ? Math.min(20000, Math.max(0, input)) : 0;
  const salesCents = Math.round(sales * 100);
  const commissionCents = Math.round((salesCents * 8) / 100);
  const bonusCents = Math.floor(salesCents / 1000000) * 50000;
  return {
    sales: salesCents / 100,
    commission: commissionCents / 100,
    bonus: bonusCents / 100,
    total: (commissionCents + bonusCents) / 100,
  };
}

export const ILLUSTRATIVE_SCENARIO_LIMIT = 3;
export type IllustrativeScenario = { sales: number; includeBonus: boolean };
export function illustrativeScenarioKey(scenario: IllustrativeScenario) {
  return (
    String(illustrativeEarnings(scenario.sales).sales) + ":" + (scenario.includeBonus ? "1" : "0")
  );
}
export function addIllustrativeScenario(
  scenarios: readonly IllustrativeScenario[],
  candidate: IllustrativeScenario,
) {
  const normalized = {
    sales: illustrativeEarnings(candidate.sales).sales,
    includeBonus: candidate.includeBonus === true,
  };
  if (
    scenarios.length >= ILLUSTRATIVE_SCENARIO_LIMIT ||
    scenarios.some((s) => illustrativeScenarioKey(s) === illustrativeScenarioKey(normalized))
  )
    return [...scenarios];
  return [...scenarios, normalized];
}
export function illustrativeScenarioReport(scenarios: readonly IllustrativeScenario[]) {
  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  return [
    "VONIX HAIR — COMPARAÇÃO ILUSTRATIVA",
    "Hipóteses independentes, não somar como renda. Não representam pagamentos, saldo, metas exigidas nem garantia de aprovação.",
    ...scenarios.slice(0, ILLUSTRATIVE_SCENARIO_LIMIT).flatMap((scenario, index) => {
      const result = illustrativeEarnings(scenario.sales);
      return [
        "",
        "Cenário " + (index + 1),
        "Vendas hipotéticas: " + money.format(result.sales),
        "Comissão ilustrativa (8%): " + money.format(result.commission),
        "Bônus condicional: " +
          (scenario.includeBonus
            ? money.format(result.bonus) + " (hipótese de elegibilidade)"
            : "não incluído"),
        "Total ilustrativo: " +
          money.format(scenario.includeBonus ? result.total : result.commission),
      ];
    }),
    "",
    "Bônus de R$ 500 por cada R$ 10.000 apenas se elegível, conforme as condições aplicáveis. Vendas precisam ser elegíveis, confirmadas e pagas. Nenhum dado foi enviado à Vonix.",
  ].join("\n");
}
