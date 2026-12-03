/**
 * Leitura do aviso de venda (webhook) no formato "YouShop".
 * Base: exemplo do "Testar webhook" no guia oficial, que mostra products[] e order{code,status,amount,paymentMethod,...}.
 * Os nomes dos demais campos (evento, utm, comprador, rastreio) não aparecem no guia: são procurados no corpo todo
 * e precisam ser conferidos com o primeiro "Testar webhook" real.
 * Nada de nome, e-mail, telefone, CPF ou endereço sai daqui, só um resumo embaralhado (hash) do comprador.
 */
import { VISITOR_TAG } from "@/lib/jornada";

export type TipoAviso = "checkout_iniciado" | "carrinho_abandonado" | "pix_gerado" | "pago" | "rastreio" | "cancelado" | "outro";

export type Aviso = {
  tipo: TipoAviso;
  pedido: string | null;
  visitante: string | null;
  valor: number | null;
  forma: string | null;
  itens: { nome: string; quantidade: number }[];
  utm: Record<string, string>;
  /** CPF ou e-mail do comprador, só para virar hash no servidor. Nunca gravar nem registrar em log. */
  chaveComprador: string | null;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const texto = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const plano = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

function percorrer(v: unknown, visita: (chave: string, valor: unknown) => void, nivel = 0) {
  if (!v || typeof v !== "object" || nivel > 6) return;
  for (const [k, filho] of Object.entries(v as Obj)) {
    visita(k, filho);
    percorrer(filho, visita, nivel + 1);
  }
}

export function classificar(evento: string, status: string, forma: string, temRastreio: boolean): TipoAviso {
  const e = plano(evento);
  const s = plano(status);
  if (/abandon/.test(e)) return "carrinho_abandonado";
  if (/(iniciou|init).*checkout|checkout.*(iniciad|started|init)/.test(e)) return "checkout_iniciado";
  if (/rastre|tracking/.test(e)) return "rastreio";
  if (/cancel|refund|estorn|reembols|chargeback/.test(`${e} ${s}`)) return "cancelado";
  if (/pix (gerado|generated|created)|waiting pix/.test(e)) return "pix_gerado";
  if (/\b(pago|paid)\b/.test(e)) return "pago";
  if (temRastreio) return "rastreio";
  if (/\b(paid|pago|approved|aprovado)\b/.test(s)) return "pago";
  if (/pix/.test(plano(forma)) && /waiting|pending|pendente|aguardando|created|generated/.test(s)) return "pix_gerado";
  if (/abandon/.test(s)) return "carrinho_abandonado";
  return "outro";
}

export function lerAviso(corpo: unknown): Aviso | null {
  const raiz = obj(corpo);
  if (!Object.keys(raiz).length) return null;
  const order = obj(raiz["order"]);

  const utm: Record<string, string> = {};
  let visitante: string | null = null;
  let rastreio = false;
  percorrer(raiz, (chave, valor) => {
    const m = /^utm[_-]?(source|medium|campaign|content|term)$/i.exec(chave);
    if (m && typeof valor === "string" && valor && !valor.includes("@")) utm[`utm_${m[1]!.toLowerCase()}`] ??= valor.slice(0, 140);
    if (/^utm$/i.test(chave)) {
      for (const [k, v] of Object.entries(obj(valor))) {
        if (/^(source|medium|campaign|content|term)$/i.test(k) && typeof v === "string" && v && !v.includes("@"))
          utm[`utm_${k.toLowerCase()}`] ??= v.slice(0, 140);
      }
    }
    if (/^(tracking(code|number)?|rastreio|codigorastreio)$/i.test(chave) && typeof valor === "string" && valor) rastreio = true;
    if (!visitante && typeof valor === "string") visitante = VISITOR_TAG.exec(valor)?.[1] ?? null;
  });
  if (utm["utm_term"]) {
    const limpo = utm["utm_term"].replace(/~?vx_[a-z0-9]{16}/g, "");
    if (limpo) utm["utm_term"] = limpo;
    else delete utm["utm_term"];
  }

  const comprador = obj(raiz["customer"] ?? raiz["client"] ?? raiz["buyer"] ?? raiz["lead"] ?? order["customer"]);
  const doc = texto(comprador["document"] ?? comprador["cpf"] ?? comprador["documentNumber"], 40).replace(/\D/g, "");
  const email = texto(comprador["email"], 160).toLowerCase();

  const codigo = texto(order["code"], 40).toUpperCase();
  const forma = texto(order["paymentMethod"], 30);
  const valor = Number(String(order["amount"] ?? "").replace(",", "."));
  const itens = (Array.isArray(raiz["products"]) ? (raiz["products"] as unknown[]) : []).slice(0, 20).map((p) => ({
    nome: texto(obj(p)["name"], 120),
    quantidade: Math.max(1, Math.min(999, Math.round(Number(obj(p)["quantity"]) || 1))),
  }));

  return {
    tipo: classificar(
      texto(raiz["event"] ?? raiz["eventType"] ?? raiz["type"] ?? raiz["trigger"], 60),
      texto(order["status"], 40),
      forma,
      rastreio,
    ),
    pedido: /^[A-Z0-9_-]{4,40}$/.test(codigo) ? codigo : null,
    visitante,
    valor: Number.isFinite(valor) && valor > 0 && valor < 1_000_000 ? valor : null,
    forma: forma || null,
    itens: itens.filter((i) => i.nome),
    utm,
    chaveComprador: doc.length >= 11 ? `doc:${doc}` : email.includes("@") ? `email:${email}` : null,
  };
}

const PESO: Record<string, number> = { outro: 0, checkout_iniciado: 1, carrinho_abandonado: 2, pix_gerado: 3, pago: 4, cancelado: 5 };

/** Avisos podem chegar fora de ordem ou repetidos: a situação do pedido só anda para a frente. */
export function situacaoDoPedido(atual: string | null, novo: TipoAviso): string {
  // Código de rastreio quer dizer pedido pago e já despachado.
  const alvo = novo === "rastreio" ? "pago" : novo;
  if (!atual) return alvo;
  return (PESO[alvo] ?? 0) > (PESO[atual] ?? 0) ? alvo : atual;
}
