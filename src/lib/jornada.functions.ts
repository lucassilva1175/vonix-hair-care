import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { lerGa4 } from "./analytics-ga4.server";
import { linkBling } from "./bling-token.server";
import { env } from "./env.server";
import { igual, jornadaEnabled, lerPainel } from "./jornada.server";
import { lerGastoMeta, lerGastoTotalMeta } from "./meta-gasto.server";
import { criarCracha, crachaVale } from "./painel-entrada.server";
import { lerLigacoes } from "./painel-integracoes.server";
import { lerRecuperacao } from "./recuperar.server";
import { lerGastoTiktok, linkTiktok } from "./tiktok-ads.server";
import { senhaConfere } from "./trava-senha.server";
import { lerVendasLojas } from "./vendas-lojas.server";

/** Tela /jornada. Mesma senha do painel (PANEL_PASSWORD). */
export const getJornada = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      password: z.string().max(200),
      cracha: z.string().max(200).default(""),
      days: z.number().int().min(1).max(90),
      origem: z.string().max(80).optional(),
      produto: z.object({ id: z.string().max(120), nome: z.string().max(120) }).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const secret = env("PANEL_PASSWORD");
    if (!secret)
      return {
        ok: false as const,
        reason: "Tela desligada: cadastre PANEL_PASSWORD nos Secrets do Lovable.",
      };
    if (!crachaVale(data.cracha)) {
      if (!data.password) return { ok: false as const, entrar: true, reason: "Sua entrada venceu. Digite a senha de novo." };
      const senha = await senhaConfere(() => igual(data.password, secret));
      if (!senha.ok) return { ok: false as const, entrar: true, reason: senha.motivo };
    }
    if (!jornadaEnabled())
      return {
        ok: false as const,
        reason: "Banco não ligado: faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.",
      };
    try {
      const [painel, meta, gastoTotalMeta, ligacoes, recuperar, ga4, tiktok, lojas] = await Promise.all([
        lerPainel(data.days, { origem: data.origem, produto: data.produto }),
        lerGastoMeta(data.days),
        lerGastoTotalMeta(),
        lerLigacoes(),
        lerRecuperacao(),
        lerGa4(data.days),
        lerGastoTiktok(data.days),
        lerVendasLojas(data.days),
      ]);
      // Cada leitura renova o prazo: só pede a senha depois de 30 dias sem abrir.
      return {
        ok: true as const,
        cracha: criarCracha(),
        painel: {
          ...painel,
          gastoMeta: meta.gasto,
          gastoAviso: meta.aviso,
          gastoTotalMeta,
          ga4,
          ligacoes,
          recuperar,
          gastoTiktok: tiktok.gasto,
          tiktokAviso: tiktok.aviso,
          lojas,
          // Fora do cache: o selo do endereço vence em 15 minutos.
          blingAutorizar: ligacoes.bling.autorizar ? linkBling() : "",
          tiktokAutorizar: tiktok.autorizar ? linkTiktok() : "",
        },
      };
    } catch (e) {
      console.error("[jornada]", (e as Error).message);
      return {
        ok: false as const,
        reason: "Não consegui ler o banco. As tabelas de supabase/jornada.sql já foram criadas?",
      };
    }
  });
