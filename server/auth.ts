/**
 * Demo auth: the browser sends `X-User-Id` (one-click role switch, no login: see the cut list). The middleware loads
 * the user from the DataStore; an unknown or missing id is a 401. Real credentials are out of scope for the hackathon.
 */
import { Hono, type MiddlewareHandler } from 'hono'
import type { LectureId, User } from '../shared/core'
import { allowedUserIds, type Access } from './access'
import type { Course, DataStore, Lecture } from './db/ports'
import type { AppEnv } from './routes'

export const USER_HEADER = 'X-User-Id'

/** With the demo gate on (`access`), the header is also checked against the visitor's allowed users. */
export function authMiddleware(store: DataStore, access?: Access): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const id = c.req.header(USER_HEADER)
    if (!id) return c.json({ error: 'unauthenticated', message: `missing ${USER_HEADER} header` }, 401)
    const user = await store.getUser(id)
    if (!user) return c.json({ error: 'unauthenticated', message: 'unknown user' }, 401)
    const refusal = access?.checkUser(c, user.id)
    if (refusal) return refusal
    c.set('user', user)
    await next()
  }
}

export const requireTeacher: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'teacher') return c.json({ error: 'forbidden', message: 'teachers only' }, 403)
  await next()
}

/**
 * The persona list that drives the one-click switcher. No header needed. With the demo gate off it lists everyone (as
 * before); with it on it needs the cookie and lists only the visitor's allowed users, and says which tier they have.
 */
export function userRoutes(store: DataStore): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  app.get('/users', async (c) => {
    const visitor = c.get('visitor')
    const allowed = visitor ? new Set(allowedUserIds(visitor)) : null
    const users: User[] = (await store.listUsers()).filter((u) => !allowed || allowed.has(u.id))
    if (allowed) users.sort((a, b) => Number(b.role === 'teacher') - Number(a.role === 'teacher') || a.name.localeCompare(b.name))
    return c.json({
      users: users.map(({ id, role, name, profile }) => ({ id, role, name, profile })),
      demo: visitor ? { tier: visitor.tier } : null,
    })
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
