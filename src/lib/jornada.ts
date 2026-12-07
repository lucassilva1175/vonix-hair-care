import { isAffiliateDocumentPath } from "@/lib/affiliate-document-privacy";

/**
 * Passos do cliente na loja, guardados no banco da própria Vonix, sem depender da Meta.
 * Só registra depois que a pessoa aceita o aviso. Os passos levam só um código sorteado; se a pessoa digitar
 * nome e WhatsApp no pagamento, o painel liga esse contato ao código (tabela separada). Na compra, o código vai no link da YouShop (utm_term) para ligar a venda aos passos.
 */
// "-3": o aceite passou a valer também para Meta, Google e Clarity; quem tinha aceitado o antigo responde de novo.
const CONSENT_KEY = "vonix-jornada-consentimento-3";
const CONSENT_ANTERIOR = "vonix-jornada-consentimento-2";
const CONSENT_ANTIGO = "vonix-jornada-consentimento";
const CODE_KEY = "vonix-jornada-codigo";
const CAMPAIGN_KEY = "vonix-jornada-origem";
export const JORNADA_EVENT = "vonix-jornada";
export const JORNADA_URL = "/api/public/jornada";
/** Marcado no aparelho de quem abre o painel: a equipe não entra nos números. */
export const EQUIPE_KEY = "vonix-jornada-equipe";
export const VISITOR_TAG = /vx_([a-z0-9]{16})/;

export const TIPOS_PASSO = [
  "pagina",
  "view_item",
  "add_to_cart",
  "view_cart",
  "begin_checkout",
  "add_shipping_info",
  "add_payment_info",
  "purchase",
  "saiu_para_pagamento",
  /** Só com ação da pessoa no checkout (abrir a tela e o frete automático não contam). */
  "preencheu_checkout",
  "escolheu_frete",
] as const;
export type TipoPasso = (typeof TIPOS_PASSO)[number];

export type Consentimento = "sim" | "nao" | null;

const read = (store: () => Storage, key: string): string | null => {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
};

const local = () => window.localStorage;
const session = () => window.sessionStorage;

/** A mesma pergunta para os scripts que rodam antes de a página montar: Meta, Google e Clarity só ligam com o "sim". */
export const consentCheckScript = `(function(){try{return window.localStorage.getItem('${CONSENT_KEY}')==='sim'}catch(e){return false}})()`;

export function consentimento(): Consentimento {
  if (typeof window === "undefined") return null;
  const v = read(local, CONSENT_KEY);
  if (v === "sim" || v === "nao") return v;
  // Quem já tinha recusado continua recusado.
  return read(local, CONSENT_ANTIGO) === "nao" || read(local, CONSENT_ANTERIOR) === "nao" ? "nao" : null;
}

/** Páginas internas (painéis) e do programa de afiliadas ficam fora. */
export const foraDaJornada = (pathname: string) =>
  isAffiliateDocumentPath(pathname) || /^\/(painel|jornada|admin)(\/|$)/.test(pathname);

function sortear(): string {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => abc[b % abc.length]).join("");
}

/** Código do visitante; só existe com o aceite. */
export function codigoVisitante(): string | null {
  if (consentimento() !== "sim") return null;
  const atual = read(local, CODE_KEY);
  if (atual && /^[a-z0-9]{16}$/.test(atual)) return atual;
  const novo = sortear();
  try {
    local().setItem(CODE_KEY, novo);
  } catch {
    return null;
  }
  return novo;
}

function enviar(body: Record<string, unknown>) {
  try {
    const json = JSON.stringify(body);
    if (navigator.sendBeacon?.(JORNADA_URL, new Blob([json], { type: "application/json" }))) return;
    void fetch(JORNADA_URL, { method: "POST", headers: { "content-type": "application/json" }, body: json, keepalive: true }).catch(
      () => undefined,
    );
  } catch {
    /* registrar passo nunca pode atrapalhar a loja */
  }
}

export function responderAviso(resposta: "sim" | "nao") {
  const codigoAntigo = read(local, CODE_KEY);
  try {
    local().setItem(CONSENT_KEY, resposta);
    if (resposta === "nao") {
      local().removeItem(CODE_KEY);
      session().removeItem(CAMPAIGN_KEY);
    }
  } catch {
    return;
  }
  // Recusar depois de ter aceitado apaga os passos guardados daquele código.
  if (resposta === "nao" && codigoAntigo) enviar({ visitante: codigoAntigo, apagar: true });
  window.dispatchEvent(new Event(JORNADA_EVENT));
  // Meta, Google e Clarity já ligados só saem da memória recarregando a página.
  const w = window as unknown as { __vonixTrk?: number; __vonixClarity?: number };
  if (resposta === "nao" && (w.__vonixTrk || w.__vonixClarity)) window.location.reload();
}

/** utm_ da chegada, guardada na aba para acompanhar os passos seguintes. */
function origem(): Record<string, string> {
  const utm: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(window.location.search)) {
    if (/^utm_(source|medium|campaign|content|term)$/.test(k) && v && !v.includes("@")) utm[k] = v.slice(0, 100);
  }
  try {
    if (Object.keys(utm).length) session().setItem(CAMPAIGN_KEY, JSON.stringify(utm));
    else return JSON.parse(session().getItem(CAMPAIGN_KEY) ?? "{}") as Record<string, string>;
  } catch {
    /* sem armazenamento: segue só com a URL */
  }
  return utm;
}

/** Produto visto antes de responder o aviso: fica só na memória da aba até a resposta. */
let aguardando: { caminho: string; params: Record<string, unknown> } | null = null;

/** Depois do aceite, registra o produto que já estava na tela, para o caminho não começar no carrinho. */
export function enviarPendente() {
  const p = aguardando;
  aguardando = null;
  if (p && p.caminho === window.location.pathname) registrarPasso("view_item", p.params);
}

export function registrarPasso(tipo: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || foraDaJornada(window.location.pathname)) return;
  if (!(TIPOS_PASSO as readonly string[]).includes(tipo)) return;
  if (read(local, EQUIPE_KEY) === "1") return;
  const visitante = codigoVisitante();
  if (!visitante) {
    // Sem resposta ainda: guarda só a origem na própria aba, para não perdê-la se a pessoa aceitar adiante.
    if (consentimento() === null) {
      origem();
      if (tipo === "view_item") aguardando = { caminho: window.location.pathname, params };
    }
    return;
  }
  const item = (params["items"] as { item_id?: string }[] | undefined)?.[0]?.item_id;
  const valor = params["value"];
  enviar({
    visitante,
    tipo,
    // Só o caminho: o que vem depois do "?" pode ter dado pessoal.
    caminho: window.location.pathname.slice(0, 120),
    ...(item ? { produto: item.slice(0, 90) } : {}),
    ...(typeof valor === "number" && Number.isFinite(valor) ? { valor } : {}),
    utm: origem(),
  });
}

/**
 * Acrescenta o código do visitante ao utm_term do link de pagamento, sem apagar o que o anúncio já pôs ali.
 * O código vai na frente: aparece na YouShop (venda > aba Tracking, campo term) e não se perde se o texto for cortado.
 */
export function marcarLink(href: string): string {
  const visitante = codigoVisitante();
  if (!visitante) return href;
  const url = new URL(href);
  const termo = (url.searchParams.get("utm_term") ?? "").replace(/vx_[a-z0-9]{16}~?/g, "");
  url.searchParams.set("utm_term", termo ? `vx_${visitante}~${termo}` : `vx_${visitante}`);
  return url.href;
}
