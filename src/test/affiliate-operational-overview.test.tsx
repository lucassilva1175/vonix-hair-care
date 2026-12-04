import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AffiliateOperationalOverview } from "@/components/affiliate-operational-overview";
import {
  affiliateOperationsReport,
  formatAffiliatePercent,
  summarizeAffiliateOperations,
} from "@/lib/affiliate-operational-overview";

const stats = { pendente: 6, aprovada: 3, recusada: 1 };
const mail = { pendente: 0, processando: 1, enviado: 1, falhou: 0, incerto: 1 };
const checkedAt = Date.parse("2026-11-27T12:00:00Z");
const callbacks = () => ({
  onPending: vi.fn(),
  onDecisions: vi.fn(),
  onMissing: vi.fn(),
  onUncertain: vi.fn(),
  onFailed: vi.fn(),
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Affiliate aggregate operational overview", () => {
  it("uses only real global denominators, not page size or assumed visits", () => {
    const s = summarizeAffiliateOperations(stats, mail)!;
    expect(s).toMatchObject({
      total: 10,
      pending: 6,
      decided: 4,
      recorded: 3,
      missing: 1,
      attention: 1,
      reviewedPercent: 40,
      approvalPercent: 75,
      notificationPercent: 75,
    });
    const report = affiliateOperationsReport(s, checkedAt)!;
    expect(report).toContain("2026-11-27T12:00:00.000Z");
    expect(report).toContain("Aprovadas / analisadas: 75%");
    expect(report).toContain("não mede visitantes ou conversão de visitas");
    expect(report).toContain("Aceitação pelo provedor não comprova entrega");
    expect(report).not.toMatch(/@|https?:\/\/|segredo da candidata/i);
    expect(affiliateOperationsReport(s, NaN)).toBeNull();
  });
  it("distinguishes zero denominators from zero percent and rejects inconsistent snapshots", () => {
    const zero = summarizeAffiliateOperations(
      { pendente: 0, aprovada: 0, recusada: 0 },
      { pendente: 0, processando: 0, enviado: 0, falhou: 0, incerto: 0 },
    )!;
    expect(zero.reviewedPercent).toBeNull();
    expect(zero.approvalPercent).toBeNull();
    expect(zero.notificationPercent).toBeNull();
    expect(formatAffiliatePercent(null)).toBe("Não aplicável");
    expect(formatAffiliatePercent(0)).toBe("0%");
    expect(summarizeAffiliateOperations({ ...stats, pendente: -1 }, mail)).toBeNull();
    expect(summarizeAffiliateOperations(stats, { ...mail, enviado: 99 })).toBeNull();
    expect(
      summarizeAffiliateOperations({ ...stats, pendente: Number.MAX_SAFE_INTEGER }, mail),
    ).toBeNull();
  });
  it("links only available priorities to the existing authorized queues", () => {
    const actions = callbacks();
    render(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh
        checkedAt={checkedAt}
        loading={false}
        {...actions}
      />,
    );
    const panel = screen.getByTestId("affiliate-operational-overview");
    fireEvent.click(within(panel).getByText("Panorama da operação"));
    fireEvent.click(within(panel).getByRole("button", { name: "Inscrições pendentes: 6" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Notificações incertas: 1" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Decisões sem registro: 1" }));
    expect(actions.onPending).toHaveBeenCalledOnce();
    expect(actions.onUncertain).toHaveBeenCalledOnce();
    expect(actions.onMissing).toHaveBeenCalledOnce();
    expect(within(panel).getByRole("button", { name: "Notificações com falha: 0" })).toBeDisabled();
  });
  it("withdraws all ratios and export actions when the snapshot is no longer fresh", () => {
    const actions = callbacks();
    const { rerender } = render(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh
        checkedAt={checkedAt}
        loading={false}
        {...actions}
      />,
    );
    expect(screen.getByText("Análise das inscrições")).toBeInTheDocument();
    rerender(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh={false}
        checkedAt={null}
        loading
        {...actions}
      />,
    );
    expect(screen.queryByText("Análise das inscrições")).toBeNull();
    expect(screen.queryByText("Baixar resumo interno (.txt)")).toBeNull();
    expect(screen.getByText("Atualizando panorama…")).toBeInTheDocument();
  });
  it("provides only fresh aggregate text when the download fails", () => {
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, {
        createObjectURL: vi.fn(() => {
          throw new Error("blocked");
        }),
      }),
    );
    const actions = callbacks();
    const { rerender } = render(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh
        checkedAt={checkedAt}
        loading={false}
        {...actions}
      />,
    );
    fireEvent.click(screen.getByText("Panorama da operação"));
    fireEvent.click(screen.getByRole("button", { name: "Baixar resumo interno (.txt)" }));
    expect(
      (
        screen.getByRole("textbox", {
          name: "Resumo interno para cópia manual",
        }) as HTMLTextAreaElement
      ).value,
    ).toContain("Inscrições existentes: 10");
    rerender(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh={false}
        checkedAt={null}
        loading
        {...actions}
      />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    rerender(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh
        checkedAt={checkedAt}
        loading={false}
        {...actions}
      />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });
  it("copies only the fresh aggregate summary and suppresses backgrounded requests", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal(
      "navigator",
      Object.assign(Object.create(navigator), { clipboard: { writeText } }),
    );
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    render(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh
        checkedAt={checkedAt}
        loading={false}
        {...callbacks()}
      />,
    );
    fireEvent.click(screen.getByText("Panorama da operação"));
    const button = screen.getByRole("button", { name: "Copiar resumo interno" });
    fireEvent.click(button);
    expect(writeText).not.toHaveBeenCalled();
    visibility.mockReturnValue("visible");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Inscrições existentes: 10"));
    expect(screen.getByText(/Resumo agregado copiado/)).toBeInTheDocument();
  });
  it("requests a local text download and suppresses downloads while backgrounded", () => {
    let blob: Blob | undefined;
    const create = vi.fn((b: Blob) => {
      blob = b;
      return "blob:qa";
    });
    const revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    render(
      <AffiliateOperationalOverview
        stats={stats}
        mail={mail}
        fresh
        checkedAt={checkedAt}
        loading={false}
        {...callbacks()}
      />,
    );
    const panel = screen.getByTestId("affiliate-operational-overview");
    fireEvent.click(within(panel).getByText("Panorama da operação"));
    const button = within(panel).getByRole("button", { name: "Baixar resumo interno (.txt)" });
    fireEvent.click(button);
    expect(create).not.toHaveBeenCalled();
    visibility.mockReturnValue("visible");
    fireEvent.click(button);
    expect(create).toHaveBeenCalledOnce();
    expect(blob?.type).toBe("text/plain;charset=utf-8");
    expect(click).toHaveBeenCalledOnce();
    expect(within(panel).getByText(/Download solicitado/)).toBeInTheDocument();
  });
});

it("exports only reconciled contact counts, never an unverified split", () => {
  const summary = summarizeAffiliateOperations(stats, mail, { withEmail: 0, withoutEmail: 1 })!;
  expect(affiliateOperationsReport(summary, checkedAt)).toContain(
    "Sem registro, sem e-mail cadastrado: 1",
  );
  expect(affiliateOperationsReport(summary, checkedAt)).toContain(
    "Sem registro, com e-mail cadastrado: 0",
  );
  const mismatch = summarizeAffiliateOperations(stats, mail, { withEmail: 1, withoutEmail: 1 })!;
  expect(affiliateOperationsReport(mismatch, checkedAt)).toContain(
    "Divisão por contato: não confirmada",
  );
  expect(affiliateOperationsReport(mismatch, checkedAt)).not.toContain(
    "Sem registro, com e-mail cadastrado:",
  );
});
it("uses the reconciled actionable queues and removes the split on refresh", () => {
  const actions = callbacks(),
    onMissingWithEmail = vi.fn(),
    onMissingWithoutEmail = vi.fn();
  const props = {
    stats,
    mail,
    fresh: true,
    checkedAt,
    loading: false,
    ...actions,
    onMissingWithEmail,
    onMissingWithoutEmail,
  };
  const { rerender } = render(
    <AffiliateOperationalOverview
      {...props}
      contactBreakdown={{ withEmail: 0, withoutEmail: 1 }}
    />,
  );
  fireEvent.click(screen.getByText("Panorama da operação"));
  expect(screen.getByRole("button", { name: "Sem registro com e-mail: 0" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Sem registro sem e-mail: 1" }));
  expect(onMissingWithoutEmail).toHaveBeenCalledOnce();
  expect(onMissingWithEmail).not.toHaveBeenCalled();
  rerender(<AffiliateOperationalOverview {...props} contactBreakdown={null} />);
  expect(screen.queryByRole("button", { name: "Sem registro sem e-mail: 1" })).toBeNull();
});
