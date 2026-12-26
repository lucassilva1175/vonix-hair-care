/**
 * Frete (decisão do dono, 06/12/2026): grátis a partir de R$ 179,90 no carrinho, R$ 15 abaixo disso, para o Brasil todo (SP e MG incluídos).
 */
export const FREE_SHIPPING_STATES_LABEL = "todo o Brasil";

/** Desde 06/12/2026 não há CEP com frete grátis por região: vale só o valor do carrinho (FREE_SHIPPING_MIN). */
export function isFreeShippingCep(_cep: string): boolean {
  return false;
}

/** Entrega para todo o Brasil (decisão do dono, 30/11/2026). */
export const CEP_INVALIDO_MSG = "Confira o CEP: são 8 números.";
export function cepAtendido(cep: string): boolean {
  const d = cep.replace(/\D/g, "");
  return d.length === 8 && Number(d.slice(0, 5)) >= 1000;
}

/** Frete fora de SP e MG (decisão do dono, 01/12/2026): R$ 15 fixos no Brasil todo; grátis a partir de R$ 179,90 em qualquer lugar (decisão do dono, 06/12/2026: regra única, sem exceção para SP e MG). */
export const FLAT_SHIPPING_PRICE = 15;
/** Acréscimo (spread) sobre o preço real nas entregas rápidas que a cliente escolhe pagar (decisão do dono, 01/12/2026). */
export const PAID_SHIPPING_MARKUP = 5;
export const FREE_SHIPPING_MIN = 179.9;
/** Compara em centavos: a soma de preços quebrados não pode cair em 179,89999. */
export function temFreteGratis(valor: number): boolean {
  return Math.round(valor * 100) >= Math.round(FREE_SHIPPING_MIN * 100);
}
export const FLAT_SHIPPING_LABEL = "Frete grátis acima de R$ 179,90 · demais compras R$ 15 para todo o Brasil";

/** Valor cobrado do cliente (R$) fora de SP e MG, sem contar o frete grátis por valor do pedido. */
export function flatShippingPrice(_cep: string): number {
  return FLAT_SHIPPING_PRICE;
}
