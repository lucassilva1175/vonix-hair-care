import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProduct, lineTotals } from "@/lib/store";

const mocks = vi.hoisted(() => ({
  address: vi.fn(),
  quote: vi.fn(),
  cart: { lines: [] as unknown[], netSubtotal: 0, subtotal: 0, clear: vi.fn() },
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  notFound: vi.fn(),
  useNavigate: () => vi.fn(),
  useLocation: ({ select }: { select: (value: { searchStr: string }) => unknown }) =>
    select({ searchStr: "" }),
}));
vi.mock("@/components/site", () => ({
  Shell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SecuritySeal: () => null,
}));
vi.mock("@/components/cart-summary", () => ({ ShippingBar: () => null, Summary: () => null }));
vi.mock("@/components/reviews", () => ({ ProductReviews: () => null, reviewsFor: () => [] }));
vi.mock("@/lib/address.functions", () => ({ lookupAddress: mocks.address }));
vi.mock("@/lib/checkout.functions", () => ({ quoteShipping: mocks.quote }));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useCart: () => mocks.cart,
  useHydrated: () => true,
}));
import { Route as CheckoutRoute } from "@/routes/checkout";
import { Route as CartRoute } from "@/routes/carrinho";
import { ShippingCalc } from "@/routes/produto.$slug";
const Checkout = (CheckoutRoute as unknown as { options: { component: React.ComponentType } })
  .options.component;
const Cart = (CartRoute as unknown as { options: { component: React.ComponentType } }).options
  .component;
const option = { id: 1, name: "PAC", company: "Correios", price: 0, days: 5, free: true };

function linha(slug: string) {
  const product = getProduct(slug);
  if (!product) throw new Error("Produto de teste ausente");
  const variant = product.variants[0]!;
  return {
    product,
    slug,
    variant: variant.label,
    qty: 1,
    price: variant.price,
    ...lineTotals(variant.price, 1, undefined, slug),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  const lines = [linha("kit-banana-e-mel"), linha("defrizante")];
  mocks.cart.lines = lines;
  mocks.cart.netSubtotal = lines.reduce((s, l) => s + l.net, 0);
  mocks.cart.subtotal = mocks.cart.netSubtotal;
  mocks.quote.mockResolvedValue({ ok: true, options: [option] });
  window.gtag = vi.fn();
  window.fbq = vi.fn();
  window.clarity = vi.fn();
});
afterEach(() => {
  cleanup();
  delete window.gtag;
  delete window.fbq;
  delete window.clarity;
});

const mensagem = () => {
  const href = screen
    .getByRole("link", { name: "Fechar pedido pelo WhatsApp" })
    .getAttribute("href")!;
  expect(href.startsWith("https://wa.me/5531971185662?text=")).toBe(true);
  return new URL(href).searchParams.get("text")!.replace(/ /g, " ");
};

describe("carrinho com 2 ou mais itens fecha pelo WhatsApp", () => {
  it("monta a mensagem com itens, total e CEP salvo, sem pedir dado pessoal no site", async () => {
    localStorage.setItem("vonix-cep", "80010-000");
    const { container } = render(<Checkout />);
    const texto = mensagem();
    expect(texto).toContain(getProduct("kit-banana-e-mel")!.name);
    expect(texto).toContain(getProduct("defrizante")!.name);
    expect(texto).toContain("Total dos produtos, sem frete");
    expect(texto).toContain("Meu CEP: 80010-000");
    expect(texto).not.toContain("Indicação");
    expect(screen.queryByLabelText("CPF")).toBeNull();
    expect(container.querySelector('[name="card-number"]')).toBeNull();
    expect(container.textContent).not.toMatch(/appmax|boleto/i);
  });

  it("leva o cupom digitado e a indicação da afiliada na mensagem", () => {
    localStorage.setItem(
      "vonix-ref",
      JSON.stringify({ ref: "MARISSOL10", until: Date.now() + 60000 }),
    );
    render(<Checkout />);
    fireEvent.change(screen.getByLabelText("Cupom (opcional)"), { target: { value: "bemvinda5" } });
    const texto = mensagem();
    expect(texto).toContain("Cupom: BEMVINDA5");
    expect(texto).toContain("Indicação: ");
  });

  it("registra o início do pedido uma vez e nunca uma compra", () => {
    const gtag = vi.mocked(window.gtag!);
    const checkout = render(<Checkout />);
    checkout.rerender(<Checkout />);
    expect(gtag.mock.calls.filter((c) => c[1] === "begin_checkout")).toHaveLength(1);
    expect(gtag.mock.calls.some((c) => c[1] === "purchase")).toBe(false);
  });

  it("carrinho de 1 unidade sai direto para a YouShop", () => {
    const replace = vi.fn();
    vi.stubGlobal("location", { ...window.location, replace });
    mocks.cart.lines = [linha("serum-argan")];
    render(<Checkout />);
    expect(replace.mock.calls[0]?.[0]).toContain("https://pay.youshop.com.br/N75NJXGTR6UO5IKT");
    expect(screen.queryByRole("link", { name: "Fechar pedido pelo WhatsApp" })).toBeNull();
    vi.unstubAllGlobals();
  });

  it("carrinho vazio não oferece fechamento", () => {
    mocks.cart.lines = [];
    render(<Checkout />);
    expect(screen.getByText("Seu carrinho está vazio.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Fechar pedido pelo WhatsApp" })).toBeNull();
  });
});

describe("carrinho e produto", () => {
  it("produto exibe estimativa mesmo quando endereço falha", async () => {
    mocks.address.mockRejectedValue(new Error("network"));
    render(<ShippingCalc subtotal={154.9} slug="kit-banana-e-mel" variant="Kit" qty={1} />);
    fireEvent.change(screen.getByLabelText("CEP de entrega"), { target: { value: "69005070" } });
    fireEvent.click(screen.getByRole("button", { name: "Calcular" }));
    expect(await screen.findByText(/Estimativa de frete/)).toBeInTheDocument();
    expect(screen.getByText("Frete grátis")).toBeInTheDocument();
    expect(screen.queryByText(/Correios/)).not.toBeInTheDocument();
    expect(mocks.quote).toHaveBeenCalledTimes(1);
  });

  it("view_cart sem duplicatas", () => {
    const gtag = vi.mocked(window.gtag!);
    const cart = render(<Cart />);
    cart.rerender(<Cart />);
    expect(gtag.mock.calls.filter((c) => c[1] === "view_cart")).toHaveLength(1);
  });
});
