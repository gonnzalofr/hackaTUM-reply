/**
 * What the tutor adds to the professor's Socratic report: `flag_for_lecturer` (stored and validated), the flags and the
 * `ask_check` misconceptions per concept, and who they are counted over (visible students who worked on the lecture).
 */
import { describe, expect, it } from 'vitest'
import type { ContentBlockParam } from '@anthropic-ai/sdk/resources/messages'
import type { ModeId, SSEEvent, User } from '../shared/core'
import type { Roadmap } from '../shared/roadmap'
import { buildEffectiveRoadmap } from '../shared/roadmap'
import type { SocraticReport } from '../shared/modes/socratic'
import { MODES } from '../server/agent/modes'
import { runTurn } from '../server/agent/core/run-turn'
import type { RunTurnDeps, ToolDef, TurnCtx } from '../server/agent/core/contracts'
import { askCheckTool } from '../server/agent/shared/tools/ask-check'
import { collectFlags, flagForLecturerTool } from '../server/agent/shared/tools/flag-for-lecturer'
import { createApp } from '../server/app'
import { createMemoryStore } from '../server/db/memory-store'
import type { DataStore } from '../server/db/ports'
import { createScriptedModelFn, reply, textBlock, toolUseBlock } from '../server/llm/fake'
import { DEMO_LECTURE_ID } from '../server/socratic/foundational'
import { loadSocraticReport } from '../server/socratic/report-data'

const L = DEMO_LECTURE_ID
const teacher: User = { id: 'prof', role: 'teacher', name: 'Prof', profile: {} }
const otherTeacher: User = { id: 'prof2', role: 'teacher', name: 'Prof 2', profile: {} }
const student = (id: string, name: string): User => ({ id, role: 'student', name, profile: {} })
const [alex, sam, kim, zoe] = [student('alex', 'Alex'), student('sam', 'Sam'), student('kim', 'Kim'), student('zoe', 'Zoe')]

// The three demo concepts all have the professor's foundational questions; the checks here come from the visual mode's `ask_check`.
const roadmap: Roadmap = {
  lectureId: L,
  status: 'published',
  version: 1,
  updatedAt: '2026-11-28T10:00:00Z',
  nodes: [
    { id: 'functions-and-graphs', title: 'Functions and graphs', summary: 's', isKey: true },
    { id: 'average-rate-of-change', title: 'Average rate of change', summary: 's', isKey: true },
    { id: 'secant-to-tangent', title: 'From secant to tangent', summary: 's', isKey: true },
  ],
  edges: [],
}
const NODE = 'secant-to-tangent'

function seeded(users: User[] = [teacher, otherTeacher, alex, sam, kim, zoe]): DataStore {
  return createMemoryStore({
    users,
    courses: [{ id: 'c1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00Z' }],
    lectures: [{ id: L, courseId: 'c1', title: 'Limits', scheduledAt: null, orderIndex: 1, meta: {} }],
    roadmaps: [roadmap],
  })
}

async function ctxFor(store: DataStore, user: User, mode: ModeId = 'socratic', lectureId = L): Promise<TurnCtx> {
  const session = await store.getOrCreateSession({ userId: user.id, lectureId, kind: 'student', mode })
  return { store, user, session, mode, roadmap: buildEffectiveRoadmap({ ...roadmap, lectureId }, null, null), signal: new AbortController().signal, now: () => new Date('2026-11-28T12:00:00Z'), scratch: new Map() }
}

/** What the loop stores for a tool call the model made and the tool answered. */
async function storeCall(store: DataStore, ctx: TurnCtx, tool: ToolDef, input: unknown, id: string) {
  const result = await tool.run(tool.input.parse(input), ctx)
  const call: ContentBlockParam = { type: 'tool_use', id, name: tool.name, input }
  const out: ContentBlockParam = { type: 'tool_result', tool_use_id: id, content: result.model, ...(result.isError ? { is_error: true } : {}) }
  await store.appendMessage(ctx.session.id, { sessionId: ctx.session.id, role: 'assistant', mode: ctx.mode, modelId: null, content: [call], uiPayload: null, status: 'ok' })
  await store.appendMessage(ctx.session.id, { sessionId: ctx.session.id, role: 'user', mode: ctx.mode, modelId: null, content: [out], uiPayload: null, status: 'ok' })
  return result
}

/** An `ask_check` answer row as the tool stores it. */
async function checkAnswer(store: DataStore, who: User, toolUseId: string, correct: boolean, meta: Record<string, unknown> = {}, nodeId = NODE, lectureId = L) {
  const { id: sessionId } = await store.getOrCreateSession({ userId: who.id, lectureId, kind: 'student', mode: 'visual' })
  await store.saveAnswerWithResult(
    { sessionId, studentId: who.id, lectureId, nodeId, toolUseId, mode: 'visual', questionKind: 'ask_check', correct, confidence: 70, dontKnow: false, studentText: null, meta },
    { sessionId, role: 'user', mode: 'visual', modelId: null, content: [], uiPayload: null, status: 'ok' },
  )
}

const CHECK = {
  type: 'check', nodeId: NODE, question: 'What is the limit?',
  options: [
    { label: 'the value at the point', value: 'a', misconceptionId: 'value-is-limit' },
    { label: 'the value approached', value: 'b' },
    { label: 'infinity', value: 'c', misconceptionId: 'blow-up' },
  ],
  explanation: 'e', correctAnswer: 'b',
}

describe('ask_check: what the answer records for the report', () => {
  it('stores the misconception id with the option text the student saw, and accepts a null id on the correct option', async () => {
    const parsed = askCheckTool.input.parse({ ...CHECK, options: CHECK.options.map((o) => (o.value === 'b' ? { ...o, misconceptionId: null } : o)) }) as typeof CHECK
    const ctx = await ctxFor(seeded(), alex)
    const wrong = askCheckTool.onAnswer!(parsed, { dontKnow: false, values: ['a', 'c'], confidence: 60 }, ctx)
    expect(wrong.meta).toMatchObject({
      misconceptionIds: ['value-is-limit', 'blow-up'],
      misconceptions: [{ id: 'value-is-limit', text: 'the value at the point' }, { id: 'blow-up', text: 'infinity' }],
    })
    expect(askCheckTool.onAnswer!(parsed, { dontKnow: false, values: ['b'], confidence: 80 }, ctx).meta).not.toHaveProperty('misconceptionIds')
  })
})

describe('flag_for_lecturer', () => {
  it('is a non-terminal, persisted tool offered by the socratic and the visual mode, and by no other', () => {
    expect(flagForLecturerTool).toMatchObject({ name: 'flag_for_lecturer', endsTurn: false, persistResult: true })
    const has = (id: ModeId) => MODES[id].tools({} as TurnCtx).some((t) => t.name === 'flag_for_lecturer')
    expect([has('socratic'), has('visual'), has('practice'), has('diagnose'), has('teacher-roadmap')]).toEqual([true, true, false, false, false])
  })

  it('accepts only published roadmap nodes: a node the tutor added for this student is refused, and the model is told to flag the concept it supports', async () => {
    const store = seeded()
    const ctx = await ctxFor(store, alex)
    const overlay = { nodeStates: {}, addedNodes: [{ id: 'extra-limits-intro', title: 'Limits intro', attachesTo: NODE, reason: 'r', addedAt: '2026-11-28T11:00:00Z' }] }
    const withAdded = { ...ctx, roadmap: buildEffectiveRoadmap(roadmap, overlay, null) }
    expect(withAdded.roadmap!.nodes.map((n) => n.id)).toContain('extra-limits-intro')
    const added = await storeCall(store, withAdded, flagForLecturerTool, { nodeId: 'extra-limits-intro', reason: 'stuck' }, 'a1')
    expect(added.isError).toBe(true)
    expect(added.model).toMatch(/published/i)
    expect(added.model).toContain(NODE)
    expect(await collectFlags(store, L)).toEqual([])
    const base = await storeCall(store, withAdded, flagForLecturerTool, { nodeId: NODE, reason: 'stuck' }, 'a2')
    expect(base.isError).toBeFalsy()
    expect(await collectFlags(store, L)).toMatchObject([{ nodeId: NODE }])
  })

  it('stores a valid flag, rejects an unknown node, and ignores a second flag for the same student and concept', async () => {
    const store = seeded()
    const ctx = await ctxFor(store, alex)
    const bad = await storeCall(store, ctx, flagForLecturerTool, { nodeId: 'nope', reason: 'r' }, 'f0')
    expect(bad.isError).toBe(true)
    expect(bad.model).toContain("not in this lecture's roadmap")

    const ok = await storeCall(store, ctx, flagForLecturerTool, { nodeId: NODE, reason: 'Keeps reading the limit as the value at the point', misconception: 'I just plug in the number' }, 'f1')
    expect(ok.isError).toBeFalsy()
    expect(ok.ui).toBeUndefined() // nothing for the student's screen

    const nextTurn = await ctxFor(store, alex) // a later turn: fresh scratch, so only the stored flag can say "already"
    const dup = await storeCall(store, nextTurn, flagForLecturerTool, { nodeId: NODE, reason: 'again' }, 'f2')
    expect(dup.isError).toBeFalsy()
    expect(dup.model).toMatch(/already/i)

    expect(await collectFlags(store, L)).toMatchObject([{ studentId: 'alex', nodeId: NODE, reason: 'Keeps reading the limit as the value at the point', misconception: 'I just plug in the number' }])

    await storeCall(store, await ctxFor(store, sam), flagForLecturerTool, { nodeId: NODE, reason: 'lost' }, 'g1') // another student, same concept
    await storeCall(store, ctx, flagForLecturerTool, { nodeId: 'average-rate-of-change', reason: 'lost' }, 'f3') // same student, another concept
    expect(await collectFlags(store, L)).toHaveLength(3)
  })

  it('refuses two flags for one concept inside one turn, before either is stored', async () => {
    const ctx = await ctxFor(seeded(), alex)
    const first = await flagForLecturerTool.run(flagForLecturerTool.input.parse({ nodeId: NODE, reason: 'r' }), ctx)
    const second = await flagForLecturerTool.run(flagForLecturerTool.input.parse({ nodeId: NODE, reason: 'r2' }), ctx)
    expect(first.model).not.toMatch(/already/i)
    expect(second.model).toMatch(/already/i)
  })

  it('works through the real turn loop, in the visual mode too: the flag is stored and the student sees no card', async () => {
    for (const mode of ['socratic', 'visual'] as const) {
      const store = seeded()
      const session = await store.getOrCreateSession({ userId: alex.id, lectureId: L, kind: 'student', mode })
      const model = createScriptedModelFn([reply([textBlock('Noted.'), toolUseBlock('flag_for_lecturer', { nodeId: NODE, reason: 'Still confuses the limit with the value' }, 'fl1')]), reply([textBlock('Let us try a smaller case.')])])
      const events: SSEEvent[] = []
      const deps: RunTurnDeps = { store, model, modelId: 'fake', modes: MODES }
      await runTurn(deps, { sessionId: session.id, userId: alex.id, input: { type: 'text', text: 'I give up' }, emit: (e) => events.push(e) })
      expect(await collectFlags(store, L), mode).toMatchObject([{ studentId: 'alex', nodeId: NODE }])
      expect(events.filter((e) => e.type === 'tool_card'), mode).toHaveLength(0)
    }
  })
})

/**
 * Alex, Sam, Kim and Zoe answered checks on NODE:
 *   - Alex, Sam and Kim (3 distinct students >= MIN_GROUP) picked `value-is-limit` (Sam has an older id-only row);
 *   - Kim and Zoe (2 distinct students < MIN_GROUP) picked `blow-up` (must be suppressed);
 *   - Alex, Sam and Kim (3 distinct students >= MIN_GROUP) were flagged on NODE;
 *   - Zoe alone (1 student < MIN_GROUP) was flagged on `average-rate-of-change` (must be suppressed).
 */
async function seededClass(extra?: (store: DataStore) => Promise<void>) {
  const store = seeded()
  const typed = (id: string, text: string) => ({ selected: ['x'], misconceptionIds: [id], misconceptions: [{ id, text }] })
  await checkAnswer(store, alex, 't1', false, typed('value-is-limit', 'the value at the point'))
  await checkAnswer(store, sam, 't2', false, { selected: ['a'], misconceptionIds: ['value-is-limit'] }) // an older row: id only
  await checkAnswer(store, kim, 't3', false, typed('value-is-limit', 'the value at the point'))
  await checkAnswer(store, kim, 't4', false, typed('blow-up', 'infinity'))
  await checkAnswer(store, zoe, 't5', false, typed('blow-up', 'infinity'))
  await checkAnswer(store, kim, 't6', true, { selected: ['b'] })
  await storeCall(store, await ctxFor(store, alex), flagForLecturerTool, { nodeId: NODE, reason: 'Plugs the number in every time', misconception: 'I just plug in the number' }, 'f1')
  await storeCall(store, await ctxFor(store, sam), flagForLecturerTool, { nodeId: NODE, reason: 'Confuses f(a) with the limit', misconception: 'Limit equals value' }, 'f2')
  await storeCall(store, await ctxFor(store, kim), flagForLecturerTool, { nodeId: NODE, reason: 'Substitutes h = 0 immediately', misconception: 'Zero over zero is zero' }, 'f3')
  await storeCall(store, await ctxFor(store, zoe), flagForLecturerTool, { nodeId: 'average-rate-of-change', reason: 'Zoe is stuck alone', misconception: 'Slope is rise times run' }, 'f4')
  await extra?.(store)
  return store
}

describe('Socratic report carries the tutor additions (strictly class-level, MIN_GROUP = 3)', () => {
  it('aggregates flags and ask_check misconceptions at class level, omits < 3 groups, and leaks no student info or quotes', async () => {
    const report = (await loadSocraticReport(await seededClass(), L, 'students'))!
    expect(report.lecturerSignals).toEqual([
      {
        nodeId: NODE,
        title: 'From secant to tangent',
        flaggedStudents: 3,
        misconceptions: [{ id: 'value-is-limit', text: 'the value at the point', students: 3 }],
      },
    ])
    const json = JSON.stringify(report.lecturerSignals)
    expect(json).not.toMatch(/Alex|Sam|Kim|Zoe|alex|sam|kim|zoe|studentName|studentId|Plugs the number|I just plug in|Confuses f\(a\)|Substitutes h = 0|blow-up|average-rate-of-change|Slope is rise/)
  })

  it('keeps every field of the existing report and leaves the simulated class free of real flags and picks', async () => {
    const store = await seededClass()
    const students = (await loadSocraticReport(store, L, 'students'))!
    const { lecturerSignals: _signals, ...rest } = students
    expect(rest.cohort).toBe('students')
    expect(rest.topics.map((t) => t.nodeId)).toEqual(['functions-and-graphs', 'average-rate-of-change', 'secant-to-tangent']) // foundational Socratic topics are untouched
    const simulated = (await loadSocraticReport(store, L, 'simulated'))!
    expect(simulated.lecturerSignals).toBeUndefined()
    expect(JSON.stringify(simulated)).not.toContain('Plugs the number')
  })

  it('withholds both tutor flag counts and misconceptions below MIN_GROUP (3)', async () => {
    const store = await seededClass()
    // Fewer than 3 visible students: everything is withheld (no flags, no misconceptions).
    const two = (await loadSocraticReport(store, L, 'students', new Set(['alex', 'sam'])))!
    expect(two.lecturerSignals).toEqual([])
    expect(JSON.stringify(two)).not.toMatch(/Alex|Sam|Plugs the number|value-is-limit/)

    // 3 visible students where only 1 is flagged and no single misconception has >= 3 distinct students -> omitted.
    const smallGroups = seeded()
    const typed = (id: string, text: string) => ({ selected: ['x'], misconceptionIds: [id], misconceptions: [{ id, text }] })
    await checkAnswer(smallGroups, alex, 'a1', false, typed('value-is-limit', 'the value at the point'))
    await checkAnswer(smallGroups, alex, 'a2', false, typed('value-is-limit', 'the value at the point')) // same student twice = still 1
    await checkAnswer(smallGroups, sam, 'a3', false, typed('value-is-limit', 'the value at the point')) // 2 distinct students < 3
    await checkAnswer(smallGroups, kim, 'a4', false, typed('blow-up', 'infinity')) // 1 distinct student < 3
    await storeCall(smallGroups, await ctxFor(smallGroups, alex), flagForLecturerTool, { nodeId: NODE, reason: 'Stuck once' }, 'g1')
    await storeCall(smallGroups, await ctxFor(smallGroups, sam), flagForLecturerTool, { nodeId: NODE, reason: 'Stuck twice' }, 'g2')
    const r = (await loadSocraticReport(smallGroups, L, 'students'))!
    expect(r.lecturerSignals).toEqual([])

    // When 3 distinct students pick a misconception but only 2 are flagged, misconceptions show while flaggedStudents stays null.
    await checkAnswer(smallGroups, kim, 'a5', false, typed('value-is-limit', 'the value at the point'))
    const partial = (await loadSocraticReport(smallGroups, L, 'students'))!
    expect(partial.lecturerSignals).toEqual([
      {
        nodeId: NODE,
        title: 'From secant to tangent',
        flaggedStudents: null,
        misconceptions: [{ id: 'value-is-limit', text: 'the value at the point', students: 3 }],
      },
    ])
  })

  it('shows flaggedStudents (>= 3) with null misconceptions when fewer than 3 students answered ask_check', async () => {
    const store = seeded()
    for (const u of [alex, sam, kim]) {
      await store.saveStudentOverlay(u.id, L, { addedNodes: [], nodeStates: { [NODE]: 'struggling' } })
      await storeCall(store, await ctxFor(store, u), flagForLecturerTool, { nodeId: NODE, reason: `reason-${u.id}` }, `fl-${u.id}`)
    }
    const report = (await loadSocraticReport(store, L, 'students'))!
    expect(report.lecturerSignals).toEqual([{ nodeId: NODE, title: 'From secant to tangent', flaggedStudents: 3, misconceptions: null }])
    expect(JSON.stringify(report.lecturerSignals)).not.toMatch(/reason-|alex|sam|kim/i)
  })

  it('counts only the visible students: a foreign sandbox cannot push a count over MIN_GROUP', async () => {
    const store = await seededClass()
    // Only 2 of the 3 flagged students (`alex`, `sam`) + `zoe` (not flagged on NODE, didn't pick value-is-limit) are visible.
    const mine = (await loadSocraticReport(store, L, 'students', new Set(['alex', 'sam', 'zoe'])))!
    expect(mine.lecturerSignals).toEqual([])
    // With all 3 (`alex`, `sam`, `kim`) visible, the class-level signal appears.
    const three = (await loadSocraticReport(store, L, 'students', new Set(['alex', 'sam', 'kim'])))!
    expect(three.lecturerSignals).toEqual([
      {
        nodeId: NODE,
        title: 'From secant to tangent',
        flaggedStudents: 3,
        misconceptions: [{ id: 'value-is-limit', text: 'the value at the point', students: 3 }],
      },
    ])
  })

  it('leaves out a student who never worked on the lecture, even with a flag stored', async () => {
    const store = seeded()
    for (const u of [alex, sam]) {
      await store.saveStudentOverlay(u.id, L, { addedNodes: [], nodeStates: { [NODE]: 'struggling' } })
      await storeCall(store, await ctxFor(store, u), flagForLecturerTool, { nodeId: NODE, reason: 'stuck' }, `f-${u.id}`)
    }
    // Kim has a session and a flag, but no answer and no overlay: must not count as the 3rd student.
    await storeCall(store, await ctxFor(store, kim), flagForLecturerTool, { nodeId: NODE, reason: 'stuck' }, 'f-kim')
    const report = (await loadSocraticReport(store, L, 'students'))!
    expect(report.lecturerSignals).toEqual([])
  })

  it('does not count foundational-pipeline answers (ask_socratic) as ask_check misconceptions', async () => {
    const store = await seededClass()
    for (const u of [alex, sam, kim]) {
      const { id: sessionId } = await store.getOrCreateSession({ userId: u.id, lectureId: L, kind: 'student', mode: 'socratic' })
      await store.saveAnswerWithResult(
        { sessionId, studentId: u.id, lectureId: L, nodeId: NODE, toolUseId: `s-${u.id}`, mode: 'socratic', questionKind: 'ask_socratic', correct: false, confidence: 70, dontKnow: false, studentText: null, meta: { source: 'foundational', misconceptionId: 'x-only', misconceptionIds: ['x-only'], misconceptions: [{ id: 'x-only', text: 'nope' }] } },
        { sessionId, role: 'user', mode: 'socratic', modelId: null, content: [], uiPayload: null, status: 'ok' },
      )
    }
    const report = (await loadSocraticReport(store, L, 'students'))!
    expect(JSON.stringify(report.lecturerSignals)).not.toContain('x-only')
  })
})

describe('over HTTP', () => {
  it('the teacher gets class-level signals on /socratic-report with zero per-student data, nobody else does, and no student route shows a flag', async () => {
    const store = await seededClass()
    const app = createApp({ store, runTurn: () => Promise.resolve(), ingestDocument: () => Promise.reject(new Error('no')), turnDeps: { model: createScriptedModelFn([]), modelId: 'fake', modes: MODES }, info: { model: 'fake', provider: 'fake' } })
    const get = (u: User, path: string) => app.request(path, { headers: { 'X-User-Id': u.id } })
    const res = await get(teacher, `/api/lectures/${L}/socratic-report?cohort=students`)
    expect(res.status).toBe(200)
    const bodyText = await res.text()
    expect(bodyText).not.toMatch(/Alex|Sam|Kim|Zoe|studentName|studentId|Plugs the number|I just plug in|blow-up/)
    expect((JSON.parse(bodyText) as SocraticReport).lecturerSignals).toEqual([
      {
        nodeId: NODE,
        title: 'From secant to tangent',
        flaggedStudents: 3,
        misconceptions: [{ id: 'value-is-limit', text: 'the value at the point', students: 3 }],
      },
    ])
    expect((await get(alex, `/api/lectures/${L}/socratic-report?cohort=students`)).status).toBe(403)
    expect((await get(otherTeacher, `/api/lectures/${L}/socratic-report?cohort=students`)).status).toBe(403)
    const session = await store.getOrCreateSession({ userId: 'alex', lectureId: L, kind: 'student', mode: 'socratic' })
    for (const url of [`/api/sessions/${session.id}`, '/api/courses', '/api/courses/c1/lectures', `/api/lectures/${L}/roadmap`, `/api/lectures/${L}/documents`]) {
      const text = await (await get(alex, url)).text()
      expect(text, url).not.toContain('Plugs the number in every time')
      expect(text, url).not.toContain('value-is-limit')
    }
  })
})

// Lecture 2 of the demo (and every course of the seed-courses branch) has no foundational questions: the report used to
// 404, so the tutor's flags for it never reached the teacher.
describe('a lecture without foundational questions', () => {
  const L2 = 'lec-no-questions'
  const classOf = async (students: User[]) => {
    const store = createMemoryStore({
      users: [teacher, ...students],
      courses: [{ id: 'c1', teacherId: teacher.id, title: 'Pre-Calculus', subjectType: 'pre-calculus', createdAt: '2026-11-01T00:00:00Z' }],
      lectures: [{ id: L2, courseId: 'c1', title: 'Derivatives', scheduledAt: null, orderIndex: 2, meta: {} }],
      roadmaps: [{ ...roadmap, lectureId: L2 }],
    })
    for (const [i, s] of students.entries()) {
      await checkAnswer(store, s, `n${i}`, true, {}, NODE, L2)
      await storeCall(store, await ctxFor(store, s, 'socratic', L2), flagForLecturerTool, { nodeId: NODE, reason: 'lost' }, `nf${i}`)
    }
    const app = createApp({ store, runTurn: () => Promise.resolve(), ingestDocument: () => Promise.reject(new Error('no')), turnDeps: { model: createScriptedModelFn([]), modelId: 'fake', modes: MODES }, info: { model: 'fake', provider: 'fake' } })
    return (suffix = '') => app.request(`/api/lectures/${L2}/socratic-report${suffix}`, { headers: { 'X-User-Id': teacher.id } })
  }

  it('returns 200 with empty Socratic sections and the class-level lecturer signals', async () => {
    const get = await classOf([alex, sam, kim])
    const res = await get()
    expect(res.status).toBe(200)
    const report = (await res.json()) as SocraticReport
    expect(report).toMatchObject({ lectureId: L2, cohort: 'students', demoClassAvailable: false, simulatedStudents: 0, topics: [], questions: [], hardest: [] })
    expect(report.participation.foundationalQuestions).toBe(0)
    expect(report.lecturerSignals).toEqual([{ nodeId: NODE, title: 'From secant to tangent', flaggedStudents: 3, misconceptions: [] }])
    expect(JSON.stringify(report)).not.toMatch(/alex|sam|kim|studentId/i)
    expect((await get('?cohort=simulated')).status).toBe(200) // no simulated class here: the real cohort is returned
  })

  it('still withholds a group under MIN_GROUP', async () => {
    const report = (await (await (await classOf([alex, sam]))()).json()) as SocraticReport
    expect(report.lecturerSignals).toEqual([])
  })
})
