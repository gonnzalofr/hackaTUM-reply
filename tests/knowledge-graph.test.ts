import { describe, expect, it } from 'vitest'
import type { EffectiveRoadmap } from '@shared/roadmap'
import type { ApiConceptNote, ApiCourse } from '@/lib/api'
import { buildGraph, courseShortName, nextLectureIds, splitSlip } from '@/features/knowledge/graph'

const note = (slug: string, courseId: string, over: Partial<ApiConceptNote> = {}): ApiConceptNote => ({
  id: `id-${slug}`,
  courseId,
  slug,
  title: `Title ${slug}`,
  aliases: [],
  parentSlug: null,
  requires: [],
  markdown: `About ${slug}.`,
  status: 'active',
  meta: { state: 'introduced', sourceLectureId: `${courseId}-l1` },
  updatedAt: '2026-11-29T10:00:00.000Z',
  ...over,
})

const courses: ApiCourse[] = [
  { id: 'pre', title: 'Pre-Calculus: Preparing for Calculus', lectures: [{ id: 'pre-l1', courseId: 'pre', title: 'L1', scheduledAt: '2026-11-30T09:00:00.000Z', orderIndex: 1 }, { id: 'pre-l2', courseId: 'pre', title: 'L2', scheduledAt: '2026-12-07T09:00:00.000Z', orderIndex: 2 }] },
  { id: 'phy', title: 'Physics I: Mechanics', lectures: [{ id: 'phy-l1', courseId: 'phy', title: 'P1', scheduledAt: '2026-11-20T09:00:00.000Z', orderIndex: 1 }] },
]

describe('splitSlip', () => {
  it('splits the seeded "Known slip:" line out of the note body', () => {
    const r = splitSlip('A limit is a value.\n\nKnown slip: Plugs in x = c and gets stuck.')
    expect(r).toEqual({ body: 'A limit is a value.', slip: 'Plugs in x = c and gets stuck.' })
  })
  it('returns no slip when the note has none', () => {
    expect(splitSlip('Just a body.')).toEqual({ body: 'Just a body.', slip: null })
  })
})

describe('courseShortName', () => {
  it('keeps what comes before the colon', () => {
    expect(courseShortName('Physics I: Mechanics')).toBe('Physics I')
    expect(courseShortName('Mathematical Methods')).toBe('Mathematical Methods')
  })
})

describe('buildGraph', () => {
  it('resolves requires across courses by slug, skips unresolved ones and derives the inverse', () => {
    const g = buildGraph({
      courses,
      notes: [
        note('limits', 'pre', { meta: { state: 'consolidated', sourceLectureId: 'pre-l1' } }),
        note('velocity', 'phy', { requires: ['limits', 'ghost'], meta: { state: 'struggling', sourceLectureId: 'phy-l1' } }),
      ],
      roadmaps: [],
    })
    const v = g.nodes.find((n) => n.id === 'velocity')!
    const l = g.nodes.find((n) => n.id === 'limits')!
    expect(v.requires).toEqual(['limits'])
    expect(l.leadsTo).toEqual(['velocity'])
    expect(g.links).toEqual([{ a: 'limits', b: 'velocity' }])
    expect(v.state).toBe('struggling')
    expect(v.lectureNumber).toBe(1)
    expect(v.lectureId).toBe('phy-l1')
    expect(v.lectureDate).toBe('2026-11-20T09:00:00.000Z')
  })

  it('treats an unknown or missing state as introduced and a note without a lecture as lecture-less', () => {
    const g = buildGraph({ courses, notes: [note('a', 'pre', { meta: { state: 'bogus' } })], roadmaps: [] })
    expect(g.nodes[0]!.state).toBe('introduced')
    expect(g.nodes[0]!.lectureId).toBeNull()
  })

  it('adds roadmap concepts without a note as upcoming nodes, linked by roadmap edges that touch them', () => {
    const rm: EffectiveRoadmap = {
      lectureId: 'pre-l1',
      version: 1,
      currentNodeId: null,
      nodes: [
        { id: 'limits', title: 'Limits', summary: '', isKey: true, sceneIds: [], origin: 'base', state: 'consolidated' },
        { id: 'squeeze', title: 'Squeeze theorem', summary: '', isKey: false, sceneIds: [], origin: 'base', state: 'upcoming' },
      ],
      edges: [{ from: 'limits', to: 'squeeze' }],
    }
    const g = buildGraph({ courses, notes: [note('limits', 'pre')], roadmaps: [{ courseId: 'pre', roadmap: rm }] })
    const up = g.nodes.find((n) => n.id === 'squeeze')!
    expect(g.nodes).toHaveLength(2)
    expect(up).toMatchObject({ state: 'upcoming', markdown: null, courseId: 'pre', lectureId: 'pre-l1', title: 'Squeeze theorem' })
    expect(up.requires).toEqual(['limits'])
    expect(g.links).toEqual([{ a: 'limits', b: 'squeeze' }])
  })

  it('numbers courses 1 to 5 for the chart colours in the order given and caps at 5', () => {
    const many = Array.from({ length: 7 }, (_, i): ApiCourse => ({ id: `c${i}`, title: `Course ${i}`, lectures: [] }))
    const g = buildGraph({ courses: many, notes: [], roadmaps: [] })
    expect(g.courses.map((c) => c.chart)).toEqual([1, 2, 3, 4, 5, 5, 5])
  })
})

describe('nextLectureIds', () => {
  it('picks the first lecture not held yet per course', () => {
    const now = Date.parse('2026-11-29T12:00:00.000Z')
    expect(nextLectureIds(courses, now)).toEqual([{ courseId: 'pre', lectureId: 'pre-l1' }])
  })
})
