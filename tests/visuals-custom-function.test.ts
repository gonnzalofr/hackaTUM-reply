import { describe, expect, it } from 'vitest'
import { autoYRange, compileFn1D, curvePath, customLimitPreset, customSecantSpec, oneSidedLimit } from '../src/visuals/customFunction'
import { LAB_PARAM_DOCS } from '../src/visuals/labParams'

const id = (v: number) => v

describe('custom functions in the 1D labs', () => {
  it('rejects unsafe or empty expressions instead of evaluating them', () => {
    expect('error' in compileFn1D('')).toBe(true)
    expect('error' in compileFn1D('alert(1)')).toBe(true)
    expect('error' in customSecantSpec('window.x')).toBe(true)
    expect('error' in customLimitPreset('constructor', 0)).toBe(true)
  })

  it('frames the student interval and finds a y-range that ignores a pole', () => {
    const spec = customSecantSpec('1/x', 1, 3)
    if ('error' in spec) throw new Error(spec.error)
    expect(spec.xRange).toEqual([-0.5, 4.5])
    expect([spec.defaultA, spec.defaultB]).toEqual([1, 3])
    const [lo, hi] = autoYRange((x) => 1 / x, [-3, 4])
    expect(hi - lo).toBeLessThan(60)
  })

  it('breaks the curve at a pole instead of bridging it', () => {
    const d = curvePath((x) => 1 / x, -2, 2, id, id, [-5, 5], 100)
    expect(d.match(/M/g)?.length).toBeGreaterThanOrEqual(2)
    expect(d).not.toContain('NaN')
  })

  it('finds the removable-hole limit of (x^2-4)/(x-2) at 2', () => {
    const p = customLimitPreset('(x^2-4)/(x-2)', 2)
    if ('error' in p) throw new Error(p.error)
    expect(p.hasLimit).toBe(true)
    expect(p.leftLimit).toBeCloseTo(4, 3)
    expect(p.atCNote).toBe('g(2) undefined')
  })

  it('says DNE for a pole and for a jump', () => {
    const pole = customLimitPreset('1/x', 0)
    if ('error' in pole) throw new Error(pole.error)
    expect(pole.hasLimit).toBe(false)
    expect(pole.dneNote).toContain('does not settle')
    expect(oneSidedLimit((x) => (x < 0 ? -1 : 1), 0, -1)).toBe(-1)
    expect(oneSidedLimit((x) => (x < 0 ? -1 : 1), 0, 1)).toBe(1)
  })

  it('documents the new keys to the tutor', () => {
    expect(LAB_PARAM_DOCS['secant-interval']).toContain('`expr`')
    expect(LAB_PARAM_DOCS['limits-approach']).toContain('`c`')
  })
})
