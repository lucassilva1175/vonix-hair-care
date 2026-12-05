import { describe, expect, it } from "vitest";
import { ipDaCompradora } from "@/lib/ip-compradora";

describe("IP enviado à Appmax", () => {
  it("usa o IP coletado pelo script da Appmax", () => {
    expect(ipDaCompradora("203.0.113.7", "2001:db8::1").ip).toBe("203.0.113.7");
  });
  it("sem ele, ou com valor inválido, usa o da borda e depois o encaminhado", () => {
    expect(ipDaCompradora(undefined, "2001:db8::1").ip).toBe("2001:db8::1");
    expect(ipDaCompradora("lixo", undefined, "198.51.100.4, 10.0.0.1").ip).toBe("198.51.100.4");
    expect(ipDaCompradora().ip).toBe("0.0.0.0");
  });
  it("o registro diz a origem e a faixa de nuvem sem escrever o endereço", () => {
    const { registro } = ipDaCompradora(undefined, "15.228.1.2");
    expect(registro).toBe("origem=borda appmax=vazio borda=v4:nuvem encaminhado=vazio");
    expect(registro).not.toContain("15.228");
  });
});
