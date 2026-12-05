/** Cenário original do painel: pôr do sol, cidade, palmeiras, carro e silhuetas. Tudo desenhado aqui, sem texto. */

const PREDIOS = [
  [0, 96],
  [34, 130],
  [70, 82],
  [100, 158],
  [142, 110],
  [176, 74],
  [212, 140],
  [256, 98],
  [292, 176],
  [330, 120],
  [372, 90],
  [900, 104],
  [938, 170],
  [984, 122],
  [1022, 86],
  [1060, 148],
  [1104, 102],
  [1140, 132],
  [1178, 78],
] as const;

function Palmeira({ x, y, s, lado = 1 }: { x: number; y: number; s: number; lado?: 1 | -1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s * lado} ${s})`} fill="#12041f">
      <path d="M-6 0 C0 -60 6 -120 26 -178 L36 -176 C20 -118 14 -60 10 0Z" />
      <path d="M31 -178 C8 -206 -30 -206 -62 -184 C-30 -190 0 -184 26 -168Z" />
      <path d="M31 -178 C18 -214 -8 -230 -44 -232 C-14 -218 6 -200 24 -172Z" />
      <path d="M31 -178 C40 -214 66 -234 100 -230 C70 -216 52 -198 40 -172Z" />
      <path d="M31 -178 C60 -200 98 -196 122 -168 C92 -180 66 -178 38 -166Z" />
      <path d="M31 -178 C50 -178 76 -160 82 -130 C66 -152 48 -162 30 -166Z" />
      <path d="M31 -178 C12 -180 -16 -164 -24 -134 C-6 -156 12 -164 30 -166Z" />
    </g>
  );
}

export function Cenario({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14052e" />
          <stop offset="0.38" stopColor="#4a1580" />
          <stop offset="0.68" stopColor="#d6297f" />
          <stop offset="0.9" stopColor="#ff9a3c" />
        </linearGradient>
        <linearGradient id="sol" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff27a" />
          <stop offset="0.55" stopColor="#ff8a3d" />
          <stop offset="1" stopColor="#ff2e93" />
        </linearGradient>
        <linearGradient id="chao" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#32105c" />
          <stop offset="1" stopColor="#0a0314" />
        </linearGradient>
        <mask id="fatias">
          <rect width="1200" height="360" fill="white" />
          {[196, 214, 230, 244, 256].map((y, i) => (
            <rect key={y} x="440" y={y} width="320" height={2 + i * 1.6} fill="black" />
          ))}
        </mask>
      </defs>
      <rect width="1200" height="270" fill="url(#ceu)" />
      {Array.from({ length: 46 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 197) % 1200}
          cy={(i * 53) % 110}
          r={i % 7 ? 0.9 : 1.8}
          fill="white"
          opacity={0.25 + (i % 5) / 8}
        />
      ))}
      <circle cx="600" cy="196" r="112" fill="url(#sol)" mask="url(#fatias)" />
      {PREDIOS.map(([x, h]) => (
        <g key={x}>
          <rect x={x} y={264 - h} width="32" height={h} fill="#220a45" />
          {Array.from({ length: Math.floor(h / 18) }, (_, i) => (
            <rect
              key={i}
              x={x + 6 + ((i + x) % 3) * 8}
              y={272 - h + i * 17}
              width="4"
              height="6"
              fill={(i + x) % 4 ? "#22d3ee" : "#ff3ea5"}
              opacity="0.85"
            />
          ))}
        </g>
      ))}
      <rect y="262" width="1200" height="98" fill="url(#chao)" />
      <g stroke="#ff3ea5" strokeOpacity="0.55">
        {[264, 272, 284, 302, 328, 358].map((y) => (
          <line key={y} x1="0" x2="1200" y1={y} y2={y} />
        ))}
        {Array.from({ length: 17 }, (_, i) => (
          <line key={i} x1={600 + (i - 8) * 28} y1="264" x2={600 + (i - 8) * 230} y2="362" />
        ))}
      </g>
      <Palmeira x={78} y={330} s={1.25} />
      <Palmeira x={190} y={296} s={0.8} lado={-1} />
      <Palmeira x={1132} y={336} s={1.3} lado={-1} />
      <Palmeira x={1012} y={292} s={0.72} />
      {/* Carro esportivo genérico */}
      <g transform="translate(700 262)">
        <ellipse cx="108" cy="62" rx="132" ry="7" fill="#22d3ee" opacity="0.35" />
        <path
          d="M2 40 C4 28 20 24 44 22 L78 4 C92 -3 138 -3 154 6 L178 22 C204 24 218 30 218 42 L214 50 L8 50Z"
          fill="#12041f"
          stroke="#ff3ea5"
          strokeWidth="1.6"
        />
        <path
          d="M60 21 L84 7 C96 2 108 2 112 3 L112 21Z M120 3 C136 3 145 5 150 9 L166 21 L120 21Z"
          fill="#22d3ee"
          opacity="0.55"
        />
        {[48, 170].map((x) => (
          <g key={x}>
            <circle cx={x} cy="50" r="15" fill="#0a0314" stroke="#22d3ee" strokeWidth="2" />
            <circle cx={x} cy="50" r="5" fill="#ff9a3c" />
          </g>
        ))}
        <rect x="206" y="31" width="12" height="5" fill="#fff27a" />
        <rect x="2" y="33" width="9" height="5" fill="#ff2e4f" />
      </g>
      {/* Silhuetas originais, com luz neon na borda: cabelo longo e óculos escuros */}
      <g transform="translate(946 190) scale(1.02)" fill="#12041f" stroke="#22d3ee" strokeWidth="1.4" strokeLinejoin="round">
        <path d="M31 2 C14 2 10 18 12 32 C13 48 6 58 2 70 C16 70 24 64 27 52 L38 52 C42 64 52 70 66 66 C55 56 50 46 50 30 C51 12 45 2 31 2Z" />
        <path d="M25 34 L38 34 L50 44 C56 56 52 66 43 72 L40 66 L47 55 L40 50 C37 60 38 68 42 76 C46 86 46 92 44 98 L40 150 L33 150 L32 104 L28 150 L21 150 L20 98 C16 90 18 82 22 74 C25 66 24 58 22 50 L17 68 L15 90 L9 89 L11 66 L16 44Z" />
        <ellipse cx="31.5" cy="21" rx="9" ry="11.5" />
      </g>
      <g transform="translate(262 194)" fill="#12041f" stroke="#ff3ea5" strokeWidth="1.4" strokeLinejoin="round">
        <path d="M24 28 L38 28 L53 38 L59 84 L52 86 L45 54 L44 86 L48 148 L38 148 L31 100 L24 148 L14 148 L18 86 L17 54 L10 86 L3 84 L9 38Z" />
        <ellipse cx="31" cy="15" rx="10.5" ry="12.5" />
        <path d="M20 10 C20 -4 44 -4 43 12 C36 4 28 8 20 10Z" />
        <path d="M22 13 L41 13 L39 19 L33 19 L31.5 15.5 L30 19 L24 19Z" fill="#22d3ee" stroke="none" />
      </g>
    </svg>
  );
}
