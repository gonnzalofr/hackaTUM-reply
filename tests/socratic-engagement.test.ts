import { describe, expect, it } from 'vitest'
import { engagementFrom, initialEngagement, recordAnswer } from '../server/socratic/engagement'

const right = (n: number) => Array<boolean>(n).fill(true)
const wrong = (n: number) => Array<boolean>(n).fill(false)

describe('engagement (preliminary, accuracy-based)', () => {
  it('starts in the sweet spot', () => {
    const s = initialEngagement()
    expect(s).toMatchObject({ zone: 'sweet_spot', level: 'none', answered: 0, correct: 0 })
    expect(s.successRate).toBeCloseTo(0.85)
  })

  it('escalates frustration with consecutive wrong answers', () => {
    expect(engagementFrom(wrong(1))).toMatchObject({ zone: 'frustration', level: 'low' })
    expect(engagementFrom(wrong(2))).toMatchObject({ zone: 'frustration', level: 'moderate' })
    expect(engagementFrom(wrong(3))).toMatchObject({ zone: 'frustration', level: 'high' })
  })

  it('escalates boredom with long streaks of right answers', () => {
    expect(engagementFrom(right(1))).toMatchObject({ zone: 'sweet_spot' })
    expect(engagementFrom(right(2))).toMatchObject({ zone: 'boredom', level: 'low' })
    expect(engagementFrom(right(5))).toMatchObject({ zone: 'boredom', level: 'moderate' })
    expect(engagementFrom(right(8))).toMatchObject({ zone: 'boredom', level: 'high' })
  })

  it('stays in the sweet spot at roughly 85% correct', () => {
    // 1 miss after every 6 right ≈ 86% correct
    const history = [...right(6), false, ...right(6), false, ...right(6), false]
    const s = engagementFrom(history)
    expect(s.correct / s.answered).toBeCloseTo(18 / 21)
    expect(engagementFrom([...history, ...right(3)]).zone).toBe('sweet_spot')
  })

  it('recovers from frustration once the student gets answers right again', () => {
    const frustrated = engagementFrom(wrong(3))
    const after = (n: number) => right(n).reduce((s, ok) => recordAnswer(s, ok), frustrated)
    expect(after(2)).toMatchObject({ zone: 'frustration', level: 'moderate' })
    expect(after(4)).toMatchObject({ zone: 'frustration', level: 'low' })
    expect(after(5).zone).toBe('sweet_spot')
  })

  it('keeps plain counts for display', () => {
    expect(engagementFrom([true, false, true])).toMatchObject({ answered: 3, correct: 2 })
  })
})
