import { describe, expect, it } from "vitest";
import catalogo from "@/data/products.json";
import { SOLD, soldFor } from "@/lib/sales";

describe("vendas reais", () => {
  it("só conta produtos que existem no catálogo, com unidades inteiras positivas", () => {
    // Produto que saiu de venda (OUT_OF_STOCK) continua no catálogo e guarda as vendas antigas.
    const slugs = new Set((catalogo as { slug: string }[]).map((p) => p.slug));
    for (const [slug, n] of Object.entries(SOLD)) {
      expect(slugs.has(slug)).toBe(true);
      expect(Number.isInteger(n) && n > 0).toBe(true);
    }
  });
  it("produto sem venda registrada mostra 0, nunca um número estimado", () => {
    expect(soldFor("produto-que-nao-existe")).toBe(0);
    expect(soldFor("progressiva-fio-de-luz")).toBe(11);
    expect(Object.values(SOLD).reduce((s, n) => s + n, 0)).toBe(541);
  });
  it("de 23/09 a 03/12/2026 valem as vendas provadas na Appmax e nas etiquetas, conferidas em 23/12", () => {
    const provado: Record<string, number> = {
      "progressiva-fio-de-luz": 11,
      "shampoo-fio-de-luz-anti-residuo": 8,
      "botox-vonix": 9,
      "combo-fio-de-luz-shampoo-anti-residuo": 1,
      "perfume-capilar-vonix-rubi": 1,
      "reparador-de-pontas": 2,
      "kit-banana-e-mel": 2,
    };
    for (const [slug, n] of Object.entries(provado)) expect(soldFor(slug), slug).toBe(n);
  });
  it("o total que o dono informa por produto vale como está, sem somar com o Bling", () => {
    const informado: Record<string, number> = {
      "mascara-efeito-teia-coco-nutri": 25,
      "kit-cronograma-capilar": 32,
      "kit-whey-protein": 25,
      "mascara-efeito-teia-anabolizante": 22,
      "mascara-whey-protein": 14,
      "shampoo-hidratante-desmaia-cabelo": 21,
      "shampoo-diamond-anti-residuo": 14,
      "shampoo-hidratante-dep-toc": 29,
    };
    for (const [slug, n] of Object.entries(informado)) expect(soldFor(slug)).toBe(n);
  });
});
