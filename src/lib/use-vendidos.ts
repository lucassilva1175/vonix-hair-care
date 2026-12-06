import { useEffect, useState } from "react";
import { definirExtraDoSite } from "@/lib/sales";
import { vendidosDoSiteFn } from "@/lib/vendidos.functions";

let carregou = false;
const inscritos = new Set<() => void>();

function carregar() {
  if (carregou || typeof window === "undefined") return;
  carregou = true;
  vendidosDoSiteFn()
    .then((r) => {
      definirExtraDoSite(r.extra ?? {});
      inscritos.forEach((f) => f());
    })
    .catch(() => {});
}

/** Faz o componente atualizar quando o número de vendas do site chegar (uma busca por visita). */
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
