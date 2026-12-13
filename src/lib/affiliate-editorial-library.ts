import { parseEditorialProject, type EditorialProject } from "./affiliate-editorial-project";
import { EDITORIAL_REFERENCE_LIMIT } from "./affiliate-editorial-references";

export const EDITORIAL_LIBRARY_KEY = "vonix.editorial-library.v1";
export const EDITORIAL_LIBRARY_LIMIT = 5;
export type EditorialLibrary = { version: 1; projects: EditorialProject[] };
const MAX_BYTES = 16384;

export function parseEditorialLibrary(raw: string): EditorialLibrary | null {
  if (raw.length > MAX_BYTES || new TextEncoder().encode(raw).length > MAX_BYTES) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (
      !v ||
      Object.keys(v).length !== 2 ||
      v["version"] !== 1 ||
      !Array.isArray(v["projects"]) ||
      v["projects"].length > EDITORIAL_LIBRARY_LIMIT
    )
      return null;
    const projects: EditorialProject[] = [];
    for (const value of v["projects"]) {
      const parsed = parseEditorialProject(JSON.stringify(value));
      if (!parsed) return null;
      projects.push(parsed.project);
    }
    return { version: 1, projects };
  } catch {
    return null;
  }
}
export function serializeEditorialLibrary(projects: EditorialProject[]): string | null {
  const parsed = parseEditorialLibrary(JSON.stringify({ version: 1, projects }));
  return parsed ? JSON.stringify(parsed) : null;
}
export function mergeEditorialProjects(
  a: EditorialProject,
  b: EditorialProject,
): EditorialProject | null {
  const x = parseEditorialProject(JSON.stringify(a))?.project;
  const y = parseEditorialProject(JSON.stringify(b))?.project;
  if (
    !x ||
    !y ||
    x.profile !== y.profile ||
    x.cadence !== y.cadence ||
    x.format !== y.format ||
    x.version !== y.version ||
    (x.version === 2 && (y.version !== 2 || x.weekStart !== y.weekStart))
  )
    return null;
  const references = [...new Set([...x.references, ...y.references])];
  if (references.length > EDITORIAL_REFERENCE_LIMIT) return null;
  return (
    parseEditorialProject(
      JSON.stringify({ ...x, done: [...new Set([...x.done, ...y.done])], references }),
    )?.project ?? null
  );
}
