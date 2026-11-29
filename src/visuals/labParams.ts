/**
 * Shared typed parameter interfaces so an AI agent or session harness can seed
 * any interactive browser lab directly with a student's exact problem values.
 */
import type { InteractiveLabId } from './types'

export interface FunctionMachineLabParams {
  fnId?: 'quad' | 'x2' | 'cubic' | 'sin' | 'linear' | 'custom'
  /** Safe 1D math expression in x when fnId === 'custom'. */
  expr?: string
  x?: number
  showSlopeRegime?: boolean
  showVerticalLine?: boolean
  /** Show g(x) = a·f(b(x − h)) + k with f ghosted behind it (shifts, stretches, reflections). */
  showTransform?: boolean
  /** Vertical stretch, negative reflects in the x-axis (-3..3). */
  a?: number
  /** Horizontal compression, negative reflects in the y-axis (-3..3, not 0). */
  b?: number
  /** Shift right (-3..3). */
  h?: number
  /** Shift up (-4..4). */
  k?: number
}

export interface SecantIntervalLabParams {
  fnId?: 'x2' | 'cubic' | 'sin' | 'sqrt' | 'custom'
  /** The student's own f(x), a safe 1D math expression in x, used when fnId is 'custom' or omitted. */
  expr?: string
  a?: number
  b?: number
  showChordGap?: boolean
}

export interface LimitsLabParams {
  preset?: 'hole' | 'secant-quotient' | 'sinc' | 'jump' | 'custom'
  /** The student's own g(x), a safe 1D math expression in x, used when preset is 'custom' or omitted. */
  expr?: string
  /** The point x approaches for a custom expression (default 0). */
  c?: number
  delta?: number
  showBothSides?: boolean
  /** Optional isolated point value g(c) to show that redefining g(c) does not change the limit. */
  overrideValue?: number | null
}

export interface UnitCircleLabParams {
  thetaDeg?: number
  radius?: number
}

export interface DerivativeLabParams {
  fnId?: 'cubic' | 'x2' | 'quad' | 'sin' | 'exp' | 'custom'
  /** Polynomial coefficients [c0, c1, c2, c3] when fnId === 'custom'. */
  customCoeffs?: number[]
  x0?: number
  h?: number
  showDeriv?: boolean
}

export interface RiemannLabParams {
  n?: number
  rule?: 'left' | 'mid' | 'right'
  upperB?: number
  /** Optional custom polynomial [c0, c1, c2, c3] overriding the default wave. */
  customCoeffs?: number[]
}

export interface Surface3DLabParams {
  surfaceId?: 'gaussian' | 'bowl' | 'saddle' | 'expr'
  /** Arbitrary safe 2-variable math expression z = f(x, y) when surfaceId === 'expr'. */
  expr?: string
  x0?: number
  y0?: number
  azim?: number
  elev?: number
  zoom?: number
}

export interface Planes3DLabParams {
  matrix?: [[number, number, number], [number, number, number], [number, number, number]]
  rhs?: [number, number, number]
  azim?: number
  elev?: number
  zoom?: number
}

export interface Matrix2DLabParams {
  /** Flattened 2x2 matrix [a, b, c, d] -> [[a, b], [c, d]]. */
  matrix?: [number, number, number, number]
  t?: number
}

export interface EigenProjLabParams {
  mode?: 'eigen' | 'projection'
  /** Custom 2x2 matrix [a, b, c, d] overriding presets in eigen mode. */
  customMatrix?: [number, number, number, number]
  angleDeg?: number
  uDeg?: number
  vx?: number
  vy?: number
}

export type AnyLabParams =
  | FunctionMachineLabParams
  | SecantIntervalLabParams
  | LimitsLabParams
  | UnitCircleLabParams
  | DerivativeLabParams
  | RiemannLabParams
  | Surface3DLabParams
  | Matrix2DLabParams
  | EigenProjLabParams
  | Planes3DLabParams

export interface InteractiveLabConfig {
  labId: InteractiveLabId
  initialParams: AnyLabParams
}

/**
 * Single source of truth describing each interactive lab's accepted parameter keys.
 * Consumed by both docs/tests and the visual tutor mode's `<scene_catalog>` context
 * so prompt parameter docs never drift from TypeScript lab interfaces.
 */
export const LAB_PARAM_DOCS: Record<InteractiveLabId, string> = {
  'function-machine':
    '`fnId` (`quad` = ½x²−1, `x2` = x², `cubic`, `sin`, `linear`, `custom`), `expr` (safe 1D math string when `custom`), `x` (-2.8..2.8), `showSlopeRegime` (UI: "Slope regime"), `showVerticalLine` (UI: "Vertical-line test"), `showTransform` (UI: "Transform": draws g(x) = a·f(b(x − h)) + k over a ghost of f, for shifts, stretches and reflections), `a` (-3..3, vertical stretch, negative reflects), `b` (-3..3, horizontal compression, negative reflects), `h` (-3..3, shift right), `k` (-4..4, shift up); setting any of `a`, `b`, `h`, `k` turns the transform on; button: "▶ Animate x"',
  'secant-interval':
    '`fnId` (`x2` = x², `cubic`, `sin`, `sqrt`, `custom`), `expr` (safe 1D math string in x for the student\'s own function, e.g. `1/x` or `2^x`; the window frames [a, b]), `a` (first endpoint), `b` (second endpoint), `showChordGap` (UI: "Gap"); buttons: "▶ Animate b → a", "Exam Q1: [1, 3]", "Zero avg: [−2, 2]", "Swap a ↔ b"',
  'limits-approach':
    '`preset` (`hole` = (x²−1)/(x−1), `secant-quotient` = [(2+h)²−4]/h, `sinc` = sin(x)/x, `jump` = "Jump step at c = 1", `custom`), `expr` (safe 1D math string in x for the student\'s own function, e.g. `(x^2-4)/(x-2)`), `c` (the point x approaches, with `expr`), `delta` (0.001..1.2 distance from c), `showBothSides` (UI: "Both sides"), `overrideValue` (number | null, UI: "Redefine g(c)"); button: "▶ Animate δ → 0"',
  'unit-circle': '`thetaDeg` (-360..360), `radius` (0.3..1.4); button: "▶ Animate θ"',
  derivative:
    '`fnId` (`cubic`, `x2` = x², `quad` = 0.45x²+0.3, `sin`, `exp`, `custom`), `customCoeffs` `[c0,c1,c2,c3]`, `x0` (-2.2..2.5), `h` (0.002..2.0), `showDeriv` (UI: "Show f\'(x)"); button: "▶ Animate h → 0"',
  riemann: '`n` (2..60), `rule` (`left`, `mid`, `right`), `upperB`, `customCoeffs` `[c0,c1,c2,c3]`',
  'surface-3d':
    '`surfaceId` (`gaussian`, `bowl`, `saddle`, `expr`), `expr` (safe 2D math string), `x0`, `y0`, `azim`, `elev`, `zoom`',
  'planes-3d': '`matrix` (3x3 normals), `rhs` (3 values), `azim`, `elev`, `zoom`',
  'matrix-2d': '`matrix` `[a,b,c,d]`, `t` (0..1 morph)',
  'eigen-proj': '`mode` (`eigen`, `projection`), `customMatrix` `[a,b,c,d]`, `angleDeg`, `uDeg`, `vx`, `vy`',
}
