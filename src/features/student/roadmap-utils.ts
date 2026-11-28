import type { EffectiveNode, EffectiveRoadmap } from '@shared/roadmap'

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

export function readyCount(rm: EffectiveRoadmap | null): { done: number; total: number } {
  const base = rm?.nodes.filter((n) => n.origin === 'base') ?? []
  return { done: base.filter((n) => n.state === 'consolidated').length, total: base.length }
}

/** The goal in one line, from the concepts the teacher marked as key (or all of them). */
export function goalOf(roadmap: EffectiveRoadmap | null): string | null {
  if (!roadmap) return null
  const base = roadmap.nodes.filter((n) => n.origin === 'base')
  const key = base.filter((n) => n.isKey)
  const titles = (key.length > 0 ? key : base).map((n) => n.title.toLowerCase())
  if (titles.length === 0) return null
  const list = titles.length === 1 ? titles[0]! : `${titles.slice(0, -1).join(', ')} and ${titles[titles.length - 1]}`
  return `Arrive at the lecture understanding ${list}.`
}
