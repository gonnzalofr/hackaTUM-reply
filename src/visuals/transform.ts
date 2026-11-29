/**
 * Function transformations for the function-machine lab: g(x) = a · f(b · (x − h)) + k.
 * a stretches vertically (and reflects in the x-axis when negative), b compresses horizontally
 * (and reflects in the y-axis when negative), h shifts right, k shifts up. Pure, unit-tested.
 */
export interface FnTransform {
  a: number
  b: number
  h: number
  k: number
}

export const IDENTITY_TRANSFORM: FnTransform = { a: 1, b: 1, h: 0, k: 0 }

const clamp = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback

/** Clamps a transform from params to the lab's slider ranges; b is kept away from 0 (no flattening to a constant). */
export function normalizeTransform(t: Partial<FnTransform> | undefined): FnTransform {
  let b = clamp(t?.b, -3, 3, 1)
  if (Math.abs(b) < 0.1) b = b < 0 ? -0.1 : 0.1
  return { a: clamp(t?.a, -3, 3, 1), b, h: clamp(t?.h, -3, 3, 0), k: clamp(t?.k, -4, 4, 0) }
}

export function applyTransform(f: (x: number) => number, t: FnTransform): (x: number) => number {
  return (x) => t.a * f(t.b * (x - t.h)) + t.k
}

/** g'(x) = a · b · f'(b · (x − h)), by the chain rule. */
export function applyTransformDeriv(df: (x: number) => number, t: FnTransform): (x: number) => number {
  return (x) => t.a * t.b * df(t.b * (x - t.h))
}

const num = (v: number) => String(Math.round(v * 100) / 100)

/** A readable formula for g, dropping the parts that do nothing: "2·f(x − 1) + 3", "−f(−x)", "f(x)". */
export function transformLabel(t: FnTransform, name = 'f'): string {
  const inner = (() => {
    const shifted = t.h === 0 ? 'x' : `x ${t.h > 0 ? '−' : '+'} ${num(Math.abs(t.h))}`
    if (t.b === 1) return shifted
    const factor = t.b === -1 ? '−' : `${num(t.b).replace('-', '−')}·`
    return t.h === 0 ? `${factor}x` : `${factor}(${shifted})`
  })()
  const outer = t.a === 1 ? '' : t.a === -1 ? '−' : `${num(t.a).replace('-', '−')}·`
  const tail = t.k === 0 ? '' : ` ${t.k > 0 ? '+' : '−'} ${num(Math.abs(t.k))}`
  return `${outer}${name}(${inner})${tail}`
}

export function isIdentity(t: FnTransform): boolean {
  return t.a === 1 && t.b === 1 && t.h === 0 && t.k === 0
}
