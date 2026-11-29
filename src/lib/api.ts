/**
 * Typed fetch wrapper. Every request carries `X-User-Id` (the persona switcher's current user; there is no login).
 * Turns stream over `fetch` + `ReadableStream` (see sse.ts), never `EventSource`.
 *
 * Response shapes below are what server/routes returns (checked against tests/api.test.ts).
 */
import type { ModeId, PublicMessage, Session, TurnInput, User } from '@shared/core'
import type { LectureReadiness, ReadinessCohort } from '@shared/readiness'
import type { EffectiveRoadmap } from '@shared/roadmap'
import type { SSEEvent } from '@shared/core'
import { readOrStall } from './stream-idle'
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
  /** The server's error code (`demo_access_required`, `rate_limited`, `demo_read_only`, ...), when it sent one. */
  readonly code: string | undefined
  /** Seconds to wait before retrying (429 / 503). */
  readonly retryAfterSec: number | undefined
  constructor(status: number, message: string, extra: { code?: string; retryAfterSec?: number } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = extra.code
    this.retryAfterSec = extra.retryAfterSec
  }
}

/** Called when any request is refused because the demo access cookie is missing or expired (the gate page takes over). */
const gateListeners = new Set<() => void>()
export function onGateRequired(fn: () => void): () => void {
  gateListeners.add(fn)
  return () => void gateListeners.delete(fn)
}

function headers(extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { ...extra }
  if (currentUserId) h['X-User-Id'] = currentUserId
  return h
}

async function errorFrom(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`
  let code: string | undefined
  let retryAfterSec = Number(res.headers.get('Retry-After')) || undefined
  try {
    const body = (await res.json()) as { error?: unknown; message?: unknown; retryAfterSec?: unknown }
    const m = body.message ?? body.error
    if (typeof m === 'string' && m) message = m
    if (typeof body.error === 'string') code = body.error
    if (typeof body.retryAfterSec === 'number' && body.retryAfterSec > 0) retryAfterSec = body.retryAfterSec
  } catch {
    /* non-JSON error body */
  }
  const err = new ApiError(res.status, message, { code, retryAfterSec })
  if (res.status === 401 && code === 'demo_access_required') gateListeners.forEach((fn) => fn())
  return err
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
  /** The last turn used up its model calls: offer Continue again after a reload. */
  canContinue?: boolean
}

export const getHealth = () => apiFetch<Health>('/health')

export interface Personas {
  users: User[]
  /** Set when the demo gate is on: the visitor's tier. null on an open server. */
  demo: { tier: 'demo' | 'presenter' } | null
}

/** GET /api/users answers `{ users, demo }`: with the gate on, only the visitor's own personas (401 without the cookie). */
export async function getPersonas(): Promise<Personas> {
  const raw = await apiFetch<User[] | { users: User[]; demo?: Personas['demo'] }>('/users')
  return Array.isArray(raw) ? { users: raw, demo: null } : { users: raw.users, demo: raw.demo ?? null }
}

/** Swap a demo or presenter code for the access cookie. Rejects with ApiError (401 wrong code, 429 too many tries). */
export const enterDemo = (code: string) => apiFetch<{ ok?: boolean; gate?: boolean; tier?: string }>('/demo/enter', { method: 'POST', body: { code } })

/** A fresh empty sandbox for the same tier. */
export const resetDemo = () => apiFetch<{ ok: boolean }>('/demo/reset', { method: 'POST' })

/** Courses with their lectures attached (see ApiCourse). */
export async function listCoursesWithLectures(signal?: AbortSignal): Promise<ApiCourse[]> {
  const raw = await apiFetch<ApiCourse[] | { courses: ApiCourse[] }>('/courses', { signal })
  const courses = Array.isArray(raw) ? raw : raw.courses
  return Promise.all(
    courses.map(async (c) => {
      if (Array.isArray(c.lectures)) return c
      try {
        const lectures = await apiFetch<ApiLecture[] | { lectures: ApiLecture[] }>(`/courses/${encodeURIComponent(c.id)}/lectures`, { signal })
        return { ...c, lectures: Array.isArray(lectures) ? lectures : lectures.lectures }
      } catch {
        return { ...c, lectures: [] }
      }
    }),
  )
}

/** One of the student's concept notes (server/db/ports.ts ConceptNote without the student id). `meta` carries `state`, `definition` and `sourceLectureId`. */
export interface ApiConceptNote {
  id: string
  courseId: string
  slug: string
  title: string
  aliases: string[]
  parentSlug: string | null
  requires: string[]
  markdown: string
  status: string
  meta: Record<string, unknown>
  updatedAt: string
}

/** GET /api/courses/:id/notes answers `{ notes }`: the caller's own notes of one course (the server reads the persona). */
export async function listCourseNotes(courseId: string, signal?: AbortSignal): Promise<ApiConceptNote[]> {
  const res = await apiFetch<{ notes: ApiConceptNote[] }>(`/courses/${encodeURIComponent(courseId)}/notes`, { signal })
  return res.notes
}

/** GET /api/lectures/:id/roadmap answers `{ status, roadmap }`: base + the caller's overlay + node states. */
export async function getLectureRoadmap(lectureId: string, signal?: AbortSignal): Promise<EffectiveRoadmap> {
  const res = await apiFetch<{ status: 'draft' | 'published'; roadmap: EffectiveRoadmap }>(`/lectures/${encodeURIComponent(lectureId)}/roadmap`, { signal })
  return res.roadmap
}

/** GET /api/lectures/:id/readiness: strictly class-level readiness overview (teacher only, MIN_GROUP = 3). */
export const getLectureReadiness = (lectureId: string, cohort: ReadinessCohort | null = null, signal?: AbortSignal) =>
  apiFetch<LectureReadiness>(`/lectures/${encodeURIComponent(lectureId)}/readiness${cohort ? `?cohort=${cohort}` : ''}`, { signal })

/** POST /api/sessions: idempotent get-or-create for (user, lecture, kind). */
export const openSession = (lectureId: string, mode?: ModeId, signal?: AbortSignal) =>
  apiFetch<SessionPayload>('/sessions', { method: 'POST', body: { lectureId, mode }, signal })

export const getSession = (sessionId: string, signal?: AbortSignal) =>
  apiFetch<SessionPayload>(`/sessions/${encodeURIComponent(sessionId)}`, { signal })

function photoFilename(file: Blob | File): string {
  if (file instanceof File && file.name) return file.name
  if (file.type === 'image/png') return 'photo.png'
  if (file.type === 'image/webp') return 'photo.webp'
  return 'photo.jpg'
}

/**
 * POST /api/sessions/:id/transcribe: transcribe a photo of handwritten Practice working.
 * Uses multipart/form-data with field `file` (no manual Content-Type so fetch sets the boundary).
 */
export async function transcribeSessionPhoto(
  sessionId: string,
  file: Blob | File,
  signal?: AbortSignal,
): Promise<{ text: string }> {
  const form = new FormData()
  form.set('file', file, photoFilename(file))
  const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/transcribe`, {
    method: 'POST',
    headers: headers(),
    body: form,
    signal,
  })
  if (!res.ok) throw await errorFrom(res)
  return (await res.json()) as { text: string }
}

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
    // A stalled stream ends here without turn_end, so the caller reports the dropped connection and offers Retry.
    const { done, value } = await readOrStall(reader)
    if (done || !value) break
    for (const ev of parser.push(value)) onEvent(ev)
  }
  for (const ev of parser.flush()) onEvent(ev)
}
