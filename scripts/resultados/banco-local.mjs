/**
 * Banco e pasta de arquivos de teste, só neste computador (127.0.0.1). Imita o pedaço da API do Supabase que a galeria usa:
 * POST /rest/v1/rpc/<função> e /storage/v1/object/... Usa Postgres de verdade (PGlite), com o mesmo supabase/resultados.sql.
 *
 *   PGLITE_DIR=<pasta com node_modules/@electric-sql/pglite> node scripts/resultados/banco-local.mjs --dados <pasta> [--porta 54390]
 *
 * O PGlite não entra no package.json do site: instale numa pasta à parte (npm install @electric-sql/pglite).
 */
import { createServer } from "node:http";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  readFileSync,
  statSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pipeline } from "node:stream/promises";

const AQUI = dirname(fileURLToPath(import.meta.url));
export const SQL = resolve(AQUI, "../../supabase/resultados.sql");
export const CHAVE_LOCAL = "chave-de-teste-local";

export async function abrirBanco(dir) {
  const base = process.env.PGLITE_DIR;
  if (!base)
    throw new Error("Defina PGLITE_DIR com a pasta onde @electric-sql/pglite foi instalado.");
  const { PGlite } = await import(
    pathToFileURL(join(base, "node_modules/@electric-sql/pglite/dist/index.js")).href
  );
  const db = new PGlite(dir);
  await db.exec(`do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  end $$;
  create schema if not exists storage;
  create table if not exists storage.buckets (id text primary key, name text not null, public boolean default false);
  grant usage on schema public to anon, authenticated, service_role;`);
  await db.exec(readFileSync(SQL, "utf8"));
  // Igual à API de verdade: cada chamada entra como service_role e só alcança o que foi liberado para ele.
  const rpc = (fn, p = {}, papel = "service_role") =>
    db.transaction(async (tx) => {
      await tx.exec(`set local role ${papel}`);
      const r = await tx.query(`select public."${fn}"($1::jsonb) as r`, [JSON.stringify(p)]);
      return r.rows[0].r;
    });
  return { db, rpc };
}

const lerCorpo = async (req) => {
  const partes = [];
  for await (const c of req) partes.push(c);
  return Buffer.concat(partes);
};

export async function servir({ dados, porta = 54390 }) {
  mkdirSync(join(dados, "pg"), { recursive: true });
  const { db, rpc } = await abrirBanco(join(dados, "pg"));
  const arquivos = resolve(dados, "arquivos");
  const tipos = new Map();
  const dentro = (nome) => {
    const c = resolve(arquivos, nome);
    if (!c.startsWith(arquivos)) throw new Error("caminho fora da pasta");
    return c;
  };
  const falhar = { storage: false, rest: false };
  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    const json = (s, v) =>
      res.writeHead(s, { "content-type": "application/json", ...cors }).end(JSON.stringify(v));
    try {
      if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
      // Só para teste: derruba o banco ou os arquivos de propósito.
      if (url.pathname === "/_falhar") {
        for (const k of Object.keys(falhar))
          if (url.searchParams.has(k)) falhar[k] = url.searchParams.get(k) === "1";
        return json(200, falhar);
      }
      const autorizado = req.headers.apikey === CHAVE_LOCAL;
      if (url.pathname.startsWith("/rest/v1/")) {
        if (falhar.rest) return json(503, { message: "fora do ar" });
        if (!autorizado) return json(401, { message: "sem chave" });
        const fn = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
        if (!fn) return json(req.method === "GET" ? 200 : 201, []);
        const corpo = JSON.parse((await lerCorpo(req)).toString() || "{}");
        try {
          return json(200, await rpc(fn, corpo.p));
        } catch (e) {
          return json(e.code === "42883" ? 404 : 400, { code: e.code ?? "", message: e.message });
        }
      }
      const envio = url.pathname.match(/^\/storage\/v1\/object\/upload\/sign\/resultados\/(.+)$/);
      if (envio) {
        if (falhar.storage) return json(503, { message: "fora do ar" });
        const nome = decodeURIComponent(envio[1]);
        if (req.method === "POST")
          return autorizado
            ? json(200, { url: `/object/upload/sign/resultados/${nome}?token=envio-local` })
            : json(401, {});
        if (url.searchParams.get("token") !== "envio-local") return json(400, { message: "token" });
        mkdirSync(dirname(dentro(nome)), { recursive: true });
        await pipeline(req, createWriteStream(dentro(nome)));
        tipos.set(nome, req.headers["content-type"] ?? "");
        return json(200, { Key: nome });
      }
      if (url.pathname === "/storage/v1/object/move" && req.method === "POST") {
        if (falhar.storage) return json(503, { message: "fora do ar" });
        if (!autorizado) return json(401, {});
        const partes = [];
        for await (const c of req) partes.push(c);
        const { sourceKey, destinationKey } = JSON.parse(Buffer.concat(partes).toString());
        if (!existsSync(dentro(sourceKey)) || existsSync(dentro(destinationKey)))
          return json(400, { message: "move" });
        mkdirSync(dirname(dentro(destinationKey)), { recursive: true });
        renameSync(dentro(sourceKey), dentro(destinationKey));
        tipos.set(destinationKey, tipos.get(sourceKey) ?? "");
        return json(200, { message: "ok" });
      }
      const objeto = url.pathname.match(/^\/storage\/v1\/object\/resultados\/(.+)$/);
      if (objeto) {
        if (falhar.storage) return json(503, { message: "fora do ar" });
        if (!autorizado) return json(400, { message: "Bucket not found" });
        const nome = decodeURIComponent(objeto[1]);
        if (req.method === "POST" || req.method === "PUT") {
          mkdirSync(dirname(dentro(nome)), { recursive: true });
          await pipeline(req, createWriteStream(dentro(nome)));
          return json(200, { Key: nome });
        }
        const c = dentro(nome);
        if (!existsSync(c)) return json(404, { message: "not found" });
        const total = statSync(c).size;
        const faixa = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
        const de = faixa ? Number(faixa[1]) : 0;
        const ate = faixa && faixa[2] ? Math.min(Number(faixa[2]), total - 1) : total - 1;
        if (de >= total) return res.writeHead(416, { "content-range": `bytes */${total}` }).end();
        res.writeHead(faixa ? 206 : 200, {
          "content-type": tipos.get(nome) || "application/octet-stream",
          "content-length": ate - de + 1,
          "accept-ranges": "bytes",
          ...(faixa ? { "content-range": `bytes ${de}-${ate}/${total}` } : {}),
        });
        return void pipeline(createReadStream(c, { start: de, end: ate }), res).catch(
          () => undefined,
        );
      }
      json(404, { message: "nada aqui" });
    } catch (e) {
      json(500, { message: e.message });
    }
  });
  await new Promise((ok) => servidor.listen(porta, "127.0.0.1", ok));
  return {
    db,
    rpc,
    porta,
    fechar: async () => {
      servidor.closeAllConnections();
      servidor.close();
      await db.close();
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const dados = arg("--dados");
  if (!dados) throw new Error("Diga a pasta dos dados: --dados <pasta fora do projeto>");
  const s = await servir({ dados: resolve(dados), porta: Number(arg("--porta", "54390")) });
  console.log(`Banco de teste em http://127.0.0.1:${s.porta} (dados em ${resolve(dados)})`);
  for (const sinal of ["SIGINT", "SIGTERM"])
    process.on(sinal, () => void s.fechar().then(() => process.exit(0)));
}
