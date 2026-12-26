/**
 * Chave da galeria "Resultados reais", na variável de ambiente RESULTADOS_REAIS:
 * - vazia: a loja fica como sempre foi. Nada novo aparece e nenhuma chamada nova é feita.
 * - "on": home, rodapé, galeria e página do produto passam para o modo novo, juntos.
 * - "revertido": volta a grade antiga, sem o que foi retirado ou perdeu a autorização.
 * Sem o banco configurado, "on" vale como desligado; "revertido" continua valendo e esconde a grade,
 * porque sem o banco não dá para saber o que foi retirado.
 */
export type ModoResultados = "desligado" | "ligado" | "revertido";

export const lerModo = (ambiente: Record<string, string | undefined>): ModoResultados => {
  const pedido = (ambiente["RESULTADOS_REAIS"] ?? "").trim().toLowerCase();
  if (pedido === "revertido") return "revertido";
  const temBanco = Boolean(ambiente["SUPABASE_URL"] && ambiente["SUPABASE_SERVICE_ROLE_KEY"]);
  return pedido === "on" && temBanco ? "ligado" : "desligado";
};

/** O servidor lê a variável e escreve em <html data-resultados>; o navegador só lê dali. Assim os dois montam a mesma tela. */
export const modoResultados = (): ModoResultados => {
  if (typeof document === "undefined") return lerModo(process.env);
  const m = document.documentElement.dataset["resultados"];
  return m === "ligado" || m === "revertido" ? m : "desligado";
};
