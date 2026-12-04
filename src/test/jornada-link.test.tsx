import { renderHook, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { codigoVisitante, responderAviso } from "@/lib/jornada";
import { comOrigemGuardada, rememberYouShopCampaign, useCartYouShopCheckout, useYouShopCheckout, youShopNoSite } from "@/lib/youshop";

// A pessoa já saiu da página de chegada: a URL atual não tem mais utm_.
vi.mock("@tanstack/react-router", () => ({ useLocation: () => "" }));

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const link = () => renderHook(() => useYouShopCheckout("defrizante", "300ml", 60.9, true));
const anuncio = "?utm_source=meta&utm_medium=pago&utm_campaign=c1&utm_content=a1&utm_term=publico";

describe("YouShop fora do site", () => {
  it("com a chave desligada, nem a compra de 1 unidade ganha link para fora", () => {
    expect(youShopNoSite.ligada).toBe(false);
    expect(link().result.current).toBeUndefined();
    const carrinho = renderHook(() => useCartYouShopCheckout([{ slug: "defrizante", variant: "300ml", net: 60.9, qty: 1 }], true));
    expect(carrinho.result.current).toBeUndefined();
  });
});

// O caminho antigo continua testado, caso o dono mande religar.
describe("origem do anúncio até o link de pagamento", () => {
  beforeAll(() => { youShopNoSite.ligada = true; });
  afterAll(() => { youShopNoSite.ligada = false; });
  it("leva as utm da chegada, mesmo sem aceite", async () => {
    rememberYouShopCampaign(anuncio);
    const { result } = link();
    await waitFor(() => expect(result.current).toContain("utm_campaign=c1"));
    expect(Object.fromEntries(new URL(result.current!).searchParams)).toEqual({ utm_source: "meta", utm_medium: "pago", utm_campaign: "c1", utm_content: "a1", utm_term: "publico" });
  });

  it("com aceite, o código vai na frente do utm_term", async () => {
    rememberYouShopCampaign(anuncio);
    responderAviso("sim");
    const { result } = link();
    await waitFor(() => expect(result.current).toContain("utm_term=vx_"));
    expect(new URL(result.current!).searchParams.get("utm_term")).toBe(`vx_${codigoVisitante()}~publico`);
  });

  it("saída automática do checkout: recupera a origem guardada quando o link ainda vem sem ela", () => {
    const seco = "https://pay.youshop.com.br/ABC";
    expect(comOrigemGuardada(seco)).toBe(seco);
    rememberYouShopCampaign(anuncio);
    expect(new URL(comOrigemGuardada(seco)).searchParams.get("utm_campaign")).toBe("c1");
    expect(comOrigemGuardada(`${seco}?utm_source=novo`)).toBe(`${seco}?utm_source=novo`);
  });
});
