import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getJornada = vi.fn();
vi.mock("@/lib/jornada.functions", () => ({ getJornada: (a: unknown) => getJornada(a) }));

import { painelDemonstracao } from "@/lib/painel-demo";
import type { GastoTiktok } from "@/lib/tiktok-ads.server";
import { Route } from "@/routes/jornada";

const Tela = Route.options.component as () => React.JSX.Element;
afterEach(() => {
  cleanup();
  localStorage.clear();
  getJornada.mockReset();
});

const TIKTOK: GastoTiktok = {
  conta: "",
  moeda: "",
  total: 127.43,
  anuncios: [
    {
      id: "a1",
      nome: "C1 Live",
      campanha: "[LIVE] grupo",
      situacao: "ACTIVE",
      gasto: 43.01,
      impressoes: 1000,
      cliques: 10,
    },
  ],
  loja: {
    gasto: 84.42,
    pedidos: 6,
    faturamento: 616.62,
    campanhas: [
      {
        id: "g1",
        nome: "VONIX catálogo",
        tipo: "Produto",
        situacao: "ACTIVE",
        gasto: 84.42,
        pedidos: 6,
        faturamento: 616.62,
      },
    ],
  },
};

async function abrirCampanhas(extra: Record<string, unknown>) {
  getJornada.mockResolvedValue({
    ok: true,
    cracha: "cracha-1",
    painel: { ...painelDemonstracao(7), ...extra },
  });
  render(<Tela />);
  fireEvent.change(screen.getByLabelText("Senha do painel"), { target: { value: "senha" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  fireEvent.click(await screen.findByRole("button", { name: "Campanhas" }));
}

const titulos = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("Campanhas separadas em Site e TikTok Shop", () => {
  it("abre no Site sem nada do TikTok, e a TikTok Shop fica só com o TikTok", async () => {
    await abrirCampanhas({ gastoTiktok: TIKTOK });
    const escolha = screen.getByRole("group", { name: "Ver as campanhas de" });
    const site = within(escolha).getByRole("button", { name: "Site" });
    const loja = within(escolha).getByRole("button", { name: "TikTok Shop" });
    expect(site.getAttribute("aria-pressed")).toBe("true");
    expect(titulos()).toContain("Por campanha");
    expect(titulos()).not.toContain("TikTok Shop");
    expect(screen.queryByTestId("campanha-tiktok-shop")).toBeNull();

    fireEvent.click(loja);
    expect(loja.getAttribute("aria-pressed")).toBe("true");
    expect(titulos()).toEqual(["TikTok Shop", "Campanhas GMV Max", "Outros anúncios no TikTok"]);
    expect(screen.getAllByTestId("campanha-tiktok-shop")).toHaveLength(1);
    expect(screen.getAllByTestId("anuncio-tiktok")).toHaveLength(1);
    expect(screen.getByText("R$ 127,43")).toBeTruthy();

    fireEvent.click(site);
    expect(titulos()).toContain("Por campanha");
    expect(screen.queryByTestId("anuncio-tiktok")).toBeNull();
  });

  it("aviso do TikTok sem leitura ainda mostra a TikTok Shop, com o aviso", async () => {
    await abrirCampanhas({ tiktokAviso: "O TikTok recusou a leitura (código 40105)." });
    fireEvent.click(screen.getByRole("button", { name: "TikTok Shop" }));
    expect(screen.getAllByRole("status").some((s) => s.textContent?.includes("40105"))).toBe(true);
    expect(titulos()).toEqual(["TikTok Shop"]);
  });

  it("sem TikTok ligado não mostra a escolha e fica só o Site", async () => {
    await abrirCampanhas({});
    expect(screen.queryByRole("group", { name: "Ver as campanhas de" })).toBeNull();
    expect(screen.queryByRole("button", { name: "TikTok Shop" })).toBeNull();
    expect(titulos()).toContain("Por campanha");
  });
});
