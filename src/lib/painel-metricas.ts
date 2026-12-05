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
  /** `uf` vai no primeiro item: só o estado, para o mapa de vendas. */
  itens: { nome: string; quantidade: number; uf?: string }[];
  utm: Record<string, string>;
  comprador: string | null;
  criado_em: string;
  atualizado_em: string;
};

export const ETAPAS = [
  "Entrou na loja",
  "Viu um produto",
  "Pôs no carrinho",
  "Foi ao pagamento",
  "Comprou",
] as const;

const ETAPA_DO_PASSO: Record<string, number> = {
  view_item: 1,
  add_to_cart: 2,
  view_cart: 2,
  // Abrir o checkout e o frete calculado sozinho ainda são carrinho.
  begin_checkout: 2,
  add_shipping_info: 2,
  preencheu_checkout: 3,
  escolheu_frete: 3,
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
export type PassoCliente = {
  quando: string;
  tipo: string;
  produto: string;
  caminho: string;
  valor: number | null;
  depois: number | null;
};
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
export type Linha = { nome: string; quantidade: number };
export type Venda = {
  pedido: string;
  quando: string;
  situacao: string;
  valor: number;
  forma: string;
  itens: string;
  linhas: Linha[];
  anuncio: string;
  origem: string;
  clienteId: string | null;
  uf: string;
};
export type Filtro = {
  origem?: string | undefined;
  produto?: { id: string; nome: string } | undefined;
};
export type Evento = {
  quando: string;
  tipo: string;
  produto: string;
  caminho: string;
  clienteId: string;
  anuncio: string;
};
export const DIRETO = "direto";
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
  /** O mesmo tamanho de período, logo antes: para mostrar se subiu ou caiu. */
  anterior: { visitantes: number; vendas: number; faturamento: number };
  hoje: { vendas: number; faturamento: number; visitantes: number };
  /** Dias seguidos, até hoje (ou ontem), com pelo menos uma venda. */
  sequencia: number;
  estados: { uf: string; vendas: number; faturamento: number }[];
  /** Visitantes por hora do dia, no horário de Brasília. */
  porHora: number[];
  /** Todas as vendas pagas do período (sem corte), para as contas do financeiro. */
  base: Venda[];
  /** O que existe no período antes do filtro, para montar as opções da tela. */
  opcoes: { origens: string[]; produtos: string[] };
  origens: { origem: string; visitantes: number; vendas: number; faturamento: number }[];
  campanhas: {
    campanha: string;
    anuncios: string[];
    visitantes: number;
    pagamento: number;
    vendas: number;
    faturamento: number;
  }[];
  /** Chegadas por dia da semana (0 = domingo) e hora, no horário de Brasília. */
  calor: number[][];
  horasVenda: number[];
  eventos: Evento[];
  registros: { passos: number; pedidos: number };
};

const ms = (iso?: string) => (iso ? new Date(iso).getTime() : 0);
export const diaBR = (quando: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(quando);

const clique = (utm: Record<string, string> | undefined, quando: string): CliqueAnuncio | null => {
  const anuncio = utm?.["utm_content"] || utm?.["utm_campaign"] || utm?.["utm_source"];
  if (!anuncio) return null;
  return {
    quando,
    anuncio,
    campanha: utm?.["utm_campaign"] ?? "",
    origem: [utm?.["utm_source"], utm?.["utm_medium"]].filter(Boolean).join(" · "),
  };
};

const horaBR = (quando: number) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(quando),
  ) % 24;

const origemDe = (utm: Record<string, string> | undefined) =>
  utm?.["utm_source"]?.toLowerCase() || DIRETO;
const origemDosPassos = (lista: PassoBruto[]) => {
  for (let i = lista.length - 1; i >= 0; i--)
    if (lista[i]!.utm?.["utm_source"]) return origemDe(lista[i]!.utm);
  return DIRETO;
};
const semanaBR = (quando: number) => new Date(`${diaBR(quando)}T12:00:00Z`).getUTCDay();

const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

/** Passos quase juntos podem chegar ao banco trocados: dentro deste intervalo vale a ordem natural. */
const JUNTOS = 3_000;
const ORDEM = ["pagina", "view_item", "add_to_cart", "view_cart", "begin_checkout", "add_shipping_info", "preencheu_checkout", "escolheu_frete", "add_payment_info"];
/** Mesmo passo de novo dentro deste intervalo é repetição (tela recarregada, frete recalculado). */
const REPETE: Record<string, number> = {
  pagina: 10 * 60_000,
  view_item: 10 * 60_000,
  begin_checkout: 30 * 60_000,
  add_shipping_info: 30 * 60_000,
  preencheu_checkout: 30 * 60_000,
  escolheu_frete: 30 * 60_000,
};

/** Os passos de um visitante em ordem e sem repetição. */
export function arrumarPassos<T extends Omit<PassoBruto, "visitante">>(passos: T[]): T[] {
  const quando = (p: T) => Date.parse(p.criado_em ?? "") || 0;
  const posicao = (p: T) => ORDEM.indexOf(p.tipo);
  const lista = [...passos].sort((a, b) => quando(a) - quando(b));
  for (let i = 1; i < lista.length; i++)
    for (let j = i; j > 0; j--) {
      const a = lista[j - 1]!;
      const b = lista[j]!;
      if (posicao(a) < 0 || posicao(b) < 0 || posicao(b) >= posicao(a) || Math.abs(quando(b) - quando(a)) > JUNTOS) break;
      // Passos de páginas diferentes não trocam de lugar: a visão do produto anterior fica antes da página nova.
      if (a.caminho && b.caminho && a.caminho !== b.caminho) break;
      lista[j - 1] = b;
      lista[j] = a;
    }
  const vistos = new Map<string, { chave: string; quando: number }>();
  return lista.filter((p) => {
    const janela = REPETE[p.tipo];
    if (!janela) return true;
    // Só é repetição se nada diferente do mesmo tipo veio no meio (outra página, outro produto, outro anúncio).
    const chave = JSON.stringify([
      p.tipo === "pagina" ? p.caminho : p.tipo === "view_item" ? p.produto : "",
      p.utm?.["utm_campaign"] ?? "",
      p.utm?.["utm_content"] ?? "",
    ]);
    const antes = vistos.get(p.tipo);
    vistos.set(p.tipo, { chave, quando: quando(p) });
    return !antes || antes.chave !== chave || quando(p) - antes.quando > janela;
  });
}

export function montarPainel(
  passos: PassoBruto[],
  pedidos: PedidoBruto[],
  dias: number,
  agora = Date.now(),
  filtro: Filtro = {},
): Painel {
  const registros = { passos: passos.length, pedidos: pedidos.length };
  const inicio = agora - dias * 86_400_000;
  const porVisitante = new Map<string, PassoBruto[]>();
  for (const p of passos) {
    if (!p.visitante) continue;
    const lista = porVisitante.get(p.visitante);
    if (lista) lista.push(p);
    else porVisitante.set(p.visitante, [p]);
  }

  const opcoes = {
    origens: [...new Set([...porVisitante.values()].map(origemDosPassos))].sort(),
    produtos: [...new Set(passos.flatMap((p) => (p.produto ? [p.produto] : [])))].sort(),
  };
  if (filtro.origem || filtro.produto) {
    const tem = (nome: string) =>
      !filtro.produto ||
      nome === filtro.produto.nome ||
      nome.startsWith(`${filtro.produto.nome} (`);
    const donos = new Map(porVisitante);
    // Pedido com visitante conhecido segue a pessoa; sem visitante, vale o que está no próprio pedido.
    const comPedido = new Set(
      pedidos.filter((p) => p.itens.some((i) => tem(i.nome))).map((p) => p.visitante),
    );
    for (const [codigo, lista] of porVisitante) {
      const serve =
        (!filtro.origem || origemDosPassos(lista) === filtro.origem) &&
        (!filtro.produto ||
          comPedido.has(codigo) ||
          lista.some((p) => p.produto === filtro.produto!.id));
      if (!serve) porVisitante.delete(codigo);
    }
    pedidos = pedidos.filter((p) => {
      if (filtro.produto && !p.itens.some((i) => tem(i.nome))) return false;
      if (p.visitante && donos.has(p.visitante)) return porVisitante.has(p.visitante);
      return !filtro.origem || origemDe(p.utm) === filtro.origem;
    });
  }

  const pagos = pedidos.filter((p) => p.situacao === "pago");
  const clientes: (Cliente & { codigo: string })[] = [];
  for (const [codigo, bruta] of porVisitante) {
    const lista = arrumarPassos(bruta);
    // Só entra quem passou pela loja dentro do período; o histórico mais antigo de quem comprou serve para o caminho completo.
    if (ms(lista.at(-1)!.criado_em) < inicio) continue;
    const anuncios: CliqueAnuncio[] = [];
    let tempo = 0;
    const tela: PassoCliente[] = lista.map((p, i) => {
      // Passos que chegaram trocados podem dar um intervalo negativo de instantes.
      const depois = i ? Math.max(0, ms(p.criado_em) - ms(lista[i - 1]!.criado_em)) : null;
      if (depois !== null && depois <= PAUSA_MAXIMA) tempo += depois;
      const c = clique(p.utm, p.criado_em ?? "");
      if (c && c.anuncio !== anuncios.at(-1)?.anuncio) anuncios.push(c);
      return {
        quando: p.criado_em ?? "",
        tipo: p.tipo,
        produto: p.produto ?? "",
        caminho: p.caminho ?? "",
        valor: p.valor ?? null,
        depois,
      };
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
      tempoAteCompra:
        quandoComprou === null ? null : Math.max(0, quandoComprou - ms(lista[0]!.criado_em)),
      primeiraCompra: pago?.comprador
        ? !pagos.some(
            (x) =>
              x.comprador === pago.comprador &&
              x.pedido !== pago.pedido &&
              x.criado_em < pago.criado_em,
          )
        : null,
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
      linhas: p.itens.map((i) => ({ nome: i.nome, quantidade: i.quantidade })),
      origem:
        p.visitante && porVisitante.has(p.visitante)
          ? origemDosPassos(porVisitante.get(p.visitante)!)
          : origemDe(p.utm),
      anuncio: c?.anuncio ?? clique(p.utm, p.criado_em)?.anuncio ?? SEM_ANUNCIO,
      clienteId: c?.id ?? null,
      uf: p.itens.find((i) => i.uf)?.uf ?? "",
    };
  };

  const vendidos = pagos.filter((p) => ms(p.atualizado_em) >= inicio).map(venda);
  // Compras que só o navegador registrou (sem o pedido salvo no servidor) também contam, uma por pessoa.
  for (const c of clientes) {
    if (
      c.etapa < 4 ||
      pagos.some((p) => p.visitante === c.codigo || (c.pedido && p.pedido === c.pedido))
    )
      continue;
    vendidos.push({
      pedido: c.pedido ?? "",
      quando: c.ultimo,
      situacao: "pago",
      valor: c.valor ?? 0,
      forma: "",
      itens: "",
      linhas: [],
      anuncio: c.anuncio,
      origem: origemDosPassos(porVisitante.get(c.codigo)!),
      clienteId: c.id,
      uf: "",
    });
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
    const nota = g.length
      ? Math.min(
          100,
          Math.round(((viram + carrinho * 3 + pagamento * 6 + dele.length * 20) / g.length) * 10),
        )
      : 0;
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
      selo:
        g.length < VISITAS_PARA_JULGAR
          ? "poucos"
          : carrinho === 0 && !dele.length
            ? "fraco"
            : "bom",
    };
  });
  anuncios.sort((a, b) => b.vendas - a.vendas || b.nota - a.nota || b.visitantes - a.visitantes);
  const campeao = anuncios.find((a) => a.anuncio !== SEM_ANUNCIO && a.selo === "bom");
  if (campeao) campeao.selo = "melhor";

  const produtos = new Map<string, { viram: Set<string>; carrinho: Set<string> }>();
  for (const c of clientes)
    for (const p of c.passos) {
      if (!p.produto || (p.tipo !== "view_item" && p.tipo !== "add_to_cart")) continue;
      const x = produtos.get(p.produto) ?? {
        viram: new Set<string>(),
        carrinho: new Set<string>(),
      };
      (p.tipo === "view_item" ? x.viram : x.carrinho).add(c.codigo);
      produtos.set(p.produto, x);
    }

  const porDia = Array.from({ length: Math.max(1, dias) }, (_, i) =>
    diaBR(agora - (Math.max(1, dias) - 1 - i) * 86_400_000),
  ).map((dia) => {
    const doDia = vendidos.filter((v) => diaBR(ms(v.quando)) === dia);
    return {
      dia,
      visitantes: clientes.filter((c) => c.passos.some((p) => diaBR(ms(p.quando)) === dia)).length,
      vendas: doDia.length,
      faturamento: doDia.reduce((s, v) => s + v.valor, 0),
    };
  });

  const antes = inicio - dias * 86_400_000;
  const noAnterior = (iso?: string) => ms(iso) >= antes && ms(iso) < inicio;
  const pagosAntes = pagos.filter((p) => noAnterior(p.atualizado_em));
  const anterior = {
    visitantes: [...porVisitante.values()].filter((l) => l.some((p) => noAnterior(p.criado_em)))
      .length,
    vendas: pagosAntes.length,
    faturamento: pagosAntes.reduce((s, p) => s + (p.valor ?? 0), 0),
  };

  const hojeDia = diaBR(agora);
  const deHoje = vendidos.filter((v) => diaBR(ms(v.quando)) === hojeDia);
  const comVenda = new Set(vendidos.map((v) => diaBR(ms(v.quando))));
  let sequencia = 0;
  // O dia de hoje ainda pode vender: sem venda hoje, a sequência de ontem continua valendo.
  for (let i = comVenda.has(hojeDia) ? 0 : 1; comVenda.has(diaBR(agora - i * 86_400_000)); i++)
    sequencia++;

  const estados = new Map<string, { vendas: number; faturamento: number }>();
  for (const v of vendidos) {
    if (!v.uf) continue;
    const x = estados.get(v.uf) ?? { vendas: 0, faturamento: 0 };
    estados.set(v.uf, { vendas: x.vendas + 1, faturamento: x.faturamento + v.valor });
  }
  const porHora = Array<number>(24).fill(0);
  for (const c of clientes) porHora[horaBR(ms(c.primeiro))]!++;

  const origens = new Map<string, { visitantes: number; vendas: number; faturamento: number }>();
  const daOrigem = (o: string) =>
    origens.get(o) ?? origens.set(o, { visitantes: 0, vendas: 0, faturamento: 0 }).get(o)!;
  for (const c of clientes) daOrigem(origemDosPassos(porVisitante.get(c.codigo)!)).visitantes++;
  for (const v of vendidos) {
    const x = daOrigem(v.origem);
    x.vendas++;
    x.faturamento += v.valor;
  }
  const campanhas = new Map<string, Painel["campanhas"][number]>();
  for (const a of anuncios) {
    if (!a.campanha) continue;
    const x = campanhas.get(a.campanha) ?? {
      campanha: a.campanha,
      anuncios: [],
      visitantes: 0,
      pagamento: 0,
      vendas: 0,
      faturamento: 0,
    };
    x.anuncios.push(a.anuncio);
    x.visitantes += a.visitantes;
    x.pagamento += a.pagamento;
    x.vendas += a.vendas;
    x.faturamento += a.faturamento;
    campanhas.set(a.campanha, x);
  }
  const calor = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const c of clientes) calor[semanaBR(ms(c.primeiro))]![horaBR(ms(c.primeiro))]!++;
  const horasVenda = Array<number>(24).fill(0);
  for (const v of vendidos) horasVenda[horaBR(ms(v.quando))]!++;
  const eventos = clientes
    .flatMap((c) =>
      c.passos
        .filter((p) => ms(p.quando) >= inicio)
        .map((p) => ({
          quando: p.quando,
          tipo: p.tipo,
          produto: p.produto,
          caminho: p.caminho,
          clienteId: c.id,
          anuncio: c.anuncio,
        })),
    )
    .sort((a, b) => ms(b.quando) - ms(a.quando))
    .slice(0, 150);

  return {
    base: vendidos,
    opcoes,
    origens: [...origens]
      .map(([origem, x]) => ({ origem, ...x }))
      .sort((a, b) => b.vendas - a.vendas || b.visitantes - a.visitantes),
    campanhas: [...campanhas.values()].sort(
      (a, b) => b.vendas - a.vendas || b.visitantes - a.visitantes,
    ),
    calor,
    horasVenda,
    eventos,
    registros,
    anterior,
    hoje: {
      vendas: deHoje.length,
      faturamento: deHoje.reduce((s, v) => s + v.valor, 0),
      visitantes: clientes.filter((c) => diaBR(ms(c.ultimo)) === hojeDia).length,
    },
    sequencia,
    estados: [...estados]
      .map(([uf, x]) => ({ uf, ...x }))
      .sort((a, b) => b.vendas - a.vendas || b.faturamento - a.faturamento),
    porHora,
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

export type Conselho = {
  tom: "alerta" | "bom" | "dica";
  titulo: string;
  texto: string;
  aba: "painel" | "anuncios" | "vendas" | "clientes";
};

/** O que fazer agora, em frases curtas, a partir dos próprios números. */
export function conselhos(p: Painel, gasto: number): Conselho[] {
  const lista: Conselho[] = [];
  if (p.pendentes.length)
    lista.push({
      tom: "alerta",
      titulo: `${p.pendentes.length} pedido(s) sem pagar`,
      texto: "Chame no WhatsApp. É a venda mais fácil de recuperar.",
      aba: "vendas",
    });
  if (!p.hoje.vendas)
    lista.push({
      tom: "alerta",
      titulo: "Ainda sem venda hoje",
      texto: "Poste o combo no status e responda quem está parado.",
      aba: "clientes",
    });
  const perda = maiorPerda(p.funil);
  if (perda) {
    const como = [
      "Melhore a primeira tela e o anúncio que traz a visita.",
      "Reveja preço, fotos e prova na página do produto.",
      "Facilite sair do carrinho: frete e total claros.",
      "Confira o checkout no celular: frete, Pix e cartão.",
    ][perda.de]!;
    lista.push({
      tom: "dica",
      titulo: `Maior perda: depois de “${ETAPAS[perda.de]}”`,
      texto: como,
      aba: "clientes",
    });
  }
  const melhor = p.anuncios.find((a) => a.selo === "melhor");
  if (melhor)
    lista.push({
      tom: "bom",
      titulo: "Anúncio com o melhor cliente",
      texto: melhor.anuncio,
      aba: "anuncios",
    });
  if (gasto && p.faturamento < gasto)
    lista.push({
      tom: "alerta",
      titulo: "O anúncio ainda não se pagou",
      texto: "Pause o anúncio de menor nota antes de gastar mais.",
      aba: "anuncios",
    });
  return lista.slice(0, 4);
}

/** Variação sobre o período anterior; null quando não há com o que comparar. */
export const variacao = (agora: number, antes: number) => (antes ? (agora - antes) / antes : null);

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

/**
 * Quantos dias do período são de antes do primeiro registro (0 = o período está coberto).
 * O gasto da Meta cobre esses dias; as vendas, não. Menos de um dia de diferença não conta.
 */
export function diasSemRegistro(registroDesde: string, dias: number, agora = Date.now()) {
  const primeiro = registroDesde ? Date.parse(registroDesde) : agora;
  return Math.max(
    0,
    Math.min(dias, Math.floor((primeiro - (agora - dias * 86_400_000)) / 86_400_000)),
  );
}
