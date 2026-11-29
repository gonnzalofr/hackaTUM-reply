/**
 * Pure layout for the roadmap graph: concepts in layers, "comes before" edges routed between them.
 * No DOM here. Text width comes in as a function, so tests use a fixed estimate and the component uses a canvas.
 */
import dagre from '@dagrejs/dagre'
import { captionOf } from './reveal'

export type Direction = 'TB' | 'LR'
export type MeasureText = (text: string) => number

export interface LayoutNodeInput {
  id: string
  title: string
  key?: boolean
  /** Added for this student by the tutor. */
  added?: boolean
}
export interface LayoutEdgeInput {
  from: string
  to: string
}
export interface Point {
  x: number
  y: number
}
export interface PlacedNode {
  id: string
  /** top-left corner */
  x: number
  y: number
  width: number
  height: number
  lines: string[]
}
export interface RoutedEdge {
  from: string
  to: string
  /** polyline from the source box edge to the target box edge */
  points: Point[]
}
export interface GraphLayout {
  nodes: PlacedNode[]
  edges: RoutedEdge[]
  width: number
  height: number
}

/** Box geometry, in px. Text is 13px Inter on a 17px line. */
export const BOX = {
  maxLabel: 170, // widest a wrapped label may get
  padX: 10,
  padY: 8,
  iconSize: 12,
  iconGap: 8,
  /** The small line under a label ("Key idea", "Added for you"). */
  captionHeight: 14,
  lineHeight: 17,
  minHeight: 32,
  minWidth: 120,
  /** space between boxes in the same layer / between layers */
  gapInLayer: 28,
  gapBetweenLayers: 44,
} as const

/** Greedy word wrap. A single word wider than the limit stays on its own line. */
export function wrapLabel(text: string, measure: MeasureText, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let line = words[0]
  for (const word of words.slice(1)) {
    const next = `${line} ${word}`
    if (measure(next) <= maxWidth) line = next
    else {
      lines.push(line)
      line = word
    }
  }
  lines.push(line)
  return lines
}

function boxSize(node: LayoutNodeInput, measure: MeasureText, maxLabel: number): { width: number; height: number; lines: string[] } {
  const lines = wrapLabel(node.title, measure, maxLabel)
  const textWidth = Math.max(...lines.map((l) => measure(l)))
  const width = BOX.padX * 2 + BOX.iconSize + BOX.iconGap + textWidth
  const height = lines.length * BOX.lineHeight + BOX.padY * 2 + (captionOf(node) ? BOX.captionHeight : 0)
  return { width: Math.ceil(Math.max(width, BOX.minWidth)), height: Math.max(height, BOX.minHeight), lines }
}

export function layoutGraph(
  nodes: readonly LayoutNodeInput[],
  edges: readonly LayoutEdgeInput[],
  direction: Direction,
  measure: MeasureText,
  maxLabel: number = BOX.maxLabel,
): GraphLayout {
  const g = new dagre.graphlib.Graph()
  g.setGraph({
    rankdir: direction,
    nodesep: BOX.gapInLayer,
    ranksep: BOX.gapBetweenLayers,
    edgesep: 12,
    marginx: 0,
    marginy: 0,
  })
  g.setDefaultEdgeLabel(() => ({}))

  const sizes = new Map<string, ReturnType<typeof boxSize>>()
  for (const n of nodes) {
    if (sizes.has(n.id)) continue // first one wins on a repeated id
    const s = boxSize(n, measure, maxLabel)
    sizes.set(n.id, s)
    g.setNode(n.id, { width: s.width, height: s.height })
  }

  const kept: LayoutEdgeInput[] = []
  const seen = new Set<string>()
  for (const e of edges) {
    const dup = `${e.from}\u0000${e.to}`
    if (!sizes.has(e.from) || !sizes.has(e.to) || e.from === e.to || seen.has(dup)) continue
    seen.add(dup)
    kept.push(e)
    g.setEdge(e.from, e.to)
  }

  dagre.layout(g)

  const placed: PlacedNode[] = []
  for (const [id, s] of sizes) {
    const p = g.node(id)
    placed.push({ id, x: p.x - s.width / 2, y: p.y - s.height / 2, width: s.width, height: s.height, lines: s.lines })
  }
  const routed: RoutedEdge[] = kept.map((e) => ({
    from: e.from,
    to: e.to,
    points: (g.edge(e.from, e.to).points as Point[]).map((p) => ({ x: p.x, y: p.y })),
  }))

  const bounds = g.graph() as { width?: number; height?: number }
  // dagre reports -Infinity for an empty graph
  const finite = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? Math.max(0, v) : 0)
  return { nodes: placed, edges: routed, width: finite(bounds.width), height: finite(bounds.height) }
}

/** Labels never wrap tighter than this, so a box stays readable. */
const MIN_LABEL = 96

/**
 * The layout, never wider than `maxWidth`: when the natural layout is wider (concepts side by side), labels wrap more
 * tightly, step by step, until it fits or they reach `MIN_LABEL`. A layout that already fits is returned as it is.
 */
export function fitLayout(
  nodes: readonly LayoutNodeInput[],
  edges: readonly LayoutEdgeInput[],
  direction: Direction,
  measure: MeasureText,
  maxWidth: number,
): GraphLayout {
  let layout = layoutGraph(nodes, edges, direction, measure)
  for (let label = BOX.maxLabel - 16; layout.width > maxWidth && label >= MIN_LABEL; label -= 16) layout = layoutGraph(nodes, edges, direction, measure, label)
  return layout
}

/** Concept ids top to bottom, then left to right: the order a keyboard (and a screen reader) should visit them in. */
export function readingOrder(layout: GraphLayout): string[] {
  return layout.nodes
    .map((n, i) => ({ id: n.id, i, y: Math.round(n.y), x: n.x }))
    .sort((a, b) => a.y - b.y || a.x - b.x || a.i - b.i)
    .map((n) => n.id)
}

export interface ReadingEdge extends LayoutEdgeInput {
  /** The edge touches a concept the tutor added: drawn dashed. */
  remedial: boolean
}

/**
 * The edges as they are laid out and drawn, so the roadmap reads top to bottom in the order the student should learn.
 * The contract points an edge from the supported concept to the one added under it, but an added concept is a simpler
 * idea to learn first. Here it is reversed (added, then supported), and the added concepts of one supported concept
 * form a short chain in front of it, taking the place of the teacher's edge into it, so the column never gets wider.
 */
export function readingEdges(nodes: readonly (LayoutNodeInput & { added?: boolean })[], edges: readonly LayoutEdgeInput[]): ReadingEdge[] {
  const added = new Set(nodes.filter((n) => n.added).map((n) => n.id))
  const order = new Map(nodes.map((n, i) => [n.id, i]))
  const seen = new Set<string>()
  const flow: ReadingEdge[] = []
  const push = (from: string, to: string) => {
    const k = `${from}\u0000${to}`
    if (from === to || seen.has(k)) return
    seen.add(k)
    flow.push({ from, to, remedial: added.has(from) || added.has(to) })
  }
  // an added concept comes before what it supports
  const oriented = edges.map((e) => (added.has(e.to) ? { from: e.to, to: e.from } : { from: e.from, to: e.to }))
  const before = new Map<string, string[]>() // supported concept -> its added concepts, in roadmap order
  for (const e of oriented) {
    if (added.has(e.from) && !added.has(e.to)) before.set(e.to, [...(before.get(e.to) ?? []), e.from])
  }
  const chains = new Map<string, string[]>()
  for (const [target, ids] of before) chains.set(target, [...new Set(ids)].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)))
  // the teacher's edge into a supported concept now enters at the head of its chain
  const head = (t: string) => chains.get(t)?.[0]
  const entries: ReadingEdge[] = []
  for (const e of oriented) {
    const h = !added.has(e.from) && !added.has(e.to) ? head(e.to) : undefined
    if (h) entries.push({ from: e.from, to: h, remedial: true })
    else if (added.has(e.from) && !added.has(e.to) && chains.get(e.to)!.length > 1) continue // replaced by the chain
    else push(e.from, e.to)
  }
  for (const e of entries) push(e.from, e.to)
  for (const [target, ids] of chains) {
    if (ids.length < 2) continue
    for (let i = 0; i < ids.length - 1; i++) push(ids[i]!, ids[i + 1]!)
    push(ids[ids.length - 1]!, target)
  }
  return flow
}

/** Arrowhead: a slim barbed triangle whose tip sits at the end of the edge. Lengths in px. */
export const ARROW = { length: 6.5, halfWidth: 2.6, notch: 5 } as const

/** Unit direction of the last segment of a polyline (zero-length segments skipped). */
export function endDirection(points: readonly Point[]): Point {
  const last = points[points.length - 1]
  for (let i = points.length - 2; i >= 0; i--) {
    const dx = last.x - points[i].x
    const dy = last.y - points[i].y
    const d = Math.hypot(dx, dy)
    if (d > 1e-6) return { x: dx / d, y: dy / d }
  }
  return { x: 0, y: 1 }
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** SVG path of a smooth curve through the points (Catmull-Rom turned into cubic Béziers). */
export function smoothPath(points: readonly Point[]): string {
  if (points.length === 0) return ''
  let d = `M${round2(points[0].x)} ${round2(points[0].y)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(i + 2, points.length - 1)]
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += `C${round2(c1.x)} ${round2(c1.y)} ${round2(c2.x)} ${round2(c2.y)} ${round2(p2.x)} ${round2(p2.y)}`
  }
  return d
}

/**
 * The drawable form of an edge: the curve stops at the arrowhead's notch so the line never pokes through the head,
 * and the head is a closed path with its tip at the original end point.
 */
export function edgeShapes(points: readonly Point[]): { line: string; head: string } {
  if (points.length < 2) return { line: '', head: '' }
  const tip = points[points.length - 1]
  const dir = endDirection(points)
  const nx = -dir.y
  const ny = dir.x
  const at = (back: number, side: number): Point => ({
    x: tip.x - dir.x * back + nx * side,
    y: tip.y - dir.y * back + ny * side,
  })
  const notch = at(ARROW.notch, 0)
  const wingA = at(ARROW.length, ARROW.halfWidth)
  const wingB = at(ARROW.length, -ARROW.halfWidth)
  const head = `M${round2(tip.x)} ${round2(tip.y)}L${round2(wingA.x)} ${round2(wingA.y)}L${round2(notch.x)} ${round2(notch.y)}L${round2(wingB.x)} ${round2(wingB.y)}Z`
  return { line: smoothPath([...points.slice(0, -1), notch]), head }
}

/**
 * Stand-in for Inter 13px (weight 510) before a canvas is available (tests, first paint): one width per character
 * class, calibrated by measuring Inter in a browser; within about 1% of the canvas on our sample labels.
 */
export const estimateTextWidth: MeasureText = (text) => {
  let w = 0
  for (const ch of text) {
    if (/[iljtf.,:;'!|]/.test(ch)) w += 3.9
    else if (ch === ' ') w += 3.45
    else if (/[mwMW]/.test(ch)) w += 11.8
    else if (/[A-Z]/.test(ch)) w += 8.95
    else if (/[0-9]/.test(ch)) w += 7.8
    else w += 7.5
  }
  return w
}
