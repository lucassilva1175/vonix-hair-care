import { createFileRoute } from "@tanstack/react-router";
import { entregarMidia } from "@/lib/resultados.server";

/** Fotos e vídeos da galeria. O arquivo mora numa pasta privada; aqui a autorização é conferida a cada pedido. */
export const Route = createFileRoute("/api/public/resultados/midia/$")({
  server: {
    handlers: {
      GET: ({ request, params }) => entregarMidia(request, (params._splat ?? "").split("/")),
    },
  },
});
