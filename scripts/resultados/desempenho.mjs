/**
 * Compara a página inicial de duas versões montadas, no mesmo computador e nas mesmas condições.
 *   node scripts/resultados/desempenho.mjs --antes http://127.0.0.1:8131 --depois http://127.0.0.1:8132 [--vezes 3]
 * Cache vazio, celular de 390 px, rede de 10 Mb/s com 60 ms e processador 4 vezes mais lento.
 */
import { writeFileSync } from "node:fs";
import { abrirNavegador, espera } from "./navegador.mjs";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const vezes = Number(arg("--vezes", 3));
const versoes = { antes: arg("--antes", ""), depois: arg("--depois", "") };
const meio = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const nav = await abrirNavegador();
const medidas = { antes: [], depois: [] };
const uma = async (url) => {
  const p = await nav.novaPagina({ largura: 390, altura: 844 });
  await p.s("Network.setCacheDisabled", { cacheDisabled: true });
  await p.s("Network.emulateNetworkConditions", {
    offline: false,
    latency: 60,
    downloadThroughput: 1_250_000,
    uploadThroughput: 625_000,
  });
  await p.s("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p.s("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__m = { lcp: 0, cls: 0, longas: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.longas += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });`,
  });
  await p.ir(`${url}/`);
  await espera(3500);
  const ler = () =>
    p.js(`(() => { const r = performance.getEntriesByType("resource").filter((x) => x.name.startsWith(location.origin)); const n = performance.getEntriesByType("navigation")[0]; const soma = (f) => Math.round(r.filter(f).reduce((s, x) => s + x.transferSize, 0) / 1024);
    return { lcp: Math.round(__m.lcp), cls: +__m.cls.toFixed(3), bloqueio: Math.round(__m.longas), html: Math.round(n.transferSize / 1024), pedidos: r.length, js: soma((x) => /\\.js/.test(x.name)), imagens: soma((x) => x.initiatorType === "img" || /\\.(webp|avif|jpe?g|png|svg)|midia/.test(x.name)), total: soma(() => true) + Math.round(n.transferSize / 1024), elementos: document.querySelectorAll("*").length, daGaleria: r.filter((x) => /\\/provas\\/|\\/galeria|resultados\\/midia/.test(x.name)).length, videos: r.filter((x) => /\\.mp4|\\/video/.test(x.name)).length }; })()`);
  const inicio = await ler();
  // Desce até o fim, como quem procura o rodapé.
  await p.js(
    `(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((ok) => setTimeout(ok, 60)); } })()`,
  );
  await espera(2500);
  const fim = await ler();
  const altura = await p.js(`document.documentElement.scrollHeight`);
  await p.fechar();
  return { inicio, fim, altura };
};
for (let i = 0; i < vezes; i++)
  for (const v of i % 2 ? ["depois", "antes"] : ["antes", "depois"])
    medidas[v].push(await uma(versoes[v]));
await nav.fechar();
const resumo = {};
for (const v of ["antes", "depois"]) {
  resumo[v] = { altura: meio(medidas[v].map((m) => m.altura)) };
  for (const f of ["inicio", "fim"])
    resumo[v][f] = Object.fromEntries(
      Object.keys(medidas[v][0][f]).map((k) => [k, meio(medidas[v].map((m) => m[f][k]))]),
    );
}
console.log(JSON.stringify(resumo, null, 1));
if (arg("--saida", ""))
  writeFileSync(arg("--saida", ""), JSON.stringify({ vezes, resumo, medidas }, null, 1));
process.exit(0);
