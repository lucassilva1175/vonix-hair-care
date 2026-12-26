import { Link } from "@tanstack/react-router";
import { Link2, Play, Share2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type ArquivoPublico,
  type Detalhe,
  type Filtros,
  linkRetirada,
  midia,
  nomeDe,
  produtosVisiveis,
  ROTULO,
  tempo,
  tituloDoCartao,
} from "@/lib/resultados";
import { medir } from "@/lib/resultados-eventos";
import { SITE_URL } from "@/lib/store";
import { thumb } from "@/lib/images";

const larguras = (d: Detalhe, a: ArquivoPublico) =>
  a.versoes
    .filter((v) => v.nome !== "video")
    .sort((x, y) => x.largura - y.largura)
    .map((v) => `${midia(d, v.nome, a.n)} ${v.largura}w`)
    .join(", ");
const maior = (a: ArquivoPublico) =>
  a.versoes.filter((v) => v.nome !== "video").sort((x, y) => y.largura - x.largura)[0]?.nome ??
  "capa-320";

function Foto({
  d,
  a,
  rotulo,
  sizes,
}: {
  d: Detalhe;
  a: ArquivoPublico;
  rotulo?: string;
  sizes: string;
}) {
  const [falhou, setFalhou] = useState(false);
  return (
    <figure className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center">
      {falhou ? (
        <p className="p-6 text-center text-body">Esta foto não abriu. Tente de novo mais tarde.</p>
      ) : (
        <img
          src={midia(d, maior(a), a.n)}
          srcSet={larguras(d, a)}
          sizes={sizes}
          alt={rotulo ? `${rotulo}: ${d.alt}` : d.alt}
          width={a.largura ?? 800}
          height={a.altura ?? 1000}
          onError={() => setFalhou(true)}
          className="max-h-full w-auto max-w-full object-contain max-lg:max-h-[62dvh]"
        />
      )}
      {rotulo && (
        <figcaption className="absolute left-2 top-2 rounded-full bg-black/75 px-3 py-1 text-small font-medium text-white">
          {rotulo}
        </figcaption>
      )}
    </figure>
  );
}

/** Nada do vídeo é baixado antes do toque. Fechar, trocar de item ou esconder a aba para e solta o vídeo. */
function Video({ d, a }: { d: Detalhe; a: ArquivoPublico }) {
  const [estado, setEstado] = useState<"parado" | "tocando" | "falhou">("parado");
  const ref = useRef<HTMLVideoElement>(null);
  const legenda = useMemo(
    () =>
      /^WEBVTT/.test(d.transcricao) && typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(new Blob([d.transcricao], { type: "text/vtt" }))
        : "",
    [d.transcricao],
  );
  useEffect(
    () => () => {
      if (legenda) URL.revokeObjectURL(legenda);
    },
    [legenda],
  );
  useEffect(() => {
    if (estado !== "tocando") return;
    const v = ref.current;
    const soltar = () => {
      if (document.hidden) setEstado("parado");
    };
    document.addEventListener("visibilitychange", soltar);
    return () => {
      document.removeEventListener("visibilitychange", soltar);
      if (v) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
    };
  }, [estado]);
  const endereco = midia(d, "video", a.n);
  if (estado === "tocando")
    return (
      <video
        ref={ref}
        src={endereco}
        poster={midia(d, maior(a), a.n)}
        controls
        autoPlay
        playsInline
        preload="metadata"
        width={a.largura ?? 720}
        height={a.altura ?? 1280}
        onPlay={() => medir("video_inicio", { id: d.id, formato: "video" }, d.id)}
        onEnded={() => medir("video_fim", { id: d.id, formato: "video" }, d.id)}
        // Soltar o vídeo também dispara erro: só conta se ele ainda tem endereço.
        onError={(e) => {
          if (e.currentTarget.getAttribute("src")) setEstado("falhou");
        }}
        className="max-h-full w-auto max-w-full bg-black object-contain max-lg:max-h-[62dvh]"
      >
        {legenda && (
          <track kind="captions" srcLang="pt-BR" label="Português" src={legenda} default />
        )}
      </video>
    );
  return (
    <div className="relative flex min-h-0 items-center justify-center">
      <img
        src={midia(d, maior(a), a.n)}
        srcSet={larguras(d, a)}
        sizes="(min-width: 1024px) 640px, 100vw"
        alt={d.alt}
        width={a.largura ?? 720}
        height={a.altura ?? 1280}
        className="max-h-full w-auto max-w-full object-contain max-lg:max-h-[62dvh]"
      />
      {estado === "falhou" ? (
        <div
          role="alert"
          className="absolute inset-0 grid place-content-center gap-3 bg-black/75 p-6 text-center text-white"
        >
          <p>O vídeo não abriu neste aparelho.</p>
          <button
            type="button"
            onClick={() => setEstado("tocando")}
            className="min-h-[44px] rounded-full bg-white px-5 font-medium text-black"
          >
            Tentar novamente
          </button>
          <a
            href={endereco}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center underline"
          >
            Abrir o vídeo em outra aba
          </a>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setEstado("tocando")}
          className="absolute inset-0 grid place-content-center"
          aria-label={`Assistir ao vídeo${a.duracao ? `, ${tempo(a.duracao)}` : ""}`}
        >
          <span
            aria-hidden="true"
            className="flex min-h-[56px] items-center gap-2 rounded-full bg-black/75 px-6 text-body font-medium text-white"
          >
            <Play className="h-5 w-5 fill-current" /> Assistir
            {a.duracao ? ` · ${tempo(a.duracao)}` : ""}
          </span>
        </button>
      )}
    </div>
  );
}

export function MidiaDoDetalhe({ d }: { d: Detalhe }) {
  const antes = d.arquivos.find((a) => a.papel === "antes");
  const depois = d.arquivos.find((a) => a.papel === "depois");
  const par = d.tipo === "comparacao" && antes && depois;
  const resto = d.arquivos.filter((a) => !par || (a !== antes && a !== depois));
  const [qual, setQual] = useState(0);
  const telas = [...(par ? ["par" as const] : []), ...resto];
  const atual = telas[qual] ?? telas[0];
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-3">
      {atual === "par" && antes && depois ? (
        <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-1">
          {[antes, depois].map((a, i) => (
            <Foto
              key={a.n}
              d={d}
              a={a}
              rotulo={i ? "Depois" : "Antes"}
              sizes="(min-width: 1024px) 340px, 50vw"
            />
          ))}
        </div>
      ) : atual && atual !== "par" ? (
        atual.formato === "video" ? (
          <Video key={atual.n} d={d} a={atual} />
        ) : (
          <Foto key={atual.n} d={d} a={atual} sizes="(min-width: 1024px) 680px, 100vw" />
        )
      ) : null}
      {telas.length > 1 && (
        <div
          role="group"
          aria-label="Mais mídias desta publicação"
          className="flex flex-wrap justify-center gap-2 pb-2"
        >
          {telas.map((t, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === qual}
              onClick={() => setQual(i)}
              className="min-h-[44px] min-w-[44px] rounded-full border border-border bg-background px-4 text-small font-medium aria-pressed:bg-foreground aria-pressed:text-background"
            >
              {t === "par"
                ? "Antes e depois"
                : t.formato === "video"
                  ? `Vídeo ${i + 1}`
                  : `Foto ${i + 1}`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProdutosDoDetalhe({ d }: { d: Detalhe }) {
  const produtos = produtosVisiveis(d);
  if (!produtos.length)
    return (
      <Link
        to="/loja"
        className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-foreground px-6 text-body font-medium text-background"
      >
        Conhecer os produtos
      </Link>
    );
  const apresentados =
    d.tipo === "recebido" ||
    d.tipo === "embalagem" ||
    produtos.every((p) => p.uso === "apresentado");
  return (
    <div>
      <h3 className="mb-2 font-sans text-body font-semibold !text-foreground">
        {produtos.length === 1
          ? apresentados
            ? "Produto apresentado"
            : "Produto usado"
          : apresentados
            ? "Produtos apresentados"
            : "Produtos usados"}
      </h3>
      <ul className="grid gap-2">
        {produtos.map(({ produto: p }) => (
          <li key={p.slug}>
            <Link
              to="/produto/$slug"
              params={{ slug: p.slug }}
              onClick={() => medir("ver_produto", { id: d.id, produto: p.slug, tela: "detalhe" })}
              className="flex min-h-[64px] items-center gap-3 rounded-xl border border-border bg-card p-2 hover:border-foreground"
            >
              {p.images[0] && (
                <img
                  src={thumb(p.images[0])}
                  alt=""
                  width={56}
                  height={56}
                  loading="lazy"
                  className="h-14 w-14 shrink-0 rounded-lg bg-muted object-contain"
                />
              )}
              <span className="min-w-0 flex-1 text-body font-medium leading-snug">{p.name}</span>
              <span className="shrink-0 rounded-full bg-foreground px-4 py-2.5 text-small font-medium text-background">
                Ver produto
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Compartilhar({ d }: { d: Detalhe }) {
  const [nativo, setNativo] = useState(false);
  useEffect(() => setNativo(typeof navigator.share === "function"), []);
  const url = () =>
    `${window.location.origin === "null" ? SITE_URL : window.location.origin}/resultados/${d.id}`;
  const titulo = `${tituloDoCartao(d)} | Resultados reais Vonix Hair`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url());
      toast.success("Link copiado");
      medir("compartilhar", { id: d.id, meio: "copiar" });
    } catch {
      toast.error("Não deu para copiar. Copie o endereço da barra do navegador.");
    }
  };
  const botao =
    "inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 text-body font-medium hover:border-foreground";
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => void copiar()} className={botao}>
        <Link2 className="h-4 w-4" aria-hidden="true" /> Copiar link
      </button>
      {nativo && (
        <button
          type="button"
          onClick={() =>
            void navigator
              .share({ title: titulo, url: url() })
              .then(() => medir("compartilhar", { id: d.id, meio: "aparelho" }))
              .catch(() => undefined)
          }
          className={botao}
        >
          <Share2 className="h-4 w-4" aria-hidden="true" /> Compartilhar
        </button>
      )}
    </div>
  );
}

/** Tudo o que se sabe da publicação, e só o que foi confirmado. */
export function ContextoDoDetalhe({
  d,
  titulo: Titulo = "h2",
  tituloId,
}: {
  d: Detalhe;
  titulo?: "h1" | "h2";
  tituloId?: string;
}) {
  const rotulo = ROTULO[d.vinculo];
  const transcricao = /^WEBVTT/.test(d.transcricao)
    ? d.transcricao
        .split(/\r?\n/)
        .filter((l) => l && !/^WEBVTT|-->|^\d+$|^(NOTE|STYLE)/.test(l))
        .join(" ")
    : d.transcricao;
  const marcas = [
    ...d.objetivos.map((o) => nomeDe("objetivo", o)),
    ...d.texturas.map((t) => `Cabelo ${nomeDe("textura", t).toLowerCase()}`),
  ].filter(Boolean);
  return (
    <div className="grid content-start gap-4">
      <div>
        {rotulo && (
          <p className="mb-2 inline-block rounded-full border border-foreground px-3 py-1 text-small font-medium">
            {rotulo}
          </p>
        )}
        <Titulo id={tituloId} className="font-display !text-price !whitespace-normal">
          {tituloDoCartao(d)}
        </Titulo>
        {(d.credito || d.origens.length > 0) && (
          <p className="mt-1 text-body text-muted-foreground">
            {[
              d.credito,
              (
                {
                  cliente: "Cliente",
                  profissional: "Profissional",
                  afiliada: "Afiliada",
                } as Record<string, string>
              )[d.origens.find((o) => o !== "afiliada") ?? d.origens[0] ?? ""],
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>
      {d.tipo === "recebido" && (
        <p className="text-body">
          Publicação de recebimento: mostra o produto que chegou, não o efeito dele.
        </p>
      )}
      {d.relato && (
        <blockquote className="border-l-2 border-[#6b1e3a] pl-3 text-body">{d.relato}</blockquote>
      )}
      {d.legenda && <p className="whitespace-pre-line text-body">{d.legenda}</p>}
      {d.tempoUso && (
        <p className="text-body">
          <strong>Tempo de uso:</strong> {d.tempoUso}
        </p>
      )}
      {marcas.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {marcas.map((m) => (
            <li key={m} className="rounded-full bg-muted px-3 py-1 text-small">
              {m}
            </li>
          ))}
        </ul>
      )}
      {transcricao && (
        <details className="text-body">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
            Ler o que é dito no vídeo
          </summary>
          <p className="whitespace-pre-line">{transcricao}</p>
        </details>
      )}
      {["resultado", "aplicacao", "comparacao"].includes(d.tipo) && (
        <p className="text-small text-muted-foreground">Os resultados podem variar.</p>
      )}
      <Compartilhar d={d} />
      <a
        href={linkRetirada(d.id)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-[44px] items-center text-small text-muted-foreground underline underline-offset-4"
      >
        Solicitar retirada desta publicação
      </a>
    </div>
  );
}

export function Indisponivel({
  filtros = {},
  titulo: Titulo = "h1",
}: {
  filtros?: Filtros;
  titulo?: "h1" | "h2";
}) {
  return (
    <div className="grid justify-items-center gap-3 px-4 py-16 text-center">
      <Titulo className="font-display text-h2">Esta publicação não está disponível</Titulo>
      <p className="max-w-md text-body text-muted-foreground">
        Ela pode ter saído da galeria ou o endereço pode estar incompleto.
      </p>
      <Link
        to="/resultados"
        search={filtros}
        className="inline-flex min-h-[48px] items-center rounded-full bg-foreground px-6 text-body font-medium text-background"
      >
        Ver todos os resultados
      </Link>
    </div>
  );
}
