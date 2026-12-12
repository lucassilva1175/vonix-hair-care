import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getJornada = vi.fn();
vi.mock("@/lib/jornada.functions", () => ({ getJornada: (a: unknown) => getJornada(a) }));

import { ResumoShopee } from "@/components/painel/shopee";
import { painelDemonstracao } from "@/lib/painel-demo";
import { brl } from "@/lib/store";
import type { LeituraShopee } from "@/lib/vendas-shopee.server";
import { Route } from "@/routes/jornada";

const Tela = Route.options.component as () => React.JSX.Element;
afterEach(() => {
  cleanup();
  localStorage.clear();
  getJornada.mockReset();
});

/** O valor em reais como a tela mostra (a busca por texto troca o espaço especial do "R$" por um espaço comum). */
const reais = (v: number) => brl(v).replace(/\s/g, " ");

const SHOPEE: LeituraShopee = {
  aviso: "",
  shopee: {
    vendas: 2,
    faturamento: 150.5,
    canceladas: 1,
    ticket: 75.25,
    pedidos: [
      { id: 2, numero: 502, numeroLoja: "2412BBB", data: "2026-12-12", total: 50.5, situacao: "Em aberto", cancelado: false },
      { id: 3, numero: 503, numeroLoja: "2412CCC", data: "2026-12-11", total: 80, situacao: "Cancelado", cancelado: true },
      { id: 1, numero: 501, numeroLoja: "2412AAA", data: "2026-12-10", total: 100, situacao: "Atendido", cancelado: false },
    ],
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
const bloco = async (titulo: string | RegExp) =>
  within((await screen.findByRole("heading", { name: titulo })).closest("section")!);

describe("Shopee no painel", () => {
  it("o Dashboard mostra a Shopee à parte: vendas, faturamento, ticket e canceladas", async () => {
    await entrar({ shopee: SHOPEE });
    const shopee = await bloco("Shopee");
    expect(shopee.getByText("Vendas na Shopee").parentElement?.parentElement).toHaveTextContent("2");
    expect(shopee.getByText(reais(150.5))).toBeVisible();
    expect(shopee.getByText("antes das taxas da Shopee")).toBeVisible();
    expect(shopee.getByText(reais(75.25))).toBeVisible();
    expect(shopee.getByText("Canceladas na Shopee").parentElement?.parentElement).toHaveTextContent("1");
  });

  it("a tela Vendas lista os pedidos da Shopee com a situação e o número de cada um", async () => {
    await entrar({ shopee: SHOPEE });
    fireEvent.click(await screen.findByRole("button", { name: "Vendas" }));
    const lista = await bloco("Pedidos da Shopee (3)");
    const pedidos = lista.getAllByTestId("pedido-shopee");
    expect(pedidos.map((p) => within(p).getByText(/^(Em aberto|Cancelado|Atendido)$/).textContent)).toEqual([
      "Em aberto",
      "Cancelado",
      "Atendido",
    ]);
    expect(pedidos[0]).toHaveTextContent("12/12 · Pedido Shopee 2412BBB · Bling nº 502");
    expect(within(pedidos[1]!).getByText(reais(80))).toHaveClass("line-through");
  });

  it("quando o Bling não responde, mostra o motivo no lugar dos números", async () => {
    await entrar({ shopee: { shopee: null, aviso: "Não consegui ler os pedidos da Shopee no Bling agora." } });
    const shopee = await bloco("Shopee");
    expect(shopee.getByRole("status")).toHaveTextContent("Não consegui ler os pedidos da Shopee no Bling agora.");
    expect(shopee.queryByText("Vendas na Shopee")).not.toBeInTheDocument();
  });

  it("sem leitura da Shopee, o Dashboard não mostra o bloco", async () => {
    await entrar({});
    expect(await screen.findByText("Faturamento bruto")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Shopee" })).not.toBeInTheDocument();
  });

  it("com filtro de origem ou produto, pede para tirar o filtro", () => {
    render(<ResumoShopee leitura={SHOPEE} filtrado />);
    expect(screen.getByText("Tire o filtro de origem ou produto para ver a Shopee.")).toBeVisible();
    expect(screen.queryByText("Vendas na Shopee")).not.toBeInTheDocument();
  });
});
