import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AffiliateJourneyNav } from "@/components/affiliate-journey-nav";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
afterEach(cleanup);

describe("R61 navigation", () => {
  it.each(["closed", "loading", "limited", "unavailable"] as const)(
    "opens only a safe preview when %s",
    (status) => {
      const onSafePreview = vi.fn();
      render(<AffiliateJourneyNav status={status} sourceLinked onSafePreview={onSafePreview} />);
      const nav = screen.getByRole("navigation", { name: "Escolha sua próxima etapa" });
      const action = within(nav).getByRole("link", { name: "Explorar prévia segura" });
      expect(action).toHaveAttribute("href", "#inscricao");
      fireEvent.click(action);
      expect(onSafePreview).toHaveBeenCalledOnce();
      expect(nav.querySelector("form,input")).toBeNull();
    },
  );
  it("routes open applications to the existing form without preview and preserves honest links", () => {
    const onSafePreview = vi.fn();
    render(<AffiliateJourneyNav status="open" sourceLinked onSafePreview={onSafePreview} />);
    const nav = screen.getByRole("navigation", { name: "Escolha sua próxima etapa" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "#avaliacoes-rapidas",
      "#vitrine-afiliadas",
      "#catalogo-em-video",
      "#ganhos",
      "#simular-comissoes",
      "#estilos-criativos",
      "#planejamento-criativo",
      "#primeira-semana",
      "#duvidas",
      "/consultar-candidatura",
      "#inscricao",
    ]);
    expect(within(nav).getByRole("link", { name: "Produtos e combos" })).toHaveAttribute("href", "#vitrine-afiliadas");
    expect(within(nav).getByRole("link", { name: "Minha primeira semana" })).toHaveAttribute("href", "#primeira-semana");
    fireEvent.click(within(nav).getByRole("link", { name: "Ir para a candidatura" }));
    expect(onSafePreview).not.toHaveBeenCalled();
  });
  it("omits the unavailable source anchor in the alternate editorial preview", () => {
    render(<AffiliateJourneyNav status="closed" sourceLinked={false} onSafePreview={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Escolha sua próxima etapa" });
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).not.toContain("#avaliacoes-rapidas");
    expect(hrefs).not.toContain("#planejamento-criativo");
    expect(hrefs).not.toContain("#vitrine-afiliadas");
    expect(hrefs).not.toContain("#primeira-semana");
    expect(hrefs).toContain("#catalogo-em-video");
    expect(hrefs).toContain("#estilos-criativos");
    expect(hrefs).toContain("#inscricao");
  });
});
