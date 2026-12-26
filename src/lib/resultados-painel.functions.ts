import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { entrar, executar } from "./resultados-painel.server";
import { bancoLigado } from "./resultados.server";

const SEM_BANCO = "Banco não ligado: faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.";

export const entrarNoPainel = createServerFn({ method: "POST" })
  .inputValidator(z.object({ senha: z.string().min(1).max(200) }))
  .handler(async ({ data }) =>
    bancoLigado() ? entrar(data.senha) : { ok: false as const, reason: SEM_BANCO },
  );

/** Porta única do painel da galeria: quem é, o que pode e o que veio são conferidos em executar(). */
export const pedirAoPainel = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({ cracha: z.string().max(300), acao: z.string().max(40), dados: z.unknown() }),
  )
  .handler(async ({ data }) =>
    bancoLigado()
      ? executar({ cracha: data.cracha, acao: data.acao, dados: data.dados })
      : { ok: false as const, erro: SEM_BANCO },
  );
