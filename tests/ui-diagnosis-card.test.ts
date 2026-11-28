import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

describe('diagnosis card', () => {
  // Loaded dynamically: the server tsconfig that checks tests has no JSX; vitest compiles the .tsx itself.
  const cardPath: string = '../src/features/session/cards/DiagnosisCard'
  it('renders the evidence lines as Markdown with KaTeX math, like the other cards', async () => {
    const { DiagnosisCard } = (await import(/* @vite-ignore */ cardPath)) as { DiagnosisCard: Parameters<typeof createElement>[0] }
    const ui = {
      verdicts: [{ nodeId: 'functions', title: 'Functions', verdict: 'shaky', evidence: 'you gave $h^2-1$ for $f(2+h)-f(2)$', inferred: false }],
    }
    const html = renderToStaticMarkup(createElement(DiagnosisCard as never, { toolUseId: 't', name: 'finish_diagnosis', ui, state: 'answered', onAnswer: () => {} }))
    expect(html).toContain('class="katex"')
    expect(html).not.toContain('$h^2-1$')
  })

  it('uses the theme tokens, never a fixed white or slate colour (it must read in the dark default theme)', async () => {
    const { DiagnosisCard } = (await import(/* @vite-ignore */ cardPath)) as { DiagnosisCard: Parameters<typeof createElement>[0] }
    const verdicts = ['holds', 'shaky', 'unseen'].map((verdict) => ({ nodeId: verdict, title: verdict, verdict, evidence: 'e', inferred: false }))
    const html = renderToStaticMarkup(createElement(DiagnosisCard as never, { toolUseId: 't', name: 'finish_diagnosis', ui: { verdicts }, state: 'answered', onAnswer: () => {} }))
    expect(html).not.toMatch(/bg-white|slate-|emerald-|amber-/)
    expect(html).toContain('bg-card')
  })

  it('falls back to the plain card instead of crashing on a malformed payload', async () => {
    const { DiagnosisCard } = (await import(/* @vite-ignore */ cardPath)) as { DiagnosisCard: Parameters<typeof createElement>[0] }
    const render = (ui: unknown) => renderToStaticMarkup(createElement(DiagnosisCard as never, { toolUseId: 't', name: 'finish_diagnosis', ui, state: 'answered', onAnswer: () => {} }))
    expect(() => render({ verdicts: [null] })).not.toThrow()
    expect(() => render({ verdicts: [{ nodeId: 'a' }] })).not.toThrow()
  })
})
