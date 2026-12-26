import { concluirEtiqueta, primeiroAlerta, reservarEtiqueta } from "./bling-envio.server";
import { itensConferem, motivoParaNaoComprar } from "./entrega-conferida.server";
import { env } from "./env.server";
import { notifyLabelProblem } from "./label-alert.server";
import { calculateShipping, melhorEnvio, packageSize, unitWeightKg } from "./melhorenvio.server";
import {
  balanceWarning,
  buildCartBody,
  failureHint,
  hasOrderTag,
  parseBalance,
  parsePaidOrder,
  pickService,
  type PaidOrder,
  type Sender,
} from "./shipping-label";

/**
 * Etiqueta automática: quando o Appmax avisa "Pedido pago", cria o envio no Melhor Envio,
 * compra com o saldo e gera a etiqueta, que fica pronta para imprimir em Envios > Liberados.
 *
 * - Nunca duplica: só um aviso por pedido pega a vez no banco (reservarEtiqueta) e o envio leva a tag
 *   `appmax-<pedido>`; antes de criar procuramos essa tag. A vez fica no banco, e não na memória, porque os avisos
 *   podem cair em servidores diferentes e o Cloudflare não deixa um pedido esperar pelo outro.
 * - MELHORENVIO_AUTO_BUY=false só cria o envio no carrinho (a compra fica manual).
 * - Se a compra falhar (saldo, débito, permissão do token), o envio fica no carrinho e você recebe um aviso.
 * - Depois de comprar, avisa se o saldo ficou abaixo de MELHORENVIO_MIN_BALANCE (padrão R$ 40) ou se há débito.
 */
export type LabelResult =
  | { status: "ja-existe"; shipmentId?: string | undefined; protocol?: string | undefined }
  | { status: "liberada"; shipmentId: string; protocol?: string | undefined }
  | { status: "paga-falta-gerar"; shipmentId: string; protocol?: string | undefined; motivo: string }
  | { status: "no-carrinho"; shipmentId: string; protocol?: string | undefined; motivo: string }
  | { status: "duplicada-removida" }
  /** Outro aviso do mesmo pedido já cuidou da etiqueta: não anota nada por cima do resultado dele. */
  | { status: "repetida" }
  /** Outro aviso está no meio dela, ou não deu para conferir a vez: a Appmax precisa mandar o aviso de novo. */
  | { status: "em-andamento" };

/** Dados da loja como cadastrados no Melhor Envio. Qualquer um pode ser trocado por STORE_* sem mexer no código. */
const sender = (order: PaidOrder): Sender => ({
  name: env("STORE_NAME", "Vonix Hair"),
  email: env("STORE_EMAIL") || order.sellerEmail,
  // O WhatsApp da loja, que já é público no site. Sem telefone do remetente a JeT recusa o envio (422, pedido de 18/12).
  phone: env("STORE_PHONE", "31971185662").replace(/\D/g, ""),
  cnpj: (env("STORE_CNPJ") || order.sellerCnpj).replace(/\D/g, ""),
  address: env("STORE_ADDRESS", "Rua José Pedro De Carvalho"),
  number: env("STORE_NUMBER", "30"),
  complement: env("STORE_COMPLEMENT", "Indústria"),
  district: env("STORE_DISTRICT", "São João Batista"),
  city: env("STORE_CITY", "Santa Luzia"),
  state: env("STORE_UF", "MG"),
  postcode: env("STORE_ORIGIN_CEP", "33030810").replace(/\D/g, ""),
});

type Shipment = { id: string; protocol?: string; tags?: unknown; status?: unknown };

/** Envios do cliente já existentes com a tag deste pedido. A busca do Melhor Envio aceita CPF/CNPJ do destinatário. */
async function findByTag(order: PaidOrder): Promise<Shipment[]> {
  try {
    const found = await melhorEnvio<Shipment[]>("GET", `/api/v2/me/orders/search?q=${encodeURIComponent(order.customer.document)}`);
    return (Array.isArray(found) ? found : []).filter((s) => hasOrderTag(s, order.id));
  } catch (e) {
    // "Nenhum resultado" volta como 400/404; qualquer outro erro precisa parar a criação para não duplicar.
    if (/ (400|404):/.test(String((e as Error).message))) return [];
    throw e;
  }
}

/** Saldo e débito do Melhor Envio. O formato não está na documentação pública, então qualquer falha aqui é ignorada. */
async function readBalance() {
  try {
    return parseBalance(await melhorEnvio<unknown>("GET", "/api/v2/me/balance"));
  } catch {
    return null;
  }
}

/** Cria (uma única vez por pedido) a etiqueta do pedido pago. Avisa por e-mail e log se algo impedir a etiqueta. */
export async function createLabelForPaidOrder(rawOrder: Record<string, unknown>): Promise<LabelResult> {
  const order = parsePaidOrder(rawOrder);
  if (!order) {
    const id = Number(rawOrder["id"]) || null;
    await notifyLabelProblem({
      orderId: id,
      title: `Pedido ${id ?? ""} pago sem dados de entrega para a etiqueta`,
      lines: ["O aviso do Appmax veio sem CEP, endereço ou CPF válidos. Crie a etiqueta à mão no Melhor Envio."],
    });
    throw new Error("Pedido pago sem os dados de entrega que a etiqueta exige");
  }
  // Fora do try de baixo: quem não pegou a vez não pode gravar "falhou" por cima do resultado de quem pegou.
  const vez = await reservarEtiqueta(order.id).catch(() => null);
  if (!vez) {
    if (await primeiroAlerta("vez", order.id))
      await notifyLabelProblem({
        orderId: order.id,
        title: `Etiqueta do pedido #${order.id}: confira daqui a pouco`,
        lines: ["O site não conseguiu conferir se a etiqueta já foi feita e vai tentar de novo sozinho por uns 20 minutos.", "Depois disso, procure o pedido no Melhor Envio (carrinho e envios). Se não estiver lá, crie à mão."],
        fallbackTo: order.sellerEmail,
      });
    return { status: "em-andamento" };
  }
  if (!vez.livre) return { status: vez.resultado ? "repetida" : "em-andamento" };
  try {
    const pronta = await run(order);
    await concluirEtiqueta(order.id, "enviado", pronta.status);
    return pronta;
  } catch (e) {
    const { message } = e as Error;
    await concluirEtiqueta(order.id, "falhou", message);
    if (vez.retomada) throw e;
    await notifyLabelProblem({
      orderId: order.id,
      title: `Etiqueta do pedido #${order.id} não foi criada`,
      lines: [failureHint(message), "", `Erro: ${message}`, "", "O site pode tentar de novo sozinho por uns 20 minutos. Espere esse tempo e procure o pedido no Melhor Envio (carrinho e envios). Se não estiver lá, crie à mão com o endereço do pedido (Appmax > Pedidos)."],
      fallbackTo: order.sellerEmail,
    });
    throw e;
  }
}

async function run(order: PaidOrder): Promise<LabelResult> {
  // Antes de tudo: o endereço veio de um aviso sem assinatura.
  const { document, postcode, street, number } = order.customer;
  const motivo = await motivoParaNaoComprar(order.id, { cpf: document, cep: postcode, rua: street, numero: number });
  if (motivo) throw new Error(motivo);
  if (!(await itensConferem(order.id, order.items.map((i) => ({ nome: i.name, quantidade: i.quantity })))))
    throw new Error("Itens do aviso são diferentes dos que o checkout mandou (pode ser aviso falso). Confira o pedido na Appmax.");

  const [existente] = await findByTag(order);
  if (existente) {
    // "pending" é envio que ficou no carrinho, sem pagar: a tentativa anterior parou no meio. Não paga sozinho, avisa.
    if (existente.status !== "pending") return { status: "ja-existe", shipmentId: existente.id, protocol: existente.protocol };
    const parado = "o envio já estava no carrinho do Melhor Envio, sem pagar";
    await notifyLabelProblem({
      orderId: order.id,
      title: `Etiqueta do pedido #${order.id} está no carrinho, sem pagar`,
      lines: [`O envio está no carrinho do Melhor Envio${existente.protocol ? ` (protocolo ${existente.protocol})` : ""}. Confira e pague por lá.`],
      fallbackTo: order.sellerEmail,
    });
    return { status: "no-carrinho", shipmentId: existente.id, protocol: existente.protocol, motivo: parado };
  }

  const units = order.units;
  // Peso real: cada item pesa conforme o tamanho no nome (ex.: "(1L)" = 1,25 kg), igual ao cálculo do checkout.
  // São os frascos da linha que contam: "3x Shampoo (1L)" vem com quantidade 1 e pesa 3,75 kg.
  const totalWeight = order.items.reduce((sum, i) => sum + unitWeightKg(i.name) * i.units, 0);
  const unitAvg = totalWeight > 0 && units > 0 ? totalWeight / units : packageSize().weight;
  const quotes = await calculateShipping(order.customer.postcode, [
    { id: `pedido-${order.id}`, unitPrice: order.productsTotal / units, quantity: units, weightKg: unitAvg },
  ]);
  const service = pickService(quotes, order.freightType, order.freightValue);
  if (!service) throw new Error(`Sem cotação de frete para o CEP ${order.customer.postcode}`);

  const body = buildCartBody(order, service.id, sender(order), { ...packageSize(), weight: unitAvg }, env("MELHORENVIO_NON_COMMERCIAL", "true") !== "false");
  const cart = await melhorEnvio<{ id: string; protocol?: string }>("POST", "/api/v2/me/cart", body);

  // Dois avisos quase juntos podem criar dois envios: só o de menor id segue, o outro é removido.
  const same = await findByTag(order);
  const ids = [...new Set([cart.id, ...same.map((s) => s.id)])].sort();
  if (ids.length > 1 && ids[0] !== cart.id) {
    await melhorEnvio("DELETE", `/api/v2/me/cart/${cart.id}`).catch((e) => console.error("[etiqueta] não removeu a duplicada", e));
    return { status: "duplicada-removida" };
  }

  if (env("MELHORENVIO_AUTO_BUY", "true") === "false") {
    return { status: "no-carrinho", shipmentId: cart.id, protocol: cart.protocol, motivo: "compra automática desligada" };
  }
  try {
    await melhorEnvio("POST", "/api/v2/me/shipment/checkout", { orders: [cart.id] });
    try {
      await melhorEnvio("POST", "/api/v2/me/shipment/generate", { orders: [cart.id] });
    } catch (e) {
      // Já foi paga: dizer que a compra falhou faria o dono pagar outra.
      const motivo = String((e as Error).message).slice(0, 200);
      await notifyLabelProblem({
        orderId: order.id,
        title: `Etiqueta do pedido #${order.id} já está paga, falta gerar`,
        lines: [`A etiqueta foi comprada${cart.protocol ? ` (protocolo ${cart.protocol})` : ""}, mas o Melhor Envio não gerou o arquivo. Gere em Envios. Não pague outra.`, "", `Erro: ${motivo}`],
        fallbackTo: order.sellerEmail,
      });
      return { status: "paga-falta-gerar", shipmentId: cart.id, protocol: cart.protocol, motivo };
    }
  } catch (e) {
    const motivo = String((e as Error).message).slice(0, 200);
    await notifyLabelProblem({
      orderId: order.id,
      title: `Etiqueta do pedido #${order.id} ficou no carrinho (compra falhou)`,
      lines: [failureHint(motivo), "", `Erro: ${motivo}`, "", `O envio está no carrinho do Melhor Envio${cart.protocol ? ` (protocolo ${cart.protocol})` : ""}. Confira se ele não foi pago e pague por lá.`],
      fallbackTo: order.sellerEmail,
    });
    return { status: "no-carrinho", shipmentId: cart.id, protocol: cart.protocol, motivo };
  }

  // Comprou: avisa cedo se o saldo está acabando, antes de faltar para o próximo pedido.
  const warning = balanceWarning(await readBalance(), Number(env("MELHORENVIO_MIN_BALANCE", "40")));
  if (warning) await notifyLabelProblem({ orderId: order.id, title: "Saldo do Melhor Envio precisa de atenção", lines: [warning], fallbackTo: order.sellerEmail });
  return { status: "liberada", shipmentId: cart.id, protocol: cart.protocol };
}
