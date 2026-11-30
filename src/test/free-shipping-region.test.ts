import { describe, expect, it } from "vitest";
import { cepAtendido, isFreeShippingCep } from "@/lib/free-shipping-region";

describe("frete grátis para SP e MG", () => {
  it("São Paulo (01000-000 a 19999-999)", () => {
    expect(isFreeShippingCep("01001-000")).toBe(true); // capital
    expect(isFreeShippingCep("13010-000")).toBe(true); // Campinas
    expect(isFreeShippingCep("19999-999")).toBe(true);
  });
  it("Minas Gerais (30000-000 a 39999-999)", () => {
    expect(isFreeShippingCep("30140-071")).toBe(true); // Belo Horizonte
    expect(isFreeShippingCep("35640-000")).toBe(true); // Pompéu
    expect(isFreeShippingCep("39999999")).toBe(true);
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
