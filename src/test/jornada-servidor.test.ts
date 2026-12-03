import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { receberPasso } from "@/routes/api.public.jornada";
import { receberAviso } from "@/routes/api.public.youshop-webhook";
import { lerJornada, lerVisitante } from "@/lib/jornada.server";

const SEGREDO = "segredo-de-teste-0123456789abcdef";
type Chamada = { url: string; metodo: string; corpo: string };
let chamadas: Chamada[] = [];
let respostas: (url: string) => unknown = () => [];

beforeEach(() => {
  chamadas = [];
  respostas = () => [];
  vi.stubEnv("SUPABASE_URL", "https://banco.exemplo.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
  vi.stubEnv("YOUSHOP_WEBHOOK_SECRET", SEGREDO);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    chamadas.push({ url, metodo: init.method ?? "GET", corpo: String(init.body ?? "") });
    return new Response(JSON.stringify(respostas(url)), { status: 200 });
  }));
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const req = (caminho: string, corpo: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://vonixhair.com${caminho}`, { method: "POST", headers, body: JSON.stringify(corpo) });
const passo = { visitante: "abcdefgh12345678", tipo: "pagina", caminho: "/loja" };

describe("receptor dos passos", () => {
  it("grava um passo válido", async () => {
    expect((await receberPasso(req("/api/public/jornada", passo))).status).toBe(204);
    expect(chamadas.at(-1)).toMatchObject({ metodo: "POST" });
    expect(chamadas.at(-1)!.url).toContain("/rest/v1/jornada_passos");
  });
  it("recusa campo extra, caminho com consulta e outro site", async () => {
    expect((await receberPasso(req("/api/public/jornada", { ...passo, email: "a@b.com" }))).status).toBe(400);
    expect((await receberPasso(req("/api/public/jornada", { ...passo, caminho: "/loja?cpf=1" }))).status).toBe(400);
    expect((await receberPasso(req("/api/public/jornada", passo, { origin: "https://outro.test" }))).status).toBe(403);
    expect(chamadas).toHaveLength(0);
  });
});

describe("receptor do aviso de venda", () => {
  const aviso = {
    products: [{ name: "Produto de teste", quantity: 1 }],
    order: { code: "TESTE0001", status: "paid", amount: "60.00", paymentMethod: "pix" },
    customer: { name: "Pessoa Inventada", email: "pessoa@exemplo.com", document: "00000000000" },
  };
  it("exige a senha e fica desligado sem ela", async () => {
    expect((await receberAviso(req("/api/public/youshop-webhook?k=errada", aviso))).status).toBe(401);
    vi.stubEnv("YOUSHOP_WEBHOOK_SECRET", "");
    expect((await receberAviso(req("/api/public/youshop-webhook?k=", aviso))).status).toBe(503);
    expect(chamadas).toHaveLength(0);
  });
  it("grava pedido e passo sem nenhum dado pessoal, nem no log", async () => {
    expect((await receberAviso(req(`/api/public/youshop-webhook?k=${SEGREDO}`, aviso))).status).toBe(200);
    const tudo = JSON.stringify(chamadas) + JSON.stringify(vi.mocked(console.log).mock.calls);
    expect(tudo).toContain("TESTE0001");
    expect(tudo).not.toMatch(/Pessoa|pessoa@|00000000000/);
    expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(2);
  });
});

describe("leitura para a tela", () => {
  it("acha os passos pelo código colado da YouShop, sem devolver o código inteiro", async () => {
    respostas = () => [{ visitante: "abcdefgh12345678", tipo: "saiu_para_pagamento", criado_em: "2026-12-03T10:00:00Z" }];
    const v = await lerVisitante("abcdefgh12345678");
    expect(chamadas[0]!.url).toContain("visitante=eq.abcdefgh12345678");
    expect(v).toMatchObject({ visitante: "abcdef", passos: [{ tipo: "saiu_para_pagamento" }] });
    expect(JSON.stringify(v)).not.toContain("abcdefgh12345678");
    respostas = () => [];
    expect(await lerVisitante("zzzzzzzz99999999")).toBeNull();
  });

  it("liga os passos ao pedido, diz se é a 1ª compra e não devolve hash nem código inteiro", async () => {
    const agora = new Date().toISOString();
    respostas = (url) => {
      if (url.includes("jornada_pedidos?atualizado_em=gte"))
        return [{ pedido: "P2", visitante: "abcdefgh12345678", comprador: "h1", situacao: "pago", valor: 60, forma: "pix", itens: [], utm: {}, criado_em: agora, atualizado_em: agora }];
      if (url.includes("situacao=eq.pago")) return [{ pedido: "P1", comprador: "h1", criado_em: "2026-01-01T00:00:00Z" }];
      if (url.includes("jornada_passos?select"))
        return [
          { visitante: "abcdefgh12345678", pedido: null, tipo: "view_item", criado_em: agora },
          { visitante: "zzzzzzzz99999999", pedido: null, tipo: "pagina", criado_em: agora },
        ];
      return [];
    };
    const r = await lerJornada(7);
    expect(r.pedidos[0]).toMatchObject({ pedido: "P2", ligado: true, primeiraCompra: false });
    expect(r.visitas.map((v) => v.visitante)).toEqual(["zzzzzz"]);
    expect(JSON.stringify(r)).not.toMatch(/"comprador"|zzzzzzzz99999999/);
  });
});
