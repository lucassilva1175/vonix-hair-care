import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProduct, lineTotals } from "@/lib/store";
import { savePrize } from "@/lib/coupons";

const mocks = vi.hoisted(() => ({
  address: vi.fn(),
  quote: vi.fn(),
  config: vi.fn(),
  payment: vi.fn(),
  status: vi.fn(),
  cart: { lines: [] as unknown[], netSubtotal: 0, subtotal: 0, clear: vi.fn() },
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  notFound: vi.fn(),
  useNavigate: () => vi.fn(),
  useLocation: ({ select }: { select: (value: { searchStr: string }) => unknown }) => select({ searchStr: "" }),
}));
vi.mock("@/components/site", () => ({
  Shell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SecuritySeal: () => null,
  LOGO: "logo.webp",
  PixMark: () => null,
}));
vi.mock("@/components/cart-summary", () => ({ ShippingBar: () => null, Summary: () => null }));
vi.mock("@/components/reviews", () => ({ ProductReviews: () => null, reviewsFor: () => [] }));
vi.mock("@/lib/address.functions", () => ({ lookupAddress: mocks.address }));
vi.mock("@/lib/vendidos-cliente", () => ({ buscarVendidosDoSite: vi.fn(() => Promise.resolve({ extra: {} })) }));
vi.mock("@/lib/leads.functions", () => ({ registerCartLead: vi.fn(() => Promise.resolve({ ok: true, saved: false })) }));
vi.mock("@/lib/checkout.functions", () => ({
  quoteShipping: mocks.quote,
  getPaymentConfig: mocks.config,
  createPayment: mocks.payment,
  getOrderStatus: mocks.status,
}));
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
const address = {
  ok: true,
  address: { street: "Rua teste", district: "Centro", city: "BH", uf: "MG" },
};
const tick = async () => {
  await waitFor(() => expect(mocks.config).toHaveBeenCalled());
};
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  const product = getProduct("kit-banana-e-mel");
  if (!product) throw new Error("Produto de teste ausente");
  const variant = product.variants[0];
  mocks.cart.lines = [
    {
      product,
      slug: product.slug,
      variant: variant.label,
      qty: 1,
      price: variant.price,
      ...lineTotals(variant.price, 1),
    },
  ];
  mocks.cart.netSubtotal = variant.price;
  mocks.cart.subtotal = variant.price;
  mocks.address.mockResolvedValue(address);
  mocks.quote.mockResolvedValue({ ok: true, options: [option] });
  mocks.config.mockResolvedValue({ externalId: "test-only", sandbox: true, pixEnabled: true, boletoEnabled: true });
  mocks.payment.mockResolvedValue({ ok: false, message: "Pagamento mockado" });
  // Medição só roda com o aceite do aviso.
  localStorage.setItem("vonix-jornada-consentimento-3", "sim");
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
const fillContact = () => {
  for (const [label, value] of [
    ["Nome completo", "Pessoa Teste"],
    ["E-mail", "teste@example.com"],
    ["WhatsApp com DDD", "31999999999"],
    ["CPF", "52998224725"],
  ] as const)
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const showDelivery = async () => {
  await screen.findByRole("group", { name: "Entrega" });
  // Antes do CEP não há promessa de frete grátis (vale só para SP e MG).
  expect(screen.getByTestId("checkout-total-topo")).toHaveTextContent(localStorage.getItem("vonix-cep") ? /Frete\s*Grátis/ : /frete pelo CEP/);
  fillContact();
  expect(screen.getByLabelText("CEP")).toBeVisible();
};
// À vista fica só uma entrega; o resto abre quando a cliente toca.
const abrirFretes = async () =>
  fireEvent.click(await screen.findByRole("button", { name: /Outras opções de entrega|Ver opções/ }));
const showPayment = () => {
  expect(screen.getByRole("group", { name: "Pagamento" })).toBeVisible();
  expect(screen.getByRole("radio", { name: "Pix" })).toBeVisible();
};
const fill = async (proceed = true) => {
  await showDelivery();
  fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
  await screen.findByRole("radio", { name: /Frete grátis/ });
  expect(screen.getByRole("radio", { name: /Frete grátis/, checked: true })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Número"), { target: { value: "10" } });
  if (proceed) showPayment();
};

describe("boleto no checkout", () => {
  it("mostra boleto à vista, sem desconto exclusivo do Pix ou campos de cartão", async () => {
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("radio", { name: "Boleto bancário" }));
    const price = getProduct("kit-banana-e-mel")!.variants[0]!.price;
    expect(screen.getByTestId("pay-option-boleto")).toHaveTextContent("À vista");
    expect(screen.getByTestId("summary")).toHaveTextContent("Total no boleto");
    expect(screen.getByTestId("summary")).not.toHaveTextContent("Desconto no Pix");
    expect(screen.getByTestId("card-form")).not.toBeVisible();
    expect(screen.getByRole("button", { name: /Gerar boleto/ }).textContent?.replace(/\u00a0/g, " ")).toContain(price.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " "));
    expect(mocks.payment).not.toHaveBeenCalled();
  });
  it("gera PDF e linha digitável, e só registra compra depois da confirmação Appmax", async () => {
    const interval = vi.spyOn(globalThis, "setInterval");
    mocks.payment.mockResolvedValue({ ok: true, method: "boleto", orderId: 42, total: 136.9, boleto: {
      pdfUrl: "https://api.appmax.com.br/boleto/42.pdf",
      digitableLine: "23793.38128 60000.000003 00000.000400 1 84340000034900",
      dueDate: "2026-11-24",
    } });
    mocks.status.mockResolvedValue({ ok: true, paid: false, status: "pendente" });
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("radio", { name: "Boleto bancário" }));
    fireEvent.click(screen.getByRole("button", { name: /Gerar boleto/ }));
    expect(await screen.findByRole("heading", { name: "Boleto gerado" })).toBeVisible();
    expect(mocks.payment).toHaveBeenCalledTimes(1);
    expect(mocks.payment.mock.calls[0]?.[0].data).toMatchObject({ method: "boleto" });
    expect(mocks.payment.mock.calls[0]?.[0].data.token).toBeUndefined();
    expect(screen.getByRole("link", { name: "Abrir boleto em PDF" })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "Abrir boleto em PDF" })).toHaveAttribute("href", "https://api.appmax.com.br/boleto/42.pdf");
    expect(screen.getByRole("textbox", { name: "Linha digitável do boleto" })).toHaveValue("23793.38128 60000.000003 00000.000400 1 84340000034900");
    expect(screen.getByText("Vencimento: 24/11/2026")).toBeVisible();
    expect(screen.getByText(/Aguardando pagamento/)).toBeVisible();
    expect(mocks.cart.clear).not.toHaveBeenCalled();
    expect(vi.mocked(window.gtag!).mock.calls.some(c => c[1] === "purchase")).toBe(false);
    const check = interval.mock.calls.find(c => c[1] === 30000)?.[0] as (() => Promise<void>) | undefined;
    expect(check).toBeTypeOf("function");
    await act(async () => { await check!(); });
    expect(mocks.cart.clear).not.toHaveBeenCalled();
    mocks.status.mockResolvedValue({ ok: true, paid: true, status: "pago" });
    await act(async () => { await check!(); });
    expect(screen.getByRole("heading", { name: "Pagamento confirmado!" })).toBeVisible();
    expect(mocks.cart.clear).toHaveBeenCalledTimes(1);
    expect(vi.mocked(window.gtag!).mock.calls.filter(c => c[1] === "purchase")).toHaveLength(1);
    interval.mockRestore();
  });
  it("não mostra boleto quando está desabilitado e preserva cartão e Pix", async () => {
    mocks.config.mockResolvedValue({ externalId: "test-only", sandbox: true, pixEnabled: true, boletoEnabled: false });
    render(<Checkout />);
    await fill();
    expect(screen.queryByRole("radio", { name: "Boleto bancário" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Pix" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Cartão de crédito" })).toBeVisible();
  });
});

describe("checkout auditado sem chamadas reais", () => {
  it("cartão e resumo precedem CTA; formulários separados, atributos e 3 parcelas preservados", async () => {
    const { container } = render(<Checkout />);
    await tick();
    await fill();
    fireEvent.click(screen.getByRole("radio", { name: /Cartão de crédito/ }));
    const card = container.querySelector("#card-form");
    if (!card) throw new Error("Formulário de cartão ausente");
    const cta = screen.getByRole("button", { name: /Pagar .* no cartão/ });
    expect(card.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // O resumo continua visível acima do botão de pagar.
    expect(screen.getByTestId("summary")).toBeInTheDocument();
    expect(container.querySelector("form form")).toBeNull();
    expect(card).toHaveAttribute("data-appmax-checkout");
    for (const name of ["card-number", "card-holder-name", "exp-month", "exp-year", "cvv"])
      expect(container.querySelector(`[name="${name}"]`)).toHaveAttribute("form", "card-form");
    expect(screen.getByLabelText("Parcelas").querySelectorAll("option")).toHaveLength(3);
    // O botão de pagar é único e fica flutuante e fixo na base da tela (envia o formulário principal).
    expect(cta).toHaveAttribute("data-testid", "checkout-pay-float");
    fireEvent.click(cta);
    expect(mocks.payment).not.toHaveBeenCalled();
  });
  it("Pix não valida cartão oculto e mantém envio Pix e CPF", async () => {
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("button", { name: /Gerar Pix/ }));
    await waitFor(() => expect(mocks.payment).toHaveBeenCalledTimes(1));
    expect(mocks.payment.mock.calls[0]?.[0].data.method).toBe("pix");
    expect(mocks.payment.mock.calls[0]?.[0].data.token).toBeUndefined();
    expect(mocks.payment.mock.calls[0]?.[0].data.customer.cpf).toBe("529.982.247-25");
  });
  it("CPF inválido não envia pagamento", async () => {
    render(<Checkout />);
    await fill();
    fireEvent.change(screen.getByLabelText("CPF"), { target: { value: "11111111111" } });
    fireEvent.click(screen.getByRole("button", { name: /Gerar Pix/ }));
    expect(await screen.findByText("CPF inválido. Confira os números.")).toBeInTheDocument();
    expect(mocks.payment).not.toHaveBeenCalled();
  });
  it("tela do Pix mostra o contador preto com o prazo real da Appmax e avisa quando expira", async () => {
    // A Appmax manda a hora de Brasília ("Y-m-d H:i:s"): 10 minutos à frente.
    const brt = (min: number) => new Date(Date.now() + min * 60000 - 3 * 3600000).toISOString().slice(0, 19).replace("T", " ");
    mocks.payment.mockResolvedValue({
      ok: true,
      method: "pix",
      orderId: 7,
      total: 99.9,
      pix: { emv: "000201-teste", qrcode: "data:image/png;base64,AAAA", expiresAt: brt(10) },
    });
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("button", { name: /Gerar Pix/ }));
    const timer = await screen.findByTestId("pix-timer");
    expect(screen.getByRole("textbox", { name: "Código Pix copia e cola" })).toBeVisible();
    expect(screen.getByRole("img", { name: "QR Code do Pix" })).toBeVisible();
    expect(screen.getByRole("img", { name: "QR Code do Pix" })).toHaveAttribute("src", "data:image/png;base64,AAAA");
    expect(timer).toHaveTextContent("Seu Pix expira em");
    expect(timer).toHaveTextContent(/0[89]:\d\d|10:00/);
    cleanup();
    mocks.payment.mockResolvedValue({
      ok: true,
      method: "pix",
      orderId: 8,
      total: 99.9,
      pix: { emv: "000201-teste", qrcode: "AAAA", expiresAt: brt(-1) },
    });
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("button", { name: /Gerar Pix/ }));
    expect(await screen.findByTestId("pix-timer")).toHaveTextContent("Este Pix expirou");
  });
  it("WhatsApp curto ou nome curto: avisa o campo certo, uma vez só, e não envia o pedido", async () => {
    render(<Checkout />);
    await fill();
    fireEvent.change(screen.getByLabelText("WhatsApp com DDD"), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: /Gerar Pix/ }));
    const alerts = await screen.findAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent("Digite seu WhatsApp com DDD");
    expect(document.activeElement).toBe(screen.getByLabelText("WhatsApp com DDD"));
    expect(mocks.payment).not.toHaveBeenCalled();
    // ao corrigir, o aviso antigo some
    fireEvent.change(screen.getByLabelText("WhatsApp com DDD"), { target: { value: "31999999999" } });
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Ab" } });
    fireEvent.click(screen.getByRole("button", { name: /Gerar Pix/ }));
    expect(await screen.findByText("Digite seu nome completo.")).toBeInTheDocument();
    expect(mocks.payment).not.toHaveBeenCalled();
  });
  it("trocar o CEP apaga o endereço antigo: nunca fica rua de outro CEP escondida", async () => {
    mocks.address.mockResolvedValue(address);
    render(<Checkout />);
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    await waitFor(() => expect(screen.getByTestId("checkout-address-summary")).toHaveTextContent("Rua teste"));
    mocks.address.mockResolvedValue({ ok: false, message: "Não foi possível localizar o endereço deste CEP." });
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "00000000" } });
    await waitFor(() => expect(screen.queryByTestId("checkout-address-summary")).not.toBeInTheDocument());
    // os campos manuais aparecem vazios para a pessoa preencher
    expect(screen.getByLabelText("Rua")).toHaveValue("");
    expect(screen.getByLabelText("Cidade")).toHaveValue("");
  });
  it("aplicar cupom não troca o frete que o cliente escolheu; falha passageira tem 'Tentar de novo'", async () => {
    const barato = { id: 1, name: "PAC", company: "Correios", price: 20, days: 5, free: false };
    const rapido = { id: 2, name: "SEDEX", company: "Correios", price: 40, days: 2, free: false };
    const caro = { id: 3, name: "Expresso", company: "Jadlog", price: 70, days: 1, free: false };
    const muitoCaro = { id: 4, name: "Premium", company: "Jadlog", price: 120, days: 1, free: false };
    mocks.quote.mockResolvedValue({ ok: true, options: [muitoCaro, caro, rapido, barato] });
    render(<Checkout />);
    await showDelivery();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    await abrirFretes();
    await screen.findByText(/Correios SEDEX/);
    const radios = () => screen.getAllByRole("radio", { name: /Correios (PAC|SEDEX)/ });
    // 2 mais baratas + 1 intermediária (até 3 dias); a mais cara fica de fora; nenhuma vem marcada
    expect(radios()).toHaveLength(2);
    expect(screen.getByText(/Jadlog Expresso/)).toBeInTheDocument();
    expect(screen.queryByText(/Jadlog Premium/)).toBeNull();
    expect(radios().some((r) => (r as HTMLInputElement).checked)).toBe(false);
    expect(screen.getByRole("button", { name: /Gerar Pix/ })).toBeDisabled();
    fireEvent.click(radios().find((r) => r.closest("label")?.textContent?.includes("PAC")) as HTMLElement);
    await waitFor(() =>
      expect(radios().find((r) => (r as HTMLInputElement).checked)?.closest("label")).toHaveTextContent("PAC"),
    );
    // fica só a escolhida; para trocar, abre de novo
    expect(radios()).toHaveLength(1);
    await abrirFretes();
    // o cliente escolhe o SEDEX e a escolha se mantém
    fireEvent.click(radios().find((r) => r.closest("label")?.textContent?.includes("SEDEX")) as HTMLElement);
    await waitFor(() => expect(screen.getByRole("radio", { name: /Correios SEDEX/ })).toBeChecked());
    expect(screen.queryByRole("radio", { name: /Correios PAC/ })).toBeNull();
    // falha passageira: aparece o botão e ele refaz a cotação
    mocks.quote.mockResolvedValueOnce({ ok: false, message: "Não foi possível calcular o frete agora. Toque em “Tentar de novo”." });
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "01310100" } });
    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    const before = mocks.quote.mock.calls.length;
    fireEvent.click(retry);
    await waitFor(() => expect(mocks.quote.mock.calls.length).toBeGreaterThan(before));
  });
  it("frete funciona sem endereço; dados manuais permitem continuar", async () => {
    mocks.address.mockRejectedValue(new Error("timeout"));
    render(<Checkout />);
    await fill(false);
    for (const [label, value] of [
      ["Rua", "Rua manual"],
      ["Bairro", "Centro"],
      ["Cidade", "BH"],
      ["UF", "MG"],
    ] as const)
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    expect(await screen.findByText(/Preencha manualmente; o frete/)).toBeInTheDocument();
    showPayment();
    expect(screen.getByRole("button", { name: /Gerar Pix/ })).toBeEnabled();
  });
  it("ignora endereço atrasado após trocar CEP e remove frete de CEP incompleto", async () => {
    let resolveOld: (result: unknown) => void = () => {};
    mocks.address.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    );
    render(<Checkout />);
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    await waitFor(() => expect(mocks.address).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "01310100" } });
    const resumo = () => screen.getByTestId("checkout-address-summary");
    await waitFor(() => expect(resumo()).toHaveTextContent("BH/MG"));
    resolveOld({ ok: true, address: { ...address.address, city: "OLD" } });
    await waitFor(() => expect(resumo()).toHaveTextContent("BH/MG"));
    expect(resumo()).not.toHaveTextContent("OLD");
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "01310" } });
    expect(screen.queryByText(/Correios PAC/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Gerar Pix/ })).toBeDisabled();
  });
  it("produto exibe estimativa mesmo quando endereço falha", async () => {
    mocks.address.mockRejectedValue(new Error("network"));
    render(<ShippingCalc subtotal={154.9} slug="kit-banana-e-mel" variant="Kit" qty={1} />);
    fireEvent.change(screen.getByLabelText("CEP de entrega"), { target: { value: "69005070" } });
    expect(await screen.findByText(/Estimativa de frete/)).toBeInTheDocument();
    expect(screen.getByText("Frete grátis")).toBeInTheDocument();
    expect(screen.queryByText(/Correios/)).not.toBeInTheDocument();
    expect(mocks.quote).toHaveBeenCalledTimes(1);
  });
  it("produto busca o frete sozinho, mostra o mais barato e guarda o mais caro", async () => {
    mocks.quote.mockResolvedValue({ ok: true, options: [{ ...option, id: 2, name: "SEDEX", price: 101.55, days: 4, free: false }, { ...option, price: 15, days: 16, free: false }] });
    render(<ShippingCalc subtotal={179.9} slug="kit-banana-e-mel" variant="Kit" qty={1} />);
    fireEvent.change(screen.getByLabelText("CEP de entrega"), { target: { value: "69005070" } });
    expect(await screen.findByText(/PAC/)).toBeInTheDocument();
    expect(screen.queryByText(/SEDEX/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ver todas as opções de frete/ }));
    expect(screen.getByText(/SEDEX/)).toBeInTheDocument();
  });
  it("view_cart e add_shipping_info sem duplicatas ou dados pessoais", async () => {
    const gtag = window.gtag;
    const fbq = window.fbq;
    if (!gtag || !fbq) throw new Error("Mocks de eventos ausentes");
    const cart = render(<Cart />);
    cart.rerender(<Cart />);
    expect(vi.mocked(gtag).mock.calls.filter((c) => c[1] === "view_cart")).toHaveLength(1);
    cart.unmount();
    const checkout = render(<Checkout />);
    await fill();
    checkout.rerender(<Checkout />);
    const events = vi.mocked(gtag).mock.calls.filter((c) => c[1] === "add_shipping_info");
    expect(events).toHaveLength(1);
    expect(events[0]?.[2]).toMatchObject({
      shipping_tier: "Correios PAC",
      currency: "BRL",
      value: getProduct("kit-banana-e-mel")?.variants[0].price,
    });
    expect(Object.keys(events[0]?.[2] as object).sort()).toEqual([
      "currency",
      "items",
      "shipping_tier",
      "value",
    ]);
    expect(vi.mocked(fbq).mock.calls.some((c) => c[1] === "Purchase")).toBe(false);
  });
});

describe("C86 — parcela em destaque e total informado no cartão do checkout", () => {
  it("destaca o 3x primeiro, informa o total embaixo e Pix e Cartão em lista, um por linha", () => {
    render(<Checkout />);
    const tile = screen.getByTestId("pay-option-card");
    const text = (tile.textContent ?? "").replace(/\u00a0/g, " ");
    const price = getProduct("kit-banana-e-mel")!.variants[0]!.price;
    const cents = Math.round(price * 100);
    const each = Math.floor(cents / 3);
    const first = cents - each * 2;
    const money = (v: number) =>
      new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
        .format(v)
        .replace(/\u00a0/g, " ");
    expect(tile.parentElement?.className).toContain("grid-cols-1");
    expect(screen.getByTestId("pay-option-pix").parentElement).toBe(tile.parentElement);
    expect(text.indexOf("3x de")).toBeLessThan(text.indexOf(money(price)));
    expect(text).toContain("Valor total");
    expect(text).toContain("3x de " + money(each / 100));
    expect(text).toContain("sem juros");
    // A caixa do cartão não mostra a 1ª parcela (decisão do dono); a diferença de centavos fica no botão e no resumo.
    if (first !== each) expect(text).not.toContain("1ª de");
    expect(mocks.payment).not.toHaveBeenCalled();
  });

  it("recalcula integral e 3x para frete cotado e mantem 1x selecionado", async () => {
    mocks.quote.mockResolvedValue({
      ok: true,
      options: [{ ...option, price: 12.03, free: false }],
    });
    render(<Checkout />);
    await showDelivery();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    await screen.findByText(/Correios PAC/);
    fireEvent.click(screen.getByRole("radio", { name: /Correios PAC/ }));
    fireEvent.change(screen.getByLabelText("Número"), { target: { value: "10" } });
    showPayment();
    const total = getProduct("kit-banana-e-mel")!.variants[0]!.price + 12.03;
    const amount = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
      .format(total)
      .replace(/\u00a0/g, " ");
    const text = (screen.getByTestId("pay-option-card").textContent ?? "").replace(/\u00a0/g, " ");
    expect(text).toContain(amount);
    expect(text).toContain("3x de");
    fireEvent.click(screen.getByRole("radio", { name: /Cartão de crédito/ }));
    expect(screen.getByLabelText("Parcelas")).toHaveValue("1");
    expect(mocks.payment).not.toHaveBeenCalled();
  });
});

describe("C86 — transparência dos centavos na parcela escolhida", () => {
  it("informa primeira parcela diferente no botão e no resumo quando cliente escolhe 3x", async () => {
    mocks.cart.lines = [{ ...(mocks.cart.lines[0] as object), price: 136.9, ...lineTotals(136.9, 1) }];
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("radio", { name: /Cartão de crédito/ }));
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "3" } });
    // Um valor que não divide por 3 (o preço do kit hoje, R$ 144,90, divide certinho).
    const price = 136.9;
    const totalCents = Math.round(price * 100);
    const regular = Math.floor(totalCents / 3);
    const first = totalCents - regular * 2;
    expect(first).toBeGreaterThan(regular);
    const money = (cents: number) =>
      new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
        .format(cents / 100).replace(/\u00a0/g, " ");
    const expected = `3x de ${money(regular)} sem juros (1ª de ${money(first)})`;
    const button = (screen.getByTestId("checkout-pay-float").textContent ?? "").replace(/\u00a0/g, " ");
    const summary = (screen.getByTestId("summary").textContent ?? "").replace(/\u00a0/g, " ");
    expect(button).toContain(expected);
    expect(summary).toContain("Parcelamento escolhido: " + expected);
    expect(mocks.payment).not.toHaveBeenCalled();
  });
});

it("o CEP fica sempre à mão e o pagamento só abre depois; corrigir o CEP mantém os dados e trava o botão sem frete", async () => {
  render(<Checkout />);
  expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Nome completo")).toBeVisible();
  expect(screen.getByLabelText("CEP")).toBeVisible();
  expect(screen.getByRole("radio", { name: "Pix", hidden: true })).not.toBeVisible();
  await showDelivery();
  expect(screen.getByRole("radio", { name: "Pix", hidden: true })).not.toBeVisible();
  fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
  await screen.findByRole("radio", { name: /Frete grátis/ });
  fireEvent.change(screen.getByLabelText("Número"), { target: { value: "10" } });
  showPayment();
  expect(screen.getByRole("button", { name: /Finalizar compra/ })).toBeEnabled();
  fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "123" } });
  showPayment();
  expect(screen.getByRole("button", { name: /Finalizar compra/ })).toBeDisabled();
  expect(screen.getByLabelText("Nome completo")).toHaveValue("Pessoa Teste");
  expect(mocks.payment).not.toHaveBeenCalled();
});

describe("ordem do checkout: dados, entrega e CPF só no pagamento", () => {
  const contato = () => {
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Pessoa Teste" } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
    fireEvent.change(screen.getByLabelText("WhatsApp com DDD"), { target: { value: "31999999999" } });
  };
  const cepPronto = async () => {
    contato();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    await screen.findByRole("radio", { name: /Frete grátis/ });
  };

  it("o CEP preenche o endereço e mostra o frete sem pedir o CPF", async () => {
    render(<Checkout />);
    await tick();
    await cepPronto();
    expect(screen.getByTestId("checkout-address-summary")).toHaveTextContent("Rua teste");
    expect(screen.getByTestId("checkout-address-summary")).toHaveTextContent("BH/MG");
    expect(screen.getByLabelText("CPF")).not.toBeVisible();
  });

  it("o banner vem no topo, antes do resumo, e a barra de finalizar flutua no celular", async () => {
    render(<Checkout />);
    await tick();
    const banner = screen.getByTestId("banner-frete-checkout");
    const resumo = screen.getByTestId("checkout-total-topo");
    expect(banner.compareDocumentPosition(resumo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // A barra fica logo acima do aviso de privacidade quando ele aparece (--aviso = altura dele).
    expect(screen.getByTestId("checkout-pay-bar").className).toMatch(/fixed inset-x-0 bottom-\[var\(--aviso,0px\)\].*lg:static/);
  });

  it("o frete grátis não mostra prazo em dias; o pago mostra", async () => {
    mocks.quote.mockResolvedValue({
      ok: true,
      options: [{ ...option, id: 2, name: "SEDEX", price: 60, days: 3, free: false }, option],
    });
    render(<Checkout />);
    await tick();
    await cepPronto();
    await abrirFretes();
    expect(screen.getByRole("radio", { name: /Frete grátis/ }).closest("label")).not.toHaveTextContent(/dia|Prazo/);
    expect(screen.getByRole("radio", { name: /SEDEX/ }).closest("label")).toHaveTextContent("até 3 dias úteis");
  });

  it("o CPF fica na caixa de pagamento, depois do endereço", async () => {
    render(<Checkout />);
    await fill();
    const cpf = screen.getByLabelText("CPF");
    expect(screen.getByRole("group", { name: "Pagamento" })).toContainElement(cpf);
    expect(cpf).toHaveAttribute("form", "checkout-form");
    expect(screen.getByLabelText("Número").compareDocumentPosition(cpf) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("se a busca do CEP falhar, o endereço é preenchido à mão e os campos aceitam o preenchimento automático", async () => {
    mocks.address.mockResolvedValue({ ok: false, message: "CEP fora do ar" });
    render(<Checkout />);
    await tick();
    await cepPronto();
    for (const [label, name, auto] of [
      ["Nome completo", "name", "name"],
      ["WhatsApp com DDD", "tel", "tel"],
      ["E-mail", "email", "email"],
      ["CEP", "postal-code", "postal-code"],
      ["Rua", "address-line1", "address-line1"],
      ["Cidade", "address-level2", "address-level2"],
      ["UF", "address-level1", "address-level1"],
    ] as const) {
      expect(screen.getByLabelText(label)).toHaveAttribute("name", name);
      expect(screen.getByLabelText(label)).toHaveAttribute("autocomplete", auto);
    }
    for (const label of ["CEP", "CPF"]) expect(screen.getByLabelText(label)).toHaveAttribute("inputmode", "numeric");
    expect(screen.getByLabelText("WhatsApp com DDD")).toHaveAttribute("type", "tel");
  });

  it("com várias opções, a grátis já vem marcada", async () => {
    mocks.quote.mockResolvedValue({
      ok: true,
      options: [{ ...option, id: 2, name: "SEDEX", price: 60, days: 3, free: false }, option],
    });
    render(<Checkout />);
    await tick();
    contato();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    expect(await screen.findByRole("radio", { name: /Frete grátis/ })).toBeChecked();
    expect(screen.queryByRole("radio", { name: /SEDEX/ })).toBeNull();
    await abrirFretes();
    expect(screen.getByRole("radio", { name: /SEDEX/ })).not.toBeChecked();
  });

  it("o carrinho mostra só o frete mais barato e abre todos no clique", async () => {
    mocks.quote.mockResolvedValue({
      ok: true,
      options: [{ ...option, id: 2, name: "SEDEX", price: 60, days: 3, free: false }, { ...option, price: 15, free: false }],
    });
    render(<Cart />);
    fireEvent.change(screen.getByLabelText("CEP para calcular o frete"), { target: { value: "78005370" } });
    expect(await screen.findByText(/PAC/)).toBeInTheDocument();
    expect(screen.queryByText(/SEDEX/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ver todas as opções de frete/ }));
    expect(screen.getByText(/SEDEX/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar opções de frete" }));
    expect(screen.queryByText(/SEDEX/)).toBeNull();
  });

  it("avisa quanto falta para o frete grátis em qualquer CEP, SP incluído", async () => {
    mocks.quote.mockResolvedValue({ ok: true, options: [{ ...option, price: 15, free: false }] });
    render(<Checkout />);
    await tick();
    expect(screen.queryByTestId("faixa-falta-frete")).toBeNull();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "69005070" } });
    const falta = 179.9 - mocks.cart.netSubtotal;
    expect(screen.getByTestId("faixa-falta-frete").textContent?.replace(/ /g, " ")).toContain(`R$ ${falta.toFixed(2).replace(".", ",")}`);
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "01310100" } });
    expect(screen.getByTestId("faixa-falta-frete").textContent?.replace(/ /g, " ")).toContain(`R$ ${falta.toFixed(2).replace(".", ",")}`);
  });

  it("no celular o resumo começa fechado e abre no toque", async () => {
    render(<Checkout />);
    await tick();
    const botao = screen.getByRole("button", { name: /Seu pedido/ });
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("resumo-detalhes").className).toContain("max-lg:hidden");
    fireEvent.click(botao);
    expect(screen.getByTestId("resumo-detalhes").className).not.toContain("max-lg:hidden");
  });

  it("entre opções pagas, nenhuma é marcada sozinha", async () => {
    mocks.quote.mockResolvedValue({
      ok: true,
      options: [
        { ...option, id: 2, name: "SEDEX", price: 60, days: 3, free: false },
        { ...option, price: 15, free: false },
      ],
    });
    render(<Checkout />);
    await tick();
    contato();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "01310100" } });
    // à vista só o frete mais barato; o outro fica oculto até tocar
    expect(await screen.findByRole("radio", { name: /PAC/ })).not.toBeChecked();
    expect(screen.queryByRole("radio", { name: /SEDEX/ })).toBeNull();
    await abrirFretes();
    expect(screen.getByRole("radio", { name: /SEDEX/ })).not.toBeChecked();
  });

  it("recarregar traz contato e endereço de volta, nunca o CPF", async () => {
    const { unmount } = render(<Checkout />);
    await fill();
    fireEvent.change(screen.getByLabelText("CPF"), { target: { value: "52998224725" } });
    const guardado = Object.values({ ...localStorage }).join(" ");
    expect(guardado).toContain("Rua teste");
    expect(guardado).not.toMatch(/529\.?982\.?247/);
    unmount();
    mocks.address.mockResolvedValue({ ok: false, message: "CEP fora do ar" });
    render(<Checkout />);
    await tick();
    await waitFor(() => expect(screen.getByLabelText("Número")).toHaveValue("10"));
    expect(screen.getByTestId("checkout-address-summary")).toHaveTextContent("Rua teste");
    expect(screen.getByLabelText("Nome completo")).toHaveValue("Pessoa Teste");
    expect(screen.getByLabelText("CPF")).toHaveValue("");
  });

  it("o carrinho abandonado é guardado só com nome e WhatsApp", async () => {
    const { registerCartLead } = await import("@/lib/leads.functions");
    render(<Checkout />);
    await tick();
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "Pessoa Teste" } });
    fireEvent.change(screen.getByLabelText("WhatsApp com DDD"), { target: { value: "31999999999" } });
    await waitFor(() => expect(registerCartLead).toHaveBeenCalled(), { timeout: 8000 });
    expect(JSON.stringify(vi.mocked(registerCartLead).mock.calls)).not.toContain("cpf");
  }, 15000);
});

describe("cupom no checkout", () => {
  it("não tem campo para digitar; o cupom ganho entra sozinho e pode ser removido", async () => {
    const { unmount } = render(<Checkout />);
    await screen.findByRole("group", { name: "Entrega" });
    expect(screen.queryByPlaceholderText("Cupom")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remover cupom" })).not.toBeInTheDocument();
    unmount();
    savePrize("GIRA3");
    render(<Checkout />);
    await screen.findByText(/Cupom GIRA3 aplicado/);
    fireEvent.click(screen.getByRole("button", { name: "Remover cupom" }));
    expect(screen.queryByText(/Cupom GIRA3/)).not.toBeInTheDocument();
  });
});

describe("faixa de frete grátis", () => {
  const faixa = () => screen.queryByTestId("faixa-frete-gratis");
  it("não aparece antes do CEP em pedido abaixo do valor mínimo e aparece quando a opção grátis vale", async () => {
    render(<Checkout />);
    await showDelivery();
    expect(faixa()).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "30140010" } });
    await screen.findByRole("radio", { name: /Frete grátis/ });
    expect(faixa()).toHaveTextContent("Você ganhou frete grátis!");
  });
  it("não aparece quando a entrega é paga", async () => {
    mocks.quote.mockResolvedValue({ ok: true, options: [{ ...option, price: 15, free: false }] });
    render(<Checkout />);
    await showDelivery();
    fireEvent.change(screen.getByLabelText("CEP"), { target: { value: "01310100" } });
    await screen.findByRole("radio", { name: /Correios PAC/ });
    expect(faixa()).not.toBeInTheDocument();
  });
  it("aparece antes do CEP quando o valor dos produtos já dá direito", async () => {
    const line = mocks.cart.lines[0] as { price: number; qty: number };
    Object.assign(line, lineTotals(line.price, 3), { qty: 3 });
    render(<Checkout />);
    await screen.findByRole("group", { name: "Entrega" });
    expect(faixa()).toBeInTheDocument();
  });
});

describe("resumo quando o valor já dá frete grátis", () => {
  it("não diz que o frete ainda depende do CEP", async () => {
    const line = mocks.cart.lines[0] as { price: number; qty: number };
    Object.assign(line, lineTotals(line.price, 3), { qty: 3 });
    render(<Checkout />);
    await screen.findByRole("group", { name: "Entrega" });
    expect(screen.getByTestId("checkout-total-topo")).toHaveTextContent(/Frete\s*Grátis/);
    expect(screen.getByTestId("summary")).not.toHaveTextContent("A calcular");
  });
});

describe("cartão em análise", () => {
  const init = vi.fn();
  const ligarScript = () => {
    const scripts = document.querySelectorAll('script[src*="appmax.min.js"]');
    act(() => void scripts[scripts.length - 1]?.dispatchEvent(new Event("load")));
  };
  const pagarNoCartao = async () => {
    const { onTokenize } = init.mock.calls[init.mock.calls.length - 1]![0] as { onTokenize: (t: { token: string }) => void };
    await act(async () => onTokenize({ token: "tok" }));
  };
  const EM_ANALISE = { ok: true, method: "card", orderId: 77, total: 100, paid: false, analise: true, status: "pendente" };
  beforeEach(() => {
    init.mockClear();
    window.AppmaxScripts = { init };
    mocks.payment.mockResolvedValue(EM_ANALISE);
    mocks.status.mockResolvedValue({ ok: true, paid: false, status: "pendente" });
  });
  afterEach(() => {
    delete window.AppmaxScripts;
    vi.restoreAllMocks();
  });
  /** O navegador de teste não troca de página: ele só avisa que tentou. */
  const tentativasDeSair = () => {
    let n = 0;
    const { virtualConsole } = (globalThis as unknown as { jsdom: { virtualConsole: { on: (e: string, f: (e: Error) => void) => void } } }).jsdom;
    virtualConsole.on("jsdomError", (e) => { if (/navigation/.test(e.message)) n++; });
    return () => n;
  };
  const guardada = ({ orderId, horas = 0 }: { orderId: number; horas?: number }) =>
    localStorage.setItem("vonix-cartao-em-analise", JSON.stringify({ orderId, total: 100, em: Date.now() - horas * 3_600_000 }));
  const relogio = (spy: { mock: { calls: unknown[][] } }, ms: number) => {
    const achados = spy.mock.calls.filter((c) => c[1] === ms);
    return achados[achados.length - 1]?.[0] as () => Promise<void>;
  };

  it("banco recusou: o formulário volta e o script do cartão liga de novo", async () => {
    const intervalo = vi.spyOn(globalThis, "setInterval");
    render(<Checkout />);
    await fill();
    ligarScript();
    expect(init).toHaveBeenCalledTimes(1);
    await pagarNoCartao();
    expect(screen.getByTestId("cartao-em-analise")).toBeVisible();
    expect(localStorage.getItem("vonix-cartao-em-analise")).toContain("77");
    mocks.status.mockResolvedValue({ ok: true, paid: false, status: "recusado_por_risco" });
    await act(async () => { await relogio(intervalo, 5000)(); });
    expect(screen.queryByTestId("cartao-em-analise")).toBeNull();
    expect(screen.getByText(/O pagamento não foi aprovado/)).toBeInTheDocument();
    expect(localStorage.getItem("vonix-cartao-em-analise")).toBeNull();
    ligarScript();
    expect(init).toHaveBeenCalledTimes(2);
  });

  it("recarregou ou abriu outra aba: volta para a espera. Sair para pagar de outro jeito pede confirmação", async () => {
    guardada({ orderId: 77 });
    const espera = vi.spyOn(globalThis, "setTimeout");
    render(<Checkout />);
    expect(await screen.findByTestId("cartao-em-analise")).toHaveTextContent("Pedido nº 77");
    await act(async () => { await relogio(espera, 60_000)(); });
    fireEvent.click(screen.getByRole("button", { name: /Voltar e escolher outra forma/ }));
    expect(screen.getByTestId("cartao-em-analise")).toHaveTextContent("podem ser duas cobranças");
    fireEvent.click(screen.getByRole("button", { name: /quero pagar de outro jeito/ }));
    expect(screen.queryByTestId("cartao-em-analise")).toBeNull();
    expect(localStorage.getItem("vonix-cartao-em-analise")).toBeNull();
  });

  it("espera vencida não aparece: 24 horas com o número do pedido, 2 horas sem ele", async () => {
    for (const velha of [{ orderId: 77, horas: 25 }, { orderId: 0, horas: 3 }]) {
      guardada(velha);
      const tela = render(<Checkout />);
      await screen.findByRole("group", { name: "Entrega" });
      expect(screen.queryByTestId("cartao-em-analise")).toBeNull();
      expect(screen.queryByTestId("cartao-sem-resposta")).toBeNull();
      expect(localStorage.getItem("vonix-cartao-em-analise")).toBeNull();
      tela.unmount();
    }
  });

  it("a página fechou com o cartão enviado e sem resposta: a próxima avisa e não deixa pagar sem conferir", async () => {
    let responder = (_: unknown) => {};
    mocks.payment.mockReturnValue(new Promise((r) => { responder = r; }));
    const tela = render(<Checkout />);
    await fill();
    ligarScript();
    await pagarNoCartao();
    expect(JSON.parse(localStorage.getItem("vonix-cartao-em-analise")!)).toMatchObject({ orderId: 0 });
    tela.unmount();
    render(<Checkout />);
    expect((await screen.findAllByTestId("cartao-sem-resposta"))[0]).toHaveTextContent("veja no aplicativo do banco");
    for (const b of screen.getAllByTestId("checkout-pay-float")) expect(b).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: /não foi cobrado/ })[0]!);
    expect(screen.queryByTestId("cartao-sem-resposta")).toBeNull();
    expect(localStorage.getItem("vonix-cartao-em-analise")).toBeNull();
  });

  it("a resposta chegou depois do aviso: \"não foi cobrado\" leva para a espera, sem apagar o pedido", async () => {
    let responder = (_: unknown) => {};
    mocks.payment.mockReturnValue(new Promise((r) => { responder = r; }));
    const antiga = render(<Checkout />);
    await fill();
    ligarScript();
    await pagarNoCartao();
    antiga.unmount();
    render(<Checkout />);
    await screen.findAllByTestId("cartao-sem-resposta");
    await act(async () => responder(EM_ANALISE));
    fireEvent.click(screen.getAllByRole("button", { name: /não foi cobrado/ })[0]!);
    expect(screen.getByTestId("cartao-em-analise")).toHaveTextContent("Pedido nº 77");
    expect(localStorage.getItem("vonix-cartao-em-analise")).toContain("77");
  });

  it("outra aba enviou o cartão entre o clique e a validação: esta não cobra", async () => {
    render(<Checkout />);
    await fill();
    ligarScript();
    guardada({ orderId: 77 });
    mocks.payment.mockClear();
    await pagarNoCartao();
    expect(mocks.payment).not.toHaveBeenCalled();
    expect(screen.getByTestId("cartao-em-analise")).toBeVisible();
  });

  it("o cartão da outra aba ganhou número, ou foi resolvido: esta tela acompanha", async () => {
    guardada({ orderId: 0 });
    render(<Checkout />);
    await screen.findAllByTestId("cartao-sem-resposta");
    const mudou = () => act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "vonix-cartao-em-analise" })));
    localStorage.removeItem("vonix-cartao-em-analise");
    mudou();
    expect(screen.queryByTestId("cartao-sem-resposta")).toBeNull();
    guardada({ orderId: 77 });
    mudou();
    expect(screen.getByTestId("cartao-em-analise")).toBeVisible();
  });

  it("a compra foi paga em outra aba: esta recarrega. Trocar um produto pelo combo não recarrega", async () => {
    const saiu = tentativasDeSair();
    const mudou = () => act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "vonix-cart", newValue: "[]" })));
    render(<Checkout />);
    await screen.findByRole("group", { name: "Entrega" });
    localStorage.setItem("vonix-cart", JSON.stringify([{ slug: "combo", variant: "Combo", qty: 1 }]));
    mudou();
    expect(saiu()).toBe(0);
    localStorage.setItem("vonix-cart", "[]");
    mudou();
    expect(saiu()).toBe(1);
  });

  it("carrinho com link da YouShop: com um cartão pendente, a tela não sai daqui", async () => {
    const saiu = tentativasDeSair();
    const product = getProduct("defrizante")!;
    const variant = product.variants.find((v) => v.label === "300ml")!;
    mocks.cart.lines = [{ product, slug: product.slug, variant: variant.label, qty: 1, price: variant.price, ...lineTotals(variant.price, 1) }];
    guardada({ orderId: 0 });
    const tela = render(<Checkout />);
    await screen.findAllByTestId("cartao-sem-resposta");
    expect(saiu()).toBe(0);
    tela.unmount();
    localStorage.removeItem("vonix-cartao-em-analise");
    render(<Checkout />);
    await waitFor(() => expect(saiu()).toBeGreaterThan(0));
  });

  it("a conexão caiu no meio do cartão: o aviso fica na tela mesmo trocando para Pix", async () => {
    mocks.payment.mockRejectedValue(new Error("Failed to fetch"));
    render(<Checkout />);
    await fill();
    ligarScript();
    await pagarNoCartao();
    fireEvent.click(screen.getByRole("radio", { name: "Pix" }));
    expect(screen.getAllByTestId("cartao-sem-resposta")[0]).toHaveTextContent("A conexão caiu durante o pagamento");
    mocks.payment.mockClear();
    fireEvent.submit(document.getElementById("checkout-form")!);
    expect(mocks.payment).not.toHaveBeenCalled();
    expect(localStorage.getItem("vonix-cartao-em-analise")).not.toBeNull();
  });

  it("outra aba enviou um cartão depois que esta abriu: finalizar aqui mostra a espera e não cobra", async () => {
    render(<Checkout />);
    await fill();
    fireEvent.click(screen.getByRole("radio", { name: "Pix" }));
    guardada({ orderId: 77 });
    mocks.payment.mockClear();
    fireEvent.submit(document.getElementById("checkout-form")!);
    expect(await screen.findByTestId("cartao-em-analise")).toHaveTextContent("Pedido nº 77");
    expect(mocks.payment).not.toHaveBeenCalled();
  });

  it("cartão pago ou recusado na hora não deixa nada guardado", async () => {
    mocks.payment.mockResolvedValue({ ...EM_ANALISE, analise: false, status: "recusado" });
    render(<Checkout />);
    await fill();
    ligarScript();
    await pagarNoCartao();
    expect(screen.getByText(/O pagamento não foi aprovado/)).toBeInTheDocument();
    expect(localStorage.getItem("vonix-cartao-em-analise")).toBeNull();
  });

  it("espera guardada sem a lista de itens: quando é paga, limpa o carrinho todo, como antes", async () => {
    const intervalo = vi.spyOn(globalThis, "setInterval");
    guardada({ orderId: 77 });
    render(<Checkout />);
    await screen.findByTestId("cartao-em-analise");
    mocks.status.mockResolvedValue({ ok: true, paid: true, status: "aprovado" });
    await act(async () => { await relogio(intervalo, 5000)(); });
    expect(mocks.cart.clear).toHaveBeenCalledWith(undefined);
  });

  it("duas respostas de pago registram uma compra só", async () => {
    const intervalo = vi.spyOn(globalThis, "setInterval");
    render(<Checkout />);
    await fill();
    ligarScript();
    await pagarNoCartao();
    const conferir = relogio(intervalo, 5000);
    mocks.status.mockResolvedValue({ ok: true, paid: true, status: "aprovado" });
    await act(async () => { await Promise.all([conferir(), conferir()]); });
    expect(mocks.cart.clear).toHaveBeenCalledTimes(1);
    // Sai do carrinho só o que este cartão pagou, mesmo que outra compra tenha começado no meio.
    expect(mocks.cart.clear).toHaveBeenCalledWith([{ slug: "kit-banana-e-mel", variant: "Kit", qty: 1 }]);
    expect(vi.mocked(window.gtag!).mock.calls.filter((c) => c[1] === "purchase")).toHaveLength(1);
  });

  it("e-mail que o servidor recusaria para no campo, e o WhatsApp vai só com os números", async () => {
    render(<Checkout />);
    await fill();
    fireEvent.change(screen.getByLabelText("WhatsApp com DDD"), { target: { value: "+55 (31) 99999 - 9999" } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@gmail.c" } });
    fireEvent.click(screen.getByRole("radio", { name: "Pix" }));
    const pagar = () => fireEvent.submit(document.getElementById("checkout-form")!);
    pagar();
    expect(await screen.findByText(/Confira seu e-mail/)).toBeInTheDocument();
    expect(mocks.payment).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@gmail.com" } });
    await act(async () => pagar());
    expect(mocks.payment.mock.calls[0]?.[0].data.customer).toMatchObject({ email: "teste@gmail.com", whatsapp: "5531999999999" });
  });
});
