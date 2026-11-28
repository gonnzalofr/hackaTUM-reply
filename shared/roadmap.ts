/**
 * FROZEN CONTRACT (Step 0). Roadmap = teacher-approved base DAG + a per-student additive overlay.
 * The base is never mutated per student; the overlay only adds nodes (reason shown in the UI).
 */
import { z } from 'zod'
import { NodeIdSchema, NodeStateSchema, type NodeId, type NodeState } from './core'

export const RoadmapNodeSchema = z.object({
  id: NodeIdSchema,
  title: z.string().min(1),
  summary: z.string(),
  /** Teacher-marked key concept: counts toward the readiness overview. */
  isKey: z.boolean(),
  /** Visual scenes for this node: ids from public/visuals/manifest.json. */
  sceneIds: z.array(z.string()).optional(),
})
export type RoadmapNode = z.infer<typeof RoadmapNodeSchema>

/** Prerequisite edge: `from` must be understood before `to`. */
export const RoadmapEdgeSchema = z.object({ from: NodeIdSchema, to: NodeIdSchema })
export type RoadmapEdge = z.infer<typeof RoadmapEdgeSchema>

export const RoadmapStatusSchema = z.enum(['draft', 'published'])
export type RoadmapStatus = z.infer<typeof RoadmapStatusSchema>

export interface Roadmap {
  lectureId: string
  status: RoadmapStatus
  version: number
  nodes: RoadmapNode[]
  edges: RoadmapEdge[]
  updatedAt: string
}

/** A node the agent added for one student (via roadmap_extend), attached under a base node. */
export const OverlayNodeSchema = z.object({
  id: NodeIdSchema,
  title: z.string().min(1),
  attachesTo: NodeIdSchema,
  reason: z.string().min(1),
  addedAt: z.string(),
})
export type OverlayNode = z.infer<typeof OverlayNodeSchema>

export interface StudentOverlay {
  addedNodes: OverlayNode[]
  /** Cached at turn end; recomputed purely from session_messages + answers. */
  nodeStates: Record<NodeId, NodeState>
}

export const StudentOverlaySchema = z.object({
  addedNodes: z.array(OverlayNodeSchema),
  nodeStates: z.record(NodeIdSchema, NodeStateSchema),
})

/** Max overlay nodes the agent may attach to one base node. */
export const MAX_OVERLAY_PER_NODE = 2

export interface EffectiveNode {
  id: NodeId
  title: string
  summary: string
  isKey: boolean
  sceneIds: string[]
  origin: 'base' | 'student'
  /** Set on student-origin nodes. */
  reason?: string
  state: NodeState
}

export const EffectiveNodeSchema = z.object({
  id: NodeIdSchema,
  title: z.string(),
  summary: z.string(),
  isKey: z.boolean(),
  sceneIds: z.array(z.string()),
  origin: z.enum(['base', 'student']),
  reason: z.string().optional(),
  state: NodeStateSchema,
})

/** Runtime schema for `EffectiveRoadmap` (the `roadmap_updated` SSE payload). */
export const EffectiveRoadmapSchema = z.object({
  lectureId: z.string(),
  version: z.number().int(),
  nodes: z.array(EffectiveNodeSchema),
  edges: z.array(RoadmapEdgeSchema),
  currentNodeId: NodeIdSchema.nullable(),
})

export interface EffectiveRoadmap {
  lectureId: string
  version: number
  nodes: EffectiveNode[]
  edges: RoadmapEdge[]
  currentNodeId: NodeId | null
}

/** Base + overlay + states. Overlay nodes become children of `attachesTo` (edge attachesTo -> id). */
export function buildEffectiveRoadmap(
  base: Pick<Roadmap, 'lectureId' | 'version' | 'nodes' | 'edges'>,
  overlay: StudentOverlay | null,
  currentNodeId: NodeId | null,
): EffectiveRoadmap {
  const states = overlay?.nodeStates ?? {}
  const nodes: EffectiveNode[] = base.nodes.map((n) => ({
    id: n.id,
    title: n.title,
    summary: n.summary,
    isKey: n.isKey,
    sceneIds: n.sceneIds ?? [],
    origin: 'base',
    state: states[n.id] ?? 'upcoming',
  }))
  const edges = [...base.edges]
  for (const a of overlay?.addedNodes ?? []) {
    nodes.push({
      id: a.id,
      title: a.title,
      summary: '',
      isKey: false,
      sceneIds: [],
      origin: 'student',
      reason: a.reason,
      state: states[a.id] ?? 'upcoming',
    })
    edges.push({ from: a.attachesTo, to: a.id })
  }
  return { lectureId: base.lectureId, version: base.version, nodes, edges, currentNodeId }
}
