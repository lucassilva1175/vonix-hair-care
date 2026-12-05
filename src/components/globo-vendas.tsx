import { useEffect, useState } from "react";

/** Planeta do painel: os contornos são aproximados e cada ponto fica na capital do estado da venda. */
type Ponto = [lon: number, lat: number];

export const CAPITAIS: Record<string, Ponto> = {
  AC: [-67.8, -9.97], AL: [-35.7, -9.67], AP: [-51.07, 0.03], AM: [-60.02, -3.12], BA: [-38.5, -12.97], CE: [-38.54, -3.72], DF: [-47.9, -15.8],
  ES: [-40.34, -20.32], GO: [-49.25, -16.68], MA: [-44.3, -2.53], MT: [-56.1, -15.6], MS: [-54.65, -20.45], MG: [-43.94, -19.92], PA: [-48.5, -1.45],
  PB: [-34.87, -7.12], PR: [-49.27, -25.43], PE: [-34.88, -8.05], PI: [-42.8, -5.09], RJ: [-43.2, -22.9], RN: [-35.2, -5.79], RS: [-51.23, -30.03],
  RO: [-63.9, -8.76], RR: [-60.67, 2.82], SC: [-48.55, -27.6], SP: [-46.63, -23.55], SE: [-37.07, -10.91], TO: [-48.33, -10.18],
};

const lista = (texto: string): Ponto[] => texto.split(" ").map((p) => p.split(",").map(Number) as Ponto);

const BRASIL = lista("-51.7,4.4 -50,1.8 -48.5,-1 -44.5,-2.3 -41.5,-2.9 -38.5,-3.7 -35.2,-5.2 -34.8,-7.5 -37,-11 -39,-13.5 -39,-17.5 -41,-21.5 -43,-23 -45.5,-23.8 -48.5,-26 -48.8,-28.5 -52,-32 -53.4,-33.7 -57.6,-30.2 -53.8,-27.2 -54.6,-25.6 -55.6,-22.6 -57.9,-22 -58,-17.5 -60.2,-16.2 -60.5,-13.8 -65.3,-11 -69.5,-11 -73,-9.4 -73.8,-7.3 -70,-4.3 -69.8,1.2 -64,1.5 -64.8,4.1 -60.7,5.2 -58,1.8 -54,2.3");
const TERRAS: Ponto[][] = [
  lista("-77,8 -72,12 -62,10.7 -57,6 -51.7,4.4 -48.5,-1 -35,-5.2 -39,-13.5 -41,-21.5 -48.5,-26 -53.4,-34 -57.5,-38 -65,-41 -65.5,-47 -69,-51 -68,-55 -74,-52 -73.5,-42 -71.5,-33 -70.3,-18 -76,-14 -81,-5 -80,1 -77.5,4"),
  lista("-77,8 -83,9 -88,16 -97,19 -97,26 -90,30 -81,25 -80,32 -74,40 -66,45 -53,47 -64,60 -80,68 -110,70 -130,55 -124,40 -110,23 -92,15 -85,11"),
  lista("-6,36 10,37 33,31 43,12 51,12 40,-3 40,-15 33,-26 18,-34 12,-17 9,4 -8,5 -17,15 -13,28"),
  lista("-9,37 -9,43 -1,49 8,54 12,56 25,60 40,66 40,45 28,41 15,40 3,43"),
];

const R = 150;
const rad = (g: number) => (g * Math.PI) / 180;

/** Projeção de globo visto de fora. `frente` diz se o ponto está no lado visível. */
export function projetar([lon, lat]: Ponto, giro: number, inclinacao = -14) {
  const l = rad(lon - giro), f = rad(lat), f0 = rad(inclinacao);
  const cos = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(l);
  let x = Math.cos(f) * Math.sin(l);
  let y = Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l);
  if (cos < 0) {
    // Atrás do planeta: encosta na borda, para o contorno não atravessar o desenho.
    const n = Math.hypot(x, y) || 1;
    x /= n;
    y /= n;
  }
  return { x: 160 + x * R, y: 160 - y * R, frente: cos >= 0 };
}

const caminho = (forma: Ponto[], giro: number) =>
  forma.map((p, i) => { const q = projetar(p, giro); return `${i ? "L" : "M"}${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(" ") + " Z";

const linha = (pontos: Ponto[], giro: number) => {
  let d = "", aberta = false;
  for (const p of pontos) {
    const q = projetar(p, giro);
    if (q.frente) d += `${aberta ? "L" : "M"}${q.x.toFixed(1)},${q.y.toFixed(1)} `;
    aberta = q.frente;
  }
  return d;
};

const faixa = (a: number, b: number, passo: number) => Array.from({ length: Math.floor((b - a) / passo) + 1 }, (_, i) => a + i * passo);

export function GloboVendas({ estados }: { estados: { uf: string; vendas: number }[] }) {
  const [giro, setGiro] = useState(-52);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") setGiro(-52 + Math.sin((t += 0.025)) * 28);
    }, 90);
    return () => clearInterval(id);
  }, []);
  const maximo = Math.max(1, ...estados.map((e) => e.vendas));
  const grade = [
    ...faixa(-180, 150, 30).map((lon) => faixa(-90, 90, 6).map((lat) => [lon, lat] as Ponto)),
    ...faixa(-60, 60, 30).map((lat) => faixa(-180, 180, 6).map((lon) => [lon, lat] as Ponto)),
  ];
  return (
    <svg viewBox="0 0 320 320" role="img" aria-label={`Globo das vendas: ${estados.map((e) => `${e.uf} ${e.vendas}`).join(", ") || "nenhuma ainda"}`} className="mx-auto w-full max-w-sm">
      <defs>
        <radialGradient id="mar" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#5b2a73" />
          <stop offset="0.6" stopColor="#2a1240" />
          <stop offset="1" stopColor="#12081d" />
        </radialGradient>
        <radialGradient id="aura">
          <stop offset="0.86" stopColor="#ff4f9d" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff4f9d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="160" cy="160" r="160" fill="url(#aura)" />
      <circle cx="160" cy="160" r={R} fill="url(#mar)" />
      {grade.map((g, i) => <path key={i} d={linha(g, giro)} fill="none" stroke="#ff7ab8" strokeOpacity="0.18" />)}
      {TERRAS.map((t, i) => <path key={i} d={caminho(t, giro)} fill="#ff7ab8" fillOpacity="0.14" stroke="#ff7ab8" strokeOpacity="0.7" strokeLinejoin="round" />)}
      <path d={caminho(BRASIL, giro)} fill="#e8b04b" fillOpacity="0.28" stroke="#e8b04b" strokeWidth="1.5" strokeLinejoin="round" />
      {estados.map((e) => {
        const c = CAPITAIS[e.uf];
        if (!c) return null;
        const q = projetar(c, giro);
        if (!q.frente) return null;
        const r = 3 + (e.vendas / maximo) * 7;
        return (
          <g key={e.uf}>
            <circle cx={q.x} cy={q.y} r={r} fill="none" stroke="#7dffb2">
              <animate attributeName="r" from={r} to={r + 12} dur="1.8s" repeatCount="indefinite" />
              <animate attributeName="stroke-opacity" from="0.9" to="0" dur="1.8s" repeatCount="indefinite" />
            </circle>
            <circle cx={q.x} cy={q.y} r={r} fill="#7dffb2" stroke="#0d2a1a" />
            <text x={q.x + r + 3} y={q.y + 4} fontSize="11" fontWeight="700" fill="white" stroke="#12081d" strokeWidth="3" paintOrder="stroke">{e.uf}</text>
          </g>
        );
      })}
    </svg>
  );
}
