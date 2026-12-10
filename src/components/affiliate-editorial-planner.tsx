import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, ClipboardCopy, Check, ArrowUpRight, Download } from "lucide-react";
import {
  buildEditorialPlan,
  editorialProfiles,
  type EditorialProfile,
  type EditorialSuggestion,
  type EditorialCadence,
  type EditorialFormat,
} from "@/lib/affiliate-editorial-plan";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import { AffiliateEditorialProjectActions } from "@/components/affiliate-editorial-project-actions";
import { AffiliateEditorialLibrary } from "@/components/affiliate-editorial-library";
import { AffiliateEditorialCalendar } from "@/components/affiliate-editorial-calendar";
import type { EditorialProject } from "@/lib/affiliate-editorial-project";
import { editorialWeekStart, editorialCalendarDates } from "@/lib/affiliate-editorial-calendar";
import {
  appendEditorialReferences,
  EDITORIAL_REFERENCE_LIMIT,
  editorialReferenceAvailability,
  resolveEditorialReferences,
} from "@/lib/affiliate-editorial-references";

export function AffiliateEditorialPlanner({
  recruitmentOpen = false,
  onSafePreview,
  referenceSlugs = [],
  onRemoveReference,
  onRestoreReferences,
  suggestion,
  onDismissSuggestion,
  onAddSuggestedReference,
}: {
  recruitmentOpen?: boolean;
  onSafePreview?: (() => void) | undefined;
  referenceSlugs?: readonly string[];
  onRemoveReference?: (slug: string) => void;
  onRestoreReferences?: (slugs: string[]) => void;
  suggestion?: EditorialSuggestion | null | undefined;
  onDismissSuggestion?: (() => void) | undefined;
  onAddSuggestedReference?: (slug: string) => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [profile, setProfile] = useState<EditorialProfile>("rotina");
  const [cadence, setCadence] = useState<EditorialCadence>(3);
  const [format, setFormat] = useState<EditorialFormat>("misto");
  const [done, setDone] = useState<string[]>([]);
  const [taskFilter, setTaskFilter] = useState<"all" | "pending" | "done">("all");
  const [monday, setMonday] = useState("");
  const [copy, setCopy] = useState<"idle" | "copying" | "copied" | "failed">("idle");
  const copyVersion = useRef(0);
  const copying = useRef(false);
  const plan = buildEditorialPlan(profile, cadence, format);
  const references = resolveEditorialReferences(referenceSlugs);
  const nextIdea = plan.entries.find((item) => !done.includes(item.day));
  const visibleIdeas = plan.entries.filter(
    (item) =>
      taskFilter === "all" ||
      (taskFilter === "done" ? done.includes(item.day) : !done.includes(item.day)),
  );
  const suggestedProfile = editorialProfiles.find((item) => item.id === suggestion?.profile);
  const suggestedReference = suggestion
    ? resolveEditorialReferences([suggestion.slug])[0]
    : undefined;
  const suggestedAlreadySaved = references.some((item) => item.slug === suggestedReference?.slug);
  const dated = editorialCalendarDates(profile, cadence, format, monday);
  const checklist = plan.entries.map((item) => {
    const date = dated.find((entry) => entry.day === item.day)?.date;
    return (
      (done.includes(item.day) ? "[x] " : "[ ] ") +
      (date ? date.split("-").reverse().join("/") + " · " : "") +
      item.day +
      ": " +
      item.title
    );
  });
  const copyText =
    appendEditorialReferences(plan.text, referenceSlugs) +
    "\n\nMINHA LISTA DE PREPARAÇÃO\n" +
    (dated.length ? "Semana de " + monday.split("-").reverse().join("/") + "\n" : "") +
    checklist.join("\n");
  // Changing catalog selections invalidates any previous clipboard feedback.
  const editorialProject: EditorialProject = {
    ...(editorialWeekStart(monday) !== null
      ? { version: 2 as const, weekStart: monday }
      : { version: 1 as const }),
    profile,
    cadence,
    format,
    done,
    references: references.map((item) => item.slug),
  };
  const referenceKey = references.map((item) => item.slug).join("|");
  const checklistKey = done.join("|");
  useEffect(() => {
    copyVersion.current++;
    if (!copying.current) setCopy("idle");
  }, [referenceKey, checklistKey, monday]);
  function change(update: () => void) {
    if (!ready) return;
    update();
    setTaskFilter("all");
    setDone([]);
    copyVersion.current++;
    if (!copying.current) setCopy("idle");
  }
  function restoreProject(project: EditorialProject) {
    if (!ready || !onRestoreReferences) return;
    setProfile(project.profile);
    setCadence(project.cadence);
    setFormat(project.format);
    setDone(project.done);
    setTaskFilter("all");
    setMonday(project.version === 2 ? project.weekStart : "");
    onRestoreReferences(project.references);
    copyVersion.current++;
    if (!copying.current) setCopy("idle");
    setDownloadError(false);
  }
  async function copyPlan() {
    if (!ready || copying.current) return;
    const version = ++copyVersion.current;
    copying.current = true;
    setCopy("copying");
    try {
      await navigator.clipboard.writeText(copyText);
      if (version === copyVersion.current) setCopy("copied");
    } catch {
      if (version === copyVersion.current) setCopy("failed");
    } finally {
      copying.current = false;
      if (version !== copyVersion.current) setCopy("idle");
    }
  }
  const [downloadError, setDownloadError] = useState(false);
  function downloadPlan() {
    if (!ready) return;
    setDownloadError(false);
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      url = URL.createObjectURL(new Blob([copyText], { type: "text/plain;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "meu-plano-editorial-vonix.txt";
      document.body.appendChild(anchor);
      anchor.click();
    } catch {
      setDownloadError(true);
    } finally {
      anchor?.remove();
      if (url) {
        const objectUrl = url;
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL?.(objectUrl);
          } catch {
            /* Restricted browsers may deny cleanup. */
          }
        }, 1000);
      }
    }
  }
  const control =
    "min-h-[44px] w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-3 py-2 text-sm font-semibold text-[var(--vx-ink)] focus-visible:outline-2";
  return (
    <section
      id="planejamento-criativo"
      aria-labelledby="editorial-planner-title"
      data-testid="affiliate-editorial-planner"
      data-interactive={ready ? "true" : "false"}
      className="scroll-mt-28 bg-[var(--vx-surface)] px-5 py-10 sm:py-16"
    >
      <div className="mx-auto max-w-6xl overflow-hidden rounded-[1.8rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none">
        <div className="grid gap-5 bg-[var(--vx-accent)] px-5 py-7 text-[var(--vx-on-accent)] sm:px-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold normal-case tracking-normal text-[var(--vx-on-accent)]/90">
              <CalendarDays aria-hidden="true" className="size-4" /> Estúdio de inspiração
            </p>
            <h2
              id="editorial-planner-title"
              className="mt-3 font-display text-3xl leading-tight sm:text-4xl"
            >
              Sua semana criativa, do seu jeito.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--vx-on-accent)]/90">
              Monte uma sequência de ideias de conteúdo com o ritmo que cabe na sua rotina. Não
              precisa comprar produtos nem ser afiliada aprovada para explorar.
            </p>
          </div>
          <span className="self-start rounded-full border border-[var(--vx-rule)]/40 px-4 py-2 text-xs font-semibold">
            Ferramenta opcional · gratuita
          </span>
        </div>
        <div className="p-5 sm:p-8">
          {suggestedProfile && suggestion && (
            <aside
              aria-label="Sugestão para meu planejamento"
              className="mb-5 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4 sm:p-5"
            >
              <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                Da sua inspiração para a prática
              </p>
              <h3 className="mt-1 font-display text-xl text-[var(--vx-ink)]">
                Começar com {suggestedProfile.label}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">
                Nada foi alterado automaticamente. Escolha se deseja usar este estilo ou guardar o
                produto como referência.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!ready || profile === suggestedProfile.id}
                  onClick={() => change(() => setProfile(suggestedProfile.id))}
                  className="min-h-11 rounded-xl bg-[var(--vx-accent)] px-4 text-xs font-bold text-[var(--vx-on-accent)] disabled:opacity-60 focus-visible:outline-2"
                >
                  {profile === suggestedProfile.id
                    ? "Estilo já selecionado"
                    : done.length
                      ? "Trocar estilo e reiniciar marcações"
                      : "Usar este estilo"}
                </button>
                {suggestedReference && onAddSuggestedReference && (
                  <button
                    type="button"
                    disabled={
                      !ready ||
                      suggestedAlreadySaved ||
                      references.length >= EDITORIAL_REFERENCE_LIMIT
                    }
                    onClick={() => onAddSuggestedReference(suggestedReference.slug)}
                    className="min-h-11 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 text-xs font-bold text-[var(--vx-ink)] disabled:opacity-60 focus-visible:outline-2"
                  >
                    {suggestedAlreadySaved
                      ? "Produto já nas referências"
                      : references.length >= EDITORIAL_REFERENCE_LIMIT
                        ? "Lista de referências cheia"
                        : "Salvar " + suggestedReference.name + " como referência"}
                  </button>
                )}
                {onDismissSuggestion && (
                  <button
                    type="button"
                    onClick={onDismissSuggestion}
                    className="min-h-11 px-3 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                  >
                    Dispensar sugestão
                  </button>
                )}
              </div>
              {suggestedReference && !suggestedReference.current && (
                <p className="mt-2 text-xs text-[var(--vx-muted)]">
                  Referência histórica: use apenas para pesquisa e confirme disponibilidade na loja.
                </p>
              )}
              {!suggestedReference && (
                <p className="mt-2 text-xs text-[var(--vx-muted)]">
                  A referência visual não faz parte da vitrine atual. O estilo continua disponível.
                </p>
              )}
            </aside>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-xs font-bold text-[var(--vx-ink)]">
              Meu estilo
              <select
                disabled={!ready}
                className={"mt-2 " + control}
                value={profile}
                onChange={(e) => change(() => setProfile(e.target.value as EditorialProfile))}
              >
                {editorialProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-[var(--vx-ink)]">
              Ideias por semana
              <select
                disabled={!ready}
                className={"mt-2 " + control}
                value={cadence}
                onChange={(e) =>
                  change(() => setCadence(Number(e.target.value) as EditorialCadence))
                }
              >
                {[2, 3, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} ideias
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-[var(--vx-ink)]">
              Formato preferido
              <select
                disabled={!ready}
                className={"mt-2 " + control}
                value={format}
                onChange={(e) => change(() => setFormat(e.target.value as EditorialFormat))}
              >
                <option value="misto">Alternar formatos</option>
                <option value="video">Vídeos curtos</option>
                <option value="foto">Fotos e carrosséis</option>
              </select>
            </label>
          </div>
          {!ready && (
            <p role="status" className="mt-4 text-xs font-semibold text-[var(--vx-muted)]">
              Preparando as opções interativas…
            </p>
          )}
          <p className="mt-5 text-xs text-[var(--vx-muted)]">
            As escolhas e marcações ficam nesta página. Você pode guardar uma cópia na biblioteca
            local, sem envio ao servidor. Alterar o plano reinicia a lista de preparação.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xl text-[var(--vx-ink)]">Minha sequência de ideias</h3>
            <span aria-live="polite" className="text-xs font-bold text-[var(--vx-muted)]">
              {done.length} de {plan.entries.length} ideias preparadas
            </span>
          </div>
          <progress
            value={done.length}
            max={plan.entries.length}
            aria-label="Ideias preparadas"
            className="mt-3 block h-2 w-full accent-[var(--vx-focus)]"
          />
          <div className="mt-5 rounded-2xl border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-4 sm:p-5">
            <p className="text-xs font-bold text-[var(--vx-muted)]">Seu próximo passo</p>
            <p className="mt-1 font-display text-xl text-[var(--vx-ink)]" aria-live="polite">
              {nextIdea
                ? nextIdea.day + " · " + nextIdea.title
                : "Todas as ideias foram preparadas"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">
              {nextIdea
                ? nextIdea.task
                : "Revise suas referências e os cuidados de publicação antes de gravar ou compartilhar."}
            </p>
          </div>
          <div
            role="group"
            aria-label="Filtrar ideias do planejamento"
            className="mt-4 flex flex-wrap gap-2"
          >
            {(
              [
                ["all", "Todas", plan.entries.length],
                ["pending", "A preparar", plan.entries.length - done.length],
                ["done", "Preparadas", done.length],
              ] as const
            ).map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                disabled={!ready}
                aria-pressed={taskFilter === value}
                onClick={() => setTaskFilter(value)}
                className="min-h-11 rounded-full border border-[var(--vx-rule)] px-4 text-xs font-bold text-[var(--vx-ink)] aria-pressed:bg-[var(--vx-accent)] aria-pressed:text-[var(--vx-on-accent)] focus-visible:outline-2 disabled:opacity-50"
              >
                {label} ({count})
              </button>
            ))}
          </div>
          {visibleIdeas.length === 0 && (
            <p
              role="status"
              className="mt-4 rounded-xl border border-[var(--vx-rule)] p-4 text-sm text-[var(--vx-muted)]"
            >
              {taskFilter === "done"
                ? "Nenhuma ideia preparada ainda."
                : "Não há ideias pendentes neste plano."}
            </p>
          )}
          <ol className="mt-5 grid gap-3 lg:grid-cols-2">
            {visibleIdeas.map((item) => (
              <li
                key={item.day}
                className="min-w-0 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold normal-case tracking-normal text-[var(--vx-muted)]">
                    {item.day}
                  </span>
                  <span className="rounded-full bg-[var(--vx-paper)] px-3 py-1 text-xs font-semibold text-[var(--vx-ink)]">
                    {item.format}
                  </span>
                </div>
                <h4 className="mt-3 font-display text-xl text-[var(--vx-ink)]">{item.title}</h4>
                <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--vx-ink)]">
                  “{item.opening}”
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--vx-muted)]">{item.task}</p>
                <p className="mt-3 rounded-lg bg-[var(--vx-surface)] p-3 text-xs leading-relaxed text-[var(--vx-muted)]">
                  <strong>Antes de publicar:</strong> {item.verify}
                </p>
                <label className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-3 text-sm font-semibold text-[var(--vx-ink)]">
                  <input
                    type="checkbox"
                    disabled={!ready}
                    aria-label={"Preparei esta ideia: " + item.title}
                    checked={done.includes(item.day)}
                    onChange={(e) =>
                      setDone((prev) =>
                        e.target.checked ? [...prev, item.day] : prev.filter((x) => x !== item.day),
                      )
                    }
                    className="size-5 shrink-0 accent-[var(--vx-focus)]"
                  />{" "}
                  Preparei esta ideia
                </label>
              </li>
            ))}
          </ol>
          {references.length > 0 && (
            <aside
              aria-label="Referências do seu planejamento"
              className="mt-6 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
            >
              <h3 className="font-display text-xl text-[var(--vx-ink)]">
                Seus produtos de referência
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
                {references.length}{" "}
                {references.length === 1 ? "referência selecionada" : "referências selecionadas"} na
                lista editorial. Seus links oficiais também entram na cópia do plano; não são
                recomendações de uso nem produtos recebidos.
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {references.map((item) => (
                  <li
                    key={item.slug}
                    className="rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3"
                  >
                    <a
                      href={affiliateStorefrontHref(item.href)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4"
                    >
                      {item.name} <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                    </a>
                    <p className="text-xs text-[var(--vx-muted)]">
                      {item.category}
                      {item.professional ? " · Uso exclusivamente profissional" : ""}
                      <span className="mt-1 block">
                        {editorialReferenceAvailability(item.slug)}
                      </span>
                    </p>
                    {onRemoveReference && (
                      <button
                        type="button"
                        disabled={!ready}
                        onClick={() => onRemoveReference(item.slug)}
                        aria-label={"Remover " + item.name + " das referências"}
                        className="mt-2 inline-flex min-h-11 items-center text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
                      >
                        Remover referência
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <a
                href="#vitrine-afiliadas"
                className="mt-3 inline-flex min-h-11 items-center text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4"
              >
                Editar minhas referências na vitrine
              </a>
            </aside>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!ready || copy === "copying"}
              onClick={() => void copyPlan()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--vx-accent)] px-5 text-sm font-bold text-[var(--vx-on-accent)] disabled:opacity-50"
            >
              <ClipboardCopy aria-hidden="true" className="size-4" />
              {copy === "copying" ? "Copiando plano..." : "Copiar meu plano editorial"}
            </button>
            <button
              type="button"
              disabled={!ready}
              onClick={downloadPlan}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--vx-rule)] px-5 text-sm font-bold text-[var(--vx-ink)] disabled:opacity-50"
            >
              <Download aria-hidden="true" className="size-4" />
              Baixar plano e checklist
            </button>
            <a
              href="#vitrine-afiliadas"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--vx-rule)] px-5 text-sm font-bold text-[var(--vx-ink)]"
            >
              Consultar produtos oficiais <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
            <button
              type="button"
              disabled={!ready || !done.length}
              onClick={() => setDone([])}
              className="min-h-[44px] px-3 text-sm font-semibold text-[var(--vx-ink)] underline disabled:opacity-50"
            >
              Limpar marcações
            </button>
          </div>
          <AffiliateEditorialCalendar
            ready={ready}
            profile={profile}
            cadence={cadence}
            format={format}
            references={referenceSlugs}
            monday={monday}
            done={done}
            onMondayChange={(value) => {
              if (value === monday) return;
              copyVersion.current++;
              if (!copying.current) setCopy("idle");
              setMonday(value);
              setDownloadError(false);
            }}
          />
          {onRestoreReferences && (
            <>
              <AffiliateEditorialLibrary
                ready={ready}
                project={editorialProject}
                onRestore={restoreProject}
              />
              <AffiliateEditorialProjectActions
                ready={ready}
                project={editorialProject}
                onRestore={restoreProject}
              />
            </>
          )}
          {downloadError && (
            <p role="status" className="mt-3 text-xs font-semibold text-[var(--vx-ink)]">
              Não foi possível iniciar o download. Copie seu plano editorial com as marcações do
              checklist.
            </p>
          )}
          {copy === "copied" && (
            <p
              role="status"
              className="mt-3 flex items-center gap-2 text-sm font-semibold text-[var(--vx-muted)]"
            >
              <Check aria-hidden="true" className="size-4" /> Plano copiado. Adapte ao seu estilo.
            </p>
          )}
          {copy === "failed" && (
            <div className="mt-3">
              <p role="status" className="text-xs font-semibold text-[var(--vx-ink)]">
                Selecione o plano e o checklist abaixo para copiar manualmente.
              </p>
              <textarea
                readOnly
                rows={9}
                value={copyText}
                aria-label="Plano editorial para copiar manualmente"
                onFocus={(e) => e.currentTarget.select()}
                className="mt-2 w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3 text-sm text-[var(--vx-ink)]"
              />
            </div>
          )}
          <div className="mt-7 border-t border-[var(--vx-rule)] pt-5">
            <p className="text-xs leading-relaxed text-[var(--vx-muted)]">
              Isto é inspiração editorial, não campanha contratada, condição de seleção ou promessa
              de ganhos. Use apenas materiais autorizados e experiências verdadeiras. Identifique
              publicidade quando houver parceria.
            </p>
            <AffiliateApplyLink
              recruitmentOpen={recruitmentOpen}
              onSafePreview={onSafePreview}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-[var(--vx-ink)] underline underline-offset-4"
            >
              {recruitmentOpen ? "Apresentar meu perfil à Vonix" : "Conhecer a prévia sem envio"}{" "}
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </AffiliateApplyLink>
          </div>
        </div>
      </div>
    </section>
  );
}
