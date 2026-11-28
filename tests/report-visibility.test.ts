import { describe, expect, it } from 'vitest'
import { createMemoryStore } from '../server/db/memory-store'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { DEMO_LECTURE_ID } from '../server/socratic/foundational'
import { loadSocraticReport } from '../server/socratic/report-data'
import type { User } from '../shared/core'

// The public demo gives each visitor their own sandbox students. The professor's report (real-students cohort) must count
// only the students the visitor may see; without a visible set (no demo gate) it counts everyone.
const teacher: User = { id: 'prof-mueller', role: 'teacher', name: 'Prof. Mueller', profile: {} }
const students: User[] = ['s1', 's2', 's3'].map((id) => ({ id, role: 'student', name: id, profile: {} }))

async function storeWithThreeAnswers() {
  const store = createMemoryStore({
    users: [teacher, ...students],
    courses: [{ id: 'course-1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00.000Z' }],
    lectures: [{ id: DEMO_LECTURE_ID, courseId: 'course-1', title: 'Limits', scheduledAt: '2026-11-29T09:00:00.000Z', orderIndex: 1, meta: {} }],
  })
  const q = precalcDemoLessons[0].pool[0]
  for (const st of students) {
    const { id: sessionId } = await store.getOrCreateSession({ userId: st.id, lectureId: DEMO_LECTURE_ID, kind: 'student', mode: 'socratic' })
    await store.saveAnswerWithResult(
      {
        sessionId,
        studentId: st.id,
        lectureId: DEMO_LECTURE_ID,
        nodeId: q.conceptId,
        toolUseId: `t-${st.id}`,
        mode: 'socratic',
        questionKind: 'ask_socratic',
        correct: true,
        confidence: 70,
        dontKnow: false,
        studentText: null,
        meta: { source: 'foundational', questionId: q.id, stem: q.stem, pickedLabel: q.options[0].text, difficulty: 3 },
      },
      { sessionId, role: 'user', mode: 'socratic', modelId: null, content: [{ type: 'text', text: 'answer' }], uiPayload: null, status: 'complete' } as never,
    )
  }
  return store
}

describe('Socratic report visibility (public demo)', () => {
  it('counts every student without a visible set, and only the visible ones with it', async () => {
    const store = await storeWithThreeAnswers()
    const all = await loadSocraticReport(store, DEMO_LECTURE_ID, 'students')
    expect(all?.roster).toBe(3)
    const own = await loadSocraticReport(store, DEMO_LECTURE_ID, 'students', new Set(['s1', 's2', 's3']))
    expect(own?.roster).toBe(3)
    // A visitor who sees none of these students gets nothing from them (below the anonymity group: withheld).
    const other = await loadSocraticReport(store, DEMO_LECTURE_ID, 'students', new Set(['someone-else']))
    expect(other?.roster).toBeNull()
    expect(other?.questions.every((x) => x.hidden)).toBe(true)
  })
})
