import { afterEach, describe, expect, it } from 'vitest'
import type { RunTurnDeps } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { DEMO_LECTURE_ID, registerFoundational } from '../server/socratic/foundational'
import { clearSuggestionCache, setSuggestionWriter } from '../server/socratic/suggestion'
import type { QuestionSuggestion, SocraticReport } from '../shared/modes/socratic'
import type { User } from '../shared/core'

const teacher: User = { id: 'prof-mueller', role: 'teacher', name: 'Prof. Mueller', profile: {} }
const otherTeacher: User = { id: 'prof-other', role: 'teacher', name: 'Prof. Other', profile: {} }
const alex: User = { id: 'student-alex', role: 'student', name: 'Alex', profile: {} }

function setup(lectureId: string) {
  const store = createMemoryStore({
    users: [teacher, otherTeacher, alex],
    courses: [{ id: 'course-1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
    lectures: [{ id: lectureId, courseId: 'course-1', title: 'Limits', scheduledAt: '2026-11-29T09:00:00.000Z', orderIndex: 1, meta: {} }],
  })
  const app = createApp({
    store,
    runTurn: async () => {},
    ingestDocument: async () => {
      throw new Error('not used')
    },
    turnDeps: { model: () => Promise.reject(new Error('no model in API tests')), modelId: 'fake', modes: {} as RunTurnDeps['modes'] },
    info: { model: 'fake-model', provider: 'fake' },
  })
  const call = (user: User, method: string, path: string) =>
    app.request(path, { method, headers: { 'X-User-Id': user.id, 'Content-Type': 'application/json' }, body: method === 'POST' ? '{}' : undefined })
  return { call, store }
}

afterEach(() => {
  setSuggestionWriter(null)
  clearSuggestionCache()
})

describe('GET /api/lectures/:id/socratic-report', () => {
  it('gives the teacher the simulated demo class by default, labelled as such', async () => {
    const { call } = setup(DEMO_LECTURE_ID)
    const res = await call(teacher, 'GET', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report`)
    expect(res.status).toBe(200)
    const report = (await res.json()) as SocraticReport
    expect(report.simulatedStudents).toBe(30)
    expect(report).toMatchObject({ cohort: 'simulated', demoClassAvailable: true, roster: 30 })
    expect(report.topics.map((t) => t.nodeId)).toEqual(precalcDemoLessons.map((l) => l.conceptId))
    expect(JSON.stringify(report)).not.toMatch(/sim-\d\d|student-alex/) // class level only
  })

  it('never mixes the demo class with real students: a small real cohort stays private on the demo lecture', async () => {
    const { call, store } = setup(DEMO_LECTURE_ID)
    const { id: sessionId } = await store.getOrCreateSession({ userId: alex.id, lectureId: DEMO_LECTURE_ID, kind: 'student', mode: 'socratic' })
    const q = precalcDemoLessons[0].pool[0]
    await store.saveAnswerWithResult(
      {
        sessionId,
        studentId: alex.id,
        lectureId: DEMO_LECTURE_ID,
        nodeId: q.conceptId,
        toolUseId: 'real-1',
        mode: 'socratic',
        questionKind: 'ask_socratic',
        correct: false,
        confidence: 70,
        dontKnow: false,
        studentText: null,
        meta: { source: 'foundational', questionId: q.id, stem: q.stem, pickedLabel: q.options[0].text, misconceptionId: 'fx-plus-h-adds', difficulty: 3 },
      },
      { sessionId, role: 'user', mode: 'socratic', modelId: null, content: [{ type: 'text', text: 'answer' }], uiPayload: null, status: 'complete' } as never,
    )
    const get = async (query: string) => (await (await call(teacher, 'GET', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report${query}`)).json()) as SocraticReport
    const statsOf = (r: SocraticReport) => r.questions.find((x) => x.questionId === q.id)!

    const real = await get('?cohort=students')
    expect(real).toMatchObject({ cohort: 'students', simulatedStudents: 0, roster: null })
    expect(statsOf(real)).toMatchObject({ answered: null, hidden: true, options: null, correctRate: null, topMisconception: null })
    expect(real.questions.every((x) => x.hidden)).toBe(true)
    expect(real.firstTry.classAverage).toBeNull()
    expect(real.hardest).toEqual([])

    // the demo class is unchanged by the real answer, so there is nothing to subtract
    const demo = await get('')
    const empty = setup(DEMO_LECTURE_ID)
    const before = (await (await empty.call(teacher, 'GET', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report`)).json()) as SocraticReport
    expect(demo).toEqual(before)

    // and no suggestion is written from one real student's answer
    expect((await call(teacher, 'POST', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report/questions/${q.id}/suggestion?cohort=students`)).status).toBe(409)
    expect((await call(teacher, 'GET', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report?cohort=both`)).status).toBe(400)
  })

  it('is for the lecture’s teacher only', async () => {
    const { call } = setup(DEMO_LECTURE_ID)
    expect((await call(alex, 'GET', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report`)).status).toBe(403)
    expect((await call(otherTeacher, 'GET', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report`)).status).toBe(403)
    expect((await call(alex, 'POST', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report/questions/fg-1/suggestion`)).status).toBe(403)
  })

  it('has no simulated class outside the demo lecture, and an empty report (not a 404) without foundational questions', async () => {
    const plain = await setup('lec-plain').call(teacher, 'GET', '/api/lectures/lec-plain/socratic-report')
    expect(plain.status).toBe(200)
    expect(await plain.json()).toMatchObject({ cohort: 'students', questions: [], topics: [], simulatedStudents: 0, lecturerSignals: [] })
    registerFoundational('lec-real', precalcDemoLessons)
    const res = await setup('lec-real').call(teacher, 'GET', '/api/lectures/lec-real/socratic-report')
    const report = (await res.json()) as SocraticReport
    expect(report.simulatedStudents).toBe(0)
    expect(report.questions.every((q) => q.hidden)).toBe(true) // nobody has answered yet
  })
})

describe('POST .../socratic-report/questions/:questionId/suggestion', () => {
  it('returns the AI suggestion for a question', async () => {
    setSuggestionWriter(async (input) => ({ reviseConcepts: ['Expanding $(a+h)^2$'], adaptLesson: `Open with ${input.stats.questionId}.`, slideHint: null }))
    const res = await setup(DEMO_LECTURE_ID).call(teacher, 'POST', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report/questions/fg-1/suggestion`)
    expect(res.status).toBe(200)
    expect((await res.json()) as QuestionSuggestion).toEqual({ reviseConcepts: ['Expanding $(a+h)^2$'], adaptLesson: 'Open with fg-1.', slideHint: null, source: 'ai' })
  })

  it('falls back to the template when the AI fails, and 404s for an unknown question', async () => {
    setSuggestionWriter(async () => {
      throw new Error('down')
    })
    const { call } = setup(DEMO_LECTURE_ID)
    const res = await call(teacher, 'POST', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report/questions/fg-1/suggestion`)
    expect(((await res.json()) as QuestionSuggestion).source).toBe('template')
    expect((await call(teacher, 'POST', `/api/lectures/${DEMO_LECTURE_ID}/socratic-report/questions/nope/suggestion`)).status).toBe(404)
  })
})
