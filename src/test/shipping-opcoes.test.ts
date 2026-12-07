import { describe, expect, it } from "vitest";
import { pickStoreAndPaidShipping } from "@/lib/shipping-pick";

const q = (id: number, company: string, name: string, price: number, days: number) => ({ id, company, name, price, days });
const cotacao = [q(1, "Correios", "PAC", 22, 7), q(2, "Correios", "SEDEX", 41, 2), q(3, "Jadlog", ".Package", 18, 8), q(4, "LATAM", "éFácil", 52, 3), q(5, "Jadlog", ".Com", 30, 4)];

describe("opções de frete: loja + a mais rápida paga", () => {
  it("abaixo do frete grátis: a da loja custa R$ 15 e só a mais rápida paga aparece, pelo preço real", () => {
    const r = pickStoreAndPaidShipping(cotacao, 15);
    const loja = r.find((o) => o.id === 3)!;
    expect(loja.price).toBe(15);
    expect(loja.free).toBe(false);
    const pagas = r.filter((o) => o.id !== 3);
    expect(pagas).toHaveLength(1);
    expect(pagas[0]?.id).toBe(2);
    expect(pagas[0]?.price).toBe(41);
    expect(pagas[0]?.free).toBe(false);
  });

  it("com frete grátis aparece só a da loja, grátis", () => {
    const r = pickStoreAndPaidShipping(cotacao, 0);
    expect(r).toHaveLength(1);
    expect(r[0]?.free).toBe(true);
    expect(r[0]?.price).toBe(0);
  });

  it("sem cotação, sem opção", () => {
    expect(pickStoreAndPaidShipping([], 15)).toEqual([]);
  });

  it("opção paga que custa menos que a da loja não aparece", () => {
    const r = pickStoreAndPaidShipping([q(1, "A", "x", 10, 5), q(2, "B", "y", 12, 3)], 15);
    expect(r).toHaveLength(1);
    expect(r[0]?.price).toBe(15);
  });
});

describe("acréscimo (spread) de R$ 5 na entrega rápida paga", () => {
  it("soma R$ 5 ao preço real da paga e não mexe na da loja", () => {
    const r = pickStoreAndPaidShipping(cotacao, 15, 5);
    expect(r.find((o) => o.id === 3)?.price).toBe(15);
    const sedex = r.find((o) => o.id === 2)!;
    expect(sedex.price).toBe(46);
    expect(sedex.free).toBe(false);
  });
});
