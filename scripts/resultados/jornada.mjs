/**
 * Percorre a galeria num navegador de verdade, contra o site local e o banco de teste.
 *   node scripts/resultados/jornada.mjs --site http://127.0.0.1:8123 [--prints <pasta fora do projeto>]
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { abrirNavegador, espera } from "./navegador.mjs";

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const SITE = arg("--site", "http://127.0.0.1:8123");
const BANCO = arg("--banco", "http://127.0.0.1:54390");
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(`${SITE}/`))
  throw new Error("Esta conferência só roda no site local.");
const prints = arg("--prints", "");
const so = arg("--so", "");
/** --parte 1/3: divide as conferências para rodar em paralelo. */
const [parte, partes] = arg("--parte", "1/1").split("/").map(Number);
let ordem = 0;
if (prints) mkdirSync(prints, { recursive: true });

const nav = await abrirNavegador();
let passou = 0;
const erros = [];
const confere = async (nome, opcoes, f) => {
  if (so && !nome.includes(so)) return;
  if (ordem++ % partes !== parte - 1) return;
  const p = await nav.novaPagina({ origem: SITE, ...opcoes });
  const inicio = Date.now();
  try {
    await f(p);
    const graves = p.mensagens.filter((m) => /^erro:|Hydration|did not match/i.test(m));
    assert.deepEqual(graves, [], "sem erro na página");
    passou++;
    console.log(`ok      ${nome} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
  } catch (e) {
    erros.push(nome);
    console.log(
      `FALHOU  ${nome}\n        ${String(e.message).split("\n").slice(0, 8).join("\n        ")}`,
    );
    if (prints) await p.foto(join(prints, `falha-${erros.length}.png`)).catch(() => undefined);
  }
  await p.fechar();
};
const foto = (p, nome, o) => (prints ? p.foto(join(prints, `${nome}.png`), o) : undefined);
const botao = (texto, raiz = "document") =>
  `[...${raiz}.querySelectorAll("button, a, summary, label")].find((e) => e.offsetParent !== null && e.textContent.trim().startsWith(${JSON.stringify(texto)}))`;
const IDS = `[...document.querySelectorAll('[data-testid="galeria"] [data-resultado]')].map((e) => e.dataset.resultado)`;
const PRONTA = `document.querySelectorAll('[data-testid="galeria"] [data-resultado]').length > 0 && !document.querySelector('[aria-busy="true"]') && !document.querySelector('ul.pointer-events-none')`;
const montada = (p) =>
  p.ate(
    `!!Object.keys(document.querySelector('[data-testid="galeria"] input') ?? {}).find((k) => k.startsWith('__reactProps'))`,
    "página pronta para o toque",
  );
const videos = (p) => p.pedidos.filter((r) => /\/video(\?|$)|\.mp4/.test(r.url));
const semBarraLateral = async (p, onde) =>
  assert.ok(
    (await p.js("document.documentElement.scrollWidth - document.documentElement.clientWidth")) <=
      0,
    `sem rolagem lateral: ${onde}`,
  );
const abrirGaleria = async (p, caminho = "/resultados") => {
  await p.ir(SITE + caminho);
  await montada(p);
  await p.ate(PRONTA, "lista carregada");
};
const recusarAviso = (p) =>
  p.js(
    `[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Recusar")?.click()`,
  );

await confere(
  "jornada: busca Fio de Luz, vídeos, assistir, produto e volta ao mesmo ponto",
  {},
  async (p) => {
    await p.ir(SITE + "/");
    await p.ate(
      `!!${botao("Resultados reais", "document.querySelector('footer')")}`,
      "link no rodapé",
    );
    assert.equal(
      await p.js(
        `document.querySelector('footer a[href="/resultados"]').nextElementSibling.textContent.trim()`,
      ),
      "Programa de afiliadas",
      "logo acima de Programa de afiliadas",
    );
    await espera(800);
    await recusarAviso(p);
    await p.clicar(botao("Resultados reais", "document.querySelector('footer')"));
    await p.ate(PRONTA, "galeria");
    await montada(p);
    assert.equal(await p.js("location.pathname + location.search"), "/resultados");
    const tudo = await p.js(IDS);
    assert.equal(tudo.length, 24, "24 por vez");
    await p.clicar(`document.querySelector('[role="search"] input')`);
    await p.digitar("Fio de Luz");
    await p.ate(
      `${PRONTA} && ${JSON.stringify(tudo)}.join() !== ${IDS}.join()`,
      "resultado da busca",
    );
    assert.equal(await p.js("location.search"), "", "o texto da busca não vai para o endereço");
    await p.clicar(botao("Vídeos"));
    await p.ate(`location.search.includes("formato=video") && ${PRONTA}`, "filtro de vídeo");
    assert.equal(
      await p.js(
        `[...document.querySelectorAll('[data-testid="galeria"] [data-resultado]')].every((e) => /Abrir (vídeo|antes)/.test(e.getAttribute("aria-label")))`,
      ),
      true,
    );
    await p.clicar(botao("Carregar mais"));
    await p.ate(`${IDS}.length === 48 && ${PRONTA}`, "48 itens");
    const ids = await p.js(IDS);
    assert.equal(new Set(ids).size, 48, "sem repetir");
    assert.equal(videos(p).length, 0, "nenhum byte de vídeo antes do toque");
    const alvo = ids[40];
    await p.clicar(`document.querySelector('[data-resultado="${alvo}"]')`);
    await p.ate(
      `!!document.querySelector('[data-testid="detalhe-dialogo"] h2.font-display')`,
      "detalhe",
    );
    assert.equal(await p.js("location.pathname"), `/resultados/${alvo}`);
    assert.equal(videos(p).length, 0, "abrir o detalhe ainda não baixa o vídeo");
    await foto(p, "detalhe-video-1440");
    await p.clicar(
      `document.querySelector('[data-testid="detalhe-dialogo"] button[aria-label^="Assistir"]')`,
    );
    await p.ate(
      `(() => { const v = document.querySelector("video"); return v && v.readyState >= 2 && v.currentTime > 0.2; })()`,
      "vídeo tocando",
    );
    assert.equal(await p.js(`document.querySelectorAll("video").length`), 1);
    await foto(p, "detalhe-video-tocando-1440");
    await p.clicar(
      botao("Copiar link", `document.querySelector('[data-testid="detalhe-dialogo"]')`),
    );
    await espera(200);
    assert.equal(await p.js("navigator.clipboard.readText()"), `${SITE}/resultados/${alvo}`);
    const lugar = await p.js("scrollY");
    const destino = await p.js(
      `[...document.querySelectorAll('[data-testid="detalhe-dialogo"] a[href^="/produto/"]')].find((a) => a.offsetParent !== null)?.getAttribute("href")`,
    );
    assert.ok(destino, "tem produto confirmado");
    await p.clicar(
      `[...document.querySelectorAll('[data-testid="detalhe-dialogo"] a[href^="/produto/"]')].find((a) => a.offsetParent !== null)`,
    );
    await p.ate(
      `location.pathname === ${JSON.stringify(destino)} && !document.querySelector('[data-testid="galeria"]') && !!document.querySelector("h1")`,
      "página do produto",
    );
    assert.equal(
      await p.js(`document.querySelectorAll("video[src*='/resultados/']").length`),
      0,
      "o vídeo foi solto",
    );
    await p.js("history.back()");
    await p.ate(
      `location.pathname === "/resultados/${alvo}" && !!document.querySelector('[data-testid="detalhe-dialogo"]')`,
      "volta ao detalhe",
    );
    await espera(400);
    await p.js("history.back()");
    await p.ate(
      `location.pathname === "/resultados" && !document.querySelector('[data-testid="detalhe-dialogo"]')`,
      "volta à lista",
    );
    await espera(500);
    assert.equal(await p.js("location.search"), "?formato=video");
    assert.equal(
      await p.js(`document.querySelector('[role="search"] input').value`),
      "Fio de Luz",
      "a busca continua",
    );
    assert.deepEqual(await p.js(IDS), ids, "a mesma lista");
    assert.ok(
      Math.abs((await p.js("scrollY")) - lugar) < 60,
      `mesmo ponto: era ${lugar}, ficou ${await p.js("scrollY")}`,
    );
    assert.equal(
      await p.js("document.activeElement?.dataset?.resultado"),
      alvo,
      "o foco volta para a capa aberta",
    );
  },
);

await confere(
  "link do detalhe em sessão nova: página inteira, atualizar funciona, leva à galeria",
  {},
  async (p) => {
    const [id] = await (
      await fetch(`${BANCO}/rest/v1/rpc/resultados_lista`, {
        method: "POST",
        headers: { apikey: "chave-de-teste-local" },
        body: '{"p":{"formato":"video","limite":1}}',
      })
    )
      .json()
      .then((r) => r.itens.map((i) => i.id));
    for (const passo of ["direto", "atualizado"]) {
      if (passo === "direto") await p.ir(`${SITE}/resultados/${id}`);
      else await p.recarregar();
      await p.ate(`!!document.querySelector('[data-testid="detalhe-pagina"] h1')`, passo);
      assert.equal(
        await p.js(`!!document.querySelector('[data-testid="galeria"]')`),
        false,
        "não monta a grade por trás",
      );
    }
    assert.match(await p.js(`document.querySelector('meta[name="robots"]').content`), /noindex/);
    assert.match(
      await p.js(`document.querySelector('meta[property="og:image"]').content`),
      new RegExp(`/resultados/midia/${id}/0/capa-`),
    );
    assert.equal(videos(p).length, 0);
    await espera(700);
    await recusarAviso(p);
    await foto(p, "detalhe-direto-1440");
    await p.clicar(botao("Ver todos os resultados"));
    await p.ate(`location.pathname === "/resultados" && ${PRONTA}`, "galeria");
  },
);

await confere(
  "publicação que não existe ou saiu: resposta genérica, sem imagem nem prévia",
  {},
  async (p) => {
    const r = await fetch(`${SITE}/resultados/abcdefabcdefabcd`);
    assert.equal(r.status, 404);
    const html = await r.text();
    assert.match(html, /Esta publicação não está disponível/);
    assert.doesNotMatch(html, /resultados\/midia/);
    assert.equal(
      (await fetch(`${SITE}/api/public/resultados/midia/abcdefabcdefabcd/0/capa-640`)).status,
      404,
    );
    await p.ir(`${SITE}/resultados/abcdefabcdefabcd`);
    await p.clicar(botao("Ver todos os resultados"));
    await p.ate(PRONTA, "caminho para a galeria");
  },
);

await confere(
  "filtros: somam, saem um a um, limpam, ficam no endereço e o Voltar desfaz",
  {},
  async (p) => {
    await abrirGaleria(p, "/resultados?produto=progressiva-fio-de-luz&formato=video");
    assert.equal(
      await p.js(`document.querySelector('[aria-pressed="true"]').textContent.trim()`),
      "Vídeos",
    );
    assert.equal(
      await p.js(
        `!!document.querySelector('[aria-label="Remover o filtro Progressiva Fio de Luz"]')`,
      ),
      true,
    );
    assert.match(await p.js(`document.querySelector('meta[name="robots"]').content`), /noindex/);
    assert.match(
      await p.js(`document.querySelector('link[rel="canonical"]').href`),
      /vonixhair\.com\/resultados$/,
    );
    const antes = await p.js(IDS);
    await p.clicar(botao("Tudo"));
    await p.ate(
      `location.search === "?produto=progressiva-fio-de-luz" && ${PRONTA}`,
      "Tudo tira só o atalho",
    );
    await p.js("history.back()");
    await p.ate(
      `location.search.includes("formato=video") && ${PRONTA}`,
      "Voltar traz o filtro de novo",
    );
    assert.deepEqual(await p.js(IDS), antes);
    await p.clicar(botao("Origem"));
    await p.clicar(
      `[...document.querySelectorAll('[role="dialog"] label')].find((l) => l.textContent.trim() === "Afiliadas")`,
      false,
    );
    await p.ate(`location.search.includes("origem=afiliada") && ${PRONTA}`, "origem");
    await p.clicar(
      `[...document.querySelectorAll('[role="dialog"] label')].find((l) => l.textContent.trim() === "Profissionais")`,
      false,
    );
    await p.ate(
      `/origem=afiliada(%2C|,)profissional/.test(location.search) && ${PRONTA}`,
      "duas origens",
    );
    await foto(p, "filtros-1440");
    await p.tecla("Escape");
    await p.clicar(botao("Limpar filtros"));
    await p.ate(`location.search === "" && ${PRONTA}`, "limpou");
    assert.equal(
      await p.js(`document.querySelectorAll('[aria-label^="Remover o filtro"]').length`),
      0,
    );
  },
);

await confere("endereço estranho não quebra nem aparece na página", {}, async (p) => {
  await abrirGaleria(
    p,
    `/resultados?produto=${encodeURIComponent("<img src=x onerror=alert(1)>")},nao-existe&formato=gif&ordem=;drop&utm_source=teste`,
  );
  assert.equal((await p.js(IDS)).length, 24);
  assert.doesNotMatch(await p.js("document.body.innerHTML"), /onerror=alert/);
  assert.match(
    await p.js("location.search"),
    /utm_source=teste/,
    "a campanha continua no endereço",
  );
});

await confere(
  "link com busca: o texto sai do endereço, e o botão de copiar gera esse link",
  {},
  async (p) => {
    await p.ir(`${SITE}/resultados?busca=${encodeURIComponent("botox vonix")}&formato=foto`);
    await p.ate(
      `document.querySelector('[role="search"] input')?.value === "botox vonix" && ${PRONTA}`,
      "busca aplicada",
    );
    assert.equal(await p.js("location.search"), "?formato=foto");
    await espera(500);
    await recusarAviso(p);
    await p.clicar(botao("Copiar link desta busca"));
    await espera(200);
    assert.equal(
      await p.js("navigator.clipboard.readText()"),
      `${SITE}/resultados?formato=foto&busca=botox+vonix`,
    );
    await p.recarregar();
    await p.ate(
      `document.querySelector('[role="search"] input')?.value === "botox vonix" && ${PRONTA}`,
      "atualizar mantém a busca",
    );
  },
);

await confere("sem resultado, sem conexão e tentar de novo", {}, async (p) => {
  await abrirGaleria(p);
  await p.clicar(`document.querySelector('[role="search"] input')`);
  await p.digitar("xyzabc");
  await p.ate(
    `document.body.innerText.includes("Não encontramos resultados com esses filtros")`,
    "vazio",
  );
  await foto(p, "sem-resultado-1440");
  await p.clicar(botao("Limpar filtros"));
  await p.ate(`${PRONTA} && ${IDS}.length === 24`, "volta tudo");
  try {
    await fetch(`${BANCO}/_falhar?rest=1`);
    await p.clicar(botao("Carregar mais"));
    await p.ate(`document.body.innerText.includes("A conexão falhou")`, "aviso");
    assert.equal((await p.js(IDS)).length, 24, "mantém o que já estava");
    await foto(p, "falha-ao-carregar-1440");
    const inicio = await fetch(`${SITE}/`);
    assert.equal(inicio.status, 200, "a loja abre com o banco fora");
    assert.match(await inicio.text(), /Resultados reais com Vonix/);
  } finally {
    await fetch(`${BANCO}/_falhar?rest=0`);
  }
  await p.clicar(botao("Tentar novamente"));
  await p.ate(`${IDS}.length === 48`, "recuperou");
});

await confere("capa que não carrega some sem deixar buraco", {}, async (p) => {
  await p.s("Network.setBlockedURLs", { urls: ["*/capa-*"] });
  await p.ir(`${SITE}/resultados`);
  await montada(p);
  await p.ate(`${IDS}.length < 24`, "capas quebradas saem");
  await p.s("Network.setBlockedURLs", { urls: [] });
});

await confere(
  "sessão longa: 15 páginas, no máximo 8 montadas, sem repetir, e dá para voltar",
  {},
  async (p) => {
    await abrirGaleria(p);
    await espera(600);
    await recusarAviso(p);
    const vistos = new Set(await p.js(IDS));
    for (let i = 1; i < 15; i++) {
      const ultimo = await p.js(`${IDS}.at(-1)`);
      await p.clicar(botao("Carregar mais"));
      await p.ate(
        `${PRONTA} && ${IDS}.at(-1) !== ${JSON.stringify(ultimo)} && !document.querySelector("button:disabled")?.textContent.includes("Carregando")`,
        `página ${i + 1}`,
      );
      for (const id of await p.js(IDS)) vistos.add(id);
      const visivel = await p.js(
        `(() => { const r = document.querySelector('[data-resultado="${ultimo}"]').getBoundingClientRect(); return r.top > -500 && r.top < innerHeight + 200; })()`,
      );
      assert.ok(visivel, `a pessoa continua onde estava na página ${i + 1}`);
    }
    assert.equal(vistos.size, 15 * 24);
    assert.equal((await p.js(IDS)).length, 8 * 24, "janela de 8 páginas");
    await p.s("HeapProfiler.collectGarbage");
    const memoria = await p.js("Math.round(performance.memory.usedJSHeapSize / 1048576)");
    console.log(
      `        ${await p.js('document.querySelectorAll("*").length')} elementos na página e ${memoria} MB de memória depois de 360 publicações`,
    );
    const primeiro = await p.js(`${IDS}[0]`);
    await p.clicar(botao("Ver anteriores"));
    await p.ate(`${PRONTA} && ${IDS}[0] !== ${JSON.stringify(primeiro)}`, "anteriores");
    const ids = await p.js(IDS);
    assert.equal(ids[24], primeiro, "sem pular");
    const alvo = ids[60];
    await p.clicar(`document.querySelector('[data-resultado="${alvo}"]')`);
    await p.ate(
      `!!document.querySelector('[data-testid="detalhe-dialogo"] h2.font-display')`,
      "detalhe",
    );
    await p.tecla("Escape");
    await p.ate(`!document.querySelector('[data-testid="detalhe-dialogo"]')`, "fechou");
    await p.recarregar();
    await p.ate(`${IDS}.includes(${JSON.stringify(alvo)})`, "recarregar volta às mesmas páginas");
    await espera(400);
    assert.ok(
      await p.js(
        `(() => { const r = document.querySelector('[data-resultado="${alvo}"]').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })()`,
      ),
      "e ao mesmo item",
    );
  },
);

await confere(
  "detalhe por teclado: abre com Enter, setas andam, Tab fica dentro, Esc fecha e devolve o foco",
  {},
  async (p) => {
    await abrirGaleria(p, "/resultados?formato=foto");
    const ids = await p.js(IDS);
    await p.js(`document.querySelector('[data-resultado="${ids[22]}"]').focus()`);
    await p.tecla("Enter");
    await p.ate(
      `!!document.querySelector('[data-testid="detalhe-dialogo"] h2.font-display')`,
      "detalhe",
    );
    for (let i = 0; i < 25; i++) {
      await p.tecla("Tab");
      assert.equal(
        await p.js(`!!document.activeElement.closest('[data-testid="detalhe-dialogo"]')`),
        true,
        "o foco não escapa",
      );
    }
    await p.js(`document.querySelector('[aria-label="Próxima publicação"]').focus()`);
    await p.tecla("ArrowRight");
    await p.ate(`location.pathname.endsWith(${JSON.stringify(ids[23])})`, "próxima");
    await espera(150);
    await p.tecla("ArrowRight");
    await p.ate(
      `${JSON.stringify(ids)}.every((i) => !location.pathname.endsWith(i))`,
      "passa do fim da página e busca a seguinte",
    );
    await espera(300);
    const atual = await p.js("location.pathname.split('/').pop()");
    assert.equal(atual, await p.js(`${IDS}[24]`), "na ordem da lista");
    await p.tecla("Escape");
    await p.ate(
      `location.pathname === "/resultados" && !document.querySelector('[data-testid="detalhe-dialogo"]')`,
      "um Esc fecha",
    );
    await espera(200);
    assert.equal(await p.js("document.activeElement?.dataset?.resultado"), atual);
    assert.equal(await p.js("location.search"), "?formato=foto");
  },
);

await confere("antes e depois mostra os dois lados com rótulo", {}, async (p) => {
  await abrirGaleria(p, "/resultados?formato=antes-e-depois");
  await p.clicar(`document.querySelector('[data-testid="galeria"] [data-resultado]')`);
  await p.ate(
    `document.querySelectorAll('[data-testid="detalhe-dialogo"] figcaption').length === 2`,
    "par",
  );
  assert.deepEqual(
    await p.js(
      `[...document.querySelectorAll('[data-testid="detalhe-dialogo"] figcaption')].map((e) => e.textContent)`,
    ),
    ["Antes", "Depois"],
  );
  assert.equal(
    await p.js(
      `[...document.querySelectorAll('[data-testid="detalhe-dialogo"] figure img')].every((i) => getComputedStyle(i).objectFit === "contain")`,
    ),
    true,
  );
  assert.match(
    await p.js(`document.querySelector('[data-testid="detalhe-dialogo"]').innerText`),
    /Os resultados podem variar\./,
  );
  await espera(400);
  await foto(p, "detalhe-comparacao-1440");
});

await confere(
  "celular: painel de filtros aplica só no botão, detalhe em tela cheia com fechar à vista",
  { largura: 390, altura: 844 },
  async (p) => {
    await abrirGaleria(p);
    await espera(600);
    await recusarAviso(p);
    await p.clicar(botao("Filtros"));
    await p.ate(`!!${botao("Aplicar filtros")}`, "painel");
    await espera(200);
    const antes = await p.js(IDS);
    await p.clicar(
      `[...document.querySelectorAll('[role="dialog"] label')].find((l) => l.textContent.trim() === "Cacheado")`,
    );
    await foto(p, "filtros-390");
    assert.equal(await p.js("location.search"), "", "ainda não aplicou");
    await p.clicar(`document.querySelector('[aria-label="Fechar os filtros"]')`, false);
    await p.ate(`!${botao("Aplicar filtros")}`, "fechou");
    assert.deepEqual(await p.js(IDS), antes, "fechar não perde nada");
    await p.clicar(botao("Filtros"));
    await p.clicar(
      `[...document.querySelectorAll('[role="dialog"] label')].find((l) => l.textContent.trim() === "Cacheado")`,
    );
    await p.clicar(botao("Aplicar filtros"), false);
    await p.ate(`location.search === "?textura=cacheado" && ${PRONTA}`, "aplicou");
    await p.clicar(`document.querySelector('[data-testid="galeria"] [data-resultado]')`);
    await p.ate(
      `!!document.querySelector('[data-testid="detalhe-dialogo"] h2.font-display')`,
      "detalhe",
    );
    await espera(400);
    const d = await p.js(
      `(() => { const r = document.querySelector('[data-testid="detalhe-dialogo"]').getBoundingClientRect(); const f = document.querySelector('[data-testid="detalhe-dialogo"] [aria-label="Fechar"]').getBoundingClientRect(); return { l: r.width, a: r.height, topo: f.top, fl: f.width, fa: f.height }; })()`,
    );
    assert.deepEqual([d.l, d.a], [390, 844]);
    assert.ok(d.topo >= 0 && d.topo < 40 && d.fl >= 44 && d.fa >= 44);
    await foto(p, "detalhe-foto-390");
    await p.js("history.back()");
    await p.ate(
      `!document.querySelector('[data-testid="detalhe-dialogo"]') && location.search === "?textura=cacheado"`,
      "Voltar do celular fecha",
    );
  },
);

await confere(
  "início: no máximo seis, sem a grade antiga, sem vídeo e sem baixar nada dela",
  {},
  async (p) => {
    await p.ir(`${SITE}/`);
    await p.js(
      `document.querySelector('[data-testid="resultados-inicio"]').scrollIntoView({ block: "center" })`,
    );
    await espera(1500);
    const n = await p.js(
      `document.querySelectorAll('[data-testid="resultados-inicio"] [data-resultado]').length`,
    );
    assert.ok(n > 0 && n <= 6, `${n} capas`);
    assert.doesNotMatch(await p.js("document.body.innerText"), /Queremos as suas fotos aqui/i);
    assert.deepEqual(
      p.pedidos
        .filter((r) => /quem-usa|galeria-legada|\/provas\/|\/quem-usa/.test(r.url))
        .map((r) => r.url),
      [],
    );
    assert.equal(videos(p).length, 0);
  },
);

for (const largura of [320, 390, 768, 1024, 1440]) {
  await confere(
    `telas em ${largura} px`,
    { largura, altura: largura < 768 ? 844 : 900 },
    async (p) => {
      await p.ir(`${SITE}/`);
      await espera(900);
      await recusarAviso(p);
      await p.ate(
        `!!document.querySelector('[data-testid="resultados-inicio"] ul')`,
        "bloco do início",
      );
      await semBarraLateral(p, "início");
      await p.js(
        `document.querySelector('[data-testid="resultados-inicio"]').scrollIntoView({ block: "center" })`,
      );
      await espera(900);
      const v = await p.js(
        `(() => { const t = document.querySelector('[data-testid="resultados-inicio"] ul').getBoundingClientRect(); return [...document.querySelectorAll('[data-testid="resultados-inicio"] li')].map((l) => { const r = l.getBoundingClientRect(); return Math.max(0, Math.min(r.right, t.right) - Math.max(r.left, t.left)) / r.width; }); })()`,
      );
      const inteiras = v.filter((x) => x > 0.98).length;
      const parte = v.some((x) => x > 0.05 && x < 0.98);
      if (largura < 640)
        assert.ok(inteiras === 2 && parte, `duas capas e um pedaço: ${v.map((x) => x.toFixed(2))}`);
      else if (largura < 1200)
        assert.ok(inteiras === 3 || inteiras === 4, `três ou quatro: ${inteiras}`);
      else assert.equal(inteiras, 6);
      await foto(p, `inicio-${largura}`);
      await p.js(`document.querySelector("footer").scrollIntoView({ block: "start" })`);
      await espera(300);
      await foto(p, `rodape-${largura}`);
      await abrirGaleria(p);
      await espera(600);
      await semBarraLateral(p, "galeria");
      const grade = await p.js(
        `(() => { const ul = document.querySelector('[data-testid="galeria"] [data-resultado]').closest("ul"); const s = getComputedStyle(ul); const r = ul.getBoundingClientRect(); const c = ul.querySelector("img").getBoundingClientRect(); return { colunas: s.gridTemplateColumns.split(" ").length, vao: parseFloat(s.columnGap), margem: r.left, prop: c.width / c.height }; })()`,
      );
      assert.equal(grade.colunas, largura < 640 ? 2 : largura < 960 ? 3 : largura < 1200 ? 4 : 5);
      assert.ok(grade.vao >= 10 && grade.vao <= 20 && grade.margem >= 16, JSON.stringify(grade));
      assert.ok(Math.abs(grade.prop - 0.8) < 0.01, "capa 4:5");
      const pequenos = await p.js(
        `[...document.querySelectorAll('[data-testid="galeria"] button, [data-testid="galeria"] select, [data-testid="galeria"] a:not([data-resultado])')].filter((e) => e.offsetParent && !e.closest('nav') && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.trim().slice(0, 30) + " " + e.getBoundingClientRect().height)`,
      );
      assert.deepEqual(pequenos, [], "alvos de toque com 44 px");
      await foto(p, `galeria-${largura}`);
      await p.clicar(`document.querySelector('[data-testid="galeria"] [data-resultado]')`);
      await p.ate(
        `!!document.querySelector('[data-testid="detalhe-dialogo"] h2.font-display')`,
        "detalhe",
      );
      await espera(500);
      await semBarraLateral(p, "detalhe");
      await foto(p, `detalhe-${largura}`);
    },
  );
}

await confere(
  "zoom de 200% e pouco movimento",
  { largura: 720, altura: 450, toque: false },
  async (p) => {
    await p.s("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await abrirGaleria(p);
    await semBarraLateral(p, "zoom");
    assert.equal(
      await p.js(
        `getComputedStyle(document.querySelector('[data-testid="galeria"] [data-resultado] img')).transitionDuration.split(",").every((t) => parseFloat(t) === 0) || getComputedStyle(document.querySelector('[data-testid="galeria"] [data-resultado] img')).transitionProperty === "none"`,
      ),
      true,
    );
  },
);

await confere(
  "produto: até quatro capas perto das avaliações e link já filtrado",
  {},
  async (p) => {
    await p.ir(`${SITE}/produto/progressiva-fio-de-luz`);
    await espera(800);
    await recusarAviso(p);
    await p.ate(
      `(() => { document.querySelector('[data-testid="product-qa"]')?.scrollIntoView(); return !!document.querySelector('[data-testid="resultados-produto"]'); })()`,
      "bloco",
    );
    assert.equal(
      await p.js(
        `document.querySelectorAll('[data-testid="resultados-produto"] [data-resultado]').length`,
      ),
      4,
    );
    assert.equal(
      await p.js(`document.querySelector('#resultados-produto').textContent`),
      "Resultados com Progressiva Fio de Luz",
    );
    await p.js(
      `document.querySelector('[data-testid="resultados-produto"]').scrollIntoView({ block: "center" })`,
    );
    await espera(700);
    await foto(p, "produto-1440");
    await p.clicar(botao("Ver todos deste produto"));
    await p.ate(
      `location.search === "?produto=progressiva-fio-de-luz" && ${PRONTA}`,
      "galeria filtrada",
    );
  },
);

console.log(
  `${passou} jornadas passaram${erros.length ? `, ${erros.length} falharam: ${erros.join(" | ")}` : ""}.`,
);
await nav.fechar();
process.exitCode = erros.length ? 1 : 0;
