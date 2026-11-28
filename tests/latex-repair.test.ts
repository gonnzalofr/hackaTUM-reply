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
    expect(repairLatex('$$\\begin{matrix} 1 \\\\ 2 \\end{matrix}$$')).toBe('$$\\begin{matrix} 1 \\\\ 2 \\end{matrix}$$')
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
