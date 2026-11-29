import { describe, expect, it } from 'vitest'
import { captionOf, newConceptIds, noticeText, revealOrder, stateWord } from '../src/components/roadmap/reveal'

describe('state words', () => {
  it('uses plain words, not the internal state names', () => {
    expect(stateWord('upcoming')).toBe('Not started')
    expect(stateWord('introduced')).toBe('In progress')
    expect(stateWord('struggling')).toBe('Needs work')
    expect(stateWord('consolidated')).toBe('Understood')
  })
  it('reads an added concept that is not reached yet as not started', () => {
    expect(stateWord('locked')).toBe('Not started')
  })
})

describe('captionOf', () => {
  it('says "Key idea" for a teacher-marked concept and nothing for a tutor-added one, which its blue glow marks', () => {
    expect(captionOf({ key: true })).toBe('Key idea')
    expect(captionOf({ added: true })).toBeNull()
    expect(captionOf({})).toBeNull()
  })
})

describe('newConceptIds', () => {
  const a = [{ id: 'a' }, { id: 'b' }]
  it('lists the concepts that were not in the previous roadmap, in the new order', () => {
    expect(newConceptIds(a, [{ id: 'a' }, { id: 'x' }, { id: 'b' }, { id: 'y' }])).toEqual(['x', 'y'])
  })
  it('reveals nothing on the first roadmap (no previous one)', () => {
    expect(newConceptIds(null, a)).toEqual([])
  })
  it('reveals nothing when concepts are only dropped or kept', () => {
    expect(newConceptIds(a, [{ id: 'a' }])).toEqual([])
  })
})

describe('revealOrder', () => {
  it('shows a concept after the new concept it depends on, otherwise in the given order', () => {
    const edges = [
      { from: 'base', to: 'p' },
      { from: 'q', to: 'p' },
    ]
    expect(revealOrder(['p', 'q'], edges)).toEqual(['q', 'p'])
    expect(revealOrder(['x', 'y'], [{ from: 'base', to: 'x' }, { from: 'base', to: 'y' }])).toEqual(['x', 'y'])
  })
})

describe('noticeText', () => {
  const nodes = [
    { id: 'lm', title: 'Linear maps of the plane' },
    { id: 'lc', title: 'Linear combinations', added: true },
    { id: 'mv', title: 'Matrix times vector', added: true },
    { id: 'dt', title: 'Determinants' },
    { id: 'ev', title: 'Eigenvectors', added: true },
  ]
  const edges = [
    { from: 'lm', to: 'lc' },
    { from: 'lm', to: 'mv' },
    { from: 'dt', to: 'ev' },
  ]
  it('names the concept the new ideas come before', () => {
    expect(noticeText([nodes[1]!, nodes[2]!], nodes, edges)).toBe('Added 2 simpler ideas to learn first, to help with “Linear maps of the plane”')
    expect(noticeText([nodes[1]!], nodes, edges)).toBe('Added 1 simpler idea to learn first, to help with “Linear maps of the plane”')
  })
  it('does not name one concept when the new ideas support different ones', () => {
    expect(noticeText([nodes[1]!, nodes[4]!], nodes, edges)).toBe('Added 2 simpler ideas to your roadmap')
  })
  it('says nothing when nothing was added', () => {
    expect(noticeText([], nodes, edges)).toBeNull()
  })
})

describe('frameAtTime (the staggered reveal)', async () => {
  const { layoutGraph } = await import('../src/components/roadmap/layout')
  const { frameOf, frameAtTime, revealDuration, ENTER_DELAY_MS, ENTER_MS, GLIDE_MS } = await import('../src/components/roadmap/tween')
  const measure = (t: string) => t.length * 6
  const before = [
    { id: 'a', title: 'Vectors' },
    { id: 'b', title: 'Linear maps' },
    { id: 'c', title: 'Determinants' },
  ]
  const e0 = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
  ]
  const after = [...before, { id: 'x', title: 'Combinations', added: true }, { id: 'y', title: 'Matrix product', added: true }]
  const e1 = [...e0, { from: 'b', to: 'x' }, { from: 'b', to: 'y' }]
  const from = frameOf(layoutGraph(before, e0, 'TB', measure))
  const to = layoutGraph(after, e1, 'TB', measure)
  const order = ['x', 'y']
  const at = (ms: number) => frameAtTime(from, to, ms, order)
  const node = (f: ReturnType<typeof at>, id: string) => f.nodes.find((n) => n.id === id)!
  const edge = (f: ReturnType<typeof at>, a: string, b: string) => f.edges.find((e) => e.from === a && e.to === b)!

  it('starts with the new concepts invisible and the old ones where they were', () => {
    const f = at(0)
    expect(node(f, 'x').opacity).toBe(0)
    expect(node(f, 'y').opacity).toBe(0)
    expect(node(f, 'c').y).toBe(from.nodes.find((n) => n.id === 'c')!.y)
    expect(edge(f, 'b', 'x').draw).toBe(0)
  })

  it('reveals the second concept after the first, not together', () => {
    const t = 700
    expect(node(at(t), 'x').opacity).toBeGreaterThan(node(at(t), 'y').opacity)
    expect(node(at(t), 'x').opacity).toBeGreaterThan(0)
    expect(edge(at(t), 'b', 'x').draw).toBeGreaterThan(edge(at(t), 'b', 'y').draw)
  })

  it('flashes a concept while it arrives and not before or after', () => {
    expect(node(at(0), 'x').highlight).toBe(0)
    expect(node(at(ENTER_DELAY_MS + ENTER_MS / 3), 'x').highlight).toBeGreaterThan(0.3)
    expect(node(at(revealDuration(2)), 'x').highlight).toBe(0)
  })

  it('has moved the old concepts to their places before the second one arrives', () => {
    const f = at(GLIDE_MS + 10)
    expect(node(f, 'c').y).toBeCloseTo(to.nodes.find((n) => n.id === 'c')!.y, 5)
  })

  it('ends exactly on the target layout', () => {
    const f = at(revealDuration(2))
    expect(f).toEqual(frameOf(to))
  })

  it('takes longer the more concepts arrive', () => {
    expect(revealDuration(2)).toBeGreaterThan(revealDuration(1))
    expect(revealDuration(0)).toBe(GLIDE_MS)
  })
})
