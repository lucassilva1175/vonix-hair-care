import { createHmac } from "node:crypto";
import { env } from "./env.server";
import { igual } from "./jornada.server";

/**
 * Entrada guardada do painel: um crachá assinado, com validade, no lugar da senha.
 * Trocar PANEL_PASSWORD derruba todos. A chave do banco entra na assinatura para o crachá não servir de pista da senha.
 */
export const VALIDADE_ENTRADA = 30 * 86_400_000;

const assinar = (ate: number) =>
  createHmac("sha256", `${env("PANEL_PASSWORD")}
${env("SUPABASE_SERVICE_ROLE_KEY")}`).update(`painel-jornada:${ate}`).digest("base64url");

export const criarCracha = (agora = Date.now()) => `${agora + VALIDADE_ENTRADA}.${assinar(agora + VALIDADE_ENTRADA)}`;

export function crachaVale(cracha: string, agora = Date.now()) {
  const [prazo = "", assinatura = ""] = cracha.split(".");
  const ate = Number(prazo);
  return !!env("PANEL_PASSWORD") && Number.isSafeInteger(ate) && ate > agora && igual(assinatura, assinar(ate));
}
