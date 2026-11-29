import { describe, expect, it } from 'vitest'
import { renderDiagram } from '../src/components/diagram/render'

describe('renderDiagram (Pele)', () => {
  it('draws a Mermaid flowchart as SVG, with TeX labels typeset by KaTeX', () => {
    // KaTeX, not MathML: its Computer Modern fonts ship with the app, while MathML needs a system math font that
    // most Linux machines lack (the fallback drew a sans face and a tiny, floating prime).
    const r = renderDiagram('flowchart LR\n  A["Limits"] --> B["$$f\'(x_0)$$"]')
    expect(r.error).toBeNull()
    expect(r.svg).toContain('<svg')
    expect(r.svg).toContain('Limits')
    expect(r.svg).toContain('class="katex"')
    expect(r.svg).toContain('katex-html')
  })

  it('returns the error instead of an SVG for invalid source', () => {
    const r = renderDiagram('this is not a diagram')
    expect(r.svg).toBeNull()
    expect(r.error).toBeTruthy()
  })
})

/**
 * Markup a browser would execute: a script element, an inline event handler, or a javascript: URL, looked for only
 * inside real tags (escaped text such as `&lt;img onerror=...&gt;` is inert and must not count).
 */
function liveMarkup(svg: string): string | null {
  for (const tag of svg.match(/<[^<>]*>/g) ?? []) {
    if (/^<script\b|\son[a-z]+\s*=|(?:href|src)\s*=\s*["']?\s*javascript:/i.test(tag)) return tag
  }
  return null
}

/** Tags that would load or link to something outside the page (real tags only, as in liveMarkup). */
function externalMarkup(svg: string): string | null {
  for (const tag of svg.match(/<[^<>]*>/g) ?? []) {
    if (/^<(?:image|img|a|mglyph)\b/i.test(tag)) return tag
  }
  return null
}

describe('renderDiagram with hostile model output', () => {
  const hostile = [
    'flowchart TD\n  A["<img src=x onerror=alert(1)>"] --> B["</text><script>alert(2)</script>"]',
    'flowchart TD\n  A["<svg onload=alert(3)>"] --> B',
    'flowchart TD\n  A["$$\\href{javascript:alert(4)}{x}$$"] --> B["$$\\text{<img src=x onerror=alert(5)>}$$"]',
    'flowchart TD\n  A --> B\n  click A href "javascript:alert(6)"',
  ]
  it.each(hostile)('never emits live markup for %s', (source) => {
    const r = renderDiagram(source)
    const out = r.svg ?? r.error
    expect(liveMarkup(out)).toBeNull()
  })

  // These pass only because images, links and TeX trust are switched off in render.ts.
  const external = [
    'flowchart TD\n  A@{ img: "https://example.com/a.png", label: "pic", pos: "t", w: 60, h: 60, constraint: "on" } --> B',
    'flowchart TD\n  A --> B\n  click A href "https://example.com"',
    'flowchart TD\n  A["$$\\includegraphics{https://example.com/a.png}$$"] --> B',
  ]
  it.each(external)('never loads or links external content for %s', (source) => {
    const r = renderDiagram(source)
    const out = r.svg ?? r.error
    expect(externalMarkup(out)).toBeNull()
  })

  it('the live-markup check itself catches each pattern', () => {
    expect(liveMarkup('<svg><script>x</script></svg>')).not.toBeNull()
    expect(liveMarkup('<rect onclick="x"/>')).not.toBeNull()
    expect(liveMarkup('<a href="javascript:x">')).not.toBeNull()
    expect(externalMarkup('<svg><image href="https://x/a.png"/></svg>')).not.toBeNull()
    expect(externalMarkup('<math><mtext><img src=\'https://x/a.png\'></mtext></math>')).not.toBeNull()
    expect(externalMarkup('<a href="https://x/">')).not.toBeNull()
    expect(externalMarkup('<text>&lt;img src=x&gt;</text>')).toBeNull()
  })
})
