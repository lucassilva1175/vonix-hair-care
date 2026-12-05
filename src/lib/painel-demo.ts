import type { Custos } from "./painel-financas";
import {
  montarPainel,
  type Filtro,
  type Painel,
  type PassoBruto,
  type PedidoBruto,
} from "./painel-metricas";
import { catalogId } from "./analytics";
import type { PedidoNoCaminho, Pessoa } from "./recuperar";
import { products } from "./store";

/** "Total já gasto" inventado, para o exemplo. */
export const totalMetaDemonstracao = 8450;

/** Gasto e custos inventados, só para o exemplo mostrar as contas do financeiro. */
export const gastoDemonstracao = (dias: number) => ({
  total: 61 * Math.max(1, dias),
  porAnuncio: {
    "Exemplo: video antes e depois": 27 * Math.max(1, dias),
    "Exemplo: cabeleireira falando": 22 * Math.max(1, dias),
    "Exemplo: foto do produto": 12 * Math.max(1, dias),
  } as Record<string, number>,
  anuncios: (
    [
      ["1", "Exemplo: video antes e depois", 27],
      ["2", "Exemplo: cabeleireira falando", 22],
      ["3", "Exemplo: foto do produto", 12],
    ] as const
  ).map(([id, nome, porDia]) => {
    const gasto = porDia * Math.max(1, dias);
    return { id, nome, campanha: "Exemplo", situacao: "ACTIVE", gasto, impressoes: gasto * 90, cliques: gasto * 2 };
  }),
});

export function custosDemonstracao(): Custos {
  const porItem: Custos["produtos"] = {};
  for (const p of products)
    for (const v of p.variants)
      porItem[`${p.name} (${v.label})`] = { custo: Math.round(v.price * 0.38), embalagem: 3 };
  return {
    produtos: porItem,
    frete: 18,
    taxaPix: 1,
    taxaCartao: 5,
    taxaFixa: 0,
    imposto: 6,
    comissao: 0,
    fixasMes: 600,
    variaveis: 0,
  };
}

/** Dados inventados para mostrar como o painel fica. Nada daqui vem de cliente nem vai para o banco. */
export function painelDemonstracao(dias: number, agora = Date.now(), filtro: Filtro = {}): Painel {
  let semente = 7;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const anuncios = [
    {
      utm: {
        utm_source: "meta",
        utm_medium: "pago",
        utm_campaign: "Fio de Luz - vendas",
        utm_content: "Exemplo: video antes e depois",
      },
      forca: 0.62,
    },
    {
      utm: {
        utm_source: "meta",
        utm_medium: "pago",
        utm_campaign: "Botox - vendas",
        utm_content: "Exemplo: cabeleireira falando",
      },
      forca: 0.5,
    },
    {
      utm: {
        utm_source: "meta",
        utm_medium: "pago",
        utm_campaign: "Fio de Luz - vendas",
        utm_content: "Exemplo: foto do produto",
      },
      forca: 0.28,
    },
    { utm: {} as Record<string, string>, forca: 0.45 },
  ];
  const produtos = products
    .slice(0, 4)
    .map(
      (p) =>
        [catalogId(p.slug), p.variants[0].price, `${p.name} (${p.variants[0].label})`] as const,
    );
  const passos: PassoBruto[] = [];
  const pedidos: PedidoBruto[] = [];
  const total = Math.min(520, 60 * Math.max(1, dias));
  const ufs = ["MG", "MG", "MG", "SP", "SP", "RJ", "BA", "GO", "MT", "PR"];
  for (let i = 0; i < total; i++) {
    const a = anuncios[Math.floor(sorte() * anuncios.length)]!;
    const [produto, valor, nome] = produtos[Math.floor(sorte() * produtos.length)]!;
    const visitante = `ex${String(i).padStart(4, "0")}demo000000`;
    // Metade no período e metade no anterior, para a comparação aparecer.
    let t = agora - sorte() * Math.max(1, dias) * 2 * 86_400_000 * 0.98 - 3 * 60_000;
    const dar = (tipo: string, extra: Partial<PassoBruto> = {}) => {
      passos.push({ visitante, tipo, utm: a.utm, criado_em: new Date(t).toISOString(), ...extra });
      t += 8_000 + sorte() * 110_000;
    };
    dar("pagina", { caminho: "/loja" });
    if (sorte() > a.forca + 0.3) continue;
    dar("view_item", { produto, valor, caminho: "/produto/exemplo" });
    if (sorte() > a.forca * 0.7) continue;
    dar("add_to_cart", { produto, valor });
    if (sorte() > a.forca + 0.15) continue;
    dar("begin_checkout", { valor });
    dar("add_shipping_info", { valor });
    if (sorte() > a.forca) continue;
    dar("add_payment_info", { valor });
    const pago = sorte() > 0.35;
    const quando = new Date(t).toISOString();
    pedidos.push({
      pedido: `EX-${1000 + i}`,
      visitante,
      situacao: pago ? "pago" : "pix_gerado",
      valor,
      forma: sorte() > 0.5 ? "pix" : "card",
      itens: [{ nome, quantidade: 1, uf: ufs[Math.floor(sorte() * ufs.length)]! }],
      utm: {},
      comprador: null,
      criado_em: quando,
      atualizado_em: quando,
    });
    if (pago) dar("purchase", { valor });
  }
  return montarPainel(passos, pedidos, dias, agora, filtro);
}

/** Contatos inventados ligados aos primeiros caminhos do exemplo, mais um pedido sem passos. */
export function caminhoDemonstracao(
  clientes: { id: string; ultimo: string; etapa: number }[],
  agora = Date.now(),
): PedidoNoCaminho[] {
  const base = (n: number) => ({
    whatsapp: `3190000010${n}`,
    nome: `Cliente Exemplo ${n + 1}`,
    produto: "Progressiva Fio de Luz",
    valor: 214.9,
    frete: 19.9,
    motivo: "",
  });
  const ligados = clientes
    .filter((c) => c.etapa >= 3)
    .slice(0, 6)
    .map((c, n) => {
      const pago = c.etapa >= 4;
      return {
        ...base(n),
        visita: c.id,
        pedido: `EX-${2000 + n}`,
        forma: n % 2 ? "Pix" : "Cartão",
        resultado: pago ? "Pago" : n % 2 ? "Pix expirado" : "Cartão recusado",
        pago,
        motivo: pago || n % 2 ? "" : "Exemplo: não autorizado pelo emissor",
        quando: c.ultimo,
      };
    });
  const solto = {
    ...base(8),
    visita: "",
    pedido: "EX-2999",
    forma: "Cartão",
    resultado: "Cartão sem confirmação",
    pago: false,
    quando: new Date(agora - 90 * 60_000).toISOString(),
  };
  return [...ligados, solto];
}

/** Pessoas inventadas para a tela "Recuperar vendas". */
export function recuperarDemonstracao(agora = Date.now()): Pessoa[] {
  const ha = (min: number) => new Date(agora - min * 60_000).toISOString();
  return [
    { whatsapp: "31900000001", nome: "Cliente Exemplo Um", produto: "Botox Vonix Matizador", valor: 194.9, quando: ha(12), caso: "Cartão recusado", motivo: "Exemplo: não autorizado pelo emissor", tentativas: 2 },
    { whatsapp: "11900000002", nome: "Cliente Exemplo Dois", produto: "Progressiva Fio de Luz", valor: 214.9, quando: ha(48), caso: "Pix expirado", motivo: "", tentativas: 1 },
    { whatsapp: "21900000003", nome: "Cliente Exemplo Três", produto: "Progressiva Fio de Luz", valor: 214.9, quando: ha(130), caso: "Checkout abandonado", motivo: "", tentativas: 0 },
  ];
}
