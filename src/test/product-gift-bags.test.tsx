import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import catalog from "@/data/products.json";
import comVideo from "@/data/videos-dos-produtos.json";
import { ProductGallery } from "@/components/product-gallery";
import { productGalleryImagesFor, productGalleryVideosFor } from "@/lib/product-media";
import { thumb, webp } from "@/lib/images";
import { vitrine } from "@/lib/store";

afterEach(cleanup);

const noDisco = (src: string) => existsSync(resolve("public", src.slice(1)));
/** Tem formol: fica sem arte nova e sem vídeo até o dono decidir se ela continua no site. */
const SEM_ARTE_NOVA = new Set(["progressiva-diamond"]);

// 28/12/2026: o dono pediu uma foto nova em 2º lugar; a de benefícios passou a ser a 3ª.
describe("cada produto da vitrine: fundo branco, foto nova, benefícios e 1 vídeo", () => {
  it("mostra o fundo branco, a foto nova, os benefícios e o vídeo do próprio produto", () => {
    for (const p of vitrine) {
      const fotos = productGalleryImagesFor(p.images);
      expect(fotos, p.slug).toHaveLength(3);
      if (SEM_ARTE_NOVA.has(p.slug)) {
        expect(productGalleryVideosFor(p.slug)).toBeUndefined();
        continue;
      }
      expect(fotos).toEqual([
        `/images/products/${p.slug}-1-fundo-branco.jpg`,
        `/images/products/${p.slug}-foto-segunda.jpg`,
        `/images/products/${p.slug}-2-beneficios.jpg`,
      ]);
      expect(p.images).toEqual(fotos);
      expect(productGalleryVideosFor(p.slug)).toEqual([
        { id: p.slug, src: `/videos-produtos/${p.slug}.mp4`, poster: `/videos-produtos/${p.slug}.jpg` },
      ]);
    }
  });

  it("tem no disco as três versões de cada foto, o vídeo e a capa", () => {
    for (const p of vitrine)
      for (const src of productGalleryImagesFor(p.images))
        for (const f of [src, webp(src), thumb(src)]) expect(noDisco(f), f).toBe(true);
    for (const slug of comVideo) {
      expect(catalog.some((p) => p.slug === slug), slug).toBe(true);
      const [v] = productGalleryVideosFor(slug)!;
      expect(noDisco(v!.src), v!.src).toBe(true);
      expect(noDisco(v!.poster), v!.poster).toBe(true);
      // No celular o vídeo só baixa no toque, mas precisa continuar leve.
      expect(statSync(resolve("public", v!.src.slice(1))).size).toBeLessThan(9 * 1024 * 1024);
    }
  });

  it("nenhum produto, nem os que estão fora da vitrine, passa de 3 fotos na galeria", () => {
    for (const p of catalog) expect(productGalleryImagesFor(p.images).length).toBeLessThanOrEqual(3);
  });

  it("troca de foto para vídeo e volta com um clique", () => {
    const product = catalog.find((p) => p.slug === "progressiva-fio-de-luz")!;
    const videos = productGalleryVideosFor(product.slug)!;
    const { container } = render(<ProductGallery name={product.name} images={productGalleryImagesFor(product.images)} videos={videos} />);
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Ver imagem 2$/ }));
    expect(screen.getByRole("img", { name: product.name })).toHaveAttribute("src", webp(product.images[1]!));
    fireEvent.click(screen.getByRole("button", { name: /^Ver vídeo 1$/ }));
    expect(container.querySelector("video")).toHaveAttribute("src", videos[0]!.src);
    expect(container.querySelector("video")).toHaveAttribute("autoplay");
    fireEvent.click(screen.getByRole("button", { name: /^Ver imagem 1$/ }));
    expect(container.querySelector("video")).toBeNull();
  });
});

describe("a sacolinha saiu do site", () => {
  it("nenhuma tela usa foto da sacolinha nem promete a sacolinha", () => {
    const arquivos = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "test" ? [] : arquivos(join(dir, e.name))) : [join(dir, e.name)]));
    const comSacolinha = arquivos("src").filter((f) => /\.(tsx?|json|css)$/.test(f) && !f.endsWith("sacolinhas.json") && /sacolinha/i.test(readFileSync(f, "utf8")));
    expect(comSacolinha).toEqual([]);
  });
});
