import { createFileRoute } from "@tanstack/react-router";
import * as appmax from "@/lib/appmax.server";
import * as bling from "@/lib/bling.server";
import { notifyAffiliateSale } from "@/lib/affiliate-notify.server";
import { isOrderPaidEvent, itensDoAviso, parseAppmaxWebhook, situacaoDoLink, type AppmaxWebhook } from "@/lib/appmax-event";
import { assinaturaConfere, SEGREDO_DO_LINK } from "@/lib/appmax-assinatura.server";
import { env } from "@/lib/env.server";
import { registrarEtiqueta } from "@/lib/entrega-conferida.server";
import { createLabelForPaidOrder } from "@/lib/shipping-label.server";
import { purchaseFromPaidOrder } from "@/lib/capi-purchase";
import { sendMetaEvent } from "@/lib/meta-capi.server";
import { SITE_URL } from "@/lib/store";
import { salvarPedidoSemTravar } from "@/lib/jornada.server";
import { mudarSituacao } from "@/lib/recuperar.server";
import { guardarVendaDoLink } from "@/lib/vendas-fora.server";

/**
 * Venda pelo link de pagamento, com aviso assinado pela loja "Link de Pagamento" da Appmax.
 * A chave da API do site é da loja Vonix Hair e não lê pedido de outra loja, então aqui quem prova o aviso é a assinatura:
 * sem o segredo no site, ou com assinatura que não bate, nada soma e a resposta é 401 (a Appmax guarda a entrega como falha,
 * e dá para reenviar depois). Só entra no número de vendidos e no painel: Meta, nota e etiqueta são do checkout do site.
 */
async function avisoDoLinkAssinado({ event, orderId, data }: AppmaxWebhook, corpo: Uint8Array<ArrayBuffer>, assinatura: string): Promise<Response> {
  const segredo = env(SEGREDO_DO_LINK);
  if (!segredo) {
    console.error("[appmax-webhook] aviso do link assinado, mas o site não tem o segredo", SEGREDO_DO_LINK, orderId);
    return new Response("sem segredo", { status: 401 });
  }
  if (!(await assinaturaConfere(corpo, assinatura, segredo))) {
    console.error("[appmax-webhook] assinatura do aviso do link não confere:", orderId, event);
    return new Response("assinatura errada", { status: 401 });
  }
  const situacao = situacaoDoLink(event, data["status"]);
  console.log("[appmax-webhook] link", event, orderId, String(data["status"] ?? ""), situacao ?? "nada muda");
  if (!situacao) return new Response("ok", { status: 200 });
  let gravou = false;
  try {
    gravou = await guardarVendaDoLink(orderId, data, situacao === "desfeita");
  } catch (e) {
    console.error("[appmax-webhook] link", orderId, e);
  }
  // Sem gravar, a resposta de erro faz a Appmax tentar de novo (até 4 vezes, em uns 17 minutos).
  return gravou ? new Response("ok", { status: 200 }) : new Response("tente de novo", { status: 503 });
}

/**
 * Os avisos da loja do site chegam sem assinatura, então o corpo não vale como prova:
 * o pedido é relido na API da Appmax antes de qualquer coisa virar paga.
 * Os da loja do link de pagamento chegam assinados (cabeçalho `Signature`) e seguem por avisoDoLinkAssinado.
 * Retries and duplicates are expected, so this handler is idempotent.
 *
 * O Appmax manda `event: "OrderPaid"` e o número do pedido em `data.id` (ver appmax-event.ts).
 */
export const Route = createFileRoute("/api/public/appmax-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          // A assinatura é do corpo como chegou: lê os bytes antes de abrir o JSON.
          const corpo = new Uint8Array(await request.arrayBuffer());
          const hook = parseAppmaxWebhook(JSON.parse(new TextDecoder().decode(corpo)));
          if (hook && hook.event.startsWith("order_")) {
            const { orderId } = hook;
            const assinatura = request.headers.get("signature");
            if (hook.data["payment_link_id"] && assinatura !== null) return await avisoDoLinkAssinado(hook, corpo, assinatura);
            const order = await appmax.getOrder(orderId);
            console.log("[appmax-webhook]", hook.event, orderId, order.data.order.status, appmax.isPaid(order) ? "PAGO" : "pendente");
            const statusText = String(order.data.order.status).toLowerCase();
            const cancelado = /cancel|estorn|reembols|refund/.test(statusText);
            // Venda pelo link de pagamento com aviso sem assinatura: só conta se a API da loja do site achar o pedido pago.
            // Só entra no número de vendidos e no painel. Meta, nota e etiqueta são do checkout do site.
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
