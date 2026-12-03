import { describe, expect, it } from "vitest";
import { cabecalhosDoBanco } from "@/lib/supabase-cabecalhos";

describe("cabeçalhos do banco", () => {
  it("chave nova (sb_secret_) vai só em apikey", () => {
    const h = cabecalhosDoBanco("sb_secret_de-teste");
    expect(h["apikey"]).toBe("sb_secret_de-teste");
    expect(h["authorization"]).toBeUndefined();
  });
  it("chave antiga (JWT) continua também como Bearer", () => {
    expect(cabecalhosDoBanco("eyJ-de-teste")["authorization"]).toBe("Bearer eyJ-de-teste");
  });
});
