import { useEffect, useState, useRef } from "react";
import { editorialProfiles } from "@/lib/affiliate-editorial-plan";
import type { EditorialProject } from "@/lib/affiliate-editorial-project";
import {
  EDITORIAL_LIBRARY_KEY,
  EDITORIAL_LIBRARY_LIMIT,
  parseEditorialLibrary,
  serializeEditorialLibrary,
} from "@/lib/affiliate-editorial-library";

export function AffiliateEditorialLibrary({
  ready,
  project,
  onRestore,
}: {
  ready: boolean;
  project: EditorialProject;
  onRestore: (p: EditorialProject) => void;
}) {
  const [projects, setProjects] = useState<EditorialProject[]>([]);
  const [mode, setMode] = useState<"checking" | "ready" | "invalid" | "unavailable">("checking");
  const [pending, setPending] = useState<{
    kind: "restore" | "replace" | "delete";
    index: number;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const observed = useRef<string | null>(null);
  function refresh() {
    try {
      const raw = window.localStorage.getItem(EDITORIAL_LIBRARY_KEY);
      observed.current = raw;
      const parsed = raw === null ? { projects: [] } : parseEditorialLibrary(raw);
      setProjects(parsed?.projects ?? []);
      setPending(null);
      setMode(parsed ? "ready" : "invalid");
    } catch {
      setMode("unavailable");
      setPending(null);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  function current() {
    try {
      if (window.localStorage.getItem(EDITORIAL_LIBRARY_KEY) !== observed.current) {
        refresh();
        setNotice(
          "A biblioteca mudou em outra aba. Confira novamente; seu plano atual foi preservado.",
        );
        return false;
      }
      return true;
    } catch {
      setMode("unavailable");
      setPending(null);
      setNotice("Não foi possível consultar a biblioteca.");
      return false;
    }
  }
  function save(next: EditorialProject[]) {
    if (!ready || !current()) return;
    try {
      const serialized = serializeEditorialLibrary(next);
      if (serialized === null) {
        setNotice("Não foi possível validar a biblioteca. Nada foi alterado.");
        return;
      }
      if (next.length) window.localStorage.setItem(EDITORIAL_LIBRARY_KEY, serialized);
      else window.localStorage.removeItem(EDITORIAL_LIBRARY_KEY);
      observed.current = next.length ? serialized : null;
      setProjects(next);
      setMode("ready");
      setPending(null);
      setNotice("Biblioteca local atualizada.");
    } catch {
      setMode("unavailable");
      setPending(null);
      setNotice("Não foi possível salvar. Use a cópia por arquivo.");
    }
  }
  function confirm() {
    if (!pending || !ready || !current()) return;
    const existing = projects[pending.index];
    if (!existing) {
      setPending(null);
      return;
    }
    if (pending.kind === "restore") {
      onRestore(existing);
      setPending(null);
      setNotice("Projeto retomado. A biblioteca não foi alterada.");
    } else if (pending.kind === "replace")
      save(projects.map((p, i) => (i === pending.index ? project : p)));
    else save(projects.filter((_, i) => i !== pending.index));
  }
  const button =
    "inline-flex min-h-11 items-center rounded-lg border border-[var(--vx-rule)] px-3 py-2 text-xs font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)] disabled:opacity-50";
  return (
    <section
      aria-label="Biblioteca editorial local"
      className="mt-6 border-t border-[var(--vx-rule)] pt-5"
    >
      <h3 className="font-display text-xl text-[var(--vx-ink)]">Meus planos editoriais</h3>
      <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
        Guarde até cinco versões neste navegador, apenas quando escolher salvar. Sem conta, dados de
        inscrição ou envio ao servidor. As cópias não são atualizadas automaticamente.
      </p>
      {mode === "ready" && (
        <>
          <p className="mt-3 text-sm font-semibold text-[var(--vx-ink)]">
            {projects.length} de {EDITORIAL_LIBRARY_LIMIT} planos guardados
          </p>
          <button
            type="button"
            disabled={!ready || projects.length >= EDITORIAL_LIBRARY_LIMIT}
            className={button + " mt-2"}
            onClick={() => save([...projects, project])}
          >
            Guardar novo plano local
          </button>
          {projects.length === EDITORIAL_LIBRARY_LIMIT && (
            <p className="mt-2 text-xs text-[var(--vx-muted)]">
              Biblioteca cheia. Atualize ou exclua um plano existente para liberar espaço.
            </p>
          )}
          <ol className="mt-3 divide-y divide-[var(--vx-rule)]">
            {projects.map((p, index) => (
              <li key={index} className="min-w-0 py-3">
                <p className="text-sm font-semibold text-[var(--vx-ink)]">
                  {index + 1}. {editorialProfiles.find((item) => item.id === p.profile)?.label}
                </p>
                <p className="mt-1 text-xs text-[var(--vx-muted)]">
                  {p.done.length} de {p.cadence} ideias preparadas, {p.references.length}{" "}
                  referências.{" "}
                  {p.version === 2
                    ? "Semana de " + p.weekStart.split("-").reverse().join("/")
                    : "Sem semana definida"}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!ready}
                    className={button}
                    onClick={() => setPending({ kind: "restore", index })}
                    aria-label={"Retomar plano " + (index + 1)}
                  >
                    Retomar
                  </button>
                  <button
                    type="button"
                    disabled={!ready}
                    className={button}
                    onClick={() => setPending({ kind: "replace", index })}
                    aria-label={"Atualizar plano " + (index + 1)}
                  >
                    Atualizar
                  </button>
                  <button
                    type="button"
                    disabled={!ready}
                    className={button}
                    onClick={() => setPending({ kind: "delete", index })}
                    aria-label={"Excluir plano " + (index + 1)}
                  >
                    Excluir
                  </button>
                </div>
              </li>
            ))}
          </ol>
          {pending && (
            <div
              role="group"
              aria-label="Confirmar ação na biblioteca"
              className="mt-3 border-l-2 border-[var(--vx-accent)] pl-3"
            >
              <p className="text-xs text-[var(--vx-ink)]">
                {pending.kind === "restore"
                  ? "Substituir o planejamento desta página pela cópia guardada?"
                  : pending.kind === "replace"
                    ? "Substituir a cópia guardada pelo planejamento atual?"
                    : "Excluir esta cópia local? O planejamento atual permanece."}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={button} onClick={confirm}>
                  Confirmar ação
                </button>
                <button type="button" className={button} onClick={() => setPending(null)}>
                  Cancelar ação
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {mode === "invalid" && (
        <>
          <p className="mt-2 text-xs text-[var(--vx-muted)]">
            Biblioteca incompatível. Nenhuma cópia foi restaurada.
          </p>
          <button type="button" className={button + " mt-2"} onClick={() => save([])}>
            Apagar biblioteca incompatível
          </button>
        </>
      )}
      {mode === "unavailable" && (
        <p className="mt-2 text-xs text-[var(--vx-muted)]">
          Armazenamento indisponível. Use o arquivo do projeto.
        </p>
      )}
      {notice && (
        <p role="status" className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
          {notice}
        </p>
      )}
    </section>
  );
}
