import type { NodeState } from '@shared/core'
import type { EffectiveNode, EffectiveRoadmap } from '@shared/roadmap'

export const STATE_STYLE: Record<NodeState, { label: string; cls: string }> = {
  upcoming: { label: 'Upcoming', cls: 'bg-slate-100 text-slate-600' },
  introduced: { label: 'Introduced', cls: 'bg-sky-100 text-sky-800' },
  struggling: { label: 'Struggling', cls: 'bg-amber-100 text-amber-900' },
  consolidated: { label: 'Consolidated', cls: 'bg-emerald-100 text-emerald-800' },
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
