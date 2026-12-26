import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { prepararMp4 } from "@/lib/mp4";
import { medidaDaImagem, mp4Toca, tipoReal } from "@/lib/resultados-painel.server";

const bytes = (t: string) => new Uint8Array(Buffer.from(t, "latin1"));
const video = new Uint8Array(readFileSync(join(__dirname, "fixtures/video-minimo.mp4")));
const texto = (b: Uint8Array) => Buffer.from(b).toString("latin1");

describe("mídia dos resultados", () => {
  it("reconhece o arquivo pelo conteúdo, não pelo nome", () => {
    expect(tipoReal(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
    expect(tipoReal(bytes("\x89PNG\r\n\x1a\n"))).toBe("image/png");
    expect(tipoReal(bytes("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(tipoReal(bytes("\0\0\0\x14ftypqt  "))).toBe("video/quicktime");
    expect(tipoReal(video)).toBe("video/mp4");
    for (const falso of ["<svg onload=alert(1)>", "GIF89a", "<html>", "\0\0\0\x14ftypheic", ""])
      expect(tipoReal(bytes(falso))).toBe("");
  });

  it("lê a medida escrita na imagem e não aceita imagem cortada", () => {
    expect(
      medidaDaImagem(bytes("\xff\xd8\xff\xe0\0\x04ab\xff\xc0\0\x11\x08\x01\x40\x01\x00\x03\0\0")),
    ).toEqual([256, 320]);
    expect(medidaDaImagem(bytes("\xff\xd8\xff"))).toBeNull();
  });

  it("prepara o MP4: índice no começo, sem dados do aparelho, com o mesmo conteúdo", () => {
    expect(texto(video)).toContain("SEGREDO");
    expect(mp4Toca(video)).toBe(false);
    const r = prepararMp4(video);
    if (!r.ok) throw new Error("devia aceitar");
    expect(texto(r.saida)).not.toMatch(/SEGREDO|udta|meta/);
    expect(mp4Toca(r.saida)).toBe(true);
    expect(r.duracao).toBeGreaterThan(300);
    const dados = (b: Uint8Array) => {
      const t = texto(b);
      const i = t.indexOf("mdat");
      return t.slice(i, i + new DataView(b.buffer, b.byteOffset).getUint32(i - 4) - 4);
    };
    expect(dados(r.saida)).toBe(dados(video));
    // Preparar de novo não estraga nada.
    const de2 = prepararMp4(r.saida);
    expect(de2.ok && texto(de2.saida)).toBe(texto(r.saida));
  });

  it("o que não toca em qualquer aparelho, ou está quebrado, vai para o conversor em vez de quebrar a tela", () => {
    const troca = (de: string, para: string) => bytes(texto(video).replaceAll(de, para));
    for (const b of [
      troca("avc1", "hvc1"),
      troca("isom", "qt  "),
      video.slice(0, video.length - 50),
      bytes("lixo"),
      new Uint8Array(0),
    ])
      expect(prepararMp4(b).ok).toBe(false);
  });
});
