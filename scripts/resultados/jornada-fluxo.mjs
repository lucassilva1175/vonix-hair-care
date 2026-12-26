/**
 * Prova do caminho até o site: autorizar, aprovar, publicar, destacar, retirar, revogar, vencer, e o que cada papel não pode.
 * Continua de onde jornada-painel.mjs parou: usa uma cópia dos dados dela, então pode rodar quantas vezes precisar.
 *   PGLITE_DIR=... node scripts/resultados/jornada-fluxo.mjs --base <dados da outra prova> --pasta <pasta> [--site http://127.0.0.1:8124]
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CHAVE_LOCAL, servir } from "./banco-local.mjs";
import { abrirNavegador, espera } from "./navegador.mjs";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const SITE = arg("--site", "http://127.0.0.1:8124");
const PASTA = resolve(arg("--pasta", ""));
const SENHA = process.env.SENHA_TESTE ?? "senha-de-teste-local";
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(`${SITE}/`))
  throw new Error("Esta prova só roda neste computador.");
mkdirSync(join(PASTA, "prints"), { recursive: true });
const dados = mkdtempSync(join(tmpdir(), "resultados-fluxo-"));
cpSync(resolve(arg("--base", "")), dados, { recursive: true });
const PORTA = Number(arg("--porta", "54391"));
const banco = await servir({ dados, porta: PORTA });
const URL_BANCO = `http://127.0.0.1:${PORTA}`;
const rpc = (fn, d = {}) => banco.rpc(fn, d);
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
      `FALHOU  ${nome}\n        ${String(e.message).split("\n").slice(0, 12).join("\n        ")}`,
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
  `[...${raiz}.querySelectorAll("label")].find((l) => l.textContent.trim().startsWith(${JSON.stringify(rotulo)}))?.querySelector("input, select, textarea")`;
const JANELA = `[...document.querySelectorAll('[role="dialog"]')].at(-1)`;
const texto = (pg, raiz = "document.body") => pg.js(`${raiz}.innerText`);
const tela = (nome, pg = p) =>
  pg.clicar(botao(nome, `document.querySelector('nav[aria-label="Seções dos resultados"]')`));
const semJanela = (pg = p) => pg.ate(`!document.querySelector('[role="dialog"]')`, "janela fechou");
/** Chama o servidor direto, sem passar pela tela: é assim que alguém tentaria burlar o papel. */
const direto = async (pg, cracha, acao, d = {}) => {
  const r = await pg.js(
    `import("/src/lib/resultados-painel.functions.ts").then((m) => m.pedirAoPainel({ data: ${JSON.stringify({ cracha, acao, dados: d })} }))`,
  );
  return r.ok ? { ...r, valor: JSON.parse(r.json) } : r;
};
const cracha = (pg, k = "vonix-painel-entrada") =>
  pg.js(`localStorage.getItem(${JSON.stringify(k)})`);
const casa = async () => {
  const pg = await nav.novaPagina({ origem: SITE });
  await pg.ir(`${SITE}/`);
  await pg.ate(
    `!!document.querySelector('[data-testid="resultados-inicio"]')`,
    "bloco da página inicial",
  );
  const r = await pg.js(
    `[...document.querySelectorAll('[data-testid="resultados-inicio"] [data-resultado]')].map((e) => e.dataset.resultado)`,
  );
  await pg.fechar();
  return r;
};
const pegar = async (caminho, h = {}) => {
  const r = await fetch(SITE + caminho, { headers: h });
  return { status: r.status, corpo: Buffer.from(await r.arrayBuffer()).toString("latin1") };
};
const midia = async (id) => {
  const { corpo } = await pegar(`/resultados/${id}`);
  return corpo.match(new RegExp(`/api/public/resultados/midia/${id}/[^"\\\\ &]+`))?.[0];
};
const entrar = async (pg, senha) => {
  await pg.ir(`${SITE}/admin/resultados`);
  await pg.ate(`!!document.querySelector('input[type="password"]')`, "tela de entrada");
  await pg.preencher(`document.querySelector('input[type="password"]')`, senha);
  await pg.clicar(botao("Entrar"));
};
const itens = async (d) => (await rpc("resultados_adm_lista", { limite: 100, ...d })).itens;
const adm = { nome: "Prova", papel: "administrador" };
const mudar = (ids, acao, extra = {}) =>
  rpc("resultados_adm_mudar", {
    ids,
    acao,
    ator: adm,
    simular: false,
    motivo: "",
    dados: {},
    ...extra,
  });
let meu;

await passo(
  "conversor: MOV e HEVC viram MP4 que toca; arquivo estragado para com o motivo",
  async () => {
    const x = await rpc("resultados_adm_arquivo", {
      acao: "preparar",
      checksum: "e".repeat(64),
      formato: "video",
      nome: "estragado.mov",
      bytes: 5,
      caminho: `originais/${"e".repeat(64)}`,
      ator: adm,
    });
    await fetch(`${URL_BANCO}/storage/v1/object/resultados/originais/${"e".repeat(64)}`, {
      method: "POST",
      headers: { apikey: CHAVE_LOCAL },
      body: "nada!",
    });
    await rpc("resultados_adm_arquivo", {
      acao: "falhar",
      id: x.id,
      erro: "formato_a_converter",
      estado: "na_fila",
      tipo: "video/quicktime",
      ator: adm,
    });
    const { execFile } = await import("node:child_process");
    const saida = await new Promise((ok, erro) =>
      execFile(
        process.execPath,
        [join(dirname(fileURLToPath(import.meta.url)), "processar.mjs")],
        {
          env: { ...process.env, SUPABASE_URL: URL_BANCO, SUPABASE_SERVICE_ROLE_KEY: CHAVE_LOCAL },
        },
        (e, so, se) => (e ? erro(new Error(se)) : ok(so)),
      ),
    );
    assert.match(saida, /Prontos: 3\. Para tentar de novo: 0\. Parados: 1\./);
    assert.deepEqual((await rpc("resultados_adm_totais")).arquivos, { pronto: 92, erro: 1 });
    const [f] = await rpc("resultados_adm_arquivos", { nomes: ["teste-hevc.mp4"] });
    const { versoes } = await rpc("resultados_adm_arquivo", { acao: "ler", id: f.id });
    assert.equal(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "v",
        "-show_entries",
        "stream=codec_name",
        "-of",
        "csv=p=0",
        join(dados, "arquivos", versoes.find((v) => v.nome === "video").caminho),
      ])
        .toString()
        .trim(),
      "h264",
    );
  },
);

await passo("página inicial sem nada apto: só o convite, sem capa e sem erro", async () => {
  assert.deepEqual(await casa(), []);
});

await passo("autorização: sem comprovação não vale; completa, vale", async () => {
  await entrar(p, SENHA);
  await p.ate(`document.body.innerText.includes("Dono · Administrador")`, "painel aberto");
  meu = await cracha(p);
  await foto("05-acervo");
  await tela("Autorizações");
  await p.clicar(
    `[...document.querySelectorAll("tr")].find((r) => r.innerText.includes("termo TESTE-1"))?.querySelector("button")`,
  );
  await p.ate(`!!${JANELA}`, "janela");
  await p.preencher(campo("Situação", JANELA), "valida");
  await p.clicar(botao("Gravar", JANELA));
  await p.ate(
    `${JANELA}.querySelector('[role="alert"]')?.innerText.includes("precisa de data")`,
    "aviso do que falta",
  );
  await p.preencher(campo("Data em que autorizou", JANELA), "2026-12-01");
  await p.preencher(campo("Quem da equipe conferiu", JANELA), "Conferente de teste");
  await p.preencher(campo("Quem aparece", JANELA), "Ninguém: desenho de teste");
  await p.clicar(campo("Autorizou mostrar o nome", JANELA));
  await p.clicar(campo("Imagem das pessoas", JANELA));
  await foto("06-autorizacao");
  await p.clicar(botao("Gravar", JANELA));
  await semJanela();
  await p.ate(`document.body.innerText.includes("Comprovada")`, "comprovada");
});

await passo("lote: mostra o efeito antes, deixa de fora o que não pode e diz por quê", async () => {
  await tela("Revisão");
  await p.ate(`document.querySelectorAll("[data-item]").length === 40`, "40 na tela");
  await p.clicar(
    `[...document.querySelectorAll('label')].find((l) => l.innerText.includes("92 publicações")).querySelector("input")`,
  );
  await p.clicar(botao("Mudar as marcadas"));
  await p.preencher(campo("O que fazer", JANELA), "aprovar");
  await p.clicar(botao("Ver o efeito", JANELA));
  await p.ate(`!!document.querySelector('[data-testid="efeito"]')`, "efeito");
  const t = await texto(p, JANELA);
  assert.match(t, /Vai valer para \d+/);
  await foto("07-lote-efeito");
  const antes = (await rpc("resultados_adm_totais")).publicacoes;
  assert.deepEqual(antes, { em_revisao: 92 }, "ver o efeito não muda nada");
  // Confirmar produtos e liberar para a página inicial, tudo de uma vez.
  await p.preencher(campo("O que fazer", JANELA), "editar");
  await p.clicar(campo("Confirmar os produtos", JANELA));
  await p.preencher(campo("Pode ir para a página inicial", JANELA), "sim");
  await p.clicar(botao("Ver o efeito", JANELA));
  await p.clicar(botao("Confirmar em 40", JANELA));
  await p.ate(`${JANELA}.innerText.includes("Feito em 40")`, "feito");
  await p.clicar(botao("Pronto", JANELA));
  await semJanela();
  assert.equal(
    (await itens({ situacoes: ["em_revisao"] })).filter(
      (i) => i.destaque && i.produtos.every((x) => x.confirmado),
    ).length,
    40,
  );
});

let publicadas;
await passo("página inicial com 1, 5, 6 e mais de 6 aptas", async () => {
  await mudar(
    (await itens({})).map((i) => i.id),
    "editar",
    { dados: { confirmarProdutos: true, destaque: true } },
  );
  const r = await mudar(
    (await itens({ situacoes: ["em_revisao"] })).map((i) => i.id),
    "aprovar",
  );
  const nao = r.filter((x) => !x.ok);
  assert.equal(
    nao.length,
    2,
    `ficam de fora o par sem prova e o que não tem arquivo: ${JSON.stringify(nao)}`,
  );
  const aprovadas = (await itens({ situacoes: ["aprovado"] })).map((i) => i.id);
  assert.equal(aprovadas.length, 90);
  let ja = 0;
  for (const n of [1, 5, 6]) {
    await mudar(aprovadas.slice(ja, n), "publicar");
    ja = n;
    const c = await casa();
    assert.equal(c.length, n, `com ${n} aptas`);
    assert.equal(new Set(c).size, n);
  }
  await mudar(aprovadas.slice(6), "publicar");
  assert.equal((await casa()).length, 6, "com 90 aptas, seis");
  publicadas = aprovadas;
  const { publicacoes, noAr } = await rpc("resultados_adm_totais");
  assert.deepEqual(publicacoes, { em_revisao: 2, publicado: 90 });
  assert.equal(noAr, 90);
});

let ordem;
await passo("destaques: escolher, mudar a ordem, recarregar e tirar", async () => {
  await tela("Destaques");
  for (let i = 0; i < 3; i++)
    await p.clicar(`document.querySelectorAll('button[aria-label^="Pôr "]')[${i * 2}]`);
  await p.ate(`document.querySelectorAll("[data-destaque]").length === 3`, "três escolhidas");
  await p.clicar(`document.querySelectorAll('button[aria-label^="Subir "]')[2]`);
  ordem = await p.js(
    `[...document.querySelectorAll("[data-destaque]")].map((e) => e.dataset.destaque)`,
  );
  await p.clicar(botao("Gravar a ordem"));
  await p.ate(`document.body.innerText.includes("já usa esta ordem")`, "gravado");
  await foto("08-destaques", { inteira: true });
  assert.deepEqual((await casa()).slice(0, 3), ordem, "a página inicial segue a ordem");
  await p.recarregar();
  await p.ate(`!!${botao("Destaques")}`, "painel de novo");
  await tela("Destaques");
  await p.ate(`document.querySelectorAll("[data-destaque]").length === 3`, "ainda três");
  assert.deepEqual(
    await p.js(`[...document.querySelectorAll("[data-destaque]")].map((e) => e.dataset.destaque)`),
    ordem,
    "a ordem fica depois de recarregar",
  );
  assert.equal((await casa()).length, 6, "vagas vazias completadas");
  assert.equal(new Set(await casa()).size, 6, "sem repetir");
});

await passo(
  "retirar: some da página inicial, da galeria, do link e do arquivo, na hora",
  async () => {
    const id = ordem[0];
    const m = await midia(id);
    assert.ok(m, "a mídia abria");
    assert.equal((await pegar(m)).status, 200);
    await tela("Acervo");
    await p.preencher(`document.querySelector('input[placeholder^="Código"]')`, id);
    await p.ate(
      `document.querySelectorAll("[data-item]").length === 1 && document.querySelector("[data-item]").dataset.item === "${id}"`,
      "achou pelo código",
    );
    await p.clicar(botao("Abrir", `document.querySelector("[data-item]")`));
    await p.ate(`!!${botao("Retirar", JANELA)}`, "ficha");
    await foto("09-ficha");
    await p.clicar(botao("Retirar", JANELA));
    await p.ate(`!!${campo("Motivo", JANELA)}`, "motivo");
    await p.preencher(campo("Motivo", JANELA), "Pedido da pessoa (teste)");
    await p.clicar(botao("Ver o efeito", JANELA));
    await p.clicar(botao("Confirmar em 1", JANELA));
    await p.ate(
      `document.querySelectorAll('[role="dialog"]').length === 1 && ${JANELA}.innerText.includes("Retirado")`,
      "a ficha volta já atualizada",
    );
    const c = await casa();
    assert.ok(!c.includes(id) && c.length === 6, "saiu e a vaga foi completada");
    assert.equal((await pegar(`/resultados/${id}`)).status, 404);
    assert.equal((await pegar(m)).status, 404, "nem o arquivo abre");
    assert.ok(!(await pegar("/sitemap.xml")).corpo.includes(id));
    await p.clicar(botao("Fechar", JANELA));
    await semJanela();
  },
);

const equipe = {};
await passo("papéis: cada pessoa só faz o que pode, mesmo chamando o servidor direto", async () => {
  await tela("Equipe");
  for (const [papel, nome] of [
    ["operador", "Pessoa Operadora"],
    ["revisor", "Pessoa Revisora"],
  ]) {
    await p.preencher(campo("Nome"), nome);
    await p.preencher(campo("O que pode fazer"), papel);
    const antes = await p.js(`document.querySelector('[data-testid="codigo"]')?.textContent ?? ""`);
    await p.clicar(botao("Criar o código"));
    const codigo = await p.ate(
      `(() => { const c = document.querySelector('[data-testid="codigo"]')?.textContent; return c && c !== ${JSON.stringify(antes)} ? c : ""; })()`,
      "código",
    );
    assert.match(codigo, /^VX-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const pg = await nav.novaPagina({ origem: SITE });
    await entrar(pg, codigo.toLowerCase());
    await pg.ate(
      `document.body.innerText.includes(${JSON.stringify(nome)})`,
      "entrou com o código",
    );
    equipe[papel] = { pg, cracha: await cracha(pg, "vonix-resultados-entrada"), codigo };
  }
  const { rows } = await banco.db.query("select codigo_hash from public.resultados_equipe");
  assert.ok(
    rows.every((r) => /^[0-9a-f]{64}$/.test(r.codigo_hash)),
    "o banco só guarda o resumo do código",
  );
  const { operador: o, revisor: r } = equipe;
  assert.equal(await o.pg.js(`!!${botao("Equipe")}`), false, "operador não vê a tela de equipe");
  const alvo = publicadas[10];
  const pode = async (quem, acao, d) => (await direto(quem.pg, quem.cracha, acao, d)).erro ?? "ok";
  for (const a of ["aprovar", "publicar", "despublicar", "rejeitar", "arquivar", "autorizar"])
    assert.equal(
      await pode(o, "mudar", {
        ids: [alvo],
        acao: a,
        motivo: "teste",
        dados: a === "autorizar" ? { autorizacaoId: 1 } : {},
      }),
      "sem_permissao",
      `operador: ${a}`,
    );
  for (const [a, d] of [
    ["destaques", { posicoes: [] }],
    ["equipe", {}],
    ["equipe_criar", { nome: "Invasor", papel: "administrador" }],
    ["autorizacao_revogar", { id: 1, motivo: "teste" }],
    [
      "autorizacao_salvar",
      {
        dados: {
          referencia: "nova",
          situacao: "valida",
          obtidaEm: "2026-12-01",
          responsavel: "ab",
          pessoas: "ab",
          canais: ["site"],
        },
      },
    ],
  ])
    assert.equal(await pode(o, a, d), "sem_permissao", `operador: ${a}`);
  for (const [a, d] of [
    ["mudar", { ids: [alvo], acao: "retirar", motivo: "teste" }],
    ["destaques", { posicoes: [] }],
    ["equipe", {}],
    ["autorizacao_revogar", { id: 1, motivo: "teste" }],
  ])
    assert.equal(await pode(r, a, d), "sem_permissao", `revisor: ${a}`);
  assert.equal(await pode(o, "acao_que_nao_existe"), "dados_invalidos");
  assert.equal(await pode(o, "constructor"), "dados_invalidos");
  assert.equal(
    await pode(o, "salvar", { id: alvo, versao: 1, dados: { situacao: "publicado" } }),
    "dados_invalidos",
    "campo fora da lista não passa",
  );
  const trocado = o.cracha.replace(/^eq\.\d+/, "eq.999");
  assert.match(await pode({ pg: o.pg, cracha: trocado }, "totais"), /venceu/);
  assert.match(await pode({ pg: o.pg, cracha: "" }, "totais"), /venceu/);
});

await passo(
  "operador muda o que está no ar: vira pedido, e só muda quando o revisor aceita",
  async () => {
    const { operador: o, revisor: r } = equipe;
    const id = publicadas[20];
    const publico = async () => (await pegar(`/resultados/${id}`)).corpo;
    const abrir = async (pg) => {
      await tela("Acervo", pg);
      await pg.preencher(`document.querySelector('input[placeholder^="Código"]')`, id);
      await pg.ate(
        `document.querySelectorAll("[data-item]").length === 1 && document.querySelector("[data-item]").dataset.item === "${id}"`,
        "achou",
      );
      await pg.clicar(botao("Abrir", `document.querySelector("[data-item]")`));
      await pg.ate(`!!${campo("Legenda pública", JANELA)}`, "ficha");
    };
    await abrir(o.pg);
    await o.pg.preencher(campo("Legenda pública", JANELA), "Legenda nova do operador");
    await o.pg.clicar(botao("Pedir mudança", JANELA));
    await o.pg.ate(
      `document.body.innerText.includes("Pedido de mudança") || ${JANELA}.innerText.includes("pediu estas mudanças")`,
      "pedido",
    );
    await o.pg.ate(
      `${JANELA}.innerText.includes("continua igual até o revisor aceitar")`,
      "recado do pedido",
    );
    assert.doesNotMatch(await publico(), /Legenda nova do operador/, "o site continua igual");
    await abrir(r.pg);
    await r.pg.ate(
      `${JANELA}.innerText.includes("Legenda nova do operador")`,
      "revisor vê o pedido",
    );
    await r.pg.foto(join(PASTA, "prints", "10-pedido-de-mudanca.png"));
    await r.pg.clicar(botao("Aceitar as mudanças", JANELA));
    await r.pg.ate(`!${JANELA}.innerText.includes("pediu estas mudanças")`, "aceito");
    assert.match(await publico(), /Legenda nova do operador/);
  },
);

await passo("duas pessoas na mesma publicação: a segunda é avisada e nada se perde", async () => {
  const id = publicadas[21];
  const f = await rpc("resultados_adm_ficha", { id });
  const salvar = (legenda) =>
    direto(p, meu, "salvar", { id, versao: f.versao, dados: { legenda } });
  assert.equal((await salvar("Primeira")).valor.ok, true);
  assert.equal((await salvar("Segunda")).valor.erro, "conflito");
  assert.equal((await rpc("resultados_adm_ficha", { id })).legenda, "Primeira");
});

await passo("sem nome, e nada interno aparece no site", async () => {
  const id = publicadas[22];
  const f = await rpc("resultados_adm_ficha", { id });
  assert.match(
    (await pegar(`/resultados/${id}`)).corpo,
    /Pessoa Fict/,
    "com autorização de nome, o crédito sai",
  );
  await direto(p, meu, "salvar", {
    id,
    versao: f.versao,
    dados: {
      autoria: {
        chave: "INTERNO-XYZ",
        nome: "INTERNO-XYZ",
        credito: "Nome Que Nao Sai",
        anonima: true,
      },
      anotacao: "ANOTACAO-INTERNA",
    },
  });
  const { corpo } = await pegar(`/resultados/${id}`);
  for (const segredo of [
    "INTERNO-XYZ",
    "Nome Que Nao Sai",
    "ANOTACAO-INTERNA",
    "TESTE-1",
    "Conferente de teste",
    "teste-foto-",
    "originais/",
    CHAVE_LOCAL,
  ])
    assert.ok(!corpo.includes(segredo), `vazou: ${segredo}`);
  // Autorização sem direito ao nome tira o crédito de todas de uma vez.
  const [a] = await rpc("resultados_adm_autorizacoes", {});
  const { id: aid, versao, publicacoes: _, ...d } = a;
  assert.equal(
    (
      await rpc("resultados_adm_autorizacoes", {
        acao: "salvar",
        id: aid,
        versao,
        dados: { ...d, nome: false },
        ator: adm,
      })
    ).ok,
    true,
  );
  assert.doesNotMatch((await pegar(`/resultados/${publicadas[23]}`)).corpo, /Pessoa Fict/);
  for (const c of [
    "originais/x",
    "previa/1/capa-320",
    "previa/1/capa-320?ate=9999999999999&s=falso",
  ])
    assert.equal((await pegar(`/api/public/resultados/midia/${c}`)).status, 404, c);
});

await passo("prazo vencido e canal retirado: sai de tudo sem ninguém mexer", async () => {
  const trocar = async (n) => {
    const [a] = await rpc("resultados_adm_autorizacoes", {});
    const { id, versao, publicacoes: _, ...d } = a;
    const r = await rpc("resultados_adm_autorizacoes", {
      acao: "salvar",
      id,
      versao,
      dados: { ...d, ...n },
      ator: adm,
    });
    assert.equal(r.ok, true);
  };
  await trocar({ validade: "2026-12-01" });
  assert.deepEqual(await casa(), [], "vencida");
  assert.equal((await pegar(`/resultados/${publicadas[30]}`)).status, 404);
  await trocar({ validade: "", canais: ["redes"] });
  assert.deepEqual(await casa(), [], "sem o canal do site");
  await trocar({ canais: ["site", "redes"] });
  assert.equal((await casa()).length, 6, "volta quando a autorização volta a valer");
});

await passo("revogar: tudo o que depende dela sai do ar pela tela", async () => {
  const m = await midia(publicadas[31]);
  await tela("Autorizações");
  await p.clicar(
    `[...document.querySelectorAll("tr")].find((r) => r.innerText.includes("termo TESTE-1"))?.querySelector("button")`,
  );
  await p.clicar(botao("Revogar", JANELA));
  await p.preencher(campo("Por que está sendo revogada", JANELA), "Pessoa pediu para sair (teste)");
  await p.clicar(botao("Confirmar a revogação", JANELA));
  await semJanela();
  await p.ate(`document.body.innerText.includes("Revogada")`, "revogada");
  assert.deepEqual(await casa(), []);
  assert.equal((await pegar(`/resultados/${publicadas[31]}`)).status, 404);
  assert.equal((await pegar(m)).status, 404);
  assert.equal((await rpc("resultados_adm_totais")).noAr, 0);
});

await passo("desligar a pessoa vale no pedido seguinte", async () => {
  await tela("Equipe");
  await p.clicar(
    `[...document.querySelectorAll("tr")].find((r) => r.innerText.includes("Pessoa Operadora")).querySelectorAll("button")[1]`,
  );
  await p.ate(
    `[...document.querySelectorAll("tr")].find((r) => r.innerText.includes("Pessoa Operadora")).innerText.includes("Religar")`,
    "desligada",
  );
  const { pg } = equipe.operador;
  await pg.js(
    `document.querySelector('[role="dialog"]') && [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === "Fechar")?.click()`,
  );
  await espera(300);
  await tela("Autorizações", pg);
  await pg.ate(`!!document.querySelector('input[type="password"]')`, "voltou para a entrada");
  await entrar(pg, equipe.operador.codigo);
  await pg.ate(`!!document.querySelector('[role="alert"]')`, "código desligado não entra");
});
await nav.fechar();
await banco.fechar();
console.log(`${feitas} passos passaram.`);
process.exit(0);
