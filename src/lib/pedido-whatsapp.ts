import { WHATSAPP_NUMERO } from "@/lib/whatsapp-lead";
import { brl, checkoutTotals, type Offer } from "@/lib/store";

type Linha = {
  product: { name: string };
  variant: string;
  qty: number;
  gross: number;
  net: number;
  offer?: Offer | undefined;
  combo?: boolean | undefined;
  slug?: string;
};

/**
 * Carrinho que não fecha direto na YouShop (2 ou mais itens, ou link de afiliada): o pedido vai pronto para o WhatsApp
 * da loja. Sem nome, CPF ou endereço no texto: a própria pessoa envia a mensagem pelo WhatsApp dela.
 */
export function mensagemDoPedido(
  lines: readonly Linha[],
  extras: { cep?: string; cupom?: string; indicacao?: string | null } = {},
): string {
  const cartao = checkoutTotals([...lines], "card");
  const pix = checkoutTotals([...lines], "pix");
  const cupom = extras.cupom?.trim().toUpperCase().slice(0, 40);
  return [
    "Olá! Quero fechar este pedido do site vonixhair.com:",
    ...lines.map((l) => `• ${l.qty}x ${l.product.name} (${l.variant}): ${brl(l.net)}`),
    `Total dos produtos, sem frete: ${brl(cartao.net)}`,
    ...(pix.net < cartao.net ? [`No Pix: ${brl(pix.net)}`] : []),
    ...(extras.cep ? [`Meu CEP: ${extras.cep}`] : []),
    ...(cupom ? [`Cupom: ${cupom}`] : []),
    ...(extras.indicacao ? [`Indicação: ${extras.indicacao}`] : []),
  ].join("\n");
}

export const linkDoPedido = (mensagem: string) =>
  `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensagem)}`;
