// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Summary } from "@/components/cart-summary";
import { lineTotals } from "@/lib/store";

afterEach(cleanup);

const linha = (preco: number, slug: string, qty = 1) => ({ ...lineTotals(preco, qty, undefined, slug), slug });
const texto = (lines: ReturnType<typeof linha>[]) =>
  (render(<Summary lines={lines} />).container.textContent ?? "").replace(/ /g, " ");

describe("resumo curto do carrinho", () => {
  it("sem desconto: sem subtotal, frete por estado, Pix com 5% e cartão sem valor de parcela", () => {
    const t = texto([linha(70.9, "produto-comum")]);
    expect(t).not.toContain("Subtotal");
    expect(t).toContain("Frete grátis em SP e MG");
    expect(t).toContain("Outros estados: R$ 15 · grátis a partir de R$ 250");
    expect(t).toContain("Total (sem frete)R$ 70,90");
    expect(t).toContain("Total no Pix (5% OFF, sem frete)R$ 67,36");
    expect(t).not.toContain("não valem para os itens");
    expect(t).toContain("No cartão: até 3x sem juros");
    expect(t).not.toContain("1ª de");
  });
  it("combo: mostra subtotal e desconto, e o Pix tira mais 5%", () => {
    const t = texto([linha(100, "combo-teste")]);
    expect(t).toContain("Subtotal dos produtosR$ 100,00");
    expect(t).toContain("Desconto das ofertas− R$ 5,00");
    expect(t).toContain("Total (sem frete)R$ 95,00");
    expect(t).toContain("Total no Pix (5% OFF, sem frete)R$ 90,25");
  });
  it("combo do catálogo ganha os 5% do Pix por cima", () => {
    const t = texto([linha(305.16, "combo-fio-de-luz-completo")]);
    expect(t).toContain("Total (sem frete)R$ 289,90");
    expect(t).toContain("Total no Pix (5% OFF, sem frete)R$ 275,40");
  });
  it("item em oferta não ganha o 5% do Pix", () => {
    const oferta = { gross: 100, net: 80, units: 1, combo: false, slug: "em-oferta" };
    const t = texto([oferta]);
    expect(t).toContain("Total (sem frete)R$ 80,00");
    expect(t).not.toContain("Pix");
  });
  it("só avisa da exceção do Pix quando há item com oferta de quantidade", () => {
    const oferta = { gross: 100, net: 80, units: 1, combo: false, slug: "em-oferta", offer: "kit2" as const };
    const t = texto([linha(70.9, "produto-comum"), oferta]);
    expect(t).toContain("Os 5% do Pix não valem para os itens com oferta de quantidade.");
  });
  it("a partir de R$ 250 o frete é grátis em qualquer estado", () => {
    const t = texto([linha(250, "produto-comum")]);
    expect(t).toContain("Frete grátis");
    expect(t).not.toContain("Outros estados");
  });
});
