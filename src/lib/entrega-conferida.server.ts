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

/** Chamar ao criar o pedido. Nunca derruba a venda. */
export async function guardarEntrega(pedido: number, e: Entrega) {
  if (!bancoLigado()) return;
  try {
    await banco("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        nome: `entrega-${pedido}`,
        dados: { resumo: resumoDaEntrega(pedido, e) },
        atualizado_em: new Date().toISOString(),
      }),
    });
    const antes = encodeURIComponent(new Date(Date.now() - GUARDA).toISOString());
    await banco(`loja_ligacoes?nome=like.entrega-*&atualizado_em=lt.${antes}`, { method: "DELETE" });
  } catch (err) {
    console.error("[entrega]", (err as Error).message.slice(0, 60));
  }
}

/** Motivo para não comprar a etiqueta, ou vazio quando o endereço é o do checkout. */
export async function motivoParaNaoComprar(pedido: number, e: Entrega): Promise<string> {
  if (!bancoLigado()) return "Endereço não conferido: banco desligado";
  try {
    const [linha] = ((await banco(`loja_ligacoes?nome=eq.entrega-${pedido}&select=dados&limit=1`)) ??
      []) as { dados?: { resumo?: string } }[];
    if (!linha?.dados?.resumo) return "Endereço não conferido: pedido sem registro no checkout do site";
    return linha.dados.resumo === resumoDaEntrega(pedido, e)
      ? ""
      : "Endereço do aviso é diferente do digitado no checkout (pode ser aviso falso)";
  } catch (err) {
    console.error("[entrega]", (err as Error).message.slice(0, 60));
    return "Endereço não conferido: banco fora do ar";
  }
}
