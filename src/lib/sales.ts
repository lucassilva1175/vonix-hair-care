import { useEffect, useState } from "react";
import raw from "@/data/vendas.json";
import { vendidosDoSiteFn } from "@/lib/vendidos.functions";

/** Real units sold per product (from Bling orders, see src/data/vendas.json). Products with no sales return 0, never an estimate. */
export const SOLD: Record<string, number> = raw.unidades;

/** Compras pagas no site depois do último acerto do dono: chegam do servidor uma vez por visita e somam ao número fixo. */
let extra: Record<string, number> = {};
let carregou = false;
const inscritos = new Set<() => void>();

export const soldFor = (slug: string) => (SOLD[slug] ?? 0) + (extra[slug] ?? 0);

function carregar() {
  if (carregou || typeof window === "undefined") return;
  carregou = true;
  vendidosDoSiteFn()
    .then((r) => {
      extra = r.extra ?? {};
      inscritos.forEach((f) => f());
    })
    .catch(() => {});
}

/** Faz o componente atualizar quando o número de vendas do site chegar. */
export function useVendidosDoSite() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    inscritos.add(f);
    carregar();
    return () => {
      inscritos.delete(f);
    };
  }, []);
}
