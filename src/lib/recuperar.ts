/** Contas da tela "Recuperar vendas" (sem rede, para poder testar). */
export type Situacao = "checkout" | "pix_gerado" | "boleto" | "cartao" | "cartao_recusado" | "pago";

export type Contato = {
  chave: string;
  pedido: string | null;
  nome: string;
  whatsapp: string;
  produto: string;
  valor: number | null;
  situacao: Situacao;
  motivo: string;
  forma?: string | null;
  frete?: number | null;
  visitante?: string | null;
  criado_em: string;
  atualizado_em: string;
};

export type Pessoa = {
  whatsapp: string;
  nome: string;
  produto: string;
  valor: number | null;
  quando: string;
  caso: string;
  motivo: string;
  /** Pedidos feitos sem pagar; 0 quando a pessoa nem chegou a gerar pedido. */
  tentativas: number;
};

/** DDD + número (10 ou 11 dígitos), sem o 55; vazio quando não serve para chamar. */
export function foneLimpo(valor: string) {
  let d = valor.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : "";
}

const PIX_VALE = 15 * 60_000;
/** Quem ainda pode estar digitando não entra na lista. */
const ESPERA_CHECKOUT = 15 * 60_000;

function nomeDoCaso(c: Contato, agora: number) {
  if (c.situacao === "cartao_recusado") return "Cartão recusado";
  if (c.situacao === "cartao") return "Cartão sem confirmação";
  if (c.situacao === "boleto") return "Boleto pendente";
  if (c.situacao === "pix_gerado")
    return agora - Date.parse(c.criado_em) > PIX_VALE ? "Pix expirado" : "Pix pendente";
  return "Checkout abandonado";
}

/** Junta as tentativas da mesma pessoa (pelo WhatsApp) e tira quem pagou depois. */
export function juntarPessoas(linhas: Contato[], agora = Date.now()): Pessoa[] {
  const porFone = new Map<string, Contato[]>();
  for (const l of linhas) {
    const fone = foneLimpo(l.whatsapp);
    if (!fone) continue;
    porFone.set(fone, [...(porFone.get(fone) ?? []), l]);
  }
  const saida: Pessoa[] = [];
  for (const [fone, todas] of porFone) {
    const pagou = Math.max(
      0,
      ...todas.filter((l) => l.situacao === "pago").map((l) => Date.parse(l.atualizado_em)),
    );
    const abertas = todas
      .filter((l) => l.situacao !== "pago" && Date.parse(l.atualizado_em) > pagou)
      .sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
    const pedidos = abertas.filter((l) => l.pedido);
    const principal = pedidos[0] ?? abertas[0];
    if (!principal) continue;
    if (!principal.pedido && agora - Date.parse(principal.atualizado_em) < ESPERA_CHECKOUT)
      continue;
    saida.push({
      whatsapp: fone,
      nome: principal.nome,
      produto: principal.produto,
      valor: principal.valor,
      quando: principal.atualizado_em,
      caso: nomeDoCaso(principal, agora),
      motivo: principal.motivo,
      tentativas: pedidos.length,
    });
  }
  return saida.sort((a, b) => b.quando.localeCompare(a.quando));
}

export function mensagemRecuperar(p: Pick<Pessoa, "nome" | "produto">) {
  const primeiro = p.nome.trim().split(/\s+/)[0] ?? "";
  return `Oi${primeiro ? `, ${primeiro}` : ""}! Aqui é da Vonix Hair. Vi que seu pedido${p.produto ? ` de ${p.produto}` : ""} não foi finalizado. Posso te ajudar?`;
}

/** O pedido (ou a tentativa) mostrado dentro do caminho do visitante. */
export type PedidoNoCaminho = {
  /** Só o começo do código, o mesmo que a tela usa; vazio quando não há visita ligada. */
  visita: string;
  pedido: string;
  nome: string;
  whatsapp: string;
  produto: string;
  valor: number | null;
  frete: number | null;
  forma: string;
  resultado: string;
  pago: boolean;
  motivo: string;
  quando: string;
};

export const FORMAS: Record<string, string> = { pix: "Pix", card: "Cartão", boleto: "Boleto" };

export function pedidosDoCaminho(linhas: Contato[], agora = Date.now()): PedidoNoCaminho[] {
  return linhas
    .filter((l) => {
      const fone = foneLimpo(l.whatsapp);
      if (!fone) return false;
      // "Digitou e não gerou pedido" some quando o mesmo WhatsApp gerou um pedido depois.
      return (
        Boolean(l.pedido) ||
        !linhas.some(
          (x) => x.pedido && foneLimpo(x.whatsapp) === fone && x.atualizado_em >= l.atualizado_em,
        )
      );
    })
    .map((l) => ({
      visita: l.visitante?.slice(0, 6) ?? "",
      pedido: l.pedido ?? "",
      nome: l.nome,
      whatsapp: foneLimpo(l.whatsapp),
      produto: l.produto,
      valor: l.valor,
      frete: l.frete ?? null,
      forma: FORMAS[l.forma ?? ""] ?? "",
      resultado:
        l.situacao === "pago" ? "Pago" : l.pedido ? nomeDoCaso(l, agora) : "Não gerou pedido",
      pago: l.situacao === "pago",
      motivo: l.motivo,
      quando: l.atualizado_em,
    }))
    .sort((a, b) => b.quando.localeCompare(a.quando));
}

/** Para quem já pagou a mensagem não pode dizer que o pedido ficou pela metade. */
export const linkConversa = (p: PedidoNoCaminho) =>
  p.pago
    ? `https://wa.me/55${p.whatsapp}?text=${encodeURIComponent(`Oi, ${p.nome.trim().split(/\s+/)[0] ?? ""}! Aqui é da Vonix Hair, sobre o seu pedido${p.produto ? ` de ${p.produto}` : ""}. Posso te ajudar?`)}`
    : linkWhatsApp(p);

/** Abre a conversa com o texto pronto; quem envia é a pessoa da loja. */
export const linkWhatsApp = (p: Pick<Pessoa, "nome" | "produto" | "whatsapp">) =>
  `https://wa.me/55${p.whatsapp}?text=${encodeURIComponent(mensagemRecuperar(p))}`;

/** Motivo da recusa a partir do erro da Appmax, sem e-mail nem números longos (documento, cartão, telefone). */
export function motivoSeguro(erro: string) {
  const corpo = erro.slice(erro.indexOf("{") >= 0 ? erro.indexOf("{") : erro.length);
  const achado = /"(?:message|error_message|reason)"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(corpo)?.[1];
  if (!achado) return "";
  let texto = achado;
  try {
    texto = JSON.parse(`"${achado}"`) as string;
  } catch {
    /* mantém como veio */
  }
  return texto
    .replace(/\S+@\S+/g, "[e-mail]")
    .replace(/\d[\d .-]{4,}\d/g, "[número]")
    .slice(0, 140);
}
