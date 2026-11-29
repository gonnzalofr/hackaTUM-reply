import { describe, expect, it } from 'vitest'
import { LAB_PARAM_DOCS } from '../src/visuals/labParams'
import { applyTransform, applyTransformDeriv, IDENTITY_TRANSFORM, isIdentity, normalizeTransform, transformLabel } from '../src/visuals/transform'

const sq = (x: number) => x * x
const dsq = (x: number) => 2 * x

describe('function-machine transformations g(x) = a·f(b(x − h)) + k', () => {
  it('shifts, stretches and reflects', () => {
    expect(applyTransform(sq, { a: 1, b: 1, h: 2, k: 0 })(2)).toBe(0) // vertex moves right to x = 2
    expect(applyTransform(sq, { a: 1, b: 1, h: 0, k: 3 })(0)).toBe(3)
    expect(applyTransform(sq, { a: -2, b: 1, h: 0, k: 0 })(1)).toBe(-2)
    expect(applyTransform(sq, { a: 1, b: 2, h: 0, k: 0 })(1)).toBe(4)
  })

  it('differentiates by the chain rule', () => {
    const t = { a: 3, b: 2, h: 1, k: 5 }
    const g = applyTransform(sq, t)
    const numeric = (g(2 + 1e-5) - g(2 - 1e-5)) / 2e-5
    expect(applyTransformDeriv(dsq, t)(2)).toBeCloseTo(numeric, 4)
  })

  it('clamps params from the model and keeps b away from 0', () => {
    expect(normalizeTransform(undefined)).toEqual(IDENTITY_TRANSFORM)
    expect(normalizeTransform({ a: 99, b: 0, h: -9, k: Number.NaN })).toEqual({ a: 3, b: 0.1, h: -3, k: 0 })
    expect(isIdentity(normalizeTransform({}))).toBe(true)
  })

  it('writes a readable formula', () => {
    expect(transformLabel(IDENTITY_TRANSFORM)).toBe('f(x)')
    expect(transformLabel({ a: 2, b: 1, h: 1, k: 3 })).toBe('2·f(x − 1) + 3')
    expect(transformLabel({ a: -1, b: -1, h: 0, k: 0 })).toBe('−f(−x)')
    expect(transformLabel({ a: 1, b: 2, h: -1.5, k: -0.5 })).toBe('f(2·(x + 1.5)) − 0.5')
  })

  it('documents the keys to the tutor', () => {
    for (const key of ['`showTransform`', '`a`', '`b`', '`h`', '`k`']) expect(LAB_PARAM_DOCS['function-machine']).toContain(key)
  })
})
