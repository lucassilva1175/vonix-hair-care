import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarSeloBling, seloBlingVale } from "@/lib/bling-token.server";

describe("ligação do Bling", () => {
  beforeEach(() => {
    vi.stubEnv("PANEL_PASSWORD", "senha-de-teste");
    vi.stubEnv("SUPABASE_URL", "https://banco.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste");
    vi.stubEnv("BLING_CLIENT_ID", "id");
    vi.stubEnv("BLING_CLIENT_SECRET", "segredo");
    vi.stubEnv("BLING_REFRESH_TOKEN", "");
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("o selo vale 15 minutos e não aceita adulteração", () => {
    const selo = criarSeloBling(1000);
    expect(seloBlingVale(selo, 2000)).toBe(true);
    expect(seloBlingVale(selo, 1000 + 16 * 60_000)).toBe(false);
    expect(seloBlingVale(`${selo}x`, 2000)).toBe(false);
    expect(seloBlingVale("vonix", 2000)).toBe(false);
  });

  it("renova com a chave guardada no banco e guarda a nova", async () => {
    let guardado = { refresh: "r1", access: "", expiraEm: 0 };
    const usados: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes("loja_ligacoes")) {
          if (init?.method === "POST") {
            guardado = JSON.parse(String(init.body)).dados;
            return new Response(null, { status: 201 });
          }
          return Response.json([{ dados: guardado }]);
        }
        if (url.includes("oauth/token")) {
          usados.push(new URLSearchParams(String(init?.body)).get("refresh_token") ?? "");
          return Response.json({ access_token: "a2", refresh_token: "r2", expires_in: 3600 });
        }
        return Response.json({ data: [] });
      }),
    );
    const bling = await import("@/lib/bling.server");
    expect(await bling.blingEnabled()).toBe(true);
    await bling.listOrders(1);
    expect(usados).toEqual(["r1"]);
    expect(guardado.refresh).toBe("r2");
  });
});
