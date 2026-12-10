import type { ComponentType, ReactNode, AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const server = vi.hoisted(() => ({ status: vi.fn(), submit: vi.fn() }));
const analytics = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: analytics.track }));
vi.mock("@/lib/affiliate-functions", () => ({
  getAffiliateRecruitmentStatus: server.status,
  submitAffiliateApplication: server.submit,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: ComponentType }) => options,
  Link: ({
    children,
    to,
    ...rest
  }: { children: ReactNode; to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/affiliate-shell", () => ({
  AffiliateShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/lib/store", async (original) => ({
  ...(await original<typeof import("@/lib/store")>()),
  SITE_URL: "https://vonixhair.com",
}));
vi.mock("@/components/affiliate-simple-form", () => ({
  AffiliateSimpleForm: ({ preview }: { preview: boolean }) => (
    <div data-testid="c156-form">{preview ? "Simulação protegida" : "Inscrição real"}</div>
  ),
}));
import { AffiliateApplicationPage, Route } from "@/routes/seja-afiliada";
const forbidden =
  /\/depoimentos\/|\/provas\/|review-depoimento-|Mariana Andrade|Ayla Muniz|Fernanda Assis|Ana Paula/;
beforeEach(() => {
  server.status.mockReset().mockResolvedValue({ open: false });
  server.submit.mockReset();
  analytics.track.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", window.location.pathname);
});
describe("C156 public source-linked media release", () => {
  it("uses source links in the actual route and SSR, including forged query flags", async () => {
    const Component = (Route as unknown as { component: ComponentType }).component;
    window.history.replaceState(
      null,
      "",
      "/seja-afiliada?sourceLinked=false&media=embedded#avaliacoes-rapidas",
    );
    const html = renderToStaticMarkup(<Component />);
    expect(html).not.toMatch(forbidden);
    const { container } = render(<Component />);
    await screen.findByText("Inscrições em preparação");
    const proof = screen.getByTestId("affiliate-c156-source-teaser");
    const form = container.querySelector("#inscricao")!;
    const quickNav = screen.getByRole("navigation", { name: "Escolha sua próxima etapa" });
    for (const anchor of within(quickNav).getAllByRole("link")) {
      const href = anchor.getAttribute("href")!;
      if (href.startsWith("#")) expect(container.querySelectorAll(href)).toHaveLength(1);
    }
    expect(proof).toHaveAttribute("id", "avaliacoes-rapidas");
    const storefrontProof = within(proof).getByTestId("affiliate-r60-storefront-proof");
    expect(
      storefrontProof.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(storefrontProof).toHaveTextContent("9 unidades vendidas");
    expect(storefrontProof).toHaveTextContent("7 unidades vendidas");
    expect(screen.queryByTestId("affiliate-c156-source-preview")).not.toBeInTheDocument();
    const simulator = screen.getByTestId("vonix-c69-optional-simulator") as HTMLDetailsElement;
    const simulatorLink = screen.getByRole("link", { name: "Simular comissão" });
    expect(simulatorLink).toHaveAttribute("href", "#simular-comissoes");
    expect(simulator.open).toBe(false);
    fireEvent.click(simulatorLink, { ctrlKey: true });
    expect(simulator.open).toBe(false);
    fireEvent.click(simulatorLink);
    expect(simulator.open).toBe(true);
    const journey = screen.getByTestId("affiliate-c135-steps-list");
    const steps = within(journey).getAllByRole("listitem", { hidden: true });
    expect(steps[0]).toHaveTextContent("Apresente seu perfil");
    expect(steps[1]).toHaveTextContent("Guarde seu código");
    expect(steps[2]).toHaveTextContent("Acompanhe a seleção");
    expect(proof.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      within(proof).getByRole("link", { name: /Ver avaliações na loja oficial/ }),
    ).toHaveAttribute("href", "/produto/botox-vonix");
    expect(proof).toHaveTextContent("não depoimentos de afiliadas");
    expect(within(proof).getByTestId("affiliate-c157-review-count")).toHaveTextContent(
      "4 avaliações publicadas",
    );
    const reviewLink = within(proof).getByRole("link", { name: /Ver avaliações na loja oficial/ });
    expect(reviewLink).toHaveAttribute("target", "_blank");
    expect(reviewLink).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(reviewLink);
    expect(analytics.track).toHaveBeenCalledExactlyOnceWith("affiliate_review_source_open");
    for (const id of [
      "inscricao",
      "avaliacoes-rapidas",
      "avaliacoes-produtos",
      "catalogo-em-video",
    ])
      expect(container.querySelectorAll("#" + id)).toHaveLength(1);
    const gate = screen.getByTestId("affiliate-c96-discovery-gate") as HTMLDetailsElement;
    const marketLink = within(proof).getByRole("link", { name: /Veja os dados de vendas/ });
    expect(marketLink).toHaveAttribute("href", "#avaliacoes-produtos");
    fireEvent.click(marketLink);
    expect(gate.open).toBe(true);
    gate.open = false;
    const brandEvidence = within(proof).getByTestId("affiliate-c170-early-brand-evidence");
    expect(brandEvidence).toHaveTextContent("480+");
    const storefront = screen.getByTestId("affiliate-c161-combos");
    const storefrontLink = within(brandEvidence).getByRole("link", { name: "Ver vitrine atual" });
    expect(storefrontLink).toHaveAttribute("href", "#vitrine-afiliadas");
    expect(storefront).toHaveAttribute("id", "vitrine-afiliadas");
    expect(within(storefront).queryByRole("searchbox")).not.toBeInTheDocument();
    fireEvent.click(storefrontLink, { ctrlKey: true });
    expect(within(storefront).queryByRole("searchbox")).not.toBeInTheDocument();
    fireEvent.click(storefrontLink);
    expect(within(storefront).getByRole("searchbox")).toBeInTheDocument();
    fireEvent.click(within(brandEvidence).getByRole("link", { name: /Explorar inspirações/ }));
    expect(gate.open).toBe(true);
    gate.open = false;
    fireEvent.click(screen.getByTestId("affiliate-c152-video-link"));
    expect(gate.open).toBe(true);
    expect(server.submit).not.toHaveBeenCalled();
  }, 15000);
  it("connects official video sources to the first-week preparation without enrolling", async () => {
    render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    fireEvent.click(screen.getByTestId("affiliate-c152-video-link"));
    const videos = screen.getByTestId("affiliate-c156-source-videos");
    expect(within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ })).toHaveLength(6);
    expect(videos.querySelectorAll("img")).toHaveLength(6);
    expect(within(videos).getByTestId("affiliate-c157-video-count")).toHaveTextContent(
      "Mostrando 6 de 6 linhas. 19 vínculos de vídeos no resultado; 6 na vitrine atual.",
    );
    expect(videos).toHaveTextContent("8 vídeos associados");
    expect(
      within(videos)
        .getAllByRole("article")
        .every((card) => card.textContent?.includes("Vitrine atual")),
    ).toBe(true);
    const preparation = within(videos).getAllByRole("link", {name:/Preparar semana com/});
    expect(preparation.length).toBeGreaterThan(0);
    expect(preparation.every(link=>link.getAttribute("href")==="#primeira-semana")).toBe(true);
    const kit = preparation[0]!;
    const selectedSlug = kit.closest("article")?.querySelector<HTMLAnchorElement>('a[href^="/produto/"]')?.getAttribute("href")?.split("/").at(-1);
    expect(selectedSlug).toBeTruthy();
    fireEvent.click(kit);
    expect(within(screen.getByRole("region",{name:"Sua primeira semana começa aqui."})).getByRole("combobox")).toHaveValue(selectedSlug);
    expect(server.submit).not.toHaveBeenCalled();
    const videoLinks = within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ });
    for (const link of videoLinks) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    fireEvent.click(videoLinks[0]!);
    expect(analytics.track).toHaveBeenCalledWith("affiliate_catalog_source_open");
    expect(analytics.track.mock.calls.every((call) => call.length === 1)).toBe(true);
    for (const image of videos.querySelectorAll("img"))
      expect(image.getAttribute("src")).toMatch(/^\/images\/products\/[a-z0-9-]+-480\.webp$/);
    for (const link of within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ }))
      expect(link.getAttribute("href")).toMatch(/^\/produto\/[a-z0-9-]+$/);
    expect(server.submit).not.toHaveBeenCalled();
  }, 15000);
  it("filters and expands the official catalog, recovers images and returns to protected preview", async () => {
    const { container } = render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    fireEvent.click(screen.getByTestId("affiliate-c152-video-link"));
    const videos = screen.getByTestId("affiliate-c156-source-videos");
    const currentFilter = within(videos).getByRole("button", { name: /Somente vitrine atual/ });
    expect(currentFilter).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(currentFilter);
    expect(currentFilter).toHaveAttribute("aria-pressed", "true");
    const currentCards = within(videos).getAllByRole("article");
    expect(currentCards.length).toBeGreaterThan(0);
    for (const card of currentCards) {
      expect(card).toHaveTextContent("Vitrine atual");
      expect(card).not.toHaveTextContent("Referência de linha anterior");
    }
    fireEvent.click(within(videos).getByRole("button", { name: "Limpar filtros do acervo" }));
    expect(currentFilter).toHaveAttribute("aria-pressed", "false");
    const quickFilter = within(videos).getByRole("button", { name: "Rotina de cachos" });
    expect(quickFilter).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(quickFilter);
    expect(quickFilter).toHaveAttribute("aria-pressed", "true");
    expect(within(videos).getByRole("searchbox")).toHaveValue("cachos");
    expect(
      within(videos)
        .getAllByRole("link", { name: /Ver demonstrações na loja/ })
        .map((link) => link.getAttribute("href")),
    ).toContain("/produto/kit-cachos");
    const professionalFilter = within(videos).getByRole("button", {
      name: "Conteúdo profissional",
    });
    fireEvent.click(professionalFilter);
    expect(quickFilter).toHaveAttribute("aria-pressed", "false");
    expect(professionalFilter).toHaveAttribute("aria-pressed", "true");
    expect(within(videos).getByRole("searchbox")).toHaveValue("progressiva");
    fireEvent.click(professionalFilter);
    expect(within(videos).getByRole("searchbox")).toHaveValue("");
    expect(within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ })).toHaveLength(6);
    const more = within(videos).getByRole("button", { name: "Explorar mais 8 produtos do acervo" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ })).toHaveLength(12);
    fireEvent.click(within(videos).getByRole("button", { name: /Mostrar mais 2 linhas/ }));
    expect(within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ })).toHaveLength(14);
    expect(videos.querySelectorAll("img")).toHaveLength(14);
    expect(videos).toHaveTextContent("1 vídeo associado");
    expect(within(videos).getByTestId("affiliate-c157-video-count")).toHaveTextContent(
      "Mostrando 14 de 14 linhas. 30 vínculos",
    );
    expect(videos.querySelector('a[href="/produto/plex-vonix"]')).toBeNull();
    expect(
      new Set(
        within(videos)
          .getAllByRole("link", { name: /Ver demonstrações na loja/ })
          .map((a) => a.getAttribute("href")),
      ).size,
    ).toBe(14);
    const packaging = within(videos).getByTestId("affiliate-c159-packaging");
    expect(packaging).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(packaging);
    expect(packaging).toHaveAttribute("aria-pressed", "true");
    expect(within(videos).getByRole("status")).toHaveTextContent("Não são kits de afiliadas");
    const packaged = Array.from(videos.querySelectorAll("img"));
    expect(packaged).toHaveLength(14);
    expect(
      packaged.filter((image) => image.getAttribute("src")?.startsWith("/images/sacolinhas/")),
    ).toHaveLength(13);
    expect(videos.querySelector('a[href="/produto/kit-monovonix"] img')).toHaveAttribute(
      "src",
      "/images/products/kit-monovonix-480.webp",
    );
    const first = videos.querySelector('a[href="/produto/kit-banana-e-mel"] img')!;
    fireEvent.error(first);
    expect(first).toHaveAttribute("src", "/images/products/kit-banana-e-mel-480.webp");
    expect(videos.querySelector('a[href="/produto/botox-vonix"] img')).toHaveAttribute(
      "src",
      "/images/sacolinhas/botox-vonix.webp",
    );
    fireEvent.click(packaging);
    for (const image of packaged)
      expect(image.getAttribute("src")).toMatch(/^\/images\/products\/[a-z0-9-]+-480\.webp$/);
    const returnLink = screen.getByTestId("affiliate-c159-catalog-return");
    expect(returnLink).toHaveAttribute("href", "#inscricao");
    fireEvent.click(returnLink);
    expect(await screen.findByTestId("c156-form")).toHaveTextContent("Simulação protegida");
    expect(server.submit).not.toHaveBeenCalled();
    fireEvent.click(more);
    expect(within(videos).getAllByRole("link", { name: /Ver demonstrações na loja/ })).toHaveLength(6);
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(container.innerHTML).not.toMatch(forbidden);
    expect(container.querySelectorAll("video,iframe,blockquote")).toHaveLength(0);
    expect(server.submit).not.toHaveBeenCalled();
  }, 15000);
  it("connects early official product ideas to the planner without enrolling or overwriting a project", async () => {
    render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    const teaser = screen.getByTestId("affiliate-c156-source-teaser");
    const planner = screen.getByTestId("affiliate-editorial-planner");
    const link = within(teaser).getByRole("link", {
      name: /Planejar conteúdo com Botox Vonix/,
    });
    expect(link).toHaveAttribute("href", "#planejamento-criativo");
    fireEvent.click(link, { ctrlKey: true });
    expect(
      within(planner).queryByRole("complementary", { name: "Sugestão para meu planejamento" }),
    ).toBeNull();
    fireEvent.click(link);
    expect((screen.getByTestId("affiliate-c96-discovery-gate") as HTMLDetailsElement).open).toBe(
      true,
    );
    const suggestion = within(planner).getByRole("complementary", {
      name: "Sugestão para meu planejamento",
    });
    expect(suggestion).toHaveTextContent("Conteúdo informativo");
    expect(within(planner).getByLabelText("Meu estilo")).toHaveValue("rotina");
    fireEvent.click(
      within(suggestion).getByRole("button", {
        name: /Salvar Botox Vonix como referência/,
      }),
    );
    expect(
      within(suggestion).getByRole("button", { name: "Produto já nas referências" }),
    ).toBeDisabled();
    expect(server.submit).not.toHaveBeenCalled();
    expect(screen.queryByTestId("c156-form")).toBeNull();
  });
  it("connects creator inspiration with the planner without changing an existing project automatically", async () => {
    render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    const planner = screen.getByTestId("affiliate-editorial-planner");
    const checkbox = within(planner).getAllByRole("checkbox", { hidden: true })[0]!;
    fireEvent.click(checkbox);
    const options = screen.getAllByTestId("affiliate-c100-path-button");
    fireEvent.click(options[1]!);
    const story = screen.getByTestId("affiliate-c113-product-story");
    fireEvent.click(within(story).getByRole("link", { name: /Montar minha semana criativa/ }));
    const suggestion = within(planner).getByRole("complementary", {
      name: "Sugestão para meu planejamento",
    });
    expect(suggestion).toHaveTextContent("UGC e criação");
    expect(within(planner).getByText("1 de 3 ideias preparadas")).toBeInTheDocument();
    fireEvent.click(
      within(suggestion).getByRole("button", { name: "Trocar estilo e reiniciar marcações" }),
    );
    expect(within(planner).getByLabelText("Meu estilo")).toHaveValue("ugc");
    expect(within(planner).getByText("0 de 3 ideias preparadas")).toBeInTheDocument();
    fireEvent.click(within(suggestion).getByRole("button", { name: "Dispensar sugestão" }));
    expect(
      within(planner).queryByRole("complementary", { name: "Sugestão para meu planejamento" }),
    ).toBeNull();
    expect(server.submit).not.toHaveBeenCalled();
  });
  it("recovers official product photos without borrowing another product image or removing the source link", async () => {
    render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    fireEvent.click(screen.getByTestId("affiliate-c152-video-link"));
    const videos = screen.getByTestId("affiliate-c156-source-videos");
    fireEvent.click(within(videos).getByRole("button", { name: /Explorar mais/ }));
    fireEvent.click(within(videos).getByRole("button", { name: /Mostrar mais 2 linhas/ }));
    const link = videos.querySelector('a[href="/produto/kit-banana-e-mel"]')!;
    const other = videos.querySelector('a[href="/produto/botox-vonix"] img')!;
    const image = link.querySelector("img")!;
    expect(image).toHaveAttribute("src", "/images/products/kit-banana-e-mel-480.webp");
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", "/images/products/kit-banana-e-mel.webp");
    fireEvent.error(image);
    expect(image).toHaveAttribute("src", "/images/products/kit-banana-e-mel.jpg");
    fireEvent.error(image);
    expect(link.querySelector("img")).toBeNull();
    expect(link).toHaveTextContent("Ver demonstrações na loja");
    expect(other).toHaveAttribute("src", "/images/products/botox-vonix-480.webp");
    const packaging = within(videos).getByTestId("affiliate-c159-packaging");
    fireEvent.click(packaging);
    expect(link.querySelector("img")).toHaveAttribute(
      "src",
      "/images/sacolinhas/kit-banana-e-mel.webp",
    );
    fireEvent.click(packaging);
    expect(link.querySelector("img")).toBeNull();
    expect(server.submit).not.toHaveBeenCalled();
  });
  it("shows first-party product sales with direct sources, separate from affiliate earnings", async () => {
    render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    const section = screen.getByTestId("affiliate-market-evidence");
    expect(section).toHaveTextContent("Não representam vendas, ganhos ou desempenho de afiliadas");
    const items = within(section).getAllByRole("link", { hidden: true });
    expect(items).toHaveLength(3);
    for (const [slug, units] of [
      ["progressiva-fio-de-luz", "9"],
      ["shampoo-fio-de-luz-anti-residuo", "6"],
      ["botox-vonix", "7"],
    ] as const) {
      const source = items.find((item) => item.getAttribute("href") === "/produto/" + slug);
      expect(source).toHaveTextContent(units);
      expect(source).toHaveAttribute("target", "_blank");
      expect(source).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(section.querySelector('a[href="/produto/plex-vonix"]')).toBeNull();
    expect(section.innerHTML).not.toMatch(forbidden);
    expect(server.submit).not.toHaveBeenCalled();
  });
  it("keeps safe preview fail-closed and does not submit or change intake", async () => {
    render(<AffiliateApplicationPage />);
    await screen.findByText("Inscrições em preparação");
    fireEvent.click(screen.getByTestId("affiliate-c122-safe-preview"));
    expect(await screen.findByTestId("c156-form")).toHaveTextContent("Simulação protegida");
    expect(server.submit).not.toHaveBeenCalled();
  });
  it("retains a real intake CTA when the backend confirms open", async () => {
    server.status.mockResolvedValue({ open: true });
    render(<AffiliateApplicationPage />);
    expect(await screen.findByTestId("c156-form")).toHaveTextContent("Inscrição real");
    expect(screen.getByRole("link", { name: /Quero ser afiliada Vonix/ })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    expect(server.submit).not.toHaveBeenCalled();
  });
});
