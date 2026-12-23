/**
 * Leitura do aviso (webhook) do Appmax.
 *
 * O Appmax manda o nome do evento em CamelCase ("OrderPaid") e o número do pedido em `data.id`.
 * O código antigo esperava "order_paid" e `data.order_id`, então os avisos reais eram ignorados.
 */

/** "OrderPaid", "order_paid" e "Order Paid" viram "order_paid". */
export const normalizeEvent = (raw: unknown): string =>
  typeof raw === "string"
    ? raw
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .replace(/[\s-]+/g, "_")
        .toLowerCase()
    : "";

export type AppmaxWebhook = { event: string; orderId: number; data: Record<string, unknown> };

/** Devolve o evento normalizado e o número do pedido, ou null se o corpo não for um aviso do Appmax. */
export function parseAppmaxWebhook(body: unknown): AppmaxWebhook | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { event?: unknown; data?: unknown };
  const event = normalizeEvent(b.event);
  const data = b.data && typeof b.data === "object" ? (b.data as Record<string, unknown>) : null;
  if (!event || !data) return null;
  const orderId = Number(data["id"] ?? data["order_id"]);
  if (!Number.isInteger(orderId) || orderId <= 0) return null;
  return { event, orderId, data };
}

/**
 * Só "Pedido pago" (e "Pedido pago por Pix") libera a etiqueta; "Pedido aprovado" não.
 * Os dois podem chegar juntos: a etiqueta nunca duplica, porque cada envio leva a tag `appmax-<pedido>`
 * e o de menor número é o único que segue para a compra.
 */
export const isOrderPaidEvent = (event: string) => event === "order_paid" || event === "order_paid_by_pix";

const lista = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

/** Itens do aviso, como o checkout manda ("2x Progressiva Fio de Luz (1L)"): o nome sem o "2x" e a quantidade de verdade. */
export function itensDoAviso(data: Record<string, unknown>): { codigo: string; nome: string; quantidade: number }[] {
  const dosPacotes = lista(data["bundles"]).flatMap((b) => lista(b["products"]));
  return (dosPacotes.length ? dosPacotes : lista(data["products"])).map((p) => {
    const [, vezes, nome] = /^(?:(\d+)\s*x\s+)?(.*)$/is.exec(String(p["name"] ?? "").trim())!;
    return { codigo: String(p["sku"] ?? ""), nome: nome!, quantidade: (Number(vezes) || 1) * Math.max(1, Math.round(Number(p["quantity"])) || 1) };
  });
}
