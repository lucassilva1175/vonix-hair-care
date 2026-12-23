import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { products } from "@/lib/store";

const fn = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vendidos-cliente", () => ({ buscarVendidosDoSite: fn }));
vi.mock("@/lib/jornada.server", () => ({ jornadaEnabled: () => true, lerPedidosPagosDesde: vi.fn() }));

import { contarVendas, itensPorProduto, slugDoItem } from "@/lib/vendidos.server";
import { soldFor } from "@/lib/sales";
import { useVendidosDoSite } from "@/lib/use-vendidos";

const fio = products.find((p) => p.slug === "progressiva-fio-de-luz")!;

describe("vendidos somam as compras pagas no site", () => {
  it("acha o produto pelo nome do item do pedido, com ou sem o tamanho", () => {
    expect(slugDoItem(`${fio.name} (${fio.variants[0]!.label})`)).toBe(fio.slug);
    expect(slugDoItem(fio.name)).toBe(fio.slug);
    expect(slugDoItem("Produto que não existe (1 L)")).toBeNull();
  });

  it("soma as unidades por produto e ignora item estranho", () => {
    const nome = `${fio.name} (${fio.variants[0]!.label})`;
    const r = contarVendas([
      { pedido: "1", itens: itensPorProduto([{ nome, quantidade: 2 }]) },
      { pedido: "2", itens: itensPorProduto([{ nome, quantidade: 1 }, { nome: "Outro (x)", quantidade: 5 }, { nome, quantidade: -3 }]) },
    ]);
    expect(r[fio.slug]).toBe(3);
  });

  it("o número da página sobe com o que o servidor devolve", async () => {
    fn.mockResolvedValue({ extra: { [fio.slug]: 4 } });
    const antes = soldFor(fio.slug);
    function Numero() {
      useVendidosDoSite();
      return <p data-testid="n">{soldFor(fio.slug)}</p>;
    }
    render(<Numero />);
    await waitFor(() => expect(screen.getByTestId("n")).toHaveTextContent(String(antes + 4)));
  });
});
