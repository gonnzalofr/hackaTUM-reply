/**
 * Pure interpolation between two roadmap layouts, so concepts the tutor adds appear in place (fade and grow), the
 * concepts already there glide to their new spot and the edges re-route smoothly. No DOM, no timers: the component
 * drives `t` from 0 to 1 and draws `frameAt(from, to, t)`; at `t = 1` the frame is exactly the target layout.
 */
import type { GraphLayout, PlacedNode, Point, RoutedEdge } from './layout'

export interface AnimNode extends PlacedNode {
  opacity: number
  /** Grows from `ENTER_SCALE` to 1 around the node's centre (never from 0). */
  scale: number
  /** 0 to 1: a flash around a concept the tutor just added, rising and fading while it is revealed. */
  highlight: number
}
export interface AnimEdge extends RoutedEdge {
  opacity: number
  /** 0 to 1: how much of the line is drawn, from its source. */
  draw: number
}
export interface AnimFrame {
  nodes: AnimNode[]
  edges: AnimEdge[]
  width: number
  height: number
}

export const ENTER_SCALE = 0.9
/** Points every edge is resampled to while it moves, so two routes with different bend counts can be blended. */
const EDGE_SAMPLES = 8

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (t: number) => Math.max(0, Math.min(1, t))

export function frameOf(layout: GraphLayout): AnimFrame {
  return {
    nodes: layout.nodes.map((n) => ({ ...n, opacity: 1, scale: 1, highlight: 0 })),
    edges: layout.edges.map((e) => ({ ...e, opacity: 1, draw: 1 })),
    width: layout.width,
    height: layout.height,
  }
}

/** `n` points evenly spaced by length along the polyline (the ends included). */
export function resample(points: readonly Point[], n: number): Point[] {
  if (points.length === 0) return []
  if (points.length === 1 || n < 2) return Array.from({ length: Math.max(n, 1) }, () => ({ ...points[0]! }))
  const cum = [0]
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y))
  const total = cum[cum.length - 1]!
  const out: Point[] = []
  let seg = 1
  for (let k = 0; k < n; k++) {
    const d = (total * k) / (n - 1)
    while (seg < points.length - 1 && cum[seg]! < d) seg++
    const span = cum[seg]! - cum[seg - 1]!
    const u = span > 1e-9 ? (d - cum[seg - 1]!) / span : 0
    const a = points[seg - 1]!
    const b = points[seg]!
    out.push({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) })
  }
  return out
}

/** Did concepts appear or disappear? Only then does the graph animate; a re-measure of the same concepts snaps. */
export function conceptsChanged(prev: GraphLayout | null, next: GraphLayout): boolean {
  if (!prev) return false
  if (prev.nodes.length !== next.nodes.length) return true
  const ids = new Set(prev.nodes.map((n) => n.id))
  return next.nodes.some((n) => !ids.has(n.id))
}

/** The frame at eased progress `t` (0 = `from`, 1 = `to`). `from` is what is on screen now; null = nothing yet. */
export function frameAt(from: AnimFrame | null, to: GraphLayout, t: number): AnimFrame {
  const p = clamp01(t)
  if (p >= 1 || !from) return frameOf(to)
  const before = new Map(from.nodes.map((n) => [n.id, n]))
  const edgesBefore = new Map(from.edges.map((e) => [`${e.from}\u0000${e.to}`, e]))
  const nodes: AnimNode[] = to.nodes.map((n) => {
    const o = before.get(n.id)
    if (!o) return { ...n, opacity: p, scale: lerp(ENTER_SCALE, 1, p), highlight: 0 }
    // a concept caught mid-reveal by another change settles from where it is
    return { ...n, x: lerp(o.x, n.x, p), y: lerp(o.y, n.y, p), opacity: lerp(o.opacity, 1, p), scale: lerp(o.scale, 1, p), highlight: lerp(o.highlight, 0, p) }
  })
  const edges: AnimEdge[] = to.edges.map((e) => {
    const o = edgesBefore.get(`${e.from}\u0000${e.to}`)
    if (!o) return { ...e, opacity: clamp01((p - 0.35) / 0.65), draw: 1 } // a new edge draws in after its concept has arrived
    const a = resample(o.points, EDGE_SAMPLES)
    const b = resample(e.points, EDGE_SAMPLES)
    return { ...e, points: b.map((q, i) => ({ x: lerp(a[i]!.x, q.x, p), y: lerp(a[i]!.y, q.y, p) })), opacity: 1, draw: lerp(o.draw, 1, p) }
  })
  return { nodes, edges, width: lerp(from.width, to.width, p), height: lerp(from.height, to.height, p) }
}

/** Timing of a reveal, in ms. The concepts already there glide first; each new concept then arrives `STAGGER_MS` after the previous one. */
export const GLIDE_MS = 900
export const ENTER_DELAY_MS = 640
export const ENTER_MS = 1120
export const STAGGER_MS = 1200
/** The line toward a new concept starts a little before the concept finishes arriving, and takes this long. */
const DRAW_LEAD_MS = 320
const DRAW_MS = 1040

/** How long a reveal of `count` new concepts runs. */
export function revealDuration(count: number): number {
  if (count <= 0) return GLIDE_MS
  return Math.max(GLIDE_MS, ENTER_DELAY_MS + (count - 1) * STAGGER_MS + ENTER_MS)
}

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t)

/**
 * The frame `elapsed` ms into a reveal. Concepts already on screen glide to their new places; the new concepts in `order`
 * arrive one after the other (fade, grow, a flash) and the line toward each is drawn after it. At the end it is exactly
 * the target layout.
 */
export function frameAtTime(from: AnimFrame | null, to: GraphLayout, elapsed: number, order: readonly string[]): AnimFrame {
  if (!from || elapsed >= revealDuration(order.length)) return frameOf(to)
  const base = frameAt(from, to, easeOut(clamp01(elapsed / GLIDE_MS)))
  const slot = new Map(order.map((id, i) => [id, i]))
  const start = (i: number) => ENTER_DELAY_MS + i * STAGGER_MS
  const nodes = base.nodes.map((n) => {
    const i = slot.get(n.id)
    if (i === undefined) return n
    const q = clamp01((elapsed - start(i)) / ENTER_MS)
    return { ...n, opacity: easeOut(clamp01(q * 1.6)), scale: lerp(ENTER_SCALE, 1, easeOut(q)), highlight: q <= 0 || q >= 1 ? 0 : Math.sin(Math.PI * q) ** 0.6 * (1 - 0.35 * q) }
  })
  const edges = base.edges.map((e) => {
    const i = Math.max(slot.get(e.from) ?? -1, slot.get(e.to) ?? -1)
    if (i < 0) return e
    return { ...e, opacity: 1, draw: easeOut(clamp01((elapsed - start(i) + DRAW_LEAD_MS) / DRAW_MS)) }
  })
  return { ...base, nodes, edges }
}
