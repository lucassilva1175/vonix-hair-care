import { catalogId, metaCatalogId } from "@/lib/analytics";
import { OBJETIVOS, ORIGENS, TEXTURAS, type Tipo, type Vinculo } from "@/lib/resultados";
import { semAcento } from "@/lib/sem-acento";
import { products } from "@/lib/store";

/** Planilha da galeria (CSV UTF-8): leitura, validação linha por linha e exportação sem fórmula. Não acessa banco nem internet. */

export const COLUNAS = [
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
] as const;
export type Coluna = (typeof COLUNAS)[number];
export const LIMITE_LINHAS = 2000;
export const LIMITE_TEXTO = 1_000_000;

/** Lê CSV com ponto e vírgula ou vírgula, aspas e quebra de linha dentro das aspas. Devolve o número da linha no arquivo. */
export function lerCsv(texto: string): { linha: number; celulas: string[] }[] {
  const t = texto.replace(/^\uFEFF/, "");
  const cabeca = t.slice(0, t.search(/[\r\n]|$/));
  const sep = (cabeca.match(/;/g)?.length ?? 0) >= (cabeca.match(/,/g)?.length ?? 0) ? ";" : ",";
  const saida: { linha: number; celulas: string[] }[] = [];
  let celulas: string[] = [];
  let atual = "";
  let aspas = false;
  let linha = 1;
  let comeco = 1;
  const fecharLinha = () => {
    celulas.push(atual);
    if (celulas.some((c) => c.trim())) saida.push({ linha: comeco, celulas });
    celulas = [];
    atual = "";
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (c === "\n") linha++;
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') {
        atual += '"';
        i++;
      } else if (c === '"') aspas = false;
      else atual += c;
    } else if (c === '"' && !atual.trim()) {
      aspas = true;
      atual = "";
    } else if (c === sep) {
      celulas.push(atual);
      atual = "";
    } else if (c === "\n") {
      fecharLinha();
      comeco = linha;
    } else if (c !== "\r") atual += c;
  }
  if (aspas) throw new Error("aspas_abertas");
  fecharLinha();
  return saida;
}

/** Nada que começa com = + - @ (nem depois de espaço ou tabulação) pode virar fórmula no Excel. */
export const celula = (v: unknown) => {
  const t = String(v ?? "");
  return `"${(/^\s*[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
};
export const escreverCsv = (linhas: unknown[][]) =>
  `\uFEFF${linhas.map((l) => l.map(celula).join(";")).join("\r\n")}\r\n`;

const chave = (v: string) =>
  semAcento(v)
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const partes = (v: string) => [
  ...new Set(
    v
      .split(/[|,\n]+/)
      .map((x) => x.trim())
      .filter(Boolean),
  ),
];

/** Código da planilha → produto do catálogo de verdade: endereço do produto, código da loja ou código do catálogo da Meta. */
const porCodigo = new Map(
  products.flatMap((p) => {
    const id = catalogId(p.slug);
    return [p.slug, id, metaCatalogId(id)].map((c) => [c.toLowerCase(), p.slug] as const);
  }),
);
export const produtoDoSku = (sku: string) => porCodigo.get(sku.trim().toLowerCase());

const TIPO: Record<string, Tipo> = {
  resultado: "resultado",
  aplicacao: "aplicacao",
  comparacao: "comparacao",
  "antes-e-depois": "comparacao",
  recebido: "recebido",
  recebidos: "recebido",
  unboxing: "recebido",
  embalagem: "embalagem",
  produto: "embalagem",
  outro: "outro",
  foto: "outro",
  video: "outro",
  "": "outro",
};
const VINCULO: Record<string, Vinculo> = {
  "": "desconhecido",
  desconhecido: "desconhecido",
  nenhum: "nenhum",
  nao: "nenhum",
  afiliada: "afiliada",
  afiliado: "afiliada",
  recebido: "recebido",
  "produto-recebido": "recebido",
  "afiliada-recebido": "afiliada_recebido",
  "afiliada-e-recebido": "afiliada_recebido",
  pago: "pago",
  publicidade: "pago",
};
const PAPEL: Record<string, "principal" | "antes" | "depois" | "extra"> = {
  "": "principal",
  principal: "principal",
  antes: "antes",
  depois: "depois",
  extra: "extra",
};
const CANAIS: Record<string, "site" | "redes" | "anuncios"> = {
  site: "site",
  redes: "redes",
  "redes-sociais": "redes",
  instagram: "redes",
  anuncios: "anuncios",
  anuncio: "anuncios",
};

export type LinhaLida = {
  linha: number;
  chave: string;
  erro: string;
  grupo: string;
  ordem: number;
  arquivo: string;
  papel: "principal" | "antes" | "depois" | "extra";
  pendencias: string[];
  dados: Record<string, unknown>;
  autorizacao: { referencia: string; canais: string[]; validade: string };
};

const data = (v: string) => {
  const br = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}` : v;
  const d = new Date(`${iso}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
    !Number.isNaN(d.getTime()) &&
    d.toISOString().startsWith(iso)
    ? iso
    : null;
};

/** Confere cada linha sem gravar nada. Erro impede a linha; pendência deixa entrar "em revisão" com o motivo escrito. */
export function validarPlanilha(texto: string): { erro: string; linhas: LinhaLida[] } {
  if (texto.length > LIMITE_TEXTO) return { erro: "planilha_grande", linhas: [] };
  let cru;
  try {
    cru = lerCsv(texto);
  } catch {
    return { erro: "aspas_abertas", linhas: [] };
  }
  const [cabeca, ...resto] = cru;
  const nomes = (cabeca?.celulas ?? []).map((c) =>
    semAcento(c)
      .trim()
      .replace(/[\s-]+/g, "_"),
  );
  if (!nomes.includes("chave_externa") || !nomes.includes("arquivo"))
    return { erro: "falta_coluna", linhas: [] };
  if (!resto.length) return { erro: "planilha_vazia", linhas: [] };
  if (resto.length > LIMITE_LINHAS) return { erro: "planilha_grande", linhas: [] };
  const vistas = new Set<string>();
  const linhas = resto.map(({ linha, celulas }): LinhaLida => {
    // O apóstrofo que a exportação põe para proteger sai na volta.
    const v = (c: Coluna) => {
      const i = nomes.indexOf(c);
      return i < 0 ? "" : (celulas[i] ?? "").trim().replace(/^'(?=\s*[=+\-@])/, "");
    };
    const erros: string[] = [];
    const pend: string[] = [];
    const externa = v("chave_externa");
    if (!/^[\w.:-]{1,120}$/.test(externa)) erros.push("chave_invalida");
    else if (vistas.has(externa.toLowerCase())) erros.push("chave_repetida_na_planilha");
    vistas.add(externa.toLowerCase());
    const arquivo = v("arquivo");
    if (!arquivo) erros.push("falta_arquivo");
    else if (/^[a-z]+:\/\//i.test(arquivo) || /[\\/]/.test(arquivo))
      erros.push("arquivo_nao_pode_ser_endereco");
    const grupo = v("grupo");
    if (grupo && !/^[\w.: -]{1,80}$/.test(grupo)) erros.push("grupo_invalido");
    const tipo = TIPO[chave(v("tipo"))];
    if (!tipo) erros.push("tipo_invalido");
    const papel = PAPEL[chave(v("papel_no_par"))];
    if (!papel) erros.push("papel_invalido");
    const vinculo = VINCULO[chave(v("vinculo_comercial"))];
    if (!vinculo) erros.push("vinculo_invalido");
    const ordem = v("ordem") ? Number(v("ordem")) : 0;
    if (!Number.isInteger(ordem) || ordem < 0 || ordem > 999) erros.push("ordem_invalida");
    const lista = (c: Coluna, validos: readonly { id: string; nome: string }[], nome: string) =>
      partes(v(c)).flatMap((x) => {
        const k = chave(x);
        const achado = validos.find((o) => o.id === k || chave(o.nome) === k);
        if (!achado) pend.push(`${nome}_desconhecido:${k.slice(0, 40)}`);
        return achado ? [achado.id] : [];
      });
    const produtos = [
      ...new Set(
        partes(v("produto_skus")).flatMap((s) => {
          const slug = produtoDoSku(s);
          if (!slug) pend.push(`produto_desconhecido:${s.replace(/[^\w.-]/g, "").slice(0, 40)}`);
          return slug ? [slug] : [];
        }),
      ),
    ];
    const canais = partes(v("escopos")).flatMap((x) => {
      const c = CANAIS[chave(x)];
      if (!c) erros.push("escopo_invalido");
      return c ? [c] : [];
    });
    const validade = v("validade") ? data(v("validade")) : "";
    if (validade === null) erros.push("validade_invalida");
    for (const [c, max] of [
      ["legenda", 600],
      ["texto_alternativo", 300],
      ["credito_publico", 80],
      ["duracao_uso", 80],
      ["referencia_autorizacao", 200],
    ] as const)
      if (v(c).length > max) erros.push(`texto_grande:${c}`);
    const credito = v("credito_publico");
    const referencia = v("referencia_autorizacao");
    return {
      linha,
      chave: externa,
      erro: erros[0] ?? "",
      grupo,
      ordem,
      arquivo,
      papel: papel ?? "principal",
      pendencias: pend,
      dados: {
        tipo: papel === "antes" || papel === "depois" ? "comparacao" : tipo,
        legenda: v("legenda"),
        alt: v("texto_alternativo"),
        tempoUso: v("duracao_uso"),
        vinculo,
        // A planilha sugere; quem confirma que o produto foi usado é a revisão.
        produtos: produtos.map((slug) => ({
          slug,
          uso: tipo === "recebido" || tipo === "embalagem" ? "apresentado" : "usado",
          confirmado: false,
        })),
        origem: lista("origem", ORIGENS, "origem"),
        objetivo: lista("objetivo", OBJETIVOS, "objetivo"),
        textura: lista("textura", TEXTURAS, "textura"),
        ...(credito ? { autoria: { chave: credito, nome: "", credito, anonima: false } } : {}),
      },
      autorizacao: {
        referencia: referencia.length >= 3 ? referencia : "",
        canais,
        validade: validade ?? "",
      },
    };
  });
  return { erro: "", linhas };
}

export type Publicavel = {
  linha: number;
  linhas: number[];
  chave: string;
  erro: string;
  arquivos: { id: number; papel: string }[];
  pendencias: string[];
  dados: Record<string, unknown>;
  autorizacao: string;
};
export type ArquivoAchado = {
  id: number;
  nome: string;
  checksum?: string;
  formato: "foto" | "video";
  estado: string;
};

/** Junta as linhas do mesmo grupo numa publicação e liga aos arquivos já enviados. */
export function montarPublicacoes(
  linhas: LinhaLida[],
  arquivos: ArquivoAchado[],
  autorizacoes: Map<string, string>,
): Publicavel[] {
  const grupos = new Map<string, LinhaLida[]>();
  for (const l of linhas) {
    const k = l.erro
      ? `erro:${l.linha}`
      : l.grupo
        ? `planilha:g:${l.grupo.toLowerCase()}`
        : // Chave da grade antiga fica como está: é por ela que o item retirado não volta se a galeria nova for desligada.
          l.chave.startsWith("legado:")
          ? l.chave
          : `planilha:${l.chave.toLowerCase()}`;
    grupos.set(k, [...(grupos.get(k) ?? []), l]);
  }
  return [...grupos].map(([k, doGrupo]) => {
    const ls = [...doGrupo].sort((a, b) => a.ordem - b.ordem || a.linha - b.linha);
    const primeira = ls.find((l) => l.papel === "depois") ?? ls[0]!;
    const base = {
      linha: Math.min(...ls.map((l) => l.linha)),
      linhas: ls.map((l) => l.linha),
      chave: k,
      erro: primeira.erro,
    };
    if (primeira.erro)
      return { ...base, chave: "", arquivos: [], pendencias: [], dados: {}, autorizacao: "" };
    const pend = ls.flatMap((l) => l.pendencias);
    const ligados = ls.flatMap((l, i) => {
      const nome = l.arquivo.toLowerCase();
      const achados = arquivos.filter((a) => a.nome.toLowerCase() === nome || a.checksum === nome);
      if (achados.length > 1) pend.push(`arquivo_ambiguo:${l.arquivo.slice(0, 60)}`);
      else if (!achados.length) pend.push(`arquivo_nao_encontrado:${l.arquivo.slice(0, 60)}`);
      else if (achados[0]!.estado !== "pronto")
        pend.push(`arquivo_nao_pronto:${l.arquivo.slice(0, 60)}`);
      return achados.length === 1
        ? [
            {
              id: achados[0]!.id,
              papel: l.papel === "principal" && i > 0 ? "extra" : l.papel,
              formato: achados[0]!.formato,
            },
          ]
        : [];
    });
    const par = ls.some((l) => l.papel === "antes" || l.papel === "depois");
    if (
      par &&
      (ls.filter((l) => l.papel === "antes").length !== 1 ||
        ls.filter((l) => l.papel === "depois").length !== 1)
    )
      pend.push("par_incompleto");
    const ref = ls.find((l) => l.autorizacao.referencia)?.autorizacao.referencia ?? "";
    if (!ref) pend.push("sem_autorizacao");
    else if (autorizacoes.get(ref.toLowerCase()) !== "valida") pend.push("autorizacao_a_comprovar");
    // Sem o arquivo ainda não se sabe o formato; entra como foto e é corrigido quando o arquivo chega.
    const formato =
      ligados.find((a) => a.papel !== "extra")?.formato ??
      (/\.(mp4|mov)$/i.test(primeira.arquivo) ? "video" : "foto");
    return {
      ...base,
      arquivos: ligados.map(({ id, papel }) => ({ id, papel })),
      pendencias: [...new Set(pend)],
      dados: { ...primeira.dados, ...(par ? { tipo: "comparacao" } : {}), formato },
      autorizacao: ref,
    };
  });
}

/** Modelo para baixar. Os dados são inventados e a chave diz isso. */
export const MODELO = escreverCsv([
  [...COLUNAS],
  [
    "exemplo-001",
    "exemplo-video.mp4",
    "aplicacao",
    "",
    "",
    "",
    "progressiva-fio-de-luz",
    "profissional|afiliada",
    "afiliada",
    "controle de frizz|brilho",
    "ondulado",
    "Pessoa Fictícia",
    "Aplicação da progressiva no salão (exemplo fictício)",
    "Cabeleireira aplicando o produto em uma mecha",
    "",
    "termo EXEMPLO-001",
    "site|redes",
    "2027-12-31",
  ],
  [
    "exemplo-002-a",
    "exemplo-antes.jpg",
    "comparacao",
    "exemplo-par-1",
    "1",
    "antes",
    "progressiva-fio-de-luz",
    "cliente",
    "nenhum",
    "",
    "cacheado",
    "",
    "",
    "Cabelo antes da aplicação",
    "",
    "termo EXEMPLO-002",
    "site",
    "",
  ],
  [
    "exemplo-002-b",
    "exemplo-depois.jpg",
    "comparacao",
    "exemplo-par-1",
    "2",
    "depois",
    "progressiva-fio-de-luz",
    "cliente",
    "nenhum",
    "",
    "cacheado",
    "",
    "Antes e depois da mesma cliente (exemplo fictício)",
    "Cabelo depois da aplicação",
    "2 semanas",
    "termo EXEMPLO-002",
    "site",
    "",
  ],
  [
    "exemplo-003",
    "exemplo-recebido.jpg",
    "recebido",
    "",
    "",
    "",
    "VONIX-SHAMPOO-FIO-DE-LUZ-ANTI-RESIDUO",
    "afiliada",
    "afiliada_recebido",
    "",
    "",
    "",
    "Produto recebido (exemplo fictício)",
    "Frasco do shampoo sobre a bancada",
    "",
    "",
    "",
    "",
  ],
]);
