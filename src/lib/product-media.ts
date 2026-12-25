import comVideo from "@/data/videos-dos-produtos.json";

/** Pedido do dono (24/12/2026): cada produto mostra só 2 fotos (fundo branco e benefícios) e 1 vídeo. */
export function productGalleryImagesFor(images: string[]) {
  return images.slice(0, 2);
}

/** O vídeo do produto fica em public/videos-produtos/<slug>.mp4, com a capa em .jpg ao lado. */
export function productGalleryVideosFor(slug: string) {
  if (!comVideo.includes(slug)) return undefined;
  return [{ id: slug, src: `/videos-produtos/${slug}.mp4`, poster: `/videos-produtos/${slug}.jpg` }];
}
