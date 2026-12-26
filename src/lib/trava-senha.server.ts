import { getRequestHeader } from "@tanstack/react-start/server";

/**
 * Senha dos painéis (PANEL_PASSWORD): depois de 8 erros em 10 minutos da mesma conexão, para de conferir por 10 minutos.
 * A conta fica na memória de cada servidor, então é um freio, não um muro: por isso todo erro também espera um pouco.
 * O limite é por conexão, e não da loja toda, para ninguém de fora conseguir trancar o dono.
 */
const JANELA = 10 * 60_000;
const ERROS = 8;
const ESPERA = 800;
const erros = new Map<string, number[]>();

/** Em IPv6 vale o começo do endereço (a casa), porque o resto o próprio aparelho troca à vontade. */
export const conexaoDe = (ip: string) => (ip.includes(":") ? ip.toLowerCase().split(":").slice(0, 4).join(":") : ip);

export type Conferida = { ok: true } | { ok: false; motivo: string };

/** `confere` só roda se a conexão ainda puder tentar. */
export async function senhaConfere(
  confere: () => boolean,
  { ip = getRequestHeader("cf-connecting-ip") ?? "", agora = Date.now(), espera = ESPERA } = {},
): Promise<Conferida> {
  const quem = conexaoDe(ip.trim()) || "sem-ip";
  const recentes = (erros.get(quem) ?? []).filter((t) => agora - t < JANELA);
  if (recentes.length >= ERROS) return { ok: false, motivo: "Muitas tentativas. Espere 10 minutos e tente de novo." };
  if (confere()) {
    erros.delete(quem);
    return { ok: true };
  }
  // Muitas conexões diferentes não podem encher a memória.
  if (erros.size > 5000) erros.clear();
  erros.set(quem, [...recentes, agora]);
  await new Promise((r) => setTimeout(r, espera));
  return { ok: false, motivo: "Senha incorreta." };
}
