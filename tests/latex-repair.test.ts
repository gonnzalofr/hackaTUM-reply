import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { defineTool, type TurnCtx } from '../server/agent/core/contracts'
import { repairLatex } from '../server/agent/core/latex'
import { executeTool } from '../server/agent/core/registry'

describe('LaTeX repair in tool inputs', () => {
  it('restores commands whose backslash became a control character or went missing, inside math only', () => {
    expect(repairLatex('Let $f(x)=dfrac1x$.')).toBe('Let $f(x)=\\dfrac1x$.')
    expect(repairLatex('$\x0crac{1}{2}$ and $\theta$')).toBe('$\\frac{1}{2}$ and $\\theta$')
    expect(repairLatex('$a \neq b$, $\x08eta$')).toBe('$a \\neq b$, $\\beta$')
    expect(repairLatex('$\\sqrt{2}$ and $sqrt{2}$')).toBe('$\\sqrt{2}$ and $\\sqrt{2}$')
    expect(repairLatex('The fraction is a frac of the whole.')).toBe('The fraction is a frac of the whole.') // prose untouched
    expect(repairLatex('line one\nline two\ttab')).toBe('line one\nline two\ttab') // control chars outside math untouched
    expect(repairLatex('$x$ costs $5 and $y$')).toBe('$x$ costs $5 and $y$')
  })

  it('leaves prose with currency and real line breaks alone, and repairs display math too', () => {
    expect(repairLatex('It costs $5 a ticket, three times as much as the other.')).toBe('It costs $5 a ticket, three times as much as the other.')
    expect(repairLatex('Ticket $5.\nNext line costs $10 more')).toBe('Ticket $5.\nNext line costs $10 more')
    expect(repairLatex('$x = 1\ny = 2$')).toBe('$x = 1\ny = 2$') // a real newline in math before a non-command stays
    expect(repairLatex('$$\x0crac{1}{2}$$ and $$dfrac{a}{b}$$')).toBe('$$\\frac{1}{2}$$ and $$\\dfrac{a}{b}$$')
    expect(repairLatex('$a \times b$')).toBe('$a \\times b$') // tab + "imes" is a lost \\times
  })

  it('collapses an over-escaped command, keeps a real line break', () => {
    expect(repairLatex('$\\\\frac{f(2+h)-f(2)}{h}$')).toBe('$\\frac{f(2+h)-f(2)}{h}$')
    expect(repairLatex('$\\\\lim_{h \\\\to 0} \\\\frac{\\\\sqrt{x+h} - \\\\sqrt{x}}{h}$')).toBe(
      '$\\lim_{h \\to 0} \\frac{\\sqrt{x+h} - \\sqrt{x}}{h}$',
    )
    expect(repairLatex('$a \\\\quad b \\\\qquad c$')).toBe('$a \\quad b \\qquad c$')
    expect(repairLatex('$$\\begin{matrix} 1 \\\\ 2 \\end{matrix}$$')).toBe('$$\\begin{matrix} 1 \\\\ 2 \\end{matrix}$$')
    // A row break glued to the next command keeps both: `\\\hline` is `\\` + `\hline`, `\\\,` is `\\` + `\,`.
    const glued = '$$\\begin{array}{c} a \\\\\\hline b \\\\\\, c \\end{array}$$'
    expect(repairLatex(glued)).toBe(glued)
    // Inside a multi-row environment a row break before punctuation or a one-letter variable is a row break.
    for (const rows of ['$$\\begin{cases} a \\\\!b \\end{cases}$$', '$$\\begin{aligned} a \\\\: b \\end{aligned}$$', '$$\\begin{matrix} a \\\\b \\end{matrix}$$']) {
      expect(repairLatex(rows)).toBe(rows)
    }
  })

  it('collapses an over-escaped punctuation spacing command outside an environment', () => {
    expect(repairLatex('$\\int x\\\\,dx$')).toBe('$\\int x\\,dx$')
    expect(repairLatex('$a\\\\;b\\\\:c\\\\!d$')).toBe('$a\\;b\\:c\\!d$')
  })

  it('restores a spacing command whose backslash and first letter were read as a JSON escape', () => {
    expect(repairLatex('$a\thinspace b$')).toBe('$a\\thinspace b$')
    expect(repairLatex('$a\thickspace b$')).toBe('$a\\thickspace b$')
    expect(repairLatex('$a\nobreakspace b$')).toBe('$a\\nobreakspace b$')
  })

  it('preserves every TeX spacing command and spaces around inline math in prose', () => {
    const spacing = String.raw`$a \, b \; c \: d \! e \ f \quad g \qquad h$`
    expect(repairLatex(spacing)).toBe(spacing)

    const units = String.raw`Gravity is $9.8\ \text{m/s}^2$, while $\frac{\Delta y}{\Delta x}$ approaches $\lim_{h \to 0} \frac{f(x+h)-f(x)}{h}$ and $\sqrt{x^2 + 1}$.`
    expect(repairLatex(units)).toBe(units)

    const prose = 'For any $x > 0$ and $y \\ge 1$, the slope $m = \\frac{y}{x}$ stays positive.'
    expect(repairLatex(prose)).toBe(prose)
  })

  it('preserves \\\\ row breaks followed by letters in aligned, cases, array, and matrix environments', () => {
    const alignedSpaced = String.raw`$$\begin{aligned} a &= 1 \\ b &= 2 \end{aligned}$$`
    expect(repairLatex(alignedSpaced)).toBe(alignedSpaced)

    const alignedTight = String.raw`$$\begin{aligned} a &= 1 \\b &= 2 \end{aligned}$$`
    expect(repairLatex(alignedTight)).toBe(alignedTight)

    const casesTight = String.raw`$$f(x) = \begin{cases} x^2 & x \ge 0 \\x & x < 0 \end{cases}$$`
    expect(repairLatex(casesTight)).toBe(casesTight)

    const arrayTight = String.raw`$$\begin{array}{cc} a & b \\c & d \end{array}$$`
    expect(repairLatex(arrayTight)).toBe(arrayTight)

    const matrixTight = String.raw`$$\begin{pmatrix} a & b \\c & d \end{pmatrix}$$`
    expect(repairLatex(matrixTight)).toBe(matrixTight)

    // Three backslashes before a command = row break (\\) immediately followed by a TeX command (\frac, \text)
    const breakBeforeCmd = String.raw`$$\begin{aligned} f(x) &= x^2 \\\frac{1}{2} &= y \\\text{done} \end{aligned}$$`
    expect(repairLatex(breakBeforeCmd)).toBe(breakBeforeCmd)

    // Over-escaped commands inside a multi-line environment still repair cleanly while row breaks survive
    const mixed = String.raw`$$\\begin{aligned} a &= \\frac{1}{2} \\b &= \\lim_{h \\to 0} \\sqrt{1 + h} \\end{aligned}$$`
    expect(repairLatex(mixed)).toBe(
      String.raw`$$\begin{aligned} a &= \frac{1}{2} \\b &= \lim_{h \to 0} \sqrt{1 + h} \end{aligned}$$`,
    )
  })

  it('keeps real newlines in multi-line display blocks even before e or u', () => {
    const exp = '$$\ne^x = 1 + x\n$$'
    expect(repairLatex(exp)).toBe(exp)

    const sub = '$$\nu = x^2\n$$'
    expect(repairLatex(sub)).toBe(sub)

    const alignedNewlines = '$$\\begin{aligned}\nu &= x^2 \\\\\ne &= 2.718\n\\end{aligned}$$'
    expect(repairLatex(alignedNewlines)).toBe(alignedNewlines)
  })

  it('a tool receives the repaired input; the stored call is not touched', async () => {
    let seen = ''
    const t = defineTool({ name: 't', description: 'd', input: z.object({ q: z.string() }), endsTurn: false, persistResult: true, run: async (i) => ((seen = i.q), { model: 'ok' }) })
    const raw = { q: 'Is $g(x)=dfrac{1}{x}$ continuous?' }
    await executeTool(t, raw, { signal: new AbortController().signal } as TurnCtx)
    expect(seen).toBe('Is $g(x)=\\dfrac{1}{x}$ continuous?')
    expect(raw.q).toBe('Is $g(x)=dfrac{1}{x}$ continuous?')
  })
})
