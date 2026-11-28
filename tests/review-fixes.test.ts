/**
 * Regression tests for the review of the Phase 0 skeleton (PR #16): each one reproduces a finding of the Gemini and
 * Claude reviews on the seeded demo course, with the real mode modules and a scripted model. No database, no AWS.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { acquireSessionLock, LOCK_TTL_MS } from '../server/agent/core/locks'
import { TurnError } from '../server/agent/core/contracts'
import { runTurn } from '../server/agent/core/run-turn'
import { toPublicMessages } from '../server/agent/core/transcript'
import { MODES } from '../server/agent/modes'
import { loadExamBank } from '../server/agent/modes/practice/exam-bank'
import { readMaterialTool } from '../server/agent/shared/tools/read-material'
import { createMemoryStore } from '../server/db/memory-store'
import type { DataStore } from '../server/db/ports'
import { createSeededMemoryStore, SEED_IDS } from '../server/db/seed'
import { createScriptedModelFn, reply, textBlock, toolUseBlock, type ScriptedModel } from '../server/llm/fake'
import { createApp } from '../server/app'
import { setupRepl } from '../scripts/repl-setup'
import type { ModeId, SSEEvent, TurnInput } from '../shared/core'
import { EffectiveRoadmapSchema } from '../shared/roadmap'

const MODEL_ID = 'eu.anthropic.claude-haiku-5-5'

async function boot(mode: ModeId, userId: string = SEED_IDS.alex, kind: 'student' | 'teacher_roadmap' = 'student') {
  const store = await createSeededMemoryStore()
  const session = await store.getOrCreateSession({
    userId,
    lectureId: SEED_IDS.lecture,
    kind,
    mode,
    initialMessage: { sessionId: '', role: 'user', mode, modelId: null, content: [{ type: 'text', text: '<session_anchor>x</session_anchor>' }], uiPayload: null, status: 'ok' },
  })
  return { store, session, userId }
}

async function play(b: { store: DataStore; session: { id: string }; userId: string }, model: ScriptedModel, input: TurnInput): Promise<SSEEvent[]> {
  const events: SSEEvent[] = []
  await runTurn({ store: b.store, model, modelId: MODEL_ID, modes: MODES }, { sessionId: b.session.id, userId: b.userId, input, emit: (e) => events.push(e) })
  return events
}

const ASK = (id: string) =>
  toolUseBlock('ask_check', { type: 'check', nodeId: 'average-rate-of-change', question: 'q?', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], explanation: 'EXPL', correctAnswer: 'a' }, id)

describe('practice: no unearned reveal, seeded bank', () => {
  it('refuses a conclude_problem that follows pose_exam_problem in the same batch (the solution never reaches the browser)', async () => {
    const b = await boot('practice')
    const model = createScriptedModelFn([
      reply([
        textBlock('Here is one.'),
        toolUseBlock('pose_exam_problem', { examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SECRET-SOLUTION-42' }, 't1'),
        toolUseBlock('conclude_problem', { outcome: 'solved', verdict: 'ok', rung: null, missClass: null, retest: false }, 't2'),
      ]),
    ])
    const events = await play(b, model, { type: 'next' })
    const cards = events.filter((e) => e.type === 'tool_card')
    expect(cards.map((c) => c.name)).toEqual(['pose_exam_problem'])
    expect(JSON.stringify(events)).not.toContain('SECRET-SOLUTION-42')
  })

  it('refuses conclude_problem until the learner has written something after the pose', async () => {
    const CONCLUDE = { outcome: 'solved', verdict: 'ok', rung: null, missClass: null, retest: false }
    const pose = reply([textBlock('Here is one.'), toolUseBlock('pose_exam_problem', { examQuestionId: 'exam-q1', mode: 'recall', modelSolution: 'SECRET-SOLUTION-42' }, 'p1')])

    // Only the "Next problem" instruction follows the pose: no working from the learner, so the conclude is refused.
    const b = await boot('practice')
    const model = createScriptedModelFn([pose, reply([textBlock('Concluding.'), toolUseBlock('conclude_problem', CONCLUDE, 'c1')]), reply([textBlock('ok')])])
    await play(b, model, { type: 'next' })
    const refused = await play(b, model, { type: 'next' })
    expect(refused.filter((e) => e.type === 'tool_card')).toEqual([])
    expect(JSON.stringify(refused)).not.toContain('SECRET-SOLUTION-42')
    expect(JSON.stringify(model.requests.at(-1)!.messages)).toContain('the student has not replied to the problem yet')

    // The learner answered: the conclude goes through and reveals the committed solution.
    const b2 = await boot('practice')
    const model2 = createScriptedModelFn([pose, reply([textBlock('Concluding.'), toolUseBlock('conclude_problem', CONCLUDE, 'c1')]), reply([textBlock('ok')])])
    await play(b2, model2, { type: 'next' })
    const earned = await play(b2, model2, { type: 'text', text: 'the slope is 4' })
    expect(earned.filter((e) => e.type === 'tool_card').map((c) => c.name)).toEqual(['conclude_problem'])
    expect(JSON.stringify(earned)).toContain('SECRET-SOLUTION-42')
  })

  it('loads the seeded exam-q1 with its teacher solution, topics and hints', async () => {
    const store = await createSeededMemoryStore()
    const bank = await loadExamBank(store, SEED_IDS.lecture)
    const q1 = bank.find((q) => q.id === 'exam-q1')!
    expect(q1.teacherSolution).toContain('secant line')
    expect(q1.topics).toEqual(['average-rate-of-change'])
    expect(q1.hints?.length).toBe(2)
  })

  it('keeps past exams out of read_material', async () => {
    const b = await boot('visual')
    const ctx = { store: b.store, session: b.session, user: { id: b.userId } } as never
    const res = JSON.parse((await readMaterialTool.run({ query: 'average rate of change f(x) = x^2' }, ctx)).model) as { excerpts: Array<{ source: string }> }
    expect(res.excerpts.length).toBeGreaterThan(0)
    expect(res.excerpts.every((e) => !/exam/i.test(e.source))).toBe(true)
  })
})

describe('teacher-roadmap and handoff', () => {
  it('emits roadmap_updated when the teacher agent proposes a roadmap', async () => {
    const b = await boot('teacher-roadmap', SEED_IDS.teacher, 'teacher_roadmap')
    const nodes = ['functions', 'limits', 'tangent'].map((id) => ({ id, title: id, summary: 's', isKey: id !== 'functions' }))
    const model = createScriptedModelFn([
      reply([textBlock('Draft below.'), toolUseBlock('propose_roadmap', { nodes, edges: [{ from: 'functions', to: 'limits' }, { from: 'limits', to: 'tangent' }] }, 'r1')]),
      reply([textBlock('That is the approach.')]),
    ])
    const events = await play(b, model, { type: 'text', text: 'Propose a roadmap.' })
    const updated = events.flatMap((e) => (e.type === 'roadmap_updated' ? [e.roadmap] : []))
    expect(updated).toHaveLength(1)
    expect(EffectiveRoadmapSchema.parse(updated[0]).nodes.map((n) => n.id)).toEqual(['functions', 'limits', 'tangent'])
  })

  it('shows a short label for a mode switch after a reload, never the handoff prompt, and hides the next-problem row', async () => {
    const b = await boot('visual')
    const model = createScriptedModelFn([reply([textBlock('Socratic opening.')]), reply([textBlock('Switching back.')]), reply([textBlock('Practice opening.')]), reply([textBlock('A problem.')])])
    await play(b, model, { type: 'switch_mode', targetMode: 'socratic', nodeId: 'secant-to-tangent' })
    await play(b, model, { type: 'switch_mode', targetMode: 'practice' })
    await play(b, model, { type: 'next' })
    const rows = await b.store.listMessages(b.session.id)
    expect(JSON.stringify(rows)).toContain('Instruction:') // the model does see it
    expect(JSON.stringify(rows)).toContain('[NEXT PROBLEM]')
    const pub = JSON.stringify(toPublicMessages(rows))
    expect(pub).not.toContain('Instruction:')
    expect(pub).not.toContain('MODE SWITCH')
    expect(pub).not.toContain('NEXT PROBLEM')
    const markers = toPublicMessages(rows).filter((m) => m.role === 'marker').flatMap((m) => m.blocks)
    expect(markers).toEqual([{ kind: 'marker', text: 'Switched to Socratic mode' }, { kind: 'marker', text: 'Switched to Practice mode' }])
  })

  it('derives the label from the header of a marker stored without one', async () => {
    const b = await boot('visual')
    await b.store.appendMessage(b.session.id, {
      sessionId: b.session.id, role: 'marker', mode: 'socratic', modelId: null, uiPayload: null, status: 'ok',
      content: [{ type: 'text', text: '[MODE SWITCH: visual -> socratic | node: x]\nInstruction: private' }],
    })
    const pub = toPublicMessages(await b.store.listMessages(b.session.id))
    expect(pub.filter((m) => m.role === 'marker').flatMap((m) => m.blocks)).toEqual([{ kind: 'marker', text: 'Switched to Socratic mode' }])
  })
})

describe('turn input rules', () => {
  it('accepts next only in practice mode', async () => {
    const b = await boot('visual')
    const model = createScriptedModelFn([reply([textBlock('x')])])
    await expect(play(b, model, { type: 'next' })).rejects.toMatchObject({ code: 'invalid_input' })
    expect(model.requests).toHaveLength(0)
  })

  it('rejects an answer to a question the learner has since talked past', async () => {
    const b = await boot('visual')
    const model = createScriptedModelFn([reply([textBlock('Think.'), ASK('q1')]), reply([textBlock('Sure.')]), reply([textBlock('late')])])
    await play(b, model, { type: 'text', text: 'hi' })
    await play(b, model, { type: 'text', text: 'actually, a different question' })
    await expect(play(b, model, { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['b'], confidence: 50 } })).rejects.toMatchObject({
      code: 'invalid_input',
      message: expect.stringContaining('superseded'),
    })
    expect(model.requests).toHaveLength(2) // no third model call: the stale answer never reached the model
    expect(await b.store.listAnswers({ studentId: b.userId, lectureId: SEED_IDS.lecture, sessionId: b.session.id })).toEqual([])
  })

  it('still accepts the answer to the latest question', async () => {
    const b = await boot('visual')
    const model = createScriptedModelFn([reply([textBlock('Think.'), ASK('q1')]), reply([textBlock('Right.')])])
    await play(b, model, { type: 'text', text: 'hi' })
    const events = await play(b, model, { type: 'answer', toolUseId: 'q1', answer: { dontKnow: false, values: ['a'], confidence: 80 } })
    expect(events.some((e) => e.type === 'answer_graded')).toBe(true)
  })

  it('re-runs a turn from a stored learner row when the model failed before replying', async () => {
    const b = await boot('socratic')
    const model = createScriptedModelFn([new Error('Bedrock 500'), reply([textBlock('Recovered.')])])
    const failed = await play(b, model, { type: 'text', text: 'hi' })
    expect(failed.at(-1)).toMatchObject({ type: 'error', retryable: true })
    const rows = await b.store.listMessages(b.session.id)
    expect(rows.filter((r) => r.role !== 'note').at(-1)).toMatchObject({ role: 'user' })
    const retried = await play(b, model, { type: 'retry' })
    expect(retried.map((e) => e.type)).toContain('turn_end')
    const sent = model.requests.at(-1)!.messages
    expect(JSON.stringify(sent.filter((m) => m.role === 'user').at(-1))).toContain('hi')
    // the failed turn's note is dropped from the projection; only the retry's own note is sent, right after the user row
    expect(rows.at(-1)!.role).toBe('note') // the failed turn left its note behind
    expect(sent.map((m) => m.role).slice(-2)).toEqual(['user', 'system'])
    expect(sent.filter((m) => m.role === 'system')).toHaveLength(1)
  })
})

describe('turn lock ownership', () => {
  it('lets a turn that outlived the TTL release only its own lock', async () => {
    const store = createMemoryStore({
      users: [{ id: 'u', role: 'student', name: 'U', profile: {} }],
      courses: [{ id: 'c', teacherId: 't', title: 'C', subjectType: 'x', createdAt: '' }],
      lectures: [{ id: 'l', courseId: 'c', title: 'L', scheduledAt: null, orderIndex: 1, meta: {} }],
    })
    const s = await store.getOrCreateSession({ userId: 'u', lectureId: 'l', kind: 'student', mode: 'visual' })
    const releaseA = await acquireSessionLock(store, s.id)
    expect(await store.tryLockSession(s.id, 0, 'turn-b')).toBe(true) // A went stale; B took over
    await releaseA() // A finishes late
    await expect(acquireSessionLock(store, s.id)).rejects.toThrow(TurnError) // B still holds it
    await store.unlockSession(s.id, 'turn-b')
    expect(await store.tryLockSession(s.id, 120_000, 'turn-c')).toBe(true)
  })
})

describe('turn lock expiry', () => {
  afterEach(() => vi.useRealTimers())

  it('keeps the lock of a turn that runs longer than the TTL, and frees it after release', async () => {
    vi.useFakeTimers()
    const store = createMemoryStore({
      users: [{ id: 'u', role: 'student', name: 'U', profile: {} }],
      courses: [{ id: 'c', teacherId: 't', title: 'C', subjectType: 'x', createdAt: '' }],
      lectures: [{ id: 'l', courseId: 'c', title: 'L', scheduledAt: null, orderIndex: 1, meta: {} }],
    })
    const s = await store.getOrCreateSession({ userId: 'u', lectureId: 'l', kind: 'student', mode: 'visual' })
    const release = await acquireSessionLock(store, s.id)
    await vi.advanceTimersByTimeAsync(LOCK_TTL_MS * 3) // the turn is still running, three TTLs later
    await expect(acquireSessionLock(store, s.id)).rejects.toThrow(TurnError)
    await release()
    expect(vi.getTimerCount()).toBe(0) // no refresh timer left
    await expect(acquireSessionLock(store, s.id)).resolves.toBeTypeOf('function')
  })
})

describe('mode:repl setup', () => {
  it('seeds the exam bank and slides without a database, and runs the teacher mode as the teacher', async () => {
    const practice = await setupRepl('practice', '')
    expect(practice.userId).toBe(SEED_IDS.alex)
    expect((await loadExamBank(practice.store, SEED_IDS.lecture)).length).toBeGreaterThan(0)
    expect((await practice.store.searchChunks(SEED_IDS.lecture, 'secant', 3)).length).toBeGreaterThan(0)
    const teacher = await setupRepl('teacher-roadmap', '')
    expect(teacher.userId).toBe(SEED_IDS.teacher)
    expect(await teacher.store.getSession(teacher.sessionId)).toMatchObject({ kind: 'teacher_roadmap', mode: 'teacher-roadmap' })
  })
})

describe('client disconnect', () => {
  it('does not abort the turn when the response stream is cancelled', async () => {
    const store = await createSeededMemoryStore()
    let signal: AbortSignal | undefined
    let release: () => void = () => {}
    const finished = new Promise<void>((r) => (release = r))
    const app = createApp({
      store,
      runTurn: async (_deps, args) => {
        signal = args.signal
        args.emit({ type: 'turn_start', sessionId: args.sessionId, mode: 'visual' })
        await finished
      },
      ingestDocument: () => Promise.reject(new Error('unused')),
      turnDeps: { model: () => Promise.reject(new Error('unused')), modelId: MODEL_ID, modes: MODES },
      info: { model: 'm', provider: 'p' },
    })
    const headers = { 'X-User-Id': SEED_IDS.alex, 'Content-Type': 'application/json' }
    const created = (await (await app.request('/api/sessions', { method: 'POST', headers, body: JSON.stringify({ lectureId: SEED_IDS.lecture }) })).json()) as { session: { id: string } }
    const res = await app.request(`/api/sessions/${created.session.id}/turn`, { method: 'POST', headers, body: JSON.stringify({ type: 'text', text: 'hi' }) })
    const reader = res.body!.getReader()
    await reader.read()
    await reader.cancel() // the browser went away
    await new Promise((r) => setTimeout(r, 20))
    expect(signal?.aborted ?? false).toBe(false)
    release()
  })
})
