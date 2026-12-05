import { afterEach, describe, expect, it, vi } from "vitest";
import { conferirCartao, motivoDaTrava, type Tentativa } from "@/lib/trava-cartao.server";

const agora = Date.parse("2026-12-05T18:00:00Z");
const feitas = (n: number, p: Partial<Tentativa> = {}, min = 5): Tentativa[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i),
    quando: agora - min * 60_000,
    pessoa: [`p${i}`],
    endereco: "",
    ...p,
  }));
const nova = { pessoa: ["outra"], endereco: "" };

describe("trava de teste de cartão", () => {
  it("deixa a compra normal passar", () => {
    expect(motivoDaTrava(feitas(3), nova, 75.9, agora)).toBe("");
    expect(motivoDaTrava(feitas(6), nova, 214.9, agora)).toBe("");
  });
  it("em ataque, só o pedido pequeno vai para o Pix", () => {
    expect(motivoDaTrava(feitas(4), nova, 75.9, agora)).toBe("ataque");
    expect(motivoDaTrava(feitas(4), nova, 100.01, agora)).toBe("");
  });
  it("para a mesma pessoa, o mesmo endereço e a enxurrada", () => {
    expect(
      motivoDaTrava(feitas(3, { pessoa: ["eu"] }), { pessoa: ["eu"], endereco: "" }, 500, agora),
    ).toBe("pessoa");
    expect(
      motivoDaTrava(feitas(5, { endereco: "x" }), { pessoa: ["z"], endereco: "x" }, 500, agora),
    ).toBe("endereco");
    expect(motivoDaTrava(feitas(15), nova, 500, agora)).toBe("pausa");
  });
  it("esquece o que passou de uma hora", () => {
    expect(motivoDaTrava(feitas(20, {}, 61), nova, 75.9, agora)).toBe("");
  });
});

describe("trava com o banco", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const ligar = () => {
    vi.stubEnv("SUPABASE_URL", "https://banco.exemplo");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
  };
  const pessoa = (n: number) => ({
    cpf: `0000000000${n}`,
    email: `p${n}@exemplo.test`,
    whatsapp: `3190000000${n}`,
    borda: "203.0.113.7",
    total: 75.9,
  });
  const falso = () => {
    let dados: { tentativas: Tentativa[] } = { tentativas: [] };
    const gravados: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: string, init: RequestInit = {}) => {
        if (init.method === "POST") {
          gravados.push(String(init.body));
          dados = JSON.parse(String(init.body)).dados;
          return new Response("");
        }
        return new Response(JSON.stringify([{ dados }]));
      }),
    );
    return { gravados, total: () => dados.tentativas.length };
  };

  it("conta, trava no quinto pedido pequeno e nunca guarda o dado original", async () => {
    ligar();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const b = falso();
    for (let n = 1; n <= 4; n++) expect((await conferirCartao(pessoa(n))).travado).toBe(false);
    expect((await conferirCartao(pessoa(5))).travado).toBe(true);
    expect(b.total()).toBe(4);
    expect(b.gravados.join()).not.toMatch(/exemplo\.test|3190000000|203\.0\.113/);
  });
  it("pagamento aprovado sai da conta", async () => {
    ligar();
    const b = falso();
    await (await conferirCartao(pessoa(1))).liberar();
    expect(b.total()).toBe(0);
  });
  it("banco fora do ar ou trava desligada não impedem a venda", async () => {
    ligar();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 500 })),
    );
    expect((await conferirCartao(pessoa(1))).travado).toBe(false);
    vi.stubEnv("CARD_LOCK", "off");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await conferirCartao(pessoa(1))).travado).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});
