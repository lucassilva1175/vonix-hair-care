import { useEffect, useRef, useState } from "react";
import { FolderOpen, Save } from "lucide-react";
import { parseStarterProject, serializeStarterProject, STARTER_PROJECT_MAX_BYTES, type StarterProject } from "@/lib/affiliate-starter-project";

export function AffiliateStarterProjectActions({ slug, completed, allowed, onRestore }: {
  slug: string; completed: Record<string, number[]>; allowed: readonly string[]; onRestore: (project: StarterProject) => void;
}) {
  const [pending, setPending] = useState<StarterProject | null>(null);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const [manual, setManual] = useState(false);
  const version = useRef(0);
  useEffect(() => () => { version.current++; }, []);
  async function read(file: File | undefined) {
    const revision = ++version.current;
    setPending(null); setMessage(""); setReading(false);
    if (!file) return;
    if (file.size > STARTER_PROJECT_MAX_BYTES || !file.name.toLowerCase().endsWith(".json")) {
      setMessage("Escolha um arquivo JSON da primeira semana de até 4 KB."); return;
    }
    setReading(true);
    try {
      const parsed = parseStarterProject(await file.text(), allowed);
      if (revision !== version.current) return;
      if (!parsed) { setMessage("Arquivo incompatível. Seu progresso foi preservado."); return; }
      setPending(parsed);
    } catch { if (revision === version.current) setMessage("Não foi possível ler o arquivo. Seu progresso foi preservado."); }
    finally { if (revision === version.current) setReading(false); }
  }
  const serialized = serializeStarterProject(slug, completed, allowed);
  const control = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--vx-rule)] px-3 py-2 text-xs font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]";
  return (
    <div className="mt-5 border-t border-[var(--vx-rule)] pt-4">
      <h4 className="text-sm font-semibold text-[var(--vx-ink)]">Continue em outro momento</h4>
      <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">Guarde ou restaure suas marcações em um arquivo pessoal, inclusive em outro dispositivo. Nenhum dado pessoal ou arquivo é enviado ao portal.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={"data:application/json;charset=utf-8," + encodeURIComponent(serialized)} download="minha-primeira-semana-vonix.json" className={control}><Save className="size-4" aria-hidden="true" /> Guardar progresso</a>
        <label className={control + " relative cursor-pointer focus-within:outline-2 focus-within:outline-[var(--vx-focus)]"}>
          <FolderOpen className="size-4" aria-hidden="true" /> Restaurar progresso
          <input aria-label="Restaurar progresso" type="file" accept=".json,application/json" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void read(file); }} />
        </label>
        <button type="button" className={control} aria-expanded={manual} onClick={() => setManual((value) => !value)}>Ver cópia do arquivo</button>
      </div>
      {manual && <textarea readOnly aria-label="Cópia do progresso" value={serialized} rows={5} className="mt-3 w-full rounded-lg border border-[var(--vx-rule)] p-2 text-xs text-[var(--vx-ink)] bg-[var(--vx-surface)]" />}
      {reading && <p role="status" className="mt-2 text-xs">Lendo arquivo local...</p>}
      {pending && <div className="mt-3 border-l-2 border-[var(--vx-accent)] pl-3">
        <p className="text-xs leading-relaxed text-[var(--vx-ink)]">Arquivo válido com {Object.values(pending.completed).reduce((sum, items) => sum + items.length, 0)} marcações. Restaurar substituirá as marcações atuais.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={control} onClick={() => { onRestore(pending); setPending(null); setMessage("Progresso restaurado."); }}>Confirmar restauração</button>
          <button type="button" className={control} onClick={() => { setPending(null); setMessage("Restauração cancelada."); }}>Cancelar</button>
        </div>
      </div>}
      {message && <p role="status" className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">{message}</p>}
    </div>
  );
}
