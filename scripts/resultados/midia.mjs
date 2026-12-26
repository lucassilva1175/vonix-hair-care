/** Cópias que o site mostra, feitas com ffmpeg: sem os dados escondidos do arquivo (local, aparelho) e leves. */
import { createHash } from "node:crypto";
import { createReadStream, mkdirSync, statSync } from "node:fs";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

const rodar = promisify(execFile);
const FF = { maxBuffer: 20 << 20, windowsHide: true };
export const LARGURAS = [320, 640, 960];
export const LIMITES = { duracaoMs: 5 * 60_000 };

export const checksum = (arquivo) =>
  new Promise((ok, erro) => {
    const h = createHash("sha256");
    createReadStream(arquivo)
      .on("data", (c) => h.update(c))
      .on("error", erro)
      .on("end", () => ok(h.digest("hex")));
  });

export async function sondar(arquivo) {
  const { stdout } = await rodar(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,width,height,pix_fmt:stream_side_data=rotation:format=duration,format_name",
      "-of",
      "json",
      arquivo,
    ],
    FF,
  );
  const j = JSON.parse(stdout);
  const v = j.streams?.find((s) => s.codec_type === "video");
  if (!v) throw new Error("O arquivo não tem imagem.");
  const deLado = Math.abs(v.side_data_list?.find((d) => d.rotation)?.rotation ?? 0) % 180 === 90;
  const a = j.streams.find((s) => s.codec_type === "audio");
  return {
    largura: deLado ? v.height : v.width,
    altura: deLado ? v.width : v.height,
    video: v.codec_name,
    pixels: v.pix_fmt,
    audio: a?.codec_name ?? "",
    recipiente: j.format?.format_name ?? "",
    duracao: j.format?.duration ? Math.round(Number(j.format.duration) * 1000) : 0,
  };
}

/** @returns {Promise<{tipo:string,largura:number,altura:number,duracao:number|null,copias:{nome:string,arquivo:string,mime:string,largura:number,altura:number,bytes:number}[]}>} */
export async function fazerCopias(arquivo, formato, pasta) {
  mkdirSync(pasta, { recursive: true });
  const s = await sondar(arquivo);
  if (formato === "video" && !(s.duracao > 0))
    throw new Error("O vídeo não abre ou não tem duração.");
  if (formato === "video" && s.duracao > LIMITES.duracaoMs)
    throw new Error("O vídeo passa de 5 minutos.");
  const copias = [];
  const imagem = async (nome, largura, qualidade) => {
    const saida = join(pasta, `${nome}.webp`);
    // Quadro de 1 s adiante: o primeiro costuma ser preto.
    const antes = formato === "video" ? ["-ss", String(Math.min(1, s.duracao / 2000))] : [];
    await rodar(
      "ffmpeg",
      [
        "-v",
        "error",
        "-y",
        ...antes,
        "-i",
        arquivo,
        "-frames:v",
        "1",
        "-vf",
        `scale='min(${largura},iw)':-2`,
        "-map_metadata",
        "-1",
        "-c:v",
        "libwebp",
        "-quality",
        String(qualidade),
        saida,
      ],
      FF,
    );
    const d = await sondar(saida);
    copias.push({
      nome,
      arquivo: saida,
      mime: "image/webp",
      largura: d.largura,
      altura: d.altura,
      bytes: statSync(saida).size,
    });
  };
  for (const l of LARGURAS)
    if (l === LARGURAS[0] || l <= s.largura || (LARGURAS[LARGURAS.indexOf(l) - 1] ?? 0) < s.largura)
      await imagem(`capa-${l}`, l, 78);
  if (formato === "foto") await imagem("cheia", 1600, 82);
  else {
    const saida = join(pasta, "video.mp4");
    const toca =
      s.video === "h264" && s.pixels === "yuv420p" && (s.audio === "" || s.audio === "aac");
    await rodar(
      "ffmpeg",
      [
        "-v",
        "error",
        "-y",
        "-i",
        arquivo,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-movflags",
        "+faststart",
        ...(toca
          ? ["-c", "copy"]
          : [
              "-c:v",
              "libx264",
              "-preset",
              "veryfast",
              "-crf",
              "23",
              "-pix_fmt",
              "yuv420p",
              "-vf",
              "scale='if(gt(iw,ih),min(1920,iw),min(1080,iw))':-2",
              "-c:a",
              "aac",
              "-b:a",
              "128k",
            ]),
        saida,
      ],
      FF,
    );
    copias.push({
      nome: "video",
      arquivo: saida,
      mime: "video/mp4",
      largura: s.largura,
      altura: s.altura,
      bytes: statSync(saida).size,
    });
  }
  return {
    tipo:
      formato === "foto" ? `image/${s.video === "mjpeg" ? "jpeg" : s.video}` : `video/${s.video}`,
    largura: s.largura,
    altura: s.altura,
    duracao: formato === "video" ? s.duracao : null,
    copias,
  };
}
