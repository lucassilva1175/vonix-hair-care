import { thumb, webp } from "@/lib/images";
import { ChevronLeft, ChevronRight, Play, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
type GalleryCard = { id: string; title: string; lines: string[] };
type GalleryVideo = { id: string; src: string; poster: string; own: boolean };

const ZOOM = 2.4;
/** Altura máxima da foto no computador: tela menos topo, barra de comprar e aviso de privacidade. */
const ALTURA = "lg:max-h-[max(20rem,calc(100dvh-var(--aviso,0px)-19.25rem))]";
/** Faixa (em %) junto às bordas da foto em que a lupa fica desligada. */
const EDGE = 18;

/**
 * Product gallery with a magnifier: on desktop the image zooms under the mouse pointer;
 * on touch screens (and on click) it opens a full-screen viewer that can be enlarged and scrolled.
 */
function CardFace({ card, photo, small }: { card: GalleryCard; photo: string; small?: boolean }) {
  return (
    <div className="relative grid h-full w-full content-center overflow-hidden p-[8%]" style={{ background: "linear-gradient(135deg, oklch(0.985 0.012 88) 0%, oklch(0.92 0.06 86) 100%)" }}>
      <img src={photo} alt="" aria-hidden className="absolute -bottom-[8%] -right-[10%] w-[52%] object-contain opacity-90 mix-blend-multiply" />
      <div className={small ? "text-[0.6rem] font-semibold uppercase leading-tight" : "text-small font-semibold uppercase tracking-[0.2em] text-muted-foreground"}>{small ? card.title : "Vonix Hair"}</div>
      {!small && (
        <>
          <div className="mt-1 font-display text-h2 leading-tight">{card.title}</div>
          <ul className="mt-4 grid max-w-[68%] gap-2 text-body">
            {card.lines.map((l) => (
              <li key={l} className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-action" />{l}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function ProductGallery({ images, name, cards = [], videos = [], noCelular }: { images: string[]; name: string; cards?: GalleryCard[]; videos?: GalleryVideo[]; /** Conteúdo que, no celular, entra logo abaixo da foto (menor). */ noCelular?: React.ReactNode }) {
  const photo = webp(images[0]!);
  // No computador a foto não passa da altura livre da tela, para a coluna de miniaturas aparecer sem rolar.
  const quadro = `${noCelular ? "aspect-[3/2] lg:aspect-square" : "aspect-square"} ${ALTURA}`;
  const slides: ({ kind: "img"; src: string; detail?: boolean } | { kind: "card"; card: GalleryCard } | { kind: "video"; video: GalleryVideo })[] = [
    ...images.map((src) => ({ kind: "img" as const, src: webp(src) })),
    ...videos.map((video) => ({ kind: "video" as const, video })),
    ...(cards.length ? [{ kind: "img" as const, src: photo, detail: true }] : []),
    ...cards.map((card) => ({ kind: "card" as const, card })),
  ];
  const [i, setI] = useState(0);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState(false);
  const n = slides.length;
  const cur = slides[i]!;
  const go = useCallback((d: number) => { setI((c) => (c + d + n) % n); setBig(false); }, [n]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowRight" && n > 1) go(1);
      if (e.key === "ArrowLeft" && n > 1) go(-1);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      removeEventListener("keydown", onKey);
    };
  }, [open, go, n]);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    // Só amplia com a seta no miolo da foto; nas bordas a imagem volta ao tamanho normal.
    if (x < EDGE || x > 100 - EDGE || y < EDGE || y > 100 - EDGE) return setPos(null);
    setPos({ x, y });
  };

  return (
    <div className="min-w-0">
      {/* Miniaturas em coluna à esquerda da foto, no celular e no computador. */}
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-2 lg:grid-cols-[5rem_minmax(0,1fr)] lg:gap-x-3">
      <div
        data-testid="gallery-photo"
        role={cur.kind === "video" ? undefined : "button"}
        tabIndex={cur.kind === "video" ? undefined : 0}
        aria-label={cur.kind === "video" ? "Vídeo da galeria do produto" : "Ampliar imagem do produto"}
        onPointerMove={cur.kind === "video" ? undefined : move}
        onPointerLeave={() => setPos(null)}
        onClick={() => cur.kind !== "video" && setOpen(true)}
        onKeyDown={(e) => cur.kind !== "video" && (e.key === "Enter" || e.key === " ") && setOpen(true)}
        className={`relative block w-full overflow-hidden rounded-2xl bg-card-image col-start-2 row-start-1 ${cur.kind === "video" ? "" : "cursor-zoom-in"}`}
      >
        {cur.kind === "img" ? (
          <img
            src={cur.src}
            alt={name}
            width={800}
            height={800}
            fetchPriority="high"
            draggable={false}
            style={pos ? { transform: `scale(${cur.detail ? ZOOM * 1.4 : ZOOM})`, transformOrigin: `${pos.x}% ${pos.y}%` } : cur.detail ? { transform: "scale(1.9)", transformOrigin: "50% 42%" } : undefined}
            className={`${quadro} w-full object-contain ${pos ? "" : "transition-transform duration-200"}`}
          />
        ) : cur.kind === "video" ? (
          <video key={cur.video.id} src={cur.video.src} poster={cur.video.poster} controls autoPlay={!open} playsInline preload="none" aria-label={cur.video.own ? `Vídeo de quem usa ${name}` : "Vídeo de quem usa a linha Vonix"} className={`${quadro} w-full bg-black object-contain`} />
        ) : (
          <div className={`aspect-square w-full ${ALTURA}`}><CardFace card={cur.card} photo={photo} /></div>
        )}
        {cur.kind !== "video" && <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-small font-semibold shadow">
          <ZoomIn className="h-4 w-4" aria-hidden="true" /> Ampliar
        </span>}
        {n > 1 && (
          <>
            <button type="button" aria-label="Imagem anterior" onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-background/90 shadow">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Próxima imagem" onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-background/90 shadow">
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className={`pointer-events-none absolute right-3 rounded-full bg-foreground/80 px-2.5 py-1 text-small text-background ${cur.kind === "video" ? "top-3" : "bottom-3"}`}>{i + 1}/{n}</span>
          </>
        )}
      </div>
      {noCelular && <div className="col-span-2 row-start-2 min-w-0 lg:hidden">{noCelular}</div>}
      <div className="relative col-start-1 row-start-1 self-stretch">
      <div data-testid="gallery-thumbs" className="absolute inset-0 flex flex-col gap-1.5 overflow-y-auto overflow-x-hidden [scrollbar-width:none] lg:gap-2 [&::-webkit-scrollbar]:hidden">
        {slides.map((sl, k) => (
          <button key={k} type="button" aria-label={sl.kind === "video" ? `Ver vídeo ${videos.findIndex((v) => v.id === sl.video.id) + 1}` : `Ver imagem ${k + 1}`} aria-pressed={k === i} onClick={() => { setI(k); setBig(false); setPos(null); }} className={`relative h-14 w-14 shrink-0 overflow-hidden lg:h-20 lg:w-20 rounded-lg border-2 bg-card-image ${k === i ? "border-foreground" : "border-transparent"}`}>
            {sl.kind === "img" ? (
              <img src={thumb(sl.src)} alt="" width={80} height={80} loading="lazy" decoding="async" fetchPriority="low" className="h-full w-full object-cover" style={sl.detail ? { transform: "scale(1.9)", transformOrigin: "50% 42%" } : undefined} />
            ) : sl.kind === "video" ? (
              <>
                <img src={sl.video.poster} alt="" width={80} height={80} loading="lazy" className="h-full w-full object-cover" />
                <span className="absolute inset-0 grid place-items-center bg-black/20"><Play aria-hidden="true" className="h-7 w-7 rounded-full bg-black/60 p-1 text-white" /></span>
              </>
            ) : (
              <CardFace card={sl.card} photo={photo} small />
            )}
          </button>
        ))}
      </div>
      </div>
      </div>

      {open && (
        <div role="dialog" aria-modal="true" aria-label={`${name}: imagem ampliada`} className="fixed inset-0 z-[70] flex flex-col bg-black/95">
          <div className="flex items-center justify-between gap-2 p-3 text-white">
            <span className="text-body">{i + 1} de {n} · {cur.kind === "video" ? "Vídeo" : big ? "arraste para ver os detalhes" : "toque na imagem para ampliar"}</span>
            <div className="flex gap-2">
              {cur.kind !== "video" && <button type="button" aria-label={big ? "Reduzir" : "Ampliar"} onClick={() => setBig((b) => !b)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15">
                {big ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
              </button>}
              <button type="button" aria-label="Fechar" onClick={() => setOpen(false)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-auto" onClick={() => cur.kind !== "video" && setBig((b) => !b)}>
            <div className={`flex min-h-full min-w-full items-center justify-center ${big ? "" : "h-full"}`}>
              {cur.kind === "img" ? (
                <img
                  src={cur.src}
                  alt={name}
                  draggable={false}
                  style={big ? { width: `${ZOOM * 100}%`, maxWidth: "none" } : undefined}
                  className={big ? "h-auto cursor-zoom-out" : "max-h-full max-w-full cursor-zoom-in object-contain"}
                />
              ) : cur.kind === "video" ? (
                <video key={cur.video.id} src={cur.video.src} poster={cur.video.poster} controls autoPlay playsInline preload="none" aria-label={cur.video.own ? `Vídeo de quem usa ${name}` : "Vídeo de quem usa a linha Vonix"} className="max-h-full max-w-full object-contain" />
              ) : (
                <div className="aspect-square w-full max-w-[min(92vw,80vh)] overflow-hidden rounded-2xl"><CardFace card={cur.card} photo={photo} /></div>
              )}
            </div>
          </div>
          {n > 1 && (
            <>
              <button type="button" aria-label="Imagem anterior" onClick={() => go(-1)} className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white">
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button type="button" aria-label="Próxima imagem" onClick={() => go(1)} className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white">
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
