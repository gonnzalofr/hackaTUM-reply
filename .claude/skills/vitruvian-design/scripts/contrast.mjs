#!/usr/bin/env node
// Checks every text pairing of the Vitruvian theme against WCAG contrast, in both themes.
// Usage: node .claude/skills/vitruvian-design/scripts/contrast.mjs [theme.css]
//   (default: src/index.css)
// Exit 0: every pairing passes. Exit 1: a pairing fails (each is printed). Exit 2: unreadable theme.
// Text needs 4.5:1, the focus ring and the chart series 3:1 (graphics). Translucent colours (#rrggbbaa) are composited
// on the surface they sit on before measuring.
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? "src/index.css";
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
  // status text on the surfaces it is set on (cards, panels, floating)
  ["destructive-foreground", "card", 4.5], ["success-foreground", "card", 4.5],
  ["warning-foreground", "card", 4.5], ["info-foreground", "card", 4.5],
  ["destructive-foreground", "surface-2", 4.5], ["success-foreground", "surface-2", 4.5],
  ["warning-foreground", "surface-2", 4.5], ["info-foreground", "surface-2", 4.5],
  ["destructive-foreground", "popover", 4.5], ["success-foreground", "popover", 4.5],
  ["warning-foreground", "popover", 4.5], ["info-foreground", "popover", 4.5],
  ["invert-foreground", "invert", 4.5], ["sidebar-foreground", "sidebar", 4.5],
  ["ring", "background", 3],
  // chart series (graphics, 3:1) on the card they are drawn on
  ...[1, 2, 3, 4, 5].map((n) => [`chart-${n}`, "card", 3]),
];
// Concept-state pills: status text on its own fill at 10% over the surface it sits on.
const tinted = [];
for (const surface of ["background", "card", "surface-2"]) {
  for (const [fg, fill, label] of [
    ["destructive-foreground", "destructive", "struggling pill"],
    ["warning-foreground", "warning", "introduced pill"],
    ["success-foreground", "success", "consolidated pill"],
  ]) tinted.push([fg, fill, 10, surface, 4.5, label]);
}
// The danger Button is solid --destructive with white text; hover darkens it (brightness .9), which only raises the ratio.
const fixed = [["#ffffff", "destructive", 4.5, "white on the danger button"], ["#ffffff", "destructive-hover", 4.5, "white on the danger button, hovered"]];

let failures = 0, checked = 0;
for (const [name, selector] of [["light", ":root"], ["dark", ".dark"]]) {
  const v = block(selector);
  if (!v || Object.keys(v).length < 20) { console.error(`${file}: no ${selector} theme block with its colours`); process.exit(2); }
  v["destructive-hover"] = "#" + rgb(v.destructive).map((c) => Math.round(c * 0.9).toString(16).padStart(2, "0")).join("");
  const surface = (key) => over(v[key], v.background);
  for (const [fg, bg, min] of pairs) {
    if (!v[fg] || !v[bg]) { console.log(`FAIL ${name}: --${fg} or --${bg} missing`); failures++; continue; }
    const back = surface(bg), r = ratio(over(v[fg], back), back);
    checked++;
    if (r < min) { console.log(`FAIL ${name}: --${fg} ${v[fg]} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1, needs ${min}:1`); failures++; }
  }
  for (const [fg, fill, pct, bg, min, label] of tinted) {
    if (!v[fg] || !v[fill] || !v[bg]) { console.log(`FAIL ${name}: --${fg}, --${fill} or --${bg} missing`); failures++; continue; }
    const back = surface(bg);
    const tint = over(v[fill].slice(0, 7) + Math.round(pct * 2.55).toString(16).padStart(2, "0"), back);
    const r = ratio(over(v[fg], tint), tint);
    checked++;
    if (r < min) { console.log(`FAIL ${name}: --${fg} ${v[fg]} on ${pct}% --${fill} over --${bg} (${label}) is ${r.toFixed(2)}:1, needs ${min}:1`); failures++; }
  }
  for (const [hex, bg, min, label] of fixed) {
    const r = ratio(hex, surface(bg));
    checked++;
    if (r < min) { console.log(`FAIL ${name}: ${label} on --${bg} ${v[bg]} is ${r.toFixed(2)}:1, needs ${min}:1`); failures++; }
  }
}
console.log(`${file}: ${checked} pairings checked in 2 themes, ${failures} failing`);
process.exit(failures ? 1 : 0);
