/** Pure helpers of the student's sidebar and dashboard: which courses are current, the next lecture, time labels, to-dos. */
import type { EffectiveRoadmap } from '@shared/roadmap'
import type { ApiCourse, ApiLecture } from '../../lib/api'

export const lectureHref = (id: string): string => `/student/lecture/${encodeURIComponent(id)}`
export const courseHref = (id: string): string => `/student/course/${encodeURIComponent(id)}`

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** A course is current while a lecture is ahead or was held within this many days. */
export const ACTIVE_WINDOW_DAYS = 28

const timeOf = (iso: string | null): number | null => {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : t
}

/** Undated lectures count as upcoming: they are not held. */
const isUpcoming = (l: ApiLecture, now: number): boolean => {
  const t = timeOf(l.scheduledAt)
  return t === null || t >= now
}

export function splitCourses(courses: ApiCourse[], now: number): { active: ApiCourse[]; earlier: ApiCourse[] } {
  const active: ApiCourse[] = []
  const earlier: ApiCourse[] = []
  for (const c of courses) {
    const current = (c.lectures ?? []).some((l) => {
      const t = timeOf(l.scheduledAt)
      return t === null || t >= now - ACTIVE_WINDOW_DAYS * DAY
    })
    ;(current ? active : earlier).push(c)
  }
  return { active, earlier }
}

/** The earliest dated lecture still ahead; undated ones only when nothing is dated. */
export function nextLectureOf(course: ApiCourse, now: number): ApiLecture | null {
  const ahead = (course.lectures ?? []).filter((l) => isUpcoming(l, now))
  const key = (l: ApiLecture) => timeOf(l.scheduledAt) ?? Number.POSITIVE_INFINITY
  return ahead.sort((a, b) => key(a) - key(b) || a.orderIndex - b.orderIndex)[0] ?? null
}

export function nextLecture(courses: ApiCourse[], now: number): { course: ApiCourse; lecture: ApiLecture } | null {
  let best: { course: ApiCourse; lecture: ApiLecture; at: number } | null = null
  for (const course of courses) {
    const lecture = nextLectureOf(course, now)
    const at = lecture ? timeOf(lecture.scheduledAt) : null
    if (lecture && at !== null && (!best || at < best.at)) best = { course, lecture, at }
  }
  return best && { course: best.course, lecture: best.lecture }
}

/** "Pre-Calculus: Preparing for Calculus" reads "Pre-Calculus" in the narrow sidebar. */
export const shortCourseName = (title: string): string => title.split(':')[0]!.trim() || title

const hoursBetween = (iso: string, now: number): number | null => {
  const t = timeOf(iso)
  return t === null ? null : Math.ceil((t - now) / HOUR)
}

/** "in 24 h" and "in 3 d" before the lecture, "4 d ago" and "3 h ago" after it. */
export function shortTime(iso: string | null, now: number): string | null {
  const h = iso ? hoursBetween(iso, now) : null
  if (h === null) return null
  if (h >= 0) return h < 48 ? `in ${h} h` : `in ${Math.ceil(h / 24)} d`
  const ago = -h
  return ago < 24 ? `${ago} h ago` : `${Math.floor(ago / 24)} d ago`
}

/** "In 24 h" before the lecture, "In 3 days" from two days out. */
export function inLabel(iso: string | null, now: number): string | null {
  const h = iso ? hoursBetween(iso, now) : null
  if (h === null || h < 0) return null
  return h < 48 ? `In ${h} h` : `In ${Math.ceil(h / 24)} days`
}

/** "Held today" / "Held N days ago". */
export function heldLabel(iso: string | null, now: number): string | null {
  const h = iso ? hoursBetween(iso, now) : null
  if (h === null || h >= 0) return null
  const days = Math.floor(-h / 24)
  return days === 0 ? 'Held today' : `Held ${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** "Mon 30 Nov" in the viewer's time zone. */
export function formatDay(iso: string | null): string | null {
  const t = timeOf(iso)
  if (t === null) return null
  const d = new Date(t)
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', o)
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })}`
}

export interface TodoSource {
  course: ApiCourse
  lecture: ApiLecture
  roadmap: EffectiveRoadmap | undefined
}

export interface Todo {
  id: string
  kind: 'prepare' | 'revisit'
  lectureId: string
  title: string
  detail: string
  state: 'upcoming' | 'introduced' | 'struggling'
}

/**
 * What is left before the next lectures, from roadmaps already loaded: concepts left to prepare for each upcoming
 * lecture, and any concept the tutor saw the student struggle with. No roadmap, nothing left, held lecture: no item.
 */
export function deriveTodos(sources: TodoSource[], now: number): Todo[] {
  const dated = sources.filter((s) => s.roadmap && isUpcoming(s.lecture, now))
  const key = (s: TodoSource) => timeOf(s.lecture.scheduledAt) ?? Number.POSITIVE_INFINITY
  dated.sort((a, b) => key(a) - key(b) || a.lecture.orderIndex - b.lecture.orderIndex)
  const out: Todo[] = []
  for (const { course, lecture, roadmap } of dated) {
    const base = roadmap!.nodes.filter((n) => n.origin === 'base')
    const left = base.filter((n) => n.state !== 'consolidated').length
    const name = shortCourseName(course.title)
    const when = inLabel(lecture.scheduledAt, now)?.replace(/^In/, 'in')
    const started = base.some((n) => n.state !== 'upcoming')
    if (left > 0) {
      const progress = started ? `${left} ${left === 1 ? 'concept' : 'concepts'} left` : 'Not started'
      out.push({
        id: `prepare:${lecture.id}`,
        kind: 'prepare',
        lectureId: lecture.id,
        title: `Prepare Lecture ${lecture.orderIndex}`,
        detail: [name, progress, when].filter(Boolean).join(' · '),
        state: started ? 'introduced' : 'upcoming',
      })
    }
    for (const node of base.filter((n) => n.state === 'struggling')) {
      out.push({
        id: `revisit:${lecture.id}:${node.id}`,
        kind: 'revisit',
        lectureId: lecture.id,
        title: `Revisit “${node.title}”`,
        detail: `${name} · You are struggling here`,
        state: 'struggling',
      })
    }
  }
  return out
}

/** Segments lit in the four-segment readiness bar: proportional, at least one as soon as a concept is consolidated. */
export function segmentsFilled(done: number, total: number): number {
  if (total <= 0 || done <= 0) return 0
  return Math.min(4, Math.max(1, Math.round((done / total) * 4)))
}

export interface CourseProgress {
  counts: { consolidated: number; introduced: number; struggling: number; upcoming: number }
  done: number
  total: number
}

/** The base concepts of a course by state, over the lectures whose roadmap is loaded; null when none is. */
export function courseProgress(course: ApiCourse, roadmaps: Record<string, EffectiveRoadmap>): CourseProgress | null {
  const counts = { consolidated: 0, introduced: 0, struggling: 0, upcoming: 0 }
  let loaded = 0
  for (const l of course.lectures ?? []) {
    const rm = roadmaps[l.id]
    if (!rm) continue
    loaded++
    for (const n of rm.nodes) if (n.origin === 'base') counts[n.state]++
  }
  if (loaded === 0) return null
  return { counts, done: counts.consolidated, total: counts.consolidated + counts.introduced + counts.struggling + counts.upcoming }
}

const startOfDay = (t: number): number => new Date(t).setHours(0, 0, 0, 0)

/** The home page's one line: when the next lecture is and how many more follow within a week. */
export function homeSummary(courses: ApiCourse[], now: number): string {
  const next = nextLecture(courses, now)
  if (!next) return 'No lecture is coming up.'
  const at = timeOf(next.lecture.scheduledAt)!
  const days = Math.round((startOfDay(at) - startOfDay(now)) / DAY)
  const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
  const more = courses
    .flatMap((c) => c.lectures ?? [])
    .filter((l) => {
      const t = timeOf(l.scheduledAt)
      return l.id !== next.lecture.id && t !== null && t >= now && t - now <= 7 * DAY
    }).length
  const first = `Lecture ${next.lecture.orderIndex} of ${shortCourseName(next.course.title)} is ${when}.`
  return more > 0 ? `${first} ${more} more ${more === 1 ? 'lecture follows' : 'lectures follow'} within 7 days.` : first
}
