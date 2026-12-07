import { acceptanceGates, summarizeAcceptancePreparation, validReadinessMarker, validReadinessTime, type AcceptancePreparation, type AffiliateReadiness } from "./affiliate-readiness-worksheet";

export const ACCEPTANCE_PREPARATION_MAX_BYTES = 1024;
export type AcceptancePreparationFile = { version: 1; releaseMarker: string; checkedAt: number; preparation: AcceptancePreparation[] };

export function serializeAcceptancePreparation(readiness: AffiliateReadiness, values: readonly AcceptancePreparation[]): string | null {
  if (!validReadinessMarker(readiness.releaseMarker) || !validReadinessTime(readiness.checkedAt)) return null;
  return JSON.stringify({ version: 1, releaseMarker: readiness.releaseMarker, checkedAt: readiness.checkedAt, preparation: summarizeAcceptancePreparation(values).values }, null, 2);
}

/** This file is a planning handoff, never evidence or approval. */
export function parseAcceptancePreparation(raw: string, readiness: AffiliateReadiness): AcceptancePreparationFile | null {
  if (!validReadinessMarker(readiness.releaseMarker) || !validReadinessTime(readiness.checkedAt) || raw.length > ACCEPTANCE_PREPARATION_MAX_BYTES || new TextEncoder().encode(raw).length > ACCEPTANCE_PREPARATION_MAX_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const data = parsed as Record<string, unknown>;
    const keys = Object.keys(data);
    if (keys.length !== 4 || !["version", "releaseMarker", "checkedAt", "preparation"].every(key => Object.hasOwn(data, key))) return null;
    const marker = data["releaseMarker"], checkedAt = data["checkedAt"], values = data["preparation"];
    if (data["version"] !== 1 || marker !== readiness.releaseMarker || typeof checkedAt !== "number" || !validReadinessTime(checkedAt) || checkedAt > readiness.checkedAt || !Array.isArray(values) || values.length !== acceptanceGates.length || !values.every(value => value === "pending" || value === "ready" || value === "blocked")) return null;
    return { version: 1, releaseMarker: readiness.releaseMarker, checkedAt, preparation: [...values] };
  } catch { return null; }
}
