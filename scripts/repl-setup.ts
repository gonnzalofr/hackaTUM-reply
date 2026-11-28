/**
 * The store, user and session `pnpm mode:repl` talks to. Postgres (already seeded by `pnpm db:seed`) when
 * `DATABASE_URL` is set, else the same demo course in memory (slides, exam bank, roadmap, notes), so every mode has
 * material to work with. `teacher-roadmap` runs as the teacher, every other mode as the first student.
 */
import type { ModeId } from '../shared/core'
import { getStore } from '../server/db'
import type { DataStore } from '../server/db/ports'
import { createSeededMemoryStore, SEED_IDS } from '../server/db/seed'

export async function setupRepl(startMode: ModeId, databaseUrl: string): Promise<{ store: DataStore; sessionId: string; userId: string }> {
  const teacherMode = startMode === 'teacher-roadmap'
  const store = databaseUrl ? getStore() : await createSeededMemoryStore()
  const users = await store.listUsers()
  const user = users.find((u) => u.id === (teacherMode ? SEED_IDS.teacher : SEED_IDS.alex)) ?? users.find((u) => u.role === (teacherMode ? 'teacher' : 'student'))
  const course = user ? (await store.listCourses(user.id))[0] : undefined
  const lecture = course ? (await store.listLectures(course.id))[0] : undefined
  if (!user || !lecture) throw new Error('no seeded user and lecture: run pnpm db:seed')
  const session = await store.getOrCreateSession({ userId: user.id, lectureId: lecture.id, kind: teacherMode ? 'teacher_roadmap' : 'student', mode: startMode })
  return { store, sessionId: session.id, userId: user.id }
}
