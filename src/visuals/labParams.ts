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
}

export interface SecantIntervalLabParams {
  fnId?: 'x2' | 'cubic' | 'sin' | 'sqrt'
  a?: number
  b?: number
  showChordGap?: boolean
}

export interface LimitsLabParams {
  preset?: 'hole' | 'secant-quotient' | 'sinc' | 'jump'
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
    '`fnId` (`quad`, `x2`, `cubic`, `sin`, `linear`, `custom`), `expr` (safe 1D math string when `custom`), `x` (-2.8..2.8), `showSlopeRegime` (boolean), `showVerticalLine` (boolean)',
  'secant-interval':
    '`fnId` (`x2`, `cubic`, `sin`, `sqrt`), `a` (first endpoint), `b` (second endpoint), `showChordGap` (boolean)',
  'limits-approach':
    '`preset` (`hole`, `secant-quotient`, `sinc`, `jump`), `delta` (0.001..1.2 distance from c), `showBothSides` (boolean), `overrideValue` (number | null to redefine isolated g(c))',
  'unit-circle': '`thetaDeg` (-360..360), `radius` (0.3..1.4)',
  derivative:
    '`fnId` (`cubic`, `x2`, `quad`, `sin`, `exp`, `custom`), `customCoeffs` `[c0,c1,c2,c3]`, `x0` (-2.2..2.5), `h` (0.002..2.0), `showDeriv` (boolean)',
  riemann: '`n` (2..60), `rule` (`left`, `mid`, `right`), `upperB`, `customCoeffs` `[c0,c1,c2,c3]`',
  'surface-3d':
    '`surfaceId` (`gaussian`, `bowl`, `saddle`, `expr`), `expr` (safe 2D math string), `x0`, `y0`, `azim`, `elev`, `zoom`',
  'planes-3d': '`matrix` (3x3 normals), `rhs` (3 values), `azim`, `elev`, `zoom`',
  'matrix-2d': '`matrix` `[a,b,c,d]`, `t` (0..1 morph)',
  'eigen-proj': '`mode` (`eigen`, `projection`), `customMatrix` `[a,b,c,d]`, `angleDeg`, `uDeg`, `vx`, `vy`',
}
