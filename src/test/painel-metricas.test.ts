import { describe, expect, it } from "vitest";
import { painelDemonstracao } from "@/lib/painel-demo";
import { duracao, maiorPerda, montarPainel, SEM_ANUNCIO, type PassoBruto, type PedidoBruto } from "@/lib/painel-metricas";

const AGORA = Date.parse("2026-12-05T12:00:00Z");
const em = (min: number) => new Date(AGORA - min * 60_000).toISOString();
const passo = (visitante: string, tipo: string, min: number, utm: Record<string, string> = {}, extra: Partial<PassoBruto> = {}): PassoBruto => ({ visitante, tipo, criado_em: em(min), utm, ...extra });
const pedido = (p: Partial<PedidoBruto>): PedidoBruto => ({ pedido: "1", visitante: null, situacao: "pago", valor: 100, forma: "pix", itens: [], utm: {}, comprador: null, criado_em: em(10), atualizado_em: em(10), ...p });
const anuncio = { utm_source: "meta", utm_content: "video-1", utm_campaign: "fio" };

describe("contas do painel", () => {
  const passos = [
    passo("aaaaaaaaaaaaaaaa", "pagina", 60, anuncio),
    passo("aaaaaaaaaaaaaaaa", "view_item", 59, anuncio, { produto: "VONIX-X" }),
    passo("aaaaaaaaaaaaaaaa", "add_to_cart", 58, anuncio, { produto: "VONIX-X" }),
    // Volta bem depois: a pausa não conta como tempo na loja.
    passo("aaaaaaaaaaaaaaaa", "begin_checkout", 12, anuncio),
    passo("aaaaaaaaaaaaaaaa", "purchase", 11, anuncio, { valor: 100 }),
    passo("bbbbbbbbbbbbbbbb", "pagina", 2),
  ];

  it("funil, venda sem contar em dobro, anúncio e tempo", () => {
    const p = montarPainel(passos, [pedido({ visitante: "aaaaaaaaaaaaaaaa" })], 7, AGORA);
    expect(p.visitantes).toBe(2);
    expect(p.funil).toEqual([2, 1, 1, 1, 1]);
    expect(p.vendas).toBe(1);
    expect(p.faturamento).toBe(100);
    expect(p.online).toBe(1);
    expect(p.anuncios[0]).toMatchObject({ anuncio: "video-1", campanha: "fio", visitantes: 1, vendas: 1, selo: "poucos" });
    expect(p.anuncios.some((a) => a.anuncio === SEM_ANUNCIO)).toBe(true);
    const comprador = p.clientes.find((c) => c.etapa === 4)!;
    expect(comprador.tempoNaLoja).toBe(3 * 60_000);
    expect(comprador.id).toHaveLength(6);
    expect(JSON.stringify(p)).not.toContain("aaaaaaaaaaaaaaaa");
  });

  it("Pix gerado entra como pendente, não como venda; compra só do navegador conta uma vez", () => {
    const p = montarPainel(passos, [pedido({ pedido: "2", situacao: "pix_gerado" })], 7, AGORA);
    expect(p.pendentes).toHaveLength(1);
    expect(p.vendas).toBe(1);
    expect(p.pagos[0]).toMatchObject({ valor: 100, anuncio: "video-1" });
  });

  it("dá o selo de melhor cliente só com visitas suficientes", () => {
    const muitos = Array.from({ length: 12 }, (_, i) => [passo(`v${i}`, "pagina", 30, anuncio), passo(`v${i}`, "add_to_cart", 29, anuncio)]).flat();
    expect(montarPainel(muitos, [], 7, AGORA).anuncios[0]!.selo).toBe("melhor");
  });

  it("maior perda, duração e demonstração", () => {
    expect(maiorPerda([100, 40, 30, 5, 1])).toMatchObject({ de: 0, perdidos: 60 });
    expect(maiorPerda([0, 0, 0, 0, 0])).toBeNull();
    expect(duracao(90_000)).toBe("1min 30s");
    const demo = painelDemonstracao(7, AGORA);
    expect(demo.visitantes).toBeGreaterThan(50);
    expect(demo.porDia).toHaveLength(7);
  });
});
