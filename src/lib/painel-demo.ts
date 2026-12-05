import { montarPainel, type Painel, type PassoBruto, type PedidoBruto } from "./painel-metricas";

/** Dados inventados para mostrar como o painel fica. Nada daqui vem de cliente nem vai para o banco. */
export function painelDemonstracao(dias: number, agora = Date.now()): Painel {
  let semente = 7;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const anuncios = [
    { utm: { utm_source: "meta", utm_medium: "pago", utm_campaign: "Fio de Luz - vendas", utm_content: "Exemplo: video antes e depois" }, forca: 0.62 },
    { utm: { utm_source: "meta", utm_medium: "pago", utm_campaign: "Botox - vendas", utm_content: "Exemplo: cabeleireira falando" }, forca: 0.5 },
    { utm: { utm_source: "meta", utm_medium: "pago", utm_campaign: "Fio de Luz - vendas", utm_content: "Exemplo: foto do produto" }, forca: 0.28 },
    { utm: {} as Record<string, string>, forca: 0.45 },
  ];
  const produtos = [
    ["VONIX-COMBO-FIO-DE-LUZ-SHAMPOO-ANTI-RESIDUO", 225.9],
    ["VONIX-COMBO-BOTOX-VONIX-ANTI-RESIDUO", 219.9],
    ["VONIX-PROGRESSIVA-FIO-DE-LUZ", 179.9],
  ] as const;
  const passos: PassoBruto[] = [];
  const pedidos: PedidoBruto[] = [];
  const total = Math.min(520, 60 * Math.max(1, dias));
  const ufs = ["MG", "MG", "MG", "SP", "SP", "RJ", "BA", "GO", "MT", "PR"];
  for (let i = 0; i < total; i++) {
    const a = anuncios[Math.floor(sorte() * anuncios.length)]!;
    const [produto, valor] = produtos[Math.floor(sorte() * produtos.length)]!;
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
      itens: [{ nome: produto.replace("VONIX-", "").replace(/-/g, " ").toLowerCase(), quantidade: 1, uf: ufs[Math.floor(sorte() * ufs.length)]! }],
      utm: {},
      comprador: null,
      criado_em: quando,
      atualizado_em: quando,
    });
    if (pago) dar("purchase", { valor });
  }
  return montarPainel(passos, pedidos, dias, agora);
}
