import { MAX_OVERLAY_PER_NODE } from '../../../../shared/roadmap'
import type { OverlayNode, RoadmapEdge, StudentOverlay } from '../../../../shared/roadmap'

/** A rule the roadmap broke. The message is written for the model: it says what to change. */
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

/** Would the edge `from -> to` close a loop? True when `to` already leads back to `from`. */
export function createsCycle(edges: readonly RoadmapEdge[], from: string, to: string): boolean {
  if (from === to) return true
  const next = new Map<string, string[]>()
  for (const e of edges) next.set(e.from, [...(next.get(e.from) ?? []), e.to])
  const seen = new Set<string>()
  const stack = [to]
  while (stack.length > 0) {
    const here = stack.pop()!
    if (here === from) return true
    if (seen.has(here)) continue
    seen.add(here)
    stack.push(...(next.get(here) ?? []))
  }
  return false
}

/** Check a draft roadmap (ids, titles, edges, no cycles) and return it as a version-1 tree. */
export function createTree<N extends PlanNodeLike>(nodes: readonly N[], edges: readonly RoadmapEdge[]): PlanTree<N> {
  const ids = new Set<string>()
  for (const node of nodes) {
    if (!node.id.trim()) throw new PlanTreeError('A node has an empty id. Give every node a short lowercase slug such as "chain-rule-intuition".')
    if (!node.title.trim()) throw new PlanTreeError(`Node "${node.id}" has an empty title.`)
    if (ids.has(node.id)) throw new PlanTreeError(`The id "${node.id}" appears on more than one node. Ids must be unique.`)
    ids.add(node.id)
  }

  const accepted: RoadmapEdge[] = []
  for (const edge of edges) {
    const label = `${edge.from} -> ${edge.to}`
    for (const end of [edge.from, edge.to]) {
      if (!ids.has(end)) throw new PlanTreeError(`The edge ${label} mentions unknown node id "${end}". Only ids from \`nodes\` can be linked.`)
    }
    if (edge.from === edge.to) throw new PlanTreeError(`The edge ${label} is a self-loop: a node cannot be its own prerequisite.`)
    if (accepted.some((e) => e.from === edge.from && e.to === edge.to)) throw new PlanTreeError(`The edge ${label} is listed twice.`)
    if (createsCycle(accepted, edge.from, edge.to)) {
      throw new PlanTreeError(`The edge ${label} would create a cycle: "${edge.to}" already depends, directly or not, on "${edge.from}". Remove or reverse one edge.`)
    }
    accepted.push({ from: edge.from, to: edge.to })
  }
  return { nodes: [...nodes], edges: accepted, version: 1 }
}

export interface OverlayAddition {
  id: string
  title: string
  attachesTo: string
  reason: string
}

/**
 * Validate nodes the tutor wants to add to one student's roadmap and return the student's full list of added nodes
 * (the existing ones first, then the new ones stamped with `now`). New ids must be unused, each node hangs under a node
 * that exists by then, and no base node may collect more than `maxPerNode` added nodes, however deep the chain.
 */
export function validateOverlayExtension(
  base: { nodes: ReadonlyArray<PlanNodeLike>; edges: readonly RoadmapEdge[] },
  overlay: Pick<StudentOverlay, 'addedNodes'>,
  additions: readonly OverlayAddition[],
  now: string,
  maxPerNode: number = MAX_OVERLAY_PER_NODE,
): OverlayNode[] {
  if (additions.length === 0) throw new PlanTreeError('`nodes` is empty: list at least one node to add.')

  const baseIds = new Set(base.nodes.map((n) => n.id))
  const parentOf = new Map<string, string>() // added node -> the node it hangs under
  const result: OverlayNode[] = [...overlay.addedNodes]
  for (const added of overlay.addedNodes) parentOf.set(added.id, added.attachesTo)
  const known = () => [...baseIds, ...parentOf.keys()]

  /** The base node an added node ultimately hangs under. */
  const rootOf = (id: string): string => {
    let cursor = id
    while (parentOf.has(cursor)) cursor = parentOf.get(cursor)!
    return cursor
  }
  const load = new Map<string, number>()
  for (const added of overlay.addedNodes) load.set(rootOf(added.id), (load.get(rootOf(added.id)) ?? 0) + 1)

  for (const add of additions) {
    if (!add.id.trim() || !add.title.trim() || !add.reason.trim()) throw new PlanTreeError('Every added node needs a non-empty id, title and reason.')
    if (baseIds.has(add.id) || parentOf.has(add.id)) {
      throw new PlanTreeError(`The id "${add.id}" is already used. Choose a new slug (taken: ${known().join(', ')}).`)
    }
    if (!baseIds.has(add.attachesTo) && !parentOf.has(add.attachesTo)) {
      throw new PlanTreeError(`The node "${add.id}" attaches to unknown node "${add.attachesTo}". Use one of: ${known().join(', ')}.`)
    }
    const root = rootOf(add.attachesTo)
    const count = (load.get(root) ?? 0) + 1
    if (count > maxPerNode) {
      throw new PlanTreeError(`At most ${maxPerNode} added nodes can sit under the base node "${root}", and this student already has ${count - 1}. Teach with what is there instead.`)
    }
    load.set(root, count)
    parentOf.set(add.id, add.attachesTo)
    result.push({ id: add.id, title: add.title, attachesTo: add.attachesTo, reason: add.reason, addedAt: now })
  }
  return result
}
