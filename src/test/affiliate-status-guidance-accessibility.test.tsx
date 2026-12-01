import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AffiliateStatusGuidance } from "@/components/affiliate-status-guidance";

afterEach(cleanup);
describe("Accessible guidance for private candidate statuses", () => {
  it("associates each status card with its own unique title", () => {
    render(
      <>
        <AffiliateStatusGuidance status="pendente" />
        <AffiliateStatusGuidance status="aprovada" />
        <AffiliateStatusGuidance status="recusada" mode="email" />
      </>,
    );
    const cards = screen.getAllByTestId("affiliate-c59-next-action");
    const ids = cards.map((card) => card.getAttribute("aria-labelledby"));
    expect(new Set(ids).size).toBe(3);
    for (const card of cards) {
      const id = card.getAttribute("aria-labelledby")!;
      expect(card).toContainElement(document.getElementById(id));
      expect(card.querySelector("a")).toHaveAttribute("rel", "noreferrer");
    }
  });
  it("keeps email guidance distinct and does not promise acceptance or a payment", () => {
    render(<AffiliateStatusGuidance status="pendente" mode="email" />);
    expect(screen.getByText(/conta verificada/)).toBeVisible();
    expect(screen.queryByText(/Guarde seu código privado/)).not.toBeInTheDocument();
  });
});
