import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { codigoVisitante, responderAviso } from "@/lib/jornada";
import { comOrigemGuardada, rememberYouShopCampaign, useYouShopCheckout } from "@/lib/youshop";

// A pessoa já saiu da página de chegada: a URL atual não tem mais utm_.
vi.mock("@tanstack/react-router", () => ({ useLocation: () => "" }));

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const link = () => renderHook(() => useYouShopCheckout("defrizante", "300ml", 60.9, true));
const anuncio = "?utm_source=meta&utm_medium=pago&utm_campaign=c1&utm_content=a1&utm_term=publico";

describe("origem do anúncio até o link de pagamento", () => {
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
