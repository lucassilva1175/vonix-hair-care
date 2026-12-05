import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("voltar do checkout", () => {
  it("o topo tem a setinha que leva de volta aos produtos", () => {
    const src = readFileSync("src/routes/checkout.tsx", "utf8");
    const topo = src.slice(src.indexOf("<header"), src.indexOf("</header>", src.indexOf("<header")));
    expect(topo).toMatch(/to="\/loja" aria-label="Voltar para os produtos"/);
    expect(topo).toContain("<ArrowLeft");
  });
});
