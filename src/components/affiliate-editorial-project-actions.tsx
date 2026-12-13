import { useEffect, useRef, useState } from "react";
import { FolderOpen, Save } from "lucide-react";
import {
  EDITORIAL_PROJECT_MAX_BYTES,
  parseEditorialProject,
  serializeEditorialProject,
  type EditorialProject,
  type EditorialProjectImport,
} from "@/lib/affiliate-editorial-project";
import { editorialProfiles } from "@/lib/affiliate-editorial-plan";
import { mergeEditorialProjects } from "@/lib/affiliate-editorial-library";

export function AffiliateEditorialProjectActions({
  ready,
  project,
  onRestore,
}: {
  ready: boolean;
  project: EditorialProject;
  onRestore: (project: EditorialProject) => void;
}) {
  const [pending, setPending] = useState<EditorialProjectImport | null>(null);
  const [feedback, setFeedback] = useState("");
  const [reading, setReading] = useState(false);
  const [manual, setManual] = useState(false);
  const [pasted, setPasted] = useState("");
  const compatible = pending ? mergeEditorialProjects(project, pending.project) : null;
  const version = useRef(0);
  useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  function exportProject() {
    if (!ready) return;
    setFeedback("");
    setManual(false);
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      url = URL.createObjectURL(
        new Blob([serializeEditorialProject(project)], { type: "application/json" }),
      );
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "meu-projeto-vonix.json";
      document.body.appendChild(anchor);
      anchor.click();
      setFeedback("Arquivo preparado para download. Guarde-o para retomar seu planejamento.");
    } catch {
      setFeedback("Não foi possível preparar o arquivo. Copie o conteúdo do projeto manualmente.");
      setManual(true);
    } finally {
      anchor?.remove();
      if (url) {
        const saved = url;
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL?.(saved);
          } catch {
            /* Browser restriction. */
          }
        }, 1000);
      }
    }
  }
  async function readProject(file: File | undefined) {
    const current = ++version.current;
    setPending(null);
    setManual(false);
    setFeedback("");
    setReading(false);
    if (!ready || !file) return;
    if (file.size > EDITORIAL_PROJECT_MAX_BYTES || !file.name.toLowerCase().endsWith(".json")) {
      setFeedback("Escolha um arquivo JSON do projeto Vonix de até 4 KB.");
      return;
    }
    setReading(true);
    try {
      const raw = await file.text();
      if (current !== version.current) return;
      const parsed = parseEditorialProject(raw);
      if (!parsed) {
        setFeedback("Arquivo inválido ou incompatível. Seu planejamento atual foi preservado.");
        return;
      }
      setPending(parsed);
    } catch {
      if (current === version.current)
        setFeedback("Não foi possível ler o arquivo. Seu planejamento atual foi preservado.");
    } finally {
      if (current === version.current) setReading(false);
    }
  }
  function discard() {
    version.current++;
    setPending(null);
    setReading(false);
    setFeedback("Restauração cancelada. Seu planejamento atual foi preservado.");
  }
  function confirm() {
    if (!ready || !pending) return;
    onRestore(pending.project);
    version.current++;
    setPending(null);
    setFeedback("Projeto restaurado. Confira suas ideias, marcações e referências na vitrine.");
  }
  return (
    <aside
      aria-label="Guardar e restaurar planejamento"
      className="mt-6 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--vx-surface)] text-[var(--vx-ink)]">
          <FolderOpen aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-xl text-[var(--vx-ink)]">Continue quando quiser</h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
            Guarde uma cópia editável das suas escolhas e abra o arquivo quando voltar. Só ideias,
            marcações, referências do catálogo e a semana válida escolhida são incluídas, sem dados
            de inscrição ou envio ao servidor.
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!ready}
          onClick={exportProject}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-sm font-bold text-[var(--vx-ink)] disabled:opacity-50 focus-visible:outline-2"
        >
          <Save aria-hidden="true" className="size-4" /> Guardar arquivo do projeto
        </button>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--vx-ink)]">
          Abrir arquivo de projeto (.json)
          <input
            type="file"
            accept=".json,application/json"
            disabled={!ready}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void readProject(file);
            }}
            className="max-w-full text-xs file:mr-2 file:min-h-11 file:rounded-lg file:border file:border-[var(--vx-rule)] file:bg-[var(--vx-surface)] file:px-3 file:font-semibold file:text-[var(--vx-ink)] focus-visible:outline-2"
          />
        </label>
      </div>
      <button
        type="button"
        disabled={!ready}
        onClick={() => setManual((v) => !v)}
        aria-expanded={manual}
        className="mt-3 min-h-11 text-xs font-bold text-[var(--vx-ink)] underline focus-visible:outline-2"
      >
        Transferir por texto
      </button>
      {manual && (
        <div className="mt-2">
          <label className="block text-xs font-bold text-[var(--vx-ink)]">
            Colar projeto editorial
            <textarea
              rows={4}
              maxLength={EDITORIAL_PROJECT_MAX_BYTES}
              value={pasted}
              onChange={(e) => setPasted(e.currentTarget.value)}
              className="mt-1 block w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-2 text-xs focus-visible:outline-2"
            />
          </label>
          <button
            type="button"
            disabled={!ready || !pasted.trim()}
            className="mt-2 min-h-11 rounded-lg border border-[var(--vx-rule)] px-3 text-xs font-bold focus-visible:outline-2 disabled:opacity-50"
            onClick={() => {
              version.current++;
              setReading(false);
              setPending(null);
              setFeedback("");
              const parsed = parseEditorialProject(pasted);
              if (parsed) {
                setPending(parsed);
                setPasted("");
              } else
                setFeedback(
                  "Texto inválido ou incompatível. Seu planejamento atual foi preservado.",
                );
            }}
          >
            Conferir projeto colado
          </button>
        </div>
      )}
      {reading && (
        <div className="mt-3 flex items-center gap-3">
          <p role="status" className="text-xs">
            Lendo arquivo local…
          </p>
          <button type="button" onClick={discard} className="min-h-11 text-xs font-bold underline">
            Cancelar leitura
          </button>
        </div>
      )}
      {pending && (
        <div
          className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
          role="group"
          aria-label="Confirmar restauração do planejamento"
        >
          <h4 className="text-sm font-bold text-[var(--vx-ink)]">
            Substituir o planejamento atual?
          </h4>
          <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
            {editorialProfiles.find((item) => item.id === pending.project.profile)?.label};{" "}
            {pending.project.cadence} ideias; {pending.project.done.length} preparadas;{" "}
            {pending.project.references.length} referências atuais.
            {pending.project.version === 2
              ? " Semana de " + pending.project.weekStart.split("-").reverse().join("/") + "."
              : " Sem data de calendário salva."}
          </p>
          {pending.unavailableReferences > 0 && (
            <p className="mt-2 text-xs font-semibold text-[var(--vx-muted)]">
              {pending.unavailableReferences} referência(s) não estão mais na vitrine atual e não
              serão recuperadas.
            </p>
          )}
          <p className="mt-2 text-xs text-[var(--vx-muted)]">
            {compatible
              ? "Os planos são compatíveis. Você pode combinar marcações e referências sem apagar as atuais."
              : "A combinação exige o mesmo estilo, ritmo, formato e semana, com até seis referências."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {compatible && (
              <button
                type="button"
                disabled={!ready}
                className="min-h-11 rounded-xl border border-[var(--vx-rule)] px-4 text-sm font-bold text-[var(--vx-ink)] focus-visible:outline-2"
                onClick={() => {
                  if (!ready || !pending) return;
                  const merged = mergeEditorialProjects(project, pending.project);
                  if (!merged) return;
                  onRestore(merged);
                  version.current++;
                  setPending(null);
                  setFeedback(
                    "Planejamentos combinados. As marcações e referências compatíveis foram preservadas.",
                  );
                }}
              >
                Combinar planejamentos
              </button>
            )}
            <button
              type="button"
              onClick={confirm}
              className="min-h-11 rounded-xl bg-[var(--vx-accent)] px-4 text-sm font-bold text-[var(--vx-on-accent)] focus-visible:outline-2"
            >
              Restaurar projeto
            </button>
            <button
              type="button"
              onClick={discard}
              className="min-h-11 rounded-xl border border-[var(--vx-rule)] px-4 text-sm font-bold text-[var(--vx-ink)]"
            >
              Cancelar restauração
            </button>
          </div>
        </div>
      )}
      {feedback && (
        <p
          role="status"
          className="mt-3 text-xs font-semibold leading-relaxed text-[var(--vx-ink)]"
        >
          {feedback}
        </p>
      )}
      {manual && (
        <textarea
          readOnly
          aria-label="Conteúdo JSON do projeto"
          rows={5}
          value={serializeEditorialProject(project)}
          onFocus={(event) => event.currentTarget.select()}
          className="mt-3 w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-2 text-xs text-[var(--vx-ink)]"
        />
      )}
    </aside>
  );
}
