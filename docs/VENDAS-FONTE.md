# De onde vêm os números de vendidos (src/data/vendas.json)

Nota interna. Fica aqui, e não no `vendas.json`, porque o `vendas.json` vai inteiro para o navegador de quem visita o site.
O `vendas.json` guarda só os números (`unidades`); o teste `src/test/vendas-dados.test.ts` falha se outro campo voltar para ele.

## Histórico

Unidades vendidas por produto, até 03/11/2026. Onde o dono informou o total de um produto, vale o número dele (banana e mel 43, máscara coco nutri 25, botox vonix 58, cronograma 32, kit whey 25, máscara anabolizante 22, máscara whey 14); nos demais, pedidos do Bling + vendas diretas pelo WhatsApp somados. Atualize aqui conforme as vendas crescerem. Em 06/12/2026 o dono mandou mostrar só vendas comprovadas, de 23/09 a 03/12/2026: Fio de Luz 9, shampoo anti-resíduo 6 (3 provados + 3 vendidos a uma cliente, confirmado pelo dono) e Botox Vonix 7 (nota do Oráculo 2026-12-06-vendas-reais-por-canal). Em 19/12/2026 entraram mais duas vendas provadas desse mesmo período: 1 combo Fio de Luz + Anti-Resíduo (YouShop, 03/12; as unidades dele já estavam nas 9 e nas 6) e 1 Perfume Rubi (Shopee, 26/11). Antes disso, correção do dono em 24/11/2026: Fio de Luz 128, Diamond 26, Lift em Gel 34, Special Matizadora 34, shampoo anti-resíduo 75, Botox Vonix Matizador 56.

Em 23/12/2026 os pedidos aprovados na Appmax (24: 1 teste de R$ 1,05 e 23 vendas) foram cruzados com as etiquetas do Melhor Envio: data, valor e destino batem (o destino não fica aqui). As 6 vendas de 04/12 em diante já entravam sozinhas no número. Das 17 de antes, entrou o que faltava:

- Fio de Luz, de 9 para 11: pedido 134188949 (25/11, link "fio de luz", R$ 145,90, o preço do site no dia) e pedido 129543842 (13/10, R$ 188,82 = 159,90 + 49,90 com 10% a menos; a etiqueta diz 1 Fio de Luz e 1 Shampoo Anti-Resíduo).
- Shampoo Anti-Resíduo, de 6 para 8: o mesmo pedido de 13/10 e a venda feita à mão de 19/11 (R$ 191,16, confirmada pelo dono em 06/12; a etiqueta de 24/11 diz Botox e Shampoo Anti-Resíduo).
- Botox Vonix, de 7 para 9: o pedido 133718588 (21/11) foi de 2 frascos (a etiqueta diz 2 x R$ 123,99, os R$ 247,98 pagos; a Appmax mostra "1x") e a venda de 19/11.
- Reparador de Pontas, 2: pedido 129176668 (10/10) e o de 27/11, junto do Kit Banana e Mel. Passa a aparecer no site.
- Kit Banana e Mel, de 43 para 2 (27/11 e 28/11). O 43 era número antigo, sem prova. Passa a aparecer no site.
- O pedido 133713515 (21/11, "2x Progressiva") foi 1 frasco: a etiqueta diz 1 x R$ 145,90. Já estava certo.
- 8 pedidos "SS-..." (19/10 a 01/11) continuam sem o produto escrito e ficam de fora.

## Depois de 03/12/2026

As vendas de 04/12/2026 em diante não se escrevem à mão: o site soma sozinho as vendas pagas do site, das lojas ligadas ao Bling (Shopee, TikTok Shop, YouShop) e do link de pagamento da Appmax (`src/lib/vendidos.server.ts` e `src/lib/vendas-fora.server.ts`).

Venda pelo link de pagamento: a loja "Link de Pagamento" da Appmax avisa o site com aviso assinado (cabeçalho `Signature`, o HMAC-SHA256 do corpo com o secret do aviso). O site confere com o segredo `APPMAX_LINK_WEBHOOK_SECRET`; sem ele, ou com assinatura que não bate, nada soma e a resposta é 401 (`src/routes/api.public.appmax-webhook.ts`). Estorno, estorno parcial, chargeback e cancelamento tiram a venda da conta; chargeback ganho volta. As vendas pelo link de antes do aviso estão em `LINK_CONFERIDAS` (`src/lib/vendas-fora.server.ts`) e não contam duas vezes. Quando o link diz quantidade 1 com o preço de 2 frascos, o site conta os frascos pelo valor, só se a conta fecha no centavo com o preço do site (cheio ou com os 5% do Pix). O botão "Testar" do aviso, na Appmax, manda um pedido inventado: não use.
