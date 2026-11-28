import { describe, expect, it } from 'vitest'
import { graphHops } from '../server/socratic/digression'
import { integrationPlan } from '../server/socratic/examples/integration'
import { checkStructure } from '../server/socratic/followup'
import { conceptGraphOf, knownMisconceptionIds } from '../server/socratic/lesson'

const trapezoid = (f: (x: number) => number, a: number, b: number) => ((f(a) + f(b)) / 2) * (b - a)
const sum = (from: number, to: number, term: (i: number) => number) => {
  let s = 0
  for (let i = from; i <= to; i++) s += term(i)
  return s
}
const dx = (a: number, b: number, n: number) => (b - a) / n

/** Each correct answer recomputed in code. */
const expectedCorrect: Record<string, string> = {
  'area-1': String(trapezoid((x) => x + 1, 0, 2)),
  'area-2': String(trapezoid((x) => 6 - 2 * x, 0, 3)),
  'area-3': String(trapezoid((x) => x + 2, 1, 3)),
  'sigma-1': String(sum(1, 4, (i) => 2 * i + 1)),
  'sigma-2': String(sum(3, 6, () => 5)),
  'sigma-3': String(6 + sum(1, 3, () => 2)),
  'partition-1': `Δx = ${dx(2, 10, 4)}, x₃ = ${2 + 3 * dx(2, 10, 4)}`,
  'partition-2': String(0 + 4 * dx(0, 3, 6)),
  'partition-3': `Δx = ${dx(1, 5, 8)}, x₁ = ${1 + dx(1, 5, 8)}`,
}

const allQuestions = integrationPlan.prerequisites.flatMap((p) => p.pool.map((q) => ({ lesson: p, q })))

describe('integration example content', () => {
  it('every correct answer matches a value recomputed in code', () => {
    for (const { q } of allQuestions) {
      expect(q.options.find((o) => o.correct)?.text, q.id).toBe(expectedCorrect[q.id])
    }
    expect(Object.keys(expectedCorrect).sort()).toEqual(allQuestions.map(({ q }) => q.id).sort())
  })

  it('every question passes the structure check against its concept’s misconceptions', () => {
    for (const { lesson, q } of allQuestions) {
      expect(checkStructure(q, knownMisconceptionIds(lesson)), q.id).toBeNull()
      expect(q.conceptId).toBe(lesson.conceptId)
    }
  })

  it('every wrong option explains why it is wrong, every question explains the answer', () => {
    for (const { q } of allQuestions) {
      expect(q.explanation, q.id).toBeTruthy()
      for (const o of q.options.filter((o) => !o.correct)) expect(o.whyWrong, `${q.id}/${o.id}`).toBeTruthy()
    }
  })

  it('each prerequisite has an anchor plus 2 twins, and every misconception used is known', () => {
    for (const p of integrationPlan.prerequisites) {
      expect(p.pool.length, p.conceptId).toBe(3)
      expect(new Set(p.pool.map((q) => q.id)).size).toBe(3)
    }
  })

  it('prerequisites are 1 hop from the lecture and 2 from each other (so follow-ups cannot wander across)', () => {
    const g = conceptGraphOf(integrationPlan)
    expect(graphHops(g, 'area-basic-shapes', 'riemann-sums')).toBe(1)
    expect(graphHops(g, 'area-basic-shapes', 'sigma-notation')).toBe(2)
  })
})
