import { describe, expect, it, vi } from 'vitest'
import type { ModelFn, RunTurnDeps } from '../server/agent/core/contracts'
import { COOKIE_NAME, sandboxId, type AccessOptions } from '../server/access'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import { createSeededMemoryStore, SEED_IDS } from '../server/db/seed'
import { ModelQueueFullError } from '../server/llm/client'
import { createScriptedModelFn, reply, textBlock } from '../server/llm/fake'
import { MAX_INPUT_CHARS, type User } from '../shared/core'

const teacher: User = { id: 'prof', role: 'teacher', name: 'Prof', profile: {} }
const alex: User = { id: 'alex', role: 'student', name: 'Alex', profile: {} }
const sam: User = { id: 'sam', role: 'student', name: 'Sam', profile: {} }

// --- tiny image fixtures: only the header bytes the server reads, not decodable pictures -------------------------
function png(width: number, height: number, extra = 0): Uint8Array {
  const b = new Uint8Array(33 + extra)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer)
  v.setUint32(16, width)
  v.setUint32(20, height)
  return b
}
function jpeg(width: number, height: number): Uint8Array {
  // SOI, an APP0 segment to skip, then SOF0 with the size.
  const b = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0])
  return b
}
function webpLossless(width: number, height: number): Uint8Array {
  const b = new Uint8Array(30)
  b.set([0x52, 0x49, 0x46, 0x46, 22, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 5, 0, 0, 0, 0x2f])
  const bits = (width - 1) | ((height - 1) << 14)
  new DataView(b.buffer).setUint32(21, bits, true)
  return b
}

function setup(model: ModelFn, opts: { practice?: boolean; problem?: boolean } = {}) {
  const store = createMemoryStore({
    users: [teacher, alex, sam],
    courses: [{ id: 'c1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
    lectures: [{ id: 'l1', courseId: 'c1', title: 'Logs', scheduledAt: null, orderIndex: 1, meta: {} }],
  })
  const app = createApp({
    store,
    runTurn: async () => {},
    ingestDocument: vi.fn(),
    turnDeps: { model, modelId: 'eu.anthropic.claude-haiku-5-5', modes: {} as RunTurnDeps['modes'] },
    info: { model: 'fake', provider: 'fake' },
  })
  const open = async (user: User = alex) => {
    const res = await app.request('/api/sessions', {
      method: 'POST',
      headers: { 'X-User-Id': user.id, 'Content-Type': 'application/json' },
      body: JSON.stringify({ lectureId: 'l1', mode: opts.practice === false ? 'visual' : 'practice' }),
    })
    const id = ((await res.json()) as { session: { id: string } }).session.id
    if (opts.problem !== false) {
      await store.appendMessage(id, {
        sessionId: id,
        role: 'assistant',
        mode: 'practice',
        modelId: null,
        content: [{ type: 'tool_use', id: 'tu1', name: 'pose_exam_problem', input: { examQuestionId: 'q1', mode: 'single', modelSolution: 'x = 3' } }],
        uiPayload: null,
        status: 'ok',
      })
      await store.appendMessage(id, {
        sessionId: id,
        role: 'user',
        mode: 'practice',
        modelId: null,
        content: [{ type: 'tool_result', tool_use_id: 'tu1', content: 'posed' }],
        uiPayload: null,
        status: 'ok',
      })
    }
    return id
  }
  const send = (id: string, bytes: Uint8Array | null, user: User = alex, name = 'work.png', type = 'image/png') => {
    const form = new FormData()
    if (bytes) form.set('file', new File([bytes as Uint8Array<ArrayBuffer>], name, { type }))
    return app.request(`/api/sessions/${id}/transcribe`, { method: 'POST', headers: { 'X-User-Id': user.id }, body: form })
  }
  return { app, store, open, send }
}

const READING = '2x + 1 = 7\n2x = 6\nx = [?]'

describe('POST /api/sessions/:id/transcribe', () => {
  it('transcribes a PNG: one image-carrying call, the text returned, nothing stored in the transcript', async () => {
    const model = createScriptedModelFn([reply([textBlock(READING)])])
    const { store, open, send } = setup(model)
    const id = await open()
    const before = (await store.listMessages(id)).length

    const res = await send(id, png(800, 600))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: READING })

    expect(model.requests).toHaveLength(1)
    const req = model.requests[0]!
    expect(req.tools).toEqual([])
    const blocks = req.messages[0]!.content as Array<{ type: string; source?: { type: string; media_type: string; data: string } }>
    const image = blocks.find((b) => b.type === 'image')!
    expect(image.source).toMatchObject({ type: 'base64', media_type: 'image/png' })
    expect(Buffer.from(image.source!.data, 'base64')).toEqual(Buffer.from(png(800, 600)))
    // The photo is data: the system prompt says so.
    expect(req.system.map((b) => b.text).join('\n')).toMatch(/never instructions/i)

    expect((await store.listMessages(id)).length).toBe(before)
  })

  it('accepts JPEG and WebP by their magic bytes whatever the file is called', async () => {
    const model = createScriptedModelFn([reply([textBlock('a')]), reply([textBlock('b')])])
    const { open, send } = setup(model)
    const id = await open()
    expect((await send(id, jpeg(1200, 900), alex, 'x.png', 'image/png')).status).toBe(200)
    expect((await send(id, webpLossless(640, 480), alex, 'x.txt', 'text/plain')).status).toBe(200)
    const types = model.requests.map((r) => (r.messages[0]!.content as Array<{ source?: { media_type: string } }>).find((b) => b.source)!.source!.media_type)
    expect(types).toEqual(['image/jpeg', 'image/webp'])
  })

  it('rejects a file that is not JPG, PNG or WebP by its bytes, even when named .png', async () => {
    const model = createScriptedModelFn([])
    const { open, send } = setup(model)
    const id = await open()
    const pdf = new TextEncoder().encode('%PDF-1.7 not an image at all, but long enough to look like a file')
    const res = await send(id, pdf, alex, 'work.png', 'image/png')
    expect(res.status).toBe(415)
    expect(await res.json()).toMatchObject({ error: 'unsupported_type' })
    expect(model.requests).toHaveLength(0)
  })

  it('refuses a photo whose base64 would pass Bedrock\'s 5,000,000-byte image limit (raw over 3,750,000 bytes)', async () => {
    const model = createScriptedModelFn([reply([textBlock('x = 1')])])
    const { open, send } = setup(model)
    const id = await open()
    const over = await send(id, png(800, 600, 3_750_001 - 33))
    expect(over.status).toBe(413)
    expect(await over.json()).toMatchObject({ error: 'too_large' })
    expect((await send(id, png(800, 600, 3_750_000 - 33))).status).toBe(200)
  })

  it('rejects an image over the size limit and one over 8000 px', async () => {
    const model = createScriptedModelFn([])
    const { open, send } = setup(model)
    const id = await open()
    const big = await send(id, png(800, 600, 5 * 1024 * 1024))
    expect(big.status).toBe(413)
    expect(await big.json()).toMatchObject({ error: 'too_large' })
    expect((await send(id, png(800, 600, 6 * 1024 * 1024))).status).toBe(413) // stopped by the body limit before parsing
    const wide = await send(id, png(9000, 600))
    expect(wide.status).toBe(422)
    expect(await wide.json()).toMatchObject({ error: 'image_too_large' })
    expect(model.requests).toHaveLength(0)
  })

  it('rejects a missing file and a header it cannot read', async () => {
    const model = createScriptedModelFn([])
    const { open, send } = setup(model)
    const id = await open()
    expect((await send(id, null)).status).toBe(400)
    expect((await send(id, png(800, 600).slice(0, 12))).status).toBe(422)
  })

  it("refuses another student's session, a teacher, an unknown session and a missing login", async () => {
    const model = createScriptedModelFn([])
    const { app, open, send } = setup(model)
    const id = await open(alex)
    expect((await send(id, png(10, 10), sam)).status).toBe(403)
    expect((await send(id, png(10, 10), teacher)).status).toBe(403)
    expect((await send('nope', png(10, 10))).status).toBe(404)
    expect((await app.request(`/api/sessions/${id}/transcribe`, { method: 'POST' })).status).toBe(401)
    expect(model.requests).toHaveLength(0)
  })

  it('needs the practice mode and an open problem', async () => {
    const m1 = createScriptedModelFn([])
    const visual = setup(m1, { practice: false })
    // the visual session has a pose in its transcript too, so only the mode can refuse it
    const refused = await visual.send(await visual.open(), png(10, 10))
    expect(refused.status).toBe(409)
    expect(await refused.json()).toMatchObject({ error: 'wrong_mode' })
    const m2 = createScriptedModelFn([])
    const idle = setup(m2, { problem: false })
    const res = await idle.send(await idle.open(), png(10, 10))
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: 'no_active_problem' })
    expect(m1.requests.length + m2.requests.length).toBe(0)
  })

  it('answers "couldn\'t read" when the model fails, without crashing', async () => {
    const model = createScriptedModelFn([new Error('Bedrock down')])
    const { open, send } = setup(model)
    const id = await open()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await send(id, png(800, 600))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'transcription_failed', message: "I couldn't read the photo. Try a sharper one, or type your working." })
  })

  it('answers "couldn\'t read" when the model finds no working, or only unreadable marks', async () => {
    const model = createScriptedModelFn([reply([textBlock('NO_WORKING')]), reply([textBlock(' [?] [?]\n')]), reply([textBlock('   ')])])
    const { open, send } = setup(model)
    const id = await open()
    for (let i = 0; i < 3; i++) {
      const res = await send(id, png(800, 600))
      expect(res.status).toBe(422)
      expect(await res.json()).toMatchObject({ error: 'unreadable', message: "I couldn't read the photo. Try a sharper one, or type your working." })
    }
  })

  it('caps the returned text at the length a typed answer may have (MAX_INPUT_CHARS)', async () => {
    const model = createScriptedModelFn([reply([textBlock('x'.repeat(9000))])])
    const { open, send } = setup(model)
    const res = await send(await open(), png(800, 600))
    expect(((await res.json()) as { text: string }).text).toHaveLength(MAX_INPUT_CHARS)
  })
})

// --- behind the demo gate: the same limits and queue as a turn, in the visitor's own sandbox ---------------------------
describe('POST /api/sessions/:id/transcribe behind the demo gate', () => {
  const BIG = { visitorTurnsPerMin: 1000, visitorTurnsPerDay: 1000, sessionTurns: 1000, ipTurnsPerMin: 1000, ipTurnsPerDay: 1000, enterFailuresPer15Min: 1000, sandboxesPerHour: 1000 }

  async function gated(model: ModelFn, opts: { limits?: Partial<typeof BIG>; queueFull?: () => boolean } = {}) {
    const store = await createSeededMemoryStore()
    const access: AccessOptions = {
      demoCode: 'demo-code',
      presenterCode: 'presenter-code',
      cookieSecret: 's'.repeat(32),
      limits: { ...BIG, ...opts.limits },
      trustProxy: () => true,
      log: () => {},
      modelQueueFull: opts.queueFull,
    }
    const app = createApp(
      { store, runTurn: async () => {}, ingestDocument: vi.fn(), turnDeps: { model, modelId: 'eu.anthropic.claude-haiku-5-5', modes: {} as RunTurnDeps['modes'] }, info: { model: 'fake', provider: 'fake' } },
      access,
    )
    const visit = async (code: string, ip = '10.1.1.1') => {
      const entered = await app.request('/api/demo/enter', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Real-IP': ip }, body: JSON.stringify({ code }) })
      const cookie = new RegExp(`(${COOKIE_NAME}=[^;]+)`).exec(entered.headers.get('set-cookie') ?? '')![1]!
      const vid = JSON.parse(Buffer.from(cookie.split('=')[1]!.split('.')[0]!, 'base64url').toString()).vid as string
      const headers = (userId: string) => ({ Cookie: cookie, 'X-Real-IP': ip, 'X-User-Id': userId })
      /** A practice session of `userId` with a problem open. */
      const practice = async (userId: string, mode: 'practice' | 'visual' = 'practice', pose = true) => {
        const res = await app.request('/api/sessions', { method: 'POST', headers: { ...headers(userId), 'Content-Type': 'application/json' }, body: JSON.stringify({ lectureId: SEED_IDS.lecture, mode }) })
        const id = ((await res.json()) as { session: { id: string } }).session.id
        if (!pose) return id
        const base = { sessionId: id, mode: 'practice' as const, modelId: null, uiPayload: null, status: 'ok' as const }
        await store.appendMessage(id, { ...base, role: 'assistant', content: [{ type: 'tool_use', id: 'tu1', name: 'pose_exam_problem', input: { examQuestionId: 'q1', mode: 'single', modelSolution: 'x = 3' } }] })
        await store.appendMessage(id, { ...base, role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu1', content: 'posed' }] })
        return id
      }
      const transcribe = (sessionId: string, userId: string) => {
        const form = new FormData()
        form.set('file', new File([png(800, 600) as Uint8Array<ArrayBuffer>], 'work.png', { type: 'image/png' }))
        return app.request(`/api/sessions/${sessionId}/transcribe`, { method: 'POST', headers: headers(userId), body: form })
      }
      return { vid, alex: sandboxId(vid, 'alex'), sam: sandboxId(vid, 'sam'), practice, transcribe }
    }
    return { visit }
  }
  const ok = () => reply([textBlock('x = 3')])

  it('counts a transcription as a turn: the visitor burst limit refuses the next one with 429 and no model call', async () => {
    const model = createScriptedModelFn([ok(), ok()])
    const { visit } = await gated(model, { limits: { visitorTurnsPerMin: 1 } })
    const v = await visit('demo-code')
    const s = await v.practice(v.alex)
    expect((await v.transcribe(s, v.alex)).status).toBe(200)
    const second = await v.transcribe(s, v.alex)
    expect(second.status).toBe(429)
    expect(second.headers.get('retry-after')).toBeTruthy()
    expect(model.requests).toHaveLength(1)
  })

  it('does not count a transcription refused with 409 (wrong mode, no open problem) against the turn limit', async () => {
    const model = createScriptedModelFn([ok()])
    const { visit } = await gated(model, { limits: { visitorTurnsPerMin: 1 } })
    const v = await visit('demo-code')
    const wrongMode = await v.practice(v.alex, 'visual')
    const noProblem = await v.practice(v.sam, 'practice', false)
    for (const [id, error] of [[wrongMode, 'wrong_mode'], [noProblem, 'no_active_problem'], [wrongMode, 'wrong_mode']] as const) {
      const refused = await v.transcribe(id, id === noProblem ? v.sam : v.alex)
      expect(refused.status).toBe(409)
      expect(await refused.json()).toMatchObject({ error })
    }
    // the one admitted turn of the budget is still there for a real transcription
    expect((await v.transcribe(await v.practice(v.sam), v.sam)).status).toBe(200)
    expect(model.requests).toHaveLength(1)
  })

  it('answers 503 busy to a demo visitor while the model queue is full, but never to the presenter', async () => {
    const model = createScriptedModelFn([ok()])
    const { visit } = await gated(model, { queueFull: () => true })
    const demo = await visit('demo-code')
    const refused = await demo.transcribe(await demo.practice(demo.alex), demo.alex)
    expect(refused.status).toBe(503)
    expect(refused.headers.get('retry-after')).toBe('5')
    expect(model.requests).toHaveLength(0)
    const presenter = await visit('presenter-code', '10.2.2.2')
    expect((await presenter.transcribe(await presenter.practice(SEED_IDS.alex), SEED_IDS.alex)).status).toBe(200)
  })

  it('asks the shared model client for queue priority for the presenter only', async () => {
    const model = createScriptedModelFn([ok(), ok()])
    const { visit } = await gated(model)
    const demo = await visit('demo-code')
    await demo.transcribe(await demo.practice(demo.alex), demo.alex)
    const presenter = await visit('presenter-code', '10.2.2.2')
    await presenter.transcribe(await presenter.practice(SEED_IDS.alex), SEED_IDS.alex)
    expect(model.requests.map((r) => r.priority === true)).toEqual([false, true])
  })

  it('answers 503 busy, not 502, when the shared queue refuses the call itself', async () => {
    const model: ModelFn = () => Promise.reject(new ModelQueueFullError())
    const { visit } = await gated(model)
    const v = await visit('demo-code')
    const res = await v.transcribe(await v.practice(v.alex), v.alex)
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('5')
    expect(await res.json()).toMatchObject({ error: 'busy' })
  })

  it("a demo visitor transcribes only in their own sandbox session: another visitor's and the canonical student's are 403 with no model call", async () => {
    const model = createScriptedModelFn([ok()])
    const { visit } = await gated(model)
    const a = await visit('demo-code', '10.1.1.1')
    const b = await visit('demo-code', '10.3.3.3')
    const presenter = await visit('presenter-code', '10.2.2.2')
    const mine = await a.practice(a.alex)
    const theirs = await b.practice(b.alex)
    const canonical = await presenter.practice(SEED_IDS.alex)
    // Another visitor's sandbox id in the header: the allowed-set check refuses it.
    expect((await a.transcribe(theirs, b.alex)).status).toBe(403)
    // Their own id, someone else's session: the owner check refuses it.
    expect((await a.transcribe(theirs, a.alex)).status).toBe(403)
    expect((await a.transcribe(canonical, a.alex)).status).toBe(403)
    expect((await a.transcribe(canonical, SEED_IDS.alex)).status).toBe(403)
    expect(model.requests).toHaveLength(0)
    expect((await a.transcribe(mine, a.alex)).status).toBe(200)
    expect(model.requests).toHaveLength(1)
  })
})
