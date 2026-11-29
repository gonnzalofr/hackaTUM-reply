/**
 * Visual card formulas in public/visuals/manifest.json are mostly plain Unicode text ("Δy / Δx", "x ↦ f(x)"),
 * while some use TeX syntax ("lim_{h→0}", "e^{iπ}", "∫_a^b", "proj_u(v)"), occasionally paired with separators
 * ("|") or parenthetical prose notes.
 *
 * - Strings that already contain `$…$` or `$$…$$` delimiters are returned unchanged.
 * - Plain Unicode strings with no TeX markers return `null` so callers render them as text (KaTeX math mode
 *   strips spaces between words).
 * - Mixed TeX + prose/separator strings wrap only TeX segments in `$…$` so English words and separators keep
 *   their spacing outside math mode.
 */
const EXISTING_MATH = /\$\$[\s\S]+?\$\$|(?<!\\)\$[^$\n]+?(?<!\\)\$/
const TEX_MARKERS = /\\[^\s]|\^(?:\{|[A-Za-z0-9])|_(?:\{|[A-Za-z0-9](?![A-Za-z0-9_]))/
const PROSE_PAREN = /(\([^()]+\))/
const MATH_OPERATORS = new Set([
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'log',
  'exp',
  'det',
  'lim',
  'proj',
  'rank',
  'span',
  'min',
  'max',
  'mod',
  'gcd',
  'dim',
  'ker',
  'deg',
  'arg',
  'sup',
  'inf',
])

function hasProseWord(s: string): boolean {
  const words = s.match(/[A-Za-z]{3,}/g)
  return words !== null && words.some((w) => !MATH_OPERATORS.has(w.toLowerCase()))
}

function wrapTexSegment(expr: string): string {
  const trimmed = expr.trim()
  if (!trimmed || !TEX_MARKERS.test(trimmed)) return trimmed
  const normalized = trimmed
    .replace(/(?<!\\)\blim_/g, '\\lim_')
    .replace(/(?<!\\)\bproj_/g, '\\operatorname{proj}_')
    .replace(/(?<!\\)\b(cos|sin|tan)\(/g, '\\$1(')
  return `$${normalized}$`
}

function transformClause(clause: string): string {
  if (!TEX_MARKERS.test(clause)) return clause
  const parts = clause.split(PROSE_PAREN)
  if (parts.length === 1) return wrapTexSegment(clause)

  let out = ''
  let pendingMath = ''
  const flushMath = () => {
    if (!pendingMath) return
    const lead = pendingMath.match(/^\s*/)?.[0] ?? ''
    const trail = pendingMath.match(/\s*$/)?.[0] ?? ''
    const core = pendingMath.trim()
    out += core ? `${lead}${wrapTexSegment(core)}${trail}` : pendingMath
    pendingMath = ''
  }

  for (const part of parts) {
    if (!part) continue
    const isProseParen = part.startsWith('(') && part.endsWith(')') && !TEX_MARKERS.test(part) && hasProseWord(part)
    if (isProseParen) {
      flushMath()
      out += part
    } else {
      pendingMath += part
    }
  }
  flushMath()
  return out
}

/** Split top-level (depth-0) ` | ` and multi-space separators so nested `P(A_1 | B_1)` stays intact. */
function splitTopLevelClauses(s: string): Array<{ text: string; isSep: boolean }> {
  const out: Array<{ text: string; isSep: boolean }> = []
  let depth = 0
  let start = 0
  let i = 0

  while (i < s.length) {
    const ch = s[i]
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++
      i++
      continue
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1)
      i++
      continue
    }
    if (depth === 0 && /\s/.test(ch)) {
      const rest = s.slice(i)
      const pipeMatch = rest.match(/^\s+\|\s+/)
      if (pipeMatch) {
        if (i > start) out.push({ text: s.slice(start, i), isSep: false })
        out.push({ text: ' | ', isSep: true })
        i += pipeMatch[0].length
        start = i
        continue
      }
      const spaceMatch = rest.match(/^\s{2,}/)
      if (spaceMatch) {
        if (i > start) out.push({ text: s.slice(start, i), isSep: false })
        out.push({ text: ' ', isSep: true })
        i += spaceMatch[0].length
        start = i
        continue
      }
    }
    i++
  }

  if (start < s.length) out.push({ text: s.slice(start), isSep: false })
  return out
}

export function formulaToMarkdown(formula: string): string | null {
  const f = formula.trim()
  if (!f) return null
  if (EXISTING_MATH.test(f)) return f
  if (!TEX_MARKERS.test(f)) return null

  return splitTopLevelClauses(f)
    .map((chunk) => (chunk.isSep ? chunk.text : transformClause(chunk.text)))
    .join('')
}
