import type { ShippingQuote } from "./melhorenvio.server";

/** Prazo máximo que a loja quer prometer na opção rápida e na econômica (dias úteis). */
export const FAST_MAX_DAYS = 3;
export const ECONOMY_MAX_DAYS = 5;

/**
 * Reduz as cotações a no máximo duas opções no checkout:
 * - rápida: a de menor prazo (empate: a mais barata), de preferência em até FAST_MAX_DAYS;
 * - econômica: a mais barata das demais, de preferência em até ECONOMY_MAX_DAYS.
 * Os prazos e preços são sempre os reais da cotação; nada é inventado.
 */
export function pickTwoShipping<T extends Pick<ShippingQuote, "id" | "price" | "days">>(quotes: T[]): T[] {
  if (quotes.length <= 1) return quotes;

  const byDaysThenPrice = [...quotes].sort((a, b) => a.days - b.days || a.price - b.price);
  const fast = byDaysThenPrice[0] as T;

  const others = quotes.filter((q) => q.id !== fast.id);
  const byPrice = [...others].sort((a, b) => a.price - b.price || a.days - b.days);
  const withinLimit = byPrice.filter((q) => q.days <= ECONOMY_MAX_DAYS);
  const economy = (withinLimit[0] ?? byPrice[0]) as T;

  // Se a opção "econômica" não for realmente mais barata que a rápida, só a rápida faz sentido.
  if (economy.price >= fast.price && economy.days >= fast.days) return [fast];

  return [fast, economy].sort((a, b) => a.days - b.days || a.price - b.price);
}

/** Prazo rápido que a loja prefere para quem ganha frete grátis (dias úteis). */
export const FREE_MAX_DAYS = 3;

/** No frete grátis, a loja só paga a opção rápida se ela custar no máximo isto a mais que a mais barata (R$). */
export const FREE_EXTRA_FOR_SPEED = 8;

/**
 * Frete grátis (o frete sai do bolso da loja, então nunca pode dar prejuízo):
 * escolhe a opção MAIS BARATA; só prefere a rápida (até FREE_MAX_DAYS dias úteis) se ela custar no máximo
 * FREE_EXTRA_FOR_SPEED a mais. Antes a regra era "a mais barata em até 3 dias", que custava R$ 53 a R$ 79 para o
 * Nordeste, o Sul e o Norte, contra R$ 15 a R$ 31 da opção econômica (cotações de 12/11/2026). O prazo mostrado é sempre o real.
 */
export function pickFreeShipping<T extends Pick<ShippingQuote, "id" | "price" | "days">>(quotes: T[]): T | undefined {
  if (!quotes.length) return undefined;
  const byPrice = [...quotes].sort((a, b) => a.price - b.price || a.days - b.days);
  const cheapest = byPrice[0] as T;
  const fast = byPrice.find((q) => q.days <= FREE_MAX_DAYS);
  if (fast && fast.price - cheapest.price <= FREE_EXTRA_FOR_SPEED) return fast;
  return cheapest;
}

/**
 * Até TRÊS opções no checkout: as duas de pickTwoShipping (rápida e econômica) + uma terceira intermediária,
 * de preferência dos Correios (PAC), senão a mais barata das que sobram. Preços e prazos são sempre os reais da cotação.
 */
export function pickThreeShipping<T extends Pick<ShippingQuote, "id" | "price" | "days"> & { company?: string; name?: string }>(
  quotes: T[],
): T[] {
  const base = pickTwoShipping(quotes);
  const rest = quotes.filter((q) => !base.some((b) => b.id === q.id));
  const isCorreios = (q: T) => /correios/i.test(`${q.company ?? ""} ${q.name ?? ""}`);
  const third =
    [...rest].filter(isCorreios).sort((a, b) => a.price - b.price || a.days - b.days)[0] ??
    [...rest].sort((a, b) => a.price - b.price || a.days - b.days)[0];
  return (third ? [...base, third] : base).sort((a, b) => a.days - b.days || a.price - b.price);
}

/** A J&T vem da cotação como "JeT" ou "J&T Express". */
export const isJt = (company = "") => /^\s*(jet\b|j\s*&\s*t)/i.test(company);

/**
 * Opções do checkout (decisão do dono, 01/12/2026): a opção da loja (a mais barata, de entrega mais lenta) com o
 * frete da loja (grátis ou o valor fixo) e, se a cliente quiser, até 2 opções mais caras e mais rápidas pelo preço real da cotação.
 * Só entram as pagas que custam mais que a da loja; preços e prazos são sempre os reais da cotação.
 * No frete grátis são no máximo duas pagas (pedido do dono, 04/12/2026): a mediana (a mais barata que chega antes da grátis)
 * e a alta (a mais rápida). De qualquer transportadora; opção mais cara sem ser mais rápida não entra.
 */
export function pickStoreAndPaidShipping<T extends Pick<ShippingQuote, "id" | "price" | "days"> & { company?: string; name?: string }>(
  quotes: T[],
  storePrice: number,
  markup = 0,
): (T & { free: boolean })[] {
  const store = pickFreeShipping(quotes);
  if (!store) return [];
  const free = storePrice <= 0;
  const faster = (q: T) => q.id !== store.id && q.price + markup > storePrice && q.days < store.days;
  // Da mais barata para a mais cara, só fica a que chega antes de todas as mais baratas que ela.
  const byPrice = quotes.filter(faster).sort((a, b) => a.price - b.price || a.days - b.days);
  const steps = byPrice.filter((q, i) => byPrice.slice(0, i).every((o) => q.days < o.days));
  const chosen = free
    ? steps.length > 2
      ? [steps[0] as T, steps[steps.length - 1] as T]
      : steps
    : pickThreeShipping(quotes).filter(faster).slice(0, 2);
  const paid = chosen.map((q) => ({ ...q, price: Math.round((q.price + markup) * 100) / 100, free: false }));
  return [{ ...store, free, price: storePrice }, ...paid].sort((a, b) => a.days - b.days || a.price - b.price);
}
