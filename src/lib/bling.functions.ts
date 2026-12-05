import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { criarSeloBling } from "./bling-token.server";
import { env } from "./env.server";
import { igual } from "./jornada.server";
import { crachaVale } from "./painel-entrada.server";

/** Endereço da tela de autorização do Bling. Só para quem já entrou no painel. */
export const getLinkBling = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({ cracha: z.string().max(200), password: z.string().max(200).default("") }),
  )
  .handler(async ({ data }) => {
    const secret = env("PANEL_PASSWORD");
    if (!secret || (!crachaVale(data.cracha) && !igual(data.password, secret)))
      return { ok: false as const, reason: "Sua entrada venceu. Digite a senha de novo." };
    const id = env("BLING_CLIENT_ID");
    if (!id) return { ok: false as const, reason: "Falta BLING_CLIENT_ID nos Secrets do Lovable." };
    const q = new URLSearchParams({
      response_type: "code",
      client_id: id,
      state: criarSeloBling(),
    });
    return { ok: true as const, url: `https://www.bling.com.br/Api/v3/oauth/authorize?${q}` };
  });
