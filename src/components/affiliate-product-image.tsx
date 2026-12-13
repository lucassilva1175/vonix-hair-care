import { useState } from "react";
import { Images } from "lucide-react";
import { affiliateCatalogPhotoSources } from "@/lib/affiliate-catalog-photos";

export function AffiliateProductImage({ slug, className }: { slug: string; className: string }) {
  return <ProductImage key={slug} slug={slug} className={className} />;
}

function ProductImage({ slug, className }: { slug: string; className: string }) {
  const [attempt, setAttempt] = useState(0);
  const sources = affiliateCatalogPhotoSources(slug);
  const source = sources[attempt];
  return source ? (
    <img
      src={source}
      alt=""
      width={480}
      height={480}
      loading="lazy"
      decoding="async"
      onError={() => setAttempt((previous) => (previous === attempt ? previous + 1 : previous))}
      className={className}
    />
  ) : (
    <span
      aria-hidden="true"
      className={className + " grid place-items-center text-[var(--vx-muted)]"}
    >
      <Images className="size-6" />
    </span>
  );
}
