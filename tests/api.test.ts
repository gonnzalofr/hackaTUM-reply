import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunTurn, RunTurnArgs, RunTurnDeps } from '../server/agent/core/contracts'
import { TurnError } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import type { DataStore, DocumentRow, StoredMessage } from '../server/db/ports'
import { SSEEventSchema, type PublicBlock, type PublicMessage, type SSEEvent, type User } from '../shared/core'
import type { LectureReadiness } from '../shared/readiness'
import type { Roadmap } from '../shared/roadmap'

// --- seams -------------------------------------------------------------------------------------------------------
// E2's transcript.ts is another executor's file and ingestion is injected: the API is tested against fakes of both. The fake
// toPublicMessages deliberately forwards `uiPayload` untouched, so these tests prove the API itself scrubs answer keys.
vi.mock('../server/agent/core/transcript', () => ({
  toPublicMessages: (messages: readonly StoredMessage[]): PublicMessage[] =>
    messages.filter((m) => m.role !== 'note').map((m) => ({
      id: m.id,
      seq: m.seq,
      role: m.role as PublicMessage['role'],
      mode: m.mode,
      createdAt: m.createdAt,
      blocks: m.content.flatMap((b): PublicBlock[] =>
        b.type === 'text'
          ? [{ kind: 'text' as const, text: b.text }]
          : b.type === 'tool_use'
            ? [{ kind: 'tool_card' as const, toolUseId: b.id, name: b.name, ui: m.uiPayload?.[b.id], state: 'pending' as const }]
            : [],
      ),
    })),
}))

const ingestDocument = vi.fn()

// --- fixtures ------------------------------------------------------------------------------------------------------
const teacher: User = { id: 'prof-mueller', role: 'teacher', name: 'Prof. Mueller', profile: {} }
const otherTeacher: User = { id: 'prof-other', role: 'teacher', name: 'Prof. Other', profile: {} }
const alex: User = { id: 'student-alex', role: 'student', name: 'Alex', profile: { label: 'Alex' } }
const sam: User = { id: 'student-sam', role: 'student', name: 'Sam', profile: {} }
const kim: User = { id: 'student-kim', role: 'student', name: 'Kim', profile: {} }
const zoe: User = { id: 'student-zoe', role: 'student', name: 'Zoe', profile: {} }

const published: Roadmap = {
  lectureId: 'lec-1',
  status: 'published',
  version: 1,
  updatedAt: '2026-11-28T10:00:00.000Z',
  nodes: [
    { id: 'functions', title: 'Functions', summary: 's', isKey: false },
    { id: 'limits', title: 'Limits', summary: 's', isKey: true },
    { id: 'tangent', title: 'Tangent', summary: 's', isKey: true },
  ],
  edges: [
    { from: 'functions', to: 'limits' },
    { from: 'limits', to: 'tangent' },
  ],
}
const draft: Roadmap = { ...published, status: 'draft', version: 2 }

function seededStore(opts: { published?: boolean; draft?: boolean; extraUsers?: User[] } = {}): DataStore {
  return createMemoryStore({
    users: [teacher, otherTeacher, alex, sam, ...(opts.extraUsers ?? [])],
    courses: [{ id: 'course-1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
    lectures: [{ id: 'lec-1', courseId: 'course-1', title: 'Limits', scheduledAt: '2026-11-29T09:00:00.000Z', orderIndex: 1, meta: {} }],
    roadmaps: [...(opts.published === false ? [] : [published]), ...(opts.draft ? [draft] : [])],
  })
}

/** What a script (the fake core) may do in a turn. */
type Script = (args: RunTurnArgs, deps: RunTurnDeps) => Promise<void> | void
const LEAKY_CARD = {
  type: 'check',
  nodeId: 'limits',
  question: 'q',
  options: [{ label: 'a', value: 'a' }],
  explanation: 'LEAK-explanation',
  correctAnswer: 'LEAK-correct',
  nested: { keyIdeas: ['LEAK-idea'], modelSolution: 'LEAK-solution', solution: 'LEAK-bank-solution', hints: ['LEAK-bank-hint'] },
}

const happyScript: Script = (args) => {
  args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'visual' })
  args.emit({ type: 'text_delta', text: 'Hello ' })
  args.emit({ type: 'text_delta', text: 'wörld →' })
  args.emit({ type: 'tool_card', toolUseId: 'tu-1', name: 'ask_check', ui: LEAKY_CARD })
  args.emit({ type: 'turn_end', messageId: 'm-1' })
}

function setup(opts: Parameters<typeof seededStore>[0] = {}) {
  const store = seededStore(opts)
  const calls: RunTurnArgs[] = []
  const state: { script: Script } = { script: happyScript }
  // Mirrors the core's contract: ownership and lock checks throw TurnError before the first emit; the lock is always released.
  const runTurn: RunTurn = async (deps, args) => {
    calls.push(args)
    const session = await deps.store.getSession(args.sessionId)
    if (!session) throw new TurnError('not_found', 'no such session')
    if (session.userId !== args.userId) throw new TurnError('forbidden', 'not your session')
    if (!(await deps.store.tryLockSession(session.id, 120_000))) throw new TurnError('locked', 'a turn is already running')
    try {
      await state.script(args, deps)
    } finally {
      await deps.store.unlockSession(session.id)
    }
  }
  const app = createApp({
    store,
    runTurn,
    ingestDocument: (input) => ingestDocument(input),
    turnDeps: { model: () => Promise.reject(new Error('the API tests never call a model')), modelId: 'fake', modes: {} as RunTurnDeps['modes'] },
    info: { model: 'fake-model', provider: 'fake' },
  })
  const as = (user: User) => ({ 'X-User-Id': user.id })
  const json = (user: User, method: string, path: string, body?: unknown) =>
    app.request(path, { method, headers: { ...as(user), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const newSession = async (user: User = alex, mode?: string) => {
    const res = await json(user, 'POST', '/api/sessions', { lectureId: 'lec-1', ...(mode && { mode }) })
    return (await res.json()) as { session: { id: string; mode: string; kind: string }; messages: PublicMessage[] }
  }
  return { app, store, calls, state, as, json, newSession }
}

/** Parse an SSE body into its frames; also checks every frame is `event:` + a single-line JSON `data:`. */
function frames(body: string): Array<{ event: string; data: SSEEvent }> {
  return body
    .split('\n\n')
    .filter((f) => f.trim() !== '' && !f.startsWith(':'))
    .map((f) => {
      const lines = f.split('\n')
      expect(lines).toHaveLength(2)
      expect(lines[0]).toMatch(/^event: /)
      expect(lines[1]).toMatch(/^data: /)
      return { event: lines[0]!.slice(7), data: SSEEventSchema.parse(JSON.parse(lines[1]!.slice(6))) }
    })
}

beforeEach(() => ingestDocument.mockReset())

// --- tests -----------------------------------------------------------------------------------------------------------
describe('auth and health', () => {
  it('answers 401 without the header or with an unknown user', async () => {
    const { app } = setup()
    expect((await app.request('/api/courses')).status).toBe(401)
    expect((await app.request('/api/courses', { headers: { 'X-User-Id': 'nobody' } })).status).toBe(401)
  })

  it('serves health and the persona list without a header', async () => {
    const { app } = setup()
    const health = await app.request('/api/health')
    expect(health.status).toBe(200)
    expect(await health.json()).toEqual({ ok: true, model: 'fake-model', provider: 'fake', db: true })
    const users = (await (await app.request('/api/users')).json()) as { users: User[] }
    expect(users.users.map((u) => u.id).sort()).toEqual(['prof-mueller', 'prof-other', 'student-alex', 'student-sam'])
  })

  it('reports a store that does not answer as 503', async () => {
    const store = seededStore()
    store.listUsers = () => Promise.reject(new Error('db down'))
    const app = createApp({ store, runTurn: () => Promise.resolve(), ingestDocument: vi.fn(), turnDeps: {} as never, info: { model: 'm', provider: 'p' } })
    const res = await app.request('/api/health')
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ ok: false, db: false })
  })

  it('returns JSON 404 for unknown API paths and JSON 500 for an unexpected throw', async () => {
    const { app, as, store } = setup()
    const unknown = await app.request('/api/nope', { headers: as(alex) })
    expect(unknown.status).toBe(404)
    expect(await unknown.json()).toEqual({ error: 'not_found' })
    store.getCourse = () => Promise.reject(new Error('boom'))
    const res = await app.request('/api/courses/course-1/notes', { headers: as(alex) })
    expect(res.status).toBe(500)
    expect(await res.json()).toMatchObject({ error: 'internal' })
  })
})

describe('teacher guard', () => {
  it('forbids a student on every teacher route', async () => {
    const { json } = setup({ draft: true })
    for (const [method, path] of [
      ['GET', '/api/lectures/lec-1/documents'],
      ['POST', '/api/lectures/lec-1/roadmap/publish'],
      ['GET', '/api/lectures/lec-1/readiness'],
    ] as const) {
      expect((await json(alex, method, path)).status, `${method} ${path}`).toBe(403)
    }
  })

  it('forbids a teacher on a lecture of another teacher', async () => {
    const { json } = setup({ draft: true })
    expect((await json(otherTeacher, 'GET', '/api/lectures/lec-1/readiness')).status).toBe(403)
    expect((await json(otherTeacher, 'POST', '/api/lectures/lec-1/roadmap/publish')).status).toBe(403)
    expect((await json(teacher, 'GET', '/api/lectures/missing/readiness')).status).toBe(404)
  })
})

describe('sessions', () => {
  it('get-or-creates one session per user and lecture, with a single hidden anchor', async () => {
    const { json, store, newSession } = setup()
    const a = await newSession(alex, 'socratic')
    const b = await newSession(alex, 'practice') // mode is ignored once the session exists
    expect(b.session.id).toBe(a.session.id)
    expect(b.session.mode).toBe('socratic')
    const stored = await store.listMessages(a.session.id)
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ seq: 1, role: 'user' })
    expect(JSON.stringify(stored[0]!.content)).toContain('<session_anchor>')
    expect(a.messages).toEqual([]) // the anchor is never shown
    expect((await newSession(sam)).session.id).not.toBe(a.session.id)
    const got = await json(alex, 'GET', `/api/sessions/${a.session.id}`)
    expect(got.status).toBe(200)
    expect(await got.json()).toMatchObject({ session: { id: a.session.id }, messages: [], roadmapStatus: 'published' })
  })

  it('a new student session opens in the diagnostic round when the lecture has a published roadmap, else visual; diagnose is never a switch target', async () => {
    const withRoadmap = setup()
    const fresh = await withRoadmap.newSession(alex)
    expect(fresh.session.mode).toBe('diagnose')
    const picked = await setup().newSession(alex, 'socratic')
    expect(picked.session.mode).toBe('socratic') // an explicit choice is kept
    expect((await setup({ published: false }).newSession(alex)).session.mode).toBe('visual')
    expect((await withRoadmap.json(alex, 'POST', '/api/sessions', { lectureId: 'lec-1', mode: 'diagnose' })).status).toBe(200)
    const sw = await withRoadmap.json(alex, 'POST', `/api/sessions/${fresh.session.id}/turn`, { type: 'switch_mode', targetMode: 'diagnose' })
    expect(sw.status).toBe(400)
  })

  it('a reload after a turn that used up its steps still offers Continue', async () => {
    const { json, store, newSession } = setup()
    const a = await newSession(alex, 'visual')
    expect(await (await json(alex, 'GET', `/api/sessions/${a.session.id}`)).json()).toMatchObject({ canContinue: false })
    await store.appendTurnLog({ sessionId: a.session.id, userId: alex.id, mode: 'visual', conceptId: null, modelId: 'm', toolCalls: [], toolErrors: [], guardBlocks: [], visualIds: [], pressure: null, inputTokens: 0, cachedTokens: 0, outputTokens: 0, latencyMs: 0, status: 'blocked' })
    expect(await (await json(alex, 'GET', `/api/sessions/${a.session.id}`)).json()).toMatchObject({ canContinue: true })
  })

  it('creates one anchor even for simultaneous creates', async () => {
    const { json, store } = setup()
    const rs = await Promise.all([1, 2, 3, 4].map(() => json(alex, 'POST', '/api/sessions', { lectureId: 'lec-1' })))
    const ids = new Set(await Promise.all(rs.map(async (r) => ((await r.json()) as { session: { id: string } }).session.id)))
    expect(ids.size).toBe(1)
    expect(await store.listMessages([...ids][0]!)).toHaveLength(1)
  })

  it('gives a teacher a teacher-roadmap session on the draft and rejects wrong modes', async () => {
    const { json, newSession } = setup({ draft: true })
    const t = await newSession(teacher)
    expect(t.session).toMatchObject({ kind: 'teacher_roadmap', mode: 'teacher-roadmap' })
    const payload = (await (await json(teacher, 'GET', `/api/sessions/${t.session.id}`)).json()) as { roadmapStatus: string }
    expect(payload.roadmapStatus).toBe('draft')
    expect((await json(alex, 'POST', '/api/sessions', { lectureId: 'lec-1', mode: 'teacher-roadmap' })).status).toBe(400)
    expect((await json(teacher, 'POST', '/api/sessions', { lectureId: 'lec-1', mode: 'visual' })).status).toBe(400)
    expect((await json(alex, 'POST', '/api/sessions', { lectureId: 'nope' })).status).toBe(404)
    expect((await json(alex, 'POST', '/api/sessions', {})).status).toBe(400)
    expect((await json(otherTeacher, 'POST', '/api/sessions', { lectureId: 'lec-1' })).status).toBe(403)
  })

  it('checks ownership on GET', async () => {
    const { json, newSession } = setup()
    const a = await newSession(alex)
    expect((await json(sam, 'GET', `/api/sessions/${a.session.id}`)).status).toBe(403)
    expect((await json(alex, 'GET', '/api/sessions/missing')).status).toBe(404)
  })
})

describe('POST /sessions/:id/turn', () => {
  it('streams SSE frames in order with no buffering headers and valid events', async () => {
    const { json, newSession, calls } = setup()
    const { session } = await newSession()
    const res = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'hi' })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/event-stream')
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    const got = frames(await res.text())
    expect(got.map((f) => f.event)).toEqual(['turn_start', 'text_delta', 'text_delta', 'tool_card', 'turn_end'])
    expect(got.every((f) => f.event === f.data.type)).toBe(true)
    expect(got[2]!.data).toMatchObject({ text: 'wörld →' })
    expect(calls[0]).toMatchObject({ sessionId: session.id, userId: alex.id, input: { type: 'text', text: 'hi' } })
  })

  it('never sends answer keys in SSE tool cards or in GET /sessions/:id', async () => {
    const { json, newSession, store } = setup()
    const { session } = await newSession()
    const sse = await (await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'hi' })).text()
    // The same leaky payload is also persisted, as a buggy tool might.
    await store.appendMessage(session.id, {
      sessionId: session.id,
      role: 'assistant',
      mode: 'visual',
      modelId: 'fake',
      content: [{ type: 'tool_use', id: 'tu-1', name: 'ask_check', input: {} }],
      uiPayload: { 'tu-1': LEAKY_CARD },
      status: 'ok',
    })
    const get = await (await json(alex, 'GET', `/api/sessions/${session.id}`)).text()
    for (const body of [sse, get]) {
      for (const secret of ['LEAK-explanation', 'LEAK-correct', 'LEAK-idea', 'LEAK-solution', 'LEAK-bank-solution', 'LEAK-bank-hint', 'correctAnswer', 'keyIdeas', 'modelSolution']) {
        expect(body, secret).not.toContain(secret)
      }
      expect(body).toContain('"question":"q"') // the public part survives
    }
  })

  it('never sends the Socratic answer fields or a teacher solution in a card payload', async () => {
    const { json, newSession, store } = setup()
    const { session } = await newSession()
    const card = {
      source: 'followup', nodeId: 'limits', question: 'q', options: [{ label: 'a', value: '0', whyWrong: 'LEAK-whywrong', misconceptionId: 'LEAK-misc' }],
      correctOption: 'LEAK-option', targetMisconceptionId: 'LEAK-target', explanation: 'LEAK-expl', teacherSolution: 'LEAK-teacher',
    }
    await store.appendMessage(session.id, {
      sessionId: session.id, role: 'assistant', mode: 'socratic', modelId: 'fake',
      content: [{ type: 'tool_use', id: 'tu-s', name: 'ask_socratic', input: {} }], uiPayload: { 'tu-s': card }, status: 'ok',
    })
    const get = await (await json(alex, 'GET', `/api/sessions/${session.id}`)).text()
    for (const secret of ['LEAK-whywrong', 'LEAK-misc', 'LEAK-option', 'LEAK-target', 'LEAK-expl', 'LEAK-teacher']) expect(get, secret).not.toContain(secret)
    expect(get).toContain('"question":"q"')
  })

  it('keeps modelSolution on a conclude_problem card (the earned reveal) but strips the other keys', async () => {
    const { json, newSession, state } = setup()
    const { session } = await newSession()
    state.script = (args) => {
      args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'practice' })
      args.emit({ type: 'tool_card', toolUseId: 'tu-9', name: 'conclude_problem', ui: { outcome: 'solved', verdict: 'v', modelSolution: 'REVEALED', keyIdeas: ['LEAK-idea'] } })
      args.emit({ type: 'turn_end', messageId: 'm' })
    }
    const body = await (await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'done' })).text()
    expect(body).toContain('REVEALED')
    expect(body).not.toContain('LEAK-idea')
  })

  it('passes roadmap_updated through with its payload', async () => {
    const { json, newSession, state } = setup()
    const { session } = await newSession()
    const roadmap = { lectureId: 'lec-1', version: 1, nodes: [], edges: [], currentNodeId: null }
    state.script = (args) => {
      args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'visual' })
      args.emit({ type: 'roadmap_updated', roadmap })
      args.emit({ type: 'turn_end', messageId: 'm' })
    }
    const got = frames(await (await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'x' })).text())
    expect(got.map((f) => f.event)).toEqual(['turn_start', 'roadmap_updated', 'turn_end'])
    expect(got[1]!.data).toMatchObject({ roadmap })
  })

  it('answers 409 to a second turn while one is running, then accepts the next', async () => {
    const { json, newSession, state } = setup()
    const { session } = await newSession()
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    state.script = async (args) => {
      args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'visual' })
      await gate
      args.emit({ type: 'turn_end', messageId: 'm' })
    }
    const first = json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'one' })
    const firstRes = await first // headers arrive with the first event
    const second = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'two' })
    expect(second.status).toBe(409)
    expect(await second.json()).toMatchObject({ error: 'locked' })
    release()
    expect(frames(await firstRes.text()).map((f) => f.event)).toEqual(['turn_start', 'turn_end'])
    state.script = happyScript
    expect((await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'three' })).status).toBe(200)
  })

  it('maps a thrown TurnError to its HTTP status before any event, and answers 404/403 on the session', async () => {
    const { json, newSession, state } = setup()
    const { session } = await newSession()
    for (const [code, status] of [['locked', 409], ['not_found', 404], ['forbidden', 403], ['invalid_input', 400]] as const) {
      state.script = () => {
        throw new TurnError(code, `nope ${code}`)
      }
      // The fake throws after taking the lock, which is how the core reports e.g. an answer to an unknown card.
      const res = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'x' })
      expect(res.status, code).toBe(status)
      expect(await res.json()).toMatchObject({ error: code, message: `nope ${code}` })
    }
    expect((await json(alex, 'POST', '/api/sessions/missing/turn', { type: 'next' })).status).toBe(404)
    expect((await json(sam, 'POST', `/api/sessions/${session.id}/turn`, { type: 'next' })).status).toBe(403)
  })

  it('turns an unexpected failure into 500, or into an error event once streaming started', async () => {
    const { json, newSession, state } = setup()
    const { session } = await newSession()
    state.script = () => {
      throw new Error('secret internals')
    }
    const early = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'x' })
    expect(early.status).toBe(500)
    expect(await early.text()).not.toContain('secret internals')

    state.script = (args) => {
      args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'visual' })
      throw new Error('secret internals')
    }
    const late = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'text', text: 'x' })
    expect(late.status).toBe(200)
    const text = await late.text()
    expect(text).not.toContain('secret internals')
    expect(frames(text).map((f) => f.event)).toEqual(['turn_start', 'error'])
  })

  it('rejects invalid bodies with 400 before running a turn', async () => {
    const { json, newSession, calls, app, as } = setup()
    const { session } = await newSession()
    for (const body of [{}, { type: 'text', text: '' }, { type: 'text', text: 'x'.repeat(8001) }, { type: 'bogus' }, { type: 'answer', toolUseId: 't' }]) {
      expect((await json(alex, 'POST', `/api/sessions/${session.id}/turn`, body)).status, JSON.stringify(body).slice(0, 40)).toBe(400)
    }
    const notJson = await app.request(`/api/sessions/${session.id}/turn`, { method: 'POST', headers: as(alex), body: 'not json' })
    expect(notJson.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('forwards switch_mode untouched, and rejects impossible switches with 400', async () => {
    const { json, newSession, calls, store, state } = setup()
    const { session } = await newSession()
    // The core owns the transaction (dismiss pending card, persist mode, marker); the route only forwards it.
    state.script = async (args, deps) => {
      args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'socratic' })
      await deps.store.updateSession(args.sessionId, { mode: 'socratic', currentNodeId: 'limits' })
      args.emit({ type: 'mode_changed', mode: 'socratic', nodeId: 'limits' })
      args.emit({ type: 'turn_end', messageId: 'm' })
    }
    const ok = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'switch_mode', targetMode: 'socratic', nodeId: 'limits' })
    expect(ok.status).toBe(200)
    expect(frames(await ok.text()).map((f) => f.event)).toEqual(['turn_start', 'mode_changed', 'turn_end'])
    expect(calls[0]!.input).toEqual({ type: 'switch_mode', targetMode: 'socratic', nodeId: 'limits' })
    expect(await store.getSession(session.id)).toMatchObject({ mode: 'socratic', currentNodeId: 'limits' })

    const before = calls.length
    for (const body of [
      { type: 'switch_mode', targetMode: 'teacher-roadmap' },
    ]) {
      expect((await json(alex, 'POST', `/api/sessions/${session.id}/turn`, body)).status, JSON.stringify(body)).toBe(400)
    }
    const t = await newSession(teacher)
    expect((await json(teacher, 'POST', `/api/sessions/${t.session.id}/turn`, { type: 'switch_mode', targetMode: 'visual' })).status).toBe(400)
    expect(calls).toHaveLength(before)
  })

  it('drops an unknown roadmap node from a switch instead of rejecting it', async () => {
    const { json, newSession, calls, state } = setup()
    const { session } = await newSession(alex, 'visual')
    state.script = (args) => args.emit({ type: 'turn_end', messageId: 'm' })
    const res = await json(alex, 'POST', `/api/sessions/${session.id}/turn`, { type: 'switch_mode', targetMode: 'practice', nodeId: 'not-a-node' })
    expect(res.status).toBe(200)
    expect(calls.at(-1)!.input).toEqual({ type: 'switch_mode', targetMode: 'practice' })
  })
})

describe('student routes', () => {
  it('lists courses with lectures, a lecture, and the student own notes', async () => {
    const { json, store } = setup()
    const courses = (await (await json(alex, 'GET', '/api/courses')).json()) as { courses: Array<{ id: string; lectures: unknown[] }> }
    expect(courses.courses).toHaveLength(1)
    expect(courses.courses[0]!.lectures).toHaveLength(1)
    expect((await json(alex, 'GET', '/api/lectures/lec-1')).status).toBe(200)
    expect((await json(alex, 'GET', '/api/lectures/nope')).status).toBe(404)
    const note = { courseId: 'course-1', studentId: alex.id, slug: 'limit', title: 'Limit', aliases: [], parentSlug: null, requires: [], contrastsWith: [], exerciseTypes: [], markdown: 'm', status: 'seed', meta: {} }
    await store.upsertConceptNote(note)
    await store.upsertConceptNote({ ...note, studentId: sam.id, slug: 'sam-only' })
    const notes = (await (await json(alex, 'GET', '/api/courses/course-1/notes')).json()) as { notes: Array<{ slug: string }> }
    expect(notes.notes.map((n) => n.slug)).toEqual(['limit'])
    expect((await json(alex, 'GET', '/api/courses/nope/notes')).status).toBe(404)
  })

  it('exports the student own concept notes as one markdown file', async () => {
    const { json, store } = setup()
    const note = { courseId: 'course-1', studentId: alex.id, slug: 'limit', title: 'Limit', aliases: ['lim'], parentSlug: null, requires: ['functions'], contrastsWith: [], exerciseTypes: [], markdown: 'What $f(x)$ approaches.', status: 'active', meta: {} }
    await store.upsertConceptNote(note)
    await store.upsertConceptNote({ ...note, studentId: sam.id, slug: 'sam-only', title: 'Sam only' })
    const res = await json(alex, 'GET', '/api/courses/course-1/notes.md')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/markdown')
    const md = await res.text()
    expect(md).toContain('# Limit')
    expect(md).toContain('What $f(x)$ approaches.')
    expect(md).toContain('requires: functions')
    expect(md).not.toContain('Sam only')
  })

  it('returns the published roadmap with the student overlay and node states, never the draft', async () => {
    const { json, store } = setup({ draft: true })
    await store.saveStudentOverlay(alex.id, 'lec-1', {
      addedNodes: [{ id: 'fractions', title: 'Fractions', attachesTo: 'functions', reason: 'needed', addedAt: '2026-11-28T11:00:00.000Z' }],
      nodeStates: { limits: 'struggling', functions: 'consolidated' },
    })
    const mine = (await (await json(alex, 'GET', '/api/lectures/lec-1/roadmap')).json()) as {
      status: string
      roadmap: { version: number; nodes: Array<{ id: string; state: string; origin: string }> }
    }
    expect(mine.status).toBe('published')
    expect(mine.roadmap.version).toBe(1)
    const byId = Object.fromEntries(mine.roadmap.nodes.map((n) => [n.id, n]))
    expect(byId.limits).toMatchObject({ state: 'struggling', origin: 'base' })
    expect(byId.fractions).toMatchObject({ state: 'upcoming', origin: 'student' })
    const sams = (await (await json(sam, 'GET', '/api/lectures/lec-1/roadmap')).json()) as { roadmap: { nodes: Array<{ id: string; state: string }> } }
    expect(sams.roadmap.nodes.map((n) => n.id)).toEqual(['functions', 'limits', 'tangent']) // no overlay leaks across students
    expect(sams.roadmap.nodes.every((n) => n.state === 'upcoming')).toBe(true)
  })

  it('answers 404 when the lecture has no published roadmap', async () => {
    const { json } = setup({ published: false, draft: true })
    expect((await json(alex, 'GET', '/api/lectures/lec-1/roadmap')).status).toBe(404)
  })
})

describe('teacher routes', () => {
  it('publishes the draft, and a teacher edit with isKey changes', async () => {
    const { json, store } = setup({ published: false, draft: true })
    const res = await json(teacher, 'POST', '/api/lectures/lec-1/roadmap/publish')
    expect(res.status).toBe(200)
    expect((await store.getRoadmap('lec-1', 'published'))?.version).toBe(1)

    const edited = { nodes: published.nodes.map((n) => (n.id === 'functions' ? { ...n, isKey: true } : n)), edges: published.edges }
    const again = (await (await json(teacher, 'POST', '/api/lectures/lec-1/roadmap/publish', edited)).json()) as { roadmap: Roadmap }
    expect(again.roadmap).toMatchObject({ status: 'published', version: 2 })
    expect(again.roadmap.nodes.find((n) => n.id === 'functions')?.isKey).toBe(true)
    expect((await store.getRoadmap('lec-1', 'published'))?.nodes.find((n) => n.id === 'functions')?.isKey).toBe(true)
  })

  it('refuses to publish without a draft, with a cycle, an unknown edge or empty nodes', async () => {
    const { json } = setup({ published: false })
    expect((await json(teacher, 'POST', '/api/lectures/lec-1/roadmap/publish')).status).toBe(409)
    const n = published.nodes
    for (const edit of [
      { nodes: n, edges: [...published.edges, { from: 'tangent', to: 'functions' }] },
      { nodes: n, edges: [{ from: 'functions', to: 'ghost' }] },
      { nodes: n, edges: [{ from: 'limits', to: 'limits' }] },
      { nodes: [], edges: [] },
      { nodes: [n[0], n[0]], edges: [] },
    ]) {
      expect((await json(teacher, 'POST', '/api/lectures/lec-1/roadmap/publish', edit)).status, JSON.stringify(edit).slice(0, 60)).toBe(400)
    }
  })

  it('uploads a document through the ingestion service and hides the storage key', async () => {
    const { app, as } = setup()
    const row: DocumentRow = { id: 'doc-1', lectureId: 'lec-1', kind: 'slides', filename: 'a.pdf', storageKey: 'secret/key', status: 'ready', meta: {}, createdAt: '2026-11-28T10:00:00.000Z' }
    ingestDocument.mockResolvedValueOnce({ document: row, chunkCount: 7 })
    const form = new FormData()
    form.set('file', new File([new Uint8Array([1, 2, 3])], 'a.pdf', { type: 'application/pdf' }))
    form.set('kind', 'slides')
    const res = await app.request('/api/lectures/lec-1/documents', { method: 'POST', headers: as(teacher), body: form })
    expect(res.status).toBe(201)
    const body = await res.text()
    expect(body).toContain('"id":"doc-1"')
    expect(body).toContain('"chunkCount":7')
    expect(body).not.toContain('secret/key')
    expect(ingestDocument).toHaveBeenCalledWith({ lectureId: 'lec-1', kind: 'slides', filename: 'a.pdf', bytes: new Uint8Array([1, 2, 3]) })

    // The ingestion service rejects a scanned PDF with a 422-carrying error.
    ingestDocument.mockRejectedValueOnce(Object.assign(new Error('This PDF has no text layer.'), { status: 422 }))
    const scanned = await app.request('/api/lectures/lec-1/documents', { method: 'POST', headers: as(teacher), body: form })
    expect(scanned.status).toBe(422)
    expect(await scanned.json()).toMatchObject({ error: 'unreadable', message: 'This PDF has no text layer.' })

    const noFile = await app.request('/api/lectures/lec-1/documents', { method: 'POST', headers: as(teacher), body: new FormData() })
    expect(noFile.status).toBe(400)
    const badKind = new FormData()
    badKind.set('file', new File(['x'], 'a.pdf'))
    badKind.set('kind', 'video')
    expect((await app.request('/api/lectures/lec-1/documents', { method: 'POST', headers: as(teacher), body: badKind })).status).toBe(400)
  })

  it('lists documents without storage keys', async () => {
    const { json, store } = setup()
    await store.createDocument({ lectureId: 'lec-1', kind: 'exam', filename: 'e.pdf', storageKey: 'secret/key', status: 'ready', meta: { questions: [] } })
    const res = await json(teacher, 'GET', '/api/lectures/lec-1/documents')
    const text = await res.text()
    expect(text).toContain('e.pdf')
    expect(text).not.toContain('secret/key')
  })

  it('suppresses readiness counts below MIN_GROUP (3) and never exposes per-student data', async () => {
    const { json, store } = setup({ extraUsers: [kim] })
    // 0, 1, and 2 active students must all be withheld identically with zero per-student fields.
    for (const active of [[], [alex], [alex, sam]]) {
      for (const u of active) {
        await store.saveStudentOverlay(u.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'consolidated', tangent: 'consolidated' } })
      }
      const res = await json(teacher, 'GET', '/api/lectures/lec-1/readiness')
      expect(res.status).toBe(200)
      const text = await res.text()
      const r = JSON.parse(text) as LectureReadiness
      expect(r.hidden).toBe(true)
      expect(r.summary).toEqual({ students: null, ready: null })
      expect(r.nodes.every((n) => n.hidden && n.counts === null && n.answered === null && n.correct === null)).toBe(true)
      expect(r).not.toHaveProperty('students')
      expect(text).not.toMatch(/student-alex|student-sam|student-kim|"Alex"|"Sam"|"Kim"|studentId|studentName|nodeStates/)
    }
  })

  it('enforces small-cell and complement suppression on summary.ready, nodes[].counts, and nodes[].correct, gating overlays and answers independently', async () => {
    const { json, store, newSession } = setup({ extraUsers: [kim, zoe] })
    // zoe never works on this lecture initially: must NOT count toward roster.
    // 3 active students: 1/3 ready (alex only); limits = 1/1/1 split; functions = 1 introduced + 2 upcoming; tangent = 3/3 consolidated.
    await store.saveStudentOverlay(alex.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'consolidated', tangent: 'consolidated', functions: 'introduced' } })
    await store.saveStudentOverlay(sam.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'struggling', tangent: 'consolidated' } })
    await store.saveStudentOverlay(kim.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'introduced', tangent: 'consolidated' } })

    const saveAns = async (u: User, nodeId: string, toolUseId: string, correct: boolean) => {
      const { session } = await newSession(u)
      await store.saveAnswerWithResult(
        { sessionId: session.id, studentId: u.id, lectureId: 'lec-1', nodeId, toolUseId, mode: 'visual', questionKind: 'ask_check', correct, confidence: 70, dontKnow: false, studentText: null, meta: {} },
        { sessionId: session.id, role: 'user', mode: 'visual', modelId: null, content: [], uiPayload: null, status: 'ok' },
      )
    }
    // 2 distinct students answer on `limits` -> answered stays null.
    await saveAns(alex, 'limits', 't1', true)
    await saveAns(alex, 'limits', 't2', false)
    await saveAns(sam, 'limits', 't3', true)

    const three = (await (await json(teacher, 'GET', '/api/lectures/lec-1/readiness')).json()) as LectureReadiness
    expect(three.hidden).toBe(false)
    // 1/3 ready (complement 2/3): both in {1, 2} -> ready suppressed.
    expect(three.summary).toEqual({ students: 3, ready: null })
    // 1/1/1 state split fails noSmallBand, and < 3 students answered -> both null, so hidden: true.
    expect(three.nodes.find((n) => n.nodeId === 'limits')).toMatchObject({
      hidden: true,
      counts: null,
      answered: null,
      correct: null,
    })
    // 1 introduced + 2 upcoming -> fails noSmallBand -> withheld.
    expect(three.nodes.find((n) => n.nodeId === 'functions')).toMatchObject({
      hidden: true,
      counts: null,
      answered: null,
      correct: null,
    })
    // 3/3 consolidated (all buckets 0 or >= 3) -> counts visible, answers still null.
    expect(three.nodes.find((n) => n.nodeId === 'tangent')).toMatchObject({
      hidden: false,
      counts: { consolidated: 3, introduced: 0, struggling: 0, upcoming: 0 },
      answered: null,
      correct: null,
    })

    // 3rd distinct student answers on `limits`: answered becomes visible independently of the withheld 1/1/1 counts
    // (hidden becomes false), while `correct` stays null because only 1 distinct student (`alex`) got an answer wrong.
    await saveAns(kim, 'limits', 't4', true)
    const after3Ans = (await (await json(teacher, 'GET', '/api/lectures/lec-1/readiness')).json()) as LectureReadiness
    expect(after3Ans.nodes.find((n) => n.nodeId === 'limits')).toMatchObject({
      hidden: false,
      counts: null,
      answered: 4,
      correct: null,
    })

    // Once 3 distinct students also have a wrong answer (studentsCorrect=3, studentsNotCorrect=3), `correct` is safe to show.
    await saveAns(sam, 'limits', 't5', false)
    await saveAns(kim, 'limits', 't6', false)
    const afterSafeCorrect = (await (await json(teacher, 'GET', '/api/lectures/lec-1/readiness')).json()) as LectureReadiness
    expect(afterSafeCorrect.nodes.find((n) => n.nodeId === 'limits')).toMatchObject({
      hidden: false,
      counts: null,
      answered: 6,
      correct: 3,
    })

    // 4th active student (`zoe`) joins without consolidating key concepts, while alex/sam/kim consolidate both key concepts:
    // 3/4 ready (complement 1) -> ready suppressed; `tangent` has 3 consolidated + 1 upcoming -> counts suppressed.
    await store.saveStudentOverlay(sam.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'consolidated', tangent: 'consolidated' } })
    await store.saveStudentOverlay(kim.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'consolidated', tangent: 'consolidated' } })
    await store.saveStudentOverlay(zoe.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'introduced' } })
    const res4 = await json(teacher, 'GET', '/api/lectures/lec-1/readiness')
    const text4 = await res4.text()
    const four = JSON.parse(text4) as LectureReadiness
    expect(four).not.toHaveProperty('students')
    expect(text4).not.toMatch(/student-alex|student-sam|student-kim|student-zoe|"Alex"|"Sam"|"Kim"|"Zoe"|studentId|studentName|nodeStates/)
    expect(four.summary).toEqual({ students: 4, ready: null })
    expect(four.nodes.find((n) => n.nodeId === 'tangent')).toMatchObject({
      hidden: true,
      counts: null,
      answered: null,
      correct: null,
    })
  })

  it('shows readiness summary.ready and nodes[].counts for clean >= 3 splits (0/3, 3/3, 3/6 and 3+3 node split)', async () => {
    const mia: User = { id: 'student-mia', role: 'student', name: 'Mia', profile: {} }
    const leo: User = { id: 'student-leo', role: 'student', name: 'Leo', profile: {} }
    const { json, store, newSession } = setup({ extraUsers: [kim, zoe, mia, leo] })

    // 0/3 ready: all 3 students are introduced on limits & tangent -> 0/3 ready and 3/3 introduced visible.
    for (const u of [alex, sam, kim]) {
      await store.saveStudentOverlay(u.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'introduced', tangent: 'introduced' } })
    }
    const zeroOfThree = (await (await json(teacher, 'GET', '/api/lectures/lec-1/readiness')).json()) as LectureReadiness
    expect(zeroOfThree.summary).toEqual({ students: 3, ready: 0 })
    expect(zeroOfThree.nodes.find((n) => n.nodeId === 'limits')).toMatchObject({
      hidden: false,
      counts: { consolidated: 0, introduced: 3, struggling: 0, upcoming: 0 },
    })

    // 3/3 ready + 3/3 all-correct answers on `limits`.
    for (const u of [alex, sam, kim]) {
      await store.saveStudentOverlay(u.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'consolidated', tangent: 'consolidated' } })
      const { session } = await newSession(u)
      await store.saveAnswerWithResult(
        { sessionId: session.id, studentId: u.id, lectureId: 'lec-1', nodeId: 'limits', toolUseId: `ok-${u.id}`, mode: 'visual', questionKind: 'ask_check', correct: true, confidence: 80, dontKnow: false, studentText: null, meta: {} },
        { sessionId: session.id, role: 'user', mode: 'visual', modelId: null, content: [], uiPayload: null, status: 'ok' },
      )
    }
    const threeOfThree = (await (await json(teacher, 'GET', '/api/lectures/lec-1/readiness')).json()) as LectureReadiness
    expect(threeOfThree.summary).toEqual({ students: 3, ready: 3 })
    expect(threeOfThree.nodes.find((n) => n.nodeId === 'limits')).toMatchObject({
      hidden: false,
      counts: { consolidated: 3, introduced: 0, struggling: 0, upcoming: 0 },
      answered: 3,
      correct: 3,
    })

    // 3/6 ready + 3 consolidated / 3 introduced split on `limits` -> both summary.ready and node counts visible.
    for (const u of [zoe, mia, leo]) {
      await store.saveStudentOverlay(u.id, 'lec-1', { addedNodes: [], nodeStates: { limits: 'introduced', tangent: 'introduced' } })
    }
    const threeOfSix = (await (await json(teacher, 'GET', '/api/lectures/lec-1/readiness')).json()) as LectureReadiness
    expect(threeOfSix.summary).toEqual({ students: 6, ready: 3 })
    expect(threeOfSix.nodes.find((n) => n.nodeId === 'limits')).toMatchObject({
      hidden: false,
      counts: { consolidated: 3, introduced: 3, struggling: 0, upcoming: 0 },
      answered: 3,
      correct: 3,
    })
  })
})
