import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_INPUT_CHARS, type User } from '../shared/core'
import type { RunTurnDeps } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import { createScriptedModelFn, reply, textBlock } from '../server/llm/fake'
import { Dock, PracticeAnswerDock } from '../src/features/session/Dock'
import {
  createPhotoUploader,
  describePhotoError,
  mergeTranscription,
  PHOTO_ACCEPT,
  type PhotoInputLike,
  type PhotoUploadState,
} from '../src/features/session/photo-upload'
import { ApiError, onGateRequired, setApiUserId, transcribeSessionPhoto } from '../src/lib/api'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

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
})

describe('mergeTranscription & describePhotoError', () => {
  it('fills an empty draft and cleanly appends to an existing draft within MAX_INPUT_CHARS', () => {
    expect(mergeTranscription('', '  2x = 6\nx = 3  ')).toBe('2x = 6\nx = 3')
    expect(mergeTranscription('   ', 'x = 3')).toBe('x = 3')
    expect(mergeTranscription('Step 1: subtract 1', '2x = 6\nx = 3')).toBe('Step 1: subtract 1\n\n2x = 6\nx = 3')
    expect(mergeTranscription('Step 1:\n', '2x = 6')).toBe('Step 1:\n\n2x = 6')
    expect(mergeTranscription('keep me', '   ')).toBe('keep me')
    expect(mergeTranscription('a'.repeat(MAX_INPUT_CHARS - 5), '1234567890')).toHaveLength(MAX_INPUT_CHARS)
  })

  it('formats API, rate-limit, compression, and network errors concisely', () => {
    expect(describePhotoError(new ApiError(422, "I couldn't read the photo. Try a sharper one, or type your working."))).toContain("couldn't read the photo")
    expect(describePhotoError(new ApiError(429, 'Too fast.', { code: 'rate_limited', retryAfterSec: 10 }))).toBe('Too fast. Try again in 10 s.')
    expect(describePhotoError(new TypeError('Failed to fetch'))).toMatch(/Could not reach the server/i)
    expect(describePhotoError(new Error('This browser cannot read HEIC photos.'))).toContain('HEIC')
  })
})

describe('createPhotoUploader workflow', () => {
  it('compresses, transcribes, pre-fills an empty draft, focuses the textarea, and resets the file input', async () => {
    let draft = ''
    const states: PhotoUploadState[] = []
    const onFocus = vi.fn()
    const raw = new File([new Uint8Array([1, 2, 3])], 'work.jpg', { type: 'image/jpeg' })
    const shrunk = new Blob([new Uint8Array([4, 5])], { type: 'image/jpeg' })
    const compress = vi.fn(async () => shrunk)
    const transcribe = vi.fn(async () => ({ text: '$\\ln(x+1) = 2$\n$x = e^2 - 1$' }))

    const uploader = createPhotoUploader(
      'sess-1',
      {
        getDraft: () => draft,
        onDraft: (next) => {
          draft = next
        },
        onState: (s) => states.push(s),
        onFocus,
      },
      { compress, transcribe },
    )

    const input: PhotoInputLike = { files: [raw], value: 'C:\\fakepath\\work.jpg' }
    await uploader.onInputChange(input)

    expect(input.value).toBe('')
    expect(compress).toHaveBeenCalledWith(raw)
    expect(transcribe).toHaveBeenCalledWith('sess-1', shrunk, expect.any(AbortSignal))
    expect(draft).toBe('$\\ln(x+1) = 2$\n$x = e^2 - 1$')
    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(states).toEqual([
      { uploading: true, error: null, notice: null },
      { uploading: false, error: null, notice: 'Transcribed from photo — review and edit before sending.' },
    ])
  })

  it('appends transcribed text to an existing draft and highlights [?] marks in the review notice', async () => {
    let draft = 'My first step: move 1 over'
    const states: PhotoUploadState[] = []
    const uploader = createPhotoUploader(
      'sess-1',
      {
        getDraft: () => draft,
        onDraft: (next) => {
          draft = next
        },
        onState: (s) => states.push(s),
      },
      {
        compress: async (f) => f,
        transcribe: async () => ({ text: '2x = [?]\nx = 3' }),
      },
    )

    await uploader.onInputChange({ files: [new Blob(['x'], { type: 'image/png' })], value: 'work.png' })

    expect(draft).toBe('My first step: move 1 over\n\n2x = [?]\nx = 3')
    expect(states[states.length - 1]?.notice).toContain('[?]')
  })

  it('shows compression errors inline without wiping existing draft or calling transcribe, and resets input for retry', async () => {
    let draft = 'Keep my existing working'
    const onDraft = vi.fn((next: string) => {
      draft = next
    })
    const states: PhotoUploadState[] = []
    const compress = vi
      .fn<((file: Blob) => Promise<Blob>)>()
      .mockRejectedValueOnce(new Error('This browser cannot read HEIC photos. Convert it to JPG or PNG (or use Safari), or type your working.'))
      .mockResolvedValueOnce(new Blob(['ok'], { type: 'image/jpeg' }))
    const transcribe = vi.fn(async () => ({ text: 'x = 5' }))

    const uploader = createPhotoUploader(
      'sess-1',
      { getDraft: () => draft, onDraft, onState: (s) => states.push(s) },
      { compress, transcribe },
    )

    const sameFile = new File([new Uint8Array([1])], 'photo.heic', { type: 'image/heic' })
    const input: PhotoInputLike = { files: [sameFile], value: 'photo.heic' }
    await uploader.onInputChange(input)

    expect(input.value).toBe('')
    expect(transcribe).not.toHaveBeenCalled()
    expect(onDraft).not.toHaveBeenCalled()
    expect(draft).toBe('Keep my existing working')
    expect(states[states.length - 1]).toEqual({
      uploading: false,
      error: 'This browser cannot read HEIC photos. Convert it to JPG or PNG (or use Safari), or type your working.',
      notice: null,
    })

    // Selecting the same file again triggers a clean retry because input.value was reset.
    input.value = 'photo.heic'
    await uploader.onInputChange(input)
    expect(input.value).toBe('')
    expect(transcribe).toHaveBeenCalledTimes(1)
    expect(draft).toBe('Keep my existing working\n\nx = 5')
  })

  it('shows server errors inline without wiping existing draft and resets input', async () => {
    let draft = 'x + 1 = 4'
    const onDraft = vi.fn()
    const states: PhotoUploadState[] = []
    const uploader = createPhotoUploader(
      'sess-1',
      { getDraft: () => draft, onDraft, onState: (s) => states.push(s) },
      {
        compress: async (f) => f,
        transcribe: async () => {
          throw new ApiError(422, "I couldn't read the photo. Try a sharper one, or type your working.", { code: 'unreadable' })
        },
      },
    )

    const input: PhotoInputLike = { files: [new Blob(['x'], { type: 'image/jpeg' })], value: 'blurry.jpg' }
    await uploader.onInputChange(input)

    expect(input.value).toBe('')
    expect(onDraft).not.toHaveBeenCalled()
    expect(draft).toBe('x + 1 = 4')
    expect(states[states.length - 1]).toEqual({
      uploading: false,
      error: "I couldn't read the photo. Try a sharper one, or type your working.",
      notice: null,
    })
  })

  it('aborts and ignores stale results when the session changes or component unmounts mid-flight', async () => {
    let draft = 'original'
    const onDraft = vi.fn((next: string) => {
      draft = next
    })
    const onFocus = vi.fn()
    const states: PhotoUploadState[] = []
    const pendingTranscribe = deferred<{ text: string }>()
    let receivedSignal: AbortSignal | undefined

    const uploader = createPhotoUploader(
      'sess-old',
      { getDraft: () => draft, onDraft, onState: (s) => states.push(s), onFocus },
      {
        compress: async (f) => f,
        transcribe: async (_id, _f, signal) => {
          receivedSignal = signal
          return pendingTranscribe.promise
        },
      },
    )

    const run = uploader.onInputChange({ files: [new Blob(['x'], { type: 'image/jpeg' })], value: 'a.jpg' })
    // Wait a microtask so compress finishes and transcribe starts.
    await Promise.resolve()
    expect(receivedSignal?.aborted).toBe(false)

    // Session switches or component unmounts while transcription is still in flight.
    uploader.abort()
    expect(receivedSignal?.aborted).toBe(true)

    pendingTranscribe.resolve({ text: 'stale answer from old session' })
    await run

    expect(onDraft).not.toHaveBeenCalled()
    expect(onFocus).not.toHaveBeenCalled()
    expect(draft).toBe('original')
    expect(states).toEqual([{ uploading: true, error: null, notice: null }])
  })

  it('skips calling transcribe when aborted during compression', async () => {
    const pendingCompress = deferred<Blob>()
    const transcribe = vi.fn(async () => ({ text: 'should never run' }))
    const onDraft = vi.fn()
    const uploader = createPhotoUploader(
      'sess-1',
      { getDraft: () => '', onDraft, onState: () => {} },
      { compress: () => pendingCompress.promise, transcribe },
    )

    const run = uploader.onInputChange({ files: [new Blob(['x'], { type: 'image/jpeg' })], value: 'a.jpg' })
    uploader.abort()
    pendingCompress.resolve(new Blob(['compressed'], { type: 'image/jpeg' }))
    await run

    expect(transcribe).not.toHaveBeenCalled()
    expect(onDraft).not.toHaveBeenCalled()
  })
})

describe('Dock & PracticeAnswerDock photo UI', () => {
  const baseDockProps = {
    sessionId: 'sess-1',
    busy: false,
    draft: '',
    onDraft: () => {},
    onSend: () => {},
    onAnswer: () => {},
    onNext: () => {},
    conceptTitle: () => undefined,
  }

  it('renders the photo upload control in Practice when a problem is open, and hides it outside active Practice', () => {
    const practiceHtml = renderToStaticMarkup(<Dock {...baseDockProps} state={{ kind: 'practice-answer' }} />)
    expect(practiceHtml).toContain(`accept="${PHOTO_ACCEPT}"`)
    expect(practiceHtml).toContain('aria-label="Upload photo of handwritten working"')
    expect(practiceHtml).toContain('Photo')

    const composerHtml = renderToStaticMarkup(<Dock {...baseDockProps} state={{ kind: 'composer' }} />)
    expect(composerHtml).not.toContain('type="file"')

    const nextProblemHtml = renderToStaticMarkup(<Dock {...baseDockProps} state={{ kind: 'next-problem' }} />)
    expect(nextProblemHtml).not.toContain('type="file"')
  })

  it('renders in-flight loading state, inline semantic error preserving draft, and review notice', () => {
    const loadingHtml = renderToStaticMarkup(
      <PracticeAnswerDock
        sessionId="sess-1"
        busy={false}
        draft="2x = 6"
        onDraft={() => {}}
        onSend={() => {}}
        initialPhotoState={{ uploading: true, error: null, notice: null }}
      />,
    )
    expect(loadingHtml).toContain('Reading photo…')
    expect(loadingHtml).toContain('data-loading=""')
    expect(loadingHtml).toContain('aria-label="Reading photo…"')

    const errorHtml = renderToStaticMarkup(
      <PracticeAnswerDock
        sessionId="sess-1"
        busy={false}
        draft="Keep my typed steps"
        onDraft={() => {}}
        onSend={() => {}}
        initialPhotoState={{ uploading: false, error: "I couldn't read the photo. Try a sharper one, or type your working.", notice: null }}
      />,
    )
    expect(errorHtml).toContain('role="alert"')
    expect(errorHtml).toContain('text-destructive-foreground')
    expect(errorHtml).toContain("couldn&#x27;t read the photo")
    expect(errorHtml).toContain('Keep my typed steps')

    const noticeHtml = renderToStaticMarkup(
      <PracticeAnswerDock
        sessionId="sess-1"
        busy={false}
        draft="x = 3"
        onDraft={() => {}}
        onSend={() => {}}
        initialPhotoState={{ uploading: false, error: null, notice: 'Transcribed from photo — review and edit before sending.' }}
      />,
    )
    expect(noticeHtml).toContain('role="status"')
    expect(noticeHtml).toContain('Transcribed from photo — review and edit before sending.')
  })
})
