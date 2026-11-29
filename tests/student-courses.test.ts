import { describe, expect, it } from 'vitest'
import type { EffectiveNode, EffectiveRoadmap } from '@shared/roadmap'
import type { ApiCourse, ApiLecture } from '../src/lib/api'
import { isFoldOpen, parseFolds } from '../src/features/student/folds'
import {
  courseProgress,
  deriveTodos,
  heldLabel,
  homeSummary,
  inLabel,
  nextLecture,
  nextLectureOf,
  segmentsFilled,
  shortCourseName,
  shortTime,
  splitCourses,
} from '../src/features/student/courses'

// Calendar words ("tomorrow") depend on the viewer's zone; the test pins one.
process.env.TZ = 'UTC'
const NOW = Date.parse('2026-11-29T12:00:00Z')
const H = 3_600_000
const D = 24 * H
const at = (ms: number | null): string | null => (ms === null ? null : new Date(NOW + ms).toISOString())

let n = 0
const lec = (courseId: string, offset: number | null, orderIndex = 1): ApiLecture => ({
  id: `l${++n}`,
  courseId,
  title: `Lecture title ${n}`,
  scheduledAt: at(offset),
  orderIndex,
})
const course = (id: string, title: string, lectures: ApiLecture[]): ApiCourse => ({ id, title, lectures })

describe('splitCourses', () => {
  it('keeps courses with an upcoming lecture or one held in the last 28 days, the rest are earlier', () => {
    const pre = course('pre', 'Pre-Calculus: Preparing for Calculus', [lec('pre', 24 * H), lec('pre', 8 * D, 2)])
    const la = course('la', 'Linear Algebra I', [lec('la', -4 * D), lec('la', 3 * D, 2)])
    const justHeld = course('jh', 'Just held', [lec('jh', -27 * D)])
    const mm = course('mm', 'Mathematical Methods', [lec('mm', -84 * D), lec('mm', -56 * D, 3)])
    const empty = course('e', 'No lectures', [])
    const { active, earlier } = splitCourses([pre, mm, la, justHeld, empty], NOW)
    expect(active.map((c) => c.id)).toEqual(['pre', 'la', 'jh'])
    expect(earlier.map((c) => c.id)).toEqual(['mm', 'e'])
  })

  it('counts an undated lecture as upcoming and a lecture 29 days back as too old', () => {
    expect(splitCourses([course('u', 'Undated', [lec('u', null)])], NOW).active).toHaveLength(1)
    expect(splitCourses([course('o', 'Old', [lec('o', -29 * D)])], NOW).earlier).toHaveLength(1)
  })
})

describe('next lecture', () => {
  const pre = course('pre', 'Pre', [lec('pre', 24 * H), lec('pre', 8 * D, 2)])
  const ph = course('ph', 'Physics', [lec('ph', 5 * D)])
  const mm = course('mm', 'Methods', [lec('mm', -56 * D)])
  it('is the soonest upcoming lecture across courses, never a held one', () => {
    const next = nextLecture([ph, mm, pre], NOW)
    expect(next?.course.id).toBe('pre')
    expect(next?.lecture.scheduledAt).toBe(at(24 * H))
  })
  it('is null when everything is held, and per course skips held lectures', () => {
    expect(nextLecture([mm], NOW)).toBeNull()
    const la = course('la', 'LA', [lec('la', -4 * D), lec('la', 3 * D, 2), lec('la', 10 * D, 3)])
    expect(nextLectureOf(la, NOW)?.orderIndex).toBe(2)
  })
})

describe('time labels', () => {
  const t = (ms: number) => at(ms)
  it('short time reads "in" hours below two days, "in" days after, and "ago" once held', () => {
    expect(shortTime(t(24 * H), NOW)).toBe('in 24 h')
    expect(shortTime(t(3 * D - 1000), NOW)).toBe('in 3 d')
    expect(shortTime(t(5 * D), NOW)).toBe('in 5 d')
    expect(shortTime(t(-4 * D - H), NOW)).toBe('4 d ago')
    expect(shortTime(t(-56 * D), NOW)).toBe('56 d ago')
    expect(shortTime(t(-3 * H), NOW)).toBe('3 h ago')
    expect(shortTime(null, NOW)).toBeNull()
  })
  it('In-labels and held labels keep the wording the home page already used', () => {
    expect(inLabel(t(24 * H), NOW)).toBe('In 24 h')
    expect(inLabel(t(3 * D), NOW)).toBe('In 3 days')
    expect(heldLabel(t(-2 * H), NOW)).toBe('Held today')
    expect(heldLabel(t(-1 * D - H), NOW)).toBe('Held 1 day ago')
    expect(heldLabel(t(-4 * D - H), NOW)).toBe('Held 4 days ago')
  })
  it('names a course by what comes before the colon', () => {
    expect(shortCourseName('Pre-Calculus: Preparing for Calculus')).toBe('Pre-Calculus')
    expect(shortCourseName('Physics I: Mechanics')).toBe('Physics I')
    expect(shortCourseName('Linear Algebra I')).toBe('Linear Algebra I')
  })
})

describe('deriveTodos', () => {
  const node = (id: string, state: EffectiveNode['state'], title = id): EffectiveNode => ({
    id,
    title,
    summary: '',
    isKey: false,
    sceneIds: [],
    origin: 'base',
    state,
  })
  const rm = (...nodes: EffectiveNode[]): EffectiveRoadmap => ({ nodes, edges: [] }) as unknown as EffectiveRoadmap
  const pre = course('pre', 'Pre-Calculus: Preparing for Calculus', [lec('pre', 24 * H), lec('pre', 8 * D, 2)])
  const la = course('la', 'Linear Algebra I', [lec('la', 3 * D)])

  it('lists, per upcoming lecture by date, what is left to prepare and any struggling concept', () => {
    const [p1, p2] = pre.lectures!
    const [l1] = la.lectures!
    const todos = deriveTodos(
      [
        { course: la, lecture: l1!, roadmap: rm(node('a', 'consolidated'), node('b', 'upcoming')) },
        { course: pre, lecture: p2!, roadmap: rm(node('c', 'upcoming'), node('d', 'upcoming')) },
        { course: pre, lecture: p1!, roadmap: rm(node('e', 'consolidated'), node('f', 'introduced'), node('g', 'struggling', 'Limits'), node('h', 'upcoming')) },
      ],
      NOW,
    )
    expect(todos.map((x) => [x.kind, x.title, x.detail, x.state])).toEqual([
      ['prepare', 'Prepare Lecture 1', 'Pre-Calculus · 3 concepts left · in 24 h', 'introduced'],
      ['revisit', 'Revisit “Limits”', 'Pre-Calculus · You are struggling here', 'struggling'],
      ['prepare', 'Prepare Lecture 1', 'Linear Algebra I · 1 concept left · in 3 days', 'introduced'],
      ['prepare', 'Prepare Lecture 2', 'Pre-Calculus · Not started · in 8 days', 'upcoming'],
    ])
  })

  it('invents nothing: no roadmap, a fully consolidated lecture or a held lecture gives no item', () => {
    const [p1] = pre.lectures!
    const held = course('mm', 'Methods', [lec('mm', -2 * D)])
    expect(
      deriveTodos(
        [
          { course: pre, lecture: p1!, roadmap: undefined },
          { course: pre, lecture: p1!, roadmap: rm(node('a', 'consolidated')) },
          { course: held, lecture: held.lectures![0]!, roadmap: rm(node('b', 'upcoming')) },
        ],
        NOW,
      ),
    ).toEqual([])
  })
})

describe('segmentsFilled', () => {
  it('fills four segments in proportion, at least one once something is ready', () => {
    expect(segmentsFilled(0, 4)).toBe(0)
    expect(segmentsFilled(1, 4)).toBe(1)
    expect(segmentsFilled(4, 4)).toBe(4)
    expect(segmentsFilled(1, 12)).toBe(1)
    expect(segmentsFilled(6, 12)).toBe(2)
    expect(segmentsFilled(0, 0)).toBe(0)
  })
})

describe('sidebar folds', () => {
  it('reads stored choices and ignores junk', () => {
    expect(parseFolds('{"pre":true,"la":false}')).toEqual({ pre: true, la: false })
    expect(parseFolds('{"pre":"yes","la":false}')).toEqual({ la: false })
    expect(parseFolds('nope')).toEqual({})
    expect(parseFolds(null)).toEqual({})
    expect(parseFolds('[1,2]')).toEqual({})
  })
  it('a stored choice beats the default (open only for the course of the open lecture)', () => {
    expect(isFoldOpen({}, 'pre', true)).toBe(true)
    expect(isFoldOpen({}, 'la', false)).toBe(false)
    expect(isFoldOpen({ pre: false }, 'pre', true)).toBe(false)
    expect(isFoldOpen({ la: true }, 'la', false)).toBe(true)
  })
})

describe('courseProgress', () => {
  const node = (state: EffectiveNode['state'], origin: 'base' | 'student' = 'base') =>
    ({ id: Math.random().toString(), title: 't', summary: '', isKey: false, sceneIds: [], origin, state }) as EffectiveNode
  const rm = (...nodes: EffectiveNode[]) => ({ nodes, edges: [] }) as unknown as EffectiveRoadmap
  it('adds up the base concepts of the lectures whose roadmap is loaded, by state', () => {
    const c = course('c', 'C', [lec('c', D), lec('c', 2 * D, 2), lec('c', 3 * D, 3)])
    const [a, b] = c.lectures!
    const p = courseProgress(c, {
      [a!.id]: rm(node('consolidated'), node('struggling'), node('upcoming', 'student')),
      [b!.id]: rm(node('consolidated'), node('introduced')),
    })
    expect(p).toEqual({ counts: { consolidated: 2, introduced: 1, struggling: 1, upcoming: 0 }, done: 2, total: 4 })
  })
  it('is null when no roadmap of the course is loaded', () => {
    expect(courseProgress(course('c', 'C', [lec('c', D)]), {})).toBeNull()
  })
})

describe('homeSummary', () => {
  const l = (offset: number, i: number) => lec('x', offset, i)
  it('names the next lecture and counts the others within a week', () => {
    const pre = course('pre', 'Pre-Calculus: Preparing for Calculus', [l(20 * H, 1), l(8 * D, 2)])
    const la = course('la', 'Linear Algebra I', [l(3 * D, 2), l(10 * D, 3)])
    const ph = course('ph', 'Physics I', [l(5 * D, 1)])
    expect(homeSummary([pre, la, ph], NOW)).toBe('Lecture 1 of Pre-Calculus is tomorrow. 2 more lectures follow within 7 days.')
  })
  it('says so when nothing is coming up', () => {
    expect(homeSummary([course('m', 'M', [l(-5 * D, 1)])], NOW)).toBe('No lecture is coming up.')
  })
  it('singular, and "in N days" beyond tomorrow', () => {
    const c = course('c', 'Calculus', [l(3 * D, 2), l(5 * D, 3)])
    expect(homeSummary([c], NOW)).toBe('Lecture 2 of Calculus is in 3 days. 1 more lecture follows within 7 days.')
  })
})
