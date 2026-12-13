import { isProOnly, vitrine as currentStorefront, vitrineCatalogo as vitrine } from "@/lib/store";

const currentSlugs = new Set(currentStorefront.map((item) => item.slug));
export function editorialReferenceAvailability(slug: string): string {
  return currentSlugs.has(slug) ? "Vitrine integrada · confirme estoque" : "Referência histórica · confirme disponibilidade";
}

export const EDITORIAL_REFERENCE_LIMIT = 6;
export function resolveEditorialReferences(slugs: readonly string[]) {
  const unique = [...new Set(slugs)].filter((slug) => slug !== "combo-perfume-e-serum");
  return unique
    .flatMap((slug) => {
      const item = vitrine.find((p) => p.slug === slug);
      return item
        ? [
            {
              slug: item.slug,
              name: item.name,
              category: item.categoryLabel,
              professional: isProOnly(item.slug),
              current: currentSlugs.has(item.slug),
              href: "/produto/" + item.slug,
            },
          ]
        : [];
    })
    .slice(0, EDITORIAL_REFERENCE_LIMIT);
}
export function toggleEditorialReference(slugs: readonly string[], slug: string) {
  const valid = resolveEditorialReferences(slugs).map((item) => item.slug);
  if (valid.includes(slug)) return valid.filter((item) => item !== slug);
  if (valid.length >= EDITORIAL_REFERENCE_LIMIT || !resolveEditorialReferences([slug]).length)
    return valid;
  return [...valid, slug];
}
export function appendEditorialReferences(plan: string, slugs: readonly string[]) {
  const references = resolveEditorialReferences(slugs);
  if (!references.length) return plan;
  return [
    plan,
    "MINHAS REFERÊNCIAS DO CATÁLOGO OFICIAL",
    ...references.map(
      (item) =>
        item.name +
        (item.professional ? " (uso exclusivamente profissional)" : "") +
        "\n" + editorialReferenceAvailability(item.slug) +
        "\nhttps://vonixhair.com" +
        item.href,
    ),
    "Referências para pesquisa editorial, não são produtos recebidos, pedidos ou kit de inscrição. Confira o rótulo, a disponibilidade na loja e as orientações oficiais; não simule uso. Consulte https://vonixhair.com/termos-de-uso antes de reutilizar mídias.",
  ].join("\n\n");
}

/** Reorder only the current, validated catalogue selection, retaining its limit. */
export function moveEditorialReference(slugs: readonly string[], slug: string, offset: -1 | 1) {
  const valid = resolveEditorialReferences(slugs).map((item) => item.slug);
  const index = valid.indexOf(slug);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= valid.length || (offset !== -1 && offset !== 1))
    return valid;
  const [item] = valid.splice(index, 1);
  valid.splice(target, 0, item!);
  return valid;
}
export function editorialReferenceDownload(slugs: readonly string[]) {
  if (!resolveEditorialReferences(slugs).length) return null;
  const text = appendEditorialReferences("VONIX HAIR · LISTA DE PESQUISA EDITORIAL", slugs);
  return {
    href: "data:text/plain;charset=utf-8," + encodeURIComponent(text),
    download: "vonix-referencias-oficiais.txt",
  };
}
