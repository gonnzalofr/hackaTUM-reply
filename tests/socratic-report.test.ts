import { afterEach, describe, expect, it } from 'vitest'
import type { AnswerRow } from '../server/db/ports'
import { simulatedClassAnswers, SIMULATED_STUDENTS } from '../server/socratic/examples/demo-class'
import { precalcDemoLessons } from '../server/socratic/examples/precalc-demo'
import { buildSocraticReport, MIN_GROUP } from '../server/socratic/report'
import { clearSuggestionCache, questionSuggestion, setSuggestionWriter, templateSuggestion, type SuggestionInput } from '../server/socratic/suggestion'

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
    expect(q3.answered).toBe(2)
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
})

describe('the professor report: question-quality flags', () => {
  it('flags an unused wrong option, a too-easy question and strong students preferring a wrong option', () => {
    const answers: AnswerRow[] = []
    for (let i = 0; i < 12; i++) {
      const s = `q${i}`
      // fg-2: 11 of 12 right (too easy); its option C is never chosen (unused)
      answers.push(ans(s, fg2, i === 0 ? 'A' : 'B', i !== 0))
      // fg-3: the 6 strongest students (by fg-2 and fg-1) pick A (wrong) more often than C (right)
      const strong = i >= 6
      answers.push(ans(s, fg1, strong ? 'C' : 'B', strong))
      answers.push(ans(s, fg3, strong ? (i < 10 ? 'A' : 'C') : i % 2 ? 'C' : 'B', strong ? i >= 10 : i % 2 === 1))
    }
    const r = build(answers, 12)
    const q2 = r.questions.find((q) => q.questionId === 'fg-2')!
    expect(q2.flags).toContainEqual(expect.objectContaining({ kind: 'too_easy' }))
    expect(q2.flags).toContainEqual(expect.objectContaining({ kind: 'unused_option', optionId: 'C' }))
    const q3 = r.questions.find((q) => q.questionId === 'fg-3')!
    expect(q3.flags).toContainEqual(expect.objectContaining({ kind: 'ambiguous', optionId: 'A' }))
  })

  it('raises no flags on fewer than 10 answers', () => {
    const answers = Array.from({ length: 5 }, (_, i) => ans(`p${i}`, fg2, 'B', true))
    expect(build(answers, 5).questions.find((q) => q.questionId === 'fg-2')!.flags).toEqual([])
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

  it('shows the quality flag the demo is built to show: nobody splits f over the sum in fg-1', () => {
    expect(r.questions.find((q) => q.questionId === 'fg-1')!.flags).toContainEqual(expect.objectContaining({ kind: 'unused_option', optionId: 'D' }))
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
