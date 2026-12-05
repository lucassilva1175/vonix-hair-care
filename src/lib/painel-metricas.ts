/**
 * Contas do painel /jornada (sem rede, para poder testar). Entram os passos e os pedidos do banco da loja;
 * saem os números prontos para a tela. Nada aqui tem nome, telefone, e-mail ou CPF.
 */
export type PassoBruto = {
  visitante: string | null;
  pedido?: string | null | undefined;
  tipo: string;
  caminho?: string | null | undefined;
  produto?: string | null | undefined;
  valor?: number | null | undefined;
  utm?: Record<string, string> | undefined;
  criado_em?: string | undefined;
};

export type PedidoBruto = {
  pedido: string;
  visitante: string | null;
  situacao: string;
  valor: number | null;
  forma: string | null;
  itens: { nome: string; quantidade: number }[];
  utm: Record<string, string>;
  comprador: string | null;
  criado_em: string;
  atualizado_em: string;
};

export const ETAPAS = ["Entrou na loja", "Viu um produto", "Pôs no carrinho", "Foi ao pagamento", "Comprou"] as const;

const ETAPA_DO_PASSO: Record<string, number> = {
  view_item: 1,
  add_to_cart: 2,
  view_cart: 2,
  begin_checkout: 3,
  add_shipping_info: 3,
  add_payment_info: 3,
  saiu_para_pagamento: 3,
  aviso_checkout_iniciado: 3,
  aviso_carrinho_abandonado: 3,
  aviso_pix_gerado: 3,
  purchase: 4,
  aviso_pago: 4,
};

export const SEM_ANUNCIO = "Sem anúncio (direto ou orgânico)";
/** Parado mais que isso entre um passo e outro não conta como tempo na loja. */
const PAUSA_MAXIMA = 30 * 60_000;
/** Menos visitas que isso e ainda não dá para julgar um anúncio. */
export const VISITAS_PARA_JULGAR = 10;

export type CliqueAnuncio = { quando: string; anuncio: string; campanha: string; origem: string };
export type PassoCliente = { quando: string; tipo: string; produto: string; caminho: string; valor: number | null; depois: number | null };
export type Cliente = {
  id: string;
  etapa: number;
  primeiro: string;
  ultimo: string;
  tempoNaLoja: number;
  anuncio: string;
  anuncios: CliqueAnuncio[];
  passos: PassoCliente[];
  pedido: string | null;
  valor: number | null;
  tempoAteCompra: number | null;
  primeiraCompra: boolean | null;
};
export type LinhaAnuncio = {
  anuncio: string;
  campanha: string;
  visitantes: number;
  viram: number;
  carrinho: number;
  pagamento: number;
  vendas: number;
  faturamento: number;
  tempoMedio: number;
  nota: number;
  selo: "melhor" | "bom" | "fraco" | "poucos";
};
export type Venda = { pedido: string; quando: string; situacao: string; valor: number; forma: string; itens: string; anuncio: string; clienteId: string | null };
export type Painel = {
  visitantes: number;
  online: number;
  vendas: number;
  faturamento: number;
  ticket: number;
  conversao: number;
  tempoMedio: number;
  funil: number[];
  porDia: { dia: string; visitantes: number; vendas: number; faturamento: number }[];
  anuncios: LinhaAnuncio[];
  produtos: { produto: string; viram: number; carrinho: number }[];
  pagos: Venda[];
  pendentes: Venda[];
  clientes: Cliente[];
};

const ms = (iso?: string) => (iso ? new Date(iso).getTime() : 0);
export const diaBR = (quando: number) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(quando);

const clique = (utm: Record<string, string> | undefined, quando: string): CliqueAnuncio | null => {
  const anuncio = utm?.["utm_content"] || utm?.["utm_campaign"] || utm?.["utm_source"];
  if (!anuncio) return null;
  return { quando, anuncio, campanha: utm?.["utm_campaign"] ?? "", origem: [utm?.["utm_source"], utm?.["utm_medium"]].filter(Boolean).join(" · ") };
};

const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

export function montarPainel(passos: PassoBruto[], pedidos: PedidoBruto[], dias: number, agora = Date.now()): Painel {
  const inicio = agora - dias * 86_400_000;
  const porVisitante = new Map<string, PassoBruto[]>();
  for (const p of passos) {
    if (!p.visitante) continue;
    const lista = porVisitante.get(p.visitante);
    if (lista) lista.push(p);
    else porVisitante.set(p.visitante, [p]);
  }

  const pagos = pedidos.filter((p) => p.situacao === "pago");
  const clientes: (Cliente & { codigo: string })[] = [];
  for (const [codigo, lista] of porVisitante) {
    lista.sort((a, b) => ms(a.criado_em) - ms(b.criado_em));
    // Só entra quem passou pela loja dentro do período; o histórico mais antigo de quem comprou serve para o caminho completo.
    if (ms(lista.at(-1)!.criado_em) < inicio) continue;
    const anuncios: CliqueAnuncio[] = [];
    let tempo = 0;
    const tela: PassoCliente[] = lista.map((p, i) => {
      const depois = i ? ms(p.criado_em) - ms(lista[i - 1]!.criado_em) : null;
      if (depois !== null && depois <= PAUSA_MAXIMA) tempo += depois;
      const c = clique(p.utm, p.criado_em ?? "");
      if (c && c.anuncio !== anuncios.at(-1)?.anuncio) anuncios.push(c);
      return { quando: p.criado_em ?? "", tipo: p.tipo, produto: p.produto ?? "", caminho: p.caminho ?? "", valor: p.valor ?? null, depois };
    });
    const pago = pagos.find((p) => p.visitante === codigo);
    const compra = lista.find((p) => ETAPA_DO_PASSO[p.tipo] === 4);
    const quandoComprou = pago ? ms(pago.criado_em) : compra ? ms(compra.criado_em) : null;
    clientes.push({
      codigo,
      id: codigo.slice(0, 6),
      etapa: pago ? 4 : Math.max(0, ...lista.map((p) => ETAPA_DO_PASSO[p.tipo] ?? 0)),
      primeiro: lista[0]!.criado_em ?? "",
      ultimo: lista.at(-1)!.criado_em ?? "",
      tempoNaLoja: tempo,
      anuncio: anuncios.at(-1)?.anuncio ?? SEM_ANUNCIO,
      anuncios,
      passos: tela,
      pedido: pago?.pedido ?? compra?.pedido ?? null,
      valor: pago?.valor ?? compra?.valor ?? null,
      tempoAteCompra: quandoComprou === null ? null : Math.max(0, quandoComprou - ms(lista[0]!.criado_em)),
      primeiraCompra: pago?.comprador ? !pagos.some((x) => x.comprador === pago.comprador && x.pedido !== pago.pedido && x.criado_em < pago.criado_em) : null,
    });
  }

  const porCodigo = new Map(clientes.map((c) => [c.codigo, c]));
  const venda = (p: PedidoBruto): Venda => {
    const c = p.visitante ? porCodigo.get(p.visitante) : undefined;
    return {
      pedido: p.pedido,
      quando: p.atualizado_em,
      situacao: p.situacao,
      valor: p.valor ?? 0,
      forma: p.forma ?? "",
      itens: p.itens.map((i) => `${i.quantidade}× ${i.nome}`).join(", "),
      anuncio: c?.anuncio ?? clique(p.utm, p.criado_em)?.anuncio ?? SEM_ANUNCIO,
      clienteId: c?.id ?? null,
    };
  };

  const vendidos = pagos.filter((p) => ms(p.atualizado_em) >= inicio).map(venda);
  // Compras que só o navegador registrou (sem o pedido salvo no servidor) também contam, uma por pessoa.
  for (const c of clientes) {
    if (c.etapa < 4 || pagos.some((p) => p.visitante === c.codigo || (c.pedido && p.pedido === c.pedido))) continue;
    vendidos.push({ pedido: c.pedido ?? "", quando: c.ultimo, situacao: "pago", valor: c.valor ?? 0, forma: "", itens: "", anuncio: c.anuncio, clienteId: c.id });
  }
  vendidos.sort((a, b) => ms(b.quando) - ms(a.quando));
  const pendentes = pedidos
    .filter((p) => !["pago", "cancelado"].includes(p.situacao) && ms(p.atualizado_em) >= inicio)
    .map(venda)
    .sort((a, b) => ms(b.quando) - ms(a.quando));

  const faturamento = vendidos.reduce((s, v) => s + v.valor, 0);
  const funil = ETAPAS.map((_, i) => clientes.filter((c) => c.etapa >= i).length);

  const grupos = new Map<string, Cliente[]>();
  for (const c of clientes) grupos.set(c.anuncio, [...(grupos.get(c.anuncio) ?? []), c]);
  for (const v of vendidos) if (!grupos.has(v.anuncio)) grupos.set(v.anuncio, []);
  const anuncios: LinhaAnuncio[] = [...grupos].map(([anuncio, g]) => {
    const dele = vendidos.filter((v) => v.anuncio === anuncio);
    const n = (etapa: number) => g.filter((c) => c.etapa >= etapa).length;
    const [viram, carrinho, pagamento] = [n(1), n(2), n(3)];
    // Nota de qualidade: quanto mais longe a visita vai, mais pesa. Dividida pelas visitas, para anúncio grande não ganhar só pelo tamanho.
    const nota = g.length ? Math.min(100, Math.round(((viram + carrinho * 3 + pagamento * 6 + dele.length * 20) / g.length) * 10)) : 0;
    return {
      anuncio,
      campanha: g.flatMap((c) => c.anuncios).find((a) => a.anuncio === anuncio)?.campanha ?? "",
      visitantes: g.length,
      viram,
      carrinho,
      pagamento,
      vendas: dele.length,
      faturamento: dele.reduce((s, v) => s + v.valor, 0),
      tempoMedio: media(g.map((c) => c.tempoNaLoja)),
      nota,
      selo: g.length < VISITAS_PARA_JULGAR ? "poucos" : carrinho === 0 && !dele.length ? "fraco" : "bom",
    };
  });
  anuncios.sort((a, b) => b.vendas - a.vendas || b.nota - a.nota || b.visitantes - a.visitantes);
  const campeao = anuncios.find((a) => a.anuncio !== SEM_ANUNCIO && a.selo === "bom");
  if (campeao) campeao.selo = "melhor";

  const produtos = new Map<string, { viram: Set<string>; carrinho: Set<string> }>();
  for (const c of clientes)
    for (const p of c.passos) {
      if (!p.produto || (p.tipo !== "view_item" && p.tipo !== "add_to_cart")) continue;
      const x = produtos.get(p.produto) ?? { viram: new Set<string>(), carrinho: new Set<string>() };
      (p.tipo === "view_item" ? x.viram : x.carrinho).add(c.codigo);
      produtos.set(p.produto, x);
    }

  const porDia = Array.from({ length: Math.max(1, dias) }, (_, i) => diaBR(agora - (Math.max(1, dias) - 1 - i) * 86_400_000)).map((dia) => {
    const doDia = vendidos.filter((v) => diaBR(ms(v.quando)) === dia);
    return {
      dia,
      visitantes: clientes.filter((c) => c.passos.some((p) => diaBR(ms(p.quando)) === dia)).length,
      vendas: doDia.length,
      faturamento: doDia.reduce((s, v) => s + v.valor, 0),
    };
  });

  return {
    visitantes: clientes.length,
    online: clientes.filter((c) => agora - ms(c.ultimo) <= 5 * 60_000).length,
    vendas: vendidos.length,
    faturamento,
    ticket: vendidos.length ? faturamento / vendidos.length : 0,
    conversao: clientes.length ? funil[4]! / clientes.length : 0,
    tempoMedio: media(clientes.map((c) => c.tempoNaLoja)),
    funil,
    porDia,
    anuncios,
    produtos: [...produtos]
      .map(([produto, x]) => ({ produto, viram: x.viram.size, carrinho: x.carrinho.size }))
      .sort((a, b) => b.viram - a.viram || b.carrinho - a.carrinho)
      .slice(0, 12),
    pagos: vendidos.slice(0, 100),
    pendentes: pendentes.slice(0, 100),
    clientes: clientes
      .sort((a, b) => ms(b.ultimo) - ms(a.ultimo))
      .slice(0, 300)
      .map(({ codigo: _codigo, ...c }) => c),
  };
}

/** Onde mais gente desiste entre uma etapa e a seguinte. */
export function maiorPerda(funil: number[]): { de: number; perdidos: number; taxa: number } | null {
  let pior: { de: number; perdidos: number; taxa: number } | null = null;
  for (let i = 0; i < funil.length - 1; i++) {
    if (!funil[i]) continue;
    const perdidos = funil[i]! - funil[i + 1]!;
    const taxa = perdidos / funil[i]!;
    if (perdidos > 0 && (!pior || perdidos > pior.perdidos)) pior = { de: i, perdidos, taxa };
  }
  return pior;
}

export function duracao(v: number) {
  const s = Math.round(v / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min ${s % 60}s`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}min`;
  return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
}
