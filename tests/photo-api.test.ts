import { afterEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../shared/core'
import type { RunTurnDeps } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import { createScriptedModelFn, reply, textBlock } from '../server/llm/fake'
import { ApiError, onGateRequired, setApiUserId, transcribeSessionPhoto } from '../src/lib/api'

function pngHeader(width: number, height: number): Uint8Array {
  const b = new Uint8Array(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer)
  v.setUint32(16, width)
  v.setUint32(20, height)
  return b
}

afterEach(() => {
  vi.unstubAllGlobals()
  setApiUserId(null)
})

describe('transcribeSessionPhoto (API client)', () => {
  it('posts multipart FormData with X-User-Id, no manual Content-Type, and forwards AbortSignal', async () => {
    setApiUserId('alex')
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
      return new Response(JSON.stringify({ text: '2x + 1 = 7' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const ctl = new AbortController()
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' })
    const res = await transcribeSessionPhoto('sess/1', blob, ctl.signal)

    expect(res).toEqual({ text: '2x + 1 = 7' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('/api/sessions/sess%2F1/transcribe')
    expect(init?.method).toBe('POST')
    expect(init?.signal).toBe(ctl.signal)
    const hdrs = init?.headers as Record<string, string>
    expect(hdrs['X-User-Id']).toBe('alex')
    expect(hdrs['Content-Type']).toBeUndefined()
    expect(init?.body).toBeInstanceOf(FormData)
    const sent = (init!.body as FormData).get('file')
    expect(sent).toBeInstanceOf(File)
    expect((sent as File).name).toBe('photo.jpg')
  })

  it('preserves File names and parses structured ApiError payloads (including Retry-After and gate 401)', async () => {
    const gate = vi.fn()
    const off = onGateRequired(gate)
    try {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ error: 'rate_limited', message: 'Slow down.', retryAfterSec: 12 }), {
              status: 429,
              headers: { 'Content-Type': 'application/json', 'Retry-After': '12' },
            }),
          )
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ error: 'demo_access_required', message: 'Enter demo code.' }), {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            }),
          ),
      )

      const file = new File([new Uint8Array([1, 2, 3])], 'notes.png', { type: 'image/png' })
      await expect(transcribeSessionPhoto('s1', file)).rejects.toMatchObject({
        name: 'ApiError',
        status: 429,
        code: 'rate_limited',
        retryAfterSec: 12,
        message: 'Slow down.',
      })

      await expect(transcribeSessionPhoto('s1', file)).rejects.toBeInstanceOf(ApiError)
      expect(gate).toHaveBeenCalledTimes(1)
    } finally {
      off()
    }
  })

  it('matches the live Hono POST /api/sessions/:id/transcribe contract end to end', async () => {
    const alex: User = { id: 'alex', role: 'student', name: 'Alex', profile: {} }
    const teacher: User = { id: 'prof', role: 'teacher', name: 'Prof', profile: {} }
    const store = createMemoryStore({
      users: [teacher, alex],
      courses: [{ id: 'c1', teacherId: teacher.id, title: 'Pre-Calc', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
      lectures: [{ id: 'l1', courseId: 'c1', title: 'Logs', scheduledAt: null, orderIndex: 1, meta: {} }],
    })
    const model = createScriptedModelFn([reply([textBlock('2x = 6\nx = 3')])])
    const app = createApp({
      store,
      runTurn: async () => {},
      ingestDocument: vi.fn(),
      turnDeps: { model, modelId: 'eu.anthropic.claude-haiku-5-5', modes: {} as RunTurnDeps['modes'] },
      info: { model: 'fake', provider: 'fake' },
    })

    const created = await app.request('/api/sessions', {
      method: 'POST',
      headers: { 'X-User-Id': alex.id, 'Content-Type': 'application/json' },
      body: JSON.stringify({ lectureId: 'l1', mode: 'practice' }),
    })
    const sessionId = ((await created.json()) as { session: { id: string } }).session.id
    await store.appendMessage(sessionId, {
      sessionId,
      role: 'assistant',
      mode: 'practice',
      modelId: null,
      content: [{ type: 'tool_use', id: 'tu1', name: 'pose_exam_problem', input: { examQuestionId: 'q1', mode: 'single', modelSolution: 'x = 3' } }],
      uiPayload: null,
      status: 'ok',
    })
    await store.appendMessage(sessionId, {
      sessionId,
      role: 'user',
      mode: 'practice',
      modelId: null,
      content: [{ type: 'tool_result', tool_use_id: 'tu1', content: 'posed' }],
      uiPayload: null,
      status: 'ok',
    })

    setApiUserId(alex.id)
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => app.request(String(input), init))

    const compressedBlob = new Blob([pngHeader(800, 600) as Uint8Array<ArrayBuffer>], { type: 'image/png' })
    const result = await transcribeSessionPhoto(sessionId, compressedBlob)
    expect(result).toEqual({ text: '2x = 6\nx = 3' })
  })

  it('reads a photo in a session that is not Practice (the photo is attached in any mode)', async () => {
    const alex: User = { id: 'alex', role: 'student', name: 'Alex', profile: {} }
    const teacher: User = { id: 'prof', role: 'teacher', name: 'Prof', profile: {} }
    const store = createMemoryStore({
      users: [teacher, alex],
      courses: [{ id: 'c1', teacherId: teacher.id, title: 'Pre-Calc', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
      lectures: [{ id: 'l1', courseId: 'c1', title: 'Logs', scheduledAt: null, orderIndex: 1, meta: {} }],
    })
    const app = createApp({
      store,
      runTurn: async () => {},
      ingestDocument: vi.fn(),
      turnDeps: { model: createScriptedModelFn([reply([textBlock('x = 3')])]), modelId: 'eu.anthropic.claude-haiku-5-5', modes: {} as RunTurnDeps['modes'] },
      info: { model: 'fake', provider: 'fake' },
    })
    const created = await app.request('/api/sessions', { method: 'POST', headers: { 'X-User-Id': alex.id, 'Content-Type': 'application/json' }, body: JSON.stringify({ lectureId: 'l1', mode: 'visual' }) })
    const sessionId = ((await created.json()) as { session: { id: string } }).session.id
    setApiUserId(alex.id)
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => app.request(String(input), init))
    expect(await transcribeSessionPhoto(sessionId, new Blob([pngHeader(800, 600) as Uint8Array<ArrayBuffer>], { type: 'image/png' }))).toEqual({ text: 'x = 3' })
  })
})

