import { createFileRoute } from "@tanstack/react-router";
import { env } from "@/lib/env.server";
import { gravarAviso, igual, jornadaEnabled } from "@/lib/jornada.server";
import { lerAviso } from "@/lib/youshop-aviso";

/**
 * Aviso de venda da YouShop. Endereço a cadastrar lá: https://vonixhair.com/api/public/youshop-webhook?k=SENHA
 * (SENHA = segredo YOUSHOP_WEBHOOK_SECRET). Só alimenta a tela /jornada: não baixa estoque, não gera etiqueta,
 * não manda nada à Meta. O corpo nunca vai para o log.
 */
export async function receberAviso(request: Request): Promise<Response> {
  const segredo = env("YOUSHOP_WEBHOOK_SECRET");
  if (segredo.length < 24 || !jornadaEnabled()) return new Response("desligado", { status: 503 });
  if (!igual(new URL(request.url).searchParams.get("k") ?? "", segredo)) return new Response("não autorizado", { status: 401 });
  let corpo: unknown;
  try {
    const bruto = await request.text();
    if (bruto.length > 100_000) return new Response("grande demais", { status: 413 });
    corpo = JSON.parse(bruto);
  } catch {
    return new Response("corpo inválido", { status: 400 });
  }
  const aviso = lerAviso(corpo);
  if (!aviso) return new Response("ok", { status: 200 });
  try {
    await gravarAviso(aviso, segredo);
  } catch (e) {
    console.error("[youshop-aviso]", aviso.tipo, aviso.pedido, (e as Error).message);
    return new Response("tente de novo", { status: 500 });
  }
  // Só nomes de campos e sinais de sim/não, para conferir o formato no primeiro teste real.
  console.log("[youshop-aviso]", aviso.tipo, aviso.pedido, "visitante:", aviso.visitante ? "sim" : "não", "utm:", Object.keys(aviso.utm).join(",") || "nenhuma");
  return new Response("ok", { status: 200 });
}

export const Route = createFileRoute("/api/public/youshop-webhook")({
  server: { handlers: { POST: ({ request }) => receberAviso(request) } },
});
