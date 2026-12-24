import { env } from "./env.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/**
 * Uma vez só por pedido no Bling. A Appmax manda vários avisos do mesmo pedido pago, às vezes no mesmo segundo,
 * e só um deles pode criar o pedido e a nota. A vez fica na linha `envio-bling-<pedido>` da tabela loja_ligacoes
 * ("enviando", "enviado" ou "falhou"). Um envio que falhou, ou que parou no meio há mais de 5 minutos, é retomado
 * pelo aviso seguinte. Nunca guarda dado do cliente. Sem banco, o envio segue como antes: a conferida pelo número
 * do pedido no Bling continua valendo.
 */
const RETOMAR_DEPOIS = 5 * 60_000;

export type VezDoEnvio = { livre: true } | { livre: false; resultado: string };

const bancoLigado = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));
const linha = (pedido: number) => `envio-bling-${pedido}`;
const pedidoValido = (pedido: number) => Number.isInteger(pedido) && pedido > 0;

async function banco<T>(caminho: string, init: RequestInit): Promise<T> {
  const r = await fetch(`${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1/${caminho}`, {
    ...init,
    headers: {
      ...cabecalhosDoBanco(env("SUPABASE_SERVICE_ROLE_KEY")),
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  const texto = await r.text();
  return (texto ? JSON.parse(texto) : []) as T;
}

/** Pega a vez de mandar o pedido ao Bling. `livre: false` quando outro aviso já mandou ou está mandando agora. */
export async function reservarEnvioBling(pedido: number, agora = Date.now()): Promise<VezDoEnvio> {
  if (!bancoLigado() || !pedidoValido(pedido)) return { livre: true };
  const nome = linha(pedido);
  const enviando = { dados: { estado: "enviando" }, atualizado_em: new Date(agora).toISOString() };
  try {
    // Primeiro aviso: cria a linha. Se ela já existe, o banco não muda nada e devolve a lista vazia.
    const nova = await banco<unknown[]>("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ nome, ...enviando }),
    });
    if (nova.length) return { livre: true };
    // A linha já existe: só retoma se a última tentativa falhou ou parou no meio.
    const parado = encodeURIComponent(new Date(agora - RETOMAR_DEPOIS).toISOString());
    for (const filtro of [
      "dados->>estado=eq.falhou",
      `dados->>estado=eq.enviando&atualizado_em=lt.${parado}`,
    ]) {
      const retomada = await banco<unknown[]>(`loja_ligacoes?nome=eq.${nome}&${filtro}`, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify(enviando),
      });
      if (retomada.length) return { livre: true };
    }
    const atual = await banco<{ dados?: { estado?: string; resultado?: string } }[]>(
      `loja_ligacoes?nome=eq.${nome}&select=dados&limit=1`,
      { method: "GET" },
    );
    const dados = atual[0]?.dados;
    return {
      livre: false,
      resultado: dados?.estado === "enviado" ? dados.resultado || "enviado" : "",
    };
  } catch (e) {
    console.error("[bling] vez do envio", (e as Error).message.slice(0, 80));
    return { livre: true };
  }
}

/** Anota como terminou o envio (o resultado aparece para os avisos seguintes do mesmo pedido). */
export async function concluirEnvioBling(
  pedido: number,
  estado: "enviado" | "falhou",
  resultado: string,
) {
  if (!bancoLigado() || !pedidoValido(pedido)) return;
  try {
    await banco(`loja_ligacoes?nome=eq.${linha(pedido)}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({
        dados: { estado, resultado: resultado.slice(0, 300) },
        atualizado_em: new Date().toISOString(),
      }),
    });
  } catch (e) {
    console.error("[bling] fim do envio", (e as Error).message.slice(0, 80));
  }
}
