import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AffiliateEditorialPlanner } from "@/components/affiliate-editorial-planner";
import {
  buildEditorialCalendar,
  editorialCalendarDates,
  editorialWeekStart,
  foldCalendarLine,
} from "@/lib/affiliate-editorial-calendar";
import { editorialProfiles } from "@/lib/affiliate-editorial-plan";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("Calendário editorial portátil", () => {
  it("dates all 27 combinations without timezone or DST shifts", () => {
    for (const profile of editorialProfiles)
      for (const cadence of [2, 3, 5] as const)
        for (const format of ["misto", "video", "foto"] as const) {
          const entries = editorialCalendarDates(profile.id, cadence, format, "2026-12-28");
          expect(entries.map((x) => x.date)).toEqual(
            cadence === 2
              ? ["2026-12-29", "2027-01-01"]
              : cadence === 3
                ? ["2026-12-28", "2026-12-30", "2027-01-01"]
                : ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"],
          );
        }
  });
  it.each([
    "",
    "2026-11-31",
    "2026-11-29",
    "2026-2-02",
    "2026-11-30T00:00:00Z",
    "2100-01-04",
    "2025-02-29",
    "2026-11-30\nBEGIN:VEVENT",
  ])("rejects invalid Monday %s", (date) => expect(editorialWeekStart(date)).toBeNull());
  it("exports transparent all-day events with exclusive end dates, valid UTF-8 folding and official-only references", () => {
    const calendar = buildEditorialCalendar(
      "ugc",
      3,
      "misto",
      "2026-12-28",
      [
        "combo-botox-vonix-nutri-repair",
        "https://example.invalid",
        "combo-perfume-e-serum",
        "combo-botox-vonix-nutri-repair",
      ],
      Date.UTC(2026, 10, 30),
    );
    expect(calendar.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(calendar.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    const unfolded = calendar.replace(/\r\n /g, "");
    expect(unfolded).toContain("DTSTAMP:20261130T000000Z");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102");
    expect(unfolded).toContain("https://vonixhair.com/produto/combo-botox-vonix-nutri-repair");
    expect(unfolded).toContain("Referência histórica · confirme disponibilidade");
    expect(unfolded).not.toContain("https://example.invalid");
    expect(unfolded).not.toContain("combo-perfume-e-serum");
    expect(unfolded.match(/TRANSP:TRANSPARENT/g)).toHaveLength(3);
    expect(new Set(unfolded.match(/^UID:.+$/gm)).size).toBe(3);
    expect(calendar.split("\r\n").every((x) => new TextEncoder().encode(x).length <= 75)).toBe(
      true,
    );
    expect(foldCalendarLine("é".repeat(80)).replace(/\r\n /g, "")).toBe("é".repeat(80));
    expect(() => buildEditorialCalendar("ugc", 3, "misto", "2026-11-29", [], 0)).toThrow();
    expect(() => buildEditorialCalendar("ugc", 3, "misto", "2026-11-30", [], NaN)).toThrow();
  });
  it("uses chosen dates and current plan, downloads only after user action, never writes storage or calls fetch", async () => {
    const create = vi.fn((_blob: Blob) => "blob:calendar");
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = create;
        static override revokeObjectURL = vi.fn();
      },
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe("minha-semana-vonix.ics");
    });
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const storage = vi.spyOn(Storage.prototype, "setItem");
    render(<AffiliateEditorialPlanner referenceSlugs={["combo-botox-vonix-nutri-repair"]} />);
    const field = screen.getByLabelText("Segunda-feira da semana");
    const button = screen.getByRole("button", { name: "Baixar calendário (.ics)" });
    expect(button).toBeDisabled();
    fireEvent.change(field, { target: { value: "2026-11-29" } });
    expect(button).toBeDisabled();
    fireEvent.change(field, { target: { value: "2026-11-30" } });
    expect(button).toBeEnabled();
    expect(screen.getByText("30/11/2026 · Segunda")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Ideias por semana"), { target: { value: "2" } });
    expect(screen.queryByText("30/11/2026 · Segunda")).toBeNull();
    expect(screen.getByText("01/12/2026 · Terça")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(click).toHaveBeenCalledOnce();
    const blob = create.mock.calls[0]![0];
    const value = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    expect(value.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(value).toContain("DTSTART;VALUE=DATE:20261201");
    expect(fetcher).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
    expect(document.querySelector('a[download="minha-semana-vonix.ics"]')).toBeNull();
  });
  it("preserves date preview when downloads fail", () => {
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL(): never {
          throw Error("blocked");
        }
      },
    );
    render(<AffiliateEditorialPlanner />);
    fireEvent.change(screen.getByLabelText("Segunda-feira da semana"), {
      target: { value: "2026-11-30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Baixar calendário (.ics)" }));
    expect(screen.getByText(/Não foi possível baixar o calendário/)).toBeInTheDocument();
    expect(screen.getByText("30/11/2026 · Segunda")).toBeInTheDocument();
  });
});

it("exports only unfinished ideas with stable event identities and disables an empty pending export", async () => {
  const all = buildEditorialCalendar("rotina", 3, "misto", "2026-12-07", [], 0);
  const pending = buildEditorialCalendar(
    "rotina",
    3,
    "misto",
    "2026-12-07",
    [],
    0,
    ["Segunda"],
    "pending",
  );
  expect(pending.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(pending).not.toContain("DTSTART;VALUE=DATE:20261207");
  for (const uid of pending.match(/^UID:.+$/gm)!) expect(all).toContain(uid);
  expect(() =>
    buildEditorialCalendar(
      "rotina",
      3,
      "misto",
      "2026-12-07",
      [],
      0,
      ["Segunda", "Quarta", "Sexta"],
      "pending",
    ),
  ).toThrow();
  render(<AffiliateEditorialPlanner />);
  fireEvent.change(screen.getByLabelText("Segunda-feira da semana"), {
    target: { value: "2026-12-07" },
  });
  fireEvent.click(screen.getAllByRole("checkbox")[0]!);
  fireEvent.change(screen.getByLabelText("Ideias no calendário"), { target: { value: "pending" } });
  expect(screen.queryByText("07/12/2026 · Segunda")).toBeNull();
  expect(screen.getByText("2 de 3 lembretes serão incluídos no arquivo.")).toBeInTheDocument();
  for (const box of screen.getAllByRole("checkbox").slice(1)) fireEvent.click(box);
  expect(screen.getByRole("button", { name: "Baixar calendário (.ics)" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Ideias no calendário"), { target: { value: "all" } });
  expect(screen.getByRole("button", { name: "Baixar calendário (.ics)" })).toBeEnabled();
});
