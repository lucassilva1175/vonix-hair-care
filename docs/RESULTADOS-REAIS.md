# Galeria "Resultados reais"

Seleção de até 6 publicações na página inicial, galeria em `/resultados`, ligação com os produtos e painel em `/admin/resultados`.

## Como está

- **Desligada por padrão.** Sem a variável `RESULTADOS_REAIS`, a loja fica como era: `/resultados` responde 404 e a grade antiga continua.
- Nada entra no site sem as duas coisas: **autorização comprovada** e **aprovação**.

## Guia da equipe

Entrada: `/admin/resultados` (existe mesmo com a galeria desligada, para preparar o conteúdo). O dono entra com a senha do painel. **Quem tem essa senha entra como administrador**: a equipe deve usar o código próprio. As outras pessoas entram com o código criado em **Equipe**.

| Papel | O que pode |
|---|---|
| Operador | Enviar, importar, organizar, pedir mudança |
| Revisor | Tudo do operador, mais autorizações (menos revogar), aprovar e publicar |
| Administrador | Tudo, mais destaques, retiradas, autorizações e equipe |

1. **Importar** (tela Importações): "Escolher arquivos". Até 200 por vez. Foto até 25 MB. Vídeo até 50 MB e 5 minutos. Arquivo repetido não entra duas vezes.
2. **Planilha** (mesma tela): baixe o modelo (`docs/modelo-resultados.csv`, dados inventados), preencha, confira a prévia e importe. A planilha liga linhas a arquivos já enviados, pelo nome ou pelo código do arquivo.
3. **Organizar** (Acervo ou Revisão): abra a publicação, confirme os produtos realmente usados, a origem, o vínculo comercial e o texto alternativo. Para várias de uma vez, marque e use "Mudar as marcadas". A prévia mostra o efeito antes.
4. **Autorizar** (Autorizações): "Nova autorização". Escreva onde a prova está guardada (nunca cole conversa, telefone ou documento), a data, quem aparece, os canais, a validade e marque os direitos conferidos (imagem, música, material de terceiros).
5. **Publicar**: "Mandar para revisão", "Aprovar", "Publicar". O que faltar aparece escrito na publicação.
6. **Destacar** (Destaques): até 6 posições. Só entra na página inicial o que estiver marcado "pode ir para a página inicial" (vem desmarcado). As vagas que sobrarem são completadas sozinhas com o que estiver marcado.
7. **Retirar**: abra a publicação, "Retirar" e diga o motivo. Some das telas na hora, inclusive do link direto; quem já tinha aberto a mídia pode tê-la guardada no navegador por até 10 minutos. O mesmo arquivo sai também de qualquer outra publicação. Revogar uma autorização faz o mesmo com tudo o que está ligado a ela.

Nunca publicar: menor de idade sem revisão própria, material de autoria duvidosa, promessa de resultado.

## Para ligar na loja (só com o sim do dono)

1. Rodar `supabase/resultados.sql` no editor SQL do Lovable Cloud. Só cria o que falta; pode rodar de novo.
2. Publicar o código, ainda **sem** a variável. A loja não muda.
3. Trazer a grade antiga (abaixo) e revisar.
4. Só depois de haver publicações autorizadas e aprovadas: cadastrar `RESULTADOS_REAIS=on` e publicar.

## Trazer a grade antiga

Simulação (não grava nada; precisa de `ffprobe` neste computador):

```powershell
node scripts/resultados/legado.mjs --saida C:\Users\pc\resultados-inventario
```

Gera `inventario-grade-antiga.csv` e `planilha-para-o-painel.csv`. Guarde fora do projeto.

**Pelo painel** (sem chave secreta): envie os arquivos de `public/images/products` (só as fotos `.jpg` citadas na coluna `arquivo` do inventário), `public/provas` e `public/depoimentos` e importe `planilha-para-o-painel.csv`. As chaves `legado:` são mantidas, para a volta atrás reconhecer cada item. Por esse caminho, o vídeo que aparece em dois lugares vira duas publicações do mesmo arquivo.

**Por programa** (se houver `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`; a Lovable pode não mostrar essa chave):

```powershell
node scripts/resultados/legado.mjs --saida C:\Users\pc\resultados-inventario --gravar --producao
```

Rodar de novo não duplica. Tudo entra "em revisão" e com o produto "a confirmar".

Ensaio em 26/12/2026, pelo programa, em banco de teste: 112 ocorrências (70 fotos, 42 vídeos), 111 arquivos, 111 publicações e 1 vinculada (mesmo vídeo em dois lugares). Segunda rodada: nada novo. Na página inicial: nada, por falta de autorização. Inconsistências anotadas em 90 linhas (principalmente foto descrita como combo que leva ao produto avulso).

## Voltar atrás

| Variável `RESULTADOS_REAIS` | Resultado |
|---|---|
| `on` | Galeria nova |
| `revertido` | Grade antiga, **sem** o que foi retirado, revogado, vencido ou perdeu o canal "site". Sem o banco, nenhuma foto |
| vazia | Loja como antes, com a grade antiga **inteira** |

Para voltar depois de ter retirado algo, use `revertido`, nunca vazia.

## Vídeos que não tocam (MOV, HEVC)

Ficam "na fila". Num computador com ffmpeg, com as duas variáveis do banco:

```powershell
node scripts/resultados/processar.mjs --producao
```

Sem a chave secreta, converta o vídeo para MP4 (H.264) antes de enviar.

## Espaço e tráfego

Medido nos 111 arquivos atuais (já comprimidos): foto de 300 KB gera 372 KB de cópias; vídeo de 29 s tem 1,6 MB e a cópia ocupa o mesmo.

Para 10.000 arquivos (63% fotos, 37% vídeos, como hoje). Fórmula: fotos × (original + cópias) + vídeos × (original + cópia).

| Cenário | Vídeo médio | Originais | Cópias | Total |
|---|---|---|---|---|
| Como hoje (chega comprimido) | 1,6 MB | 8 GB | 8 GB | **16 GB** |
| Intermediário (foto 1,5 MB) | 8 MB | 39 GB | 32 GB | **71 GB** |
| Gravação crua de celular (foto 4 MB) | 40 MB | 173 GB | 150 GB | **324 GB** |

Visualizações, por 10.000 visitas no mês (todas veem a página inicial, 30% abrem a galeria, 20% tocam um vídeo): cerca de **12 GB** no primeiro cenário e **90 GB** no último.

Referência pública da Supabase, lida em 26/12/2026: plano gratuito com 1 GB de arquivos e 5 GB de tráfego; Pro com 100 GB e 250 GB, depois US$ 0,021 por GB guardado e US$ 0,09 por GB de tráfego. A loja usa o Lovable Cloud, que cobra por uso: não achei o preço por GB dele, confira na tela de uso antes de ligar.

Limites conhecidos:
- O servidor confere o começo do arquivo e as medidas; quem gera as cópias e tira os dados escondidos é o navegador de quem envia (equipe com acesso).
- O MP4 enviado não é recomprimido. Vídeo pesado vai pesado para quem assiste.
- Cada foto e vídeo passa pelo servidor do site, que confere a autorização a cada pedido; o navegador guarda por 10 minutos e não há cache de rede de entrega.
- Acima de uns 10.000 arquivos, revisar o custo antes de continuar.

## Retirada e exclusão

- **Retirar** tira do ar; o original fica guardado em área privada.
- **Apagar de vez**: só por decisão do dono, direto no armazenamento do Lovable Cloud (`originais/<código>` e `copias/<número>/`).
- **Mídia antiga:** os arquivos em `public/` continuam abrindo para quem tiver o endereço direto, mesmo retirados da galeria. Para tirar de vez é preciso remover o arquivo do projeto e publicar.

## Conferências

```powershell
npm test
```

Os roteiros em `scripts/resultados/` usam banco de teste (instale `@electric-sql/pglite` numa pasta à parte e aponte `PGLITE_DIR`): `conferir-banco.mjs` (regras), `jornada.mjs` (navegação), `jornada-painel.mjs` e `jornada-fluxo.mjs` (painel), `jornada-modos.mjs` (ligar e voltar), `massa.mjs` (12.000 publicações), `desempenho.mjs` (antes e depois).

Medido em 26/12/2026 (i5-2400, 16 GB, banco em memória), com 12.000 publicações: 12.000 itens únicos em 500 páginas, primeira em 67 ms, 95% abaixo de 15 ms, maior resposta 7 KB. São medidas de dados, não de entrega de vídeo.

Página inicial, mesma máquina, celular simulado, 3 rodadas:

| | Antes | Depois |
|---|---|---|
| Aparecimento do maior elemento | 1,47 s | 1,50 s |
| Peso ao abrir | 701 KB | 717 KB |
| Peso descendo até o fim | 5,0 MB | 0,8 MB |
| Pedidos descendo até o fim | 160 | 70 |
| Altura da página | 22.788 px | 8.182 px |
| Vídeos baixados sem tocar | 0 | 0 |

## Medição

Eventos `resultados_*` na ferramenta que a loja já usa, só com o aceite do aviso, sem busca nem dado pessoal. Taxa de clique no produto = `resultados_ver_produto` ÷ `resultados_abrir_midia`. Compare com as adições ao carrinho do período, sem concluir que uma causou a outra.

## Pendências sem verificação externa

Nada foi testado no Lovable Cloud de verdade: o SQL, o armazenamento, as variáveis e o limite de tamanho por arquivo só se confirmam lá.
