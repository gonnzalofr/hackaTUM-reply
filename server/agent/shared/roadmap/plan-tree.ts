/**
 * Pure, validated DAG operations for roadmaps. Ported from LearnHarness `src/core/plan-tree.ts` (AGPL-3.0, see NOTICE):
 * `createTree`, `createsCycle`, `PlanTreeError`. Added: `validateOverlayExtension` (the additive student overlay).
 * Every error message is written for the model: it flows straight back as a tool-result error.
 */
import { MAX_OVERLAY_PER_NODE } from '../../../../shared/roadmap'
import type { OverlayNode, RoadmapEdge, StudentOverlay } from '../../../../shared/roadmap'

export class PlanTreeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PlanTreeError'
  }
}

export interface PlanNodeLike {
  id: string
  title: string
}

export interface PlanTree<N extends PlanNodeLike = PlanNodeLike> {
  nodes: N[]
  edges: RoadmapEdge[]
  version: number
}

function nodeMap<N extends PlanNodeLike>(nodes: readonly N[]): Map<string, N> {
  const map = new Map<string, N>()
  for (const node of nodes) {
    if (!node || typeof node.id !== 'string' || node.id.trim() === '') {
      throw new PlanTreeError("Every node needs a non-empty `id` (a stable slug like 'chain-rule-intuition').")
    }
    if (typeof node.title !== 'string' || node.title.trim() === '') {
      throw new PlanTreeError(`Node "${node.id}" needs a non-empty \`title\`.`)
    }
    if (map.has(node.id)) throw new PlanTreeError(`Duplicate node id "${node.id}": node ids must be unique.`)
    map.set(node.id, node)
  }
  return map
}

/** Would adding edge from->to create a cycle? Walk forward from `to`; reaching `from` closes a loop. */
export function createsCycle(edges: readonly RoadmapEdge[], from: string, to: string): boolean {
  const adjacency = new Map<string, string[]>()
  for (const e of edges) adjacency.set(e.from, [...(adjacency.get(e.from) ?? []), e.to])
  const stack = [to]
  const seen = new Set<string>()
  while (stack.length > 0) {
    const current = stack.pop()!
    if (current === from) return true
    if (seen.has(current)) continue
    seen.add(current)
    for (const next of adjacency.get(current) ?? []) stack.push(next)
  }
  return false
}

/** Build a fresh tree (version 1), validating: unique ids, known endpoints, no self-loop, no duplicate edge, no cycle. */
export function createTree<N extends PlanNodeLike>(nodes: readonly N[], edges: readonly RoadmapEdge[]): PlanTree<N> {
  const map = nodeMap(nodes)
  const accepted: RoadmapEdge[] = []
  for (const e of edges) {
    if (!map.has(e.from)) throw new PlanTreeError(`Edge \`from\` references unknown node id "${e.from}": it is not in the tree.`)
    if (!map.has(e.to)) throw new PlanTreeError(`Edge \`to\` references unknown node id "${e.to}": it is not in the tree.`)
    if (e.from === e.to) throw new PlanTreeError(`Edge "${e.from}" -> "${e.to}" is a self-loop: a node can't require itself.`)
    if (accepted.some((a) => a.from === e.from && a.to === e.to)) {
      throw new PlanTreeError(`Edge "${e.from}" -> "${e.to}" already exists: duplicate edges are not allowed.`)
    }
    if (createsCycle(accepted, e.from, e.to)) {
      throw new PlanTreeError(
        `Edge "${e.from}" -> "${e.to}" would create a cycle: "${e.to}" already leads (directly or transitively) back to "${e.from}". ` +
          `"from" must be understood before "to": the roadmap is a DAG.`,
      )
    }
    accepted.push({ from: e.from, to: e.to })
  }
  return { nodes: nodes.map((n) => ({ ...n })), edges: accepted, version: 1 }
}

export interface OverlayAddition {
  id: string
  title: string
  attachesTo: string
  reason: string
}

/**
 * Validate an additive extension of a student's overlay against the approved base and return the full new list of
 * overlay nodes (existing + additions). Rules: ids are new and unique across base, overlay and the additions;
 * `attachesTo` exists in the base, the overlay or an earlier addition of the same call; the combined graph stays a
 * DAG; at most `maxPerNode` overlay nodes hang under one BASE node (counted through chains of overlay nodes).
 */
export function validateOverlayExtension(
  base: { nodes: ReadonlyArray<PlanNodeLike>; edges: readonly RoadmapEdge[] },
  overlay: Pick<StudentOverlay, 'addedNodes'>,
  additions: readonly OverlayAddition[],
  now: string,
  maxPerNode: number = MAX_OVERLAY_PER_NODE,
): OverlayNode[] {
  if (additions.length === 0) throw new PlanTreeError('Nothing to add: `nodes` is empty.')
  const baseIds = new Set(base.nodes.map((n) => n.id))
  const all: OverlayNode[] = [...overlay.addedNodes]
  for (const a of additions) {
    if (baseIds.has(a.id) || all.some((n) => n.id === a.id)) {
      throw new PlanTreeError(`Node id "${a.id}" is already used: pick a new slug (existing ids: ${[...baseIds, ...all.map((n) => n.id)].join(', ')}).`)
    }
    if (!baseIds.has(a.attachesTo) && !all.some((n) => n.id === a.attachesTo)) {
      throw new PlanTreeError(`"${a.id}" attaches to unknown node "${a.attachesTo}". Valid ids: ${[...baseIds, ...all.map((n) => n.id)].join(', ')}.`)
    }
    all.push({ id: a.id, title: a.title, attachesTo: a.attachesTo, reason: a.reason, addedAt: now })
  }
  // DAG check on the combined graph (overlay node is a child of its attachment point).
  createTree(
    [...base.nodes, ...all.map((n) => ({ id: n.id, title: n.title }))],
    [...base.edges, ...all.map((n) => ({ from: n.attachesTo, to: n.id }))],
  )
  // Cap per base ancestor.
  const parent = new Map(all.map((n) => [n.id, n.attachesTo]))
  const rootOf = (id: string): string => {
    let cur = id
    while (parent.has(cur)) cur = parent.get(cur)!
    return cur
  }
  const counts = new Map<string, number>()
  for (const n of all) {
    const root = rootOf(n.id)
    const c = (counts.get(root) ?? 0) + 1
    counts.set(root, c)
    if (c > maxPerNode) {
      throw new PlanTreeError(`At most ${maxPerNode} added nodes may hang under the base node "${root}"; this student's roadmap already has ${c - 1}. Teach the missing idea inside an existing added node instead.`)
    }
  }
  return all
}
