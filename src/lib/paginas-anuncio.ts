import { useEffect, useState } from "react";

/** As duas páginas que recebem os anúncios: no celular a 1ª tela mostra o essencial e o botão Comprar. */
export const PAGINAS_ANUNCIO: Record<string, { titulo: string; frase: string; apoio: string; uso: string }> = {
  "botox-vonix": {
    titulo: "Botox Vonix · 1 kg",
    frase: "Mais hidratação e brilho nos fios",
    apoio: "Máscara de uso profissional, com óleo de argan",
    uso: "Uso externo. Siga o modo de uso do rótulo.",
  },
  "progressiva-fio-de-luz": {
    titulo: "Progressiva Fio de Luz · 1 L",
    frase: "Realinha os fios e reduz o volume",
    apoio: "Uso profissional. Shampoo do Passo 1 vendido à parte",
    uso: "Faça teste alérgico e de mechas e siga o rótulo.",
  },
};

/** Falso no alto da página; verdadeiro depois que a pessoa rola. */
export function useRolou(distancia = 300) {
  const [rolou, setRolou] = useState(false);
  useEffect(() => {
    const ver = () => setRolou(window.scrollY > distancia);
    ver();
    addEventListener("scroll", ver, { passive: true });
    return () => removeEventListener("scroll", ver);
  }, [distancia]);
  return rolou;
}
