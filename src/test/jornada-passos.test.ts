import { describe, expect, it } from "vitest";
import { arrumarPassos, montarPainel } from "@/lib/painel-metricas";

const base = Date.parse("2026-12-05T18:00:00Z");
const p = (s: number, tipo: string, caminho = "/produto/a", produto = "VONIX-A") => ({
  visitante: "abcdefgh12345678",
  tipo,
  caminho,
  produto,
  criado_em: new Date(base + s * 1000).toISOString(),
});

describe("passos do cliente", () => {
  it("põe em ordem o que chegou junto e trocado", () => {
    expect(arrumarPassos([p(0, "add_to_cart"), p(1, "view_item"), p(2, "pagina")]).map((x) => x.tipo)).toEqual([
      "pagina",
      "view_item",
      "add_to_cart",
    ]);
  });

  it("não troca passos de páginas diferentes", () => {
    const lista = [p(0, "view_item"), p(1, "pagina", "/produto/b", "")];
    expect(arrumarPassos(lista).map((x) => x.tipo)).toEqual(["view_item", "pagina"]);
  });

  it("não inverte passos separados no tempo", () => {
    expect(arrumarPassos([p(0, "add_to_cart"), p(60, "view_item")]).map((x) => x.tipo)).toEqual(["add_to_cart", "view_item"]);
  });

  it("tira repetição, mas guarda a volta de outra página e cada item no carrinho", () => {
    const lista = [
      p(0, "pagina"),
      p(20, "pagina"),
      p(30, "pagina", "/loja"),
      p(40, "pagina"),
      p(50, "add_to_cart"),
      p(55, "add_to_cart"),
      p(60, "add_shipping_info"),
      p(90, "add_shipping_info"),
    ];
    expect(arrumarPassos(lista).map((x) => x.tipo)).toEqual(["pagina", "pagina", "pagina", "add_to_cart", "add_to_cart", "add_shipping_info"]);
  });

  it("só conta pagamento quando a pessoa mexe no checkout", () => {
    const abriu = [p(0, "add_to_cart"), p(1, "begin_checkout"), p(5, "add_shipping_info")];
    expect(montarPainel(abriu, [], 7, base + 60_000).clientes[0]?.etapa).toBe(2);
    expect(montarPainel([...abriu, p(30, "preencheu_checkout")], [], 7, base + 60_000).clientes[0]?.etapa).toBe(3);
  });
});
