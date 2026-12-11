import { createFileRoute } from "@tanstack/react-router";
import { paginaDeRetorno as page } from "@/lib/loja-ligacoes.server";
import { seloTiktokVale, trocarCodigoTiktok } from "@/lib/tiktok-ads.server";

/**
 * Volta da autorização da conta de anúncios no TikTok. O TikTok devolve ?auth_code=...&state=<selo do painel>
 * pelo endereço cadastrado no app (vonixhaircosmeticos.com.br, que manda para cá). Aqui o código vira a chave
 * de leitura, guardada direto no banco. Nenhuma chave aparece na tela nem no log.
 */
export const Route = createFileRoute("/api/public/tiktok-ads/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const codigo = url.searchParams.get("auth_code") || url.searchParams.get("code");
        if (!codigo || !seloTiktokVale(url.searchParams.get("state") ?? ""))
          return page(
            "TikTok",
            "<h1>Link inválido ou vencido</h1><p>Abra o painel, vá em Integrações e clique em Conectar TikTok.</p>",
            400,
          );
        const r = await trocarCodigoTiktok(codigo);
        if (r.ok)
          return page(
            "TikTok conectado",
            '<h1>TikTok conectado</h1><p><a href="/jornada">Voltar ao painel</a></p>',
          );
        if (r.erro === "segredo")
          return page(
            "TikTok",
            "<h1>Falta a chave do app</h1><p>Cadastre TIKTOK_APP_SECRET nos Secrets do Lovable, publique o site e autorize de novo.</p>",
            500,
          );
        if (r.erro === "banco")
          return page(
            "TikTok",
            "<h1>Não consegui guardar a ligação</h1><p>Falta criar a tabela de supabase/bling.sql no banco da loja.</p>",
            500,
          );
        return page(
          "TikTok",
          `<h1>O TikTok recusou o código</h1><p>Motivo: <b>${r.motivo}</b>.</p><p>Ele vale uma hora e só uma vez. Clique em Conectar TikTok no painel de novo.</p>`,
          502,
        );
      },
    },
  },
});
