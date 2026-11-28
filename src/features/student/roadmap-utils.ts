import type { NodeState } from '@shared/core'
import type { EffectiveNode, EffectiveRoadmap } from '@shared/roadmap'

export const STATE_STYLE: Record<NodeState, { label: string; cls: string }> = {
  upcoming: { label: 'Upcoming', cls: 'bg-muted text-muted-foreground' },
  introduced: { label: 'Introduced', cls: 'bg-warning/10 text-warning-foreground' },
  struggling: { label: 'Struggling', cls: 'bg-destructive/10 text-destructive-foreground' },
  consolidated: { label: 'Consolidated', cls: 'bg-success/10 text-success-foreground' },
}

/** Base nodes in given order; student-added nodes follow the base node they attach to; strays go last. */
export function orderNodes(roadmap: EffectiveRoadmap): EffectiveNode[] {
  const base = roadmap.nodes.filter((n) => n.origin === 'base')
  const added = roadmap.nodes.filter((n) => n.origin === 'student')
  const used = new Set<string>()
  const out: EffectiveNode[] = []
  for (const b of base) {
    out.push(b)
    for (const a of added) {
      if (roadmap.edges.some((e) => e.from === b.id && e.to === a.id) && !used.has(a.id)) {
        used.add(a.id)
        out.push(a)
      }
    }
  }
  return [...out, ...added.filter((a) => !used.has(a.id))]
}
