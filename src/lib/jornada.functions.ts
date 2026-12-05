import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { env } from "./env.server";
import { igual, jornadaEnabled, lerPainel } from "./jornada.server";
import { lerGastoMeta } from "./meta-gasto.server";

/** Tela /jornada. Mesma senha do painel (PANEL_PASSWORD). */
export const getJornada = createServerFn({ method: "POST" })
  .inputValidator(z.object({ password: z.string().max(200), days: z.number().int().min(1).max(90) }))
  .handler(async ({ data }) => {
    const secret = env("PANEL_PASSWORD");
    if (!secret) return { ok: false as const, reason: "Tela desligada: cadastre PANEL_PASSWORD nos Secrets do Lovable." };
    if (!igual(data.password, secret)) {
      await new Promise((r) => setTimeout(r, 800));
      return { ok: false as const, reason: "Senha incorreta." };
    }
    if (!jornadaEnabled()) return { ok: false as const, reason: "Banco não ligado: faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY." };
    try {
      const [painel, meta] = await Promise.all([lerPainel(data.days), lerGastoMeta(data.days)]);
      return { ok: true as const, painel: { ...painel, gastoMeta: meta.gasto, gastoAviso: meta.aviso } };
    } catch (e) {
      console.error("[jornada]", (e as Error).message);
      return { ok: false as const, reason: "Não consegui ler o banco. As tabelas de supabase/jornada.sql já foram criadas?" };
    }
  });
