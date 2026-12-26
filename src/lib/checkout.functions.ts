import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import * as appmax from "./appmax.server";
import { statusDesfeito, statusRecusado } from "./appmax-event";
import { isValidCpf } from "./cpf";
import { guardarEntrega } from "./entrega-conferida.server";
import { env } from "./env.server";
import { ipDaCompradora } from "./ip-compradora";
import { motivoSeguro, type Situacao } from "./recuperar";
import { guardarContato, mudarSituacao } from "./recuperar.server";
import { calculateShipping, unitWeightKg } from "./melhorenvio.server";
import { pickStoreAndPaidShipping } from "./shipping-pick";
import { CEP_INVALIDO_MSG, FREE_SHIPPING_MIN, PAID_SHIPPING_MARKUP, cepAtendido, flatShippingPrice, isFreeShippingCep } from "./free-shipping-region";
import { normalizeRef, refCampaign } from "./affiliate-ref";
import { notifyAffiliateSale } from "./affiliate-notify.server";
import { MAX_INSTALLMENTS, checkoutTotals, getProduct, lineTotals, type Offer } from "./store";
import { salvarPedidoSemTravar } from "./jornada.server";
import { AVISO_TRAVA, conferirCartao } from "./trava-cartao.server";
import { couponCheck, couponFreeShipping, couponPercent, findCoupon, isAffiliateCouponCode } from "./coupons";
import { resolveAffiliateCoupon } from "./affiliate-coupon.server";

const itemSchema = z.object({
  slug: z.string().min(1).max(120),
  variant: z.string().min(1).max(120),
  qty: z.number().int().min(1).max(99),
  offer: z.enum(["comp5", "kit2", "kit3"]).optional(),
});
const cepSchema = z.string().regex(/^\d{5}-?\d{3}$/);

/** Prices always come from the catalog on the server; the browser only sends what is in the cart. */
function buildLines(items: z.infer<typeof itemSchema>[]) {
  return items.map((i) => {
    const p = getProduct(i.slug);
    const v = p?.variants.find((x) => x.label === i.variant);
    if (!p || !v) throw new Error(`Produto indisponível: ${i.slug}`);
    const t = lineTotals(v.price, i.qty, i.offer as Offer | undefined, p.slug);
    return { product: p, slug: p.slug, variant: v.label, offer: i.offer as Offer | undefined, ...t };
  });
}

const cents = (v: number) => Math.round(v * 100);

const couponSchema = z.string().max(40).optional();

/** Cupom fixo do site ou cupom de afiliada (MARISSOL10), este confirmado no app de afiliadas. */
const resolveCoupon = async (code?: string) => findCoupon(code) ?? (code && isAffiliateCouponCode(code) ? await resolveAffiliateCoupon(code) : undefined);

/** O checkout pergunta aqui se um cupom de afiliada vale (o cupom fixo é conferido no próprio navegador). */
export const lookupCoupon = createServerFn({ method: "POST" })
  .inputValidator(z.object({ code: z.string().min(1).max(40) }))
  .handler(async ({ data }) => {
    const c = await resolveCoupon(data.code);
    return c ? { ok: true as const, code: c.code, label: c.label, percent: c.percent ?? 0 } : { ok: false as const };
  });

async function shippingOptions(cep: string, lines: ReturnType<typeof buildLines>, couponCode?: string) {
  const quotes = await calculateShipping(
    cep,
    lines.map((l) => ({ id: l.product.slug, unitPrice: l.net / l.units, quantity: l.units, weightKg: unitWeightKg(l.variant) })),
  );
  const t = checkoutTotals(lines, "pix");
  const free = isFreeShippingCep(cep) || checkoutTotals(lines, "card").net >= FREE_SHIPPING_MIN || couponFreeShipping(findCoupon(couponCode), t.gross);
  // Opção da loja (a mais barata): grátis a partir de R$ 180 ou com cupom; nos demais casos, R$ 15 no Brasil todo.
  // A cliente também pode escolher uma opção mais rápida pagando o preço real da cotação.
  return pickStoreAndPaidShipping(quotes, free ? 0 : flatShippingPrice(cep), PAID_SHIPPING_MARKUP);
}

export const quoteShipping = createServerFn({ method: "POST" })
  .inputValidator(z.object({ cep: cepSchema, items: z.array(itemSchema).min(1).max(40), coupon: couponSchema }))
  .handler(async ({ data }) => {
    if (!cepAtendido(data.cep)) return { ok: false as const, message: CEP_INVALIDO_MSG };
    try {
      return { ok: true as const, options: await shippingOptions(data.cep, buildLines(data.items), data.coupon) };
    } catch (e) {
      console.error("[frete]", e);
      // Recusa 400/404/422 da cotação = o CEP não existe na base dos Correios (ex.: 40020-000). 401/403/429/5xx = problema nosso ou passageiro.
      const status = Number((e as { status?: unknown }).status);
      if (status === 400 || status === 404 || status === 422)
        return {
          ok: false as const,
          message: "Esse CEP não foi encontrado na base dos Correios. Confira o número ou use o CEP de uma rua próxima.",
        };
      return { ok: false as const, message: "Não foi possível calcular o frete agora. Toque em “Tentar de novo”." };
    }
  });

export const getPaymentConfig = createServerFn({ method: "GET" }).handler(async () => ({
  externalId: env("APPMAX_EXTERNAL_ID"),
  sandbox: env("APPMAX_ENV") !== "production",
  pixEnabled: !!env("APPMAX_CLIENT_ID") && !!env("APPMAX_CLIENT_SECRET"),
  boletoEnabled: !!env("APPMAX_CLIENT_ID") && !!env("APPMAX_CLIENT_SECRET") && env("APPMAX_BOLETO_ENABLED", "true") !== "false",
}));

const customerSchema = z.object({
  nome: z.string().min(3).max(120),
  email: z.string().email().max(160),
  cpf: z.string().min(11).max(14).refine(isValidCpf, "CPF inválido. Confira os números."),
  whatsapp: z.string().min(10).max(20),
});
const addressSchema = z.object({
  cep: cepSchema,
  rua: z.string().min(1).max(160),
  numero: z.string().min(1).max(20),
  complemento: z.string().max(80).optional().default(""),
  bairro: z.string().min(1).max(100),
  cidade: z.string().min(1).max(100),
  uf: z.string().length(2),
});

const paySchema = z.object({
  customer: customerSchema,
  address: addressSchema,
  items: z.array(itemSchema).min(1).max(40),
  serviceId: z.number().int(),
  coupon: couponSchema,
  ip: z.string().max(64).optional(),
  ref: z.string().max(30).optional(),
  /** Código sorteado do visitante (só com o aceite do aviso): liga o pedido aos passos. */
  visitante: z.string().regex(/^[a-z0-9]{16}$/).optional(),
  method: z.enum(["pix", "card", "boleto"]),
  token: z.string().max(200).optional(),
  holderName: z.string().max(120).optional(),
  installments: z.number().int().min(1).max(MAX_INSTALLMENTS).optional(),
});

export const createPayment = createServerFn({ method: "POST" })
  .inputValidator(paySchema)
  .handler(async ({ data }) => {
    if (!env("APPMAX_CLIENT_ID") || !env("APPMAX_CLIENT_SECRET")) return { ok: false as const, message: "Os pagamentos desta loja estão sendo ativados. Fale com a gente no WhatsApp para comprar agora." };
    if (data.method === "boleto" && env("APPMAX_BOLETO_ENABLED", "true") === "false")
      return { ok: false as const, message: "Boleto indisponível no momento. Escolha cartão ou Pix." };
    if (!cepAtendido(data.address.cep)) return { ok: false as const, message: CEP_INVALIDO_MSG };
    // Antes da trava e do cadastro: um cartão sem código não pode contar como tentativa nem criar pedido na Appmax.
    if (data.method === "card" && !data.token) return { ok: false as const, message: "Não foi possível validar o cartão. Confira os dados e tente de novo." };
    try {
      const lines = buildLines(data.items);
      const option = (await shippingOptions(data.address.cep, lines, data.coupon)).find((o) => o.id === data.serviceId);
      if (!option) return { ok: false as const, message: "Escolha uma opção de entrega válida." };

      const coupon = await resolveCoupon(data.coupon);
      const gross = checkoutTotals(lines, "card").gross;
      // O cupom valia quando a cliente abriu a tela: se agora não confirma, a tela tira o cupom e mostra o total novo.
      if (data.coupon && !coupon) return { ok: false as const, semCupom: true as const, message: "Não conseguimos confirmar o cupom agora e ele foi retirado. Confira o novo total e finalize de novo." };
      if (coupon) {
        const chk = couponCheck(coupon, gross);
        if (!chk.ok) return { ok: false as const, message: chk.reason };
      }
      const totals = checkoutTotals(lines, data.method === "pix" ? "pix" : "card", couponPercent(coupon, gross), !!coupon?.vip);
      const document = data.customer.cpf.replace(/\D/g, "");
      const [first = "", ...rest] = data.customer.nome.trim().split(/\s+/);
      const { ip, registro } = ipDaCompradora(data.ip, getRequestHeader("cf-connecting-ip"), getRequestHeader("x-forwarded-for"));
      console.log("[checkout] ip", registro);

      // Teste de cartão roubado: para antes de criar cadastro e pedido na Appmax.
      const trava =
        data.method === "card"
          ? await conferirCartao({
              cpf: document,
              email: data.customer.email,
              whatsapp: data.customer.whatsapp,
              borda: getRequestHeader("cf-connecting-ip"),
              total: totals.net + option.price,
            })
          : null;
      if (trava?.travado) return { ok: false as const, message: AVISO_TRAVA };

      const customerId = await appmax.createCustomer({
        first_name: first,
        last_name: rest.join(" ") || first,
        email: data.customer.email,
        phone: data.customer.whatsapp.replace(/\D/g, ""),
        document_number: document,
        ip,
        address: {
          postcode: data.address.cep.replace(/\D/g, ""),
          street: data.address.rua,
          number: data.address.numero,
          complement: data.address.complemento,
          district: data.address.bairro,
          city: data.address.cidade,
          state: data.address.uf.toUpperCase(),
        },
        // Venda pelo link de uma afiliada: a origem fica registrada no pedido (utm_campaign = afiliada-<codigo>).
        ...(normalizeRef(data.ref) ? { tracking: { utm_source: "afiliada", utm_campaign: refCampaign(normalizeRef(data.ref) as string) } } : {}),
      });

      const products = lines.map((l) => ({
        sku: `${l.product.slug}${l.offer ? `-${l.offer}` : ""}`,
        name: `${l.units}x ${l.product.name} (${l.variant})`,
        quantity: 1,
        unit_value: cents(l.net),
        type: "physical" as const,
      }));
      const orderId = await appmax.createOrder({
        customer_id: customerId,
        products_value: products.reduce((s, p) => s + p.unit_value, 0),
        discount_value: cents(totals.pixDiscount) + cents(totals.couponDiscount),
        shipping_value: cents(option.price),
        products,
      });
      // Para a etiqueta: antes de pagar, porque o aviso "Pedido pago" pode chegar em seguida.
      await guardarEntrega(
        orderId,
        { cpf: document, cep: data.address.cep, rua: data.address.rua, numero: data.address.numero },
        products.map((p) => ({ nome: p.name, quantidade: p.quantity })),
      );
      const total = totals.net + option.price;
      // Venda pelo link de uma afiliada: o app de expedição registra como pendente; só conta comissão depois de paga.
      const ref = normalizeRef(data.ref);
      if (ref) await notifyAffiliateSale({ orderId, status: "pendente", ref, totalCents: cents(total) });

      const salvar = (situacao: "pix_gerado" | "checkout_iniciado" | "pago") =>
        salvarPedidoSemTravar({
          pedido: String(orderId),
          visitante: data.visitante,
          situacao,
          valor: Math.round(total * 100) / 100,
          forma: data.method,
          itens: lines.map((l) => ({ nome: `${l.product.name} (${l.variant})`, quantidade: l.units })),
          email: data.customer.email,
          uf: data.address.uf.toUpperCase(),
        });
      await salvar(data.method === "pix" ? "pix_gerado" : "checkout_iniciado");
      // Tela "Recuperar vendas": só nome, WhatsApp, produto e valor.
      const contato = (situacao: Situacao, motivo = "") =>
        guardarContato({
          chave: String(orderId),
          pedido: String(orderId),
          nome: data.customer.nome,
          whatsapp: data.customer.whatsapp,
          produto: lines.map((l) => l.product.name).join(", "),
          valor: Math.round(total * 100) / 100,
          situacao,
          motivo,
          forma: data.method,
          frete: option.price,
          visitante: data.visitante,
        });
      await contato(data.method === "pix" ? "pix_gerado" : data.method === "boleto" ? "boleto" : "cartao");

      if (data.method === "pix") {
        const pix = await appmax.payWithPix(orderId, document);
        return { ok: true as const, method: "pix" as const, orderId, total, pix: { emv: pix.pix_emv, qrcode: pix.pix_qrcode, expiresAt: pix.pix_expiration_date } };
      }

      if (data.method === "boleto") {
        const boleto = await appmax.payWithBoleto(orderId, document);
        return { ok: true as const, method: "boleto" as const, orderId, total, boleto };
      }

      try {
        await appmax.payWithCard({
          orderId,
          customerId,
          token: data.token ?? "",
          holderName: data.holderName || data.customer.nome,
          document,
          installments: data.installments ?? 1,
        });
      } catch (e) {
        const resposta = Number((e as { status?: unknown }).status);
        // Só é recusa quando a Appmax respondeu que recusou. Queda ou erro dela: a cobrança pode ter valido, e a consulta de baixo decide.
        if (resposta >= 400 && resposta < 500 && resposta !== 408) {
          await contato("cartao_recusado", motivoSeguro((e as Error).message));
          throw e;
        }
        console.error("[pagamento] cobrança sem resposta clara", orderId, e);
      }
      // Daqui em diante a cobrança foi ou pode ter sido aceita: nenhuma falha pode virar "não conseguimos processar", senão a cliente paga duas vezes.
      let status = "";
      let paid = false;
      try {
        const order = await appmax.getOrder(orderId);
        status = order.data.order.status;
        paid = appmax.isPaid(order);
        await contato(paid ? "pago" : "cartao", paid ? "" : `Situação na Appmax: ${status}`);
        if (ref && paid) await notifyAffiliateSale({ orderId, status: "pago" });
        if (paid) await salvar("pago");
        if (paid) await trava?.liberar();
      } catch (e) {
        console.error("[pagamento] cobrança aceita, situação não conferida", orderId, e);
      }
      // `analise`: nem pago nem recusado. A tela espera a confirmação e pede para não pagar de novo.
      return { ok: true as const, method: "card" as const, orderId, total, paid, analise: !paid && !statusRecusado(status) && !statusDesfeito(status), status };
    } catch (e) {
      console.error("[pagamento]", e);
      return { ok: false as const, message: "Não conseguimos processar o pagamento. Confira os dados ou tente outra forma de pagamento." };
    }
  });

export const getOrderStatus = createServerFn({ method: "POST" })
  .inputValidator(z.object({ orderId: z.number().int().positive() }))
  .handler(async ({ data }) => {
    try {
      const order = await appmax.getOrder(data.orderId);
      const paid = appmax.isPaid(order);
      if (paid) await notifyAffiliateSale({ orderId: data.orderId, status: "pago" }); // o app ignora pedidos que não são de afiliada
      if (paid) await mudarSituacao(String(data.orderId), "pago");
      // Painel /jornada: marca a venda mesmo se o aviso da Appmax atrasar ou falhar.
      if (paid) await salvarPedidoSemTravar({ pedido: String(data.orderId), situacao: "pago" });
      return { ok: true as const, paid, status: order.data.order.status };
    } catch (e) {
      console.error("[status]", e);
      return { ok: false as const };
    }
  });
