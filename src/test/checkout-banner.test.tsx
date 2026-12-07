// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CheckoutBanner } from "@/components/checkout-banner";

afterEach(cleanup);

describe("banner de frete do checkout", () => {
  it("usa a arte do dono e escreve o mínimo atual por cima", () => {
    render(<CheckoutBanner />);
    const banner = screen.getByTestId("banner-frete-checkout");
    expect(banner.querySelector("img")?.getAttribute("src")).toBe("/images/banners/checkout-frete.webp");
    expect(banner.textContent).toBe("R$ 180,00");
  });
});
