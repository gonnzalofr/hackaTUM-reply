import { readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '../src/components/Markdown'

const html = (md: string) => renderToStaticMarkup(<Markdown>{md}</Markdown>)

describe('Markdown renders model text without loading anything external', () => {
  it('shows an image as its alt text, never as an <img>', () => {
    const out = html('before ![a chart](https://evil.example/track.png) after')
    expect(out).not.toContain('<img')
    expect(out).toContain('[image: a chart]')
  })
  it('shows a link as plain text, never as an <a>', () => {
    const out = html('see [the docs](https://evil.example/x) now')
    expect(out).not.toContain('<a ')
    expect(out).toContain('the docs')
    expect(out).not.toContain('evil.example')
  })
  it('still renders KaTeX math', () => {
    expect(html('inline $x^2$ and\n\n$$\\frac{a}{b}$$')).toContain('class="katex"')
  })
  it('renders spacing commands, limits, aligned display math, and math in table cells without KaTeX errors', () => {
    const sample = String.raw`As $h \to 0$, $\lim_{h \to 0} \frac{\sqrt{x+h} - \sqrt{x}}{h}$ with spacing $a\,b \; c\:d \! e \ f \quad g \qquad h$.

$$
\begin{aligned}
a &= 1 \\
b &= 2
\end{aligned}
$$

| Expr | Value |
|---|---|
| $\frac{1}{2}$ | $\sqrt{2}$ |`
    const out = html(sample)
    expect(out).toContain('class="katex"')
    expect(out).toContain('class="katex-display"')
    expect(out).toContain('<table')
    expect(out).not.toContain('katex-error')
  })
  it('renders GFM pipe tables', () => {
    expect(html('| a | b |\n|---|---|\n| 1 | 2 |')).toContain('<table')
  })
})

describe('roadmap detail', () => {
  it('renders TeX in a concept summary and in the reason a concept was added', async () => {
    const { RoadmapDetail } = await import('../src/features/student/RoadmapView')
    const node = { id: 'n1', title: 'Limits', state: 'introduced', origin: 'student', reason: 'you missed $\\lim_{h\\to 0}$', summary: 'The slope $\\frac{f(x+h)-f(x)}{h}$.', isKey: false }
    const roadmap = { nodes: [node], edges: [] } as unknown as Parameters<typeof RoadmapDetail>[0]['roadmap']
    const out = renderToStaticMarkup(<RoadmapDetail roadmap={roadmap} nodeId="n1" />)
    expect(out.match(/class="katex"/g)?.length).toBe(2)
  })
})

describe('KaTeX stylesheet', () => {
  it('matches the KaTeX that rehype-katex renders with, so every layout class it emits has a rule', () => {
    // KaTeX 0.18 renamed its layout classes (`sizing` -> `katex-sizing`, `base` -> `katex-base`, ...). With two copies
    // installed, rehype-katex's HTML met the other copy's stylesheet: superscripts full size, limits inline.
    const req = createRequire(import.meta.url)
    // rehype-katex exports no package.json: resolve from its real folder (pnpm links it into its own katex).
    const rehypeReq = createRequire(`${realpathSync(fileURLToPath(new URL('../node_modules/rehype-katex', import.meta.url)))}/`)
    const cssVersion = (req('katex/package.json') as { version: string }).version
    const runtimeVersion = (rehypeReq('katex/package.json') as { version: string }).version
    expect(cssVersion).toBe(runtimeVersion)

    const css = readFileSync(req.resolve('katex/dist/katex.min.css'), 'utf8')
    const out = html(String.raw`$x^2 + \lim_{h \to 0} \frac{\sqrt{x+h} - \sqrt{x}}{h}$`)
    const emitted = new Set([...out.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1]!.split(/\s+/)))
    const critical = ['base', 'katex-base', 'strut', 'katex-strut', 'sizing', 'katex-sizing', 'frac-line', 'vlist'].filter((c) => emitted.has(c))
    expect(critical.length).toBeGreaterThanOrEqual(5)
    for (const cls of critical) {
      // Lookarounds, not \b, so `.base` does not match inside `.katex-base`.
      expect(css, `missing .${cls} in katex.min.css`).toMatch(new RegExp(`(?<![a-zA-Z0-9_-])\\.${cls}(?![a-zA-Z0-9_-])`))
    }
  })
})

describe('limits in inline math', () => {
  it('sets the subscript of an inline limit underneath, never to the right', () => {
    // KaTeX marks an operator with its limits stacked under it as `op-limits`; TeX's inline default puts them beside.
    for (const tex of [String.raw`$\lim_{h \to 0} f(h)$`, String.raw`$\limsup_{n} a_n$`, String.raw`$\liminf_{n} a_n$`]) {
      expect(html(`the limit ${tex} exists`)).toContain('op-limits')
    }
    // An explicit \nolimits still wins.
    expect(html(String.raw`see $\lim\nolimits_{x} f$`)).not.toContain('op-limits')
  })
  it('does the same in the teacher report', async () => {
    const { Inline } = await import('../src/features/teacher/SocraticReport')
    expect(renderToStaticMarkup(<Inline>{String.raw`$\lim_{h \to 0} f(h)$`}</Inline>)).toContain('op-limits')
  })
})

describe('tall math inside a sentence', () => {
  const display = (out: string) => out.match(/class="katex-display"/g)?.length ?? 0
  it('lifts a fraction, limit, sum or integral out of a sentence onto its own line', () => {
    for (const tex of [String.raw`$\dfrac{\sin x}{x}$`, String.raw`$\frac{a+b}{2}$`, String.raw`$\lim_{h \to 0} h$`, String.raw`$\sum_{k=1}^n k$`, String.raw`$\int_0^1 x\,dx$`]) {
      const out = html(`As $x$ approaches $0$, what does ${tex} approach?`)
      expect(display(out), tex).toBe(1)
      expect(out).toMatch(/As .*approaches.*<\/p>.*katex-display.*<p>.*approach\?<\/p>/s)
    }
  })
  it('carries the punctuation right after the formula into it, never leaves it on a line alone', () => {
    const out = html(String.raw`The slope is $\frac{f(2+h)-f(2)}{h}$. As $h$ shrinks, it settles.`)
    expect(display(out)).toBe(1)
    expect(out).not.toMatch(/<p>\s*\.?\s*<\/p>/)
    expect(out).toMatch(/<p>\s*As /)
  })
  it('leaves short inline math, number fractions, tables and opted-out text inline', () => {
    expect(display(html(String.raw`so $x^2 + 1$ and $h \to 0$ and $\tfrac{1}{2}$ hold`))).toBe(0)
    expect(display(html(String.raw`| a | b |` + '\n|---|---|\n' + String.raw`| $\frac{1}{h}$ | 2 |`))).toBe(0)
    const option = renderToStaticMarkup(<Markdown keepInlineMath>{String.raw`Instantaneous slope: $\lim_{h \to 0} \frac{f(x+h)-f(x)}{h}$`}</Markdown>)
    expect(display(option)).toBe(0)
  })
})

describe('tall math in one-line slots', () => {
  // A text-style fraction sets its numerator and denominator in script size, marked `mtight`; display style does not.
  it('sets a fraction in an answer option or a table cell at full size, still on the line', () => {
    const option = renderToStaticMarkup(<Markdown keepInlineMath>{String.raw`$\frac{1}{4}$`}</Markdown>)
    expect(option).not.toContain('mtight')
    expect(option).not.toContain('katex-display')
    const table = html(String.raw`| a | b |` + '\n|---|---|\n' + String.raw`| $\frac{f(x+h)-f(x)}{h}$ | 2 |`)
    expect(table).not.toContain('mtight')
    expect(table).not.toContain('katex-display')
  })
  it('sets a number fraction written with \\tfrac at full size there too, and leaves short math as written', () => {
    expect(renderToStaticMarkup(<Markdown keepInlineMath>{String.raw`$\tfrac14$`}</Markdown>)).not.toContain('mtight')
    expect(renderToStaticMarkup(<Markdown keepInlineMath>{String.raw`$x^2$`}</Markdown>)).toContain('mtight')
  })
})

describe('tall math inside list items and before a decimal', () => {
  const display = (out: string) => out.match(/class="katex-display"/g)?.length ?? 0
  it('lifts a fraction out of a bullet item and a numbered item', () => {
    for (const md of [String.raw`- item $\frac{a}{b}$, then more`, String.raw`1. step $\frac{a}{b}$: ok`]) {
      const out = html(md)
      expect(display(out), md).toBe(1)
      expect(out).toMatch(/<li>.*katex-display.*<\/li>/s)
    }
  })
  it('carries punctuation into the formula only when a space or the end follows it', () => {
    const decimal = html(String.raw`ratio $\frac{a}{b}$.5 of it`)
    expect(decimal).toContain('.5 of it')
    const sentence = html(String.raw`ratio $\frac{a}{b}$. Next`)
    expect(sentence).not.toMatch(/<p>\s*\.\s/)
  })
})

describe('one KaTeX copy (#91)', () => {
  const root = new URL('../', import.meta.url)
  const read = (p: string) => readFileSync(fileURLToPath(new URL(p, root)), 'utf8')

  it('pins the override to package.json through $katex, so a bump cannot drift', () => {
    expect(read('pnpm-workspace.yaml')).toMatch(/^\s+katex:\s*\$katex\s*$/m)
  })
  it('resolves rehype-katex to the katex declared in package.json, with one copy in the lockfile', () => {
    const declared = (JSON.parse(read('package.json')) as { dependencies: Record<string, string> }).dependencies.katex
    const rehypeReq = createRequire(`${realpathSync(fileURLToPath(new URL('node_modules/rehype-katex', root)))}/`)
    const runtimeVersion = (rehypeReq('katex/package.json') as { version: string }).version
    expect(declared.replace(/^[\^~]/, '')).toBe(runtimeVersion)
    const copies = new Set(read('pnpm-lock.yaml').match(/^ {2}katex@[\d.]+:/gm))
    expect([...copies]).toEqual([`  katex@${runtimeVersion}:`])
  })
  it('renders the 0.19 constructs the tutor uses without errors or pre-0.18 layout classes', () => {
    const out = html(
      String.raw`$$\frac{a}{b} + \sqrt{x^2_1} \quad \lim_{h \to 0} \frac{f(x+h)-f(x)}{h} \, \qquad \begin{aligned} a &= b \\ c &= d \end{aligned}$$`,
    )
    expect(out).toContain('class="katex-display"')
    expect(out).not.toContain('katex-error')
    for (const old of ['base', 'strut', 'sizing']) expect(out).not.toMatch(new RegExp(`class="(?:[^"]* )?${old}(?: [^"]*)?"`))
  })
})
