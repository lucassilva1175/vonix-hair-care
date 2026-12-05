import { afterEach, describe, expect, it, vi } from "vitest";
import { VALIDADE_ENTRADA, criarCracha, crachaVale } from "@/lib/painel-entrada.server";

const AGORA = Date.parse("2026-12-05T12:00:00Z");
afterEach(() => vi.unstubAllEnvs());

describe("entrada guardada do painel", () => {
  it("vale por 30 dias, não aceita adulteração e cai quando a senha muda", () => {
    vi.stubEnv("PANEL_PASSWORD", "senha-de-teste");
    const cracha = criarCracha(AGORA);
    expect(cracha).not.toContain("senha-de-teste");
    expect(crachaVale(cracha, AGORA + VALIDADE_ENTRADA - 1000)).toBe(true);
    expect(crachaVale(cracha, AGORA + VALIDADE_ENTRADA)).toBe(false);
    const [prazo, assinatura] = cracha.split(".");
    expect(crachaVale(`${Number(prazo) + 1}.${assinatura}`, AGORA)).toBe(false);
    expect(crachaVale("", AGORA)).toBe(false);
    vi.stubEnv("PANEL_PASSWORD", "outra-senha-de-teste");
    expect(crachaVale(cracha, AGORA)).toBe(false);
  });
});
