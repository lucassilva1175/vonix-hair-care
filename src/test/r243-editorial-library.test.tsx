import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { AffiliateEditorialPlanner } from "@/components/affiliate-editorial-planner";
import {
  EDITORIAL_LIBRARY_KEY,
  parseEditorialLibrary,
  serializeEditorialLibrary,
  mergeEditorialProjects,
} from "@/lib/affiliate-editorial-library";
import type { EditorialProject } from "@/lib/affiliate-editorial-project";
const key = EDITORIAL_LIBRARY_KEY;
const project: EditorialProject = {
  version: 1,
  profile: "rotina",
  cadence: 3,
  format: "misto",
  done: ["Segunda"],
  references: ["serum-argan"],
};
function Fixture() {
  const [refs, setRefs] = useState<string[]>(["serum-argan"]);
  return <AffiliateEditorialPlanner referenceSlugs={refs} onRestoreReferences={setRefs} />;
}
function mount() {
  return render(<Fixture />);
}
function library() {
  return within(screen.getByRole("region", { name: "Biblioteca editorial local" }));
}
function mark(i: number) {
  fireEvent.click(screen.getAllByRole("checkbox")[i]!);
}
function save() {
  fireEvent.click(library().getByRole("button", { name: "Guardar novo plano local" }));
}
function confirm() {
  fireEvent.click(library().getByRole("button", { name: "Confirmar ação" }));
}
beforeEach(() => localStorage.removeItem(key));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(key);
});
describe("R243 editorial library", () => {
  it("persists independent snapshots only on explicit action and restores after reload", () => {
    const first = mount();
    mark(0);
    expect(localStorage.getItem(key)).toBeNull();
    save();
    fireEvent.change(screen.getByLabelText("Meu estilo"), { target: { value: "ugc" } });
    mark(1);
    save();
    expect(
      parseEditorialLibrary(localStorage.getItem(key)!)?.projects.map((p) => [p.profile, p.done]),
    ).toEqual([
      ["rotina", ["Segunda"]],
      ["ugc", ["Quarta"]],
    ]);
    first.unmount();
    mount();
    expect(screen.getByText("0 de 3 ideias preparadas")).toBeInTheDocument();
    fireEvent.click(library().getByRole("button", { name: "Retomar plano 2" }));
    expect(screen.getByLabelText("Meu estilo")).toHaveValue("rotina");
    confirm();
    expect(screen.getByLabelText("Meu estilo")).toHaveValue("ugc");
    expect(screen.getByText("1 de 3 ideias preparadas")).toBeInTheDocument();
    mark(2);
    fireEvent.click(library().getByRole("button", { name: "Atualizar plano 2" }));
    confirm();
    expect(parseEditorialLibrary(localStorage.getItem(key)!)?.projects[1]?.done).toEqual([
      "Quarta",
      "Sexta",
    ]);
    fireEvent.click(library().getByRole("button", { name: "Excluir plano 2" }));
    confirm();
    expect(parseEditorialLibrary(localStorage.getItem(key)!)?.projects).toHaveLength(1);
    expect(screen.getByText("2 de 3 ideias preparadas")).toBeInTheDocument();
  });
  it("caps the library and refuses stale writes", () => {
    localStorage.setItem(key, serializeEditorialLibrary(Array.from({ length: 5 }, () => project))!);
    mount();
    expect(library().getByRole("button", { name: "Guardar novo plano local" })).toBeDisabled();
    fireEvent.click(library().getByRole("button", { name: "Excluir plano 1" }));
    const external = serializeEditorialLibrary([project])!;
    localStorage.setItem(key, external);
    confirm();
    expect(localStorage.getItem(key)).toBe(external);
    expect(library().getByText(/A biblioteca mudou em outra aba/)).toBeInTheDocument();
  });
  it("rejects invalid payloads and provides a safe manual fallback", () => {
    expect(
      parseEditorialLibrary(
        JSON.stringify({ version: 1, projects: [{ ...project, email: "bad" }] }),
      ),
    ).toBeNull();
    expect(
      parseEditorialLibrary(JSON.stringify({ version: 1, projects: Array(6).fill(project) })),
    ).toBeNull();
    localStorage.setItem(key, "broken");
    mount();
    expect(library().getByText(/Biblioteca incompatível/)).toBeInTheDocument();
    fireEvent.click(library().getByRole("button", { name: "Apagar biblioteca incompatível" }));
    expect(localStorage.getItem(key)).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("denied");
    });
    save();
    expect(library().getByText(/Armazenamento indisponível/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar arquivo do projeto" })).toBeInTheDocument();
  });
  it("combines compatible pasted projects with existing references and progress", () => {
    mount();
    mark(0);
    fireEvent.click(screen.getByRole("button", { name: "Transferir por texto" }));
    const incoming = { ...project, done: ["Sexta"], references: ["reparador-de-pontas"] };
    fireEvent.change(screen.getByLabelText("Colar projeto editorial"), {
      target: { value: JSON.stringify(incoming) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Conferir projeto colado" }));
    fireEvent.click(screen.getByRole("button", { name: "Combinar planejamentos" }));
    expect(screen.getByText("2 de 3 ideias preparadas")).toBeInTheDocument();
    expect(
      within(screen.getByRole("complementary", { name: "Referências do seu planejamento" }))
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
        .filter((href) => href?.includes("/produto/")),
    ).toEqual(["/produto/serum-argan", "/produto/reparador-de-pontas"]);
    expect(localStorage.getItem(key)).toBeNull();
  });
  it("never merges different weeks or formats or drops references to fit the limit", () => {
    expect(mergeEditorialProjects(project, { ...project, format: "foto" })).toBeNull();
    expect(
      mergeEditorialProjects(
        { ...project, version: 2, weekStart: "2026-12-07" },
        { ...project, version: 2, weekStart: "2026-12-14" },
      ),
    ).toBeNull();
    expect(mergeEditorialProjects(project, { ...project, done: ["Sexta"] })?.done).toEqual([
      "Segunda",
      "Sexta",
    ]);
  });
});
