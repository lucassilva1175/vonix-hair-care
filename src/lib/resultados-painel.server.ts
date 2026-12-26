import { createHmac, randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { env } from "./env.server";
import { igual } from "./jornada.server";
import { criarCracha, crachaVale } from "./painel-entrada.server";
import { catalogo, OBJETIVOS, ORIGENS, TEXTURAS, TIPOS } from "./resultados";
import { type ArquivoAchado, montarPublicacoes, validarPlanilha } from "./resultados-csv";
import {
  type Autorizacao,
  COPIAS,
  type Item,
  LIMITES,
  type LinhaImportada,
  type Papel,
} from "./resultados-painel";
import { ErroDoBanco, enderecoPrevia, rpc } from "./resultados.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";
import { products } from "./store";
import { senhaConfere } from "./trava-senha.server";

/** Gestão da galeria. Todo pedido confere aqui quem é a pessoa e o que o papel dela permite; a tela não decide nada. */

type Ator = { nome: string; papel: Papel };
const NIVEL: Record<Papel, number> = { operador: 1, revisor: 2, administrador: 3 };
const TURNO = 12 * 3_600_000;

const selo = (texto: string) =>
  createHmac("sha256", `${env("SUPABASE_SERVICE_ROLE_KEY")}\nresultados-equipe`).update(texto);
/** Código pessoal: 60 bits sorteados. No banco fica só o resumo dele. */
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const novoCodigo = () =>
  `VX-${Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => LETRAS[randomInt(LETRAS.length)]).join("")).join("-")}`;
const limparCodigo = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
const resumoDoCodigo = (c: string) => selo(`codigo:${limparCodigo(c)}`).digest("hex");
type Pessoa = { ok: boolean; id: number; nome: string; papel: Papel; geracao: number };
const crachaDaEquipe = (p: Pessoa, agora = Date.now()) => {
  const corpo = `${p.id}.${p.geracao}.${agora + TURNO}`;
  return `eq.${corpo}.${selo(`cracha:${corpo}`).digest("base64url")}`;
};

/** Desligar a pessoa, mudar o papel ou trocar o código vale já no próximo pedido: o banco é consultado sempre. */
async function quemE(cracha: string, agora = Date.now()): Promise<Ator | null> {
  if (crachaVale(cracha, agora)) return { nome: "Dono", papel: "administrador" };
  const m = cracha.match(/^eq\.((\d{1,9})\.(\d{1,6})\.(\d{10,16}))\.([\w-]{30,60})$/);
  if (!m || Number(m[4]) < agora || !igual(m[5]!, selo(`cracha:${m[1]}`).digest("base64url")))
    return null;
  const p = await rpc<Pessoa>("resultados_equipe_acao", {
    acao: "conferir",
    id: Number(m[2]),
    geracao: Number(m[3]),
  });
  return p.ok ? { nome: p.nome, papel: p.papel } : null;
}

export async function entrar(senha: string) {
  const segredo = env("PANEL_PASSWORD");
  if (!segredo)
    return {
      ok: false as const,
      reason: "Painel desligado: falta cadastrar a senha do painel (PANEL_PASSWORD).",
    };
  const codigo = limparCodigo(senha);
  const pessoa = /^VX[A-Z0-9]{12}$/.test(codigo)
    ? await rpc<Pessoa>("resultados_equipe_acao", {
        acao: "entrar",
        hash: resumoDoCodigo(codigo),
      }).catch(() => null)
    : null;
  const r = await senhaConfere(() => !!pessoa?.ok || igual(senha, segredo));
  if (!r.ok) return { ok: false as const, reason: r.motivo };
  return pessoa?.ok
    ? { ok: true as const, cracha: crachaDaEquipe(pessoa), nome: pessoa.nome, papel: pessoa.papel }
    : { ok: true as const, cracha: criarCracha(), nome: "Dono", papel: "administrador" as Papel };
}

// ---------------------------------------------------------------- pasta de mídia

const cabecalhos = () => {
  const { "content-type": _, ...h } = cabecalhosDoBanco(env("SUPABASE_SERVICE_ROLE_KEY"));
  return h;
};
const pasta = (caminho: string) => `${env("SUPABASE_URL")}/storage/v1/object/${caminho}`;

/** Endereço de envio que vale para um arquivo só e por pouco tempo. A chave do banco nunca vai para o navegador. */
async function assinarEnvio(caminho: string) {
  const r = await fetch(pasta(`upload/sign/resultados/${caminho}`), {
    method: "POST",
    headers: { ...cabecalhos(), "content-type": "application/json", "x-upsert": "true" },
    body: "{}",
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new ErroDoBanco("pasta_falhou", r.status);
  return `${env("SUPABASE_URL")}/storage/v1${((await r.json()) as { url: string }).url}`;
}
/** Tira a cópia do caminho que o navegador recebeu: depois disso, aquele endereço de envio não troca mais o que vai ao ar. */
async function mover(de: string, para: string) {
  const r = await fetch(pasta("move"), {
    method: "POST",
    headers: { ...cabecalhos(), "content-type": "application/json" },
    body: JSON.stringify({ bucketId: "resultados", sourceKey: de, destinationKey: para }),
    signal: AbortSignal.timeout(15_000),
  });
  if (r.status >= 500) throw new ErroDoBanco("pasta_falhou", r.status);
  return r.ok;
}
async function comecoDoArquivo(caminho: string, quanto = 65_536) {
  const r = await fetch(pasta(`resultados/${caminho}`), {
    headers: { ...cabecalhos(), range: `bytes=0-${quanto - 1}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (r.status >= 500) throw new ErroDoBanco("pasta_falhou", r.status);
  if (!r.ok) return null;
  const total = Number(
    r.headers.get("content-range")?.split("/")[1] ?? r.headers.get("content-length"),
  );
  return { total, bytes: new Uint8Array(await r.arrayBuffer()).subarray(0, quanto) };
}

const texto4 = (b: Uint8Array, i: number) =>
  String.fromCharCode(b[i] ?? 0, b[i + 1] ?? 0, b[i + 2] ?? 0, b[i + 3] ?? 0);
/** Tipo pelo conteúdo, nunca pelo nome. */
export function tipoReal(
  b: Uint8Array,
): "image/jpeg" | "image/png" | "image/webp" | "video/mp4" | "video/quicktime" | "" {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && texto4(b, 1).startsWith("PNG") && b[4] === 0x0d && b[5] === 0x0a)
    return "image/png";
  if (texto4(b, 0) === "RIFF" && texto4(b, 8) === "WEBP") return "image/webp";
  if (texto4(b, 4) === "ftyp")
    return texto4(b, 8) === "qt  "
      ? "video/quicktime"
      : /^(isom|iso\d|mp4\d|avc1|M4V |MSNV|dash|3gp\d)$/.test(texto4(b, 8))
        ? "video/mp4"
        : "";
  return "";
}
/** Medida escrita dentro da imagem. */
export function medidaDaImagem(b: Uint8Array): [number, number] | null {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (tipoReal(b) === "image/webp") {
      const k = texto4(b, 12);
      if (k === "VP8 ") return [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff];
      if (k === "VP8L") {
        const v = d.getUint32(21, true);
        return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
      }
      if (k === "VP8X")
        return [
          (b[24]! | (b[25]! << 8) | (b[26]! << 16)) + 1,
          (b[27]! | (b[28]! << 8) | (b[29]! << 16)) + 1,
        ];
    }
    if (tipoReal(b) === "image/jpeg")
      for (let i = 2; i < b.length - 9;) {
        if (b[i] !== 0xff) return null;
        const m = b[i + 1]!;
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
          return [d.getUint16(i + 7), d.getUint16(i + 5)];
        i += 2 + d.getUint16(i + 2);
      }
  } catch {
    /* cortada ou estragada */
  }
  return null;
}
/** MP4 que toca em qualquer navegador: índice no começo e vídeo H.264. */
export function mp4Toca(b: Uint8Array) {
  if (tipoReal(b) !== "video/mp4") return false;
  const depois = new DataView(b.buffer, b.byteOffset).getUint32(0);
  return (
    texto4(b, depois + 4) === "moov" &&
    Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes("avc1")
  );
}

const extensao = { "image/webp": "webp", "image/jpeg": "jpg", "video/mp4": "mp4" } as const;
const caminhoDaCopia = (id: number, nome: string, mime: keyof typeof extensao) =>
  `copias/${id}/${nome}.${extensao[mime]}`;

// ---------------------------------------------------------------- ações

const comMini = <T extends Item>(i: T): T => ({
  ...i,
  arquivos: i.arquivos.map((a) =>
    a.estado === "pronto"
      ? {
          ...a,
          mini: enderecoPrevia(a.id, "capa-320"),
          cheia: enderecoPrevia(a.id, a.formato === "video" ? "video" : "cheia"),
        }
      : a,
  ),
});

const curto = (n: number) => z.string().trim().max(n);
const id = z.string().regex(/^[a-z0-9]{8,32}$/);
const ids = z.array(id).min(1).max(LIMITES.porVez);
const umDe = (l: readonly { id: string }[]) => z.string().refine((v) => l.some((o) => o.id === v));
const slug = z.string().refine((v) => products.some((p) => p.slug === v));
const produto = z.object({ slug, uso: z.enum(["usado", "apresentado"]), confirmado: z.boolean() });
const etiquetas = {
  origem: z.array(umDe(ORIGENS)).max(3),
  objetivo: z.array(umDe(OBJETIVOS)).max(20),
  textura: z.array(umDe(TEXTURAS)).max(4),
};
const dadosDaFicha = z
  .object({
    tipo: umDe(TIPOS),
    legenda: curto(600),
    relato: curto(3000),
    alt: curto(300),
    transcricao: curto(20_000),
    tempoUso: curto(80),
    vinculo: z.enum([
      "desconhecido",
      "nenhum",
      "afiliada",
      "recebido",
      "afiliada_recebido",
      "pago",
    ]),
    parValidado: z.boolean(),
    parProva: curto(300),
    foco: z.tuple([z.number().int().min(0).max(100), z.number().int().min(0).max(100)]),
    capaId: z.number().int().positive().nullable(),
    bloqueios: z.array(z.enum(["sensivel", "menor", "titularidade", "musica"])).max(4),
    anotacao: curto(1000),
    destaque: z.boolean(),
    prioridade: z.number().int().min(0).max(100),
    autorizacaoId: z.number().int().positive().nullable(),
    papeis: z
      .array(
        z.object({
          arquivo: z.number().int().positive(),
          papel: z.enum(["principal", "antes", "depois", "extra"]),
        }),
      )
      .max(10),
    produtos: z.array(produto).max(20),
    ...etiquetas,
    autoria: z.object({
      chave: curto(80),
      nome: curto(80),
      credito: curto(80),
      anonima: z.boolean(),
    }),
  })
  .partial()
  .strict();
const dadosDoLote = z
  .object({
    vinculo: dadosDaFicha.shape.vinculo,
    tipo: dadosDaFicha.shape.tipo,
    destaque: dadosDaFicha.shape.destaque,
    tempoUso: dadosDaFicha.shape.tempoUso,
    autorizacaoId: z.number().int().positive(),
    confirmarProdutos: z.boolean(),
    somarProdutos: z.array(produto).min(1).max(20),
    somarEtiquetas: z.object(etiquetas).partial().strict(),
  })
  .partial()
  .strict();
const dia = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/)
  .default("");

type Acao = {
  papel: Papel;
  entrada: z.ZodTypeAny;
  fazer: (d: unknown, ator: Ator) => Promise<unknown>;
};
const acao = <S extends z.ZodTypeAny>(
  papel: Papel,
  entrada: S,
  fazer: (d: z.output<S>, ator: Ator) => Promise<unknown>,
): Acao => ({ papel, entrada, fazer: (d, ator) => fazer(d as z.output<S>, ator) });

const formato = z.enum(["foto", "video"]);
const ACOES: Record<string, Acao> = {
  totais: acao("operador", z.object({}), () => rpc("resultados_adm_totais")),
  lista: acao(
    "operador",
    z.object({
      situacoes: z.array(z.string().max(20)).max(7).default([]),
      formato: z.enum(["", "foto", "video"]).default(""),
      produto: curto(120).default(""),
      origem: curto(20).default(""),
      problema: z
        .enum([
          "",
          "sem_produto",
          "duplicado",
          "quebrado",
          "sem_comprovacao",
          "vencendo",
          "vencida",
          "proposta",
          "destacavel",
        ])
        .default(""),
      texto: curto(80).default(""),
      antes: z.number().int().nullable().default(null),
      limite: z.number().int().max(100).default(40),
    }),
    async (d) => {
      const r = await rpc<{ itens: Item[] }>("resultados_adm_lista", d);
      return { ...r, itens: r.itens.map(comMini) };
    },
  ),
  ficha: acao("operador", z.object({ id }), async (d) => {
    const f = await rpc<Item | null>("resultados_adm_ficha", d);
    return f && comMini(f);
  }),
  salvar: acao(
    "operador",
    z.object({
      id: id.or(z.literal("")).default(""),
      versao: z.number().int().optional(),
      dados: dadosDaFicha.extend({ formato }).partial().strict(),
      usouProposta: z.boolean().default(false),
      arquivos: z
        .array(
          z.object({
            id: z.number().int().positive(),
            papel: z.enum(["principal", "antes", "depois", "extra"]),
          }),
        )
        .max(10)
        .default([]),
    }),
    // Publicação nova sempre nasce de um arquivo enviado.
    (d, ator) =>
      d.id || d.arquivos.length
        ? rpc("resultados_adm_salvar", { ...d, ator })
        : Promise.resolve({ ok: false, erro: "sem_arquivo" }),
  ),
  mudar: acao(
    "operador",
    z.object({
      ids,
      acao: z.string().max(30),
      motivo: curto(300).default(""),
      dados: dadosDoLote.default({}),
      simular: z.boolean().default(false),
    }),
    (d, ator) => rpc("resultados_adm_mudar", { ...d, ator }, 30_000),
  ),
  destaques: acao(
    "operador",
    z.object({ posicoes: z.array(id).max(6).optional() }),
    async ({ posicoes }, ator) => {
      const r = await rpc<{ ok: boolean; escolhidos?: Item[]; inicio?: Item[] }>(
        "resultados_adm_destaques",
        posicoes ? { posicoes, ator } : { ator },
      );
      return r.ok
        ? { ...r, escolhidos: r.escolhidos!.map(comMini), inicio: r.inicio!.map(comMini) }
        : r;
    },
  ),
  autorizacoes: acao("operador", z.object({ texto: curto(80).default("") }), (d) =>
    rpc("resultados_adm_autorizacoes", d),
  ),
  autorizacao_salvar: acao(
    "operador",
    z.object({
      id: z.number().int().optional(),
      versao: z.number().int().optional(),
      dados: z.object({
        referencia: z.string().trim().min(3).max(200),
        situacao: z.enum(["pendente", "valida"]),
        obtidaEm: dia,
        responsavel: curto(120).default(""),
        pessoas: curto(300).default(""),
        canais: z
          .array(z.enum(["site", "redes", "anuncios"]))
          .max(3)
          .default([]),
        validade: dia,
        nome: z.boolean().default(false),
        restricoes: curto(500).default(""),
        direitos: z.boolean().default(false),
      }),
    }),
    (d, ator) => rpc("resultados_adm_autorizacoes", { acao: "salvar", ...d, ator }),
  ),
  autorizacao_revogar: acao(
    "administrador",
    z.object({ id: z.number().int(), motivo: z.string().trim().min(3).max(300) }),
    (d, ator) => rpc("resultados_adm_autorizacoes", { acao: "revogar", ...d, ator }, 30_000),
  ),
  arquivos: acao("operador", z.object({ soltos: z.literal(true).optional() }), (d) =>
    rpc("resultados_adm_arquivos", d),
  ),

  /** Começa ou retoma um envio. O mesmo conteúdo, com qualquer nome, é sempre o mesmo registro. */
  preparar_envio: acao(
    "operador",
    z.object({
      checksum: z.string().regex(/^[0-9a-f]{64}$/),
      formato,
      nome: z.string().trim().min(1).max(200),
      bytes: z.number().int().positive(),
      mime: z.enum(["image/webp", "image/jpeg"]),
    }),
    async (d, ator) => {
      if (d.bytes > (d.formato === "foto" ? LIMITES.fotoMB : LIMITES.videoMB) * 1048576)
        return { ok: false, erro: "arquivo_grande" };
      const original = `originais/${d.checksum}`;
      const r = await rpc<{
        ok: boolean;
        erro?: string;
        id: number;
        estado: string;
        novo: boolean;
        publicacoes: string[];
      }>("resultados_adm_arquivo", {
        acao: "preparar",
        checksum: d.checksum,
        formato: d.formato,
        nome: d.nome.replace(/[\\/\p{Cc}]/gu, "_"),
        bytes: d.bytes,
        caminho: original,
        ator,
      });
      if (!r.ok) return r;
      const base = {
        ok: true,
        id: r.id,
        estado: r.estado,
        novo: r.novo,
        publicacoes: r.publicacoes,
      };
      if (r.estado === "pronto" || r.estado === "processando") return { ...base, envios: {} };
      const nomes = COPIAS[d.formato];
      const enderecos = await Promise.all([
        assinarEnvio(original),
        ...nomes.map((n) =>
          assinarEnvio(caminhoDaCopia(r.id, n, n === "video" ? "video/mp4" : d.mime)),
        ),
      ]);
      return {
        ...base,
        envios: Object.fromEntries(["original", ...nomes].map((n, i) => [n, enderecos[i]!])),
      };
    },
  ),
  /** Confere pelos bytes o que chegou à pasta antes de dar o arquivo como pronto. */
  terminar_envio: acao(
    "operador",
    z.object({
      id: z.number().int().positive(),
      copias: z
        .array(
          z.object({
            nome: z.string().max(20),
            mime: z.enum(["image/webp", "image/jpeg", "video/mp4"]),
          }),
        )
        .max(5),
      duracao: z.number().int().nonnegative().default(0),
      converter: z.boolean().default(false),
    }),
    async (d, ator) => {
      const f = await rpc<{
        ok: boolean;
        estado: string;
        formato: "foto" | "video";
        caminho: string;
        bytes: number;
      }>("resultados_adm_arquivo", { acao: "ler", id: d.id });
      if (!f.ok || f.estado === "pronto") return f;
      const falhar = (erro: string, estado = "erro", tipo?: string) =>
        rpc("resultados_adm_arquivo", {
          acao: "falhar",
          id: d.id,
          erro,
          estado,
          ...(tipo ? { tipo } : {}),
          ator,
        });
      const original = await comecoDoArquivo(f.caminho);
      if (!original || original.total !== f.bytes)
        return falhar("envio_incompleto", "aguardando_envio");
      const tipo = tipoReal(original.bytes);
      if (!tipo || (f.formato === "foto") !== tipo.startsWith("image/"))
        return falhar("arquivo_disfarcado", "recusado");
      if (d.converter) return falhar("formato_a_converter", "na_fila", tipo);
      if (f.formato === "video" && (d.duracao < 200 || d.duracao > LIMITES.videoMin * 60_000))
        return falhar("arquivo_grande", "recusado", tipo);
      const nomes: readonly string[] = COPIAS[f.formato];
      const lote = randomUUID().slice(0, 12);
      const versoes = await Promise.all(
        d.copias
          .filter((c) => nomes.includes(c.nome))
          .map(async (c) => {
            const enviado = caminhoDaCopia(d.id, c.nome, c.mime);
            const caminho = enviado.replace(`copias/${d.id}/`, `copias/${d.id}/${lote}/`);
            if (!(await mover(enviado, caminho))) return null;
            const x = await comecoDoArquivo(caminho, c.nome === "video" ? 1_048_576 : 65_536);
            if (!x || tipoReal(x.bytes) !== c.mime || (c.nome === "video" && !mp4Toca(x.bytes)))
              return null;
            const m = c.nome === "video" ? null : medidaDaImagem(x.bytes);
            if (c.nome !== "video" && (!m || m[0] > 4096 || m[1] > 8192)) return null;
            return {
              nome: c.nome,
              caminho,
              mime: c.mime,
              largura: m?.[0] ?? 0,
              altura: m?.[1] ?? 0,
              bytes: x.total,
            };
          }),
      );
      const prontas = versoes.flatMap((v) => (v ? [v] : []));
      if (
        prontas.length !== d.copias.length ||
        !prontas.some((v) => v.nome === "capa-320") ||
        !prontas.some((v) => v.nome === (f.formato === "foto" ? "cheia" : "video"))
      )
        return falhar("envio_incompleto", "aguardando_envio", tipo);
      const maior = prontas.reduce((a, b) => (b.largura > a.largura ? b : a));
      return rpc("resultados_adm_arquivo", {
        acao: "terminar",
        id: d.id,
        tipo,
        largura: maior.largura,
        altura: maior.altura,
        duracao: f.formato === "video" ? d.duracao : null,
        versoes: prontas.map((v) =>
          v.nome === "video" ? { ...v, largura: maior.largura, altura: maior.altura } : v,
        ),
      });
    },
  ),

  importar: acao(
    "operador",
    z.object({
      texto: z.string().max(1_000_001),
      nome: curto(120).default(""),
      simular: z.boolean().default(true),
    }),
    async (d, ator) => {
      const lida = validarPlanilha(d.texto);
      if (lida.erro) return { ok: false, erro: lida.erro };
      const boas = lida.linhas.filter((l) => !l.erro);
      const nomes = [...new Set(boas.map((l) => l.arquivo.toLowerCase()))];
      const achados: ArquivoAchado[] = [];
      for (let i = 0; i < nomes.length; i += 200)
        achados.push(
          ...(await rpc<ArquivoAchado[]>("resultados_adm_arquivos", {
            nomes: nomes.slice(i, i + 200),
          })),
        );
      const situacoes = new Map(
        (
          await rpc<Autorizacao[]>("resultados_adm_autorizacoes", {
            referencias: [
              ...new Set(boas.map((l) => l.autorizacao.referencia.toLowerCase()).filter(Boolean)),
            ],
          })
        ).map((a) => [a.referencia.toLowerCase(), a.situacao as string]),
      );
      // Referência nova vira autorização "a comprovar": guarda o que a planilha disse, sem dar direito a nada.
      if (!d.simular)
        for (const l of boas) {
          const { referencia, canais, validade } = l.autorizacao;
          if (!referencia || situacoes.has(referencia.toLowerCase())) continue;
          await rpc("resultados_adm_autorizacoes", {
            acao: "salvar",
            dados: { referencia, situacao: "pendente", canais, validade },
            ator,
          });
          situacoes.set(referencia.toLowerCase(), "pendente");
        }
      const grupos = montarPublicacoes(lida.linhas, achados, situacoes);
      const porLinha = new Map(grupos.map((g) => [g.linha, g]));
      const saida: LinhaImportada[] = [];
      let importacao: number | null = null;
      const r = await rpc<{ importacao: number | null; linhas: LinhaImportada[] }>(
        "resultados_adm_importar",
        {
          origem: "planilha",
          nome: d.nome,
          simular: d.simular,
          ator,
          linhas: grupos.map(({ linhas: _, ...g }) => g),
        },
        60_000,
      );
      importacao = r.importacao;
      for (const x of r.linhas)
        for (const n of porLinha.get(x.linha)!.linhas)
          saida.push({
            ...x,
            linha: n,
            chave: lida.linhas.find((l) => l.linha === n)!.chave,
            ...(n === x.linha || x.resultado === "erro"
              ? {}
              : { resultado: "vinculada" as const, motivo: "mesmo_grupo" }),
          });
      saida.sort((a, b) => a.linha - b.linha);
      const resumo: Record<string, number> = {};
      for (const x of saida) resumo[x.resultado] = (resumo[x.resultado] ?? 0) + 1;
      return {
        ok: true,
        importacao,
        resumo,
        linhas: saida,
        publicacoes: grupos.filter((g) => !g.erro).length,
      };
    },
  ),
  importacoes: acao("operador", z.object({ id: z.number().int().optional() }), (d) =>
    rpc("resultados_adm_importacoes", d),
  ),

  equipe: acao("administrador", z.object({}), () =>
    rpc("resultados_equipe_acao", { acao: "lista" }),
  ),
  equipe_criar: acao(
    "administrador",
    z.object({
      nome: z.string().trim().min(2).max(60),
      papel: z.enum(["operador", "revisor", "administrador"]),
    }),
    async (d, ator) => {
      const codigo = novoCodigo();
      const r = await rpc<Pessoa>("resultados_equipe_acao", {
        acao: "criar",
        ...d,
        hash: resumoDoCodigo(codigo),
        ator,
      });
      return r.ok ? { ...r, codigo } : r;
    },
  ),
  equipe_trocar_codigo: acao(
    "administrador",
    z.object({ id: z.number().int() }),
    async (d, ator) => {
      const codigo = novoCodigo();
      const r = await rpc<Pessoa>("resultados_equipe_acao", {
        acao: "trocar_codigo",
        ...d,
        hash: resumoDoCodigo(codigo),
        ator,
      });
      return r.ok ? { ...r, codigo } : r;
    },
  ),
  equipe_mudar: acao(
    "administrador",
    z.object({
      id: z.number().int(),
      papel: z.enum(["operador", "revisor", "administrador"]).optional(),
      ativo: z.boolean().optional(),
    }),
    (d, ator) => rpc("resultados_equipe_acao", { acao: "mudar", ...d, ator }),
  ),
};

export type Resposta =
  { ok: true; json: string; quem: Ator } | { ok: false; entrar?: true; erro: string };
export async function executar({
  cracha,
  acao: nome,
  dados,
}: {
  cracha: string;
  acao: string;
  dados: unknown;
}): Promise<Resposta> {
  try {
    const quem = await quemE(cracha);
    if (!quem) return { ok: false, entrar: true, erro: "Sua entrada venceu. Entre de novo." };
    if (nome === "quem") return { ok: true, json: "null", quem };
    const a = Object.hasOwn(ACOES, nome) ? ACOES[nome] : undefined;
    if (!a) return { ok: false, erro: "dados_invalidos" };
    if (NIVEL[quem.papel] < NIVEL[a.papel]) return { ok: false, erro: "sem_permissao" };
    const lido = a.entrada.safeParse(dados ?? {});
    if (!lido.success) return { ok: false, erro: "dados_invalidos" };
    return { ok: true, json: JSON.stringify((await a.fazer(lido.data, quem)) ?? null), quem };
  } catch (e) {
    return { ok: false, erro: e instanceof ErroDoBanco ? e.codigo : "banco_falhou" };
  }
}
export const opcoesDeProduto = () => catalogo.map((p) => ({ slug: p.slug, nome: p.name }));
