#!/usr/bin/env node
// Checks every text pairing of the Vitruvian theme against WCAG contrast, in both themes.
// Usage: node .claude/skills/vitruvian-design/scripts/contrast.mjs [theme.css]
//   (default: src/index.css if it holds the theme, else this skill's assets/theme.css)
// Exit 0: every pairing passes. Exit 1: a pairing fails (each is printed). Exit 2: unreadable theme.
// Text needs 4.5:1, the focus ring 3:1 (graphics). Translucent colours (#rrggbbaa) are composited
// on the surface they sit on before measuring.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fallback = join(here, "..", "assets", "theme.css");
let file = process.argv[2];
if (!file) file = existsSync("src/index.css") && readFileSync("src/index.css", "utf8").includes("--invert:") ? "src/index.css" : fallback;
let css;
try { css = readFileSync(file, "utf8"); } catch { console.error(`cannot read ${file}`); process.exit(2); }

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) return null;
  const body = css.slice(start, css.indexOf("}", start));
  const vars = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6,8})\b/g)) vars[m[1]] = m[2].toLowerCase();
  return vars;
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const alpha = (h) => (h.length === 9 ? parseInt(h.slice(7, 9), 16) / 255 : 1);
const over = (fg, bg) => { const a = alpha(fg), f = rgb(fg), b = rgb(bg); return "#" + f.map((c, i) => Math.round(c * a + b[i] * (1 - a)).toString(16).padStart(2, "0")).join(""); };
const lum = (h) => rgb(h).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, minimum]; background may be translucent over "background".
const pairs = [
  ["foreground", "background", 4.5], ["card-foreground", "card", 4.5], ["popover-foreground", "popover", 4.5],
  ["primary-foreground", "primary", 4.5], ["secondary-foreground", "secondary", 4.5], ["accent-foreground", "accent", 4.5],
  ["muted-foreground", "background", 4.5], ["muted-foreground", "card", 4.5], ["muted-foreground", "muted", 4.5],
  ["text-secondary", "background", 4.5], ["link", "background", 4.5], ["link", "card", 4.5],
  ["destructive-foreground", "background", 4.5], ["success-foreground", "background", 4.5],
  ["warning-foreground", "background", 4.5], ["info-foreground", "background", 4.5],
  ["invert-foreground", "invert", 4.5], ["sidebar-foreground", "sidebar", 4.5],
  ["ring", "background", 3],
];
const fixed = [["#ffffff", "destructive", 4.5, "white (coss destructive button)"]];

let failures = 0, checked = 0;
for (const [name, selector] of [["light", ":root"], ["dark", ".dark"]]) {
  const v = block(selector);
  if (!v || Object.keys(v).length < 20) { console.error(`${file}: no ${selector} theme block with its colours`); process.exit(2); }
  const surface = (key) => over(v[key], v.background);
  for (const [fg, bg, min] of pairs) {
    if (!v[fg] || !v[bg]) { console.log(`FAIL ${name}: --${fg} or --${bg} missing`); failures++; continue; }
    const back = surface(bg), r = ratio(over(v[fg], back), back);
    checked++;
    if (r < min) { console.log(`FAIL ${name}: --${fg} ${v[fg]} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1, needs ${min}:1`); failures++; }
  }
  for (const [hex, bg, min, label] of fixed) {
    const r = ratio(hex, surface(bg));
    checked++;
    if (r < min) { console.log(`FAIL ${name}: ${label} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1, needs ${min}:1`); failures++; }
  }
}
console.log(`${file}: ${checked} pairings checked in 2 themes, ${failures} failing`);
process.exit(failures ? 1 : 0);
