// Generates the Vitruvian brand SVGs into <out>/logo and <out>/illustration.
// Usage (from the repo root): node branding/generate.mjs [out]   (default: the folder this script is in)
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = process.argv[2] ?? dirname(fileURLToPath(import.meta.url));
const SLOGAN = 'Prepare to learn.';

// Linear-style palette: near-black base, greyscale linework, one indigo/lavender accent.
const DARK = { bg: '#08090A', line: '#1C1D21', con: '#2A2C33', text: '#F7F8F8', muted: '#8A8F98', indigo: '#5E6AD2', lav: '#828FFF', glow: 0.22 };
const LIGHT = { bg: '#FBFBFC', line: '#E6E7EA', con: '#D3D5DA', text: '#0F1011', muted: '#62666D', indigo: '#5E6AD2', lav: '#828FFF', glow: 0.1 };

// ---------------------------------------------------------------------------
// Geometry (viewBox 0 0 200 200): circle centred on the navel (100, 96), r = 84; square 30..170.
// One closed body contour (arms level, legs together), so it can be drawn on like a pen stroke.
const BODY = 'M104 61 L104 66 Q105 69 116 70 L166 72 Q170.5 74 166 76.5 L116 79 Q113 81 112.5 92 L112 102 Q115 108 114.5 117 '
  + 'L111 175 Q113.5 179.5 109 180 L104.5 180 Q102.5 179 103 175 L101.2 126 Q100 122 98.8 126 L97 175 Q97.5 179 95.5 180 '
  + 'L91 180 Q86.5 179.5 89 175 L85.5 117 Q85 108 88 102 L87.5 92 Q87 81 84 79 L34 76.5 Q29.5 74 34 72 L84 70 Q95 69 96 66 L96 61 Z';
const r1 = (v) => +v.toFixed(1);
// Open outline of a tapered limb (second pose: arms raised, legs spread).
function limb(a, b, w1, w2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, r = w2 / 2;
  const p = (x, y) => `${r1(x)} ${r1(y)}`;
  return `M${p(a[0] + nx * w1 / 2, a[1] + ny * w1 / 2)} L${p(b[0] + nx * r, b[1] + ny * r)} A${r} ${r} 0 0 1 ${p(b[0] - nx * r, b[1] - ny * r)} L${p(a[0] - nx * w1 / 2, a[1] - ny * w1 / 2)}`;
}
const GHOST = [limb([108, 74], [167, 50], 9, 5), limb([92, 74], [33, 50], 9, 5), limb([104, 118], [141, 167], 12, 6), limb([96, 118], [59, 167], 12, 6)];

// Draw-on animation. Only embedded in the *-animated files; in the static files the classes do nothing.
// The builders below use the short classes s / fade / wipe; namespace() renames them to vtv-draw / vtv-fade / vtv-wipe
// and SCOPE becomes the file's root id, so the rules never leak into a page the SVG is inlined in.
const ANIM_CSS = `<style>
#SCOPE .vtv-draw{stroke-dasharray:1;stroke-dashoffset:1;animation:vtv-draw var(--d,.9s) cubic-bezier(.65,0,.35,1) var(--t,0s) forwards}
#SCOPE .vtv-fade{opacity:0;animation:vtv-fade .45s ease var(--t,0s) forwards}
#SCOPE .vtv-wipe{transform:translateX(-360px);animation:vtv-wipe .75s cubic-bezier(.65,0,.35,1) var(--t,0s) forwards}
@keyframes vtv-draw{to{stroke-dashoffset:0}}
@keyframes vtv-fade{to{opacity:var(--o,1)}}
@keyframes vtv-wipe{to{transform:translateX(0)}}
@media (prefers-reduced-motion:reduce){#SCOPE .vtv-draw,#SCOPE .vtv-fade,#SCOPE .vtv-wipe{animation:none;stroke-dashoffset:0;opacity:var(--o,1);transform:none}}
</style>`;
const ln = (x1, y1, x2, y2, t, d = '.45s') => `<line class="s" pathLength="1" style="--t:${t}s;--d:${d}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;

// The technical-drawing mark. `full` adds construction lines, hatching and proportion labels;
// the icon leaves them out and thickens the lines so it stays readable when small.
function mark(P, { full = true, icon = false, labels = true, id = 'v' } = {}) {
  const w = icon ? 2.6 : 1;
  const H = [37, 61, 73, 96, 120, 150, 180], V = [30, 65, 100, 135, 170];
  const cons = !full ? '' : `<g stroke="${P.con}" stroke-width="${0.5 * w}" stroke-linecap="round">
${H.map((y, i) => ln(4, y, 196, y, r1(i * 0.03))).join('')}
${V.map((x, i) => ln(x, 4, x, 196, r1(0.05 + i * 0.03))).join('')}
${ln(4, 16, 196, 176, 0.2, '.5s')}${ln(196, 16, 4, 176, 0.22, '.5s')}${ln(100, 96, 196, 40, 0.26, '.4s')}${ln(100, 96, 4, 40, 0.26, '.4s')}
</g>`;
  const step = 143 / 8;
  const ticks = !(full && labels) ? '' : `<g class="fade" style="--t:1.25s" stroke="${P.muted}" stroke-width=".6" fill="${P.muted}" font-family="'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace" font-size="5.2">
<line x1="14" y1="37" x2="14" y2="180"/>${Array.from({ length: 9 }, (_, i) => `<line x1="11.5" y1="${r1(37 + i * step)}" x2="16.5" y2="${r1(37 + i * step)}"/>`).join('')}
<text x="6" y="${r1(37 + step / 2 + 1.8)}" stroke="none">1</text><text x="6" y="${r1(180 - step / 2 + 1.8)}" stroke="none">8</text>
<line x1="30" y1="190" x2="170" y2="190"/><path d="M30 187 v6 M170 187 v6"/>
<rect x="80" y="186" width="40" height="8" fill="${P.bg}" stroke="none"/>
<text x="100" y="191.8" text-anchor="middle" stroke="none">h = span</text>
<text x="196" y="9" text-anchor="end" stroke="none" fill="${P.lav}">fig. 1</text>
</g>`;
  const hatch = !full ? '' : `<g class="fade" style="--t:1.05s;--o:.55" opacity=".55" clip-path="url(#${id}right)"><g clip-path="url(#${id}clip)" stroke="${P.muted}" stroke-width=".45">
${Array.from({ length: 34 }, (_, i) => { const x = r1(98 + i * 3.2); return `<line x1="${x}" y1="58" x2="${r1(x - 60)}" y2="190"/>`; }).join('')}
</g></g>`;
  const square = full
    ? `<g stroke="${P.muted}" stroke-width=".9">${ln(22, 40, 178, 40, 0.25, '.4s')}${ln(22, 180, 178, 180, 0.29, '.4s')}${ln(30, 32, 30, 188, 0.27, '.4s')}${ln(170, 32, 170, 188, 0.31, '.4s')}</g>`
    : `<rect class="s" pathLength="1" style="--t:.25s" x="30" y="40" width="140" height="140" stroke="${P.muted}" stroke-width="${2 * w}"/>`;
  return `<defs>
<linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.lav}"/><stop offset="1" stop-color="${P.indigo}"/></linearGradient>
<filter id="${id}g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${icon ? 3 : 1.8}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<radialGradient id="${id}f" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="${P.indigo}" stop-opacity="${P.glow}"/><stop offset="1" stop-color="${P.indigo}" stop-opacity="0"/></radialGradient>
<clipPath id="${id}clip"><path d="${BODY}"/></clipPath>
<clipPath id="${id}right"><rect x="101" y="0" width="100" height="200"/></clipPath>
</defs>
${icon ? `<rect width="200" height="200" rx="44" fill="${P.bg}"/><rect x="1" y="1" width="198" height="198" rx="43" fill="none" stroke="${P.line}" stroke-width="2"/>` : `<rect width="200" height="200" fill="${P.bg}"/>`}
${cons}
<circle class="fade" style="--t:.15s" cx="100" cy="96" r="84" fill="url(#${id}f)"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<circle class="s" pathLength="1" style="--t:.12s;--d:.75s" cx="100" cy="96" r="84" stroke="url(#${id}c)" stroke-width="${1.5 * w}" filter="url(#${id}g)" transform="rotate(-90 100 96)"/>
${full ? `<circle class="s" pathLength="1" style="--t:.2s;--d:.75s" cx="100" cy="96.6" r="85" stroke="${P.lav}" stroke-width=".5" opacity=".55" transform="rotate(-80 100 96)"/>` : ''}
${square}
<g stroke="${P.lav}" stroke-width="${0.9 * w}" opacity=".7">${GHOST.map((d, i) => `<path class="s" pathLength="1" style="--t:${r1(1 + i * 0.06)}s;--d:.55s" d="${d}"/>`).join('')}</g>
<path class="s" pathLength="1" style="--t:.45s;--d:1.1s" d="${BODY}" fill="${P.bg}" stroke="${P.text}" stroke-width="${1.3 * w}"/>
${full ? `<path class="s" pathLength="1" style="--t:.6s;--d:1.1s" d="${BODY}" stroke="${P.text}" stroke-width=".45" opacity=".5" transform="translate(.7 -.5)"/>` : ''}
<ellipse class="s" pathLength="1" style="--t:.35s;--d:.5s" cx="100" cy="49" rx="10.5" ry="12" fill="${P.bg}" stroke="${P.text}" stroke-width="${1.3 * w}"/>
${full ? `<ellipse class="s" pathLength="1" style="--t:.45s;--d:.5s" cx="100.6" cy="48.6" rx="10.8" ry="12.2" stroke="${P.text}" stroke-width=".45" opacity=".5"/>` : ''}
</g>
${hatch}
${full ? `<g class="fade" style="--t:1.05s;--o:.55" opacity=".55" clip-path="url(#${id}right)"><ellipse cx="100" cy="49" rx="9.7" ry="11.2" fill="none" stroke="${P.muted}" stroke-width=".4" stroke-dasharray="1.2 1.6"/></g>` : ''}
${ticks}`;
}

// ---------------------------------------------------------------------------
// The logo: golden-ratio spiral symbol + "Vitruvian" wordmark.
// Symbol geometry: a golden rectangle (88 × 54.4) split into squares, with the spiral through them.
const SPIRAL_VB = '4 20.8 92 58.4';
// The standalone symbol files pad the art by 8 units on every side, so the 4-unit stroke and the glow are never clipped.
const SYMBOL_VB = '-4 12.8 108 74.4';
const SPIRAL_GRID = 'M6 22.8 H94 V77.2 H6 Z M60.4 22.8 V77.2 M60.4 56.4 H94 M73.2 56.4 V77.2 M60.4 64.4 H73.2 M68.4 56.4 V64.4';
const SPIRAL_ARC = 'M6 77.2 A54.4 54.4 0 0 1 60.4 22.8 A33.6 33.6 0 0 1 94 56.4 A20.8 20.8 0 0 1 73.2 77.2 A12.8 12.8 0 0 1 60.4 64.4 A8 8 0 0 1 68.4 56.4';
// Grid pieces in drawing order: the outer rectangle, then each divider just before the spiral reaches it.
const SPIRAL_STEPS = [
  ['M6 22.8 H94 V77.2 H6 Z', 0, 0.5],
  ['M60.4 22.8 V77.2', 0.3, 0.3],
  ['M60.4 56.4 H94', 0.55, 0.3],
  ['M73.2 56.4 V77.2', 0.75, 0.25],
  ['M60.4 64.4 H73.2', 0.88, 0.2],
  ['M68.4 56.4 V64.4', 0.96, 0.2],
];
function spiral(P, id, { grid = 2, arc = 4 } = {}) {
  return `<defs>
<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.lav}"/><stop offset="1" stop-color="${P.indigo}"/></linearGradient>
<filter id="${id}sg" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<g fill="none" stroke-linecap="round">
<rect class="fade" style="--t:1.1s" x="6" y="22.8" width="54.4" height="54.4" fill="${P.lav}" fill-opacity=".12" stroke="none"/>
<g stroke="${P.muted}" stroke-width="${grid}">${SPIRAL_STEPS.map(([d, t, dur]) => `<path class="s" pathLength="1" style="--t:${t}s;--d:${dur}s" d="${d}"/>`).join('')}</g>
<path class="s" pathLength="1" style="--t:.35s;--d:1.1s" d="${SPIRAL_ARC}" stroke="url(#${id}s)" stroke-width="${arc}" filter="url(#${id}sg)"/>
</g>`;
}
// Wordmark: Inter Semibold, sentence case, tight tracking (-0.035 em), Linear's white-to-grey headline gradient.
// Both lines are outlined to paths (no live <text>), so every file looks the same with or without Inter installed.
// Outlined once from Inter 4 (inter-ui) with HarfBuzz shaping (default kerning) and the tracking below; origin at the
// baseline start. WORD: Inter SemiBold 64, letter-spacing -2.24. SLOGAN_PATH: "{SLOGAN}" in Inter Regular 20, letter-spacing -0.2.
// To change the text, re-outline it with any font tool and paste the path data here.
const WORD_PATH = 'M18.16 0 1.56 -46.56H10.72L18.97 -22.38Q19.97 -19.28 21.08 -15.38Q22.19 -11.47 23.5 -6.66Q25.97 -16.22 27.91 -22.38L35.91 -46.56H45.03L28.72 0ZM48.63 0V-34.94H56.76V0ZM52.7 -39.88Q50.76 -39.88 49.37 -41.17Q47.98 -42.47 47.98 -44.34Q47.98 -46.19 49.37 -47.48Q50.76 -48.78 52.7 -48.78Q54.67 -48.78 56.06 -47.48Q57.45 -46.19 57.45 -44.34Q57.45 -42.47 56.06 -41.17Q54.67 -39.88 52.7 -39.88ZM79.3 -34.94V-28.56H72.55V-9.84Q72.55 -7.94 73.35 -7.05Q74.14 -6.16 76.02 -6.16Q76.58 -6.16 77.49 -6.3Q78.39 -6.44 78.99 -6.56L80.27 -0.28Q78.93 0.12 77.52 0.3Q76.11 0.47 74.83 0.47Q69.8 0.47 67.11 -2.03Q64.43 -4.53 64.43 -9.16V-28.56H59.46V-34.94H64.43V-43.25H72.55V-34.94ZM83.5 0V-34.94H91.37V-29.09H91.75Q92.69 -32.12 95.03 -33.77Q97.37 -35.41 100.37 -35.41Q101.94 -35.41 103.34 -35.19V-27.72Q102.84 -27.84 101.72 -27.98Q100.59 -28.12 99.5 -28.12Q96.09 -28.12 93.86 -26.02Q91.62 -23.91 91.62 -20.56V0ZM118.63 0.44Q113.23 0.44 109.95 -3Q106.66 -6.44 106.66 -12.72V-34.94H114.79V-13.97Q114.79 -10.47 116.62 -8.47Q118.45 -6.47 121.63 -6.47Q124.88 -6.47 126.98 -8.56Q129.07 -10.66 129.07 -14.47V-34.94H137.23V0H129.51L129.45 -7Q126.32 0.44 118.63 0.44ZM153.52 0 140.52 -34.94H149.21L155.58 -15.94Q156.36 -13.62 156.97 -11.28Q157.58 -8.94 158.17 -6.56Q158.74 -8.94 159.33 -11.28Q159.92 -13.62 160.71 -15.94L167.05 -34.94H175.67L162.61 0ZM178.93 0V-34.94H187.06V0ZM183 -39.88Q181.06 -39.88 179.67 -41.17Q178.28 -42.47 178.28 -44.34Q178.28 -46.19 179.67 -47.48Q181.06 -48.78 183 -48.78Q184.97 -48.78 186.36 -47.48Q187.75 -46.19 187.75 -44.34Q187.75 -42.47 186.36 -41.17Q184.97 -39.88 183 -39.88ZM203.19 0.72Q199.88 0.72 197.23 -0.48Q194.57 -1.69 193.04 -4.03Q191.51 -6.38 191.51 -9.81Q191.51 -13.75 193.43 -15.92Q195.35 -18.09 198.4 -19.08Q201.44 -20.06 204.82 -20.41Q209.38 -20.91 211.41 -21.33Q213.44 -21.75 213.44 -23.56V-23.72Q213.44 -26.28 211.88 -27.7Q210.32 -29.12 207.35 -29.12Q204.29 -29.12 202.48 -27.78Q200.66 -26.44 200.04 -24.72L192.51 -26.25Q194.04 -30.88 198.05 -33.12Q202.07 -35.38 207.32 -35.38Q209.79 -35.38 212.3 -34.8Q214.82 -34.22 216.91 -32.86Q219.01 -31.5 220.29 -29.17Q221.57 -26.84 221.57 -23.34V0H213.79V-4.81H213.48Q212.32 -2.56 209.79 -0.92Q207.26 0.72 203.19 0.72ZM205.29 -5.31Q209.04 -5.31 211.27 -7.47Q213.51 -9.62 213.51 -12.53V-16.66Q212.94 -16.22 211.51 -15.89Q210.07 -15.56 208.46 -15.33Q206.85 -15.09 205.79 -14.94Q203.04 -14.56 201.21 -13.44Q199.38 -12.31 199.38 -9.91Q199.38 -7.66 201.04 -6.48Q202.69 -5.31 205.29 -5.31ZM236.08 -20.47V0H227.95V-34.94H235.64L235.74 -27.97Q238.86 -35.38 246.55 -35.38Q251.95 -35.38 255.22 -31.94Q258.49 -28.5 258.49 -22.22V0H250.36V-20.97Q250.36 -24.47 248.55 -26.47Q246.74 -28.47 243.55 -28.47Q240.3 -28.47 238.19 -26.38Q236.08 -24.28 236.08 -20.47Z';
const SLOGAN_PATH = 'M1.76 0V-14.55H6.74Q8.44 -14.55 9.54 -13.93Q10.63 -13.31 11.17 -12.27Q11.7 -11.22 11.7 -9.92Q11.7 -8.62 11.17 -7.57Q10.63 -6.51 9.54 -5.89Q8.45 -5.26 6.75 -5.26H3.61V0ZM3.61 -6.89H6.66Q8.39 -6.89 9.12 -7.76Q9.85 -8.62 9.85 -9.92Q9.85 -11.21 9.12 -12.07Q8.39 -12.92 6.64 -12.92H3.61ZM14.12 0V-10.92H15.82V-9.24H15.93Q16.24 -10.07 17.01 -10.57Q17.79 -11.07 18.76 -11.07Q18.96 -11.07 19.23 -11.06Q19.5 -11.05 19.65 -11.04V-9.28Q19.58 -9.3 19.26 -9.34Q18.95 -9.38 18.6 -9.38Q17.42 -9.38 16.65 -8.66Q15.87 -7.94 15.87 -6.84V0ZM25.7 0.23Q24.12 0.23 22.97 -0.47Q21.83 -1.17 21.21 -2.43Q20.59 -3.69 20.59 -5.37Q20.59 -7.05 21.19 -8.33Q21.8 -9.61 22.91 -10.33Q24.01 -11.05 25.5 -11.05Q26.37 -11.05 27.21 -10.77Q28.06 -10.48 28.75 -9.84Q29.43 -9.2 29.84 -8.15Q30.25 -7.11 30.25 -5.6V-4.86H22.36Q22.43 -3.15 23.35 -2.24Q24.26 -1.33 25.71 -1.33Q26.68 -1.33 27.38 -1.75Q28.08 -2.18 28.38 -3.01L30.08 -2.54Q29.7 -1.3 28.54 -0.53Q27.38 0.23 25.7 0.23ZM22.37 -6.35H28.47Q28.34 -7.74 27.59 -8.62Q26.85 -9.49 25.5 -9.49Q24.56 -9.49 23.88 -9.05Q23.2 -8.61 22.81 -7.9Q22.42 -7.19 22.37 -6.35ZM32.57 4.08V-10.92H34.27V-9.17H34.47Q34.65 -9.46 34.99 -9.91Q35.32 -10.35 35.94 -10.7Q36.57 -11.05 37.63 -11.05Q39 -11.05 40.04 -10.37Q41.08 -9.69 41.67 -8.42Q42.26 -7.16 42.26 -5.43Q42.26 -3.69 41.68 -2.42Q41.09 -1.15 40.05 -0.46Q39.01 0.23 37.64 0.23Q36.61 0.23 35.97 -0.12Q35.34 -0.48 35 -0.93Q34.65 -1.39 34.47 -1.69H34.33V4.08ZM37.38 -1.34Q38.4 -1.34 39.09 -1.89Q39.78 -2.44 40.13 -3.37Q40.47 -4.31 40.47 -5.45Q40.47 -6.58 40.13 -7.5Q39.79 -8.41 39.1 -8.95Q38.41 -9.48 37.38 -9.48Q35.87 -9.48 35.09 -8.37Q34.31 -7.26 34.31 -5.45Q34.31 -3.62 35.1 -2.48Q35.89 -1.34 37.38 -1.34ZM47.87 0.25Q46.84 0.25 45.99 -0.14Q45.15 -0.53 44.65 -1.28Q44.15 -2.03 44.15 -3.11Q44.15 -4.04 44.52 -4.63Q44.89 -5.21 45.51 -5.55Q46.13 -5.89 46.89 -6.05Q47.64 -6.22 48.4 -6.32Q49.38 -6.45 49.99 -6.51Q50.61 -6.58 50.9 -6.75Q51.2 -6.91 51.2 -7.31V-7.37Q51.2 -8.39 50.63 -8.95Q50.05 -9.51 48.92 -9.51Q47.74 -9.51 47.07 -9Q46.41 -8.49 46.15 -7.91L44.46 -8.47Q44.88 -9.46 45.6 -10.02Q46.31 -10.59 47.17 -10.82Q48.03 -11.05 48.87 -11.05Q49.41 -11.05 50.11 -10.92Q50.81 -10.79 51.46 -10.4Q52.11 -10.01 52.53 -9.24Q52.96 -8.48 52.96 -7.2V0H51.23V-1.48H51.11Q50.93 -1.1 50.52 -0.7Q50.11 -0.29 49.45 -0.02Q48.8 0.25 47.87 0.25ZM48.17 -1.3Q49.15 -1.3 49.83 -1.68Q50.5 -2.06 50.85 -2.67Q51.2 -3.28 51.2 -3.95V-5.46Q51.09 -5.33 50.73 -5.23Q50.37 -5.13 49.91 -5.05Q49.44 -4.97 49.01 -4.92Q48.58 -4.86 48.32 -4.83Q47.69 -4.76 47.13 -4.57Q46.58 -4.38 46.25 -4.01Q45.92 -3.64 45.92 -3.02Q45.92 -2.17 46.56 -1.73Q47.2 -1.3 48.17 -1.3ZM55.85 0V-10.92H57.54V-9.24H57.66Q57.96 -10.07 58.74 -10.57Q59.52 -11.07 60.49 -11.07Q60.69 -11.07 60.96 -11.06Q61.23 -11.05 61.38 -11.04V-9.28Q61.3 -9.3 60.99 -9.34Q60.68 -9.38 60.33 -9.38Q59.15 -9.38 58.38 -8.66Q57.6 -7.94 57.6 -6.84V0ZM67.43 0.23Q65.85 0.23 64.7 -0.47Q63.56 -1.17 62.94 -2.43Q62.32 -3.69 62.32 -5.37Q62.32 -7.05 62.92 -8.33Q63.53 -9.61 64.63 -10.33Q65.74 -11.05 67.23 -11.05Q68.1 -11.05 68.94 -10.77Q69.79 -10.48 70.47 -9.84Q71.16 -9.2 71.57 -8.15Q71.98 -7.11 71.98 -5.6V-4.86H64.09Q64.16 -3.15 65.07 -2.24Q65.99 -1.33 67.44 -1.33Q68.41 -1.33 69.11 -1.75Q69.81 -2.18 70.11 -3.01L71.81 -2.54Q71.43 -1.3 70.27 -0.53Q69.11 0.23 67.43 0.23ZM64.1 -6.35H70.2Q70.07 -7.74 69.32 -8.62Q68.58 -9.49 67.23 -9.49Q66.29 -9.49 65.61 -9.05Q64.93 -8.61 64.54 -7.9Q64.15 -7.19 64.1 -6.35ZM84.02 -10.92V-9.41H81.78V-2.83Q81.78 -2.1 82.08 -1.76Q82.37 -1.43 83.07 -1.43Q83.23 -1.43 83.49 -1.46Q83.75 -1.5 83.97 -1.54L84.33 -0.06Q84.05 0.04 83.71 0.09Q83.36 0.14 83.02 0.14Q81.6 0.14 80.81 -0.61Q80.02 -1.36 80.02 -2.7V-9.41H78.38V-10.92H80.02V-13.52H81.78V-10.92ZM90.32 0.23Q88.83 0.23 87.72 -0.47Q86.6 -1.17 85.97 -2.44Q85.35 -3.71 85.35 -5.39Q85.35 -7.1 85.97 -8.37Q86.6 -9.65 87.72 -10.35Q88.83 -11.05 90.32 -11.05Q91.81 -11.05 92.94 -10.35Q94.06 -9.65 94.68 -8.37Q95.31 -7.1 95.31 -5.39Q95.31 -3.71 94.68 -2.44Q94.06 -1.17 92.94 -0.47Q91.81 0.23 90.32 0.23ZM90.32 -1.34Q91.42 -1.34 92.14 -1.9Q92.85 -2.47 93.19 -3.39Q93.53 -4.32 93.53 -5.39Q93.53 -6.47 93.19 -7.41Q92.85 -8.34 92.14 -8.91Q91.42 -9.48 90.32 -9.48Q89.23 -9.48 88.52 -8.91Q87.82 -8.34 87.48 -7.41Q87.14 -6.48 87.14 -5.39Q87.14 -4.32 87.48 -3.39Q87.82 -2.47 88.52 -1.9Q89.23 -1.34 90.32 -1.34ZM104.85 -14.55V0H103.09V-14.55ZM112.33 0.23Q110.74 0.23 109.6 -0.47Q108.45 -1.17 107.83 -2.43Q107.21 -3.69 107.21 -5.37Q107.21 -7.05 107.81 -8.33Q108.42 -9.61 109.53 -10.33Q110.64 -11.05 112.12 -11.05Q112.99 -11.05 113.84 -10.77Q114.68 -10.48 115.37 -9.84Q116.06 -9.2 116.47 -8.15Q116.88 -7.11 116.88 -5.6V-4.86H108.99Q109.06 -3.15 109.97 -2.24Q110.88 -1.33 112.34 -1.33Q113.3 -1.33 114 -1.75Q114.7 -2.18 115 -3.01L116.7 -2.54Q116.32 -1.3 115.16 -0.53Q114.01 0.23 112.33 0.23ZM109 -6.35H115.09Q114.96 -7.74 114.22 -8.62Q113.47 -9.49 112.12 -9.49Q111.18 -9.49 110.51 -9.05Q109.83 -8.61 109.44 -7.9Q109.05 -7.19 109 -6.35ZM122.45 0.25Q121.41 0.25 120.57 -0.14Q119.72 -0.53 119.23 -1.28Q118.73 -2.03 118.73 -3.11Q118.73 -4.04 119.1 -4.63Q119.47 -5.21 120.09 -5.55Q120.71 -5.89 121.46 -6.05Q122.21 -6.22 122.98 -6.32Q123.95 -6.45 124.57 -6.51Q125.18 -6.58 125.48 -6.75Q125.78 -6.91 125.78 -7.31V-7.37Q125.78 -8.39 125.2 -8.95Q124.63 -9.51 123.49 -9.51Q122.31 -9.51 121.65 -9Q120.98 -8.49 120.73 -7.91L119.04 -8.47Q119.46 -9.46 120.17 -10.02Q120.89 -10.59 121.75 -10.82Q122.61 -11.05 123.44 -11.05Q123.99 -11.05 124.69 -10.92Q125.39 -10.79 126.04 -10.4Q126.69 -10.01 127.11 -9.24Q127.54 -8.48 127.54 -7.2V0H125.81V-1.48H125.69Q125.51 -1.1 125.1 -0.7Q124.69 -0.29 124.03 -0.02Q123.38 0.25 122.45 0.25ZM122.75 -1.3Q123.73 -1.3 124.4 -1.68Q125.08 -2.06 125.43 -2.67Q125.78 -3.28 125.78 -3.95V-5.46Q125.67 -5.33 125.31 -5.23Q124.95 -5.13 124.48 -5.05Q124.02 -4.97 123.59 -4.92Q123.15 -4.86 122.9 -4.83Q122.26 -4.76 121.71 -4.57Q121.16 -4.38 120.83 -4.01Q120.5 -3.64 120.5 -3.02Q120.5 -2.17 121.14 -1.73Q121.77 -1.3 122.75 -1.3ZM130.42 0V-10.92H132.12V-9.24H132.24Q132.54 -10.07 133.32 -10.57Q134.09 -11.07 135.07 -11.07Q135.27 -11.07 135.53 -11.06Q135.8 -11.05 135.96 -11.04V-9.28Q135.88 -9.3 135.57 -9.34Q135.26 -9.38 134.91 -9.38Q133.72 -9.38 132.95 -8.66Q132.18 -7.94 132.18 -6.84V0ZM139.82 -6.54V0H138.06V-10.92H139.75L139.76 -8.9Q140.29 -10.06 141.15 -10.56Q142 -11.05 143.1 -11.05Q144.76 -11.05 145.78 -10.03Q146.79 -9 146.79 -6.93V0H145.04V-6.79Q145.04 -8.05 144.38 -8.76Q143.72 -9.47 142.58 -9.47Q141.39 -9.47 140.61 -8.71Q139.82 -7.94 139.82 -6.54ZM151.02 0.13Q150.47 0.13 150.09 -0.26Q149.7 -0.64 149.7 -1.19Q149.7 -1.74 150.09 -2.12Q150.47 -2.51 151.02 -2.51Q151.57 -2.51 151.95 -2.12Q152.34 -1.74 152.34 -1.19Q152.34 -0.64 151.95 -0.26Q151.57 0.13 151.02 0.13Z';
const WORD_ASC = 62.0, WORD_DESC = 15.44; // the em box the gradient spans, as it did on the live text
// In the animated files the text is revealed by a soft-edged mask sweeping left to right, as if inked after the symbol.
function logo(P, id, { slogan = false, anim = false } = {}) {
  const wipe = (key, t, y, h) => anim
    ? `<mask id="${id}${key}" maskUnits="userSpaceOnUse" x="80" y="${y}" width="300" height="${h}"><rect class="wipe" style="--t:${t}s" x="80" y="${y}" width="360" height="${h}" fill="url(#${id}soft)"/></mask>`
    : '';
  const masked = (key) => (anim ? ` mask="url(#${id}${key})"` : '');
  return `<defs><linearGradient id="${id}w" gradientUnits="userSpaceOnUse" x1="0" y1="${-WORD_ASC}" x2="0" y2="${WORD_DESC}"><stop offset=".35" stop-color="${P.text}"/><stop offset="1" stop-color="${P.muted}"/></linearGradient>
${anim ? `<linearGradient id="${id}soft" x1="0" y1="0" x2="1" y2="0"><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>` : ''}
${wipe('m1', 0.95, 0, 80)}${slogan ? wipe('m2', 1.25, 78, 34) : ''}</defs>
<svg x="0" y="17" width="72.4" height="46" viewBox="${SPIRAL_VB}" overflow="visible">${spiral(P, id)}</svg>
<g${masked('m1')}><path transform="translate(90 63)" d="${WORD_PATH}" fill="url(#${id}w)"/></g>
${slogan ? `<g${masked('m2')}><path transform="translate(92 100)" d="${SLOGAN_PATH}" fill="${P.muted}"/></g>` : ''}`;
}
// App icon / favicon: the symbol on a rounded square with a hairline border.
const appIcon = (P, id) => `<rect width="200" height="200" rx="44" fill="${P.bg}"/><rect x="1" y="1" width="198" height="198" rx="43" fill="none" stroke="${P.line}" stroke-width="2"/>
<svg x="24" y="62" width="152" height="96.5" viewBox="${SPIRAL_VB}" overflow="visible">${spiral(P, id, { grid: 2.6, arc: 5 })}</svg>`;

const svg = (body, { vb = '0 0 200 200', label = 'Vitruvian', anim = false } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${label}">\n${anim ? ANIM_CSS + '\n' : ''}${body}\n</svg>\n`;

// ---------------------------------------------------------------------------
// The mascot is not generated here: it is the animated canvas in mascot/orb.js.
for (const dir of ['logo', 'illustration']) mkdirSync(join(out, dir), { recursive: true });
// Clear space: 12 units left of the symbol (its stroke edge is at x = 0), about 12 right of the wordmark, 14+ above and below.
const LOGO_VB = '-12 0 376 80', SLOGAN_VB = '-12 0 376 116';
const files = {
  // Logo (transparent background: use -dark on dark surfaces, -light on light ones)
  'logo/logo-dark.svg': svg(logo(DARK, 'l'), { vb: LOGO_VB }),
  'logo/logo-light.svg': svg(logo(LIGHT, 'l'), { vb: LOGO_VB }),
  'logo/logo-slogan-dark.svg': svg(logo(DARK, 'l', { slogan: true }), { vb: SLOGAN_VB, label: `Vitruvian, ${SLOGAN}` }),
  'logo/logo-slogan-light.svg': svg(logo(LIGHT, 'l', { slogan: true }), { vb: SLOGAN_VB, label: `Vitruvian, ${SLOGAN}` }),
  'logo/logo-animated-dark.svg': svg(logo(DARK, 'l', { anim: true }), { vb: LOGO_VB, anim: true }),
  'logo/logo-animated-light.svg': svg(logo(LIGHT, 'l', { anim: true }), { vb: LOGO_VB, anim: true }),
  'logo/logo-slogan-animated-dark.svg': svg(logo(DARK, 'l', { slogan: true, anim: true }), { vb: SLOGAN_VB, label: `Vitruvian, ${SLOGAN}`, anim: true }),
  'logo/logo-slogan-animated-light.svg': svg(logo(LIGHT, 'l', { slogan: true, anim: true }), { vb: SLOGAN_VB, label: `Vitruvian, ${SLOGAN}`, anim: true }),
  'logo/symbol-dark.svg': svg(spiral(DARK, 'y'), { vb: SYMBOL_VB }),
  'logo/symbol-light.svg': svg(spiral(LIGHT, 'y'), { vb: SYMBOL_VB }),
  'logo/icon-dark.svg': svg(appIcon(DARK, 'i')),
  'logo/icon-light.svg': svg(appIcon(LIGHT, 'i')),
  // Illustration: the Vitruvian figure as a technical drawing (hero image, loading screen, pitch opener)
  'illustration/vitruvian-dark.svg': svg(mark(DARK)),
  'illustration/vitruvian-light.svg': svg(mark(LIGHT)),
  'illustration/vitruvian-animated-dark.svg': svg(mark(DARK), { anim: true }),
  'illustration/vitruvian-animated-light.svg': svg(mark(LIGHT), { anim: true }),
};
// Give every file its own id prefix (from its file name) and namespaced animation classes,
// so any number of these SVGs can be inlined on one page without clashing.
const CLASSES = { s: 'vtv-draw', fade: 'vtv-fade', wipe: 'vtv-wipe' };
function namespace(name, body) {
  const scope = `vtv-${basename(name, '.svg')}`;
  return body
    .replace('<svg xmlns=', `<svg id="${scope}" xmlns=`)
    .replace(/\bid="(?!vtv-)([\w-]+)"/g, `id="${scope}-$1"`)
    .replace(/url\(#([\w-]+)\)/g, `url(#${scope}-$1)`)
    .replace(/class="(s|fade|wipe)"/g, (_, c) => `class="${CLASSES[c]}"`)
    .replaceAll('#SCOPE', `#${scope}`);
}
for (const [name, body] of Object.entries(files)) writeFileSync(join(out, name), namespace(name, body));
console.log(Object.keys(files).join('\n'));
