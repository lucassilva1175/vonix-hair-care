import { describe, expect, it } from "vitest";
import {
  privateStatusRowSchema,
  privateStatusResponseSchema,
  legacyOwnApplicationSchema,
} from "@/lib/affiliate-private-status-contract";

const submitted = "2026-11-11T12:00:00Z";
const reviewed = "2026-11-11T09:30:00-03:00";
function all(status: string, date: string | null, reason: string | null) {
  return [
    privateStatusRowSchema.safeParse({
      status,
      created_at: submitted,
      reviewed_at: date,
      rejection_reason: reason,
    }),
    privateStatusResponseSchema.safeParse({
      ok: true,
      status,
      submittedAt: submitted,
      reviewedAt: date,
      rejectionReason: reason,
    }),
    legacyOwnApplicationSchema.safeParse({
      application_id: "synthetic",
      status,
      submitted_at: submitted,
      reviewed_at: date,
      rejection_reason: reason,
    }),
  ];
}
describe("private candidate status semantic contract", () => {
  it.each([
    ["pendente", null, null],
    ["aprovada", reviewed, null],
    ["recusada", reviewed, "perfil_privado"],
    ["recusada", reviewed, null],
    ["recusada", reviewed, "historical_reason"],
  ] as const)(
    "accepts coherent %s status and historical refusal fallback",
    (status, date, reason) => {
      expect(all(status, date, reason).every((x) => x.success)).toBe(true);
    },
  );
  it.each([
    ["pendente", reviewed, null],
    ["pendente", null, "perfil_privado"],
    ["aprovada", null, null],
    ["recusada", null, null],
    ["aprovada", "2026-11-11T08:59:59-03:00", null],
    ["recusada", "2026-11-11T11:59:59Z", "perfil_privado"],
    ["aprovada", reviewed, "perfil_privado"],
    ["aprovada", "invalid", null],
  ] as const)("rejects incoherent %s state", (status, date, reason) => {
    expect(all(status, date, reason).every((x) => !x.success)).toBe(true);
  });
  it("projects only the private status fields", () => {
    const r = privateStatusResponseSchema.parse({
      ok: true,
      status: "pendente",
      submittedAt: submitted,
      reviewedAt: null,
      rejectionReason: null,
      email: "qa@example.invalid",
      trackingCode: "not-returned",
    });
    expect(Object.keys(r).sort()).toEqual(
      ["ok", "status", "submittedAt", "reviewedAt", "rejectionReason"].sort(),
    );
  });
});
