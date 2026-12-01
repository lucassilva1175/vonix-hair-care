# Design — Vonix Hair / Portal de Afiliados
Sistema visual exclusivo das cinco rotas de afiliadas. Não se aplica à loja/checkout.
Hallmark v2.0.0 full redesign. Specimen adaptado à marca existente; editorial comercial, modern-minimal para trabalho. Draw a2b49a (Letter/Counter, adaptado ao catálogo real).
## Tokens
Fonte de verdade: src/affiliate-hallmark.css. Vinho #713c51, tinta #2b2022, papel #f6f2ed, superfície #fffcf8, texto secundário #65514f, regra #d5c5bb. Tons de sucesso, erro e alerta sem cor como único indicador.
Playfair Display e Inter locais; admin usa Inter em todas as funções. Escala 8/12/16/24/40/64 px; content max 1280px. Cabeças com quebra balanceada; fonte base 16px. Raio 6px, profundidade mínima. 
## Composição
Comercial: masthead de marca, fotografia oficial de cachos em placa independente, texto e ação à esquerda; catálogo como sequência editorial, sem material fictício. Mobile mantém CTA antes da imagem. Painel: cabeçalho baixo, indicadores contíguos, fila e ferramentas; filtros e confirmação mantêm lógica. Acesso e consulta: título e contexto em coluna, formulário em outra no desktop; empilhados em celular.
## Estados e controles
Primário vinho, secundário contorno, links sublinhados quando apropriado. Foco instantâneo 2px, mínimo 44px de toque, borda visível no input, disabled com feedback nativo, alertas e status com texto. Preservar todos os handlers, ids, campos, navegação e dados. Sem movimento decorativo, redução de movimento respeitada.
## Escopo
Design claro, não adicionar dark mode sem demanda. Não ler dados privados. Nenhum envio ou mudança de checkout. Termos e claims existentes verbatim. Imagens reais já fornecidas; não introduzir fotos de pessoas como prova social.
## Exports
CSS local, tokens namespaced --vx-*, evidências em locked-runtime/hallmark-vonix. Revisões exigem render Hallmark e testes funcionais.
 
## R9 — refinamento comercial candidato (não homologado)
Mantém Specimen, sem troca de identidade. A ordem mobile prioriza título, estado real, ações e condições antes da fotografia oficial; conteúdo e links permanecem. O link das etapas recebe área própria de 44 px. Os três estilos criativos usam trilhos claros com seleção explícita e foto separada; em 360–639 px, fotografia e informação ficam lado a lado, com fallback empilhado abaixo de 360 px. Nenhuma nova prova social, claim, integração, comissão ou autorização de mídia. Validação real Chrome e regressão ainda necessárias.

## R9 — fechamento visual
Ajuste desktop da altura da foto editorial e posição do catálogo para reduzir a primeira dobra; etapas em trilho horizontal, preservando texto, links, dados, controles, acessibilidade e responsividade. Rótulos longos podem quebrar em 320 px para preservar legibilidade.

## R9.1 — primeira dobra e seleção de perfis
Reduz espaços verticais do hero desktop sem retirar textos, ações ou condições. Ajusta placa fotográfica e catálogo oficial, preserva a expansão voluntária no celular e reforça foco e seleção dos perfis criativos. Quebras de rótulos longos em telas estreitas são intencionais para não cortar informações. Homologação depende de nova captura e testes essenciais.

## R9.2 — condições e exploração editorial
Destaque proporcional para comissão principal, trilho de etapas sem cartões repetidos e navegação de condições com ação principal em linha própria no mobile. Disclosures opcionais continuam acionáveis; as quebras de rótulos estreitos e botões fotográficos integrais preservam legibilidade e área de interação. A fotografia do hero é deliberadamente alinhada ao início da oferta, com catálogo abaixo, não ao centro de toda a coluna de textos. A primeira foto do hero é eager/high; fotos secundárias são lazy. Não retirar condições ou avisos para melhorar uma métrica.
