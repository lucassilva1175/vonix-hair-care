import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (o) => ({
  ...(await o<typeof import("@tanstack/react-router")>()),
  useLocation: () => "?ref=alguem",
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@/components/site", async (o) => ({ ...(await o<typeof import("@/components/site")>()), Shell: ({ children }: { children: ReactNode }) => <>{children}</> }));

import { PagamentoYouShop } from "@/components/pagamento-youshop";
import { appmaxNoSite } from "@/lib/appmax-no-site";
import { getProduct, useCart } from "@/lib/store";
import { useCartYouShopCheckout } from "@/lib/youshop";

const rotulo = (slug: string) => getProduct(slug)!.variants[0]!.label;

function Pagina() {
  const c = useCart();
  const link = useCartYouShopCheckout(c.lines, true);
  return <PagamentoYouShop lines={c.lines} link={link} />;
}

describe("Site sem a Appmax", () => {
  const carrinho = () => renderHook(() => useCart()).result;
  beforeEach(() => {
    appmaxNoSite.ligada = false;
    localStorage.setItem("vonix-ref", "alguem");
    const c = carrinho();
    act(() => c.current.clear());
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    appmaxNoSite.ligada = true;
  });

  it("um produto vai para a YouShop mesmo com link de afiliada", () => {
    const c = carrinho();
    act(() => c.current.add("progressiva-fio-de-luz", rotulo("progressiva-fio-de-luz")));
    render(<Pagina />);
    expect(screen.getByRole("link", { name: "Se não abrir, toque aqui" }).getAttribute("href")).toContain("https://pay.youshop.com.br/");
  });

  it("carrinho sem link pronto paga um produto por vez, sem formulário de cartão", () => {
    const c = carrinho();
    act(() => c.current.add("progressiva-fio-de-luz", rotulo("progressiva-fio-de-luz"), 3));
    act(() => c.current.add("botox-vonix", rotulo("botox-vonix"), 3));
    render(<Pagina />);
    expect(screen.getByTestId("um-por-vez")).toBeInTheDocument();
    expect(screen.queryByLabelText(/número do cartão/i)).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /^Pagar/ })[0]!);
    expect(screen.getByRole("link", { name: "Se não abrir, toque aqui" }).getAttribute("href")).toContain("https://pay.youshop.com.br/");
  });

  it("toda página de produto à venda na vitrine tem link para 1 unidade", async () => {
    const { vitrine, lineTotals } = await import("@/lib/store");
    const { ofertaDoCarrinho } = await import("@/lib/youshop");
    const semLink = vitrine.flatMap((p) =>
      p.variants
        .filter((v) => {
          const { gross, net } = lineTotals(v.price, 1, undefined, p.slug);
          return ofertaDoCarrinho([{ slug: p.slug, variant: v.label, qty: 1, gross, net }])?.priceCents !== Math.round(net * 100);
        })
        .map((v) => `${p.slug} ${v.label}`),
    );
    expect(semLink).toEqual([]);
  });
});
