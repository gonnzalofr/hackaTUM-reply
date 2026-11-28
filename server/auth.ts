/**
 * Demo auth: the browser sends `X-User-Id` (one-click role switch, no login: see the cut list). The middleware loads
 * the user from the DataStore; an unknown or missing id is a 401. Real credentials are out of scope for the hackathon.
 */
import { Hono, type MiddlewareHandler } from 'hono'
import type { LectureId, User } from '../shared/core'
import type { Course, DataStore, Lecture } from './db/ports'
import type { AppEnv } from './routes'

export const USER_HEADER = 'X-User-Id'

export function authMiddleware(store: DataStore): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const id = c.req.header(USER_HEADER)
    if (!id) return c.json({ error: 'unauthenticated', message: `missing ${USER_HEADER} header` }, 401)
    const user = await store.getUser(id)
    if (!user) return c.json({ error: 'unauthenticated', message: 'unknown user' }, 401)
    c.set('user', user)
    await next()
  }
}

export const requireTeacher: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'teacher') return c.json({ error: 'forbidden', message: 'teachers only' }, 403)
  await next()
}

/** Public (no header needed): the demo persona list that drives the one-click switcher. */
export function userRoutes(store: DataStore): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  app.get('/users', async (c) => {
    const users: User[] = await store.listUsers()
    return c.json({ users: users.map(({ id, role, name, profile }) => ({ id, role, name, profile })) })
  })
  return app
}

export type LectureAccess =
  | { ok: true; lecture: Lecture; course: Course }
  | { ok: false; status: 403 | 404; error: 'not_found' | 'forbidden' }

/**
 * Demo access model (same as the memory store): a teacher reaches the lectures of their own courses, every
 * student reaches every lecture.
 */
export async function lectureAccess(store: DataStore, user: User, lectureId: LectureId): Promise<LectureAccess> {
  const lecture = await store.getLecture(lectureId)
  if (!lecture) return { ok: false, status: 404, error: 'not_found' }
  const course = await store.getCourse(lecture.courseId)
  if (!course) return { ok: false, status: 404, error: 'not_found' }
  if (user.role === 'teacher' && course.teacherId !== user.id) return { ok: false, status: 403, error: 'forbidden' }
  return { ok: true, lecture, course }
}
