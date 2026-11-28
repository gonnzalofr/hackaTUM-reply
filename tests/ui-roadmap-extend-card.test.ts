import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

describe('roadmap_extend card', () => {
  // Loaded dynamically: the server tsconfig that checks tests has no JSX; vitest compiles the .tsx itself.
  const registryPath: string = '../src/features/session/ToolCardRegistry'
  const render = async (ui: unknown) => {
    const { ToolCard } = (await import(/* @vite-ignore */ registryPath)) as { ToolCard: Parameters<typeof createElement>[0] }
    return renderToStaticMarkup(createElement(ToolCard as never, { toolUseId: 't', name: 'roadmap_extend', ui, state: 'answered', onAnswer: () => {} }))
  }
  const ui = { addedNodes: [{ id: 'factoring', title: 'Factoring', attachesTo: 'limits', reason: 'needed to simplify $\\frac{x^2-1}{x-1}$', addedAt: '2026-11-28T10:00:00Z' }] }

  it('uses the theme tokens, never a fixed white or slate colour (it must read in the dark default theme)', async () => {
    const html = await render(ui)
    expect(html).not.toMatch(/bg-white|slate-/)
    expect(html).toContain('bg-card')
  })

  it('tells the student what was added, with title and reason, not raw JSON', async () => {
    const html = await render(ui)
    expect(html).toContain('Added to your roadmap')
    expect(html).toContain('Factoring')
    expect(html).toContain('class="katex"') // the reason is Markdown with math, like the other cards
    expect(html).not.toContain('addedNodes')
    expect(html).not.toContain('attachesTo')
  })

  it('does not crash on a malformed payload and renders nothing', async () => {
    await expect(render({ addedNodes: [null] })).resolves.toBe('')
    await expect(render({})).resolves.toBe('')
  })
})
