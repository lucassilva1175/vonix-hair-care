import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chaveLegada, itensDaGaleriaAntiga } from "@/lib/galeria-legada";
import {
  lerBusca,
  lerEndereco,
  lerFiltros,
  palavrasDe,
  produtosDaBusca,
  produtosVisiveis,
} from "@/lib/resultados";
import { lerModo } from "@/lib/resultados-modo";
import {
  entregarMidia,
  enderecoPrevia,
  escreverCursor,
  lerCursor,
  listar,
  previaVale,
} from "@/lib/resultados.server";
import { MODELO } from "@/lib/resultados-csv";

const banco = { SUPABASE_URL: "http://banco.test", SUPABASE_SERVICE_ROLE_KEY: "chave" };
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("chave da galeria", () => {
  it("só liga com o pedido exato e com o banco configurado", () => {
    expect(lerModo({ ...banco, RESULTADOS_REAIS: "on" })).toBe("ligado");
    expect(lerModo({ ...banco, RESULTADOS_REAIS: " Revertido " })).toBe("revertido");
    for (const v of ["", "true", "1", "sim", "off"])
      expect(lerModo({ ...banco, RESULTADOS_REAIS: v })).toBe("desligado");
    expect(lerModo({ RESULTADOS_REAIS: "on" })).toBe("desligado");
    expect(lerModo({ RESULTADOS_REAIS: "on", SUPABASE_URL: "x" })).toBe("desligado");
    expect(lerModo(banco)).toBe("desligado");
    expect(lerModo({ RESULTADOS_REAIS: "revertido" })).toBe("revertido");
  });
});

describe("endereço e busca", () => {
  it("só passa filtro que existe; o resto é ignorado", () => {
    expect(
      lerFiltros({
        formato: "video",
        produto: "progressiva-fio-de-luz,nao-existe",
        objetivo: "<script>",
        x: "1",
      }),
    ).toEqual({ formato: "video", produto: "progressiva-fio-de-luz" });
    expect(lerFiltros({ formato: ["video"], produto: 5 })).toEqual({});
    expect(lerBusca("  Fio de Luz<b>")).toBe("Fio de Luz b ");
    expect(lerBusca(["x"])).toBe("");
    expect(lerEndereco({ utm_source: "ig", ref: "ANA", formato: "xx" })).toEqual({
      utm_source: "ig",
      ref: "ANA",
    });
  });
  it("acento e maiúscula não mudam a busca, e o nome do produto acha o produto", () => {
    expect(palavrasDe("Fío DE luz")).toEqual(palavrasDe("fio de LUZ"));
    expect(produtosDaBusca("fio de luz")).toContain("progressiva-fio-de-luz");
    expect(lerBusca("a".repeat(200))).toHaveLength(60);
  });
  it("produto fora da vitrine não aparece nem quando está ligado", () => {
    expect(
      produtosVisiveis({
        produtos: [
          { slug: "progressiva-fio-de-luz", uso: "usado" },
          { slug: "nao-existe", uso: "usado" },
        ],
      }),
    ).toHaveLength(1);
  });
  it("busca só com símbolos não vira a lista inteira nem chama o banco", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await listar({}, "&&")).toEqual({ itens: [], proximo: null, total: 0 });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("página seguinte e mídia", () => {
  const c = { prioridade: 3, em: "2026-12-26T10:00:00.000Z", id: "abcdef123456" };
  it("a marca de continuação só vale para a mesma consulta", () => {
    const t = escreverCursor(c, { formato: "video" });
    expect(lerCursor(t, { formato: "video" })).toEqual(c);
    expect(lerCursor(t, { formato: "foto" })).toBeNull();
    for (const ruim of [undefined, "", "lixo", "W10", "x".repeat(400)])
      expect(lerCursor(ruim, {})).toBeNull();
  });
  it("prévia do painel: assinada, com prazo, e só do arquivo certo", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave");
    const u = new URL(enderecoPrevia(5, "capa-320"), "http://x");
    const [ate, s] = [Number(u.searchParams.get("ate")), u.searchParams.get("s")!];
    expect(previaVale("5", "capa-320", ate, s)).toBe(true);
    expect(previaVale("6", "capa-320", ate, s)).toBe(false);
    expect(previaVale("5", "cheia", ate, s)).toBe(false);
    expect(previaVale("5", "capa-320", ate + 1, s)).toBe(false);
    expect(previaVale("5", "capa-320", ate, s, ate + 1)).toBe(false);
  });
  it("com a galeria desligada, nenhuma mídia sai e o banco não é chamado", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    vi.stubEnv("RESULTADOS_REAIS", "");
    expect(
      (await entregarMidia(new Request("http://x/m"), ["abcdef123456", "0", "capa-320"])).status,
    ).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("grade antiga", () => {
  it("toda ocorrência tem chave própria e estável, para a importação não repetir", () => {
    const itens = itensDaGaleriaAntiga();
    expect(itens.length).toBeGreaterThan(0);
    expect(new Set(itens.map(chaveLegada)).size).toBe(itens.length);
    expect(itensDaGaleriaAntiga().map(chaveLegada)).toEqual(itens.map(chaveLegada));
  });
});

describe("banco e documentação", () => {
  const sql = readFileSync(join(__dirname, "../../supabase/resultados.sql"), "utf8");
  it("o script só soma: nada de apagar tabela, coluna ou dado de outra parte da loja", () => {
    expect(sql).not.toMatch(
      /\bdrop\s+(table|column|schema|function)\b|\btruncate\b|\balter\s+table\s+(?!public\.%I|public\.resultados_)/i,
    );
    for (const [, t] of sql.matchAll(/delete\s+from\s+public\.(\w+)/gi))
      expect(t).toMatch(/^resultados_/);
  });
  it("tabelas e funções fechadas para o público", () => {
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/revoke all on function %s from public, anon, authenticated/);
    expect(sql).toMatch(/'resultados', 'resultados', false/);
  });
  it("o modelo da planilha publicado no guia é o mesmo do painel", () => {
    expect(
      readFileSync(join(__dirname, "../../docs/modelo-resultados.csv"), "utf8").replace(
        /\r\n/g,
        "\n",
      ),
    ).toBe(MODELO.replace(/\r\n/g, "\n"));
  });
});
