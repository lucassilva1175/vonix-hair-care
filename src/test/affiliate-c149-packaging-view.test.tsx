import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AffiliateProductDiscoveryStrip } from "@/components/affiliate-product-discovery-strip";

afterEach(cleanup);

describe("C149: só fotos dos produtos, sem a sacolinha", () => {
  it("mostra a foto do produto em cada cartão e não oferece a troca para embalagens", () => {
    render(<AffiliateProductDiscoveryStrip />);
    const cards = screen.getAllByTestId("affiliate-c132-product-card");
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards)
      expect(within(card).getByRole("img").getAttribute("src")).toMatch(/^\/images\/products\//);
    expect(screen.queryByTestId("affiliate-c149-packaging-toggle")).toBeNull();
    expect(screen.queryByRole("button", { name: /embalagens/i })).toBeNull();
  });
});
