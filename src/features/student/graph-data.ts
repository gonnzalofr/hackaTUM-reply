import type { EffectiveRoadmap } from '@shared/roadmap'
import type { RoadmapEdge, RoadmapNode } from '../../components/roadmap/RoadmapGraph'

/**
 * The effective roadmap as the graph draws it. A concept the tutor added for this student hangs off its base concept
 * by an edge, carries its reason for the hover mark, and looks like any other concept apart from its glow.
 */
export function toGraph(rm: EffectiveRoadmap): { nodes: RoadmapNode[]; edges: RoadmapEdge[] } {
  const added = new Set(rm.nodes.filter((n) => n.origin === 'student').map((n) => n.id))
  return {
    nodes: rm.nodes.map((n) => ({
      id: n.id,
      title: n.title,
      state: n.state,
      key: n.isKey,
      added: n.origin === 'student',
      reason: n.reason,
    })),
    edges: rm.edges.map((e) => ({ from: e.from, to: e.to, kind: added.has(e.to) ? ('remedial' as const) : undefined })),
  }
}
