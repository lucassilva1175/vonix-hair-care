import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env.server";
import { cabecalhosDoBanco } from "./supabase-cabecalhos";
import { situacaoDoPedido, type Aviso } from "./youshop-aviso";
import { arrumarPassos, montarPainel, type Painel, type Filtro } from "./painel-metricas";

/** Banco da loja (Supabase do Lovable Cloud), tabelas de supabase/jornada.sql. Só o servidor lê e escreve. */
export const jornadaEnabled = () => Boolean(env("SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"));

/** Prazo de guarda prometido na Política de Privacidade. */
export const DIAS_DE_GUARDA = 90;

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1/${path}`, {
    ...init,
    headers: { ...cabecalhosDoBanco(key), ...(init.headers as Record<string, string> | undefined) },
    signal: AbortSignal.timeout(8000),
  });
  // A mensagem leva só o código: o corpo do erro pode repetir o que foi enviado.
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  const texto = await r.text();
  return (texto ? JSON.parse(texto) : undefined) as T;
}

export function igual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type Passo = {
  visitante: string | null;
  pedido?: string | null | undefined;
  tipo: string;
  caminho?: string | null | undefined;
  produto?: string | null | undefined;
  valor?: number | null | undefined;
  utm?: Record<string, string>;
  criado_em?: string;
};

export type Pedido = {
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

const desde = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString());

export async function gravarPasso(p: Passo) {
  // Freio simples contra robô: no máximo 200 passos por código a cada 10 minutos.
  const recentes = await rest<unknown[]>(`jornada_passos?select=id&visitante=eq.${p.visitante}&criado_em=gte.${desde(600_000)}&limit=200`);
  if (recentes.length >= 200) return;
  await rest("jornada_passos", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify(p) });
}

/** A pessoa retirou o aceite: apaga os passos e solta o código dos pedidos (a venda em si continua na YouShop). */
export async function apagarVisitante(visitante: string) {
  await rest(`jornada_passos?visitante=eq.${visitante}`, { method: "DELETE" });
  await rest(`jornada_pedidos?visitante=eq.${visitante}`, { method: "PATCH", body: JSON.stringify({ visitante: null, comprador: null }) });
}

export async function apagarVencidos() {
  const limite = desde(DIAS_DE_GUARDA * 86_400_000);
  await rest(`jornada_passos?criado_em=lt.${limite}`, { method: "DELETE" });
  // Pedido pago fica para o contador de vendas, mas perde o código do visitante e o resumo do comprador.
  await rest(`jornada_pedidos?atualizado_em=lt.${limite}&situacao=neq.pago`, { method: "DELETE" });
  await rest(`jornada_pedidos?atualizado_em=lt.${limite}&situacao=eq.pago&or=(visitante.not.is.null,comprador.not.is.null)`, { method: "PATCH", body: JSON.stringify({ visitante: null, comprador: null }) });
}

/** Número e itens dos pedidos pagos desde a data (para somar ao número de vendidos). Nada de pessoa. */
export async function lerPedidosPagosDesde(desdeISO: string): Promise<Pick<Pedido, "pedido" | "itens">[]> {
  const todos: Pick<Pedido, "pedido" | "itens">[] = [];
  for (let pagina = 0; pagina < 20; pagina++) {
    const lote = await rest<Pick<Pedido, "pedido" | "itens">[]>(
      `jornada_pedidos?select=pedido,itens&situacao=eq.pago&valor=gte.10&criado_em=gte.${encodeURIComponent(new Date(desdeISO).toISOString())}&order=criado_em.asc&limit=1000&offset=${pagina * 1000}`,
    );
    todos.push(...lote);
    if (lote.length < 1000) break;
  }
  return todos;
}

export const hashComprador = (chave: string, segredo: string) => createHmac("sha256", segredo).update(chave).digest("hex").slice(0, 32);

export async function gravarAviso(a: Aviso, segredo: string) {
  const agora = new Date().toISOString();
  if (a.pedido) {
    const [antes] = await rest<Pedido[]>(`jornada_pedidos?pedido=eq.${encodeURIComponent(a.pedido)}&limit=1`);
    const linha: Pedido = {
      pedido: a.pedido,
      visitante: a.visitante ?? antes?.visitante ?? null,
      situacao: situacaoDoPedido(antes?.situacao ?? null, a.tipo),
      valor: a.valor ?? antes?.valor ?? null,
      forma: a.forma ?? antes?.forma ?? null,
      itens: a.itens.length ? a.itens : (antes?.itens ?? []),
      utm: { ...(antes?.utm ?? {}), ...a.utm },
      comprador: a.chaveComprador ? hashComprador(a.chaveComprador, segredo) : (antes?.comprador ?? null),
      criado_em: antes?.criado_em ?? agora,
      atualizado_em: agora,
    };
    await rest("jornada_pedidos?on_conflict=pedido", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(linha) });
  }
  if (!a.pedido && !a.visitante) return;
  const passo: Passo = { visitante: a.visitante, pedido: a.pedido, tipo: `aviso_${a.tipo}`, valor: a.valor, utm: a.utm };
  // Aviso repetido do mesmo pedido não vira linha nova.
  await rest("jornada_passos?on_conflict=pedido,tipo", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(passo) });
}

export type PassoNaTela = Omit<Passo, "visitante">;
export type PedidoNaTela = Omit<Pedido, "comprador" | "visitante"> & {
  ligado: boolean;
  /** null: o aviso não trouxe como saber. */
  primeiraCompra: boolean | null;
  passos: PassoNaTela[];
};
export type Visita = { visitante: string; ultimo: string; passos: PassoNaTela[] };

const COLUNAS = "visitante,pedido,tipo,caminho,produto,valor,utm,criado_em";

/** O código do visitante não vai para a tela. */
const semCodigo = ({ visitante: _v, ...p }: Passo): PassoNaTela => p;

/** Passos de um código colado da YouShop (venda > aba Tracking, campo term). Dispensa o aviso de venda. */
export async function lerVisitante(codigo: string): Promise<Visita | null> {
  const passos = await rest<Passo[]>(`jornada_passos?select=${COLUNAS}&visitante=eq.${codigo}&order=criado_em.asc&limit=300`);
  if (!passos.length) return null;
  return { visitante: codigo.slice(0, 6), ultimo: passos.at(-1)!.criado_em ?? "", passos: arrumarPassos(passos).map(semCodigo) };
}

export async function lerJornada(dias: number): Promise<{ pedidos: PedidoNaTela[]; visitas: Visita[] }> {
  await apagarVencidos();
  const pedidos = await rest<Pedido[]>(`jornada_pedidos?atualizado_em=gte.${desde(dias * 86_400_000)}&order=atualizado_em.desc&limit=100`);
  const recentes = await rest<Passo[]>(`jornada_passos?select=${COLUNAS}&criado_em=gte.${desde(86_400_000)}&order=criado_em.desc&limit=1000`);

  const codigos = [...new Set(pedidos.map((p) => p.visitante).filter((v): v is string => Boolean(v)))];
  const numeros = pedidos.map((p) => p.pedido);
  const doPedido = numeros.length
    ? await rest<Passo[]>(
        `jornada_passos?select=${COLUNAS}&or=(pedido.in.(${numeros.map((n) => `"${n}"`).join(",")})${codigos.length ? `,visitante.in.(${codigos.join(",")})` : ""})&order=criado_em.asc&limit=3000`,
      )
    : [];

  const compradores = [...new Set(pedidos.map((p) => p.comprador).filter((c): c is string => Boolean(c)))];
  const pagos = compradores.length
    ? await rest<{ pedido: string; comprador: string; criado_em: string }[]>(
        `jornada_pedidos?select=pedido,comprador,criado_em&situacao=eq.pago&comprador=in.(${compradores.join(",")})&limit=1000`,
      )
    : [];

  const visitas = new Map<string, Passo[]>();
  for (const p of recentes) {
    if (!p.visitante || codigos.includes(p.visitante)) continue;
    const lista = visitas.get(p.visitante) ?? [];
    if (lista.length < 40) lista.push(p);
    visitas.set(p.visitante, lista);
  }

  return {
    pedidos: pedidos.map(({ comprador, visitante, ...p }) => ({
      ...p,
      ligado: Boolean(visitante),
      primeiraCompra: comprador ? !pagos.some((x) => x.comprador === comprador && x.pedido !== p.pedido && x.criado_em < p.criado_em) : null,
      passos: arrumarPassos(doPedido.filter((s) => s.pedido === p.pedido || (visitante && !s.pedido && s.visitante === visitante))).map(semCodigo),
    })),
    visitas: [...visitas.entries()].slice(0, 50).map(([visitante, lista]) => ({
      // Só o começo do código vai para a tela.
      visitante: visitante.slice(0, 6),
      ultimo: lista[0]!.criado_em ?? "",
      passos: arrumarPassos(lista).map(semCodigo),
    })),
  };
}

export type PedidoDoSite = {
  pedido: string;
  visitante?: string | null | undefined;
  situacao: "pix_gerado" | "checkout_iniciado" | "pago" | "cancelado";
  valor?: number | null | undefined;
  forma?: string | null | undefined;
  itens?: Pedido["itens"] | undefined;
  /** Itens que vieram no aviso da Appmax: só valem quando o checkout não conseguiu salvar os dele. */
  itensDoAviso?: Pedido["itens"] | undefined;
  /** E-mail do pedido: nunca é guardado, só o resumo embaralhado, para saber se é a 1ª compra. */
  email?: string | undefined;
  /** Estado da entrega (2 letras), para o painel. */
  uf?: string | undefined;
};

/** Pedido feito no checkout do site (Appmax). Junta com o que já estava salvo; pago não volta a pendente. */
export async function salvarPedido(p: PedidoDoSite) {
  if (!jornadaEnabled()) return;
  const [antes] = await rest<Pedido[]>(`jornada_pedidos?pedido=eq.${encodeURIComponent(p.pedido)}&limit=1`);
  const agora = new Date().toISOString();
  const situacao = antes?.situacao === "pago" && p.situacao !== "cancelado" ? "pago" : p.situacao;
  const linha: Pedido = {
    pedido: p.pedido,
    visitante: p.visitante ?? antes?.visitante ?? null,
    situacao,
    // O aviso da Appmax não tem assinatura: o valor que o checkout salvou manda.
    valor: p.itensDoAviso ? (antes?.valor ?? p.valor ?? null) : (p.valor ?? antes?.valor ?? null),
    forma: p.forma ?? antes?.forma ?? null,
    itens: p.itens?.length
      ? p.itens.map((i, n) => (n === 0 && p.uf ? { ...i, uf: p.uf } : i))
      : antes?.itens?.length
        ? antes.itens
        : (p.itensDoAviso ?? []),
    utm: antes?.utm ?? {},
    comprador: p.email ? hashComprador(p.email.trim().toLowerCase(), env("SUPABASE_SERVICE_ROLE_KEY")) : (antes?.comprador ?? null),
    criado_em: antes?.criado_em ?? agora,
    // Aviso repetido não muda a hora da venda.
    atualizado_em: antes && antes.situacao === situacao ? antes.atualizado_em : agora,
  };
  await rest("jornada_pedidos?on_conflict=pedido", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(linha) });
}

/** Salvar o pedido nunca pode atrasar nem derrubar o pagamento. Devolve false quando o banco não confirmou a gravação. */
export async function salvarPedidoSemTravar(p: PedidoDoSite, limite = 2500): Promise<boolean> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const gravou = await Promise.race([
    salvarPedido(p).then(
      () => true,
      (e) => {
        console.error("[jornada] pedido", (e as Error).message);
        return false;
      },
    ),
    new Promise<boolean>((ok) => (relogio = setTimeout(() => ok(false), limite))),
  ]);
  clearTimeout(relogio);
  return gravou;
}

const POR_PAGINA = 1000;
const PAGINAS = 20;

export async function lerPainel(dias: number, filtro: Filtro = {}): Promise<Painel & { cortado: boolean; registroDesde: string }> {
  await apagarVencidos();
  const passos: Passo[] = [];
  let cortado = false;
  // Lê também o período anterior, para comparar (até o limite de guarda).
  const janela = Math.min(DIAS_DE_GUARDA, dias * 2) * 86_400_000;
  for (let i = 0; i < PAGINAS; i++) {
    const parte = await rest<Passo[]>(`jornada_passos?select=${COLUNAS}&criado_em=gte.${desde(janela)}&order=criado_em.desc&limit=${POR_PAGINA}&offset=${i * POR_PAGINA}`);
    passos.push(...parte);
    if (parte.length < POR_PAGINA) break;
    cortado = i === PAGINAS - 1;
  }
  const pedidos = await rest<Pedido[]>(`jornada_pedidos?atualizado_em=gte.${desde(janela)}&order=atualizado_em.desc&limit=1000`);
  // Quem comprou: busca também o caminho anterior ao período.
  const compradores = [...new Set(pedidos.map((p) => p.visitante).filter((v): v is string => Boolean(v)))].slice(0, 200);
  if (compradores.length)
    passos.push(...(await rest<Passo[]>(`jornada_passos?select=${COLUNAS}&visitante=in.(${compradores.join(",")})&criado_em=lt.${desde(janela)}&order=criado_em.desc&limit=1000`)));
  // Primeiro registro guardado: antes dele o painel não tem como saber de venda nenhuma.
  const [primeiro] = await rest<{ criado_em: string }[]>("jornada_passos?select=criado_em&order=criado_em.asc&limit=1");
  return { ...montarPainel(passos, pedidos, dias, Date.now(), filtro), cortado, registroDesde: primeiro?.criado_em ?? "" };
}
