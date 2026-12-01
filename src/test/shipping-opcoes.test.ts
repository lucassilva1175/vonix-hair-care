import { describe, expect, it } from "vitest";
import { pickStoreAndPaidShipping } from "@/lib/shipping-pick";

const q = (id: number, company: string, name: string, price: number, days: number) => ({ id, company, name, price, days });
const cotacao = [q(1, "Correios", "PAC", 22, 7), q(2, "Correios", "SEDEX", 41, 2), q(3, "Jadlog", ".Package", 18, 8), q(4, "LATAM", "éFácil", 52, 3), q(5, "Jadlog", ".Com", 30, 4)];

describe("opções de frete: loja + rápidas pagas", () => {
  it("fora de SP e MG: a da loja custa R$ 15 e as rápidas custam o preço real", () => {
    const r = pickStoreAndPaidShipping(cotacao, 15);
    const loja = r.find((o) => o.id === 3)!;
    expect(loja.price).toBe(15);
    expect(loja.free).toBe(false);
    const pagas = r.filter((o) => o.id !== 3);
    expect(pagas.length).toBeGreaterThanOrEqual(1);
    expect(pagas.length).toBeLessThanOrEqual(2);
    for (const o of pagas) {
      expect(o.free).toBe(false);
      expect(o.price).toBe(cotacao.find((x) => x.id === o.id)!.price);
      expect(o.price).toBeGreaterThan(15);
    }
    expect(r.some((o) => o.id === 2)).toBe(true);
  });

  it("em SP e MG a da loja é grátis e as rápidas continuam pagas", () => {
    const r = pickStoreAndPaidShipping(cotacao, 0);
    const loja = r.find((o) => o.free)!;
    expect(loja.price).toBe(0);
    expect(r.filter((o) => !o.free).every((o) => o.price > 0)).toBe(true);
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

describe("acréscimo (spread) de R$ 5 nas entregas rápidas pagas", () => {
  it("soma R$ 5 ao preço real das pagas e não mexe na da loja", () => {
    const r = pickStoreAndPaidShipping(cotacao, 15, 5);
    expect(r.find((o) => o.id === 3)?.price).toBe(15);
    const sedex = r.find((o) => o.id === 2)!;
    expect(sedex.price).toBe(46);
    expect(sedex.free).toBe(false);
  });

  it("em SP e MG a da loja continua grátis e as pagas levam o acréscimo", () => {
    const r = pickStoreAndPaidShipping(cotacao, 0, 5);
    expect(r.find((o) => o.free)?.price).toBe(0);
    expect(r.find((o) => o.id === 2)?.price).toBe(46);
  });
});
