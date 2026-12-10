import { useEffect, useRef, useState } from "react";
import {
  parseStarterProject,
  serializeStarterProject,
  STARTER_PROJECT_STORAGE_KEY,
  type StarterProject,
} from "@/lib/affiliate-starter-project";

type Mode = "checking" | "off" | "available" | "on" | "invalid" | "unavailable";
export function AffiliateStarterLocalProgress({
  slug,
  completed,
  allowed,
  onRestore,
}: {
  slug: string;
  completed: Record<string, number[]>;
  allowed: readonly string[];
  onRestore: (project: StarterProject) => void;
}) {
  const [mode, setMode] = useState<Mode>("checking");
  const [notice, setNotice] = useState("");
  const observed = useRef<string | null>(null);
  const serialized = serializeStarterProject(slug, completed, allowed);
  const allowedRef = useRef(allowed);
  function inspect(raw: string | null): Mode {
    return raw === null
      ? "off"
      : parseStarterProject(raw, allowedRef.current)
        ? "available"
        : "invalid";
  }
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STARTER_PROJECT_STORAGE_KEY);
      observed.current = raw;
      setMode(inspect(raw));
    } catch {
      setMode("unavailable");
    }
  }, []);
  useEffect(() => {
    if (mode !== "on") return;
    try {
      const raw = window.localStorage.getItem(STARTER_PROJECT_STORAGE_KEY);
      if (raw !== observed.current) {
        observed.current = raw;
        setMode(inspect(raw));
        setNotice(
          "A cópia local mudou em outra aba. Seu plano nesta página foi preservado; escolha como continuar.",
        );
        return;
      }
      if (raw !== serialized) {
        window.localStorage.setItem(STARTER_PROJECT_STORAGE_KEY, serialized);
        observed.current = serialized;
      }
    } catch {
      setMode("unavailable");
      setNotice("Não foi possível salvar neste navegador. Guarde o arquivo de progresso.");
    }
  }, [mode, serialized]);
  function enable() {
    try {
      const raw = window.localStorage.getItem(STARTER_PROJECT_STORAGE_KEY);
      if (raw !== observed.current) {
        observed.current = raw;
        setMode(inspect(raw));
        setNotice("A cópia local mudou. Confira a opção antes de salvar.");
        return;
      }
      window.localStorage.setItem(STARTER_PROJECT_STORAGE_KEY, serialized);
      observed.current = serialized;
      setMode("on");
      setNotice("Salvamento local ativado neste navegador.");
    } catch {
      setMode("unavailable");
      setNotice("Não foi possível salvar neste navegador. Guarde o arquivo de progresso.");
    }
  }
  function resume() {
    try {
      const raw = window.localStorage.getItem(STARTER_PROJECT_STORAGE_KEY);
      const saved = raw === null ? null : parseStarterProject(raw, allowed);
      if (raw !== observed.current || !saved) {
        observed.current = raw;
        setMode(inspect(raw));
        setNotice("A cópia local mudou ou não é compatível. Seu plano atual foi preservado.");
        return;
      }
      onRestore(saved);
      setMode("on");
      setNotice("Plano local retomado. Salvamento local ativado.");
    } catch {
      setMode("unavailable");
      setNotice("Não foi possível ler a cópia local.");
    }
  }
  function forget() {
    try {
      const raw = window.localStorage.getItem(STARTER_PROJECT_STORAGE_KEY);
      if (raw !== observed.current) {
        observed.current = raw;
        setMode(inspect(raw));
        setNotice("A cópia mudou. Confirme novamente para apagar.");
        return;
      }
      window.localStorage.removeItem(STARTER_PROJECT_STORAGE_KEY);
      observed.current = null;
      setMode("off");
      setNotice("Cópia local apagada. As marcações desta página foram mantidas.");
    } catch {
      setMode("unavailable");
      setNotice(
        "Não foi possível apagar a cópia local. Use as configurações de dados do navegador.",
      );
    }
  }
  const button =
    "inline-flex min-h-11 items-center rounded-lg border border-[var(--vx-rule)] px-3 py-2 text-xs font-semibold text-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-[var(--vx-focus)]";
  return (
    <section
      aria-label="Salvamento local do plano"
      className="mt-5 border-t border-[var(--vx-rule)] pt-4"
    >
      <h4 className="text-sm font-semibold text-[var(--vx-ink)]">Lembrar neste navegador</h4>
      <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">
        Opcional. Apenas produto e marcações ficam neste dispositivo; não há conta, sincronização ou
        envio ao servidor.
      </p>
      {mode === "on" && (
        <p className="mt-2 text-xs font-semibold text-[var(--vx-ink)]">Salvamento local ativo</p>
      )}
      {mode === "available" && (
        <p className="mt-2 text-xs text-[var(--vx-muted)]">
          Existe uma cópia local. Retomar substitui as marcações desta página; salvar o plano atual
          substitui a cópia anterior.
        </p>
      )}
      {mode === "invalid" && (
        <p className="mt-2 text-xs text-[var(--vx-muted)]">
          A cópia local não é compatível com a vitrine atual. Nenhuma marcação foi aplicada.
        </p>
      )}
      {mode === "unavailable" && (
        <p className="mt-2 text-xs text-[var(--vx-muted)]">
          Armazenamento indisponível. Use a transferência por arquivo.
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {mode === "off" && (
          <button type="button" className={button} onClick={enable}>
            Ativar salvamento local
          </button>
        )}
        {mode === "available" && (
          <>
            <button type="button" className={button} onClick={resume}>
              Retomar plano local
            </button>
            <button type="button" className={button} onClick={enable}>
              Substituir cópia pelo plano atual
            </button>
          </>
        )}
        {(mode === "on" || mode === "available" || mode === "invalid") && (
          <button type="button" className={button} onClick={forget}>
            Apagar cópia local
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
          {notice}
        </p>
      )}
    </section>
  );
}
