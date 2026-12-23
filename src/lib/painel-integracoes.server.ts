import * as bling from "./bling.server";
import { env } from "./env.server";
import { melhorEnvio } from "./melhorenvio.server";
import { balanceWarning, brl, parseBalance } from "./shipping-label";

/**
 * Situação real das ligações para a tela Integrações do /jornada. Só leitura.
 * Nunca devolve valor de chave: só se existe, o saldo e a contagem de pedidos.
 */
export type Ligacao = { estado: "ok" | "erro" | "parte" | "nao"; texto: string; autorizar?: boolean };
/** Marketplaces com cartão próprio na tela. Os pedidos deles chegam pelo Bling. */
export type LojaPeloBling = "TikTok Shop" | "Shopee" | "YouShop" | "Mercado Livre";
const LOJAS_PELO_BLING: LojaPeloBling[] = ["TikTok Shop", "Shopee", "YouShop", "Mercado Livre"];
export type Ligacoes = {
  melhorEnvio: Ligacao;
  bling: Ligacao;
  lojas: Record<LojaPeloBling, Ligacao>;
  capi: Ligacao;
  email: Ligacao;
};

/** A tela relê a cada 30 s; as consultas de fora são feitas no máximo a cada 5 minutos. */
const CACHE_MS = 5 * 60_000;
let guardado: { at: number; valor: Promise<Ligacoes> } | null = null;
export const limparLigacoes = () => (guardado = null);

const comPrazo = <T>(p: Promise<T>, ms: number) =>
  Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("demorou demais")), ms).unref?.()),
  ]);

async function lerMelhorEnvio(): Promise<Ligacao> {
  if (!env("MELHORENVIO_TOKEN"))
    return { estado: "nao", texto: "Falta a chave nos Secrets da loja." };
  try {
    const saldo = parseBalance(
      await comPrazo(melhorEnvio<unknown>("GET", "/api/v2/me/balance"), 5000),
    );
    if (!saldo) throw new Error("saldo em formato desconhecido");
    const aviso = balanceWarning(saldo, Number(env("MELHORENVIO_MIN_BALANCE", "40")));
    return aviso
      ? { estado: "erro", texto: aviso }
      : { estado: "ok", texto: `Saldo para etiquetas: ${brl(saldo.balance)}.` };
  } catch (e) {
    console.error("[integracoes] melhor envio", (e as Error).message.slice(0, 200));
    return { estado: "parte", texto: "Chave cadastrada, mas não consegui ler o saldo agora." };
  }
}

const todasAsLojas = (texto: string) =>
  Object.fromEntries(
    LOJAS_PELO_BLING.map((nome): [LojaPeloBling, Ligacao] => [nome, { estado: "nao", texto }]),
  ) as Record<LojaPeloBling, Ligacao>;

/** Cartão de cada marketplace: conectado quando tem pedido pelo Bling ou está habilitado lá. */
function lojasPeloBling(porCanal: Map<string, number>, ligadas: string[]) {
  return Object.fromEntries(
    LOJAS_PELO_BLING.map((nome): [LojaPeloBling, Ligacao] => {
      const n = porCanal.get(nome) ?? 0;
      if (n) return [nome, { estado: "ok", texto: `Pedidos pelo Bling: ${n} em 7 dias.` }];
      if (ligadas.includes(nome))
        return [nome, { estado: "ok", texto: "Ligada no Bling. Nenhum pedido nos últimos 7 dias." }];
      return [
        nome,
        {
          estado: "nao",
          texto: ligadas.length
            ? "Não está ligada no Bling. Ligue a loja no Bling e os pedidos aparecem aqui."
            : "Os pedidos chegam pelo Bling quando a loja está ligada lá.",
        },
      ];
    }),
  ) as Record<LojaPeloBling, Ligacao>;
}

async function lerBling(): Promise<{ bling: Ligacao; lojas: Record<LojaPeloBling, Ligacao> }> {
  if (!(await bling.blingEnabled()))
    return {
      bling: {
        estado: "nao",
        texto: bling.blingTemApp()
          ? "Traz os pedidos de Shopee, TikTok Shop, Mercado Livre e Magalu. Falta só autorizar."
          : "Falta BLING_CLIENT_ID e BLING_CLIENT_SECRET nos Secrets.",
        autorizar: bling.blingTemApp(),
      },
      lojas: todasAsLojas("Os pedidos chegam pelo Bling. Conecte o Bling primeiro."),
    };
  try {
    const pedidos = await comPrazo(bling.listOrders(7), 8000);
    const canais = new Map<string, number>();
    for (const p of pedidos) canais.set(p.canal, (canais.get(p.canal) ?? 0) + 1);
    const resumo = [...canais].map(([nome, n]) => `${nome} ${n}`).join(", ");
    const aviso = bling.avisoCanaisBling();
    return {
      bling: {
        estado: "ok",
        texto:
          (pedidos.length
            ? `${pedidos.length} pedido(s) em 7 dias: ${resumo}.`
            : "Ligado. Nenhum pedido nos últimos 7 dias.") + (aviso ? ` ${aviso}` : ""),
        // Permissão nova no app do Bling só vale depois de autorizar de novo.
        ...(bling.faltaPermissaoCanaisBling() ? { autorizar: true } : {}),
      },
      lojas: lojasPeloBling(canais, bling.lojasLigadasBling()),
    };
  } catch (e) {
    console.error("[integracoes] bling", (e as Error).message.slice(0, 200));
    return {
      bling: { estado: "erro", texto: "Chaves cadastradas, mas o Bling recusou ou não respondeu.", autorizar: true },
      lojas: todasAsLojas("Os pedidos chegam pelo Bling, que não respondeu agora."),
    };
  }
}

async function ler(): Promise<Ligacoes> {
  const [me, bl] = await Promise.all([lerMelhorEnvio(), lerBling()]);
  return {
    melhorEnvio: me,
    bling: bl.bling,
    lojas: bl.lojas,
    capi: env("META_CAPI_TOKEN")
      ? {
          estado: "parte",
          texto: "Chave de envio cadastrada. A entrega se confere no Gerenciador de Eventos.",
        }
      : { estado: "nao", texto: "Falta META_CAPI_TOKEN: a compra pelo servidor não é enviada." },
    email:
      env("RESEND_API_KEY") && (env("LABEL_ALERT_FROM") || env("AFFILIATE_FROM_EMAIL"))
        ? {
            estado: "parte",
            texto: "Chave e remetente cadastrados. Entrega não conferida pelo painel.",
          }
        : { estado: "nao", texto: "Sem ela, problema de etiqueta só aparece no registro do site." },
  };
}

export function lerLigacoes(): Promise<Ligacoes> {
  if (!guardado || Date.now() - guardado.at > CACHE_MS) guardado = { at: Date.now(), valor: ler() };
  return guardado.valor;
}
