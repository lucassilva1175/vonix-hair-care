import { thumb, webp } from "@/lib/images";
import { getProduct } from "@/lib/store";

/** Only first-party catalog paths; never synthesize a different product's photo. */
export function affiliateCatalogPhotoSources(slug: string): string[] {
  const product = getProduct(slug);
  if (!product) return [];
  const official = product.images.filter((path) =>
    /^\/images\/products\/[a-z0-9-]+\.(?:jpe?g|webp|png)$/i.test(path),
  );
  const lead = official[0];
  if (!lead) return [];
  const originals = slug.startsWith("combo-") ? official : [lead];
  return [...new Set(originals.flatMap((src) => [thumb(src), webp(src), src]))];
}

/** A catalog lead photo may depict an individual item rather than the entire combo. */
export function affiliateCatalogShowsComboItem(slug: string): boolean {
  const lead = getProduct(slug)?.images[0];
  return slug.startsWith("combo-") && !!lead && !lead.startsWith("/images/products/" + slug + ".");
}
