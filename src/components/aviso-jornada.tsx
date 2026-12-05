import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { consentimento, enviarPendente, foraDaJornada, JORNADA_EVENT, registrarPasso, responderAviso, type Consentimento } from "@/lib/jornada";

function useConsentimento(): Consentimento | undefined {
  // undefined: ainda no servidor ou antes de ler o navegador (não mostra nada).
  const [valor, setValor] = useState<Consentimento | undefined>(undefined);
  useEffect(() => {
    const ler = () => setValor(consentimento());
    ler();
    window.addEventListener(JORNADA_EVENT, ler);
    return () => window.removeEventListener(JORNADA_EVENT, ler);
  }, []);
  return valor;
}

const botao = "inline-flex h-11 flex-1 items-center justify-center rounded-full border border-foreground px-5 text-small font-semibold";

/** Pergunta se pode registrar os passos. Aceitar e recusar têm o mesmo destaque. Também registra as páginas abertas. */
export function AvisoJornada() {
  const pathname = useLocation({ select: (l) => l.pathname });
  const valor = useConsentimento();

  const registrada = useRef("");
  useEffect(() => {
    if (valor === undefined) return;
    // Uma linha por página aberta, mesmo que a tela seja redesenhada.
    if (valor === "sim") {
      if (registrada.current === pathname) return;
      registrada.current = pathname;
    } else registrada.current = "";
    registrarPasso("pagina");
    if (valor === "sim") enviarPendente();
  }, [pathname, valor]);

  if (valor !== null || foraDaJornada(pathname)) return null;
  return (
    <div role="region" aria-label="Aviso de privacidade" className="fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-background p-4 shadow-lg">
      <div className="container-site flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-small">
          Podemos registrar seus passos nesta loja (páginas, produtos, carrinho e pagamento)? Se você digitar nome e WhatsApp no pagamento ou comprar, os passos ficam ligados a você.{" "}
          <Link to="/$page" params={{ page: "politica-de-privacidade" }} className="underline">Política de Privacidade</Link>
        </p>
        <div className="flex gap-2 md:w-72 md:shrink-0">
          <button type="button" onClick={() => responderAviso("nao")} className={botao}>Recusar</button>
          <button type="button" onClick={() => responderAviso("sim")} className={botao}>Aceitar</button>
        </div>
      </div>
    </div>
  );
}

/** Na Política de Privacidade: ver e mudar a escolha. */
export function EscolhaJornada() {
  const valor = useConsentimento();
  if (valor === undefined) return null;
  return (
    <div className="mt-8 rounded-2xl border border-border p-4">
      <p className="text-small">
        Registro dos seus passos neste aparelho: <strong>{valor === "sim" ? "aceito" : valor === "nao" ? "recusado" : "sem resposta"}</strong>. Recusar depois de aceitar apaga o que foi guardado com o seu código.
      </p>
      <div className="mt-3 flex max-w-sm gap-2">
        <button type="button" onClick={() => responderAviso("nao")} className={botao}>Recusar</button>
        <button type="button" onClick={() => responderAviso("sim")} className={botao}>Aceitar</button>
      </div>
    </div>
  );
}
