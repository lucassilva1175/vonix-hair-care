import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ler = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("celular: tocar num campo não dá zoom", () => {
  it("todo campo tem 16px abaixo de 768px", () => {
    expect(ler("styles.css")).toMatch(/@media \(max-width: 767px\)\s*\{\s*input:not\([^)]*\),\s*select,\s*textarea\s*\{\s*font-size: 16px !important;/);
  });
  it("o zoom da pessoa continua liberado", () => {
    expect(ler("routes/__root.tsx")).not.toMatch(/maximum-scale|user-scalable/);
  });
});
