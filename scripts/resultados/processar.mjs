/**
 * Converte os vídeos que o navegador não toca (MOV, HEVC) e refaz cópias que faltam. Precisa de ffmpeg neste computador.
 *
 *   node scripts/resultados/processar.mjs              (banco de teste)
 *   node scripts/resultados/processar.mjs --producao   (loja de verdade, com ok do dono)
 *
 * A fila mora no banco: se este programa cair no meio, o arquivo volta para a fila em 20 minutos. São até 5 tentativas,
 * cada vez mais espaçadas. Arquivo que não abre sai da fila com o motivo. O original nunca é alterado.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ligacao, publicarCopias } from "./api.mjs";
import { fazerCopias } from "./midia.mjs";

const api = ligacao({ producao: process.argv.includes("--producao") });
const pasta = mkdtempSync(join(tmpdir(), "vonix-resultados-"));
const conta = { prontos: 0, deNovo: 0, parados: 0 };
try {
  for (;;) {
    const t = await api.rpc("resultados_fila_pegar", {});
    if (!t?.ok) break;
    const daVez = join(pasta, String(t.id));
    mkdirSync(daVez);
    let definitivo = false;
    try {
      const original = join(daVez, "original");
      writeFileSync(original, await api.baixar(t.caminho));
      const feito = await fazerCopias(original, t.formato, join(daVez, "copias")).catch((e) => {
        definitivo = true;
        throw e;
      });
      const r = await publicarCopias(api, t.id, feito);
      if (!r.ok) throw new Error(r.erro ?? "O banco recusou o arquivo.");
      conta.prontos++;
      console.log(`Pronto: arquivo ${t.id}`);
    } catch (e) {
      const motivo = String(e.message).split("\n")[0].replaceAll(daVez, "").slice(0, 200);
      const r = await api.rpc("resultados_fila_falhou", { id: t.id, erro: motivo, definitivo });
      conta[r.estado === "falhou" ? "parados" : "deNovo"]++;
      console.log(
        `${r.estado === "falhou" ? "Parado" : "Fica para outra tentativa"}: arquivo ${t.id}: ${motivo}`,
      );
    }
    await rm(daVez, { recursive: true });
  }
} finally {
  await rm(pasta, { recursive: true });
}
console.log(
  `Terminou. Prontos: ${conta.prontos}. Para tentar de novo: ${conta.deNovo}. Parados: ${conta.parados}.`,
);
