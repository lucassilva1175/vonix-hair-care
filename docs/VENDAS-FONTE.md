# De onde vêm os números de vendidos (src/data/vendas.json)

Nota interna. Fica aqui, e não no `vendas.json`, porque o `vendas.json` vai inteiro para o navegador de quem visita o site.
O `vendas.json` guarda só os números (`unidades`); o teste `src/test/vendas-dados.test.ts` falha se outro campo voltar para ele.

## Histórico

Unidades vendidas por produto, até 03/11/2026. Onde o dono informou o total de um produto, vale o número dele (banana e mel 43, máscara coco nutri 25, botox vonix 58, cronograma 32, kit whey 25, máscara anabolizante 22, máscara whey 14); nos demais, pedidos do Bling + vendas diretas pelo WhatsApp somados. Atualize aqui conforme as vendas crescerem. Em 06/12/2026 o dono mandou mostrar só vendas comprovadas, de 23/09 a 03/12/2026: Fio de Luz 9, shampoo anti-resíduo 6 (3 provados + 3 vendidos a uma cliente, confirmado pelo dono) e Botox Vonix 7 (nota do Oráculo 2026-12-06-vendas-reais-por-canal). Em 19/12/2026 entraram mais duas vendas provadas desse mesmo período: 1 combo Fio de Luz + Anti-Resíduo (YouShop, 03/12; as unidades dele já estavam nas 9 e nas 6) e 1 Perfume Rubi (Shopee, 26/11). Antes disso, correção do dono em 24/11/2026: Fio de Luz 128, Diamond 26, Lift em Gel 34, Special Matizadora 34, shampoo anti-resíduo 75, Botox Vonix Matizador 56.

## Depois de 03/12/2026

As vendas de 04/12/2026 em diante não se escrevem à mão: o site soma sozinho as vendas pagas do site, das lojas ligadas ao Bling (Shopee, TikTok Shop, YouShop) e do link de pagamento da Appmax (`src/lib/vendidos.server.ts` e `src/lib/vendas-fora.server.ts`).
