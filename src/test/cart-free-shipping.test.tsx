// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CartFreeShipping, foraDaSugestao, sugestaoFreteGratis } from "@/components/cart-free-shipping";
import { getProduct, lineTotals, useCart } from "@/lib/store";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("progresso e sugestão de frete grátis", () => {
  it("usa o total após o desconto da linha e libera o frete exatamente em R$ 179,90", () => {
    const desconto = lineTotals(180, 1, "comp5", "produto-comum");
    expect(sugestaoFreteGratis([desconto])).not.toBeNull();
    expect(sugestaoFreteGratis([{ gross: 179.89, net: 179.89 }])).not.toBeNull();
    expect(sugestaoFreteGratis([{ gross: 179.9, net: 179.9 }])).toBeNull();
  });

  it("prefere o produto mais barato que completa o valor", () => {
    expect(sugestaoFreteGratis([{ gross: 130.1, net: 130.1 }])?.product.slug).toBe("perfume-capilar-vonix-rubi");
    expect(sugestaoFreteGratis([{ gross: 129.9, net: 129.9 }])?.product.slug).toBe("ampola-de-hidratacao-mousse-flash");
  });

  it("reconhece produtos com formol e combos que os contêm", () => {
    for (const slug of [
      "progressiva-diamond",
      "botox-line",
      "botox-line-matizador",
      "combo-diamond-shampoo-anti-residuo",
      "combo-diamond-defrizante",
      "combo-botox-line-shampoo",
    ]) {
      const p = getProduct(slug);
      expect(p && foraDaSugestao(p), slug).toBe(true);
    }
    for (const total of [0, 20, 100, 150, 179.89]) {
      const sugestao = sugestaoFreteGratis([{ gross: total, net: total }]);
      expect(sugestao && foraDaSugestao(sugestao.product)).toBe(false);
    }
  });

  it("não sugere a Selagem Térmica Diamond nem o combo dela", () => {
    for (const slug of ["selagem-termica-diamond", "combo-selagem-diamond-shampoo"]) {
      const p = getProduct(slug);
      expect(p && foraDaSugestao(p), slug).toBe(true);
    }
    expect(sugestaoFreteGratis([{ gross: 70.9, net: 70.9 }])?.product.slug).not.toContain("selagem");
  });

  it("aparece também no carrinho da YouShop, avisando que SP e MG não pagam frete", () => {
    const cart = renderHook(() => useCart());
    act(() => cart.result.current.add("kit-banana-e-mel", "Kit", 1));
    const aviso = "Para SP e MG, este carrinho já tem frete grátis.";
    const { rerender } = render(<CartFreeShipping youshop />);
    expect(screen.getByTestId("free-shipping-progress")).toHaveTextContent("Faltam R$ 43,00 para o frete grátis");
    expect(screen.getByText(aviso)).toBeInTheDocument();
    rerender(<CartFreeShipping />);
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
    rerender(<CartFreeShipping youshop />);
    act(() => cart.result.current.add("perfume-capilar-vonix-rubi", "60ml", 1));
    expect(screen.getByTestId("free-shipping-progress")).toHaveTextContent("Você ganhou frete grátis");
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();
    act(() => cart.result.current.clear());
  });

  it("adiciona a sugestão pela ação do carrinho e mostra o frete ganho", () => {
    const cart = renderHook(() => useCart());
    act(() => cart.result.current.add("kit-banana-e-mel", "Kit", 1));
    render(<CartFreeShipping />);
    expect(screen.getByTestId("free-shipping-progress")).toHaveTextContent("Faltam R$ 43,00 para o frete grátis");
    expect(screen.getByTestId("free-shipping-suggestion")).toHaveTextContent("Perfume Capilar Vonix Rubi Preciosa");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(cart.result.current.lines.map((l) => l.slug)).toContain("perfume-capilar-vonix-rubi");
    expect(screen.getByTestId("free-shipping-progress")).toHaveTextContent("Você ganhou frete grátis");
    expect(screen.queryByTestId("free-shipping-suggestion")).not.toBeInTheDocument();
    act(() => cart.result.current.clear());
  });
});
