import { createServerFn } from "@tanstack/react-start";

/** Unidades vendidas pelo site (pedidos pagos) desde o último acerto do número; a página soma ao total de vendas.json. */
export const vendidosDoSiteFn = createServerFn({ method: "GET" }).handler(async (): Promise<{ extra: Record<string, number> }> => {
  try {
    const { vendidosDoSite } = await import("./vendidos.server");
    return { extra: await vendidosDoSite() };
  } catch (e) {
    console.error("[vendidos] leitura falhou", (e as Error).message);
    return { extra: {} };
  }
});
