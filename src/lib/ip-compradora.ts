import { isIP } from "node:net";

/**
 * IP de quem compra, para a Appmax. Ordem: o que o script da Appmax coletou no navegador (é o que a
 * documentação manda enviar), depois o que a borda do site viu.
 * `registro` serve para o log: diz de onde veio, sem nunca escrever o endereço.
 */
const FAIXAS_DE_NUVEM = /^(15\.22[89]|18\.2(28|29|30|31)|54\.(94|207|232|233)|56\.12[45])\./;

const limpo = (v: string | undefined) => {
  const ip = v?.split(",")[0]?.trim() ?? "";
  return isIP(ip) ? ip : "";
};
const tipo = (ip: string) =>
  !ip ? "vazio" : `v${isIP(ip)}${FAIXAS_DE_NUVEM.test(ip) ? ":nuvem" : ""}`;

export function ipDaCompradora(daAppmax?: string, daBorda?: string, encaminhado?: string) {
  const appmax = limpo(daAppmax);
  const borda = limpo(daBorda);
  const outro = limpo(encaminhado);
  const origem = appmax ? "appmax" : borda ? "borda" : outro ? "encaminhado" : "nenhum";
  return {
    ip: appmax || borda || outro || "0.0.0.0",
    registro: `origem=${origem} appmax=${tipo(appmax)} borda=${tipo(borda)} encaminhado=${tipo(outro)}`,
  };
}
