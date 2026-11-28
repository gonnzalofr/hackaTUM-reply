import { describe, expect, it } from 'vitest'
import { CONFIDENCE_STOPS, isStopKey, nearestStop, stepStop } from '../src/lib/confidence'

describe('confidence stops', () => {
  it('snaps a dragged value to the nearest stop', () => {
    expect(CONFIDENCE_STOPS[nearestStop(44)]).toBe(50)
    expect(CONFIDENCE_STOPS[nearestStop(13)]).toBe(0)
    expect(CONFIDENCE_STOPS[nearestStop(96)]).toBe(100)
  })

  it('moves one stop per arrow key and stops at the ends', () => {
    expect(stepStop(2, 'ArrowRight')).toBe(3)
    expect(stepStop(2, 'ArrowLeft')).toBe(1)
    expect(stepStop(5, 'ArrowRight')).toBe(5)
    expect(stepStop(0, 'ArrowDown')).toBe(0)
    expect(stepStop(3, 'Enter')).toBe(3)
  })
})

describe('confidence keys beyond the arrows', () => {
  it('moves one stop on PageUp/PageDown and jumps to the ends on Home/End', () => {
    expect(stepStop(0, 'PageUp')).toBe(1)
    expect(stepStop(3, 'PageDown')).toBe(2)
    expect(stepStop(2, 'Home')).toBe(0)
    expect(stepStop(2, 'End')).toBe(5)
  })

  it('handles exactly the keys it moves on, so the native range never steps by 1%', () => {
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End']) expect(isStopKey(k)).toBe(true)
    expect(isStopKey('Enter')).toBe(false)
  })
})
