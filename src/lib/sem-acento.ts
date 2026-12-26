/** Para busca: "Sérum", "serum" e " SERUM " viram a mesma coisa. */
export const semAcento = (v: string) => v.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
