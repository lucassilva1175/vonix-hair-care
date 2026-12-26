import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  melhorEnvio: vi.fn(),
  calculateShipping: vi.fn(),
  reservar: vi.fn(),
  concluir: vi.fn(),
  itens: vi.fn(async () => true),
  avisar: vi.fn(),
  primeiro: vi.fn(async () => true),
}));
vi.mock("@/lib/env.server", () => ({ env: (_: string, padrao = "") => padrao, requireEnv: () => "teste" }));
vi.mock("@/lib/melhorenvio.server", async (original) => ({
  ...(await original<object>()),
  melhorEnvio: m.melhorEnvio,
  calculateShipping: m.calculateShipping,
}));
vi.mock("@/lib/bling-envio.server", () => ({ reservarEtiqueta: m.reservar, concluirEtiqueta: m.concluir, primeiroAlerta: m.primeiro }));
vi.mock("@/lib/entrega-conferida.server", () => ({ motivoParaNaoComprar: async () => "", itensConferem: m.itens }));
vi.mock("@/lib/label-alert.server", () => ({ notifyLabelProblem: m.avisar }));
import { createLabelForPaidOrder } from "@/lib/shipping-label.server";

const pedido = (nome = "3x Shampoo Anti-Resíduo (1L)") => ({
  id: 900000003, total: 225, freight_value: 15, freight_type: "PAC", company_cnpj: "11222333000181", company_name: "Loja Teste",
  customer: { fullname: "Cliente Teste", email: "cliente@exemplo.com", telephone: "31999990000", document_number: "52998224725", postcode: "30130010", address_street: "R. das Flores", address_street_number: "10", address_street_complement: "", address_street_district: "Centro", address_city: "Belo Horizonte", address_state: "MG" },
  bundles: [{ products: [{ sku: "x", name: nome, price: "210.00", quantity: 1 }] }],
});
type Falha = { gerar?: boolean; achados?: { id: string; status?: string; tags?: unknown }[] };
const melhorEnvio = ({ gerar = true, achados = [] }: Falha = {}) =>
  m.melhorEnvio.mockImplementation(async (metodo: string, caminho: string) => {
    if (caminho === "/api/v2/me/cart" && metodo === "POST") return { id: "b1", protocol: "ORD-1" };
    if (caminho.endsWith("/generate") && !gerar) throw new Error("Melhor Envio POST /generate 500: fora do ar");
    if (caminho.includes("search")) return achados;
    return {};
  });

describe("etiqueta do pedido pago", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.reservar.mockResolvedValue({ livre: true });
    m.itens.mockResolvedValue(true);
    m.calculateShipping.mockResolvedValue([{ id: 1, name: "PAC", company: "Correios", price: 15, days: 5 }]);
    melhorEnvio();
  });
  afterEach(() => vi.restoreAllMocks());
  const corpoDoCarrinho = () => m.melhorEnvio.mock.calls.find((c) => c[0] === "POST" && c[1] === "/api/v2/me/cart")?.[2] as { from: { phone: string } };

  it("sai com o telefone da loja e com o peso dos 3 frascos", async () => {
    expect(await createLabelForPaidOrder(pedido())).toMatchObject({ status: "liberada", shipmentId: "b1" });
    expect(corpoDoCarrinho().from.phone).toBe("31971185662");
    const [, produtos] = m.calculateShipping.mock.calls[0] as [string, { quantity: number; weightKg: number }[]];
    expect(produtos[0]!.quantity * produtos[0]!.weightKg).toBeCloseTo(3.75);
  });

  it("aviso repetido não compra outra", async () => {
    m.reservar.mockResolvedValue({ livre: false, resultado: "liberada" });
    expect(await createLabelForPaidOrder(pedido())).toEqual({ status: "repetida" });
    expect(m.melhorEnvio).not.toHaveBeenCalled();
  });

  it("outro aviso no meio da etiqueta: não compra e pede para repetir", async () => {
    m.reservar.mockResolvedValue({ livre: false, resultado: "" });
    expect(await createLabelForPaidOrder(pedido())).toEqual({ status: "em-andamento" });
    expect(m.melhorEnvio).not.toHaveBeenCalled();
  });

  it("sem banco para conferir a vez: não compra, não grava por cima e avisa uma vez só", async () => {
    m.reservar.mockRejectedValue(new Error("Vez não conferida: banco fora do ar"));
    expect(await createLabelForPaidOrder(pedido())).toEqual({ status: "em-andamento" });
    m.primeiro.mockResolvedValueOnce(false);
    await createLabelForPaidOrder(pedido());
    expect(m.melhorEnvio).not.toHaveBeenCalled();
    expect(m.concluir).not.toHaveBeenCalled();
    expect(m.avisar).toHaveBeenCalledOnce();
  });

  it("tentou de novo e falhou igual: não manda outro e-mail", async () => {
    m.calculateShipping.mockRejectedValue(new Error("fora do ar"));
    await expect(createLabelForPaidOrder(pedido())).rejects.toThrow("fora do ar");
    m.reservar.mockResolvedValue({ livre: true, retomada: true });
    await expect(createLabelForPaidOrder(pedido())).rejects.toThrow("fora do ar");
    expect(m.concluir).toHaveBeenCalledTimes(2);
    expect(m.avisar).toHaveBeenCalledOnce();
  });

  it("itens diferentes dos do checkout: não compra", async () => {
    m.itens.mockResolvedValue(false);
    await expect(createLabelForPaidOrder(pedido("9x Shampoo Anti-Resíduo (1L)"))).rejects.toThrow("Itens do aviso");
    expect(corpoDoCarrinho()).toBeUndefined();
  });

  it("paga e não gerou: diz que está paga, para ninguém pagar outra", async () => {
    melhorEnvio({ gerar: false });
    expect(await createLabelForPaidOrder(pedido())).toMatchObject({ status: "paga-falta-gerar" });
    expect(m.avisar.mock.calls[0]?.[0]).toMatchObject({ title: expect.stringContaining("já está paga") });
  });

  it("envio parado no carrinho vira aviso, não etiqueta pronta", async () => {
    melhorEnvio({ achados: [{ id: "a1", status: "pending", tags: [{ tag: "appmax-900000003" }] }] });
    expect(await createLabelForPaidOrder(pedido())).toMatchObject({ status: "no-carrinho", shipmentId: "a1" });
    expect(m.avisar).toHaveBeenCalledOnce();
    expect(corpoDoCarrinho()).toBeUndefined();
  });
});
