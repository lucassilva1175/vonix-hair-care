import { useEffect, useState } from "react";
import { ClipboardList, Download } from "lucide-react";
import { AffiliateAcceptanceHandoff } from "@/components/affiliate-acceptance-handoff";

import {
  acceptanceGates,
  acceptancePreparationLabels,
  summarizeAcceptancePreparation,
  type AcceptancePreparation,
  buildAffiliateAcceptanceWorksheet,
  validReadinessTime,
  validReadinessMarker,
  readinessConfigurationChecks,
  type AffiliateReadiness,
} from "@/lib/affiliate-readiness-worksheet";

const nextAction: Record<string, string> = {
  database: "Confirme o projeto dedicado e seu isolamento do checkout com o responsável técnico.",
  migration: "Valide a migração de governança em ambiente controlado antes de atestá-la.",
  privacy: "Obtenha a aprovação da política de privacidade pelo responsável pela operação.",
  provider: "Confirme HTTPS, proxy e cabeçalhos privados no domínio oficial.",
  admin: "Revise a configuração de sessão administrativa com o proprietário.",
  totp: "Revise o acesso legado por autenticador somente se ele ainda for utilizado.",
  proxy: "Valide a origem confiável e a limitação de tráfego sem expor chaves.",
  encryption: "Confirme a configuração de criptografia no ambiente protegido.",
  resend: "Homologue remetente, worker e caixa de teste antes de processar notificações reais.",
  session_revocation:
    "Confirme a migração de revogação de sessões no banco dedicado e teste o encerramento de sessão antes de liberar inscrições.",
  launch: "Confira as permissões de abertura; não libere apenas para eliminar este aviso.",
};
export function AffiliateReadinessActions({ readiness }: { readiness: AffiliateReadiness }) {
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [preparation, setPreparation] = useState<AcceptancePreparation[]>([]);
  useEffect(() => {
    setPreparation([]);
    setDownloadFailed(false);
  }, [readiness]);
  const review = summarizeAcceptancePreparation(preparation);
  const worksheet = buildAffiliateAcceptanceWorksheet(readiness, preparation);
  function downloadWorksheet() {
    if (document.visibilityState === "hidden") return;
    setDownloadFailed(false);
    let url: string | undefined;
    let anchor: HTMLAnchorElement | undefined;
    try {
      url = URL.createObjectURL(new Blob([worksheet], { type: "text/plain;charset=utf-8" }));
      anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "vonix-roteiro-homologacao.txt";
      document.body.appendChild(anchor);
      anchor.click();
    } catch {
      setDownloadFailed(true);
    } finally {
      anchor?.remove();
      if (url) {
        const current = url;
        window.setTimeout(() => {
          try {
            URL.revokeObjectURL?.(current);
          } catch {
            // A restricted browser may refuse cleanup; never throw from a timer.
          }
        }, 1000);
      }
    }
  }
  const configuration = readinessConfigurationChecks(readiness);
  const unresolved = configuration.filter((check) => !check.ok);
  const priority = unresolved.filter(
    (check) => !["resend", "totp", "admin", "launch"].includes(check.id),
  );
  const configured = configuration.length - unresolved.length;
  return (
    <div
      data-testid="affiliate-readiness-actions"
      className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--vx-ink)]">Próximas ações de homologação</h3>
        <span className="text-xs font-semibold tabular-nums text-[var(--vx-muted)]">
          {configured} de {configuration.length} verificações de configuração positivas
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
        A abertura configurada e a saúde das consultas são verificações diferentes. Nenhum indicador
        confirma entrega de e-mail ou aceite operacional completo.
      </p>
      <div className="mt-3 rounded-lg border border-[var(--vx-rule)] p-3">
        <p className="text-xs font-semibold text-[var(--vx-ink)]">
          {readiness.recruitmentOpen
            ? "Inscrições habilitadas na configuração efetiva."
            : "Inscrições fechadas; preserve este estado durante a homologação."}
        </p>
        <p className="mt-2 text-xs text-[var(--vx-muted)]">Revisão consultada no servidor</p>
        {validReadinessMarker(readiness.releaseMarker) ? (
          <code className="mt-1 block break-all text-xs text-[var(--vx-ink)]">
            {readiness.releaseMarker}
          </code>
        ) : (
          <p role="status" className="mt-1 text-xs text-[var(--vx-warning)]">
            Revisão não confirmada. Atualize antes de vincular evidências.
          </p>
        )}
      </div>
      <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--vx-ink)]">
        {!readiness.databaseResponding && (
          <li className="rounded-lg bg-[var(--vx-surface)] p-3">
            <strong>Consulta ao banco não confirmada.</strong> Verifique a conexão e a resposta da
            RPC de totais antes de usar o painel.
          </li>
        )}
        {!readiness.governanceResponding && (
          <li className="rounded-lg bg-[var(--vx-surface)] p-3">
            <strong>Governança não confirmada.</strong> Verifique a RPC de retenção e a migração
            antes de executar ações sobre dados.
          </li>
        )}
        {[...priority, ...unresolved.filter((check) => !priority.includes(check))].map((check) => (
          <li key={check.id} className="rounded-lg bg-[var(--vx-surface)] p-3">
            <strong className="block">Pendência: {check.label}</strong>
            <span>
              {nextAction[check.id] ?? "Revise esta verificação com o responsável autorizado."}
            </span>
          </li>
        ))}
        {configuration.length > 0 &&
          !unresolved.length &&
          readiness.databaseResponding &&
          readiness.governanceResponding && (
            <li className="rounded-lg bg-[var(--vx-surface)] p-3">
              <strong>Configuração e consultas responderam.</strong> Execute o aceite controlado de
              candidatura, decisão, entrega de e-mail e conta da equipe antes de declarar a operação
              homologada.
            </li>
          )}
      </ul>
      <details className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-4">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-[var(--vx-ink)] focus-visible:outline-2">
          <ClipboardList aria-hidden="true" className="size-4 shrink-0" />
          Roteiro de aceite real
        </summary>
        <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
          Os itens abaixo ainda exigem evidência de uma execução autorizada. Este roteiro não altera
          o estado do programa, não envia mensagens e não certifica a operação.
        </p>
        {validReadinessTime(readiness.checkedAt) && (
          <p className="mt-2 text-xs text-[var(--vx-muted)]">
            Diagnóstico desta consulta: {new Date(readiness.checkedAt).toLocaleString("pt-BR")}
          </p>
        )}
        <div className="mt-4 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] p-3">
          <p className="text-xs font-bold text-[var(--vx-ink)]" aria-live="polite">
            {review.ready} de {acceptanceGates.length} itens prontos para testar · {review.blocked}{" "}
            com bloqueio
          </p>
          <progress
            aria-label="Preparação para homologação"
            value={review.ready}
            max={acceptanceGates.length}
            className="mt-2 block h-2 w-full accent-[var(--vx-focus)]"
          />
          <p className="mt-2 text-xs leading-relaxed text-[var(--vx-muted)]">
            Organize os próximos testes. As escolhas ficam nesta tela e no roteiro exportado, não
            certificam resultados, não são salvas no servidor e não abrem inscrições.
          </p>
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2">
          {acceptanceGates.map((gate, index) => (
            <li key={gate.title} className="min-w-0 rounded-lg border border-[var(--vx-rule)] p-3">
              <p className="text-xs font-bold text-[var(--vx-ink)]">
                {index + 1}. {gate.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)]">{gate.evidence}</p>
              <label className="mt-3 block text-xs font-semibold text-[var(--vx-ink)]">
                Preparação: {gate.title}
                <select
                  value={review.values[index]}
                  onChange={(event) => {
                    const value = event.currentTarget.value as AcceptancePreparation;
                    setPreparation((previous) =>
                      summarizeAcceptancePreparation(previous).values.map((item, position) =>
                        position === index ? value : item,
                      ),
                    );
                  }}
                  className="mt-1 block min-h-11 w-full rounded-lg border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-2 text-sm focus-visible:outline-2"
                >
                  {Object.entries(acceptancePreparationLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ol>
        <AffiliateAcceptanceHandoff readiness={readiness} preparation={preparation} onRestore={(values)=>{setPreparation(values);setDownloadFailed(false);}} />
        {review.ready + review.blocked > 0 && (
          <button
            type="button"
            onClick={() => {
              setPreparation([]);
              setDownloadFailed(false);
            }}
            className="mt-4 mr-3 min-h-11 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
          >
            Reiniciar preparação
          </button>
        )}
        <button
          type="button"
          onClick={downloadWorksheet}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--vx-rule)] px-4 py-2 text-xs font-bold text-[var(--vx-ink)] focus-visible:outline-2"
        >
          <Download aria-hidden="true" className="size-4" /> Baixar roteiro de homologação
        </button>
        {downloadFailed && (
          <label className="mt-3 block text-xs font-semibold text-[var(--vx-ink)]">
            Não foi possível baixar. Copie o roteiro:
            <textarea
              readOnly
              rows={8}
              value={worksheet}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-2 block w-full rounded-lg border border-[var(--vx-rule)] p-3"
            />
          </label>
        )}
      </details>
    </div>
  );
}
