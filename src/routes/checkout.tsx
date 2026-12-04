import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Summary } from "@/components/cart-summary";
import { Shell } from "@/components/site";
import { getRef } from "@/lib/affiliate-ref";
import { toItem, track } from "@/lib/analytics";
import { marcarLink, registrarPasso } from "@/lib/jornada";
import { linkDoPedido, mensagemDoPedido } from "@/lib/pedido-whatsapp";
import { brl, getSavedCep, useCart, useHydrated } from "@/lib/store";
import { comOrigemGuardada, useCartYouShopCheckout } from "@/lib/youshop";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Finalizar pedido — Vonix Hair" },
      { name: "description", content: "Finalize sua compra Vonix Hair." },
      { property: "og:title", content: "Finalizar pedido — Vonix Hair" },
      { property: "og:description", content: "Finalize sua compra Vonix Hair." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

const botao =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-action px-6 text-body font-semibold text-action-foreground";

function Checkout() {
  const c = useCart();
  const hydrated = useHydrated();
  const youshopCheckout = useCartYouShopCheckout(c.lines, hydrated);
  const saidaRegistrada = useRef(false);
  const sair = () => {
    if (!saidaRegistrada.current) registrarPasso("saiu_para_pagamento", { value: c.netSubtotal });
    saidaRegistrada.current = true;
  };
  useEffect(() => {
    if (!youshopCheckout) return;
    sair();
    window.location.replace(marcarLink(comOrigemGuardada(youshopCheckout)));
  }, [youshopCheckout]);

  const [cupom, setCupom] = useState("");
  const [extras, setExtras] = useState<{ cep: string; indicacao: string | null }>({
    cep: "",
    indicacao: null,
  });
  useEffect(() => setExtras({ cep: getSavedCep(), indicacao: getRef() }), []);

  const iniciado = useRef(false);
  useEffect(() => {
    if (!hydrated || !c.lines.length || iniciado.current) return;
    iniciado.current = true;
    track("begin_checkout", {
      value: c.netSubtotal,
      items: c.lines.map((l) => toItem(l.product, l.variant, l.net / l.units, l.units)),
    });
  }, [hydrated, c.lines, c.netSubtotal]);

  return (
    <Shell>
      <div className="container-site max-w-xl py-8 sm:py-10">
        <h1 className="mb-4 font-display text-h1">Finalizar pedido</h1>
        {!hydrated ? (
          <div className="min-h-[40vh]" aria-busy="true" />
        ) : !c.lines.length ? (
          <div className="py-10 text-center">
            <p className="text-muted-foreground">Seu carrinho está vazio.</p>
            <Link
              to="/loja"
              className="mt-6 inline-block rounded-full bg-action px-6 py-3 text-action-foreground"
            >
              Ver produtos
            </Link>
          </div>
        ) : youshopCheckout ? (
          <div className="space-y-4 text-center">
            <p className="text-body">Levando você para o pagamento na YouShop…</p>
            <a href={youshopCheckout} onClick={sair} className={botao}>
              Ir para o pagamento
            </a>
          </div>
        ) : (
          <div className="space-y-5">
            <ul className="divide-y divide-border">
              {c.lines.map((l) => (
                <li
                  key={l.slug + l.variant + (l.offer ?? "")}
                  className="flex justify-between gap-3 py-3 text-body"
                >
                  <span>
                    {l.qty}x {l.product.name}{" "}
                    <span className="text-muted-foreground">· {l.variant}</span>
                  </span>
                  <span className="money whitespace-nowrap font-semibold">{brl(l.net)}</span>
                </li>
              ))}
            </ul>
            <Summary lines={c.lines} />
            <label className="block text-small font-semibold">
              Cupom (opcional)
              <input
                value={cupom}
                onChange={(e) => setCupom(e.target.value)}
                maxLength={40}
                autoCapitalize="characters"
                className="mt-1 h-11 w-full rounded-xl border border-border bg-background px-3.5 text-body uppercase max-sm:text-[16px]"
              />
            </label>
            <p className="text-body">
              Este pedido é fechado pelo WhatsApp: envie a mensagem pronta e a nossa equipe confirma
              o frete e manda o pagamento (Pix ou cartão).
            </p>
            <a
              href={linkDoPedido(mensagemDoPedido(c.lines, { ...extras, cupom }))}
              target="_blank"
              rel="noreferrer"
              onClick={sair}
              className={botao}
            >
              Fechar pedido pelo WhatsApp
            </a>
            <p className="text-center text-small text-muted-foreground">
              <Link to="/carrinho" className="underline">
                Voltar ao carrinho
              </Link>
            </p>
            <p className="text-center text-small text-muted-foreground">
              Vonix Hair · CNPJ 68.272.005/0001-07 · 7 dias para desistir da compra, conforme a lei
            </p>
          </div>
        )}
      </div>
    </Shell>
  );
}
