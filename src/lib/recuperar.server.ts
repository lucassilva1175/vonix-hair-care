import { env } from "./env.server";
import {
  foneLimpo,
  juntarPessoas,
  pedidosDoCaminho,
  type Contato,
  type PedidoNoCaminho,
  type Pessoa,
  type Situacao,
} from "./recuperar";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/** Tabela de supabase/recuperar.sql. Sem ela, nada é guardado e a loja segue normal. */
const GUARDA = 90 * 86_400_000;
const bancoLigado = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));

async function banco(caminho: string, init: RequestInit = {}) {
  const chave = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1/${caminho}`, {
    ...init,
    headers: {
      ...cabecalhosDoBanco(chave),
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(5000),
  });
  // Só o código: o corpo do erro pode repetir nome e telefone.
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  const texto = await r.text();
  return texto ? (JSON.parse(texto) as unknown) : undefined;
}

const antes = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString());
const apagarVencidos = () =>
  banco(`recuperar_vendas?atualizado_em=lt.${antes(GUARDA)}`, { method: "DELETE" });

export type NovoContato = {
  chave: string;
  pedido: string | null;
  nome: string;
  whatsapp: string;
  produto: string;
  valor: number | null;
  situacao: Situacao;
  motivo?: string;
  forma?: string;
  frete?: number | null;
  visitante?: string | null | undefined;
};

async function gravar(c: NovoContato) {
  const whatsapp = foneLimpo(c.whatsapp);
  if (!bancoLigado() || !whatsapp) return;
  const [ja] = ((await banco(
    `recuperar_vendas?chave=eq.${encodeURIComponent(c.chave)}&select=situacao,criado_em,visitante&limit=1`,
  )) ?? []) as Contato[];
  const agora = new Date().toISOString();
  await banco("recuperar_vendas?on_conflict=chave", {
    method: "POST",
    headers: { prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      ...c,
      whatsapp,
      nome: c.nome.trim().slice(0, 120),
      produto: c.produto.slice(0, 200),
      motivo: c.motivo ?? "",
      forma: c.forma ?? "",
      frete: c.frete ?? null,
      visitante: c.visitante ?? ja?.visitante ?? null,
      // Pedido pago não volta a pendente.
      situacao: ja?.situacao === "pago" ? "pago" : c.situacao,
      criado_em: ja?.criado_em ?? agora,
      atualizado_em: agora,
    }),
  });
}

/** Guardar o contato nunca pode atrasar nem derrubar o pagamento. */
export async function guardarContato(c: NovoContato, limite = 2000) {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    gravar(c).catch((e) => console.error("[recuperar]", (e as Error).message.slice(0, 60))),
    new Promise<void>((ok) => (relogio = setTimeout(ok, limite))),
  ]);
  clearTimeout(relogio);
}

/** Quem digitou nome e WhatsApp no checkout e ainda não gerou pedido. Uma linha por telefone. */
export async function guardarAbandono(c: {
  nome: string;
  whatsapp: string;
  produto: string;
  valor: number | null;
  visitante?: string | undefined;
}) {
  const fone = foneLimpo(c.whatsapp);
  if (!bancoLigado() || !fone) return;
  // Freio contra robô: no máximo 60 contatos novos ou mexidos a cada 10 minutos.
  const recentes = ((await banco(
    `recuperar_vendas?select=chave&pedido=is.null&atualizado_em=gte.${antes(600_000)}&limit=60`,
  )) ?? []) as unknown[];
  if (recentes.length >= 60) return;
  await apagarVencidos();
  await gravar({ ...c, chave: `ab-${fone}`, pedido: null, situacao: "checkout" });
}

/** A pessoa retirou o aceite: o contato deixa de apontar para os passos. */
export async function desligarVisitante(visitante: string) {
  if (!bancoLigado() || !/^[a-z0-9]{16}$/.test(visitante)) return;
  try {
    await banco(`recuperar_vendas?visitante=eq.${visitante}`, {
      method: "PATCH",
      body: JSON.stringify({ visitante: null }),
    });
  } catch (e) {
    console.error("[recuperar]", (e as Error).message.slice(0, 60));
  }
}

/** O aviso da Appmax (ou a conferência do pedido) disse que pagou ou recusou. */
export async function mudarSituacao(
  pedido: string,
  situacao: "pago" | "cartao_recusado",
  motivo = "",
) {
  if (!bancoLigado()) return;
  try {
    // Pago não volta atrás.
    const filtro = situacao === "pago" ? "" : "&situacao=neq.pago";
    await banco(`recuperar_vendas?chave=eq.${encodeURIComponent(pedido)}${filtro}`, {
      method: "PATCH",
      body: JSON.stringify({ situacao, motivo, atualizado_em: new Date().toISOString() }),
    });
  } catch (e) {
    console.error("[recuperar]", (e as Error).message.slice(0, 60));
  }
}

export type Recuperacao = { ligado: boolean; pessoas: Pessoa[]; pedidos: PedidoNoCaminho[] };

export async function lerRecuperacao(): Promise<Recuperacao> {
  if (!bancoLigado()) return { ligado: false, pessoas: [], pedidos: [] };
  try {
    await apagarVencidos();
    const linhas = ((await banco(
      "recuperar_vendas?select=*&order=atualizado_em.desc&limit=1000",
    )) ?? []) as Contato[];
    return { ligado: true, pessoas: juntarPessoas(linhas), pedidos: pedidosDoCaminho(linhas) };
  } catch (e) {
    console.error("[recuperar]", (e as Error).message.slice(0, 60));
    return { ligado: false, pessoas: [], pedidos: [] };
  }
}
