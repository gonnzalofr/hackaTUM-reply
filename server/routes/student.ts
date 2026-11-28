import { Hono } from 'hono'
import type { LectureId, NodeId, User } from '../../shared/core'
import { buildEffectiveRoadmap, type EffectiveRoadmap } from '../../shared/roadmap'
import { lectureAccess } from '../auth'
import type { DataStore } from '../db/ports'
import type { AppEnv, RouteFactory } from './index'

/**
 * The roadmap this user sees for a lecture, or null when there is none to show.
 * Students: the published base plus their own overlay and cached node states.
 * Teachers: the draft (they edit it) or, without a draft, the published one; no overlay.
 */
export async function loadEffectiveRoadmap(
  store: DataStore,
  user: User,
  lectureId: LectureId,
  currentNodeId: NodeId | null,
): Promise<{ status: 'draft' | 'published'; roadmap: EffectiveRoadmap } | null> {
  if (user.role === 'teacher') {
    const base = (await store.getRoadmap(lectureId, 'draft')) ?? (await store.getRoadmap(lectureId, 'published'))
    return base ? { status: base.status, roadmap: buildEffectiveRoadmap(base, null, currentNodeId) } : null
  }
  const base = await store.getRoadmap(lectureId, 'published')
  if (!base) return null
  const overlay = await store.getStudentOverlay(user.id, lectureId)
  return { status: 'published', roadmap: buildEffectiveRoadmap(base, overlay, currentNodeId) }
}

export const studentRoutes: RouteFactory = ({ store }) => {
  const app = new Hono<AppEnv>()

  app.get('/courses', async (c) => {
    const courses = await store.listCourses(c.get('user').id)
    const out = await Promise.all(courses.map(async (course) => ({ ...course, lectures: await store.listLectures(course.id) })))
    return c.json({ courses: out })
  })

  app.get('/lectures/:id', async (c) => {
    const access = await lectureAccess(store, c.get('user'), c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    return c.json({ lecture: access.lecture, course: access.course })
  })

  // Base + the student's overlay + derived 4-state node statuses. `currentNodeId` lives on the session
  // (GET /api/sessions/:id); this route has no session to read it from and returns null.
  app.get('/lectures/:id/roadmap', async (c) => {
    const user = c.get('user')
    const access = await lectureAccess(store, user, c.req.param('id'))
    if (!access.ok) return c.json({ error: access.error }, access.status)
    const found = await loadEffectiveRoadmap(store, user, access.lecture.id, null)
    if (!found) return c.json({ error: 'not_found', message: 'no roadmap for this lecture yet' }, 404)
    return c.json(found)
  })

  app.get('/courses/:id/notes', async (c) => {
    const course = await store.getCourse(c.req.param('id'))
    if (!course) return c.json({ error: 'not_found' }, 404)
    return c.json({ notes: await store.listConceptNotes(course.id, c.get('user').id) })
  })

  // The student's concept notes as one markdown file (decision S53: notes live in Postgres with a .md export).
  app.get('/courses/:id/notes.md', async (c) => {
    const course = await store.getCourse(c.req.param('id'))
    if (!course) return c.json({ error: 'not_found' }, 404)
    const notes = await store.listConceptNotes(course.id, c.get('user').id)
    const list = (label: string, items: readonly string[]) => (items.length > 0 ? [`${label}: ${items.join(', ')}`] : [])
    const body = notes
      .map((n) => [`# ${n.title}`, '', '```yaml', `slug: ${n.slug}`, ...list('aliases', n.aliases), ...list('requires', n.requires), ...list('contrasts_with', n.contrastsWith), ...list('exercise_types', n.exerciseTypes), '```', '', n.markdown].join('\n'))
      .join('\n\n---\n\n')
    c.header('Content-Type', 'text/markdown; charset=utf-8')
    c.header('Content-Disposition', `attachment; filename="${course.id}-notes.md"`)
    return c.body(`${body}\n`)
  })

  return app
}
