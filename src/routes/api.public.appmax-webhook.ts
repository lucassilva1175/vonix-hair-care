import { createFileRoute } from "@tanstack/react-router";
import * as appmax from "@/lib/appmax.server";
import * as bling from "@/lib/bling.server";
import { notifyAffiliateSale } from "@/lib/affiliate-notify.server";
import { isOrderPaidEvent, itensDoAviso, parseAppmaxWebhook, situacaoDoLink, statusDesfeito, statusRecusado, type AppmaxWebhook } from "@/lib/appmax-event";
import { assinaturaConfere, SEGREDO_DO_LINK } from "@/lib/appmax-assinatura.server";
import { env } from "@/lib/env.server";
import { blingPedeNovoAviso, primeiroAlerta } from "@/lib/bling-envio.server";
import { itensConferem, registrarEtiqueta } from "@/lib/entrega-conferida.server";
import { notifyLabelProblem } from "@/lib/label-alert.server";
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

/** Os itens como vieram no aviso, sem mexer no "2x" do nome: é assim que o checkout guardou. */
const itensComoVieram = (data: Record<string, unknown>) =>
  (Array.isArray(data["bundles"]) ? (data["bundles"] as Record<string, unknown>[]) : [])
    .flatMap((b) => (Array.isArray(b["products"]) ? (b["products"] as Record<string, unknown>[]) : []))
    .map((p) => ({ nome: String(p["name"] ?? ""), quantidade: Math.max(1, Math.round(Number(p["quantity"])) || 1) }));

/** A Appmax disse "pago" e o site não terminou: se as repetições acabarem assim, alguém precisa saber. Um e-mail por pedido (sem banco, um por repetição). */
async function avisarPagoSemConfirmar(orderId: number, event: string, falta = "ainda sem confirmar no site") {
  if (!isOrderPaidEvent(event) || !(await primeiroAlerta("pago", orderId))) return;
  await notifyLabelProblem({
    orderId,
    title: `Pedido ${orderId}: pago na Appmax, ${falta}`,
    lines: [
      "O site vai tentar de novo sozinho por uns 20 minutos.",
      `Se depois disso o pedido ${orderId} não aparecer no Bling, confira na Appmax se está pago e crie à mão, com o número ${orderId} no campo do número do pedido na loja, para o site não criar outro.`,
      "Confira também a etiqueta no Melhor Envio: ela pode não ter sido feita. Se fizer à mão, não reenvie o aviso pela Appmax, para o site não comprar outra.",
    ],
  });
}

/** Resposta de erro: a Appmax guarda a entrega como falha e manda o aviso de novo (até 4 vezes, em uns 17 minutos). */
const mandeDeNovo = (motivo: string) => new Response(motivo, { status: 503 });

/**
 * Os avisos da loja do site chegam sem assinatura, então o corpo não vale como prova:
 * o pedido é relido na API da Appmax antes de qualquer coisa virar paga.
 * Os da loja do link de pagamento chegam assinados (cabeçalho `Signature`) e seguem por avisoDoLinkAssinado.
 * Retries and duplicates are expected, so this handler is idempotent.
 *
 * Só responde "ok" quando o pedido pago está garantido. Se a Appmax não deixa reler o pedido, se o banco não grava ou
 * se o Bling falha, responde 503 para o aviso voltar: antes, qualquer falha virava "ok" e o pedido pago sumia.
 *
 * O Appmax manda `event: "OrderPaid"` e o número do pedido em `data.id` (ver appmax-event.ts).
 */
export const Route = createFileRoute("/api/public/appmax-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let deNovo = "";
        // A assinatura é do corpo como chegou: lê os bytes antes de abrir o JSON.
        const corpo = new Uint8Array(await request.arrayBuffer());
        let hook: AppmaxWebhook | null = null;
        try {
          hook = parseAppmaxWebhook(JSON.parse(new TextDecoder().decode(corpo)));
        } catch {
          // Corpo que não é um aviso: repetir não ajuda.
          return new Response("ok", { status: 200 });
        }
        try {
          if (hook && hook.event.startsWith("order_")) {
            const { orderId, event } = hook;
            const assinatura = request.headers.get("signature");
            if (hook.data["payment_link_id"] && assinatura !== null) return await avisoDoLinkAssinado(hook, corpo, assinatura);
            let order: appmax.AppmaxOrder;
            try {
              order = await appmax.getOrder(orderId);
            } catch (e) {
              console.error("[appmax-webhook] não consegui reler o pedido", orderId, e);
              // Pedido que não existe na loja do site não vai passar a existir.
              if ((e as { status?: unknown }).status === 404) return new Response("ok", { status: 200 });
              await avisarPagoSemConfirmar(orderId, event);
              return mandeDeNovo("tente de novo");
            }
            console.log("[appmax-webhook]", hook.event, orderId, order.data.order.status, appmax.isPaid(order) ? "PAGO" : "pendente");
            const statusText = String(order.data.order.status).toLowerCase();
            const pago = appmax.isPaid(order);
            // Contestação ganha: a venda continua valendo, mesmo que a leitura ainda diga "chargeback".
            const cancelado = !pago && !/charge_?back_gain/.test(event) && statusDesfeito(statusText);
            // Venda pelo link de pagamento com aviso sem assinatura: só conta se a API da loja do site achar o pedido pago.
            // Só entra no número de vendidos e no painel. Meta, nota e etiqueta são do checkout do site.
            if (hook.data["payment_link_id"]) {
              if (pago || cancelado) await guardarVendaDoLink(orderId, hook.data, !pago);
              return new Response("ok", { status: 200 });
            }
            // O aviso diz "pago" e a Appmax ainda responde "pendente": a leitura dela atrasou. O aviso precisa voltar.
            if (!pago && !cancelado && !statusRecusado(statusText) && isOrderPaidEvent(event)) {
              await avisarPagoSemConfirmar(orderId, event);
              return mandeDeNovo("ainda pendente");
            }
            // O contrário: o aviso é de estorno e a Appmax ainda responde "aprovado".
            if (pago && event === "order_refund") return mandeDeNovo("estorno ainda não aparece");
            if (pago) await notifyAffiliateSale({ orderId, status: "pago" });
            else if (cancelado) await notifyAffiliateSale({ orderId, status: "cancelado" });
            if (pago) await mudarSituacao(String(orderId), "pago");
            else if (statusRecusado(statusText)) await mudarSituacao(String(orderId), "cartao_recusado", `Situação na Appmax: ${statusText}`);
            // Painel /jornada: marca o pedido como pago ou cancelado.
            if (pago || cancelado) {
              const total = Number(hook.data["total"]);
              const venda = {
                pedido: String(orderId),
                situacao: pago ? ("pago" as const) : ("cancelado" as const),
                ...(Number.isFinite(total) && total > 0 ? { valor: total } : {}),
                itensDoAviso: itensDoAviso(hook.data).map(({ nome, quantidade }) => ({ nome, quantidade })),
              };
              // Aqui ninguém está com a tela aberta esperando: dá mais tempo ao banco antes de pedir o aviso de novo.
              if (!(await salvarPedidoSemTravar(venda, 8000))) deNovo = "banco";
            }
            // Dinheiro devolvido ou contestado: o pedido pode já estar no Bling e com etiqueta. Quem separa precisa saber.
            if (cancelado && /refund|charge_?back/.test(hook.event) && (await primeiroAlerta(/refund/.test(hook.event) ? "estorno" : "contestacao", orderId)))
              await notifyLabelProblem({
                orderId,
                title: `Pedido ${orderId} foi estornado ou contestado`,
                lines: [`Situação na Appmax: ${statusText}.`, "", "Se ainda não enviou, não envie: cancele o pedido no Bling e a etiqueta no Melhor Envio."],
              });
            if (pago) {
              // O aviso não tem assinatura: se ele traz itens que o checkout não mandou, a separação precisa conferir.
              const mesmos = await itensConferem(orderId, itensComoVieram(hook.data));
              if (!mesmos && (await primeiroAlerta("itens", orderId)))
                await notifyLabelProblem({
                  orderId,
                  title: `Pedido ${orderId}: confira os itens antes de separar`,
                  lines: ["O aviso de pagamento trouxe itens diferentes dos que o checkout mandou. Pode ser aviso falso.", "Confira na Appmax o que foi pago antes de enviar."],
                });
              try {
                const resultadoBling = await (mesmos
                  ? bling.sendPaidOrderFromWebhook(hook.data)
                  : bling.sendPaidOrderFromWebhook(hook.data, "CONFERIR ITENS NA APPMAX ANTES DE SEPARAR"));
                console.log("[bling]", orderId, resultadoBling);
                await registrarEtiqueta(orderId, /falhou/.test(resultadoBling) ? "bling-falhou" : "bling", resultadoBling, hook.event, "bling");
                if (blingPedeNovoAviso(resultadoBling)) deNovo = "bling";
              } catch (e) {
                console.error("[bling]", e);
                deNovo = "bling";
                // Aqui o Bling nem respondeu (o banco pode estar fora do ar): sem este e-mail, ninguém saberia do pedido.
                await avisarPagoSemConfirmar(orderId, hook.event, "ainda fora do Bling");
              }
              // Etiqueta: só no aviso "Pedido pago", e só depois de a API do Appmax confirmar que o pedido está pago.
              if (isOrderPaidEvent(hook.event)) {
                try {
                  const etiqueta = await createLabelForPaidOrder(hook.data);
                  console.log("[etiqueta]", orderId, JSON.stringify(etiqueta));
                  // "repetida": outro aviso cuidou da etiqueta, e o resultado dele não pode ser trocado.
                  // "em-andamento": ninguém terminou ainda. Se o outro parar no meio, a repetição do aviso assume.
                  if (etiqueta.status === "em-andamento") deNovo = "etiqueta";
                  else if (etiqueta.status !== "repetida")
                    await registrarEtiqueta(orderId, etiqueta.status, "motivo" in etiqueta ? etiqueta.motivo : "", hook.event);
                } catch (e) {
                  console.error("[etiqueta]", orderId, e);
                  await registrarEtiqueta(orderId, "falhou", (e as Error).message, hook.event);
                }
              } else {
                // Pedido pago mas o aviso não é "Pedido pago": fica anotado, para não sumir sem rastro.
                console.log("[etiqueta] aviso sem etiqueta:", orderId, hook.event);
              }
              // Por último, para uma demora da Meta nunca segurar o Bling e a etiqueta.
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
            }
          }
        } catch (e) {
          console.error("[appmax-webhook]", e);
          deNovo = "erro";
        }
        return deNovo ? mandeDeNovo(`tente de novo: ${deNovo}`) : new Response("ok", { status: 200 });
      },
    },
  },
});
