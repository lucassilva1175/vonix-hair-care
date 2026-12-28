import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Barcode, ChevronDown, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { CheckoutBanner } from "@/components/checkout-banner";
import { OrderBump } from "@/components/order-bump";
import { LOGO, Shell } from "@/components/site";
import { PaymentLogos } from "@/components/payment-logos";
import { useCepAddress } from "@/hooks/use-cep-address";
import { FREE_SHIPPING_MIN, isFreeShippingCep, temFreteGratis } from "@/lib/free-shipping-region";
import { toItem, track } from "@/lib/analytics";
import { isValidCpf } from "@/lib/cpf";
import { statusDesfeito, statusRecusado } from "@/lib/appmax-event";
import { boletoDueDateLabel, type BoletoPayment } from "@/lib/boleto";
import { clearRef, getRef } from "@/lib/affiliate-ref";
import { CarrinhoGuardado } from "@/components/carrinho-guardado";
import { comOrigemGuardada, useCartYouShopCheckout } from "@/lib/youshop";
import { appmaxNoSite } from "@/lib/appmax-no-site";
import { PagamentoYouShop } from "@/components/pagamento-youshop";
import { EQUIPE_KEY, codigoVisitante, marcarLink, registrarPasso } from "@/lib/jornada";
import { foneLimpo } from "@/lib/recuperar";
import { registerCartLead } from "@/lib/leads.functions";
import {
  createPayment,
  getOrderStatus,
  getPaymentConfig,
  lookupCoupon,
  quoteShipping,
} from "@/lib/checkout.functions";
import {
  WHATSAPP,
  brl,
  checkoutTotals,
  getProduct,
  getSavedCep,
  installments,
  MAX_INSTALLMENTS,
  maskCep,
  saveCep,
  shippingText,
  linhasDoCarrinho,
  migrateCart,
  useCart,
  useHydrated,
  type CartItem,
} from "@/lib/store";
import { couponCheck, couponFreeShipping, couponPercent, getPrize, type Coupon } from "@/lib/coupons";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Vonix Hair" },
      { name: "description", content: "Finalize sua compra Vonix Hair." },
      { property: "og:title", content: "Checkout — Vonix Hair" },
      { property: "og:description", content: "Finalize sua compra Vonix Hair." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

const inp =
  "h-11 w-full rounded-[10px] border border-[#d8d4ca] bg-white px-3.5 text-body outline-none transition placeholder:text-neutral-500 focus:border-[var(--ck)] focus:ring-1 focus:ring-[var(--ck)] max-sm:text-[16px]";

const tint = "border-emerald-200 bg-emerald-50";

const panel =
  "min-w-0 space-y-2.5 rounded-[14px] border border-[#e6e3dc] bg-white p-3.5";

const payTile = (on: boolean) =>
  `relative flex min-w-0 cursor-pointer flex-col gap-1 rounded-xl border-2 p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ck)] ${
    on ? "border-[var(--ck)] bg-[#f0f7f3] text-neutral-900" : "border-[#d8d4ca] bg-white text-neutral-700 hover:border-neutral-400"
  }`;

/** Título numerado de cada caixa; apagado enquanto a etapa anterior não foi preenchida. */
const StepTitle = ({ n, aberto = true, children }: { n: number; aberto?: boolean; children: React.ReactNode }) => (
  <>
    <legend className={`float-left mb-2.5 flex w-full items-center gap-2 text-name font-semibold ${aberto ? "text-neutral-900" : "text-neutral-500"}`} data-step={n}>
      <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full bg-[#0e1716] text-small font-bold text-white ${aberto ? "" : "opacity-55"}`}>{n}</span>
      {children}
    </legend>
    <div className="clear-both" />
  </>
);

const maskCpf = (v: string) =>
  v
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");

/** Apresentação apenas: o cálculo compartilhado mantém os centavos na primeira parcela. */
const installmentText = (total: number, count: number, interestFree = true) => {
  const split = installments(total, count);
  const firstDiffers = split.first !== split.value ? ` (1ª de ${brl(split.first)})` : "";
  return `${split.count}x de ${brl(split.value)}${interestFree ? " sem juros" : ""}${firstDiffers}`;
};

type ShipOption = {
  id: number;
  name: string;
  company: string;
  price: number;
  days: number;
  free: boolean;
};
type PixResult = { orderId: number; total: number; emv: string; qrcode: string; expiresAt: string };
type BoletoResult = BoletoPayment & { orderId: number; total: number };

declare global {
  interface Window {
    AppmaxScripts?: {
      init: (o: {
        externalId?: string;
        onIp?: (r: { ip: string }) => void;
        onTokenize?: (r: { token: string }) => void;
        onError?: (e: { code?: string; message?: string; stage?: string }) => void;
      }) => void;
    };
  }
}

/** Appmax returns Brasília time as "Y-m-d H:i:s". */
const parseExpiry = (s: string) => new Date(`${s.replace(" ", "T")}-03:00`).getTime();

/** Copia o texto mesmo quando o navegador do Instagram/Facebook bloqueia a área de transferência (usa o campo selecionado como plano B). */
async function copyText(text: string, el?: HTMLTextAreaElement | null) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* tenta o plano B */
  }
  try {
    if (el) {
      el.focus();
      el.select();
      el.setSelectionRange(0, text.length);
      return document.execCommand("copy");
    }
  } catch {
    /* sem cópia automática */
  }
  return false;
}

function BoletoPanel({ boleto, paid }: { boleto: BoletoResult; paid: boolean }) {
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const dueDate = boletoDueDateLabel(boleto.dueDate);
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-6">
      <h1 className="font-display text-h1">{paid ? "Pagamento confirmado!" : "Boleto gerado"}</h1>
      <p className="text-body">Pedido nº {boleto.orderId} · {brl(boleto.total)}</p>
      {paid ? (
        <p className="text-body">Recebemos a confirmação do pagamento do seu pedido.</p>
      ) : (
        <>
          <p className="text-body">Aguardando pagamento. O pedido será confirmado após a compensação do boleto.</p>
          <p className="text-body font-semibold">{dueDate ? `Vencimento: ${dueDate}` : "Confira o vencimento no PDF do boleto."}</p>
          <a href={boleto.pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full bg-action px-6 py-3 text-body font-semibold text-action-foreground">
            Abrir boleto em PDF
          </a>
          <label className="block text-small font-semibold" htmlFor="boleto-code">Linha digitável do boleto</label>
          <textarea id="boleto-code" ref={codeRef} readOnly value={boleto.digitableLine} rows={3} className="w-full resize-none rounded-xl border border-border bg-white p-3 text-body break-all" />
          <button type="button" onClick={async () => {
            const ok = await copyText(boleto.digitableLine, codeRef.current);
            setCopied(ok);
            setCopyFailed(!ok);
          }} className="min-h-11 rounded-full border border-foreground px-6 py-3 text-body font-semibold">
            {copied ? "Código copiado!" : "Copiar código do boleto"}
          </button>
          {copyFailed && <p role="status" className="text-small">Selecione e copie a linha digitável acima.</p>}
        </>
      )}
      <Link to="/loja" className="block text-body underline">Continuar comprando</Link>
    </div>
  );
}

function PixPanel({
  pix,
  paid,
  onCopy,
  copied,
  onRestart,
}: {
  pix: PixResult;
  paid: boolean;
  onCopy: (el: HTMLTextAreaElement | null) => Promise<boolean>;
  copied: boolean;
  onRestart: () => void;
}) {
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [left, setLeft] = useState(() => parseExpiry(pix.expiresAt) - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(parseExpiry(pix.expiresAt) - Date.now()), 1000);
    return () => clearInterval(t);
  }, [pix.expiresAt]);
  if (paid)
    return (
      <div role="status" className="rounded-2xl border border-border bg-card p-6 text-center">
        <h1 className="font-display text-h1">Pagamento confirmado!</h1>
        <p className="mt-2 text-body text-muted-foreground">
          Pedido nº {pix.orderId}. Anote este número: com ele a gente encontra o seu pedido se você precisar de ajuda.
        </p>
        <Link
          to="/loja"
          className="mt-6 inline-block rounded-full bg-action px-6 py-3 text-action-foreground"
        >
          Continuar comprando
        </Link>
      </div>
    );
  const mm = Math.max(0, Math.floor(left / 60000));
  const ss = Math.max(0, Math.floor((left % 60000) / 1000));
  const qrCode = pix.qrcode?.trim();
  const qrSrc = qrCode
    ? /^(?:https:\/\/|data:image\/png;base64,)/i.test(qrCode)
      ? qrCode
      : `data:image/png;base64,${qrCode}`
    : null;
  return (
    <div className="rounded-2xl border border-border bg-card p-6 text-center">
      <h1 className="font-display text-h1">Pague com Pix</h1>
      <p className="mt-2 text-body text-muted-foreground">
        Pedido nº {pix.orderId} · {brl(pix.total)}
      </p>
      {/* Contador do Pix: o prazo é o de verdade, vindo da Appmax (o Pix deixa de valer quando chega a zero). */}
      <p
        role="timer"
        aria-live="off"
        data-testid="pix-timer"
        className="mt-4 flex cursor-default select-none items-center justify-between gap-3 rounded-xl border border-neutral-400/50 bg-gradient-to-b from-[#232323] to-[#0b0b0b] px-4 py-3 text-left text-small font-medium text-white"
      >
        <span className="leading-snug">{left > 0 ? "Seu Pix expira em" : "Este Pix expirou"}</span>
        <span className="money shrink-0 rounded-lg border border-neutral-400/40 bg-black/30 px-3 py-1.5 text-body font-semibold tabular-nums tracking-wider text-white">
          {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
        </span>
      </p>
      {left > 0 ? (
        <button
          type="button"
          onClick={async () => {
            const ok = await onCopy(codeRef.current);
            setCopyFailed(!ok);
          }}
          className="btn-compra mt-4 w-full rounded-full py-4 text-name font-semibold"
        >
          {copied ? "Código copiado!" : "Copiar código Pix"}
        </button>
      ) : (
        <button
          type="button"
          onClick={onRestart}
          className="btn-compra mt-4 w-full rounded-full py-4 text-name font-semibold"
        >
          Gerar um novo Pix
        </button>
      )}
      {copyFailed && (
        <p role="alert" className="mt-2 text-body text-destructive">
          Não conseguimos copiar sozinhos. Toque e segure no código abaixo, escolha "Copiar" e cole no app do seu banco.
        </p>
      )}
      <label className="mt-3 block text-left text-small font-medium">
        Pix Copia e Cola
        <textarea
          ref={codeRef}
          readOnly
          value={pix.emv}
          rows={2}
          aria-label="Código Pix copia e cola"
          className="mt-1 w-full resize-none rounded-lg border border-border bg-background p-2 text-small"
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      {left > 0 && (
        <figure className="mt-3 rounded-xl border border-border bg-white p-3">
          <figcaption className="text-body font-semibold">Pague com outro celular</figcaption>
          {qrSrc && !qrFailed ? (
            <>
              <p className="text-small text-muted-foreground">
                Abra o Pix no app do banco e escaneie o QR Code.
              </p>
              <img
                src={qrSrc}
                alt="QR Code do Pix"
                width={200}
                height={200}
                className="mx-auto mt-2 h-auto w-[200px] max-w-full"
                referrerPolicy="no-referrer"
                onError={() => setQrFailed(true)}
              />
            </>
          ) : <p role="status" className="text-small text-muted-foreground">QR Code indisponível. Use o Pix Copia e Cola acima.</p>}
        </figure>
      )}
      <p className="mt-3 text-body text-muted-foreground">
        {left > 0 ? "" : "Este Pix expirou. Volte e gere outro. "}
        Aguardando pagamento - esta tela atualiza sozinha.
      </p>
    </div>
  );
}

/** Losangos do Pix (desenho próprio, só o símbolo). */
function PixMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden="true">
      <g fill="currentColor">
        <rect x="9.2" y="1.6" width="5.6" height="5.6" rx="1.2" transform="rotate(45 12 4.4)" />
        <rect x="9.2" y="16.8" width="5.6" height="5.6" rx="1.2" transform="rotate(45 12 19.6)" />
        <rect x="1.6" y="9.2" width="5.6" height="5.6" rx="1.2" transform="rotate(45 4.4 12)" />
        <rect x="16.8" y="9.2" width="5.6" height="5.6" rx="1.2" transform="rotate(45 19.6 12)" />
      </g>
    </svg>
  );
}

/** Bandeiras aceitas no cartão: pequenas etiquetas, só com texto/forma simples. */
function CardBrands() {
  const chip = "grid h-7 place-items-center rounded border border-border bg-white px-1.5 text-[0.65rem] leading-none";
  return (
    <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
      <span className={`${chip} font-bold italic text-[#1a3a8f]`}>VISA</span>
      <span className={`${chip} w-9`}>
        <svg viewBox="0 0 24 16" className="h-4 w-6">
          <circle cx="9" cy="8" r="6" fill="#e32c2b" />
          <circle cx="15" cy="8" r="6" fill="#f79e1b" fillOpacity=".9" />
        </svg>
      </span>
      <span className={`${chip} font-bold text-[#0b3b3a]`}>elo</span>
      <span className={`${chip} hidden font-bold text-[#2a6ebb] sm:grid`}>AMEX</span>
    </span>
  );
}

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-black/50 backdrop-blur-[2px]" style={{ animation: "vx-fade .25s ease-out" }} onClick={() => history.back()}>
      <style>{"@keyframes vx-fade{from{opacity:0}to{opacity:1}}@keyframes vx-slide{from{transform:translateX(100%)}to{transform:none}}"}</style>
      <div
        className="flex h-full w-full max-w-[460px] flex-col bg-background shadow-2xl"
        style={{ animation: "vx-slide .32s cubic-bezier(.22,1,.36,1)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-border bg-background px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <b className="flex items-center gap-2 text-name"><Lock className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Compra segura</b>
            <button type="button" aria-label="Fechar" onClick={() => history.back()} className="grid h-9 w-9 place-items-center rounded-full bg-muted text-xl leading-none">×</button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">{children}</div>
      </div>
    </div>
  );
}

/** Mesma regra do servidor: e-mail recusado lá viraria "a conexão caiu", sem dizer qual campo corrigir. */
const emailValido = (email: string) => /^[\w'+.-]*[\w+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i.test(email.trim()) && !/^\.|\.\./.test(email.trim());

/**
 * Cartão enviado e ainda sem resposta final. Vale em qualquer aba, como o carrinho: recarregar a página, ou abrir o site
 * de novo, não pode levar a um segundo pagamento. Com o número do pedido vale 24 horas. `orderId: 0` = foi enviado e a
 * resposta não chegou: sem número não dá para conferir sozinho, então o aviso vale 2 horas.
 */
const ESPERA_KEY = "vonix-cartao-em-analise";
const HORA = 3_600_000;
/** `itens`: o que foi cobrado. O carrinho pode mudar enquanto o cartão é analisado, e só estes saem dele quando for pago. */
type Espera = { orderId: number; total: number; itens: CartItem[] };
const guardarEspera = (v: Espera | null) => {
  try {
    if (v) localStorage.setItem(ESPERA_KEY, JSON.stringify({ ...v, em: Date.now() }));
    else localStorage.removeItem(ESPERA_KEY);
  } catch { /* sem armazenamento */ }
};
const esperaGuardada = (): Espera | null => {
  try {
    const v = JSON.parse(localStorage.getItem(ESPERA_KEY) ?? "null") as { orderId?: unknown; total?: unknown; em?: unknown; itens?: unknown } | null;
    if (!v || !Number.isInteger(v.orderId) || typeof v.total !== "number" || typeof v.em !== "number") return null;
    if (Date.now() - v.em > (v.orderId ? 24 : 2) * HORA) {
      guardarEspera(null);
      return null;
    }
    return { orderId: v.orderId as number, total: v.total, itens: migrateCart(v.itens as CartItem[]) };
  } catch {
    return null;
  }
};

const textoDosItens = (l: { slug: string; variant: string; qty: number }[]) =>
  l.map((i) => `${i.qty}x ${i.slug}${i.variant ? ` (${i.variant})` : ""}`).join(", ").slice(0, 400);

function Checkout() {
  const navigate = useNavigate();
  const [lateral, setLateral] = useState(false);
  useEffect(() => {
    let flag = false;
    try {
      flag = sessionStorage.getItem("vonix-lateral") === "1";
    } catch { /* sem armazenamento */ }
    const params = new URLSearchParams(location.search);
    setLateral(flag || params.has("lateral"));
  }, []);
  const c = useCart();
  const hydrated = useHydrated();
  const youshopCheckout = useCartYouShopCheckout(c.lines, hydrated);
  const saidaRegistrada = useRef(false);
  const retomouEspera = useRef(false);
  /** Há um cartão enviado sem resposta final (nesta aba ou em outra): mostra a espera, ou o aviso quando nem o número do pedido chegou. */
  const retomarEspera = () => {
    const espera = esperaGuardada();
    if (!espera) return false;
    retomouEspera.current = true;
    setSemResposta(!espera.orderId);
    if (espera.orderId) {
      setCardWait({ ...espera, demorou: false });
      window.scrollTo({ top: 0 });
    }
    return true;
  };
  // A página abriu ou recarregou com um cartão pendente: ninguém pode pagar duas vezes.
  useEffect(() => {
    retomarEspera();
  }, []);
  useEffect(() => {
    // Quem já começou a preencher (ou está com um cartão em análise) termina aqui: sair agora apagaria tudo.
    if (!youshopCheckout || preencheu.current || retomouEspera.current || esperaGuardada()) return;
    if (!saidaRegistrada.current) registrarPasso("saiu_para_pagamento", { value: c.netSubtotal });
    saidaRegistrada.current = true;
    window.location.replace(marcarLink(comOrigemGuardada(youshopCheckout)));
  }, [youshopCheckout]);
  const [f, setF] = useState({
    nome: "",
    email: "",
    cpf: "",
    whatsapp: "",
    cep: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    uf: "",
  });
  const numeroRef = useRef<HTMLInputElement>(null);
  // Checkout curto: com o endereço já preenchido pelo CEP, rua/bairro/cidade/UF ficam recolhidos numa linha só.
  const [editAddr, setEditAddr] = useState(false);
  const [showCompl, setShowCompl] = useState(false);
  const lastQuotedCep = useRef("");
  const [quoteTry, setQuoteTry] = useState(0);
  const compactAddr = !editAddr && !!(f.rua && f.bairro && f.cidade && f.uf);
  const [pay, setPay] = useState<"pix" | "card" | "boleto">("pix");
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [applied, setApplied] = useState<Coupon | null>(null);
  const [options, setOptions] = useState<ShipOption[]>([]);
  const [quoting, setQuoting] = useState(false);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);
  // À vista fica só o frete da loja (o mais barato, ou o escolhido); o mediano e o rápido abrem quando a cliente toca.
  const [verFretes, setVerFretes] = useState(false);
  const [resumoAberto, setResumoAberto] = useState(false);
  const [card, setCard] = useState({ number: "", holder: "", month: "", year: "", cvv: "" });
  const [parcels, setParcels] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // O aviso de erro some assim que o cliente mexe em algum campo (não fica um erro velho na tela).
  useEffect(() => {
    setError(null);
  }, [f, pay, card, parcels, serviceId]);
  const [pix, setPix] = useState<PixResult | null>(null);
  const [boleto, setBoleto] = useState<BoletoResult | null>(null);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cardDone, setCardDone] = useState<{ orderId: number; paid: boolean } | null>(null);
  /** Cartão aceito e ainda sem resposta final: a tela espera e confere sozinha, para a cliente não pagar duas vezes. */
  const [cardWait, setCardWait] = useState<(Espera & { demorou: boolean; sair?: boolean }) | null>(null);
  /** O cartão foi enviado e a resposta não voltou (conexão caiu ou a página fechou no meio): pode ter sido cobrado. */
  const [semResposta, setSemResposta] = useState(false);
  const [cfg, setCfg] = useState<{
    externalId: string;
    sandbox: boolean;
    pixEnabled?: boolean;
    boletoEnabled?: boolean;
  } | null>(null);
  const ip = useRef("");
  useEffect(() => {
    if (!f.nome && !f.email && !f.whatsapp) return;
    try {
      localStorage.setItem(
        "vonix-checkout-contato",
        JSON.stringify({ nome: f.nome, email: f.email, whatsapp: f.whatsapp }),
      );
    } catch { /* sem armazenamento */ }
  }, [f.nome, f.email, f.whatsapp]);
  useEffect(() => {
    const cep = f.cep.replace(/\D/g, "");
    if (cep.length !== 8 || !(f.rua || f.numero || f.complemento)) return;
    try {
      localStorage.setItem(
        "vonix-checkout-endereco",
        JSON.stringify({ cep, rua: f.rua, numero: f.numero, complemento: f.complemento, bairro: f.bairro, cidade: f.cidade, uf: f.uf }),
      );
    } catch { /* sem armazenamento */ }
  }, [f.cep, f.rua, f.numero, f.complemento, f.bairro, f.cidade, f.uf]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((old) => ({ ...old, [k]: e.target.value }));

  useEffect(() => {
    const saved = getSavedCep();
    if (saved) setF((old) => (old.cep ? old : { ...old, cep: saved }));
    try {
      const e = JSON.parse(localStorage.getItem("vonix-checkout-endereco") || "{}");
      const txt = (v: unknown) => (typeof v === "string" ? v : "");
      if (saved && e.cep === saved.replace(/\D/g, ""))
        setF((old) => ({
          ...old,
          rua: old.rua || txt(e.rua),
          numero: old.numero || txt(e.numero),
          complemento: old.complemento || txt(e.complemento),
          bairro: old.bairro || txt(e.bairro),
          cidade: old.cidade || txt(e.cidade),
          uf: old.uf || txt(e.uf),
        }));
    } catch { /* sem armazenamento */ }
    // Quem volta ao checkout não redigita: nome, e-mail e WhatsApp ficam só neste aparelho (nunca CPF nem cartão).
    try {
      const d = JSON.parse(localStorage.getItem("vonix-checkout-contato") || "{}");
      setF((old) => ({
        ...old,
        nome: old.nome || (typeof d.nome === "string" ? d.nome : ""),
        email: old.email || (typeof d.email === "string" ? d.email : ""),
        whatsapp: old.whatsapp || (typeof d.whatsapp === "string" ? d.whatsapp : ""),
      }));
    } catch { /* sem armazenamento */ }
    getPaymentConfig()
      .then(setCfg)
      .catch(() => setCfg({ externalId: "", sandbox: true, pixEnabled: false, boletoEnabled: false }));
    // A coupon won on the prize wheel is applied automatically.
    const prize = getPrize();
    if (prize) {
      setApplied(prize);
      setCouponMsg(`Cupom ${prize.code} aplicado: ${prize.label}.`);
    }
    // Veio pelo link de uma afiliada: o cupom com o nome dela (ex.: MARISSOL10) entra sozinho, se o app de afiliadas confirmar.
    const ref = getRef();
    if (ref) {
      const code = `${ref.toUpperCase()}10`;
      lookupCoupon({ data: { code } })
        .then((r) => {
          if (!r.ok) return;
          setApplied({ code: r.code, label: r.label, percent: r.percent });
          setCouponMsg(`Cupom ${r.code} aplicado: ${r.label}.`);
        })
        .catch(() => undefined);
    }
  }, []);

  const hasLines = c.lines.length > 0;
  // Painel /jornada: abrir o checkout não é ir pagar; conta quando a pessoa mexe nos campos.
  const preencheu = useRef(false);
  const comecouAPreencher = () => {
    if (preencheu.current || !hasLines) return;
    preencheu.current = true;
    registrarPasso("preencheu_checkout", { value: c.netSubtotal });
  };
  const formulariosNaTela = hydrated && hasLines;
  // O formulário do cartão sai da página nas telas de espera, de Pix e de boleto. Quando volta é outro, e o script precisa ligar de novo.
  const cartaoNaTela = formulariosNaTela && !cardWait && !pix && !boleto;
  // Compra não concluída: guarda nome e WhatsApp digitados (a tela avisa embaixo do campo). Aparelho da equipe não conta.
  const contatoEnviado = useRef("");
  useEffect(() => {
    if (!appmaxNoSite.ligada && !esperaGuardada()) return; // a YouShop coleta os dados lá
    if (!formulariosNaTela || f.nome.trim().length < 3 || !foneLimpo(f.whatsapp)) return;
    const espera = setTimeout(() => {
      try {
        if (localStorage.getItem(EQUIPE_KEY)) return;
      } catch { /* sem armazenamento */ }
      const corpo = JSON.stringify({
        nome: f.nome.trim().slice(0, 120),
        whatsapp: f.whatsapp,
        produto: c.lines.map((l) => getProduct(l.slug)?.name ?? l.slug).join(", ").slice(0, 200),
        valor: Math.round(checkoutTotals(c.lines, "card").net * 100) / 100,
        // Só existe com o aceite do aviso: liga o contato ao caminho na loja.
        ...(codigoVisitante() ? { visitante: codigoVisitante() as string } : {}),
      });
      if (corpo === contatoEnviado.current) return;
      contatoEnviado.current = corpo;
      void fetch("/api/public/checkout-contato", { method: "POST", headers: { "content-type": "application/json" }, body: corpo, keepalive: true }).catch(() => undefined);
    }, 3000);
    return () => clearTimeout(espera);
  }, [formulariosNaTela, f.nome, f.whatsapp, c.lines]);
  useEffect(() => {
    if (hasLines)
      track("begin_checkout", {
        value: c.netSubtotal,
        items: c.lines.map((l) => toItem(l.product, l.variant, l.net / l.units, l.units)),
      });
  }, [hasLines]);

  const items = c.lines.map((l) => ({
    slug: l.slug,
    variant: l.variant,
    qty: l.qty,
    ...(l.offer ? { offer: l.offer } : {}),
  }));
  const itemsKey = JSON.stringify(items);
  const addressFilled = useCallback(
    (address: { street: string; district: string; city: string; uf: string }) => {
      setF((old) => ({
        ...old,
        rua: address.street || old.rua,
        bairro: address.district || old.bairro,
        cidade: address.city || old.cidade,
        uf: address.uf || old.uf,
      }));
      if (document.activeElement?.getAttribute("aria-label") === "CEP") {
        numeroRef.current?.focus();
      }
    },
    [],
  );
  const { loading: cepLoading, message: cepMsg } = useCepAddress(f.cep, addressFilled);

  // Shipping quote (Melhor Envio) whenever a full CEP or the cart changes.
  useEffect(() => {
    const d = f.cep.replace(/\D/g, "");
    setOptions([]);
    // CEP novo escolhe o frete de novo; cupom ou carrinho novo mantêm o que o cliente já tinha escolhido (se ainda existir).
    if (lastQuotedCep.current !== d) setServiceId(null);
    lastQuotedCep.current = d;
    setVerFretes(false);
    setQuoteErr(null);
    if (d.length !== 8 || !items.length) {
      setQuoting(false);
      return;
    }
    saveCep(f.cep);
    let cancelled = false;
    setQuoting(true);
    setQuoteErr(null);
    quoteShipping({ data: { cep: d, items, ...(applied ? { coupon: applied.code } : {}) } })
      .then((r) => {
        if (cancelled) return;
        if (r.ok) {
          // 3 opções: a mais barata (frete da loja), a mediana e uma rápida (a mais barata em até 3 dias; senão a mais barata que chega antes da mediana).
          const byPrice = [...r.options].sort((a, b) => a.price - b.price || a.days - b.days);
          const rest = byPrice.slice(2);
          const medium = rest.find((o) => o.days <= 3) ?? rest.find((o) => o.days < (byPrice[1]?.days ?? 0)) ?? rest[Math.floor((rest.length - 1) / 2)];
          const picked = [...byPrice.slice(0, 2), ...(medium ? [medium] : [])];
          setOptions(picked);
          setServiceId((current) => {
            if (picked.length === 1) return picked[0]?.id ?? null;
            if (picked.some((option) => option.id === current)) return current;
            return picked.find((option) => option.free)?.id ?? null;
          });
          if (!r.options.length)
            setQuoteErr("Nenhuma transportadora atende este CEP. Fale com a gente no WhatsApp.");
        } else {
          setOptions([]);
          setServiceId(null);
          setQuoteErr(r.message);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setServiceId(null);
        setQuoteErr("Não foi possível calcular o frete agora. Tente novamente.");
      })
      .finally(() => !cancelled && setQuoting(false));
    return () => {
      cancelled = true;
    };
  }, [f.cep, itemsKey, applied?.code, quoteTry]);

  const gross = checkoutTotals(c.lines, "card").gross;
  const pct = couponPercent(applied ?? undefined, gross);
  const vip = !!applied?.vip && couponCheck(applied, gross).ok;
  const t = checkoutTotals(c.lines, pay, pct, vip);
  const tPix = checkoutTotals(c.lines, "pix", pct, vip);
  const tCard = checkoutTotals(c.lines, "card", pct, vip);
  const couponProblem = applied ? couponCheck(applied, gross) : null;
  const chosen = options.find((o) => o.id === serviceId) ?? null;
  const shippingEvent = useRef("");
  useEffect(() => {
    if (!chosen || quoting) return;
    const key = JSON.stringify([
      f.cep.replace(/\D/g, ""),
      itemsKey,
      applied?.code,
      chosen.id,
      chosen.price,
    ]);
    if (shippingEvent.current === key) return;
    shippingEvent.current = key;
    track("add_shipping_info", {
      shipping_tier: `${chosen.company} ${chosen.name}`,
      value: c.netSubtotal,
      items: c.lines.map((l) => toItem(l.product, l.variant, l.net / l.units, l.units)),
    });
  }, [chosen, quoting, f.cep, itemsKey, applied?.code, c.lines, c.netSubtotal]);
  const shipping = chosen ? chosen.price : 0;
  const total = t.net + shipping;

  // A Entrega fica sempre aberta, para o CEP estar à mão; o Pagamento abre quando dados e entrega estão completos.
  const fone = f.whatsapp.replace(/\D/g, "");
  const dadosOk = f.nome.trim().length >= 3 && emailValido(f.email) && fone.length >= 10 && fone.length <= 13;
  const entregaOk = !!(chosen && f.rua.trim() && f.numero.trim() && f.bairro.trim() && f.cidade.trim() && f.uf.trim().length === 2);
  const [abriuPagamento, setAbriuPagamento] = useState(false);
  useEffect(() => {
    if (dadosOk && entregaOk) setAbriuPagamento(true);
  }, [dadosOk, entregaOk]);

  // Carrinho abandonado: guarda nome + WhatsApp assim que preenchidos (antes do pagamento) para o Lucas poder chamar a pessoa.
  const lastLead = useRef("");
  const leadPayload = () => ({
    nome: f.nome.trim(),
    whatsapp: f.whatsapp,
    ...(f.email.includes("@") ? { email: f.email.trim() } : {}),
    itens: textoDosItens(c.lines),
    total: Math.round(total * 100) / 100,
    ...(chosen ? { frete: `${chosen.company} ${chosen.name} R$ ${chosen.price.toFixed(2)}`.slice(0, 120) } : {}),
    ...(f.cidade ? { cidade: f.cidade.slice(0, 80) } : {}),
    ...(f.uf ? { uf: f.uf.slice(0, 2) } : {}),
  });
  useEffect(() => {
    if (!appmaxNoSite.ligada && !esperaGuardada()) return; // a YouShop coleta os dados lá
    if (pix || boleto || cardDone || cardWait || !hasLines) return;
    if (f.nome.trim().length < 2 || f.whatsapp.replace(/\D/g, "").length < 10) return;
    const body = { ...leadPayload(), status: "preencheu" as const };
    const key = JSON.stringify(body);
    if (key === lastLead.current) return;
    const timer = setTimeout(() => {
      lastLead.current = key;
      registerCartLead({ data: body }).catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, [f.nome, f.whatsapp, f.email, f.cidade, f.uf, chosen?.id, total, itemsKey, pix, boleto, cardDone, cardWait, hasLines]);

  // Duas consultas podem responder "pago" juntas: a compra é registrada uma vez só.
  const finalizado = useRef(0);
  const finish = (orderId: number, value: number, itens?: CartItem[]) => {
    if (finalizado.current === orderId) return;
    finalizado.current = orderId;
    const pagos = itens?.length ? itens : undefined;
    track("purchase", {
      transaction_id: String(orderId),
      value,
      shipping,
      items: (pagos ? linhasDoCarrinho(pagos) : c.lines).map((l) => toItem(l.product, l.variant, l.net / l.units, l.units)),
    });
    if (f.nome.trim().length >= 2) registerCartLead({ data: { ...leadPayload(), ...(pagos ? { itens: textoDosItens(pagos) } : {}), status: "comprou" } }).catch(() => {});
    c.clear(pagos);
    clearRef(); // o link da afiliada vale para uma compra só: depois de paga, as próximas são vendas normais
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Creating Pix or boleto is not a purchase: wait for Appmax to confirm payment.
  useEffect(() => {
    const pending = pix ?? boleto;
    if (!pending || paid) return;
    const timer = setInterval(async () => {
      const r = await getOrderStatus({ data: { orderId: pending.orderId } }).catch(() => null);
      if (r?.ok && r.paid) {
        setPaid(true);
        finishRef.current(pending.orderId, pending.total);
      }
    }, boleto ? 30000 : 5000);
    return () => clearInterval(timer);
  }, [pix, boleto, paid]);

  const encerrarEspera = () => {
    guardarEspera(null);
    setCardWait(null);
  };
  useEffect(() => {
    if (!cardWait) return;
    const { orderId, total: valor, itens } = cardWait;
    const timer = setInterval(async () => {
      const r = await getOrderStatus({ data: { orderId } }).catch(() => null);
      if (!r?.ok) return;
      if (r.paid) {
        encerrarEspera();
        setCardDone({ orderId, paid: true });
        finishRef.current(orderId, valor, itens);
      } else if (statusRecusado(r.status) || statusDesfeito(r.status)) {
        encerrarEspera();
        setError("O pagamento não foi aprovado. Confira com seu banco ou tente outro cartão ou o Pix.");
      }
    }, 5000);
    const demora = setTimeout(() => setCardWait((w) => (w ? { ...w, demorou: true } : w)), 60_000);
    return () => {
      clearInterval(timer);
      clearTimeout(demora);
    };
  }, [cardWait?.orderId]);

  // Outra aba mudou: o cartão de lá ganhou número (mostra a espera) ou a compra de lá foi paga (o carrinho daqui já não vale).
  useEffect(() => {
    if (pix || boleto || cardDone?.paid || cardWait || busy) return;
    const ouvir = (e: StorageEvent) => {
      // Vale o carrinho de agora: trocar um produto pelo combo esvazia a lista só por um instante.
      if (e.key === "vonix-cart" && localStorage.getItem("vonix-cart") === "[]") window.location.reload();
      else if (e.key === ESPERA_KEY && !retomarEspera()) setSemResposta(false);
    };
    window.addEventListener("storage", ouvir);
    return () => window.removeEventListener("storage", ouvir);
  }, [pix, boleto, cardDone?.paid, cardWait, busy]);

  const submitPayment = async (token?: string) => {
    if (!chosen) {
      setError("Escolha a forma de entrega.");
      return;
    }
    // Entre o clique e a validação do cartão, outra aba pode ter enviado o dela.
    if (token && retomarEspera()) return setBusy(false);
    setBusy(true);
    setError(null);
    // Antes de enviar o cartão: se a página fechar no meio, a próxima que abrir sabe que ele pode ter sido cobrado.
    if (token) guardarEspera({ orderId: 0, total, itens: items });
    try {
      const r = await createPayment({
        data: {
          customer: { nome: f.nome.trim(), email: f.email.trim(), cpf: f.cpf, whatsapp: f.whatsapp.replace(/\D/g, "") },
          address: {
            cep: f.cep,
            rua: f.rua,
            numero: f.numero,
            complemento: f.complemento,
            bairro: f.bairro,
            cidade: f.cidade,
            uf: f.uf,
          },
          items,
          serviceId: chosen.id,
          method: pay,
          ...(applied ? { coupon: applied.code } : {}),
          ...(ip.current ? { ip: ip.current } : {}),
          ...(getRef() ? { ref: getRef() as string } : {}),
          ...(codigoVisitante() ? { visitante: codigoVisitante() as string } : {}),
          ...(token ? { token, holderName: card.holder, installments: parcels } : {}),
        },
      });
      // Veio resposta: só o cartão em análise continua guardado (logo abaixo, com o número do pedido).
      if (token) guardarEspera(null);
      if (!r.ok) {
        if ("semCupom" in r) setApplied(null);
        setError(r.message);
        return;
      }
      if (r.method === "pix") {
        setPix({
          orderId: r.orderId,
          total: r.total,
          emv: r.pix.emv,
          qrcode: r.pix.qrcode,
          expiresAt: r.pix.expiresAt,
        });
        window.scrollTo({ top: 0 });
      } else if (r.method === "boleto") {
        setBoleto({ ...r.boleto, orderId: r.orderId, total: r.total });
        window.scrollTo({ top: 0 });
      } else {
        if (r.analise) {
          const espera = { orderId: r.orderId, total: r.total, itens: items };
          guardarEspera(espera);
          setCardWait({ ...espera, demorou: false });
          window.scrollTo({ top: 0 });
          return;
        }
        setCardDone({ orderId: r.orderId, paid: r.paid });
        if (r.paid) finish(r.orderId, r.total, items);
        else
          setError(
            "O pagamento não foi aprovado. Confira com seu banco ou tente outro cartão ou o Pix.",
          );
      }
    } catch {
      if (token) setSemResposta(true);
      else setError(
        "Não conseguimos enviar seu pedido. Confira nome, e-mail, WhatsApp, CPF e endereço e tente de novo. Se continuar, fale com a gente no WhatsApp.",
      );
    } finally {
      setBusy(false);
    }
  };
  const submitPaymentRef = useRef(submitPayment);
  submitPaymentRef.current = submitPayment;

  // Card: Appmax JS tokenizes the card fields; the number never reaches our server.
  useEffect(() => {
    // O script da Appmax só procura os formulários uma vez: espera a tela do pagamento existir.
    if (!cfg?.externalId || !cartaoNaTela) return;
    const s = document.createElement("script");
    s.src = cfg.sandbox
      ? "https://scripts.sandboxappmax.com.br/appmax.min.js"
      : "https://scripts.appmax.com.br/appmax.min.js";
    s.async = true;
    s.onload = () =>
      window.AppmaxScripts?.init({
        externalId: cfg.externalId,
        onIp: ({ ip: v }) => {
          ip.current = v;
        },
        onTokenize: ({ token }) => void submitPaymentRef.current(token),
        onError: () => {
          setBusy(false);
          setError("Não foi possível validar o cartão. Confira os dados e tente de novo.");
        },
      });
    document.body.appendChild(s);
    return () => {
      s.remove();
    };
  }, [cfg?.externalId, cfg?.sandbox, cartaoNaTela]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Outra aba pode ter enviado um cartão depois que esta abriu.
    if (!busy && retomarEspera()) return;
    // Avisa qual campo está errado e leva o cursor até ele (a tela rola sozinha até o campo).
    const fail = (msg: string, field: string) => {
      setError(msg);
      document.querySelector<HTMLInputElement>(`input[aria-label="${field}"]`)?.focus();
    };
    const form = e.currentTarget as HTMLFormElement;
    const valid = (part: string) =>
      Array.from(form.querySelectorAll<HTMLInputElement>(`fieldset[data-checkout-step="${part}"] input`)).every((input) => input.reportValidity());
    if (!valid("dados")) return;
    const phone = f.whatsapp.replace(/\D/g, "");
    if (f.nome.trim().length < 3) return fail("Digite seu nome completo.", "Nome completo");
    if (!emailValido(f.email)) return fail("Confira seu e-mail, por exemplo nome@gmail.com.", "E-mail");
    if (phone.length < 10 || phone.length > 13)
      return fail("Digite seu WhatsApp com DDD, por exemplo (31) 99999-9999.", "WhatsApp com DDD");
    if (f.cep.replace(/\D/g, "").length !== 8) return fail("Digite um CEP com 8 números.", "CEP");
    if (!valid("entrega")) return;
    if (!f.rua.trim() || !f.numero.trim() || !f.bairro.trim() || !f.cidade.trim() || f.uf.trim().length !== 2) {
      setError("Confira os dados do endereço antes de finalizar.");
      return;
    }
    if (!isValidCpf(f.cpf)) return fail("CPF inválido. Confira os números.", "CPF");
    if (busy || quoting || !chosen || !cfg?.pixEnabled) return;
    comecouAPreencher();
    track("add_payment_info", { payment_type: pay, value: total });
    if (pay === "boleto" && !cfg.boletoEnabled) return setError("Boleto indisponível no momento. Escolha cartão ou Pix.");
    if (pay !== "card") void submitPayment();
    else if (!cfg?.externalId) setError("Pagamento por cartão indisponível no momento. Use o Pix.");
    else {
      const cardForm = document.getElementById("card-form");
      if (!(cardForm instanceof HTMLFormElement) || !cardForm.reportValidity()) return;
      setBusy(true);
      setError(null);
      cardForm.requestSubmit();
    }
  };

  if (boleto)
    return <Shell><div className="container-site max-w-xl py-10"><BoletoPanel boleto={boleto} paid={paid} /></div></Shell>;

  if (pix)
    return (
      <Shell>
        <div className="container-site max-w-xl py-10">
          <PixPanel
            key={pix.expiresAt}
            pix={pix}
            paid={paid}
            copied={copied}
            onRestart={() => {
              setPix(null);
              setCopied(false);
              setError(null);
            }}
            onCopy={async (el) => {
              const ok = await copyText(pix.emv, el);
              if (ok) setCopied(true);
              return ok;
            }}
          />
        </div>
      </Shell>
    );

  if (cardWait)
    return (
      <Shell>
        <div className="container-site max-w-xl py-16 text-center" role="status" data-testid="cartao-em-analise">
          <h1 className="font-display text-h1">Estamos confirmando seu pagamento</h1>
          <p className="mt-2 text-body text-muted-foreground">
            Pedido nº {cardWait.orderId}. Não pague de novo: esta tela avisa sozinha quando o banco responder.
          </p>
          {cardWait.demorou && (
            <div className="mt-6 space-y-3 text-body">
              <p>
                Está demorando mais que o normal. Você pode{" "}
                <a href={WHATSAPP} target="_blank" rel="noreferrer" className="underline">falar com a gente no WhatsApp</a>{" "}
                e passar o número do pedido.
              </p>
              {cardWait.sair ? (
                <div className="space-y-3 rounded-xl border border-border p-4">
                  <p>
                    <b>O cartão do pedido nº {cardWait.orderId} ainda pode ser aprovado.</b> Se você pagar de outro jeito agora, podem ser duas cobranças.
                  </p>
                  <button type="button" onClick={encerrarEspera} className="underline">
                    Entendi, quero pagar de outro jeito
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setCardWait((w) => (w ? { ...w, sair: true } : w))} className="underline">
                  Voltar e escolher outra forma de pagamento
                </button>
              )}
            </div>
          )}
        </div>
      </Shell>
    );

  if (cardDone?.paid)
    return (
      <Shell>
        <div className="container-site max-w-xl py-16 text-center" role="status">
          <h1 className="font-display text-h1">Pagamento aprovado!</h1>
          <p className="mt-2 text-body text-muted-foreground">
            Pedido nº {cardDone.orderId}. Anote este número: com ele a gente encontra o seu pedido se você precisar de ajuda.
          </p>
          <Link
            to="/loja"
            className="mt-6 inline-block rounded-full bg-action px-6 py-3 text-action-foreground"
          >
            Continuar comprando
          </Link>
        </div>
      </Shell>
    );

  if (!hydrated)
    return (
      <Shell>
        <div className="container-site min-h-[50vh] py-20" aria-busy="true" />
      </Shell>
    );

  if (!c.lines.length)
    return (
      <Shell>
        <div className="container-site py-20 text-center">
          <p>Seu carrinho está vazio.</p>
          <Link to="/loja" className="mt-4 inline-block underline">
            Ver produtos
          </Link>
        </div>
      </Shell>
    );

  // Sem a Appmax, o formulário só volta para quem já tem um pagamento dela esperando resposta.
  if (!appmaxNoSite.ligada && !esperaGuardada() && !semResposta)
    return <PagamentoYouShop lines={c.lines} link={youshopCheckout ? marcarLink(comOrigemGuardada(youshopCheckout)) : undefined} />;

  const cardTotal = tCard.net + shipping;
  const cardMax = installments(cardTotal);
  // Frete grátis já garantido pela mesma regra do servidor: valor mínimo dos produtos ou cupom.
  const freeShip = isFreeShippingCep(f.cep) || temFreteGratis(checkoutTotals(c.lines, "card").net) || couponFreeShipping(applied ?? undefined, gross);
  // Faixa verde: some se a cliente escolher uma entrega paga ou se a cotação falhar.
  const ganhouFrete = chosen ? chosen.free : freeShip && !quoteErr;
  const shipNote = chosen ? (chosen.free ? "frete grátis" : "com frete") : freeShip ? "frete grátis" : "sem frete";
  // Só aparece com CEP completo e sem frete grátis: quanto falta em produtos (mesma regra do servidor).
  const faltaFrete = f.cep.replace(/\D/g, "").length === 8 && !freeShip ? FREE_SHIPPING_MIN - checkoutTotals(c.lines, "card").net : 0;
  const selectedInstallments = installmentText(total, parcels);
  const payDisabled = busy || semResposta || quoting || !chosen || !cfg || !cfg.pixEnabled || (pay === "boleto" && !cfg.boletoEnabled);
  const paymentButton = (
    <>
      {semResposta && (
        <div role="alert" data-testid="cartao-sem-resposta" className="space-y-2 rounded-lg border border-destructive bg-white p-2.5 text-small">
          <p>
            <b>A conexão caiu durante o pagamento.</b> Antes de tentar de novo, veja no aplicativo do banco se o cartão já foi cobrado. Se foi, não pague outra vez:{" "}
            <a href={WHATSAPP} target="_blank" rel="noreferrer" className="underline">fale com a gente no WhatsApp</a>.
          </p>
          <p>Pagamento em análise pode ainda não aparecer no banco. Na dúvida, fale com a gente antes de pagar de novo.</p>
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => {
              // A resposta pode ter chegado depois do aviso: com o número do pedido, a tela confere sozinha.
              if (esperaGuardada()?.orderId) return void retomarEspera();
              guardarEspera(null);
              setSemResposta(false);
            }}
          >
            Já conferi: não foi cobrado
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive bg-white p-2.5 text-small text-destructive">
          {error}
        </p>
      )}
      {cfg && !cfg.pixEnabled && (
        <p role="status" className="text-center text-small text-muted-foreground">Pagamento indisponível agora. <a href={WHATSAPP} target="_blank" rel="noreferrer" className="underline">Fale com a loja</a>.</p>
      )}
      {!chosen && !quoting && !quoteErr && (
        <p className="text-center text-small text-muted-foreground">
          {options.length > 0 ? "Escolha o frete para liberar o pagamento" : "Preencha dados e CEP para liberar o pagamento"}
        </p>
      )}
      <button
        type="submit"
        form="checkout-form"
        disabled={payDisabled}
        data-testid="checkout-pay-float"
        className="flex min-h-[52px] w-full shrink-0 flex-col items-center justify-center rounded-xl bg-[var(--ck)] px-6 py-2.5 text-center text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck)] disabled:cursor-not-allowed disabled:opacity-100"
      >
        <span className="text-name font-bold">{busy ? "Processando…" : "Finalizar compra"}</span>
        <span className="sr-only">
          {pay === "pix" ? `Gerar Pix · ${brl(total)}` : pay === "boleto" ? `Gerar boleto · ${brl(total)}` : `Pagar ${installmentText(total, parcels, parcels > 1)} no cartão`}
        </span>
      </button>
    </>
  );



  const rotuloTotal = chosen || freeShip
    ? `Total ${pay === "pix" ? "no Pix" : pay === "boleto" ? "no boleto" : "no cartão"}`
    : `Produtos ${pay === "pix" ? "no Pix" : pay === "boleto" ? "no boleto" : "no cartão"}`;
  const totalBox = (
    <div className="border-t border-[#e6e3dc] pt-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 text-name font-bold text-neutral-900">{rotuloTotal}</span>
        <span className="money text-name font-bold text-neutral-900">{brl(total)}</span>
      </div>
      <p className="text-right text-small text-neutral-600">
        {pay === "card" ? `ou ${brl(tPix.net + shipping)} no Pix` : `ou ${cardMax.count} x ${brl(cardMax.value)} (sem juros)`}
      </p>
    </div>
  );

  // Sem campo para digitar cupom (pedido do dono): só aparece o desconto que entrou sozinho (roleta, cadastro ou link de afiliada).
  const couponBox = applied && (
    <div className="space-y-1">
      {couponMsg && <p role="status" className="text-small text-muted-foreground">{couponMsg}</p>}
      <button type="button" aria-label="Remover cupom" onClick={() => { setCouponMsg(null); setApplied(null); }} className="text-small underline">Remover cupom</button>
    </div>
  );

  const summaryCard = (
    <section aria-label="Resumo do pedido" data-testid="order-summary-body" className={panel}>
      {/* No celular o pedido começa fechado numa linha, para o primeiro campo aparecer logo. */}
      <button type="button" aria-expanded={resumoAberto} onClick={() => setResumoAberto((v) => !v)} className="flex min-h-9 w-full items-center justify-between gap-3 text-left lg:hidden">
        <span className="flex min-w-0 items-center gap-1.5 text-body font-semibold text-neutral-900">
          Seu pedido ({c.lines.reduce((n, l) => n + l.qty, 0)})
          <ChevronDown className={`size-4 shrink-0 transition-transform ${resumoAberto ? "rotate-180" : ""}`} aria-hidden="true" />
        </span>
        <span className="money whitespace-nowrap text-name font-bold text-neutral-900">{brl(total)}<span className="ml-1 text-small font-normal text-neutral-600">{pay === "pix" ? "no Pix" : pay === "boleto" ? "no boleto" : "no cartão"}</span></span>
      </button>
      <h2 className="font-sans text-name font-semibold text-neutral-900 max-lg:hidden">Seu pedido</h2>
      <div className={`space-y-2.5 ${resumoAberto ? "" : "max-lg:hidden"}`} data-testid="resumo-detalhes">
      {couponBox}
      <div data-testid="checkout-review">
        <ul className="space-y-2">
          {c.lines.map((l) => (
            <li key={l.slug + l.variant + (l.offer ?? "")} className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-2.5">
              <img src={l.product.images[0]} alt={l.product.name} width={48} height={48} className="h-12 w-12 object-contain" />
              <div className="min-w-0">
                <b className="block break-words text-body font-bold leading-snug text-neutral-800">{l.product.name} <span className="font-medium text-muted-foreground">• {l.variant}</span></b>
                <div className="mt-1 flex items-center justify-between gap-2 text-small text-neutral-600">
                  <span role="group" aria-label={`Quantidade de ${l.product.name}`} className="flex items-center gap-2">
                    Qtd: <span aria-live="polite">{l.qty}</span>
                    {l.qty > 1 && (
                      <button type="button" aria-label="Diminuir quantidade" onClick={() => c.setQty(l.slug, l.variant, l.qty - 1, l.offer)} className="grid size-6 place-items-center rounded-full border border-neutral-300">−</button>
                    )}
                  </span>
                  <span className="money whitespace-nowrap font-semibold">{brl(l.net)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-1 text-right">
          <Link to="/carrinho" className="text-small text-[var(--ck)] underline">Editar pedido</Link>
        </div>
      </div>
      <div className="space-y-2" data-testid="summary">
        <div className="space-y-1 text-body text-neutral-700">
                <div className="flex justify-between">
                  <span>Produtos</span>
                  <span>{brl(t.gross)}</span>
                </div>
                {t.offerDiscount > 0 && (
                  <div className="flex justify-between text-[#2c6e55]">
                    <span>Desconto do combo e das ofertas</span>
                    <span>− {brl(t.offerDiscount)}</span>
                  </div>
                )}
                {t.couponDiscount > 0 && applied && (
                  <div className="flex justify-between text-[#2c6e55]">
                    <span>Cupom {applied.code}</span>
                    <span>− {brl(t.couponDiscount)}</span>
                  </div>
                )}
                {t.pixDiscount > 0 && (
                  <div className="flex justify-between text-[#2c6e55]">
                    <span>Desconto no Pix</span>
                    <span>− {brl(t.pixDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-3" data-testid="checkout-total-topo">
                  <span>Frete</span>
                  <span className={`text-right ${(chosen ? chosen.free : freeShip) ? "font-semibold text-[#2c6e55]" : ""}`}>{chosen ? (chosen.free ? "Grátis" : brl(chosen.price)) : freeShip ? "Grátis" : "frete pelo CEP"}</span>
                </div>
                {!(chosen ? chosen.free : freeShip) && (
                  <p className="text-small text-muted-foreground">
                    {chosen ? "Total com o frete escolhido." : "Total final após calcular o frete."}
                  </p>
                )}
                {pay === "card" && (
                  <div className="min-w-0 break-words text-small text-muted-foreground" aria-live="polite">
                    Parcelamento escolhido: {selectedInstallments}
                  </div>
                )}
        </div>
        {totalBox}
      </div>
      </div>
      {/* Fora da parte que fecha no celular: quem veio direto do "Comprar" precisa ver o que ficou de fora. */}
      <CarrinhoGuardado className="mt-2.5" />
    </section>
  );

  const travado = (texto: string) => (
    <p className="flex items-start gap-2 text-body text-neutral-600">
      <span>{texto}</span>
    </p>
  );
  const caixa = (aberto: boolean) => (aberto ? panel : `${panel} !bg-[#fbf9f7]`);

  const body = (
    <div style={{ "--ck": "#2c6e55" } as React.CSSProperties} className="bg-[#f5f4f1]" onInput={comecouAPreencher}>
    {!lateral && (
      <header className="border-b border-[#e6e3dc] bg-white">
        <div className="mx-auto flex max-w-[1068px] items-center justify-between gap-3 px-4 py-2">
          <Link to="/loja" aria-label="Voltar para os produtos" className="flex min-h-11 flex-1 items-center gap-1 text-small font-semibold">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Produtos
          </Link>
          <img src={LOGO} alt="Vonix Hair" className="h-8 w-auto" />
          <span className="flex-1 text-right text-small font-semibold text-[#2c6e55]">Compra segura</span>
        </div>
      </header>
    )}
    <div className={lateral ? "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 p-3" : "mx-auto grid w-full min-w-0 max-w-xl grid-cols-[minmax(0,1fr)] gap-2.5 px-3 py-2.5 lg:max-w-[1068px] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start"}>
      <h1 className="sr-only">Finalizar compra</h1>
      {/* No celular o pedido vem primeiro; no computador ele fica na coluna da direita, abaixo do banner. */}
      <CheckoutBanner className={lateral ? "" : "mx-auto max-w-[300px] lg:col-span-2 lg:max-w-[640px]"} />
      <div className={lateral ? "min-w-0" : "min-w-0 lg:order-last"}>{summaryCard}</div>
      <div className="flex min-w-0 flex-col gap-2.5">
      <form id="checkout-form" noValidate className="flex min-w-0 flex-col gap-2.5" onSubmit={onSubmit}>
        <fieldset data-checkout-step="dados" className={panel}>
          <StepTitle n={1}>Seus dados</StepTitle>
          <input required name="name" aria-label="Nome completo" maxLength={120} placeholder="Nome completo*" value={f.nome} onChange={set("nome")} autoComplete="name" className={inp} />
          <input required type="email" name="email" inputMode="email" aria-label="E-mail" maxLength={160} placeholder="E-mail*" value={f.email} onChange={set("email")} autoComplete="email" className={inp} />
          <input required type="tel" name="tel" inputMode="tel" aria-label="WhatsApp com DDD" placeholder="WhatsApp com DDD*" value={f.whatsapp} onChange={set("whatsapp")} autoComplete="tel" className={inp} />
          <p className="text-small text-muted-foreground">Se a compra não for concluída, podemos te chamar neste WhatsApp.</p>
          <p className="flex items-start gap-2 text-small text-muted-foreground" data-testid="dados-confianca">
            <span>Usamos seus dados para emitir o pedido e enviar atualizações da entrega.</span>
          </p>
        </fieldset>

        <fieldset data-checkout-step="entrega" className={caixa(true)}>
          <StepTitle n={2} aberto>Entrega</StepTitle>
          {faltaFrete > 0 && (
            <p role="status" data-testid="faixa-falta-frete" className="rounded-lg border border-[#c9a45c] bg-[#fffaf0] px-3.5 py-2.5 text-center text-body text-neutral-800">
              Faltam <b className="money">{brl(faltaFrete)}</b> em produtos para o frete grátis.
            </p>
          )}
          {ganhouFrete && (
            <p role="status" data-testid="faixa-frete-gratis" className="rounded-lg bg-[#2c6e55] px-3.5 py-3 text-center text-body font-bold text-white">
              Você ganhou frete grátis!
            </p>
          )}
          <div className="space-y-3">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)] gap-2">
                <input
                  required
                  inputMode="numeric"
                  aria-label="CEP"
                  name="postal-code"
                  placeholder="CEP*"
                  value={f.cep}
                  maxLength={9}
                  onChange={(e) => {
                    const m = maskCep(e.target.value);
                    // CEP novo = endereço novo: apaga o do CEP anterior para nunca ficar rua/cidade de outro lugar escondida.
                    if (f.cep === m) return;
                    setOptions([]);
                    setServiceId(null);
                    setEditAddr(false);
                    setShowCompl(false);
                    setF((old) => ({ ...old, cep: m, rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" }));
                  }}
                  autoComplete="postal-code"
                  className={inp}
                />
              <input
                ref={numeroRef}
                required
                inputMode="numeric"
                aria-label="Número"
                maxLength={20}
                placeholder="Número*"
                value={f.numero}
                onChange={set("numero")}
                autoComplete="off"
                className={inp}
              />
              </div>
{cepLoading && (
                <p role="status" className="text-body text-muted-foreground">
                  Buscando endereço…
                </p>
              )}
              {cepMsg && !cepLoading && (
                <p role="status" className="text-body text-muted-foreground">
                  {cepMsg}
                </p>
              )}
              {compactAddr && (
                <div data-testid="checkout-address-summary" className="space-y-2">
                  <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3.5 text-body">
                    <span className="min-w-0">
                      <b className="block">{f.rua}{f.numero ? `, ${f.numero}` : ""}</b>
                      <span className="block text-muted-foreground">
                        {f.bairro} · {f.cidade}/{f.uf}
                      </span>
                      {f.complemento && <span className="block text-muted-foreground">{f.complemento}</span>}
                    </span>
                    <button type="button" onClick={() => setEditAddr(true)} className="shrink-0 text-small underline">
                      Corrigir
                    </button>
                  </div>
                  {!showCompl && !f.complemento ? (
                    <button type="button" onClick={() => setShowCompl(true)} className="text-small underline">
                      + Adicionar complemento (apto, bloco)
                    </button>
                  ) : (
                    <input
                      aria-label="Complemento"
                      maxLength={80}
                      placeholder="Complemento (opcional)"
                      value={f.complemento}
                      onChange={set("complemento")}
                      autoComplete="address-line2"
                      className={inp}
                    />
                  )}
                </div>
              )}
              {!compactAddr && f.cep.replace(/\D/g, "").length === 8 && (<>
              <input
                required
                aria-label="Rua"
                maxLength={160}
                  name="address-line1"
                placeholder="Endereço*"
                value={f.rua}
                onChange={set("rua")}
                autoComplete="address-line1"
                className={`${inp} ${f.rua ? tint : ""}`}
              />
<div className="grid grid-cols-2 gap-2">
<input
                required
                aria-label="Bairro"
                maxLength={100}
                  name="address-level3"
                placeholder="Bairro*"
                value={f.bairro}
                onChange={set("bairro")}
                autoComplete="address-level3"
                className={`${inp} ${f.bairro ? tint : ""}`}
              />
<input
                  aria-label="Complemento"
                  maxLength={80}
                  placeholder="Complemento (opcional)"
                  value={f.complemento}
                  onChange={set("complemento")}
                  autoComplete="address-line2"
                  className={inp}
                />
</div>
<div className="grid grid-cols-[1fr_72px] gap-2">
<input
                  required
                  aria-label="Cidade"
                  maxLength={100}
                  name="address-level2"
                  placeholder="Cidade*"
                  value={f.cidade}
                  onChange={set("cidade")}
                  autoComplete="address-level2"
                  className={`${inp} ${f.cidade ? tint : ""}`}
                />
<input
                  required
                  aria-label="UF"
                  name="address-level1"
                  placeholder="UF*"
                  value={f.uf}
                  onChange={set("uf")}
                  maxLength={2}
                  autoComplete="address-level1"
                  className={`${inp} ${f.uf ? tint : ""}`}
                />
</div>
              </>)}

              <div className="space-y-2 pt-2" aria-live="polite">
                {quoting && <p className="text-body text-muted-foreground">Calculando frete…</p>}
                {quoteErr && !quoting && (
                  <div className="space-y-1">
                    <p role="alert" className="text-body text-destructive">
                      {quoteErr}
                    </p>
                    {/* Falha passageira: o cliente tenta de novo sem precisar digitar o CEP outra vez. */}
                    {/calcular o frete agora/.test(quoteErr) && (
                      <button type="button" onClick={() => setQuoteTry((n) => n + 1)} className="text-small underline">
                        Tentar de novo
                      </button>
                    )}
                  </div>
                )}
                {!quoting &&
                  (verFretes ? options : [chosen ?? options[0]].filter((o) => o !== undefined)).map((o) => (
                    <label
                      key={o.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-body ${serviceId === o.id ? "border-[#2c6e55] bg-[#f0f7f3] font-medium" : "border-[#d8d4ca] bg-white"}`}
                    >
                      <span className="flex gap-2">
                        <input
                          type="radio"
                          name="frete"
                          checked={serviceId === o.id}
                          onChange={() => setServiceId(o.id)}
                          onClick={() => {
                            setVerFretes(false);
                            comecouAPreencher();
                            registrarPasso("escolheu_frete", { value: c.netSubtotal });
                          }}
                        />
                        {o.free ? (
                          <span>{shippingText(o).title}</span>
                        ) : (
                          <span>
                            {shippingText(o).title}{" "}
                            <span className="text-muted-foreground">· {shippingText(o).eta}</span>
                          </span>
                        )}
                      </span>
                      <b>{o.free ? "Grátis" : brl(o.price)}</b>
                    </label>
                  ))}
                {!quoting && !verFretes && options.length > 1 && (
                  <button
                    type="button"
                    aria-expanded={false}
                    onClick={() => setVerFretes(true)}
                    className="flex items-center gap-1 text-small underline"
                  >
                    {!chosen || chosen.id === options[0]?.id ? "Quer receber mais rápido? Ver opções" : "Outras opções de entrega"}
                    <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>
          </div>
        </fieldset>
      </form>

      {/* Com cupom, a conta da troca (que não conhece o cupom) mostraria uma diferença errada. */}
      {!applied && <OrderBump />}

      <div className="min-w-0 space-y-2.5">
        <fieldset className={caixa(abriuPagamento)}>
          <StepTitle n={3} aberto={abriuPagamento}>Pagamento</StepTitle>
          {!abriuPagamento && travado("Com os dados e a entrega preenchidos, você escolhe como pagar e informa o CPF.")}
          <div hidden={!abriuPagamento}>
              <div className="grid grid-cols-1 gap-2">
                <label data-testid="pay-option-pix" className={payTile(pay === "pix")}>
                  <span className="flex min-w-0 items-center justify-between gap-2 text-body font-semibold">
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="radio" form="checkout-form"
                        name="pay"
                        aria-label="Pix"
                        className="h-5 w-5 shrink-0 accent-[var(--ck)]"
                        checked={pay === "pix"}
                        onChange={() => setPay("pix")}
                      />
                      <span className="truncate">Pix</span>
                    </span>
                    <PixMark />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="money block text-name font-semibold lg:text-body">{brl(chosen ? tPix.net + shipping : tPix.net)}</span>
                    {tPix.pixDiscount > 0 && <span className={`block text-small font-semibold text-[var(--ck)]`}>5% OFF no Pix</span>}
                    {applied && tPix.pixDiscount === 0 && <span className={`block text-small text-muted-foreground`}>Com cupom, o Pix não tem 5% OFF</span>}
                    {(!chosen || chosen.free) && <span className={`block text-small text-muted-foreground`}>{chosen?.free || freeShip ? "Frete grátis" : "sem frete"}</span>}
                  </span>
                </label>
                <label data-testid="pay-option-card" className={payTile(pay === "card")}>
                  <span className="flex min-w-0 items-center justify-between gap-2 text-body font-semibold">
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="radio" form="checkout-form"
                        name="pay"
                        aria-label="Cartão de crédito"
                        className="h-5 w-5 shrink-0 accent-[var(--ck)]"
                        checked={pay === "card"}
                        onChange={() => setPay("card")}
                      />
                      <span className="truncate">Cartão</span>
                    </span>
                    <CreditCard className={`h-6 w-6 shrink-0 `} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <span
                    className="grid min-w-0 grid-cols-1 items-start gap-y-1 leading-tight"
                    aria-live="polite"
                  >
                    <span className="min-w-0">
                      <span className="block text-name font-bold leading-snug tabular-nums lg:text-body">
                        {cardMax.count}x de {brl(cardMax.value)}
                      </span>
                      <span className="block text-small">sem juros</span>
                    </span>
                    <span className="min-w-0 text-small tabular-nums">
                      Valor total {brl(cardTotal)} · {shipNote}
                    </span>
                  </span>
                </label>
                {cfg?.boletoEnabled && (
                  <label data-testid="pay-option-boleto" className={payTile(pay === "boleto")}>
                    <span className="flex min-w-0 items-center justify-between gap-2 text-body font-semibold">
                      <span className="flex min-w-0 items-center gap-2">
                        <input type="radio" form="checkout-form" name="pay" aria-label="Boleto bancário" className="h-5 w-5 shrink-0 accent-[var(--ck)]" checked={pay === "boleto"} onChange={() => setPay("boleto")} />
                        Boleto bancário
                      </span>
                      <Barcode className="h-6 w-6 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <span className="block text-name font-semibold">{brl(cardTotal)}</span>
                    <span className="text-small">À vista · confirmação após a compensação</span>
                  </label>
                )}
              </div>
          </div>
          <div hidden={!abriuPagamento} className="space-y-3">
            <div hidden={pay !== "card"} aria-hidden="true" className="mx-auto aspect-[1.6] w-full max-w-[270px] rounded-2xl bg-[var(--ck)] bg-gradient-to-br from-white/20 to-black/30 p-5 text-white shadow-lg">
              <div className="flex h-full flex-col justify-end gap-3">
                <span className="h-7 w-10 rounded-md bg-[#d9b45b]" />
                <span className="whitespace-nowrap text-body tracking-[0.12em] tabular-nums">**** **** **** {card.number.replace(/\D/g, "").length >= 13 ? card.number.replace(/\D/g, "").slice(-4) : "****"}</span>
                <span className="flex justify-between gap-3 text-small uppercase">
                  <span className="truncate">{card.holder || "Nome no cartão"}</span>
                  <span className="tabular-nums">{card.month || "**"}/{card.year || "****"}</span>
                </span>
              </div>
            </div>
            {/* Dados do cartão: caixa própria logo abaixo da escolha de pagamento (só aparece com o cartão marcado). */}
            <form
              id="card-form"
              data-appmax-checkout
              hidden={pay !== "card"}
              data-testid="card-form"
              className="min-w-0 space-y-3"
              onSubmit={(e) => e.preventDefault()}
            >
              <div className="relative">
                <input
                  form="card-form"
                  required
                  name="card-number"
                  aria-label="Número do cartão"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="Número do cartão*"
                  value={card.number}
                  onChange={(e) =>
                    setCard((o) => ({
                      ...o,
                      number: e.target.value.replace(/[^\d ]/g, "").slice(0, 23),
                    }))
                  }
                  className={`${inp} pr-12`}
                />
                <CreditCard className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <input
                form="card-form"
                required
                name="card-holder-name"
                aria-label="Nome no cartão"
                autoComplete="cc-name"
                placeholder="Nome do titular do cartão*"
                value={card.holder}
                onChange={(e) => setCard((o) => ({ ...o, holder: e.target.value }))}
                className={`${inp}`}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  form="card-form"
                  required
                  name="exp-month"
                  aria-label="Mês de validade"
                  inputMode="numeric"
                  autoComplete="cc-exp-month"
                  placeholder="Mês (MM)*"
                  maxLength={2}
                  value={card.month}
                  onChange={(e) =>
                    setCard((o) => ({ ...o, month: e.target.value.replace(/\D/g, "") }))
                  }
                  className={`${inp}`}
                />
                <input
                  form="card-form"
                  required
                  name="exp-year"
                  aria-label="Ano de validade"
                  inputMode="numeric"
                  autoComplete="cc-exp-year"
                  placeholder="Ano (AAAA)*"
                  maxLength={4}
                  value={card.year}
                  onChange={(e) =>
                    setCard((o) => ({ ...o, year: e.target.value.replace(/\D/g, "") }))
                  }
                  className={`${inp}`}
                />
                <div className="relative col-span-2">
                  <input
                    form="card-form"
                    required
                    name="cvv"
                    aria-label="CVV"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="Código de segurança (CVV)*"
                    maxLength={4}
                    value={card.cvv}
                    onChange={(e) =>
                      setCard((o) => ({ ...o, cvv: e.target.value.replace(/\D/g, "") }))
                    }
                    className={`${inp} pr-9`}
                  />
                  <CreditCard className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" strokeWidth={1.5} aria-hidden="true" />
                </div>
              </div>
              <select
                aria-label="Parcelas"
                value={parcels}
                onChange={(e) => setParcels(Number(e.target.value))}
                className={`${inp}`}
              >
                {Array.from({ length: MAX_INSTALLMENTS }, (_, k) => k + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}x de {brl(installments(total, n).value)} sem juros
                  </option>
                ))}
              </select>
            </form>
            <div className="space-y-1.5">
              <input required form="checkout-form" name="cpf" inputMode="numeric" aria-label="CPF" placeholder="CPF*" value={f.cpf} maxLength={14} onChange={(e) => setF((old) => ({ ...old, cpf: maskCpf(e.target.value) }))} className={inp} />
              <p className="text-small text-muted-foreground">Por último, o CPF para emitir o pedido. Ele não fica salvo neste aparelho.</p>
            </div>
            <form data-appmax-customer hidden />
          </div>
        </fieldset>

      </div>

        {/* No celular a barra de finalizar flutua na base da tela (pedido do dono, 04/12/2026). */}
        <div data-testid="checkout-pay-bar" className={lateral ? "space-y-2" : "fixed inset-x-0 bottom-[var(--aviso,0px)] z-40 space-y-1.5 border-t border-[#e6e3dc] bg-white px-3 py-2 shadow-[0_-6px_18px_-12px_rgba(0,0,0,0.35)] lg:static lg:space-y-2 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"}>{paymentButton}</div>
        <ul className="space-y-2 px-3 text-small text-neutral-500">
          <li className="flex items-center gap-4"><Lock className="size-6 shrink-0 text-[var(--ck)] opacity-60" strokeWidth={1.8} aria-hidden="true" />Conexão criptografada entre o seu aparelho e o site.</li>
          <li className="flex items-center gap-4"><ShieldCheck className="size-6 shrink-0 text-[var(--ck)] opacity-60" strokeWidth={1.8} aria-hidden="true" />Pagamento processado pela Appmax. Você tem 7 dias para desistir da compra, conforme a lei.</li>
        </ul>
      </div>
    </div>

    <footer className={`${lateral ? "pb-5" : "pb-32 lg:pb-5"} space-y-2.5 bg-[#f3f3f3] px-4 pt-5 text-center text-small text-neutral-600`}>
      <p>Formas de pagamento</p>
      <div className="flex justify-center"><PaymentLogos /></div>
      <p><a href={WHATSAPP} target="_blank" rel="noreferrer" className="text-[var(--ck)]">Precisa de ajuda?</a></p>
      <p>
        Ao continuar nesta compra, você concorda com os{" "}
        <Link to="/$page" params={{ page: "termos-de-uso" }} className="text-[var(--ck)] underline">Termos de uso</Link>, a{" "}
        <Link to="/$page" params={{ page: "politica-de-privacidade" }} className="text-[var(--ck)] underline">Política de privacidade</Link> e a{" "}
        <Link to="/$page" params={{ page: "politica-de-trocas-e-devolucoes" }} className="text-[var(--ck)] underline">Política de trocas</Link>.
      </p>
      <p><Link to="/carrinho" className="underline">Voltar ao carrinho</Link></p>
      <p className="pt-2">© Vonix Hair · Todos os direitos reservados<br />CNPJ 68.272.005/0001-07</p>
      <p className="pt-1 uppercase tracking-wide text-neutral-500">Vendido por</p>
      <img src={LOGO} alt="Vonix Hair" className="mx-auto h-8 w-auto" />
    </footer>
    </div>
  );
  return lateral ? <Drawer>{body}</Drawer> : (
    <Shell compactCheckout semTopo onBack={() => {
      if (busy) return;
      void navigate({ to: "/carrinho" });
    }}>
      {body}
    </Shell>
  );
}
