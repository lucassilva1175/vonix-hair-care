import {
  ArrowRight,
  BookOpen,
  Calculator,
  ClipboardCheck,
  CircleHelp,
  Film,
  PenLine,
  PackageOpen,
  Search,
} from "lucide-react";
import { AffiliateApplyLink } from "@/components/affiliate-apply-link";
import type { RecruitmentStatus } from "@/components/affiliate-editorial-hero";

export function AffiliateJourneyNav({
  status,
  onSafePreview,
  sourceLinked,
}: {
  status: RecruitmentStatus;
  onSafePreview: () => void;
  sourceLinked: boolean;
}) {
  const open = status === "open";
  const links = [
    ...(sourceLinked
      ? [{ href: "#avaliacoes-rapidas", label: "Avaliações de produtos", icon: BookOpen }, { href: "#vitrine-afiliadas", label: "Produtos e combos", icon: PackageOpen }]
      : []),
    { href: "#catalogo-em-video", label: "Vídeos do catálogo", icon: Film },
    { href: "#ganhos", label: "Condições e ganhos", icon: Calculator },
    { href: "#simular-comissoes", label: "Simular comissões", icon: Calculator },
    { href: "#estilos-criativos", label: "Ideias para criadoras", icon: PenLine },
    ...(sourceLinked
      ? [{ href: "#planejamento-criativo", label: "Planejar conteúdo", icon: PenLine }, { href: "#primeira-semana", label: "Minha primeira semana", icon: ClipboardCheck }]
      : []),
    { href: "#duvidas", label: "Dúvidas frequentes", icon: CircleHelp },
    { href: "/consultar-candidatura", label: "Consultar candidatura", icon: Search },
  ];
  return (
    <nav
      aria-label="Escolha sua próxima etapa"
      className="vx-journey-nav border-y border-[var(--vx-rule)] bg-[var(--vx-paper)] px-5 py-5 sm:py-7"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="font-display text-lg leading-tight text-[var(--vx-ink)] sm:text-2xl">
            O programa, no seu ritmo.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--vx-muted)] sm:text-sm">
            Conheça as condições, os produtos e a candidatura sem compromisso.
          </p>
          <div className="vx-journey-links mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:flex sm:flex-wrap">
            {links.map(({ href, label, icon: Icon }) => (
              <a
                key={href}
                href={href}
                className="flex min-h-11 min-w-0 items-center gap-2 border-b border-[var(--vx-rule)] py-2 text-sm font-semibold leading-snug text-[var(--vx-ink)] hover:border-[var(--vx-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--vx-focus)]"
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span>{label}</span>
              </a>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <AffiliateApplyLink
            recruitmentOpen={open}
            onSafePreview={onSafePreview}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--vx-accent)] px-5 py-3 text-sm font-bold text-[var(--vx-on-accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--vx-focus)]"
          >
            <ClipboardCheck aria-hidden="true" className="size-4 shrink-0" />
            {open ? "Ir para a candidatura" : "Explorar prévia segura"}
            <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </AffiliateApplyLink>
          <p className="mt-1.5 text-center text-xs text-[var(--vx-muted)]">
            {open
              ? "Envio sujeito à disponibilidade do programa."
              : "Sem envio ou armazenamento de dados."}
          </p>
        </div>
      </div>
    </nav>
  );
}
