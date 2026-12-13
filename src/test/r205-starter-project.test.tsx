import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AffiliateStarterWeek } from "@/components/affiliate-starter-week";
import { parseStarterProject, serializeStarterProject } from "@/lib/affiliate-starter-project";
import { isProOnly, vitrine } from "@/lib/store";
afterEach(cleanup);
const allowed = ["serum-argan", "reparador-de-pontas"];
describe("portable starter project", () => {
  it("round trips only allowlisted products and valid indices", () => {
    expect(parseStarterProject(serializeStarterProject("serum-argan", {"serum-argan":[5,0]}, allowed), allowed)).toEqual({version:1,slug:"serum-argan",completed:{"serum-argan":[0,5]}});
    for (const value of [
      {version:1,slug:"unknown",completed:{}},
      {version:1,slug:"serum-argan",completed:{"serum-argan":[7]}},
      {version:1,slug:"serum-argan",completed:{"serum-argan":[1,1]}},
      {version:1,slug:"serum-argan",completed:{unknown:[1]}},
      {version:1,slug:"serum-argan",completed:{},email:"fake@example.invalid"},
      {version:1,slug:"serum-argan",completed:JSON.parse('{"__proto__":[1]}')},
    ]) expect(parseStarterProject(JSON.stringify(value), allowed)).toBeNull();
    expect(parseStarterProject(" ".repeat(4097), allowed)).toBeNull();
  });
  it("offers the current eligible catalogue and restores only after explicit confirmation", async () => {
    render(<AffiliateStarterWeek recruitmentOpen={false} onSafePreview={vi.fn()} />);
    const options = screen.getAllByRole("option");
    expect(options.length).toBe(vitrine.filter((p) => p.images[0] && !isProOnly(p.slug)).length);
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    const data = {version:1,slug:"serum-argan",completed:{"serum-argan":[0,2,6]}};
    const file = new File([JSON.stringify(data)],"progresso.json",{type:"application/json"});
    Object.defineProperty(file,"text",{value:async()=>JSON.stringify(data)});
    fireEvent.change(screen.getByLabelText("Restaurar progresso"),{target:{files:[file]}});
    await screen.findByRole("button",{name:"Confirmar restauração"});
    expect(screen.getByText("1 de 7")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Cancelar"}));
    expect(screen.getByText("1 de 7")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Restaurar progresso"),{target:{files:[file]}});
    fireEvent.click(await screen.findByRole("button",{name:"Confirmar restauração"}));
    expect(screen.getByText("3 de 7")).toBeTruthy();
    expect(screen.getByRole("combobox")).toHaveValue("serum-argan");
    const href=screen.getByRole("link",{name:"Guardar progresso"}).getAttribute("href")!;
    expect(parseStarterProject(decodeURIComponent(href.split(",")[1]!),allowed)).toEqual(data);
    const bad = new File(["{}"],"invalid.json");
    Object.defineProperty(bad,"text",{value:async()=>"{}"});
    fireEvent.change(screen.getByLabelText("Restaurar progresso"),{target:{files:[bad]}});
    await waitFor(()=>expect(screen.getByText("Arquivo incompatível. Seu progresso foi preservado.")).toBeTruthy());
    expect(screen.getByText("3 de 7")).toBeTruthy();
  });
});
