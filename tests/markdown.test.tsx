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
  it('renders GFM pipe tables', () => {
    expect(html('| a | b |\n|---|---|\n| 1 | 2 |')).toContain('<table')
  })
})
