import { describe, expect, it } from "vitest";
import {
  celula,
  COLUNAS,
  escreverCsv,
  lerCsv,
  MODELO,
  montarPublicacoes,
  produtoDoSku,
  validarPlanilha,
} from "@/lib/resultados-csv";

const planilha = (...linhas: Partial<Record<(typeof COLUNAS)[number], string>>[]) =>
  escreverCsv([[...COLUNAS], ...linhas.map((l) => COLUNAS.map((c) => l[c] ?? ""))]);

describe("planilha dos resultados", () => {
  it("lê aspas, separador, quebra de linha dentro da célula e guarda o número certo da linha", () => {
    expect(lerCsv('a,b\r\n"1,5","diz ""oi"""\n\n"duas\nlinhas",x\nfim,y')).toEqual([
      { linha: 1, celulas: ["a", "b"] },
      { linha: 2, celulas: ["1,5", 'diz "oi"'] },
      { linha: 4, celulas: ["duas\nlinhas", "x"] },
      { linha: 6, celulas: ["fim", "y"] },
    ]);
    expect(lerCsv("\uFEFFa;b\nx,1;y").at(-1)!.celulas).toEqual(["x,1", "y"]);
    expect(() => lerCsv('a;b\n"aberta;1')).toThrow();
  });

  it("nada exportado vira fórmula, e o texto volta igual quando é importado de novo", () => {
    for (const perigo of ["=1+1", "+55", "-1", "@SUM(A1)", "\t=1", "  =cmd|' /C calc'!A0"])
      expect(celula(perigo)).toMatch(/^"'/);
    expect(celula('normal "x"')).toBe('"normal ""x"""');
    const { linhas } = validarPlanilha(
      planilha({ chave_externa: "a", arquivo: "a.jpg", legenda: "=1+1" }),
    );
    expect(linhas[0]!.dados["legenda"]).toBe("=1+1");
  });

  it("o modelo que a equipe baixa passa sem nenhum erro e junta o par", () => {
    const { erro, linhas } = validarPlanilha(MODELO);
    expect(erro).toBe("");
    expect(linhas.map((l) => [l.erro, l.pendencias])).toEqual([
      ["", []],
      ["", []],
      ["", []],
      ["", []],
    ]);
    expect(MODELO).toMatch(/fictício/i);
    const nomes = [
      "exemplo-video.mp4",
      "exemplo-antes.jpg",
      "exemplo-depois.jpg",
      "exemplo-recebido.jpg",
    ];
    const p = montarPublicacoes(
      linhas,
      nomes.map((nome, i) => ({
        id: i + 1,
        nome,
        formato: i ? "foto" : "video",
        estado: "pronto",
      })),
      new Map([["termo exemplo-002", "valida"]]),
    );
    expect(p).toHaveLength(3);
    expect(p[1]).toMatchObject({
      linhas: [3, 4],
      pendencias: [],
      arquivos: [
        { id: 2, papel: "antes" },
        { id: 3, papel: "depois" },
      ],
      dados: { tipo: "comparacao", formato: "foto" },
    });
    expect(p[0]!.pendencias).toEqual(["autorizacao_a_comprovar"]);
    expect(p[2]!.pendencias).toEqual(["sem_autorizacao"]);
  });

  it("produto só entra se estiver no catálogo, e nunca como confirmado", () => {
    expect(produtoDoSku("progressiva-fio-de-luz")).toBe("progressiva-fio-de-luz");
    expect(produtoDoSku("vonix-progressiva-fio-de-luz")).toBe("progressiva-fio-de-luz");
    const { linhas } = validarPlanilha(
      planilha({
        chave_externa: "a",
        arquivo: "a.jpg",
        produto_skus: "progressiva-fio-de-luz|INVENTADO",
      }),
    );
    expect(linhas[0]!.pendencias).toEqual(["produto_desconhecido:INVENTADO"]);
    expect(linhas[0]!.dados["produtos"]).toEqual([
      { slug: "progressiva-fio-de-luz", uso: "usado", confirmado: false },
    ]);
  });

  it("a chave da grade antiga é mantida, para a volta atrás reconhecer o item", () => {
    const { linhas } = validarPlanilha(
      planilha(
        { chave_externa: "legado:video:ig-14", arquivo: "a.mp4" },
        { chave_externa: "Foto-1", arquivo: "a.mp4" },
      ),
    );
    expect(montarPublicacoes(linhas, [], new Map()).map((p) => p.chave)).toEqual([
      "legado:video:ig-14",
      "planilha:foto-1",
    ]);
  });

  it("cada linha errada diz o motivo; endereço da internet não é aceito", () => {
    const casos = [
      { chave_externa: "" },
      { chave_externa: "b", arquivo: "https://x.test/a.jpg" },
      { chave_externa: "c", arquivo: "../a.jpg" },
      { chave_externa: "d", tipo: "xx" },
      { chave_externa: "e", vinculo_comercial: "talvez" },
      { chave_externa: "f", validade: "31/02/2027" },
      { chave_externa: "g", ordem: "-1" },
      { chave_externa: "h", escopos: "outdoor" },
      { chave_externa: "i" },
      { chave_externa: "I" },
    ];
    const { linhas } = validarPlanilha(planilha(...casos.map((c) => ({ arquivo: "a.jpg", ...c }))));
    expect(linhas.map((l) => l.erro)).toEqual([
      "chave_invalida",
      "arquivo_nao_pode_ser_endereco",
      "arquivo_nao_pode_ser_endereco",
      "tipo_invalido",
      "vinculo_invalido",
      "validade_invalida",
      "ordem_invalida",
      "escopo_invalido",
      "",
      "chave_repetida_na_planilha",
    ]);
    expect(linhas.map((l) => l.linha)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("recusa planilha vazia, sem as colunas ou grande demais", () => {
    expect(validarPlanilha("a;b\n1;2").erro).toBe("falta_coluna");
    expect(validarPlanilha(escreverCsv([[...COLUNAS]])).erro).toBe("planilha_vazia");
    expect(
      validarPlanilha(
        planilha(
          ...Array.from({ length: 2001 }, (_, i) => ({ chave_externa: `k${i}`, arquivo: "a.jpg" })),
        ),
      ).erro,
    ).toBe("planilha_grande");
  });

  it("dois arquivos com o mesmo nome não são escolhidos no chute; o checksum resolve", () => {
    const { linhas } = validarPlanilha(
      planilha(
        { chave_externa: "a", arquivo: "IMG_1.jpg" },
        { chave_externa: "b", arquivo: "f".repeat(64) },
      ),
    );
    const arquivos = [
      {
        id: 1,
        nome: "img_1.JPG",
        checksum: "f".repeat(64),
        formato: "foto" as const,
        estado: "pronto",
      },
      {
        id: 2,
        nome: "img_1.jpg",
        checksum: "e".repeat(64),
        formato: "foto" as const,
        estado: "pronto",
      },
    ];
    const [a, b] = montarPublicacoes(linhas, arquivos, new Map());
    expect(a).toMatchObject({
      arquivos: [],
      pendencias: ["arquivo_ambiguo:IMG_1.jpg", "sem_autorizacao"],
    });
    expect(b!.arquivos).toEqual([{ id: 1, papel: "principal" }]);
  });
});
