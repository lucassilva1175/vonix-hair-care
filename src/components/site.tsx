import { appmaxNoSite } from "@/lib/appmax-no-site";
import { PAGINAS_ANUNCIO, useRolou } from "@/lib/paginas-anuncio";
import { thumb, webp } from "@/lib/images";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Barcode, ChevronLeft, ChevronRight, CreditCard, Facebook, Heart, Star, House, Instagram, Menu, QrCode, Scissors, Search, ShieldCheck, ShoppingBag, ShoppingCart, Truck, User, X, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import logoUrl from "@/assets/vonix-logo.webp";
import { usePaidVisit } from "@/lib/paid-visit";
import { DIRECT_BUY_FROM_PRODUCT, rememberYouShopCampaign, useYouShopCheckout } from "@/lib/youshop";
import { BfPopup } from "@/components/bf-popup";
import { CartDrawer } from "@/components/cart-drawer";
import { reviewsFor } from "@/components/reviews";
import { periodoVendas, textoVendidos } from "@/lib/sales";
import { useVendidosDoSite } from "@/lib/use-vendidos";
import { useVisitorSummary } from "@/lib/review-summary";
import { PaymentLogos } from "@/components/payment-logos";
import { toItem, track } from "@/lib/analytics";
import { modoResultados } from "@/lib/resultados-modo";
import {
  brl,
  discountPct,
  installments,
  parcelaVitrine,
  TESTE_FIM,
  cardPricing,
  pixPrice,
  comboPct,
  lineTotals,
  useAudience,
  useCart,
  useFavorites,
  WHATSAPP,
  INSTAGRAM,
  FACEBOOK,
  type Audience,
  type Product,
} from "@/lib/store";
import { FREE_SHIPPING_MIN } from "@/lib/free-shipping-region";

export const LOGO = logoUrl;

/** Logo painted in the brand's metallic gold (uses the logo's shape as a mask); for dark backgrounds. */
function GoldLogo({ className = "h-12" }: { className?: string }) {
  const mask = `url(${LOGO})`;
  return (
    <span
      role="img"
      aria-label="Vonix Hair"
      className={`block ${className}`}
      style={{
        aspectRatio: "420 / 163",
        background: "linear-gradient(135deg, #b8862b 0%, #f3d98a 38%, #c9992f 62%, #f0cf7a 100%)",
        WebkitMaskImage: mask,
        maskImage: mask,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskPosition: "left center",
        maskPosition: "left center",
      }}
    />
  );
}

const MARQUEE = [
  "SITE FEITO PARA CABELEIREIRAS E DONAS DE SALÃO · COMBOS: 5% OFF + 5% NO PIX",
  "FRETE GRÁTIS ACIMA DE R$ 179,90 · DEMAIS COMPRAS R$ 15 PARA TODO O BRASIL",
  "CARTÃO EM ATÉ 3X SEM JUROS",
  "PIX COM 5% OFF NOS ITENS SEM OUTRA OFERTA",
];

/** Relógio do teste de preços: conta até o prazo real (TESTE_FIM) e some sozinho quando acaba; depois os preços voltam aos de sempre. */
function TesteRelogio() {
  const [agora, setAgora] = useState<number | null>(null);
  useEffect(() => {
    setAgora(Date.now());
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (agora === null) return null;
  const falta = TESTE_FIM.getTime() - agora;
  if (falta <= 0) return null;
  const d = Math.floor(falta / 86_400_000);
  const h = Math.floor((falta % 86_400_000) / 3_600_000);
  const m = Math.floor((falta % 3_600_000) / 60_000);
  const s = Math.floor((falta % 60_000) / 1000);
  const dois = (n: number) => String(n).padStart(2, "0");
  return (
    <div role="timer" aria-live="off" className="bg-foreground px-3 py-2 text-center text-small font-semibold text-background">
      <span className="sm:hidden">
        Preços baixos até 20/11 · faltam {d}d {dois(h)}h {dois(m)}min {dois(s)}s
      </span>
      <span className="hidden sm:inline">
        Preços baixos por tempo limitado: termina em {d}d {dois(h)}h {dois(m)}min {dois(s)}s (20/11, às 23h59). Depois, os preços voltam ao normal.
      </span>
    </div>
  );
}

const NAV = [
  { label: "Combos", search: { tiposProduto: "Kits" } },
  { label: "Produtos", search: {} },
  { label: "Progressiva", search: { tiposProduto: "Progressiva" } },
  { label: "Máscara", search: { tiposProduto: "Máscara" } },
];

/** Simplified WhatsApp mark: speech bubble with a handset (lucide has no brand icons). */
export function WhatsAppIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
      <g transform="translate(6.2 6.2) scale(0.5)" fill="currentColor" stroke="none">
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </g>
    </svg>
  );
}

/** Símbolo oficial do Pix (losango), na cor da marca. */
export function PixMark({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label="Pix" className={`shrink-0 ${className}`} fill="#32BCAD">
      <path d="M5.283 18.36a3.505 3.505 0 0 0 2.493-1.032l3.6-3.6a.684.684 0 0 1 .946 0l3.613 3.613a3.504 3.504 0 0 0 2.493 1.032h.71l-4.56 4.56a3.647 3.647 0 0 1-5.156 0L4.85 18.36ZM18.428 5.627a3.505 3.505 0 0 0-2.493 1.032l-3.613 3.614a.67.67 0 0 1-.946 0l-3.6-3.6A3.505 3.505 0 0 0 5.283 5.64h-.434l4.573-4.572a3.646 3.646 0 0 1 5.156 0l4.559 4.559ZM1.068 9.422 3.79 6.699h1.492a2.483 2.483 0 0 1 1.744.722l3.6 3.6a1.73 1.73 0 0 0 2.443 0l3.614-3.613a2.482 2.482 0 0 1 1.744-.723h1.767l2.737 2.737a3.646 3.646 0 0 1 0 5.156l-2.736 2.736h-1.768a2.482 2.482 0 0 1-1.744-.722l-3.613-3.613a1.77 1.77 0 0 0-2.444 0l-3.6 3.6a2.483 2.483 0 0 1-1.744.722H3.791l-2.723-2.723a3.646 3.646 0 0 1 0-5.156" />
    </svg>
  );
}

/** Formas de pagamento do checkout em uso (boleto só existe no formulário da Appmax). */
export function PaymentMethods({ dark = false }: { dark?: boolean }) {
  const pill = `inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-small font-semibold ${dark ? "border-marquee-foreground/35 text-marquee-foreground" : "border-border bg-white text-foreground"}`;
  return (
    <ul aria-label="Formas de pagamento" className="flex flex-wrap items-center gap-2">
      <li className={pill}>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#dff1e8] px-2 text-small font-medium text-[#2c6e55]"><PixMark />Pix</span> pagamento à vista
      </li>
      <li className={pill}>
        <CreditCard className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" /> Cartão em até 3x sem juros
      </li>
      {appmaxNoSite.ligada && (
        <li className={pill}>
          <Barcode className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" /> Boleto bancário · à vista no checkout da loja
        </li>
      )}
    </ul>
  );
}

/** Security seal: only facts that hold (HTTPS on the host). No third-party certification is claimed. */
export function SecuritySeal({ dark = false }: { dark?: boolean }) {
  return (
    <div role="group" aria-label="Compra segura" className={`inline-flex items-center gap-3 rounded-xl border px-3.5 py-2.5 ${dark ? "border-marquee-foreground/35 text-marquee-foreground" : "border-emerald-300 bg-emerald-50 text-emerald-950"}`}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${dark ? "bg-action text-action-foreground" : "bg-emerald-600 text-white"}`}>
        <ShieldCheck className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="leading-tight">
        <b className="block text-body">Compra 100% segura</b>
        <span className="block text-small opacity-75">Conexão criptografada</span>
      </span>
    </div>
  );
}

/** Reassurance strip: only conditions the store already advertises. */
export function Benefits() {
  const items = [
    { Icon: Truck, title: "Todo o Brasil", text: "grátis acima de R$ 179,90 · demais R$ 15" },
    { Icon: CreditCard, title: "Cartão de crédito", text: "até 3x sem juros" },
    { Icon: QrCode, title: "Pix com 5% OFF", text: "nos itens sem outra oferta" },
    { Icon: ShieldCheck, title: "Compra segura", text: "seus dados protegidos" },
  ];
  return (
    <section aria-label="Vantagens" className="container-site mt-4">
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {items.map(({ Icon, title, text }) => (
          <li key={title} className="flex items-center gap-2 rounded-lg border border-border bg-muted px-2.5 py-1.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-action text-action-foreground">
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <b className="block text-small font-semibold">{title}</b>
              <span className="block text-small leading-tight text-muted-foreground max-sm:hidden">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SocialLinks() {
  const cls = "grid h-10 w-10 place-items-center rounded-full border border-marquee-foreground/40 transition-colors hover:bg-marquee-foreground hover:text-marquee";
  return (
    <div className="flex gap-3">
      <a href={INSTAGRAM} target="_blank" rel="noreferrer" aria-label="Instagram da Vonix Hair" className={cls}><Instagram className="h-5 w-5" /></a>
      <a href={FACEBOOK} target="_blank" rel="noreferrer" aria-label="Facebook da Vonix Hair" className={cls}><Facebook className="h-5 w-5" /></a>
      <a href={WHATSAPP} target="_blank" rel="noreferrer" aria-label="WhatsApp da Vonix Hair" className={cls}><WhatsAppIcon className="h-5 w-5" /></a>
    </div>
  );
}

function SearchBox({ onDone, autoFocus = false }: { onDone?: () => void; autoFocus?: boolean }) {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  return (
    <form
      className="relative w-full"
      onSubmit={(e) => {
        e.preventDefault();
        nav({ to: "/loja", search: { q } });
        onDone?.();
      }}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar produtos, kits, tratamentos..."
        aria-label="Buscar"
        autoFocus={autoFocus}
        className="h-11 w-full rounded-full border border-border bg-background px-4 pr-10 text-body outline-none focus:border-foreground"
      />
      <button aria-label="Buscar" className="absolute right-0 top-0 grid h-11 w-11 place-items-center">
        <Search className="h-4 w-4" />
      </button>
    </form>
  );
}

/** O WhatsApp flutuante some enquanto estiver em cima de um botão de compra (pedido do dono, 02/12/2026). */
function useNaoCobrirCompra(path: string) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    let frame = 0;
    const conferir = () => {
      frame = 0;
      const zap = ref.current;
      if (!zap) return;
      const z = zap.getBoundingClientRect();
      const cobre = z.width > 0 && Array.from(document.querySelectorAll(".btn-compra, .gift-banner-cta")).some((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.left < z.right && r.right > z.left && r.top < z.bottom && r.bottom > z.top;
      });
      zap.style.visibility = cobre ? "hidden" : "";
    };
    const agendar = () => {
      if (!frame) frame = requestAnimationFrame(conferir);
    };
    agendar();
    const depois = setTimeout(agendar, 800);
    addEventListener("scroll", agendar, { passive: true, capture: true });
    addEventListener("resize", agendar);
    return () => {
      clearTimeout(depois);
      if (frame) cancelAnimationFrame(frame);
      removeEventListener("scroll", agendar, { capture: true });
      removeEventListener("resize", agendar);
    };
  }, [path]);
  return ref;
}

export function Shell({ children, onBack, compactCheckout = false, semTopo = false }: { children: ReactNode; onBack?: () => void; compactCheckout?: boolean; semTopo?: boolean }) {
  const { count } = useCart();
  const { audience, set: setAudience } = useAudience();
  const campaignSearch = useLocation({ select: (location) => location.searchStr });
  useEffect(() => { rememberYouShopCampaign(campaignSearch); }, [campaignSearch]);
  const paidVisit = usePaidVisit();
  // Sem separação entre salão e casa: se alguma escolha antiga ficou salva no navegador, ela é limpa.
  useEffect(() => {
    if (audience) setAudience(null);
  }, [audience, setAudience]);
  const [open, setOpen] = useState(false);
  const path = useLocation().pathname;
  const router = useRouter();
  const whatsappRef = useNaoCobrirCompra(path);
  const rolou = useRolou();
  // Páginas dos anúncios no celular: o WhatsApp só aparece depois de rolar.
  const zapEspera = !rolou && path.startsWith("/produto/") && path.slice("/produto/".length) in PAGINAS_ANUNCIO;
  // No formulário "Falar com a Vonix" o WhatsApp só abre depois das perguntas, então o botão flutuante some.
  const hideWhatsApp = path === "/falar-com-a-vonix";
  const isProduct = path.startsWith("/produto/");
  // Nas telas com barra de compra fixa na base, o WhatsApp sobe para ficar acima dela.
  const zapAcima = isProduct || path === "/carrinho" || path === "/checkout";
  const isCheckout = path === "/checkout";
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <div className="vx-loja min-h-screen bg-background font-sans text-foreground">
      {!isCheckout && (
      <div className="overflow-hidden bg-marquee py-2.5 text-small font-medium tracking-wide text-marquee-foreground">
        <div className="flex w-max animate-marquee gap-12 whitespace-nowrap">
          {[...MARQUEE, ...MARQUEE, ...MARQUEE].map((m, i) => (
            <span key={i}>{m} &nbsp;✧</span>
          ))}
        </div>
      </div>
      )}
      <TesteRelogio />
      {/* Acompanham a rolagem: logo (com menu, entrar e carrinho), a busca e a escolha "Para mim / Cabeleireiras". O resto rola com a página. */}
      <div hidden={semTopo} className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="container-site grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-2 lg:flex lg:gap-4">
          {isCheckout ? (
            // No checkout o topo é mínimo: o espaço do menu fica reservado para o logo continuar centralizado.
            <span aria-hidden="true" className="h-6 w-6 justify-self-start lg:hidden" />
          ) : (
            <button className="-m-3 justify-self-start p-3" aria-label="Abrir menu" onClick={() => setOpen(true)}>
              <Menu className="h-6 w-6" />
            </button>
          )}
          <Link to="/" className="shrink-0">
            <img src={LOGO} alt="Vonix Hair" width={420} height={163} className="h-8 w-auto sm:h-11" />
          </Link>
          {!isCheckout && (
            <nav aria-label="Menu principal" className="mx-4 hidden min-w-0 flex-1 items-center justify-center gap-x-5 text-small font-medium uppercase tracking-[0.08em] lg:flex xl:gap-x-8">
              {NAV.map((n) => (
                <Link key={n.label} to="/loja" search={n.search} className="shrink-0 whitespace-nowrap border-b border-transparent py-2 transition-colors hover:border-foreground">
                  {n.label}
                </Link>
              ))}
              <div className="group relative shrink-0">
                <button type="button" className="flex items-center gap-1 whitespace-nowrap border-b border-transparent py-2 uppercase tracking-[0.12em] group-hover:border-foreground" aria-haspopup="true">
                  Por necessidade <span aria-hidden="true">▾</span>
                </button>
                <div className="invisible absolute left-1/2 top-full z-50 w-56 -translate-x-1/2 rounded-xl border border-border bg-background p-2 opacity-0 shadow-lg transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  {["Hidratação", "Reconstrução", "Controle de Frizz", "Cabelos com Química", "Nutrição"].map((n) => (
                    <Link key={n} to="/loja" search={{ necessidades: n }} className="block rounded-lg px-3 py-2 text-body normal-case tracking-normal hover:bg-muted">
                      {n}
                    </Link>
                  ))}
                </div>
              </div>
            </nav>
          )}
          <div className="ml-auto flex items-center justify-self-end gap-2 text-body sm:gap-4">
            {!isCheckout && (
              <button
                type="button"
                aria-label="Buscar"
                aria-expanded={searchOpen}
                onClick={() => setSearchOpen((v) => !v)}
                className={`-m-2 p-2 ${isProduct ? "" : "max-lg:hidden"}`}
              >
                <Search className="h-5 w-5" />
              </button>
            )}
            {!isCheckout && (
              <Link to="/favoritos" aria-label="Favoritos" className="-m-3 p-3">
                <Heart className="h-5 w-5" />
              </Link>
            )}
            {!isCheckout && (
              <Link to="/conta" aria-label="Entrar" className="flex items-center gap-1 text-small sm:text-body">
                <User className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> <span className="max-[359px]:hidden">Entrar</span>
              </Link>
            )}
            <Link to="/carrinho" aria-label="Carrinho" className="relative -m-3 p-3">
              <ShoppingCart className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -right-0 -top-0 grid h-4 min-w-4 place-items-center rounded-full bg-foreground px-1 text-small text-background">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
        {!isCheckout && searchOpen && !isProduct && (
          <div className="container-site hidden pb-2 lg:block">
            <SearchBox autoFocus onDone={() => setSearchOpen(false)} />
          </div>
        )}
        {isProduct ? (
          // Página de produto no celular: só a busca, e só depois de tocar na lupa.
          searchOpen && (
            <div className="container-site pb-2 lg:hidden">
              <SearchBox autoFocus onDone={() => setSearchOpen(false)} />
            </div>
          )
        ) : (
          !isCheckout && (
            <div className="container-site pb-2 lg:hidden">
              <SearchBox />
            </div>
          )
        )}
      </div>
      <header className="border-b border-border bg-white">
        {!isCheckout && (
          <nav aria-label="Categorias" className="hidden">
            <div className="container-site flex flex-wrap items-center justify-center gap-x-6 gap-y-2 py-3 text-small font-medium uppercase tracking-[0.15em] xl:gap-x-9">
              {NAV.map((n) => (
                <Link key={n.label} to="/loja" search={n.search} className="shrink-0 whitespace-nowrap border-b border-transparent pb-0.5 transition-colors hover:border-foreground">
                  {n.label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </header>
      {!isCheckout && <CartDrawer />}
      {open && (
        <div className="fixed inset-0 z-50 bg-foreground/50" onClick={() => setOpen(false)}>
          <aside
            aria-label="Menu rápido"
            className="h-full w-80 max-w-[85vw] overflow-y-auto bg-background p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center gap-3">
              <Link to="/conta" onClick={() => setOpen(false)} className="flex flex-1 items-center justify-center gap-2 rounded-md border border-foreground px-3 py-2.5 text-center text-small font-semibold uppercase tracking-[0.12em] transition-colors hover:bg-foreground hover:text-background">
                <User className="h-4 w-4 shrink-0" aria-hidden="true" /> Entrar / Meus pedidos
              </Link>
              <button aria-label="Fechar menu" onClick={() => setOpen(false)} className="-m-2 shrink-0 p-2">
                <X className="h-6 w-6" />
              </button>
            </div>
            <h3 className="mb-3 text-small font-semibold uppercase tracking-[0.18em] text-muted-foreground">Categorias</h3>
            <nav className="flex flex-col text-body [&_a]:border-b [&_a]:border-border [&_a]:py-3">
              {NAV.map((n) => (
                <Link key={n.label} to="/loja" search={n.search} onClick={() => setOpen(false)}>
                  {n.label}
                </Link>
              ))}
            </nav>
            <h3 className="mb-3 mt-8 text-small font-semibold uppercase tracking-[0.18em] text-muted-foreground">Por necessidade</h3>
            <nav className="flex flex-col text-body [&_a]:border-b [&_a]:border-border [&_a]:py-3">
              {["Hidratação", "Reconstrução", "Controle de Frizz", "Cabelos com Química", "Nutrição"].map((n) => (
                <Link key={n} to="/loja" search={{ necessidades: n }} onClick={() => setOpen(false)}>
                  {n}
                </Link>
              ))}
            </nav>
            <h3 className="mb-3 mt-8 text-small font-semibold uppercase tracking-[0.18em] text-muted-foreground">Atalhos</h3>
            <nav className="flex flex-col text-body [&_a]:border-b [&_a]:border-border [&_a]:py-3">
              <Link to="/favoritos" onClick={() => setOpen(false)}>Favoritos</Link>
              <Link to="/carrinho" onClick={() => setOpen(false)}>Carrinho</Link>
            </nav>
          </aside>
        </div>
      )}
      {path !== "/" && !semTopo && (
        <div className="container-site pt-3">
          <button
            type="button"
            onClick={onBack ?? (() => router.history.back())}
            aria-label="Voltar"
            className={isCheckout
              ? "inline-flex min-h-11 items-center gap-2 rounded-full border border-neutral-300 bg-white py-1.5 pl-1.5 pr-3.5 text-small font-semibold text-black transition-colors hover:bg-neutral-100"
              : "inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-small transition-colors hover:bg-muted"}
          >
            {isCheckout ? (
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-black text-white">
                <ArrowLeft className="size-[18px]" aria-hidden="true" />
              </span>
            ) : <ArrowLeft className="size-4" aria-hidden="true" />}
            Voltar
          </button>
        </div>
      )}
      <main>{children}</main>
      {!compactCheckout && <Footer />}
      {!compactCheckout && !paidVisit && path !== "/falar-com-a-vonix" && <BfPopup />}
      {!hideWhatsApp && (
        <a
          href={WHATSAPP}
          target="_blank"
          rel="noreferrer"
          aria-label="Falar no WhatsApp"
          ref={whatsappRef}
          className={`fixed right-4 z-40 mb-[var(--aviso,0px)] grid ${zapEspera ? "max-lg:hidden" : ""} ${path === "/checkout" ? "bottom-36 lg:bottom-5" : zapAcima ? "bottom-24 lg:bottom-5" : "bottom-5"} h-14 w-14 place-items-center rounded-full bg-whatsapp text-whatsapp-foreground shadow-lg`}
        >
          <WhatsAppIcon className="h-8 w-8" />
        </a>
      )}
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-10 bg-[#091413] text-white">
      <div className="container-site grid gap-6 border-b border-marquee-foreground/15 py-6 text-center text-body sm:grid-cols-4">
        <span>Entregamos para todo o Brasil</span>
        <span>Compra 100% segura</span>
        <span>Cartão em até 3x sem juros</span>
        <span>Frete grátis acima de {brl(FREE_SHIPPING_MIN).replace(",00", "")} · demais compras R$ 15 para todo o Brasil</span>
      </div>
      <div className="container-site grid gap-8 py-8 text-body sm:grid-cols-4">
        <div>
          <div className="mb-4"><GoldLogo className="h-14" /></div>
          <p className="opacity-80">
            Cosméticos capilares profissionais, com entrega para todo o Brasil.
          </p>
        </div>
        <div className="flex flex-col gap-1 [&_a]:py-1.5">
          <h4 className="mb-2 font-semibold">Comprar</h4>
          <Link to="/loja">Todos os Produtos</Link>
          <Link to="/loja" search={{ tiposProduto: "Kits" }}>Kits</Link>
          <Link to="/loja" search={{ tiposProduto: "Finalizadores" }}>Finalizadores</Link>
          <Link to="/loja" search={{ necessidades: "Hidratação" }}>Hidratação</Link>
        </div>
        <div className="flex flex-col gap-1 [&_a]:py-1.5">
          <h4 className="mb-2 font-semibold">Ajuda</h4>
          <Link to="/$page" params={{ page: "sobre" }}>Sobre a Vonix Hair</Link>
          <Link to="/conta">Meus pedidos</Link>
          <Link to="/favoritos">Favoritos</Link>
          <Link to="/$page" params={{ page: "contato" }}>Contato</Link>
          <h4 className="mb-1 mt-4 font-semibold">Comunidade Vonix</h4>
          {modoResultados() === "ligado" && <Link to="/resultados">Resultados reais</Link>}
          <Link reloadDocument to="/seja-afiliada" className="font-semibold text-[#eed4b5] underline decoration-[#eed4b5]/50 underline-offset-4 hover:text-white">
            Programa de afiliadas
          </Link>
        </div>
        <div className="flex flex-col gap-2 opacity-90">
          <h4 className="mb-2 font-semibold">Atendimento</h4>
          <span>Seg. a sex., 9h às 18h</span>
          <span className="break-all">contato@vonixhaircosmeticos.com.br</span>
          <span>Rua José Pedro de Carvalho, 30 — Santa Luzia, MG</span>
          <span>CNPJ: 68.272.005/0001-07</span>
          <div className="mt-2"><SocialLinks /></div>
        </div>
      </div>
      <div className="container-site flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-marquee-foreground/15 py-5 text-body">
        <span className="font-semibold">Formas de pagamento</span>
        <PaymentMethods dark />
        <SecuritySeal dark />
      </div>
      <div className="container-site flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-marquee-foreground/15 py-5 text-body">
        <span className="font-semibold">Meios de pagamento</span>
        <PaymentLogos />
      </div>
      <div className="container-site flex flex-wrap justify-between gap-3 border-t border-marquee-foreground/15 py-5 text-small opacity-80">
        <span>© 2026 Vonix Hair. Todos os direitos reservados.</span>
        <div className="flex flex-wrap gap-x-4 gap-y-0 [&_a]:py-2">
          <Link to="/$page" params={{ page: "politica-de-privacidade" }}>Política de Privacidade</Link>
          <Link to="/$page" params={{ page: "termos-de-uso" }}>Termos de Uso</Link>
          <Link to="/$page" params={{ page: "politica-de-trocas-e-devolucoes" }}>Política de Troca e Devoluções</Link>
          <Link to="/$page" params={{ page: "politica-de-frete" }}>Política de Frete</Link>
          <Link reloadDocument to="/seja-afiliada">Seja afiliada</Link>
        </div>
      </div>
    </footer>
  );
}

export function PriceBlock({ price, compare, big }: { price: number; compare?: number | null; big?: boolean; offer?: boolean }) {
  const i = installments(price);
  return (
    <div className={big ? "space-y-2" : "space-y-1.5 text-body"}>
      <div className="flex items-baseline gap-2">
        {compare && compare > price && (
          <span className="text-muted-foreground line-through">{brl(compare)}</span>
        )}
        <span className={big ? "text-h2 font-semibold" : "font-semibold"}>{brl(price)}</span>
      </div>
      <div className={`flex items-center gap-1.5 font-medium ${big ? "text-body" : "text-small"}`}>
        <CreditCard className={big ? "h-5 w-5" : "h-4 w-4"} strokeWidth={1.6} aria-hidden="true" />
        <span>Cartão em até 3x sem juros</span>
      </div>
    </div>
  );
}

/**
 * Real average rating (from src/data/reviews.json): gold stars filled in proportion to the score, plus the number.
 * A product with no reviews yet shows the five empty stars, never an invented score.
 */
/** Decisão do dono (25/11/2026): as páginas mostram só a quantidade de vendidos; as estrelas ficam desligadas até haver avaliações suficientes. */
const SHOW_STARS = true;
const NO_STARS = new Set<string>();

export function Stars({ slug, big = false, hideEmpty = false, compact = false }: { slug: string; big?: boolean; hideEmpty?: boolean; compact?: boolean }) {
  const list = reviewsFor(slug);
  useVendidosDoSite();
  const vendidos = textoVendidos(slug);
  // Clientes (reviews.json) + avaliações de visitantes já aprovadas (banco): as duas contam para a nota.
  const vis = useVisitorSummary()[slug];
  const count = list.length + (vis?.[0] ?? 0);
  const avg = count ? (list.reduce((s, r) => s + r.rating, 0) + (vis?.[1] ?? 0)) / count : 0;
  const label = avg.toFixed(1).replace(".", ",");
  const size = big ? "h-3 w-3" : "h-3.5 w-3.5";
  const five = (filled: boolean) => (
    <span className="flex gap-0.5">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} className={`${size} shrink-0 ${filled ? "fill-current" : ""}`} strokeWidth={1.6} />
      ))}
    </span>
  );
  // Nos cards, produto sem nota não mostra as cinco estrelas vazias (parecem "ninguém gostou"); fica só o número de vendidos.
  // Produtos em que a loja prefere não exibir a nota em estrelas (só o número de vendidos).
  const noRating = NO_STARS.has(slug);
  const showStars = SHOW_STARS && !noRating && count > 0;
  // Card: uma estrela só, com a nota e o total ("⭐ 4,5 (4)"). Média 5,0 não aparece: fica "⭐ (4)". "Vendidos" em linha separada, sem datas.
  if (compact) {
    const nota = avg > 0 && label !== "5,0" ? `${label} ` : "";
    return (
      <div className="min-h-[1.25rem] text-small leading-tight" data-testid="card-avaliacao">
        {showStars && (
          <div className="flex items-center gap-1" aria-label={`${count} ${count === 1 ? "avaliação" : "avaliações"}`}>
            <Star className="h-3.5 w-3.5 shrink-0 fill-[#e9b01f] text-[#e9b01f]" strokeWidth={1.6} aria-hidden="true" />
            <span className="font-semibold">{nota}<span className="font-normal text-muted-foreground">({count})</span></span>
          </div>
        )}
        {vendidos && <div className="text-muted-foreground" data-testid="card-vendidos">{vendidos}</div>}
      </div>
    );
  }
  return (
    <div className="flex min-h-[1.25rem] items-center gap-2 text-small" role="img" aria-label={count ? `${count} ${count === 1 ? "avaliação" : "avaliações"} de 5 estrelas` : "Ainda sem avaliações"}>
      {showStars && (
        <span className="relative inline-block text-[#d4a22f]" aria-hidden="true">
          {five(false)}
          {avg > 0 && (
            <span className="absolute inset-y-0 left-0 overflow-hidden text-[#e9b01f]" style={{ width: `${(avg / 5) * 100}%` }}>
              {five(true)}
            </span>
          )}
        </span>
      )}
      {SHOW_STARS && count > 0 && !noRating && <span className="text-muted-foreground">{count} {count === 1 ? "avaliação" : "avaliações"} {list.length > 0 && list.every((r) => r.author.includes("Shopee")) ? "na Shopee" : "no site"}</span>}
      {vendidos && <span className="text-muted-foreground">{showStars ? "· " : ""}{vendidos} · {periodoVendas(slug)}</span>}
    </div>
  );
}

export function ProductCard({ p }: { p: Product }) {
  const fav = useFavorites();
  const { audience } = useAudience();
  const pricing = cardPricing(p, audience);
  const comboOff = comboPct(p.slug);
  const comboNet = comboOff > 0 ? lineTotals(pricing.price, 1, undefined, p.slug).net : 0;
  const off = comboOff > 0 ? comboOff : discountPct(p.compareBase, pricing.price);
  const cart = useCart();
  const variant = p.variants[0];
  const offerPrice = lineTotals(variant.price, 1, undefined, p.slug).net;
  const youshopCheckout = useYouShopCheckout(
    p.slug, variant.label, offerPrice, DIRECT_BUY_FROM_PRODUCT && p.variants.length === 1 && cart.count === 0,
  );
  const nav = useNavigate();
  const par = installments(comboNet > 0 ? comboNet : pricing.price);
  const parValor = parcelaVitrine(comboNet > 0 ? comboNet : pricing.price);
  // Peso ou volume de cada apresentação (1Kg, 300ml, 1L...). Variantes sem medida ("Kit", "Unidade") não entram.
  const sizes = p.variants.map((v) => v.label).filter((l) => /\d/.test(l)).join(" · ");
  // "Comprar" do card abre a página do produto (pedido do dono, 04/12/2026); é o "Comprar" de lá que vai ao pagamento.
  const buy = () => {
    void nav({ to: "/produto/$slug", params: { slug: p.slug } });
  };
  // Card no padrão da loja de referência (medido ao vivo): painel de foto cinza de ponta a ponta, título 14/700,
  // estrelas, selos 12/600, preço 16/700 (Pix), parcelamento 12 cinza e botão preto em pílula de 40 px.
  return (
    <div className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-white text-foreground shadow-sm">
      <div className="relative bg-white">
        {off > 0 && (
          <span className="absolute left-2 top-2 z-10 rounded-md bg-[#c3287d] px-1.5 py-0.5 text-[12px] font-semibold text-white">
            -{off}%
          </span>
        )}
        <button
          aria-label="Favoritar"
          onClick={() => fav.toggle(p.slug)}
          className="absolute right-1.5 top-1.5 z-10 grid h-10 w-10 place-items-center rounded-full"
        >
          <Heart className={`h-4 w-4 ${fav.has(p.slug) ? "fill-foreground" : ""}`} />
        </button>
        <Link to="/produto/$slug" params={{ slug: p.slug }}>
          <img src={thumb(p.images[0]!)} srcSet={`${thumb(p.images[0]!)} 480w, ${webp(p.images[0]!)} 1080w`} sizes="(min-width: 1024px) 280px, 50vw" width={480} height={480} decoding="async" alt={`Vonix Hair ${p.name}`} loading="lazy" className="aspect-square w-full object-contain" />
        </Link>
      </div>
      <div className="flex flex-1 flex-col p-3">
        <Link to="/produto/$slug" params={{ slug: p.slug }} className="line-clamp-2 min-h-[2.4rem] text-[14px] font-bold leading-tight after:absolute after:inset-0 after:z-[1] after:content-[''] hover:underline">
          {p.name}
        </Link>
        {(p.short || sizes) && (
          <div className="mt-0.5 flex min-w-0 gap-1 text-[12px] leading-snug text-[#505052]" data-testid="card-peso">
            {p.short && <span className="min-w-0 truncate">{p.short.replace(/\.$/, "")}</span>}
            {sizes && <span className="shrink-0">{p.short ? "· " : ""}{sizes}</span>}
          </div>
        )}
        <div className="mt-1"><Stars slug={p.slug} hideEmpty compact /></div>
        <div className="mt-1.5 flex min-h-[22px] flex-wrap items-center gap-1">
          {comboOff > 0 && <span className="rounded bg-[#e7fbfa] px-1 py-px text-[12px] font-semibold text-[#007979]">{comboOff}% OFF no combo + 5% no Pix</span>}
          {comboOff === 0 && pricing.pix < pricing.price && (
            <span className="rounded bg-[#e7fbfa] px-1 py-px text-[12px] font-semibold text-[#007979]">5% OFF no Pix</span>
          )}
          <span className="inline-flex items-center gap-1 rounded bg-muted px-1 py-px text-[12px] font-semibold">
            <Truck className="h-3 w-3" aria-hidden="true" /> Frete grátis acima de R$ 179,90
          </span>
        </div>
        <div className="mt-1.5 leading-tight">
          {youshopCheckout ? (
            <div className="text-[16px] font-bold">{brl(offerPrice)}</div>
          ) : comboOff > 0 ? (
            <>
              <div className="text-[12px] text-[#505052] line-through">{brl(pricing.price)}</div>
              <div className="text-[16px] font-bold">{brl(pixPrice(comboNet))} <span className="text-[12px] font-normal">no Pix</span></div>
              <div className="mt-0.5 text-[12px] text-[#505052]">Ou {brl(comboNet)} em até {par.count}x de {brl(parValor)} sem juros</div>
            </>
          ) : (
            <>
              {p.compareBase && p.compareBase > pricing.price && <div className="text-[12px] text-[#505052] line-through">{brl(p.compareBase)}</div>}
              <div className="text-[16px] font-bold">{brl(pricing.pix < pricing.price ? pricing.pix : pricing.price)}</div>
              <div className="mt-0.5 text-[12px] text-[#505052]">Ou {brl(pricing.price)} em até {par.count}x de {brl(parValor)} sem juros</div>
            </>
          )}
        </div>
        <div className="mt-auto pt-3">
          {youshopCheckout ? (
            <a
              href={youshopCheckout}
              aria-label={`Comprar ${p.name} na YouShop`}
              className="btn-compra relative z-10 flex w-full items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold"
            >
              <ShoppingBag className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" /> Comprar
            </a>
          ) : (
            <button
              type="button"
              onClick={buy}
              aria-label={`Comprar ${p.name}`}
              className="btn-compra relative z-10 flex w-full items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold"
            >
              <ShoppingBag className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" /> Comprar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Swipeable product row with arrows and page dots. Phones show about one and a half cards
 * (the next one peeks in) and the page still scrolls up and down normally.
 */
function ProductCarousel({ items }: { items: Product[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el || !el.clientWidth) return;
    const total = Math.max(1, Math.ceil((el.scrollWidth - 4) / el.clientWidth));
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setPages(total);
    setPage(atEnd ? total - 1 : Math.min(total - 1, Math.round(el.scrollLeft / el.clientWidth)));
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    el?.addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    return () => {
      el?.removeEventListener("scroll", measure);
      removeEventListener("resize", measure);
    };
  }, [measure, items.length]);

  const go = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.9, behavior: "smooth" });

  return (
    <div className="relative">
      <div
        ref={ref}
        className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] md:gap-4 [&::-webkit-scrollbar]:hidden"
      >
        {items.map((p) => (
          <div key={p.slug} className="w-[66%] shrink-0 snap-start sm:w-[45%] md:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] xl:w-[calc((100%-4rem)/5)]">
            <ProductCard p={p} />
          </div>
        ))}
      </div>
      {pages > 1 && (
        <>
          <button
            type="button"
            aria-label="Anterior"
            disabled={page === 0}
            onClick={() => go(-1)}
            className="absolute left-1 top-1/3 z-10 hidden h-10 w-10 place-items-center rounded-full bg-white text-foreground shadow-md disabled:hidden md:grid"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Próximo"
            disabled={page === pages - 1}
            onClick={() => go(1)}
            className="absolute right-1 top-1/3 z-10 hidden h-10 w-10 place-items-center rounded-full bg-white text-foreground shadow-md disabled:hidden md:grid"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}

/** Product list: a grid, or (with `carousel`) a swipeable row with arrows and dots. */
export function Grid({ items, carousel = false }: { items: Product[]; carousel?: boolean }) {
  return (
    <div className="rounded-2xl bg-muted p-2.5 md:p-4">
      {carousel ? (
        <ProductCarousel items={items} />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
          {items.map((p) => (
            <ProductCard key={p.slug} p={p} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Minimal markdown renderer for verified source texts. */
export function Md({ text }: { text: string }) {
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
      part.startsWith("**") ? <b key={i}>{part.slice(2, -2)}</b> : part,
    );
  return (
    <div className="space-y-3 leading-relaxed">
      {text.split(/\n{2,}/).map((b, i) => {
        const t = b.trim();
        if (!t) return null;
        if (t === "---") return <hr key={i} className="border-border" />;
        if (t.startsWith("# ")) return <h1 key={i} className="font-display text-h1">{t.slice(2)}</h1>;
        if (t.startsWith("## ")) return <h2 key={i} className="pt-3 text-name font-semibold">{t.slice(3)}</h2>;
        const ls = t.split("\n");
        if (ls.every((l) => /^(- |\d+\. )/.test(l)))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {ls.map((l, j) => <li key={j}>{inline(l.replace(/^(- |\d+\. )/, ""))}</li>)}
            </ul>
          );
        return (
          <p key={i}>
            {ls.map((l, j) => (
              <span key={j}>{inline(l)}{j < ls.length - 1 && <br />}</span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="container-site max-w-3xl py-12">{children}</div>;
}
