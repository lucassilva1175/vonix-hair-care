import { useEffect, useRef, useState } from "react";
import { ACCEPTANCE_PREPARATION_MAX_BYTES, parseAcceptancePreparation, serializeAcceptancePreparation, type AcceptancePreparationFile } from "@/lib/affiliate-acceptance-preparation";
import type { AcceptancePreparation, AffiliateReadiness } from "@/lib/affiliate-readiness-worksheet";

export function AffiliateAcceptanceHandoff({ readiness, preparation, onRestore }: { readiness: AffiliateReadiness; preparation: readonly AcceptancePreparation[]; onRestore: (values: AcceptancePreparation[]) => void }) {
  const serialized = serializeAcceptancePreparation(readiness, preparation);
  const [pending, setPending] = useState<AcceptancePreparationFile | null>(null);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setPending(null); setMessage(""); setReading(false);
    return () => { generation.current++; };
  }, [readiness]);
  async function read(file?: File) {
    const current = ++generation.current;
    setPending(null); setMessage(""); setReading(false);
    if (!file) return;
    if (!serialized || file.size > ACCEPTANCE_PREPARATION_MAX_BYTES || !file.name.toLowerCase().endsWith(".json")) {
      setMessage("Escolha um arquivo de preparação JSON de até 1 KB."); return;
    }
    setReading(true);
    try {
      const candidate = parseAcceptancePreparation(await file.text(), readiness);
      if (current !== generation.current) return;
      if (candidate) setPending(candidate);
      else setMessage("Arquivo incompatível com esta revisão ou consulta. A preparação atual foi preservada.");
    } catch {
      if (current === generation.current) setMessage("Não foi possível ler o arquivo. A preparação atual foi preservada.");
    } finally { if (current === generation.current) setReading(false); }
  }
  const control = "inline-flex min-h-11 items-center rounded-lg border border-[var(--vx-rule)] px-3 py-2 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2";
  return <section aria-label="Transferência da preparação" className="mt-4 rounded-lg border border-[var(--vx-rule)] p-3">
    <h4 className="text-xs font-bold text-[var(--vx-ink)]">Continuar a preparação em outra sessão</h4>
    <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">Arquivo pessoal, sem dados de candidatos ou evidências. A restauração exige a mesma revisão consultada e não aprova nenhum teste.</p>
    {!serialized ? <p role="status" className="mt-2 text-xs text-[var(--vx-muted)]">Atualize o diagnóstico com revisão e horário válidos para habilitar a transferência.</p> : <>
      <div className="mt-3 flex flex-wrap gap-2">
        <a className={control} href={"data:application/json;charset=utf-8," + encodeURIComponent(serialized)} download="vonix-preparacao-homologacao.json">Guardar preparação</a>
        <label className={control + " relative cursor-pointer focus-within:outline-2"}>Abrir preparação
          <input type="file" accept=".json,application/json" aria-label="Abrir preparação de homologação (.json)" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value="";void read(file);}} />
        </label>
      </div>
      {reading && <p role="status" className="mt-2 text-xs">Lendo arquivo local...</p>}
      {pending && <div role="group" aria-label="Confirmar transferência da preparação" className="mt-3 border-l-2 border-[var(--vx-rule-strong)] pl-3">
        <p className="text-xs leading-relaxed">Arquivo da mesma revisão, consulta de {new Date(pending.checkedAt).toLocaleString("pt-BR")}. Substituir a organização local? Todos os aceites continuam pendentes de verificação.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={control} onClick={()=>{const valid=parseAcceptancePreparation(JSON.stringify(pending),readiness);setPending(null);if(!valid){setMessage("A revisão mudou; nenhum dado foi aplicado.");return;}onRestore(valid.preparation);setMessage("Preparação restaurada. Nenhum aceite foi certificado.");}}>Restaurar preparação</button>
          <button type="button" className={control} onClick={()=>{setPending(null);setMessage("Transferência cancelada.");}}>Cancelar transferência</button>
        </div>
      </div>}
    </>}
    {message && <p role="status" className="mt-2 text-xs text-[var(--vx-muted)]">{message}</p>}
  </section>;
}
