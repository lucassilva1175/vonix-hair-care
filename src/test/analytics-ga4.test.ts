import { afterEach, describe, expect, it, vi } from "vitest";
import { lerGa4, limparGa4Lembrado } from "@/lib/analytics-ga4.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  limparGa4Lembrado();
});

async function chaveDeTeste() {
  const par = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", par.privateKey)).toString("base64");
  return JSON.stringify({ client_email: "leitor@teste.iam.gserviceaccount.com", private_key: `-----BEGIN PRIVATE KEY-----\n${der}\n-----END PRIVATE KEY-----\n` });
}

describe("Google Analytics no painel", () => {
  it("sem a chave não chama ninguém", async () => {
    vi.stubEnv("GA4_SERVICE_ACCOUNT_JSON", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await lerGa4(7)).toMatchObject({ estado: "nao", dados: null });
    expect(f).not.toHaveBeenCalled();
  });

  it("lê totais e origens e avisa quando o Google nega", async () => {
    vi.stubEnv("GA4_SERVICE_ACCOUNT_JSON", await chaveDeTeste());
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url.includes("/token")) return Response.json({ access_token: "t" });
        const origem = String(init.body).includes("sessionSourceMedium");
        return Response.json({ rows: [{ dimensionValues: [{ value: "meta / pago" }], metricValues: (origem ? [9, 1] : [8, 9, 1, 165.2]).map((v) => ({ value: String(v) })) }] });
      }),
    );
    expect((await lerGa4(7)).dados).toEqual({ usuarios: 8, sessoes: 9, compras: 1, receita: 165.2, origens: [{ origem: "meta / pago", sessoes: 9, compras: 1 }] });
    limparGa4Lembrado();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 403 })));
    expect(await lerGa4(7)).toMatchObject({ estado: "erro", dados: null, texto: expect.stringContaining("entrada 403") });
  });
});
