/**
 * Abre a versão de produção já montada (npm run build) neste computador, sem Cloudflare e sem publicar nada.
 *   node scripts/resultados/servir-build.mjs --pasta .output --porta 8130
 * As variáveis (SUPABASE_URL, RESULTADOS_REAIS...) vêm do ambiente, como no servidor de verdade.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { brotliCompressSync, constants } from "node:zlib";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const pasta = resolve(arg("--pasta", ".output"));
const porta = Number(arg("--porta", 8130));
const { default: loja } = await import(pathToFileURL(join(pasta, "server/index.mjs")));
const TIPOS = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain",
  ".xml": "application/xml",
  ".webmanifest": "application/manifest+json",
};
const doDisco = (caminho) => {
  const arquivo = normalize(join(pasta, "public", decodeURIComponent(caminho)));
  if (
    !arquivo.startsWith(join(pasta, "public")) ||
    !existsSync(arquivo) ||
    !statSync(arquivo).isFile()
  )
    return null;
  return new Response(readFileSync(arquivo), {
    headers: {
      "content-type": TIPOS[extname(arquivo).toLowerCase()] ?? "application/octet-stream",
    },
  });
};
const apertados = new Map();
const apertar = (chave, b) => {
  const pronto = chave && apertados.get(chave);
  if (pronto) return pronto;
  const c = brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
  if (chave) apertados.set(chave, c);
  return c;
};
const env = {
  ...process.env,
  ASSETS: {
    fetch: async (r) => doDisco(new URL(r.url ?? r).pathname) ?? new Response("", { status: 404 }),
  },
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${porta}`);
    const fixo = req.method === "GET" && url.pathname !== "/" ? doDisco(url.pathname) : null;
    const corpo = [];
    for await (const c of req) corpo.push(c);
    const pedido = new Request(url, {
      method: req.method,
      headers: Object.entries(req.headers).flatMap(([k, v]) =>
        Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]],
      ),
      ...(corpo.length ? { body: Buffer.concat(corpo) } : {}),
    });
    const r =
      fixo ??
      (await loja.fetch(pedido, env, {
        waitUntil: (p) => void Promise.resolve(p).catch(() => {}),
        passThroughOnException() {},
      }));
    let b = Buffer.from(await r.arrayBuffer());
    const h = Object.fromEntries(
      [...r.headers].filter(
        ([k]) => !/^(content-length|content-encoding|transfer-encoding)$/.test(k),
      ),
    );
    if (
      /text|javascript|json|svg|xml/.test(h["content-type"] ?? "") &&
      b.length > 1000 &&
      /br/.test(req.headers["accept-encoding"] ?? "")
    ) {
      b = apertar(fixo ? url.pathname : "", b);
      h["content-encoding"] = "br";
    }
    if (fixo) h["cache-control"] = "public, max-age=31536000, immutable";
    res.writeHead(r.status, { ...h, "content-length": b.length }).end(b);
  } catch (e) {
    console.error(String(e?.stack ?? e).slice(0, 600));
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(porta, "127.0.0.1", () => console.log(`Versão montada em http://127.0.0.1:${porta}`));
