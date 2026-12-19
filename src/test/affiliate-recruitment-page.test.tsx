import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import storeReviews from "@/data/reviews.json";

const server = vi.hoisted(() => ({ status: vi.fn() }));
vi.mock("@/lib/affiliate-functions", () => ({
  getAffiliateRecruitmentStatus: server.status,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: React.ComponentType }) => options,
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/components/affiliate-shell", () => ({
  AffiliateShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  SITE_URL: "https://vonixhair.com",
}));
vi.mock("@/components/affiliate-simple-form", () => ({
  AffiliateSimpleForm: ({
    preview,
    onDraftChange,
  }: {
    preview: boolean;
    onDraftChange?: (dirty: boolean) => void;
  }) => (
    <div data-testid="wizard">
      <span>{preview ? "Simulação protegida" : "Formulário de envio"}</span>
      <input
        aria-label="Rascunho sintético"
        defaultValue=""
        onChange={(event) => onDraftChange?.(event.target.value.length > 0)}
      />
    </div>
  ),
}));

import { AffiliateApplicationPage as Page, Route } from "@/routes/seja-afiliada";
beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/seja-afiliada");
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/seja-afiliada");
});

// Limit form-only accessibility queries to the actual named application region.
// The region's accessible name and focus contract remain independently asserted.
function application() {
  const section = document.getElementById("inscricao");
  if (!section) throw new Error("Missing application region");
  return within(section);
}

describe("Página pública de inscrições da Vonix", () => {
  it("declares no-referrer before page resources without changing public indexing", async () => {
    const head = Route as unknown as { head: () => { meta: Record<string, string>[] } };
    const metadata = head.head().meta;
    expect(metadata[0]).toEqual({ name: "referrer", content: "no-referrer" });
    expect(metadata.filter((m) => m["name"] === "referrer")).toHaveLength(1);
    expect(metadata).toContainEqual({ name: "robots", content: "index,follow" });
  });
  it("offers real closed-state discovery links without activating the application", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page />);
    const nav = await screen.findByTestId("affiliate-r92-closed-discovery");
    const links = within(nav).getAllByRole("link");
    expect(links).toHaveLength(8);
    expect(within(nav).getByRole("link", { name: /Monte seu planejamento/ })).toHaveAttribute(
      "href",
      "#planejamento-criativo",
    );
    for (const link of links) {
      const href = link.getAttribute("href") ?? "";
      if (href.startsWith("#")) expect(document.getElementById(href.slice(1))).not.toBeNull();
      else {
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
    }
    fireEvent.click(within(nav).getByRole("link", { name: /Explore vídeos do catálogo/ }));
    expect((screen.getByTestId("affiliate-c96-discovery-gate") as HTMLDetailsElement).open).toBe(
      true,
    );
    expect(application().queryByTestId("wizard")).not.toBeInTheDocument();
  });

  it("keeps a named application focus target when opening and discarding a preview", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page />);
    const section = screen.getByRole("region", { name: "Sua inscrição, de um jeito simples." });
    expect(section).toHaveAttribute("tabindex", "-1");
    const start = await application().findByRole("button", { name: /Visualizar formulário/ });
    start.focus();
    fireEvent.click(start);
    expect(section).toHaveFocus();
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Dados sintéticos" },
    });
    fireEvent.click(application().getByRole("button", { name: "Fechar prévia" }));
    expect(application().getByRole("group", { name: "Confirmar saída da prévia" })).toHaveFocus();
    fireEvent.click(application().getByRole("button", { name: "Continuar preenchendo" }));
    expect(section).toHaveFocus();
    fireEvent.click(application().getByRole("button", { name: "Fechar prévia" }));
    fireEvent.click(application().getByRole("button", { name: "Descartar dados e fechar prévia" }));
    expect(section).toHaveFocus();
    expect(application().queryByTestId("wizard")).not.toBeInTheDocument();
  });
  it("mantém a prévia protegida após reabertura das inscrições e exige reinício para envio real", async () => {
    server.status.mockResolvedValueOnce({ open: false }).mockResolvedValueOnce({ open: true });
    render(<Page />);
    expect(await application().findByText("Inscrições em preparação")).toBeInTheDocument();
    fireEvent.click(application().getByRole("button", { name: /Visualizar formulário/ }));
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Dados fictícios em prévia" },
    });
    await act(async () => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(server.status).toHaveBeenCalledTimes(2));
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Dados fictícios em prévia",
    );
    fireEvent.click(application().getByRole("button", { name: /Iniciar inscrição real/ }));
    expect(application().getByText(/Descartar os dados desta prévia/)).toBeInTheDocument();
    fireEvent.click(
      application().getByRole("button", { name: "Descartar dados e iniciar inscrição real" }),
    );
    expect(application().getByText("Formulário de envio")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue("");
  });

  it("distinguishes a temporary network quota from genuinely closed recruitment", async () => {
    server.status.mockResolvedValue({
      open: false,
      intakeEnabled: true,
      rateLimitReady: false,
      storageReachable: true,
      storageDiagnostic: "reachable",
    });
    render(<Page />);
    expect(
      await application().findByRole("heading", { name: "Limite temporário nesta conexão" }),
    ).toBeInTheDocument();
    expect(application().getByText(/programa de afiliadas continua aberto/i)).toBeInTheDocument();
    expect(
      application().getByText(/Programa aberto · acesso temporariamente limitado/),
    ).toBeInTheDocument();
    fireEvent.click(application().getByRole("button", { name: /Visualizar formulário/ }));
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    expect(application().queryByText("Formulário de envio")).not.toBeInTheDocument();
  });

  it("recovers from quota limitation without promoting an existing preview draft to a real submission", async () => {
    server.status
      .mockResolvedValueOnce({ open: false, intakeEnabled: true, rateLimitReady: false })
      .mockResolvedValueOnce({ open: true, intakeEnabled: true, rateLimitReady: true });
    render(<Page />);
    expect(await application().findByText("Limite temporário nesta conexão")).toBeInTheDocument();
    fireEvent.click(application().getByRole("button", { name: /Visualizar formulário/ }));
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Rascunho local" },
    });
    await act(async () => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(server.status).toHaveBeenCalledTimes(2));
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Rascunho local",
    );
    fireEvent.click(application().getByRole("button", { name: /Iniciar inscrição real/ }));
    fireEvent.click(
      application().getByRole("button", { name: "Descartar dados e iniciar inscrição real" }),
    );
    expect(application().getByText("Formulário de envio")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue("");
  });

  it("fecha imediatamente uma prévia vazia sem exigir confirmação desnecessária", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page />);
    expect(await application().findByText("Inscrições em preparação")).toBeInTheDocument();
    fireEvent.click(application().getByRole("button", { name: /Visualizar formulário/ }));
    fireEvent.click(application().getByRole("button", { name: "Fechar prévia" }));
    expect(application().queryByText(/Descartar os dados desta prévia/)).not.toBeInTheDocument();
    expect(application().getByText("Inscrições em preparação")).toBeInTheDocument();
  });

  it("confirma antes de fechar uma prévia com dados preenchidos e mantém os dados ao cancelar", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page />);
    expect(await application().findByText("Inscrições em preparação")).toBeInTheDocument();
    fireEvent.click(application().getByRole("button", { name: /Visualizar formulário/ }));
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Rascunho privado de teste" },
    });
    fireEvent.click(application().getByRole("button", { name: "Fechar prévia" }));
    expect(application().getByText(/Descartar os dados desta prévia/)).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Rascunho privado de teste",
    );
    fireEvent.click(application().getByRole("button", { name: "Continuar preenchendo" }));
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Rascunho privado de teste",
    );
    fireEvent.click(application().getByRole("button", { name: "Fechar prévia" }));
    fireEvent.click(application().getByRole("button", { name: "Descartar dados e fechar prévia" }));
    expect(
      application().queryByRole("textbox", { name: "Rascunho sintético" }),
    ).not.toBeInTheDocument();
    expect(application().getByText("Inscrições em preparação")).toBeInTheDocument();
  });

  it("pede confirmação antes de reiniciar como inscrição real após abrir o programa", async () => {
    server.status.mockResolvedValueOnce({ open: false }).mockResolvedValueOnce({ open: true });
    render(<Page />);
    expect(await application().findByText("Inscrições em preparação")).toBeInTheDocument();
    fireEvent.click(application().getByRole("button", { name: /Visualizar formulário/ }));
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Não pode ser enviado automaticamente" },
    });
    await act(async () => window.dispatchEvent(new Event("focus")));
    fireEvent.click(application().getByRole("button", { name: /Iniciar inscrição real/ }));
    expect(application().getByText(/Descartar os dados desta prévia/)).toBeInTheDocument();
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    fireEvent.click(
      application().getByRole("button", { name: "Descartar dados e iniciar inscrição real" }),
    );
    expect(application().getByText("Formulário de envio")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue("");
  });

  it("preserva rascunho já iniciado quando inscrições são fechadas durante o preenchimento", async () => {
    server.status.mockResolvedValueOnce({ open: true }).mockResolvedValueOnce({ open: false });
    render(<Page />);
    expect(await application().findByText("Formulário de envio")).toBeInTheDocument();
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Perfil fictício ainda não enviado" },
    });
    await act(async () => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(server.status).toHaveBeenCalledTimes(2));
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Perfil fictício ainda não enviado",
    );
    expect(application().getByText(/cadastro não recebe candidaturas/)).toBeInTheDocument();
  });

  it("descarta respostas de disponibilidade antigas quando a aba dispara verificações concorrentes", async () => {
    let finishOld!: (value: { open: boolean }) => void;
    server.status
      .mockResolvedValueOnce({ open: true })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishOld = resolve;
        }),
      )
      .mockResolvedValueOnce({ open: true });
    render(<Page />);
    expect(await application().findByText("Formulário de envio")).toBeInTheDocument();
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Rascunho que deve continuar aqui" },
    });
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(server.status).toHaveBeenCalledTimes(2);
    act(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    act(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await waitFor(() => expect(server.status).toHaveBeenCalledTimes(3));
    await act(async () => finishOld({ open: false }));
    expect(application().getByText("Formulário de envio")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Rascunho que deve continuar aqui",
    );
  });

  it("falha fechado durante indisponibilidade de atualização sem destruir um rascunho", async () => {
    server.status.mockResolvedValueOnce({ open: true }).mockRejectedValueOnce(new Error("offline"));
    render(<Page />);
    expect(await application().findByText("Formulário de envio")).toBeInTheDocument();
    fireEvent.change(application().getByRole("textbox", { name: "Rascunho sintético" }), {
      target: { value: "Perfil fictício" },
    });
    await act(async () => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(server.status).toHaveBeenCalledTimes(2));
    expect(application().getByText("Simulação protegida")).toBeInTheDocument();
    expect(application().getByRole("textbox", { name: "Rascunho sintético" })).toHaveValue(
      "Perfil fictício",
    );
  });
});

describe("Landing editorial Vonix Hair — conteúdo próprio e promessas verificáveis", () => {
  it("usa exclusivamente produtos Vonix sem importar prova social ou benefícios da marca-referência", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page sourceLinked={false} />);
    expect(await screen.findByText("Inscrições em preparação")).toBeInTheDocument();
    const landing = screen.getByTestId("vonix-affiliate-editorial");
    const text = landing.textContent ?? "";

    expect(text).toContain("Vonix Hair");
    expect(text).toContain("Inscrição gratuita");
    expect(text).toContain("A candidatura não garante aprovação");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Seja afiliada Vonix Hair.",
    );
    // Complementary editorial sections are still present, but now expand on demand.
    const discovery = screen.getByTestId("affiliate-c96-discovery-gate");
    expect(discovery).not.toHaveAttribute("open");
    fireEvent.click(screen.getByTestId("affiliate-c96-discovery-summary"));
    expect(discovery).toHaveAttribute("open");
    expect(screen.getByRole("heading", { name: /Não procuramos uma fórmula/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Crie do seu jeito/i })).toBeInTheDocument();

    const forbidden = [
      /Skence/i,
      /Pliv Pro/i,
      /TikTok Shop/i,
      /3 milhões/i,
      /(?:15|21)\s*%/,
      /R\$\s*30(?:[.,]00)?/i,
      /PIX no dia 10/i,
      /comissão por vendas/i,
      /produto com desconto/i,
      /depoimento[s]? de creator/i,
      /parceria garantida/i,
    ];
    forbidden.forEach((pattern) =>
      expect(text, "Forbidden marketing claim: " + pattern).not.toMatch(pattern),
    );

    const images = Array.from(landing.querySelectorAll("img"));
    expect(images.length).toBeGreaterThanOrEqual(8);
    const existingStoreCategoryPhotos = new Set([
      "/images/categorias/cachos.jpg",
      "/images/categorias/frizz.jpg",
      "/images/categorias/hidratacao.jpg",
      "/images/categorias/nutricao.jpg",
      "/images/categorias/quimica.jpg",
      "/images/categorias/reconstrucao.jpg",
    ]);
    images.forEach((img) => {
      const src = img.getAttribute("src") ?? "";
      const alt = img.getAttribute("alt") ?? "";
      if (img.closest('[data-testid="vonix-c65-review-preview"]')) return;
      if (img.closest('[data-testid="affiliate-c101-customer-voice"]')) {
        const source = storeReviews.find(
          (item) => item.slug === "botox-vonix" && item.author === "Mariana Andrade",
        );
        if (!source || source.media.type !== "video") throw new Error("C101 source review missing");
        expect(src).toBe(source.media.poster);
        expect(alt).toContain(source.author);
        expect(alt).toContain("Botox Vonix");
        return;
      }
      // C128: verify exactly the approved decorative product thumbnails.
      // A blank alt is intentional because the nearby button names the catalog.
      if (img.closest('[data-testid="affiliate-c128-product-peek"]')) {
        expect(src).toMatch(
          /^\/images\/products\/(?:botox-vonix|kit-banana-e-mel|mascara-reparacao-nutri-repair)-480\.webp$/,
        );
        expect(alt).toBe("");
        expect(img.closest('[aria-hidden="true"]')).not.toBeNull();
        return;
      }
      // C128: the explicit embedded QA variant uses genuine, already-published
      // CUSTOMER product-review media; never treat them as creator testimonials.
      if (img.closest('[data-testid="affiliate-c128-authentic-review-mosaic"]')) {
        expect(src).toMatch(/^\/depoimentos\/depoimento-(?:1|2|4)(?:-poster)?\.jpg$/);
        expect(alt).toBe("");
        const original = img.getAttribute("data-original-source");
        expect(src).toBe(original);
        expect(original).toMatch(/^\/depoimentos\/depoimento-(?:1|2|4)(?:-poster)?\.jpg$/);
        const source = storeReviews.find(
          (item) =>
            item.slug === "botox-vonix" &&
            (item.media.type === "video"
              ? item.media.poster === original
              : item.media.src === original),
        );
        expect(source).toBeDefined();
        return;
      }
      // The preview images inside <summary> are decorative, not creator portraits.
      if (img.closest('[data-testid="affiliate-c96-discovery-summary"]')) {
        expect(existingStoreCategoryPhotos.has(src)).toBe(true);
        expect(alt).toBe("");
        return;
      }
      if (
        img.closest('[data-testid="vonix-c53-real-product-reviews"]') &&
        src === "/depoimentos/depoimento-4.jpg"
      ) {
        expect(alt).toBe("Foto publicada junto à avaliação de Ana Paula sobre Botox Vonix");
        return;
      }
      if (src.startsWith("/images/categorias/")) {
        // Only the six already-used store category photos are allowed, never
        // third-party creators or images falsely attributed to affiliates.
        expect(existingStoreCategoryPhotos.has(src)).toBe(true);
        expect(alt).toMatch(/Vonix/i);
        expect(alt).toMatch(/editorial|ilustrativa/i);
        expect(alt).toMatch(/não identifica|não retrata|não como depoimento/i);
      } else {
        expect(src).toMatch(/^\/images\/products\/[a-z0-9-]+\.(?:jpg|webp)$/);
        if (img.getAttribute("aria-hidden") === "true") {
          expect(alt).toBe("");
        } else {
          expect(alt.toLowerCase()).toContain("vonix");
        }
        expect(alt).not.toMatch(/creator|parceria|depoimento/i);
      }
    });
    expect(document.querySelector("#inscricao")).not.toBeNull();
    expect(screen.getByText("Inscrições em preparação")).toBeInTheDocument();
  });

  it("explica etapas e condições sem inventar comissões ou garantir aprovação", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page />);
    const heading = await screen.findByRole("heading", { name: /Da sua ideia à sua candidatura/i });
    expect(heading).toBeInTheDocument();
    const originalSteps = screen.getByTestId("vonix-c66-application-steps");
    expect(originalSteps.querySelectorAll('[data-testid="vonix-c79-step-card"]')).toHaveLength(3);
    expect(originalSteps.querySelector("#como-funciona")).not.toBeNull();
    for (const text of ["Apresente seu perfil", "Guarde seu acesso", "Acompanhe a seleção"]) {
      expect(originalSteps).toHaveTextContent(text);
    }
    const landing = screen.getByTestId("vonix-affiliate-editorial");
    expect(landing.querySelectorAll('a[href="#inscricao"]').length).toBeGreaterThanOrEqual(3);
    expect(landing.textContent).toMatch(/candidatura não garante aprovação/i);
    expect(screen.queryByText(/receba comissão de \d+%/i)).not.toBeInTheDocument();
  });

  it("inclui FAQ acessível, com candidatura sem compra obrigatória e aviso de que vantagens dependem de aprovação", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page />);
    expect(await screen.findByText("Inscrições em preparação")).toBeInTheDocument();
    const faq = screen.getByTestId("vonix-affiliate-faq");
    const items = Array.from(faq.querySelectorAll("details"));
    expect(items).toHaveLength(7);
    const question = screen.getByText("Preciso comprar algum produto para me inscrever?");
    const disclosure = question.closest("details");
    expect(disclosure).not.toBeNull();
    expect(disclosure).not.toHaveAttribute("open");
    fireEvent.click(question);
    expect(disclosure).toHaveAttribute("open");
    expect(disclosure?.textContent).toContain("A candidatura por este formulário é gratuita");
    expect(faq.textContent).toContain("não garante produtos gratuitos, cupons ativos, remuneração");
  });

  it("ajusta o CTA para período de recebimento aberto sem transformar uma prévia em candidatura", async () => {
    server.status.mockResolvedValue({ open: true });
    render(<Page />);
    expect(await screen.findByText("Formulário de envio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Quero ser afiliada Vonix/ })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    expect(screen.getByRole("link", { name: /Preencher candidatura/ })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    expect(screen.queryByText("Inscrições em preparação")).not.toBeInTheDocument();
  });
  it("C64 keeps the real application before optional brand and video exploration", async () => {
    server.status.mockResolvedValue({ open: false });
    render(<Page sourceLinked={false} />);
    expect(await screen.findByText("Inscrições em preparação")).toBeInTheDocument();

    const hero = screen.getByTestId("vonix-affiliate-hero");
    const earnings = screen.getByTestId("vonix-affiliate-earnings");
    const app = document.getElementById("inscricao");
    const brand = screen.getByTestId("affiliate-c58-brand-trust");
    const reviews = screen.getByTestId("vonix-c53-real-product-reviews");
    const selling = screen.getByTestId("vonix-c57-selling-flow");
    const clips = screen.getByTestId("vonix-c63-catalog-motion");

    if (!app) throw new Error("Missing real application section");
    for (const [before, after] of [
      [hero, app],
      [app, earnings],
      [earnings, brand],
      [brand, reviews],
      [reviews, selling],
      [selling, clips],
    ] as const) {
      expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    const bridge = screen.getByTestId("vonix-c64-immediate-signup");
    expect(bridge.querySelector('a[href="#inscricao"]')).not.toBeNull();
    expect(bridge).toHaveTextContent("Gratuita e sujeita à análise individual");
    const prep = screen.getByTestId("vonix-c64-preparation-details");
    expect(prep.tagName.toLowerCase()).toBe("details");
    expect(prep).not.toHaveAttribute("open");
    fireEvent.click(prep.querySelector("summary")!);
    expect(prep).toHaveAttribute("open");
    expect(document.querySelectorAll("#ganhos")).toHaveLength(1);
    expect(document.querySelectorAll("#avaliacoes-produtos")).toHaveLength(1);
    expect(document.querySelectorAll("#catalogo-em-video")).toHaveLength(1);
    expect(document.querySelectorAll("#inscricao")).toHaveLength(1);
    expect(screen.getByTestId("vonix-affiliate-editorial")).toContainElement(app);
  });
});
