/**
 * Assinatura dos avisos da Appmax (docs.appmax.com.br/guides/webhooks-painel, "Segurança", e guides/webhooks, "Webhook signature").
 * Quando o aviso tem secret cadastrado, toda entrega vem com o cabeçalho `Signature`:
 * hex(HMAC-SHA256(chave = secret como texto UTF-8, mensagem = corpo bruto, como chegou)), 64 letras minúsculas.
 * Só a loja "Link de Pagamento" manda aviso assinado. O secret dela, o mesmo digitado na Appmax, fica neste segredo do site.
 */
export const SEGREDO_DO_LINK = "APPMAX_LINK_WEBHOOK_SECRET";

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** A assinatura que a Appmax calcula para este corpo. */
export async function assinar(corpo: Uint8Array<ArrayBuffer>, segredo: string): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", chave, corpo));
}

/** A assinatura recebida bate com a do corpo? Compara em tempo constante. Sem segredo ou sem assinatura: não. */
export async function assinaturaConfere(corpo: Uint8Array<ArrayBuffer>, recebida: string | null | undefined, segredo: string): Promise<boolean> {
  if (!segredo || !recebida) return false;
  const certa = await assinar(corpo, segredo);
  const veio = recebida.trim().toLowerCase();
  if (veio.length !== certa.length) return false;
  let diferenca = 0;
  for (let i = 0; i < certa.length; i++) diferenca |= certa.charCodeAt(i) ^ veio.charCodeAt(i);
  return diferenca === 0;
}
