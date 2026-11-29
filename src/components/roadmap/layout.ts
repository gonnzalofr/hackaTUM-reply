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
    sizes.set(n.id, boxSize(n, measure, maxLabel))
  }

  const kept: LayoutEdgeInput[] = []
  const seen = new Set<string>()
  for (const e of edges) {
    const dup = `${e.from}\u0000${e.to}`
    if (!sizes.has(e.from) || !sizes.has(e.to) || e.from === e.to || seen.has(dup)) continue
    seen.add(dup)
    kept.push(e)
  }

  // Concepts the tutor added that lead into a teacher's concept stand beside it, not in the spine (see `placeBranches`).
  const chains = branchChains(nodes, kept, sizes)
  const inBranch = new Set([...chains.values()].flat())
  for (const [id, s] of sizes) if (!inBranch.has(id)) g.setNode(id, { width: s.width, height: s.height })
  for (const e of kept) if (!inBranch.has(e.from) && !inBranch.has(e.to)) g.setEdge(e.from, e.to)

  dagre.layout(g)

  const placed: PlacedNode[] = []
  for (const [id, s] of sizes) {
    if (inBranch.has(id)) continue
    const p = g.node(id)
    placed.push({ id, x: p.x - s.width / 2, y: p.y - s.height / 2, width: s.width, height: s.height, lines: s.lines })
  }
  const dagrePoints = (e: LayoutEdgeInput): Point[] | undefined =>
    inBranch.has(e.from) || inBranch.has(e.to) ? undefined : (g.edge(e.from, e.to).points as Point[]).map((p) => ({ x: p.x, y: p.y }))

  const bounds = g.graph() as { width?: number; height?: number }
  // dagre reports -Infinity for an empty graph
  const finite = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? Math.max(0, v) : 0)
  if (chains.size === 0) {
    const routed: RoutedEdge[] = kept.map((e) => ({ from: e.from, to: e.to, points: dagrePoints(e)! }))
    return { nodes: placed, edges: routed, width: finite(bounds.width), height: finite(bounds.height) }
  }

  placeBranches(placed, chains, sizes)
  const at = new Map(placed.map((n) => [n.id, n]))
  const routed: RoutedEdge[] = kept.map((e) => ({ from: e.from, to: e.to, points: dagrePoints(e) ?? straightBetween(at.get(e.from)!, at.get(e.to)!) }))
  // the spine and the branches share one frame: shift it so the drawing starts at 0, 0
  const xs = [...placed.flatMap((n) => [n.x, n.x + n.width]), ...routed.flatMap((e) => e.points.map((p) => p.x))]
  const ys = [...placed.flatMap((n) => [n.y, n.y + n.height]), ...routed.flatMap((e) => e.points.map((p) => p.y))]
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  for (const n of placed) {
    n.x -= minX
    n.y -= minY
  }
  for (const e of routed) e.points = e.points.map((p) => ({ x: p.x - minX, y: p.y - minY }))
  return { nodes: placed, edges: routed, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY }
}

/** Gap between a concept and the side branch beside it, and between two boxes of a branch. */
const BRANCH_GAP = 34
/** The branch starts this far above the concept's middle, so the edge leaves its side in a curve. */
const BRANCH_LIFT = 20
const BRANCH_STACK_GAP = 22

type Sized = ReturnType<typeof boxSize>

/**
 * Added concepts grouped by the teacher concept they grow out of, each group ordered first step first (the one the
 * edge from the concept enters). An added concept follows its incoming edge back; one that never reaches a teacher
 * concept stays in the spine.
 */
function branchChains(nodes: readonly LayoutNodeInput[], edges: readonly LayoutEdgeInput[], sizes: Map<string, Sized>): Map<string, string[]> {
  const added = new Set(nodes.filter((n) => n.added).map((n) => n.id))
  const parent = new Map<string, string>()
  for (const e of edges) if (added.has(e.to) && !parent.has(e.to)) parent.set(e.to, e.from)
  const found = new Map<string, { id: string; steps: number }[]>()
  for (const id of added) {
    if (!sizes.has(id)) continue
    let cur = id
    let steps = 0
    while (added.has(cur) && parent.has(cur) && steps <= added.size) {
      cur = parent.get(cur)!
      steps++
    }
    if (added.has(cur) || !sizes.has(cur)) continue // never reached a teacher concept
    found.set(cur, [...(found.get(cur) ?? []), { id, steps }])
  }
  const chains = new Map<string, string[]>()
  for (const [base, list] of found) chains.set(base, list.sort((a, b) => a.steps - b.steps).map((x) => x.id))
  return chains
}

const overlapsAny = (r: { x: number; y: number; w: number; h: number }, others: readonly { x: number; y: number; w: number; h: number }[], margin: number) =>
  others.some((o) => r.x < o.x + o.w + margin && o.x < r.x + r.w + margin && r.y < o.y + o.h + margin && o.y < r.y + r.h + margin)

/**
 * Stands each chain in a short column beside the concept it supports: to its right, else its left, else clear of
 * everything on the right. The first box is a little above the concept's middle, so the edge out of the concept's side
 * curves up into it; the next boxes hang below.
 */
function placeBranches(placed: PlacedNode[], chains: Map<string, string[]>, sizes: Map<string, Sized>) {
  const taken = placed.map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height }))
  const spine = [...placed]
  for (const [target, ids] of [...chains].sort((a, b) => spine.find((n) => n.id === a[0])!.y - spine.find((n) => n.id === b[0])!.y)) {
    const t = spine.find((n) => n.id === target)!
    const boxes = ids.map((id) => sizes.get(id)!)
    const colW = Math.max(...boxes.map((b) => b.width))
    const colH = boxes.reduce((h, b) => h + b.height, 0) + BRANCH_STACK_GAP * (boxes.length - 1)
    const top = t.y + t.height / 2 - boxes[0]!.height / 2 - BRANCH_LIFT
    const rightmost = Math.max(...taken.map((r) => r.x + r.w))
    const options = [t.x + t.width + BRANCH_GAP, t.x - BRANCH_GAP - colW, rightmost + BRANCH_GAP]
    const x = options.find((cx) => !overlapsAny({ x: cx, y: top, w: colW, h: colH }, taken, 8)) ?? options[2]!
    taken.push({ x, y: top, w: colW, h: colH })
    let y = top
    ids.forEach((id, i) => {
      placed.push({ id, x, y, width: colW, height: boxes[i]!.height, lines: boxes[i]!.lines })
      y += boxes[i]!.height + BRANCH_STACK_GAP
    })
  }
}

/** A short edge between two boxes: bottom to top when they share a column, otherwise a curve between the facing sides. */
function straightBetween(a: PlacedNode, b: PlacedNode): Point[] {
  const acy = a.y + a.height / 2
  const bcy = b.y + b.height / 2
  if (a.x < b.x + b.width && b.x < a.x + a.width) {
    const cx = (Math.max(a.x, b.x) + Math.min(a.x + a.width, b.x + b.width)) / 2
    return a.y < b.y ? [{ x: cx, y: a.y + a.height }, { x: cx, y: b.y }] : [{ x: cx, y: a.y }, { x: cx, y: b.y + b.height }]
  }
  const ax = a.x < b.x ? a.x + a.width : a.x
  const bx = a.x < b.x ? b.x : b.x + b.width
  // an S with level ends, so the edge leaves one side and enters the other horizontally
  return Math.abs(acy - bcy) < 1 ? [{ x: ax, y: acy }, { x: bx, y: bcy }] : [{ x: ax, y: acy }, { x: ax + (bx - ax) * 0.3, y: acy }, { x: ax + (bx - ax) * 0.7, y: bcy }, { x: bx, y: bcy }]
}

/** Labels never wrap tighter than this, so a box stays readable. */
const MIN_LABEL = 96

/**
 * The layout that fits the box it is shown in best. `maxWidth` and `maxHeight` are the largest the layout may be before
 * it has to be scaled down below the smallest scale the caller accepts. The widest labels come first; when they do not
 * fit, labels wrap more tightly, step by step, down to `MIN_LABEL`, and the layout with the least shrinking wins. A
 * layout that already fits is returned as it is.
 */
export function fitLayout(
  nodes: readonly LayoutNodeInput[],
  edges: readonly LayoutEdgeInput[],
  direction: Direction,
  measure: MeasureText,
  maxWidth: number,
  maxHeight: number = Infinity,
): GraphLayout {
  const scaleOf = (l: GraphLayout) => Math.min(maxWidth / Math.max(l.width, 1), maxHeight / Math.max(l.height, 1))
  let best = layoutGraph(nodes, edges, direction, measure)
  for (let label = BOX.maxLabel - 16; scaleOf(best) < 1 && label >= MIN_LABEL; label -= 16) {
    const next = layoutGraph(nodes, edges, direction, measure, label)
    if (scaleOf(next) > scaleOf(best)) best = next
  }
  return best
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
 * The edges as they are laid out and drawn: the contract's direction, from a concept to the ones added for it. The
 * added concepts of one supported concept form a short chain that grows out of it, first added first, drawn as a side
 * branch (a tree branching out of the concept): supported > first > second.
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
  const fromBase = new Map<string, string[]>() // supported concept -> the added concepts its edges lead to
  for (const e of edges) if (added.has(e.to) && !added.has(e.from)) fromBase.set(e.from, [...(fromBase.get(e.from) ?? []), e.to])
  for (const e of edges) if (!(added.has(e.to) && !added.has(e.from))) push(e.from, e.to) // those are replaced by the chains below
  for (const [base, list] of fromBase) {
    const ids = [...new Set(list)].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    push(base, ids[0]!)
    for (let i = 0; i < ids.length - 1; i++) push(ids[i]!, ids[i + 1]!)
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
