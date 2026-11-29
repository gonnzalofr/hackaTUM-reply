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
