import { z } from "zod";

/** Shared semantic contract for private candidate-facing status.
 * Historical refusal reasons may be absent or unknown: the UI has a safe
 * generic fallback. A decision must, however, have a coherent review date.
 */
const status = z.enum(["pendente", "aprovada", "recusada"]);
const timestamp = z.string().datetime({ offset: true }).max(70);
const reason = z.string().max(120).nullable();
type State = z.infer<typeof status>;
function coherent(
  state: State,
  submitted: string,
  reviewed: string | null,
  rejection: string | null,
) {
  if (state === "pendente") return reviewed === null && rejection === null;
  if (reviewed === null || Date.parse(reviewed) < Date.parse(submitted)) return false;
  return state === "recusada" || rejection === null;
}

export const privateStatusRowSchema = z
  .object({
    status,
    rejection_reason: reason,
    created_at: timestamp,
    reviewed_at: timestamp.nullable(),
  })
  .refine(
    (row) => coherent(row.status, row.created_at, row.reviewed_at, row.rejection_reason),
    "Inconsistent candidate status",
  );

export const privateStatusResponseSchema = z
  .object({
    ok: z.literal(true),
    status,
    rejectionReason: reason,
    submittedAt: timestamp,
    reviewedAt: timestamp.nullable(),
  })
  .refine(
    (row) => coherent(row.status, row.submittedAt, row.reviewedAt, row.rejectionReason),
    "Inconsistent candidate status",
  );

export const legacyOwnApplicationSchema = z
  .object({
    application_id: z.string().min(1).max(100),
    status,
    rejection_reason: reason,
    submitted_at: timestamp,
    reviewed_at: timestamp.nullable(),
  })
  .refine(
    (row) => coherent(row.status, row.submitted_at, row.reviewed_at, row.rejection_reason),
    "Inconsistent candidate status",
  );
