import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AffiliateLandingOffer } from "@/components/affiliate-landing";

afterEach(cleanup);

describe("C69 — exemplo de ganhos opcional antes da candidatura", () => {
  it.each(["open", "closed"] as const)(
    "keeps all published conditions and a truthful CTA visible in %s state",
    (status) => {
      render(<AffiliateLandingOffer recruitmentStatus={status} />);
      const earnings = screen.getByTestId("vonix-affiliate-earnings");
      const optional = screen.getByTestId("vonix-c69-optional-simulator") as HTMLDetailsElement;
      const action = screen.getByTestId("vonix-c64-immediate-signup");
      expect(optional.open).toBe(false);
      expect(within(earnings).getByText("8%")).toBeInTheDocument();
      expect(earnings).toHaveTextContent("Comissão de 8% em cada venda");
      expect(earnings).toHaveTextContent("Bônus a cada R$ 10 mil vendidos");
      expect(earnings).toHaveTextContent("Cresça para supervisora");
      expect(earnings).toHaveTextContent("Não há promoção automática");
      expect(action.querySelector('a[href="#inscricao"]')).not.toBeNull();
      expect(
        optional.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.getByTestId("vonix-affiliate-hero")).toBeInTheDocument();
      expect(screen.getByText("Explorar um cálculo ilustrativo de comissões")).toBeInTheDocument();
      expect(optional).toHaveTextContent("não é previsão nem garantia de ganhos");
    },
  );

  it("opens and closes the native disclosure while keeping the original calculator functional", () => {
    render(<AffiliateLandingOffer recruitmentStatus="open" />);
    const optional = screen.getByTestId("vonix-c69-optional-simulator") as HTMLDetailsElement;
    const summary = within(optional)
      .getByText("Explorar um cálculo ilustrativo de comissões")
      .closest("summary");
    if (!summary) throw new Error("Missing native summary");
    expect(optional.open).toBe(false);
    fireEvent.click(summary);
    expect(optional.open).toBe(true);
    const slider = within(optional).getByRole("slider", { name: /Valor hipotético de vendas/ });
    fireEvent.change(slider, { target: { value: "10000" } });
    expect(within(optional).getByTestId("illustrative-commission")).toHaveTextContent("R$ 800,00");
    expect(within(optional).getByTestId("illustrative-bonus")).toHaveTextContent("R$ 0,00");
    expect(within(optional).getByTestId("illustrative-total")).toHaveTextContent("R$ 800,00");
    const bonus = within(optional).getByRole("checkbox", { name: /Simular bônus, se elegível/ });
    expect(bonus).not.toBeChecked();
    fireEvent.click(bonus);
    expect(within(optional).getByTestId("illustrative-bonus")).toHaveTextContent("R$ 500,00");
    expect(within(optional).getByTestId("illustrative-total")).toHaveTextContent("R$ 1.300,00");
    expect(optional).toHaveTextContent("Não é promessa de ganhos");
    fireEvent.click(summary);
    expect(optional.open).toBe(false);
  });
  it("derives required hypothetical sales from commission goals and excludes conditional bonus", () => {
    render(<AffiliateLandingOffer recruitmentStatus="closed" />);
    const optional = screen.getByTestId("vonix-c69-optional-simulator");
    fireEvent.click(within(optional).getByText("Explorar um cálculo ilustrativo de comissões"));
    const bonus = within(optional).getByRole("checkbox", { name: /Simular bônus, se elegível/ });
    fireEvent.click(bonus);
    const goals = within(optional).getByRole("group", { name: "Exemplos de comissão pretendida" });
    fireEvent.click(within(goals).getByRole("button", { name: /R\$\s*1\.000,00/ }));
    expect(bonus).not.toBeChecked();
    expect(within(optional).getByRole("slider")).toHaveValue("12500");
    expect(within(optional).getByTestId("illustrative-total")).toHaveTextContent(/R\$\s*1\.000,00/);
    fireEvent.click(within(goals).getByRole("button", { name: /R\$\s*250,00/ }));
    expect(within(optional).getByRole("slider")).toHaveValue("3125");
    expect(within(optional).getByTestId("illustrative-total")).toHaveTextContent(/R\$\s*250,00/);
  });
  it("synchronizes custom sales with the slider and preserves the conditional bonus", () => {
    render(<AffiliateLandingOffer recruitmentStatus="open" />);
    const optional = screen.getByTestId("vonix-c69-optional-simulator");
    fireEvent.click(within(optional).getByText("Explorar um cálculo ilustrativo de comissões"));
    const input = within(optional).getByRole("textbox", { name: /Ou informe um valor/ });
    const slider = within(optional).getByRole("slider");
    fireEvent.change(input, { target: { value: "1234" } });
    expect(slider).toHaveValue("1234");
    expect(within(optional).getByTestId("illustrative-total")).toHaveTextContent("R$ 98,72");
    fireEvent.change(input, { target: { value: "99999" } });
    expect(input).toHaveValue("20000");
    fireEvent.change(slider, { target: { value: "10000" } });
    expect(input).toHaveValue("10000");
    fireEvent.change(input, { target: { value: "" } });
    expect(slider).toHaveValue("0");
    fireEvent.blur(input);
    expect(input).toHaveValue("0");
    expect(within(optional).getByTestId("illustrative-bonus")).toHaveTextContent("R$ 0,00");
  });
});

it("compares independent snapshots, restores inputs and exports a truthful local report", () => {
  render(<AffiliateLandingOffer recruitmentStatus="closed" />);
  const optional = screen.getByTestId("vonix-c69-optional-simulator");
  fireEvent.click(within(optional).getByText("Explorar um cálculo ilustrativo de comissões"));
  const comparison = within(optional).getByTestId("affiliate-scenario-comparison");
  const save = within(comparison).getByRole("button", { name: "Guardar cenário atual" });
  const input = within(optional).getByRole("textbox", { name: /Ou informe um valor/ });
  const bonus = within(optional).getByRole("checkbox", { name: /Simular bônus/ });
  fireEvent.change(input, { target: { value: "10000" } });
  fireEvent.click(save);
  expect(save).toBeDisabled();
  fireEvent.click(bonus);
  fireEvent.click(save);
  fireEvent.change(input, { target: { value: "inválido" } });
  expect(save).toBeDisabled();
  fireEvent.change(input, { target: { value: "20000" } });
  fireEvent.click(save);
  expect(save).toBeDisabled();
  expect(within(comparison).getAllByRole("article")).toHaveLength(3);
  expect(within(comparison).getByRole("article", { name: "Cenário 1" })).toHaveTextContent(
    "Não incluído",
  );
  expect(within(comparison).getByRole("article", { name: "Cenário 2" })).toHaveTextContent(
    /R\$\s*1\.300,00/,
  );
  fireEvent.click(within(comparison).getByRole("button", { name: "Usar cenário 1 no simulador" }));
  expect(bonus).not.toBeChecked();
  expect(input).toHaveValue("10000");
  const link = within(comparison).getByRole("link", { name: "Baixar comparação (.txt)" });
  expect(link).toHaveAttribute("download", "vonix-cenarios-ilustrativos.txt");
  const report = decodeURIComponent(link.getAttribute("href")!.split(",")[1]!);
  expect(report).toContain("Hipóteses independentes, não somar como renda");
  expect(report.match(/Cenário \d/g)).toHaveLength(3);
  expect(report).toContain("não incluído");
  expect(report).toContain("hipótese de elegibilidade");
  fireEvent.click(within(comparison).getByRole("button", { name: "Remover cenário 2" }));
  expect(within(comparison).getAllByRole("article")).toHaveLength(2);
  fireEvent.click(within(comparison).getByRole("button", { name: "Limpar comparação" }));
  expect(within(comparison).queryByRole("link", { name: "Baixar comparação (.txt)" })).toBeNull();
  expect(save).toBeEnabled();
});
