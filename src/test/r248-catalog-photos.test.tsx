import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AffiliateProductImage } from "@/components/affiliate-product-image";
import { AffiliateCurrentCombos } from "@/components/affiliate-current-combos";
import {
  affiliateCatalogPhotoSources,
  affiliateCatalogShowsComboItem,
} from "@/lib/affiliate-catalog-photos";
import { products } from "@/lib/store";
afterEach(cleanup);
const combo = "combo-sos-queratina-cistina";
describe("R248 official catalog photo fallback", () => {
  it("uses only the actual product lead and combo constituent photos, never fabricated combo filenames", () => {
    const sources = affiliateCatalogPhotoSources(combo);
    expect(sources).toEqual([
      "/images/products/sos-reconstrutor-capilar-480.webp",
      "/images/products/sos-reconstrutor-capilar.webp",
      "/images/products/sos-reconstrutor-capilar.jpg",
      "/images/products/queratina-com-cistina-molecular-480.webp",
      "/images/products/queratina-com-cistina-molecular.webp",
      "/images/products/queratina-com-cistina-molecular.jpg",
    ]);
    expect(affiliateCatalogShowsComboItem(combo)).toBe(true);
    expect(affiliateCatalogShowsComboItem("botox-vonix")).toBe(false);
    expect(affiliateCatalogPhotoSources("../unknown")).toEqual([]);
    expect(affiliateCatalogPhotoSources("plex-vonix")).toEqual([]);
    for (const p of products) {
      const sources = affiliateCatalogPhotoSources(p.slug);
      expect(sources.length).toBeGreaterThan(0);
      expect(new Set(sources).size).toBe(sources.length);
      expect(sources.every((path) => path.startsWith("/images/products/"))).toBe(true);
    }
  });
  it("falls through to a second official item and then neutral placeholder, resetting on product change", () => {
    const { container, rerender } = render(
      <AffiliateProductImage slug={combo} className="aspect-square" />,
    );
    const img = () => container.querySelector("img")!;
    expect(img()).toHaveAttribute("src", "/images/products/sos-reconstrutor-capilar-480.webp");
    for (let i = 0; i < 3; i++) fireEvent.error(img());
    expect(img()).toHaveAttribute(
      "src",
      "/images/products/queratina-com-cistina-molecular-480.webp",
    );
    for (let i = 0; i < 3; i++) fireEvent.error(img());
    expect(container.querySelector("img")).toBeNull();
    rerender(<AffiliateProductImage slug="botox-vonix" className="aspect-square" />);
    expect(img()).toHaveAttribute("src", "/images/products/botox-vonix-480.webp");
  });
  it("keeps historical availability and identifies the photo as one item in the actual gallery", () => {
    render(<AffiliateCurrentCombos />);
    const gallery = screen.getByTestId("affiliate-c161-combos");
    fireEvent.click(within(gallery).getByRole("button", { name: "Explorar novos combos" }));
    fireEvent.change(within(gallery).getByRole("searchbox"), {
      target: { value: "Queratina com Cistina" },
    });
    const card = gallery.querySelector('a[href="/produto/' + combo + '"]')!;
    expect(card).toBeInTheDocument();
    expect(card).toHaveTextContent("Referência histórica");
    expect(card).toHaveTextContent("Foto de um dos itens do combo");
    const img = () => card.querySelector("img")!;
    for (let i = 0; i < 3; i++) fireEvent.error(img());
    expect(img()).toHaveAttribute(
      "src",
      "/images/products/queratina-com-cistina-molecular-480.webp",
    );
    expect(card).toHaveTextContent("Foto de um dos itens do combo");
  });
});
