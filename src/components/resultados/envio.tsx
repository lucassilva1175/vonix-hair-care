import { linkEnvio } from "@/lib/resultados";
import { medir } from "@/lib/resultados-eventos";

/** Convite pelo WhatsApp da loja. O toque só abre a conversa: não autoriza nada. */
export function EnviarMaterial({
  tela,
  className = "",
  comAviso = true,
}: {
  tela: string;
  className?: string;
  comAviso?: boolean;
}) {
  return (
    <div className={className}>
      <a
        href={linkEnvio}
        target="_blank"
        rel="noreferrer"
        onClick={() => medir("envio_inicio", { tela })}
        className="inline-flex min-h-[44px] items-center text-body font-medium underline underline-offset-4"
      >
        Enviar minha foto ou vídeo
      </a>
      {comAviso && (
        <p className="text-small text-muted-foreground">
          A publicação depende de revisão e da sua autorização.
        </p>
      )}
    </div>
  );
}
