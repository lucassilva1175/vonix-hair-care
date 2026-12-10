import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AffiliateStarterWeek } from "@/components/affiliate-starter-week";
import {
  mergeStarterProjects,
  parseStarterProject,
  STARTER_PROJECT_STORAGE_KEY,
} from "@/lib/affiliate-starter-project";
const allowed = ["serum-argan", "reparador-de-pontas"];
const key = STARTER_PROJECT_STORAGE_KEY;
function mount() {
  return render(<AffiliateStarterWeek recruitmentOpen={false} onSafePreview={vi.fn()} />);
}
function choose(slug: string) {
  fireEvent.change(screen.getByRole("combobox"), { target: { value: slug } });
}
function mark(index: number) {
  fireEvent.click(screen.getAllByRole("checkbox")[index]!);
}
beforeEach(() => localStorage.removeItem(key));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(key);
});
describe("R241 continuity of first-week preparation", () => {
  it("does not save without permission; saves opt-in, explicitly resumes and forgets without losing current work", async () => {
    const first = mount();
    choose("serum-argan");
    mark(0);
    expect(localStorage.getItem(key)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ativar salvamento local" }));
    mark(2);
    expect(
      parseStarterProject(localStorage.getItem(key)!, allowed)?.completed["serum-argan"],
    ).toEqual([0, 2]);
    first.unmount();
    mount();
    expect(screen.getByText("0 de 7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retomar plano local" }));
    expect(screen.getByRole("combobox")).toHaveValue("serum-argan");
    expect(screen.getByText("2 de 7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apagar cópia local" }));
    expect(localStorage.getItem(key)).toBeNull();
    expect(screen.getByText("2 de 7")).toBeInTheDocument();
    mark(4);
    expect(localStorage.getItem(key)).toBeNull();
  });
  it("does not silently overwrite changed storage in another tab", () => {
    mount();
    choose("serum-argan");
    mark(0);
    fireEvent.click(screen.getByRole("button", { name: "Ativar salvamento local" }));
    const other = JSON.stringify({
      version: 1,
      slug: "reparador-de-pontas",
      completed: { "reparador-de-pontas": [4] },
    });
    localStorage.setItem(key, other);
    mark(1);
    expect(localStorage.getItem(key)).toBe(other);
    expect(screen.getByText(/A cópia local mudou em outra aba/)).toBeInTheDocument();
    expect(screen.getByText("2 de 7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retomar plano local" }));
    expect(screen.getByRole("combobox")).toHaveValue("reparador-de-pontas");
    expect(screen.getByText("1 de 7")).toBeInTheDocument();
  });
  it("keeps malformed or unavailable storage from changing the project", () => {
    localStorage.setItem(key, '{"version":1,"slug":"unknown","completed":{}}');
    const first = mount();
    expect(screen.getByText(/A cópia local não é compatível/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retomar plano local" })).toBeNull();
    mark(0);
    expect(screen.getByText("1 de 7")).toBeInTheDocument();
    first.unmount();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    mount();
    expect(screen.getByText(/Armazenamento indisponível/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Guardar progresso" })).toBeInTheDocument();
  });
  it("combines validated pasted projects without discarding tasks across products and navigates the overview", async () => {
    mount();
    choose("serum-argan");
    mark(0);
    choose("reparador-de-pontas");
    mark(2);
    fireEvent.click(screen.getByRole("button", { name: "Ver cópia do arquivo" }));
    const incoming = { version: 1, slug: "serum-argan", completed: { "serum-argan": [0, 6] } };
    fireEvent.change(screen.getByLabelText("Colar progresso de outro dispositivo"), {
      target: { value: JSON.stringify(incoming) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Conferir progresso colado" }));
    expect(screen.getByRole("combobox")).toHaveValue("reparador-de-pontas");
    fireEvent.click(screen.getByRole("button", { name: "Combinar marcações" }));
    expect(screen.getByRole("combobox")).toHaveValue("serum-argan");
    expect(screen.getByText("2 de 7")).toBeInTheDocument();
    const summary = screen.getByText("Meus produtos em preparação (2)");
    fireEvent.click(summary);
    const list = summary.closest("details")!;
    fireEvent.click(within(list).getByRole("button", { name: /Reparador de Pontas/ }));
    expect(screen.getByRole("combobox")).toHaveValue("reparador-de-pontas");
    const href = screen.getByRole("link", { name: "Guardar progresso" }).getAttribute("href")!;
    expect(
      parseStarterProject(decodeURIComponent(href.split(",")[1]!), allowed)?.completed,
    ).toEqual({ "serum-argan": [0, 6], "reparador-de-pontas": [2] });
    expect(localStorage.getItem(key)).toBeNull();
  });
  it("rejects foreign fields and cancels an earlier asynchronous file read when text is pasted", async () => {
    mount();
    let resolve!: (v: string) => void;
    const file = new File(["{}"], "pending.json");
    Object.defineProperty(file, "text", {
      value: () =>
        new Promise<string>((r) => {
          resolve = r;
        }),
    });
    fireEvent.change(screen.getByLabelText("Restaurar progresso"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Ver cópia do arquivo" }));
    fireEvent.change(screen.getByLabelText("Colar progresso de outro dispositivo"), {
      target: { value: '{"version":1,"slug":"serum-argan","completed":{},"name":"invalid"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: "Conferir progresso colado" }));
    resolve(JSON.stringify({ version: 1, slug: "serum-argan", completed: { "serum-argan": [6] } }));
    await waitFor(() =>
      expect(
        screen.getByText("Texto incompatível. Seu progresso foi preservado."),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Combinar marcações" })).toBeNull();
    expect(
      mergeStarterProjects(
        { version: 1, slug: "serum-argan", completed: {} },
        { version: 1, slug: "unknown", completed: {} },
        allowed,
      ),
    ).toBeNull();
  });
});
