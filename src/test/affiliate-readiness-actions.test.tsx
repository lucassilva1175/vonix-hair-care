import { fireEvent, render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { AffiliateReadinessActions } from "@/components/affiliate-readiness-actions";
import { buildAffiliateAcceptanceWorksheet } from "@/lib/affiliate-readiness-worksheet";
describe("Read-only readiness actions", () => {
  it("separates failed reads from a positive opening switch and maps unresolved checks", () => {
    render(
      <AffiliateReadinessActions
        readiness={{
          checks: [
            { id: "migration", label: "Migração", ok: false },
            { id: "resend", label: "E-mail", ok: false },
            { id: "launch", label: "Abertura", ok: true },
          ],
          databaseResponding: false,
          governanceResponding: false,
          recruitmentOpen: true,
        }}
      />,
    );
    expect(screen.getByText(/0 de 2 verificações/)).toBeInTheDocument();
    expect(screen.getByText("Consulta ao banco não confirmada.")).toBeInTheDocument();
    expect(screen.getByText("Governança não confirmada.")).toBeInTheDocument();
    expect(screen.getByText(/Homologue remetente, worker e caixa de teste/)).toBeInTheDocument();
    expect(screen.queryByText("Configuração e consultas responderam.")).toBeNull();
  });
  it("exports only aggregate diagnostic facts and leaves all real acceptance gates pending", () => {
    const worksheet = buildAffiliateAcceptanceWorksheet({
      checks: [{ id: "synthetic", label: "candidate@example.invalid", ok: true }],
      databaseResponding: true,
      governanceResponding: false,
      recruitmentOpen: false,
      checkedAt: Date.UTC(2026, 10, 27, 12),
    });
    expect(worksheet).toContain("2026-11-27T12:00:00.000Z");
    expect(worksheet).toContain("Configuração: 1 de 1");
    expect(worksheet).toContain("Consulta de governança: não confirmada");
    expect(worksheet.match(/Resultado: PENDENTE DE VERIFICAÇÃO/g)).toHaveLength(6);
    expect(worksheet).not.toContain("candidate@example.invalid");
  });
  it("exports the revocation diagnosis while preserving closed intake and pending acceptance", () => {
    const worksheet = buildAffiliateAcceptanceWorksheet({
      checks: [{ id: "session_revocation", label: "never export arbitrary labels", ok: false }],
      databaseResponding: true,
      governanceResponding: true,
      recruitmentOpen: false,
    });
    expect(worksheet).toContain("Revogação de sessões (consulta): não confirmada");
    expect(worksheet).toContain("Configuração de abertura: bloqueada");
    expect(worksheet).not.toContain("never export arbitrary labels");
  });
  it("does not display an invalid diagnostic date or certify a missing timestamp", () => {
    const readiness = {
      checks: [],
      databaseResponding: true,
      governanceResponding: true,
      recruitmentOpen: false,
      checkedAt: 9e15,
    };
    render(<AffiliateReadinessActions readiness={readiness} />);
    expect(screen.queryByText(/Diagnóstico desta consulta/)).toBeNull();
    expect(buildAffiliateAcceptanceWorksheet(readiness)).toContain(
      "Horário da consulta não informado.",
    );
  });
  it("provides a manual worksheet when object URL creation is unavailable", () => {
    const original = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => {
        throw new Error("Synthetic denied");
      }),
    });
    try {
      render(
        <AffiliateReadinessActions
          readiness={{
            checks: [],
            databaseResponding: false,
            governanceResponding: false,
            recruitmentOpen: false,
          }}
        />,
      );
      fireEvent.click(screen.getByText("Roteiro de aceite real"));
      fireEvent.click(screen.getByRole("button", { name: "Baixar roteiro de homologação" }));
      expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toContain(
        "PENDENTE DE VERIFICAÇÃO",
      );
    } finally {
      if (original) Object.defineProperty(URL, "createObjectURL", original);
      else Reflect.deleteProperty(URL, "createObjectURL");
    }
  });
  it("organizes real acceptance without certifying or sending anything", () => {
    const readiness = {
      checks: [],
      databaseResponding: true,
      governanceResponding: true,
      recruitmentOpen: false,
    };
    const { rerender } = render(<AffiliateReadinessActions readiness={readiness} />);
    fireEvent.click(screen.getByText("Roteiro de aceite real"));
    fireEvent.change(screen.getByLabelText("Preparação: Inscrição controlada"), {
      target: { value: "ready" },
    });
    fireEvent.change(screen.getByLabelText("Preparação: Consulta privada"), {
      target: { value: "blocked" },
    });
    expect(
      screen.getByText("1 de 6 itens prontos para testar · 1 com bloqueio"),
    ).toBeInTheDocument();
    const exported = buildAffiliateAcceptanceWorksheet(readiness, ["ready", "blocked"]);
    expect(exported).toContain("Preparação declarada localmente: Pronto para testar");
    expect(exported).toContain("Preparação declarada localmente: Bloqueio a resolver");
    expect(exported.match(/Resultado: PENDENTE DE VERIFICAÇÃO/g)).toHaveLength(6);
    rerender(
      <AffiliateReadinessActions readiness={{ ...readiness, checkedAt: Date.UTC(2026, 10, 28) }} />,
    );
    expect(
      screen.getByText("0 de 6 itens prontos para testar · 0 com bloqueio"),
    ).toBeInTheDocument();
  });
  it("never turns all green configuration into operational acceptance", () => {
    render(
      <AffiliateReadinessActions
        readiness={{
          checks: [
            { id: "database", label: "Banco", ok: true },
            { id: "launch", label: "Abertura", ok: true },
          ],
          databaseResponding: true,
          governanceResponding: true,
          recruitmentOpen: true,
        }}
      />,
    );
    expect(screen.getByText("Configuração e consultas responderam.")).toBeInTheDocument();
    expect(screen.getByText(/antes de declarar a operação homologada/)).toBeInTheDocument();
  });
});

it("binds the worksheet to a valid server revision and does not count closed intake as a failure", () => {
  const marker = "r77-" + "a".repeat(64);
  const readiness = {
    checks: [
      { id: "database", label: "Banco", ok: true },
      { id: "launch", label: "Abertura", ok: false },
    ],
    databaseResponding: true,
    governanceResponding: true,
    recruitmentOpen: false,
    checkedAt: Date.UTC(2026, 11, 4),
    releaseMarker: marker,
  };
  render(<AffiliateReadinessActions readiness={readiness} />);
  expect(screen.getByText(marker)).toBeInTheDocument();
  expect(screen.getByText(/1 de 1 verificações/)).toBeInTheDocument();
  expect(screen.queryByText("Pendência: Abertura")).toBeNull();
  const report = buildAffiliateAcceptanceWorksheet(readiness);
  expect(report).toContain("Identificador da revisão consultada: " + marker);
  expect(report).toContain("Configuração de abertura: bloqueada");
  expect(report.match(/Resultado: PENDENTE DE VERIFICAÇÃO/g)).toHaveLength(6);
  const unsafe = buildAffiliateAcceptanceWorksheet({
    ...readiness,
    releaseMarker: "private@example.invalid",
  });
  expect(unsafe).toContain("Identificador da revisão não confirmado.");
  expect(unsafe).not.toContain("private@example.invalid");
});
