/**
 * Massa de teste: publicações inventadas, com imagens de teste geradas aqui. Só entra no banco local, nunca na loja.
 *   PGLITE_DIR=<pasta> node scripts/resultados/massa.mjs --dados <pasta fora do projeto> [--quantas 12000]
 * Mede a volta completa pelos cursores, os filtros e os planos das consultas. São medidas de dados, não de entrega de vídeo:
 * as publicações repetem um punhado de arquivos.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createServer } from "vite";
import { abrirBanco } from "./banco-local.mjs";
import { fazerCopias } from "./midia.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const dados = resolve(arg("--dados", ""));
const quantas = Number(arg("--quantas", "12000"));
if (!process.argv.includes("--dados") || dados.startsWith(RAIZ))
  throw new Error("Diga uma pasta fora do projeto: --dados <pasta>");
const rodar = promisify(execFile);
mkdirSync(join(dados, "pg"), { recursive: true });
const { db, rpc } = await abrirBanco(join(dados, "pg"));

const vite = await createServer({
  root: RAIZ,
  configFile: false,
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
  resolve: { alias: { "@": join(RAIZ, "src") } },
});
const { catalogo, OBJETIVOS, TEXTURAS, produtosDaBusca, palavrasDe } =
  await vite.ssrLoadModule("/src/lib/resultados.ts");
await vite.close();

// 18 fotos e 6 vídeos de teste, com cores e a palavra TESTE.
const CORES = [
  "8a5a44",
  "c79a6b",
  "6b1e3a",
  "3f4a3c",
  "a2674f",
  "d9b99b",
  "54332a",
  "7f7063",
  "bf922f",
];
const fonte =
  process.platform === "win32"
    ? "C\\:/Windows/Fonts/georgia.ttf"
    : "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf";
const feitos = [];
await Promise.all(
  Array.from({ length: 4 }, async (_, fila) => {
    for (let i = fila; i < 24; i += 4) {
      const video = i >= 18;
      const deitado = i % 6 === 5;
      const [l, a] = deitado ? [1280, 720] : video ? [720, 1280] : [1000, 1250 + (i % 3) * 120];
      const pasta = join(dados, "gerados");
      mkdirSync(pasta, { recursive: true });
      const arquivo = join(pasta, `teste-${i}.${video ? "mp4" : "png"}`);
      const texto = `drawtext=fontfile='${fonte}':text='TESTE ${i + 1}':fontsize=${Math.round(l / 9)}:fontcolor=white:x=(w-tw)/2:y=(h-th)/2`;
      if (!existsSync(arquivo))
        await rodar(
          "ffmpeg",
          [
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            `gradients=s=${l}x${a}:c0=0x${CORES[i % 9]}:c1=0x${CORES[(i + 4) % 9]}:x0=0:y0=0:x1=${l}:y1=${a}:d=${video ? 6 : 1}:speed=0.02:r=24`,
            ...(video
              ? [
                  "-f",
                  "lavfi",
                  "-i",
                  "sine=frequency=330:duration=6",
                  "-vf",
                  texto,
                  "-c:v",
                  "libx264",
                  "-pix_fmt",
                  "yuv420p",
                  "-c:a",
                  "aac",
                  "-shortest",
                ]
              : ["-frames:v", "1", "-vf", texto]),
            arquivo,
          ],
          { windowsHide: true },
        );
      const f = await fazerCopias(
        arquivo,
        video ? "video" : "foto",
        join(dados, "arquivos/copias", `massa-${i}`),
      );
      feitos[i] = {
        formato: video ? "video" : "foto",
        largura: f.largura,
        altura: f.altura,
        duracao: f.duracao,
        versoes: f.copias.map((c) => ({
          nome: c.nome,
          caminho: `copias/massa-${i}/${c.nome}.${c.mime === "video/mp4" ? "mp4" : "webp"}`,
          mime: c.mime,
          largura: c.largura,
          altura: c.altura,
          bytes: c.bytes,
        })),
      };
    }
  }),
);

const jaTem = (
  await db.query(
    "select count(*)::int n from public.resultados_publicacoes where chave_origem like 'massa:%'",
  )
).rows[0].n;
const inicio = performance.now();
if (jaTem < quantas) {
  const slugs = catalogo.map((p) => p.slug);
  await db.exec("begin");
  await db.query(`insert into public.resultados_autorizacoes (referencia, situacao, obtida_em, responsavel, pessoas_retratadas, canais, nome_autorizado, direitos_revisados, validade)
    select 'massa de teste ' || i, 'valida', current_date - 10, 'Teste', 'Pessoa de teste', '{site}', i % 2 = 0, true, case when i % 5 = 0 then current_date + 20 end from generate_series(1, 200) i on conflict do nothing`);
  await db.query(
    `insert into public.resultados_autorias (chave, nome_interno, credito_publico, anonima) select 'massa-' || i, 'Pessoa de teste ' || i, 'Pessoa de Teste ' || i, i % 3 = 0 from generate_series(1, 800) i on conflict do nothing`,
  );
  // Cada comparação usa dois arquivos: 12.000 publicações dão mais arquivos do que publicações.
  await db.query(
    `insert into public.resultados_arquivos (checksum, formato, nome_original, tipo_real, bytes, largura, altura, duracao_ms, estado, versoes)
    select md5('massa' || i) || md5('m' || i), m ->> 'formato', 'massa-' || i, 'teste', 1000, (m ->> 'largura')::int, (m ->> 'altura')::int, (m ->> 'duracao')::int, 'pronto', m -> 'versoes'
    from generate_series(1, $2::int + $2::int / 10) i cross join lateral (select $1::jsonb -> case when i > $2 then i % 18 when i % 4 = 0 then 18 + (i / 4) % 6 else i % 18 end m) x on conflict do nothing`,
    [JSON.stringify(feitos), quantas],
  );
  // Os cálculos por linha ficam para o fim, de uma vez.
  await db.exec("set session_replication_role = replica");
  await db.query(
    `insert into public.resultados_publicacoes (chave_origem, formato, tipo, par_validado, par_prova, legenda, texto_alternativo, vinculo, autoria_id, autorizacao_id, situacao, permite_destaque, prioridade, publicado_em)
    select 'massa:' || i, case when i % 4 = 0 then 'video' else 'foto' end, case when i % 10 = 1 then 'comparacao' when i % 4 = 0 then 'aplicacao' when i % 25 = 7 then 'embalagem' when i % 25 = 9 then 'recebido' else 'resultado' end,
      i % 10 = 1, case when i % 10 = 1 then 'sequência de teste' else '' end, 'Publicação de teste número ' || i, 'Imagem de teste ' || i,
      (array['nenhum','nenhum','afiliada','recebido','afiliada_recebido'])[1 + i % 5], (select min(id) from public.resultados_autorias where chave like 'massa-%') + i % 800, (select min(id) from public.resultados_autorizacoes where referencia like 'massa de teste%') + i % 200,
      'publicado', i % 7 = 0, case when i % 97 = 0 then 50 else 0 end, now() - (i / 6) * interval '1 minute' from generate_series(1, $1::int) i on conflict do nothing`,
    [quantas],
  );
  await db.query(`insert into public.resultados_publicacao_arquivos (publicacao_id, arquivo_id, papel, ordem)
    select p.id, f.id, case when p.tipo = 'comparacao' then 'antes' else 'principal' end, 1 from public.resultados_publicacoes p join public.resultados_arquivos f on f.nome_original = replace(p.chave_origem, 'massa:', 'massa-') where p.chave_origem like 'massa:%' on conflict do nothing`);
  await db.query(
    `insert into public.resultados_publicacao_arquivos (publicacao_id, arquivo_id, papel, ordem)
    select p.id, f.id, 'depois', 2 from public.resultados_publicacoes p join public.resultados_arquivos f on f.nome_original = 'massa-' || ($1::int + 1 + substr(p.chave_origem, 7)::int / 10) where p.chave_origem like 'massa:%' and p.tipo = 'comparacao' on conflict do nothing`,
    [quantas],
  );
  for (const [passo, cada] of [
    [1, 1],
    [7, 4],
  ])
    await db.query(
      `insert into public.resultados_publicacao_produtos (publicacao_id, slug, uso, confirmado, ordem) select p.id, ($1::text[])[1 + (substr(p.chave_origem, 7)::int * $2::int) % $4::int], 'usado', substr(p.chave_origem, 7)::int % 11 <> 0, $2
      from public.resultados_publicacoes p where p.chave_origem like 'massa:%' and substr(p.chave_origem, 7)::int % $3::int = 0 on conflict do nothing`,
      [slugs, passo, cada, slugs.length],
    );
  for (const [grupo, valores, cada] of [
    ["origem", ["cliente", "profissional"], 1],
    ["objetivo", OBJETIVOS.map((o) => o.id), 2],
    ["textura", TEXTURAS.map((o) => o.id), 3],
  ])
    await db.query(
      `insert into public.resultados_publicacao_etiquetas (publicacao_id, grupo, valor) select p.id, $1, ($2::text[])[1 + (substr(p.chave_origem, 7)::int / $3::int) % $4::int]
      from public.resultados_publicacoes p where p.chave_origem like 'massa:%' and substr(p.chave_origem, 7)::int % $3::int = 0 on conflict do nothing`,
      [grupo, valores, cada, valores.length],
    );
  await db.query(
    `insert into public.resultados_publicacao_etiquetas (publicacao_id, grupo, valor) select id, 'origem', 'afiliada' from public.resultados_publicacoes where chave_origem like 'massa:%' and vinculo like 'afiliada%' on conflict do nothing`,
  );
  await db.exec("set session_replication_role = origin");
  await db.query(
    "select public.resultados_recalcula(array(select id from public.resultados_publicacoes where chave_origem like 'massa:%'))",
  );
  await db.exec("commit");
  await db.exec("vacuum analyze");
}
const carga = Math.round(performance.now() - inicio);

const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const p95 = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.95)];
const ms = (n) => Math.round(n * 10) / 10;
const percorrer = async (p) => {
  const vistos = new Set();
  const tempos = [];
  let cursor = null;
  let total = null;
  let itens = 0;
  let maior = 0;
  do {
    const t = performance.now();
    const r = await rpc("resultados_lista", { limite: 24, ...p, cursor, contar: !cursor });
    tempos.push(performance.now() - t);
    total ??= r.total;
    itens += r.itens.length;
    maior = Math.max(maior, JSON.stringify(r).length);
    for (const i of r.itens) vistos.add(i.id);
    cursor = r.proximo;
  } while (cursor);
  return {
    total,
    itens,
    unicos: vistos.size,
    paginas: tempos.length,
    fecha: total === itens && itens === vistos.size,
    primeiraMs: ms(tempos[0]),
    medianaMs: ms(mediana(tempos)),
    p95Ms: ms(p95(tempos)),
    maiorRespostaKB: Math.round(maior / 102.4) / 10,
  };
};
const esperado = (await db.query("select count(*)::int n from public.resultados_aptas")).rows[0].n;
const busca = (t) => ({ palavras: palavrasDe(t), slugs: produtosDaBusca(t) });
const voltas = {
  "tudo, em destaque": await percorrer({ ordem: "destaque" }),
  "tudo, mais recentes": await percorrer({ ordem: "recentes" }),
  "vídeos da Fio de Luz": await percorrer({
    formato: "video",
    produtos: ["progressiva-fio-de-luz"],
  }),
  "antes e depois, ondulado": await percorrer({ par: true, texturas: ["ondulado"] }),
  "afiliadas, brilho ou nutrição": await percorrer({
    origens: ["afiliada"],
    objetivos: ["brilho", "nutricao"],
  }),
  "busca 'fio de luz'": await percorrer(busca("fio de luz")),
  "busca 'botox vonix' em vídeo": await percorrer({ ...busca("botox vonix"), formato: "video" }),
  "busca sem resultado": await percorrer(busca("xyzabc")),
};
const cada = {};
for (const [nome, fn, p] of [
  ["início", "resultados_inicio", {}],
  ["filtros", "resultados_filtros", {}],
  ["totais do painel", "resultados_adm_totais", {}],
  ["acervo do painel", "resultados_adm_lista", { limite: 40 }],
]) {
  const t = performance.now();
  await rpc(fn, p);
  cada[nome] = ms(performance.now() - t);
}
const plano = async (sql) =>
  (await db.query(`explain ${sql}`)).rows.map((r) => r["QUERY PLAN"]).join("\n");
const planos = {
  "página de destaque depois do cursor": await plano(
    "select id from public.resultados_aptas p where (prioridade, publicado_em, publico) < (0, now() - interval '1 day', 'z') order by prioridade desc, publicado_em desc, publico desc limit 25",
  ),
  "página de recentes depois do cursor": await plano(
    "select id from public.resultados_aptas p where (publicado_em, publico) < (now() - interval '1 day', 'z') order by publicado_em desc, publico desc limit 25",
  ),
  "por produto": await plano(
    "select publicacao_id from public.resultados_publicacao_produtos where confirmado and slug = 'progressiva-fio-de-luz'",
  ),
  "por texto": await plano(
    "select id from public.resultados_publicacoes where busca @@ 'cacheado:*'::tsquery",
  ),
};
const relatorio = {
  ambiente: `${cpus()[0].model.trim()}, ${Math.round(totalmem() / 2 ** 30)} GB, Postgres em WebAssembly (PGlite): mais lento que um banco de verdade`,
  publicacoesNoAr: esperado,
  arquivos: (await db.query("select count(*)::int n from public.resultados_arquivos")).rows[0].n,
  cargaMs: carga,
  voltas,
  consultasMs: cada,
  planos,
};
writeFileSync(join(dados, "relatorio-massa.json"), JSON.stringify(relatorio, null, 2));
const { planos: _, ...curto } = relatorio;
console.log(JSON.stringify(curto, null, 1));
if (Object.values(voltas).some((v) => !v.fecha) || voltas["tudo, em destaque"].total !== esperado)
  process.exitCode = 1;
await db.close();
