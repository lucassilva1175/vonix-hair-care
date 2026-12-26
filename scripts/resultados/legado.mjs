/**
 * Leva a grade antiga da página inicial para a galeria "Resultados reais".
 *
 *   node scripts/resultados/legado.mjs --saida <pasta fora do projeto>              (simulação: só o inventário)
 *   node scripts/resultados/legado.mjs --saida <pasta> --gravar                     (banco de teste)
 *   node scripts/resultados/legado.mjs --saida <pasta> --gravar --producao          (loja de verdade, com ok do dono)
 *
 * Pode rodar de novo: a chave de origem e o conteúdo do arquivo impedem repetição. Nenhum original é apagado.
 * Tudo entra "em revisão": estar na grade antiga não prova autorização, nem que o produto foi usado.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { csv, ligacao, publicarCopias } from "./api.mjs";
import { checksum, fazerCopias, sondar } from "./midia.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const tem = (n) => process.argv.includes(n);
const arg = (n) => (tem(n) ? process.argv[process.argv.indexOf(n) + 1] : "");
const saida = arg("--saida") && resolve(arg("--saida"));
if (!saida) throw new Error("Diga onde guardar o relatório: --saida <pasta>");
if (saida.startsWith(RAIZ))
  throw new Error("O relatório não pode ficar dentro do projeto do site.");
mkdirSync(saida, { recursive: true });

const vite = await createServer({
  root: RAIZ,
  configFile: false,
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
  resolve: { alias: { "@": join(RAIZ, "src") } },
});
const { itensDaGaleriaAntiga, chaveLegada } = await vite.ssrLoadModule(
  "/src/lib/galeria-legada.ts",
);
const { getProduct, foraDaVitrine } = await vite.ssrLoadModule("/src/lib/store.ts");
const itens = itensDaGaleriaAntiga();
const { COLUNAS, escreverCsv } = await vite.ssrLoadModule("/src/lib/resultados-csv.ts");

const publico = (src) => join(RAIZ, "public", src);
const linhas = [];
const porChecksum = new Map();
const chaves = new Set();
for (const [i, it] of itens.entries()) {
  const original =
    it.tipo === "foto"
      ? ([it.thumb.replace(/-480\.webp$/, ".jpg"), it.thumb].find((s) => existsSync(publico(s))) ??
        it.thumb)
      : it.src;
  const capa = it.tipo === "foto" ? it.thumb : it.poster;
  const l = {
    ordem: i + 1,
    chave: chaveLegada(it),
    tipo: it.tipo,
    origem: it.grupo
      ? "fotos do combo"
      : it.id.startsWith("dep-")
        ? "depoimentos"
        : "vídeos de quem usa",
    grupo: it.grupo ?? "",
    arquivo: original,
    capa,
    existe: existsSync(publico(original)),
    capaExiste: !!capa && existsSync(publico(capa)),
    destino: it.tipo === "foto" ? `/produto/${it.slug}` : "",
    textoAntigo: it.tipo === "foto" ? `Cabeleireira com ${it.nome}` : "",
    sugeridos: it.tipo === "foto" ? [it.slug] : (it.slugs ?? []),
    bytes: 0,
    checksum: "",
    largura: 0,
    altura: 0,
    duracao: 0,
    codec: "",
    inconsistencias: [],
  };
  const nota = (t) => l.inconsistencias.push(t);
  if (chaves.has(l.chave)) nota("a mesma chave aparece mais de uma vez");
  chaves.add(l.chave);
  if (!l.existe) nota("arquivo não encontrado");
  else {
    l.bytes = statSync(publico(original)).size;
    l.checksum = await checksum(publico(original));
    const s = await sondar(publico(original)).catch(() => null);
    if (!s) nota("arquivo não abre");
    else
      Object.assign(l, {
        largura: s.largura,
        altura: s.altura,
        duracao: s.duracao,
        codec: [s.video, s.audio].filter(Boolean).join("+"),
      });
    if (porChecksum.has(l.checksum)) nota(`mesmo arquivo da linha ${porChecksum.get(l.checksum)}`);
    else porChecksum.set(l.checksum, l.ordem);
  }
  if (!l.capaExiste) nota("capa não encontrada");
  if (it.tipo === "foto") {
    if (it.grupo && it.grupo !== it.slug)
      nota(`descrita como o combo ${it.grupo}, mas leva ao produto ${it.slug}`);
    if (!getProduct(it.slug)) nota("o produto de destino saiu do catálogo");
  } else {
    if (!l.sugeridos.length) nota("vídeo sem produto indicado");
    for (const s of l.sugeridos)
      if (!getProduct(s)) nota(`produto ${s} saiu do catálogo`);
      else if (foraDaVitrine(s)) nota(`produto ${s} está fora da vitrine`);
  }
  linhas.push(l);
}
await vite.close();

const conta = (f) => linhas.filter(f).length;
const destinos = new Set(linhas.filter((l) => l.destino).map((l) => l.destino));
const resumo = {
  geradoEm: new Date().toISOString(),
  ocorrencias: linhas.length,
  fotos: conta((l) => l.tipo === "foto"),
  videos: conta((l) => l.tipo === "video"),
  destinosDistintos: destinos.size,
  arquivosUnicos: porChecksum.size,
  bytesUnicos: linhas
    .filter((l) => porChecksum.get(l.checksum) === l.ordem)
    .reduce((s, l) => s + l.bytes, 0),
  comInconsistencia: conta((l) => l.inconsistencias.length > 0),
  semArquivo: conta((l) => !l.existe),
};

const resultado = new Map();
if (tem("--gravar")) {
  const api = ligacao({ producao: tem("--producao") });
  const temp = mkdtempSync(join(tmpdir(), "resultados-"));
  const ator = { nome: "Importação da grade antiga", papel: "administrador" };
  const ids = new Map();
  for (const l of linhas) {
    if (!l.existe || !l.checksum || ids.has(l.checksum)) continue;
    const a = await api.rpc("resultados_adm_arquivo", {
      acao: "preparar",
      checksum: l.checksum,
      formato: l.tipo,
      nome: l.arquivo.split("/").pop(),
      bytes: l.bytes,
      caminho: `originais/${l.checksum}`,
      legado: l.arquivo,
      ator,
    });
    if (!a.ok) {
      resultado.set(l.ordem, { resultado: "erro", motivo: a.erro });
      continue;
    }
    ids.set(l.checksum, a.id);
    if (a.estado === "pronto") continue;
    try {
      await api.subir(`originais/${l.checksum}`, publico(l.arquivo), "application/octet-stream");
      await publicarCopias(
        api,
        a.id,
        await fazerCopias(publico(l.arquivo), l.tipo, join(temp, String(a.id))),
      );
    } catch (e) {
      await api.rpc("resultados_adm_arquivo", { acao: "falhar", id: a.id, erro: e.message });
    }
  }
  rmSync(temp, { recursive: true });
  // Mesmo arquivo em dois lugares: uma publicação só, com todos os lugares guardados.
  const principais = linhas.filter(
    (l) => !resultado.has(l.ordem) && (!l.checksum || porChecksum.get(l.checksum) === l.ordem),
  );
  const enviar = principais.map((l) => {
    const ocorrencias = linhas
      .filter((o) => o === l || (l.checksum && o.checksum === l.checksum))
      .map((o) => ({
        chave: o.chave,
        ordem: o.ordem,
        destino: o.destino,
        grupo: o.grupo,
        texto: o.textoAntigo,
        arquivo: o.arquivo,
      }));
    const produtos = [...new Set(ocorrencias.flatMap((o) => linhas[o.ordem - 1].sugeridos))].filter(
      (s) => /^[a-z0-9-]{1,120}$/.test(s),
    );
    return {
      linha: l.ordem,
      chave: l.chave,
      arquivos: ids.has(l.checksum) ? [{ id: ids.get(l.checksum), papel: "principal" }] : [],
      antigo: { ocorrencias, inconsistencias: l.inconsistencias },
      dados: {
        formato: l.tipo,
        tipo: "outro",
        produtos: produtos.map((slug) => ({ slug, uso: "usado", confirmado: false })),
      },
      pendencias: [
        "sem_autorizacao",
        "produto_a_confirmar",
        ...(l.existe ? [] : ["arquivo_nao_encontrado"]),
      ],
    };
  });
  const r = await api.rpc("resultados_adm_importar", {
    origem: "legado",
    nome: "Grade antiga da página inicial",
    simular: false,
    ator,
    linhas: enviar,
  });
  for (const x of r.linhas) resultado.set(x.linha, x);
  for (const l of linhas)
    if (!resultado.has(l.ordem)) {
      const p = resultado.get(porChecksum.get(l.checksum));
      resultado.set(l.ordem, {
        resultado: "vinculada",
        motivo: `mesmo arquivo da linha ${porChecksum.get(l.checksum)}`,
        id: p?.id,
      });
    }
  const totais = {};
  for (const x of resultado.values()) totais[x.resultado] = (totais[x.resultado] ?? 0) + 1;
  resumo.reconciliacao = {
    importacao: r.importacao,
    ...totais,
    soma: Object.values(totais).reduce((a, b) => a + b, 0),
    fecha: resultado.size === linhas.length,
    vinculosPreservados: enviar.reduce((s, e) => s + e.antigo.ocorrencias.length, 0),
    produtosParaConfirmar: enviar.reduce((s, e) => s + e.dados.produtos.length, 0),
  };
}

// Para quem não tem a chave do banco: envie os arquivos pelo painel e importe esta planilha (Importações).
writeFileSync(
  join(saida, "planilha-para-o-painel.csv"),
  escreverCsv([
    [...COLUNAS],
    ...linhas.map((l) => {
      const c = {
        chave_externa: l.chave,
        arquivo: l.checksum,
        tipo: "outro",
        produto_skus: l.sugeridos.filter((s) => getProduct(s)).join("|"),
      };
      return COLUNAS.map((k) => c[k] ?? "");
    }),
  ]),
);

const cab = [
  "ordem",
  "chave",
  "tipo",
  "origem",
  "grupo",
  "arquivo",
  "existe",
  "capa",
  "capa_existe",
  "destino_antigo",
  "texto_antigo",
  "produtos_sugeridos",
  "bytes",
  "largura",
  "altura",
  "duracao_ms",
  "codec",
  "checksum",
  "inconsistencias",
  "resultado",
  "motivo",
  "id_publico",
];
writeFileSync(
  join(saida, "inventario-grade-antiga.csv"),
  csv([
    cab,
    ...linhas.map((l) => {
      const r = resultado.get(l.ordem) ?? {};
      return [
        l.ordem,
        l.chave,
        l.tipo,
        l.origem,
        l.grupo,
        l.arquivo,
        l.existe ? "sim" : "não",
        l.capa,
        l.capaExiste ? "sim" : "não",
        l.destino,
        l.textoAntigo,
        l.sugeridos.join(" "),
        l.bytes,
        l.largura,
        l.altura,
        l.duracao || "",
        l.codec,
        l.checksum,
        l.inconsistencias.join(" | "),
        r.resultado ?? "simulação",
        r.motivo ?? "",
        r.id ?? "",
      ];
    }),
  ]),
);
writeFileSync(join(saida, "resumo-grade-antiga.json"), JSON.stringify(resumo, null, 2));
console.log(JSON.stringify(resumo, null, 2));
