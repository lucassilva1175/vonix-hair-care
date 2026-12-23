import { createFileRoute } from "@tanstack/react-router";
import { atualizarVendasDeFora } from "@/lib/vendas-fora.server";
import { vendidosDesdeOAcerto } from "@/lib/vendidos.server";

/** Unidades vendidas desde o último acerto do número, no site e nas outras lojas. Só números por produto: nada de pessoa nem de pedido. */
export const Route = createFileRoute("/api/public/vendidos")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let extra: Record<string, number> = {};
        try {
          extra = await vendidosDesdeOAcerto();
        } catch (e) {
          console.error("[vendidos] leitura falhou", (e as Error).message);
        }
        // Depois de responder, confere no Bling se entrou venda nova na Shopee, na TikTok Shop ou na YouShop.
        (request as Request & { waitUntil?: (tarefa: Promise<unknown>) => void }).waitUntil?.(atualizarVendasDeFora());
        return new Response(JSON.stringify({ extra }), {
          headers: { "content-type": "application/json", "cache-control": "public, max-age=120" },
        });
      },
    },
  },
});
