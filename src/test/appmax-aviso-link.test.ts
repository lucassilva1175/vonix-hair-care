import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** O aviso da Appmax chega aqui; sem assinatura, a situação de verdade é relida na API dela (getOrder). */
const pedidoLido = vi.hoisted(() => vi.fn());
const m = vi.hoisted(() => ({
  status: "pago",
  notifyAffiliateSale: vi.fn(),
  registrarEtiqueta: vi.fn(),
  itensConferem: vi.fn(async () => true),
  notifyLabelProblem: vi.fn(),
  lerFalha: null as null | { status?: number },
  primeiroAlerta: vi.fn(async () => true),
  createLabelForPaidOrder: vi.fn(async (): Promise<{ status: string }> => ({ status: "ok" })),
  sendMetaEvent: vi.fn(async () => "ok"),
  salvarPedidoSemTravar: vi.fn(async () => true),
  mudarSituacao: vi.fn(),
  sendPaidOrderFromWebhook: vi.fn(async () => "enviado"),
  guardarVendaDoLink: vi.fn(async () => true),
}));
vi.mock("@/lib/appmax.server", () => ({
  getOrder: async (id: number) => {
    pedidoLido(id);
    if (m.lerFalha) throw Object.assign(new Error("Appmax GET"), m.lerFalha);
    return { data: { order: { status: m.status } } };
  },
  isPaid: (o: { data: { order: { status: string } } }) => o.data.order.status === "pago",
}));
vi.mock("@/lib/affiliate-notify.server", () => ({ notifyAffiliateSale: m.notifyAffiliateSale }));
vi.mock("@/lib/entrega-conferida.server", () => ({ registrarEtiqueta: m.registrarEtiqueta, itensConferem: m.itensConferem }));
vi.mock("@/lib/bling-envio.server", async (original) => ({ ...(await original<object>()), primeiroAlerta: m.primeiroAlerta }));
vi.mock("@/lib/label-alert.server", () => ({ notifyLabelProblem: m.notifyLabelProblem }));
vi.mock("@/lib/shipping-label.server", () => ({ createLabelForPaidOrder: m.createLabelForPaidOrder }));
vi.mock("@/lib/meta-capi.server", () => ({ sendMetaEvent: m.sendMetaEvent }));
vi.mock("@/lib/jornada.server", () => ({ salvarPedidoSemTravar: m.salvarPedidoSemTravar }));
vi.mock("@/lib/recuperar.server", () => ({ mudarSituacao: m.mudarSituacao }));
vi.mock("@/lib/bling.server", () => ({ sendPaidOrderFromWebhook: m.sendPaidOrderFromWebhook }));
vi.mock("@/lib/vendas-fora.server", () => ({ guardarVendaDoLink: m.guardarVendaDoLink }));

import { Route } from "@/routes/api.public.appmax-webhook";
import { assinar, assinaturaConfere, SEGREDO_DO_LINK } from "@/lib/appmax-assinatura.server";
import { situacaoDoLink } from "@/lib/appmax-event";

type Servidor = { server: { handlers: { POST: (a: { request: Request }) => Promise<Response> } } };
const postar = (corpo: string, headers: Record<string, string> = {}) =>
  (Route.options as unknown as Servidor).server.handlers.POST({
    request: new Request("https://loja.test/api/public/appmax-webhook", { method: "POST", body: corpo, headers }),
  });
const avisar = (data: Record<string, unknown>, event = "OrderPaid") => postar(JSON.stringify({ event, data }));

/** O secret que o dono gera na Appmax e põe no site. */
const SEGREDO = "9f2c4e6a8b0d1f3e5a7c9e1b3d5f7a9c0e2b4d6f8a1c3e5b7d9f0a2c4e6b8d0f";
const bytes = (t: string) => new TextEncoder().encode(t);
/** Aviso como a loja do link manda: o corpo e, no cabeçalho Signature, o HMAC dele com o secret. */
async function avisarAssinado(data: Record<string, unknown>, event = "OrderPaid", { segredo = SEGREDO, mexer = (c: string) => c } = {}) {
  const corpo = JSON.stringify({ environment: "production", event, data });
  return postar(mexer(corpo), { "Content-Type": "application/json", Signature: await assinar(bytes(corpo), segredo) });
}
const LINK_PAGO = { id: 140000001, payment_link_id: 5, status: "aprovado", total: 109.8, paid_at: "2026-12-23 10:00:00", products: [{ name: "Perfume Capilar", quantity: 1, price: 99.8 }] };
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
    }, 8000);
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
    expect(m.salvarPedidoSemTravar).toHaveBeenCalledWith({ pedido: "137009954", situacao: "cancelado", valor: 225.9, itensDoAviso: [] }, 8000);
    expect(m.sendPaidOrderFromWebhook).not.toHaveBeenCalled();
    expect(m.createLabelForPaidOrder).not.toHaveBeenCalled();
  });
});

describe("pedido pago nunca some: na dúvida, a Appmax manda o aviso de novo", () => {
  const PAGO = { id: 137009954, payment_link_id: null, total: 225.9, bundles: [{ products: [{ sku: "x", name: "2x Progressiva Fio de Luz (1L)", quantity: 1, price: 225.9 }] }] };
  beforeEach(() => {
    m.status = "pago";
    m.lerFalha = null;
    for (const f of ["log", "error"] as const) vi.spyOn(console, f).mockImplementation(() => {});
  });
  afterEach(() => {
    m.lerFalha = null;
    m.salvarPedidoSemTravar.mockResolvedValue(true);
    m.sendPaidOrderFromWebhook.mockResolvedValue("enviado");
    m.itensConferem.mockResolvedValue(true);
    m.createLabelForPaidOrder.mockResolvedValue({ status: "ok" });
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("não conseguiu reler o pedido: 503. Pedido que não existe na loja: ok", async () => {
    m.lerFalha = { status: 500 };
    expect((await avisar(PAGO)).status).toBe(503);
    m.lerFalha = {};
    expect((await avisar(PAGO)).status).toBe(503);
    m.lerFalha = { status: 404 };
    expect((await avisar(PAGO)).status).toBe(200);
    for (const f of DO_CHECKOUT) expect(f).not.toHaveBeenCalled();
  });

  it("aviso de pago com a Appmax ainda respondendo pendente: 503. Pix gerado pendente ou cartão recusado: ok", async () => {
    m.status = "pendente";
    expect((await avisar(PAGO)).status).toBe(503);
    expect((await avisar(PAGO, "OrderPixCreated")).status).toBe(200);
    m.status = "recusado";
    expect((await avisar(PAGO)).status).toBe(200);
    expect(m.sendPaidOrderFromWebhook).not.toHaveBeenCalled();
  });

  it("Bling falhou, está ocupado ou deu erro: 503, e a etiqueta sai do mesmo jeito", async () => {
    for (const r of ["falhou: Bling 500", "outro aviso está mandando este pedido ao Bling agora"]) {
      m.sendPaidOrderFromWebhook.mockResolvedValueOnce(r);
      expect((await avisar(PAGO)).status, r).toBe(503);
    }
    expect(m.notifyLabelProblem).not.toHaveBeenCalled();
    m.sendPaidOrderFromWebhook.mockRejectedValueOnce(new Error("supabase 503"));
    expect((await avisar(PAGO)).status).toBe(503);
    // Nem chegou ao Bling: o dono precisa saber do pedido, e com que número criar à mão.
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
    expect(m.notifyLabelProblem.mock.calls[0]![0].title).toContain("ainda fora do Bling");
    expect(m.notifyLabelProblem.mock.calls[0]![0].lines.join(" ")).toContain("com o número 137009954 no campo do número do pedido na loja");
    expect(m.createLabelForPaidOrder).toHaveBeenCalledTimes(3);
    m.sendPaidOrderFromWebhook.mockResolvedValueOnce("já está no Bling (enviado)");
    expect((await avisar(PAGO)).status).toBe(200);
  });

  it("pago que o site não conseguiu confirmar: avisa o dono uma vez só", async () => {
    m.status = "pendente";
    await avisar(PAGO);
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
    expect(m.primeiroAlerta).toHaveBeenCalledWith("pago", 137009954);
    m.primeiroAlerta.mockResolvedValueOnce(false);
    m.lerFalha = { status: 500 };
    await avisar(PAGO);
    await avisar(PAGO, "OrderPixCreated");
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
  });

  it("etiqueta que outro aviso começou e não terminou: 503 e nada anotado", async () => {
    m.createLabelForPaidOrder.mockResolvedValueOnce({ status: "em-andamento" });
    expect((await avisar(PAGO)).status).toBe(503);
    expect(m.registrarEtiqueta).toHaveBeenCalledTimes(1);
  });

  it("estorno com a leitura ainda em aprovado: 503. Contestação ganha: não cancela nem avisa", async () => {
    expect((await avisar(PAGO, "OrderRefund")).status).toBe(503);
    expect(m.sendPaidOrderFromWebhook).not.toHaveBeenCalled();
    m.status = "chargeback";
    expect((await avisar(PAGO, "OrderChargeBackGain")).status).toBe(200);
    expect(m.salvarPedidoSemTravar).not.toHaveBeenCalled();
    expect(m.notifyLabelProblem).not.toHaveBeenCalled();
  });

  it("banco não gravou a venda: 503, mas o Bling recebe o pedido", async () => {
    m.salvarPedidoSemTravar.mockResolvedValueOnce(false);
    expect((await avisar(PAGO)).status).toBe(503);
    expect(m.sendPaidOrderFromWebhook).toHaveBeenCalledOnce();
  });

  it("etiqueta repetida não troca o resultado do primeiro aviso", async () => {
    m.createLabelForPaidOrder.mockResolvedValueOnce({ status: "repetida" });
    await avisar(PAGO);
    expect(m.registrarEtiqueta).toHaveBeenCalledTimes(1);
    expect(m.registrarEtiqueta).toHaveBeenCalledWith(137009954, "bling", "enviado", "order_paid", "bling");
  });

  it("itens diferentes dos do checkout: o pedido entra no Bling com aviso para conferir, e o dono recebe o alerta", async () => {
    m.itensConferem.mockResolvedValueOnce(false);
    await avisar(PAGO);
    expect(m.itensConferem).toHaveBeenCalledWith(137009954, [{ nome: "2x Progressiva Fio de Luz (1L)", quantidade: 1 }]);
    expect(m.sendPaidOrderFromWebhook).toHaveBeenCalledWith(PAGO, expect.stringContaining("CONFERIR ITENS"));
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
  });

  it("estorno avisa quem separa; Pix vencido não", async () => {
    m.status = "estornado";
    await avisar(PAGO, "OrderRefund");
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
    expect(m.primeiroAlerta).toHaveBeenCalledWith("estorno", 137009954);
    // O mesmo aviso repetido não enche a caixa.
    m.primeiroAlerta.mockResolvedValueOnce(false);
    await avisar(PAGO, "OrderRefund");
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
    m.status = "cancelado";
    await avisar(PAGO, "OrderPixExpired");
    expect(m.notifyLabelProblem).toHaveBeenCalledOnce();
  });

  it("corpo que não é um aviso: ok, sem repetir", async () => {
    expect((await postar("isto não é json")).status).toBe(200);
  });
});

describe("aviso assinado da loja do link de pagamento", () => {
  beforeEach(() => {
    vi.stubEnv(SEGREDO_DO_LINK, SEGREDO);
    m.status = "pago";
    m.guardarVendaDoLink.mockResolvedValue(true);
    for (const f of ["log", "error"] as const) vi.spyOn(console, f).mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("a assinatura é o HMAC-SHA256 do corpo em hexadecimal (exemplo 2 da RFC 4231)", async () => {
    const certa = "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843";
    expect(await assinar(bytes("what do ya want for nothing?"), "Jefe")).toBe(certa);
    expect(await assinaturaConfere(bytes("what do ya want for nothing?"), certa, "Jefe")).toBe(true);
    expect(await assinaturaConfere(bytes("what do ya want for nothing?"), certa.toUpperCase(), "Jefe")).toBe(true);
    expect(await assinaturaConfere(bytes("what do ya want for nothing!"), certa, "Jefe")).toBe(false);
    expect(await assinaturaConfere(bytes("what do ya want for nothing?"), certa.slice(1), "Jefe")).toBe(false);
    expect(await assinaturaConfere(bytes("what do ya want for nothing?"), certa, "")).toBe(false);
    expect(await assinaturaConfere(bytes("what do ya want for nothing?"), "", "Jefe")).toBe(false);
  });

  it("venda paga conta sozinha, sem reler na API da loja do site e sem nada do checkout", async () => {
    const r = await avisarAssinado(LINK_PAGO);
    expect(r.status).toBe(200);
    expect(m.guardarVendaDoLink).toHaveBeenCalledWith(140000001, LINK_PAGO, false);
    expect(pedidoLido).not.toHaveBeenCalled();
    for (const f of DO_CHECKOUT) expect(f).not.toHaveBeenCalled();
  });

  it("assinatura errada, corpo mexido ou site sem o segredo: 401 e nada soma", async () => {
    expect((await avisarAssinado(LINK_PAGO, "OrderPaid", { segredo: "outro-segredo-que-nao-e-o-do-site" })).status).toBe(401);
    expect((await avisarAssinado(LINK_PAGO, "OrderPaid", { mexer: (c) => c.replace("109.8", "1098") })).status).toBe(401);
    expect((await postar(JSON.stringify({ event: "OrderPaid", data: LINK_PAGO }), { Signature: "" })).status).toBe(401);
    vi.stubEnv(SEGREDO_DO_LINK, "");
    expect((await avisarAssinado(LINK_PAGO)).status).toBe(401);
    expect(m.guardarVendaDoLink).not.toHaveBeenCalled();
    expect(pedidoLido).not.toHaveBeenCalled();
    for (const f of DO_CHECKOUT) expect(f).not.toHaveBeenCalled();
  });

  it("estorno, estorno parcial, chargeback e cancelado tiram da conta; chargeback ganho volta; Pix gerado não muda nada", async () => {
    const casos: [evento: string, status: string, cancelada: boolean | null][] = [
      ["OrderRefund", "estornado", true],
      ["OrderPartialRefund", "aprovado", true],
      ["OrderChargeBackInTreatment", "chargeback_em_tratativa", true],
      ["OrderChargeBackGain", "aprovado", false],
      ["OrderPaidByPix", "aprovado", false],
      ["OrderPixExpired", "cancelado", true],
      ["OrderPixCreated", "pendente", null],
      ["OrderBilletCreated", "pendente", null],
    ];
    for (const [evento, status, cancelada] of casos) {
      m.guardarVendaDoLink.mockClear();
      expect((await avisarAssinado({ ...LINK_PAGO, status }, evento)).status, evento).toBe(200);
      if (cancelada === null) expect(m.guardarVendaDoLink, evento).not.toHaveBeenCalled();
      else expect(m.guardarVendaDoLink, evento).toHaveBeenCalledWith(140000001, expect.anything(), cancelada);
    }
    expect(pedidoLido).not.toHaveBeenCalled();
    for (const f of DO_CHECKOUT) expect(f).not.toHaveBeenCalled();
  });

  it("os dois jeitos de escrever o chargeback valem", () => {
    expect(situacaoDoLink("order_charge_back_gain", "aprovado")).toBe("paga");
    expect(situacaoDoLink("order_chargeback_gain", "aprovado")).toBe("paga");
    expect(situacaoDoLink("order_chargeback_lost", "aprovado")).toBe("desfeita");
    expect(situacaoDoLink("order_paid", "pendente")).toBeNull();
  });

  it("se o banco não grava, responde erro para a Appmax tentar de novo", async () => {
    m.guardarVendaDoLink.mockResolvedValue(false);
    expect((await avisarAssinado(LINK_PAGO)).status).toBe(503);
    m.guardarVendaDoLink.mockRejectedValue(new Error("supabase 503"));
    expect((await avisarAssinado(LINK_PAGO)).status).toBe(503);
  });

  it("aviso assinado sem link (se um dia a loja do site tiver secret) segue o caminho do checkout, relido na API", async () => {
    const data = { id: 137009954, payment_link_id: null, total: 225.9, bundles: [{ products: [{ sku: "x", name: "Progressiva Fio de Luz (1L)", quantity: 1, price: 225.9 }] }] };
    expect((await avisarAssinado(data)).status).toBe(200);
    expect(pedidoLido).toHaveBeenCalledWith(137009954);
    expect(m.guardarVendaDoLink).not.toHaveBeenCalled();
    expect(m.sendPaidOrderFromWebhook).toHaveBeenCalledWith(data);
    expect(m.createLabelForPaidOrder).toHaveBeenCalledWith(data);
  });
});
