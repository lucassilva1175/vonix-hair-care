import { itensDoAviso } from "./appmax-event";
import * as bling from "./bling.server";
import { gravarLigacao, lerLigacoesComPrefixo } from "./loja-ligacoes.server";
import { diaBR } from "./painel-metricas";
import { products } from "./store";

/**
 * Vendas feitas fora do checkout do site, para o número de vendidos: Shopee, TikTok Shop, YouShop, Mercado Livre e Magalu
 * (os pedidos chegam pelo Bling) e o link de pagamento da Appmax (aviso da própria Appmax).
 * Na tabela loja_ligacoes fica só número do pedido, produto e quantidade: nada de pessoa.
 */
export type Venda = { pedido: string; itens: Record<string, number> };
export type VendaDoLink = Venda & { data: string; total: number; cancelada?: boolean };

/** Dia seguinte ao fim do período provado de src/data/vendas.json. */
export const PRIMEIRO_DIA = "2026-12-04";
/** Abaixo disso é pedido de teste. */
const MINIMO = 10;
const LOJAS = ["Shopee", "TikTok Shop", "YouShop", "Mercado Livre", "Magalu"];

/** Vendas da Shopee conferidas em 19/12/2026: valem até a primeira leitura do Bling e quando o banco não responde. */
const SHOPEE_CONFERIDAS: Venda[] = [
  { pedido: "2612078872XM1U", itens: { "kit-matizador-shampoo-e-mascara": 1 } },
  { pedido: "261219B851XH1V", itens: { "progressiva-fio-de-luz": 1 } },
];
/**
 * Vendas pelo link de antes do aviso assinado da loja do link (ver api.public.appmax-webhook.ts), conferidas no painel da Appmax
 * em 19/12 e 22/12/2026. Os links dizem só o nome e quantidade 1; o número de frascos sai do valor: perfume a R$ 49,90 e
 * Progressiva a R$ 189,90 (5% a menos no Pix), mais R$ 15 de frete. O cheiro dos perfumes não foi informado.
 * Se o aviso de uma delas chegar, valem os produtos daqui e do aviso só o cancelamento (juntarLink): não conta duas vezes.
 */
const LINK_CONFERIDAS: VendaDoLink[] = [
  { pedido: "136993596", data: "2026-12-18", total: 109.8, itens: { "perfume-capilar-vonix": 2 } },
  { pedido: "137178190", data: "2026-12-20", total: 114.8, itens: { "perfume-capilar-vonix": 2 } },
  { pedido: "137404245", data: "2026-12-22", total: 195.4, itens: { "progressiva-fio-de-luz": 1 } },
];

const PERFUME = "perfume-capilar-vonix";
/** Palavras que se repetem nos títulos e não dizem qual é o produto. */
const COMUNS = new Set("vonix hair capilar hidratante molecular efeito teia kera+ com sem formol e o a de da do em".split(" "));
const plano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const palavras = (t: string) => plano(t).split(/[^a-z0-9+]+/).filter((p) => p && !COMUNS.has(p));

/** Nome de cada produto em palavras. No fim, como as lojas chamam o que o site chama de outro jeito. */
const NOMES: { slug: string; palavras: string[] }[] = [
  ...products
    .filter((p) => p.category !== "avulsos" && !p.slug.startsWith("combo-") && !p.slug.startsWith(PERFUME))
    .map((p) => ({ slug: p.slug, palavras: palavras(p.name) })),
  { slug: "kit-matizador-shampoo-e-mascara", palavras: ["kit", "ultra", "blond"] },
  { slug: "mascara-hidratacao-lanolina-karite", palavras: ["mascara", "lanolina"] },
];

/** O produto com mais palavras do nome dentro do texto. Nenhum, ou empate entre dois produtos: null. */
function peloNome(texto: string, minimo: number): string | null {
  const tem = new Set(palavras(texto));
  const servem = NOMES.filter((n) => n.palavras.length >= minimo && n.palavras.every((p) => tem.has(p)) && tem.has("kit") === n.palavras.includes("kit"));
  const mais = Math.max(0, ...servem.map((n) => n.palavras.length));
  const achados = new Set(servem.filter((n) => n.palavras.length === mais).map((n) => n.slug));
  return achados.size === 1 ? [...achados][0]! : null;
}

/** Produto do site a partir do item de outra loja: pelo código (a Shopee usa o endereço do site), pelo nome igual ou pelas palavras do título. */
export function produtoDoItem(codigo: string, nome: string): string | null {
  if (codigo.startsWith(PERFUME) || products.some((p) => p.slug === codigo)) return codigo;
  const igual = products.find((p) => plano(p.name) === plano(nome.trim()));
  if (igual) return igual.slug;
  // Antes do primeiro traço vem o nome do produto; depois, a propaganda.
  const titulo = nome.split(/\s[-–—|]\s|[:(]/)[0]!;
  const kit = /\bkit\b/i.test(titulo);
  // Combo só pelo nome igual: um "A + B" contado como A ficaria errado.
  if (/combo/i.test(titulo) || (!kit && /\s\+\s/.test(titulo))) return null;
  if (!kit && /perfume/i.test(titulo)) {
    const cheiro = palavras(nome).find((p) => /^(rubi|ouro|azul|verde)$/.test(p));
    return cheiro ? `${PERFUME}-${cheiro}` : PERFUME;
  }
  return peloNome(titulo, 1) ?? peloNome(nome, 3);
}

/** Soma os itens por produto e avisa no registro o nome que não deu para reconhecer. */
function porProduto(loja: string, itens: { codigo: string; nome: string; quantidade: number }[]) {
  const total: Record<string, number> = {};
  let falta = false;
  for (const i of itens) {
    const slug = produtoDoItem(i.codigo, i.nome);
    if (!slug) {
      falta = true;
      console.warn("[vendidos] produto não reconhecido:", loja, i.nome.slice(0, 100));
    } else if (Number.isInteger(i.quantidade) && i.quantidade > 0 && i.quantidade < 1000) total[slug] = (total[slug] ?? 0) + i.quantidade;
  }
  return { itens: total, ...(falta ? { falta } : {}) };
}

// --- Lojas, pelo Bling ---

const LINHA = "vendas_fora";
type PedidoGuardado = { loja: string; itens: Record<string, number>; falta?: boolean };
/** tentouEm: última tentativa. lidoEm: última vez em que todas as lojas foram lidas. */
type Guardadas = { tentouEm: number; lidoEm?: number; pedidos: Record<string, PedidoGuardado> };

const RELER = 30 * 60_000;
const OLHAR = 5 * 60_000;
/** O Bling aceita 3 consultas por segundo, e a leitura toda precisa caber nos 30 segundos depois da resposta. */
const POR_VEZ = 20;
const PAUSA = 350;
let olharDepois = 0;

/**
 * Confere no Bling se entrou venda nova nas lojas, no máximo a cada 30 minutos. Nunca lança erro.
 * Só pode rodar depois da resposta (waitUntil): se a visita saísse no meio de uma renovação, a chave nova do Bling se perdia.
 */
export async function atualizarVendasDeFora(agora = Date.now()): Promise<void> {
  if (agora < olharDepois) return;
  olharDepois = agora + OLHAR;
  try {
    const linhas = await lerLigacoesComPrefixo(LINHA);
    if (!linhas) return;
    const antes = (linhas[LINHA] as Guardadas | undefined) ?? { tentouEm: 0, pedidos: {} };
    if (agora - antes.tentouEm < RELER || !(await bling.blingEnabled())) return;
    // Marca antes de ler: outra visita não repete a leitura, e prova que o banco consegue guardar a chave que o Bling renovar.
    if (!(await gravarLigacao(LINHA, { ...antes, tentouEm: agora }))) return;

    const pedidos = { ...antes.pedidos };
    const novos: { chave: string; id: number; loja: string }[] = [];
    let completo = true;
    try {
      for (const loja of LOJAS) {
        // null: a loja não está ligada no Bling, ou ele não deixou ler a lista. Ficam as vendas já guardadas.
        const lista = (await bling.pedidosDaLoja(loja, PRIMEIRO_DIA, diaBR(agora))) ?? [];
        const chave = (p: bling.PedidoDaLoja) => p.numeroLoja || `bling-${p.id}`;
        const valem = new Map(lista.filter((p) => !p.cancelado && !p.amostra && p.total >= MINIMO).map((p) => [chave(p), p.id]));
        for (const p of lista) if (!valem.has(chave(p))) delete pedidos[chave(p)];
        for (const [c, id] of valem) if (!pedidos[c] || pedidos[c].falta) novos.push({ chave: c, id, loja });
      }
      if (bling.avisoCanaisBling()) completo = false;
      // Primeiro os que nunca foram lidos; depois os que ficaram com produto sem reconhecer.
      novos.sort((a, b) => Number(Boolean(pedidos[a.chave])) - Number(Boolean(pedidos[b.chave])));
      if (novos.length > POR_VEZ) completo = false;
      for (const { chave, id, loja } of novos.slice(0, POR_VEZ)) {
        pedidos[chave] = { loja, ...porProduto(loja, await bling.itensDoPedido(id)) };
        await new Promise((r) => setTimeout(r, PAUSA));
      }
    } catch (e) {
      completo = false;
      console.error("[vendidos] leitura do Bling", (e as Error).message.slice(0, 200));
    }
    const lidoEm = completo ? agora : antes.lidoEm;
    await gravarLigacao(LINHA, { tentouEm: agora, ...(lidoEm ? { lidoEm } : {}), pedidos });
    console.log("[vendidos] lojas:", Object.keys(pedidos).length, "pedido(s)", completo ? "" : "(leitura incompleta)");
  } catch (e) {
    console.error("[vendidos] lojas", (e as Error).message.slice(0, 200));
  }
}

// --- Link de pagamento da Appmax ---

const LINK = "venda_link_";

/** Preço de um frasco no site. O perfume sem cheiro vale o de qualquer perfume: todos custam o mesmo. */
const precoNoSite = (slug: string) =>
  (products.find((p) => p.slug === slug) ?? (slug === PERFUME ? products.find((p) => p.slug.startsWith(`${PERFUME}-`)) : undefined))?.variants[0]?.price;

/**
 * O link de pagamento diz quantidade 1 mesmo quando vende 2 frascos: o preço do link é o dos 2 (ver LINK_CONFERIDAS).
 * Se o valor da linha é um número exato de frascos ao preço do site, cheio ou com os 5% do Pix, vale esse número.
 * Se a conta não fecha no centavo, fica o que o aviso diz.
 */
export function frascosDoLink(slug: string | null, quantidade: number, valor: number): number {
  const preco = slug ? precoNoSite(slug) : undefined;
  if (quantidade !== 1 || !preco || !(valor > preco)) return quantidade;
  // Link criado antes do aumento de R$ 8 (28/12/2026) continua cobrando o preço de antes.
  for (const unidade of [preco, preco * 0.95, preco - 8, (preco - 8) * 0.95]) {
    const vezes = Math.round(valor / unidade);
    if (vezes >= 2 && Math.abs(valor - vezes * unidade) < 0.01) return vezes;
  }
  return quantidade;
}

/** Aviso da Appmax de uma venda pelo link: uma linha por pedido. Fica fora de jornada_pedidos, onde entraria no lucro e no ROAS do site. */
export function guardarVendaDoLink(pedido: number, aviso: Record<string, unknown>, cancelada: boolean): Promise<boolean> {
  const quando = String(aviso["paid_at"] ?? aviso["created_at"] ?? "");
  const itens = itensDoAviso(aviso).map((i) => ({ ...i, quantidade: frascosDoLink(produtoDoItem(i.codigo, i.nome), i.quantidade, i.valor) }));
  return gravarLigacao(`${LINK}${pedido}`, {
    data: /^\d{4}-\d{2}-\d{2}/.test(quando) ? quando.slice(0, 10) : diaBR(Date.now()),
    total: Number(aviso["total"]) || 0,
    itens: porProduto("link de pagamento", itens).itens,
    ...(cancelada ? { cancelada } : {}),
  });
}

function juntarLink(linhas: Record<string, unknown>): VendaDoLink[] {
  const vendas = new Map(LINK_CONFERIDAS.map((v) => [v.pedido, v]));
  for (const [nome, dados] of Object.entries(linhas)) {
    if (!nome.startsWith(LINK)) continue;
    const v = { ...(dados as Omit<VendaDoLink, "pedido">), pedido: nome.slice(LINK.length) };
    const conferida = vendas.get(v.pedido);
    // Na venda conferida à mão valem os produtos da conferência; do aviso só interessa se ela foi cancelada.
    if (conferida) vendas.set(v.pedido, { ...conferida, ...(v.cancelada ? { cancelada: true } : {}) });
    else if (v.total >= MINIMO) vendas.set(v.pedido, v);
  }
  return [...vendas.values()];
}

/** Vendas pelo link de pagamento, com as canceladas, da mais nova à mais antiga, para o painel. */
export const lerVendasDoLink = async (): Promise<VendaDoLink[]> =>
  juntarLink((await lerLigacoesComPrefixo(LINK)) ?? {}).sort((a, b) => b.data.localeCompare(a.data) || b.pedido.localeCompare(a.pedido));

// --- Tudo junto, para o número de vendidos ---

let ultimas: Venda[] | null = null;

/** Vendas das lojas e do link que valem para o número. Se o banco não responde, fica a última leitura boa ou as vendas já conferidas. */
export async function vendasDeFora(): Promise<Venda[]> {
  const linhas = await lerLigacoesComPrefixo("venda");
  if (!linhas) return ultimas ?? [...SHOPEE_CONFERIDAS, ...LINK_CONFERIDAS];
  const lojas = linhas[LINHA] as Guardadas | undefined;
  return (ultimas = [
    ...Object.entries(lojas?.pedidos ?? {}).map(([pedido, p]) => ({ pedido, itens: p.itens })),
    ...(lojas?.lidoEm ? [] : SHOPEE_CONFERIDAS),
    ...juntarLink(linhas).filter((v) => !v.cancelada && v.data >= PRIMEIRO_DIA),
  ]);
}
