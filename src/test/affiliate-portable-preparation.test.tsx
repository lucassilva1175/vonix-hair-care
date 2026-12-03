import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AffiliateApplicationPrep } from "@/components/affiliate-application-prep";
afterEach(cleanup);

describe("portable affiliate preparation", () => {
  function downloadText() {
    const link = screen.getByTestId("affiliate-portable-preparation");
    expect(link).toHaveAttribute("download", "vonix-checklist-candidatura.txt");
    return decodeURIComponent(link.getAttribute("href")!.split(",")[1]!);
  }

  it.each([true, false])(
    "exports only checklist flags, and reset clears them (open=%s)",
    async (recruitmentOpen) => {
      render(<AffiliateApplicationPrep recruitmentOpen={recruitmentOpen} />);
      const age = screen.getByRole("checkbox", { name: /Tenho 18 anos/ });
      await waitFor(() => expect(age).toBeEnabled());
      expect(downloadText()).toContain("[ ] Tenho 18 anos ou mais");
      fireEvent.click(age);
      expect(downloadText()).toContain("[x] Tenho 18 anos ou mais");
      expect(downloadText()).toContain("[ ] Separei nome completo");
      expect(downloadText()).toContain("Não preencha dados pessoais");
      expect(downloadText()).toContain("Não garante aprovação");
      fireEvent.click(screen.getByRole("button", { name: /Limpar minha lista/ }));
      expect(downloadText()).toContain("[ ] Tenho 18 anos ou mais");
      expect(screen.getByTestId("affiliate-c88-safe-next-step")).toHaveTextContent(
        recruitmentOpen ? "Conferir disponibilidade" : "Abrir prévia segura",
      );
    },
  );
});
