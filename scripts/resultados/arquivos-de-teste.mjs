/** Cem arquivos inventados para testar a importação: desenhos de teste, sem nenhuma pessoa. */
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const rodar = promisify(execFile);
const ff = (...a) => rodar("ffmpeg", ["-v", "error", "-y", ...a], { windowsHide: true });
const cor = (i) => `0x${((i * 2654435761) >>> 8).toString(16).padStart(6, "0").slice(0, 6)}`;

export async function criarArquivos(pasta) {
  const p = (n) => join(resolve(pasta), n);
  mkdirSync(pasta, { recursive: true });
  const feitos = [];
  const tarefas = [];
  const foto = (i, ext) => {
    const n = `teste-foto-${String(i).padStart(3, "0")}.${ext}`;
    feitos.push({ nome: n, tipo: "foto" });
    tarefas.push([
      n,
      () =>
        ff(
          "-f",
          "lavfi",
          "-i",
          `color=c=${cor(i)}:s=${i % 3 ? "900x1200" : "1200x900"},drawgrid=w=${40 + i}:h=${60 + i}:t=6:c=white`,
          "-frames:v",
          "1",
          ...(ext === "webp" ? ["-c:v", "libwebp"] : []),
          p(n),
        ),
    ]);
  };
  for (let i = 1; i <= 71; i++) foto(i, i <= 31 ? "jpg" : i <= 51 ? "png" : "webp");
  const video = (n, i, ...resto) => {
    feitos.push({ nome: n, tipo: "video" });
    tarefas.push([
      n,
      () =>
        ff(
          "-f",
          "lavfi",
          "-i",
          `testsrc2=s=360x640:r=15:d=2,hue=h=${i * 17}`,
          "-f",
          "lavfi",
          "-i",
          `sine=f=${200 + i * 10}:d=2`,
          "-c:a",
          "aac",
          "-shortest",
          "-metadata",
          "comment=SEGREDO-DO-APARELHO",
          ...resto,
          p(n),
        ),
    ]);
  };
  const h264 = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"];
  for (let i = 1; i <= 18; i++) video(`teste-video-${String(i).padStart(2, "0")}.mp4`, i, ...h264);
  video("teste-celular-1.mov", 31, ...h264);
  video("teste-celular-2.mov", 32, ...h264);
  video(
    "teste-hevc.mp4",
    33,
    "-c:v",
    "libx265",
    "-preset",
    "ultrafast",
    "-x265-params",
    "log-level=none",
    "-pix_fmt",
    "yuv420p",
    "-tag:v",
    "hvc1",
  );
  const faltam = tarefas.filter(([n]) => !existsSync(p(n)));
  await Promise.all(
    [0, 1, 2].map(async (k) => {
      for (let i = k; i < faltam.length; i += 3) await faltam[i][1]();
    }),
  );
  // Foto com localização escondida, como sai do celular.
  const com = readFileSync(p("teste-foto-001.jpg"));
  if (!com.includes("LOCAL-SECRETO")) {
    const exif = Buffer.from("Exif\0\0LOCAL-SECRETO -19.9 -43.9");
    const seg = Buffer.concat([Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif]);
    writeFileSync(
      p("teste-foto-001.jpg"),
      Buffer.concat([com.subarray(0, 2), seg, com.subarray(2)]),
    );
  }
  for (let i = 1; i <= 4; i++) {
    const n = `teste-copia-${i}.jpg`;
    copyFileSync(p(`teste-foto-00${i + 1}.jpg`), p(n));
    feitos.push({ nome: n, tipo: "repetido", de: `teste-foto-00${i + 1}.jpg` });
  }
  const ruim = (n, corpo) => {
    writeFileSync(p(n), corpo);
    feitos.push({ nome: n, tipo: "invalido" });
  };
  ruim("teste-texto.jpg", "isto não é uma foto");
  ruim("teste-cortada.png", readFileSync(p("teste-foto-032.png")).subarray(0, 40));
  ruim("teste-gif.png", Buffer.from("GIF89a\x01\0\x01\0\0\0\0;", "binary"));
  ruim(
    "teste-grande.jpg",
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(26 * 1048576)]),
  );
  return feitos.map((f) => ({ ...f, caminho: p(f.nome) }));
}
