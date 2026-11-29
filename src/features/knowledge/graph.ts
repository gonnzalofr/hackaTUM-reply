/**
 * The knowledge graph as data: one node per concept (the student's notes plus the concepts of the next lectures that
 * have no note yet), one link per "builds on" relation. Pure, so the page and the tests share it.
 */
import type { EffectiveRoadmap } from '@shared/roadmap'
import type { ApiConceptNote, ApiCourse } from '../../lib/api'

export type ConceptState = 'consolidated' | 'introduced' | 'struggling' | 'upcoming'
const STATES: ConceptState[] = ['consolidated', 'introduced', 'struggling', 'upcoming']

export interface GraphCourse {
  id: string
  title: string
  short: string
  /** Which of `--chart-1` to `--chart-5` colours this course (1 to 5; later courses reuse 5). */
  chart: number
}

export interface GraphNode {
  /** The note's slug, or the roadmap node id (they are the same id in the seed). */
  id: string
  title: string
  courseId: string
  lectureId: string | null
  lectureNumber: number | null
  lectureDate: string | null
  state: ConceptState
  /** The note's markdown, or null for a concept with no note yet. */
  markdown: string | null
  aliases: string[]
  /** Ids of the concepts this one builds on / that build on it. */
  requires: string[]
  leadsTo: string[]
}

/** `a` is a prerequisite of `b`. */
export interface GraphLink {
  a: string
  b: string
}

export interface KnowledgeGraph {
  courses: GraphCourse[]
  nodes: GraphNode[]
  links: GraphLink[]
}

// Static class names so Tailwind sees them.
export const CHART_DOT = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5'] as const

/** "Mon 30 Nov" */
export const lectureDate = (iso: string | null): string | null =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : null

/** "Physics I: Mechanics" becomes "Physics I". */
export const courseShortName = (title: string): string => title.split(':')[0]!.trim()

/** The seeded notes end with a "Known slip: ..." line; the pane shows it as a quiet callout of its own. */
export function splitSlip(markdown: string): { body: string; slip: string | null } {
  const m = /(?:^|\n)\s*Known slip:\s*([\s\S]*)$/.exec(markdown)
  if (!m || m.index === undefined) return { body: markdown.trim(), slip: null }
  return { body: markdown.slice(0, m.index).trim(), slip: m[1]!.trim() || null }
}

/** The first lecture of each course that is not held yet (no date counts as not held). */
export function nextLectureIds(courses: ApiCourse[], now: number): { courseId: string; lectureId: string }[] {
  const out: { courseId: string; lectureId: string }[] = []
  for (const c of courses) {
    const next = [...(c.lectures ?? [])]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .find((l) => l.scheduledAt === null || Date.parse(l.scheduledAt) >= now)
    if (next) out.push({ courseId: c.id, lectureId: next.id })
  }
  return out
}

const asState = (v: unknown): ConceptState => (STATES.includes(v as ConceptState) ? (v as ConceptState) : 'introduced')

export function buildGraph(input: {
  courses: ApiCourse[]
  notes: ApiConceptNote[]
  roadmaps: { courseId: string; roadmap: EffectiveRoadmap }[]
}): KnowledgeGraph {
  const courses: GraphCourse[] = input.courses.map((c, i) => ({ id: c.id, title: c.title, short: courseShortName(c.title), chart: Math.min(i + 1, 5) }))
  const lectures = new Map(input.courses.flatMap((c) => c.lectures ?? []).map((l) => [l.id, l]))
  const nodes = new Map<string, GraphNode>()
  const pairs: GraphLink[] = []

  const lectureInfo = (id: string | null) => {
    const l = id ? lectures.get(id) : undefined
    return { lectureId: l?.id ?? null, lectureNumber: l?.orderIndex ?? null, lectureDate: l?.scheduledAt ?? null }
  }

  for (const n of input.notes) {
    if (nodes.has(n.slug)) continue
    const src = typeof n.meta.sourceLectureId === 'string' ? n.meta.sourceLectureId : null
    nodes.set(n.slug, {
      id: n.slug,
      title: n.title,
      courseId: n.courseId,
      ...lectureInfo(src),
      state: asState(n.meta.state),
      markdown: n.markdown,
      aliases: n.aliases,
      requires: [],
      leadsTo: [],
    })
  }
  // A requires slug may point into another course: resolve across every fetched note, skip what is not there.
  for (const n of input.notes) for (const r of n.requires) if (nodes.has(r) && r !== n.slug) pairs.push({ a: r, b: n.slug })

  for (const { courseId, roadmap } of input.roadmaps) {
    const added = new Set<string>()
    for (const rn of roadmap.nodes) {
      if (nodes.has(rn.id)) continue
      added.add(rn.id)
      nodes.set(rn.id, {
        id: rn.id,
        title: rn.title,
        courseId,
        ...lectureInfo(roadmap.lectureId),
        state: rn.state,
        markdown: null,
        aliases: [],
        requires: [],
        leadsTo: [],
      })
    }
    // Only the roadmap edges that touch a concept added from the roadmap: the notes already say how theirs link.
    for (const e of roadmap.edges) if ((added.has(e.from) || added.has(e.to)) && nodes.has(e.from) && nodes.has(e.to)) pairs.push({ a: e.from, b: e.to })
  }

  const seen = new Set<string>()
  const links = pairs.filter((l) => {
    const k = `${l.a}\u0000${l.b}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  for (const l of links) {
    nodes.get(l.b)!.requires.push(l.a)
    nodes.get(l.a)!.leadsTo.push(l.b)
  }
  return { courses, nodes: [...nodes.values()], links }
}
