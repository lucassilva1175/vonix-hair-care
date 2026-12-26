import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  nav: vi.fn(),
  cart: { lines: [] as Array<Record<string, unknown>>, comprarSo: vi.fn(), setQty: vi.fn() },
}));
vi.mock("@tanstack/react-router", async (o) => ({
  ...(await o<typeof import("@tanstack/react-router")>()),
  useNavigate: () => m.nav,
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/lib/store", async (o) => ({ ...(await o<typeof import("@/lib/store")>()), useCart: () => m.cart }));

import { ComboDestaque } from "@/routes/produto.$slug";
import { getProduct } from "@/lib/store";

const linha = (slug: string, qty = 1) => ({ slug, variant: getProduct(slug)!.variants[0]!.label, qty, product: getProduct(slug) });

describe("botão Levar o combo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.cart.lines = [];
  });
  afterEach(cleanup);

  it.each(["progressiva-fio-de-luz", "botox-vonix"])("%s mostra a diferença no Pix", (slug) => {
    render(<ComboDestaque slug={slug} />);
    expect(screen.getByTestId("combo-destaque")).toHaveTextContent(/\+ R\$\s43,70 no Pix e o shampoo vai junto/);
  });

  it("leva só o combo ao pagamento", () => {
    render(<ComboDestaque slug="botox-vonix" />);
    fireEvent.click(screen.getByRole("button", { name: "Levar o combo" }));
    expect(m.cart.comprarSo).toHaveBeenCalledWith("combo-botox-vonix-anti-residuo", expect.any(String), 1);
    expect(m.cart.setQty).not.toHaveBeenCalled();
    expect(m.nav).toHaveBeenCalledWith({ to: "/checkout" });
  });

  it("troca o avulso que já estava no carrinho, sem somar dois", () => {
    m.cart.lines = [linha("botox-vonix", 2)];
    render(<ComboDestaque slug="botox-vonix" />);
    fireEvent.click(screen.getByRole("button", { name: "Levar o combo" }));
    expect(m.cart.setQty).toHaveBeenCalledWith("botox-vonix", expect.any(String), 1, undefined);
    expect(m.cart.comprarSo).toHaveBeenCalledTimes(1);
  });

  it("com o combo já no carrinho, vai ao pagamento sem tirar avulso", () => {
    m.cart.lines = [linha("combo-botox-vonix-anti-residuo")];
    render(<ComboDestaque slug="botox-vonix" />);
    fireEvent.click(screen.getByRole("button", { name: "Levar o combo" }));
    expect(m.cart.setQty).not.toHaveBeenCalled();
    expect(m.nav).toHaveBeenCalledWith({ to: "/checkout" });
  });
});
