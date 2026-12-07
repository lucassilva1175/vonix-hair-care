import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { apagarVisitante, gravarPasso, jornadaEnabled } from "@/lib/jornada.server";
import { TIPOS_PASSO } from "@/lib/jornada";
import { desligarVisitante } from "@/lib/recuperar.server";

const visitante = z.string().regex(/^[a-z0-9]{16}$/);
const utmValor = z.string().max(100).refine((v) => !v.includes("@")).optional();

export const passoSchema = z.union([
  z.object({ visitante, apagar: z.literal(true) }).strict(),
  z
    .object({
      visitante,
      tipo: z.enum(TIPOS_PASSO),
      caminho: z.string().max(120).regex(/^\/[^?#@]*$/),
      produto: z.string().regex(/^[A-Z0-9-]{1,90}$/).optional(),
      valor: z.number().min(0).max(100_000).optional(),
      utm: z.object({ utm_source: utmValor, utm_medium: utmValor, utm_campaign: utmValor, utm_content: utmValor, utm_term: utmValor }).strict().optional(),
    })
    .strict(),
]);

/** Recebe os passos do navegador de quem aceitou o aviso. Sempre responde 204: a loja nunca espera por isto. */
export async function receberPasso(request: Request): Promise<Response> {
  const fim = new Response(null, { status: 204 });
  const origem = request.headers.get("origin");
  if (origem && new URL(origem).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host))
    return new Response(null, { status: 403 });
  if (!jornadaEnabled()) return fim;
  try {
    const bruto = await request.text();
    if (bruto.length > 2000) return new Response(null, { status: 413 });
    const lido = passoSchema.safeParse(JSON.parse(bruto));
    if (!lido.success) return new Response(null, { status: 400 });
    if ("apagar" in lido.data) {
      await desligarVisitante(lido.data.visitante);
      await apagarVisitante(lido.data.visitante);
    }
    else await gravarPasso({ ...lido.data, utm: JSON.parse(JSON.stringify(lido.data.utm ?? {})) as Record<string, string> });
  } catch (e) {
    console.error("[jornada]", e instanceof SyntaxError ? "corpo inválido" : (e as Error).message);
  }
  return fim;
}

export const Route = createFileRoute("/api/public/jornada")({
  server: { handlers: { POST: ({ request }) => receberPasso(request) } },
});
