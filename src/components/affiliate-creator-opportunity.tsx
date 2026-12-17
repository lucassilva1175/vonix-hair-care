import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { useEffect, useState } from "react";
import { ArrowUpRight, Download, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import {
  illustrativeEarnings,
  parseIllustrativeSales,
  illustrativeScenarioKey,
  addIllustrativeScenario,
  illustrativeScenarioReport,
  ILLUSTRATIVE_SCENARIO_LIMIT,
  type IllustrativeScenario,
} from "@/lib/affiliate-marketing-math";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function AffiliateEarningsSimulator({ compact = false }: { compact?: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [sales, setSales] = useState(2500);
  const [includeBonus, setIncludeBonus] = useState(false);
  const [salesText, setSalesText] = useState("2500");
  const [invalidSales, setInvalidSales] = useState(false);
  const [scenarios, setScenarios] = useState<IllustrativeScenario[]>([]);
  function amountText(value: number) {
    return String(value).replace(".", ",");
  }
  function chooseSales(value: number) {
    if (!ready) return;
    const bounded = illustrativeEarnings(value).sales;
    setSales(bounded);
    setSalesText(amountText(bounded));
    setInvalidSales(false);
  }
  const result = illustrativeEarnings(sales);
  const bonus = includeBonus ? result.bonus : 0;
  const total = includeBonus ? result.total : result.commission;
  const current = { sales: result.sales, includeBonus };
  const duplicate = scenarios.some(
    (s) => illustrativeScenarioKey(s) === illustrativeScenarioKey(current),
  );
  const atLimit = scenarios.length >= ILLUSTRATIVE_SCENARIO_LIMIT;
  return (
    <div
      className={compact ? "py-5 sm:py-7" : "mt-12 border-y border-border py-8 sm:py-12"}
      role="group"
      aria-labelledby="simulator-title"
      data-interactive={ready ? "true" : "false"}
    >
      <div className="grid min-w-0 gap-8 lg:grid-cols-2 lg:gap-16">
        <div className="min-w-0">
          <p className="text-xs font-semibold normal-case text-primary">Exemplo, não projeção</p>
          <h3 id="simulator-title" className="mt-3 font-display text-3xl">
            Simulador ilustrativo
          </h3>
          <p
            id="simulator-conditions"
            className="mt-4 text-sm leading-relaxed text-muted-foreground"
          >
            Não é promessa de ganhos. Depende de aprovação, vendas confirmadas e pagas e regras de
            elegibilidade do bônus. O exemplo não verifica sua elegibilidade.
          </p>
          {!ready && (
            <p role="status" className="mt-3 text-xs text-muted-foreground">
              Preparando o simulador interativo…
            </p>
          )}
          <label
            htmlFor="illustrative-sales"
            className="mt-7 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold"
          >
            Valor hipotético de vendas{" "}
            <span className="text-lg tabular-nums">{money.format(result.sales)}</span>
          </label>
          <input
            id="illustrative-sales"
            type="range"
            disabled={!ready}
            min={0}
            max={20000}
            step={0.01}
            value={sales}
            aria-describedby="simulator-conditions"
            aria-valuetext={money.format(result.sales)}
            onChange={(event) => chooseSales(Number(event.target.value))}
            className="mt-3 min-h-11 w-full cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          />
          <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
            <span>R$ 0</span>
            <span>R$ 20.000</span>
          </div>
          <label
            htmlFor="illustrative-exact-sales"
            className="mt-4 block text-xs font-semibold text-primary"
          >
            Ou informe um valor em reais (de 0 a 20 mil)
          </label>
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm text-primary">
            <span aria-hidden="true" className="font-bold">
              R$
            </span>
            <input
              id="illustrative-exact-sales"
              type="text"
              inputMode="decimal"
              disabled={!ready}
              value={salesText}
              maxLength={18}
              onChange={(event) => {
                const value = event.target.value;
                const parsed = parseIllustrativeSales(value);
                setSalesText(value);
                setInvalidSales(parsed === null);
                if (parsed === null) return;
                const bounded = illustrativeEarnings(parsed).sales;
                setSales(bounded);
                if (parsed !== bounded) setSalesText(amountText(bounded));
              }}
              onBlur={() => {
                if (!invalidSales) setSalesText(amountText(sales));
              }}
              aria-invalid={invalidSales}
              aria-describedby="simulator-conditions simulator-input-help"
              className="min-h-12 w-full min-w-0 bg-transparent font-semibold tabular-nums outline-none focus-visible:outline-2"
            />
          </div>
          <p
            id="simulator-input-help"
            className="mt-2 text-xs leading-relaxed text-muted-foreground"
          >
            {invalidSales
              ? "Formato inválido. Use, por exemplo, 1.234,56. O resultado mantém o último valor válido."
              : "Aceita valores como 1.234,56 ou R$ 1.234,56; limite de R$ 20 mil."}
          </p>
          <div
            role="group"
            aria-label="Cenários ilustrativos de vendas"
            className="mt-4 flex flex-wrap gap-2"
          >
            {[2500, 5000, 10000, 20000].map((amount) => (
              <button
                key={amount}
                type="button"
                disabled={!ready}
                aria-pressed={sales === amount}
                onClick={() => chooseSales(amount)}
                className={
                  "min-h-11 rounded-full border px-3 py-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 " +
                  (sales === amount
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-primary")
                }
              >
                {money.format(amount)}
              </button>
            ))}
          </div>
          <div className="mt-5 border-t border-[var(--vx-rule)] pt-4">
            <p className="text-sm font-bold text-[var(--vx-ink)]">
              Explore uma comissão hipotética
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
              Escolha um valor apenas para descobrir quanto seria necessário vender à taxa de 8%,
              sem bônus.
            </p>
            <div
              role="group"
              aria-label="Exemplos de comissão pretendida"
              className="mt-3 flex flex-wrap gap-2"
            >
              {[100, 250, 500, 1000].map((goal) => {
                const required = (goal * 100) / 8;
                return (
                  <button
                    key={goal}
                    type="button"
                    disabled={!ready}
                    aria-pressed={sales === required && !includeBonus}
                    onClick={() => {
                      chooseSales(required);
                      setIncludeBonus(false);
                    }}
                    className="min-h-11 rounded-lg border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)] hover:border-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:border-[var(--vx-accent)] aria-pressed:bg-[var(--vx-paper-2)]"
                  >
                    {money.format(goal)}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="mt-5 flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-sm text-[var(--vx-ink)]">
            <input
              type="checkbox"
              disabled={!ready}
              checked={includeBonus}
              onChange={(event) => setIncludeBonus(event.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2"
              aria-describedby="simulator-bonus-condition"
            />
            <span>
              <span className="block font-bold">Simular bônus, se elegível</span>
              <span id="simulator-bonus-condition" className="mt-1 block text-xs leading-relaxed">
                Apenas hipótese de cálculo. O bônus depende das regras e metas aplicáveis.
              </span>
            </span>
          </label>
        </div>
        <output
          htmlFor="illustrative-sales"
          aria-live="polite"
          aria-atomic="true"
          className="block min-w-0 self-center rounded-[1.5rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-5 shadow-none sm:p-7"
        >
          <dl className="space-y-5">
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Comissão ilustrativa · 8%</dt>
              <dd data-testid="illustrative-commission" className="font-semibold tabular-nums">
                {money.format(result.commission)}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt>Bônus condicional* {includeBonus ? "(simulado)" : "(não incluído)"}</dt>
              <dd data-testid="illustrative-bonus" className="font-semibold tabular-nums">
                {money.format(bonus)}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-5">
              <dt className="self-center font-semibold">
                {includeBonus ? "Soma demonstrativa*" : "Somente comissão"}
              </dt>
              <dd
                data-testid="illustrative-total"
                className="font-display text-4xl text-primary tabular-nums"
              >
                {money.format(total)}
              </dd>
            </div>
          </dl>
          <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
            *A simulação pode incluir R$ 500 por cada R$ 10.000 apenas como hipótese de bônus
            elegível. Sem elegibilidade, o bônus não se aplica. Não representa pagamento, saldo ou
            previsão de renda.
          </p>
        </output>
      </div>
      <section
        aria-labelledby="illustrative-comparison-title"
        data-testid="affiliate-scenario-comparison"
        className="mt-8 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--vx-muted)]">Planejamento pessoal</p>
            <h4
              id="illustrative-comparison-title"
              className="mt-2 font-display text-2xl text-[var(--vx-ink)]"
            >
              Compare até três hipóteses
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
              Guarde cenários de cálculo independentes para comparar. A lista é temporária, não
              prevê renda e não é enviada à Vonix.
            </p>
          </div>
          <button
            type="button"
            disabled={!ready || invalidSales || duplicate || atLimit}
            onClick={() => setScenarios((previous) => addIllustrativeScenario(previous, current))}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--vx-accent)] px-4 text-sm font-bold text-[var(--vx-on-accent)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Plus aria-hidden="true" className="size-4" /> Guardar cenário atual
          </button>
        </div>
        <p aria-live="polite" className="mt-3 text-xs font-semibold text-[var(--vx-muted)]">
          {scenarios.length} de {ILLUSTRATIVE_SCENARIO_LIMIT} cenários ·{" "}
          {invalidSales
            ? "corrija o valor antes de guardar"
            : duplicate
              ? "cenário atual já guardado"
              : atLimit
                ? "remova um cenário para guardar outro"
                : "pronto para comparar"}
        </p>
        {scenarios.length > 0 && (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {scenarios.map((scenario, index) => {
                const calculation = illustrativeEarnings(scenario.sales);
                const key = illustrativeScenarioKey(scenario);
                return (
                  <article
                    key={key}
                    aria-label={"Cenário " + (index + 1)}
                    className="min-w-0 rounded-xl border border-[var(--vx-rule)] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-xs font-bold text-[var(--vx-muted)]">
                        Cenário {index + 1}
                      </h5>
                      <button
                        type="button"
                        aria-label={"Remover cenário " + (index + 1)}
                        onClick={() =>
                          setScenarios((previous) =>
                            previous.filter((s) => illustrativeScenarioKey(s) !== key),
                          )
                        }
                        className="grid size-11 shrink-0 place-items-center rounded-lg border border-[var(--vx-rule)] focus-visible:outline-2"
                      >
                        <X aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div>
                        <dt className="text-xs text-[var(--vx-muted)]">Vendas hipotéticas</dt>
                        <dd className="font-semibold tabular-nums">
                          {money.format(calculation.sales)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[var(--vx-muted)]">Comissão · 8%</dt>
                        <dd className="font-semibold tabular-nums">
                          {money.format(calculation.commission)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[var(--vx-muted)]">Bônus condicional</dt>
                        <dd>
                          {scenario.includeBonus
                            ? money.format(calculation.bonus) + " (se elegível)"
                            : "Não incluído"}
                        </dd>
                      </div>
                      <div className="border-t border-[var(--vx-rule)] pt-3">
                        <dt className="text-xs text-[var(--vx-muted)]">Total ilustrativo</dt>
                        <dd className="font-display text-2xl tabular-nums">
                          {money.format(
                            scenario.includeBonus ? calculation.total : calculation.commission,
                          )}
                        </dd>
                      </div>
                    </dl>
                    <button
                      type="button"
                      onClick={() => {
                        chooseSales(scenario.sales);
                        setIncludeBonus(scenario.includeBonus);
                      }}
                      className="mt-3 min-h-11 text-xs font-bold underline underline-offset-4 focus-visible:outline-2"
                    >
                      Usar cenário {index + 1} no simulador
                    </button>
                  </article>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href={
                  "data:text/plain;charset=utf-8," +
                  encodeURIComponent(illustrativeScenarioReport(scenarios))
                }
                download="vonix-cenarios-ilustrativos.txt"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--vx-rule)] px-3 text-xs font-bold focus-visible:outline-2"
              >
                <Download aria-hidden="true" className="size-4" /> Baixar comparação (.txt)
              </a>
              <button
                type="button"
                onClick={() => setScenarios([])}
                className="min-h-11 text-xs font-bold underline underline-offset-4 focus-visible:outline-2"
              >
                Limpar comparação
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
              Não some os cenários como se fossem rendimentos acumulados. O bônus é somente uma
              hipótese de elegibilidade.
            </p>
          </>
        )}
      </section>
    </div>
  );
}

const editorialBenefits = [
  {
    title: "Crie com a sua identidade",
    detail: "Rotinas, fotos e resenhas sinceras: explore formatos que combinem com você.",
    image: "/images/categorias/nutricao.jpg",
    href: "#formatos",
    action: "Ver ideias de conteúdo",
  },
  {
    title: "Conheça o que pode divulgar",
    detail: "Explore os produtos Vonix e suas orientações oficiais antes de criar.",
    image: "/images/products/combo-fio-de-luz-shampoo-anti-residuo-480.webp",
    href: "/produto/combo-fio-de-luz-shampoo-anti-residuo",
    action: "Conhecer o combo",
  },
  {
    title: "Uma parceria sem estoque",
    detail: "Após aprovação, você divulga pelo seu link; a Vonix cuida da venda e entrega.",
    image: "/images/products/combo-fio-de-luz-completo-480.webp",
    href: "#ganhos",
    action: "Entender as condições",
  },
] as const;

export function AffiliateCreatorOpportunity({
  recruitmentOpen = false,
  onSafePreview,
  sourceLinked = false,
}: {
  recruitmentOpen?: boolean;
  onSafePreview?: (() => void) | undefined;
  sourceLinked?: boolean;
}) {
  if (sourceLinked) {
    return (
      <section
        data-testid="affiliate-c90-creator-bridge"
        aria-labelledby="creator-stories-title"
        className="border-y border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-9 sm:py-14"
      >
        <div className="mx-auto max-w-7xl">
          <div className="grid items-end gap-3 lg:grid-cols-[1fr_.8fr] lg:gap-10">
            <div>
              <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
                Seu espaço no universo Vonix
              </p>
              <h2
                id="creator-stories-title"
                className="mt-2 font-display text-3xl leading-tight text-[var(--vx-ink)] sm:text-4xl"
              >
                Cabelo, criatividade e{" "}
                <span className="not-italic text-[var(--vx-ink)]">novas possibilidades.</span>
              </h2>
            </div>
            <p className="max-w-lg text-sm leading-relaxed text-[var(--vx-muted)]">
              Você não precisa de portfólio pronto para se candidatar. Conheça a marca e descubra
              como seu estilo de conteúdo pode se conectar ao cuidado com os fios.
            </p>
          </div>
          <div
            data-testid="affiliate-c163-editorial-benefits"
            className="mt-5 grid min-w-0 gap-3 sm:grid-cols-3 sm:gap-4"
          >
            {editorialBenefits.map((item, index) => (
              <article
                key={item.title}
                className="group grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] overflow-hidden rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none sm:grid-cols-1"
              >
                <div className="relative min-h-28 overflow-hidden bg-[var(--vx-paper)] sm:aspect-[16/10]">
                  <img
                    src={item.image}
                    alt=""
                    width={480}
                    height={480}
                    loading="lazy"
                    decoding="async"
                    className={
                      "absolute inset-0 size-full " +
                      (index === 0 ? "object-cover" : "object-contain p-2 sm:p-4")
                    }
                  />
                  <span
                    aria-hidden="true"
                    className="absolute left-2 top-2 rounded-full bg-[var(--vx-surface)]/95 px-2 py-1 text-xs font-bold text-[var(--vx-ink)]"
                  >
                    0{index + 1}
                  </span>
                </div>
                <div className="flex min-w-0 flex-col p-3 sm:p-5">
                  <h3 className="font-display text-lg leading-tight text-[var(--vx-ink)] sm:text-xl">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--vx-muted)] sm:text-sm">
                    {item.detail}
                  </p>
                  <a
                    href={affiliateStorefrontHref(item.href)}
                    target={item.href.startsWith("/produto/") ? "_blank" : undefined}
                    rel={item.href.startsWith("/produto/") ? "noopener noreferrer" : undefined}
                    className="mt-auto inline-flex min-h-11 items-center gap-1.5 pt-2 text-xs font-bold text-[var(--vx-ink)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {item.action} <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
                  </a>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--vx-paper)] p-4 sm:p-5">
            <p className="max-w-xl text-xs leading-relaxed text-[var(--vx-muted)] sm:text-sm">
              Imagens do catálogo oficial, não depoimentos de afiliadas. Candidatura gratuita e
              sujeita à análise individual, sem garantia de parceria ou remuneração.
            </p>
            <Button asChild className="h-auto min-h-12 rounded-xl px-5 py-3 text-sm font-bold">
              <AffiliateApplyLink recruitmentOpen={recruitmentOpen} onSafePreview={onSafePreview}>
                {recruitmentOpen ? "Preencher candidatura" : "Abrir prévia segura"}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </AffiliateApplyLink>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section
      data-testid="affiliate-c90-creator-bridge"
      aria-labelledby="creator-stories-title"
      className="border-y border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-9 sm:py-12"
    >
      <div className="mx-auto grid max-w-7xl min-w-0 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12">
        <div className="min-w-0">
          <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
            Conheça antes de compartilhar
          </p>
          <h2
            id="creator-stories-title"
            className="mt-3 max-w-3xl font-display text-3xl leading-tight text-[var(--vx-ink)] sm:text-4xl"
          >
            Explore a marca.{" "}
            <span className="not-italic text-[var(--vx-ink)]">Depois apresente seu perfil.</span>
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-[1.75] text-[var(--vx-muted)]">
            Conheça os produtos no catálogo oficial e suas orientações de uso. Não é preciso criar
            um portfólio para se candidatar, mas o envio não garante aprovação, parceria, produtos
            gratuitos ou remuneração.
          </p>
        </div>
        <nav
          aria-label="Próximos passos para conhecer a Vonix Hair"
          className="flex w-full flex-wrap items-center gap-3 lg:w-auto lg:max-w-[24rem] lg:justify-end"
        >
          <a
            href={affiliateStorefrontHref("/loja")}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-5 py-3 text-sm font-bold text-[var(--vx-ink)] transition-colors hover:bg-[var(--vx-paper)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
          >
            Conhecer o catálogo na loja oficial
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
          <Button asChild className="h-auto min-h-12 rounded-xl px-5 py-3 text-sm font-bold">
            <AffiliateApplyLink recruitmentOpen={recruitmentOpen} onSafePreview={onSafePreview}>
              {recruitmentOpen ? "Preencher candidatura" : "Abrir prévia segura"}
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </AffiliateApplyLink>
          </Button>
        </nav>
      </div>
    </section>
  );
}
