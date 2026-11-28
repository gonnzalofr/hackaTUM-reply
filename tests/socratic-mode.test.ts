import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AskSocraticInput } from '../shared/modes/socratic'
import { buildEffectiveRoadmap } from '../shared/roadmap'
import type { ToolRunResult, TurnCtx } from '../server/agent/core/contracts'
import { socraticNodeContext } from '../server/agent/modes/socratic/context'
import { socraticPressure } from '../server/agent/modes/socratic/pressure'
import { socraticNodeState, type SocraticAnswerMeta } from '../server/agent/modes/socratic/state'
import { askSocraticTool, setFollowUpReviewer } from '../server/agent/modes/socratic/tools'
import type { AnswerRow, DataStore } from '../server/db/ports'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { checkStructure } from '../server/socratic/followup'
import { DEMO_LECTURE_ID, foundationalFor } from '../server/socratic/foundational'
import { knownMisconceptionIds } from '../server/socratic/lesson'

const NODE = 'functions-and-graphs'
const lesson = foundationalFor(DEMO_LECTURE_ID, NODE)!

const roadmap = buildEffectiveRoadmap(
  {
    lectureId: DEMO_LECTURE_ID,
    version: 1,
    nodes: precalcDemoLessons.map((l) => ({ id: l.conceptId, title: l.name, summary: '', isKey: true })),
    edges: [
      { from: 'functions-and-graphs', to: 'average-rate-of-change' },
      { from: 'average-rate-of-change', to: 'limits-intuition' },
      { from: 'limits-intuition', to: 'secant-to-tangent' },
    ],
  },
  null,
  NODE,
)

let seq = 0
function row(meta: Partial<SocraticAnswerMeta>, correct: boolean, opts: { dontKnow?: boolean; nodeId?: string } = {}): AnswerRow {
  return {
    id: `a${++seq}`,
    sessionId: 's1',
    studentId: 'student-alex',
    lectureId: DEMO_LECTURE_ID,
    nodeId: opts.nodeId ?? NODE,
    toolUseId: `t${seq}`,
    mode: 'socratic',
    questionKind: 'ask_socratic',
    correct,
    confidence: opts.dontKnow ? null : 70,
    dontKnow: opts.dontKnow ?? false,
    studentText: null,
    meta: { source: 'foundational', questionId: null, stem: 's', pickedLabel: null, misconceptionId: null, difficulty: 3, ...meta },
    createdAt: '',
  }
}
const wrongOnFg1 = () => row({ source: 'foundational', questionId: 'fg-1', stem: lesson.pool[0].stem, pickedLabel: '$6$', misconceptionId: 'fx-plus-h-adds' }, false)
const rightOnFg1 = () => row({ source: 'foundational', questionId: 'fg-1', stem: lesson.pool[0].stem, pickedLabel: '$10$' }, true)

function ctxWith(answers: AnswerRow[]): TurnCtx {
  const store = { listAnswers: async () => answers } as unknown as DataStore
  return {
    store,
    user: { id: 'student-alex', role: 'student', name: 'Alex', profile: {} },
    session: { lectureId: DEMO_LECTURE_ID, currentNodeId: NODE } as never,
    mode: 'socratic',
    roadmap,
    signal: new AbortController().signal,
    now: () => new Date(),
    scratch: new Map(),
  }
}
const run = (raw: Partial<AskSocraticInput>, ctx: TurnCtx): Promise<ToolRunResult> =>
  askSocraticTool.run(askSocraticTool.input.parse({ nodeId: NODE, ...raw }), ctx)

/** A valid follow-up on "f(x+h) = f(x)+h", correct answer "$5$". */
const FOLLOWUP: Partial<AskSocraticInput> = {
  source: 'followup',
  targetMisconceptionId: 'fx-plus-h-adds',
  intendedDifficulty: 3,
  question: 'Let $f(x) = 2x$. What is $f(1 + 1.5)$?',
  options: [
    { label: '$5$', misconceptionId: null },
    { label: '$3.5$', misconceptionId: 'fx-plus-h-adds', whyWrong: 'That is $f(1) + 1.5$.' },
    { label: '$2 + 3 = 5.5$', misconceptionId: 'fx-distributes', whyWrong: 'Splits f over the sum.' },
  ],
  explanation: '$f(2.5) = 2 \\cdot 2.5 = 5$.',
  correctOption: '$5$',
}

// Fake AI review: drift 0, judge approves, the blind solver finds the option whose text is "$5$".
beforeEach(() =>
  setFollowUpReviewer((graph) => ({
    graph,
    scoreDrift: async () => 0,
    judge: async () => ({ helpsUnderstanding: true, targetsStudentMistake: true, difficultyFit: 'right', reason: 'ok' }),
    solve: async (_stem, options) => ({ chosenOptionId: options.find((o) => o.text === '$5$')?.id ?? options[0].id, alsoDefensibleOptionIds: [] }),
  })),
)
afterEach(() => setFollowUpReviewer(null))

// ── Content ───────────────────────────────────────────────────────────────────
describe('demo foundational questions', () => {
  const f = (x: number) => x * x + 1
  const g = (x: number) => (x * x - 1) / (x - 1)
  const expected: Record<string, string> = {
    'fg-1': `$${f(2 + 1)}$`,
    'fg-2': '$3x + 3h - 2$',
    'arc-1': `$${(3 ** 2 - 1 ** 2) / (3 - 1)}$`,
    'arc-2': `$${(3 ** 3 - 1 ** 3) / (3 - 1)}$`,
    'lim-1': `It gets close to $${Math.round(g(1.000001))}$`,
    'lim-2': '$5$',
    'st-1': `$${Math.round(((1 + 1e-7) ** 2 - 1) / 1e-7)}$`,
    'st-2': `$${Math.round(((3 + 1e-7) ** 2 - 9) / 1e-7)}$`,
  }

  it('every correct answer matches a value recomputed in code', () => {
    const all = precalcDemoLessons.flatMap((l) => l.pool)
    for (const q of all) expect(q.options.find((o) => o.correct)?.text, q.id).toBe(expected[q.id])
    expect(all.map((q) => q.id).sort()).toEqual(Object.keys(expected).sort())
    // fg-2 symbolically: 3(x + h) − 2 agrees with 3x + 3h − 2 at sample points
    for (const [x, h] of [[2, 1], [-1, 0.5]]) expect(3 * (x + h) - 2).toBe(3 * x + 3 * h - 2)
  })

  it('every question passes the structure check, explains itself and every wrong option', () => {
    for (const l of precalcDemoLessons) {
      for (const q of l.pool) {
        expect(checkStructure(q, knownMisconceptionIds(l)), q.id).toBeNull()
        expect(q.explanation, q.id).toBeTruthy()
        for (const o of q.options.filter((o) => !o.correct)) expect(o.whyWrong, `${q.id}/${o.id}`).toBeTruthy()
      }
    }
  })
})

// ── Foundational questions ────────────────────────────────────────────────────
describe('ask_socratic: foundational questions', () => {
  it('serves the professor\'s questions in order, with no answer key in the card', async () => {
    const res = await run({ source: 'foundational', questionId: 'fg-1' }, ctxWith([]))
    expect(res.isError).toBeUndefined()
    expect(res.ui).toMatchObject({ source: 'foundational', question: lesson.pool[0].stem, progress: { index: 1, total: 2 } })
    const ui = JSON.stringify(res.ui)
    for (const secret of ['correct', 'misconception', 'whyWrong', lesson.pool[0].explanation!]) expect(ui).not.toContain(secret)
  })

  it('rejects skipping ahead, and moves on after every question is answered', async () => {
    expect((await run({ source: 'foundational', questionId: 'fg-2' }, ctxWith([]))).model).toContain('"fg-1"')
    const both = [rightOnFg1(), row({ source: 'foundational', questionId: 'fg-2' }, true)]
    const done = await run({ source: 'foundational', questionId: 'fg-2' }, ctxWith(both))
    expect(done.isError).toBe(true)
    expect(done.model).toContain('All 2 foundational questions')
  })

  it('refuses nodes without professor questions', async () => {
    const ctx = ctxWith([])
    ctx.roadmap = buildEffectiveRoadmap({ lectureId: DEMO_LECTURE_ID, version: 1, nodes: [{ id: 'extra', title: 'x', summary: '', isKey: false }], edges: [] }, null, null)
    const res = await askSocraticTool.run(askSocraticTool.input.parse({ nodeId: 'extra', source: 'foundational' }), ctx)
    expect(res.model).toContain('no foundational questions')
  })
})

// ── Grading ───────────────────────────────────────────────────────────────────
describe('ask_socratic: grading in code', () => {
  const input = askSocraticTool.input.parse({ nodeId: NODE, source: 'foundational', questionId: 'fg-1' })

  it('a right answer reveals the explanation', () => {
    const out = askSocraticTool.onAnswer!(input, { dontKnow: false, values: ['C'], confidence: 80 }, ctxWith([]))
    expect(out).toMatchObject({ questionKind: 'ask_socratic', correct: true, grade: { correct: true, explanation: lesson.pool[0].explanation } })
  })

  it('a wrong answer reveals nothing to the student, and tells the model which misconception to attack', () => {
    const out = askSocraticTool.onAnswer!(input, { dontKnow: false, values: ['A'], confidence: 90, thinking: 'I added 1' }, ctxWith([]))
    expect(out.correct).toBe(false)
    expect(out.grade).toEqual({ correct: false, selected: ['A'], correctAnswer: [], explanation: '' })
    expect(out.meta).toMatchObject({ source: 'foundational', questionId: 'fg-1', misconceptionId: 'fx-plus-h-adds', pickedLabel: '$6$' })
    const forModel = JSON.parse(out.resultText)
    expect(forModel).toMatchObject({ verdict: 'wrong', misconception: { id: 'fx-plus-h-adds' }, studentThinking: 'I added 1' })
    expect(forModel.whyWrong_forYouOnly).toContain('adds $1$')
  })

  it('"I don\'t know" counts as not correct, and an unknown option is refused', () => {
    expect(askSocraticTool.onAnswer!(input, { dontKnow: true }, ctxWith([])).correct).toBe(false)
    expect(() => askSocraticTool.onAnswer!(input, { dontKnow: false, values: ['Z'], confidence: 50 }, ctxWith([]))).toThrow(/not an option/)
  })
})

// ── Follow-ups ────────────────────────────────────────────────────────────────
describe('ask_socratic: follow-ups', () => {
  it('only after a wrong answer', async () => {
    const res = await run(FOLLOWUP, ctxWith([rightOnFg1()]))
    expect(res.isError).toBe(true)
    expect(res.model).toContain('only right after a WRONG answer')
  })

  it('a good follow-up passes the checks; its card hides the key', async () => {
    const res = await run(FOLLOWUP, ctxWith([wrongOnFg1()]))
    expect(res.isError).toBeUndefined()
    expect(res.ui).toMatchObject({ source: 'followup' })
    expect(JSON.stringify(res.ui)).not.toMatch(/misconception|whyWrong|correct/)
  })

  it('grades a follow-up from its own input', () => {
    const input = askSocraticTool.input.parse({ nodeId: NODE, ...FOLLOWUP })
    expect(askSocraticTool.onAnswer!(input, { dontKnow: false, values: ['0'], confidence: 60 }, ctxWith([])).correct).toBe(true)
    expect(askSocraticTool.onAnswer!(input, { dontKnow: false, values: ['1'], confidence: 60 }, ctxWith([])).meta).toMatchObject({ source: 'followup', misconceptionId: 'fx-plus-h-adds' })
  })

  it('rejects a wrong target, then after 2 rejections sends the model back to the foundational questions', async () => {
    const ctx = ctxWith([wrongOnFg1()])
    const bad = { ...FOLLOWUP, targetMisconceptionId: 'fx-distributes' }
    const r1 = await run(bad, ctx)
    expect(r1.isError).toBe(true)
    expect(r1.model).toContain('wrong_target')
    expect(r1.model).toContain('Write a different follow-up')
    const r2 = await run(bad, ctx)
    expect(r2.model).toContain('questionId "fg-2"')
    expect((await run(FOLLOWUP, ctx)).model).toContain('2 follow-ups were rejected')
  })

  it('stops after the follow-up budget', async () => {
    const answers = [wrongOnFg1(), ...[1, 2, 3].map(() => row({ source: 'followup', stem: 'x' }, false))]
    expect((await run(FOLLOWUP, ctxWith(answers))).model).toContain('budget')
  })
})

// ── State, pressure and context ───────────────────────────────────────────────
describe('state, pressure and context', () => {
  it('the target difficulty starts at the first foundational question and eases after wrong answers', () => {
    expect(socraticNodeState(lesson, []).targetDifficulty).toBe(3)
    const s = socraticNodeState(lesson, [wrongOnFg1(), row({ source: 'followup' }, false)])
    expect(s.targetDifficulty).toBe(1)
    expect(s.student.pickedMisconception).toBeNull() // the last follow-up had no misconception recorded
    expect(socraticNodeState(lesson, [wrongOnFg1()]).student.pickedMisconception?.id).toBe('fx-plus-h-adds')
  })

  const pressure = (answers: AnswerRow[]) =>
    socraticPressure({ sessionId: 's1', studentId: 'student-alex', lectureId: DEMO_LECTURE_ID, mode: 'socratic', currentNodeId: NODE, recentAnswers: answers, turnsOnCurrentNode: 1, roadmap })

  it('eases off when the student struggles, advances when the node is done', () => {
    expect(pressure([])).toBeNull()
    expect(pressure([wrongOnFg1(), row({ source: 'followup' }, false)])?.level).toBe('ease_off')
    expect(pressure([rightOnFg1(), row({ source: 'foundational', questionId: 'fg-2' }, true)])?.level).toBe('ready_to_advance')
    expect(socraticPressure({} as never)).toBeNull()
  })

  it('<socratic_node> names the next question, the misconceptions and the target', async () => {
    const [block] = await socraticNodeContext(ctxWith([wrongOnFg1()]))
    expect(block.id).toBe('socratic_node')
    expect(block.text).toContain('questionId "fg-2"')
    expect(block.text).toContain('fx-plus-h-adds')
    expect(block.text).toContain('the student holds fx-plus-h-adds')
    expect(block.text).toMatch(/Target difficulty for a follow-up: \d+ of 10/)
  })
})
