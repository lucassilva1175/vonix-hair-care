import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getJornada = vi.fn();
vi.mock("@/lib/jornada.functions", () => ({ getJornada: (a: unknown) => getJornada(a) }));

import { painelDemonstracao } from "@/lib/painel-demo";
import { Route } from "@/routes/jornada";

const Tela = Route.options.component as () => React.JSX.Element;
afterEach(() => {
  cleanup();
  localStorage.clear();
  getJornada.mockReset();
});

describe("painel continua aberto ao atualizar a tela", () => {
  it("pede a senha uma vez, reabre sozinho na mesma seção e esquece ao sair", async () => {
    getJornada.mockResolvedValue({ ok: true, cracha: "cracha-1", painel: painelDemonstracao(7) });
    render(<Tela />);
    fireEvent.change(screen.getByLabelText("Senha do painel"), {
      target: { value: "senha-de-teste" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Vendas" }));
    await waitFor(() => expect(localStorage.getItem("vonix-painel-vista")).toBe("vendas:7"));
    expect(JSON.stringify({ ...localStorage })).not.toContain("senha-de-teste");

    cleanup();
    render(<Tela />);
    expect(
      (await screen.findByRole("button", { name: "Vendas" })).getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.queryByLabelText("Senha do painel")).toBeNull();
    expect(getJornada).toHaveBeenLastCalledWith({
      data: { password: "", cracha: "cracha-1", days: 7 },
    });

    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(screen.getByLabelText("Senha do painel")).toBeTruthy();
    expect(localStorage.getItem("vonix-painel-entrada")).toBeNull();
  });

  it("entrada vencida volta a pedir a senha", async () => {
    localStorage.setItem("vonix-painel-entrada", "velho");
    getJornada.mockResolvedValue({
      ok: false,
      entrar: true,
      reason: "Sua entrada venceu. Digite a senha de novo.",
    });
    render(<Tela />);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Sua entrada venceu. Digite a senha de novo.",
    );
    expect(localStorage.getItem("vonix-painel-entrada")).toBeNull();
  });
});

describe("gasto mais antigo que o registro de vendas", () => {
  it("avisa que o lucro parece pior quando o período começa antes do primeiro registro", async () => {
    localStorage.setItem("vonix-painel-entrada", "cracha-1");
    const ontem = new Date(Date.now() - 20 * 3_600_000).toISOString();
    getJornada.mockResolvedValue({
      ok: true,
      cracha: "cracha-1",
      painel: {
        ...painelDemonstracao(7),
        gastoMeta: { total: 100, porAnuncio: {} },
        registroDesde: ontem,
      },
    });
    render(<Tela />);
    expect(await screen.findByText("Atenção ao lucro:")).toBeTruthy();
    expect(document.body.textContent).toContain("inclui 6 dia(s) de antes");
  });
});
