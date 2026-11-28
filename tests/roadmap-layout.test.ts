import { describe, expect, it } from 'vitest'
import { edgeShapes, layoutGraph, wrapLabel, type Direction, type GraphLayout } from '../src/components/roadmap/layout'

const measure = (t: string) => t.length * 6

const NODES = [
  { id: 'fn', title: 'Functions and graphs' },
  { id: 'avg', title: 'Average rate of change', key: true },
  { id: 'slope', title: 'Slope of a line' },
  { id: 'lim', title: 'Limits: what a value approaches', key: true },
  { id: 'tan', title: 'From secant to tangent', key: true },
]
const EDGES = [
  { from: 'fn', to: 'avg' },
  { from: 'avg', to: 'lim' },
  { from: 'lim', to: 'tan' },
  { from: 'avg', to: 'slope' },
]

function overlaps(a: GraphLayout['nodes'][number], b: GraphLayout['nodes'][number]) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

describe.each<Direction>(['TB', 'LR'])('layoutGraph (%s)', (direction) => {
  const layout = layoutGraph(NODES, EDGES, direction, measure)

  it('gives every node finite coordinates and a size', () => {
    expect(layout.nodes).toHaveLength(NODES.length)
    for (const n of layout.nodes) {
      for (const v of [n.x, n.y, n.width, n.height]) expect(Number.isFinite(v)).toBe(true)
      expect(n.width).toBeGreaterThan(0)
      expect(n.height).toBeGreaterThan(0)
    }
  })

  it('routes every edge whose ends exist, with finite points', () => {
    expect(layout.edges).toHaveLength(EDGES.length)
    for (const e of layout.edges) {
      expect(e.points.length).toBeGreaterThanOrEqual(2)
      for (const p of e.points) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
    }
  })

  it('never overlaps two boxes', () => {
    for (const a of layout.nodes) for (const b of layout.nodes) if (a.id < b.id) expect(overlaps(a, b), `${a.id} / ${b.id}`).toBe(false)
  })

  it('puts a prerequisite before its follower in reading direction', () => {
    const at = (id: string) => layout.nodes.find((n) => n.id === id)!
    const axis = direction === 'TB' ? 'y' : 'x'
    expect(at('fn')[axis]).toBeLessThan(at('avg')[axis])
    expect(at('avg')[axis]).toBeLessThan(at('lim')[axis])
  })
})

describe('layoutGraph input handling', () => {
  it('ignores an edge with a missing end', () => {
    const l = layoutGraph(NODES, [...EDGES, { from: 'fn', to: 'ghost' }, { from: 'ghost', to: 'fn' }], 'TB', measure)
    expect(l.edges).toHaveLength(EDGES.length)
    expect(l.nodes).toHaveLength(NODES.length)
  })

  it('handles empty input', () => {
    const l = layoutGraph([], [], 'TB', measure)
    expect(l.nodes).toEqual([])
    expect(l.edges).toEqual([])
    expect(Number.isFinite(l.width) && Number.isFinite(l.height)).toBe(true)
  })

  it('survives a cycle and a self-loop', () => {
    const l = layoutGraph(NODES.slice(0, 2), [{ from: 'fn', to: 'avg' }, { from: 'avg', to: 'fn' }, { from: 'fn', to: 'fn' }], 'TB', measure)
    expect(l.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true)
  })
})

describe('wrapLabel', () => {
  it('wraps at the limit and keeps an over-long word whole', () => {
    expect(wrapLabel('aaaa bbbb cccc', measure, 54)).toEqual(['aaaa bbbb', 'cccc'])
    expect(wrapLabel('abcdefghijklmnop', measure, 30)).toEqual(['abcdefghijklmnop'])
  })
})

describe('edgeShapes', () => {
  it('ends the arrowhead at the last point and stops the line short of it', () => {
    const { line, head } = edgeShapes([{ x: 0, y: 0 }, { x: 0, y: 20 }, { x: 0, y: 40 }])
    expect(head.startsWith('M0 40')).toBe(true)
    expect(line.endsWith('0 35')).toBe(true)
  })
})
