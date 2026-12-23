import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Integracoes } from "@/components/painel/sistema";
import { painelDemonstracao } from "@/lib/painel-demo";
import type { Ligacoes } from "@/lib/painel-integracoes.server";

afterEach(cleanup);

/** O cartão de uma integração na tela, achado pelo nome em negrito. */
const cartao = (nome: string) =>
  within(screen.getByText(nome, { selector: "strong" }).closest("li") as HTMLElement);

const base = { painel: painelDemonstracao(7), meta: null, aviso: "", lido: "11:00", demo: false };

describe("Integrações: marketplaces que chegam pelo Bling", () => {
  it("Shopee e TikTok Shop aparecem conectadas, com os pedidos do Bling", () => {
    const ligacoes: Ligacoes = {
      melhorEnvio: { estado: "ok", texto: "Saldo para etiquetas: R$ 120,00." },
      bling: { estado: "ok", texto: "21 pedido(s) em 7 dias: TikTok Shop 19, Sem loja 1, Shopee 1." },
      lojas: {
        "TikTok Shop": { estado: "ok", texto: "Pedidos pelo Bling: 19 em 7 dias." },
        Shopee: { estado: "ok", texto: "Pedidos pelo Bling: 1 em 7 dias." },
        YouShop: { estado: "ok", texto: "Ligada no Bling. Nenhum pedido nos últimos 7 dias." },
        "Mercado Livre": {
          estado: "nao",
          texto: "Não está ligada no Bling. Ligue a loja no Bling e os pedidos aparecem aqui.",
        },
      },
      capi: { estado: "parte", texto: "Chave de envio cadastrada." },
      email: { estado: "parte", texto: "Chave e remetente cadastrados." },
    };
    render(<Integracoes {...base} ligacoes={ligacoes} />);
    expect(cartao("Shopee").getByText("Conectado")).toBeTruthy();
    expect(cartao("Shopee").getByText("Pedidos pelo Bling: 1 em 7 dias.")).toBeTruthy();
    expect(cartao("TikTok Shop").getByText("Conectado")).toBeTruthy();
    expect(cartao("TikTok Shop").getByText("Pedidos pelo Bling: 19 em 7 dias.")).toBeTruthy();
    expect(cartao("YouShop").getByText("Conectado")).toBeTruthy();
    expect(cartao("Mercado Livre").getByText("Não conectado")).toBeTruthy();
    expect(screen.queryByText("Precisa de autorização oficial.")).toBeNull();
  });

  it("sem a leitura das ligações, os cartões dizem que os pedidos chegam pelo Bling", () => {
    render(<Integracoes {...base} />);
    for (const nome of ["TikTok Shop", "Shopee", "YouShop", "Mercado Livre"]) {
      expect(cartao(nome).getByText("Não conectado")).toBeTruthy();
      expect(cartao(nome).getByText("Os pedidos chegam pelo Bling.")).toBeTruthy();
    }
  });
});
