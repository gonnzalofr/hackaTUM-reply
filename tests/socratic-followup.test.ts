import { describe, expect, it, vi } from 'vitest'
import { graphFromEdges, type AnchorRef } from '../server/socratic/digression'
import {
  assessCandidate,
  checkStructure,
  nextFollowUp,
  textSimilarity,
  type FollowUpDeps,
  type JudgeVerdict,
  type Mcq,
  type RegenerationFeedback,
  type SolverAnswer,
  type StudentContext,
} from '../server/socratic/followup'

const graph = graphFromEdges([
  { from: 'dijkstra', to: 'priority-queue' },
  { from: 'priority-queue', to: 'heaps' },
])

const known = new Set(['neg-edges-ok', 'greedy-always-optimal', 'visit-order-irrelevant'])

const anchorMcq: Mcq = {
  id: 'prof-1',
  conceptId: 'dijkstra',
  stem: 'Does Dijkstra return correct distances on a graph with a negative edge?',
  options: [
    { id: 'A', text: 'Always yes', correct: false, misconceptionId: 'neg-edges-ok' },
    { id: 'B', text: 'Not guaranteed', correct: true, misconceptionId: null },
    { id: 'C', text: 'Only if the graph is acyclic', correct: false, misconceptionId: 'greedy-always-optimal' },
  ],
  targetMisconceptionId: null,
  intendedDifficulty: 2,
}
const twin: Mcq = { ...anchorMcq, id: 'prof-2', stem: 'Twin: same idea, different graph (professor-approved).' }

const anchor: AnchorRef = {
  conceptId: 'dijkstra',
  text: anchorMcq.stem,
  keyConcept: 'Dijkstra finalises a node when popped; a negative edge can later lower an already-final distance.',
}

const good: Mcq = {
  id: 'gen-1',
  conceptId: 'dijkstra',
  stem: 'Edges S→A = 2, S→B = 5, B→A = −4. Dijkstra pops A first with distance 2. What is the true shortest distance to A?',
  options: [
    { id: 'A', text: '2, Dijkstra is right', correct: false, misconceptionId: 'neg-edges-ok' },
    { id: 'B', text: '1, via B', correct: true, misconceptionId: null },
    { id: 'C', text: '5', correct: false, misconceptionId: 'visit-order-irrelevant' },
  ],
  targetMisconceptionId: 'neg-edges-ok',
  intendedDifficulty: 2,
}

const student = (over: Partial<StudentContext> = {}): StudentContext => ({
  pickedMisconception: { id: 'neg-edges-ok', text: 'Dijkstra works fine with negative edges' },
  engagement: { zone: 'sweet_spot', level: 'none' },
  targetDifficulty: 2,
  recent: [],
  ...over,
})

const okJudge: JudgeVerdict = { helpsUnderstanding: true, targetsStudentMistake: true, difficultyFit: 'right', reason: 'ok' }
const okSolver: SolverAnswer = { chosenOptionId: 'B', alsoDefensibleOptionIds: [] }

function deps(o: { drift?: number; judge?: JudgeVerdict | Error; solver?: SolverAnswer | Error } = {}): FollowUpDeps {
  const settle = <T>(v: T | Error) => async () => {
    if (v instanceof Error) throw v
    return v
  }
  return {
    graph,
    scoreDrift: vi.fn(async () => o.drift ?? 1),
    judge: vi.fn(settle(o.judge ?? okJudge)),
    solve: vi.fn(settle(o.solver ?? okSolver)),
    random: () => 0.5,
  }
}

const assess = (candidate: Mcq, d = deps(), s = student(), asked: Mcq[] = [anchorMcq]) =>
  assessCandidate({ anchor, candidate, student: s, asked, knownMisconceptionIds: known }, d)

describe('structure (code)', () => {
  it('accepts a well-formed question', () => {
    expect(checkStructure(good, known)).toBeNull()
  })
  it('rejects zero or two correct options, unknown misconceptions, duplicates, missing target', () => {
    const opts = good.options
    expect(checkStructure({ ...good, options: opts.map((o) => ({ ...o, correct: false })) }, known)).toMatch(/exactly one/)
    expect(checkStructure({ ...good, options: opts.map((o) => ({ ...o, correct: true, misconceptionId: null })) }, known)).toMatch(/exactly one/)
    expect(checkStructure({ ...good, options: [opts[0], opts[1], { ...opts[2], misconceptionId: 'made-up' }] }, known)).toMatch(/known misconception/)
    expect(checkStructure({ ...good, options: [opts[0], opts[1], { ...opts[2], text: opts[0].text }] }, known)).toMatch(/duplicate/)
    expect(checkStructure({ ...good, targetMisconceptionId: 'greedy-always-optimal' }, known)).toMatch(/target/)
  })
})

describe('textSimilarity', () => {
  it('is 1 for the same words and low for different questions', () => {
    expect(textSimilarity('What is the distance to A?', 'what is the DISTANCE to a')).toBe(1)
    expect(textSimilarity(good.stem, anchorMcq.stem)).toBeLessThan(0.3)
  })
})

describe('assessCandidate', () => {
  it('approves a correct, on-topic, well-targeted question', async () => {
    expect(await assess(good)).toMatchObject({ verdict: 'approve' })
  })

  it('rejects in code before any AI call: wrong target, difficulty, repeats', async () => {
    const d = deps()
    expect((await assess({ ...good, targetMisconceptionId: 'visit-order-irrelevant' }, d)).reason).toBe('wrong_target')
    // Target 2 ± 1: a 4 is too hard for a frustrated student, a 2 too easy for a bored one aiming at 6.
    const frustrated = student({ engagement: { zone: 'frustration', level: 'high' } })
    expect((await assess({ ...good, intendedDifficulty: 4 }, d, frustrated)).reason).toBe('too_hard_for_frustrated')
    const bored = student({ engagement: { zone: 'boredom', level: 'moderate' }, targetDifficulty: 6 })
    expect((await assess(good, d, bored)).reason).toBe('too_easy_for_bored')
    expect((await assess({ ...good, intendedDifficulty: 5 }, d)).reason).toBe('difficulty_off_target')
    expect((await assess({ ...good, intendedDifficulty: 11 }, d)).reason).toBe('bad_structure')
    expect((await assess({ ...good, id: 'gen-2' }, d, student(), [good])).reason).toBe('repeats_previous')
    expect(d.scoreDrift).not.toHaveBeenCalled()
    expect(d.judge).not.toHaveBeenCalled()
    expect(d.solve).not.toHaveBeenCalled()
  })

  it('rejects a wrong answer key or a second defensible option (solver)', async () => {
    expect((await assess(good, deps({ solver: { chosenOptionId: 'A', alsoDefensibleOptionIds: [] } }))).reason).toBe('solver_disagrees')
    expect((await assess(good, deps({ solver: { chosenOptionId: 'B', alsoDefensibleOptionIds: ['C'] } }))).reason).toBe('ambiguous_options')
  })

  it('hides the answer key and misconception labels from the solver', async () => {
    const d = deps()
    await assess(good, d)
    const [stem, options] = (d.solve as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(stem).toBe(good.stem)
    expect(options).toHaveLength(3)
    for (const o of options) expect(Object.keys(o).sort()).toEqual(['id', 'text'])
  })

  it('uses the student-aware judge', async () => {
    const v = (over: Partial<JudgeVerdict>) => deps({ judge: { ...okJudge, ...over } })
    expect((await assess(good, v({ helpsUnderstanding: false }))).reason).toBe('judge_not_helpful')
    expect((await assess(good, v({ targetsStudentMistake: false }))).reason).toBe('judge_misses_student_mistake')
    // The judge rates against the same target as the code check, so its veto applies in every state.
    expect((await assess(good, v({ difficultyFit: 'too_hard' }))).reason).toBe('difficulty_off_target')
    const frustrated = student({ engagement: { zone: 'frustration', level: 'low' } })
    expect((await assess(good, v({ difficultyFit: 'too_hard' }), frustrated)).reason).toBe('too_hard_for_frustrated')
    const bored = student({ engagement: { zone: 'boredom', level: 'low' } })
    expect((await assess(good, v({ difficultyFit: 'too_easy' }), bored)).reason).toBe('too_easy_for_bored')
  })

  it('runs the digression check concurrently with the judge and the solver', async () => {
    const order: string[] = []
    let releaseDrift!: () => void
    const driftGate = new Promise<void>((r) => (releaseDrift = r))
    const d = deps()
    d.scoreDrift = vi.fn(async () => {
      order.push('drift:start')
      await driftGate
      order.push('drift:end')
      return 1
    })
    d.judge = vi.fn(async () => (order.push('judge'), okJudge))
    d.solve = vi.fn(async () => (order.push('solve'), okSolver))
    const done = assess(good, d)
    await new Promise((r) => setTimeout(r, 20))
    // The drift scorer is still pending: judge and solver must already have started.
    expect(order).toEqual(['drift:start', 'judge', 'solve'])
    releaseDrift()
    expect(await done).toMatchObject({ verdict: 'approve' })
  })

  it('a candidate too far in the concept graph is rejected in code: no drift, judge or solver call', async () => {
    const d = deps()
    const r = await assess({ ...good, conceptId: 'unrelated-topic' }, d)
    expect(r).toMatchObject({ verdict: 'reject', reason: 'digression', digression: { reason: 'too_far_in_graph' } })
    expect(d.scoreDrift).not.toHaveBeenCalled()
    expect(d.judge).not.toHaveBeenCalled()
    expect(d.solve).not.toHaveBeenCalled()
  })

  it('a digression reject still wins over a passing judge and solver', async () => {
    const r = await assess({ ...good, conceptId: 'unrelated-topic' }, deps())
    expect(r).toMatchObject({ verdict: 'reject', reason: 'digression' })
  })

  it('fails closed when the judge or the solver errors', async () => {
    expect((await assess(good, deps({ judge: new Error('down') }))).reason).toBe('judge_failed')
    expect((await assess(good, deps({ solver: new Error('down') }))).reason).toBe('solver_failed')
  })
})

describe('nextFollowUp', () => {
  const input = (over: Partial<Parameters<typeof nextFollowUp>[0]> = {}) => ({
    anchor,
    student: student(),
    followUpsSoFar: 0,
    asked: [anchorMcq],
    pool: [anchorMcq, twin],
    knownMisconceptionIds: known,
    ...over,
  })

  it('returns an approved generated question', async () => {
    const r = await nextFollowUp(input(), async () => good, deps())
    expect(r).toMatchObject({ kind: 'generated', question: { id: 'gen-1' } })
  })

  it('regenerates at most twice, passing the rejection reason, then uses the first UNUSED professor question', async () => {
    const generate = vi.fn(async (_feedback: RegenerationFeedback | null): Promise<Mcq> => ({ ...good, targetMisconceptionId: 'visit-order-irrelevant' }))
    const r = await nextFollowUp(input(), generate, deps())
    expect(generate).toHaveBeenCalledTimes(3)
    expect(generate.mock.calls[1][0]).toMatchObject({ report: { reason: 'wrong_target' } })
    expect(r).toMatchObject({ kind: 'professor', question: { id: 'prof-2' } }) // prof-1 was already asked
  })

  it('explains and moves on when the professor pool is used up', async () => {
    const r = await nextFollowUp(input({ asked: [anchorMcq, twin] }), async () => {
      throw new Error('model down')
    }, deps())
    expect(r.kind).toBe('explain_and_move_on')
  })

  it('skips generation once the follow-up budget is spent', async () => {
    const generate = vi.fn(async () => good)
    const r = await nextFollowUp(input({ followUpsSoFar: 3 }), generate, deps())
    expect(generate).not.toHaveBeenCalled()
    expect(r).toMatchObject({ kind: 'professor', question: { id: 'prof-2' } })
  })
})
