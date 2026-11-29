import { describe, expect, it } from 'vitest'
import { courseCentres, createSim, orderCourses, stepSim } from '@/features/knowledge/sim'

const mk = () => {
  const nodes = [
    { id: 'a1', courseId: 'A' }, { id: 'a2', courseId: 'A' }, { id: 'a3', courseId: 'A' },
    { id: 'b1', courseId: 'B' }, { id: 'b2', courseId: 'B' },
  ]
  const links = [{ a: 'a1', b: 'a2' }, { a: 'a2', b: 'a3' }, { a: 'b1', b: 'b2' }]
  return createSim(nodes, links, courseCentres(['A', 'B']))
}
const dist = (s: ReturnType<typeof mk>, i: string, j: string) => {
  const a = s.nodes.find((n) => n.id === i)!, b = s.nodes.find((n) => n.id === j)!
  return Math.hypot(a.x - b.x, a.y - b.y)
}

describe('force simulation', () => {
  it('places each course on its own centre, spread apart', () => {
    const c = courseCentres(['A', 'B', 'C', 'D'])
    expect(c.size).toBe(4)
    const pts = [...c.values()]
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.hypot(pts[i]!.x - pts[j]!.x, pts[i]!.y - pts[j]!.y)).toBeGreaterThan(200)
  })
  it('settles and stops: alpha falls under the stop threshold and positions stay finite', () => {
    const s = mk()
    let steps = 0
    while (!s.settled && steps < 2000) { stepSim(s); steps++ }
    expect(s.settled).toBe(true)
    expect(steps).toBeLessThan(1000)
    for (const n of s.nodes) { expect(Number.isFinite(n.x)).toBe(true); expect(Number.isFinite(n.y)).toBe(true) }
  })
  it('is deterministic', () => {
    const a = mk(), b = mk()
    for (let i = 0; i < 50; i++) { stepSim(a); stepSim(b) }
    expect(a.nodes.map((n) => [n.x, n.y])).toEqual(b.nodes.map((n) => [n.x, n.y]))
  })
  it('keeps linked nodes nearer than unlinked ones and never lets two dots overlap', () => {
    const s = mk()
    while (!s.settled) stepSim(s)
    expect(dist(s, 'a1', 'a2')).toBeLessThan(dist(s, 'a1', 'b1'))
    for (let i = 0; i < s.nodes.length; i++) for (let j = i + 1; j < s.nodes.length; j++) expect(dist(s, s.nodes[i]!.id, s.nodes[j]!.id)).toBeGreaterThan(20)
  })
})

describe('course order', () => {
  it('puts courses that link to each other next to each other on the ring', () => {
    // A-C and B-D are linked; in the given order A and C sit opposite each other.
    const order = orderCourses(['A', 'B', 'C', 'D'], [['A', 'C'], ['B', 'D'], ['A', 'C']])
    expect([...order].sort()).toEqual(['A', 'B', 'C', 'D'])
    const gap = (x: string, y: string) => {
      const d = Math.abs(order.indexOf(x) - order.indexOf(y))
      return Math.min(d, order.length - d)
    }
    expect(gap('A', 'C')).toBe(1)
    expect(gap('B', 'D')).toBe(1)
  })
  it('keeps the given order when nothing links', () => {
    expect(orderCourses(['A', 'B', 'C'], [])).toEqual(['A', 'B', 'C'])
  })
})
