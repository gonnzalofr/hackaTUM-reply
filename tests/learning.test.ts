import { describe, expect, it } from 'vitest'
import { calibrationGap, calibrationLabel, recordAttempt, scoreClaims, selectNext, EMPTY_STATE } from '../src/lib/learning'
import { PUBLIC_QUESTIONS } from '../server/app'
import type { AttemptRecord } from '../src/types/contracts'

const attempt = (over: Partial<AttemptRecord>): AttemptRecord => ({
  questionId: 'sp-dijkstra-negative',
  conceptId: 'shortest-paths',
  difficulty: 2,
  firstScore: 0.33,
  finalScore: 0.67,
  confidence: 4,
  misconceptionIds: [],
  reflection: null,
  ts: 0,
  ...over,
})

describe('scoring & calibration', () => {
  it('scores covered=1, partial=0.5, missing=0', () => {
    expect(scoreClaims(['covered', 'partial', 'missing'])).toBe(0.5)
    expect(scoreClaims([])).toBe(0)
  })
  it('flags overconfidence when confidence beats the first score', () => {
    const gap = calibrationGap([attempt({ confidence: 5, firstScore: 0.33 })])!
    expect(gap).toBeCloseTo(0.67)
    expect(calibrationLabel(gap)).toBe('overconfident')
    expect(calibrationLabel(-0.5)).toBe('underconfident')
    expect(calibrationGap([])).toBeNull()
  })
  it('updates mastery per concept', () => {
    const s = recordAttempt(EMPTY_STATE, attempt({ firstScore: 1, finalScore: 1 }))
    expect(s.mastery['shortest-paths']).toBe(1)
    expect(s.attempts).toHaveLength(1)
  })
})

describe('selectNext (adaptation)', () => {
  it('starts with the easiest question', () => {
    expect(selectNext(EMPTY_STATE, PUBLIC_QUESTIONS)?.questionId).toBe('sp-dijkstra-pq')
  })
  it('targets a detected misconception first', () => {
    const s = recordAttempt(EMPTY_STATE, attempt({ misconceptionIds: ['mc-infinite-loop'] }))
    expect(selectNext(s, PUBLIC_QUESTIONS)).toEqual({ questionId: 'sp-bellman-ford', reason: 'targets-misconception' })
  })
  it('goes harder in the same concept after a strong first answer', () => {
    const s = recordAttempt(EMPTY_STATE, attempt({ questionId: 'sp-dijkstra-pq', difficulty: 1, firstScore: 1, finalScore: 1 }))
    const next = selectNext(s, PUBLIC_QUESTIONS)!
    expect(next.reason).toBe('harder-same-concept')
    const d = PUBLIC_QUESTIONS.find((q) => q.id === next.questionId)!.difficulty
    expect(d).toBeGreaterThan(1)
  })
  it('falls back to review when everything was seen', () => {
    let s = EMPTY_STATE
    for (const q of PUBLIC_QUESTIONS) s = recordAttempt(s, attempt({ questionId: q.id, conceptId: q.conceptId, difficulty: q.difficulty, firstScore: 0.9, finalScore: q.id === 'hash-tombstone' ? 0.1 : 0.9 }))
    expect(selectNext(s, PUBLIC_QUESTIONS)).toEqual({ questionId: 'hash-tombstone', reason: 'review' })
  })
})
