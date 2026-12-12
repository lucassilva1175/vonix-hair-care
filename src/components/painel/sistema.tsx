import type { LeituraGa4 } from "@/lib/analytics-ga4.server";
import type { GastoMeta } from "@/lib/meta-gasto.server";
import type { Ligacoes } from "@/lib/painel-integracoes.server";
import type { Painel } from "@/lib/painel-metricas";
import type { GastoTiktok } from "@/lib/tiktok-ads.server";
import { Bloco, botao, campo, fraco, hora, Numero } from "./pecas";

type Estado = "ok" | "erro" | "parte" | "nao" | "exemplo";
const SELO: Record<Estado, [string, string]> = {
  ok: ["Conectado", "bg-[#39ff9f]/20 text-[#39ff9f]"],
  erro: ["Com erro", "bg-[#ff6b81]/20 text-[#ffc2cb]"],
  parte: ["No site, sem leitura no painel", "bg-[#22d3ee]/20 text-[#b6f4ff]"],
  nao: ["Não conectado", "bg-white/10 text-white/65"],
  exemplo: ["Exemplo: nada conectado", "bg-[#ff9a3c]/20 text-[#ffd0a3]"],
};

export function Integracoes({
  painel,
  meta,
  aviso,
  lido,
  demo,
  ligacoes,
  blingAutorizar,
  ga4,
  tiktok = null,
  tiktokAviso = "",
  tiktokAutorizar = "",
}: {
  ga4?: LeituraGa4 | undefined;
  ligacoes?: Ligacoes | undefined;
  blingAutorizar?: string | undefined;
  painel: Painel;
  meta: GastoMeta | null;
  aviso: string;
  tiktok?: GastoTiktok | null;
  tiktokAviso?: string;
  tiktokAutorizar?: string | undefined;
  lido: string;
  demo: boolean;
}) {
  const ultimo =
    [...painel.pagos, ...painel.pendentes]
      .map((v) => v.quando)
      .sort()
      .at(-1) ?? "";
  const registro = painel.eventos[0]?.quando ?? "";
  const lista: [string, Estado, string][] = [
    [
      "Meta Ads",
      meta ? "ok" : aviso ? "erro" : "nao",
      meta
        ? `Leitura de gasto da conta BM- Vonix Hair. Última leitura do painel: ${lido}.`
        : aviso || "Falta a chave de leitura nos Secrets da loja.",
    ],
    [
      "Appmax (pagamentos)",
      ultimo ? "ok" : "parte",
      ultimo
        ? `Último pedido recebido no período: ${hora(ultimo)}.`
        : "Nenhum pedido no período para confirmar.",
    ],
    [
      "Registro de visitas (banco da loja)",
      registro ? "ok" : "parte",
      registro ? `Último registro: ${hora(registro)}.` : "Sem registro no período.",
    ],
    [
      "Pixel e API de Conversões",
      ligacoes?.capi.estado ?? "parte",
      ligacoes?.capi.texto ??
        "Instalados na loja; o painel não confere a entrega. Veja no Gerenciador de Eventos.",
    ],
    [
      "Melhor Envio",
      ligacoes?.melhorEnvio.estado ?? "parte",
      ligacoes?.melhorEnvio.texto ?? "Usado no frete e na etiqueta.",
    ],
    [
      "Bling",
      ligacoes?.bling.estado ?? "nao",
      ligacoes?.bling.texto ?? "Precisa de autorização oficial.",
    ],
    [
      "Avisos por e-mail",
      ligacoes?.email.estado ?? "nao",
      ligacoes?.email.texto ?? "Sem leitura.",
    ],
    ["Total Express", "nao", "Aguardando o usuário e a senha da API."],
    ["YouShop", "nao", "Desligada na loja."],
    ["Google Ads", "nao", "Precisa de conta e autorização oficial."],
    [
      "TikTok Ads",
      tiktok ? "ok" : tiktokAviso ? "erro" : "nao",
      tiktok
        ? `Leitura de gasto${tiktok.conta ? ` da conta ${tiktok.conta}` : ""}${tiktok.loja ? ", com as campanhas da TikTok Shop" : ""}. Última leitura do painel: ${lido}.`
        : tiktokAviso ||
          (tiktokAutorizar
            ? "Falta só autorizar a conta de anúncios."
            : "Falta TIKTOK_APP_SECRET nos Secrets da loja."),
    ],
    ["Google Analytics 4", ga4?.estado ?? "nao", ga4?.texto ?? "Precisa de autorização de leitura."],
    // Os pedidos destes marketplaces chegam pelo Bling.
    ...(["TikTok Shop", "Shopee", "Mercado Livre"] as const).map((nome): [string, Estado, string] => [
      nome,
      ligacoes?.lojas?.[nome]?.estado ?? "nao",
      ligacoes?.lojas?.[nome]?.texto ?? "Os pedidos chegam pelo Bling.",
    ]),
    ["Webhooks e APIs próprias", "nao", "Nenhum configurado pelo painel."],
  ];
  return (
    <Bloco
      titulo="Integrações"
      ajuda="Só aparece como conectado o que o painel realmente consegue ler."
    >
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map(([nome, estado, texto]) => {
          const [rotulo, cor] = SELO[demo ? "exemplo" : estado];
          return (
            <li
              key={nome}
              className="grid content-start gap-2 rounded-2xl border border-white/10 bg-black/30 p-4 transition hover:border-[#22d3ee]"
            >
              <strong>{nome}</strong>
              <span
                className={`justify-self-start rounded-full px-3 py-1 text-small font-semibold ${cor}`}
              >
                {rotulo}
              </span>
              {!demo && <span className={`break-words text-small ${fraco}`}>{texto}</span>}
              {!demo && nome === "Bling" && blingAutorizar && (
                <a className={`justify-self-start ${botao}`} href={blingAutorizar}>
                  Conectar Bling
                </a>
              )}
              {!demo && nome === "TikTok Ads" && tiktokAutorizar && (
                <a className={`justify-self-start ${botao}`} href={tiktokAutorizar}>
                  Conectar TikTok
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </Bloco>
  );
}

export function Uso({ painel, cortado }: { painel: Painel; cortado: boolean }) {
  return (
    <Bloco titulo="Uso e limites" ajuda="O que o painel leu para montar estes números.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero
          titulo="Passos lidos"
          valor={painel.registros.passos}
          nota="este período e o anterior"
        />
        <Numero titulo="Pedidos lidos" valor={painel.registros.pedidos} />
        <Numero
          titulo="Limite por leitura"
          valor="20.000"
          nota={cortado ? "atingido: reduza o período" : "dentro do limite"}
          tom={cortado ? "ruim" : "bom"}
        />
        <Numero titulo="Guarda dos dados" valor="90 dias" />
      </div>
      <p className={`mt-3 text-small ${fraco}`}>
        A tela se atualiza a cada 30 segundos enquanto está aberta. O gasto da Meta e do TikTok é
        relido a cada 5 minutos. A entrada vale 30 dias neste aparelho.
      </p>
    </Bloco>
  );
}

export function Configuracoes({
  nome,
  salvarNome,
  som,
  mudarSom,
  contar,
  mudarContar,
  demo,
}: {
  nome: string;
  salvarNome: (n: string) => void;
  som: boolean;
  mudarSom: () => void;
  contar: boolean;
  mudarContar: (v: boolean) => void;
  demo: boolean;
}) {
  return (
    <Bloco titulo="Configurações" ajuda="Valem só neste aparelho.">
      <div className="grid max-w-md gap-4">
        <label className="grid gap-1 text-small">
          Seu nome na saudação
          <input
            value={nome}
            maxLength={30}
            onChange={(e) => salvarNome(e.target.value)}
            className={campo}
          />
        </label>
        <button
          type="button"
          aria-pressed={som}
          onClick={mudarSom}
          className={`${botao} justify-self-start`}
        >
          Som de venda: {som ? "ligado" : "desligado"}
        </button>
        {!demo && (
          <label className="flex items-center gap-2 text-small">
            <input
              type="checkbox"
              checked={contar}
              onChange={(e) => mudarContar(e.target.checked)}
            />
            Contar as visitas deste aparelho nos números
          </label>
        )}
        <p className={`text-small ${fraco}`}>
          Passos na loja: só de quem aceita o aviso de privacidade. Nome e WhatsApp aparecem em
          Recuperar vendas e na Jornada do cliente. O painel nunca mostra CPF nem endereço.
        </p>
      </div>
    </Bloco>
  );
}
