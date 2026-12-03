import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { existsSync } from "node:fs";
import { AffiliateCurrentCombos } from "@/components/affiliate-current-combos";
import { resolveEditorialReferences } from "@/lib/affiliate-editorial-references";
import { getProduct, vitrineCatalogo } from "@/lib/store";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
afterEach(cleanup);
describe("R63 latest official combo integration", () => {
  it("finds, displays and saves the newly synchronized official combo", () => {
    const slug = "combo-botox-vonix-anti-residuo";
    const product = getProduct(slug);
    expect(product).toBeDefined();
    expect(vitrineCatalogo.some((p) => p.slug === slug)).toBe(true);
    render(<AffiliateCurrentCombos />);
    fireEvent.click(screen.getByRole("button", { name: "Explorar novos combos" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "botox anti residuo" } });
    const section = screen.getByTestId("affiliate-c161-combos");
    const link = within(section)
      .getAllByRole("link")
      .find((a) => a.getAttribute("href") === "/produto/" + slug);
    expect(link).toBeDefined();
    expect(existsSync("public" + link!.querySelector("img")!.getAttribute("src"))).toBe(true);
    const parent = link!.parentElement!;
    fireEvent.click(within(parent).getByRole("button", { name: /Adicionar/ }));
    expect(
      within(screen.getByTestId("affiliate-reference-shortlist")).getByRole("link", {
        name: product!.name,
      }),
    ).toBeInTheDocument();
    expect(resolveEditorialReferences([slug])[0]?.href).toBe("/produto/" + slug);
  });
});
