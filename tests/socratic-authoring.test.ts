import { afterEach, describe, expect, it } from 'vitest'
import type { RunTurnDeps } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import { createSeededMemoryStore, SEED_IDS } from '../server/db/seed'
import { setAuthoringAi } from '../server/routes/lesson-plan'
import type { AuthoringAi, ConceptIdea, QuestionIdea, WriteRequest } from '../server/socratic/authoring/ai'
import { setPlanBlobs } from '../server/socratic/authoring/store'
import { DEMO_LECTURE_ID, foundationalFor, foundationalLessons } from '../server/socratic/foundational'
import type { BlobStore } from '../server/ingestion/blob-store'
import type { User } from '../shared/core'
import type { LessonPlanResponse } from '../shared/modes/socratic-authoring'

const teacher: User = { id: 'prof', role: 'teacher', name: 'Prof', profile: {} }
const otherTeacher: User = { id: 'prof-other', role: 'teacher', name: 'Other', profile: {} }
const student: User = { id: 'student', role: 'student', name: 'Sam', profile: {} }

const idea = (name: string): ConceptIdea => ({
  name,
  keyIdea: `Understand ${name}.`,
  misconceptions: [
    { text: `${name} adds`, correction: 'It does not.' },
    { text: `${name} splits`, correction: 'It does not.' },
  ],
})

let counter = 0
const written = (r: WriteRequest): QuestionIdea => {
  counter++
  return {
    stem: `${r.conceptName} question ${counter}`,
    options: [
      { text: `right ${counter}`, correct: true, misconceptionId: null, whyWrong: null },
      { text: `wrong a ${counter}`, correct: false, misconceptionId: r.misconceptions[0].id, whyWrong: 'no' },
      { text: `wrong b ${counter}`, correct: false, misconceptionId: r.misconceptions[1].id, whyWrong: 'no' },
    ],
    explanation: 'Because.',
    difficulty: 4,
  }
}

const requests: WriteRequest[] = []

function fakeAi(overrides: Partial<AuthoringAi> = {}): AuthoringAi {
  return {
    suggestConcepts: async () => ['Functions', 'Slopes', 'Limits', 'Tangents', 'Continuity'].map(idea),
    describeConcepts: async ({ names }) => names.map(idea),
    writeQuestions: async (r) => {
      requests.push(r)
      return Array.from({ length: r.count }, () => written(r))
    },
    labelOptions: async (r) => r.wrongTexts.map(() => ({ misconceptionId: r.misconceptions[0].id, newMisconception: null, whyWrong: 'no' })),
    // A solver that always agrees with the key.
    solve: async (_stem, options) => ({ chosenOptionId: options.find((o) => o.text.startsWith('right'))!.id, alsoDefensibleOptionIds: [] }),
    ...overrides,
  }
}

function memoryBlobs(): BlobStore {
  const files = new Map<string, Uint8Array>()
  return {
    async put(key, bytes) {
      files.set(key, bytes)
    },
    async get(key) {
      const f = files.get(key)
      if (!f) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return f
    },
  }
}

let lecture = 0
async function setup(ai: AuthoringAi = fakeAi(), lectureId = `lecture-authoring-${++lecture}`) {
  const blobs = memoryBlobs()
  setPlanBlobs(blobs)
  setAuthoringAi(ai)
  requests.length = 0
  const store = createMemoryStore({
    users: [teacher, otherTeacher, student],
    courses: [{ id: 'c', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
    lectures: [{ id: lectureId, courseId: 'c', title: 'Limits', scheduledAt: '2026-11-29T09:00:00.000Z', orderIndex: 1, meta: {} }],
  })
  const doc = await store.createDocument({ lectureId, kind: 'slides', filename: 'slides.pdf', storageKey: 'none', status: 'ready', meta: {} })
  await store.insertChunks(doc.id, lectureId, [{ chunkIndex: 0, pageNum: 1, content: 'Limits and slopes' }])
  const app = createApp({
    store,
    runTurn: async () => {},
    ingestDocument: async () => {
      throw new Error('not used')
    },
    turnDeps: { model: () => Promise.reject(new Error('no model in API tests')), modelId: 'fake', modes: {} as RunTurnDeps['modes'] },
    info: { model: 'fake-model', provider: 'fake' },
  })
  const call = async (method: string, path: string, body?: unknown, user: User = teacher) => {
    const res = await app.request(`/api/lectures/${lectureId}/lesson-plan${path}`, {
      method,
      headers: { 'X-User-Id': user.id, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json()) as LessonPlanResponse & { message?: string } }
  }
  return { call, store, lectureId, blobs }
}

afterEach(() => {
  setAuthoringAi(null)
  setPlanBlobs(null)
})

describe('the lesson plan', () => {
  it('goes from material to an approved plan the Socratic mode serves', async () => {
    const { call, store, lectureId } = await setup()
    const suggested = await call('POST', '/suggest')
    expect(suggested.status).toBe(200)
    expect(suggested.body.plan.suggestions).toHaveLength(5)
    expect(suggested.body.plan.concepts.map((c) => c.name)).toEqual(['Functions', 'Slopes', 'Limits'])

    const drafted = await call('POST', '/questions')
    expect(drafted.body.plan.questions).toHaveLength(9)
    expect(drafted.body.blockers).toEqual([])
    // Nothing reaches students before approval.
    expect(foundationalFor(lectureId, 'functions')).toBeNull()

    const approved = await call('POST', '/approve')
    expect(approved.status).toBe(200)
    expect(approved.body.plan.dirty).toBe(false)
    expect(foundationalFor(lectureId, 'functions')?.pool).toHaveLength(3)
    expect((await store.getRoadmap(lectureId, 'published'))?.nodes.map((n) => n.id)).toEqual(['functions', 'slopes', 'limits'])
  })

  it('preselects the three most important concepts in teaching order', async () => {
    const order = [3, 1, 2, 4, 5]
    const { call } = await setup(fakeAi({ suggestConcepts: async () => ['Tangents', 'Functions', 'Slopes', 'Limits', 'Continuity'].map((n, i) => ({ ...idea(n), teachingOrder: order[i] })) }))
    const { body } = await call('POST', '/suggest')
    expect(body.plan.concepts.map((c) => c.name)).toEqual(['Functions', 'Slopes', 'Tangents'])
  })

  it('never changes the demo lecture: it can be drafted and reviewed, not approved', async () => {
    const { call, store } = await setup(fakeAi(), DEMO_LECTURE_ID)
    const before = foundationalLessons(DEMO_LECTURE_ID)
    await call('POST', '/suggest')
    const drafted = await call('POST', '/questions')
    expect(drafted.body.plan.questions).toHaveLength(9)
    expect(drafted.body.blockers).toEqual([expect.stringContaining('demo lecture')])

    const refused = await call('POST', '/approve')
    expect(refused.status).toBe(409)
    expect(refused.body.message).toContain('locked')
    expect(foundationalLessons(DEMO_LECTURE_ID)).toEqual(before)
    expect(await store.getRoadmap(DEMO_LECTURE_ID, 'published')).toBeNull()
  })

  it('is closed to students and to other teachers', async () => {
    const { call } = await setup()
    await call('POST', '/suggest')
    expect((await call('GET', '', undefined, student)).status).toBe(403)
    expect((await call('GET', '', undefined, otherTeacher)).status).toBe(403)
    expect((await call('POST', '/approve', undefined, student)).status).toBe(403)
  })

  it('lets no public demo visitor change a plan; the presenter can', async () => {
    setPlanBlobs(memoryBlobs())
    let aiCalls = 0
    setAuthoringAi(fakeAi({ suggestConcepts: async () => (aiCalls++, ['Functions', 'Slopes', 'Limits'].map(idea)) }))
    const app = createApp(
      {
        store: await createSeededMemoryStore(),
        runTurn: async () => {},
        ingestDocument: async () => {
          throw new Error('not used')
        },
        turnDeps: { model: () => Promise.reject(new Error('no model in API tests')), modelId: 'fake', modes: {} as RunTurnDeps['modes'] },
        info: { model: 'fake-model', provider: 'fake' },
      },
      { demoCode: 'demo-code', presenterCode: 'presenter-code', cookieSecret: 's'.repeat(32), log: () => {} },
    )
    const visit = async (code: string) => {
      const entered = await app.request('/api/demo/enter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) })
      const cookie = /(vitruvian_demo=[^;]+)/.exec(entered.headers.get('set-cookie') ?? '')![1]!
      return (method: string, path: string) =>
        app.request(`/api/lectures/${SEED_IDS.lecture}/lesson-plan${path}`, { method, headers: { Cookie: cookie, 'X-User-Id': 'prof-mueller', 'Content-Type': 'application/json' } })
    }

    const visitor = await visit('demo-code')
    const writes = [
      ['POST', '/suggest'],
      ['PUT', '/concepts'],
      ['POST', '/questions'],
      ['POST', '/concepts/x/questions'],
      ['PUT', '/questions/x'],
      ['DELETE', '/questions/x'],
      ['POST', '/questions/x/rewrite'],
      ['POST', '/questions/x/confirm'],
      ['POST', '/approve'],
    ] as const
    for (const [method, path] of writes) {
      const res = await visitor(method, path)
      expect([path, res.status, ((await res.json()) as { error: string }).error]).toEqual([path, 403, 'demo_read_only'])
    }
    expect(aiCalls).toBe(0)
    expect((await (await visit('presenter-code'))('POST', '/suggest')).status).toBe(200)
  })

  it('takes 3 to 5 concepts, suggested or typed', async () => {
    const { call } = await setup()
    const { body } = await call('POST', '/suggest')
    const [a, b] = body.plan.suggestions
    expect((await call('PUT', '/concepts', { concepts: [a, b] })).status).toBe(400)
    expect((await call('PUT', '/concepts', { concepts: ['1', '2', '3', '4', '5', '6'].map((name) => ({ name })) })).status).toBe(400)

    const chosen = await call('PUT', '/concepts', { concepts: [{ id: a.id, name: a.name }, { id: b.id, name: b.name }, { name: 'Epsilon delta' }] })
    expect(chosen.status).toBe(200)
    const typed = chosen.body.plan.concepts[2]
    expect(typed).toMatchObject({ id: 'epsilon-delta', source: 'teacher', keyIdea: 'Understand Epsilon delta.' })
    expect(typed.misconceptions).toHaveLength(2)
  })

  it('rewrites a question the second AI rejects, and keeps it flagged if it still fails', async () => {
    const { call } = await setup(fakeAi({ solve: async (_s, o) => ({ chosenOptionId: o.find((x) => x.text.startsWith('wrong'))!.id, alsoDefensibleOptionIds: [] }) }))
    await call('POST', '/suggest')
    const { body } = await call('POST', '/questions')
    expect(requests.filter((r) => r.conceptName === 'Functions')).toHaveLength(3)
    expect(requests.at(-1)?.instruction).toContain('rejected')
    expect(body.plan.questions.every((q) => q.check.status === 'flagged')).toBe(true)

    const refused = await call('POST', '/approve')
    expect(refused.status).toBe(409)
    expect(refused.body.message).toContain('flagged')

    for (const q of body.plan.questions) await call('POST', `/questions/${q.id}/confirm`)
    expect((await call('POST', '/approve')).status).toBe(200)
  })

  it("lets the professor edit, add, remove and ask for a different question", async () => {
    const { call } = await setup()
    await call('POST', '/suggest')
    const first = (await call('POST', '/questions')).body.plan.questions[0]

    const own = {
      stem: 'My own question',
      options: [
        { text: 'right mine', correct: true },
        { text: 'wrong mine 1', correct: false },
        { text: 'wrong mine 2', correct: false },
      ],
    }
    const added = await call('POST', `/concepts/${first.conceptId}/questions`, own)
    const mine = added.body.plan.questions.at(-1)!
    expect(mine).toMatchObject({ source: 'teacher', stem: 'My own question' })
    expect(mine.options.filter((o) => !o.correct).every((o) => o.misconceptionId)).toBe(true)

    const edited = await call('PUT', `/questions/${first.id}`, own)
    expect(edited.body.plan.questions.find((q) => q.id === first.id)?.stem).toBe('My own question')

    const rewritten = await call('POST', `/questions/${mine.id}/rewrite`, { instruction: 'use a graph' })
    expect(requests.at(-1)?.instruction).toContain('use a graph')
    expect(rewritten.body.plan.questions.some((q) => q.id === mine.id)).toBe(false)

    const removed = await call('DELETE', `/questions/${first.id}`)
    expect(removed.body.plan.questions.some((q) => q.id === first.id)).toBe(false)
  })

  it('refuses approval while a concept has too few questions', async () => {
    const { call } = await setup()
    await call('POST', '/suggest')
    const res = await call('POST', '/approve')
    expect(res.status).toBe(409)
    expect(res.body.message).toContain('at least 2 questions')
  })

  it('changes nothing when the AI fails', async () => {
    const { call } = await setup(fakeAi({ suggestConcepts: () => Promise.reject(new Error('timeout')) }))
    expect((await call('POST', '/suggest')).status).toBe(502)
    expect((await call('GET', '')).status).toBe(404)
  })

  it('keeps the id of a concept already on the roadmap, with its scenes', async () => {
    const { call, store, lectureId } = await setup()
    await store.publishRoadmap(lectureId, { nodes: [{ id: 'fn-node', title: 'Functions', summary: 'Old', isKey: false, sceneIds: ['scene-1'] }], edges: [] })
    await call('POST', '/suggest')
    await call('POST', '/questions')
    await call('POST', '/approve')
    expect((await store.getRoadmap(lectureId, 'published'))?.nodes[0]).toMatchObject({ id: 'fn-node', sceneIds: ['scene-1'], summary: 'Old' })
  })

  it('does not overwrite a saved plan when the file store fails', async () => {
    const { call, blobs } = await setup()
    await call('POST', '/suggest')
    let writes = 0
    setPlanBlobs({
      put: async () => void writes++,
      get: async () => {
        throw new Error('network down')
      },
    })
    expect((await call('POST', '/suggest')).status).toBe(502)
    expect(writes).toBe(0)
    setPlanBlobs(blobs)
    expect((await call('GET', '')).status).toBe(200)
  })

  it('survives a restart', async () => {
    const { call, lectureId, blobs } = await setup()
    await call('POST', '/suggest')
    await call('POST', '/questions')
    await call('POST', '/approve')
    setPlanBlobs(blobs) // forgets what was loaded, as a new process would
    const after = await call('GET', '')
    expect(after.body.plan.approvedAt).not.toBeNull()
    expect(foundationalFor(lectureId, 'limits')?.pool).toHaveLength(3)
  })
})
