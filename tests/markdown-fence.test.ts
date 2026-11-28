import { describe, expect, it } from 'vitest'
import { fenceIsOpen } from '../src/components/markdown-fence'

describe('fenceIsOpen (a diagram still streaming in)', () => {
  it('is open while the closing fence has not arrived', () => {
    expect(fenceIsOpen('```mermaid\nflowchart TD\n  A --> B')).toBe(true)
    expect(fenceIsOpen('```mermaid\nflowchart TD\n  A --')).toBe(true)
  })
  it('is closed once the fence is closed, with backticks or tildes', () => {
    expect(fenceIsOpen('```mermaid\nflowchart TD\n  A --> B\n```')).toBe(false)
    expect(fenceIsOpen('~~~mermaid\nflowchart TD\n  A --> B\n~~~  ')).toBe(false)
  })
  it('is closed when the fence sits inside a blockquote', () => {
    expect(fenceIsOpen('> ```mermaid\n> flowchart TD\n>   A --> B\n> ```')).toBe(false)
    expect(fenceIsOpen('> ```mermaid\n> flowchart TD\n>   A --> B\n>```')).toBe(false)
    expect(fenceIsOpen('> ```mermaid\n> flowchart TD\n>   A --> B')).toBe(true)
  })
})
