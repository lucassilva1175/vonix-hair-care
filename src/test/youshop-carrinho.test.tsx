import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getProduct, lineTotals } from "@/lib/store";
import { chaveCarrinho, ofertaDoCarrinho, useCartYouShopCheckout, youShopNoSite } from "@/lib/youshop";
import { YOUSHOP_CARRINHOS } from "@/lib/youshop-carrinhos";

vi.mock("@tanstack/react-router", () => ({ useLocation: () => "" }));

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

/** Monta a linha como o carrinho do site monta (preço e desconto de hoje). */
function linha(slug: string, variant: string, qty: number, offer?: "comp5") {
  const p = getProduct(slug);
  const v = p?.variants.find((x) => x.label === variant);
  if (!p || !v) throw new Error(`produto fora do site: ${slug} ${variant}`);
  const t = lineTotals(v.price, qty, offer, slug);
  return { slug, variant, qty, net: t.net, gross: t.gross, ...(offer ? { offer } : {}) };
}

const deChave = (chave: string) =>
  chave.split("+").map((parte) => {
    const [sv = "", q = "0"] = parte.split("*");
    const [slug = "", variant = ""] = sv.split("|");
    return linha(slug, variant, Number(q));
  });

describe("combinações da YouShop", () => {
  it("a chave não depende da ordem do carrinho", () => {
    const a = linha("progressiva-fio-de-luz", "1L", 1);
    const b = linha("shampoo-fio-de-luz-anti-residuo", "1L", 1);
    expect(chaveCarrinho([a, b])).toBe(chaveCarrinho([b, a]));
  });

  it("toda combinação usa produto, tamanho e preço que estão no site hoje", () => {
    const chaves = Object.keys(YOUSHOP_CARRINHOS);
    expect(chaves.length).toBeGreaterThanOrEqual(201);
    for (const chave of chaves) {
      const linhas = deChave(chave);
      const total = Math.round(linhas.reduce((s, l) => s + l.net, 0) * 100);
      expect({ chave, total }).toEqual({ chave, total: YOUSHOP_CARRINHOS[chave]?.priceCents });
      expect(ofertaDoCarrinho(linhas)?.code).toBe(YOUSHOP_CARRINHOS[chave]?.code);
    }
  });

  it("carrinho de 2 produtos com link vai para a YouShop", () => {
    expect(youShopNoSite.ligada).toBe(true);
    const linhas = [linha("progressiva-fio-de-luz", "1L", 1), linha("shampoo-fio-de-luz-anti-residuo", "1L", 1)];
    const { result } = renderHook(() => useCartYouShopCheckout(linhas, true));
    const esperado = YOUSHOP_CARRINHOS[chaveCarrinho(linhas)]?.code ?? "nada";
    expect(result.current).toMatch(new RegExp(`^https://pay\\.youshop\\.com\\.br/${esperado}`));
  });

  it("2 unidades do mesmo produto vão para a YouShop", () => {
    const linhas = [linha("perfume-capilar-vonix-rubi", "60ml", 2)];
    expect(ofertaDoCarrinho(linhas)).toBeDefined();
    expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toContain("pay.youshop.com.br");
  });

  it("3 unidades do mesmo produto ficam na Appmax", () => {
    const linhas = [linha("perfume-capilar-vonix-rubi", "60ml", 3)];
    expect(ofertaDoCarrinho(linhas)).toBeUndefined();
    expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toBeUndefined();
  });

  it("carrinho sem combinação criada fica na Appmax", () => {
    const linhas = [linha("progressiva-fio-de-luz", "1L", 1), linha("shampoo-fio-de-luz-anti-residuo", "1L", 1), linha("mascara-efeito-teia-desmaia-cabelo", "1Kg", 1), linha("defrizante", "300ml", 1)];
    expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toBeUndefined();
  });

  it("linha com desconto do combo (complemento 5%) fica na Appmax", () => {
    const linhas = [linha("progressiva-fio-de-luz", "1L", 1), linha("shampoo-fio-de-luz-anti-residuo", "1L", 1, "comp5")];
    expect(ofertaDoCarrinho(linhas)).toBeUndefined();
    expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toBeUndefined();
  });

  it("os 2 combos prontos da vitrine saem pela YouShop, sozinhos e com 1 unidade", () => {
    for (const slug of ["combo-fio-de-luz-shampoo-anti-residuo", "combo-botox-vonix-anti-residuo"]) {
      const combo = linha(slug, "Combo", 1);
      expect(combo.net, slug).toBe(235.9);
      expect(ofertaDoCarrinho([combo])?.priceCents, slug).toBe(23590);
      expect(renderHook(() => useCartYouShopCheckout([combo], true)).result.current, slug).toContain("pay.youshop.com.br");
      expect(ofertaDoCarrinho([linha(slug, "Combo", 2)]), slug).toBeUndefined();
      expect(ofertaDoCarrinho([combo, linha("defrizante", "300ml", 1)]), slug).toBeUndefined();
    }
  });

  it("combo que não está na vitrine continua na Appmax, mesmo com oferta de preço igual", () => {
    for (const slug of ["combo-fio-de-luz-completo", "combo-botox-line-shampoo", "combo-diamond-shampoo-anti-residuo"])
      expect(ofertaDoCarrinho([linha(slug, "Combo", 1)]), slug).toBeUndefined();
  });

  it("preço diferente do link (promoção ou mudança de preço) fica na Appmax", () => {
    const linhas = [linha("progressiva-fio-de-luz", "1L", 1), { ...linha("shampoo-fio-de-luz-anti-residuo", "1L", 1), net: 60, gross: 60 }];
    expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toBeUndefined();
  });

  it("quem veio de afiliada fica na Appmax", () => {
    localStorage.setItem("vonix-ref", JSON.stringify({ ref: "teste", until: Date.now() + 86_400_000 }));
    const linhas = [linha("progressiva-fio-de-luz", "1L", 1), linha("shampoo-fio-de-luz-anti-residuo", "1L", 1)];
    expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toBeUndefined();
  });

  it("com a chave desligada, combinação também fica na Appmax", () => {
    youShopNoSite.ligada = false;
    try {
      const linhas = [linha("progressiva-fio-de-luz", "1L", 1), linha("shampoo-fio-de-luz-anti-residuo", "1L", 1)];
      expect(renderHook(() => useCartYouShopCheckout(linhas, true)).result.current).toBeUndefined();
    } finally {
      youShopNoSite.ligada = true;
    }
  });
});
