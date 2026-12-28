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
import { CartFreeShipping } from "@/components/cart-free-shipping";
import { getProduct, lineTotals, useCart, useGuardados } from "@/lib/store";
import { ofertaDoCarrinho, temLinkPronto, useCartYouShopCheckout } from "@/lib/youshop";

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

  it("quem paga 1 de 3 não perde nem repete: ficam 2 guardadas", () => {
    const c = carrinho();
    const g = renderHook(() => useGuardados()).result;
    act(() => g.current.esquecer());
    act(() => c.current.add("progressiva-fio-de-luz", rotulo("progressiva-fio-de-luz"), 3));
    render(<Pagina />);
    fireEvent.click(screen.getByRole("button", { name: /^Pagar/ }));
    const noCarrinho = c.current.lines.map((l) => l.qty);
    const guardadas = g.current.itens.reduce((s, i) => s + i.qty, 0);
    expect(noCarrinho.reduce((a, b) => a + b, 0) + guardadas).toBe(3);
  });

  it("carrinho pago um por vez não promete frete grátis pela soma", () => {
    const c = carrinho();
    act(() => c.current.add("progressiva-fio-de-luz", rotulo("progressiva-fio-de-luz"), 3));
    render(<CartFreeShipping youshop />);
    expect(screen.getByTestId("frete-por-compra")).toBeInTheDocument();
    expect(screen.queryByText(/Você ganhou frete grátis/)).toBeNull();
  });

  it("os combos sem formol pagam na YouShop", () => {
    for (const slug of ["combo-fio-de-luz-completo", "combo-teia-coco-nutri-shampoo", "combo-finalizacao-serum"]) {
      const v = getProduct(slug)!.variants[0]!;
      const linha = { slug, variant: v.label, qty: 1, ...lineTotals(v.price, 1, undefined, slug) };
      expect(temLinkPronto([linha]), slug).toBe(true);
    }
    const formol = getProduct("combo-diamond-shampoo-anti-residuo")!.variants[0]!;
    expect(ofertaDoCarrinho([{ slug: "combo-diamond-shampoo-anti-residuo", variant: formol.label, qty: 1, ...lineTotals(formol.price, 1, undefined, "combo-diamond-shampoo-anti-residuo") }])).toBeUndefined();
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
