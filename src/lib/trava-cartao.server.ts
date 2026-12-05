import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { env } from "./env.server";
import { ipDaCompradora } from "./ip-compradora";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";

/**
 * Trava contra teste de cartão roubado (05/12: vários cartões recusados em sequência, cada um com um cadastro novo).
 * Conta as tentativas de cartão não pagas da última hora, numa linha da tabela loja_ligacoes (supabase/bling.sql).
 * Pix e boleto nunca são travados. Para desligar: Secret CARD_LOCK=off.
 */
export const JANELA = 60 * 60_000;
export const LIMITES = {
  /** Mesmo CPF, e-mail ou WhatsApp. */
  pessoa: 3,
  /** Mesmo endereço de internet visto pela borda do site. */
  endereco: 5,
  /** Loja toda: a partir daqui, pedido pequeno só no Pix ou boleto (é o que o golpista usa para testar). */
  ataque: 4,
  valorPequeno: 100,
  /** Loja toda: a partir daqui, cartão pausado para qualquer valor. */
  pausa: 15,
};

export type Tentativa = { id: string; quando: number; pessoa: string[]; endereco: string };
export type Quem = { pessoa: string[]; endereco: string };

/** Motivo da trava, ou vazio quando o cartão pode seguir. */
export function motivoDaTrava(feitas: Tentativa[], quem: Quem, total: number, agora = Date.now()) {
  const recentes = feitas.filter((t) => agora - t.quando < JANELA);
  if (
    recentes.filter((t) => t.pessoa.some((p) => quem.pessoa.includes(p))).length >= LIMITES.pessoa
  )
    return "pessoa";
  if (
    quem.endereco &&
    recentes.filter((t) => t.endereco === quem.endereco).length >= LIMITES.endereco
  )
    return "endereco";
  if (recentes.length >= LIMITES.pausa) return "pausa";
  if (recentes.length >= LIMITES.ataque && total <= LIMITES.valorPequeno) return "ataque";
  return "";
}

export const AVISO_TRAVA =
  "Por segurança, o pagamento com cartão não está disponível agora. Pague com Pix ou fale com a gente no WhatsApp.";

const ligada = () =>
  env("CARD_LOCK") !== "off" && Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));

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

async function ler(): Promise<Tentativa[]> {
  const linhas = (await banco("loja_ligacoes?nome=eq.trava-cartao&select=dados&limit=1")) as
    { dados?: { tentativas?: Tentativa[] } }[] | undefined;
  return linhas?.[0]?.dados?.tentativas ?? [];
}

const gravar = (tentativas: Tentativa[]) =>
  banco("loja_ligacoes?on_conflict=nome", {
    method: "POST",
    headers: { prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      nome: "trava-cartao",
      dados: { tentativas: tentativas.slice(-60) },
      atualizado_em: new Date().toISOString(),
    }),
  });

/** CPF, e-mail, WhatsApp e endereço nunca são guardados, só um resumo embaralhado, por uma hora. */
const resumo = (v: string) =>
  createHmac("sha256", env("SUPABASE_SERVICE_ROLE_KEY"))
    .update(`trava:${v}`)
    .digest("hex")
    .slice(0, 24);

/**
 * Chamar antes de criar o pedido no cartão. Se puder seguir, já conta a tentativa; `liberar` tira da conta
 * quando o pagamento é aprovado. Com o banco fora do ar a venda segue: a trava nunca derruba a loja.
 */
export async function conferirCartao(c: {
  cpf: string;
  email: string;
  whatsapp: string;
  borda: string | undefined;
  total: number;
}): Promise<{ travado: boolean; liberar: () => Promise<void> }> {
  const nada = { travado: false, liberar: async () => {} };
  if (!ligada()) return nada;
  try {
    const agora = Date.now();
    const ip = c.borda?.split(",")[0]?.trim() ?? "";
    // Endereço de nuvem pode ser o mesmo para todo mundo: não serve para travar ninguém.
    const serve = isIP(ip) && !ipDaCompradora(undefined, ip).registro.includes("borda=v4:nuvem");
    const quem: Quem = {
      pessoa: [
        c.cpf.replace(/\D/g, ""),
        c.email.trim().toLowerCase(),
        c.whatsapp.replace(/\D/g, ""),
      ].map(resumo),
      endereco: serve ? resumo(ip) : "",
    };
    const feitas = (await ler()).filter((t) => agora - t.quando < JANELA);
    const motivo = motivoDaTrava(feitas, quem, c.total, agora);
    if (motivo) {
      console.warn("[trava-cartao] bloqueado", `motivo=${motivo}`, `na_hora=${feitas.length}`);
      return { ...nada, travado: true };
    }
    const id = randomUUID();
    await gravar([...feitas, { id, quando: agora, ...quem }]);
    return {
      travado: false,
      liberar: async () => {
        try {
          await gravar((await ler()).filter((t) => t.id !== id));
        } catch (e) {
          console.error("[trava-cartao]", (e as Error).message.slice(0, 60));
        }
      },
    };
  } catch (e) {
    console.error("[trava-cartao]", (e as Error).message.slice(0, 60));
    return nada;
  }
}
