/**
 * Typed fetch wrapper. Every request carries `X-User-Id` (the persona switcher's current user; there is no login).
 * Turns stream over `fetch` + `ReadableStream` (see sse.ts), never `EventSource`.
 *
 * Response shapes below are what server/routes returns (checked against tests/api.test.ts).
 */
import type { ModeId, PublicMessage, Session, TurnInput, User } from '@shared/core'
import type { EffectiveRoadmap } from '@shared/roadmap'
import type { SSEEvent } from '@shared/core'
import { createSseParser } from './sse'

export const DEMO_USER_STORAGE_KEY = 'vitruvian:user'

let currentUserId: string | null = readStoredUserId()

function readStoredUserId(): string | null {
  try {
    return localStorage.getItem(DEMO_USER_STORAGE_KEY)
  } catch {
    return null
  }
}

/** Called by the user context whenever the persona changes. */
export function setApiUserId(id: string | null): void {
  currentUserId = id
  try {
    if (id) localStorage.setItem(DEMO_USER_STORAGE_KEY, id)
    else localStorage.removeItem(DEMO_USER_STORAGE_KEY)
  } catch {
    /* storage unavailable: the in-memory id still works */
  }
}

export function getStoredUserId(): string | null {
  return currentUserId
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function headers(extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { ...extra }
  if (currentUserId) h['X-User-Id'] = currentUserId
  return h
}

async function errorFrom(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`
  try {
    const body = (await res.json()) as { error?: unknown; message?: unknown }
    const m = body.message ?? body.error
    if (typeof m === 'string' && m) message = m
  } catch {
    /* non-JSON error body */
  }
  return new ApiError(res.status, message)
}

export async function apiFetch<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    headers: headers(init.body === undefined ? undefined : { 'Content-Type': 'application/json' }),
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  })
  if (!res.ok) throw await errorFrom(res)
  return (await res.json()) as T
}

// --- shapes ----------------------------------------------------------------------
export interface Health {
  ok: boolean
  model: string
  provider: string
}

export interface ApiLecture {
  id: string
  courseId: string
  title: string
  scheduledAt: string | null
  orderIndex: number
}

export interface ApiCourse {
  id: string
  title: string
  /** GET /api/courses attaches the lectures; the per-course fallback below is only a safety net. */
  lectures?: ApiLecture[]
}

export interface SessionPayload {
  session: Session
  messages: PublicMessage[]
  roadmap?: EffectiveRoadmap | null
}

export const getHealth = () => apiFetch<Health>('/health')

/** GET /api/users answers `{ users: [...] }`. */
export async function listUsers(): Promise<User[]> {
  const raw = await apiFetch<User[] | { users: User[] }>('/users')
  return Array.isArray(raw) ? raw : raw.users
}

/** Courses with their lectures attached (see ApiCourse). */
export async function listCoursesWithLectures(): Promise<ApiCourse[]> {
  const raw = await apiFetch<ApiCourse[] | { courses: ApiCourse[] }>('/courses')
  const courses = Array.isArray(raw) ? raw : raw.courses
  return Promise.all(
    courses.map(async (c) => {
      if (Array.isArray(c.lectures)) return c
      try {
        const lectures = await apiFetch<ApiLecture[] | { lectures: ApiLecture[] }>(`/courses/${encodeURIComponent(c.id)}/lectures`)
        return { ...c, lectures: Array.isArray(lectures) ? lectures : lectures.lectures }
      } catch {
        return { ...c, lectures: [] }
      }
    }),
  )
}

/** GET /api/lectures/:id/roadmap answers `{ status, roadmap }`: base + the caller's overlay + node states. */
export async function getLectureRoadmap(lectureId: string, signal?: AbortSignal): Promise<EffectiveRoadmap> {
  const res = await apiFetch<{ status: 'draft' | 'published'; roadmap: EffectiveRoadmap }>(`/lectures/${encodeURIComponent(lectureId)}/roadmap`, { signal })
  return res.roadmap
}

/** POST /api/sessions: idempotent get-or-create for (user, lecture, kind). */
export const openSession = (lectureId: string, mode?: ModeId, signal?: AbortSignal) =>
  apiFetch<SessionPayload>('/sessions', { method: 'POST', body: { lectureId, mode }, signal })

export const getSession = (sessionId: string, signal?: AbortSignal) =>
  apiFetch<SessionPayload>(`/sessions/${encodeURIComponent(sessionId)}`, { signal })

/**
 * POST /api/sessions/:id/turn and hand each SSE event to `onEvent` as it arrives. Resolves when the stream ends;
 * rejects with ApiError on an HTTP error (409 = a turn is already running, 400 = invalid input) before any event.
 */
export async function streamTurn(
  sessionId: string,
  input: TurnInput,
  onEvent: (event: SSEEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/turn`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json', Accept: 'text/event-stream' }),
    body: JSON.stringify(input),
    signal,
  })
  if (!res.ok) throw await errorFrom(res)
  if (!res.body) throw new ApiError(res.status, 'The server sent no stream')
  const parser = createSseParser()
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    for (const ev of parser.push(value)) onEvent(ev)
  }
  for (const ev of parser.flush()) onEvent(ev)
}
