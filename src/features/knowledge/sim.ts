/**
 * The force layout: repulsion, link springs and a weak pull to the course's centre. It cools (alpha) and then stops
 * (`settled`), so the page is quiet once the graph has found its shape. Ported from the approved mockup.
 */
export interface SimNode {
  id: string
  courseId: string
  x: number
  y: number
  vx: number
  vy: number
}
export interface SimLink {
  a: string
  b: string
}
export interface Sim {
  nodes: SimNode[]
  links: { a: SimNode; b: SimNode }[]
  centres: Map<string, { x: number; y: number }>
  alpha: number
  settled: boolean
}

/** Course ids in ring order so that courses with links between them sit next to each other. */
export function orderCourses(courseIds: string[], pairs: [string, string][]): string[] {
  const weight = new Map<string, number>()
  const key = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)
  const total = new Map<string, number>()
  for (const [a, b] of pairs) {
    if (a === b) continue
    weight.set(key(a, b), (weight.get(key(a, b)) ?? 0) + 1)
    total.set(a, (total.get(a) ?? 0) + 1)
    total.set(b, (total.get(b) ?? 0) + 1)
  }
  if (!weight.size) return courseIds
  const left = [...courseIds]
  // Start from the course with the most links, then always take the one most linked to the course placed last.
  left.sort((a, b) => (total.get(b) ?? 0) - (total.get(a) ?? 0) || courseIds.indexOf(a) - courseIds.indexOf(b))
  const out = [left.shift()!]
  while (left.length) {
    const last = out[out.length - 1]!
    let best = 0
    for (let i = 1; i < left.length; i++) {
      const wi = weight.get(key(last, left[i]!)) ?? 0
      const wb = weight.get(key(last, left[best]!)) ?? 0
      if (wi > wb) best = i
    }
    out.push(left.splice(best, 1)[0]!)
  }
  return out
}

/** One centre per course on an ellipse, so the courses form separate clouds. */
export function courseCentres(courseIds: string[]): Map<string, { x: number; y: number }> {
  const n = courseIds.length
  const out = new Map<string, { x: number; y: number }>()
  courseIds.forEach((id, i) => {
    if (n === 1) return out.set(id, { x: 0, y: 0 })
    const th = -Math.PI / 2 + (i * 2 * Math.PI) / n + 0.5
    out.set(id, { x: Math.cos(th) * 250, y: Math.sin(th) * 200 })
  })
  return out
}

export const STOP_ALPHA = 0.02

/** Deterministic start positions near each course centre, then 220 warm-up steps like the mockup. */
export function createSim(
  nodes: { id: string; courseId: string }[],
  links: SimLink[],
  centres: Map<string, { x: number; y: number }>,
): Sim {
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const sn: SimNode[] = nodes.map((n) => {
    const c = centres.get(n.courseId) ?? { x: 0, y: 0 }
    return { id: n.id, courseId: n.courseId, x: c.x + (rnd() - 0.5) * 120, y: c.y + (rnd() - 0.5) * 120, vx: 0, vy: 0 }
  })
  const byId = new Map(sn.map((n) => [n.id, n]))
  const rl = links.flatMap((l) => {
    const a = byId.get(l.a)
    const b = byId.get(l.b)
    return a && b ? [{ a, b }] : []
  })
  const sim: Sim = { nodes: sn, links: rl, centres, alpha: 1, settled: false }
  for (let i = 0; i < 220; i++) stepSim(sim)
  return sim
}

export function stepSim(sim: Sim): void {
  const { nodes: N, links: L, centres, alpha } = sim
  for (let i = 0; i < N.length; i++) {
    const a = N[i]!
    for (let j = i + 1; j < N.length; j++) {
      const b = N[j]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d2 = dx * dx + dy * dy + 0.01
      const d = Math.sqrt(d2)
      if (d < 420) {
        const k = ((a.courseId === b.courseId ? 3600 : 3000) / d2) * alpha
        a.vx -= (dx / d) * k
        a.vy -= (dy / d) * k
        b.vx += (dx / d) * k
        b.vy += (dy / d) * k
      }
      if (d < 26) {
        const k = (26 - d) * 0.15 // hard floor: two dots never sit on each other
        a.vx -= (dx / d) * k
        a.vy -= (dy / d) * k
        b.vx += (dx / d) * k
        b.vy += (dy / d) * k
      }
    }
  }
  for (const { a, b } of L) {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const d = Math.sqrt(dx * dx + dy * dy) || 1
    const same = a.courseId === b.courseId
    const f = (d - (same ? 88 : 150)) * (same ? 0.06 : 0.02) * alpha
    a.vx += (dx / d) * f
    a.vy += (dy / d) * f
    b.vx -= (dx / d) * f
    b.vy -= (dy / d) * f
  }
  for (const n of N) {
    const c = centres.get(n.courseId) ?? { x: 0, y: 0 }
    n.vx += (c.x - n.x) * 0.02 * alpha
    n.vy += (c.y - n.y) * 0.02 * alpha
    n.vx *= 0.78
    n.vy *= 0.78
    n.x += n.vx
    n.y += n.vy
  }
  sim.alpha = alpha * 0.985
  sim.settled = sim.alpha <= STOP_ALPHA
}
