import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AffiliateOperationalOverview } from "@/components/affiliate-operational-overview";
import { summarizeAffiliateOperations } from "@/lib/affiliate-operational-overview";
import {
  captureOperationsSnapshot,
  compareOperationsSnapshots,
  operationsComparisonReport,
} from "@/lib/affiliate-operational-comparison";
const stats = { pendente: 6, aprovada: 3, recusada: 1 };
const mail = { pendente: 0, processando: 1, enviado: 1, falhou: 0, incerto: 1 };
const updatedStats = { pendente: 3, aprovada: 4, recusada: 2 };
const updatedMail = { pendente: 1, processando: 0, enviado: 3, falhou: 1, incerto: 0 };
const time = Date.parse("2026-12-10T12:00:00Z");
const next = time + 60000;
const actions = {
  onPending: vi.fn(),
  onDecisions: vi.fn(),
  onMissing: vi.fn(),
  onUncertain: vi.fn(),
  onFailed: vi.fn(),
};
const props = { stats, mail, checkedAt: time, fresh: true, loading: false, ...actions };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("R245 operational comparison", () => {
  it("compares only reconciled aggregate counts and preserves negative net changes", () => {
    const a = captureOperationsSnapshot(summarizeAffiliateOperations(stats, mail), time)!;
    const b = captureOperationsSnapshot(
      summarizeAffiliateOperations(updatedStats, updatedMail),
      next,
    )!;
    expect(compareOperationsSnapshots(a, a)).toBeNull();
    expect(compareOperationsSnapshots(b, a)).toBeNull();
    expect(compareOperationsSnapshots(a, b)?.find((row) => row.key === "total")?.delta).toBe(-1);
    expect(compareOperationsSnapshots(a, b)?.find((row) => row.key === "pending")?.delta).toBe(-3);
    expect(compareOperationsSnapshots(a, b)?.find((row) => row.key === "accepted")?.delta).toBe(2);
    expect(captureOperationsSnapshot(null, time)).toBeNull();
    expect(captureOperationsSnapshot(summarizeAffiliateOperations(stats, mail), NaN)).toBeNull();
    const summary = summarizeAffiliateOperations(stats, mail)!;
    expect(captureOperationsSnapshot({ ...summary, total: 123 }, time)).toBeNull();
    const report = operationsComparisonReport(a, b)!;
    expect(report).toContain("Inscrições pendentes: 6 → 3 (-3)");
    expect(report).toContain("não são volume de trabalho");
    expect(report).not.toMatch(/@|https?:\/\//);
  });
  it("keeps the reference across a refresh, shows exact net changes and includes them in the existing report", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    vi.stubGlobal(
      "navigator",
      Object.assign(Object.create(navigator), { clipboard: { writeText } }),
    );
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const storage = vi.spyOn(Storage.prototype, "setItem");
    const { rerender } = render(<AffiliateOperationalOverview {...props} />);
    fireEvent.click(screen.getByText("Panorama da operação"));
    fireEvent.click(screen.getByRole("button", { name: "Marcar consulta como referência" }));
    expect(screen.getByText(/Aguardando uma consulta posterior/)).toBeInTheDocument();
    rerender(<AffiliateOperationalOverview {...props} fresh={false} checkedAt={null} loading />);
    expect(screen.queryByRole("region", { name: "Comparar consultas operacionais" })).toBeNull();
    rerender(
      <AffiliateOperationalOverview
        {...props}
        stats={updatedStats}
        mail={updatedMail}
        checkedAt={next}
      />,
    );
    const section = within(screen.getByRole("region", { name: "Comparar consultas operacionais" }));
    expect(section.getByText("6 → 3", { exact: false })).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copiar resumo interno" }));
    });
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("Inscrições pendentes: 6 → 3 (-3)"),
    );
    fireEvent.click(section.getByRole("button", { name: "Descartar referência" }));
    expect(section.queryByText("6 → 3", { exact: false })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copiar resumo interno" }));
    });
    expect(writeText.mock.calls.at(-1)?.[0]).not.toContain("COMPARAÇÃO DE CONSULTAS");
    expect(storage).not.toHaveBeenCalled();
  });
  it("clears reference on page hide and completed invalid refresh; never captures hidden state", () => {
    const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const { rerender } = render(<AffiliateOperationalOverview {...props} />);
    fireEvent.click(screen.getByText("Panorama da operação"));
    fireEvent.click(screen.getByRole("button", { name: "Marcar consulta como referência" }));
    visible.mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    fireEvent.click(screen.getByRole("button", { name: "Marcar consulta como referência" }));
    expect(screen.queryByRole("button", { name: "Descartar referência" })).toBeNull();
    visible.mockReturnValue("visible");
    fireEvent.click(screen.getByRole("button", { name: "Marcar consulta como referência" }));
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(screen.queryByRole("button", { name: "Descartar referência" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Marcar consulta como referência" }));
    rerender(
      <AffiliateOperationalOverview {...props} fresh={false} loading={false} checkedAt={null} />,
    );
    rerender(<AffiliateOperationalOverview {...props} checkedAt={next} />);
    expect(screen.queryByRole("button", { name: "Descartar referência" })).toBeNull();
  });
});
