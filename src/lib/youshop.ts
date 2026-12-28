import { useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getRef, normalizeRef } from "@/lib/affiliate-ref";
import { appmaxNoSite } from "@/lib/appmax-no-site";
import { JORNADA_EVENT, marcarLink } from "@/lib/jornada";
import { YOUSHOP_CARRINHOS } from "@/lib/youshop-carrinhos";

const CAMPAIGN_KEY = "vonix-youshop-campaign";

/**
 * Decisão do dono (01/12/2026): o botão Comprar (página do produto, vitrines e combos) leva primeiro ao carrinho do site,
 * com frete, ofertinhas e cupom visíveis, e só do carrinho o cliente segue para pagar na YouShop.
 * Para voltar ao atalho direto (produto de 1 unidade vai direto para a YouShop), troque para true.
 */
export const DIRECT_BUY_FROM_PRODUCT = false;

/**
 * Decisão do dono (04/12/2026): a YouShop saiu do site. Religada a pedido do dono (23/12/2026): o carrinho que tem link
 * pronto na YouShop (1 unidade, ou uma das combinações de youshop-carrinhos.ts) paga lá; o resto continua na Appmax.
 * Com a chave desligada, nenhum botão, sacola, carrinho ou checkout leva para pay.youshop.
 */
export const youShopNoSite = { ligada: true };

function campaignFrom(search: string): URLSearchParams {
  const campaign = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(search)) {
    if (key.startsWith("utm_") && value && !campaign.has(key)) {
      campaign.set(key, value);
    }
  }
  return campaign;
}

export function rememberYouShopCampaign(search: string): void {
  const campaign = campaignFrom(search).toString();
  if (!campaign) return;
  try {
    sessionStorage.setItem(CAMPAIGN_KEY, campaign);
  } catch {
    // The current URL can still supply the campaign when storage is unavailable.
  }
}

/**
 * Para a saída automática do /checkout: ela dispara antes de a origem guardada na aba ser lida pela tela,
 * então a origem é conferida de novo na hora de sair.
 */
export function comOrigemGuardada(href: string): string {
  const url = new URL(href);
  if (campaignFrom(url.search).size) return href;
  try {
    campaignFrom(sessionStorage.getItem(CAMPAIGN_KEY) ?? "").forEach((v, k) => url.searchParams.set(k, v));
  } catch {
    return href;
  }
  return url.href;
}

export type YouShopOffer = { code: string; priceCents: number };

// Official offer links verified against the YouShop catalog.
const YOUSHOP_OFFERS: Readonly<
  Partial<Record<string, Readonly<Partial<Record<string, YouShopOffer>>>>>
> = {
  "ampola-de-hidratacao-mousse-flash": {
    "18ml": { code: "1KHF5WDSOGP2AG4O", priceCents: 6890 },
  },
  "botox-line": {
    "1Kg": { code: "SLNGCFMJO4ECD13J", priceCents: 17490 },
  },
  "botox-line-matizador": {
    "1Kg": { code: "ZE4MIBFIBP8JT0JN", priceCents: 17990 },
  },
  "botox-vonix": {
    "1Kg": { code: "QGMEUFLC4GYFB04Q", priceCents: 17390 },
  },
  "botox-vonix-matizador": {
    "1Kg": { code: "G1M1PYWDZZYHA9VH", priceCents: 18790 },
  },
  "combo-botox-line-shampoo": {
    "Combo": { code: "T6C2BO9VI5OIFIC1", priceCents: 20351 },
  },
  "combo-botox-vonix-anti-residuo": {
    "Combo": { code: "OZSJEOD8DD6FKHLI", priceCents: 24390 },
  },
  "combo-botox-vonix-nutri-repair": {
    "Combo": { code: "UGCZWRQ0EIEEJJVR", priceCents: 24390 },
  },
  "combo-botox-vonix-shampoo": {
    "Combo": { code: "BZKW737HOQOHHNGJ", priceCents: 20921 },
  },
  "combo-diamond-defrizante": {
    "Combo": { code: "VWVIDXK41IFTDSWL", priceCents: 25852 },
  },
  "combo-diamond-shampoo-anti-residuo": {
    "Combo": { code: "8UUT2ILWWQPDDQWJ", priceCents: 20066 },
  },
  "combo-finalizacao-serum": {
    "Combo": { code: "PW7JHJUXHJHO3PTY", priceCents: 21672 },
  },
  "combo-fio-de-luz-completo": {
    "Combo": { code: "ODHPD5GUZL3O4OV0", priceCents: 29790 },
  },
  "combo-fio-de-luz-serum": {
    "Combo": { code: "DV9YVOJSM1IZLGCN", priceCents: 29747 },
  },
  "combo-fio-de-luz-shampoo-anti-residuo": {
    "Combo": { code: "9FYT8MBGSKLI6WNM", priceCents: 24390 },
  },
  "combo-lift-em-gel-serum": {
    "Combo": { code: "SJ1IF774XBQLIQ4U", priceCents: 29747 },
  },
  "combo-lift-em-gel-shampoo": {
    "Combo": { code: "PG0RYMULAO44O5WP", priceCents: 21396 },
  },
  "combo-queratina-em-massa-shampoo": {
    "Combo": { code: "TZZTDGYX11RZY12M", priceCents: 16390 },
  },
  "combo-selagem-diamond-shampoo": {
    "Combo": { code: "M6XCLTBGJZHCQZHD", priceCents: 21396 },
  },
  "combo-sos-queratina-cistina": {
    "Combo": { code: "JKU7SBPIPJOHUQJG", priceCents: 21790 },
  },
  "combo-sos-reconstrutor": {
    "Combo": { code: "G86VM5YJ694LDILS", priceCents: 27562 },
  },
  "combo-sos-shampoo": {
    "Combo": { code: "L8YFCK8YBJILPM8B", priceCents: 20826 },
  },
  "combo-special-matizadora-reparador": {
    "Combo": { code: "S7QSENMTLYEW7LPI", priceCents: 28132 },
  },
  "combo-special-matizadora-shampoo": {
    "Combo": { code: "T7NBA5DFMJX5SKP5", priceCents: 21396 },
  },
  "combo-teia-anabolizante-shampoo": {
    "Combo": { code: "MQSSAOBCGR1GNISZ", priceCents: 18190 },
  },
  "combo-teia-coco-nutri-shampoo": {
    "Combo": { code: "TFGSKDKBWYPLSEEV", priceCents: 18190 },
  },
  "combo-trio-shampoos-hidratantes": {
    "Combo": { code: "3DKOCK2POWMBPJFX", priceCents: 21007 },
  },
  "defrizante": {
    "1L": { code: "SEIT8PIYCTGYDSHV", priceCents: 9590 },
    "300ml": { code: "EV2FJJ9T3RJUEEEU", priceCents: 6890 },
  },
  "kit-matizador-shampoo-e-mascara": {
    "Kit": { code: "LWF1IR4RCS6CEXF7", priceCents: 7890 },
  },
  "mascara-efeito-teia-anabolizante": {
    "1Kg": { code: "UX8KYMLOLB67EMPA", priceCents: 11390 },
  },
  "mascara-efeito-teia-coco-nutri": {
    "1Kg": { code: "5CZB6VTYDFDUFBA2", priceCents: 11390 },
  },
  "mascara-efeito-teia-desmaia-cabelo": {
    "1Kg": { code: "PENQHPAIY6AJWI8A", priceCents: 11390 },
  },
  "mascara-efeito-teia-tomba-cabelo": {
    "1Kg": { code: "COBHKJY7BZXDBMH7", priceCents: 11390 },
  },
  "mascara-hidratacao-lanolina-karite": {
    "960g": { code: "XVGEKR1W9Q8MWXHI", priceCents: 11390 },
  },
  "mascara-hidratante-argan-cartamo-coco": {
    "1Kg": { code: "BJTWW5F4NDIZSYV1", priceCents: 11390 },
  },
  "mascara-reparacao-nutri-repair": {
    "1Kg": { code: "9QWKOZ2JUATZP3QB", priceCents: 11390 },
  },
  "mousse-flash": {
    "500ml": { code: "8EXHOXYFGWCHWX7R", priceCents: 10390 },
  },
  "progressiva-diamond": {
    "1L": { code: "ODAJY3QAKI3PKOB6", priceCents: 17290 },
  },
  "progressiva-fio-de-luz": {
    "1L": { code: "04W3W4NPON34NRRK", priceCents: 17990 },
  },
  "progressiva-lift-em-gel": {
    "1L": { code: "EBEUQZVCOCGVLKTE", priceCents: 17390 },
  },
  "progressiva-vonix-special-matizadora": {
    "1L": { code: "H38CBPNH3OLVCATP", priceCents: 18690 },
  },
  "queratina-com-cistina-molecular": {
    "35ml": { code: "LBG53KWPDEFROLGP", priceCents: 6890 },
  },
  "queratina-em-gel": {
    "500ml": { code: "ADJDHPMGRWNHGGCN", priceCents: 7890 },
  },
  "queratina-em-massa": {
    "500g": { code: "ISGZRMVPPCWQWPIF", priceCents: 7890 },
  },
  "reparador-de-pontas": {
    "60ml": { code: "RPWCIXDLCEA6CMU4", priceCents: 7890 },
  },
  "selagem-termica-diamond": {
    "1 L": { code: "MO1TIBBRLDYRFS1J", priceCents: 15390 },
  },
  "serum-argan": {
    "60ml": { code: "N75NJXGTR6UO5IKT", priceCents: 9590 },
  },
  "shampoo-diamond-anti-residuo": {
    "1L": { code: "U8QX2HGIIEFJEC1O", priceCents: 7890 },
  },
  "shampoo-fio-de-luz-anti-residuo": {
    "1L": { code: "JRUIQARE7OKVMXCZ", priceCents: 7890 },
  },
  "shampoo-hidratante-anabolizante-capilar": {
    "1L": { code: "5GCOEIRNASZTYYE8", priceCents: 7890 },
  },
  "shampoo-hidratante-dep-toc": {
    "1L": { code: "6DRKGNXOFSYAZWBX", priceCents: 7890 },
  },
  "shampoo-hidratante-desmaia-cabelo": {
    "1L": { code: "ILRCURHEKY1QDRXV", priceCents: 7890 },
  },
  "sos-reconstrutor-capilar": {
    "1000ml": { code: "THKAVDTTR6Y37M2T", priceCents: 17990 },
  },
};

/**
 * Combos prontos que saem pela YouShop (pedido do dono, 26/12/2026). O link é o da oferta do próprio combo, que precisa estar
 * com o preço do site já com os 5% (R$ 243,90): antes de publicar, confira o preço no painel da YouShop.
 * Só vale o combo sozinho no carrinho, 1 unidade. Os outros combos não estão na vitrine e continuam na Appmax.
 */
const COMBOS_NA_YOUSHOP: ReadonlySet<string> = new Set(["combo-fio-de-luz-shampoo-anti-residuo", "combo-botox-vonix-anti-residuo"]);

/** Sem a Appmax, estes combos também precisam pagar na YouShop (ofertas ativas, conferidas em 28/12/2026). Fora: os com formol e o SOS Queratina (link quebrado). */
const COMBOS_SEM_APPMAX: ReadonlySet<string> = new Set([
  "combo-fio-de-luz-completo", "combo-fio-de-luz-serum", "combo-lift-em-gel-shampoo", "combo-lift-em-gel-serum",
  "combo-special-matizadora-shampoo", "combo-special-matizadora-reparador", "combo-botox-vonix-nutri-repair",
  "combo-teia-coco-nutri-shampoo", "combo-teia-anabolizante-shampoo", "combo-queratina-em-massa-shampoo", "combo-finalizacao-serum",
]);

type LinhaCarrinho = { slug: string; variant: string; net: number; qty: number; gross?: number; offer?: string | undefined };

/** Chave do carrinho para youshop-carrinhos.ts: "slug|variante*qtd", em ordem, unidos por "+". */
export function chaveCarrinho(lines: readonly Pick<LinhaCarrinho, "slug" | "variant" | "qty">[]): string {
  return lines
    .map((l) => `${l.slug}|${l.variant}*${l.qty}`)
    .sort()
    .join("+");
}

/**
 * Link da YouShop para o carrinho inteiro, ou nada (o carrinho segue para a Appmax).
 * Linha com oferta ou desconto (complemento, promoção) não tem link igual na YouShop, menos os combos de COMBOS_NA_YOUSHOP.
 */
export function ofertaDoCarrinho(lines: readonly LinhaCarrinho[]): YouShopOffer | undefined {
  const comboPronto = (l: LinhaCarrinho) => lines.length === 1 && l.qty === 1 && (COMBOS_NA_YOUSHOP.has(l.slug) || (!appmaxNoSite.ligada && COMBOS_SEM_APPMAX.has(l.slug)));
  if (!lines.length || lines.some((l) => l.offer || (l.gross !== undefined && l.net < l.gross && !comboPronto(l)))) return undefined;
  const chaves = new Set(lines.map((l) => `${l.slug}|${l.variant}`));
  if (chaves.size !== lines.length) return undefined;
  const combinacao = YOUSHOP_CARRINHOS[chaveCarrinho(lines)];
  if (combinacao) return combinacao;
  const [unica] = lines;
  return lines.length === 1 && unica && unica.qty === 1 ? YOUSHOP_OFFERS[unica.slug]?.[unica.variant] : undefined;
}

/** O carrinho inteiro tem link na YouShop pelo mesmo preço? */
export function temLinkPronto(lines: readonly LinhaCarrinho[]): boolean {
  const oferta = ofertaDoCarrinho(lines);
  return !!oferta && oferta.priceCents === Math.round(lines.reduce((s, l) => s + l.net, 0) * 100);
}

/** Carrinho com link pronto na YouShop (1 unidade ou uma combinação criada): o /checkout sai para lá. Mesma regra no carrinho, na sacola e no checkout. */
export function useCartYouShopCheckout(lines: readonly LinhaCarrinho[], ready: boolean): string | undefined {
  const total = Math.round(lines.reduce((s, l) => s + l.net, 0) * 100);
  return useYouShopLink(ofertaDoCarrinho(lines), total, ready && !(appmaxNoSite.ligada && getRef()));
}

export function useYouShopCheckout(
  slug: string,
  label: string,
  price: number,
  canBuyDirectly: boolean,
): string | undefined {
  return useYouShopLink(YOUSHOP_OFFERS[slug]?.[label], Math.round(price * 100), canBuyDirectly);
}

function useYouShopLink(offer: YouShopOffer | undefined, priceCents: number, canBuyDirectly: boolean): string | undefined {
  const search = useLocation({ select: (location) => location.searchStr });
  const [savedCampaign, setSavedCampaign] = useState("");
  const [hasAffiliate, setHasAffiliate] = useState(false);
  // O aceite do aviso muda o link: redesenha quando a pessoa responde e depois de ler o navegador.
  const [jornada, setJornada] = useState(0);
  useEffect(() => {
    const redesenhar = () => setJornada((n) => n + 1);
    redesenhar();
    window.addEventListener(JORNADA_EVENT, redesenhar);
    return () => window.removeEventListener(JORNADA_EVENT, redesenhar);
  }, []);
  useEffect(() => {
    setHasAffiliate(Boolean(getRef()));
    try {
      setSavedCampaign(sessionStorage.getItem(CAMPAIGN_KEY) ?? "");
    } catch {
      setSavedCampaign("");
    }
  }, [search]);

  if (!youShopNoSite.ligada || !canBuyDirectly || !offer || offer.priceCents !== priceCents) return;
  // Link de afiliada do site só segura na Appmax; sem ela, a compra vai para a YouShop do mesmo jeito.
  if (appmaxNoSite.ligada && (hasAffiliate || normalizeRef(new URLSearchParams(search).get("ref")))) return;

  const checkout = new URL(offer.code, "https://pay.youshop.com.br/");
  const campaign = campaignFrom(search);
  checkout.search = (campaign.size ? campaign : campaignFrom(savedCampaign)).toString();
  return jornada ? marcarLink(checkout.href) : checkout.href;
}
