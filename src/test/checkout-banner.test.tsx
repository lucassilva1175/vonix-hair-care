// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CheckoutBanner } from "@/components/checkout-banner";

afterEach(cleanup);

describe("banner de frete do checkout", () => {
  it("mostra o mínimo atual em texto e a regra de SP e MG", () => {
    render(<CheckoutBanner />);
    const t = (screen.getByTestId("banner-frete-checkout").textContent ?? "").replace(/ /g, " ");
    expect(t).toContain("Frete grátis");
    expect(t).toContain("a partir de R$ 250");
    expect(t).toContain("Em SP e MG, em qualquer valor");
    expect(t).not.toContain("229");
  });
});
