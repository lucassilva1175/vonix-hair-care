import {
  buildEditorialPlan,
  type EditorialProfile,
  type EditorialCadence,
  type EditorialFormat,
} from "./affiliate-editorial-plan";
import { editorialReferenceAvailability, resolveEditorialReferences } from "./affiliate-editorial-references";

const offsets: Record<string, number> = { Segunda: 0, Terça: 1, Quarta: 2, Quinta: 3, Sexta: 4 };
const DAY = 86400000;
export function editorialWeekStart(value: string): number | null {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  const ms = date.getTime();
  return Number.isFinite(ms) && date.toISOString().slice(0, 10) === value && date.getUTCDay() === 1
    ? ms
    : null;
}
function dateStamp(ms: number) {
  return new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
}
function escapeText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}
// RFC 5545: fold by UTF-8 octets without splitting code points.
export function foldCalendarLine(line: string) {
  const encoder = new TextEncoder();
  let out = "",
    size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += ch;
    size += bytes;
  }
  return out;
}
export function editorialCalendarDates(
  profile: EditorialProfile,
  cadence: EditorialCadence,
  format: EditorialFormat,
  monday: string,
) {
  const start = editorialWeekStart(monday);
  if (start === null) return [];
  return buildEditorialPlan(profile, cadence, format).entries.map((item) => ({
    ...item,
    date: new Date(start + offsets[item.day]! * DAY).toISOString().slice(0, 10),
  }));
}
export type EditorialCalendarScope = "all" | "pending";
export function editorialCalendarSelection(
  profile: EditorialProfile,
  cadence: EditorialCadence,
  format: EditorialFormat,
  monday: string,
  done: readonly string[],
  scope: EditorialCalendarScope,
) {
  const entries = editorialCalendarDates(profile, cadence, format, monday);
  return scope === "pending" ? entries.filter((item) => !done.includes(item.day)) : entries;
}
export function buildEditorialCalendar(
  profile: EditorialProfile,
  cadence: EditorialCadence,
  format: EditorialFormat,
  monday: string,
  references: readonly string[],
  now: number,
  done: readonly string[] = [],
  scope: EditorialCalendarScope = "all",
) {
  if (scope !== "all" && scope !== "pending") throw Error("invalid calendar scope");
  const entries = editorialCalendarSelection(profile, cadence, format, monday, done, scope);
  if (!entries.length || !Number.isFinite(now) || now < 0 || now > 4102444799999)
    throw Error("invalid calendar");
  const stamp = new Date(now)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const links = resolveEditorialReferences(references).map(
    (x) =>
      x.name +
      (x.professional ? " (uso exclusivamente profissional)" : "") +
      " — " + editorialReferenceAvailability(x.slug) +
      ": https://vonixhair.com" +
      x.href,
  );
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vonix Hair//Plano editorial pessoal//PT-BR",
    "CALSCALE:GREGORIAN",
  ];
  for (const item of entries) {
    const ms = Date.parse(item.date + "T00:00:00Z");
    const description = [
      item.format,
      "Abertura: " + item.opening,
      "Ideia: " + item.task,
      "Antes de publicar: " + item.verify,
      ...links,
      "Inspiração pessoal. Não é campanha contratada, parceria ou promessa de ganhos. Use apenas materiais autorizados.",
    ].join("\n");
    lines.push(
      "BEGIN:VEVENT",
      "UID:vonix-" +
        profile +
        "-" +
        cadence +
        "-" +
        format +
        "-" +
        dateStamp(ms) +
        "@editorial.invalid",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + dateStamp(ms),
      "DTEND;VALUE=DATE:" + dateStamp(ms + DAY),
      "SUMMARY:" + escapeText("Vonix — " + item.title),
      "DESCRIPTION:" + escapeText(description),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldCalendarLine).join("\r\n") + "\r\n";
}
