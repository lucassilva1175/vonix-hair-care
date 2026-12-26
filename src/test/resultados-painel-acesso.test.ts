import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { criarCracha } from "@/lib/painel-entrada.server";
import { motivo, type Papel } from "@/lib/resultados-painel";
import { entrar, executar } from "@/lib/resultados-painel.server";

vi.mock("@tanstack/react-start/server", () => ({ getRequestHeader: () => undefined }));

let equipe: { ok: boolean; id: number; nome: string; papel: Papel; geracao: number };
const chamadas: { fn: string; p: Record<string, unknown> }[] = [];
const doBanco = () => chamadas.filter((c) => c.fn !== "resultados_equipe_acao");

beforeEach(() => {
  chamadas.length = 0;
  equipe = { ok: true, id: 7, nome: "Pessoa", papel: "operador", geracao: 2 };
  vi.stubEnv("SUPABASE_URL", "http://banco.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave");
  vi.stubEnv("PANEL_PASSWORD", "senha-do-painel");
  vi.stubGlobal("fetch", async (url: string, o: RequestInit) => {
    const fn = String(url).split("/").pop()!;
    if (!String(url).includes("/rpc/")) return Response.json([]);
    const { p } = JSON.parse(String(o.body)) as { p: Record<string, unknown> };
    chamadas.push({ fn, p });
    return Response.json(fn === "resultados_equipe_acao" ? equipe : { ok: true });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const comoEquipe = async (papel: Papel) => {
  equipe = { ...equipe, papel };
  const r = await entrar("vx-abcd-efgh-jklm");
  if (!r.ok) throw new Error(r.reason);
  return r.cracha;
};
const erro = async (cracha: string, acao: string, dados: unknown = {}) => {
  const r = await executar({ cracha, acao, dados });
  return r.ok ? "ok" : r.erro;
};
const ID = "abcdef123456";

describe("acesso ao painel dos resultados", () => {
  it("sem crachá, com crachá mexido ou vencido, ninguém entra", async () => {
    const bom = await comoEquipe("operador");
    expect(bom).toMatch(/^eq\.7\.2\./);
    const [, , , prazo] = bom.split(".");
    for (const ruim of [
      "",
      "eq",
      "eq.1.1.9999999999999.x",
      bom.replace("eq.7", "eq.8"),
      bom.replace(".2.", ".3."),
      bom.replace(prazo!, String(Number(prazo) + 1000)),
      `${bom}x`,
    ]) {
      const r = await executar({ cracha: ruim, acao: "totais", dados: {} });
      expect(r).toMatchObject({ ok: false, entrar: true });
    }
    vi.useFakeTimers({ now: Date.now() + 13 * 3_600_000 });
    expect(await executar({ cracha: bom, acao: "totais", dados: {} })).toMatchObject({
      entrar: true,
    });
    vi.useRealTimers();
    expect(doBanco()).toEqual([]);
  });

  it("o papel é relido a cada pedido: desligar ou rebaixar vale na hora", async () => {
    const c = await comoEquipe("administrador");
    expect(await erro(c, "equipe")).toBe("ok");
    equipe = { ...equipe, papel: "operador" };
    expect(await erro(c, "equipe")).toBe("sem_permissao");
    equipe = { ...equipe, ok: false };
    expect(await executar({ cracha: c, acao: "totais", dados: {} })).toMatchObject({
      entrar: true,
    });
  });

  it("operador e revisor não alcançam o que é do administrador", async () => {
    const so = {
      equipe: {},
      equipe_criar: { nome: "Ana", papel: "operador" },
      equipe_mudar: { id: 1, ativo: false },
      equipe_trocar_codigo: { id: 1 },
      autorizacao_revogar: { id: 1, motivo: "pediu" },
    };
    for (const papel of ["operador", "revisor"] as const) {
      const c = await comoEquipe(papel);
      for (const [acao, dados] of Object.entries(so))
        expect(await erro(c, acao, dados), `${papel}: ${acao}`).toBe("sem_permissao");
    }
    const dono = criarCracha();
    for (const [acao, dados] of Object.entries(so))
      expect(await erro(dono, acao, dados), acao).toBe("ok");
  });

  it("quem fez é sempre o servidor que diz: nome ou papel mandado pela tela não passa", async () => {
    const c = await comoEquipe("operador");
    await executar({
      cracha: c,
      acao: "mudar",
      dados: { ids: [ID], acao: "aprovar", ator: { nome: "Dono", papel: "administrador" } },
    });
    expect(doBanco()[0]!.p["ator"]).toEqual({ nome: "Pessoa", papel: "operador" });
    for (const dados of [{ situacao: "publicado" }, { versao: 9 }, { autorizacao: "x" }])
      expect(await erro(c, "salvar", { id: ID, versao: 1, dados })).toBe("dados_invalidos");
  });

  it("ação ou dado fora da lista para antes do banco", async () => {
    const c = criarCracha();
    for (const acao of ["", "constructor", "__proto__", "toString", "apagar_tudo"])
      expect(await erro(c, acao)).toBe("dados_invalidos");
    expect(await erro(c, "ficha", { id: "../x" })).toBe("dados_invalidos");
    expect(await erro(c, "mudar", { ids: [], acao: "publicar" })).toBe("dados_invalidos");
    expect(await erro(c, "destaques", { posicoes: Array(7).fill(ID) })).toBe("dados_invalidos");
    expect(
      await erro(c, "salvar", {
        id: ID,
        versao: 1,
        dados: { produtos: [{ slug: "nao-existe", uso: "usado", confirmado: true }] },
      }),
    ).toBe("dados_invalidos");
    expect(doBanco()).toEqual([]);
  });

  it("a cópia sai do caminho que o navegador recebeu antes de ser conferida", async () => {
    const jpeg = Buffer.from(
      "\xff\xd8\xff\xe0\0\x04ab\xff\xc0\0\x11\x08\x01\x40\x01\x00\x03\0\0",
      "latin1",
    );
    const passos: string[] = [];
    let versoes: { caminho: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, o: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/object/move")) {
        const m = JSON.parse(String(o.body)) as { sourceKey: string; destinationKey: string };
        passos.push(`move ${m.sourceKey} ${m.destinationKey}`);
        return Response.json({});
      }
      if (u.includes("/object/resultados/")) {
        passos.push(`le ${u.split("/object/resultados/")[1]}`);
        return new Response(new Uint8Array(jpeg), {
          status: 206,
          headers: { "content-range": `bytes 0-${jpeg.length - 1}/${jpeg.length}` },
        });
      }
      const { p } = JSON.parse(String(o.body)) as {
        p: { acao?: string; versoes?: { caminho: string }[] };
      };
      if (p.acao === "terminar") versoes = p.versoes!;
      return Response.json(
        p.acao === "ler"
          ? {
              ok: true,
              estado: "aguardando_envio",
              formato: "foto",
              caminho: "originais/x",
              bytes: jpeg.length,
            }
          : { ok: true },
      );
    });
    const copias = ["capa-320", "cheia"].map((nome) => ({ nome, mime: "image/jpeg" }));
    await executar({ cracha: criarCracha(), acao: "terminar_envio", dados: { id: 3, copias } });
    expect(versoes).toHaveLength(2);
    for (const v of versoes) {
      expect(v.caminho).toMatch(/^copias\/3\/[0-9a-f-]{12}\/(capa-320|cheia)\.jpg$/);
      const enviado = v.caminho.replace(/\/[0-9a-f-]{12}\//, "/");
      expect(passos.indexOf(`move ${enviado} ${v.caminho}`)).toBeGreaterThanOrEqual(0);
      expect(passos.indexOf(`le ${v.caminho}`)).toBeGreaterThan(
        passos.indexOf(`move ${enviado} ${v.caminho}`),
      );
      expect(passos).not.toContain(`le ${enviado}`);
    }
  });

  it("arquivo acima do limite nem recebe endereço de envio", async () => {
    const r = await executar({
      cracha: criarCracha(),
      acao: "preparar_envio",
      dados: {
        checksum: "a".repeat(64),
        formato: "foto",
        nome: "x.jpg",
        bytes: 26 * 1048576,
        mime: "image/webp",
      },
    });
    expect(r.ok && JSON.parse(r.json)).toEqual({ ok: false, erro: "arquivo_grande" });
    expect(doBanco()).toEqual([]);
  });

  it("senha do painel entra como administrador; sem senha cadastrada, ninguém entra", async () => {
    expect(await entrar("senha-do-painel")).toMatchObject({ ok: true, papel: "administrador" });
    vi.stubEnv("PANEL_PASSWORD", "");
    expect(await entrar("")).toMatchObject({ ok: false });
  });

  it("todo motivo que chega à tela está em português", () => {
    expect(motivo("sem_autorizacao,par_incompleto")).toBe(
      "Sem autorização registrada. Antes e depois precisa de uma foto de cada lado e da prova de que é a mesma pessoa e a mesma sequência.",
    );
    expect(motivo("produto_desconhecido:ABC")).toBe("Produto que não está no catálogo: ABC");
  });
});
