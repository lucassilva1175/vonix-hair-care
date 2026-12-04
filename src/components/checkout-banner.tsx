import { FREE_SHIPPING_MIN } from "@/lib/free-shipping-region";
import { brl } from "@/lib/store";

/**
 * Banner de frete grátis do checkout: a arte do dono, idêntica (pedido de 04/12/2026). Só o valor saiu da imagem:
 * ele é escrito por cima, no mesmo lugar, a partir da regra que o servidor usa. As coordenadas são as da arte (2000 x 667).
 */
export function CheckoutBanner({ className = "" }: { className?: string }) {
  const valor = brl(FREE_SHIPPING_MIN).replace(/ /g, " ");
  return (
    <section data-testid="banner-frete-checkout" aria-label="Frete grátis" className={`relative w-full overflow-hidden rounded-2xl ${className}`}>
      <img
        src="/images/banners/checkout-frete.webp"
        alt="Frete grátis. Compra segura, cosméticos originais e entrega para todo o Brasil."
        width={2000}
        height={667}
        className="block h-auto w-full"
      />
      <svg viewBox="0 0 2000 667" className="absolute inset-0 h-full w-full" role="img" aria-label={`Acima de ${valor}`}>
        <text x="796.5" y="456" textAnchor="middle" textLength="270" lengthAdjust="spacingAndGlyphs" fontSize="55" fontWeight="700" fill="#fff" className="font-sans">
          {valor}
        </text>
      </svg>
    </section>
  );
}
