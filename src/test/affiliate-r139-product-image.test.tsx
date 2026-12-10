import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AffiliateProductImage } from "@/components/affiliate-product-image";

afterEach(cleanup);
describe("official product image fallback", () => {
  it("tries same-product assets and shows a neutral placeholder when exhausted", () => {
    const { container, rerender } = render(
      <AffiliateProductImage slug="botox-vonix" className="aspect-square" />,
    );
    const image = () => container.querySelector("img")!;
    expect(image()).toHaveAttribute("src", "/images/products/botox-vonix-480.webp");
    fireEvent.error(image());
    expect(image()).toHaveAttribute("src", "/images/products/botox-vonix.webp");
    fireEvent.error(image());
    expect(image()).toHaveAttribute("src", "/images/products/botox-vonix.jpg");
    fireEvent.error(image());
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("span")).toHaveAttribute("aria-hidden", "true");
    rerender(<AffiliateProductImage slug="progressiva-fio-de-luz" className="aspect-square" />);
    expect(image()).toHaveAttribute("src", "/images/products/progressiva-fio-de-luz-480.webp");
  });
});
