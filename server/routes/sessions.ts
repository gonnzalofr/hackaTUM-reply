/**
 * Session routes. `POST /sessions/:id/turn` streams `SSEEvent`s from `runTurn`; everything the browser receives
 * here passes `scrubUi` first, so an answer key can never leave through a tool card even if a tool forgets to
 * strip it (defence in depth on top of the tools' own public payloads).
 */
import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { z } from 'zod'
import {
  ModeIdSchema,
  TurnInputSchema,
  type ModeId,
  type PublicMessage,
  type Session,
  type SSEEvent,
  type TurnInput,
  type User,
} from '../../shared/core'
import { TurnError, type ToPublicMessages, type TurnErrorCode } from '../agent/core/contracts'
import { toPublicMessages } from '../agent/core/transcript'
import { lectureAccess } from '../auth'
import type { Course, Lecture, StoredMessage } from '../db/ports'
import type { AppDeps, AppEnv, RouteFactory } from './index'
import { loadEffectiveRoadmap } from './student'

const STUDENT_MODES: readonly ModeId[] = ['visual', 'socratic', 'practice']
const HEARTBEAT_MS = 15_000

const TURN_ERROR_STATUS = { locked: 409, not_found: 404, forbidden: 403, invalid_input: 400 } as const satisfies Record<TurnErrorCode, number>

const CreateSessionSchema = z.object({ lectureId: z.string().min(1), mode: ModeIdSchema.optional() })

// --- answer-key scrubbing ---------------------------------------------------------------
/** Fields that only exist to grade the learner; never sent in a card payload. */
const HIDDEN_KEYS = new Set([
  'correctAnswer', 'explanation', 'keyIdeas', 'modelSolution', 'solution', 'hints', 'misconceptionId', 'teacherSolution',
  'correctOption', 'whyWrong', 'targetMisconceptionId', // the Socratic follow-up's key
])
/** conclude_problem is the one card whose public payload legitimately carries `modelSolution` (the earned reveal). */
const REVEALS_SOLUTION = 'conclude_problem'

function scrub(value: unknown, keep: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) return value.map((v) => scrub(v, keep))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) if (!HIDDEN_KEYS.has(k) || keep.has(k)) out[k] = scrub(v, keep)
    return out
  }
  return value
}

/** Strip answer keys from a tool card's public payload. `grade` (after grading) is a separate, legitimate field. */
export function scrubUi(toolName: string, ui: unknown): unknown {
  return scrub(ui, toolName === REVEALS_SOLUTION ? new Set(['modelSolution']) : new Set())
}

function scrubEvent(e: SSEEvent): SSEEvent {
  return e.type === 'tool_card' ? { ...e, ui: scrubUi(e.name, e.ui) } : e
}

// --- session anchor ------------------------------------------------------------------------
/** messages[0] of every session: immutable context for the model, never shown to the user. */
export const SESSION_ANCHOR_TAG = 'session_anchor'

function isAnchor(m: StoredMessage): boolean {
  const first = m.content[0]
  return m.seq === 1 && m.role === 'user' && first?.type === 'text' && first.text.startsWith(`<${SESSION_ANCHOR_TAG}>`)
}

const toPublic: ToPublicMessages = toPublicMessages

export function publicMessages(messages: readonly StoredMessage[]): PublicMessage[] {
  return toPublic(messages.filter((m) => !isAnchor(m))).map((m) => ({
    ...m,
    blocks: m.blocks.map((b) => (b.kind === 'tool_card' ? { ...b, ui: scrubUi(b.name, b.ui) } : b)),
  }))
}

// --- helpers --------------------------------------------------------------------------------
type Channel = ReturnType<typeof createChannel>

/** A queue the turn writes into and the response stream drains. */
function createChannel() {
  const queue: SSEEvent[] = []
  let done = false
  let failure: unknown
  let notify: (() => void) | null = null
  const wake = () => {
    const n = notify
    notify = null
    n?.()
  }
  return {
    push(e: SSEEvent) {
      queue.push(scrubEvent(e))
      wake()
    },
    finish(err?: unknown) {
      done = true
      failure = err
      wake()
    },
    take: () => queue.splice(0),
    get pending() {
      return queue.length > 0
    },
    get done() {
      return done
    },
    get failure() {
      return failure
    },
    /** Resolves true on activity (event or finish), false after `ms` of silence. */
    wait(ms: number): Promise<boolean> {
      if (queue.length > 0 || done) return Promise.resolve(true)
      return new Promise((resolve) => {
        const t = setTimeout(() => {
          notify = null
          resolve(false)
        }, ms)
        notify = () => {
          clearTimeout(t)
          resolve(true)
        }
      })
    },
  }
}

async function readJson(req: { json(): Promise<unknown> }): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return undefined
  }
}

function logError(event: string, err: unknown) {
  console.error(JSON.stringify({ ts: new Date().toISOString(), event, error: err instanceof Error ? err.message : String(err) }))
}

function anchorText(user: User, session: Pick<Session, 'kind'>, course: Course, lecture: Lecture): string {
  const lines = [
    `Session kind: ${session.kind}`,
    `User: ${user.name} (${user.role})`,
    `Course: ${course.title} (${course.subjectType})`,
    `Lecture: ${lecture.title}, ${lecture.scheduledAt ? `scheduled ${lecture.scheduledAt}` : 'not scheduled'}`,
  ]
  return `<${SESSION_ANCHOR_TAG}>\n${lines.join('\n')}\n</${SESSION_ANCHOR_TAG}>`
}

type SwitchInput = Extract<TurnInput, { type: 'switch_mode' }>

/**
 * switch_mode is checked here so a bad request is a plain 400 before any event is streamed. A `nodeId` the roadmap does
 * not know (a stale client, a node that changed) is not an error: it is dropped and the switch keeps the current node.
 */
async function checkSwitch(deps: AppDeps, user: User, session: Session, input: SwitchInput): Promise<{ problem: string } | { input: SwitchInput }> {
  if (session.kind !== 'student') return { problem: 'this session cannot switch modes' }
  if (!STUDENT_MODES.includes(input.targetMode)) return { problem: `cannot switch to ${input.targetMode}` }
  if (!input.nodeId) return { input }
  const found = await loadEffectiveRoadmap(deps.store, user, session.lectureId, session.currentNodeId)
  if (found?.roadmap.nodes.some((n) => n.id === input.nodeId)) return { input }
  const { nodeId: _unknown, ...rest } = input
  return { input: rest }
}

export const sessionRoutes: RouteFactory = (deps) => {
  const { store } = deps
  const app = new Hono<AppEnv>()

  async function sessionPayload(user: User, session: Session) {
    const [messages, found, logs] = await Promise.all([
      store.listMessages(session.id),
      loadEffectiveRoadmap(store, user, session.lectureId, session.currentNodeId),
      store.listTurnLogs(session.id),
    ])
    // The last turn used up its model calls: a reload still offers Continue (decision A3).
    const canContinue = logs.at(-1)?.status === 'blocked'
    return { session, messages: publicMessages(messages), roadmap: found?.roadmap ?? null, roadmapStatus: found?.status ?? null, canContinue }
  }

  app.post('/sessions', async (c) => {
    const user = c.get('user')
    const parsed = CreateSessionSchema.safeParse(await readJson(c.req))
    if (!parsed.success) return c.json({ error: 'invalid_input', issues: parsed.error.issues }, 400)
    const { lectureId, mode } = parsed.data

    const kind = user.role === 'teacher' ? 'teacher_roadmap' : 'student'
    const requested: ModeId = kind === 'teacher_roadmap' ? 'teacher-roadmap' : (mode ?? 'diagnose')
    if (kind === 'teacher_roadmap' ? mode !== undefined && mode !== 'teacher-roadmap' : !STUDENT_MODES.includes(requested) && requested !== 'diagnose') {
      return c.json({ error: 'invalid_input', message: `mode ${mode} is not available for a ${user.role}` }, 400)
    }
    const access = await lectureAccess(store, user, lectureId)
    if (!access.ok) return c.json({ error: access.error }, access.status)
    // A new student session opens with the diagnostic round (decision F1) unless the student picked a mode; the round
    // needs the published roadmap's concepts, so without one it opens in visual.
    const effectiveMode: ModeId =
      requested === 'diagnose' && !(await store.getRoadmap(lectureId, 'published')) ? 'visual' : requested

    // The anchor is written by the store in the same step that creates the session, so racing creates (React
    // StrictMode) cannot produce two. It only takes effect when the session is new.
    const lecture = access.lecture
    const draftSession: Session = { id: '', userId: user.id, lectureId, kind, mode: effectiveMode, currentNodeId: null, createdAt: '', updatedAt: '' }
    const session = await store.getOrCreateSession({
      userId: user.id,
      lectureId,
      kind,
      mode: effectiveMode,
      initialMessage: {
        sessionId: '',
        role: 'user',
        mode: effectiveMode,
        modelId: null,
        content: [{ type: 'text', text: anchorText(user, draftSession, access.course, lecture) }],
        uiPayload: null,
        status: 'ok',
      },
    })
    return c.json(await sessionPayload(user, session))
  })

  app.get('/sessions/:id', async (c) => {
    const user = c.get('user')
    const session = await store.getSession(c.req.param('id'))
    if (!session) return c.json({ error: 'not_found' }, 404)
    if (session.userId !== user.id) return c.json({ error: 'forbidden' }, 403)
    return c.json(await sessionPayload(user, session))
  })

  app.post('/sessions/:id/turn', async (c) => {
    const user = c.get('user')
    const parsed = TurnInputSchema.safeParse(await readJson(c.req))
    if (!parsed.success) return c.json({ error: 'invalid_input', issues: parsed.error.issues }, 400)
    let input: TurnInput = parsed.data
    const session = await store.getSession(c.req.param('id'))
    if (!session) return c.json({ error: 'not_found' }, 404)
    if (session.userId !== user.id) return c.json({ error: 'forbidden' }, 403)
    if (input.type === 'switch_mode') {
      const checked = await checkSwitch(deps, user, session, input)
      if ('problem' in checked) return c.json({ error: 'invalid_input', message: checked.problem }, 400)
      input = checked.input
    }

    const ch = createChannel()
    // No abort signal on purpose: a client that disconnects (reload, flaky network) must not kill a turn mid-way. It
    // finishes, persists and releases its lock; the client reloads the session to see the result.
    void (async () => deps.runTurn({ store, ...deps.turnDeps }, { sessionId: session.id, userId: user.id, input, emit: ch.push, priority: c.get('visitor')?.tier === 'presenter' }))().then(
      () => ch.finish(),
      (err: unknown) => ch.finish(err ?? new Error('turn failed')),
    )

    // Hold the response until the first event: a TurnError (locked, not found, ...) is thrown before it and must stay a plain HTTP status.
    while (!ch.pending && !ch.done) await ch.wait(HEARTBEAT_MS)
    if (!ch.pending) {
      if (ch.failure === undefined) return c.body(null, 204)
      if (ch.failure instanceof TurnError) return c.json({ error: ch.failure.code, message: ch.failure.message }, TURN_ERROR_STATUS[ch.failure.code])
      logError('turn_failed', ch.failure)
      return c.json({ error: 'internal', message: 'The turn failed.' }, 500)
    }

    c.header('X-Accel-Buffering', 'no')
    return streamSSE(c, async (stream) => {
      await drain(ch, stream)
    })
  })

  return app
}

async function drain(ch: Channel, stream: Parameters<Parameters<typeof streamSSE>[1]>[0]): Promise<void> {
  let lastType = ''
  const send = async (e: SSEEvent) => {
    lastType = e.type
    await stream.writeSSE({ event: e.type, data: JSON.stringify(e) })
  }
  try {
    for (;;) {
      for (const e of ch.take()) await send(e)
      if (stream.aborted) return
      if (ch.done && !ch.pending) break
      if (!(await ch.wait(HEARTBEAT_MS))) await stream.write(': ping\n\n')
    }
    // runTurn threw after it had started streaming: the contract says failures here are an `error` event.
    if (ch.failure !== undefined && lastType !== 'error') {
      logError('turn_failed', ch.failure)
      const code = ch.failure instanceof TurnError ? ch.failure.code : 'internal'
      await send({ type: 'error', code, message: 'The turn failed.', retryable: true })
    }
  } catch (err) {
    // The client went away mid-write; the turn itself finishes and unlocks in runTurn.
    if (!stream.aborted) logError('sse_write_failed', err)
  }
}
