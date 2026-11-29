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

describe('readingEdges (added concepts branch out of the concept they support)', () => {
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
  // the contract's direction: from the supported concept to the added one, and the flow keeps it
  const edges = [...baseEdges, { from: 'ops', to: 'a1' }, { from: 'ops', to: 'a2' }]
  const flow = readingEdges(nodes, edges)
  const pairs = flow.map((e) => `${e.from}>${e.to}`)

  it('chains the added concepts out of the supported one, in arrival order, leaving the teacher edges alone', () => {
    expect(pairs).toEqual(['v>ops', 'ops>lc', 'ops>a1', 'a1>a2'])
  })
  it('marks every edge that touches an added concept as remedial, and no other', () => {
    expect(flow.map((e) => e.remedial)).toEqual([false, false, true, true])
  })
  it('leaves a roadmap without added concepts as it is', () => {
    expect(readingEdges(base, baseEdges).map((e) => `${e.from}>${e.to}`)).toEqual(['v>ops', 'ops>lc'])
  })
  it('keeps a single added concept as one edge out of the supported one', () => {
    expect(readingEdges([...base, nodes[3]!], [...baseEdges, edges[2]!]).map((e) => `${e.from}>${e.to}`)).toEqual(['v>ops', 'ops>lc', 'ops>a1'])
  })

  it('stands the added concepts beside the supported one, not above it, the first a little above its middle', () => {
    const grown = layoutGraph(nodes, flow, 'TB', measure)
    const at = (id: string) => grown.nodes.find((n) => n.id === id)!
    const mid = (id: string) => at(id).y + at(id).height / 2
    for (const id of ['a1', 'a2']) expect(at(id).x, `${id} should be to the right of ops`).toBeGreaterThanOrEqual(at('ops').x + at('ops').width)
    expect(mid('a1'), 'a1 should be above the middle of ops').toBeLessThan(mid('ops'))
    expect(at('a1').y + at('a1').height, 'a1 should not stand wholly above ops').toBeGreaterThan(at('ops').y)
    expect(at('a2').y).toBeGreaterThan(at('a1').y + at('a1').height)
    // the spine keeps one box per row
    expect(at('v').y).toBeLessThan(at('ops').y)
    expect(at('ops').y).toBeLessThan(at('lc').y)
    for (const a of grown.nodes) for (const b of grown.nodes) if (a.id < b.id) expect(overlaps(a, b), `${a.id} / ${b.id}`).toBe(false)
    for (const n of grown.nodes) expect(n.x >= 0 && n.y >= 0 && n.x + n.width <= grown.width + 1e-6 && n.y + n.height <= grown.height + 1e-6, n.id).toBe(true)
  })
  it('draws the branch as a tree: a curve out of the supported concept\'s side into the first box, then down to the second', () => {
    const grown = layoutGraph(nodes, flow, 'TB', measure)
    const at = (id: string) => grown.nodes.find((n) => n.id === id)!
    const edge = (from: string, to: string) => grown.edges.find((e) => e.from === from && e.to === to)!
    const out = edge('ops', 'a1')
    expect(out.points[0]!.x, 'leaves the right side of ops').toBeCloseTo(at('ops').x + at('ops').width, 5)
    expect(out.points[out.points.length - 1]!.x, 'enters the left side of a1').toBeCloseTo(at('a1').x, 5)
    expect(out.points.length, 'a curve, not a straight segment').toBeGreaterThan(2)
    const down = edge('a1', 'a2')
    expect(down.points[0]!.y).toBeCloseTo(at('a1').y + at('a1').height, 5)
    expect(down.points[down.points.length - 1]!.y).toBeCloseTo(at('a2').y, 5)
    expect(grown.edges.some((e) => e.from === 'a2' && e.to === 'ops'), 'no connector back into ops').toBe(false)
  })
  it('puts the branch on the side away from a sibling concept', () => {
    const sib = [{ id: 'r', title: 'Root' }, { id: 'l', title: 'Left idea' }, { id: 'rt', title: 'Right idea' }, { id: 'x', title: 'Simpler', added: true }]
    const fan = readingEdges(sib, [{ from: 'r', to: 'l' }, { from: 'r', to: 'rt' }, { from: 'rt', to: 'x' }])
    const l = layoutGraph(sib, fan, 'TB', measure)
    const at = (id: string) => l.nodes.find((n) => n.id === id)!
    const sibling = at('l')
    const owner = at('rt')
    // the branch sits on the side of `rt` that faces away from its sibling
    if (owner.x > sibling.x) expect(at('x').x, 'branch should be right of rt').toBeGreaterThanOrEqual(owner.x + owner.width)
    else expect(at('x').x + at('x').width, 'branch should be left of rt').toBeLessThanOrEqual(owner.x)
    for (const a of l.nodes) for (const b of l.nodes) if (a.id < b.id) expect(overlaps(a, b), `${a.id} / ${b.id}`).toBe(false)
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
  it('does not wrap tighter when that makes the graph taller and so shrinks it more', () => {
    const scale = (l: GraphLayout, w: number, h: number) => Math.min(w / l.width, h / l.height)
    const natural = layoutGraph(wide, fan, 'TB', measure)
    const tight = layoutGraph(wide, fan, 'TB', measure, 106) // the tightest wrap fitLayout tries
    const [w, h] = [natural.width * 0.5, natural.height * 0.5]
    // the calibration: tight is narrower (wins on width alone) but so much taller that it loses once the height counts
    expect(tight.width).toBeLessThan(natural.width)
    expect(scale(tight, w, h)).toBeLessThan(scale(natural, w, h))
    expect(scale(fitLayout(wide, fan, 'TB', measure, w, h), w, h)).toBeGreaterThanOrEqual(scale(natural, w, h))
  })
  it('leaves a layout that already fits alone', () => {
    expect(fitLayout(NODES, EDGES, 'TB', measure, 5000)).toEqual(layoutGraph(NODES, EDGES, 'TB', measure))
  })
})

describe('readingOrder (keyboard order follows the picture)', () => {
  it('lists the concepts top to bottom, then left to right, whatever order they came in', () => {
    // an added concept arrives last in the data but stands beside the concept it supports, a little above its middle
    const nodes = [...NODES.slice(0, 2), { id: 'add', title: 'Simpler idea', added: true }]
    const flow = readingEdges(nodes, [{ from: 'fn', to: 'avg' }, { from: 'avg', to: 'add' }])
    const layout = layoutGraph(nodes, flow, 'TB', measure)
    expect(readingOrder(layout)).toEqual(['fn', 'add', 'avg'])
  })
})
