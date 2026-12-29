import depoimentos from "@/data/reviews.json";
import products from "@/data/products.json";
import raw from "@/data/provas-em-video.json";
import { foraDaVitrine, incluidosNosCombos, OUT_OF_STOCK } from "@/lib/store";

/**
 * A lista da grade antiga ("Queremos as suas fotos aqui"), na ordem em que aparece na página inicial.
 * Usada pela grade antiga e pelo inventário que leva esse acervo para a galeria nova (scripts/resultados/legado.mjs).
 */

/** Fotos de salão que saíram da galeria do combo (só 2 fotos por produto) e continuam nesta grade. */
const FOTOS_DE_SALAO: Record<string, string[]> = {
  "combo-fio-de-luz-shampoo-anti-residuo": [3, 4, 5, 6, 7, 8].map(
    (n) => `/images/products/combo-fio-de-luz-shampoo-anti-residuo-${n}.jpg`,
  ),
  "combo-botox-vonix-anti-residuo": [],
};

type Prova = { id: string; src: string; poster: string; slugs: string[] };
/** `grupo`: combo de onde a foto veio. `slug`: para onde o toque leva. Os dois podem ser diferentes. */
export type ItemLegado =
  | { tipo: "foto"; id: string; thumb: string; slug: string; nome: string; grupo?: string }
  | { tipo: "video"; id: string; src: string; poster: string; slugs?: string[] };
type Item = ItemLegado;

/** Vídeos de quem usa, sem os da criadora com contrato encerrado (Banana e Mel). */
const provas = (raw as Prova[]).filter(
  (v) =>
    !v.slugs.includes("kit-banana-e-mel") &&
    !(v.slugs.length > 0 && v.slugs.every((s) => OUT_OF_STOCK.has(s))),
);
type Dep = {
  slug: string;
  author: string;
  media?: { type: "video" | "image"; src: string; poster?: string };
};
const dep = depoimentos as Dep[];
/** Depoimentos de cabeleireiras do Botox Vonix entram no meio dos vídeos (3 vídeos) e das fotos (1 foto). */
const depVideos: Prova[] = dep
  .filter((d) => d.media?.type === "video")
  .map((d, i) => ({
    id: `dep-${i}`,
    src: d.media!.src,
    poster: d.media!.poster ?? "",
    slugs: [d.slug],
  }));
const depFotos = dep.filter((d) => d.media?.type === "image");
const videos: Prova[] = (() => {
  const out = [...provas];
  depVideos.forEach((d, i) => out.splice(Math.min(out.length, 2 + i * 9), 0, d));
  return out;
})();

const nomeDoArquivo = (src: string) =>
  src.slice(src.lastIndexOf("/") + 1).replace(/(-480)?\.[a-z0-9]+$/i, "");
/**
 * Mesma chave no inventário e no banco: é por ela que uma retirada também vale na grade antiga.
 * Vem do nome do arquivo, e não da posição, para não mudar quando a ordem das fotos mudar.
 */
export const chaveLegada = (it: ItemLegado) =>
  it.tipo === "foto"
    ? `legado:foto:${it.grupo ?? "depoimento"}:${nomeDoArquivo(it.thumb)}`
    : `legado:video:${nomeDoArquivo(it.src)}`;

export function itensDaGaleriaAntiga(): ItemLegado[] {
  const fotos: Item[] = [];
  for (const p of products as { slug: string; name: string; images: string[] }[]) {
    if (!p.slug.startsWith("combo-")) continue;
    // Combo fora da vitrine: a foto continua aqui e o toque abre o primeiro produto dele.
    const destino = foraDaVitrine(p.slug)
      ? ([...incluidosNosCombos([p.slug])][0] ?? p.slug)
      : p.slug;
    // Se o produto de destino também saiu da vitrine (ex.: Botox Line com formol, 14/12/2026), a foto sai junto.
    if (foraDaVitrine(destino)) continue;
    (FOTOS_DE_SALAO[p.slug] ?? p.images.slice(1).filter((i) => !i.includes("-foto-segunda"))).forEach((img, i) => {
      fotos.push({
        tipo: "foto",
        id: `${p.slug}-${i}`,
        thumb: img.replace(/\.jpg$/, "-480.webp"),
        slug: destino,
        nome: p.name,
        grupo: p.slug,
      });
    });
  }
  // Uma foto de cada combo por vez (para os combos não ficarem juntos); depois uma foto e um vídeo, alternados desde o início.
  const porCombo = new Map<string, Item[]>();
  fotos.forEach((f) =>
    porCombo.set((f as { grupo: string }).grupo, [
      ...(porCombo.get((f as { grupo: string }).grupo) ?? []),
      f,
    ]),
  );
  const rodadas: Item[] = [];
  for (let r = 0; ; r++) {
    let alguma = false;
    for (const lista of porCombo.values())
      if (lista[r]) {
        rodadas.push(lista[r]!);
        alguma = true;
      }
    if (!alguma) break;
  }
  // Um vídeo depois de cada foto (foto, vídeo, foto, vídeo...), desde o início da grade, até acabarem os vídeos.
  depFotos.forEach((d, i) =>
    rodadas.splice(Math.min(rodadas.length, 5 + i * 20), 0, {
      tipo: "foto",
      id: `dep-foto-${i}`,
      thumb: d.media!.src,
      slug: d.slug,
      nome: "Botox Vonix",
    }),
  );
  const out: Item[] = [];
  let v = 0;
  rodadas.forEach((f) => {
    out.push(f);
    if (v < videos.length) {
      const vid = videos[v++]!;
      out.push({ tipo: "video", id: vid.id, src: vid.src, poster: vid.poster, slugs: vid.slugs });
    }
  });
  while (v < videos.length) {
    const vid = videos[v++]!;
    out.push({ tipo: "video", id: vid.id, src: vid.src, poster: vid.poster, slugs: vid.slugs });
  }
  return out;
}
