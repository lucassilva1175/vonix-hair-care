import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardarEntrega, motivoParaNaoComprar, registrarEtiqueta } from "@/lib/entrega-conferida.server";

const entrega = { cpf: "123.456.789-09", cep: "33933-644", rua: "R. Francisca Antônia Gonçalves", numero: "83" };

describe("conferência do endereço antes da etiqueta", () => {
  const linhas = new Map<string, unknown>();
  let gravado = "";

  beforeEach(() => {
    linhas.clear();
    gravado = "";
    vi.stubEnv("SUPABASE_URL", "https://banco.teste");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (init.method === "POST") {
        gravado = String(init.body);
        const l = JSON.parse(gravado) as { nome: string };
        linhas.set(l.nome, l);
        return new Response("");
      }
      if (init.method === "DELETE") return new Response("");
      const nome = /nome=eq\.([^&]+)/.exec(url)?.[1] ?? "";
      return new Response(JSON.stringify(linhas.has(nome) ? [linhas.get(nome)] : []));
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("libera o mesmo endereço, mesmo escrito um pouco diferente", async () => {
    await guardarEntrega(10, entrega);
    expect(
      await motivoParaNaoComprar(10, { cpf: "12345678909", cep: "33933644", rua: "r francisca antonia goncalves", numero: " 83 " }),
    ).toBe("");
  });

  it("barra endereço ou CPF trocado", async () => {
    await guardarEntrega(10, entrega);
    for (const troca of [{ cep: "01001000" }, { rua: "Rua do Golpe" }, { numero: "999" }, { cpf: "98765432100" }])
      expect(await motivoParaNaoComprar(10, { ...entrega, ...troca })).toContain("diferente");
  });

  it("diz qual campo não bateu, sem guardar o valor", async () => {
    await guardarEntrega(10, entrega);
    expect(await motivoParaNaoComprar(10, { ...entrega, rua: "Rua do Golpe" })).toContain("Campo(s) diferente(s): rua");
    expect(await motivoParaNaoComprar(10, { ...entrega, cep: "01001000", numero: "9" })).toContain("cep, numero");
  });

  it("anota o resultado da etiqueta sem dado do cliente", async () => {
    await registrarEtiqueta(10, "falhou", "Sem cotação de frete", "order_paid");
    expect(gravado).toContain("etiqueta-10");
    expect(gravado).toContain("Sem cotação");
    expect(gravado).not.toMatch(/12345678909|33933644|francisca/i);
  });

  it("barra pedido sem registro e banco fora do ar", async () => {
    expect(await motivoParaNaoComprar(11, entrega)).toContain("sem registro");
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
    expect(await motivoParaNaoComprar(11, entrega)).toContain("fora do ar");
    await expect(guardarEntrega(11, entrega)).resolves.toBeUndefined();
  });

  it("não guarda CPF nem endereço", async () => {
    await guardarEntrega(10, entrega);
    expect(gravado).not.toMatch(/12345678909|33933644|francisca/i);
  });
});
