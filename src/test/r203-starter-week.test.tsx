import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AffiliateStarterWeek } from "@/components/affiliate-starter-week";

describe("starter week", () => {
  it("tracks independent product progress and exports the selected plan without submitting", () => {
    const preview = vi.fn();
    const plan = vi.fn();
    render(<AffiliateStarterWeek recruitmentOpen={false} onSafePreview={preview} onPlanProduct={plan} />);
    const checks = screen.getAllByRole("checkbox");
    expect(checks).toHaveLength(7);
    fireEvent.click(checks[0]!);
    expect(screen.getByText("1 de 7")).toBeTruthy();
    const selection = screen.getByRole("combobox") as HTMLSelectElement;
    const original = selection.value;
    fireEvent.change(selection, { target: { value: "serum-argan" } });
    expect(screen.getByText("0 de 7")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Levar produto ao meu planejamento" }));
    expect(plan).toHaveBeenCalledWith("serum-argan");
    fireEvent.change(selection, { target: { value: original } });
    expect(screen.getByText("1 de 7")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Baixar meu plano" });
    expect(decodeURIComponent(link.getAttribute("href") ?? "")).toContain("[x] Dia 1");
    fireEvent.click(screen.getByRole("link", { name: "Explorar prévia sem envio" }));
    expect(preview).toHaveBeenCalledOnce();
  });
});
