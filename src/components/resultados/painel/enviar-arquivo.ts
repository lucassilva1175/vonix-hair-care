import { prepararMp4 } from "@/lib/mp4";
import { type Envio, LIMITES } from "@/lib/resultados-painel";
import type { Pedir } from "./ligacao";

/**
 * Um arquivo, do computador até a pasta privada da galeria. As cópias que o site mostra são feitas aqui mesmo,
 * sem os dados escondidos do original (local, aparelho, data). O servidor confere os bytes no fim.
 */
export type Resultado = { id: number; estado: string; repetido: boolean; publicacoes: string[] };
export class FalhaNoEnvio extends Error {
  constructor(
    readonly codigo: string,
    readonly definitiva = false,
  ) {
    super(codigo);
  }
}

const LARGURAS = [320, 640, 960, 1600] as const;
const NOMES = { 320: "capa-320", 640: "capa-640", 960: "capa-960", 1600: "cheia" } as const;
type Copia = { nome: string; mime: string; corpo: Blob };

async function tipoDoArquivo(f: File): Promise<"foto" | "video" | null> {
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const t = (i: number) => String.fromCharCode(...b.subarray(i, i + 4));
  if (
    (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
    t(1).startsWith("PNG") ||
    (t(0) === "RIFF" && t(8) === "WEBP")
  )
    return "foto";
  return t(4) === "ftyp" ? "video" : null;
}
const desenhar = (fonte: CanvasImageSource, l: number, a: number, largura: number) => {
  const c = document.createElement("canvas");
  c.width = Math.min(largura, l);
  c.height = Math.max(1, Math.round((a * c.width) / l));
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(fonte, 0, 0, c.width, c.height);
  return c;
};
const paraBlob = (c: HTMLCanvasElement, mime: string) =>
  new Promise<Blob>((ok, erro) =>
    c.toBlob(
      (b) => (b && b.type === mime ? ok(b) : erro(new FalhaNoEnvio("arquivo_disfarcado", true))),
      mime,
      0.82,
    ),
  );
let sabeWebp: boolean | undefined;
/** Nem todo navegador grava WebP: nesse caso as cópias saem em JPEG. */
const formatoDasCopias = () => {
  sabeWebp ??= document
    .createElement("canvas")
    .toDataURL("image/webp")
    .startsWith("data:image/webp");
  return sabeWebp ? ("image/webp" as const) : ("image/jpeg" as const);
};

async function capas(
  fonte: CanvasImageSource,
  l: number,
  a: number,
  larguras: readonly (keyof typeof NOMES)[],
): Promise<Copia[]> {
  const mime = formatoDasCopias();
  const uteis = larguras.filter((w, i) => i === 0 || w === 1600 || larguras[i - 1]! < l);
  const r: Copia[] = [];
  for (const w of uteis)
    r.push({ nome: NOMES[w], mime, corpo: await paraBlob(desenhar(fonte, l, a, w), mime) });
  return r;
}

const quando = (e: EventTarget, evento: string, sinal: AbortSignal, limite = 20_000) =>
  new Promise<void>((ok, erro) => {
    const t = setTimeout(() => erro(new Error("demorou")), limite);
    e.addEventListener(
      evento,
      () => {
        clearTimeout(t);
        ok();
      },
      { once: true },
    );
    e.addEventListener(
      "error",
      () => {
        clearTimeout(t);
        erro(new Error("não abre"));
      },
      { once: true },
    );
    sinal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        erro(new DOMException("", "AbortError"));
      },
      { once: true },
    );
  });
async function capasDoVideo(video: Blob, sinal: AbortSignal) {
  const v = document.createElement("video");
  const url = URL.createObjectURL(video);
  try {
    v.muted = true;
    v.preload = "auto";
    v.playsInline = true;
    v.src = url;
    await quando(v, "loadeddata", sinal);
    if (!v.videoWidth || !(v.duration > 0)) throw new Error("sem imagem");
    // Um segundo adiante: o primeiro quadro costuma ser preto.
    const pronto = quando(v, "seeked", sinal);
    v.currentTime = Math.min(1, v.duration / 2);
    await pronto;
    return {
      copias: await capas(v, v.videoWidth, v.videoHeight, LARGURAS.slice(0, 3)),
      duracao: Math.round(v.duration * 1000),
    };
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

const subir = (
  url: string,
  corpo: Blob,
  mime: string,
  sinal: AbortSignal,
  andou: (bytes: number) => void,
) =>
  new Promise<void>((ok, erro) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("content-type", mime);
    x.setRequestHeader("x-upsert", "true");
    x.upload.onprogress = (e) => andou(e.loaded);
    x.onload = () => (x.status < 300 ? ok() : erro(new FalhaNoEnvio("pasta_falhou")));
    x.onerror = () => erro(new FalhaNoEnvio("pasta_falhou"));
    x.onabort = () => erro(new DOMException("", "AbortError"));
    sinal.addEventListener("abort", () => x.abort(), { once: true });
    x.send(corpo);
  });

export async function enviarArquivo(
  f: File,
  pedir: Pedir,
  sinal: AbortSignal,
  andar: (parte: number, etapa: string) => void,
): Promise<Resultado> {
  const parar = () => {
    if (sinal.aborted) throw new DOMException("", "AbortError");
  };
  andar(0, "Conferindo");
  const formato = await tipoDoArquivo(f);
  if (!formato) throw new FalhaNoEnvio("arquivo_disfarcado", true);
  if (f.size > (formato === "foto" ? LIMITES.fotoMB : LIMITES.videoMB) * 1048576)
    throw new FalhaNoEnvio("arquivo_grande", true);
  const bytes = await f.arrayBuffer();
  const checksum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  parar();

  let copias: Copia[] = [];
  let duracao = 0;
  let converter = false;
  if (formato === "foto") {
    const img = await createImageBitmap(f, { imageOrientation: "from-image" }).catch(() => {
      throw new FalhaNoEnvio("arquivo_disfarcado", true);
    });
    copias = await capas(img, img.width, img.height, LARGURAS);
    img.close();
  } else {
    const m = prepararMp4(new Uint8Array(bytes));
    try {
      if (!m.ok) throw new Error("precisa converter");
      const video = new Blob([m.saida], { type: "video/mp4" });
      const c = await capasDoVideo(video, sinal);
      duracao = c.duracao;
      copias = [...c.copias, { nome: "video", mime: "video/mp4", corpo: video }];
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      converter = true;
    }
    if (duracao > LIMITES.videoMin * 60_000) throw new FalhaNoEnvio("arquivo_grande", true);
  }
  parar();

  andar(0.05, "Enviando");
  const r = await pedir<Envio & { ok: boolean; erro?: string }>("preparar_envio", {
    checksum,
    formato,
    nome: f.name.slice(0, 200),
    bytes: f.size,
    mime: formatoDasCopias(),
  });
  if (!r.ok) throw new FalhaNoEnvio(r.erro ?? "banco_falhou", r.erro === "arquivo_retirado");
  // Já está na galeria, mesmo que com outro nome: não sobe de novo.
  if (!r.envios["original"])
    return { id: r.id, estado: r.estado, repetido: true, publicacoes: r.publicacoes };
  const partes: Copia[] = [
    { nome: "original", mime: f.type || "application/octet-stream", corpo: f },
    ...(converter ? [] : copias),
  ];
  const total = partes.reduce((s, p) => s + p.corpo.size, 0);
  let feito = 0;
  for (const p of partes) {
    parar();
    await subir(r.envios[p.nome]!, p.corpo, p.mime, sinal, (n) =>
      andar(0.05 + (0.9 * (feito + n)) / total, "Enviando"),
    );
    feito += p.corpo.size;
  }
  andar(0.97, "Conferindo");
  const fim = await pedir<{ ok: boolean; erro: string; estado: string; publicacoes: string[] }>(
    "terminar_envio",
    {
      id: r.id,
      duracao,
      converter,
      copias: converter ? [] : copias.map(({ nome, mime }) => ({ nome, mime })),
    },
  );
  if (fim.estado !== "pronto" && fim.estado !== "na_fila")
    throw new FalhaNoEnvio(fim.erro || "envio_incompleto", fim.estado === "recusado");
  return {
    id: r.id,
    estado: fim.estado,
    repetido: !r.novo && r.publicacoes.length > 0,
    publicacoes: r.publicacoes,
  };
}
