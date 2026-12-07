// Portable preparation state. Only catalog slugs and seven task indices are allowed.
export const STARTER_PROJECT_MAX_BYTES = 4096;
export type StarterProject = { version: 1; slug: string; completed: Record<string, number[]> };
export function parseStarterProject(raw: string, allowed: readonly string[]): StarterProject | null {
  if (raw.length > STARTER_PROJECT_MAX_BYTES || new TextEncoder().encode(raw).length > STARTER_PROJECT_MAX_BYTES) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const data = value as Record<string, unknown>;
    if (Object.keys(data).length !== 3 || data["version"] !== 1 || typeof data["slug"] !== "string" || !allowed.includes(data["slug"])) return null;
    if (!data["completed"] || typeof data["completed"] !== "object" || Array.isArray(data["completed"])) return null;
    const completed: Record<string, number[]> = {};
    for (const [slug, indices] of Object.entries(data["completed"])) {
      if (!allowed.includes(slug) || !Array.isArray(indices) || indices.length > 7 || new Set(indices).size !== indices.length || !indices.every((n) => Number.isInteger(n) && n >= 0 && n < 7)) return null;
      completed[slug] = [...indices].sort((a, b) => a - b);
    }
    return { version: 1, slug: data["slug"], completed };
  } catch { return null; }
}
export function serializeStarterProject(slug: string, completed: Record<string, number[]>, allowed: readonly string[]): string {
  const parsed = parseStarterProject(JSON.stringify({version: 1, slug, completed}), allowed);
  if (!parsed) throw Error("invalid starter project");
  return JSON.stringify(parsed, null, 2);
}
