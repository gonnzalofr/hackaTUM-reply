import { describe, expect, it, vi } from 'vitest'
import { EXPLAIN_MAX_CHARS } from '../shared/modes/socratic'
import {
  EXPLANATION_MAX_CHARS,
  evidenceVerified,
  explanationPrompt,
  handleExplanation,
  replyProblem,
  type Diagnoser,
  type KnownMisconception,
  type RawDiagnosis,
} from '../server/socratic/explain'
import { checkStudentFit, type Mcq, type StudentContext } from '../server/socratic/followup'

const misconceptions: KnownMisconception[] = [
  { id: 'neg-edges-ok', text: 'Dijkstra works fine with negative edges', correction: 'A negative edge can lower a distance after the node was already finalised.' },
  { id: 'greedy-always-optimal', text: 'Greedy choices are always globally optimal', correction: 'Greedy is only optimal when the problem has the greedy-choice property.' },
  { id: 'visit-order-irrelevant', text: 'The order nodes are visited in does not matter', correction: 'Dijkstra relies on popping nodes in increasing distance order.' },
]

const question: Mcq = {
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

const keyConcept = 'Dijkstra finalises a node when it is popped; a negative edge can later lower an already-final distance.'

const student: StudentContext = {
  pickedMisconception: { id: 'neg-edges-ok', text: 'Dijkstra works fine with negative edges' },
  engagement: { zone: 'frustration', level: 'low' },
  targetDifficulty: 4,
  recent: [],
}

const explanation = 'I think the order you visit nodes in does not matter, it always finds the shortest one eventually'

const raw = (over: Partial<RawDiagnosis>): RawDiagnosis => ({
  category: 'known',
  misconceptionId: 'visit-order-irrelevant',
  evidence: 'the order you visit nodes in does not matter',
  unknownSummary: null,
  reply: "Interesting, so you'd say visiting order never changes the result? Let's test that.",
  ...over,
})

const run = (d: RawDiagnosis | Error, over: { explanation?: string; pickedOptionId?: string } = {}) =>
  handleExplanation(
    { question, pickedOptionId: over.pickedOptionId ?? 'A', explanation: over.explanation ?? explanation, keyConcept, misconceptions, student },
    vi.fn(async () => {
      if (d instanceof Error) throw d
      return d
    }),
  )

describe('explanationPrompt (optional + nudge)', () => {
  it('offers after a wrong answer and nudges after 2 wrong in a row', () => {
    expect(explanationPrompt([])).toBe('none')
    expect(explanationPrompt([false, true])).toBe('none')
    expect(explanationPrompt([true, false])).toBe('offer')
    expect(explanationPrompt([true, false, false])).toBe('nudge')
  })
})

describe('code checks', () => {
  it('verifies the quote is really in the explanation', () => {
    expect(evidenceVerified('order you visit NODES in', explanation)).toBe(true)
    expect(evidenceVerified('negative edges are fine', explanation)).toBe(false)
    expect(evidenceVerified(null, explanation)).toBe(false)
  })

  it('blocks replies that leak, ramble, or name the right option', () => {
    expect(replyProblem('Good thinking! Let us test it.', question, keyConcept, misconceptions)).toBeNull()
    expect(replyProblem('Actually a negative edge can lower a distance after the node was already finalised.', question, keyConcept, misconceptions)).toBe('leaks the answer')
    expect(replyProblem('Hmm. Interesting. Really. Think again.', question, keyConcept, misconceptions)).toBe('more than 2 sentences')
    for (const leak of ['Option B is correct, try again.', 'The answer is B.', 'You should pick B next time.', 'B is the right one.']) {
      expect(replyProblem(leak, question, keyConcept, misconceptions)).toBe('names the correct option')
    }
    expect(replyProblem('Be careful: what happens at node B?', question, keyConcept, misconceptions)).toBeNull()
  })

  it('catches the phrasings the PR #27 review found, by id and by position', () => {
    // Correct option is B, the second option.
    for (const leak of [
      'The correct one is B.',
      'The right answer: B.',
      'It is the second option.',
      "It's the second one, have another look.",
      'Option 2 is the one that holds.',
      'Hmm, (B) is right here.',
      'Go with option b this time.',
    ]) {
      expect(replyProblem(leak, question, keyConcept, misconceptions), leak).toBe('names the correct option')
    }
  })

  it('does not mistake the article "a" for option A', () => {
    const aIsCorrect = {
      ...question,
      options: [
        { ...question.options[1], id: 'A' },
        { ...question.options[0], id: 'B' },
        question.options[2],
      ],
    }
    expect(replyProblem("Not quite right, let's try a concrete case.", aIsCorrect, keyConcept, misconceptions)).toBeNull()
    expect(replyProblem('The right answer is A.', aIsCorrect, keyConcept, misconceptions)).toBe('names the correct option')
    expect(replyProblem('x'.repeat(301), question, keyConcept, misconceptions)).toBe('too long')
  })
})

describe('handleExplanation', () => {
  it('redirects to the misconception the explanation reveals, even if the option said otherwise', async () => {
    const r = await run(raw({}))
    expect(r).toMatchObject({ outcome: 'redirected', targetMisconceptionId: 'visit-order-irrelevant', replySource: 'ai' })
    expect(r.student.pickedMisconception?.id).toBe('visit-order-irrelevant')
    expect(r.student.recent.at(-1)?.answer).toContain(explanation)
  })

  it('confirms when the explanation matches the picked option', async () => {
    const r = await run(raw({ misconceptionId: 'neg-edges-ok', evidence: 'it always finds the shortest one' }))
    expect(r.outcome).toBe('confirmed')
  })

  it('falls back to the option when the quote is not really in the text', async () => {
    const r = await run(raw({ evidence: 'something the student never wrote' }))
    expect(r).toMatchObject({ outcome: 'fallback', targetMisconceptionId: 'neg-edges-ok', diagnosis: { evidenceVerified: false } })
  })

  it('treats a slip as understanding: no target, easier confirmation question', async () => {
    const r = await run(raw({ category: 'slip', misconceptionId: null, evidence: 'always finds the shortest one' }))
    expect(r).toMatchObject({ outcome: 'slip', targetMisconceptionId: null })
    expect(r.student.pickedMisconception).toBeNull()
    const hardOne = { ...question, intendedDifficulty: 3 } // above the confirmation cap (2)
    expect(checkStudentFit(hardOne, r.student)?.reason).toBe('over_max_difficulty')
  })

  it('reports unknown misconceptions for the lecturer and falls back to the option', async () => {
    const r = await run(raw({ category: 'unknown', misconceptionId: null, unknownSummary: 'thinks shortest means fewest edges', evidence: 'it always finds the shortest one' }))
    expect(r.outcome).toBe('fallback')
    expect(r.targetMisconceptionId).toBe('neg-edges-ok')
    expect(r.unknownMisconception).toMatchObject({ conceptId: 'dijkstra', questionId: 'prof-1', summary: 'thinks shortest means fewest edges' })
  })

  it('drops an unknown idea whose summary is over 120 characters, or copies a run of 4 words of the student explanation', async () => {
    const unknown = (unknownSummary: string) => run(raw({ category: 'unknown', misconceptionId: null, unknownSummary, evidence: 'it always finds the shortest one' }))
    expect((await unknown('x'.repeat(121))).unknownMisconception).toBeNull()
    expect((await unknown('x'.repeat(120))).unknownMisconception).not.toBeNull()
    // "it always finds the shortest" is a 4-word run taken from the student's own words
    const copied = await unknown('believes it always finds the shortest path')
    expect(copied.unknownMisconception).toBeNull()
    expect(copied.outcome).toBe('fallback')
    expect((await unknown('thinks shortest means fewest edges')).unknownMisconception).not.toBeNull()
  })

  it('shares one explanation limit with the dock', () => {
    expect(EXPLANATION_MAX_CHARS).toBe(EXPLAIN_MAX_CHARS)
  })

  it('swaps a leaky AI reply for a template', async () => {
    const r = await run(raw({ reply: 'Option B is correct here.' }))
    expect(r.replySource).toBe('template')
    expect(r.reply).not.toMatch(/\bB\b/)
  })

  it('uses the answer-request template when the student just wants the answer', async () => {
    const r = await run(raw({ category: 'answer_request', misconceptionId: null, evidence: null, reply: 'The answer is B.' }), { explanation: 'just tell me' })
    expect(r).toMatchObject({ outcome: 'fallback', replySource: 'template' })
    expect(r.reply).toMatch(/won't hand you the answer/)
  })

  it('never breaks: diagnosis error → option misconception + template', async () => {
    const r = await run(new Error('bedrock down'))
    expect(r).toMatchObject({ outcome: 'fallback', targetMisconceptionId: 'neg-edges-ok', replySource: 'template', diagnosis: { category: 'failed' } })
  })

  it('clips over-long explanations', async () => {
    const diagnose = vi.fn<Diagnoser>(async () => raw({ category: 'unclear', misconceptionId: null, evidence: null }))
    await handleExplanation({ question, pickedOptionId: 'A', explanation: 'a'.repeat(1000), keyConcept, misconceptions, student }, diagnose)
    expect(diagnose.mock.calls[0]?.[0].explanation).toHaveLength(300)
  })
})
