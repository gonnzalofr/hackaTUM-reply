import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AskSocraticInputSchema, type AskSocraticInput } from '../shared/modes/socratic'
import { buildEffectiveRoadmap } from '../shared/roadmap'
import type { ToolRunResult, TurnCtx } from '../server/agent/core/contracts'
import { socraticDirective, socraticNodeContext } from '../server/agent/modes/socratic/context'
import { composeSystem } from '../server/agent/core/compose'
import { socraticMode } from '../server/agent/modes/socratic'
import { socraticPressure } from '../server/agent/modes/socratic/pressure'
import { socraticNodeState, type SocraticAnswerMeta } from '../server/agent/modes/socratic/state'
import { askSocraticTool, followupMcq, setFollowUpReviewer, socraticTools } from '../server/agent/modes/socratic/tools'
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
const wrongOnFg1 = () => row({ source: 'foundational', questionId: 'fg-1', stem: lesson.pool[0].stem, pickedLabel: '$a^2 + 1 + h$', misconceptionId: 'fx-plus-h-adds' }, false)
const rightOnFg1 = () => row({ source: 'foundational', questionId: 'fg-1', stem: lesson.pool[0].stem, pickedLabel: '$a^2 + 2ah + h^2 + 1$' }, true)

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
  // Polynomials in a and h compared at sample points; numbers recomputed; limits by evaluating close to the point.
  const near = (g: (x: number) => number, a: number) => Math.round(g(a + 1e-7) * 1e4) / 1e4
  const expected: Record<string, string> = {
    'fg-1': '$a^2 + 2ah + h^2 + 1$',
    'fg-2': 'All real $x$ except $x = 1$',
    'fg-3': '$x$, for $x \\neq 0$',
    'arc-1': `$${(3 * 3 ** 2 - 3 * 1 ** 2) / (3 - 1)}$`,
    'arc-2': '$5 + \\Delta t$',
    'arc-3': '$f(t_1) = f(t_2)$: it ends where it started',
    'lim-1': `It gets close to $${near((x) => (x * x - 1) / (x - 1), 1)}$`,
    'lim-2': `$${near((x) => (x === 2 ? 1 : x), 2)}$`,
    'lim-3': 'It does not exist: from the left it goes to $-\\infty$, from the right to $+\\infty$',
    'lim-4': `$${2 - 0.1} < x < ${2 + 0.1}$`,
    'st-1': `$${near((h) => ((1 + h) ** 2 - 1) / h, 0)}$`,
    'st-2': '$2a$',
    'st-3': '$y - 1 = 2(x - 1)$',
  }

  it('the symbolic answers agree with the definitions at sample points', () => {
    for (const [a, h] of [[2, 1], [-1, 0.5], [3, -2]]) {
      expect((a + h) ** 2 + 1).toBeCloseTo(a * a + 2 * a * h + h * h + 1) // fg-1
      expect(((a + h) ** 2 - a * a) / h).toBeCloseTo(2 * a + h) // st-2, before h -> 0
    }
    const f = (t: number) => t * t + t
    for (const dt of [0.5, 1, -0.25]) expect((f(2 + dt) - f(2)) / dt).toBeCloseTo(5 + dt) // arc-2
    expect(near((x) => 1 / x, 0)).toBeGreaterThan(1e6) // lim-3: right side blows up ...
    expect(near((x) => -1 / x, 0)).toBeLessThan(-1e6) // ... and the left side goes to -infinity
    expect(2 * 1 - 1).toBe(1) // st-3: y = 2x - 1 passes through (1, 1)
  })

  it('every correct answer matches a value recomputed in code', () => {
    const all = precalcDemoLessons.flatMap((l) => l.pool)
    for (const q of all) expect(q.options.find((o) => o.correct)?.text, q.id).toBe(expected[q.id])
    expect(all.map((q) => q.id).sort()).toEqual(Object.keys(expected).sort())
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
    expect(res.ui).toMatchObject({ source: 'foundational', question: lesson.pool[0].stem, progress: { index: 1, total: 3 } })
    const ui = JSON.stringify(res.ui)
    for (const secret of ['correct', 'misconception', 'whyWrong', lesson.pool[0].explanation!]) expect(ui).not.toContain(secret)
  })

  it('rejects skipping ahead, and moves on after every question is answered', async () => {
    expect((await run({ source: 'foundational', questionId: 'fg-2' }, ctxWith([]))).model).toContain('"fg-1"')
    const all = [rightOnFg1(), row({ source: 'foundational', questionId: 'fg-2' }, true), row({ source: 'foundational', questionId: 'fg-3' }, true)]
    const done = await run({ source: 'foundational', questionId: 'fg-3' }, ctxWith(all))
    expect(done.isError).toBe(true)
    expect(done.model).toContain('All 3 foundational questions')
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
    expect(out.meta).toMatchObject({ source: 'foundational', questionId: 'fg-1', misconceptionId: 'fx-plus-h-adds', pickedLabel: '$a^2 + 1 + h$' })
    const forModel = JSON.parse(out.resultText)
    expect(forModel).toMatchObject({ verdict: 'wrong', misconception: { id: 'fx-plus-h-adds' }, studentThinking: 'I added 1' })
    expect(forModel.whyWrong_forYouOnly).toContain('adds $h$')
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
    const input = AskSocraticInputSchema.parse({ nodeId: NODE, ...FOLLOWUP })
    const valueOf = (label: string) => followupMcq(input).mcq!.options.find((o) => o.text === label)!.id
    expect(askSocraticTool.onAnswer!(input, { dontKnow: false, values: [valueOf('$5$')], confidence: 60 }, ctxWith([])).correct).toBe(true)
    expect(askSocraticTool.onAnswer!(input, { dontKnow: false, values: [valueOf('$3.5$')], confidence: 60 }, ctxWith([])).meta).toMatchObject({
      source: 'followup',
      misconceptionId: 'fx-plus-h-adds',
    })
    expect(() => askSocraticTool.onAnswer!(input, { dontKnow: false, values: ['0', '1'], confidence: 60 }, ctxWith([]))).toThrow(/exactly one/)
  })

  it('option values do not depend on the order the model wrote the options in (the correct one is written first)', () => {
    const opts = FOLLOWUP.options!
    const orders = [opts, [opts[1], opts[0], opts[2]], [opts[2], opts[1], opts[0]]]
    const correctValues = orders.map((o) => {
      const mcq = followupMcq(AskSocraticInputSchema.parse({ nodeId: NODE, ...FOLLOWUP, options: o })).mcq!
      return mcq.options.find((x) => x.correct)!.id
    })
    expect(new Set(correctValues).size).toBe(1) // same value whatever the authoring order
    expect(correctValues[0]).not.toBe('0') // and not "first written = 0"
  })

  it('gives every follow-up its own id', () => {
    const a = followupMcq(AskSocraticInputSchema.parse({ nodeId: NODE, ...FOLLOWUP })).mcq!
    const b = followupMcq(AskSocraticInputSchema.parse({ nodeId: NODE, ...FOLLOWUP, question: 'Let $f(x) = 2x$. What is $f(3)$?' })).mcq!
    expect(a.id).not.toBe(b.id)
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

  it('a rejection is worded as an instruction to the model, never as something to tell the student (demo walk)', async () => {
    const ctx = ctxWith([wrongOnFg1()])
    const bad = { ...FOLLOWUP, targetMisconceptionId: 'fx-distributes' }
    for (const res of [await run(bad, ctx), await run(bad, ctx), await run(FOLLOWUP, ctx)]) {
      expect(res.isError).toBe(true)
      expect(res.model).toMatch(/for you only: never (mention|tell)[^.]*student/i)
    }
    const prompt = composeSystem(socraticMode).map((b) => b.text).join('\n')
    expect(prompt).toMatch(/never (tell|mention|narrate)[^.\n]*(reject|check)/i)
  })

  it('in the mode, the judge only vetoes "does not help": its difficulty and target verdicts are logged, not enforced', async () => {
    setFollowUpReviewer((graph) => ({
      graph,
      scoreDrift: async () => 0,
      judge: async () => ({ helpsUnderstanding: true, targetsStudentMistake: false, difficultyFit: 'too_hard', reason: 'contradictory' }),
      solve: async (_stem, options) => ({ chosenOptionId: options.find((o) => o.text === '$5$')!.id, alsoDefensibleOptionIds: [] }),
    }))
    expect((await run(FOLLOWUP, ctxWith([wrongOnFg1()]))).isError).toBeUndefined()
    setFollowUpReviewer((graph) => ({
      graph,
      scoreDrift: async () => 0,
      judge: async () => ({ helpsUnderstanding: false, targetsStudentMistake: true, difficultyFit: 'right', reason: 'off topic' }),
      solve: async (_stem, options) => ({ chosenOptionId: options.find((o) => o.text === '$5$')!.id, alsoDefensibleOptionIds: [] }),
    }))
    expect((await run(FOLLOWUP, ctxWith([wrongOnFg1()]))).model).toContain('judge_not_helpful')
  })

  it("hands the tool's abort signal to the AI checks, so a timed-out tool cancels them", async () => {
    let seen: AbortSignal | undefined
    setFollowUpReviewer((graph, signal) => {
      seen = signal
      return {
        graph,
        scoreDrift: async () => 0,
        judge: async () => ({ helpsUnderstanding: true, targetsStudentMistake: true, difficultyFit: 'right', reason: 'ok' }),
        solve: async (_stem, options) => ({ chosenOptionId: options.find((o) => o.text === '$5$')!.id, alsoDefensibleOptionIds: [] }),
      }
    })
    const ctx = ctxWith([wrongOnFg1()])
    await run(FOLLOWUP, ctx)
    expect(seen).toBe(ctx.signal)
  })

  it('rejects a follow-up whose correctOption matches no label, or several', async () => {
    const none = await run({ ...FOLLOWUP, correctOption: '$999$' }, ctxWith([wrongOnFg1()]))
    expect(none.isError).toBe(true)
    expect(none.ui).toBeUndefined()
    expect(none.model).toContain('correctOption must be the exact label of exactly one option')
    const twice = [FOLLOWUP.options![0], { ...FOLLOWUP.options![1], label: '$5$' }, FOLLOWUP.options![2]]
    const many = await run({ ...FOLLOWUP, options: twice }, ctxWith([wrongOnFg1()]))
    expect(many.isError).toBe(true)
    expect(many.ui).toBeUndefined()
    expect(many.model).toContain('matches 2')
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

  it('the pressure policy stays silent: its input is a session slice, so the directive lives in <socratic_node>', () => {
    const allRight = [rightOnFg1(), row({ source: 'foundational', questionId: 'fg-2' }, true), row({ source: 'foundational', questionId: 'fg-3' }, true)]
    expect(socraticPressure({ sessionId: 's1', studentId: 'student-alex', lectureId: DEMO_LECTURE_ID, mode: 'socratic', currentNodeId: NODE, recentAnswers: allRight, turnsOnCurrentNode: 1, roadmap })).toBeNull()
  })

  it('the directive eases off when the student struggles and moves on when the node is done', () => {
    const d = (answers: AnswerRow[]) => socraticDirective(socraticNodeState(lesson, answers))
    expect(d([])).toMatch(/^Directive: start/)
    expect(d([wrongOnFg1(), row({ source: 'followup' }, false)])).toMatch(/^Directive: ease off/)
    const allRight = [rightOnFg1(), row({ source: 'foundational', questionId: 'fg-2' }, true), row({ source: 'foundational', questionId: 'fg-3' }, true)]
    expect(d(allRight)).toMatch(/^Directive: move on/)
    expect(d(allRight.slice(0, 2))).not.toMatch(/move on/)
    // follow-ups spent on the LAST foundational question: move on instead of easing off forever
    const spent = [rightOnFg1(), row({ source: 'foundational', questionId: 'fg-2' }, true), row({ source: 'foundational', questionId: 'fg-3' }, false), ...[1, 2, 3].map(() => row({ source: 'followup' }, false))]
    expect(d(spent)).toMatch(/^Directive: explain and move on\./)
    expect(d(spent)).toContain('Then go to the next roadmap node')
  })

  it('after 3 follow-ups without a right answer on an EARLIER question: reveal it with the professor explanation, then the next one', () => {
    const d = socraticDirective(socraticNodeState(lesson, [wrongOnFg1(), ...[1, 2, 3].map(() => row({ source: 'followup' }, false))]))
    expect(d).toMatch(/^Directive: explain and move on\. 3 follow-ups/)
    expect(d).toContain('$a^2 + 2ah + h^2 + 1$') // fg-1's correct option, from the bank
    expect(d).toContain(lesson.pool[0].explanation!) // the professor's explanation, not model-written
    expect(d).toContain('questionId "fg-2"')
    // with fewer than 3 follow-ups, nothing is revealed
    const early = socraticDirective(socraticNodeState(lesson, [wrongOnFg1(), row({ source: 'followup' }, false)]))
    expect(early).not.toContain('$a^2 + 2ah + h^2 + 1$')
  })

  it('<socratic_node> names the next question, the misconceptions and the target', async () => {
    const [block] = await socraticNodeContext(ctxWith([wrongOnFg1()]))
    expect(block.id).toBe('socratic_node')
    expect(block.text).toContain('questionId "fg-2"')
    expect(block.text).toContain('fx-plus-h-adds')
    expect(block.text).toContain('the student holds fx-plus-h-adds')
    expect(block.text).toMatch(/Target difficulty for a follow-up: \d+ of 10/)
    expect(block.text).toMatch(/Directive: /)
  })
})

describe('<socratic_node> after a node is finished', () => {
  const fgRight = (n: 1 | 2 | 3) => row({ source: 'foundational', questionId: `fg-${n}`, stem: lesson.pool[n - 1].stem }, true)
  const next = foundationalFor(DEMO_LECTURE_ID, 'average-rate-of-change')!

  it('names the next node that still has an unanswered foundational question: nodeId, questionId, key concept, misconceptions', async () => {
    const [block] = await socraticNodeContext(ctxWith([fgRight(1), fgRight(2), fgRight(3)]))
    expect(block.text).toContain('All 3 foundational questions are answered.')
    expect(block.text).toContain(`nodeId "average-rate-of-change"`)
    expect(block.text).toContain(`questionId "${next.pool[0].id}"`)
    expect(block.text).toContain(next.keyConcept)
    expect(block.text).toContain(next.misconceptions[0].id)
  })

  it('skips a following node the student already finished', async () => {
    const arcDone = next.pool.map((q) => row({ source: 'foundational', questionId: q.id, stem: q.stem }, true, { nodeId: 'average-rate-of-change' }))
    const [block] = await socraticNodeContext(ctxWith([fgRight(1), fgRight(2), fgRight(3), ...arcDone]))
    expect(block.text).toContain('nodeId "limits-intuition"')
    expect(block.text).not.toContain('nodeId "average-rate-of-change"')
  })

  it('wraps to an earlier node when the current node is the last one', async () => {
    const last = 'secant-to-tangent'
    const lastLesson = foundationalFor(DEMO_LECTURE_ID, last)!
    const lastDone = lastLesson.pool.map((q) => row({ source: 'foundational', questionId: q.id, stem: q.stem }, true, { nodeId: last }))
    const ctx = { ...ctxWith(lastDone), session: { lectureId: DEMO_LECTURE_ID, currentNodeId: last } as never, roadmap: { ...roadmap, currentNodeId: last } }
    const [block] = await socraticNodeContext(ctx)
    expect(block.text).toContain('nodeId "functions-and-graphs"')
    expect(block.text).toContain('first questionId "fg-1"')
  })

  it('says so when no node is left, and names nothing while the node still has questions', async () => {
    const all = precalcDemoLessons.flatMap((l) => l.pool.map((q) => row({ source: 'foundational', questionId: q.id, stem: q.stem }, true, { nodeId: l.conceptId })))
    expect((await socraticNodeContext(ctxWith(all)))[0].text).toContain('No other roadmap node has foundational questions left')
    expect((await socraticNodeContext(ctxWith([fgRight(1)])))[0].text).not.toContain('nodeId "average-rate-of-change"')
  })
})

describe('ask_check in the Socratic mode', () => {
  const check = (nodeId: string) => ({
    type: 'check', nodeId, question: 'Q?', options: [{ label: 'A' }, { label: 'B' }], explanation: 'because', correctAnswer: 'A',
  })
  const tool = () => socraticTools(ctxWith([])).find((t) => t.name === 'ask_check')!
  const withExtraNode = (): TurnCtx => ({
    ...ctxWith([]),
    roadmap: { ...roadmap, nodes: [...roadmap.nodes, { id: 'extra-node', title: 'Extra', summary: '', isKey: false }] } as never,
  })

  it('is refused on a node that has the professor foundational questions, and points to ask_socratic', async () => {
    const res = await tool().run(tool().input.parse(check(NODE)), ctxWith([]))
    expect(res.isError).toBe(true)
    expect(res.model).toContain('ask_socratic')
  })

  it('still works on a node without them', async () => {
    const res = await tool().run(tool().input.parse(check('extra-node')), withExtraNode())
    expect(res.isError).not.toBe(true)
  })
})

describe('the composed Socratic system prompt agrees with the professor-question design', () => {
  const prompt = composeSystem(socraticMode).map((b) => b.text).join('\n')
  const lines = prompt.split('\n')
  /** Every line holding `phrase` must also name the foundational-questions case (as the exception, or as the only case it covers). */
  const scoped = (phrase: string) => lines.filter((l) => l.includes(phrase)).every((l) => /foundational/i.test(l))

  it('does not load the shared concept-opening rule (ask_check prediction first, skip held concepts)', () => {
    expect(prompt).not.toContain('Opening each concept with a prediction')
    expect(prompt).not.toContain('A concept the evidence marks as holding is not opened at all')
  })
  it('does not tell the tutor to repair or re-teach right after a wrong answer on a foundational node', () => {
    expect(scoped('diagnose, repair, re-teach')).toBe(true)
    expect(scoped('the repair is written out before this question')).toBe(true)
    expect(scoped('repair first and write the repair out')).toBe(true)
    expect(scoped('has already shown the student the verdict, the correct answer and your explanation')).toBe(true)
    expect(scoped('Example of a turn after a wrong answer in the teaching modes')).toBe(true)
  })
  it('claims no guard that does not exist', () => {
    expect(prompt).not.toContain('is bounced')
  })
})
