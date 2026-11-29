import { describe, expect, it } from 'vitest'
import type { RunTurnDeps } from '../server/agent/core/contracts'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import { DEMO_EDGES, DEMO_EDGES_2, DEMO_NODES, DEMO_NODES_2, SEED_IDS } from '../server/db/seed'
import type { User } from '../shared/core'
import type { LectureReadiness } from '../shared/readiness'
import type { SocraticReport } from '../shared/modes/socratic'
import type { BlobStore } from '../server/ingestion/blob-store'
import { setPlanBlobs } from '../server/socratic/authoring/store'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { DEMO_LECTURE_ID, registerFoundational } from '../server/socratic/foundational'

const teacher: User = { id: 'prof-mueller', role: 'teacher', name: 'Prof. Mueller', profile: {} }
const alex: User = { id: 'student-alex', role: 'student', name: 'Alex', profile: {} }
const sam: User = { id: 'student-sam', role: 'student', name: 'Sam', profile: {} }

const roadmap = (lectureId: string, nodes: typeof DEMO_NODES, edges: typeof DEMO_EDGES) => ({
  lectureId,
  status: 'published' as const,
  version: 1,
  updatedAt: '2026-11-28T10:00:00Z',
  nodes,
  edges,
})

function setup() {
  const store = createMemoryStore({
    users: [teacher, alex, sam],
    courses: [{ id: 'course-1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00Z' }],
    lectures: [
      { id: SEED_IDS.lecture, courseId: 'course-1', title: 'L1', scheduledAt: null, orderIndex: 1, meta: {} },
      { id: SEED_IDS.lecture2, courseId: 'course-1', title: 'L2', scheduledAt: null, orderIndex: 2, meta: {} },
      { id: 'lec-plain', courseId: 'course-1', title: 'Plain', scheduledAt: null, orderIndex: 3, meta: {} },
    ],
    roadmaps: [roadmap(SEED_IDS.lecture, DEMO_NODES, DEMO_EDGES), roadmap(SEED_IDS.lecture2, DEMO_NODES_2, DEMO_EDGES_2), roadmap('lec-plain', DEMO_NODES, DEMO_EDGES)],
  })
  const app = createApp({
    store,
    runTurn: async () => {},
    ingestDocument: async () => {
      throw new Error('not used')
    },
    turnDeps: { model: () => Promise.reject(new Error('no model')), modelId: 'fake', modes: {} as RunTurnDeps['modes'] },
    info: { model: 'fake-model', provider: 'fake' },
  })
  const read = async (lectureId: string, query = '') => {
    const res = await app.request(`/api/lectures/${lectureId}/readiness${query}`, { headers: { 'X-User-Id': teacher.id } })
    expect(res.status).toBe(200)
    const text = await res.text()
    return { body: JSON.parse(text) as LectureReadiness, text }
  }
  const activate = (lectureId: string, nodeId: string) =>
    Promise.all([alex, sam].map((u) => store.saveStudentOverlay(u.id, lectureId, { addedNodes: [], nodeStates: { [nodeId]: 'consolidated' } })))
  const report = async (lectureId: string) => {
    const res = await app.request(`/api/lectures/${lectureId}/socratic-report`, { headers: { 'X-User-Id': teacher.id } })
    expect(res.status).toBe(200)
    return (await res.json()) as SocraticReport
  }
  return { read, report, activate }
}

describe('GET /api/lectures/:id/readiness: the simulated demo class', () => {
  it.each([
    [SEED_IDS.lecture, DEMO_NODES],
    [SEED_IDS.lecture2, DEMO_NODES_2],
  ])('shows class-level data labelled simulated for demo lecture %s while the real students stay under 3', async (lectureId, nodes) => {
    const { read, activate } = setup()
    await activate(lectureId, nodes[0]!.id) // the 2 real students are active: under MIN_GROUP
    const { body, text } = await read(lectureId)
    expect(body).toMatchObject({ cohort: 'simulated', simulatedAvailable: true, simulatedStudents: 30, hidden: false })
    expect(body.summary.students).toBe(27)
    expect(body.nodes).toHaveLength(nodes.length)
    expect(body.nodes.every((n) => n.counts !== null)).toBe(true)
    expect(Object.values(body.nodes[0]!.counts!).reduce((a, b) => a + b, 0)).toBe(27)
    expect(text).not.toMatch(/sim-\d\d|student-|studentId|"Alex"|"Sam"/) // class level only: no simulated or real student appears
    // The real cohort is never mixed in: asking for it gives the 2 real students, withheld.
    const real = (await read(lectureId, '?cohort=students')).body
    expect(real).toMatchObject({ cohort: 'students', simulatedAvailable: true, simulatedStudents: 0, hidden: true })
    expect(real.summary).toEqual({ students: null, ready: null })
    expect(real.nodes.every((n) => n.hidden && n.counts === null && n.answered === null)).toBe(true)
  })

  it('answers on lecture 1 come from the same simulated class as the Socratic report', async () => {
    const { read } = setup()
    const { body } = await read(SEED_IDS.lecture)
    expect(body.nodes.some((n) => n.answered !== null && n.answered > 0 && n.correct !== null)).toBe(true)
  })

  it('lecture 1 reads like a real class the night before: about a third ready, a visible struggling group', async () => {
    const { read } = setup()
    const { body } = await read(SEED_IDS.lecture)
    expect(body.summary.ready).toBeGreaterThanOrEqual(7)
    expect(body.summary.ready).toBeLessThanOrEqual(11)
    const struggling = body.nodes.map((n) => n.counts!.struggling)
    expect(Math.max(...struggling)).toBeGreaterThanOrEqual(5)
    expect(struggling.filter((s) => s >= 5).length).toBeLessThanOrEqual(3) // not every concept
  })

  it("agrees with the Socratic report on whether a simulated class exists once the teacher's own plan is stored", async () => {
    // A teacher plan with her own questions is in the file store but not loaded yet (a restart): the report loads it,
    // so readiness must too, or the two screens disagree about the same lecture.
    const lesson = precalcDemoLessons[0]!
    const own = { ...lesson, pool: lesson.pool.map((q, i) => ({ ...q, id: `teacher-q${i}` })) }
    const files = new Map<string, Uint8Array>()
    const blobs: BlobStore = {
      put: async (k, b) => void files.set(k, b),
      get: async (k) => files.get(k) ?? Promise.reject(Object.assign(new Error('missing'), { code: 'ENOENT' })),
    }
    files.set(`lesson-plans/${encodeURIComponent(DEMO_LECTURE_ID)}.json`, new TextEncoder().encode(JSON.stringify({ draft: {}, approved: [own] })))
    setPlanBlobs(blobs)
    try {
      const { read, report } = setup()
      const readiness = (await read(DEMO_LECTURE_ID)).body
      expect((await report(DEMO_LECTURE_ID)).demoClassAvailable).toBe(false)
      expect(readiness.simulatedAvailable).toBe(false)
      expect(readiness.cohort).toBe('students')
    } finally {
      setPlanBlobs(null)
      registerFoundational(DEMO_LECTURE_ID, precalcDemoLessons)
    }
  })

  it('MIN_GROUP still hides a real-only group of 2 on a lecture without a simulated class', async () => {
    const { read, activate } = setup()
    await activate('lec-plain', DEMO_NODES[0]!.id)
    const { body } = await read('lec-plain')
    expect(body).toMatchObject({ cohort: 'students', simulatedAvailable: false, simulatedStudents: 0, hidden: true })
    expect(body.summary).toEqual({ students: null, ready: null })
    expect(body.nodes.every((n) => n.hidden && n.counts === null)).toBe(true)
    expect((await read('lec-plain', '?cohort=simulated')).body.cohort).toBe('students') // no simulated class to ask for
  })
})
