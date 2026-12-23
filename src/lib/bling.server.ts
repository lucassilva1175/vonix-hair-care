import { gravarTokenBling, lerTokenBling } from "./bling-token.server";
import { env, requireEnv } from "./env.server";
import type { AppmaxOrder } from "./appmax.server";
import { notifyLabelProblem } from "./label-alert.server";
import { parsePaidOrder } from "./shipping-label";

/**
 * Bling API v3 (ERP): cria o pedido de venda quando o pagamento é confirmado na Appmax.
 * Desligado até existirem BLING_CLIENT_ID, BLING_CLIENT_SECRET e a autorização (botão "Conectar Bling" no painel).
 * O refresh token do Bling muda a cada renovação: o mais novo fica guardado no banco (supabase/bling.sql).
 */
const AUTH = "https://www.bling.com.br/Api/v3/oauth/token";
const API = "https://api.bling.com.br/Api/v3";

export const blingTemApp = () => Boolean(env("BLING_CLIENT_ID") && env("BLING_CLIENT_SECRET"));
export const blingEnabled = async () =>
  blingTemApp() && Boolean(env("BLING_REFRESH_TOKEN") || (await lerTokenBling()));

let cached: { token: string; expiresAt: number } | null = null;
let refreshToken = "";

async function getToken(force = false) {
  if (!force && cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  // Outra instância do site pode já ter renovado: o banco manda.
  const salvo = await lerTokenBling();
  if (!force && salvo?.access && salvo.expiraEm > Date.now() + 60_000) {
    cached = { token: salvo.access, expiresAt: salvo.expiraEm };
    return salvo.access;
  }
  const basic = Buffer.from(`${requireEnv("BLING_CLIENT_ID")}:${requireEnv("BLING_CLIENT_SECRET")}`).toString("base64");
  const res = await fetch(AUTH, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "1.0" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: salvo?.refresh || refreshToken || requireEnv("BLING_REFRESH_TOKEN") }),
  });
  if (!res.ok) throw new Error(`Bling auth ${res.status}`);
  const j = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
  refreshToken = j.refresh_token;
  cached = { token: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 };
  await gravarTokenBling({ refresh: j.refresh_token, access: j.access_token, expiraEm: cached.expiresAt });
  return cached.token;
}

async function bling<T>(method: "GET" | "POST", path: string, body?: unknown, retried = false, esperou = false): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await getToken(retried)}`, Accept: "application/json", "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 401 && !retried) return bling<T>(method, path, body, true, esperou);
  // O Bling aceita 3 consultas por segundo. Passou disso, espera um pouco e tenta de novo uma vez.
  if (res.status === 429 && !esperou) {
    await new Promise((r) => setTimeout(r, 1200));
    return bling<T>(method, path, body, retried, true);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`Bling ${method} ${path} ${res.status}: ${text.slice(0, 400)}`);
  return JSON.parse(text) as T;
}

/** Campos que o pedido da Appmax costuma trazer; a estrutura exata será confirmada com a chave de teste. */
type Loose = {
  customer?: { first_name?: string; last_name?: string; email?: string; phone?: string; document_number?: string; address?: { street?: string; number?: string; complement?: string; district?: string; city?: string; state?: string; postcode?: string } };
  products?: { sku?: string; name?: string; quantity?: number; unit_value?: number }[];
  shipping_value?: number;
  discount_value?: number;
};

/** Código do produto no Bling para os itens do site cujo nome casa sem dúvida. O resto vai só com a descrição. */
const CODIGO_BLING: [string, string][] = [
  ["botox vonix matizador", "VX-444744"],
  ["botox vonix", "VX-444744"],
  ["botox line matizador", "VX-443804"],
  ["botox line", "VX-444803"],
  ["kit cafe verde", "1737496455589103135"],
  ["progressiva diamond", "1737485495723591199"],
  ["progressiva lift", "1737485628081669663"],
  ["progressiva vonix special", "1737476721742153247"],
  ["shampoo hidratante dep toc", "1737475948470634015"],
  ["shampoo diamond anti residuo", "1737476331303699999"],
  ["kit whey protein", "1737485644821136927"],
  ["plex vonix", "1737510531388966431"],
];
const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
export const codigoBling = (nome: string) => {
  const n = semAcento(nome);
  return CODIGO_BLING.find(([k]) => n.startsWith(k))?.[1];
};

/** Corpo do pedido de venda do Bling a partir do aviso "Pedido pago" da Appmax (os mesmos campos que a etiqueta usa). */
export function montarPedidoBling(data: Record<string, unknown>) {
  const o = parsePaidOrder(data);
  if (!o) return null;
  const c = o.customer;
  const total = Number(data["total"]);
  const desconto = Number.isFinite(total) && total > 0 ? Math.max(0, +(o.productsTotal + o.freightValue - total).toFixed(2)) : 0;
  return {
    numeroLoja: String(o.id),
    ...(env("BLING_LOJA_ID") ? { loja: { id: Number(env("BLING_LOJA_ID")) } } : {}),
    observacoes: `Origem: site Vonix Hair (vonixhair.com) | Pedido Appmax ${o.id}`,
    data: new Date().toISOString().slice(0, 10),
    contato: { nome: c.name, tipoPessoa: c.document.length === 14 ? "J" : "F", numeroDocumento: c.document, email: c.email, celular: c.phone },
    itens: o.items.map((i) => ({ ...(codigoBling(i.name) ? { codigo: codigoBling(i.name) } : {}), descricao: i.name, unidade: "UN", quantidade: i.quantity, valor: i.unitValue })),
    desconto: { valor: desconto, unidade: "REAL" },
    transporte: {
      fretePorConta: 0,
      frete: o.freightValue,
      etiqueta: { nome: c.name, endereco: c.street, numero: c.number, complemento: c.complement, bairro: c.district, municipio: c.city, uf: c.state, cep: c.postcode },
    },
  };
}

/**
 * Gera e envia a NF-e do pedido recém-criado (desligue com BLING_NFE_AUTO=0). Só roda quando o pedido é criado agora,
 * então um aviso repetido da Appmax nunca emite a nota duas vezes. Se falhar, o pedido fica no Bling e o dono é avisado.
 */
async function emitirNotaDoPedido(pedidoBling: number | undefined, pedido: number): Promise<string> {
  if (env("BLING_NFE_AUTO") === "0") return "nota automática desligada";
  if (!pedidoBling) return "nota não emitida: o Bling não devolveu o número do pedido";
  try {
    const nfe = await bling<{ data?: { id?: number } }>("POST", `/pedidos/vendas/${pedidoBling}/gerar-nfe`, {});
    if (!nfe.data?.id) throw new Error("o Bling não devolveu o número da nota");
    await bling("POST", `/nfe/${nfe.data.id}/enviar`, {});
    return "nota enviada para autorização";
  } catch (e) {
    const msg = (e as Error).message;
    await notifyLabelProblem({ orderId: pedido, title: `Nota fiscal do pedido ${pedido} não foi emitida`, lines: [`Erro: ${msg}`, "", "O pedido já está no Bling. Emita a nota à mão (Vendas > Pedidos de venda > Gerar NF-e)."] });
    return `nota falhou: ${msg.slice(0, 160)}`;
  }
}

/**
 * Envia a venda paga ao Bling, uma vez só por pedido (confere se o número já existe antes de criar).
 * Usa o aviso da Appmax (data) porque ele traz cliente, endereço e itens completos.
 * Se falhar, avisa por e-mail e devolve o motivo: o pedido pago nunca some em silêncio.
 */
export async function sendPaidOrderFromWebhook(data: Record<string, unknown>): Promise<string> {
  if (!(await blingEnabled())) return "bling desligado";
  const corpo = montarPedidoBling(data);
  const id = Number(data["id"]);
  if (!corpo) {
    await notifyLabelProblem({ orderId: Number.isInteger(id) ? id : null, title: `Pedido ${Number.isInteger(id) ? id : ""} pago não foi para o Bling`, lines: ["O aviso da Appmax veio sem CPF, endereço ou itens válidos. Crie o pedido à mão no Bling."] });
    return "aviso sem dados suficientes";
  }
  try {
    const ja = await bling<{ data?: { id: number }[] }>("GET", `/pedidos/vendas?numerosLojas[]=${encodeURIComponent(corpo.numeroLoja)}`);
    if (ja.data?.length) return "já existe no Bling";
    const criado = await bling<{ data?: { id?: number } }>("POST", "/pedidos/vendas", corpo);
    const nota = await emitirNotaDoPedido(criado.data?.id, id);
    return `enviado; ${nota}`;
  } catch (e) {
    const msg = (e as Error).message;
    await notifyLabelProblem({ orderId: id, title: `Pedido ${id} pago não foi para o Bling`, lines: [`Erro: ${msg}`, "", "Crie o pedido à mão no Bling (Vendas > Pedidos de venda) com os dados da Appmax."] });
    return `falhou: ${msg.slice(0, 200)}`;
  }
}

/** Versão antiga (lê o pedido relido na API da Appmax). Fica só por compatibilidade. */
export async function sendPaidOrder(order: AppmaxOrder) {
  if (!(await blingEnabled())) return "bling desligado";
  const o = order.data.order as AppmaxOrder["data"]["order"] & Loose;
  const c = o.customer;
  if (!c || !o.products?.length) return "pedido da Appmax sem cliente ou itens: mapeamento a confirmar";
  const a = c.address ?? {};
  await bling("POST", "/pedidos/vendas", {
    numeroLoja: String(o.id),
    ...(env("BLING_LOJA_ID") ? { loja: { id: Number(env("BLING_LOJA_ID")) } } : {}),
    observacoes: "Origem: site Vonix Hair (vonixhair.com) | Pedido Appmax " + o.id,
    data: new Date().toISOString().slice(0, 10),
    contato: { nome: `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim(), tipoPessoa: "F", numeroDocumento: c.document_number, email: c.email, celular: c.phone },
    itens: o.products.map((p) => ({ codigo: p.sku, descricao: p.name, unidade: "UN", quantidade: p.quantity, valor: p.unit_value })),
    desconto: { valor: o.discount_value ?? 0, unidade: "REAL" },
    transporte: {
      fretePorConta: 0,
      frete: o.shipping_value ?? 0,
      etiqueta: { nome: `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim(), endereco: a.street, numero: a.number, complemento: a.complement, bairro: a.district, municipio: a.city, uf: a.state, cep: a.postcode },
    },
  });
  return "enviado";
}

export type PainelOrder = { id: number; numero: number; data: string; total: number; cliente: string; situacao: string; canal: string };

/**
 * Loja ligada ao Bling, que a API v3 chama de canal de venda: a descrição que o dono deu,
 * o tipo (Shopee, TikTokShop...) e a situação (1 habilitada, 2 desabilitada).
 */
type CanalBling = { descricao?: string; tipo?: string; situacao?: number };

/** Nome do canal a partir da loja do Bling (Shopee, TikTok Shop, Magalu, site...). Marketplace vem antes do nome da marca. */
function canalDe(loja: CanalBling | undefined, id: number | undefined) {
  const texto = `${loja?.descricao ?? ""} ${loja?.tipo ?? ""}`;
  if (/shopee/i.test(texto)) return "Shopee";
  if (/tik\s*tok/i.test(texto)) return "TikTok Shop";
  if (/magalu|magazine/i.test(texto)) return "Magalu";
  if (/mercado\s*livre/i.test(texto)) return "Mercado Livre";
  if (/you\s*shop/i.test(texto)) return "YouShop";
  if (id && String(id) === env("BLING_LOJA_ID")) return "Site Vonix";
  if (/site|vonix|e-?commerce|loja virtual|appmax/i.test(texto)) return "Site Vonix";
  return loja?.descricao?.trim() || (id ? `Loja ${id}` : "Sem loja");
}

/** As lojas mudam pouco: a lista fica guardada por 1 hora. */
const CANAIS_MS = 60 * 60_000;
let canaisGuardados: { at: number; canais: Map<number, CanalBling> } | null = null;
let canaisAviso = "";
let canaisSemPermissao = false;
/** Motivo de as lojas aparecerem só pelo número, para a tela Integrações ("" quando o nome foi lido). */
export const avisoCanaisBling = () => canaisAviso;
/** true quando o Bling recusou a lista de lojas por falta de permissão: a tela mostra o botão Conectar Bling. */
export const faltaPermissaoCanaisBling = () => canaisSemPermissao;
/** Nome das lojas habilitadas no Bling (Shopee, TikTok Shop...), da última lista lida. Vazio quando o Bling não deixou ler. */
export const lojasLigadasBling = (): string[] =>
  [...(canaisGuardados?.canais ?? [])].filter(([, c]) => c.situacao !== 2).map(([id, c]) => canalDe(c, id));

/**
 * Depois de autorizar de novo, o token novo fica no banco, mas esta instância ainda guarda o antigo na memória.
 * Troca pelo do banco quando ele mudou. Não renova o token aqui, para não girar a chave a cada recusa.
 */
async function pegarTokenNovoDoBanco(): Promise<boolean> {
  const salvo = await lerTokenBling();
  if (!salvo?.access || salvo.access === cached?.token || salvo.expiraEm <= Date.now() + 60_000) return false;
  cached = { token: salvo.access, expiresAt: salvo.expiraEm };
  return true;
}

async function lerCanais(): Promise<Map<number, CanalBling>> {
  const canais = new Map<number, CanalBling>();
  for (let pagina = 1; pagina <= 3; pagina++) {
    const r = await bling<{ data?: ({ id: number } & CanalBling)[] }>("GET", `/canais-venda?pagina=${pagina}&limite=100`);
    const rows = r.data ?? [];
    for (const c of rows) canais.set(c.id, c);
    if (rows.length < 100) break;
  }
  return canais;
}

let lendoCanais: Promise<Map<number, CanalBling>> | null = null;

/** Lojas ligadas ao Bling (GET /canais-venda). Se o Bling não deixar ler, os pedidos seguem com a loja pelo número. */
async function canaisDeVenda(): Promise<Map<number, CanalBling>> {
  if (canaisGuardados && Date.now() - canaisGuardados.at < CANAIS_MS) return canaisGuardados.canais;
  // Integrações e Shopee pedem a lista ao mesmo tempo: as duas esperam a mesma consulta.
  lendoCanais ??= buscarCanais().finally(() => (lendoCanais = null));
  return lendoCanais;
}

async function buscarCanais(): Promise<Map<number, CanalBling>> {
  try {
    let canais: Map<number, CanalBling>;
    try {
      canais = await lerCanais();
    } catch (e) {
      if (!/ 403:/.test((e as Error).message) || !(await pegarTokenNovoDoBanco())) throw e;
      canais = await lerCanais();
    }
    canaisGuardados = { at: Date.now(), canais };
    canaisAviso = "";
    canaisSemPermissao = false;
    return canais;
  } catch (e) {
    const msg = (e as Error).message;
    console.error("[bling] canais de venda", msg.slice(0, 300));
    // Lista vencida não vale mais: as lojas ficam só pelo número até o Bling deixar ler de novo.
    canaisGuardados = null;
    canaisSemPermissao = / 403:/.test(msg);
    canaisAviso = canaisSemPermissao
      ? "O nome das lojas não aparece porque o app do Bling não tem a permissão Canais de venda. Marque essa permissão no app do Bling e clique em Conectar Bling."
      : "Não consegui ler o nome das lojas no Bling agora.";
    return new Map();
  }
}

/** Pedidos de venda dos últimos `days` dias, de todas as lojas ligadas ao Bling, com o canal de cada um. */
export async function listOrders(days: number): Promise<PainelOrder[]> {
  const canais = await canaisDeVenda();
  const fim = new Date();
  const ini = new Date(fim.getTime() - days * 86_400_000);
  const dia = (d: Date) => d.toISOString().slice(0, 10);
  const out: PainelOrder[] = [];
  for (let pagina = 1; pagina <= 5; pagina++) {
    const r = await bling<{ data?: { id: number; numero: number; data: string; total: number; contato?: { nome?: string }; situacao?: { valor?: number }; loja?: { id?: number } }[] }>(
      "GET",
      `/pedidos/vendas?pagina=${pagina}&limite=100&dataInicial=${dia(ini)}&dataFinal=${dia(fim)}`,
    );
    const rows = r.data ?? [];
    for (const p of rows) {
      out.push({ id: p.id, numero: p.numero, data: p.data, total: p.total, cliente: p.contato?.nome ?? "", situacao: String(p.situacao?.valor ?? ""), canal: canalDe(canais.get(p.loja?.id ?? 0), p.loja?.id) });
    }
    if (rows.length < 100) break;
  }
  return out;
}

/**
 * Situações padrão dos pedidos de venda: os mesmos números em toda conta do Bling.
 * As situações que o dono cria têm outros números e aparecem como "Outra situação".
 */
const SITUACOES_PEDIDO: Record<number, string> = { 6: "Em aberto", 9: "Atendido", 12: "Cancelado", 15: "Em andamento" };

/** Pedido de uma loja ligada ao Bling (Shopee...), para o Dashboard e a tela Vendas. Sem dado do cliente. */
export type PedidoDaLoja = {
  id: number;
  numero: number;
  /** Número do pedido na própria loja (na Shopee, o que aparece no app dela). */
  numeroLoja: string;
  data: string;
  total: number;
  situacao: string;
  cancelado: boolean;
  /**
   * Pedido de R$ 0,00: amostra grátis. Na TikTok Shop, cada amostra pedida por um criador vira um pedido sem valor
   * (no Bling, com a observação interna "Pedido de amostra"). Não é venda.
   */
  amostra: boolean;
};

/**
 * Pedidos de uma loja ("Shopee", "TikTok Shop"...) entre dois dias AAAA-MM-DD, inclusive, do mais novo ao mais antigo.
 * null quando a loja não está na lista de lojas do Bling, ou quando o Bling não deixou ler essa lista.
 */
export async function pedidosDaLoja(loja: string, desde: string, ate: string): Promise<PedidoDaLoja[] | null> {
  const canais = await canaisDeVenda();
  const ids = [...canais].filter(([id, c]) => canalDe(c, id) === loja).map(([id]) => id);
  if (!ids.length) return null;
  const out: PedidoDaLoja[] = [];
  for (const idLoja of ids) {
    for (let pagina = 1; pagina <= 10; pagina++) {
      const r = await bling<{ data?: { id: number; numero: number; numeroLoja?: string; data: string; total?: number; situacao?: { id?: number; valor?: number } }[] }>(
        "GET",
        `/pedidos/vendas?pagina=${pagina}&limite=100&idLoja=${idLoja}&dataInicial=${desde}&dataFinal=${ate}`,
      );
      const rows = r.data ?? [];
      for (const p of rows) {
        // Cancelado é a situação 12, que o Bling também marca com valor 2.
        const cancelado = p.situacao?.id === 12 || p.situacao?.valor === 2;
        const total = p.total ?? 0;
        out.push({
          id: p.id,
          numero: p.numero,
          numeroLoja: p.numeroLoja ?? "",
          data: p.data,
          total,
          situacao: cancelado ? "Cancelado" : (SITUACOES_PEDIDO[p.situacao?.id ?? 0] ?? "Outra situação"),
          cancelado,
          amostra: total <= 0,
        });
      }
      if (rows.length < 100) break;
    }
  }
  return out.sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero);
}

/** Itens de um pedido (código, nome e quantidade), para o número de vendidos. Nenhum dado do cliente sai daqui. */
export async function itensDoPedido(id: number): Promise<{ codigo: string; nome: string; quantidade: number }[]> {
  const r = await bling<{ data?: { itens?: { codigo?: string; descricao?: string; quantidade?: number }[] } }>("GET", `/pedidos/vendas/${id}`);
  return (r.data?.itens ?? []).map((i) => ({ codigo: i.codigo ?? "", nome: i.descricao ?? "", quantidade: i.quantidade ?? 0 }));
}

export type PedidoDetalhe = {
  cliente: string; documento: string; email: string; telefone: string;
  endereco: string; frete: number; desconto: number; observacoes: string;
  itens: { descricao: string; quantidade: number; valor: number; custo: number }[];
  custoTotal: number; lucro: number;
};

const custos = new Map<number, number>();
/** Preço de custo (o que a Vonix paga) do produto no cadastro do Bling; 0 quando não está cadastrado. */
async function custoDoProduto(id: number | undefined) {
  if (!id) return 0;
  const hit = custos.get(id);
  if (hit !== undefined) return hit;
  let custo = 0;
  try {
    const r = await bling<{ data?: { precoCusto?: number; fornecedor?: { precoCusto?: number; precoCompra?: number } } }>("GET", `/produtos/${id}`);
    custo = r.data?.fornecedor?.precoCusto || r.data?.precoCusto || r.data?.fornecedor?.precoCompra || 0;
  } catch (e) {
    console.error("[bling] produto", e);
  }
  custos.set(id, custo);
  return custo;
}

/** Detalhe de um pedido: dados do cliente (telefone, e-mail, CPF), endereço de entrega e itens. */
export async function getOrderDetail(id: number): Promise<PedidoDetalhe> {
  type Addr = { endereco?: string; numero?: string; complemento?: string; bairro?: string; cep?: string; municipio?: string; uf?: string };
  const p = (await bling<{
    data: {
      contato?: { id?: number; nome?: string; numeroDocumento?: string };
      itens?: { descricao?: string; quantidade?: number; valor?: number; produto?: { id?: number } }[];
      transporte?: { frete?: number; etiqueta?: Addr & { nome?: string } };
      desconto?: { valor?: number };
      observacoes?: string;
    };
  }>("GET", `/pedidos/vendas/${id}`)).data;
  let c: { email?: string; telefone?: string; celular?: string; endereco?: { geral?: Addr } } = {};
  if (p.contato?.id) {
    try {
      c = (await bling<{ data: typeof c }>("GET", `/contatos/${p.contato.id}`)).data;
    } catch (e) {
      console.error("[bling] contato", e);
    }
  }
  const a: Addr = p.transporte?.etiqueta?.endereco ? p.transporte.etiqueta : (c.endereco?.geral ?? {});
  const endereco = [a.endereco && `${a.endereco}${a.numero ? ", " + a.numero : ""}`, a.complemento, a.bairro, [a.municipio, a.uf].filter(Boolean).join(" - "), a.cep && `CEP ${a.cep}`].filter(Boolean).join(" · ");
  const itens = [];
  for (const i of p.itens ?? []) itens.push({ descricao: i.descricao ?? "", quantidade: i.quantidade ?? 0, valor: i.valor ?? 0, custo: await custoDoProduto(i.produto?.id) });
  const custoTotal = itens.reduce((s, i) => s + i.custo * i.quantidade, 0);
  const vendido = itens.reduce((s, i) => s + i.valor * i.quantidade, 0) - (p.desconto?.valor ?? 0);
  return {
    cliente: p.contato?.nome ?? "",
    documento: p.contato?.numeroDocumento ?? "",
    email: c.email ?? "",
    telefone: c.celular || c.telefone || "",
    endereco,
    frete: p.transporte?.frete ?? 0,
    desconto: p.desconto?.valor ?? 0,
    observacoes: p.observacoes ?? "",
    itens,
    custoTotal,
    lucro: vendido - custoTotal,
  };
}
