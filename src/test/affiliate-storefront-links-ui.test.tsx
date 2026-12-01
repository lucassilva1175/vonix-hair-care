import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/affiliate-portal-urls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/affiliate-portal-urls")>()),
  AFFILIATE_PORTAL_ORIGIN: "https://vonix-qa.invalid",
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    reloadDocument: _reloadDocument,
    ...rest
  }: React.PropsWithChildren<{ to: string; reloadDocument?: boolean }>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import { AffiliateShell } from "@/components/affiliate-shell";
import { AffiliateCatalogInMotion } from "@/components/affiliate-catalog-in-motion";
import { AffiliateBrandTrust } from "@/components/affiliate-brand-trust";

afterEach(cleanup);

describe("rendered storefront links on a synthetic isolated portal", () => {
  it("sends storefront header/footer and legal links to the official host", () => {
    render(
      <AffiliateShell>
        <p>Conteúdo</p>
      </AffiliateShell>,
    );
    expect(screen.getByRole("link", { name: "Voltar à loja Vonix Hair" })).toHaveAttribute(
      "href",
      "https://vonixhair.com/",
    );
    const footer = within(screen.getByRole("contentinfo"));
    expect(footer.getByRole("link", { name: "Ir para o e-commerce Vonix Hair" })).toHaveAttribute(
      "href",
      "https://vonixhair.com/",
    );
    expect(footer.getByRole("link", { name: "Visitar a loja oficial" })).toHaveAttribute(
      "href",
      "https://vonixhair.com/",
    );
    expect(footer.getByRole("link", { name: "Política de Privacidade" })).toHaveAttribute(
      "href",
      "https://vonixhair.com/politica-de-privacidade",
    );
    expect(footer.getByRole("link", { name: "Acompanhar inscrição por código" })).toHaveAttribute(
      "href",
      "/consultar-candidatura",
    );
    expect(footer.getByRole("link", { name: "Inscrições antigas por e-mail" })).toHaveAttribute(
      "href",
      "/acompanhar-inscricao",
    );
  });
  it("keeps product destinations on the store but the preview CTA inside the portal", () => {
    render(<AffiliateCatalogInMotion recruitmentOpen={false} />);
    const section = within(screen.getByTestId("vonix-c63-catalog-motion"));
    const cards = section.getAllByTestId("vonix-c63-video-card");
    expect(cards).toHaveLength(6);
    for (const card of cards) {
      expect(within(card).getByRole("link", { name: /ver produto no site/i })).toHaveAttribute(
        "href",
        expect.stringMatching(/^https:\/\/vonixhair\.com\/produto\/[a-z0-9-]+$/),
      );
    }
    expect(section.getByRole("link", { name: /explorar a loja oficial/i })).toHaveAttribute(
      "href",
      "https://vonixhair.com/loja",
    );
    expect(section.getByRole("link", { name: /Abrir prévia segura/i })).toHaveAttribute(
      "href",
      "#inscricao",
    );
  });
  it("keeps verified institutional references on the store", () => {
    render(<AffiliateBrandTrust recruitmentOpen={false} />);
    const section = within(screen.getByTestId("affiliate-c58-brand-trust"));
    expect(section.getByRole("link", { name: /Conhecer a marca/ })).toHaveAttribute(
      "href",
      "https://vonixhair.com/sobre",
    );
    expect(section.getByRole("link", { name: /Consultar entregas/ })).toHaveAttribute(
      "href",
      "https://vonixhair.com/politica-de-frete",
    );
    expect(section.getByRole("link", { name: /Ver avaliações reais de produtos/ })).toHaveAttribute(
      "href",
      "#avaliacoes-produtos",
    );
  });
});
