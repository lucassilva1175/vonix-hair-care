import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AffiliateOfficialEvidenceLinks } from "@/components/affiliate-official-evidence-links";

afterEach(cleanup);

function Catalog() {
  const selection = useState<string[]>([]);
  return <AffiliateOfficialEvidenceLinks variant="videos" referenceSelection={selection} />;
}

describe("R28 official research basket", () => {
  it("keeps saved products visible, allows removal, and restores the full catalog", () => {
    render(<Catalog />);
    const section = screen.getByTestId("affiliate-c156-source-videos");
    const basket = within(section).getByRole("region", { name: "Minha lista de inspiração" });
    expect(basket).toHaveTextContent("0 de 6");
    const add = within(section).getAllByRole("button", {
      name: /Adicionar .* ao planejamento/,
    })[0]!;
    fireEvent.click(add);
    expect(basket).toHaveTextContent("1 de 6");
    expect(
      within(basket)
        .getAllByRole("link")
        .some((link) => link.getAttribute("href")?.includes("/produto/")),
    ).toBe(true);
    fireEvent.click(within(section).getByRole("button", { name: "Minhas referências (1)" }));
    expect(within(section).getByRole("button", { name: "Minhas referências (1)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(within(basket).getByRole("button", { name: /Remover referência:/ }));
    expect(basket).toHaveTextContent("0 de 6");
    expect(section).toHaveTextContent("Nenhuma referência corresponde aos filtros");
    fireEvent.click(within(section).getByRole("button", { name: "Limpar filtros do acervo" }));
    expect(within(section).getByRole("button", { name: "Minhas referências (0)" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      within(section).getAllByRole("button", { name: /Adicionar .* ao planejamento/ }).length,
    ).toBeGreaterThan(0);
    expect(section.innerHTML).not.toMatch(/<video|\/depoimentos\/|\/provas\//);
  });

  it("shows real media counts with official source attribution, without republishing customer media", () => {
    render(<AffiliateOfficialEvidenceLinks variant="reviews" />);
    const section = screen.getByTestId("affiliate-c156-source-reviews");
    expect(section).toHaveTextContent("3 avaliações com vídeo e 1 com foto");
    expect(section).toHaveTextContent("não depoimentos de afiliadas");
    expect(section.innerHTML).not.toMatch(/<video|\/depoimentos\/|\/provas\//);
  });
});
