import { afterEach, describe, expect, it, vi } from "vitest";
import { lerGastoMeta, lerGastoTotalMeta, limparGastoLembrado } from "@/lib/meta-gasto.server";

const AGORA = Date.parse("2026-12-05T12:00:00Z");
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  limparGastoLembrado();
});

function ligar(conta = "act_123456789") {
  vi.stubEnv("META_ADS_TOKEN", "chave-de-teste");
  vi.stubEnv("META_AD_ACCOUNT_ID", conta);
}

describe("gasto lido da Meta", () => {
  it("sem os Secrets não chama ninguém", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await lerGastoMeta(7, AGORA)).toEqual({ gasto: null, aviso: "" });
    expect(f).not.toHaveBeenCalled();
  });

  it("soma por anúncio, segue a próxima página, guarda a resposta e não põe a chave no endereço", async () => {
    ligar();
    const urls: string[] = [];
    const f = vi.fn(async (url: string, init: RequestInit) => {
      urls.push(url);
      expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer chave-de-teste");
      const corpo = urls.length === 1 ? { data: [{ ad_name: "video", spend: "10.10" }], paging: { next: "https://graph.facebook.com/proxima" } } : { data: [{ ad_name: "video", spend: "5.20" }, { ad_name: "foto", spend: "1" }] };
      return new Response(JSON.stringify(url.includes("level=account") ? { data: [] } : corpo));
    });
    vi.stubGlobal("fetch", f);
    const r = await lerGastoMeta(7, AGORA);
    expect(r.gasto).toMatchObject({ total: 16.3, porAnuncio: { video: 15.3, foto: 1 } });
    expect(urls[0]).toContain("/v27.0/act_123456789/insights");
    expect(decodeURIComponent(urls[0]!)).toContain('"since":"2026-11-29","until":"2026-12-05"');
    expect(urls.join()).not.toContain("chave-de-teste");
    await lerGastoMeta(7, AGORA + 60_000);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("lista cada anúncio com situação e usa o total da conta", async () => {
    ligar();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const dados = url.includes("/ads?")
          ? [{ id: "11", effective_status: "ACTIVE" }]
          : url.includes("level=account")
            ? [{ spend: "20" }]
            : [{ ad_id: "11", ad_name: "video", campaign_name: "c", spend: "15.5", impressions: "900" }];
        return new Response(JSON.stringify({ data: dados }));
      }),
    );
    const r = await lerGastoMeta(7, AGORA);
    expect(r.gasto?.total).toBe(20);
    expect(r.gasto?.anuncios).toEqual([{ id: "11", nome: "video", campanha: "c", situacao: "ACTIVE", gasto: 15.5, impressoes: 900, cliques: null }]);
  });

  it("recusa a conta que não é da Vonix e avisa quando a Meta nega", async () => {
    ligar("274685547248682");
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { code: 190, message: "Sem permissão para chave-de-teste e " + "A1".repeat(40) } }), { status: 401 }));
    vi.stubGlobal("fetch", f);
    expect((await lerGastoMeta(7, AGORA)).aviso).toContain("não é o da Vonix");
    expect(f).not.toHaveBeenCalled();
    ligar();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await lerGastoMeta(7, AGORA);
    expect(r).toMatchObject({ gasto: null, aviso: expect.stringContaining("A Meta não respondeu o gasto (código 190)") });
    expect(r.aviso).toContain("A Meta disse: Sem permissão para … e …");
    expect(r.aviso).not.toContain("chave-de-teste");
  });
});

describe("total já gasto na Meta", () => {
  it("pede o período máximo da conta, guarda a resposta e não põe a chave no endereço", async () => {
    ligar();
    const urls: string[] = [];
    const f = vi.fn(async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify({ data: [{ spend: "3675.16" }] }));
    });
    vi.stubGlobal("fetch", f);
    expect(await lerGastoTotalMeta(AGORA)).toBe(3675.16);
    expect(await lerGastoTotalMeta(AGORA + 60_000)).toBe(3675.16);
    expect(f).toHaveBeenCalledTimes(1);
    expect(urls[0]).toContain("date_preset=maximum");
    expect(urls[0]).not.toContain("chave-de-teste");
  });

  it("devolve vazio, e não zero, quando a Meta nega", async () => {
    ligar();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    expect(await lerGastoTotalMeta(AGORA)).toBeNull();
  });
});
