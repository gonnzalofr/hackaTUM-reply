/**
 * Shared typed parameter interfaces so an AI agent or session harness can seed
 * any interactive browser lab directly with a student's exact problem values.
 */
import type { InteractiveLabId } from './types'

export interface UnitCircleLabParams {
  thetaDeg?: number
  radius?: number
}

export interface DerivativeLabParams {
  fnId?: 'cubic' | 'quad' | 'sin' | 'exp' | 'custom'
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
