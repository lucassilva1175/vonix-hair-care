import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AffiliateCurrentCombos } from "@/components/affiliate-current-combos";
import { AffiliateOfficialEvidenceLinks } from "@/components/affiliate-official-evidence-links";

afterEach(cleanup);

function Journey() {
  const selection = useState<string[]>([]);
  return (
    <>
      <AffiliateCurrentCombos referenceSelection={selection} />
      <AffiliateOfficialEvidenceLinks variant="videos" referenceSelection={selection} />
    </>
  );
}

describe("R29 integrated catalog", () => {
  it("shares references, filters the current catalog, and removes selection from either section", () => {
    render(<Journey />);
    const store = screen.getByTestId("affiliate-c161-combos");
    const videos = screen.getByTestId("affiliate-c156-source-videos");
    fireEvent.click(within(store).getByRole("button", { name: "Explorar novos combos" }));
    fireEvent.click(
      within(store).getAllByRole("button", { name: /Adicionar .* à lista de referências/ })[0]!,
    );
    const basket = within(videos).getByRole("region", { name: "Minha lista de inspiração" });
    expect(basket).toHaveTextContent("1 de 6");
    fireEvent.click(within(store).getByRole("button", { name: "Somente minhas referências (1)" }));
    expect(
      within(store).queryAllByRole("button", { name: /Adicionar .* à lista de referências/ }),
    ).toHaveLength(0);
    expect(
      within(store).getByRole("link", { name: "Explorar demonstrações oficiais" }),
    ).toHaveAttribute("href", "#catalogo-em-video");
    fireEvent.click(within(basket).getByRole("button", { name: /Remover referência:/ }));
    expect(basket).toHaveTextContent("0 de 6");
    expect(store).toHaveTextContent("Nenhuma referência nesta seleção");
    fireEvent.click(within(store).getByRole("button", { name: "Limpar todos os filtros" }));
    expect(
      within(store).getAllByRole("button", { name: /Adicionar .* à lista de referências/ }).length,
    ).toBeGreaterThan(0);
  });
});
