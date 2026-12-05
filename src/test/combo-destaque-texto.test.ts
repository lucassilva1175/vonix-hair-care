import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("quadro do combo com o anti-resíduo", () => {
  const src = readFileSync("src/routes/produto.$slug.tsx", "utf8");
  it("na página do Botox fala em botox, não em progressiva", () => {
    expect(src).toContain('{slug === "botox-vonix" ? "do botox" : "da progressiva"}');
    expect(src).not.toContain("É o primeiro passo antes da progressiva.");
  });
});
