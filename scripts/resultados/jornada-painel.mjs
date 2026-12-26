/**
 * Prova do painel de ponta a ponta, num navegador de verdade, com banco de teste vazio.
 *   node scripts/resultados/jornada-painel.mjs --site http://127.0.0.1:8124 --banco http://127.0.0.1:54391 --pasta <pasta fora do projeto>
 * A senha é a do site local (PANEL_PASSWORD), lida da variável SENHA_TESTE.
 */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { criarArquivos } from "./arquivos-de-teste.mjs";
import { abrirNavegador, espera } from "./navegador.mjs";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const SITE = arg("--site", "http://127.0.0.1:8124");
const BANCO = arg("--banco", "http://127.0.0.1:54391");
const PASTA = resolve(arg("--pasta", ""));
const SENHA = process.env.SENHA_TESTE ?? "senha-de-teste-local";
for (const u of [SITE, BANCO])
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(`${u}/`))
    throw new Error("Esta prova só roda neste computador.");
mkdirSync(join(PASTA, "prints"), { recursive: true });
const FIO = "progressiva-fio-de-luz";

const arquivos = await criarArquivos(join(PASTA, "arquivos"));
assert.equal(arquivos.length, 100);
const nav = await abrirNavegador();
const p = await nav.novaPagina({ origem: SITE });
let feitas = 0;
const passo = async (nome, f) => {
  const t = Date.now();
  try {
    await f();
    feitas++;
    console.log(`ok      ${nome} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  } catch (e) {
    console.log(
      `FALHOU  ${nome}\n        ${String(e.message).split("\n").slice(0, 10).join("\n        ")}`,
    );
    await p.foto(join(PASTA, "prints", "falha.png")).catch(() => undefined);
    console.log(p.mensagens.slice(-5).join("\n").slice(0, 1500));
    await nav.fechar();
    process.exit(1);
  }
};
const foto = (nome, o) => p.foto(join(PASTA, "prints", `${nome}.png`), o);
const botao = (texto, raiz = "document") =>
  `[...${raiz}.querySelectorAll("button, a, summary, label")].find((e) => e.offsetParent !== null && !e.disabled && e.textContent.trim().startsWith(${JSON.stringify(texto)}))`;
const campo = (rotulo, raiz = "document") =>
  `[...${raiz}.querySelectorAll("label")].find((l) => l.offsetParent !== null && l.textContent.trim().startsWith(${JSON.stringify(rotulo)}))?.querySelector("input, select, textarea")`;
const JANELA = `[...document.querySelectorAll('[role="dialog"]')].at(-1)`;
const tela = async (nome) => {
  await p.clicar(botao(nome, `document.querySelector('nav[aria-label="Seções dos resultados"]')`));
};
const rpc = async (fn, d = {}) => {
  const r = await fetch(`${BANCO}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: "chave-de-teste-local", "content-type": "application/json" },
    body: JSON.stringify({ p: d }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.message);
  return j;
};
/** Chama o servidor direto, sem passar pela tela: é assim que alguém tentaria burlar o papel. */
const direto = (pg, cracha, acao, dados = {}) =>
  pg.js(
    `import("/src/lib/resultados-painel.functions.ts").then((m) => m.pedirAoPainel({ data: ${JSON.stringify({ cracha, acao, dados })} }))`,
  );
const cracha = (pg, k = "vonix-painel-entrada") =>
  pg.js(`localStorage.getItem(${JSON.stringify(k)})`);
const naCasa = (pg) =>
  pg.js(
    `[...document.querySelectorAll('[data-testid="resultados-inicio"] [data-resultado]')].map((e) => e.dataset.resultado)`,
  );
const casa = async () => {
  const pg = await nav.novaPagina({ origem: SITE });
  await pg.ir(`${SITE}/`);
  await pg.ate(
    `!!document.querySelector('[data-testid="resultados-inicio"]')`,
    "bloco da página inicial",
  );
  const r = await naCasa(pg);
  await pg.fechar();
  return r;
};
const status = async (caminho) => (await fetch(SITE + caminho)).status;
const entrar = async (pg, senha) => {
  await pg.ir(`${SITE}/admin/resultados`);
  await pg.ate(`!!document.querySelector('input[type="password"]')`, "tela de entrada");
  await pg.preencher(`document.querySelector('input[type="password"]')`, senha);
  await pg.clicar(botao("Entrar"));
};

await passo("entrada: senha errada não entra, a do painel entra como administrador", async () => {
  await entrar(p, "errada");
  await p.ate(`!!document.querySelector('[role="alert"]')`, "aviso de senha errada");
  await p.preencher(`document.querySelector('input[type="password"]')`, SENHA);
  await p.clicar(botao("Entrar"));
  await p.ate(`document.body.innerText.includes("Dono · Administrador")`, "painel aberto");
  assert.equal(
    await p.js(`document.querySelector('meta[name="robots"][content*="noindex"]') !== null`),
    true,
  );
  const antes = await rpc("resultados_adm_totais");
  assert.deepEqual(antes.publicacoes, {}, "o banco de teste precisa começar vazio");
});

const listaEnvio = `[...document.querySelectorAll("[data-envio]")]`;
const estados = () =>
  p.js(
    `Object.fromEntries(${listaEnvio}.map((e) => [e.dataset.envio, [e.dataset.estado, e.innerText.replace(/\\s+/g, " ")]]))`,
  );
const enviarTodos = async (limite) => {
  await p.anexar(
    `document.querySelector('input[type="file"][multiple]')`,
    arquivos.map((a) => a.caminho),
  );
  await p.ate(`${listaEnvio}.length === 100`, "100 na lista");
  return () =>
    p.ate(
      `${listaEnvio}.length === 100 && ${listaEnvio}.every((e) => !["fila", "indo"].includes(e.dataset.estado))`,
      "envio terminado",
      limite,
    );
};
await passo(
  "envio: 100 arquivos mistos, com queda da pasta no meio, repetindo só o que faltou",
  async () => {
    await tela("Importações");
    await p.clicar(botao("Só guardar"));
    const terminou = await enviarTodos(150_000);
    await p.ate(
      `${listaEnvio}.filter((e) => e.dataset.estado === "pronto").length >= 30`,
      "30 prontos",
      60_000,
    );
    assert.ok(
      (await p.js(`${listaEnvio}.filter((e) => e.dataset.estado === "indo").length`)) <= 3,
      "no máximo 3 por vez",
    );
    await fetch(`${BANCO}/_falhar?storage=1`);
    await p.ate(
      `${listaEnvio}.filter((e) => e.dataset.estado === "falhou").length >= 6`,
      "falhas aparecem",
      30_000,
    );
    await foto("01-envio-com-falha");
    await fetch(`${BANCO}/_falhar?storage=0`);
    await terminou();
    const comFalha = Object.values(await estados()).filter(([e]) => e === "falhou").length;
    await p.clicar(botao("Tentar de novo só o que faltou"));
    await p.ate(
      `${listaEnvio}.every((e) => !["fila", "indo"].includes(e.dataset.estado)) && !${botao("Tentar de novo só o que faltou")}`,
      "segunda volta",
      120_000,
    );
    const e = await estados();
    for (const a of arquivos) {
      const [estado, texto] = e[a.nome];
      if (a.tipo === "invalido") assert.equal(estado, "falhou", a.nome);
      else assert.equal(estado, "pronto", `${a.nome}: ${texto}`);
      if (/\.mov$|hevc/.test(a.nome)) assert.match(texto, /conversor/, a.nome);
    }
    assert.match(e["teste-grande.jpg"][1], /passa do limite/);
    assert.match(e["teste-texto.jpg"][1], /não é uma foto/);
    console.log(`        falharam na queda e voltaram: ${comFalha - 4}`);
    await foto("02-envio-pronto");
    const t = await rpc("resultados_adm_totais");
    assert.equal(
      Object.values(t.arquivos).reduce((a, b) => a + b, 0),
      92,
      "71 fotos + 21 vídeos; repetidos e inválidos não contam",
    );
    assert.deepEqual(t.arquivos, { pronto: 89, na_fila: 3 });
  },
);

await passo("cópias: sem local nem aparelho, vídeo com o índice no começo", async () => {
  const lista = await rpc("resultados_adm_arquivos", {
    nomes: ["teste-foto-001.jpg", "teste-video-01.mp4"],
  });
  for (const f of lista) {
    const { versoes, caminho } = await rpc("resultados_adm_arquivo", { acao: "ler", id: f.id });
    const ler = async (c) =>
      Buffer.from(
        await (
          await fetch(`${BANCO}/storage/v1/object/resultados/${c}`, {
            headers: { apikey: "chave-de-teste-local" },
          })
        ).arrayBuffer(),
      );
    assert.match(
      (await ler(caminho)).toString("latin1"),
      /SECRETO|SEGREDO/,
      "o original guardado fica como veio",
    );
    for (const v of versoes) {
      const b = await ler(v.caminho);
      assert.doesNotMatch(b.toString("latin1"), /SECRETO|SEGREDO|Exif/, v.nome);
      assert.equal(b.length, v.bytes);
      if (v.nome === "video")
        assert.ok(b.indexOf("moov") < b.indexOf("mdat"), "toca sem baixar inteiro");
    }
  }
});

const COL = [
  "chave_externa",
  "arquivo",
  "tipo",
  "grupo",
  "ordem",
  "papel_no_par",
  "produto_skus",
  "origem",
  "vinculo_comercial",
  "objetivo",
  "textura",
  "credito_publico",
  "legenda",
  "texto_alternativo",
  "duracao_uso",
  "referencia_autorizacao",
  "escopos",
  "validade",
];
const validos = arquivos.filter((a) => ["foto", "video"].includes(a.tipo));
const linhas = validos.map((a, i) => ({
  chave_externa: `t-${String(i + 1).padStart(3, "0")}`,
  arquivo: a.nome,
  tipo: "resultado",
  produto_skus: i % 2 ? FIO : "progressiva-coco-nutri",
  origem: "profissional|afiliada",
  vinculo_comercial: "afiliada",
  objetivo: "Brilho",
  textura: "ondulado",
  credito_publico: `Pessoa Fictícia ${i % 5}`,
  legenda: `Teste ${i + 1}`,
  texto_alternativo: `Desenho de teste ${i + 1}`,
  referencia_autorizacao: "termo TESTE-1",
  escopos: "site|redes",
}));
Object.assign(linhas[0], { tipo: "comparacao", grupo: "par-1", ordem: "1", papel_no_par: "antes" });
Object.assign(linhas[1], {
  tipo: "comparacao",
  grupo: "par-1",
  ordem: "2",
  papel_no_par: "depois",
});
linhas[2].produto_skus = "PRODUTO-QUE-NAO-EXISTE";
linhas[3].legenda = '=HYPERLINK("http://exemplo.test";"clique")';
linhas[4].legenda = 'Tem "aspas"; ponto e vírgula\ne duas linhas';
linhas[5].produto_skus = "VONIX-PROGRESSIVA-FIO-DE-LUZ";
linhas.push({ ...linhas[10], arquivo: linhas[11].arquivo }); // chave repetida
linhas.push({ chave_externa: "x-1", arquivo: "nao-enviado.jpg", tipo: "resultado" });
linhas.push({ chave_externa: "x-2", arquivo: "https://exemplo.test/foto.jpg", tipo: "resultado" });
linhas.push({ chave_externa: "x-3", arquivo: "teste-foto-020.jpg", tipo: "tipo-inventado" });
linhas.push({
  chave_externa: "x-4",
  arquivo: "teste-foto-020.jpg",
  tipo: "resultado",
  validade: "31/02/2027",
});
const csv = `\uFEFF${[COL, ...linhas.map((l) => COL.map((c) => l[c] ?? ""))].map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(";")).join("\r\n")}\r\n`;
writeFileSync(join(PASTA, "planilha.csv"), csv);
const planilha = `document.querySelector('input[type="file"][accept*="csv"]')`;
const resumo = (id) =>
  p.js(
    `Object.fromEntries([...document.querySelectorAll('[data-testid="${id}"] [data-resumo]')].map((e) => [e.dataset.resumo, Number(e.querySelector("strong").textContent)]))`,
  );
const esperado = { linhas: linhas.length };

await passo("planilha: a prévia mostra tudo e não grava nada", async () => {
  await p.anexar(planilha, [join(PASTA, "planilha.csv")]);
  await p.ate(`!!document.querySelector('[data-testid="previa"]')`, "prévia", 30_000);
  const r = await resumo("previa");
  assert.equal(
    Object.values(r).reduce((a, b) => a + b, 0),
    linhas.length,
    "cada linha termina em um lugar só",
  );
  assert.equal(r.erro, 4, "chave repetida, endereço de internet, tipo e data");
  const t = await rpc("resultados_adm_totais");
  assert.deepEqual(t.publicacoes, {}, "nada gravado");
  assert.deepEqual(await rpc("resultados_adm_autorizacoes", {}), [], "nem autorização");
  await foto("03-planilha-previa", { inteira: true });
  esperado.previa = r;
});
await passo("planilha: importa e fecha a conta; a segunda vez não repete nada", async () => {
  await p.clicar(botao("Importar "));
  await p.ate(`!!document.querySelector('[data-testid="importado"]')`, "importado", 30_000);
  const r = await resumo("importado");
  assert.deepEqual(r, esperado.previa, "gravou o que a prévia disse");
  await foto("04-planilha-importada", { inteira: true });
  const t = await rpc("resultados_adm_totais");
  // 92 arquivos, dois num par: 91 publicações, mais a que ficou esperando o arquivo.
  assert.deepEqual(t.publicacoes, { em_revisao: 92 });
  await p.anexar(planilha, [join(PASTA, "planilha.csv")]);
  await p.ate(`!!document.querySelector('[data-testid="previa"]')`, "prévia de novo", 30_000);
  const de2 = await resumo("previa");
  assert.equal(de2.importada, 0);
  assert.equal(de2.vinculada + de2.pendente, linhas.length - 4);
  await p.clicar(botao("Importar "));
  await p.ate(`!!document.querySelector('[data-testid="importado"]')`, "importado de novo", 30_000);
  assert.deepEqual(
    (await rpc("resultados_adm_totais")).publicacoes,
    t.publicacoes,
    "zero repetição",
  );
  const [i1] = (await rpc("resultados_adm_lista", { texto: "HYPERLINK", limite: 5 })).itens;
  assert.ok(
    i1.legenda.startsWith("=HYPERLINK"),
    "a legenda entra como veio; a proteção é na saída",
  );
  const [i2] = (await rpc("resultados_adm_lista", { texto: "ponto e virgula", limite: 5 })).itens;
  assert.equal(i2.legenda, 'Tem "aspas"; ponto e vírgula\ne duas linhas');
});
await passo("envio repetido: os mesmos 100 arquivos não viram nada novo", async () => {
  await p.clicar(botao("Limpar a lista"));
  await (
    await enviarTodos(90_000)
  )();
  const e = await estados();
  for (const a of arquivos.filter((x) => x.tipo !== "invalido" && !/\.mov$|hevc/.test(x.nome)))
    assert.match(e[a.nome][1], /Já estava na galeria/, a.nome);
  const t = await rpc("resultados_adm_totais");
  assert.equal(
    Object.values(t.arquivos).reduce((a, b) => a + b, 0),
    92,
  );
  assert.deepEqual(t.publicacoes, { em_revisao: 92 });
});
await fetch(`${BANCO}/_falhar?storage=0`);
await nav.fechar();
console.log(`${feitas} passos passaram. Prints e planilha em ${PASTA}`);
