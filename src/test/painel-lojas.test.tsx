import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getJornada = vi.fn();
vi.mock("@/lib/jornada.functions", () => ({ getJornada: (a: unknown) => getJornada(a) }));

import { LojaEmVendas, LojaNoDashboard } from "@/components/painel/lojas";
import { painelDemonstracao } from "@/lib/painel-demo";
import { brl } from "@/lib/store";
import type { LeituraLoja, LeiturasLojas } from "@/lib/vendas-lojas.server";
import { Route } from "@/routes/jornada";

const Tela = Route.options.component as () => React.JSX.Element;
afterEach(() => {
  cleanup();
  localStorage.clear();
  getJornada.mockReset();
});

/** O valor em reais como a tela mostra (a busca por texto troca o espaço especial do "R$" por um espaço comum). */
const reais = (v: number) => brl(v).replace(/\s/g, " ");

const SHOPEE: LeituraLoja = {
  aviso: "",
  resumo: {
    todos: 3,
    vendas: 2,
    faturamento: 150.5,
    canceladas: 1,
    amostras: 0,
    ticket: 75.25,
    pedidos: [
      { id: 2, numero: 502, numeroLoja: "2412BBB", data: "2026-12-12", total: 50.5, situacao: "Em aberto", cancelado: false, amostra: false },
      { id: 3, numero: 503, numeroLoja: "2412CCC", data: "2026-12-11", total: 80, situacao: "Cancelado", cancelado: true, amostra: false },
      { id: 1, numero: 501, numeroLoja: "2412AAA", data: "2026-12-10", total: 100, situacao: "Atendido", cancelado: false, amostra: false },
    ],
  },
};
/** Três vendas e duas amostras grátis (pedidos de R$ 0,00), como a TikTok Shop manda para os criadores. */
const TIKTOK: LeituraLoja = {
  aviso: "",
  resumo: {
    todos: 5,
    vendas: 3,
    faturamento: 289.7,
    canceladas: 0,
    amostras: 2,
    ticket: 96.57,
    pedidos: [
      { id: 11, numero: 601, numeroLoja: "579000000000000001", data: "2026-12-12", total: 120, situacao: "Atendido", cancelado: false, amostra: false },
      { id: 14, numero: 604, numeroLoja: "579000000000000004", data: "2026-12-12", total: 0, situacao: "Atendido", cancelado: false, amostra: true },
      { id: 12, numero: 602, numeroLoja: "579000000000000002", data: "2026-12-11", total: 89.9, situacao: "Em andamento", cancelado: false, amostra: false },
      { id: 13, numero: 603, numeroLoja: "579000000000000003", data: "2026-12-11", total: 79.8, situacao: "Atendido", cancelado: false, amostra: false },
      { id: 15, numero: 605, numeroLoja: "579000000000000005", data: "2026-12-10", total: 0, situacao: "Em aberto", cancelado: false, amostra: true },
    ],
  },
};
const LOJAS: Partial<LeiturasLojas> = { "TikTok Shop": TIKTOK, Shopee: SHOPEE };
/** A venda pelo link de pagamento não passa pelo Bling: não tem número de lá. */
const LINK: LeituraLoja = {
  aviso: "",
  resumo: {
    todos: 1,
    vendas: 1,
    faturamento: 109.8,
    canceladas: 0,
    amostras: 0,
    ticket: 109.8,
    pedidos: [{ id: 136993596, numero: 0, numeroLoja: "136993596", data: "2026-12-18", total: 109.8, situacao: "Pago", cancelado: false, amostra: false }],
  },
};

async function entrar(extra: Record<string, unknown>) {
  getJornada.mockResolvedValue({
    ok: true,
    cracha: "cracha-1",
    painel: { ...painelDemonstracao(7), ...extra },
  });
  render(<Tela />);
  fireEvent.change(screen.getByLabelText("Senha do painel"), { target: { value: "senha" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
}
const titulo = (nome: string | RegExp) => screen.findByRole("heading", { name: nome });
const bloco = async (nome: string | RegExp) => within((await titulo(nome)).closest("section")!);
/** Os botões Site, TikTok Shop e Shopee do topo da tela. */
const escolha = async (rotulo: string) => within(await screen.findByRole("group", { name: rotulo }));
const ver = async (rotulo: string, canal: string) =>
  fireEvent.click((await escolha(rotulo)).getByRole("button", { name: canal }));

describe("TikTok Shop e Shopee no painel", () => {
  it("o Dashboard tem os botões Site, TikTok Shop e Shopee, e abre no site", async () => {
    await entrar({ lojas: LOJAS });
    const botoes = (await escolha("Ver o Dashboard de")).getAllByRole("button");
    expect(botoes.map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Site", "true"],
      ["TikTok Shop", "false"],
      ["Shopee", "false"],
    ]);
    expect(screen.getByText("Faturamento bruto")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "TikTok Shop" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Shopee" })).not.toBeInTheDocument();
  });

  it("no Dashboard, cada botão mostra só a sua loja, sem os números do site", async () => {
    await entrar({ lojas: LOJAS });
    await ver("Ver o Dashboard de", "TikTok Shop");
    const tiktok = await bloco("TikTok Shop");
    expect(screen.queryByText("Faturamento bruto")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Shopee" })).not.toBeInTheDocument();
    expect(tiktok.getByText("Vendas na TikTok Shop").parentElement?.parentElement).toHaveTextContent("3");
    expect(tiktok.getByText("todas, com ou sem anúncio")).toBeVisible();
    expect(tiktok.getByText(reais(289.7))).toBeVisible();
    expect(tiktok.getByText("antes das taxas da TikTok Shop")).toBeVisible();
    expect(tiktok.getByText(reais(96.57))).toBeVisible();
    expect(tiktok.getByText("Canceladas na TikTok Shop").parentElement?.parentElement).toHaveTextContent("0");
    expect(tiktok.getByText("2 amostras grátis no período (pedidos de R$ 0,00). Elas não entram nas vendas.")).toBeVisible();

    await ver("Ver o Dashboard de", "Shopee");
    const shopee = await bloco("Shopee");
    expect(screen.queryByRole("heading", { name: "TikTok Shop" })).not.toBeInTheDocument();
    expect(shopee.queryByText(/grátis no período/)).not.toBeInTheDocument();
    expect(shopee.getByText("Vendas na Shopee").parentElement?.parentElement).toHaveTextContent("2");
    expect(shopee.getByText(reais(150.5))).toBeVisible();
    expect(shopee.getByText(reais(75.25))).toBeVisible();
    expect(shopee.getByText("Canceladas na Shopee").parentElement?.parentElement).toHaveTextContent("1");

    await ver("Ver o Dashboard de", "Site");
    expect(await screen.findByText("Faturamento bruto")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Shopee" })).not.toBeInTheDocument();
  });

  it("a tela Vendas separa o site e cada loja, com a situação e o número de cada pedido", async () => {
    await entrar({ lojas: LOJAS });
    fireEvent.click(await screen.findByRole("button", { name: "Vendas" }));
    expect(await titulo(/^Vendas pagas/)).toBeVisible();
    expect(screen.queryByRole("heading", { name: /^Pedidos da/ })).not.toBeInTheDocument();

    await ver("Ver as vendas de", "TikTok Shop");
    expect(screen.queryByRole("heading", { name: /^Vendas pagas/ })).not.toBeInTheDocument();
    const tiktok = (await bloco("Pedidos da TikTok Shop (5)")).getAllByTestId("pedido-loja");
    expect(tiktok.map((p) => within(p).getByText(/^(Em andamento|Atendido|Amostra grátis)$/).textContent)).toEqual([
      "Atendido",
      "Amostra grátis",
      "Em andamento",
      "Atendido",
      "Amostra grátis",
    ]);
    expect(tiktok[0]).toHaveTextContent("12/12 · Pedido TikTok Shop 579000000000000001 · Bling nº 601");
    expect(tiktok[1]).toHaveTextContent(reais(0));

    await ver("Ver as vendas de", "Shopee");
    expect(screen.queryByRole("heading", { name: /^Pedidos da TikTok Shop/ })).not.toBeInTheDocument();
    const shopee = (await bloco("Pedidos da Shopee (3)")).getAllByTestId("pedido-loja");
    expect(shopee.map((p) => within(p).getByText(/^(Em aberto|Cancelado|Atendido)$/).textContent)).toEqual([
      "Em aberto",
      "Cancelado",
      "Atendido",
    ]);
    expect(shopee[0]).toHaveTextContent("12/12 · Pedido Shopee 2412BBB · Bling nº 502");
    expect(within(shopee[1]!).getByText(reais(80))).toHaveClass("line-through");
  });

  it("quando o Bling não responde para uma loja, mostra o motivo nela e os números da outra", async () => {
    await entrar({
      lojas: { ...LOJAS, "TikTok Shop": { resumo: null, aviso: "Não consegui ler os pedidos da TikTok Shop no Bling agora." } },
    });
    await ver("Ver o Dashboard de", "TikTok Shop");
    const tiktok = await bloco("TikTok Shop");
    expect(tiktok.getByRole("status")).toHaveTextContent("Não consegui ler os pedidos da TikTok Shop no Bling agora.");
    expect(tiktok.queryByText("Vendas na TikTok Shop")).not.toBeInTheDocument();
    await ver("Ver o Dashboard de", "Shopee");
    expect((await bloco("Shopee")).getByText(reais(150.5))).toBeVisible();
  });

  it("só aparece o botão da loja que o painel conseguiu ler", async () => {
    await entrar({ lojas: { "TikTok Shop": TIKTOK } });
    const botoes = (await escolha("Ver o Dashboard de")).getAllByRole("button");
    expect(botoes.map((b) => b.textContent)).toEqual(["Site", "TikTok Shop"]);
  });

  it("a YouShop e o link de pagamento têm o próprio botão, com os textos certos", async () => {
    await entrar({ lojas: { ...LOJAS, YouShop: SHOPEE, "Link de pagamento": LINK } });
    const botoes = (await escolha("Ver o Dashboard de")).getAllByRole("button");
    expect(botoes.map((b) => b.textContent)).toEqual(["Site", "TikTok Shop", "Shopee", "YouShop", "Link de pagamento"]);
    await ver("Ver o Dashboard de", "YouShop");
    expect((await bloco("YouShop")).getByText("Vendas na YouShop")).toBeVisible();
    await ver("Ver o Dashboard de", "Link de pagamento");
    const link = await bloco("Link de pagamento");
    expect(link.getByText("Vendas no link de pagamento").parentElement?.parentElement).toHaveTextContent("1");
    expect(link.getByText("antes das taxas do link de pagamento")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Vendas" }));
    await ver("Ver as vendas de", "Link de pagamento");
    const pedido = (await bloco("Pedidos do link de pagamento (1)")).getByTestId("pedido-loja");
    expect(pedido).toHaveTextContent("18/12 · Pedido Appmax 136993596");
    expect(pedido).not.toHaveTextContent("Bling");
    expect(within(pedido).getByText("Pago")).toBeVisible();
  });

  it("sem leitura das lojas, o Dashboard e Vendas ficam só com o site, sem botões", async () => {
    await entrar({});
    expect(await screen.findByText("Faturamento bruto")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Ver o Dashboard de" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "TikTok Shop" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vendas" }));
    expect(await titulo(/^Vendas pagas/)).toBeVisible();
    expect(screen.queryByRole("group", { name: "Ver as vendas de" })).not.toBeInTheDocument();
  });

  it("com filtro de origem ou produto, pede para tirar o filtro", () => {
    render(<LojaNoDashboard loja="TikTok Shop" leitura={TIKTOK} filtrado />);
    expect(screen.getByText("Tire o filtro de origem ou produto para ver a TikTok Shop.")).toBeVisible();
    expect(screen.queryByText("Vendas na TikTok Shop")).not.toBeInTheDocument();
  });

  it("com muitos pedidos, a tela Vendas conta todos e mostra só os mais recentes", () => {
    const pedidos = Array.from({ length: 50 }, (_, i) => ({
      id: i,
      numero: 1000 - i,
      numeroLoja: `T${i}`,
      data: "2026-12-10",
      total: 10,
      situacao: "Atendido",
      cancelado: false,
      amostra: false,
    }));
    render(
      <LojaEmVendas
        loja="TikTok Shop"
        leitura={{
          aviso: "",
          resumo: { todos: 120, vendas: 110, faturamento: 1100, canceladas: 2, amostras: 8, ticket: 10, pedidos },
        }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Pedidos da TikTok Shop (120)" })).toBeVisible();
    expect(screen.getAllByTestId("pedido-loja")).toHaveLength(50);
    expect(screen.getByText("Mostrando os 50 mais recentes. As contas do Dashboard usam todos.")).toBeVisible();
  });

  it("sem pedido no período, diz isso", () => {
    render(
      <LojaEmVendas
        loja="Shopee"
        leitura={{
          aviso: "",
          resumo: { todos: 0, vendas: 0, faturamento: 0, canceladas: 0, amostras: 0, ticket: null, pedidos: [] },
        }}
      />,
    );
    expect(screen.getByText("Nenhum pedido da Shopee no período.")).toBeVisible();
  });

  it("só com amostras, a loja mostra zero vendas e conta a amostra à parte", () => {
    const amostra = { id: 1, numero: 63, numeroLoja: "587738399627904599", data: "2026-12-11", total: 0 };
    render(
      <LojaNoDashboard
        loja="TikTok Shop"
        leitura={{
          aviso: "",
          resumo: {
            todos: 1,
            vendas: 0,
            faturamento: 0,
            canceladas: 0,
            amostras: 1,
            ticket: null,
            pedidos: [{ ...amostra, situacao: "Atendido", cancelado: false, amostra: true }],
          },
        }}
      />,
    );
    expect(screen.getByText("Vendas na TikTok Shop").parentElement?.parentElement).toHaveTextContent("0");
    expect(screen.getByText("Ticket médio na TikTok Shop").parentElement?.parentElement).toHaveTextContent("–");
    expect(screen.getByText("1 amostra grátis no período (pedido de R$ 0,00). Ela não entra nas vendas.")).toBeVisible();
  });
});
