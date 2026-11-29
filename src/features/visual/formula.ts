/**
 * Focus-step formulas in public/visuals/manifest.json are mostly Unicode text ("Δy / Δx", "x ↦ f(x)"), a few use TeX
 * syntax ("lim_{h→0}", "e^{iπ}", "∫_a^b"). TeX-shaped ones become inline `$…$` math for <Markdown> (KaTeX); plain
 * Unicode ones stay text, because KaTeX would drop the spaces between words.
 */
const TEX_MARKERS = /\\|[_^]\{|_[A-Za-z0-9]\^/

export function formulaToMarkdown(formula: string): string | null {
  const f = formula.trim()
  if (/^\$[^$]+\$$/.test(f)) return f
  if (!TEX_MARKERS.test(f)) return null
  return `$${f.replace(/(?<!\\)\blim_/g, '\\lim_')}$`
}
