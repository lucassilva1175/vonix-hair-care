import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { calculateShipping, unitWeightKg } from "./melhorenvio.server";
import { pickStoreAndPaidShipping } from "./shipping-pick";
import { CEP_INVALIDO_MSG, FREE_SHIPPING_MIN, PAID_SHIPPING_MARKUP, cepAtendido, flatShippingPrice, isFreeShippingCep } from "./free-shipping-region";
import { checkoutTotals, getProduct, lineTotals, type Offer } from "./store";
import { couponFreeShipping, findCoupon, isAffiliateCouponCode } from "./coupons";
import { lastAffiliateLookupError, resolveAffiliateCoupon } from "./affiliate-coupon.server";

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
    return c ? { ok: true as const, code: c.code, label: c.label, percent: c.percent ?? 0 } : { ok: false as const, why: lastAffiliateLookupError };
  });

async function shippingOptions(cep: string, lines: ReturnType<typeof buildLines>, couponCode?: string) {
  const quotes = await calculateShipping(
    cep,
    lines.map((l) => ({ id: l.product.slug, unitPrice: l.net / l.units, quantity: l.units, weightKg: unitWeightKg(l.variant) })),
  );
  const t = checkoutTotals(lines, "pix");
  const free = isFreeShippingCep(cep) || checkoutTotals(lines, "card").net >= FREE_SHIPPING_MIN || couponFreeShipping(findCoupon(couponCode), t.gross);
  // Opção da loja (a mais barata): grátis em SP e MG, a partir de R$ 250 ou com cupom; nos demais casos, R$ 15.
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
