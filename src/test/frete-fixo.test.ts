import { describe, expect, it } from "vitest";
import { FLAT_SHIPPING_PRICE, FREE_SHIPPING_MIN, flatShippingPrice, isFreeShippingCep } from "@/lib/free-shipping-region";

describe("frete (decisões de 01/12 e 06/12/2026)", () => {
  it("o frete é R$ 15 em qualquer estado", () => {
    expect(FLAT_SHIPPING_PRICE).toBe(15);
    for (const cep of ["20000-000", "29999-999", "40000-000", "66000-000", "70000-000", "76800-000", "80000-000", "99999-999"]) {
      expect(isFreeShippingCep(cep)).toBe(false);
      expect(flatShippingPrice(cep)).toBe(15);
    }
  });

  it("SP e MG pagam R$ 15 como os demais (regra única, 06/12/2026)", () => {
    for (const cep of ["01000-000", "19999-999", "30000-000", "39999-999"]) {
      expect(isFreeShippingCep(cep)).toBe(false);
      expect(flatShippingPrice(cep)).toBe(15);
    }
  });

  it("o frete grátis por valor começa em R$ 179,90", () => {
    expect(FREE_SHIPPING_MIN).toBe(179.9);
  });
});
