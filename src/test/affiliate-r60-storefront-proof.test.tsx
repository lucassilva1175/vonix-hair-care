import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ track }));
import { AffiliateStorefrontProof } from "@/components/affiliate-storefront-proof";

afterEach(() => {
  cleanup();
  track.mockClear();
});

describe("R60 official storefront evidence", () => {
  it("identifies dated first-party product figures, never affiliate performance", () => {
    const { container } = render(<AffiliateStorefrontProof />);
    const proof = screen.getByTestId("affiliate-r60-storefront-proof");
    expect(proof).toHaveTextContent("03/12/2026");
    expect(proof).toHaveTextContent("128 unidades vendidas");
    expect(proof).toHaveTextContent("58 unidades vendidas");
    expect(proof).toHaveTextContent("Não são vendas de afiliadas");
    expect(proof).toHaveTextContent("contadores em tempo real");
    expect(within(proof).getAllByRole("article")).toHaveLength(2);
    expect(container.querySelectorAll("video, iframe, blockquote")).toHaveLength(0);
    expect(container.querySelectorAll("img")).toHaveLength(2);
    for (const image of container.querySelectorAll("img")) {
      expect(image.getAttribute("src")).toMatch(/^\/images\/products\/[a-z-]+-480\.webp$/);
    }
  });

  it("links only to actual official sources with safe external navigation and aggregate events", () => {
    render(<AffiliateStorefrontProof />);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://vonixhair.com/",
      "https://vonixhair.com/produto/progressiva-fio-de-luz",
      "https://vonixhair.com/produto/botox-vonix",
      "https://vonixhair.com/produto/combo-botox-vonix-anti-residuo",
    ]);
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      fireEvent.click(link);
    }
    expect(track.mock.calls).toEqual(Array(4).fill(["affiliate_catalog_source_open"]));
  });
});
