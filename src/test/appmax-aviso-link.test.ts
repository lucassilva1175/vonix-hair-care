import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** O aviso da Appmax chega aqui; a situação de verdade é relida na API dela (getOrder). */
const m = vi.hoisted(() => ({
  status: "pago",
  notifyAffiliateSale: vi.fn(),
  registrarEtiqueta: vi.fn(),
  createLabelForPaidOrder: vi.fn(async () => ({ status: "ok" })),
  sendMetaEvent: vi.fn(async () => "ok"),
  salvarPedidoSemTravar: vi.fn(),
  mudarSituacao: vi.fn(),
  sendPaidOrderFromWebhook: vi.fn(async () => "enviado"),
  guardarVendaDoLink: vi.fn(async () => true),
}));
vi.mock("@/lib/appmax.server", () => ({
  getOrder: async () => ({ data: { order: { status: m.status } } }),
  isPaid: (o: { data: { order: { status: string } } }) => o.data.order.status === "pago",
}));
vi.mock("@/lib/affiliate-notify.server", () => ({ notifyAffiliateSale: m.notifyAffiliateSale }));
vi.mock("@/lib/entrega-conferida.server", () => ({ registrarEtiqueta: m.registrarEtiqueta }));
vi.mock("@/lib/shipping-label.server", () => ({ createLabelForPaidOrder: m.createLabelForPaidOrder }));
vi.mock("@/lib/meta-capi.server", () => ({ sendMetaEvent: m.sendMetaEvent }));
vi.mock("@/lib/jornada.server", () => ({ salvarPedidoSemTravar: m.salvarPedidoSemTravar }));
vi.mock("@/lib/recuperar.server", () => ({ mudarSituacao: m.mudarSituacao }));
vi.mock("@/lib/bling.server", () => ({ sendPaidOrderFromWebhook: m.sendPaidOrderFromWebhook }));
vi.mock("@/lib/vendas-fora.server", () => ({ guardarVendaDoLink: m.guardarVendaDoLink }));

import { Route } from "@/routes/api.public.appmax-webhook";

type Servidor = { server: { handlers: { POST: (a: { request: Request }) => Promise<Response> } } };
const avisar = (data: Record<string, unknown>, event = "OrderPaid") =>
  (Route.options as unknown as Servidor).server.handlers.POST({
    request: new Request("https://loja.test/api/public/appmax-webhook", { method: "POST", body: JSON.stringify({ event, data }) }),
  });
const DO_CHECKOUT = [m.notifyAffiliateSale, m.mudarSituacao, m.salvarPedidoSemTravar, m.sendMetaEvent, m.sendPaidOrderFromWebhook, m.createLabelForPaidOrder, m.registrarEtiqueta];

describe("aviso da Appmax: link de pagamento e checkout do site", () => {
  beforeEach(() => {
    m.status = "pago";
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("venda paga pelo link só entra na contagem: sem Meta, sem nota, sem etiqueta e fora dos pedidos do site", async () => {
    const data = { id: 140000001, payment_link_id: 5, total: 109.8, products: [{ name: "Perfume", quantity: 2 }] };
    expect((await avisar(data)).status).toBe(200);
    expect(m.guardarVendaDoLink).toHaveBeenCalledWith(140000001, data, false);
    for (const f of DO_CHECKOUT) expect(f).not.toHaveBeenCalled();
  });

  it("link ainda não pago não conta; link cancelado sai da conta", async () => {
    m.status = "pendente";
    await avisar({ id: 140000001, payment_link_id: 5, total: 109.8 }, "OrderAuthorized");
    expect(m.guardarVendaDoLink).not.toHaveBeenCalled();
    m.status = "cancelado";
    await avisar({ id: 140000001, payment_link_id: 5, total: 109.8 }, "OrderRefund");
    expect(m.guardarVendaDoLink).toHaveBeenCalledWith(140000001, expect.anything(), true);
    for (const f of DO_CHECKOUT) expect(f).not.toHaveBeenCalled();
  });

  it("pedido do checkout segue como antes e leva os itens do aviso", async () => {
    const data = {
      id: 137009954,
      payment_link_id: null,
      total: 225.9,
      bundles: [{ products: [{ sku: "progressiva-fio-de-luz-kit2", name: "2x Progressiva Fio de Luz (1L)", quantity: 1, price: 225.9 }] }],
    };
    await avisar(data);
    expect(m.guardarVendaDoLink).not.toHaveBeenCalled();
    expect(m.salvarPedidoSemTravar).toHaveBeenCalledWith({
      pedido: "137009954",
      situacao: "pago",
      valor: 225.9,
      itensDoAviso: [{ nome: "Progressiva Fio de Luz (1L)", quantidade: 2 }],
    });
    expect(m.notifyAffiliateSale).toHaveBeenCalledWith({ orderId: 137009954, status: "pago" });
    expect(m.mudarSituacao).toHaveBeenCalledWith("137009954", "pago");
    expect(m.sendMetaEvent).toHaveBeenCalledOnce();
    expect(m.sendPaidOrderFromWebhook).toHaveBeenCalledWith(data);
    expect(m.createLabelForPaidOrder).toHaveBeenCalledWith(data);
  });

  it("pedido do checkout cancelado continua avisando a afiliada e o painel, sem nota nem etiqueta", async () => {
    m.status = "estornado";
    await avisar({ id: 137009954, total: 225.9 }, "OrderRefund");
    expect(m.notifyAffiliateSale).toHaveBeenCalledWith({ orderId: 137009954, status: "cancelado" });
    expect(m.salvarPedidoSemTravar).toHaveBeenCalledWith({ pedido: "137009954", situacao: "cancelado", valor: 225.9, itensDoAviso: [] });
    expect(m.sendPaidOrderFromWebhook).not.toHaveBeenCalled();
    expect(m.createLabelForPaidOrder).not.toHaveBeenCalled();
  });
});
