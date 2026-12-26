import { foraDaVitrine, getProduct as doCatalogo, NEEDS, products } from "@/lib/store";
import { semAcento } from "@/lib/sem-acento";
import { WHATSAPP_NUMERO } from "@/lib/whatsapp-lead";

/** Galeria "Resultados reais": o que a tela e o servidor têm em comum. Só dado público mora aqui. */

export const LOTE = 24;
export const NA_HOME = 6;
export const NO_PRODUTO = 4;

export const FORMATOS = [
  { id: "foto", nome: "Fotos" },
  { id: "video", nome: "Vídeos" },
  { id: "antes-e-depois", nome: "Antes e depois" },
] as const;

/** Produto à venda. O que saiu do catálogo ou da vitrine não ganha link nem filtro. */
export const getProduct = (slug: string) => (foraDaVitrine(slug) ? undefined : doCatalogo(slug));
export const catalogo = products.filter((p) => !foraDaVitrine(p.slug));

const chave = (nome: string) => semAcento(nome).replace(/[^a-z0-9]+/g, "-");
/** As necessidades do catálogo e mais dois efeitos que as progressivas da loja já anunciam. */
export const OBJETIVOS: { id: string; nome: string }[] = [
  ...Object.keys(NEEDS).map((nome) => ({ id: chave(nome), nome })),
  { id: "brilho", nome: "Brilho" },
  { id: "alinhamento", nome: "Alinhamento" },
];
export const TEXTURAS = [
  { id: "liso", nome: "Liso" },
  { id: "ondulado", nome: "Ondulado" },
  { id: "cacheado", nome: "Cacheado" },
  { id: "crespo", nome: "Crespo" },
] as const;
export const ORIGENS = [
  { id: "cliente", nome: "Clientes" },
  { id: "profissional", nome: "Profissionais" },
  { id: "afiliada", nome: "Afiliadas" },
] as const;

export const TIPOS = [
  { id: "resultado", nome: "Resultado" },
  { id: "aplicacao", nome: "Aplicação" },
  { id: "comparacao", nome: "Antes e depois" },
  { id: "recebido", nome: "Produto recebido" },
  { id: "embalagem", nome: "Produto" },
  { id: "outro", nome: "Comunidade Vonix" },
] as const;
export type Tipo = (typeof TIPOS)[number]["id"];

export type Vinculo =
  "desconhecido" | "nenhum" | "afiliada" | "recebido" | "afiliada_recebido" | "pago";
/** Rótulo comercial que aparece na capa e no detalhe. Quem não tem relação com a loja não recebe rótulo. */
export const ROTULO: Record<Vinculo, string> = {
  desconhecido: "",
  nenhum: "",
  afiliada: "Publicidade · Afiliada Vonix",
  recebido: "Produto recebido",
  afiliada_recebido: "Publicidade · Afiliada Vonix · Produto recebido",
  pago: "Publicidade",
};

export type ProdutoLigado = { slug: string; uso: "usado" | "apresentado" };
export type Cartao = {
  id: string;
  formato: "foto" | "video";
  tipo: Tipo;
  vinculo: Vinculo;
  alt: string;
  foco: [number, number];
  v: number;
  credito: string | null;
  duracao: number | null;
  capas: number[];
  origens: string[];
  produtos: ProdutoLigado[];
};
export type ArquivoPublico = {
  n: number;
  papel: "principal" | "antes" | "depois" | "extra";
  formato: "foto" | "video";
  largura: number | null;
  altura: number | null;
  duracao: number | null;
  versoes: { nome: string; largura: number }[];
};
export type Detalhe = Cartao & {
  legenda: string;
  relato: string;
  transcricao: string;
  tempoUso: string;
  publicadoEm: string;
  objetivos: string[];
  texturas: string[];
  arquivos: ArquivoPublico[];
};
export type Opcoes = {
  produtos: string[];
  objetivos: string[];
  texturas: string[];
  origens: string[];
};
export type Pagina = { itens: Cartao[]; proximo: string | null; total: number | null };

/** O que vai no endereço. Vários valores do mesmo filtro ficam separados por vírgula. */
export type Filtros = {
  produto?: string | undefined;
  formato?: "foto" | "video" | "antes-e-depois" | undefined;
  objetivo?: string | undefined;
  textura?: string | undefined;
  origem?: string | undefined;
  ordem?: "recentes" | undefined;
};
/** Endereço da galeria. "busca" só existe em link recebido: a página lê e tira dali na hora. */
export type Endereco = Filtros & { busca?: string | undefined };
export type CampoLista = "produto" | "objetivo" | "textura" | "origem";
export const CAMPOS: { campo: CampoLista; nome: string }[] = [
  { campo: "produto", nome: "Produto ou combo" },
  { campo: "objetivo", nome: "Objetivo" },
  { campo: "textura", nome: "Tipo de cabelo" },
  { campo: "origem", nome: "Origem" },
];

export const lista = (v: string | undefined) => (v ? v.split(",") : []);
const validos = (v: unknown, serve: (x: string) => boolean) => {
  if (typeof v !== "string" || v.length > 2000) return undefined;
  const bons = [...new Set(v.split(","))].filter(serve).slice(0, 20).sort();
  return bons.length ? bons.join(",") : undefined;
};
const conhece = (l: readonly { id: string }[]) => (x: string) => l.some((o) => o.id === x);

/** Endereço vem de fora: o que a loja não conhece é ignorado, sem erro e sem aparecer na tela. */
export function lerFiltros(s: Record<string, unknown>): Filtros {
  const f: Filtros = {
    produto: validos(s["produto"], (x) => !!getProduct(x)),
    formato: FORMATOS.find((x) => x.id === s["formato"])?.id as Filtros["formato"],
    objetivo: validos(s["objetivo"], conhece(OBJETIVOS)),
    textura: validos(s["textura"], conhece(TEXTURAS)),
    origem: validos(s["origem"], conhece(ORIGENS)),
    ordem: s["ordem"] === "recentes" ? "recentes" : undefined,
  };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as Filtros;
}
/** O que a galeria não conhece (campanha, indicação) fica no endereço como veio; filtro inválido sai. */
export function lerEndereco(s: Record<string, unknown>): Endereco {
  const {
    produto: _p,
    formato: _f,
    objetivo: _o,
    textura: _t,
    origem: _g,
    ordem: _d,
    ...resto
  } = s;
  return { ...resto, ...lerFiltros(s) } as Endereco;
}
/** Texto da busca: curto, sem símbolo. Nunca vai para medição de visita. */
export const lerBusca = (v: unknown) =>
  typeof v === "string"
    ? v
        .replace(/[^\p{L}\p{N}\s.,&+-]/gu, " ")
        .replace(/\s+/g, " ")
        .trimStart()
        .slice(0, 60)
    : "";
export const palavrasDe = (busca: string) =>
  [
    ...new Set(
      semAcento(busca)
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 1 || /\d/.test(w)),
    ),
  ].slice(0, 8);
/** Produtos do catálogo que têm todas as palavras no nome ou na linha ("coco nutri", "botox vonix"). */
export function produtosDaBusca(busca: string): string[] {
  const p = palavrasDe(busca);
  if (!p.length) return [];
  return catalogo
    .filter((x) => {
      const t = semAcento(`${x.name} ${x.slug.replace(/-/g, " ")} ${x.categoryLabel}`).split(
        /[^a-z0-9]+/,
      );
      return p.every((w) => t.some((y) => y.startsWith(w)));
    })
    .map((x) => x.slug);
}
export const chaveDaConsulta = (f: Filtros, busca: string) =>
  JSON.stringify([
    f.produto,
    f.formato,
    f.objetivo,
    f.textura,
    f.origem,
    f.ordem,
    palavrasDe(busca).join(" "),
  ]);
export const temFiltro = (f: Filtros) => CAMPOS.some(({ campo }) => f[campo]);

export const nomeDe = (campo: CampoLista, id: string) =>
  campo === "produto"
    ? (getProduct(id)?.name ?? "")
    : ((
        { objetivo: OBJETIVOS, textura: TEXTURAS, origem: ORIGENS }[campo] as readonly {
          id: string;
          nome: string;
        }[]
      ).find((o) => o.id === id)?.nome ?? "");

/** Endereço da mídia. Só o identificador público aparece; o servidor confere a autorização a cada pedido. */
export const midia = (c: Pick<Cartao, "id" | "v">, versao: string, n = 0) =>
  `/api/public/resultados/midia/${c.id}/${n}/${versao}?v=${c.v}`;
export const capa = (c: Cartao) => {
  const larguras = c.capas.length ? c.capas : [320];
  return {
    src: midia(c, `capa-${larguras.find((l) => l >= 640) ?? larguras[larguras.length - 1]}`),
    srcSet: larguras.map((l) => `${midia(c, `capa-${l}`)} ${l}w`).join(", "),
  };
};
export const tempo = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Produto que ainda existe no catálogo. Sem confirmação ou fora do catálogo, nada de link inventado. */
export const produtosVisiveis = (c: Pick<Cartao, "produtos">) =>
  c.produtos.flatMap((p) => {
    const x = getProduct(p.slug);
    return x ? [{ ...p, produto: x }] : [];
  });
export function tituloDoCartao(c: Cartao) {
  const [primeiro, ...resto] = produtosVisiveis(c);
  if (primeiro)
    return resto.length ? `${primeiro.produto.name} e mais ${resto.length}` : primeiro.produto.name;
  return TIPOS.find((t) => t.id === c.tipo)?.nome ?? "Comunidade Vonix";
}
export const nomeDoFormato = (c: Pick<Cartao, "formato" | "tipo">) =>
  c.tipo === "comparacao" ? "antes e depois" : c.formato === "video" ? "vídeo" : "foto";

export const CONVITE =
  "Olá! Quero enviar uma foto ou um vídeo para a galeria da Vonix. O produto que usei foi…";
export const linkEnvio = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(CONVITE)}`;
export const linkRetirada = (id: string) =>
  `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(`Olá! Quero pedir a retirada da publicação ${id} da galeria Resultados reais.`)}`;
