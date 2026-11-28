// Generates the Vitruvian brand SVGs into <out>/logo, <out>/illustration and <out>/mascot.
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
#SCOPE .vtv-wipe{transform:translateX(-320px);animation:vtv-wipe .75s cubic-bezier(.65,0,.35,1) var(--t,0s) forwards}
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
const WORD_FONT = "Inter, 'Inter Display', -apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
// In the animated files the text is revealed by a soft-edged mask sweeping left to right, as if inked after the symbol.
function logo(P, id, { slogan = false, anim = false } = {}) {
  const wipe = (key, t, y, h) => anim
    ? `<mask id="${id}${key}" maskUnits="userSpaceOnUse" x="80" y="${y}" width="290" height="${h}"><rect class="wipe" style="--t:${t}s" x="80" y="${y}" width="320" height="${h}" fill="url(#${id}soft)"/></mask>`
    : '';
  const masked = (key) => (anim ? ` mask="url(#${id}${key})"` : '');
  return `<defs><linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="${P.text}"/><stop offset="1" stop-color="${P.muted}"/></linearGradient>
${anim ? `<linearGradient id="${id}soft" x1="0" y1="0" x2="1" y2="0"><stop offset=".85" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>` : ''}
${wipe('m1', 0.95, 0, 80)}${slogan ? wipe('m2', 1.25, 78, 34) : ''}</defs>
<svg x="0" y="17" width="72.4" height="46" viewBox="${SPIRAL_VB}" overflow="visible">${spiral(P, id)}</svg>
<text x="90" y="63" font-family="${WORD_FONT}" font-weight="600" font-size="64" letter-spacing="-2.24" fill="url(#${id}w)"${masked('m1')}>Vitruvian</text>
${slogan ? `<text x="92" y="100" font-family="${WORD_FONT}" font-weight="400" font-size="20" letter-spacing="-0.2" fill="${P.muted}"${masked('m2')}>${SLOGAN}</text>` : ''}`;
}
// App icon / favicon: the symbol on a rounded square with a hairline border.
const appIcon = (P, id) => `<rect width="200" height="200" rx="44" fill="${P.bg}"/><rect x="1" y="1" width="198" height="198" rx="43" fill="none" stroke="${P.line}" stroke-width="2"/>
<svg x="24" y="62" width="152" height="96.5" viewBox="${SPIRAL_VB}" overflow="visible">${spiral(P, id, { grid: 2.6, arc: 5 })}</svg>`;

const svg = (body, { vb = '0 0 200 200', label = 'Vitruvian', anim = false } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${label}">\n${anim ? ANIM_CSS + '\n' : ''}${body}\n</svg>\n`;

// ---------------------------------------------------------------------------
// Kai (draft): the apprentice's copy of the drawing, with one limb at the wrong angle.
// Still drawn in the earlier solid-pictogram style; redraw in the technical style when Kai is settled.
const KAI = { bg: '#04060A', fig: '#ECECEC', circle: '#58C4DD', square: '#F9DC5C' };
function taper(a, b, w1, w2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const p = [[a[0] + nx * w1 / 2, a[1] + ny * w1 / 2], [b[0] + nx * w2 / 2, b[1] + ny * w2 / 2], [b[0] - nx * w2 / 2, b[1] - ny * w2 / 2], [a[0] - nx * w1 / 2, a[1] - ny * w1 / 2]];
  return `<polygon points="${p.map((q) => `${+q[0].toFixed(2)},${+q[1].toFixed(2)}`).join(' ')}"/><circle cx="${a[0]}" cy="${a[1]}" r="${w1 / 2}"/><circle cx="${b[0]}" cy="${b[1]}" r="${w2 / 2}"/>`;
}
const outline = (shapes, col, bg, t) => `<g fill="${col}" stroke="${col}" stroke-width="${t * 2}" stroke-linejoin="round">${shapes}</g><g fill="${bg}">${shapes}</g>`;
function kai(state, p = KAI) {
  const torso = '<path d="M82 69 Q100 63 118 69 L113 100 Q112 112 113 119 Q100 125 87 119 Q88 112 87 100 Z"/><rect x="95" y="58" width="10" height="10"/><ellipse cx="100" cy="49" rx="10.5" ry="12"/>';
  const wrongArm = taper([114, 73], [150, 118], 9, 5);
  const rightArm = taper([114, 73], [167, 50], 9, 5);
  const base = torso + taper([86, 73], [33, 50], 9, 5) + taper([93, 117], [60, 167], 13, 6) + taper([107, 117], [140, 167], 13, 6);
  const coral = '#FC6255', green = '#83C167';
  const q = `<text x="150" y="40" font-family="'Noto Serif', Georgia, serif" font-style="italic" font-size="34" fill="${p.circle}">?</text>`;
  let limbs = '';
  if (state === 'confident') limbs = `<g fill="${coral}">${wrongArm}</g>`;
  if (state === 'confused') limbs = `<g fill="${coral}" opacity=".85">${wrongArm}</g>${q}`;
  if (state === 'corrected') limbs = `<g opacity=".55">${outline(wrongArm, coral, p.bg, 1)}</g><line x1="122" y1="108" x2="146" y2="84" stroke="${coral}" stroke-width="2.4" stroke-linecap="round"/><g fill="${green}">${rightArm}</g>`;
  const frameKai = `<g fill="none" stroke-linecap="round"><path d="M 100 12 A 84 84 0 1 1 88 12.9" stroke="${p.circle}" stroke-width="1.6"/><rect x="30" y="40" width="140" height="140" stroke="${p.square}" stroke-width="1.6" transform="rotate(-2 100 110)"/></g>`;
  return `<rect width="200" height="200" fill="${p.bg}"/>${frameKai}<g fill="${p.fig}">${base}</g>${limbs}`;
}

// ---------------------------------------------------------------------------
for (const dir of ['logo', 'illustration', 'mascot']) mkdirSync(join(out, dir), { recursive: true });
const files = {
  // Logo (transparent background: use -dark on dark surfaces, -light on light ones)
  'logo/logo-dark.svg': svg(logo(DARK, 'l'), { vb: '0 0 360 80' }),
  'logo/logo-light.svg': svg(logo(LIGHT, 'l'), { vb: '0 0 360 80' }),
  'logo/logo-slogan-dark.svg': svg(logo(DARK, 'l', { slogan: true }), { vb: '0 0 360 112', label: `Vitruvian, ${SLOGAN}` }),
  'logo/logo-slogan-light.svg': svg(logo(LIGHT, 'l', { slogan: true }), { vb: '0 0 360 112', label: `Vitruvian, ${SLOGAN}` }),
  'logo/logo-animated-dark.svg': svg(logo(DARK, 'l', { anim: true }), { vb: '0 0 360 80', anim: true }),
  'logo/logo-animated-light.svg': svg(logo(LIGHT, 'l', { anim: true }), { vb: '0 0 360 80', anim: true }),
  'logo/logo-slogan-animated-dark.svg': svg(logo(DARK, 'l', { slogan: true, anim: true }), { vb: '0 0 360 112', label: `Vitruvian, ${SLOGAN}`, anim: true }),
  'logo/logo-slogan-animated-light.svg': svg(logo(LIGHT, 'l', { slogan: true, anim: true }), { vb: '0 0 360 112', label: `Vitruvian, ${SLOGAN}`, anim: true }),
  'logo/symbol-dark.svg': svg(spiral(DARK, 'y'), { vb: SPIRAL_VB }),
  'logo/symbol-light.svg': svg(spiral(LIGHT, 'y'), { vb: SPIRAL_VB }),
  'logo/icon-dark.svg': svg(appIcon(DARK, 'i')),
  'logo/icon-light.svg': svg(appIcon(LIGHT, 'i')),
  // Illustration: the Vitruvian figure as a technical drawing (hero image, loading screen, pitch opener)
  'illustration/vitruvian-dark.svg': svg(mark(DARK)),
  'illustration/vitruvian-light.svg': svg(mark(LIGHT)),
  'illustration/vitruvian-animated-dark.svg': svg(mark(DARK), { anim: true }),
  'illustration/vitruvian-animated-light.svg': svg(mark(LIGHT), { anim: true }),
  'mascot/kai-confident.svg': svg(kai('confident'), { label: 'Kai, confidently wrong' }),
  'mascot/kai-confused.svg': svg(kai('confused'), { label: 'Kai, confused' }),
  'mascot/kai-corrected.svg': svg(kai('corrected'), { label: 'Kai, corrected' }),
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
