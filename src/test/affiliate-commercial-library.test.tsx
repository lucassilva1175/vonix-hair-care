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
    const eligible = new Set(
      media.flatMap((x) => x.slugs).filter((s) => getProduct(s) && !OUT_OF_STOCK.has(s)),
    );
    fireEvent.click(within(section).getByRole("button", { name: "Mais vídeos" }));
    const revealRemaining = () => {
      let links = within(section).getAllByRole("link");
      while (links.length < eligible.size) {
        const previousCount = links.length;
        const more = within(section).getByRole("button", { name: /Mostrar mais \d+ linhas/ });
        fireEvent.click(more);
        links = within(section).getAllByRole("link");
        expect(links.length).toBeGreaterThan(previousCount);
        expect(links[previousCount]).toHaveFocus();
      }
      expect(links).toHaveLength(eligible.size);
      expect(within(section).queryByRole("button", { name: /Mostrar mais/ })).toBeNull();
      expect(new Set(links.map((l) => l.getAttribute("href")!.split("/").pop()))).toEqual(eligible);
      return links;
    };
    const links = revealRemaining();
    expect(links[0]).toHaveTextContent("8 vídeos associados");
    expect(section.innerHTML).not.toMatch(/<video|\/depoimentos\//);
    fireEvent.click(within(section).getByRole("button", { name: "Nome A–Z" }));
    const alphabetical = revealRemaining();
    const names = alphabetical.map(
      (link) => getProduct(link.getAttribute("href")!.split("/").pop()!)!.name,
    );
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "pt-BR")));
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
