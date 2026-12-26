/** CPF e CNPJ (com ou sem pontuação) saem de qualquer texto de erro: ele vai para o registro, o painel e o e-mail de aviso. */
export const semDocumento = (t: string) =>
  t.replace(
    /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g,
    "[documento]",
  );
