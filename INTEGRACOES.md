# Integrações: pagamento (YouShop e WhatsApp) e Melhor Envio (frete)

O site não cobra nada por conta própria.

## Segredos necessários
Veja `.env.example`. No Lovable, cadastre-os como segredos do projeto. Nunca cole chaves no chat nem no código.

## Fluxo
1. Cliente informa o CEP → `quoteShipping` consulta o Melhor Envio e lista as opções, só de JeT, Jadlog e Correios (`src/lib/carriers.ts`). A regra de frete grátis está em `src/lib/free-shipping-region.ts`.
2. Carrinho com 1 unidade, sem oferta e sem indicação de afiliada → o `/checkout` leva para o pagamento na YouShop (`src/lib/youshop.ts`).
3. Os demais carrinhos → o `/checkout` monta a mensagem do pedido e o cliente fecha pelo WhatsApp (`src/lib/pedido-whatsapp.ts`). A equipe confirma o frete, confere o cupom e manda o pagamento.

## Pendências conhecidas
- Medidas e peso das embalagens estão como estimativa (`MELHORENVIO_*`). Ajuste com os valores reais, senão o frete sai errado.
- Pedidos fechados pelo WhatsApp não geram etiqueta, pedido no Bling, compra na Meta pelo servidor nem aviso de venda de afiliada: tudo isso é manual.
