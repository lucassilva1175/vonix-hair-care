import { createFileRoute } from "@tanstack/react-router";
import { vendidosDoSite } from "@/lib/vendidos.server";

/** Unidades pagas pelo site desde o último acerto do número. Só números por produto: nada de pessoa nem de pedido. */
export const Route = createFileRoute("/api/public/vendidos")({
  server: {
    handlers: {
      GET: async () => {
        let extra: Record<string, number> = {};
        try {
          extra = await vendidosDoSite();
        } catch (e) {
          console.error("[vendidos] leitura falhou", (e as Error).message);
        }
        return new Response(JSON.stringify({ extra }), {
          headers: { "content-type": "application/json", "cache-control": "public, max-age=120" },
        });
      },
    },
  },
});
