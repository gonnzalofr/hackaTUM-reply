import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const renderDiagram = vi.hoisted(() => vi.fn(() => ({ svg: '<svg></svg>', error: null })))
vi.mock('../src/components/diagram/render', () => ({ renderDiagram }))

import { Diagram } from '../src/components/diagram/Diagram'

describe('Diagram while its fence is still streaming', () => {
  it('shows the placeholder and does not render a partial diagram', () => {
    const out = renderToStaticMarkup(<Diagram chart={'flowchart TD\n  A --'} pending />)
    expect(out).toContain('Drawing the diagram')
    expect(renderDiagram).not.toHaveBeenCalled()
  })
  it('renders once the fence has closed', () => {
    const out = renderToStaticMarkup(<Diagram chart={'flowchart TD\n  A --> B'} />)
    expect(renderDiagram).toHaveBeenCalledTimes(1)
    expect(out).toContain('<svg')
  })
})
