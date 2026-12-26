import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ nav: vi.fn() }));
vi.mock("@tanstack/react-router", async (o) => ({
  ...(await o<typeof import("@tanstack/react-router")>()),
  useNavigate: () => m.nav,
  useLocation: () => "",
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@tanstack/react-start", async (o) => ({ ...(await o<typeof import("@tanstack/react-start")>()), useServerFn: () => () => Promise.resolve({ ok: false }) }));
vi.mock("@/components/site", async (o) => ({ ...(await o<typeof import("@/components/site")>()), Shell: ({ children }: { children: ReactNode }) => <>{children}</>, Grid: () => null }));
vi.mock("@/components/product-gallery", () => ({ ProductGallery: ({ noCelular }: { noCelular?: ReactNode }) => <>{noCelular}</> }));
vi.mock("@/components/reviews", () => ({ ProductReviews: () => null, ReviewStrip: () => null, reviewsFor: () => [] }));
vi.mock("@/lib/use-vendidos", () => ({ useVendidosDoSite: () => undefined }));

import { CarrinhoGuardado } from "@/components/carrinho-guardado";
import { PAGINAS_ANUNCIO } from "@/lib/paginas-anuncio";
import { getProduct, useCart, useGuardados } from "@/lib/store";
import { useCartYouShopCheckout } from "@/lib/youshop";
import { Route } from "@/routes/produto.$slug";

const Pagina = (Route as unknown as { options: { component: React.ComponentType } }).options.component;
const loja = () => renderHook(() => ({ carrinho: useCart(), guardado: useGuardados() })).result;
const itens = (l: { slug: string; qty: number }[]) => l.map((i) => `${i.qty}x ${i.slug}`);
const abrir = (slug: string) => {
  vi.spyOn(Route, "useLoaderData").mockReturnValue(getProduct(slug) as never);
  return render(<Pagina />);
};
const link = (l: ReturnType<typeof loja>) => renderHook(() => useCartYouShopCheckout(l.current.carrinho.lines, true)).result.current;

describe("Comprar leva só o produto da tela", () => {
  let l: ReturnType<typeof loja>;
  beforeEach(() => {
    vi.clearAllMocks();
    l = loja();
    act(() => {
      l.current.carrinho.clear();
      l.current.guardado.esquecer();
    });
  });
  afterEach(cleanup);
  const deAntes = () =>
    act(() => {
      l.current.carrinho.add("shampoo-diamond-anti-residuo", getProduct("shampoo-diamond-anti-residuo")!.variants[0]!.label);
      l.current.carrinho.add("perfume-capilar-vonix-rubi", "60ml");
    });

  it("com produto velho no carrinho, todos os botões Comprar vão para a YouShop só com este", () => {
    // Nas páginas de anúncio (Fio de Luz e Botox) são 3: o do começo, o do meio e o fixo do rodapé.
    expect(Object.keys(PAGINAS_ANUNCIO)).toContain("progressiva-fio-de-luz");
    for (const [slug, i] of [["progressiva-fio-de-luz", 0], ["progressiva-fio-de-luz", 1], ["progressiva-fio-de-luz", 2], ["botox-vonix", 0], ["defrizante", 0], ["defrizante", 1]] as const) {
      act(() => {
        l.current.carrinho.clear();
        l.current.guardado.esquecer();
      });
      deAntes();
      const tela = abrir(slug);
      fireEvent.click(screen.getAllByRole("button", { name: /^Comprar( agora)?$/ })[i]!);
      expect(itens(l.current.carrinho.lines)).toEqual([`1x ${slug}`]);
      expect(link(l)).toContain("https://pay.youshop.com.br/");
      expect(m.nav).toHaveBeenLastCalledWith({ to: "/checkout" });
      expect(itens(l.current.guardado.itens).sort()).toEqual(["1x perfume-capilar-vonix-rubi", "1x shampoo-diamond-anti-residuo"]);
      tela.unmount();
    }
  });

  it("avisa antes, e só quando há outro produto no carrinho", () => {
    abrir("botox-vonix");
    expect(screen.queryByTestId("aviso-so-este")).toBeNull();
    expect(screen.queryByText(/Leva só o combo/)).toBeNull();
    deAntes();
    expect(screen.getAllByTestId("aviso-so-este")[0]).toHaveTextContent("O que já está no carrinho fica guardado");
    expect(screen.getByText("Leva só o combo. O resto do carrinho fica guardado.")).toBeInTheDocument();
  });

  it("avisa também quando fica de fora outro tamanho, ou mais unidades do mesmo produto", () => {
    act(() => l.current.carrinho.add("defrizante", "1L", 1));
    const tela = abrir("defrizante");
    expect(getProduct("defrizante")!.variants[0]!.label).toBe("300ml");
    expect(screen.getByTestId("aviso-so-este")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Comprar agora" }));
    expect(l.current.carrinho.lines.map((i) => i.variant)).toEqual(["300ml"]);
    expect(l.current.guardado.itens.map((i) => i.variant)).toEqual(["1L"]);
    tela.unmount();
    act(() => l.current.carrinho.add("progressiva-fio-de-luz", "1L", 2));
    abrir("progressiva-fio-de-luz");
    expect(screen.getAllByTestId("aviso-so-este").length).toBeGreaterThan(0);
  });

  it("o mesmo produto com os 5% do combo não volta em dobro", () => {
    act(() => l.current.carrinho.add("defrizante", "300ml", 1, "comp5"));
    act(() => l.current.carrinho.comprarSo("defrizante", "300ml", 1));
    expect(l.current.guardado.itens).toEqual([]);
    // Nem quando ele já estava guardado de um "Comprar" anterior.
    act(() => {
      l.current.carrinho.clear();
      l.current.carrinho.add("defrizante", "300ml", 1, "comp5");
      l.current.carrinho.add("serum-argan", getProduct("serum-argan")!.variants[0]!.label, 1, "comp5");
      l.current.carrinho.comprarSo("botox-vonix", "1kg", 1);
      l.current.carrinho.comprarSo("defrizante", "300ml", 1);
    });
    expect(itens(l.current.guardado.itens).sort()).toEqual(["1x botox-vonix", "1x serum-argan"]);
  });

  it("item tirado do carrinho não volta pelo quadro dos guardados", () => {
    deAntes();
    act(() => l.current.carrinho.comprarSo("botox-vonix", "1kg", 1));
    act(() => l.current.carrinho.add("perfume-capilar-vonix-rubi", "60ml"));
    act(() => l.current.carrinho.remove("perfume-capilar-vonix-rubi", "60ml"));
    expect(itens(l.current.guardado.itens)).toEqual(["1x shampoo-diamond-anti-residuo"]);
  });

  it("cartão aprovado depois de outra compra começar: sai só o que foi pago", () => {
    act(() => l.current.carrinho.add("progressiva-fio-de-luz", "1L"));
    act(() => l.current.carrinho.comprarSo("botox-vonix", "1kg", 1));
    act(() => l.current.carrinho.clear([{ slug: "progressiva-fio-de-luz", variant: "1L", qty: 1 }]));
    expect(itens(l.current.carrinho.lines)).toEqual(["1x botox-vonix"]);
    expect(l.current.guardado.itens).toEqual([]);
  });

  it("leva a quantidade da tela, sem somar com a de antes", () => {
    act(() => l.current.carrinho.add("progressiva-fio-de-luz", "1L", 1));
    abrir("progressiva-fio-de-luz");
    fireEvent.click(screen.getByRole("button", { name: "Comprar agora" }));
    fireEvent.click(screen.getByRole("button", { name: "Comprar agora" }));
    expect(itens(l.current.carrinho.lines)).toEqual(["1x progressiva-fio-de-luz"]);
    expect(l.current.guardado.itens).toEqual([]);
  });

  it("Adicionar ao carrinho continua somando", () => {
    deAntes();
    abrir("progressiva-fio-de-luz");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar ao carrinho" }));
    expect(itens(l.current.carrinho.lines)).toEqual(["1x shampoo-diamond-anti-residuo", "1x perfume-capilar-vonix-rubi", "2x progressiva-fio-de-luz"]);
    expect(l.current.guardado.itens).toEqual([]);
  });

  it("Levar o combo vai sozinho para a YouShop, e não guarda o avulso que o combo já traz", () => {
    deAntes();
    act(() => l.current.carrinho.add("progressiva-fio-de-luz", "1L", 1));
    abrir("progressiva-fio-de-luz");
    fireEvent.click(screen.getByRole("button", { name: "Levar o combo" }));
    expect(itens(l.current.carrinho.lines)).toEqual(["1x combo-fio-de-luz-shampoo-anti-residuo"]);
    expect(link(l)).toContain("https://pay.youshop.com.br/");
    expect(itens(l.current.guardado.itens)).not.toContain("1x progressiva-fio-de-luz");
  });

  it("colocar de volta não soma em dobro; não quero mais tira o aviso", () => {
    deAntes();
    act(() => l.current.carrinho.comprarSo("botox-vonix", "1kg", 1));
    act(() => l.current.carrinho.comprarSo("perfume-capilar-vonix-rubi", "60ml", 1));
    render(<CarrinhoGuardado />);
    expect(screen.getByTestId("carrinho-guardado")).not.toHaveTextContent("Rubi");
    fireEvent.click(screen.getByRole("button", { name: "Colocar de volta" }));
    expect(itens(l.current.carrinho.lines).sort()).toEqual(["1x botox-vonix", "1x perfume-capilar-vonix-rubi", "1x shampoo-diamond-anti-residuo"]);
    expect(screen.queryByTestId("carrinho-guardado")).toBeNull();
    act(() => l.current.carrinho.comprarSo("botox-vonix", "1kg", 1));
    fireEvent.click(screen.getByRole("button", { name: "Não quero mais" }));
    expect(screen.queryByTestId("carrinho-guardado")).toBeNull();
    expect(itens(l.current.carrinho.lines)).toEqual(["1x botox-vonix"]);
  });

  it("depois de pago, o que foi comprado não é oferecido de novo e o resto continua guardado", () => {
    deAntes();
    act(() => l.current.carrinho.comprarSo("botox-vonix", "1kg", 1));
    act(() => l.current.carrinho.comprarSo("perfume-capilar-vonix-rubi", "60ml", 1));
    act(() => l.current.carrinho.clear());
    expect(itens(l.current.guardado.itens).sort()).toEqual(["1x botox-vonix", "1x shampoo-diamond-anti-residuo"]);
  });
});
