/** Navegador de teste sem instalar nada: fala direto com um Chrome já instalado (variável CHROME ou os lugares de costume). */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const CAMINHOS = [
  process.env.CHROME,
  join(
    homedir(),
    "AppData/Local/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-win64/chrome-headless-shell.exe",
  ),
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
export const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function abrirNavegador() {
  const exe = CAMINHOS.find((c) => existsSync(c));
  if (!exe) throw new Error("Não achei o Chrome. Diga onde ele está na variável CHROME.");
  const proc = spawn(
    exe,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${mkdtempSync(join(tmpdir(), "resultados-chrome-"))}`,
      "--no-first-run",
      "--hide-scrollbars",
      "--mute-audio",
      "--autoplay-policy=no-user-gesture-required",
      "about:blank",
    ],
    { windowsHide: true },
  );
  const endereco = await new Promise((ok, erro) => {
    let texto = "";
    proc.stderr.on("data", (d) => {
      texto += d;
      const m = texto.match(/ws:\/\/\S+/);
      if (m) ok(m[0]);
    });
    proc.on("exit", () => erro(new Error(`O navegador fechou: ${texto.slice(0, 300)}`)));
  });
  const ws = new WebSocket(endereco);
  await new Promise((ok, erro) => {
    ws.onopen = ok;
    ws.onerror = erro;
  });
  let n = 0;
  const pedidos = new Map();
  const ouvintes = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const p = pedidos.get(d.id);
      pedidos.delete(d.id);
      if (d.error) p.erro(new Error(`${p.metodo}: ${d.error.message}`));
      else p.ok(d.result);
    } else ouvintes.get(d.sessionId)?.(d.method, d.params);
  };
  const enviar = (metodo, params = {}, sessionId) =>
    new Promise((ok, erro) => {
      const id = ++n;
      pedidos.set(id, { ok, erro, metodo });
      ws.send(JSON.stringify({ id, method: metodo, params, ...(sessionId ? { sessionId } : {}) }));
    });

  /** Sessão limpa, como a de quem nunca abriu o site. */
  const novaPagina = async ({
    largura = 1440,
    altura = 900,
    toque = largura < 768,
    permissoes = true,
    origem = "",
  } = {}) => {
    const { browserContextId } = await enviar("Target.createBrowserContext");
    if (permissoes && origem)
      await enviar("Browser.grantPermissions", {
        origin: origem,
        permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
        browserContextId,
      });
    const { targetId } = await enviar("Target.createTarget", {
      url: "about:blank",
      browserContextId,
    });
    const { sessionId } = await enviar("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => enviar(m, p, sessionId);
    const pedidosDaPagina = [];
    const mensagens = [];
    let carregou = () => undefined;
    ouvintes.set(sessionId, (m, p) => {
      if (m === "Network.requestWillBeSent")
        pedidosDaPagina.push({ id: p.requestId, url: p.request.url, tipo: p.type, bytes: 0 });
      if (m === "Network.loadingFinished") {
        const r = pedidosDaPagina.findLast((x) => x.id === p.requestId);
        if (r) r.bytes = p.encodedDataLength;
      }
      if (m === "Network.dataReceived") {
        const r = pedidosDaPagina.findLast((x) => x.id === p.requestId);
        if (r) r.recebido = (r.recebido ?? 0) + p.encodedDataLength;
      }
      if (m === "Runtime.exceptionThrown")
        mensagens.push(
          `erro: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`,
        );
      if (m === "Runtime.consoleAPICalled" && p.type === "error")
        mensagens.push(`console: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
      if (m === "Page.loadEventFired") carregou();
    });
    await Promise.all(
      ["Page.enable", "Runtime.enable", "Network.enable", "DOM.enable"].map((m) => s(m)),
    );
    const tamanho = async (l, a, t = l < 768) => {
      await s("Emulation.setDeviceMetricsOverride", {
        width: l,
        height: a,
        deviceScaleFactor: 1,
        mobile: t,
      });
      await s("Emulation.setTouchEmulationEnabled", { enabled: t });
    };
    await tamanho(largura, altura, toque);
    const js = async (codigo) => {
      const r = await s("Runtime.evaluate", {
        expression: typeof codigo === "function" ? `(${codigo})()` : codigo,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      if (r.exceptionDetails)
        throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const ate = async (codigo, nome = String(codigo), limite = 15_000) => {
      const fim = Date.now() + limite;
      for (;;) {
        const v = await js(codigo).catch(() => false);
        if (v) return v;
        if (Date.now() > fim) throw new Error(`Não aconteceu a tempo: ${nome}`);
        await espera(50);
      }
    };
    const ir = async (url) => {
      const p = new Promise((ok) => {
        carregou = ok;
      });
      await s("Page.navigate", { url });
      await Promise.race([p, espera(20_000)]);
    };
    const recarregar = async () => {
      const p = new Promise((ok) => {
        carregou = ok;
      });
      await s("Page.reload");
      await Promise.race([p, espera(20_000)]);
    };
    /** Clique de verdade, no meio do elemento, conferindo que nada está por cima dele. */
    const clicar = async (seletor, rolar = true) => {
      await ate(`!!(${seletor})`, seletor);
      const p = await js(
        `(async () => { const e = ${seletor}; ${rolar ? 'e.scrollIntoView({ block: "center", behavior: "instant" }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));' : ""} const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + Math.min(r.height / 2, 200); const alvo = document.elementFromPoint(x, y); return { x, y, livre: !!alvo && (e.contains(alvo) || alvo.contains(e)), quem: alvo?.outerHTML.slice(0, 120) }; })()`,
      );
      if (!p.livre) throw new Error(`Algo cobre ${seletor}: ${p.quem}`);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await s("Input.dispatchMouseEvent", {
          type,
          x: p.x,
          y: p.y,
          button: type === "mouseMoved" ? "none" : "left",
          clickCount: 1,
        });
    };
    const TECLAS = {
      Escape: 27,
      Enter: 13,
      Tab: 9,
      ArrowRight: 39,
      ArrowLeft: 37,
      " ": 32,
      Backspace: 8,
    };
    const tecla = async (key, modifiers = 0) => {
      for (const type of ["keyDown", "keyUp"])
        await s("Input.dispatchKeyEvent", {
          type,
          key,
          code: key === " " ? "Space" : key,
          modifiers,
          windowsVirtualKeyCode: TECLAS[key],
          ...(type === "keyDown" && (key === "Enter" || key === " ")
            ? { text: key === "Enter" ? "\r" : " " }
            : {}),
        });
    };
    const digitar = async (texto) => {
      for (const c of texto) {
        await s("Input.insertText", { text: c });
        await espera(20);
      }
    };
    const foto = async (arquivo, { inteira = false } = {}) => {
      const { data } = await s("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: inteira,
        ...(inteira
          ? {
              clip: await js(
                "({ x: 0, y: 0, width: document.documentElement.clientWidth, height: Math.min(document.documentElement.scrollHeight, 12000), scale: 1 })",
              ),
            }
          : {}),
      });
      writeFileSync(arquivo, Buffer.from(data, "base64"));
    };
    /** Põe arquivos deste computador num campo de arquivo. */
    const anexar = async (seletor, lista) => {
      const { result } = await s("Runtime.evaluate", { expression: seletor });
      await s("DOM.setFileInputFiles", { files: lista, objectId: result.objectId });
    };
    /** Preenche campo ou lista como o React espera. */
    const preencher = (seletor, valor) =>
      js(
        `(() => { const e = ${seletor}; const v = ${JSON.stringify(valor)}; const t = e.tagName === "SELECT" ? HTMLSelectElement : e.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(t.prototype, "value").set.call(e, v); e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); return e.value; })()`,
      );
    return {
      s,
      js,
      ate,
      ir,
      recarregar,
      clicar,
      tecla,
      digitar,
      foto,
      tamanho,
      anexar,
      preencher,
      pedidos: pedidosDaPagina,
      mensagens,
      fechar: () => enviar("Target.disposeBrowserContext", { browserContextId }),
    };
  };
  return {
    novaPagina,
    fechar: async () => {
      ws.close();
      proc.kill();
    },
  };
}
