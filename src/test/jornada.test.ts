import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codigoVisitante, marcarLink, registrarPasso, responderAviso } from "@/lib/jornada";
import { classificar, lerAviso, situacaoDoPedido } from "@/lib/youshop-aviso";

const beacon = vi.fn((_url: string, _body: Blob) => true);
const corpo = (n: number) =>
  new Promise<Record<string, unknown>>((ok) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(JSON.parse(String(leitor.result)) as Record<string, unknown>);
    leitor.readAsText(beacon.mock.calls[n]![1]);
  });
const LINK = "https://pay.youshop.com.br/EV2FJJ9T3RJUEEEU?utm_source=meta";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  beacon.mockClear();
  Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
  window.history.replaceState(null, "", "/produto/defrizante?utm_source=meta&utm_campaign=c1&email=a@b.com");
});
afterEach(() => window.history.replaceState(null, "", "/"));

describe("passos do cliente no navegador", () => {
  it("sem aceite não envia, não cria código e não mexe no link", () => {
    registrarPasso("view_item");
    responderAviso("nao");
    registrarPasso("add_to_cart");
    expect(beacon).not.toHaveBeenCalled();
    expect(codigoVisitante()).toBeNull();
    expect(marcarLink(LINK)).toBe(LINK);
  });

  it("com aceite envia só caminho, produto, valor e utm", async () => {
    responderAviso("sim");
    registrarPasso("view_item", { value: 60.9, items: [{ item_id: "VONIX-DEFRIZANTE" }], email: "a@b.com" });
    expect(await corpo(0)).toEqual({
      visitante: codigoVisitante(),
      tipo: "view_item",
      caminho: "/produto/defrizante",
      produto: "VONIX-DEFRIZANTE",
      valor: 60.9,
      utm: { utm_source: "meta", utm_campaign: "c1" },
    });
  });

  it("não registra painéis, páginas de afiliada nem evento fora da lista", () => {
    responderAviso("sim");
    registrarPasso("sign_up");
    for (const p of ["/painel", "/jornada", "/consultar-candidatura"]) {
      window.history.replaceState(null, "", p);
      registrarPasso("pagina");
    }
    expect(beacon).not.toHaveBeenCalled();
  });

  it("marca o utm_term sem apagar o do anúncio e sem repetir", () => {
    responderAviso("sim");
    const codigo = codigoVisitante()!;
    const um = marcarLink(`${LINK}&utm_term=feed`);
    expect(new URL(um).searchParams.get("utm_term")).toBe(`feed~vx_${codigo}`);
    expect(marcarLink(um)).toBe(um);
    expect(new URL(marcarLink(LINK)).searchParams.get("utm_term")).toBe(`vx_${codigo}`);
  });

  it("recusar depois de aceitar apaga o que foi guardado", async () => {
    responderAviso("sim");
    const codigo = codigoVisitante();
    responderAviso("nao");
    expect(await corpo(0)).toEqual({ visitante: codigo, apagar: true });
    expect(codigoVisitante()).toBeNull();
  });
});

describe("leitura do aviso da YouShop", () => {
  // Formato do exemplo do "Testar webhook" no guia oficial; comprador e utm inventados.
  const exemplo = {
    products: [{ code: "RPXZBVROUSNQPHSY", name: "Produto de teste", quantity: 1, unitPrice: "60.00" }],
    order: { code: "B1PW69OLBTCIMR24", status: "paid", amount: "60.00", paymentMethod: "pix" },
    customer: { name: "Pessoa Inventada", email: "pessoa@exemplo.com", document: "000.000.000-00", phone: "31900000000" },
    tracking: { utm_source: "meta", utm_term: "feed~vx_abcdefgh12345678" },
  };

  it("tira pedido, situação, itens, origem e código do visitante", () => {
    const a = lerAviso(exemplo)!;
    expect(a).toMatchObject({
      tipo: "pago",
      pedido: "B1PW69OLBTCIMR24",
      visitante: "abcdefgh12345678",
      valor: 60,
      forma: "pix",
      itens: [{ nome: "Produto de teste", quantidade: 1 }],
      utm: { utm_source: "meta", utm_term: "feed" },
      chaveComprador: "doc:00000000000",
    });
    const semComprador = JSON.stringify({ ...a, chaveComprador: null });
    expect(semComprador).not.toMatch(/Pessoa|exemplo\.com|31900000000/);
  });

  it("classifica os eventos da YouShop", () => {
    expect(classificar("Carrinho abandonado", "", "", false)).toBe("carrinho_abandonado");
    expect(classificar("Iniciou checkout", "", "", false)).toBe("checkout_iniciado");
    expect(classificar("", "waiting_payment", "pix", false)).toBe("pix_gerado");
    expect(classificar("order_pix_paid", "", "pix", false)).toBe("pago");
    expect(classificar("Rastreio atualizado", "paid", "pix", true)).toBe("rastreio");
    expect(classificar("", "canceled", "pix", false)).toBe("cancelado");
  });

  it("a situação não anda para trás", () => {
    expect(situacaoDoPedido("pago", "pix_gerado")).toBe("pago");
    expect(situacaoDoPedido("pix_gerado", "pago")).toBe("pago");
    expect(situacaoDoPedido(null, "rastreio")).toBe("pago");
    expect(situacaoDoPedido("pago", "cancelado")).toBe("cancelado");
  });
});
