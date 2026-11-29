/**
 * Public-demo access control: the signed cookie, the gate, per-visitor sandboxes, teacher read-only, the turn limits and
 * the bounded model queue. The API runs on the seeded in-memory store with a fake `runTurn` (no model, no Postgres).
 */
import { describe, expect, it, vi } from 'vitest'
import { COOKIE_NAME, allowedUserIds, clientIp, readinessRoster, sandboxId, signToken, verifyToken, type AccessOptions, trustedProxy } from '../server/access'
import type { RunTurn, RunTurnDeps } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import type { DataStore } from '../server/db/ports'
import { createLimiter, createLimits } from '../server/limits'
import { env } from '../server/env'
import { createSeededMemoryStore, DEMO_NODES, DEMO_EDGES, SEED_IDS } from '../server/db/seed'
import { bedrockModelFn, createSemaphore, ModelQueueFullError, type StreamingClient } from '../server/llm/client'
import { AskSocraticAnswerSchema, TurnInputSchema } from '../shared/core'
import type { LectureReadiness } from '../shared/readiness'
import { clearSuggestionCache, setSuggestionWriter } from '../server/socratic/suggestion'

const SECRET = 's'.repeat(32)
const BIG = { visitorTurnsPerMin: 1000, visitorTurnsPerDay: 1000, sessionTurns: 1000, ipTurnsPerMin: 1000, ipTurnsPerDay: 1000, enterFailuresPer15Min: 1000, sandboxesPerHour: 1000 }

type Limits = typeof BIG
interface SetupOptions {
  limits?: Partial<Limits>
  gate?: boolean
  access?: Partial<AccessOptions>
  modelQueueFull?: () => boolean
  store?: DataStore
}

async function setup(opts: SetupOptions = {}) {
  const store = opts.store ?? (await createSeededMemoryStore())
  const logs: Array<Record<string, unknown>> = []
  const clock = { t: Date.now() }
  const ingest = vi.fn(async () => ({ document: { id: 'd', lectureId: SEED_IDS.lecture, kind: 'slides' as const, filename: 'f.pdf', storageKey: 'k', status: 'ready' as const, meta: {}, createdAt: '' }, chunkCount: 1 }))
  const turns = vi.fn()
  const priorities: Array<boolean | undefined> = []
  const runTurn: RunTurn = async (_deps, args) => {
    turns(args.userId)
    priorities.push(args.priority)
    args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'visual' })
    args.emit({ type: 'turn_end', messageId: 'm' })
  }
  const access: AccessOptions = {
    demoCode: opts.gate === false ? '' : 'demo-code',
    presenterCode: 'presenter-code',
    cookieSecret: SECRET,
    limits: { ...BIG, ...opts.limits },
    trustProxy: () => true,
    now: () => clock.t,
    log: (e) => logs.push(e),
    modelQueueFull: opts.modelQueueFull,
    ...opts.access,
  }
  const app = createApp(
    {
      store,
      runTurn,
      ingestDocument: ingest,
      turnDeps: { model: () => Promise.reject(new Error('no model in tests')), modelId: 'fake', modes: {} as RunTurnDeps['modes'] },
      info: { model: 'fake', provider: 'fake' },
    },
    access,
  )

  const enter = (code: string, init: { ip?: string; cookie?: string; headers?: Record<string, string> } = {}) =>
    app.request('/api/demo/enter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Real-IP': init.ip ?? '10.1.1.1', ...(init.cookie && { Cookie: init.cookie }), ...init.headers },
      body: JSON.stringify({ code }),
    })
  const cookieOf = (res: Response) => /(vitruvian_demo=[^;]+)/.exec(res.headers.get('set-cookie') ?? '')?.[1] ?? ''
  /** A visitor who entered with `code` from `ip`: their cookie plus request helpers. */
  const visit = async (code = 'demo-code', ip = '10.1.1.1') => {
    const res = await enter(code, { ip })
    expect(res.status).toBe(200)
    const cookie = cookieOf(res)
    const payload = verifyToken(cookie.split('=')[1], SECRET)!
    const req = (userId: string | null, method: string, path: string, body?: unknown) =>
      app.request(path, {
        method,
        headers: { Cookie: cookie, 'X-Real-IP': ip, 'Content-Type': 'application/json', ...(userId && { 'X-User-Id': userId }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    const session = async (userId: string) => ((await (await req(userId, 'POST', '/api/sessions', { lectureId: SEED_IDS.lecture })).json()) as { session: { id: string } }).session.id
    const turn = (userId: string, sessionId: string, body: unknown = { type: 'text', text: 'hi' }) => req(userId, 'POST', `/api/sessions/${sessionId}/turn`, body)
    return { cookie, vid: payload.vid, tier: payload.tier, req, session, turn, alex: sandboxId(payload.vid, 'alex'), sam: sandboxId(payload.vid, 'sam') }
  }
  return { app, store, logs, clock, ingest, turns, priorities, enter, cookieOf, visit }
}

describe('proxy trust', () => {
  it('believes X-Real-IP only from loopback or a listed proxy address, not from any private peer', () => {
    const trust = trustedProxy(['172.30.0.10'])
    expect(trust('172.30.0.10')).toBe(true)
    expect(trust('::ffff:172.30.0.10')).toBe(true)
    expect(trust('127.0.0.1')).toBe(true)
    expect(trust('::1')).toBe(true)
    expect(trust('172.30.0.11')).toBe(false)
    expect(trust('10.0.0.5')).toBe(false)
    expect(trust('192.168.1.20')).toBe(false)
    expect(trust(undefined)).toBe(false)
    expect(trustedProxy([])('172.30.0.10')).toBe(false)
  })
})

describe('the signed cookie', () => {
  const payload = { vid: 'v1', tier: 'demo' as const, exp: Math.floor(Date.now() / 1000) + 600 }

  it('round-trips a signed payload', () => {
    expect(verifyToken(signToken(payload, SECRET), SECRET)).toEqual(payload)
  })

  it('rejects a tampered payload (tier changed, signature kept)', () => {
    const [, sig] = signToken(payload, SECRET).split('.')
    const forged = Buffer.from(JSON.stringify({ ...payload, tier: 'presenter' })).toString('base64url')
    expect(verifyToken(`${forged}.${sig}`, SECRET)).toBeNull()
  })

  it('rejects another key, an expired token and malformed input without throwing', () => {
    expect(verifyToken(signToken(payload, SECRET), 'x'.repeat(32))).toBeNull()
    expect(verifyToken(signToken({ ...payload, exp: 10 }, SECRET), SECRET, 11)).toBeNull()
    for (const bad of [undefined, '', 'abc', 'a.b.c', '.', 'bm90anNvbg.AAAA']) expect(verifyToken(bad, SECRET)).toBeNull()
  })

  it('the HTTP gate answers 401 to a tampered cookie and logs it', async () => {
    const { app, visit, logs } = await setup()
    const v = await visit()
    const [body, sig] = v.cookie.split('=')[1]!.split('.')
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body!, 'base64url').toString()), tier: 'presenter' })).toString('base64url')
    const res = await app.request('/api/users', { headers: { Cookie: `${COOKIE_NAME}=${forged}.${sig}` } })
    expect(res.status).toBe(401)
    expect(logs).toContainEqual(expect.objectContaining({ event: 'auth_rejected', reason: 'bad_or_expired_cookie' }))
  })
})

describe('the gate', () => {
  it('is off without DEMO_CODE: no cookie needed, the persona list is public and complete', async () => {
    const { app } = await setup({ gate: false })
    const users = (await (await app.request('/api/users')).json()) as { users: Array<{ id: string }>; demo: unknown }
    expect(users.users.map((u) => u.id)).toEqual(expect.arrayContaining([SEED_IDS.teacher, SEED_IDS.alex, SEED_IDS.sam]))
    expect(users.demo).toBeNull()
    expect((await app.request('/api/courses', { headers: { 'X-User-Id': SEED_IDS.alex } })).status).toBe(200)
    expect((await app.request('/api/demo/enter', { method: 'POST', body: '{}' })).status).toBe(200)
  })

  it('is on with DEMO_CODE: no cookie is a 401 everywhere but /api/health and /api/demo/*', async () => {
    const { app } = await setup()
    for (const path of ['/api/users', '/api/courses']) {
      const res = await app.request(path, { headers: { 'X-User-Id': SEED_IDS.alex } })
      expect(res.status).toBe(401)
      expect(((await res.json()) as { error: string }).error).toBe('demo_access_required')
    }
    expect((await app.request('/api/health')).status).toBe(200)
  })

  it('a wrong code is a 401, is logged without the code and sets no cookie', async () => {
    const { enter, logs } = await setup()
    const res = await enter('guess-123')
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(logs).toContainEqual(expect.objectContaining({ event: 'demo_enter_failed', ip: '10.1.1.1' }))
    expect(JSON.stringify(logs)).not.toContain('guess-123')
  })

  it('the right code sets an HttpOnly, SameSite=Lax, 24 h cookie, Secure only behind https, and logs entry ok', async () => {
    const { enter, logs } = await setup()
    const plain = (await enter('demo-code')).headers.get('set-cookie')!
    expect(plain).toMatch(/HttpOnly/i)
    expect(plain).toMatch(/SameSite=Lax/i)
    expect(plain).toMatch(/Max-Age=86400/)
    expect(plain).not.toMatch(/Secure/i)
    const https = (await enter('demo-code', { headers: { 'X-Forwarded-Proto': 'https' } })).headers.get('set-cookie')!
    expect(https).toMatch(/Secure/i)
    expect(logs).toContainEqual(expect.objectContaining({ event: 'demo_enter_ok', tier: 'demo' }))
    expect(JSON.stringify(logs)).not.toContain('demo-code')
  })

  it('the presenter code gives the presenter tier; logout clears the cookie', async () => {
    const { app, visit } = await setup()
    expect((await visit('presenter-code')).tier).toBe('presenter')
    const res = await app.request('/api/demo/logout', { method: 'POST' })
    expect(res.headers.get('set-cookie')).toMatch(/vitruvian_demo=;/)
  })
})

describe('sandbox isolation', () => {
  it('lists only the visitor\'s teacher and own two students, and refuses ids outside that set', async () => {
    const { visit } = await setup()
    const a = await visit()
    const b = await visit()
    const list = async (v: typeof a) => ((await (await v.req(null, 'GET', '/api/users')).json()) as { users: Array<{ id: string }>; demo: { tier: string } })
    expect((await list(a)).users.map((u) => u.id).sort()).toEqual([a.alex, a.sam, SEED_IDS.teacher].sort())
    expect((await list(a)).demo.tier).toBe('demo')
    for (const foreign of [b.alex, SEED_IDS.alex, SEED_IDS.sam]) {
      const res = await a.req(foreign, 'GET', '/api/courses')
      expect(res.status, foreign).toBe(403)
    }
    expect((await a.req(a.alex, 'GET', '/api/courses')).status).toBe(200)
    expect((await a.req(SEED_IDS.teacher, 'GET', '/api/courses')).status).toBe(200)
  })

  it('gives each visitor their own sessions; one cannot read the other\'s', async () => {
    const { visit } = await setup()
    const a = await visit()
    const b = await visit()
    const sa = await a.session(a.alex)
    const sb = await b.session(b.alex)
    expect(sa).not.toBe(sb)
    expect((await a.req(a.alex, 'GET', `/api/sessions/${sa}`)).status).toBe(200)
    expect((await b.req(b.alex, 'GET', `/api/sessions/${sa}`)).status).toBe(403)
  })

  it('isolates each visitor to their own students in readiness (demo) or the canonical ones (presenter) and withholds < 3', async () => {
    const { visit, store } = await setup()
    const a = await visit()
    const b = await visit()
    const p = await visit('presenter-code')
    // 6 total students active across sandboxes + canonical; each visitor sees only their own 2 (< MIN_GROUP = 3).
    for (const id of [a.alex, a.sam, b.alex, b.sam, SEED_IDS.alex, SEED_IDS.sam]) {
      await store.saveStudentOverlay(id, SEED_IDS.lecture, { addedNodes: [], nodeStates: { [DEMO_NODES[0]!.id]: 'consolidated' } })
    }
    const users = await store.listUsers()
    expect(readinessRoster(users, { vid: a.vid, tier: 'demo' }).map((u) => u.id).sort()).toEqual([a.alex, a.sam].sort())
    expect(readinessRoster(users, { vid: b.vid, tier: 'demo' }).map((u) => u.id).sort()).toEqual([b.alex, b.sam].sort())
    expect(readinessRoster(users, { vid: p.vid, tier: 'presenter' }).map((u) => u.id).sort()).toEqual([SEED_IDS.alex, SEED_IDS.sam].sort())
    // If readiness leaked across sandboxes, 6 active students (>= 3) would expose counts. Because each visitor is
    // scoped to their own 2 students, every visitor receives a withheld class-level response with no `students` key.
    for (const v of [a, b, p]) {
      const res = await v.req(SEED_IDS.teacher, 'GET', `/api/lectures/${SEED_IDS.lecture}/readiness?cohort=students`)
      expect(res.status).toBe(200)
      const body = (await res.json()) as LectureReadiness
      expect(body.hidden).toBe(true)
      expect(body.summary).toEqual({ students: null, ready: null })
      expect(body).not.toHaveProperty('students')
    }
  })

  it('seeds the struggling sandbox student with the known-slip notes and the strong one without', async () => {
    const { visit, store } = await setup()
    const v = await visit()
    const sam = await store.listConceptNotes(SEED_IDS.course, v.sam)
    const alex = await store.listConceptNotes(SEED_IDS.course, v.alex)
    expect(sam).toHaveLength(4)
    expect(sam.every((n) => n.markdown.includes('Known slip'))).toBe(true)
    expect(alex).toHaveLength(4)
    expect(alex.some((n) => n.markdown.includes('Known slip'))).toBe(false)
  })

  it('shows a sandbox student all four courses with their lectures and each new lecture\'s roadmap, all concepts upcoming', async () => {
    const { visit } = await setup()
    const v = await visit()
    const res = await v.req(v.sam, 'GET', '/api/courses')
    expect(res.status).toBe(200)
    const { courses } = (await res.json()) as { courses: Array<{ id: string; lectures: unknown[] }> }
    expect(courses.map((c) => [c.id, c.lectures.length])).toEqual([
      [SEED_IDS.course, 2],
      ['course-linalg', 3],
      ['course-physics', 2],
      ['course-methods', 3],
    ])
    const rm = await v.req(v.sam, 'GET', '/api/lectures/lecture-linalg-1/roadmap')
    expect(rm.status).toBe(200)
    const body = (await rm.json()) as { status: string; roadmap: { nodes: Array<{ id: string; state: string }> } }
    expect(body.status).toBe('published')
    expect(body.roadmap.nodes).toHaveLength(5)
    expect(body.roadmap.nodes.every((n) => n.state === 'upcoming')).toBe(true)
  })

  it('gives the sandbox students their notes outside pre-calculus, with Sam ahead of Alex', async () => {
    const { visit, store } = await setup()
    const v = await visit()
    const count = async (student: string, course: string) => (await store.listConceptNotes(course, student)).length
    for (const course of ['course-linalg', 'course-physics', 'course-methods']) {
      expect(await count(v.sam, course), course).toBeGreaterThan(0)
    }
    expect(await count(v.sam, 'course-methods')).toBeGreaterThan(await count(v.alex, 'course-methods'))
    expect(await count(v.sam, 'course-linalg')).toBe(3)
    const samIntegration = (await store.listConceptNotes('course-methods', v.sam)).find((n) => n.slug === 'basic-integration')
    expect(samIntegration?.requires).toContain('limits-intuition')
  })

  it('Reset demo gives the same tier a fresh visitor id and an empty sandbox', async () => {
    const { visit, app, cookieOf } = await setup()
    const a = await visit()
    const old = await a.session(a.alex)
    const res = await app.request('/api/demo/reset', { method: 'POST', headers: { Cookie: a.cookie, 'X-Real-IP': '10.1.1.1' } })
    expect(res.status).toBe(200)
    const fresh = verifyToken(cookieOf(res).split('=')[1], SECRET)!
    expect(fresh.vid).not.toBe(a.vid)
    expect(fresh.tier).toBe('demo')
    const resetReq = await app.request('/api/sessions', {
      method: 'POST',
      headers: { Cookie: cookieOf(res), 'X-User-Id': sandboxId(fresh.vid, 'alex'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ lectureId: SEED_IDS.lecture }),
    })
    expect(((await resetReq.json()) as { session: { id: string } }).session.id).not.toBe(old)
    expect((await app.request('/api/demo/reset', { method: 'POST' })).status).toBe(401)
  })

  it('allowedUserIds: the presenter acts as the canonical users', () => {
    expect(allowedUserIds({ vid: 'x', tier: 'presenter' })).toEqual([SEED_IDS.teacher, SEED_IDS.alex, SEED_IDS.sam])
  })
})

describe('teacher read-only', () => {
  const upload = () => {
    const form = new FormData()
    form.set('file', new File(['hello'], 'notes.txt', { type: 'text/plain' }))
    form.set('kind', 'slides')
    return form
  }
  const post = (v: { cookie: string }, app: Awaited<ReturnType<typeof setup>>['app'], path: string, body: string | FormData, json = false) =>
    app.request(path, { method: 'POST', headers: { Cookie: v.cookie, 'X-User-Id': SEED_IDS.teacher, ...(json && { 'Content-Type': 'application/json' }) }, body })

  it('blocks upload, publish and teacher-roadmap turns for the demo tier (403 demo_read_only) and logs it', async () => {
    const { app, visit, ingest, logs, store } = await setup()
    const v = await visit()
    const up = await post(v, app, `/api/lectures/${SEED_IDS.lecture}/documents`, upload())
    expect(up.status).toBe(403)
    expect(((await up.json()) as { error: string }).error).toBe('demo_read_only')
    expect(ingest).not.toHaveBeenCalled()
    const pub = await post(v, app, `/api/lectures/${SEED_IDS.lecture}/roadmap/publish`, JSON.stringify({ nodes: DEMO_NODES, edges: DEMO_EDGES }), true)
    expect(pub.status).toBe(403)
    // A teacher conversation exists only when the presenter made one; the demo tier may not even create one (below).
    const sid = await (await visit('presenter-code')).session(SEED_IDS.teacher)
    const turn = await v.turn(SEED_IDS.teacher, sid)
    expect(turn.status).toBe(403)
    expect(((await turn.json()) as { error: string }).error).toBe('demo_read_only')
    expect(logs.filter((l) => l.event === 'teacher_write_blocked')).toHaveLength(3)
    expect((await store.getRoadmap(SEED_IDS.lecture, 'published'))?.version).toBe(1)
  })

  it('lets the presenter tier upload, publish and run teacher turns', async () => {
    const { app, visit, ingest } = await setup()
    const p = await visit('presenter-code')
    expect((await post(p, app, `/api/lectures/${SEED_IDS.lecture}/documents`, upload())).status).toBe(201)
    expect(ingest).toHaveBeenCalledOnce()
    expect((await post(p, app, `/api/lectures/${SEED_IDS.lecture}/roadmap/publish`, JSON.stringify({ nodes: DEMO_NODES, edges: DEMO_EDGES }), true)).status).toBe(200)
    const sid = await p.session(SEED_IDS.teacher)
    expect((await p.turn(SEED_IDS.teacher, sid)).status).toBe(200)
  })

  it('blocks the demo tier from uploading an exam (the model-calling upload) and from replacing its extracted questions', async () => {
    const { app, visit, ingest } = await setup()
    const v = await visit()
    const form = new FormData()
    form.set('file', new File(['%PDF-'], 'exam.pdf', { type: 'application/pdf' }))
    form.set('kind', 'exam')
    const up = await post(v, app, `/api/lectures/${SEED_IDS.lecture}/documents`, form)
    expect(up.status).toBe(403)
    expect(((await up.json()) as { error: string }).error).toBe('demo_read_only')
    expect(ingest).not.toHaveBeenCalled()
    const put = await app.request(`/api/lectures/${SEED_IDS.lecture}/documents/any/questions`, {
      method: 'PUT',
      headers: { Cookie: v.cookie, 'X-User-Id': SEED_IDS.teacher, 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions: [] }),
    })
    expect(put.status).toBe(403)
    expect(((await put.json()) as { error: string }).error).toBe('demo_read_only')
  })

  describe('the Socratic report suggestion (one live model call)', () => {
    const url = `/api/lectures/${SEED_IDS.lecture}/socratic-report/questions/fg-1/suggestion`
    const stub = () => {
      setSuggestionWriter(async () => ({ reviseConcepts: ['a'], adaptLesson: 'Start with a counterexample.', slideHint: null }))
      clearSuggestionCache()
    }
    const done = () => {
      setSuggestionWriter(null)
      clearSuggestionCache()
    }

    it('is open to the demo tier on the simulated report, and answers 429 once the visitor burst limit is used', async () => {
      stub()
      try {
        const { visit, logs } = await setup({ limits: { visitorTurnsPerMin: 2 } })
        const v = await visit()
        expect((await v.req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
        expect((await v.req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
        const third = await v.req(SEED_IDS.teacher, 'POST', url)
        expect(third.status).toBe(429)
        expect(third.headers.get('retry-after')).toBeTruthy()
        expect(logs.some((l) => l.event === 'rate_limited' && l.scope === 'visitor_min')).toBe(true)
      } finally {
        done()
      }
    })

    it('is limited per IP, and one visitor using up their allowance does not touch another', async () => {
      stub()
      try {
        const { visit } = await setup({ limits: { ipTurnsPerMin: 2 } })
        const a = await visit('demo-code', '5.5.5.5')
        const b = await visit('demo-code', '5.5.5.5')
        const other = await visit('demo-code', '6.6.6.6')
        expect((await a.req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
        expect((await b.req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
        expect((await a.req(SEED_IDS.teacher, 'POST', url)).status).toBe(429)
        expect((await other.req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
      } finally {
        done()
      }
    })

    it("does not count a student's call (the route answers 403) against the allowance", async () => {
      stub()
      try {
        const { visit } = await setup({ limits: { visitorTurnsPerMin: 1 } })
        const v = await visit()
        for (let i = 0; i < 3; i++) expect((await v.req(v.alex, 'POST', url)).status).toBe(403)
        expect((await v.req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
      } finally {
        done()
      }
    })

    it('is refused with 503 while the model queue is full, except for the presenter', async () => {
      stub()
      try {
        const { visit } = await setup({ modelQueueFull: () => true })
        const v = await visit()
        const res = await v.req(SEED_IDS.teacher, 'POST', url)
        expect(res.status).toBe(503)
        expect(res.headers.get('retry-after')).toBeTruthy()
        expect((await (await visit('presenter-code')).req(SEED_IDS.teacher, 'POST', url)).status).toBe(200)
      } finally {
        done()
      }
    })
  })

  it('counts a presenter upload against the visitor burst limit, so exam extraction cannot be spammed', async () => {
    const { app, visit, ingest, logs } = await setup({ limits: { visitorTurnsPerMin: 2 } })
    const p = await visit('presenter-code')
    const exam = () => {
      const form = new FormData()
      form.set('file', new File(['%PDF-'], 'exam.pdf', { type: 'application/pdf' }))
      form.set('kind', 'exam')
      return form
    }
    const path = `/api/lectures/${SEED_IDS.lecture}/documents`
    expect((await post(p, app, path, exam())).status).toBe(201)
    expect((await post(p, app, path, exam())).status).toBe(201)
    const third = await post(p, app, path, exam())
    expect(third.status).toBe(429)
    expect(third.headers.get('retry-after')).toBeTruthy()
    expect(ingest).toHaveBeenCalledTimes(2)
    expect(logs.some((l) => l.event === 'rate_limited' && l.scope === 'visitor_min')).toBe(true)
  })

  it('still lets the demo teacher read (documents list, readiness)', async () => {
    const { visit } = await setup()
    const v = await visit()
    expect((await v.req(SEED_IDS.teacher, 'GET', `/api/lectures/${SEED_IDS.lecture}/documents`)).status).toBe(200)
  })
})

describe('turn limits', () => {
  it('limits a visitor to N turns a minute, then frees them when the window passes', async () => {
    const { visit, clock, logs, turns } = await setup({ limits: { visitorTurnsPerMin: 2 } })
    const v = await visit()
    const s = await v.session(v.alex)
    expect((await v.turn(v.alex, s)).status).toBe(200)
    expect((await v.turn(v.alex, s)).status).toBe(200)
    const third = await v.turn(v.alex, s)
    expect(third.status).toBe(429)
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(((await third.json()) as { error: string; retryAfterSec: number }).error).toBe('rate_limited')
    expect(turns).toHaveBeenCalledTimes(2)
    expect(logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'visitor_min' }))
    clock.t += 61_000
    expect((await v.turn(v.alex, s)).status).toBe(200)
  })

  it('limits a visitor to N turns a day', async () => {
    const { visit, clock, logs } = await setup({ limits: { visitorTurnsPerDay: 3 } })
    const v = await visit()
    const s = await v.session(v.alex)
    for (let i = 0; i < 3; i++) {
      expect((await v.turn(v.alex, s)).status).toBe(200)
      clock.t += 61_000
    }
    expect((await v.turn(v.alex, s)).status).toBe(429)
    expect(logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'visitor_day' }))
  })

  it('caps the turns of one session, and a fresh session of the same visitor starts at zero', async () => {
    const { visit, logs } = await setup({ limits: { sessionTurns: 2 } })
    const v = await visit()
    const s = await v.session(v.alex)
    await v.turn(v.alex, s)
    await v.turn(v.alex, s)
    const res = await v.turn(v.alex, s)
    expect(res.status).toBe(429)
    expect(((await res.json()) as { message: string }).message).toMatch(/Reset demo/)
    expect(res.headers.get('retry-after')).toBeNull()
    expect(logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'session' }))
    const other = await v.session(v.sam)
    expect((await v.turn(v.sam, other)).status).toBe(200)
  })

  it('limits an IP across visitors per minute and per day', async () => {
    const minute = await setup({ limits: { ipTurnsPerMin: 2 } })
    const [a, b] = [await minute.visit('demo-code', '10.2.2.2'), await minute.visit('demo-code', '10.2.2.2')]
    expect((await a.turn(a.alex, await a.session(a.alex))).status).toBe(200)
    expect((await b.turn(b.alex, await b.session(b.alex))).status).toBe(200)
    expect((await a.turn(a.alex, await a.session(a.alex))).status).toBe(429)
    expect(minute.logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'ip_min' }))
    const elsewhere = await minute.visit('demo-code', '10.9.9.9')
    expect((await elsewhere.turn(elsewhere.alex, await elsewhere.session(elsewhere.alex))).status).toBe(200)

    const day = await setup({ limits: { ipTurnsPerDay: 2 } })
    const c = await day.visit()
    const s = await c.session(c.alex)
    await c.turn(c.alex, s)
    day.clock.t += 61_000
    await c.turn(c.alex, s)
    day.clock.t += 61_000
    expect((await c.turn(c.alex, s)).status).toBe(429)
    expect(day.logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'ip_day' }))
  })

  it('the presenter is exempt from the session, daily and IP limits but not the visitor burst limit', async () => {
    const { visit } = await setup({ limits: { sessionTurns: 1, ipTurnsPerMin: 1, visitorTurnsPerDay: 1, visitorTurnsPerMin: 3 } })
    const p = await visit('presenter-code')
    const s = await p.session(SEED_IDS.alex)
    for (let i = 0; i < 3; i++) expect((await p.turn(SEED_IDS.alex, s)).status).toBe(200)
    expect((await p.turn(SEED_IDS.alex, s)).status).toBe(429)
  })

  it('does not count a turn for a session the caller does not own, or an invalid request', async () => {
    const { visit, turns } = await setup({ limits: { sessionTurns: 1 } })
    const a = await visit()
    const b = await visit()
    const sa = await a.session(a.alex)
    expect((await b.turn(b.alex, sa)).status).toBe(403)
    expect((await a.turn(a.alex, sa)).status).toBe(200)
    expect(turns).toHaveBeenCalledTimes(1)
  })

  it('blocks an IP after N wrong codes (even for the right code), and frees it after the window', async () => {
    const { enter, clock, logs } = await setup({ limits: { enterFailuresPer15Min: 3 } })
    for (let i = 0; i < 3; i++) expect((await enter('nope', { ip: '10.3.3.3' })).status).toBe(401)
    const blocked = await enter('demo-code', { ip: '10.3.3.3' })
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'enter_failures' }))
    expect((await enter('demo-code', { ip: '10.4.4.4' })).status).toBe(200)
    clock.t += 16 * 60_000
    expect((await enter('demo-code', { ip: '10.3.3.3' })).status).toBe(200)
  })

  it('limits new sandboxes per IP per hour; a visitor who already holds a cookie does not use a new one', async () => {
    const { enter, cookieOf, logs } = await setup({ limits: { sandboxesPerHour: 2 } })
    const first = await enter('demo-code', { ip: '10.5.5.5' })
    await enter('demo-code', { ip: '10.5.5.5' })
    expect((await enter('demo-code', { ip: '10.5.5.5', cookie: cookieOf(first) })).status).toBe(200)
    const third = await enter('demo-code', { ip: '10.5.5.5' })
    expect(third.status).toBe(429)
    expect(logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'sandboxes' }))
    expect((await enter('demo-code', { ip: '10.6.6.6' })).status).toBe(200)
  })

  it('ignores a spoofed X-Real-IP from a peer that is not the proxy', async () => {
    const { enter } = await setup({ limits: { enterFailuresPer15Min: 2 }, access: { trustProxy: () => false } })
    // Different spoofed addresses must still count against the one real (here unknown) address.
    for (const ip of ['1.1.1.1', '2.2.2.2']) expect((await enter('nope', { ip })).status).toBe(401)
    expect((await enter('nope', { ip: '3.3.3.3' })).status).toBe(429)
  })

  it('answers 503 with Retry-After while the model queue is full', async () => {
    let full = false
    const { visit, turns, logs } = await setup({ modelQueueFull: () => full })
    const v = await visit()
    const s = await v.session(v.alex)
    full = true
    const res = await v.turn(v.alex, s)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('5')
    expect(turns).not.toHaveBeenCalled()
    expect(logs).toContainEqual(expect.objectContaining({ event: 'rate_limited', scope: 'model_queue' }))
    full = false
    expect((await v.turn(v.alex, s)).status).toBe(200)
  })
})

describe('client address', () => {
  it('believes X-Real-IP only from a trusted proxy peer', () => {
    const c = { req: { header: (h: string) => (h === 'x-real-ip' ? '9.9.9.9' : undefined) }, env: {} } as never
    expect(clientIp(c)).toBe('unknown') // no socket: not the proxy, header ignored
    expect(clientIp(c, () => true)).toBe('9.9.9.9')
    const socket = { req: { header: () => '9.9.9.9' }, env: { incoming: { socket: { remoteAddress: '::ffff:203.0.113.7' } } } } as never
    expect(clientIp(socket, () => false)).toBe('203.0.113.7') // the socket address, IPv4-mapped form normalised
  })
})

describe('input caps', () => {
  it('caps free text, the thinking fields and the Socratic answer at 2,000 characters', () => {
    const ok = 'x'.repeat(2000)
    const long = 'x'.repeat(2001)
    expect(TurnInputSchema.safeParse({ type: 'text', text: ok }).success).toBe(true)
    expect(TurnInputSchema.safeParse({ type: 'text', text: long }).success).toBe(false)
    const check = (extra: object) => TurnInputSchema.safeParse({ type: 'answer', toolUseId: 't', answer: { dontKnow: false, values: ['a'], confidence: 50, ...extra } }).success
    expect(check({ thinking: ok, thinkingWhileReading: ok })).toBe(true)
    expect(check({ thinking: long })).toBe(false)
    expect(check({ thinkingWhileReading: long })).toBe(false)
    const socratic = (extra: object) => AskSocraticAnswerSchema.safeParse({ dontKnow: false, confidence: 50, text: 'a', ...extra }).success
    expect(socratic({ text: long })).toBe(false)
    expect(socratic({ thinking: long })).toBe(false)
    expect(AskSocraticAnswerSchema.safeParse({ dontKnow: true, thinking: long }).success).toBe(false)
  })

  it('the turn route answers 400 to an over-long text', async () => {
    const { visit } = await setup()
    const v = await visit()
    const s = await v.session(v.alex)
    expect((await v.turn(v.alex, s, { type: 'text', text: 'x'.repeat(2001) })).status).toBe(400)
  })
})

describe('the model-call queue', () => {
  it('refuses a caller beyond the wait queue', async () => {
    const sem = createSemaphore(1, 2)
    const release = await sem.acquire()
    const w1 = sem.acquire()
    const w2 = sem.acquire()
    expect(sem.full).toBe(true)
    await expect(sem.acquire()).rejects.toBeInstanceOf(ModelQueueFullError)
    release()
    ;(await w1)()
    ;(await w2)()
    expect(sem.full).toBe(false)
  })

  it('an aborted waiter leaves the queue, and the slot goes to the next waiter', async () => {
    const sem = createSemaphore(1, 2)
    const release = await sem.acquire()
    const ctl = new AbortController()
    const aborted = sem.acquire(ctl.signal)
    const next = sem.acquire()
    expect(sem.waiting).toBe(2)
    ctl.abort(new Error('client left'))
    await expect(aborted).rejects.toThrow('client left')
    expect(sem.waiting).toBe(1)
    expect(sem.full).toBe(false)
    release()
    ;(await next)()
    expect(sem.waiting).toBe(0)
  })

  it('refuses an already-aborted caller without queueing it', async () => {
    const sem = createSemaphore(1, 2)
    await sem.acquire()
    const ctl = new AbortController()
    ctl.abort()
    await expect(sem.acquire(ctl.signal)).rejects.toBeDefined()
    expect(sem.waiting).toBe(0)
  })

  it('bedrockModelFn reports a full queue and rejects the overflow call with a 503 error', async () => {
    let finish: () => void = () => {}
    const gate = new Promise<void>((r) => (finish = r))
    const client: StreamingClient = {
      messages: {
        stream: () => ({
          on: () => undefined,
          finalMessage: async () => {
            await gate
            return { content: [], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }
          },
        }),
      },
    }
    const fn = bedrockModelFn(client, { concurrency: 1, maxQueue: 1, log: () => undefined })
    const req = { modelId: 'm', system: [], messages: [{ role: 'user' as const, content: 'hi' }], tools: [], maxTokens: 10 }
    const first = fn(req)
    const queued = fn(req)
    expect(fn.queueFull()).toBe(true)
    await expect(fn(req)).rejects.toMatchObject({ status: 503, retryAfterSec: 5 })
    finish()
    await first
    await queued
    expect(fn.queueFull()).toBe(false)
  })
})

describe('review fixes: readiness, teacher sessions, limits', () => {
  it('readiness nodes[] count only the roster answers, not another visitor\'s sandbox', async () => {
    const { visit, store } = await setup()
    const a = await visit()
    const b = await visit()
    const p = await visit('presenter-code')
    const nodeId = DEMO_NODES[0]!.id
    // 4 distinct students across `a` and `p` answer on `nodeId`: without sandbox filtering, `b` would see 4 (>= 3).
    for (const [v, studentId] of [
      [a, a.alex],
      [a, a.sam],
      [p, SEED_IDS.alex],
      [p, SEED_IDS.sam],
    ] as const) {
      const sid = await v.session(studentId)
      await store.saveAnswerWithResult(
        { sessionId: sid, studentId, lectureId: SEED_IDS.lecture, nodeId, toolUseId: `tu-${studentId}`, mode: 'visual', questionKind: 'ask_check', correct: true, confidence: 80, dontKnow: false, studentText: null, meta: {} },
        { sessionId: sid, role: 'user', mode: 'visual', modelId: null, content: [{ type: 'text', text: 'x' }], uiPayload: null, status: 'ok' },
      )
    }
    const readNode = async (v: typeof a) => ((await (await v.req(SEED_IDS.teacher, 'GET', `/api/lectures/${SEED_IDS.lecture}/readiness?cohort=students`)).json()) as LectureReadiness).nodes.find((n) => n.nodeId === nodeId)!
    expect(await readNode(b)).toMatchObject({ hidden: true, counts: null, answered: null, correct: null })
    expect(await readNode(a)).toMatchObject({ hidden: true, counts: null, answered: null, correct: null })
    // With the demo gate off on the same store, all 4 distinct students are visible (>= MIN_GROUP) so counts appear.
    const open = await setup({ gate: false, store })
    const openRes = await open.app.request(`/api/lectures/${SEED_IDS.lecture}/readiness?cohort=students`, { headers: { 'X-User-Id': SEED_IDS.teacher } })
    const openNode = ((await openRes.json()) as LectureReadiness).nodes.find((n) => n.nodeId === nodeId)!
    expect(openNode).toMatchObject({ hidden: false, answered: 4, correct: 4 })
  })

  it('a demo-tier visitor cannot create or read a teacher_roadmap session; the presenter can', async () => {
    const { visit } = await setup()
    const p = await visit('presenter-code')
    const sid = await p.session(SEED_IDS.teacher)
    const v = await visit()
    const create = await v.req(SEED_IDS.teacher, 'POST', '/api/sessions', { lectureId: SEED_IDS.lecture })
    expect(create.status).toBe(403)
    expect(((await create.json()) as { error: string }).error).toBe('demo_read_only')
    const read = await v.req(SEED_IDS.teacher, 'GET', `/api/sessions/${sid}`)
    expect(read.status).toBe(403)
    expect((await p.req(SEED_IDS.teacher, 'GET', `/api/sessions/${sid}`)).status).toBe(200)
  })

  it('per-IP defaults suit a shared venue address', () => {
    expect(env.limits).toMatchObject({ ipTurnsPerMin: 60, ipTurnsPerDay: 1000, sandboxesPerHour: 100, enterFailuresPer15Min: 10, visitorTurnsPerMin: 6, visitorTurnsPerDay: 40, sessionTurns: 30 })
  })

  it('the presenter is admitted while the model queue is full; a demo visitor still gets 503', async () => {
    const { visit } = await setup({ modelQueueFull: () => true })
    const p = await visit('presenter-code')
    const sp = await p.session(SEED_IDS.alex)
    expect((await p.turn(SEED_IDS.alex, sp)).status).toBe(200)
    const v = await visit()
    expect((await v.turn(v.alex, await v.session(v.alex))).status).toBe(503)
  })
})

describe('presenter priority through the model queue', () => {
  it('a presenter turn is run with priority, a demo turn without', async () => {
    const { visit, priorities } = await setup()
    const p = await visit('presenter-code')
    await p.turn(SEED_IDS.alex, await p.session(SEED_IDS.alex))
    const v = await visit()
    await v.turn(v.alex, await v.session(v.alex))
    expect(priorities).toEqual([true, false])
  })

  it('a priority caller queues past the wait cap and is served before the waiters ahead of it', async () => {
    const sem = createSemaphore(1, 1)
    const order: string[] = []
    const first = await sem.acquire()
    const normal = sem.acquire().then((r) => (order.push('normal'), r))
    await expect(sem.acquire()).rejects.toBeInstanceOf(ModelQueueFullError)
    const urgent = sem.acquire(undefined, { priority: true }).then((r) => (order.push('urgent'), r))
    expect(sem.waiting).toBe(2)
    first()
    ;(await urgent)()
    ;(await normal)()
    expect(order).toEqual(['urgent', 'normal'])
  })

  it('bedrockModelFn: a full queue refuses a normal call but admits a priority one', async () => {
    let finish: () => void = () => {}
    const gate = new Promise<void>((r) => (finish = r))
    const client: StreamingClient = {
      messages: { stream: () => ({ on: () => undefined, finalMessage: async () => (await gate, { content: [], stop_reason: 'end_turn' as const, usage: { input_tokens: 1, output_tokens: 1 } }) }) },
    }
    const fn = bedrockModelFn(client, { concurrency: 1, maxQueue: 1, log: () => undefined })
    const req = { modelId: 'm', system: [], messages: [{ role: 'user' as const, content: 'hi' }], tools: [], maxTokens: 10 }
    const first = fn(req)
    const queued = fn(req)
    expect(fn.queueFull()).toBe(true)
    await expect(fn(req)).rejects.toMatchObject({ status: 503 })
    const urgent = fn({ ...req, priority: true })
    finish()
    await Promise.all([first, queued, urgent])
    expect(fn.queueFull()).toBe(false)
  })
})

describe('review fixes: limiter memory', () => {
  it('the first sweep prunes expired keys even when the injected clock starts at 0', () => {
    let t = 0
    const l = createLimiter({ windowMs: 1000, max: 1, maxKeys: 3, now: () => t })
    for (const k of ['a', 'b', 'c']) l.record(k)
    t = 2000
    l.record('d') // a, b, c have expired: they are pruned, not left to evict one live key at a time
    expect(l.size).toBe(1)
  })

  it('the limiter evicts the oldest keys once over its cap', () => {
    const l = createLimiter({ windowMs: 60_000, max: 1, maxKeys: 3 })
    for (const k of ['a', 'b', 'c', 'd']) l.record(k)
    expect(l.size).toBe(3)
    expect(l.check('a').ok).toBe(true) // evicted: forgotten
    expect(l.check('d').ok).toBe(false)
  })

  it('the per-session turn counters are capped, oldest first', () => {
    const lim = createLimits({ ...BIG, sessionTurns: 1 }, Date.now, { maxKeys: 2 })
    const turn = (sessionId: string) => lim.admitTurn({ vid: 'v' + sessionId, ip: 'i' + sessionId, sessionId, presenter: false })
    expect(turn('s1')).toBeNull()
    expect(turn('s1')?.scope).toBe('session')
    expect(turn('s2')).toBeNull()
    expect(turn('s3')).toBeNull() // pushes s1 out
    expect(turn('s1')).toBeNull() // forgotten, counted afresh
  })

  it('the provisioned-sandbox map is capped: the oldest visitor is re-provisioned, a recent one is not', async () => {
    const store = await createSeededMemoryStore()
    const getUser = vi.spyOn(store, 'getUser')
    const { visit } = await setup({ store, access: { maxProvisioned: 1 } })
    const a = await visit()
    const b = await visit() // pushes a out
    getUser.mockClear()
    await b.req(b.alex, 'GET', '/api/courses')
    expect(getUser).not.toHaveBeenCalledWith(b.sam)
    await a.req(a.alex, 'GET', '/api/courses')
    expect(getUser).toHaveBeenCalledWith(a.sam)
  })
})

describe('review fixes: failed-code race', () => {
  it('concurrent wrong codes from one IP each count, and the (limit+1)th is blocked', async () => {
    const { enter } = await setup({ limits: { enterFailuresPer15Min: 10 } })
    const statuses = (await Promise.all(Array.from({ length: 15 }, () => enter('wrong-code')))).map((r) => r.status)
    expect(statuses.filter((s) => s === 401)).toHaveLength(10)
    expect(statuses.filter((s) => s === 429)).toHaveLength(5)
  })
})

describe('review fixes: cookie binding and renewal', () => {
  it('rotating the code invalidates cookies minted under the old one (demo and presenter)', async () => {
    const a = await setup()
    const demo = await a.visit()
    const pres = await a.visit('presenter-code')
    const b = await setup({ access: { demoCode: 'new-demo-code', presenterCode: 'new-presenter-code' } })
    for (const v of [demo, pres]) expect((await b.app.request('/api/users', { headers: { Cookie: v.cookie } })).status).toBe(401)
    expect((await a.app.request('/api/users', { headers: { Cookie: demo.cookie } })).status).toBe(200)
  })

  it('re-issues the cookie once less than half its life remains, not before', async () => {
    const { app, visit, clock, cookieOf } = await setup()
    const v = await visit()
    const get = () => app.request('/api/users', { headers: { Cookie: v.cookie } })
    clock.t += 11 * 3600_000
    expect((await get()).headers.get('set-cookie')).toBeNull()
    clock.t += 2 * 3600_000
    const res = await get()
    const fresh = verifyToken(cookieOf(res).split('=')[1], SECRET, Math.floor(clock.t / 1000))
    expect(fresh).toMatchObject({ vid: v.vid, tier: 'demo' })
    expect(fresh!.exp).toBeGreaterThan(Math.floor(clock.t / 1000) + 23 * 3600)
  })
})

describe('review fixes: sandbox re-seed', () => {
  it('does not overwrite the concept notes of a sandbox user that already exists', async () => {
    const store = await createSeededMemoryStore()
    const first = await setup({ store })
    const v = await first.visit()
    const [note] = await store.listConceptNotes(SEED_IDS.course, v.alex)
    await store.upsertConceptNote({ ...note!, markdown: 'EDITED BY THE VISITOR' })
    const second = await setup({ store }) // a restart: empty provisioned map, same database
    const res = await second.app.request('/api/courses', { headers: { Cookie: v.cookie, 'X-User-Id': v.alex } })
    expect(res.status).toBe(200)
    const after = await store.listConceptNotes(SEED_IDS.course, v.alex)
    expect(after.find((n) => n.slug === note!.slug)?.markdown).toBe('EDITED BY THE VISITOR')
  })
})

describe('review fixes: env codes and cookie deletion', () => {
  it('trims DEMO_CODE and PRESENTER_CODE', async () => {
    const { enter } = await setup({ access: { demoCode: '  demo-code \n', presenterCode: ' presenter-code ' } })
    expect((await enter('demo-code')).status).toBe(200)
    expect((await enter('presenter-code')).status).toBe(200)
  })

  it('warns when PRESENTER_CODE is set without DEMO_CODE', async () => {
    const { logs } = await setup({ access: { demoCode: '', presenterCode: 'presenter-code' } })
    expect(logs).toContainEqual(expect.objectContaining({ event: 'presenter_code_without_demo_code' }))
  })

  it('logout deletes the cookie with the attributes it was set with', async () => {
    const { app } = await setup()
    const res = await app.request('/api/demo/logout', { method: 'POST', headers: { 'X-Forwarded-Proto': 'https' } })
    const header = res.headers.get('set-cookie')!
    expect(header).toMatch(/HttpOnly/i)
    expect(header).toMatch(/SameSite=Lax/i)
    expect(header).toMatch(/Secure/i)
  })

  it('the 429 and 503 copy does not already ask to try again (the client adds the wait)', async () => {
    let full = false
    const { visit, enter } = await setup({ limits: { visitorTurnsPerMin: 1, enterFailuresPer15Min: 1, sandboxesPerHour: 1 }, modelQueueFull: () => full })
    const v = await visit('demo-code', '10.2.2.2')
    const sid = await v.session(v.alex)
    const messages: string[] = []
    const say = async (res: Response) => messages.push(((await res.json()) as { message: string }).message)
    await v.turn(v.alex, sid)
    await say(await v.turn(v.alex, sid)) // visitor burst
    full = true
    const w = await visit()
    await say(await w.turn(w.alex, 'none')) // 503 (queue full)
    expect((await enter('x', { ip: '10.3.3.3' })).status).toBe(401)
    await say(await enter('x', { ip: '10.3.3.3' })) // wrong-code block
    await say(await enter('demo-code', { ip: '10.2.2.2', cookie: '' })) // sandbox allowance
    expect(messages).toHaveLength(4)
    for (const m of messages) expect(m).not.toMatch(/try again/i)
  })
})
