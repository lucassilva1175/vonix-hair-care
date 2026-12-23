import { describe, expect, it } from "vitest";
import raw from "@/data/vendas.json";

describe("vendas.json, que vai para o navegador", () => {
  it("guarda só os números; a origem fica em docs/VENDAS-FONTE.md", () => {
    expect(Object.keys(raw)).toEqual(["unidades"]);
    expect(Object.values(raw.unidades).every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
  });
});
