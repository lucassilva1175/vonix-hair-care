import { CheckCircle2, ShieldCheck } from "lucide-react";

/**
 * Editorial credibility alongside the existing application introduction.
 * An official store PRODUCT photo, not an applicant portrait, an endorsed
 * creator or a promise that a product is provided to candidates.
 *
 * Hidden at small viewports so the actual application stays the priority.
 */
export function AffiliateApplicationEditorialArt() {
  return (
    <figure
      data-testid="affiliate-c115-form-editorial-art"
      className="relative isolate hidden min-h-[19rem] min-w-0 flex-col justify-between overflow-hidden rounded-[1.3rem] border border-[var(--vx-rule)] bg-[var(--vx-paper)] p-5 lg:flex"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -right-16 size-72 rounded-full border-[3rem] border-[var(--vx-rule)]/40"
      />
      <span className="relative z-10 inline-flex w-fit items-center gap-2 rounded-full border border-[var(--vx-rule)] bg-[var(--vx-surface)]/95 px-3 py-2 text-xs font-bold normal-case tracking-normal text-[var(--vx-ink)]">
        <ShieldCheck aria-hidden="true" className="size-4" />
        Catálogo oficial Vonix Hair
      </span>
      <picture className="pointer-events-none absolute inset-x-0 bottom-8 top-12 flex items-center justify-center">
        <source srcSet="/images/products/kit-cronograma-capilar.webp" type="image/webp" />
        <img
          data-testid="affiliate-c115-form-product-photo"
          src="/images/products/kit-cronograma-capilar.jpg"
          alt="Kit Cronograma Capilar do catálogo oficial Vonix Hair, foto de produto"
          width={640}
          height={640}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain px-9 py-4 drop-shadow-none"
        />
      </picture>
      <figcaption className="relative z-10 mt-auto rounded-2xl border border-[var(--vx-rule)]/80 bg-[var(--vx-surface)]/95 px-4 py-3 shadow-none ">
        <span className="flex items-center gap-2 text-xs font-bold text-[var(--vx-ink)]">
          <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />A candidatura é gratuita
        </span>
        <span className="mt-1.5 block text-xs leading-[1.6] text-[var(--vx-muted)]">
          Foto de produto à venda na loja, não de afiliada participante. A seleção é individual e
          não garante aprovação, kits ou remuneração.
        </span>
      </figcaption>
    </figure>
  );
}
