import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { protectAffiliateFunctionResult } from "./lib/affiliate-function-errors";
import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

const affiliateFunctionErrors = createMiddleware({ type: "function" }).server(
  async ({ next, serverFnMeta }) => protectAffiliateFunctionResult(serverFnMeta?.filename, next),
);

// Não registrar aqui o attachSupabaseAuth que a Lovable acrescenta ao ligar o banco: a loja não usa
// login do Supabase, e sem VITE_SUPABASE_* na publicação ele derruba TODAS as funções do site.
export const startInstance = createStart(() => ({
  functionMiddleware: [affiliateFunctionErrors],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
