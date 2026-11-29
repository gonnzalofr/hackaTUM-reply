import { describe, expect, it } from 'vitest'
import { ENTRY_ORB_CYCLE, orbMoodAt } from '../src/components/brand/orb-cycle'

describe('entry orb cycle', () => {
  const total = ENTRY_ORB_CYCLE.reduce((s, step) => s + step.ms, 0)

  it('walks idle, corrected, idle, wrong and loops', () => {
    expect(orbMoodAt(0)).toBe('idle')
    expect(orbMoodAt(ENTRY_ORB_CYCLE[0]!.ms)).toBe('corrected')
    expect(orbMoodAt(ENTRY_ORB_CYCLE[0]!.ms + ENTRY_ORB_CYCLE[1]!.ms)).toBe('idle')
    expect(orbMoodAt(total - 1)).toBe('wrong')
    expect(orbMoodAt(total)).toBe('idle')
    expect(orbMoodAt(total * 3 + ENTRY_ORB_CYCLE[0]!.ms)).toBe('corrected')
  })

  it('never uses the confused mood (being removed from the branding)', () => {
    expect(ENTRY_ORB_CYCLE.map((s) => s.mood)).not.toContain('confused')
  })
})
