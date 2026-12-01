import { affiliateStorefrontHref } from "@/lib/affiliate-storefront-links";
import { useEffect, useState } from "react";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  HeartHandshake,
  Instagram,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";

const preparation = [
  {
    id: "contact",
    title: "Seus dados de contato",
    detail: "Nome completo, e-mail válido e telefone com DDD para contato da equipe.",
    Icon: Phone,
  },
  {
    id: "address",
    title: "Endereço completo",
    detail: "CEP, rua, número, bairro, cidade e estado, conforme o formulário.",
    Icon: MapPin,
  },
  {
    id: "instagram",
    title: "Seu Instagram",
    detail: "Nome de usuário e quantidade aproximada de seguidores.",
    Icon: Instagram,
  },
  {
    id: "tiktok",
    title: "TikTok, se você tiver",
    detail: "É opcional. Não impede que você apresente sua candidatura.",
    Icon: HeartHandshake,
  },
] as const;

type PreparationKey = "age" | "contact" | "address" | "instagram";

const checklistLabels: Record<PreparationKey, string> = {
  age: "Tenho 18 anos ou mais",
  contact: "Separei meus dados de contato",
  address: "Separei meu endereço com CEP e número",
  instagram: "Tenho meu Instagram e o número aproximado de seguidores",
};

function portableChecklist(prepared: Record<PreparationKey, boolean>) {
  const mark = (key: PreparationKey) => (prepared[key] ? "[x]" : "[ ]");
  return [
    "Vonix Hair — checklist de preparação para candidatura",
    `${mark("age")} Tenho 18 anos ou mais`,
    `${mark("contact")} Separei nome completo, e-mail válido e telefone com DDD`,
    `${mark("address")} Separei endereço completo, incluindo CEP e número`,
    `${mark("instagram")} Tenho meu Instagram e o número aproximado de seguidores`,
    "TikTok é opcional. Não preencha dados pessoais neste arquivo.",
    "Inscrição gratuita, sujeita à disponibilidade e análise individual. Não garante aprovação.",
    "Após envio confirmado, guarde o código privado de acompanhamento.",
    "Os marcadores são apenas um lembrete pessoal, sem validação ou envio à Vonix.",
  ].join("\n");
}

/**
 * Public, editorial-only guide. Checkbox state is kept in memory in this
 * component. No personal details, enrollment, network calls or storage.
 */
export function AffiliateApplicationPrep({
  recruitmentOpen = false,
  onSafePreview,
}: {
  recruitmentOpen?: boolean;
  onSafePreview?: (() => void) | undefined;
} = {}) {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [prepared, setPrepared] = useState<Record<PreparationKey, boolean>>({
    age: false,
    contact: false,
    address: false,
    instagram: false,
  });
  const preparedCount = Object.values(prepared).filter(Boolean).length;

  function togglePreparation(key: PreparationKey, checked: boolean) {
    setPrepared((previous) => ({ ...previous, [key]: checked }));
  }

  return (
    <aside
      aria-labelledby="vonix-c54-prep-title"
      className="mx-auto mb-12 max-w-5xl overflow-hidden rounded-[1.7rem] border border-[var(--vx-rule)] bg-[var(--vx-surface)] shadow-none"
      data-testid="affiliate-c54-preparation"
    >
      <div className="grid gap-6 bg-[var(--vx-paper-2)] px-6 py-7 sm:grid-cols-[1fr_auto] sm:items-end sm:px-9">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
            <ClipboardCheck aria-hidden="true" className="h-4 w-4" />
            Antes de começar
          </p>
          <h3
            id="vonix-c54-prep-title"
            className="mt-3 font-display text-3xl leading-tight text-[var(--vx-ink)] sm:text-4xl"
          >
            Sua candidatura pode ser simples.
          </h3>
          <p className="mt-3 max-w-2xl text-sm leading-[1.8] text-[var(--vx-ink)]">
            Deixe essas informações por perto e preencha o formulário com tranquilidade. Não é
            necessário criar um portfólio só para se candidatar.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)]/85 px-4 py-2 text-xs font-semibold text-[var(--vx-ink)] sm:self-end">
          <Check aria-hidden="true" className="h-4 w-4" />
          Inscrição gratuita
        </span>
      </div>

      <div
        data-testid="affiliate-c88-preparation-progress"
        className="border-b border-[var(--vx-rule)] bg-[var(--vx-surface)] px-6 py-6 sm:px-9"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
              Minha preparação
            </p>
            <p
              className="mt-1 text-sm font-semibold text-[var(--vx-ink)]"
              aria-live="polite"
              aria-atomic="true"
            >
              {preparedCount} de 4 itens organizados
            </p>
          </div>
          <span className="text-xs leading-relaxed text-[var(--vx-muted)]">
            Só para você · nada é enviado
          </span>
        </div>
        <progress
          aria-label="Itens preparados para a candidatura"
          value={preparedCount}
          max={4}
          className="mt-4 block h-2 w-full overflow-hidden rounded-full accent-[var(--vx-focus)]"
        />
        <label className="mt-5 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-3 text-sm font-medium text-[var(--vx-ink)]">
          <input
            type="checkbox"
            checked={prepared.age}
            disabled={!hydrated}
            onChange={(event) => togglePreparation("age", event.target.checked)}
            className="size-5 shrink-0 accent-[var(--vx-focus)]"
          />
          <span>{checklistLabels.age}</span>
        </label>
      </div>

      <ul className="grid gap-px bg-[var(--vx-paper)] sm:grid-cols-2">
        {preparation.map(({ id, title, detail, Icon }) => (
          <li key={id} className="flex min-w-0 items-start gap-4 bg-[var(--vx-surface)] p-5 sm:p-7">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--vx-paper)] text-[var(--vx-ink)]">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--vx-ink)]">{title}</p>
              <p className="mt-2 text-sm leading-[1.75] text-[var(--vx-muted)]">{detail}</p>
              {id !== "tiktok" && (
                <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold leading-snug text-[var(--vx-ink)]">
                  <input
                    type="checkbox"
                    checked={prepared[id]}
                    disabled={!hydrated}
                    onChange={(event) => togglePreparation(id, event.target.checked)}
                    className="size-5 shrink-0 accent-[var(--vx-focus)]"
                  />
                  <span>{checklistLabels[id]}</span>
                </label>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-start justify-between gap-4 bg-[var(--vx-surface)] px-6 py-5 sm:px-9">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--vx-ink)]" />
        <p className="max-w-3xl text-xs leading-[1.85] text-[var(--vx-ink)]">
          O cadastro não garante aprovação. Antes de enviar, confira os dados e leia a{" "}
          <a
            href={affiliateStorefrontHref("/politica-de-privacidade")}
            className="font-semibold underline decoration-[var(--vx-rule-strong)] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            Política de Privacidade
          </a>
          . Se concluir a candidatura, guarde o código de acompanhamento.
        </p>
        <AffiliateApplyLink
          recruitmentOpen={recruitmentOpen}
          onSafePreview={onSafePreview}
          data-testid="affiliate-c88-safe-next-step"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--vx-accent)] px-4 py-3 text-sm font-bold text-[var(--vx-on-accent)] transition-colors hover:bg-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
        >
          {recruitmentOpen ? "Conferir disponibilidade da inscrição" : "Abrir prévia segura"}
          <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
        </AffiliateApplyLink>
        {preparedCount === 4 && (
          <p
            role="status"
            className="w-full rounded-xl border border-[var(--vx-rule)] bg-[var(--vx-surface)] px-4 py-3 text-sm font-semibold text-[var(--vx-ink)]"
          >
            Sua lista de preparação está completa. Você pode seguir para o formulário quando estiver
            disponível.
          </p>
        )}
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(portableChecklist(prepared))}`}
          download="vonix-checklist-candidatura.txt"
          data-testid="affiliate-portable-preparation"
          className="inline-flex min-h-11 items-center text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
        >
          Baixar minha lista de preparação
        </a>
        {preparedCount > 0 && (
          <button
            type="button"
            onClick={() =>
              setPrepared({ age: false, contact: false, address: false, instagram: false })
            }
            className="min-h-11 text-xs font-bold text-[var(--vx-ink)] underline underline-offset-4 focus-visible:outline-2"
          >
            Limpar minha lista
          </button>
        )}
        <p className="w-full text-xs leading-relaxed text-[var(--vx-muted)]">
          Marcar os itens só organiza suas informações; não valida idade, não realiza candidatura
          nem garante aprovação. Os marcadores não são salvos pelo portal; se você baixar a lista,
          seu progresso estará apenas no arquivo.
        </p>
      </div>
    </aside>
  );
}
