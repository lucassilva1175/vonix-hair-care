// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, renderHook, screen, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useHydrated: () => true,
}));
import { OrderBump } from "@/components/order-bump";
import { getProduct, useCart } from "@/lib/store";
import { upsellPlan } from "@/lib/upsell";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("order bump do checkout", () => {
  it("sugere um item que combina com o carrinho e ele entra e sai com um toque", () => {
    const cart = renderHook(() => useCart());
    const base = getProduct("progressiva-fio-de-luz") ?? getProduct("kit-banana-e-mel")!;
    act(() => cart.result.current.add(base.slug, base.variants[0]!.label, 1));
    const esperado = upsellPlan([base.slug], 1).items[0]!.product;
    render(<OrderBump />);
    expect(screen.getByTestId("order-bump")).toHaveTextContent(esperado.name);
    const botao = screen.getByRole("button", { name: "Sim, quero adicionar" });
    fireEvent.click(botao);
    expect(cart.result.current.lines.map((l) => l.slug)).toContain(esperado.slug);
    expect(botao).toHaveAttribute("aria-pressed", "true");
    // o cartão não troca de produto depois de adicionar
    expect(screen.getByTestId("order-bump")).toHaveTextContent(esperado.name);
    fireEvent.click(botao);
    expect(cart.result.current.lines.map((l) => l.slug)).not.toContain(esperado.slug);
    act(() => cart.result.current.clear());
  });

  it("quando o combo já traz o item do carrinho, troca em vez de somar, e dá para desfazer", () => {
    const cart = renderHook(() => useCart());
    act(() => cart.result.current.add("botox-vonix", "1Kg", 1));
    render(<OrderBump />);
    const caixa = screen.getByTestId("order-bump");
    expect(caixa).toHaveTextContent("Troque pelo combo");
    expect(caixa).toHaveTextContent(/208,90\s+no Pix/);
    expect(caixa).toHaveTextContent(/219,90\s+no cartão/);
    expect(caixa).not.toHaveTextContent("231,47");
    expect(screen.getByTestId("order-bump-troca")).toHaveTextContent(/43,70 a mais no Pix \(R\$\s46,00 no cartão\)/);
    const botao = screen.getByRole("button", { name: "Trocar pelo combo" });
    fireEvent.click(botao);
    expect(cart.result.current.lines.map((l) => [l.slug, l.qty])).toEqual([["combo-botox-vonix-anti-residuo", 1]]);
    expect(cart.result.current.netSubtotal).toBe(219.9);
    expect(botao).toHaveTextContent("Trocado (toque para desfazer)");
    fireEvent.click(botao);
    expect(cart.result.current.lines.map((l) => [l.slug, l.qty])).toEqual([["botox-vonix", 1]]);
    act(() => cart.result.current.clear());
  });

  it("com 2 Botox, troca só um e mantém o outro", () => {
    const cart = renderHook(() => useCart());
    act(() => cart.result.current.add("botox-vonix", "1Kg", 2));
    render(<OrderBump />);
    fireEvent.click(screen.getByRole("button", { name: "Trocar pelo combo" }));
    expect(cart.result.current.lines.map((l) => [l.slug, l.qty])).toEqual([["botox-vonix", 1], ["combo-botox-vonix-anti-residuo", 1]]);
    act(() => cart.result.current.clear());
  });
});
