import { createHash, createHmac } from "node:crypto";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";
import { env } from "./env.server";
import { igual } from "./jornada.server";
import {
  type Cartao,
  type Detalhe,
  type Filtros,
  lista,
  LOTE,
  type Opcoes,
  type Pagina,
  palavrasDe,
  produtosDaBusca,
} from "./resultados";
import { lerModo } from "./resultados-modo";

/** Leitura pública da galeria. Quem decide o que pode aparecer é o banco (supabase/resultados.sql), em toda consulta. */

export const bancoLigado = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));
export const galeriaLigada = () => lerModo(process.env) === "ligado";

export class ErroDoBanco extends Error {
  constructor(
    readonly codigo: string,
    readonly status: number,
  ) {
    super(codigo);
  }
}

export async function rpc<T>(
  funcao: string,
  p: Record<string, unknown> = {},
  limite = 8000,
): Promise<T> {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${funcao}`, {
    method: "POST",
    headers: cabecalhosDoBanco(env("SUPABASE_SERVICE_ROLE_KEY")),
    body: JSON.stringify({ p }),
    signal: AbortSignal.timeout(limite),
  });
  if (!res.ok) {
    const corpo = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    // Erro de regra vem com nome curto (falta_motivo). O resto só o código, para não vazar conteúdo no registro.
    const regra = /^[a-z_]{4,40}$/.test(corpo.message ?? "") ? corpo.message! : "";
    if (!regra) console.error(`[resultados] ${funcao}: ${res.status} ${corpo.code ?? ""}`);
    throw new ErroDoBanco(
      regra ||
        (res.status === 404 || corpo.code === "42883" ? "banco_sem_tabelas" : "banco_falhou"),
      res.status,
    );
  }
  return (await res.json()) as T;
}

type CursorDoBanco = { prioridade: number; em: string; id: string };
const marca = (consulta: Record<string, unknown>) =>
  createHash("sha256").update(JSON.stringify(consulta)).digest("base64url").slice(0, 10);
/** O cursor leva a marca da consulta: de outro filtro ou de outra ordem, não vale. */
export const escreverCursor = (c: CursorDoBanco, consulta: Record<string, unknown>) =>
  Buffer.from(JSON.stringify([marca(consulta), c.prioridade, c.em, c.id])).toString("base64url");
export function lerCursor(
  texto: string | undefined,
  consulta: Record<string, unknown>,
): CursorDoBanco | null {
  if (!texto || texto.length > 300) return null;
  try {
    const [m, prioridade, em, id] = JSON.parse(Buffer.from(texto, "base64url").toString()) as [
      string,
      number,
      string,
      string,
    ];
    if (
      m !== marca(consulta) ||
      !Number.isInteger(prioridade) ||
      Number.isNaN(Date.parse(em)) ||
      !/^[a-z0-9]{8,32}$/.test(id)
    )
      return null;
    return { prioridade, em, id };
  } catch {
    return null;
  }
}

export async function listar(
  f: Filtros,
  busca = "",
  cursor?: string,
  limite = LOTE,
): Promise<Pagina> {
  const palavras = palavrasDe(busca);
  // Só símbolos ou letra solta: não é busca, é ruído. Nada encontrado, em vez de mostrar tudo.
  if (busca.trim() && !palavras.length) return { itens: [], proximo: null, total: 0 };
  const consulta = {
    formato: f.formato === "foto" || f.formato === "video" ? f.formato : "",
    par: f.formato === "antes-e-depois",
    produtos: lista(f.produto),
    objetivos: lista(f.objetivo),
    texturas: lista(f.textura),
    origens: lista(f.origem),
    palavras,
    slugs: palavras.length ? produtosDaBusca(busca) : [],
    ordem: f.ordem ?? "destaque",
  };
  const c = lerCursor(cursor, consulta);
  const r = await rpc<{ itens: Cartao[]; proximo: CursorDoBanco | null; total: number | null }>(
    "resultados_lista",
    { ...consulta, limite, cursor: c, contar: !c },
  );
  return {
    itens: r.itens,
    proximo: r.proximo ? escreverCursor(r.proximo, consulta) : null,
    total: c ? null : r.total,
  };
}

export const ID_PUBLICO = /^[a-z0-9]{8,32}$/;
export const lerDetalhe = (id: string) =>
  ID_PUBLICO.test(id) ? rpc<Detalhe | null>("resultados_detalhe", { id }) : Promise.resolve(null);
/** Na home, a loja não espera: passou de 1,8 s, a página abre só com o convite. */
export const lerInicio = () => rpc<Cartao[]>("resultados_inicio", {}, 1800);
export const lerLegadoFora = () => rpc<string[]>("resultados_legado_fora", {}, 1800);
export async function lerOpcoes(): Promise<Opcoes> {
  const r = await rpc<{
    produtos: string[];
    etiquetas: Partial<Record<"origem" | "objetivo" | "textura", string[]>>;
  }>("resultados_filtros");
  return {
    produtos: r.produtos,
    objetivos: r.etiquetas.objetivo ?? [],
    texturas: r.etiquetas.textura ?? [],
    origens: r.etiquetas.origem ?? [],
  };
}

/** Miniatura de material que ainda não é público: endereço assinado, vale 15 minutos, só o painel recebe. */
const assinarPrevia = (caminho: string, ate: number) =>
  createHmac("sha256", `${env("SUPABASE_SERVICE_ROLE_KEY")}\nresultados-previa`)
    .update(`${caminho}:${ate}`)
    .digest("base64url")
    .slice(0, 32);
export function enderecoPrevia(arquivo: number, versao: string, agora = Date.now()) {
  // Prazo arredondado: a mesma foto mantém o mesmo endereço por alguns minutos e o navegador não baixa de novo.
  const ate = Math.ceil(agora / 300_000) * 300_000 + 900_000;
  return `/api/public/resultados/midia/previa/${arquivo}/${versao}?ate=${ate}&s=${assinarPrevia(`${arquivo}/${versao}`, ate)}`;
}
export const previaVale = (
  arquivo: string,
  versao: string,
  ate: number,
  s: string,
  agora = Date.now(),
) => ate > agora && ate < agora + 1_800_000 && igual(s, assinarPrevia(`${arquivo}/${versao}`, ate));

const VERSAO = /^(capa-\d{3}|cheia|video)$/;
const indisponivel = () =>
  new Response("Indisponível", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });

/**
 * Entrega a foto ou o vídeo. A pasta é privada: só passa por aqui, e a autorização é conferida a cada pedido.
 * Por isso retirar, vencer ou revogar corta o acesso na hora, inclusive de link guardado.
 */
export async function entregarMidia(request: Request, partes: string[]): Promise<Response> {
  if (!bancoLigado()) return indisponivel();
  const url = new URL(request.url);
  const [a = "", b = "", versao = ""] = partes;
  let alvo: { caminho: string; mime: string; arquivo?: number } | null = null;
  const previa = a === "previa";
  try {
    if (partes.length !== 3 || !VERSAO.test(versao)) return indisponivel();
    if (previa) {
      if (
        !/^\d{1,15}$/.test(b) ||
        !previaVale(b, versao, Number(url.searchParams.get("ate")), url.searchParams.get("s") ?? "")
      )
        return indisponivel();
      const f = await rpc<{
        ok: boolean;
        versoes?: { nome: string; caminho: string; mime: string }[];
      }>("resultados_adm_arquivo", { acao: "ler", id: Number(b) });
      alvo = f.versoes?.find((v) => v.nome === versao) ?? null;
    } else {
      if (!galeriaLigada() || !ID_PUBLICO.test(a) || !/^\d$/.test(b)) return indisponivel();
      alvo = await rpc("resultados_midia", { id: a, n: Number(b), versao });
    }
    if (!alvo) return indisponivel();
    const faixa = request.headers.get("range");
    const { "content-type": _, ...cabecalhos } = cabecalhosDoBanco(
      env("SUPABASE_SERVICE_ROLE_KEY"),
    );
    const res = await fetch(`${env("SUPABASE_URL")}/storage/v1/object/resultados/${alvo.caminho}`, {
      headers: {
        ...cabecalhos,
        ...(faixa && /^bytes=\d*-\d*$/.test(faixa) ? { range: faixa } : {}),
      },
      signal: request.signal,
    });
    if (res.status === 416)
      return new Response(null, {
        status: 416,
        headers: { "content-range": res.headers.get("content-range") ?? "bytes */*" },
      });
    if (!res.ok || !res.body) {
      // Sumiu da pasta: avisa o painel. Falha passageira (5xx) não conta.
      if (res.status < 500 && alvo.arquivo)
        await rpc("resultados_adm_arquivo", { acao: "sinalizar", id: alvo.arquivo }).catch(
          () => undefined,
        );
      return indisponivel();
    }
    const h = new Headers({
      "content-type": alvo.mime,
      "accept-ranges": "bytes",
      // Só no aparelho de quem viu, e por pouco tempo: nada de cópia em servidor no meio do caminho.
      "cache-control": previa ? "private, max-age=300" : "private, max-age=600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "inline",
      "x-robots-tag": "noindex",
    });
    for (const k of ["content-length", "content-range"]) {
      const v = res.headers.get(k);
      if (v) h.set(k, v);
    }
    return new Response(res.body, { status: res.status, headers: h });
  } catch {
    return indisponivel();
  }
}
