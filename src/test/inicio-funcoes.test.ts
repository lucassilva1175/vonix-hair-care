import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Em 03/12 o login do Supabase, ligado sozinho pela Lovable, derrubou todas as funções do site publicado. */
describe("início do site", () => {
  it("não pendura o login do Supabase nas funções do servidor", () => {
    expect(readFileSync("src/start.ts", "utf8")).not.toMatch(/integrations\/supabase|functionMiddleware/);
  });
});
