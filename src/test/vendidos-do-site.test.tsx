import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { products } from "@/lib/store";

const fn = vi.hoisted(() => vi.fn());
const pedidos = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vendidos-cliente", () => ({ buscarVendidosDoSite: fn }));
vi.mock("@/lib/jornada.server", () => ({ jornadaEnabled: () => true, lerPedidosPagosDesde: pedidos }));

import { contarVendas, itensPorProduto, slugDoItem } from "@/lib/vendidos.server";
import { definirExtraDoSite, periodoVendas, soldFor, textoVendidos, vendidosVisiveis } from "@/lib/sales";
import { useVendidosDoSite } from "@/lib/use-vendidos";
import { provaDe } from "@/lib/prova-social";
import { Stars } from "@/components/site";

const fio = products.find((p) => p.slug === "progressiva-fio-de-luz")!;
const COMBO = "combo-fio-de-luz-shampoo-anti-residuo";
const ANTI = "shampoo-fio-de-luz-anti-residuo";
const PERFUMES = ["rubi", "ouro", "azul", "verde"].map((c) => `perfume-capilar-vonix-${c}`);

describe("vendidos somam as compras pagas no site", () => {
  it("acha o produto pelo nome do item do pedido, com ou sem o tamanho", () => {
    expect(slugDoItem(`${fio.name} (${fio.variants[0]!.label})`)).toBe(fio.slug);
    expect(slugDoItem(fio.name)).toBe(fio.slug);
    expect(slugDoItem("Produto que não existe (1 L)")).toBeNull();
  });

  it("soma as unidades por produto e ignora item estranho", () => {
    const nome = `${fio.name} (${fio.variants[0]!.label})`;
    expect(itensPorProduto([{ nome, quantidade: 2 }, { nome, quantidade: 1 }, { nome: "Outro (x)", quantidade: 5 }, { nome, quantidade: -3 }])).toEqual({ [fio.slug]: 3 });
  });

  it("o combo conta como combo e também em cada produto de dentro", () => {
    expect(contarVendas([{ pedido: "1", itens: { [COMBO]: 2 } }, { pedido: "2", itens: { [fio.slug]: 1 } }])).toEqual({ [COMBO]: 2, [fio.slug]: 3, [ANTI]: 2 });
  });

  it("todo combo do catálogo soma em pelo menos dois produtos de verdade", () => {
    for (const { slug } of products.filter((p) => p.slug.startsWith("combo-"))) {
      const dentro = Object.keys(contarVendas([{ pedido: "1", itens: { [slug]: 1 } }])).filter((s) => s !== slug);
      expect(dentro.length, slug).toBeGreaterThanOrEqual(2);
    }
  });

  it("a mesma venda, achada em dois lugares, conta uma vez", () => {
    const venda = { pedido: "137009954", itens: { [COMBO]: 1 } };
    expect(contarVendas([venda, venda])[fio.slug]).toBe(1);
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

describe("o contador com as vendas de 04/12 a 22/12/2026", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    definirExtraDoSite({});
    vi.restoreAllMocks();
  });
  /** Como o banco guarda hoje os três pedidos pagos do site. O da YouShop não pode contar aqui: ele vem pelo Bling. */
  const DO_BANCO = [
    { pedido: "135979940", itens: [{ nome: "Botox Vonix (1Kg)", quantidade: 1 }] },
    { pedido: "136668809", itens: [{ nome: "Perfume Capilar Vonix Azul Oceano (60ml)", quantidade: 1 }] },
    { pedido: "137009954", itens: [{ nome: "Combo Progressiva Fio de Luz + Shampoo Anti-Resíduo (1L + 1L)", quantidade: 1 }] },
    { pedido: "8G0PLSKSB2GSRHEH", itens: [{ nome: "Combo Progressiva Fio de Luz + Shampoo Anti-Resíduo", quantidade: 1 }] },
  ];
  const ler = async () => (await import("@/lib/vendidos.server")).vendidosDesdeOAcerto();

  it("antes: Fio de Luz 11, shampoo 8, Botox 9, Reparador 2, Banana e Mel 2, e nada nos outros", () => {
    definirExtraDoSite({});
    expect([fio.slug, ANTI, "botox-vonix", "reparador-de-pontas", "kit-banana-e-mel"].map(vendidosVisiveis)).toEqual([11, 8, 9, 2, 2]);
    expect(textoVendidos("kit-desmaia")).toBe("");
    expect(periodoVendas()).toBe("23/09 a 03/12/2026");
  });

  it("depois: Fio de Luz 14, shampoo 9, Botox 10, combo 2, Ultra Blond 1, 6 perfumes, Reparador 2 e Banana e Mel 2", async () => {
    pedidos.mockResolvedValue(DO_BANCO);
    definirExtraDoSite(await ler());
    expect(textoVendidos(fio.slug)).toBe("14 vendidos");
    expect(textoVendidos(ANTI)).toBe("9 vendidos");
    expect(textoVendidos("botox-vonix")).toBe("10 vendidos");
    expect(textoVendidos(COMBO)).toBe("2 vendidos");
    expect(textoVendidos("reparador-de-pontas")).toBe("2 vendidos");
    expect(textoVendidos("kit-banana-e-mel")).toBe("2 vendidos");
    expect(periodoVendas("kit-banana-e-mel")).toBe("desde 23/09/2026");
    expect(textoVendidos("kit-matizador-shampoo-e-mascara")).toBe("1 vendido");
    for (const p of PERFUMES) expect(textoVendidos(p)).toBe("6 perfumes vendidos");
    expect(periodoVendas(fio.slug)).toBe("desde 23/09/2026");
    expect(periodoVendas("kit-matizador-shampoo-e-mascara")).toBe("desde 04/12/2026");
  });

  it("com o banco fora do ar o número é o mesmo, pelas vendas já conferidas", async () => {
    pedidos.mockResolvedValue(DO_BANCO);
    const comBanco = await ler();
    vi.resetModules();
    pedidos.mockRejectedValue(new Error("supabase 503"));
    expect(await ler()).toEqual(comBanco);
  });

  it("os números antigos sem prova continuam escondidos", async () => {
    pedidos.mockResolvedValue(DO_BANCO);
    definirExtraDoSite(await ler());
    const comNumero = products.filter((p) => textoVendidos(p.slug)).map((p) => p.slug);
    expect(comNumero.sort()).toEqual([fio.slug, ANTI, "botox-vonix", COMBO, "kit-matizador-shampoo-e-mascara", "reparador-de-pontas", "kit-banana-e-mel", ...PERFUMES].sort());
  });

  it("card e página mostram o texto; o selo do perfume não usa o total da linha", async () => {
    definirExtraDoSite({ [fio.slug]: 2, "perfume-capilar-vonix": 12, "perfume-capilar-vonix-azul": 1 });
    fn.mockResolvedValue({ extra: {} });
    render(<Stars slug="perfume-capilar-vonix-ouro" compact />);
    expect(screen.getByTestId("card-vendidos")).toHaveTextContent(/^14 perfumes vendidos$/);
    cleanup();
    render(<Stars slug={fio.slug} />);
    expect(screen.getByText(/vendidos/)).toHaveTextContent("13 vendidos · desde 23/09/2026");
    cleanup();
    render(<Stars slug="kit-desmaia" compact />);
    expect(screen.queryByTestId("card-vendidos")).not.toBeInTheDocument();
    expect(provaDe(products.find((p) => p.slug === "perfume-capilar-vonix-azul")!).vendidos).toBe(1);
  });
});
