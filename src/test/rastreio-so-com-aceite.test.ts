import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { Route } from "@/routes/__root";

type Script = { children?: string };

async function ligados(resposta: string | null) {
  const head = await (Route.options.head as unknown as (a: unknown) => Promise<{ scripts: Script[] }> | { scripts: Script[] })({ matches: [{ pathname: "/" }] });
  const scripts: Array<{ src?: string }> = [];
  const ouvintes = new Map<string, Array<() => void>>();
  const esperas: Array<() => void> = [];
  let valor = resposta;
  const ctx: Record<string, unknown> = {
    location: { pathname: "/", origin: "https://vonixhair.com", href: "https://vonixhair.com/", search: "" },
    localStorage: { getItem: () => valor },
    document: {
      cookie: "",
      createElement: () => ({}),
      head: { appendChild: (n: { src?: string }) => scripts.push(n) },
      getElementsByTagName: () => [{ parentNode: { insertBefore: (n: { src?: string }) => scripts.push(n) } }],
    },
    addEventListener: (nome: string, fn: () => void) => ouvintes.set(nome, [...(ouvintes.get(nome) ?? []), fn]),
    removeEventListener: () => undefined,
    setTimeout: (fn: () => void) => esperas.push(fn),
    URLSearchParams,
  };
  ctx["window"] = ctx;
  for (const s of head.scripts) if (/googletagmanager|connect\.facebook\.net|clarity\.ms|gtag\('config'/.test(s.children ?? "")) runInNewContext(s.children!, ctx);
  const disparar = (nome: string) => {
    for (const fn of ouvintes.get(nome) ?? []) fn();
    for (const fn of esperas.splice(0)) fn();
  };
  disparar("load");
  disparar("pointerdown");
  return {
    enderecos: () => scripts.map((s) => s.src ?? "").sort(),
    aceitar: () => {
      valor = "sim";
      disparar("vonix-jornada");
      disparar("vonix-jornada");
    },
  };
}

describe("Meta, Google e Clarity só com o aceite", () => {
  it.each([null, "nao"])("resposta %s: nada liga", async (resposta) => {
    expect((await ligados(resposta)).enderecos()).toEqual([]);
  });

  it("ao aceitar, ligam os três, uma vez cada", async () => {
    const pagina = await ligados(null);
    pagina.aceitar();
    const e = pagina.enderecos();
    expect(e).toHaveLength(3);
    expect(e.join(" ")).toMatch(/clarity\.ms[\s\S]*facebook[\s\S]*googletagmanager|connect\.facebook/);
  });
});
