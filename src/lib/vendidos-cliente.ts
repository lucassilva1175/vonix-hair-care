/** Busca no servidor as unidades pagas pelo site (ver api.public.vendidos.ts). Se falhar, o número fica como está. */
export async function buscarVendidosDoSite(): Promise<{ extra: Record<string, number> }> {
  const r = await fetch("/api/public/vendidos");
  if (!r.ok) return { extra: {} };
  const dados = (await r.json()) as { extra?: Record<string, number> };
  return { extra: dados.extra && typeof dados.extra === "object" ? dados.extra : {} };
}
