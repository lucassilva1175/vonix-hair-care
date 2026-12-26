/**
 * Prova da chave RESULTADOS_REAIS: vazia deixa a loja como era; "revertido" volta a grade antiga sem o que foi retirado.
 * Usa a versão montada: rode "npm run build" antes.
 *   PGLITE_DIR=... node scripts/resultados/jornada-modos.mjs --base <dados gravados por legado.mjs> [--prints <pasta>]
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, openSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHAVE_LOCAL, servir } from "./banco-local.mjs";
import { abrirNavegador, espera } from "./navegador.mjs";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dados = mkdtempSync(join(tmpdir(), "resultados-modos-"));
cpSync(resolve(arg("--base", "")), dados, { recursive: true });
const banco = await servir({ dados, porta: 54395 });
// Fica no meio do caminho e conta o que a loja pede ao banco.
const pedidos = [];
const contador = createServer(async (req, res) => {
  pedidos.push(req.url);
  const corpo = [];
  for await (const c of req) corpo.push(c);
  const r = await fetch(`http://127.0.0.1:54395${req.url}`, {
    method: req.method,
    headers: { apikey: req.headers.apikey ?? "", "content-type": "application/json" },
    ...(corpo.length ? { body: Buffer.concat(corpo) } : {}),
  });
  res
    .writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "" })
    .end(Buffer.from(await r.arrayBuffer()));
});
await new Promise((ok) => contador.listen(54396, "127.0.0.1", ok));
const daGaleria = () => pedidos.filter((u) => /resultados/.test(u));

const loja = async (porta, modo) => {
  const p = spawn(
    process.execPath,
    [
      join(RAIZ, "scripts/resultados/servir-build.mjs"),
      "--pasta",
      resolve(arg("--pasta", join(RAIZ, ".output"))),
      "--porta",
      String(porta),
    ],
    {
      cwd: RAIZ,
      windowsHide: true,
      stdio: [
        "ignore",
        openSync(join(dados, `loja-${porta}.log`), "w"),
        openSync(join(dados, `loja-${porta}.erro.log`), "w"),
      ],
      env: {
        ...process.env,
        SUPABASE_URL: "http://127.0.0.1:54396",
        SUPABASE_SERVICE_ROLE_KEY: CHAVE_LOCAL,
        RESULTADOS_REAIS: modo,
      },
    },
  );
  const url = `http://127.0.0.1:${porta}`;
  let pronta = false;
  for (const fim = Date.now() + 40_000; !pronta && Date.now() < fim;) {
    pronta = await fetch(url).then(
      (r) => r.ok,
      () => false,
    );
    if (!pronta) await espera(500);
  }
  if (!pronta) throw new Error(`A loja não abriu na porta ${porta}. Veja ${dados}`);
  return { url, fechar: () => p.kill() };
};
const nav = await abrirNavegador();
let falhas = 0;
const passo = async (nome, f) => {
  try {
    await f();
    console.log(`ok      ${nome}`);
  } catch (e) {
    falhas++;
    console.log(
      `FALHOU  ${nome}\n        ${String(e.message).split("\n").slice(0, 8).join("\n        ")}`,
    );
  }
};
const casa = async (url) => {
  const p = await nav.novaPagina({ origem: url });
  await p.ir(`${url}/`);
  await p.ate(`!!document.querySelector("footer")`, "rodapé");
  await espera(1500);
  const r = await p.js(
    `({ antiga: [...document.querySelectorAll('[data-testid="quem-usa"] li')].length, fotos: [...document.querySelectorAll('[data-testid="quem-usa"] li img')].map((i) => i.getAttribute("src")), nova: !!document.querySelector('[data-testid="resultados-inicio"]'), rodape: document.querySelector("footer").innerText })`,
  );
  const erros = p.mensagens.filter((m) => /^erro:|Hydration/i.test(m));
  await p.fechar();
  assert.deepEqual(erros, []);
  return r;
};

const [desligada, revertida] = [await loja(8125, ""), await loja(8126, "revertido")];
pedidos.length = 0;
let antiga;
await passo(
  "desligada: a loja fica como era, sem link, sem página e sem nenhum pedido novo ao banco",
  async () => {
    antiga = await casa(desligada.url);
    assert.equal(antiga.antiga, 112);
    assert.equal(antiga.nova, false);
    assert.doesNotMatch(antiga.rodape, /Resultados reais/);
    for (const c of [
      "/resultados",
      "/resultados/abcdef123456",
      "/api/public/resultados/midia/abcdef123456/0/capa-320",
    ])
      assert.equal((await fetch(desligada.url + c)).status, 404, c);
    assert.doesNotMatch(await (await fetch(`${desligada.url}/sitemap.xml`)).text(), /resultados/);
    await fetch(`${desligada.url}/produto/progressiva-fio-de-luz`);
    assert.deepEqual(daGaleria(), []);
  },
);
desligada.fechar();

const adm = { nome: "Prova", papel: "administrador" };
await passo("revertida: volta a grade antiga inteira", async () => {
  const r = await casa(revertida.url);
  assert.equal(r.antiga, 112);
  assert.equal(r.nova, false);
  assert.doesNotMatch(r.rodape, /Resultados reais/);
  assert.equal((await fetch(`${revertida.url}/resultados`)).status, 404);
});
await passo(
  "revertida: o que foi retirado não volta, nem o arquivo repetido em outro lugar",
  async () => {
    const { itens } = await banco.rpc("resultados_adm_lista", { limite: 100 });
    const comDois =
      itens.find((i) => i.antigo?.ocorrencias?.length === 2) ??
      (
        await banco.rpc("resultados_adm_lista", {
          limite: 100,
          antes: (await banco.rpc("resultados_adm_lista", { limite: 100 })).antes,
        })
      ).itens.find((i) => i.antigo?.ocorrencias?.length === 2);
    assert.ok(comDois, "o arquivo repetido foi guardado com os dois lugares");
    await banco.rpc("resultados_adm_mudar", {
      ids: [comDois.id],
      acao: "retirar",
      motivo: "pedido (teste)",
      simular: false,
      dados: {},
      ator: adm,
    });
    const r = await casa(revertida.url);
    assert.equal(r.antiga, 110, "saíram os dois lugares");
  },
);
await passo(
  "revertida e com o banco fora do ar: nenhuma foto, em vez de mostrar o que pode ter sido retirado",
  async () => {
    await fetch("http://127.0.0.1:54395/_falhar?rest=1");
    const r = await casa(revertida.url);
    assert.equal(r.antiga, 0);
    await fetch("http://127.0.0.1:54395/_falhar?rest=0");
  },
);
revertida.fechar();
await nav.fechar();
contador.closeAllConnections();
contador.close();
await banco.fechar();
console.log(falhas ? `${falhas} falharam` : "4 provas de modo passaram.");
process.exit(falhas ? 1 : 0);
