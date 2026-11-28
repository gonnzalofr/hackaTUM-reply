/**
 * Headless Zod schemas, security guardrails, ready-to-tweak agent examples, and
 * interactive-lab parameter bridge for Vitruvian's parameterized Manim Community templates.
 *
 * Designed for direct use with Claude on Bedrock (`zodOutputFormat`) or any server-side
 * tool harness: the model only fills in bounded numeric parameters or allowlisted math
 * expressions—never raw Python or untrusted LaTeX commands.
 */
import { z } from 'zod'
import type { InteractiveLabConfig } from './labParams'
import { compileSafeExpr } from './safeExpr'

const FORBIDDEN_PATTERNS = /(\\input|\\include|\\write|\\openin|\\catcode|__|\b(?:import|exec|eval)\b)/i
const SAFE_EXPR_CHARS = /^[A-Za-z0-9\s.,+\-*/^()]+$/

const safeStr = (max = 56) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !FORBIDDEN_PATTERNS.test(s), { message: 'Label contains forbidden command or token' })

function isValidSafeExpr(s: string, allowedVars: readonly string[]): boolean {
  try {
    compileSafeExpr(s, allowedVars)
    return true
  } catch {
    return false
  }
}

const safeExpr1dStr = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((s) => SAFE_EXPR_CHARS.test(s), { message: 'Expression contains disallowed characters' })
  .refine((s) => !FORBIDDEN_PATTERNS.test(s), { message: 'Expression contains forbidden token' })
  .refine((s) => isValidSafeExpr(s, ['x', 't']), { message: 'Invalid or unsafe 1D math expression' })

const safeExpr2dStr = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((s) => SAFE_EXPR_CHARS.test(s), { message: 'Expression contains disallowed characters' })
  .refine((s) => !FORBIDDEN_PATTERNS.test(s), { message: 'Expression contains forbidden token' })
  .refine((s) => isValidSafeExpr(s, ['x', 'y']), { message: 'Invalid or unsafe 2D math expression' })

const boundedNum = (lo: number, hi: number) => z.number().finite().min(lo).max(hi)

const Matrix2x2Schema = z.tuple([
  z.tuple([boundedNum(-10, 10), boundedNum(-10, 10)]),
  z.tuple([boundedNum(-10, 10), boundedNum(-10, 10)]),
])

const NonZeroVec3Schema = z
  .tuple([boundedNum(-8, 8), boundedNum(-8, 8), boundedNum(-8, 8)])
  .refine(([x, y, z0]) => Math.hypot(x, y, z0) >= 1e-3, { message: '3D plane normal must be non-zero' })

const Matrix3x3Schema = z.tuple([NonZeroVec3Schema, NonZeroVec3Schema, NonZeroVec3Schema])

const Vec2Schema = z.tuple([boundedNum(-10, 10), boundedNum(-10, 10)])
const Vec3Schema = z.tuple([boundedNum(-8, 8), boundedNum(-8, 8), boundedNum(-8, 8)])

const NonZeroVec2Schema = Vec2Schema.refine(([x, y]) => Math.hypot(x, y) >= 1e-3, {
  message: 'Vector must be non-zero',
})

export const ScalarFnSpecSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('poly'),
    /** Coefficients [c0, c1, c2, c3] for c0 + c1*x + c2*x^2 + c3*x^3 */
    coeffs: z.array(boundedNum(-6, 6)).min(1).max(4),
  }),
  z.object({
    kind: z.literal('sin'),
    amplitude: boundedNum(-4, 4).default(1.2),
    frequency: boundedNum(0.25, 4).default(1),
    shift: boundedNum(-3, 3).default(1.2),
  }),
  z.object({
    kind: z.literal('cos'),
    amplitude: boundedNum(-4, 4).default(1.2),
    frequency: boundedNum(0.25, 4).default(1),
    shift: boundedNum(-3, 3).default(1.2),
  }),
  z.object({
    kind: z.literal('exp'),
    amplitude: boundedNum(-4, 4).default(0.7),
    rate: boundedNum(-1.5, 1.5).default(0.5),
    shift: boundedNum(-3, 3).default(0),
  }),
  z.object({
    kind: z.literal('expr'),
    /** Safe math expression in x (e.g. "x * exp(-0.3*x^2)" or "(x^2 - 1)/(x - 0.5)"). */
    expr: safeExpr1dStr,
  }),
])

const CommonMeta = {
  courseBadge: safeStr(28).optional(),
  title: safeStr(56).optional(),
}

export const VisualTemplateCallSchema = z.discriminatedUnion('templateId', [
  z.object({
    templateId: z.literal('matrix_transform_2d'),
    params: z.object({
      ...CommonMeta,
      matrix: Matrix2x2Schema,
      vector: Vec2Schema.default([1, 1]),
    }),
  }),
  z.object({
    templateId: z.literal('eigen_2d'),
    params: z.object({
      ...CommonMeta,
      matrix: Matrix2x2Schema,
      testVector: NonZeroVec2Schema.default([1.4, 0.3]),
    }),
  }),
  z.object({
    templateId: z.literal('orthogonal_projection_2d'),
    params: z.object({
      ...CommonMeta,
      u: NonZeroVec2Schema,
      v: NonZeroVec2Schema,
    }),
  }),
  z.object({
    templateId: z.literal('derivative_tangent'),
    params: z
      .object({
        ...CommonMeta,
        fn: ScalarFnSpecSchema,
        x0: boundedNum(-4, 4),
        hStart: boundedNum(0.1, 2.5).default(1.2),
        xMin: boundedNum(-8, 2).default(-2.5),
        xMax: boundedNum(-1, 8).default(3.2),
        showDerivativeTrace: z.boolean().default(true),
      })
      .refine((p) => p.xMax - p.xMin >= 1.5, { message: 'xMax - xMin must be >= 1.5' }),
  }),
  z.object({
    templateId: z.literal('riemann_integral'),
    params: z
      .object({
        ...CommonMeta,
        fn: ScalarFnSpecSchema,
        a: boundedNum(-6, 6),
        b: boundedNum(-5, 7),
        rule: z.enum(['left', 'center', 'right']).default('center'),
        nSteps: z.array(z.number().int().min(2).max(60)).min(1).max(4).default([4, 8, 24]),
      })
      .refine((p) => p.b - p.a >= 0.4, { message: 'b must be at least a + 0.4' }),
  }),
  z.object({
    templateId: z.literal('unit_circle_phasor'),
    params: z.object({
      ...CommonMeta,
      thetaDeg: boundedNum(-360, 360),
      radius: boundedNum(0.3, 1.4).default(1),
    }),
  }),
  z.object({
    templateId: z.literal('ode_slope_field'),
    params: z.object({
      ...CommonMeta,
      odeKind: z.enum(['rc_decay', 'exponential', 'logistic', 'linear']),
      k: boundedNum(-2.5, 2.5),
      target: boundedNum(0.5, 4).default(2.8),
      x0: boundedNum(-1.5, 1.5).default(0),
      y0: boundedNum(-2.5, 3.5).default(0.3),
    }),
  }),
  z.object({
    templateId: z.literal('surface_3d_gradient'),
    params: z
      .object({
        ...CommonMeta,
        surface: z.enum(['gaussian', 'paraboloid', 'saddle', 'expr']),
        expr: safeExpr2dStr.optional(),
        x0: boundedNum(-1.6, 1.6),
        y0: boundedNum(-1.6, 1.6),
      })
      .refine((p) => p.surface !== 'expr' || Boolean(p.expr), {
        message: 'expr is required when surface === "expr"',
      }),
  }),
  z.object({
    templateId: z.literal('taylor_approximation'),
    params: z
      .object({
        ...CommonMeta,
        targetFn: z.enum(['sin', 'cos', 'exp', 'ln1p']),
        x0: boundedNum(-1.5, 1.5).default(0),
        orders: z.array(z.number().int().min(1).max(9)).min(1).max(4).default([1, 3, 5]),
      })
      .refine((p) => !(p.targetFn === 'ln1p' && p.x0 <= -0.7), {
        message: 'For ln1p, x0 must be > -0.7',
      }),
  }),
  z.object({
    templateId: z.literal('linear_system_2d'),
    params: z.object({
      ...CommonMeta,
      matrix: Matrix2x2Schema,
      rhs: Vec2Schema,
    }),
  }),
  z.object({
    templateId: z.literal('fourier_synthesis'),
    params: z.object({
      ...CommonMeta,
      waveform: z.enum(['square', 'sawtooth', 'triangle']),
      harmonics: z.array(z.number().int().min(1).max(25)).min(1).max(4).default([1, 3, 7, 15]),
    }),
  }),
  z.object({
    templateId: z.literal('expr_2d_plot'),
    params: z
      .object({
        ...CommonMeta,
        expr: safeExpr1dStr,
        xMin: boundedNum(-10, 4).default(-4),
        xMax: boundedNum(-4, 10).default(4),
        tangentAt: boundedNum(-10, 10).optional(),
        shadeRange: z.tuple([boundedNum(-10, 10), boundedNum(-10, 10)]).optional(),
      })
      .refine((p) => p.xMax - p.xMin >= 1, { message: 'xMax - xMin must be >= 1' })
      .refine((p) => !p.shadeRange || p.shadeRange[1] > p.shadeRange[0], {
        message: 'shadeRange must satisfy a < b',
      }),
  }),
  z.object({
    templateId: z.literal('linear_system_3d'),
    params: z.object({
      ...CommonMeta,
      matrix: Matrix3x3Schema,
      rhs: Vec3Schema,
    }),
  }),
  z.object({
    templateId: z.literal('bode_pole_zero'),
    params: z.object({
      ...CommonMeta,
      order: z.union([z.literal(1), z.literal(2)]).default(2),
      wn: boundedNum(0.5, 500).default(10),
      zeta: boundedNum(0.05, 3).default(0.25),
      gain: boundedNum(0.1, 20).default(1),
    }),
  }),
])

export type VisualTemplateCall = z.infer<typeof VisualTemplateCallSchema>

export interface AgentExamplePreset {
  id: string
  file: string
  whenToUse: string
  whatToTweak: string
  payload: VisualTemplateCall
}

export const AGENT_EXAMPLES: AgentExamplePreset[] = [
  {
    id: '2wbb0_c1_phasor_90deg',
    file: 'visuals/examples/2wbb0_c1_phasor_90deg.json',
    whenToUse: 'Student is confused why multiplying by i rotates 90° in the complex plane.',
    whatToTweak: 'Change thetaDeg (e.g. 45, 135, 180, -90) or radius (0.5..1.3).',
    payload: {
      templateId: 'unit_circle_phasor',
      params: { courseBadge: '2WBB0 · C14 Complex', title: 'Multiplying by i = e^(i*90 deg)', thetaDeg: 90, radius: 1.15 },
    },
  },
  {
    id: '2wbb0_c3_poly_tangent',
    file: 'visuals/examples/2wbb0_c3_poly_tangent.json',
    whenToUse: 'Student wants to see the derivative of their specific exercise polynomial at x0.',
    whatToTweak: 'Swap fn.coeffs [c0, c1, c2, c3] (or kind: "expr"|"sin"|"exp") and x0.',
    payload: {
      templateId: 'derivative_tangent',
      params: {
        courseBadge: '2WBB0 · C3 Tangent',
        title: 'Tangent to f(x) = 0.5x^2 - x + 1 at x0 = 2',
        fn: { kind: 'poly', coeffs: [1, -1, 0.5] },
        x0: 2,
        hStart: 1.2,
        xMin: -1.5,
        xMax: 3.8,
        showDerivativeTrace: false,
      },
    },
  },
  {
    id: '2wbb0_c3_taylor_sin',
    file: 'visuals/examples/2wbb0_c3_taylor_sin.json',
    whenToUse: 'Student wonders why sin(x) ≈ x only holds near 0 and how higher Taylor terms widen accuracy.',
    whatToTweak: 'Switch targetFn ("sin"|"cos"|"exp"|"ln1p"), center x0, or orders [1, 3, 5, 7].',
    payload: {
      templateId: 'taylor_approximation',
      params: { courseBadge: '2WBB0 · C3 Taylor', title: 'Taylor Polynomials of sin(x) at x0 = 0', targetFn: 'sin', x0: 0, orders: [1, 3, 5, 7] },
    },
  },
  {
    id: '2wbb0_c5_riemann_parabola',
    file: 'visuals/examples/2wbb0_c5_riemann_parabola.json',
    whenToUse: 'Student confuses left/midpoint/right over- and under-estimation on an increasing curve.',
    whatToTweak: 'Switch rule between "left", "center", "right", or change interval [a, b] and nSteps.',
    payload: {
      templateId: 'riemann_integral',
      params: {
        courseBadge: '2WBB0 · C5 Integral',
        title: 'Riemann Sum of 0.45x^2 + 0.5 on [0, 2.4]',
        fn: { kind: 'poly', coeffs: [0.5, 0, 0.45] },
        a: 0,
        b: 2.4,
        rule: 'left',
        nSteps: [4, 12, 32],
      },
    },
  },
  {
    id: '2wbb0_c6a_rc_circuit_ode',
    file: 'visuals/examples/2wbb0_c6a_rc_circuit_ode.json',
    whenToUse: 'Pre-lecture prep for 2WBB0 C6a separable ODEs or EE RC charging circuits.',
    whatToTweak: 'Change odeKind ("rc_decay"|"exponential"|"logistic"|"linear"), rate k, target, or initial y0.',
    payload: {
      templateId: 'ode_slope_field',
      params: {
        courseBadge: '2WBB0 · C6a ODE',
        title: "RC Circuit Charging: y' = 0.85(3.0 - y)",
        odeKind: 'rc_decay',
        k: 0.85,
        target: 3,
        x0: 0,
        y0: 0.2,
      },
    },
  },
  {
    id: '2wbb0_expr_rational_asymptote',
    file: 'visuals/examples/2wbb0_expr_rational_asymptote.json',
    whenToUse: 'Student asks about an arbitrary non-hardcoded function with a vertical asymptote, tangent, and integral.',
    whatToTweak: 'Replace expr with any safe math expression in x, plus optional tangentAt and shadeRange.',
    payload: {
      templateId: 'expr_2d_plot',
      params: {
        courseBadge: '2WBB0 · Dynamic Expr',
        title: 'Asymptote & Tangent: (x^2 - 1)/(x - 0.5)',
        expr: '(x^2 - 1) / (x - 0.5)',
        xMin: -3,
        xMax: 3.5,
        tangentAt: 1.8,
        shadeRange: [1, 2.5],
      },
    },
  },
  {
    id: '2wbb0_3d_saddle_gradient',
    file: 'visuals/examples/2wbb0_3d_saddle_gradient.json',
    whenToUse: 'Student thinks a stationary point (∇f = 0) must always be a max or min.',
    whatToTweak: 'Switch surface ("saddle"|"gaussian"|"paraboloid"|"expr") or move (x0, y0) near (0, 0).',
    payload: {
      templateId: 'surface_3d_gradient',
      params: {
        courseBadge: '2WBB0 -> 5EZA0 · 3D',
        title: 'Hyperbolic Saddle: Tangent Plane & Gradient',
        surface: 'saddle',
        x0: 1,
        y0: 0.8,
      },
    },
  },
  {
    id: '2wbb0_3d_expr_ripple',
    file: 'visuals/examples/2wbb0_3d_expr_ripple.json',
    whenToUse: 'Student wants to inspect an arbitrary 2-variable 3D surface z = f(x, y) from an exercise.',
    whatToTweak: 'Put any safe math expression in x and y into params.expr and choose point (x0, y0).',
    payload: {
      templateId: 'surface_3d_gradient',
      params: {
        courseBadge: '2WBB0 -> 5EZA0 · 3D Expr',
        title: 'Custom 3D Ripple: sin(1.4x)cos(1.4y) + 1.2',
        surface: 'expr',
        expr: 'sin(1.4*x)*cos(1.4*y) + 1.2',
        x0: 0.6,
        y0: 0.4,
      },
    },
  },
  {
    id: '5eza0_linear_system_parallel',
    file: 'visuals/examples/5eza0_linear_system_parallel.json',
    whenToUse: 'Student gets an inconsistent row [0 0 | 5] during Gaussian elimination and wants the geometric reason.',
    whatToTweak: 'Swap matrix and rhs to show unique intersection, parallel no-solution, or coincident infinite solutions.',
    payload: {
      templateId: 'linear_system_2d',
      params: { courseBadge: '5EZA0 · Systems', title: 'Inconsistent System: Parallel Lines', matrix: [[1, -2], [2, -4]], rhs: [2, -3] },
    },
  },
  {
    id: '5eza0_linear_system_3d_planes',
    file: 'visuals/examples/5eza0_linear_system_3d_planes.json',
    whenToUse: 'Student struggles to picture 3 equations in 3 unknowns as intersecting planes in R^3.',
    whatToTweak: 'Drop in any 3x3 matrix and rhs vector from the lecture or Gaussian elimination sheet.',
    payload: {
      templateId: 'linear_system_3d',
      params: {
        courseBadge: '5EZA0 · 3D System',
        title: '3x3 System: Three Planes Meet at One Point',
        matrix: [[1, 0.5, 0.4], [-0.4, 1, 0.3], [0.2, -0.3, 1]],
        rhs: [1.2, 0.8, 0.7],
      },
    },
  },
  {
    id: '5eza0_shear_matrix',
    file: 'visuals/examples/5eza0_shear_matrix.json',
    whenToUse: 'Student assumes changing a matrix entry always changes the determinant/area.',
    whatToTweak: 'Change matrix[0][1] shear factor and watch det stay 1.00.',
    payload: {
      templateId: 'matrix_transform_2d',
      params: { courseBadge: '5EZA0 · Shear', title: 'Horizontal Shear Preserves Area (det = 1)', matrix: [[1, 1.5], [0, 1]], vector: [1, 1] },
    },
  },
  {
    id: '5eza0_singular_collapse',
    file: 'visuals/examples/5eza0_singular_collapse.json',
    whenToUse: 'Student asks why linearly dependent columns kill invertibility.',
    whatToTweak: 'Replace matrix with any singular 2x2 from the lecture slide.',
    payload: {
      templateId: 'matrix_transform_2d',
      params: { courseBadge: '5EZA0 · Singular', title: 'Rank-1 Collapse: det(A) = 0', matrix: [[2, -1], [-2, 1]], vector: [1, 1] },
    },
  },
  {
    id: '5eza0_symmetric_eigen',
    file: 'visuals/examples/5eza0_symmetric_eigen.json',
    whenToUse: 'Student needs to see orthogonal eigenvectors of a symmetric 2x2 matrix from their homework.',
    whatToTweak: 'Substitute any 2x2 matrix into params.matrix; eigenvalues/vectors compute automatically.',
    payload: {
      templateId: 'eigen_2d',
      params: { courseBadge: '5EZA0 · Eigenvalues', title: 'Symmetric Matrix A = [[3,1],[1,3]]', matrix: [[3, 1], [1, 3]], testVector: [1.5, 0.25] },
    },
  },
  {
    id: '5eza0_rotation_no_real_eigen',
    file: 'visuals/examples/5eza0_rotation_no_real_eigen.json',
    whenToUse: 'Student expects every matrix to have real eigenvectors.',
    whatToTweak: 'Change rotation angle via [[cos θ, -sin θ], [sin θ, cos θ]].',
    payload: {
      templateId: 'eigen_2d',
      params: { courseBadge: '5EZA0 · Complex Eigen', title: '60-deg Rotation Has No Real Eigenvectors', matrix: [[0.5, -0.866], [0.866, 0.5]], testVector: [1.3, 0.4] },
    },
  },
  {
    id: '5eza0_least_squares_projection',
    file: 'visuals/examples/5eza0_least_squares_projection.json',
    whenToUse: 'Student is computing proj_u(v) for Gram-Schmidt or least squares.',
    whatToTweak: 'Drop in the exact u and v vectors from the exercise sheet.',
    payload: {
      templateId: 'orthogonal_projection_2d',
      params: { courseBadge: '5EZA0 · Projection', title: 'Project v = (1, 3) onto span(u = (2, 1))', u: [2, 1], v: [1, 3] },
    },
  },
  {
    id: 'ee_fourier_square_wave',
    file: 'visuals/examples/ee_fourier_square_wave.json',
    whenToUse: 'Bridging 2WBB0 trig/complex exponentials into 5ESF0 Signals & Systems Fourier harmonics.',
    whatToTweak: 'Switch waveform ("square"|"sawtooth"|"triangle") or harmonics list up to N=25.',
    payload: {
      templateId: 'fourier_synthesis',
      params: { courseBadge: '2WBB0 -> 5ESF0 · Fourier', title: 'Building a Square Wave from Harmonics', waveform: 'square', harmonics: [1, 3, 7, 15] },
    },
  },
  {
    id: 'ee_bode_rlc_resonance',
    file: 'visuals/examples/ee_bode_rlc_resonance.json',
    whenToUse: 'EE student wants to see how damping ratio zeta moves s-plane poles and creates a Bode resonance peak.',
    whatToTweak: 'Vary zeta (0.1 = sharp resonance, 0.707 = Butterworth, 1.5 = overdamped) and wn.',
    payload: {
      templateId: 'bode_pole_zero',
      params: { courseBadge: '5ESF0 · RLC Bode', title: 'Underdamped 2nd-Order Resonance (zeta = 0.2)', order: 2, wn: 10, zeta: 0.2, gain: 1 },
    },
  },
]

/**
 * Bridge an agent's validated Manim template call straight into instant interactive browser
 * lab initial parameters so the SAME JSON drives both Manim clips and interactive widgets.
 */
export function toInteractiveLabConfig(call: VisualTemplateCall): InteractiveLabConfig | null {
  switch (call.templateId) {
    case 'unit_circle_phasor':
      return {
        labId: 'unit-circle',
        initialParams: { thetaDeg: call.params.thetaDeg, radius: call.params.radius },
      }
    case 'derivative_tangent': {
      const fn = call.params.fn
      return {
        labId: 'derivative',
        initialParams: {
          fnId: fn.kind === 'poly' ? 'custom' : fn.kind === 'sin' ? 'sin' : fn.kind === 'exp' ? 'exp' : 'cubic',
          customCoeffs: fn.kind === 'poly' ? fn.coeffs : undefined,
          x0: call.params.x0,
          h: call.params.hStart,
          showDeriv: call.params.showDerivativeTrace,
        },
      }
    }
    case 'riemann_integral':
      return {
        labId: 'riemann',
        initialParams: {
          n: call.params.nSteps[0] ?? 8,
          rule: call.params.rule === 'center' ? 'mid' : call.params.rule,
          upperB: call.params.b,
          customCoeffs: call.params.fn.kind === 'poly' ? call.params.fn.coeffs : undefined,
        },
      }
    case 'surface_3d_gradient':
      return {
        labId: 'surface-3d',
        initialParams: {
          surfaceId:
            call.params.surface === 'paraboloid'
              ? 'bowl'
              : call.params.surface === 'saddle'
                ? 'saddle'
                : call.params.surface === 'expr'
                  ? 'expr'
                  : 'gaussian',
          expr: call.params.surface === 'expr' ? call.params.expr : undefined,
          x0: call.params.x0,
          y0: call.params.y0,
        },
      }
    case 'linear_system_3d':
      return {
        labId: 'planes-3d',
        initialParams: {
          matrix: call.params.matrix,
          rhs: call.params.rhs,
        },
      }
    case 'matrix_transform_2d': {
      const [[a, b], [c, d]] = call.params.matrix
      return {
        labId: 'matrix-2d',
        initialParams: { matrix: [a, b, c, d], t: 1 },
      }
    }
    case 'eigen_2d': {
      const [[a, b], [c, d]] = call.params.matrix
      const [vx, vy] = call.params.testVector
      const angleDeg = Math.round(((Math.atan2(vy, vx) * 180) / Math.PI + 360) % 360)
      return {
        labId: 'eigen-proj',
        initialParams: { mode: 'eigen', customMatrix: [a, b, c, d], angleDeg },
      }
    }
    case 'orthogonal_projection_2d': {
      const [ux, uy] = call.params.u
      const [vx, vy] = call.params.v
      const uDeg = Math.max(-80, Math.min(80, Math.round((Math.atan2(uy, ux) * 180) / Math.PI)))
      return {
        labId: 'eigen-proj',
        initialParams: { mode: 'projection', uDeg, vx, vy },
      }
    }
    default:
      return null
  }
}

/** Build the CLI argument list to invoke visuals/render_template.py from a Node backend/agent. */
export function buildTemplateRenderArgs(
  call: VisualTemplateCall,
  opts: { format?: 'mp4' | 'png'; quality?: 'l' | 'm' | 'h' } = {},
): string[] {
  const valid = VisualTemplateCallSchema.parse(call)
  return [
    'visuals/render_template.py',
    '--format',
    opts.format ?? 'mp4',
    '--quality',
    opts.quality ?? 'm',
    '--json',
    JSON.stringify(valid),
  ]
}
