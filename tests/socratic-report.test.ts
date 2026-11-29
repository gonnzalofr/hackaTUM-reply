import { afterEach, describe, expect, it } from 'vitest'
import type { AnswerRow } from '../server/db/ports'
import { simulatedClassAnswers, SIMULATED_STUDENTS } from '../server/socratic/examples/demo-class'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { buildSocraticReport, MIN_GROUP } from '../server/socratic/report'
import { clearSuggestionCache, questionSuggestion, setSuggestionWriter, SUGGESTION_CACHE_MAX, suggestionCacheSize, templateSuggestion, type SuggestionInput } from '../server/socratic/suggestion'

const fg = precalcDemoLessons[0] // functions-and-graphs: fg-1 (C correct), fg-2 (B correct), fg-3 (C correct)
const [fg1, fg2, fg3] = fg.pool

let t = 0
let n = 0
function ans(student: string, q: typeof fg1 | null, opt: string | null, correct: boolean, opts: { followup?: boolean; dontKnow?: boolean; nodeId?: string } = {}): AnswerRow {
  t += 60_000
  n++
  const picked = q && opt ? q.options.find((o) => o.id === opt) : undefined
  return {
    id: `a${String(n).padStart(4, '0')}`,
    sessionId: `s-${student}`,
    studentId: student,
    lectureId: 'L',
    nodeId: opts.nodeId ?? fg.conceptId,
    toolUseId: `t${n}`,
    mode: 'socratic',
    questionKind: 'ask_socratic',
    correct,
    confidence: opts.dontKnow ? null : 70,
    dontKnow: opts.dontKnow ?? false,
    studentText: null,
    meta: opts.followup
      ? { source: 'followup', questionId: null, stem: 'f', pickedLabel: null, misconceptionId: null, difficulty: 2 }
      : { source: 'foundational', questionId: q!.id, stem: q!.stem, pickedLabel: picked?.text ?? null, misconceptionId: picked?.misconceptionId ?? null, difficulty: 3 },
    createdAt: new Date(Date.UTC(2026, 10, 28, 12) + t).toISOString(),
  }
}
const followups = (student: string, results: boolean[]) => results.map((ok) => ans(student, null, null, ok, { followup: true }))

const build = (answers: AnswerRow[], roster: number) =>
  buildSocraticReport({ lectureId: 'L', nodes: [{ id: fg.conceptId, title: fg.name }], lessons: [fg], answers, roster })

describe('the professor report: statistics', () => {
  // 4 students; s1 and s2 finish, s3 does only fg-1, s4 does fg-1 and fg-2. Roster 6: 2 not started.
  const answers = [
    ans('s1', fg1, 'C', true), ans('s1', fg2, 'B', true), ans('s1', fg3, 'C', true),
    ans('s2', fg1, 'B', false), ...followups('s2', [false, true]), ans('s2', fg2, 'B', true), ans('s2', fg3, 'A', false), ...followups('s2', [false, false, false]),
    ans('s3', fg1, 'B', false), ...followups('s3', [false, false, false]),
    ans('s4', fg1, 'A', false), ...followups('s4', [true]), ans('s4', fg2, 'C', false),
  ]
  const r = build(answers, 6)

  it('counts participation against the roster', () => {
    expect(r.participation).toEqual({ completed: 2, started: 2, notStarted: 2, foundationalQuestions: 3 })
  })

  it('first-try accuracy uses foundational answers only: follow-ups never count', () => {
    // per student: s1 3/3, s2 1/3, s3 0/1, s4 0/2 -> mean (1 + 1/3 + 0 + 0) / 4
    expect(r.firstTry.classAverage).toBeCloseTo((1 + 1 / 3) / 4)
    const q1 = r.questions.find((q) => q.questionId === 'fg-1')!
    expect(q1.correctRate).toBeCloseTo(1 / 4) // the right follow-ups of s2 and s4 do not lift it
  })

  it('splits the answers by option and names the most common misconception', () => {
    const q1 = r.questions.find((q) => q.questionId === 'fg-1')!
    expect(q1.options!.find((o) => o.optionId === 'B')!.share).toBeCloseTo(2 / 4)
    expect(q1.options!.find((o) => o.optionId === 'B')!.belief).toContain('a^2 + h^2')
    expect(q1.topMisconception).toMatchObject({ id: 'square-distributes', share: 0.5 })
    expect(q1.topMisconception!.correction).toContain('2ah')
  })

  it('tracks what happened after a wrong first try: fixed in follow-ups, or revealed after 3', () => {
    const q1 = r.questions.find((q) => q.questionId === 'fg-1')!
    // wrong: s2 (fixed on the 2nd follow-up), s3 (3 wrong -> revealed), s4 (fixed on the 1st)
    expect(q1.afterWrong).toEqual({ wrong: 3, resolved: 2 / 3, revealed: 1 / 3, inProgress: 0 })
  })

  it('hides a question answered by fewer than 3 students (anonymity)', () => {
    const q3 = r.questions.find((q) => q.questionId === 'fg-3')!
    expect(q3.answered).toBeNull()
    expect(q3).toMatchObject({ hidden: true, correctRate: null, options: null, topMisconception: null, afterWrong: null })
    expect(r.hardest).not.toContain('fg-3')
  })

  it('never contains a student id', () => {
    const json = JSON.stringify(r)
    for (const s of ['s1', 's2', 's3', 's4']) expect(json).not.toContain(`"${s}"`)
  })

  it('topic engagement: struggled (a run of wrong answers) and found it easy (every first try right)', () => {
    const topic = r.topics[0]
    expect(topic.students).toBe(4)
    // s2, s3 reach moderate frustration (2+ wrong in a row); s4 only one wrong before a right one... then wrong again
    expect(topic.struggled).toBeGreaterThan(0)
    expect(topic.foundEasy).toBeCloseTo(1 / 4) // only s1
    expect(topic.medianMinutes).not.toBeNull()
  })

  it('withholds the class average below 3 students', () => {
    expect(build([ans('x', fg1, 'C', true), ans('y', fg1, 'B', false)], 2).firstTry.classAverage).toBeNull()
  })

  it('a larger class with a single participant leaks no count either', () => {
    // 10 students on the roster, only one has answered: no number may say that exactly one did
    const r1 = build([ans('x', fg1, 'C', true), ans('x', fg2, 'B', true), ans('x', fg3, 'C', true)], 10)
    expect(r1.participation).toEqual({ completed: null, started: null, notStarted: null, foundationalQuestions: 3 })
    expect(r1.firstTry.students).toBeNull()
    expect(r1.roster).toBeNull()
    expect(r1.topics[0].students).toBeNull()
  })

  it('a topic with fewer than 3 students shows no count, even when the class has more participants', () => {
    const other = { ...fg, conceptId: 'other-topic', pool: fg.pool.map((q) => ({ ...q, id: `o-${q.id}`, conceptId: 'other-topic' })) }
    const answers = [ans('a', fg1, 'C', true), ans('b', fg1, 'C', true), ans('c', fg1, 'B', false), ans('a', other.pool[0], 'C', true, { nodeId: 'other-topic' })]
    const r = buildSocraticReport({ lectureId: 'L', nodes: [{ id: fg.conceptId, title: fg.name }, { id: 'other-topic', title: 'Other' }], lessons: [fg, other], answers, roster: 10 })
    expect(r.topics[0].students).toBe(3)
    expect(r.topics[1]).toMatchObject({ hidden: true, students: null })
  })

  it('the first-try spread follows the threshold: empty for a small cohort, and no band of 1 or 2 students', () => {
    const two = build([ans('x', fg1, 'C', true), ans('y', fg1, 'B', false)], 10)
    expect(two.firstTry.distribution).toEqual([])
    // 4 participants, but only one of them is below 50%: a band of 1 would single that student out
    const lonely = build([ans('a', fg1, 'C', true), ans('b', fg1, 'C', true), ans('c', fg1, 'C', true), ans('d', fg1, 'B', false)], 4)
    expect(lonely.firstTry.distribution).toEqual([])
    // the same with a 2 + 2 split: both bands are too small
    const pairs = build([ans('a', fg1, 'C', true), ans('b', fg1, 'C', true), ans('c', fg1, 'B', false), ans('d', fg1, 'B', false)], 10)
    expect(pairs.firstTry.distribution).toEqual([])
    // every non-empty band has at least 3 students: shown
    const ok = build(['a', 'b', 'c'].flatMap((s) => [ans(s, fg1, 'C', true)]).concat(['d', 'e', 'f'].map((s) => ans(s, fg1, 'B', false))), 6)
    expect(ok.firstTry.distribution.map((d) => d.students)).toEqual([3, 0, 3])
  })

  it('suppresses participation and topic counts for a small real cohort, while simulated counts remain', () => {
    const small = build([ans('x', fg1, 'C', true)], 2)
    expect(small.participation).toMatchObject({ completed: null, started: null, notStarted: null })
    expect(small.topics[0].students).toBeNull()
    expect(small.topics[0].hidden).toBe(true)
    const demo = buildSocraticReport({ lectureId: 'L', nodes: [{ id: fg.conceptId, title: fg.name }], lessons: [fg], answers: simulatedClassAnswers('L', [fg]), roster: SIMULATED_STUDENTS, simulatedStudents: SIMULATED_STUDENTS, cohort: 'simulated' })
    expect(demo.participation.completed).not.toBeNull()
    expect(demo.topics[0].students).toBeGreaterThanOrEqual(MIN_GROUP)
  })
})

describe('the simulated demo class', () => {
  const lessons = precalcDemoLessons
  const nodes = lessons.map((l) => ({ id: l.conceptId, title: l.name }))
  const answers = simulatedClassAnswers('lecture-precalc-1', lessons)
  const r = buildSocraticReport({ lectureId: 'lecture-precalc-1', nodes, lessons, answers, roster: SIMULATED_STUDENTS, simulatedStudents: SIMULATED_STUDENTS })

  it('is deterministic', () => {
    expect(simulatedClassAnswers('lecture-precalc-1', lessons)).toEqual(answers)
  })

  it('gives a plausible class: 3 not started, a realistic first-try average, all shares in 0..1', () => {
    expect(r.participation.notStarted).toBe(3)
    expect(r.firstTry.classAverage!).toBeGreaterThan(0.4)
    expect(r.firstTry.classAverage!).toBeLessThan(0.8)
    for (const q of r.questions) for (const o of q.options ?? []) expect(o.share >= 0 && o.share <= 1).toBe(true)
    expect(r.hardest).toHaveLength(5)
  })
})

describe('the adaptation suggestion', () => {
  const stats = build(
    [ans('a', fg1, 'B', false), ...followups('a', [false, false, false]), ans('b', fg1, 'B', false), ...followups('b', [true]), ans('c', fg1, 'C', true)],
    3,
  ).questions[0]
  const input: SuggestionInput = { topicTitle: fg.name, keyConcept: fg.keyConcept, stats, lesson: fg, excerpts: [{ filename: 'slides.pdf', page: 4, text: 'difference quotient' }] }
  afterEach(() => {
    setSuggestionWriter(null)
    clearSuggestionCache()
  })

  it('falls back to the professor correction text when the AI fails', async () => {
    setSuggestionWriter(async () => {
      throw new Error('bedrock down')
    })
    const s = await questionSuggestion('L', input, async () => {
      throw new Error('unused')
    })
    expect(s.source).toBe('template')
    expect(s.adaptLesson).toContain('2ah') // the professor's correction
    expect(s.slideHint).toBe('slides.pdf, page 4')
  })

  it('uses the AI text when it works, trimmed and capped at 3 concepts, and caches it', async () => {
    let calls = 0
    setSuggestionWriter(async () => {
      calls++
      return { reviseConcepts: [' Expanding $(a+h)^2$ ', 'b', 'c', 'd'], adaptLesson: ' Start with a counterexample. ', slideHint: null }
    })
    const s = await questionSuggestion('L', input, async () => {
      throw new Error('unused')
    })
    expect(s).toEqual({ reviseConcepts: ['Expanding $(a+h)^2$', 'b', 'c'], adaptLesson: 'Start with a counterexample.', slideHint: null, source: 'ai' })
    await questionSuggestion('L', input, async () => {
      throw new Error('unused')
    })
    expect(calls).toBe(1)
  })

  it('keeps at most SUGGESTION_CACHE_MAX suggestions and evicts the oldest first', async () => {
    let calls = 0
    setSuggestionWriter(async () => {
      calls++
      return { reviseConcepts: ['a'], adaptLesson: 'Start with a counterexample.', slideHint: null }
    })
    const unused = async () => {
      throw new Error('unused')
    }
    const withCount = (answered: number): SuggestionInput => ({ ...input, stats: { ...stats, answered } })
    for (let i = 0; i < SUGGESTION_CACHE_MAX + 5; i++) await questionSuggestion('L', withCount(i), unused)
    expect(suggestionCacheSize()).toBe(SUGGESTION_CACHE_MAX)
    expect(calls).toBe(SUGGESTION_CACHE_MAX + 5)
    await questionSuggestion('L', withCount(SUGGESTION_CACHE_MAX + 4), unused) // the newest is still cached
    expect(calls).toBe(SUGGESTION_CACHE_MAX + 5)
    await questionSuggestion('L', withCount(0), unused) // the oldest was evicted
    expect(calls).toBe(SUGGESTION_CACHE_MAX + 6)
  })

  it('the template handles a question with no dominant misconception', () => {
    expect(templateSuggestion({ ...input, stats: { ...stats, topMisconception: null } }).source).toBe('template')
  })
})

it('MIN_GROUP is 3', () => expect(MIN_GROUP).toBe(3))

describe('stripResultClaims (the AI may not describe the results: the screen shows the real numbers)', () => {
  it('drops sentences that describe how the class did, keeps the advice', async () => {
    const { stripResultClaims } = await import('../server/socratic/suggestion')
    const text = 'Most of the class got this right, but a sizeable minority did not. Open with a worked expansion of $(a+h)^2$. Then let h go to 0.'
    expect(stripResultClaims(text)).toBe('Open with a worked expansion of $(a+h)^2$. Then let h go to 0.')
    // all sentences are result claims: nothing is left, so the caller falls back to the template
    expect(stripResultClaims('Since about half the class missed the expansion, slow down there.')).toBe('')
    // "forgot" must not count as "got"; plain advice stays
    expect(stripResultClaims('Start with a counterexample. Students forgot the cross term.')).toBe('Start with a counterexample. Students forgot the cross term.')
  })
})

describe('the professor report: engagement spread', () => {
  const run = (student: string, results: boolean[]) => [ans(student, fg1, results[0] ? 'C' : 'B', results[0]), ...followups(student, results.slice(1))]

  it('counts students by where the accuracy-based estimate ends', () => {
    const answers = ['f1', 'f2', 'f3'].flatMap((id) => run(id, [false, false, false])).concat(['b1', 'b2', 'b3'].flatMap((id) => run(id, Array(6).fill(true))))
    expect(build(answers, 6).engagement).toEqual([
      { zone: 'frustration', students: 3 },
      { zone: 'sweet_spot', students: 0 },
      { zone: 'boredom', students: 3 },
    ])
  })

  it('withholds the whole split when a zone would single out one or two real students', () => {
    const answers = ['f1', 'f2', 'f3'].flatMap((id) => run(id, [false, false, false])).concat(run('b1', Array(6).fill(true)))
    expect(build(answers, 4).engagement).toEqual([])
  })
})
