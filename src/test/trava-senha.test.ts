import { describe, expect, it } from "vitest";
import { conexaoDe, senhaConfere } from "@/lib/trava-senha.server";

const tenta = (certa: boolean, ip: string, agora = 1_000_000) => senhaConfere(() => certa, { ip, agora, espera: 0 });

describe("freio das tentativas de senha do painel", () => {
  it("depois de 8 erros a conexão para por 10 minutos, até com a senha certa", async () => {
    for (let i = 0; i < 8; i++) expect(await tenta(false, "10.0.0.1")).toEqual({ ok: false, motivo: "Senha incorreta." });
    expect(await tenta(true, "10.0.0.1")).toMatchObject({ ok: false, motivo: expect.stringContaining("Espere") });
    // Outra conexão (o dono) entra normalmente.
    expect(await tenta(true, "10.0.0.2")).toEqual({ ok: true });
    expect(await tenta(true, "10.0.0.1", 1_000_000 + 10 * 60_000)).toEqual({ ok: true });
  });
  it("acertar a senha zera a conta", async () => {
    for (let i = 0; i < 7; i++) await tenta(false, "10.0.0.3");
    expect(await tenta(true, "10.0.0.3")).toEqual({ ok: true });
    for (let i = 0; i < 7; i++) await tenta(false, "10.0.0.3");
    expect(await tenta(true, "10.0.0.3")).toEqual({ ok: true });
  });
  it("em IPv6 vale a casa, não o aparelho", () => {
    expect(conexaoDe("2804:14D:1:2:aaaa::1")).toBe(conexaoDe("2804:14d:1:2:bbbb::9"));
    expect(conexaoDe("187.1.2.3")).toBe("187.1.2.3");
  });
});
