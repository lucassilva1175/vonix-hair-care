import { useState } from "react";
import { CalendarDays, Download } from "lucide-react";
import {
  buildEditorialCalendar,
  editorialCalendarDates,
  editorialCalendarSelection,
  type EditorialCalendarScope,
} from "@/lib/affiliate-editorial-calendar";
import type {
  EditorialCadence,
  EditorialFormat,
  EditorialProfile,
} from "@/lib/affiliate-editorial-plan";

export function AffiliateEditorialCalendar({
  ready,
  profile,
  cadence,
  format,
  references,
  monday,
  onMondayChange,
  done = [],
}: {
  ready: boolean;
  profile: EditorialProfile;
  cadence: EditorialCadence;
  format: EditorialFormat;
  references: readonly string[];
  monday: string;
  onMondayChange: (value: string) => void;
  done?: readonly string[];
}) {
  const [error, setError] = useState(false);
  const [scope, setScope] = useState<EditorialCalendarScope>("all");
  const entries = editorialCalendarDates(profile, cadence, format, monday);
  const selected = editorialCalendarSelection(profile, cadence, format, monday, done, scope);
  function download() {
    if (!ready || !selected.length) return;
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    setError(false);
    try {
      const calendar = buildEditorialCalendar(
        profile,
        cadence,
        format,
        monday,
        references,
        Date.now(),
        done,
        scope,
      );
      url = URL.createObjectURL(new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "minha-semana-vonix.ics";
      document.body.appendChild(anchor);
      anchor.click();
    } catch {
      setError(true);
    } finally {
      anchor?.remove();
      if (url) {
        const saved = url;
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL(saved);
          } catch {
            /* restricted browser */
          }
        }, 1000);
      }
    }
  }
  return (
    <aside
      aria-label="Calendário pessoal de criação"
      className="mt-6 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-5"
    >
      <h3 className="flex items-center gap-2 font-display text-xl text-[var(--vx-ink)]">
        <CalendarDays aria-hidden="true" className="size-5 shrink-0" /> Organize a semana no
        calendário
      </h3>
      <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
        Escolha uma segunda-feira. Baixe os lembretes de dia inteiro para importar na sua agenda,
        sem enviar dados, criar eventos automaticamente ou assumir compromissos com a marca.
      </p>
      <label className="mt-4 block text-xs font-bold text-[var(--vx-ink)]">
        Segunda-feira da semana
        <input
          type="date"
          min="2000-01-03"
          max="2099-12-28"
          disabled={!ready}
          value={monday}
          onChange={(e) => {
            onMondayChange(e.currentTarget.value);
            setError(false);
          }}
          className="mt-2 block min-h-12 w-full max-w-xs rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm text-[var(--vx-ink)] focus-visible:outline-2"
        />
      </label>
      {monday && !entries.length && (
        <p role="status" className="mt-2 text-xs font-semibold text-[var(--vx-ink)]">
          Selecione uma segunda-feira válida.
        </p>
      )}
      {!!entries.length && (
        <div className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-3">
          <label className="block text-xs font-bold text-[var(--vx-ink)]">
            Ideias no calendário
            <select
              value={scope}
              disabled={!ready}
              onChange={(e) => {
                setScope(e.currentTarget.value === "pending" ? "pending" : "all");
                setError(false);
              }}
              className="mt-2 block min-h-11 w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 text-sm"
            >
              <option value="all">Todas as ideias ({entries.length})</option>
              <option value="pending">
                Somente a preparar ({entries.filter((item) => !done.includes(item.day)).length})
              </option>
            </select>
          </label>
          <p aria-live="polite" className="mt-2 text-xs text-[var(--vx-muted)]">
            {selected.length} de {entries.length} lembretes serão incluídos no arquivo.
          </p>
          {!selected.length && (
            <p role="status" className="mt-2 text-xs font-semibold">
              Todas as ideias já foram preparadas. Selecione todas para exportar novamente.
            </p>
          )}
        </div>
      )}
      {!!selected.length && (
        <ol aria-label="Datas das ideias" className="mt-4 grid gap-2 sm:grid-cols-2">
          {selected.map((item) => (
            <li
              key={item.day}
              className="rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-xs text-[var(--vx-ink)]"
            >
              <strong>
                {item.date.split("-").reverse().join("/")} · {item.day}
              </strong>
              <span className="mt-1 block">{item.title}</span>
              {done.includes(item.day) && (
                <span className="mt-1 block font-semibold text-[var(--vx-muted)]">Preparada</span>
              )}
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        disabled={!ready || !selected.length}
        onClick={download}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--vx-accent)] px-4 text-xs font-bold text-[var(--vx-on-accent)] disabled:opacity-50 focus-visible:outline-2"
      >
        <Download aria-hidden="true" className="size-4" /> Baixar calendário (.ics)
      </button>
      {error && (
        <p role="status" className="mt-2 text-xs font-semibold text-[var(--vx-ink)]">
          Não foi possível baixar o calendário. As datas e ideias continuam disponíveis acima.
        </p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-[var(--vx-muted)]">
        O arquivo contém somente datas, ideias e referências oficiais. A semana pode ser incluída no
        arquivo de projeto que você guardar, sem armazenamento automático pelo portal. Reimportações
        podem duplicar eventos conforme o aplicativo de agenda. Exportar somente pendências não
        remove eventos já importados.
      </p>
    </aside>
  );
}
