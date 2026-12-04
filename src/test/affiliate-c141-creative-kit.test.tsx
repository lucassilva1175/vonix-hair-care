import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AffiliateCreativeKitAction } from "@/components/affiliate-creative-kit-action";
import { buildCreativeBrief, creativeBriefDownload } from "@/lib/affiliate-creative-brief";
import { AffiliateApplicationBridge } from "@/components/affiliate-application-bridge";

const input = {
  name: "Unboxing",
  opening: "O que observar na embalagem?",
  takes: [
    "Mostre a embalagem verdadeira.",
    "Leia as informações do rótulo.",
    "Só relate o que realmente usou.",
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("C141 — kit de ideias para criadoras sem simular parceria", () => {
  it("gera roteiro original sem afirmações de uso, benefício ou renda e sem dados pessoais", () => {
    const text = buildCreativeBrief(input);
    expect(text).toContain("Unboxing");
    expect(text).toContain(input.opening);
    input.takes.forEach((take) => expect(text).toContain(take));
    expect(text).toContain("Roteiro educativo");
    expect(text).toContain("somente com experiências reais");
    expect(text).not.toMatch(/ganhe 15%|ganhe 21%|parceria garantida|resultado garantido/i);
  });

  it("copia apenas após clique e confirma somente quando o clipboard realmente resolve", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<AffiliateCreativeKitAction {...input} />);
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /copiar ideia de roteiro/i }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/roteiro copiado/i));
    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText.mock.calls[0]?.[0]).toBe(buildCreativeBrief(input));
  });

  it("em bloqueio do clipboard dá instrução honesta, sem afirmar cópia nem enviar rede", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("permission denied"));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<AffiliateCreativeKitAction {...input} />);
    fireEvent.click(screen.getByRole("button", { name: /copiar ideia de roteiro/i }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(/não foi possível copiar/i),
    );
    expect(screen.queryByText(/roteiro copiado/i)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("abre um caminho opcional dos requisitos para os quatro roteiros sem coletar dados", () => {
    render(<AffiliateApplicationBridge status="closed" onSafePreview={vi.fn()} />);
    const link = screen.getByRole("link", { name: /explorar 4 ideias de roteiro/i });
    expect(link).toHaveAttribute("href", "#formatos");
    expect(link).toHaveClass("min-h-11");
    expect(document.querySelector("form")).toBeNull();
    expect(screen.getByTestId("affiliate-c125-bridge-cta")).toHaveAttribute("href", "#inscricao");
  });

  it("sem clipboard oferece roteiro selecionável e conserva acessibilidade no mobile", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    render(<AffiliateCreativeKitAction {...input} />);
    fireEvent.click(screen.getByRole("button", { name: /copiar ideia de roteiro/i }));
    expect(screen.getByRole("status")).toHaveTextContent(/não foi possível copiar/i);
    const fallback = screen.getByRole("textbox", { name: /roteiro para seleção manual/i });
    expect(fallback).toHaveValue(buildCreativeBrief(input));
    expect(fallback).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: /copiar ideia de roteiro/i })).toHaveClass(
      "min-h-11",
    );
  });
});

it("exports the exact local script and production checklist without clipboard or network", () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  render(<AffiliateCreativeKitAction {...input} />);
  const link = screen.getByRole("link", { name: "Baixar ideia de roteiro (.txt)" });
  expect(link).toHaveAttribute("download", "vonix-roteiro-unboxing.txt");
  const text = decodeURIComponent(link.getAttribute("href")!.split(",")[1]!);
  expect(text).toBe(buildCreativeBrief(input));
  expect(text).toContain("CHECKLIST DE PRODUÇÃO");
  expect(text).toContain("Confirmar autorização de imagens de terceiros");
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(creativeBriefDownload("teste", "../Rotina & ação").download).toBe(
    "vonix-roteiro-rotina-acao.txt",
  );
});
it("does not show old clipboard confirmation when the creative brief changes during a copy", async () => {
  let finish!: () => void;
  const writeText = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const { rerender } = render(<AffiliateCreativeKitAction {...input} />);
  fireEvent.click(screen.getByRole("button", { name: /copiar ideia de roteiro/i }));
  const next = { ...input, name: "Rotina", opening: "Outra abertura" };
  rerender(<AffiliateCreativeKitAction {...next} />);
  await act(async () => finish());
  expect(screen.queryByText(/roteiro copiado/i)).toBeNull();
  expect(screen.getByRole("link", { name: "Baixar ideia de roteiro (.txt)" })).toHaveAttribute(
    "download",
    "vonix-roteiro-rotina.txt",
  );
  fireEvent.click(screen.getByRole("button", { name: /copiar ideia de roteiro/i }));
  await screen.findByText(/roteiro copiado/i);
  expect(writeText.mock.lastCall?.[0]).toBe(buildCreativeBrief(next));
});
