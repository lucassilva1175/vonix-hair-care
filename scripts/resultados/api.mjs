/** Conversa com o banco e a pasta de mídia da galeria. Endereço e chave só por variável de ambiente, nunca no código. */
import { readFileSync } from "node:fs";

export function ligacao({ producao = false } = {}) {
  const url = process.env.SUPABASE_URL ?? "";
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !chave)
    throw new Error(
      "Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY. Sem elas, só a simulação funciona.",
    );
  const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);
  if (!local && !producao)
    throw new Error(
      "Este endereço não é de teste. Para gravar na loja de verdade, repita com --producao, com o ok do dono.",
    );
  const cab = {
    apikey: chave,
    ...(chave.startsWith("sb_secret_") ? {} : { authorization: `Bearer ${chave}` }),
  };
  const rpc = async (fn, p) => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { ...cab, "content-type": "application/json" },
      body: JSON.stringify({ p }),
    });
    if (!r.ok)
      throw new Error(`${fn}: ${r.status} ${(await r.json().catch(() => ({}))).message ?? ""}`);
    return r.json();
  };
  const subir = async (caminho, arquivo, mime) => {
    const r = await fetch(`${url}/storage/v1/object/resultados/${caminho}`, {
      method: "POST",
      headers: { ...cab, "content-type": mime, "x-upsert": "true" },
      body: readFileSync(arquivo),
    });
    if (!r.ok) throw new Error(`Envio de ${caminho}: ${r.status}`);
  };
  const baixar = async (caminho) => {
    const r = await fetch(`${url}/storage/v1/object/resultados/${caminho}`, { headers: cab });
    if (!r.ok) throw new Error(`Leitura de ${caminho}: ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  };
  return { rpc, subir, baixar, local };
}

/** Faz as cópias, sobe tudo e marca o arquivo como pronto. */
export async function publicarCopias(api, id, feito) {
  const versoes = [];
  // Pasta nova a cada vez: nenhum endereço de envio já entregue ao navegador aponta para cá.
  const lote = crypto.randomUUID().slice(0, 12);
  for (const c of feito.copias) {
    const caminho = `copias/${id}/${lote}/${c.nome}.${c.mime === "video/mp4" ? "mp4" : "webp"}`;
    await api.subir(caminho, c.arquivo, c.mime);
    versoes.push({
      nome: c.nome,
      caminho,
      mime: c.mime,
      largura: c.largura,
      altura: c.altura,
      bytes: c.bytes,
    });
  }
  return api.rpc("resultados_adm_arquivo", {
    acao: "terminar",
    id,
    tipo: feito.tipo,
    largura: feito.largura,
    altura: feito.altura,
    duracao: feito.duracao,
    versoes,
  });
}

/** Em linhas de planilha, nada que comece com = + - @ pode virar fórmula. */
export const celula = (v) => {
  const t = String(v ?? "");
  return `"${(/^\s*[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
};
export const csv = (linhas) =>
  `\uFEFF${linhas.map((l) => l.map(celula).join(";")).join("\r\n")}\r\n`;
