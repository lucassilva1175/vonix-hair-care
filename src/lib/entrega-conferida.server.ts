import { createHmac } from "node:crypto";
import { env } from "./env.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/**
 * O aviso "Pedido pago" da Appmax não tem assinatura: qualquer um pode mandar um falso com outro endereço.
 * Por isso o checkout guarda um resumo embaralhado da entrega de cada pedido (tabela loja_ligacoes,
 * supabase/bling.sql) e a etiqueta só é comprada se o endereço do aviso bater com ele.
 * Sem registro ou com o banco fora do ar, não compra: o dono recebe o aviso e cria o envio à mão.
 */
export type Entrega = { cpf: string; cep: string; rua: string; numero: string };

/** Boleto pode demorar; depois disso o registro é apagado. */
const GUARDA = 60 * 86_400_000;

const bancoLigado = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));

async function banco(caminho: string, init: RequestInit = {}) {
  const chave = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1/${caminho}`, {
    ...init,
    headers: {
      ...cabecalhosDoBanco(chave),
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  const texto = await r.text();
  return texto ? (JSON.parse(texto) as unknown) : undefined;
}

/** Ignora maiúsculas, acentos, espaços e pontuação. */
const limpo = (v: string) =>
  v
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export const resumoDaEntrega = (pedido: number, e: Entrega) =>
  createHmac("sha256", env("SUPABASE_SERVICE_ROLE_KEY"))
    .update(
      [
        "entrega",
        pedido,
        e.cpf.replace(/\D/g, ""),
        e.cep.replace(/\D/g, ""),
        // Só o começo da rua: a Appmax pode cortar um nome muito comprido.
        limpo(e.rua).slice(0, 30),
        limpo(e.numero),
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 32);

/** Um pedaço de cada campo, embaralhado: só serve para dizer QUAL campo não bateu (nunca guarda o valor). */
const NOMES = ["cpf", "cep", "rua", "numero"] as const;
const pedacos = (pedido: number, e: Entrega): Record<(typeof NOMES)[number], string> => {
  const h = (nome: string, v: string) => createHmac("sha256", env("SUPABASE_SERVICE_ROLE_KEY")).update(`${nome}|${pedido}|${v}`).digest("hex").slice(0, 8);
  return {
    cpf: h("cpf", e.cpf.replace(/\D/g, "")),
    cep: h("cep", e.cep.replace(/\D/g, "")),
    rua: h("rua", limpo(e.rua).slice(0, 30)),
    numero: h("numero", limpo(e.numero)),
  };
};

/**
 * Anota o que aconteceu com a etiqueta de cada pedido pago (tabela loja_ligacoes, linha `etiqueta-<pedido>`),
 * para o dono e o suporte verem o motivo sem depender de e-mail ou de log. Nunca guarda dado do cliente. Nunca derruba nada.
 */
export async function registrarEtiqueta(pedido: number, estado: string, motivo: string, evento: string, prefixo = "etiqueta") {
  if (!bancoLigado()) return;
  try {
    await banco("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        nome: `${prefixo}-${pedido}`,
        dados: { estado, motivo: motivo.slice(0, 300), evento },
        atualizado_em: new Date().toISOString(),
      }),
    });
  } catch (err) {
    console.error("[etiqueta] não anotou", (err as Error).message.slice(0, 60));
  }
}

export type ItemDoPedido = { nome: string; quantidade: number };
const itensLimpos = (itens: ItemDoPedido[]) => itens.map((i) => `${i.quantidade}|${limpo(i.nome)}`).sort();
/** Mesma lista de itens. A Appmax pode cortar um nome comprido, então vale um nome ser o começo do outro. */
const mesmosItens = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, n) => x.startsWith(b[n]!) || b[n]!.startsWith(x));

/** Chamar ao criar o pedido, com os itens como foram para a Appmax. Nunca derruba a venda. */
export async function guardarEntrega(pedido: number, e: Entrega, itens: ItemDoPedido[] = []) {
  if (!bancoLigado()) return;
  try {
    await banco("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        nome: `entrega-${pedido}`,
        dados: { resumo: resumoDaEntrega(pedido, e), campos: pedacos(pedido, e), ...(itens.length ? { itens: itensLimpos(itens) } : {}) },
        atualizado_em: new Date().toISOString(),
      }),
    });
    const antes = encodeURIComponent(new Date(Date.now() - GUARDA).toISOString());
    await banco(`loja_ligacoes?nome=like.entrega-*&atualizado_em=lt.${antes}`, { method: "DELETE" });
    await banco(`loja_ligacoes?nome=like.etiqueta-*&atualizado_em=lt.${antes}`, { method: "DELETE" });
  } catch (err) {
    console.error("[entrega]", (err as Error).message.slice(0, 60));
  }
}

/**
 * O aviso traz os mesmos itens que o checkout mandou? Só devolve false quando os dois são conhecidos e não batem
 * (aviso falso com produto a mais, por exemplo). Pedido antigo, sem os itens guardados, ou banco fora do ar: true.
 */
export async function itensConferem(pedido: number, itens: ItemDoPedido[]): Promise<boolean> {
  if (!bancoLigado()) return true;
  try {
    const [linha] = ((await banco(`loja_ligacoes?nome=eq.entrega-${pedido}&select=dados&limit=1`)) ??
      []) as { dados?: { itens?: string[] } }[];
    const guardados = linha?.dados?.itens;
    return !guardados?.length || mesmosItens([...guardados].sort(), itensLimpos(itens));
  } catch (err) {
    console.error("[entrega] itens", (err as Error).message.slice(0, 60));
    return true;
  }
}

/** Motivo para não comprar a etiqueta, ou vazio quando o endereço é o do checkout. */
export async function motivoParaNaoComprar(pedido: number, e: Entrega): Promise<string> {
  if (!bancoLigado()) return "Endereço não conferido: banco desligado";
  try {
    const [linha] = ((await banco(`loja_ligacoes?nome=eq.entrega-${pedido}&select=dados&limit=1`)) ??
      []) as { dados?: { resumo?: string; campos?: Record<string, string> } }[];
    if (!linha?.dados?.resumo) return "Endereço não conferido: pedido sem registro no checkout do site";
    if (linha.dados.resumo === resumoDaEntrega(pedido, e)) return "";
    const agora = pedacos(pedido, e);
    const guardado = linha.dados.campos;
    const diferentes = guardado ? NOMES.filter((n) => guardado[n] !== agora[n]) : [];
    return `Endereço do aviso é diferente do digitado no checkout (pode ser aviso falso)${diferentes.length ? `. Campo(s) diferente(s): ${diferentes.join(", ")}` : ""}`;
  } catch (err) {
    console.error("[entrega]", (err as Error).message.slice(0, 60));
    return "Endereço não conferido: banco fora do ar";
  }
}
