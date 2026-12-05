import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  foneLimpo,
  juntarPessoas,
  linkWhatsApp,
  motivoSeguro,
  pedidosDoCaminho,
  linkConversa,
  type Contato,
} from "@/lib/recuperar";
import { consentimento } from "@/lib/jornada";
import { receberContato } from "@/routes/api.public.checkout-contato";

const agora = Date.parse("2026-12-05T18:00:00Z");
const ha = (min: number) => new Date(agora - min * 60_000).toISOString();
const linha = (p: Partial<Contato> & { min: number }): Contato => ({
  chave: String(p.min),
  pedido: String(p.min),
  nome: "Maria Exemplo",
  whatsapp: "31900000001",
  produto: "Botox",
  valor: 100,
  situacao: "pix_gerado",
  motivo: "",
  criado_em: ha(p.min),
  atualizado_em: ha(p.min),
  ...p,
});

describe("recuperar vendas", () => {
  it("junta tentativas da mesma pessoa e usa a mais recente", () => {
    const [p, ...resto] = juntarPessoas(
      [
        linha({ min: 90 }),
        linha({ min: 40, situacao: "cartao_recusado", whatsapp: "+55 (31) 90000-0001" }),
      ],
      agora,
    );
    expect(resto).toEqual([]);
    expect([p!.caso, p!.tentativas]).toEqual(["Cartão recusado", 2]);
  });
  it("some quem pagou depois, e volta se tentar de novo sem pagar", () => {
    const pago = linha({ min: 30, situacao: "pago" });
    expect(juntarPessoas([linha({ min: 90 }), pago], agora)).toEqual([]);
    expect(juntarPessoas([pago, linha({ min: 20 })], agora)).toHaveLength(1);
  });
  it("separa Pix pendente de expirado e espera quem ainda está digitando", () => {
    expect(juntarPessoas([linha({ min: 5 })], agora)[0]!.caso).toBe("Pix pendente");
    expect(juntarPessoas([linha({ min: 20 })], agora)[0]!.caso).toBe("Pix expirado");
    expect(juntarPessoas([linha({ min: 5, pedido: null, situacao: "checkout" })], agora)).toEqual(
      [],
    );
    expect(
      juntarPessoas([linha({ min: 20, pedido: null, situacao: "checkout" })], agora)[0]!.tentativas,
    ).toBe(0);
  });
  it("monta a mensagem sem brinde nem desconto", () => {
    const texto = decodeURIComponent(
      linkWhatsApp({ nome: "Maria Exemplo", produto: "Botox", whatsapp: "31900000001" }),
    );
    expect(texto).toContain("https://wa.me/5531900000001?text=Oi, Maria!");
    expect(texto).not.toMatch(/brinde|desconto|cupom/i);
  });
  it("o motivo não leva e-mail nem documento", () => {
    expect(
      motivoSeguro('Appmax POST /x 422: {"message":"CPF 123.456.789-09 de a@b.com recusado"}'),
    ).toBe("CPF [número] de [e-mail] recusado");
    expect(motivoSeguro("falha de rede 12345678900")).toBe("");
    expect(foneLimpo("123")).toBe("");
  });
});

describe("contato do checkout", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const pedir = (corpo: unknown, origem = "https://vonixhair.com") =>
    receberContato(
      new Request("https://vonixhair.com/api/public/checkout-contato", {
        method: "POST",
        headers: { origin: origem, host: "vonixhair.com" },
        body: JSON.stringify(corpo),
      }),
    );
  const bom = { nome: "Maria Exemplo", whatsapp: "(31) 90000-0001", produto: "Botox", valor: 100 };

  it("recusa outro site e campos a mais, sem tocar no banco", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await pedir(bom, "https://outro.test")).status).toBe(403);
    expect((await pedir({ ...bom, cpf: "1" })).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it("guarda só os campos combinados", async () => {
    const gravados: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: string, init?: RequestInit) => {
        if (init?.method === "POST") gravados.push(JSON.parse(String(init.body)));
        return new Response(init?.method ? "" : "[]", { status: 200 });
      }),
    );
    expect((await pedir(bom)).status).toBe(204);
    expect(Object.keys(gravados[0]!).sort()).toEqual([
      "atualizado_em",
      "chave",
      "criado_em",
      "forma",
      "frete",
      "motivo",
      "nome",
      "pedido",
      "produto",
      "situacao",
      "valor",
      "visitante",
      "whatsapp",
    ]);
  });
});

describe("pedido no caminho do visitante", () => {
  const codigo = "abcdefgh12345678";
  it("liga pelo começo do código e troca o abandono pelo pedido", () => {
    const lista = pedidosDoCaminho(
      [
        linha({ min: 40, pedido: null, situacao: "checkout", visitante: codigo }),
        linha({ min: 30, situacao: "pago", forma: "card", frete: 20, visitante: codigo }),
      ],
      agora,
    );
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      visita: "abcdef",
      resultado: "Pago",
      forma: "Cartão",
      frete: 20,
    });
    expect(JSON.stringify(lista)).not.toContain(codigo);
    expect(decodeURIComponent(linkConversa(lista[0]!))).not.toContain("não foi finalizado");
  });
  it("mantém o pedido sem visita e o abandono sozinho", () => {
    const lista = pedidosDoCaminho([linha({ min: 20, pedido: null, situacao: "checkout" })], agora);
    expect(lista[0]).toMatchObject({ visita: "", resultado: "Não gerou pedido" });
  });
});

describe("aviso novo", () => {
  it("pergunta de novo a quem aceitou o antigo e respeita quem recusou", () => {
    localStorage.clear();
    localStorage.setItem("vonix-jornada-consentimento", "sim");
    expect(consentimento()).toBeNull();
    localStorage.setItem("vonix-jornada-consentimento", "nao");
    expect(consentimento()).toBe("nao");
    localStorage.clear();
  });
});

describe("entrega para a tela", () => {
  it("o painel devolve o que leu para Recuperar vendas", () => {
    const fonte = readFileSync("src/lib/jornada.functions.ts", "utf8");
    expect(fonte.slice(fonte.indexOf("painel: {"))).toMatch(/^\s+recuperar,$/m);
  });
});
