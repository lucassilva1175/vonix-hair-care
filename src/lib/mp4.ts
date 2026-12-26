/**
 * Prepara um MP4 para o site sem converter: põe o índice no começo (o vídeo toca sem baixar inteiro) e apaga
 * local, aparelho e datas. O que o navegador não toca, ou traz trilhas a mais, vai para o conversor.
 */
type Caixa = { tipo: string; de: number; dados: number; ate: number };
export type Mp4 = { ok: true; saida: Uint8Array<ArrayBuffer>; duracao: number } | { ok: false };

const nome = (b: Uint8Array, i: number) =>
  String.fromCharCode(b[i]!, b[i + 1]!, b[i + 2]!, b[i + 3]!);
function caixas(b: Uint8Array, de: number, ate: number): Caixa[] {
  const d = new DataView(b.buffer, b.byteOffset);
  const r: Caixa[] = [];
  for (let i = de; i + 8 <= ate;) {
    let t = d.getUint32(i);
    let dados = i + 8;
    if (t === 1) {
      t = Number(d.getBigUint64(i + 8));
      dados = i + 16;
    }
    if (t === 0) t = ate - i;
    if (t < dados - i || i + t > ate) throw new Error("caixa quebrada");
    r.push({ tipo: nome(b, i + 4), de: i, dados, ate: i + t });
    i += t;
  }
  return r;
}
const PAIS = new Set(["moov", "trak", "mdia", "minf", "stbl"]);
const FORA = new Set(["udta", "meta", "uuid", "free", "skip"]);

function juntar(partes: Uint8Array[]) {
  const s = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    s.set(p, i);
    i += p.length;
  }
  return s;
}
/** Copia a caixa sem os dados escondidos. */
function limpar(b: Uint8Array, c: Caixa): Uint8Array {
  if (!PAIS.has(c.tipo)) return b.slice(c.de, c.ate);
  const dentro = juntar(
    caixas(b, c.dados, c.ate)
      .filter((x) => !FORA.has(x.tipo))
      .map((x) => limpar(b, x)),
  );
  const cab = new Uint8Array(8);
  new DataView(cab.buffer).setUint32(0, dentro.length + 8);
  for (let i = 0; i < 4; i++) cab[4 + i] = c.tipo.charCodeAt(i);
  return juntar([cab, dentro]);
}
const achar = (b: Uint8Array, c: Caixa, ...caminho: string[]): Caixa | undefined =>
  caminho.reduce<Caixa | undefined>(
    (p, t) => p && caixas(b, p.dados, p.ate).find((x) => x.tipo === t),
    c,
  );

export function prepararMp4(b: Uint8Array): Mp4 {
  try {
    const topo = caixas(b, 0, b.length);
    const [ftyp] = topo;
    const moov = topo.find((c) => c.tipo === "moov");
    const dados = topo.filter((c) => c.tipo === "mdat");
    if (
      ftyp?.tipo !== "ftyp" ||
      nome(b, ftyp.dados) === "qt  " ||
      !moov ||
      !dados.length ||
      topo.some((c) => c.tipo === "moof")
    )
      return { ok: false };
    let videos = 0;
    for (const t of caixas(b, moov.dados, moov.ate).filter((c) => c.tipo === "trak")) {
      const hdlr = achar(b, t, "mdia", "hdlr");
      const stsd = achar(b, t, "mdia", "minf", "stbl", "stsd");
      if (!hdlr || !stsd) return { ok: false };
      const tipo = nome(b, hdlr.dados + 8);
      const codec = nome(b, stsd.dados + 12);
      if (tipo === "vide") {
        videos++;
        const avcC = Array.from(
          { length: Math.min(stsd.ate - stsd.dados - 8, 400) },
          (_, i) => stsd.dados + i,
        ).find((i) => nome(b, i) === "avcC");
        // Perfil comum (até High). 10 bits e 4:2:2 não tocam em todo celular.
        if ((codec !== "avc1" && codec !== "avc3") || !avcC || b[avcC + 5]! > 100)
          return { ok: false };
        // Trilha de local ou de câmera, texto, segundo vídeo: só o conversor separa.
      } else if (tipo !== "soun" || codec !== "mp4a") return { ok: false };
    }
    if (videos !== 1) return { ok: false };

    const indice = limpar(b, moov);
    const cabeca = b.slice(ftyp.de, ftyp.ate);
    // Onde cada bloco de dados vai ficar no arquivo novo.
    let lugar = cabeca.length + indice.length;
    const mudou = dados.map((m) => {
      const r = { de: m.de, ate: m.ate, soma: lugar - m.de };
      lugar += m.ate - m.de;
      return r;
    });
    const d = new DataView(indice.buffer);
    let duracao = 0;
    const andar = (cs: Caixa[]) => {
      for (const c of cs) {
        if (PAIS.has(c.tipo)) andar(caixas(indice, c.dados, c.ate));
        if (["mvhd", "tkhd", "mdhd"].includes(c.tipo)) {
          const v1 = indice[c.dados] === 1;
          indice.fill(0, c.dados + 4, c.dados + (v1 ? 20 : 12));
          if (c.tipo === "mvhd") {
            const escala = d.getUint32(c.dados + (v1 ? 20 : 12));
            duracao = Math.round(
              ((v1 ? Number(d.getBigUint64(c.dados + 24)) : d.getUint32(c.dados + 16)) / escala) *
                1000,
            );
          }
        }
        if (c.tipo === "stco" || c.tipo === "co64") {
          const n = d.getUint32(c.dados + 4);
          const largo = c.tipo === "co64" ? 8 : 4;
          for (let i = 0; i < n; i++) {
            const p = c.dados + 8 + i * largo;
            const era = largo === 8 ? Number(d.getBigUint64(p)) : d.getUint32(p);
            const m = mudou.find((x) => era >= x.de && era < x.ate);
            if (!m) throw new Error("posição fora dos dados");
            if (largo === 8) d.setBigUint64(p, BigInt(era + m.soma));
            else d.setUint32(p, era + m.soma);
          }
        }
      }
    };
    andar(caixas(indice, 0, indice.length));
    if (!(duracao > 0)) return { ok: false };
    return {
      ok: true,
      saida: juntar([cabeca, indice, ...dados.map((m) => b.subarray(m.de, m.ate))]),
      duracao,
    };
  } catch {
    return { ok: false };
  }
}
