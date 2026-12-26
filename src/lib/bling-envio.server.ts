import { env } from "./env.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/**
 * Uma vez só por pedido, no Bling e na etiqueta. A Appmax manda vários avisos do mesmo pedido pago, às vezes no mesmo segundo,
 * e só um deles pode criar o pedido e a nota. A vez fica na linha `envio-bling-<pedido>` da tabela loja_ligacoes
 * ("enviando", "enviado" ou "falhou"). Um envio que falhou, ou que parou no meio há mais de 5 minutos, é retomado
 * pelo aviso seguinte. Nunca guarda dado do cliente. Sem banco, o envio segue como antes: a conferida pelo número
 * do pedido no Bling continua valendo.
 *
 * A etiqueta usa a mesma vez, na linha `etiqueta-vez-<pedido>`, com uma diferença: ela gasta saldo, então sem banco
 * ela NÃO segue (`semBanco: "parar"`). As linhas `etiqueta-*` são apagadas depois de 60 dias (entrega-conferida.server.ts).
 */
const RETOMAR_DEPOIS = 5 * 60_000;

/** Resposta de quem chegou enquanto outro aviso do mesmo pedido ainda manda: não quer dizer que entrou. */
export const OUTRO_AVISO_NO_BLING = "outro aviso está mandando este pedido ao Bling agora";
/** Verdadeiro quando o pedido pago ainda não está garantido no Bling: a Appmax precisa mandar o aviso de novo. */
export const blingPedeNovoAviso = (resultado: string) =>
  resultado === OUTRO_AVISO_NO_BLING || resultado.startsWith("falhou");

/** `retomada`: a tentativa anterior falhou e já avisou por e-mail. Quem retoma não avisa de novo. */
export type VezDoEnvio = { livre: true; retomada?: boolean } | { livre: false; resultado: string };

const bancoLigado = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));
const ENVIO_BLING = "envio-bling";
const VEZ_DA_ETIQUETA = "etiqueta-vez";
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

async function reservar(
  prefixo: string,
  pedido: number,
  agora: number,
  semBanco: "seguir" | "parar",
): Promise<VezDoEnvio> {
  if (!bancoLigado() || !pedidoValido(pedido)) return { livre: true };
  const nome = `${prefixo}-${pedido}`;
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
    for (const [filtro, retomada] of [
      ["dados->>estado=eq.falhou", true],
      [`dados->>estado=eq.enviando&atualizado_em=lt.${parado}`, false],
    ] as const) {
      const pegou = await banco<unknown[]>(`loja_ligacoes?nome=eq.${nome}&${filtro}`, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify(enviando),
      });
      if (pegou.length) return retomada ? { livre: true, retomada } : { livre: true };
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
    console.error(`[${prefixo}] vez do pedido`, (e as Error).message.slice(0, 80));
    if (semBanco === "parar") throw new Error("Vez não conferida: banco fora do ar");
    return { livre: true };
  }
}

async function concluir(
  prefixo: string,
  pedido: number,
  estado: "enviado" | "falhou",
  resultado: string,
) {
  if (!bancoLigado() || !pedidoValido(pedido)) return;
  try {
    await banco(`loja_ligacoes?nome=eq.${prefixo}-${pedido}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({
        dados: { estado, resultado: resultado.slice(0, 300) },
        atualizado_em: new Date().toISOString(),
      }),
    });
  } catch (e) {
    console.error(`[${prefixo}] fim do pedido`, (e as Error).message.slice(0, 80));
  }
}

/** Um alerta por pedido e assunto: `true` só na primeira vez. Sem banco, avisa assim mesmo. */
export async function primeiroAlerta(assunto: string, pedido: number) {
  if (!bancoLigado() || !pedidoValido(pedido)) return true;
  try {
    const nova = await banco<unknown[]>("loja_ligacoes?on_conflict=nome", {
      method: "POST",
      headers: { prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({
        nome: `etiqueta-avisado-${assunto}-${pedido}`,
        dados: { estado: "avisado" },
        atualizado_em: new Date().toISOString(),
      }),
    });
    return nova.length > 0;
  } catch {
    return true;
  }
}

/** Pega a vez de mandar o pedido ao Bling. `livre: false` quando outro aviso já mandou ou está mandando agora. */
export const reservarEnvioBling = (pedido: number, agora = Date.now()) =>
  reservar(ENVIO_BLING, pedido, agora, "seguir");
/** Anota como terminou o envio (o resultado aparece para os avisos seguintes do mesmo pedido). */
export const concluirEnvioBling = (
  pedido: number,
  estado: "enviado" | "falhou",
  resultado: string,
) => concluir(ENVIO_BLING, pedido, estado, resultado);

/** O mesmo para a etiqueta: dois avisos no mesmo segundo nunca compram duas. Sem banco, dá erro em vez de comprar. */
export const reservarEtiqueta = (pedido: number, agora = Date.now()) =>
  reservar(VEZ_DA_ETIQUETA, pedido, agora, "parar");
export const concluirEtiqueta = (
  pedido: number,
  estado: "enviado" | "falhou",
  resultado: string,
) => concluir(VEZ_DA_ETIQUETA, pedido, estado, resultado);
