import { Leaf, ShieldCheck, Truck } from "lucide-react";
import { FREE_SHIPPING_MIN, FREE_SHIPPING_STATES_LABEL } from "@/lib/free-shipping-region";
import { brl } from "@/lib/store";

const SELOS = [
  { icone: ShieldCheck, texto: "Compra segura" },
  { icone: Leaf, texto: "Cosméticos originais" },
  { icone: Truck, texto: "Entrega para todo o Brasil" },
];

/**
 * Banner de frete grátis do checkout (arte enviada pelo dono em 04/12/2026). A foto não leva texto (docs/TIPOGRAFIA.md):
 * o valor vem da mesma regra que o servidor usa, então muda sozinho se o mínimo mudar.
 */
export function CheckoutBanner({ className = "" }: { className?: string }) {
  return (
    <section data-testid="banner-frete-checkout" aria-label="Frete grátis" className={`@container w-full overflow-hidden rounded-2xl bg-[#b52c78] text-white ${className}`}>
      <div className="relative">
        <img
          src="/images/banners/checkout-frete-foto.webp"
          alt=""
          width={520}
          height={534}
          className="absolute inset-y-0 right-0 h-full w-[40%] object-cover object-top [mask-image:linear-gradient(to_right,transparent,black_35%)] @2xl:right-[6%] @2xl:w-[23%] @2xl:object-[center_30%] @2xl:[mask-image:linear-gradient(to_right,transparent,black_30%,black_80%,transparent)]"
        />
        <div className="relative flex w-[66%] flex-col items-center gap-1 px-3 py-4 text-center @2xl:py-6">
          <Truck className="size-7 @2xl:size-9" aria-hidden="true" />
          <p className="font-display text-h2 font-bold uppercase leading-tight">Frete grátis</p>
          <p className="rounded-full bg-white px-3 py-0.5 text-body font-semibold uppercase text-[#8f1c5c]">
            a partir de {brl(FREE_SHIPPING_MIN).replace(",00", "")}
          </p>
          <p className="text-small">Em {FREE_SHIPPING_STATES_LABEL}, em qualquer valor</p>
        </div>
      </div>
      <ul className="grid grid-cols-3 divide-x divide-white/30 bg-[#8f1c5c] py-2">
        {SELOS.map(({ icone: Icone, texto }) => (
          <li key={texto} className="flex flex-col items-center justify-center gap-1 px-1 text-center text-small leading-tight @2xl:flex-row @2xl:gap-2">
            <Icone className="size-4 shrink-0" aria-hidden="true" />
            <span>{texto}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
