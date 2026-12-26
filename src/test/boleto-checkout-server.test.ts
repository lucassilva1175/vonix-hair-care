import { beforeEach, describe, expect, it, vi } from "vitest";
import { getProduct } from "@/lib/store";

const mocks = vi.hoisted(() => ({
  disabled: false,
  customer: vi.fn(), order: vi.fn(), boleto: vi.fn(), pix: vi.fn(), card: vi.fn(), status: vi.fn(), notify: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({
  handler: (fn: unknown) => fn,
  inputValidator: (schema: { parse: (data: unknown) => unknown }) => ({ handler: (fn: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => fn({ data: schema.parse(args.data) }) }),
}) }));
vi.mock("@tanstack/react-start/server", () => ({ getRequestHeader: () => "127.0.0.1" }));
vi.mock("@/lib/env.server", () => ({ env: (name: string, fallback = "") => name === "APPMAX_BOLETO_ENABLED" ? (mocks.disabled ? "false" : "true") : name.startsWith("APPMAX_CLIENT_") ? "test-only" : fallback }));
vi.mock("@/lib/appmax.server", () => ({ createCustomer: mocks.customer, createOrder: mocks.order, payWithBoleto: mocks.boleto, payWithPix: mocks.pix, payWithCard: mocks.card, getOrder: mocks.status, isPaid: (o: { data: { order: { status: string } } }) => o?.data?.order?.status === "aprovado" }));
vi.mock("@/lib/melhorenvio.server", () => ({ calculateShipping: async () => [{ id: 1, name: "PAC", company: "Correios", price: 0, days: 5 }], unitWeightKg: () => 1 }));
vi.mock("@/lib/affiliate-notify.server", () => ({ notifyAffiliateSale: mocks.notify }));
vi.mock("@/lib/affiliate-coupon.server", () => ({ resolveAffiliateCoupon: vi.fn(), lastAffiliateLookupError: null }));
import { createPayment } from "@/lib/checkout.functions";

const request = () => ({
  customer: { nome: "Pessoa Teste", email: "teste@example.com", cpf: "52998224725", whatsapp: "31999999999" },
  address: { cep: "30140010", rua: "Rua teste", numero: "10", complemento: "", bairro: "Centro", cidade: "BH", uf: "MG" },
  items: [{ slug: "kit-banana-e-mel", variant: "Kit", qty: 1 }],
  serviceId: 1, method: "boleto" as const, ref: "teste",
});
beforeEach(() => {
  vi.clearAllMocks(); mocks.disabled = false;
  mocks.customer.mockResolvedValue(5); mocks.order.mockResolvedValue(42);
  mocks.boleto.mockResolvedValue({ pdfUrl: "https://api.appmax.com.br/boleto/42.pdf", digitableLine: "23793.38128 60000.000003 00000.000400 1 84340000034900", dueDate: "2026-11-24" });
  mocks.notify.mockResolvedValue(undefined);
});
describe("cartão aceito nunca vira convite para pagar de novo", () => {
  const cartao = () => ({ ...request(), method: "card" as const, token: "tok", holderName: "PESSOA TESTE", installments: 1 });
  const situacao = (status: string) => mocks.status.mockResolvedValue({ data: { order: { status } } });
  it("a consulta falha depois da cobrança: em análise, com o número do pedido", async () => {
    mocks.card.mockResolvedValue({}); mocks.status.mockRejectedValue(new Error("Appmax fora do ar"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(createPayment({ data: cartao() })).resolves.toMatchObject({ ok: true, orderId: 42, paid: false, analise: true });
    log.mockRestore();
  });
  it("pendente fica em análise; recusado e cancelado não; aprovado é pago", async () => {
    mocks.card.mockResolvedValue({});
    situacao("pendente");
    await expect(createPayment({ data: cartao() })).resolves.toMatchObject({ paid: false, analise: true });
    for (const s of ["recusado_por_risco", "cancelado"]) {
      situacao(s);
      await expect(createPayment({ data: cartao() })).resolves.toMatchObject({ paid: false, analise: false });
    }
    situacao("aprovado");
    await expect(createPayment({ data: cartao() })).resolves.toMatchObject({ paid: true, analise: false });
  });
  it("a cobrança caiu ou deu erro da Appmax: em análise. Recusa de verdade: pede outra forma", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    situacao("pendente");
    for (const falha of [Object.assign(new Error("Appmax 504"), { status: 504 }), new TypeError("fetch failed"), new SyntaxError("JSON")]) {
      mocks.card.mockRejectedValueOnce(falha);
      await expect(createPayment({ data: cartao() })).resolves.toMatchObject({ ok: true, orderId: 42, analise: true });
    }
    mocks.card.mockRejectedValueOnce(Object.assign(new Error("Appmax 422"), { status: 422 }));
    await expect(createPayment({ data: cartao() })).resolves.toMatchObject({ ok: false });
    log.mockRestore();
  });
  it("sem o código do cartão não cria cliente nem pedido", async () => {
    const { token: _, ...semToken } = cartao();
    await expect(createPayment({ data: semToken })).resolves.toMatchObject({ ok: false });
    expect(mocks.customer).not.toHaveBeenCalled(); expect(mocks.order).not.toHaveBeenCalled();
  });
});
describe("pagamento de boleto no servidor", () => {
  it("usa preço do catálogo, sem desconto Pix, e mantém a venda pendente", async () => {
    const result = await createPayment({ data: request() });
    const price = getProduct("kit-banana-e-mel")!.variants[0]!.price;
    expect(result).toMatchObject({ ok: true, method: "boleto", orderId: 42, total: price + 15 });
    expect(mocks.order.mock.calls[0]?.[0]).toMatchObject({ products_value: Math.round(price * 100), discount_value: 0, shipping_value: 1500 });
    expect(mocks.boleto).toHaveBeenCalledWith(42, "52998224725");
    expect(mocks.notify).toHaveBeenCalledWith(expect.objectContaining({ status: "pendente" }));
    expect(mocks.notify).not.toHaveBeenCalledWith(expect.objectContaining({ status: "pago" }));
    expect(mocks.pix).not.toHaveBeenCalled(); expect(mocks.card).not.toHaveBeenCalled();
  });
  it("recusa boleto desabilitado antes de criar cliente ou pedido", async () => {
    mocks.disabled = true;
    await expect(createPayment({ data: request() })).resolves.toMatchObject({ ok: false });
    expect(mocks.customer).not.toHaveBeenCalled(); expect(mocks.order).not.toHaveBeenCalled();
  });
  it("não exibe sucesso quando a Appmax rejeita a emissão", async () => {
    mocks.boleto.mockRejectedValue(new Error("test-only failure"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(createPayment({ data: request() })).resolves.toMatchObject({ ok: false });
    expect(mocks.notify).not.toHaveBeenCalledWith(expect.objectContaining({ status: "pago" }));
    log.mockRestore();
  });
});
