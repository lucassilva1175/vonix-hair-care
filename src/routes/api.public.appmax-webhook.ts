import { createFileRoute } from "@tanstack/react-router";
import * as appmax from "@/lib/appmax.server";
import * as bling from "@/lib/bling.server";
import { notifyAffiliateSale } from "@/lib/affiliate-notify.server";
import { isOrderPaidEvent, itensDoAviso, parseAppmaxWebhook } from "@/lib/appmax-event";
import { registrarEtiqueta } from "@/lib/entrega-conferida.server";
import { createLabelForPaidOrder } from "@/lib/shipping-label.server";
import { purchaseFromPaidOrder } from "@/lib/capi-purchase";
import { sendMetaEvent } from "@/lib/meta-capi.server";
import { SITE_URL } from "@/lib/store";
import { salvarPedidoSemTravar } from "@/lib/jornada.server";
import { mudarSituacao } from "@/lib/recuperar.server";
import { guardarVendaDoLink } from "@/lib/vendas-fora.server";

/**
 * Appmax webhooks carry no signature, so the payload is never trusted:
 * the order is re-read from the Appmax API before anything is logged as paid.
 * Retries and duplicates are expected, so this handler is idempotent.
 *
 * O Appmax manda `event: "OrderPaid"` e o número do pedido em `data.id` (ver appmax-event.ts).
 */
export const Route = createFileRoute("/api/public/appmax-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const hook = parseAppmaxWebhook(await request.json());
          if (hook && hook.event.startsWith("order_")) {
            const { orderId } = hook;
            const order = await appmax.getOrder(orderId);
            console.log("[appmax-webhook]", hook.event, orderId, order.data.order.status, appmax.isPaid(order) ? "PAGO" : "pendente");
            const statusText = String(order.data.order.status).toLowerCase();
            const cancelado = /cancel|estorn|reembols|refund/.test(statusText);
            // Venda pelo link de pagamento: só entra no número de vendidos e no painel. Meta, nota e etiqueta são do checkout do site.
            if (hook.data["payment_link_id"]) {
              if (appmax.isPaid(order) || cancelado) await guardarVendaDoLink(orderId, hook.data, !appmax.isPaid(order));
              return new Response("ok", { status: 200 });
            }
            if (appmax.isPaid(order)) await notifyAffiliateSale({ orderId, status: "pago" });
            else if (cancelado) await notifyAffiliateSale({ orderId, status: "cancelado" });
            if (appmax.isPaid(order)) await mudarSituacao(String(orderId), "pago");
            else if (/recus|refus|negad|denied|n[aã]o.?autoriz/.test(statusText)) await mudarSituacao(String(orderId), "cartao_recusado", `Situação na Appmax: ${statusText}`);
            // Painel /jornada: marca o pedido como pago ou cancelado.
            if (appmax.isPaid(order) || cancelado) {
              const total = Number(hook.data["total"]);
              await salvarPedidoSemTravar({
                pedido: String(orderId),
                situacao: appmax.isPaid(order) ? "pago" : "cancelado",
                ...(Number.isFinite(total) && total > 0 ? { valor: total } : {}),
                itensDoAviso: itensDoAviso(hook.data).map(({ nome, quantidade }) => ({ nome, quantidade })),
              });
            }
            if (appmax.isPaid(order)) {
              // Venda para a Meta pelo servidor: conta mesmo se o cliente pagou o Pix no app do banco e fechou o navegador.
              // O eventID é o mesmo do pixel, então a Meta não conta em dobro. Falha aqui nunca atrapalha o pedido.
              if (isOrderPaidEvent(hook.event)) {
                try {
                  const purchase = purchaseFromPaidOrder(hook.data);
                  if (purchase)
                    console.log(
                      "[meta-purchase]",
                      orderId,
                      await sendMetaEvent({
                        event: "Purchase",
                        eventId: purchase.eventId,
                        url: `${SITE_URL}/checkout`,
                        customData: purchase.customData,
                        userData: purchase.userData,
                        trusted: true,
                      }),
                    );
                } catch (e) {
                  console.error("[meta-purchase]", orderId, e);
                }
              }
              try {
                const resultadoBling = await bling.sendPaidOrderFromWebhook(hook.data);
                console.log("[bling]", orderId, resultadoBling);
                await registrarEtiqueta(orderId, /falhou/.test(resultadoBling) ? "bling-falhou" : "bling", resultadoBling, hook.event, "bling");
              } catch (e) {
                console.error("[bling]", e);
              }
              // Etiqueta: só no aviso "Pedido pago", e só depois de a API do Appmax confirmar que o pedido está pago.
              if (isOrderPaidEvent(hook.event)) {
                try {
                  const etiqueta = await createLabelForPaidOrder(hook.data);
                  console.log("[etiqueta]", orderId, JSON.stringify(etiqueta));
                  await registrarEtiqueta(orderId, etiqueta.status, "motivo" in etiqueta ? etiqueta.motivo : "", hook.event);
                } catch (e) {
                  console.error("[etiqueta]", orderId, e);
                  await registrarEtiqueta(orderId, "falhou", (e as Error).message, hook.event);
                }
              } else {
                // Pedido pago mas o aviso não é "Pedido pago": fica anotado, para não sumir sem rastro.
                console.log("[etiqueta] aviso sem etiqueta:", orderId, hook.event);
              }
            }
          }
        } catch (e) {
          console.error("[appmax-webhook]", e);
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
