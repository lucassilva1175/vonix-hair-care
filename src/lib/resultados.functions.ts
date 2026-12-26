import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type Cartao,
  type Detalhe,
  getProduct,
  lerBusca,
  lerFiltros,
  type Opcoes,
  type Pagina,
  NO_PRODUTO,
} from "./resultados";
import { lerModo } from "./resultados-modo";
import {
  galeriaLigada,
  lerDetalhe,
  lerInicio,
  lerLegadoFora,
  lerOpcoes,
  listar,
} from "./resultados.server";

/** Consultas públicas da galeria. Com a chave desligada, nenhuma delas chega ao banco. */

const consulta = z.object({
  filtros: z.record(z.unknown()).default({}),
  busca: z.string().max(80).default(""),
  cursor: z.string().max(300).optional(),
});

export const listarResultados = createServerFn({ method: "GET" })
  .inputValidator(consulta)
  .handler(async ({ data }): Promise<Pagina> =>
    galeriaLigada()
      ? listar(lerFiltros(data.filtros), lerBusca(data.busca), data.cursor)
      : { itens: [], proximo: null, total: 0 },
  );

export const verResultado = createServerFn({ method: "GET" })
  .inputValidator(z.object({ id: z.string().max(40) }))
  .handler(async ({ data }): Promise<Detalhe | null> =>
    galeriaLigada() ? lerDetalhe(data.id) : null,
  );

export const opcoesDosFiltros = createServerFn({ method: "GET" }).handler(
  async (): Promise<Opcoes> =>
    galeriaLigada() ? lerOpcoes() : { produtos: [], objetivos: [], texturas: [], origens: [] },
);

export const resultadosDoProduto = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().max(120) }))
  .handler(async ({ data }): Promise<Cartao[]> =>
    galeriaLigada() && getProduct(data.slug)
      ? (await listar({ produto: data.slug }, "", undefined, NO_PRODUTO)).itens
      : [],
  );

export type Inicio =
  { modo: "ligado"; itens: Cartao[] } | { modo: "revertido"; fora: string[] | null } | null;
/** Página inicial. Se o banco demorar ou cair, a loja abre do mesmo jeito. */
export const resultadosDoInicio = createServerFn({ method: "GET" }).handler(
  async (): Promise<Inicio> => {
    const modo = lerModo(process.env);
    if (modo === "ligado") return { modo, itens: await lerInicio().catch(() => []) };
    // Sem saber o que foi retirado, a grade antiga não aparece.
    if (modo === "revertido") return { modo, fora: await lerLegadoFora().catch(() => null) };
    return null;
  },
);
