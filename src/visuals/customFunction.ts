/**
 * Turns a student's own function (a safe expression in x) into what the 1D labs draw:
 * a y-range that ignores asymptotes, an SVG path that breaks at gaps and poles, and
 * numeric one-sided limits. Pure functions, so the labs stay thin and this is unit-tested.
 */
import { compileSafeExpr } from './safeExpr'

export type Fn1D = (x: number) => number

/** Compiles `expr` in the variable x; null when the expression is empty or rejected by the safe parser. */
export function compileFn1D(expr: string | undefined): { f: Fn1D; label: string } | { error: string } {
  const raw = (expr ?? '').trim()
  if (!raw) return { error: 'Empty expression' }
  try {
    const compiled = compileSafeExpr(raw, ['x'])
    return { f: compiled.eval1d, label: compiled.raw }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Invalid expression' }
  }
}

/**
 * A y-range for f on [xMin, xMax] that keeps the bulk of the graph in view: samples the
 * function, drops non-finite values, clips the outer 5% on each side (so a pole such as
 * 1/x does not flatten everything else), pads by 12%, and always spans at least 1.
 */
export function autoYRange(f: Fn1D, xRange: [number, number], extra: number[] = []): [number, number] {
  const [xMin, xMax] = xRange
  const ys: number[] = []
  const n = 240
  for (let i = 0; i <= n; i++) {
    const y = f(xMin + (i / n) * (xMax - xMin))
    if (Number.isFinite(y)) ys.push(y)
  }
  for (const y of extra) if (Number.isFinite(y)) ys.push(y)
  if (ys.length === 0) return [-1, 1]
  ys.sort((p, q) => p - q)
  const cut = ys.length >= 40 ? Math.floor(ys.length * 0.05) : 0
  let lo = ys[cut]
  let hi = ys[ys.length - 1 - cut]
  for (const y of extra) {
    if (Number.isFinite(y)) {
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
  }
  if (hi - lo < 1) {
    const mid = (hi + lo) / 2
    lo = mid - 0.5
    hi = mid + 0.5
  }
  const pad = (hi - lo) * 0.12
  return [lo - pad, hi + pad]
}

/**
 * An SVG path `d` for f on [from, to], in screen coordinates. A new sub-path starts after
 * any non-finite value or any jump larger than the plot's height (a pole), so asymptotes
 * are never bridged by a vertical line.
 */
export function curvePath(
  f: Fn1D,
  from: number,
  to: number,
  sx: (x: number) => number,
  sy: (y: number) => number,
  yRange: [number, number],
  samples = 200,
): string {
  const span = yRange[1] - yRange[0]
  const parts: string[] = []
  let prevY: number | null = null
  for (let i = 0; i <= samples; i++) {
    const x = from + (i / samples) * (to - from)
    const y = f(x)
    if (!Number.isFinite(y) || y < yRange[0] - 3 * span || y > yRange[1] + 3 * span) {
      prevY = null
      continue
    }
    const jump = prevY !== null && Math.abs(y - prevY) > span
    parts.push(`${prevY === null || jump ? 'M' : 'L'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
    prevY = y
  }
  return parts.join(' ')
}

/** The value f approaches from one side of c (numerically), or null when it does not settle or blows up. */
export function oneSidedLimit(f: Fn1D, c: number, side: -1 | 1): number | null {
  const steps = [1e-2, 1e-3, 1e-4, 1e-5]
  const vals = steps.map((h) => f(c + side * h))
  if (!vals.every(Number.isFinite)) return null
  const last = vals[vals.length - 1]
  const prev = vals[vals.length - 2]
  const scale = Math.max(1, Math.abs(last))
  if (Math.abs(last) > 1e4 || Math.abs(last - prev) > 1e-2 * scale) return null
  // Round away the numeric noise so a limit of 4 reads as 4, not 3.99999.
  return Math.round(last * 1e4) / 1e4
}

export interface LimitPreset {
  label: string
  formula: string
  c: number
  xRange: [number, number]
  yRange: [number, number]
  evalLeft: Fn1D
  evalRight: Fn1D
  leftLimit: number
  rightLimit: number
  atCNote: string
  hasLimit: boolean
  defaultOverride: number
  /** Why the limit does not exist, when the one-sided values are not two numbers to compare. */
  dneNote?: string
}

const fmt = (v: number) => String(Math.round(v * 100) / 100)

/**
 * A limits-lab preset for the student's own g(x) at x → c. The left and right limits are
 * estimated numerically; "hasLimit" holds when both exist and agree. When a side does not
 * settle (a pole, an oscillation) the lab shows the one-sided values it has and says DNE.
 */
export function customLimitPreset(expr: string | undefined, cRaw: number | undefined): LimitPreset | { error: string } {
  const compiled = compileFn1D(expr)
  if ('error' in compiled) return compiled
  const c = Number.isFinite(cRaw) ? Math.max(-50, Math.min(50, cRaw as number)) : 0
  const { f, label } = compiled
  const left = oneSidedLimit(f, c, -1)
  const right = oneSidedLimit(f, c, 1)
  const hasLimit = left !== null && right !== null && Math.abs(left - right) <= 1e-3 * Math.max(1, Math.abs(left))
  const xRange: [number, number] = [c - 2, c + 2]
  const yRange = autoYRange(f, xRange, [left ?? Number.NaN, right ?? Number.NaN])
  const mid = (yRange[0] + yRange[1]) / 2
  const fc = f(c)
  return {
    label: `${label} at c = ${fmt(c)}`,
    formula: `g(x) = ${label}`,
    c,
    xRange,
    yRange,
    evalLeft: f,
    evalRight: f,
    leftLimit: left ?? mid,
    rightLimit: right ?? mid,
    atCNote: Number.isFinite(fc) ? `g(${fmt(c)}) = ${fmt(fc)}` : `g(${fmt(c)}) undefined`,
    hasLimit,
    defaultOverride: (left ?? mid) + (yRange[1] - yRange[0]) * 0.25,
    dneNote:
      hasLimit || (left !== null && right !== null)
        ? undefined
        : `${left === null ? 'left side does not settle' : `left → ${fmt(left)}`}, ${right === null ? 'right side does not settle' : `right → ${fmt(right)}`}`,
  }
}

/** A secant-lab function spec for the student's own f(x). */
export function customSecantSpec(
  expr: string | undefined,
  a?: number,
  b?: number,
): { label: string; f: Fn1D; xRange: [number, number]; yRange: [number, number]; defaultA: number; defaultB: number } | { error: string } {
  const compiled = compileFn1D(expr)
  if ('error' in compiled) return compiled
  // Frame the student's interval when it is given (with room either side), else a default window.
  const hasAB = Number.isFinite(a) && Number.isFinite(b)
  const lo = hasAB ? Math.min(a as number, b as number) : 1
  const hi = hasAB ? Math.max(a as number, b as number) : 3
  const xRange: [number, number] = hasAB ? [Math.max(-50, lo - 1.5), Math.min(50, hi + 1.5)] : [-3, 4]
  return { label: compiled.label, f: compiled.f, xRange, yRange: autoYRange(compiled.f, xRange), defaultA: lo, defaultB: hi }
}
