import { describe, expect, it } from "vitest";
import { PIX_MINUTES, pixExpiration } from "@/lib/appmax.server";

describe("prazo do Pix", () => {
  it("vence em 15 minutos, no horário de Brasília", () => {
    expect(PIX_MINUTES).toBe(15);
    // 02:50:07 UTC = 23:50:07 do dia 3 em Brasília; mais 15 minutos vira o dia.
    expect(pixExpiration(Date.UTC(2026, 11, 4, 2, 50, 7))).toBe("2026-12-04 00:05:07");
  });
});
