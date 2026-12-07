import { describe, expect, it } from "vitest";
import { juntarAnuncios } from "@/lib/painel-anuncios-meta";
import type { LinhaAnuncio } from "@/lib/painel-metricas";

const meta = (id: string, nome: string, gasto: number) => ({ id, nome, campanha: "c", situacao: "PAUSED", gasto, impressoes: null, cliques: 3 });
const linha = (anuncio: string, visitantes: number) => ({ anuncio, visitantes, carrinho: 0, pagamento: 0, vendas: 0, faturamento: 0 }) as LinhaAnuncio;

describe("anúncios da Meta na tela", () => {
  it("mostra todos, casa por número ou nome e não inventa zero", () => {
    const r = juntarAnuncios([meta("11", "Vídeo A", 10), meta("12", "Vídeo A", 5), meta("13", "Foto", 30)], [linha("vídeo a ", 2), linha("12", 1), linha("outro", 9)]);
    expect(r.map((a) => [a.nome, a.quantos, a.gasto])).toEqual([["Foto", 1, 30], ["Vídeo A", 2, 15]]);
    expect(r[0]).toMatchObject({ site: null, impressoes: null, situacao: "Pausado" });
    expect(r[1]!.site?.visitantes).toBe(3);
  });
});
