/** Original, non-commercial educational prompts. Never imply real creator content. */
export type AffiliateCreativeBrief = {
  name: string;
  opening: string;
  takes: readonly string[];
};

export function buildCreativeBrief({ name, opening, takes }: AffiliateCreativeBrief): string {
  return [
    "VONIX HAIR · IDEIA EDITORIAL DE CONTEÚDO",
    "Formato: " + name,
    "Abertura sugerida: " + opening,
    "",
    "Sequência sugerida:",
    ...takes.map((take, index) => index + 1 + ". " + take),
    "",
    "CHECKLIST DE PRODUÇÃO",
    "[ ] Conferir informações e orientações oficiais do produto.",
    "[ ] Preparar o enquadramento, a luz e os materiais reais.",
    "[ ] Gravar a sequência sugerida e revisar as afirmações.",
    "[ ] Confirmar autorização de imagens de terceiros e identificar publicidade, quando aplicável.",
    "",
    "Roteiro educativo para inspiração. Ajuste com a sua linguagem e somente com experiências reais.",
    "Não simule uso de produto, resultados nem depoimentos. Identifique publicidade se houver parceria.",
    "Esta ideia não é aprovação, comissão, contrato ou conteúdo produzido por afiliadas.",
  ].join("\n");
}

/** The same local, text-only export used for all creative briefs. */
export function creativeBriefDownload(brief: string, identity: string) {
  const slug =
    identity
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64)
      .replace(/-+$/, "") || "criativo";
  return {
    href: "data:text/plain;charset=utf-8," + encodeURIComponent(brief),
    download: "vonix-roteiro-" + slug + ".txt",
  };
}
