import { track } from "@/lib/analytics";

/**
 * Medição da galeria na ferramenta que a loja já usa, só com o aceite do aviso (track cuida disso).
 * Vai apenas o que está nesta lista: identificador público, posição, formato e tela. Texto de busca nunca sai daqui.
 */
type Dados = Partial<{
  id: string;
  posicao: number;
  formato: string;
  tela: string;
  produto: string;
  filtros: string;
  quantidade: number;
  meio: string;
}>;
const ja = new Set<string>();
export function medir(
  evento:
    | "destaque_visto"
    | "abrir_galeria"
    | "filtrar"
    | "abrir_midia"
    | "video_inicio"
    | "video_fim"
    | "ver_produto"
    | "compartilhar"
    | "envio_inicio",
  d: Dados = {},
  unico = "",
) {
  if (unico) {
    const k = `${evento}:${unico}`;
    if (ja.has(k)) return;
    ja.add(k);
  }
  track(`resultados_${evento}`, { ...d });
}
