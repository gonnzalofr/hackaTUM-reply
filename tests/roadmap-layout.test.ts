import { describe, expect, it } from 'vitest'
import { edgeShapes, fitLayout, layoutGraph, readingEdges, readingOrder, wrapLabel, type Direction, type GraphLayout } from '../src/components/roadmap/layout'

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

describe('readingEdges (added concepts read before the one they support)', () => {
  const base = [
    { id: 'v', title: 'Vectors as arrows and coordinates' },
    { id: 'ops', title: 'Adding and scaling vectors' },
    { id: 'lc', title: 'Linear combinations', key: true },
  ]
  const baseEdges = [
    { from: 'v', to: 'ops' },
    { from: 'ops', to: 'lc' },
  ]
  const nodes = [...base, { id: 'a1', title: 'Scaling an arrow', added: true }, { id: 'a2', title: 'Arrows and their coordinates', added: true }]
  // the contract's direction: from the supported concept to the added one
  const edges = [...baseEdges, { from: 'ops', to: 'a1' }, { from: 'ops', to: 'a2' }]
  const flow = readingEdges(nodes, edges)
  const pairs = flow.map((e) => `${e.from}>${e.to}`)

  it('draws the added concepts as a chain in front of the supported one, in arrival order', () => {
    expect(pairs).toEqual(['ops>lc', 'v>a1', 'a1>a2', 'a2>ops'])
  })
  it('marks every edge that touches an added concept as remedial, and no other', () => {
    expect(flow.map((e) => e.remedial)).toEqual([false, true, true, true])
  })
  it('leaves a roadmap without added concepts as it is', () => {
    expect(readingEdges(base, baseEdges).map((e) => `${e.from}>${e.to}`)).toEqual(['v>ops', 'ops>lc'])
  })
  it('reverses a single added concept without chaining', () => {
    expect(readingEdges([...base, nodes[3]!], [...baseEdges, edges[2]!]).map((e) => `${e.from}>${e.to}`)).toEqual(['ops>lc', 'a1>ops', 'v>a1'])
  })

  it('keeps the roadmap one box wide and puts the added concepts above the supported one', () => {
    const plain = layoutGraph(base, baseEdges, 'TB', measure)
    const grown = layoutGraph(nodes, flow, 'TB', measure)
    expect(grown.width).toBe(Math.max(...grown.nodes.map((n) => n.width)))
    expect(grown.width).toBeLessThanOrEqual(Math.max(plain.width, ...grown.nodes.map((n) => n.width)))
    const y = (id: string) => grown.nodes.find((n) => n.id === id)!.y
    expect(y('v')).toBeLessThan(y('a1'))
    expect(y('a1')).toBeLessThan(y('a2'))
    expect(y('a2')).toBeLessThan(y('ops'))
  })
})

describe('fitLayout (never wider than the column)', () => {
  const wide = [
    { id: 'r', title: 'Root concept' },
    { id: 'a', title: 'A fairly long concept title for the first branch' },
    { id: 'b', title: 'Another long concept title on the second branch' },
  ]
  const fan = [
    { from: 'r', to: 'a' },
    { from: 'r', to: 'b' },
  ]
  it('wraps labels more tightly until the layout fits the width it is given', () => {
    const natural = layoutGraph(wide, fan, 'TB', measure)
    expect(natural.width).toBeGreaterThan(340)
    const fitted = fitLayout(wide, fan, 'TB', measure, 340)
    expect(fitted.width).toBeLessThanOrEqual(340)
    for (const n of fitted.nodes) expect(n.x).toBeGreaterThanOrEqual(0)
  })
  it('leaves a layout that already fits alone', () => {
    expect(fitLayout(NODES, EDGES, 'TB', measure, 5000)).toEqual(layoutGraph(NODES, EDGES, 'TB', measure))
  })
})

describe('readingOrder (keyboard order follows the picture)', () => {
  it('lists the concepts top to bottom, then left to right, whatever order they came in', () => {
    // an added concept arrives last in the data but is drawn above the concept it supports
    const nodes = [...NODES.slice(0, 2), { id: 'add', title: 'Simpler idea', added: true }]
    const flow = readingEdges(nodes, [{ from: 'fn', to: 'avg' }, { from: 'avg', to: 'add' }])
    const layout = layoutGraph(nodes, flow, 'TB', measure)
    expect(readingOrder(layout)).toEqual(['fn', 'add', 'avg'])
  })
})
