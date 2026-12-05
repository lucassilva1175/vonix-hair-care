import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { guardarAbandono } from "@/lib/recuperar.server";

const contato = z
  .object({
    nome: z.string().trim().min(3).max(120),
    whatsapp: z.string().max(25),
    produto: z.string().max(200),
    valor: z.number().min(0).max(100_000),
    visitante: z
      .string()
      .regex(/^[a-z0-9]{16}$/)
      .optional(),
  })
  .strict();

/** Contato digitado no checkout (a tela avisa a pessoa). Só aceita a própria loja; a resposta não conta nada. */
export async function receberContato(request: Request): Promise<Response> {
  const fim = new Response(null, { status: 204 });
  const origem = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    new URL(request.url).host;
  if (!origem || !URL.canParse(origem) || new URL(origem).host !== host)
    return new Response(null, { status: 403 });
  try {
    const bruto = await request.text();
    if (bruto.length > 1000) return new Response(null, { status: 413 });
    const lido = contato.safeParse(JSON.parse(bruto));
    if (!lido.success) return new Response(null, { status: 400 });
    await guardarAbandono(lido.data);
  } catch (e) {
    console.error(
      "[recuperar]",
      e instanceof SyntaxError ? "corpo inválido" : (e as Error).message.slice(0, 60),
    );
  }
  return fim;
}

export const Route = createFileRoute("/api/public/checkout-contato")({
  server: { handlers: { POST: ({ request }) => receberContato(request) } },
});
