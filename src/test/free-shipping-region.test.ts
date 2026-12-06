import { describe, expect, it } from "vitest";
import { cepAtendido, isFreeShippingCep } from "@/lib/free-shipping-region";

describe("frete sem regra por região (06/12/2026)", () => {
  it("São Paulo e Minas Gerais não têm mais frete grátis só pelo CEP", () => {
    for (const cep of ["01001-000", "13010-000", "19999-999", "30140-071", "35640-000", "39999999"]) expect(isFreeShippingCep(cep)).toBe(false);
  });
  it("outros estados e CEP inválido ficam de fora", () => {
    expect(isFreeShippingCep("20040-020")).toBe(false); // RJ
    expect(isFreeShippingCep("40010-000")).toBe(false); // BA
    expect(isFreeShippingCep("80010-000")).toBe(false); // PR
    expect(isFreeShippingCep("00999-000")).toBe(false);
    expect(isFreeShippingCep("3014")).toBe(false);
    expect(isFreeShippingCep("")).toBe(false);
  });
});

describe("entrega para todo o Brasil", () => {
  it("aceita CEP das cinco regiões e recusa CEP incompleto", () => {
    for (const cep of ["01001-000", "30140-071", "40010-000", "69005-040", "70040-010", "80010-000"]) expect(cepAtendido(cep)).toBe(true);
    for (const cep of ["", "3014", "00999-000"]) expect(cepAtendido(cep)).toBe(false);
  });
});
