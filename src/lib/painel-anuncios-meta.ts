import type { AnuncioMeta } from "./meta-gasto.server";
import type { LinhaAnuncio } from "./painel-metricas";

export type AnuncioNaTela = {
  nome: string;
  quantos: number;
  campanha: string;
  situacao: string;
  gasto: number;
  impressoes: number | null;
  cliques: number | null;
  /** null: nenhuma visita do site chegou com o nome ou o número deste anúncio. */
  site: { visitantes: number; carrinho: number; pagamento: number; vendas: number; faturamento: number } | null;
};

const SITUACOES: Record<string, string> = {
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  ADSET_PAUSED: "Pausado",
  CAMPAIGN_PAUSED: "Pausado",
  ARCHIVED: "Arquivado",
  DELETED: "Apagado",
  PENDING_REVIEW: "Em análise",
  IN_PROCESS: "Em análise",
  DISAPPROVED: "Reprovado",
  WITH_ISSUES: "Com problema",
  // Do TikTok (tiktok-ads.server.ts traduz para estes códigos).
  NO_BALANCE: "Sem saldo",
  COMPLETED: "Encerrado",
};

/** Nome da situação para a tela; vazio quando a plataforma não informou. */
export const situacaoNaTela = (codigo: string) => SITUACOES[codigo] ?? "";

const chave = (t: string) => t.trim().toLowerCase();
const somar = (v: (number | null)[]) => (v.every((x) => x === null) ? null : v.reduce<number>((s, x) => s + (x ?? 0), 0));
const centavos = (v: number) => Math.round(v * 100) / 100;

/**
 * Todos os anúncios que a Meta devolveu, com as visitas do site que batem pelo número ou pelo nome (utm_content).
 * Anúncios com o mesmo nome viram uma linha só: o link não diz qual deles trouxe a visita.
 */
export function juntarAnuncios(meta: AnuncioMeta[], linhas: LinhaAnuncio[]): AnuncioNaTela[] {
  const porNome = new Map<string, AnuncioMeta[]>();
  for (const a of meta) porNome.set(chave(a.nome), [...(porNome.get(chave(a.nome)) ?? []), a]);
  return [...porNome]
    .map(([nome, g]) => {
      const nomes = new Set([nome, ...g.map((a) => a.id)]);
      const dele = linhas.filter((l) => nomes.has(chave(l.anuncio)));
      const estados = [...new Set(g.map((a) => SITUACOES[a.situacao] ?? ""))];
      const total = (campo: "visitantes" | "carrinho" | "pagamento" | "vendas" | "faturamento") => dele.reduce((s, l) => s + l[campo], 0);
      return {
        nome: g[0]!.nome,
        quantos: g.length,
        campanha: [...new Set(g.map((a) => a.campanha).filter(Boolean))].join(", "),
        situacao: estados.includes("Ativo") ? "Ativo" : estados.length === 1 ? estados[0]! : "Vários",
        gasto: centavos(g.reduce((s, a) => s + a.gasto, 0)),
        impressoes: somar(g.map((a) => a.impressoes)),
        cliques: somar(g.map((a) => a.cliques)),
        site: dele.length
          ? { visitantes: total("visitantes"), carrinho: total("carrinho"), pagamento: total("pagamento"), vendas: total("vendas"), faturamento: total("faturamento") }
          : null,
      };
    })
    .sort((a, b) => b.gasto - a.gasto);
}
