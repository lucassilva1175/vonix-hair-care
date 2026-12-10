import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AffiliateMobileApplyBar } from "@/components/affiliate-mobile-apply-bar";

let observers: Array<{ callback: IntersectionObserverCallback; nodes: Element[] }> = [];
function trigger(target: Element, visible: boolean) {
  act(() => {
    observers.forEach((o) => {
      if (o.nodes.includes(target))
        o.callback(
          [{ target, isIntersecting: visible } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
    });
  });
}
function targets() {
  const hero = document.createElement("section");
  hero.setAttribute("data-testid", "vonix-affiliate-hero");
  const form = document.createElement("section");
  form.id = "inscricao";
  document.body.append(hero, form);
  return { hero, form };
}
beforeEach(() => {
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      private record: { callback: IntersectionObserverCallback; nodes: Element[] };
      constructor(callback: IntersectionObserverCallback) {
        this.record = { callback, nodes: [] };
        observers.push(this.record);
      }
      observe = (node: Element) => this.record.nodes.push(node);
      disconnect = () => {
        this.record.nodes.length = 0;
      };
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.getElementById("inscricao")?.remove();
  document.getElementById("primeira-semana")?.remove();
  document.getElementById("planejamento-criativo")?.remove();
  document.querySelector('[data-testid="vonix-affiliate-hero"]')?.remove();
});

describe("C76: CTA mobile do programa sem envio nem sobreposição", () => {
  it("C126 abre a prévia apenas se não estiver OPEN, sem trocar disponibilidade", () => {
    const { hero, form } = targets();
    const onSafePreview = vi.fn();
    const { rerender } = render(
      <AffiliateMobileApplyBar recruitmentStatus="closed" onSafePreview={onSafePreview} />,
    );
    trigger(hero, false);
    trigger(form, false);
    fireEvent.click(screen.getByRole("link", { name: /conhecer o formulário/i }));
    expect(onSafePreview).toHaveBeenCalledTimes(1);

    rerender(<AffiliateMobileApplyBar recruitmentStatus="open" onSafePreview={onSafePreview} />);
    fireEvent.click(screen.getByRole("link", { name: /fazer minha inscrição/i }));
    expect(onSafePreview).toHaveBeenCalledTimes(1);
  });

  it("aguarda a primeira medição e só aparece fora da hero e do formulário", () => {
    const { hero, form } = targets();
    const { rerender } = render(<AffiliateMobileApplyBar recruitmentStatus="loading" />);
    expect(screen.queryByRole("navigation", { name: /atalho mobile/i })).not.toBeInTheDocument();
    trigger(hero, false);
    trigger(form, false);
    expect(screen.getByRole("link", { name: /ver prévia segura/i })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    expect(screen.getByText("Consultando disponibilidade")).toBeInTheDocument();
    rerender(<AffiliateMobileApplyBar recruitmentStatus="open" />);
    expect(screen.getByRole("link", { name: /fazer minha inscrição/i })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    expect(screen.getByTestId("affiliate-c76-mobile-apply")).toHaveAttribute("data-status", "open");
    trigger(form, true);
    expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
    trigger(form, false);
    trigger(hero, true);
    expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
    trigger(hero, false);
    expect(screen.getByTestId("affiliate-c76-mobile-apply")).toBeInTheDocument();
  });
  it("reflete honestamente open, closed, limited e unavailable e não envia dados", () => {
    const { hero, form } = targets();
    const { rerender, container } = render(<AffiliateMobileApplyBar recruitmentStatus="open" />);
    trigger(hero, false);
    trigger(form, false);
    rerender(<AffiliateMobileApplyBar recruitmentStatus="closed" />);
    expect(screen.getByRole("link", { name: /conhecer o formulário/i })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    rerender(<AffiliateMobileApplyBar recruitmentStatus="limited" />);
    expect(screen.getByRole("link", { name: /ver prévia segura/i })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    rerender(<AffiliateMobileApplyBar recruitmentStatus="unavailable" />);
    expect(screen.getByText("Disponibilidade não confirmada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ver prévia segura/i })).toHaveAttribute(
      "href",
      "#inscricao",
    );
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector('a[href^="http"]')).toBeNull();
    expect(container.querySelector("input")).toBeNull();
  });
  it("com IntersectionObserver ausente não cria barra sobre campos", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    targets();
    render(<AffiliateMobileApplyBar recruitmentStatus="open" />);
    expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
  });
  it("usa safe-area, tamanho mínimo 48px e movimento reduzido no link", () => {
    const { hero, form } = targets();
    const { container } = render(<AffiliateMobileApplyBar recruitmentStatus="open" />);
    trigger(hero, false);
    trigger(form, false);
    const nav = container.querySelector("[data-testid=affiliate-c76-mobile-apply]");
    const anchor = screen.getByRole("link", { name: /fazer minha inscrição/i });
    expect(nav).toHaveClass("md:hidden");
    expect(nav?.className).toContain("safe-area-inset-bottom");
    expect(anchor).toHaveClass("min-h-12");
    expect(anchor).toHaveClass("motion-reduce:transition-none");
  });
});

it("hides the floating shortcut while a visitor edits a catalog or simulator input", () => {
  const { hero, form } = targets();
  render(
    <>
      <input aria-label="Busca de catálogo" />
      <button type="button">Fechar edição</button>
      <AffiliateMobileApplyBar recruitmentStatus="open" />
    </>,
  );
  trigger(hero, false);
  trigger(form, false);
  expect(screen.getByTestId("affiliate-c76-mobile-apply")).toBeInTheDocument();
  const input = screen.getByLabelText("Busca de catálogo");
  act(() => input.focus());
  expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
  act(() => screen.getByRole("button", { name: "Fechar edição" }).focus());
  expect(screen.getByTestId("affiliate-c76-mobile-apply")).toBeInTheDocument();
});

it("keeps the fixed shortcut hidden throughout preparation, including the blur-to-button transition", () => {
  const { hero, form } = targets();
  render(
    <>
      <section id="primeira-semana">
        <textarea aria-label="Progresso" />
        <button type="button">Conferir progresso</button>
      </section>
      <button type="button">Fora do plano</button>
      <AffiliateMobileApplyBar recruitmentStatus="closed" />
    </>,
  );
  const preparation = document.getElementById("primeira-semana")!;
  trigger(hero, false);
  trigger(form, false);
  expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
  trigger(preparation, true);
  act(() => screen.getByLabelText("Progresso").focus());
  act(() => screen.getByRole("button", { name: "Conferir progresso" }).focus());
  expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
  act(() => screen.getByRole("button", { name: "Fora do plano" }).focus());
  expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
  trigger(preparation, false);
  expect(screen.getByTestId("affiliate-c76-mobile-apply")).toBeInTheDocument();
});

it("keeps the fixed CTA out of the editorial planner during focus changes", () => {
  const { hero, form } = targets();
  render(
    <>
      <section id="planejamento-criativo">
        <textarea aria-label="Plano" />
        <button type="button">Conferir</button>
      </section>
      <AffiliateMobileApplyBar recruitmentStatus="closed" />
    </>,
  );
  const planner = document.getElementById("planejamento-criativo")!;
  trigger(hero, false);
  trigger(form, false);
  trigger(planner, true);
  act(() => screen.getByLabelText("Plano").focus());
  act(() => screen.getByRole("button", { name: "Conferir" }).focus());
  expect(screen.queryByTestId("affiliate-c76-mobile-apply")).not.toBeInTheDocument();
  trigger(planner, false);
  expect(screen.getByTestId("affiliate-c76-mobile-apply")).toBeInTheDocument();
});
