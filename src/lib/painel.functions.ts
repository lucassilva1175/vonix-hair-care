import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import * as bling from "./bling.server";
import { env } from "./env.server";
import { igual } from "./jornada.server";
import { senhaConfere } from "./trava-senha.server";

/** Painel interno: pedidos de todos os canais (site, Shopee, TikTok Shop, Magalu) vindos do Bling. Protegido por PANEL_PASSWORD. */
export const getPainel = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().max(200), days: z.number().int().min(1).max(90) }))
  .handler(async ({ data }) => {
    const secret = env("PANEL_PASSWORD");
    if (!secret) return { ok: false as const, reason: "Painel desligado: cadastre PANEL_PASSWORD nos Secrets do Lovable." };
    const senha = await senhaConfere(() => igual(data.password, secret));
    if (!senha.ok) return { ok: false as const, reason: senha.motivo };
    if (!(await bling.blingEnabled())) return { ok: false as const, reason: "Bling ainda não conectado: use o botão Conectar Bling na tela Integrações do painel." };
    try {
      return { ok: true as const, orders: await bling.listOrders(data.days) };
    } catch (e) {
      console.error("[painel]", e);
      return { ok: false as const, reason: "Não consegui ler os pedidos do Bling agora." };
    }
  });

export const getPedido = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().max(200), id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const secret = env("PANEL_PASSWORD");
    if (!secret || !(await senhaConfere(() => igual(data.password, secret))).ok || !(await bling.blingEnabled())) return { ok: false as const };
    try {
      return { ok: true as const, pedido: await bling.getOrderDetail(data.id) };
    } catch (e) {
      console.error("[painel] pedido", e);
      return { ok: false as const };
    }
  });