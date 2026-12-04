/**
 * Frete grátis só em SP e MG (decisão do dono, 30/11/2026). Nos demais estados valem R$ 15 fixos (grátis a partir de R$ 250).
 * O estado vem da faixa do CEP: SP 01000-000 a 19999-999 e MG 30000-000 a 39999-999.
 */
export const FREE_SHIPPING_STATES_LABEL = "SP e MG";

export function isFreeShippingCep(cep: string): boolean {
  const d = cep.replace(/\D/g, "");
  if (d.length !== 8) return false;
  const n = Number(d.slice(0, 5));
  return (n >= 1000 && n <= 19999) || (n >= 30000 && n <= 39999);
}

/** Entrega para todo o Brasil (decisão do dono, 30/11/2026). */
export const CEP_INVALIDO_MSG = "Confira o CEP: são 8 números.";
export function cepAtendido(cep: string): boolean {
  const d = cep.replace(/\D/g, "");
  return d.length === 8 && Number(d.slice(0, 5)) >= 1000;
}

/** Frete fora de SP e MG (decisão do dono, 01/12/2026): R$ 15 fixos no Brasil todo; grátis a partir de R$ 250 em qualquer lugar (valor subiu de 200 em 03/12/2026). */
export const FLAT_SHIPPING_PRICE = 15;
/** Acréscimo (spread) sobre o preço real nas entregas rápidas que a cliente escolhe pagar (decisão do dono, 01/12/2026). */
export const PAID_SHIPPING_MARKUP = 5;
export const FREE_SHIPPING_MIN = 250;
export const FLAT_SHIPPING_LABEL = "Frete grátis em SP e MG · R$ 15 no resto do Brasil · grátis a partir de R$ 250";

/** Valor cobrado do cliente (R$) fora de SP e MG, sem contar o frete grátis por valor do pedido. */
export function flatShippingPrice(_cep: string): number {
  return FLAT_SHIPPING_PRICE;
}
