import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { AffiliateOfficialEvidenceLinks } from "@/components/affiliate-official-evidence-links";
import { AffiliateCurrentCombos } from "@/components/affiliate-current-combos";
import { getProduct, OUT_OF_STOCK } from "@/lib/store";
import media from "@/data/provas-em-video.json";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("Commercial library", () => {
  it("discovers every eligible official video association and supports sorted filtering", () => {
    render(<AffiliateOfficialEvidenceLinks variant="videos" />);
    const section = screen.getByTestId("affiliate-c156-source-videos");
    // Produto com formol (linha Botox Line) não vira peça de afiliada.
    const eligible = new Set(
      media
        .flatMap((x) => x.slugs)
        .filter((s) => getProduct(s) && !OUT_OF_STOCK.has(s) && !/^(combo-)?botox-line/.test(s)),
    );
    expect(eligible.size).toBe(12);
    fireEvent.click(within(section).getByRole("button", { name: "Mais vídeos" }));
    const links = within(section).getAllByRole("link");
    expect(new Set(links.map((l) => l.getAttribute("href")!.split("/").pop()))).toEqual(eligible);
    expect(links[0]).toHaveTextContent("8 vídeos associados");
    expect(section.innerHTML).not.toMatch(/<video|\/depoimentos\//);
    fireEvent.click(within(section).getByRole("button", { name: "Nome A–Z" }));
    expect(within(section).getAllByRole("link")).toHaveLength(eligible.size);
    fireEvent.click(within(section).getByRole("button", { name: "Limpar filtros do acervo" }));
    expect(within(section).getAllByRole("link")).toHaveLength(6);
  });
  it("keeps product cards usable even when every image fails", () => {
    render(<AffiliateCurrentCombos />);
    fireEvent.click(screen.getByRole("button", { name: "Explorar novos combos" }));
    const link = screen.getAllByRole("link")[0]!;
    const url = link.getAttribute("href");
    for (let i = 0; i < 3; i++) {
      const img = link.querySelector("img");
      if (img) fireEvent.error(img);
    }
    expect(link.querySelector("img")).toBeNull();
    expect(link).toHaveAttribute("href", url);
    expect(link).toHaveTextContent("Ver composição");
  });
  it("provides a safe fallback when reference export is unavailable", () => {
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL(): never {
          throw Error("unavailable");
        }
      },
    );
    render(<AffiliateCurrentCombos />);
    fireEvent.click(screen.getByRole("button", { name: "Explorar novos combos" }));
    fireEvent.click(
      screen.getAllByRole("button", { name: /Adicionar .* à lista de referências/ })[0]!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Baixar referências" }));
    expect(screen.getByText(/Não foi possível preparar o download/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar minha lista" }));
    expect(screen.queryByRole("button", { name: "Baixar referências" })).toBeNull();
  });
});
