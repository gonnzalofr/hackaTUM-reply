import { describe, expect, it } from 'vitest'
import {
  clampDifficulty,
  desiredDifficulty,
  difficultyStep,
  isValidDifficulty,
  nextTargetDifficulty,
} from '../server/socratic/difficulty'
import { engagementFrom } from '../server/socratic/engagement'

describe('difficulty steps by engagement state', () => {
  it('maps the 7 states to −3 … +3', () => {
    expect(difficultyStep({ zone: 'frustration', level: 'high' })).toBe(-3)
    expect(difficultyStep({ zone: 'frustration', level: 'moderate' })).toBe(-2)
    expect(difficultyStep({ zone: 'frustration', level: 'low' })).toBe(-1)
    expect(difficultyStep({ zone: 'sweet_spot', level: 'none' })).toBe(0)
    expect(difficultyStep({ zone: 'boredom', level: 'low' })).toBe(1)
    expect(difficultyStep({ zone: 'boredom', level: 'moderate' })).toBe(2)
    expect(difficultyStep({ zone: 'boredom', level: 'high' })).toBe(3)
  })

  it('moves the target and stays within 1–10', () => {
    expect(nextTargetDifficulty(4, { zone: 'frustration', level: 'moderate' })).toBe(2)
    expect(nextTargetDifficulty(2, { zone: 'frustration', level: 'high' })).toBe(1)
    expect(nextTargetDifficulty(9, { zone: 'boredom', level: 'high' })).toBe(10)
    expect(clampDifficulty(4.6)).toBe(5)
  })

  it('caps the desired difficulty (e.g. a quick confirmation after a slip)', () => {
    expect(desiredDifficulty({ targetDifficulty: 6 })).toBe(6)
    expect(desiredDifficulty({ targetDifficulty: 6, maxDifficulty: 2 })).toBe(2)
  })

  it('validates labels', () => {
    expect(isValidDifficulty(1)).toBe(true)
    expect(isValidDifficulty(10)).toBe(true)
    expect(isValidDifficulty(0)).toBe(false)
    expect(isValidDifficulty(3.5)).toBe(false)
  })
})

describe('a student through a concept (target starts at the anchor, 4)', () => {
  /** Replays answers: after each one, engagement is updated, then the target moves. */
  const walk = (answers: boolean[], start = 4) => {
    let target = start
    const trace: number[] = []
    for (let i = 1; i <= answers.length; i++) {
      target = nextTargetDifficulty(target, engagementFrom(answers.slice(0, i)))
      trace.push(target)
    }
    return trace
  }

  it('a struggling student is eased down quickly', () => {
    // 1 wrong → low frustration (−1), 2 → moderate (−2), 3 → high (−3), floored at 1
    expect(walk([false, false, false])).toEqual([3, 1, 1])
  })

  it('a strong student is pushed up', () => {
    // 1 right: sweet spot (0); 2 right: low boredom (+1); … 5 right: moderate boredom (+2)
    expect(walk([true, true, true, true, true])).toEqual([4, 5, 6, 7, 9])
  })
})
