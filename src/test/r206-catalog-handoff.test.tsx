import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { AffiliateStarterWeek } from "@/components/affiliate-starter-week";
import { AffiliateCurrentCombos } from "@/components/affiliate-current-combos";
import { vitrine } from "@/lib/store";
afterEach(cleanup);
function Integrated() {
  const selection = useState("");
  return <><AffiliateCurrentCombos onPrepareProduct={selection[1]} /><AffiliateStarterWeek selection={selection} recruitmentOpen={false} onSafePreview={vi.fn()} /></>;
}
describe("R206 catalogue handoff", () => {
  it("distinguishes historical items from current products and hands selection to starter week", async () => {
    render(<Integrated />);
    const gallery = screen.getByTestId("affiliate-c161-combos");
    fireEvent.click(within(gallery).getByRole("button",{name:"Explorar novos combos"}));
    expect(within(gallery).getAllByText("Referência histórica · consulte disponibilidade").length).toBeGreaterThan(0);
    fireEvent.click(within(gallery).getByRole("button",{name:"Somente vitrine atual"}));
    expect(within(gallery).queryByText("Referência histórica · consulte disponibilidade")).toBeNull();
    fireEvent.click(within(gallery).getByRole("button",{name:"Limpar todos os filtros"}));
    expect(within(gallery).getByRole("button",{name:"Somente vitrine atual"})).toHaveAttribute("aria-pressed","false");
    fireEvent.click(within(gallery).getByRole("button",{name:"Somente vitrine atual"}));
    fireEvent.click(within(gallery).getByRole("button",{name:/Produtos individuais/}));
    const search = within(gallery).getByRole("searchbox");
    fireEvent.change(search,{target:{value:"Sérum Argan"}});
    const chosen = vitrine.find(p=>p.slug==="serum-argan")!;
    fireEvent.click(within(gallery).getByRole("link",{name:"Preparar primeira semana com "+chosen.name}));
    const week = screen.getByRole("region",{name:"Sua primeira semana começa aqui."});
    expect(within(week).getByRole("combobox")).toHaveValue("serum-argan");
    expect(within(week).getByRole("link",{name:"termos de uso da marca"})).toHaveAttribute("href","https://vonixhair.com/termos-de-uso");
  });
});
