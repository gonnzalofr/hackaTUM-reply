/// <reference lib="dom" />
/**
 * Markdown ```mermaid fences become SVG here, drawn by the `pele` package, synchronously.
 * Safety: images and links are off, TeX goes through KaTeX with trust off, and anything that fails to typeset
 * falls back to the label's literal text. Diagram text is measured with the real font when the caller knows it
 * (`font`), and with a fixed estimate otherwise, so tests and the first paint give the same output every time.
 */
import { forgetTextWidths, render, type MathResolver, type TextMeasurer } from 'pele'
import katex from 'katex'
import { freshMacros } from '../katex-options'

export type DiagramResult = { svg: string; error: null } | { svg: null; error: string }

// pele's text style flags (bit set): bold, italic, monospace, subscript, superscript, underline
const BOLD = 1
const ITALIC = 2
const MONO = 4
const SCRIPT = 8 | 16
const MONO_FONT = '"KaTeX_Typewriter", ui-monospace, monospace'

/** Fixed per-character estimate for a serif face; deterministic, no DOM. */
const estimateMeasurer: TextMeasurer = {
  width(text, size, style) {
    const perChar = style & MONO ? 0.6 : 0.5
    return text.length * size * perChar * (style & BOLD ? 1.06 : 1) * (style & SCRIPT ? 0.75 : 1)
  },
}

function canvasMeasurer(font: string): TextMeasurer | null {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return null
  const cache = new Map<string, number>()
  return {
    width(text, size, style) {
      const key = `${style}|${size}|${text}`
      let w = cache.get(key)
      if (w === undefined) {
        ctx.font = `${style & ITALIC ? 'italic ' : ''}${style & BOLD ? '700 ' : '400 '}${size}px ${style & MONO ? MONO_FONT : font}`
        w = ctx.measureText(text).width * (style & SCRIPT ? 0.75 : 1)
        cache.set(key, w)
      }
      return w
    },
  }
}

/** Size of typeset math: measured in a hidden element when there is a DOM, estimated from the TeX otherwise. */
function mathSize(html: string, tex: string, size: number, measureInDom: boolean): { width: number; height: number } {
  if (measureInDom) {
    const probe = document.createElement('span')
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font-size:${size}px;line-height:normal`
    probe.innerHTML = html
    document.body.appendChild(probe)
    const box = probe.getBoundingClientRect()
    probe.remove()
    if (box.width > 0) return { width: Math.ceil(box.width), height: Math.ceil(box.height) }
  }
  const glyphs = tex.replace(/\\[A-Za-z]+|[{}^_\s]/g, '').length
  return { width: Math.ceil(glyphs * size * 0.6 + 4), height: Math.ceil(size * (/\\(?:d?frac|sqrt|lim|sum|int|over|under)/.test(tex) ? 2.4 : 1.5)) }
}

function mathResolver(measureInDom: boolean): MathResolver {
  return (tex, size) => {
    try {
      // KaTeX's HTML with its own Computer Modern fonts, the labels' face; MathML needed a system math font.
      const typeset = katex.renderToString(tex, { trust: false, throwOnError: true, macros: freshMacros() })
      const html = `<span class="diagram-math">${typeset}</span>`
      return { html, ...mathSize(html, tex, size, measureInDom) }
    } catch {
      return null // pele then draws the literal text
    }
  }
}

export function renderDiagram(source: string, opts: { font?: string; idPrefix?: string } = {}): DiagramResult {
  const live = !!opts.font && typeof document !== 'undefined'
  const measurer = (live ? canvasMeasurer(opts.font!) : null) ?? estimateMeasurer
  // pele remembers text widths between renders; a new font means they are stale
  forgetTextWidths()
  try {
    const { svg } = render(source, {
      measurer,
      fontFamily: opts.font,
      idPrefix: opts.idPrefix,
      images: false,
      links: false,
      math: mathResolver(live),
    })
    return { svg, error: null }
  } catch (e) {
    return { svg: null, error: e instanceof Error ? e.message : String(e) }
  }
}
