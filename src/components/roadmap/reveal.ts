/** Words and sequencing for the roadmap the student sees. Pure: no DOM, no timers. */
export interface WordNode {
  id: string
  title: string
  key?: boolean
  added?: boolean
}
export interface WordEdge {
  from: string
  to: string
}

/** What a concept's state is called to the student; the internal names (introduced, consolidated) never show. */
const WORDS: Record<string, string> = {
  upcoming: 'Not started',
  locked: 'Not started',
  introduced: 'In progress',
  struggling: 'Needs work',
  consolidated: 'Understood',
}
export function stateWord(state: string): string {
  return WORDS[state] ?? 'Not started'
}

/** The small line under a concept's label. Only a teacher's key idea has one: a concept added for the student is marked by its blue glow instead. */
export function captionOf(n: { key?: boolean; added?: boolean }): string | null {
  return n.key && !n.added ? 'Key idea' : null
}

/** Concepts in `next` that `prev` did not have, in `next` order. No previous roadmap (first load) reveals nothing. */
export function newConceptIds(prev: readonly { id: string }[] | null, next: readonly { id: string }[]): string[] {
  if (!prev) return []
  const seen = new Set(prev.map((n) => n.id))
  return next.filter((n) => !seen.has(n.id)).map((n) => n.id)
}

/** The order new concepts are revealed in: one that depends on another new concept comes after it, the rest keep their order. */
export function revealOrder(ids: readonly string[], edges: readonly WordEdge[]): string[] {
  const fresh = new Set(ids)
  const memo = new Map<string, number>()
  const depth = (id: string, trail: Set<string>): number => {
    const known = memo.get(id)
    if (known !== undefined) return known
    if (trail.has(id)) return 0
    trail.add(id)
    let d = 0
    for (const e of edges) if (e.to === id && fresh.has(e.from)) d = Math.max(d, depth(e.from, trail) + 1)
    trail.delete(id)
    memo.set(id, d)
    return d
  }
  return ids
    .map((id, i) => ({ id, i, d: depth(id, new Set()) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((x) => x.id)
}

/** The one line shown when the tutor adds concepts: how many, and the concept they are there to help with when it is one. */
export function noticeText(added: readonly WordNode[], nodes: readonly WordNode[], edges: readonly WordEdge[]): string | null {
  if (added.length === 0) return null
  const fresh = new Set(added.map((n) => n.id))
  const supports = new Set<string>()
  for (const e of edges) if (fresh.has(e.to) && !fresh.has(e.from)) supports.add(e.from)
  const what = `${added.length} simpler ${added.length === 1 ? 'idea' : 'ideas'}`
  const target = supports.size === 1 ? nodes.find((n) => n.id === [...supports][0]) : undefined
  return target ? `Added ${what} to learn first, to help with “${target.title}”` : `Added ${what} to your roadmap`
}
