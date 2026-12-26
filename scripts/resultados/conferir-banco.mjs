/**
 * Regras da galeria conferidas no banco de verdade (Postgres em memória, com o mesmo supabase/resultados.sql). Não usa rede.
 *   PGLITE_DIR=<pasta com o PGlite> node scripts/resultados/conferir-banco.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { abrirBanco, SQL } from "./banco-local.mjs";

const { db, rpc } = await abrirBanco();
const adm = { nome: "Teste Adm", papel: "administrador" };
const rev = { nome: "Teste Revisão", papel: "revisor" };
const ope = { nome: "Teste Operação", papel: "operador" };
let n = 0;
let passou = 0;
const erros = [];
const confere = async (nome, f) => {
  try {
    await f();
    passou++;
  } catch (e) {
    erros.push(nome);
    console.log(
      `FALHOU  ${nome}\n        ${String(e.message).split("\n").slice(0, 6).join("\n        ")}`,
    );
  }
};
const falhaCom = (texto, p) => assert.rejects(p, (e) => String(e.message).includes(texto));
const hoje = (d = 0) =>
  new Date(Date.now() + d * 86_400_000 - 3 * 3_600_000).toISOString().slice(0, 10);

const arquivo = async (formato = "foto", pronto = true) => {
  const a = await rpc("resultados_adm_arquivo", {
    acao: "preparar",
    checksum: (++n).toString(16).padStart(64, "0"),
    formato,
    nome: `teste-${n}`,
    bytes: 1000,
    caminho: `originais/${n}`,
    ator: ope,
  });
  if (pronto)
    await rpc("resultados_adm_arquivo", {
      acao: "terminar",
      id: a.id,
      tipo: "image/webp",
      largura: 800,
      altura: 1000,
      duracao: formato === "video" ? 12_000 : null,
      versoes: [
        {
          nome: "capa-320",
          largura: 320,
          caminho: `copias/${a.id}/capa-320.webp`,
          mime: "image/webp",
          bytes: 10,
        },
        {
          nome: formato === "video" ? "video" : "cheia",
          largura: 800,
          caminho: `copias/${a.id}/x`,
          mime: "video/mp4",
          bytes: 90,
        },
      ],
    });
  return a.id;
};
const termo = async (d = {}) =>
  (
    await rpc("resultados_adm_autorizacoes", {
      acao: "salvar",
      ator: adm,
      dados: {
        referencia: `termo de teste ${++n}`,
        situacao: "valida",
        obtidaEm: hoje(-3),
        responsavel: "Teste",
        pessoas: "Pessoa de teste",
        canais: ["site"],
        direitos: true,
        ...d,
      },
    })
  ).id;
const criar = async (dados = {}, { formato = "foto", arquivos, chave } = {}) => {
  const r = await rpc("resultados_adm_salvar", {
    ator: adm,
    chave,
    arquivos: arquivos ?? [{ id: await arquivo(formato), papel: "principal" }],
    dados: {
      alt: "Imagem de teste",
      vinculo: "nenhum",
      origem: ["cliente"],
      destaque: true,
      autorizacaoId: await termo(),
      ...dados,
    },
  });
  return r.id;
};
const mudar = (ids, acao, extra = {}) =>
  rpc("resultados_adm_mudar", { ids: [ids].flat(), acao, ator: adm, ...extra });
const noAr = async (dados, o) => {
  const id = await criar(dados, o);
  for (const a of ["enviar_revisao", "aprovar", "publicar"]) {
    const [r] = await mudar(id, a);
    assert.equal(r.ok, true, `${a}: ${JSON.stringify(r.erros)}`);
  }
  return id;
};
const lista = (p = {}) => rpc("resultados_lista", { limite: 48, contar: true, ...p });
const tem = async (id, p) => (await lista(p)).itens.some((i) => i.id === id);
const produto = (slug, confirmado = true) => [{ slug, uso: "usado", confirmado }];
/** Some de todo lugar: lista, detalhe, mídia, início, produto e busca. */
const sumiu = async (id, slug) => {
  assert.equal(await tem(id), false, "lista");
  assert.equal(await rpc("resultados_detalhe", { id }), null, "detalhe");
  for (const k of [0, 1])
    assert.equal(await rpc("resultados_midia", { id, n: k, versao: "capa-320" }), null, "mídia");
  assert.equal(
    (await rpc("resultados_inicio", {})).some((i) => i.id === id),
    false,
    "início",
  );
  if (slug) assert.equal(await tem(id, { produtos: [slug] }), false, "produto");
};
const nenhuma = async () => {
  const ids = (
    await rpc("resultados_adm_lista", { situacoes: ["publicado"], limite: 100 })
  ).itens.map((i) => i.id);
  if (ids.length) await mudar(ids, "arquivar");
};

await confere("rodar o SQL de novo não estraga nada", () => db.exec(readFileSync(SQL, "utf8")));
await confere("visitante não alcança nada direto no banco", async () => {
  for (const papel of ["anon", "authenticated"])
    for (const f of [
      "resultados_lista",
      "resultados_detalhe",
      "resultados_adm_lista",
      "resultados_adm_autorizacoes",
      "resultados_equipe_acao",
    ])
      await falhaCom("permission denied", rpc(f, {}, papel));
  for (const t of [
    "resultados_publicacoes",
    "resultados_autorizacoes",
    "resultados_autorias",
    "resultados_auditoria",
    "resultados_aptas",
  ])
    await falhaCom(
      "permission denied",
      db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query(`select * from public.${t}`);
      }),
    );
});

await confere("sem nada publicado, tudo responde vazio", async () => {
  assert.deepEqual(await lista(), { itens: [], proximo: null, total: 0 });
  assert.deepEqual(await rpc("resultados_inicio", {}), []);
});
await confere("rascunho, em revisão e aprovado não aparecem; publicado aparece", async () => {
  const id = await criar();
  for (const a of ["enviar_revisao", "aprovar"]) {
    await sumiu(id);
    assert.equal((await mudar(id, a))[0].ok, true);
  }
  await sumiu(id);
  await mudar(id, "publicar");
  assert.equal(await tem(id), true);
  assert.equal(
    (await rpc("resultados_midia", { id, n: 0, versao: "capa-320" })).mime,
    "image/webp",
  );
});
await confere("cada falta impede a aprovação e diz o motivo", async () => {
  const casos = [
    ["sem_autorizacao", { autorizacaoId: null }],
    ["vinculo_desconhecido", { vinculo: "desconhecido" }],
    ["sem_texto_alternativo", { alt: "" }],
    ["sem_origem", { origem: [] }],
    ["bloqueada", { bloqueios: ["menor"] }],
    ["autorizacao_pendente", { autorizacaoId: await termo({ situacao: "pendente" }) }],
    ["autorizacao_sem_site", { autorizacaoId: await termo({ canais: ["redes"] }) }],
    ["direitos_nao_revisados", { autorizacaoId: await termo({ direitos: false }) }],
    ["autorizacao_vencida", { autorizacaoId: await termo({ validade: hoje(-1) }) }],
  ];
  for (const [motivo, dados] of casos) {
    const id = await criar(dados);
    await mudar(id, "enviar_revisao");
    const [r] = await mudar(id, "aprovar");
    assert.equal(r.ok, false, motivo);
    assert.ok(r.erros.includes(motivo), `${motivo}: ${r.erros}`);
  }
  const quebrada = await criar(
    {},
    { arquivos: [{ id: await arquivo("video", false), papel: "principal" }] },
  );
  await mudar(quebrada, "enviar_revisao");
  assert.ok((await mudar(quebrada, "aprovar"))[0].erros.includes("arquivo_pendente"));
});
await confere("autorização válida exige data, responsável, pessoas e canal", async () => {
  const r = await rpc("resultados_adm_autorizacoes", {
    acao: "salvar",
    ator: adm,
    dados: { referencia: `incompleta ${++n}`, situacao: "valida", canais: ["site"] },
  });
  assert.equal(r.erro, "autorizacao_incompleta");
});
await confere("prazo vencido tira do ar sozinho", async () => {
  const t = await termo({ validade: hoje() });
  const id = await noAr({ autorizacaoId: t, produtos: produto("progressiva-fio-de-luz") });
  assert.equal(await tem(id), true);
  await db.query("update public.resultados_autorizacoes set validade = $1 where id = $2", [
    hoje(-1),
    t,
  ]);
  await sumiu(id, "progressiva-fio-de-luz");
});
await confere(
  "revogar tira tudo da mesma autorização, na hora, e não deixa reimportar",
  async () => {
    const t = await termo();
    const f = await arquivo();
    const a = await noAr(
      { autorizacaoId: t, produtos: produto("botox-vonix") },
      { chave: "teste:revogada", arquivos: [{ id: f, papel: "principal" }] },
    );
    const b = await noAr({ autorizacaoId: t }, { formato: "video" });
    await falhaCom(
      "sem_permissao",
      rpc("resultados_adm_autorizacoes", {
        acao: "revogar",
        id: t,
        motivo: "pedido da pessoa",
        ator: rev,
      }),
    );
    await falhaCom(
      "falta_motivo",
      rpc("resultados_adm_autorizacoes", { acao: "revogar", id: t, motivo: "", ator: adm }),
    );
    assert.equal(
      (
        await rpc("resultados_adm_autorizacoes", {
          acao: "revogar",
          id: t,
          motivo: "pedido da pessoa",
          ator: adm,
        })
      ).retiradas,
      2,
    );
    await sumiu(a, "botox-vonix");
    await sumiu(b);
    const linhas = [
      { linha: 1, chave: "teste:revogada", dados: { formato: "foto" }, arquivos: [] },
      { linha: 2, chave: "teste:outra-chave", dados: { formato: "foto" }, arquivos: [{ id: f }] },
    ];
    const r = await rpc("resultados_adm_importar", {
      origem: "planilha",
      simular: false,
      linhas,
      ator: ope,
    });
    assert.deepEqual(
      r.linhas.map((l) => l.motivo),
      ["retirada_nao_volta", "retirada_nao_volta"],
    );
    const de = await rpc("resultados_adm_arquivo", { acao: "ler", id: f });
    assert.equal(
      (
        await rpc("resultados_adm_arquivo", {
          acao: "preparar",
          checksum: de.checksum,
          formato: "foto",
          ator: ope,
        })
      ).erro,
      "arquivo_retirado",
    );
  },
);
await confere(
  "papéis: quem opera não aprova, não publica, não libera bloqueio nem direito",
  async () => {
    const id = await criar({ autorizacaoId: null, bloqueios: ["musica"], destaque: false });
    for (const acao of ["aprovar", "publicar", "rejeitar", "arquivar", "retirar", "autorizar"])
      await falhaCom("sem_permissao", mudar(id, acao, { ator: ope, motivo: "teste de papel" }));
    for (const acao of ["retirar", "restaurar"])
      await falhaCom("sem_permissao", mudar(id, acao, { ator: rev, motivo: "teste de papel" }));
    await falhaCom("sem_permissao", rpc("resultados_adm_destaques", { posicoes: [], ator: rev }));
    await falhaCom(
      "sem_permissao",
      rpc("resultados_equipe_acao", {
        acao: "criar",
        nome: "Intrusa",
        papel: "administrador",
        hash: "x",
        ator: rev,
      }),
    );
    await falhaCom(
      "sem_permissao",
      rpc("resultados_adm_autorizacoes", {
        acao: "salvar",
        ator: ope,
        dados: { referencia: "tentativa", situacao: "valida" },
      }),
    );
    const t = await termo();
    await mudar(id, "editar", {
      ator: ope,
      dados: { bloqueios: [], destaque: true, autorizacaoId: t, legenda: "texto novo" },
    });
    const f = await rpc("resultados_adm_ficha", { id });
    assert.deepEqual(
      [f.bloqueios, f.destaque, f.autorizacao, f.legenda],
      [["musica"], false, null, "texto novo"],
    );
  },
);
await confere(
  "lote mostra o efeito antes, responde item por item e não dá direito a ninguém",
  async () => {
    const bom = await criar();
    const ruim = await criar({ autorizacaoId: null });
    await mudar([bom, ruim], "enviar_revisao");
    const previa = await mudar([bom, ruim], "aprovar", { simular: true });
    assert.deepEqual(
      [bom, ruim].map((id) => previa.find((r) => r.id === id).ok),
      [true, false],
    );
    assert.equal((await rpc("resultados_adm_ficha", { id: bom })).situacao, "em_revisao");
    await mudar([bom, ruim], "aprovar");
    assert.equal((await rpc("resultados_adm_ficha", { id: bom })).situacao, "aprovado");
    assert.equal((await rpc("resultados_adm_ficha", { id: ruim })).situacao, "em_revisao");
  },
);
await confere("somar em lote não apaga o que já existia, e repetir dá no mesmo", async () => {
  const id = await criar({ produtos: produto("botox-vonix"), textura: ["liso"] });
  for (let i = 0; i < 2; i++)
    await mudar(id, "editar", {
      dados: { somarProdutos: produto("coco-nutri"), somarEtiquetas: { textura: ["cacheado"] } },
    });
  const f = await rpc("resultados_adm_ficha", { id });
  assert.deepEqual(f.produtos.map((p) => p.slug).sort(), ["botox-vonix", "coco-nutri"]);
  assert.deepEqual(
    f.etiquetas.filter((e) => e.grupo === "textura").map((e) => e.valor),
    ["cacheado", "liso"],
  );
});
await confere("duas pessoas editando: a segunda recebe aviso, sem apagar a primeira", async () => {
  const id = await criar();
  const { versao } = await rpc("resultados_adm_ficha", { id });
  assert.equal(
    (await rpc("resultados_adm_salvar", { id, versao, ator: rev, dados: { legenda: "primeira" } }))
      .ok,
    true,
  );
  assert.equal(
    (await rpc("resultados_adm_salvar", { id, versao, ator: rev, dados: { legenda: "segunda" } }))
      .erro,
    "conflito",
  );
  assert.equal((await rpc("resultados_adm_ficha", { id })).legenda, "primeira");
});
await confere(
  "mudança de quem opera em item no ar vira proposta, sem trocar o que o público vê",
  async () => {
    const id = await noAr({ legenda: "no ar" });
    const { versao } = await rpc("resultados_adm_ficha", { id });
    assert.equal(
      (
        await rpc("resultados_adm_salvar", {
          id,
          versao,
          ator: ope,
          dados: { legenda: "proposta" },
        })
      ).proposta,
      true,
    );
    assert.equal((await rpc("resultados_detalhe", { id })).legenda, "no ar");
    assert.equal((await rpc("resultados_adm_ficha", { id })).propostaDados.legenda, "proposta");
  },
);
await confere("antes e depois só com par completo e prova da sequência", async () => {
  const [a, b] = [await arquivo(), await arquivo()];
  const par = [
    { id: a, papel: "antes" },
    { id: b, papel: "depois" },
  ];
  const semProva = await criar({ tipo: "comparacao", parValidado: true }, { arquivos: par });
  await mudar(semProva, "enviar_revisao");
  assert.ok((await mudar(semProva, "aprovar"))[0].erros.includes("par_incompleto"));
  const meio = await criar(
    { tipo: "comparacao", parValidado: true, parProva: "mesma sessão" },
    { arquivos: [{ id: await arquivo(), papel: "antes" }] },
  );
  await mudar(meio, "enviar_revisao");
  assert.ok((await mudar(meio, "aprovar"))[0].erros.includes("par_incompleto"));
  const certo = await noAr(
    { tipo: "comparacao", parValidado: true, parProva: "mesma sessão, fotos 1 e 2" },
    {
      arquivos: [
        { id: await arquivo(), papel: "antes" },
        { id: await arquivo(), papel: "depois" },
      ],
    },
  );
  assert.equal(await tem(certo, { par: true }), true);
  assert.equal((await lista({ par: true })).total, 1, "conta como uma publicação");
});
await confere("nome só aparece com autorização de nome e sem anonimato", async () => {
  const autoria = (anonima) => ({
    chave: `pessoa-${++n}`,
    nome: "NOME INTERNO SECRETO",
    credito: "Crédito de Teste",
    anonima,
  });
  const casos = [
    [autoria(true), await termo({ nome: true }), null],
    [autoria(false), await termo({ nome: false }), null],
    [autoria(false), await termo({ nome: true }), "Crédito de Teste"],
  ];
  for (const [a, autorizacaoId, credito] of casos) {
    const id = await noAr({ autoria: a, autorizacaoId, anotacao: "ANOTACAO SECRETA" });
    const d = await rpc("resultados_detalhe", { id });
    assert.equal(d.credito, credito);
    assert.doesNotMatch(
      JSON.stringify([d, await lista()]),
      /SECRET|termo de teste|Pessoa de teste|originais|copias|checksum|autoriza/i,
      "nada privado na resposta pública",
    );
  }
});
await confere(
  "afiliada e profissional ao mesmo tempo aparece nos dois filtros, uma vez só",
  async () => {
    const id = await noAr({ vinculo: "afiliada_recebido", origem: ["profissional"] });
    for (const o of ["afiliada", "profissional"])
      assert.equal(await tem(id, { origens: [o] }), true, o);
    const juntos = (await lista({ origens: ["afiliada", "profissional"] })).itens.filter(
      (i) => i.id === id,
    );
    assert.equal(juntos.length, 1);
    assert.equal(juntos[0].vinculo, "afiliada_recebido");
  },
);
await confere(
  "filtros: OU na mesma dimensão, E entre dimensões; produto não confirmado fica de fora",
  async () => {
    const fl = await noAr(
      {
        produtos: produto("progressiva-fio-de-luz"),
        objetivo: ["brilho"],
        legenda: "Aplicação no salão",
      },
      { formato: "video" },
    );
    const cn = await noAr({ produtos: produto("kit-coco-nutri"), objetivo: ["hidratacao"] });
    const duvida = await noAr({ produtos: produto("progressiva-fio-de-luz", false) });
    assert.equal(await tem(fl, { produtos: ["progressiva-fio-de-luz", "kit-coco-nutri"] }), true);
    assert.equal(await tem(cn, { produtos: ["progressiva-fio-de-luz", "kit-coco-nutri"] }), true);
    assert.equal(
      await tem(cn, { produtos: ["progressiva-fio-de-luz", "kit-coco-nutri"], formato: "video" }),
      false,
    );
    assert.equal(
      await tem(fl, { produtos: ["progressiva-fio-de-luz"], objetivos: ["hidratacao"] }),
      false,
    );
    assert.equal(await tem(duvida, { produtos: ["progressiva-fio-de-luz"] }), false);
    assert.equal(await tem(duvida), true, "em Tudo ela aparece");
    assert.deepEqual(
      (await rpc("resultados_detalhe", { id: duvida })).produtos,
      [],
      "sem produto inventado",
    );
    assert.equal(await tem(fl, { palavras: ["fio", "luz"] }), true, "busca por produto");
    assert.equal(await tem(fl, { palavras: ["aplicacao"] }), true, "busca sem acento na legenda");
    assert.equal(await tem(duvida, { palavras: ["fio", "luz"] }), false);
    assert.equal(
      (await lista({ palavras: ["'; drop table x --"] })).total,
      0,
      "texto estranho não quebra",
    );
  },
);
await confere("cursor: percorre tudo sem repetir nem pular, nas duas ordens", async () => {
  for (let i = 0; i < 12; i++) await noAr({ prioridade: i % 3 });
  // Mesma hora em vários: o identificador desempata.
  await db.query(
    "update public.resultados_publicacoes set publicado_em = date_trunc('hour', now()) where situacao = 'publicado'",
  );
  for (const ordem of ["destaque", "recentes"]) {
    const vistos = [];
    let cursor = null;
    let total;
    do {
      const r = await rpc("resultados_lista", { limite: 5, ordem, cursor, contar: !cursor });
      total ??= r.total;
      vistos.push(...r.itens.map((i) => i.id));
      cursor = r.proximo;
    } while (cursor);
    assert.equal(vistos.length, total, ordem);
    assert.equal(new Set(vistos).size, total, ordem);
  }
});
await confere("início com 0, 1, 5, 6 e mais de 6: nunca repete, nunca passa de 6", async () => {
  await nenhuma();
  let feitos = 0;
  for (const alvo of [0, 1, 5, 6, 9]) {
    while (feitos < alvo) {
      await noAr(
        {
          produtos: produto(
            ["botox-vonix", "progressiva-fio-de-luz", "kit-coco-nutri"][feitos % 3],
          ),
        },
        { formato: feitos % 2 ? "video" : "foto" },
      );
      feitos++;
    }
    const ids = (await rpc("resultados_inicio", {})).map((i) => i.id);
    assert.equal(ids.length, Math.min(alvo, 6), `com ${alvo}`);
    assert.equal(new Set(ids).size, ids.length);
  }
});
await confere("início sozinho varia pessoa e produto e não enfileira embalagem", async () => {
  await nenhuma();
  const mesma = { chave: "mesma-pessoa", nome: "x", anonima: true };
  for (let i = 0; i < 4; i++) await noAr({ autoria: mesma, produtos: produto("botox-vonix") });
  for (let i = 0; i < 4; i++) await noAr({ tipo: "embalagem" });
  const outras = [];
  for (const s of [
    "progressiva-fio-de-luz",
    "kit-coco-nutri",
    "mascara-fio-de-luz",
    "sos-vonix",
    "teia-desmaia",
  ])
    outras.push(
      await noAr(
        { tipo: "resultado", produtos: produto(s) },
        { formato: outras.length % 2 ? "video" : "foto" },
      ),
    );
  const r = await rpc("resultados_inicio", {});
  assert.equal(r.length, 6);
  assert.ok(
    outras.every((id) => r.some((i) => i.id === id)),
    "as variadas entram antes",
  );
  assert.equal(r.filter((i) => i.tipo === "embalagem").length, 0);
});
await confere(
  "destaques: ordem escolhida fica gravada, sem repetir, e o retirado sai",
  async () => {
    await nenhuma();
    const ids = [];
    for (let i = 0; i < 7; i++) ids.push(await noAr());
    const ordem = [ids[3], ids[0], ids[5]];
    const salvar = (posicoes) => rpc("resultados_adm_destaques", { posicoes, ator: adm });
    await falhaCom("destaques_invalidos", salvar([ids[0], ids[0]]));
    await falhaCom("destaques_invalidos", salvar(ids));
    assert.equal((await salvar(ordem)).ok, true);
    const semAval = await noAr({ destaque: false });
    assert.equal((await salvar([semAval])).erro, "destaque_inapto");
    assert.deepEqual(
      (await rpc("resultados_inicio", {})).slice(0, 3).map((i) => i.id),
      ordem,
    );
    await salvar([ids[5], ids[3], ids[0]]);
    assert.deepEqual(
      (await rpc("resultados_inicio", {})).slice(0, 3).map((i) => i.id),
      [ids[5], ids[3], ids[0]],
    );
    await mudar(ids[3], "retirar", { motivo: "teste de retirada" });
    const depois = (await rpc("resultados_inicio", {})).map((i) => i.id);
    assert.deepEqual(depois.slice(0, 2), [ids[5], ids[0]]);
    assert.equal(depois.length, 6, "completa o lugar que sobrou");
    await sumiu(ids[3]);
  },
);
await confere(
  "importação: simular não grava, repetir não duplica, planilha corrigida completa",
  async () => {
    const f = await arquivo();
    const t = `termo de planilha ${++n}`;
    await termo({ referencia: t });
    const linhas = [
      {
        linha: 2,
        chave: "p:1",
        dados: { formato: "foto", legenda: "um", produtos: produto("botox-vonix") },
        arquivos: [{ id: f }],
        autorizacao: t,
      },
      {
        linha: 3,
        chave: "p:2",
        dados: { formato: "foto", legenda: "dois" },
        arquivos: [],
        pendencias: ["arquivo_nao_encontrado"],
      },
      { linha: 4, chave: "p:1", dados: { formato: "foto" }, arquivos: [] },
      { linha: 5, chave: "p:3", erro: "tipo_invalido" },
    ];
    const quantas = async () =>
      (await db.query("select count(*)::int c from public.resultados_publicacoes")).rows[0].c;
    const antes = await quantas();
    const imp = (l, simular) =>
      rpc("resultados_adm_importar", {
        origem: "planilha",
        nome: "teste",
        linhas: l,
        simular,
        ator: ope,
      });
    assert.deepEqual((await imp(linhas, true)).resumo, { pendente: 2, erro: 2 });
    assert.equal(await quantas(), antes, "simulação não grava");
    const um = await imp(linhas, false);
    assert.deepEqual(um.resumo, { pendente: 2, erro: 2 });
    assert.equal(await quantas(), antes + 2);
    const dois = await imp(linhas, false);
    assert.deepEqual(dois.resumo, { vinculada: 2, erro: 2 });
    assert.equal(await quantas(), antes + 2, "segunda vez não duplica");
    const g = await arquivo();
    const tres = await imp([{ ...linhas[1], arquivos: [{ id: g }], pendencias: [] }], false);
    assert.equal(tres.linhas[0].motivo, "completada");
    const ficha = await rpc("resultados_adm_ficha", { id: tres.linhas[0].id });
    assert.deepEqual([ficha.arquivos.length, ficha.motivo, ficha.situacao], [1, "", "em_revisao"]);
    assert.equal(
      (await rpc("resultados_adm_importacoes", { id: um.importacao })).length,
      4,
      "relatório com uma linha por linha da planilha",
    );
  },
);
await confere(
  "planilha do operador não liga autorização, nem repetida, nem mostra quem é anônimo",
  async () => {
    const t = `termo de operador ${++n}`;
    await termo({ referencia: t });
    const linhas = [
      {
        linha: 2,
        chave: `planilha:op-${n}`,
        dados: { formato: "foto" },
        arquivos: [{ id: await arquivo() }],
        autorizacao: t,
      },
    ];
    const imp = () =>
      rpc("resultados_adm_importar", {
        origem: "planilha",
        nome: "teste",
        linhas,
        simular: false,
        ator: ope,
      });
    const um = await imp();
    await imp();
    const ficha = await rpc("resultados_adm_ficha", { id: um.linhas[0].id });
    assert.ok(!ficha.autorizacao, "continua sem autorização");
    assert.ok(ficha.motivo.includes("autorizacao_a_ligar"));
    const chave = `pessoa escondida ${n}`;
    const id = await noAr({
      autorizacaoId: await termo({ nome: true }),
      autoria: { chave, nome: "Nome Teste", credito: "Nome Teste", anonima: false },
    });
    assert.ok(JSON.stringify(await rpc("resultados_detalhe", { id })).includes("Nome Teste"));
    await rpc("resultados_adm_salvar", {
      ator: ope,
      arquivos: [{ id: await arquivo("foto"), papel: "principal" }],
      dados: { autoria: { chave, nome: "Nome Teste", credito: "Nome Teste", anonima: true } },
    });
    assert.ok(!JSON.stringify(await rpc("resultados_detalhe", { id })).includes("Nome Teste"));
  },
);
await confere("grade antiga na volta: retirado e revogado continuam fora", async () => {
  const a = await noAr({}, { chave: "legado:foto:teste:1" });
  const b = await noAr({}, { chave: "legado:video:2" });
  assert.equal((await rpc("resultados_legado_fora", {})).includes("legado:foto:teste:1"), false);
  await mudar(a, "retirar", { motivo: "pedido da pessoa" });
  const { autorizacao } = await rpc("resultados_adm_ficha", { id: b });
  await rpc("resultados_adm_autorizacoes", {
    acao: "revogar",
    id: autorizacao.id,
    motivo: "pedido da pessoa",
    ator: adm,
  });
  const fora = await rpc("resultados_legado_fora", {});
  assert.ok(fora.includes("legado:foto:teste:1") && fora.includes("legado:video:2"));
  // O mesmo arquivo em dois lugares da grade antiga e, depois, numa publicação nova: tirou de uma, sai de todos.
  const mesmo = await arquivo("foto");
  await rpc("resultados_adm_importar", {
    nome: "grade antiga (teste)",
    origem: "legado",
    simular: false,
    ator: adm,
    linhas: [
      {
        linha: 1,
        chave: "legado:video:3",
        arquivos: [{ id: mesmo, papel: "principal" }],
        antigo: { ocorrencias: [{ chave: "legado:video:3" }, { chave: "legado:video:4" }] },
        dados: { formato: "foto", tipo: "outro" },
        pendencias: [],
      },
    ],
  });
  const nova = await noAr({}, { arquivos: [{ id: mesmo, papel: "principal" }] });
  assert.ok(!(await rpc("resultados_legado_fora", {})).includes("legado:video:4"));
  await mudar(nova, "retirar", { motivo: "pedido da pessoa" });
  const depois = await rpc("resultados_legado_fora", {});
  assert.ok(depois.includes("legado:video:3") && depois.includes("legado:video:4"));
});
await confere("arquivo retirado sai de toda publicação e não volta em outra", async () => {
  const mesmo = await arquivo("foto");
  const um = await noAr({}, { arquivos: [{ id: mesmo, papel: "principal" }] });
  const dois = await noAr({}, { arquivos: [{ id: mesmo, papel: "principal" }] });
  assert.ok(await rpc("resultados_detalhe", { id: dois }));
  await mudar(um, "retirar", { motivo: "pedido da pessoa" });
  assert.equal(await rpc("resultados_detalhe", { id: dois }), null);
  const nova = await rpc("resultados_adm_salvar", {
    ator: adm,
    arquivos: [{ id: mesmo, papel: "principal" }],
    dados: {},
  });
  assert.equal(nova.erro, "arquivo_retirado");
});
await confere("operador não muda o nome nem o anonimato de quem já está cadastrado", async () => {
  const id = await noAr({
    autoria: { chave: "pessoa x", nome: "Pessoa X", credito: "", anonima: true },
  });
  await rpc("resultados_adm_salvar", {
    ator: ope,
    arquivos: [{ id: await arquivo("foto"), papel: "principal" }],
    dados: {
      autoria: {
        chave: "pessoa x",
        nome: "Outra",
        credito: "Outra",
        anonima: false,
        alterar: true,
      },
    },
  });
  const d = await rpc("resultados_detalhe", { id });
  assert.ok(!JSON.stringify(d).includes("Outra"));
});
await confere("fila: tenta de novo com espera e desiste na 5ª", async () => {
  const id = await arquivo("video", false);
  await rpc("resultados_adm_arquivo", {
    acao: "falhar",
    id,
    estado: "na_fila",
    erro: "precisa_converter",
  });
  for (let i = 1; i <= 5; i++) {
    const t = await rpc("resultados_fila_pegar", {});
    assert.deepEqual([t.id, t.tentativa], [id, i]);
    assert.equal(await rpc("resultados_fila_pegar", {}), null, "um por vez");
    const r = await rpc("resultados_fila_falhou", { id, erro: "erro de teste" });
    assert.equal(r.estado, i === 5 ? "falhou" : "pendente");
    await db.query("update public.resultados_fila set proxima_em = now()");
  }
  assert.equal((await rpc("resultados_adm_arquivo", { acao: "ler", id })).estado, "erro");
});
await confere("equipe: código trocado ou pessoa desligada perde a entrada", async () => {
  const c = await rpc("resultados_equipe_acao", {
    acao: "criar",
    nome: "Pessoa Teste",
    papel: "operador",
    hash: "h1",
    ator: adm,
  });
  const conferir = (geracao) =>
    rpc("resultados_equipe_acao", { acao: "conferir", id: c.id, geracao });
  assert.equal((await conferir(1)).ok, true);
  await rpc("resultados_equipe_acao", { acao: "trocar_codigo", id: c.id, hash: "h2", ator: adm });
  assert.equal((await conferir(1)).ok, false);
  assert.equal((await rpc("resultados_equipe_acao", { acao: "entrar", hash: "h1" })).ok, false);
  await rpc("resultados_equipe_acao", { acao: "mudar", id: c.id, ativo: false, ator: adm });
  assert.equal((await rpc("resultados_equipe_acao", { acao: "entrar", hash: "h2" })).ok, false);
  assert.doesNotMatch(
    JSON.stringify(await rpc("resultados_equipe_acao", { acao: "listar", ator: adm })),
    /h1|h2|hash/,
  );
});
await confere("tudo o que a equipe fez ficou registrado", async () => {
  const { rows } = await db.query("select distinct acao from public.resultados_auditoria");
  for (const a of [
    "criar",
    "editar",
    "aprovar",
    "publicar",
    "retirar",
    "autorizacao_revogar",
    "importar",
    "destaques",
    "equipe_criar",
    "propor_mudanca",
  ])
    assert.ok(
      rows.some((r) => r.acao === a),
      a,
    );
});

console.log(`${passou} conferências passaram${erros.length ? `, ${erros.length} falharam` : ""}.`);
await db.close();
process.exitCode = erros.length ? 1 : 0;
