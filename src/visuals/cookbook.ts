/**
 * Executable Visual Cookbook & Session Recommendation Engine.
 *
 * Maps upcoming lectures and student misconceptions/symptoms to exact
 * visual assets, chapter timestamps, modalities (video / interactive / split),
 * and concrete micro-experiments. Consumed by:
 *   - VisualHub ("Session Cookbook" guided picker)
 *   - VisualResourceCard (drop-in widget for Socratic/Practice sessions)
 *   - Future Bedrock Agent Harness (deterministic resolver for visual tool calls)
 */
import type { VisualAsset, VisualChapter } from './types'

export type VisualMode = 'video' | 'interactive' | 'split'

export interface LectureRecipeStep {
  label: string
  mode: VisualMode
  chapterId?: string
  instruction: string
  estMinutes: number
}

export interface LectureRecipe {
  id: string
  courseCode: string
  lectureLabel: string
  title: string
  estTotalMinutes: number
  assetId: string
  steps: LectureRecipeStep[]
}

export interface MisconceptionPrescription {
  id: string
  symptomLabel: string
  keywords: string[]
  assetId: string
  chapterId: string
  mode: VisualMode
  labTask: string
  reason: string
}

export interface SessionQuery {
  /** Upcoming lecture recipe id (e.g. '5eza0-lec-2'). */
  lectureId?: string
  /** Specific symptom / misconception id (e.g. 'det-zero-no-inverse'). */
  symptomId?: string
  /** Free-text student question or stuck remark. */
  query?: string
  /** Visual asset IDs the student has already marked ready. */
  completedIds?: string[]
}

export interface VisualRecommendation {
  asset: VisualAsset
  chapter: VisualChapter
  startSec: number
  mode: VisualMode
  labTask: string
  reason: string
  missingPrereqs: VisualAsset[]
  recipe?: LectureRecipe
  prescription?: MisconceptionPrescription
}

export const LECTURE_RECIPES: LectureRecipe[] = [
  {
    id: 'precalc-lec-1-functions',
    courseCode: 'Pre-Calc',
    lectureLabel: 'Demo Lecture 1 · Node 1',
    title: 'Functions & Graphs: Input Machine to Curve',
    estTotalMinutes: 4,
    assetId: 'precalc-functions-and-graphs',
    steps: [
      {
        label: 'Watch input x map to (x, f(x))',
        mode: 'video',
        chapterId: 'input-output-machine',
        instruction: 'Watch concrete inputs flow through f(x) = ½x² − 1 and land as points on the plane.',
        estMinutes: 1,
      },
      {
        label: 'Slide x & inspect slope regimes',
        mode: 'interactive',
        chapterId: 'slope-and-curvature',
        instruction: 'Switch to the cubic preset, enable Slope regime, and locate where the tangent turns flat (slope ≈ 0).',
        estMinutes: 2,
      },
      {
        label: 'Check vertical-line intuition',
        mode: 'split',
        chapterId: 'reading-the-graph',
        instruction: 'Explain why one input x can never map to two distinct outputs y on a function graph.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: 'precalc-lec-1-avg-rate',
    courseCode: 'Pre-Calc',
    lectureLabel: 'Demo Lecture 1 · Node 2',
    title: 'Average Rate of Change & Secant Slope',
    estTotalMinutes: 4,
    assetId: 'precalc-average-rate-of-change',
    steps: [
      {
        label: 'Watch rise/run on f(x) = x² over [1, 3]',
        mode: 'video',
        chapterId: 'two-points-rise-run',
        instruction: 'Connect (1, 1) and (3, 9) and verify Δy / Δx = (9 − 1)/(3 − 1) = 4.',
        estMinutes: 1,
      },
      {
        label: 'Compare [1, 3], [−2, 2], and Swap a ↔ b',
        mode: 'interactive',
        chapterId: 'changing-interval',
        instruction: 'Click Zero avg: [−2, 2] to see average rate = 0 on a curving graph, then click Swap a ↔ b to verify the sign stays identical.',
        estMinutes: 2,
      },
      {
        label: 'Check average vs instantaneous distinction',
        mode: 'split',
        chapterId: 'secant-line-slope',
        instruction: 'Explain why average rate over [−2, 2] being 0 does not mean f(x) stayed constant.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: 'precalc-lec-1-limits',
    courseCode: 'Pre-Calc',
    lectureLabel: 'Demo Lecture 1 · Node 3',
    title: 'Limits: Approaching a Value & Discontinuities',
    estTotalMinutes: 5,
    assetId: 'precalc-limits-intuition',
    steps: [
      {
        label: 'Watch the 0/0 hole at x = 1',
        mode: 'video',
        chapterId: 'hole-at-c',
        instruction: 'See why g(x) = (x² − 1)/(x − 1) is undefined at x = 1 yet both sides approach L = 2.',
        estMinutes: 1,
      },
      {
        label: 'Shrink δ → 0.001 & toggle Redefine g(1)',
        mode: 'interactive',
        chapterId: 'two-sided-approach',
        instruction: 'Step δ from 0.6 down to 0.001, toggle Redefine g(1) to confirm the limit stays 2, then switch to Jump step.',
        estMinutes: 3,
      },
      {
        label: 'Compare removable hole vs jump DNE',
        mode: 'video',
        chapterId: 'jump-discontinuity',
        instruction: 'State why left ≠ right destroys the two-sided limit while a single hole or moved dot does not.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: '2wbb0-lec-1',
    courseCode: '2WBB0',
    lectureLabel: 'Before Lecture 1',
    title: 'Trig, Unit Circle & Complex Exponentials (C1 / C14)',
    estTotalMinutes: 4,
    assetId: 'precalc-unit-circle-euler',
    steps: [
      {
        label: 'Watch rotation → waves → Euler',
        mode: 'video',
        chapterId: 'unit-circle',
        instruction: 'Watch how circular height unwinds into sin(θ) and lifts into e^{iθ}.',
        estMinutes: 1,
      },
      {
        label: 'Test π/2 and π presets in the lab',
        mode: 'interactive',
        chapterId: 'euler-rotation',
        instruction: 'Click π/2 (×i) and π (e^{iπ}=-1), then adjust r to separate rotation from scaling.',
        estMinutes: 2,
      },
      {
        label: 'Pass the sanity check',
        mode: 'split',
        chapterId: 'euler-rotation',
        instruction: 'Explain why multiplying by e^{iπ/2} preserves length before marking ready.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: '2wbb0-lec-3',
    courseCode: '2WBB0',
    lectureLabel: 'Before Lecture 3',
    title: 'Limits & Derivatives as Local Linearity (C2 / C3)',
    estTotalMinutes: 5,
    assetId: 'calc-derivative-tangent',
    steps: [
      {
        label: 'Watch secant collapse as h → 0',
        mode: 'video',
        chapterId: 'secant-slope',
        instruction: 'Focus on the difference quotient triangle shrinking onto the tangent line.',
        estMinutes: 1,
      },
      {
        label: 'Shrink h to 0.002 & hunt flat tangents',
        mode: 'interactive',
        chapterId: 'limit-to-tangent',
        instruction: 'Drag h → 0.002 to zero out slope error, then move x₀ to a peak where f′(x₀) = 0.',
        estMinutes: 3,
      },
      {
        label: 'Connect tangent sweep to f′(x)',
        mode: 'video',
        chapterId: 'sweep-derivative',
        instruction: 'Re-watch the sweep chapter and complete the 0/0 sanity check.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: '2wbb0-lec-6',
    courseCode: '2WBB0',
    lectureLabel: 'Before Lecture 6',
    title: 'Riemann Sums & Fundamental Theorem (C5)',
    estTotalMinutes: 5,
    assetId: 'calc-riemann-ftc',
    steps: [
      {
        label: 'Watch n = 4 → 40 convergence',
        mode: 'video',
        chapterId: 'riemann-rectangles',
        instruction: 'Notice how doubling n crushes corner error into smooth signed area.',
        estMinutes: 1,
      },
      {
        label: 'Compare Left/Mid/Right & slide b',
        mode: 'interactive',
        chapterId: 'ftc-accumulation',
        instruction: 'Toggle Left/Mid/Right at n=6, then drag upper limit b and compare f(b) to the slope of F(b).',
        estMinutes: 3,
      },
      {
        label: 'Lock in dA ≈ f(x)·dx',
        mode: 'video',
        chapterId: 'ftc-accumulation',
        instruction: 'Re-watch the gold strip chapter and verify the monotonicity sanity check.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: 'bridge-3d',
    courseCode: '2WBB0 → 5EZA0',
    lectureLabel: 'Calculus → Vectors Bridge',
    title: '3D Surfaces, Partial Slices & Gradient',
    estTotalMinutes: 5,
    assetId: 'calc-3d-gradient-surface',
    steps: [
      {
        label: 'Watch 3D orbit & partial slices',
        mode: 'video',
        chapterId: 'surface-3d',
        instruction: 'See how slicing a 3D surface recovers 1D slopes ∂f/∂x and ∂f/∂y.',
        estMinutes: 1,
      },
      {
        label: 'Orbit the Saddle & track ∇f on the floor',
        mode: 'interactive',
        chapterId: 'tangent-plane-gradient',
        instruction: 'Drag to orbit the 3D view, switch to Hyperbolic saddle, and move (x₀, y₀) around the origin.',
        estMinutes: 3,
      },
      {
        label: 'Verify domain vs 3D output',
        mode: 'split',
        chapterId: 'tangent-plane-gradient',
        instruction: 'Answer why ∇f lives in the 2D floor plane rather than pointing up in 3D.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: '5eza0-lec-1',
    courseCode: '5EZA0',
    lectureLabel: 'Before Lecture 1',
    title: '3D Linear Systems: Intersecting Planes & Rank',
    estTotalMinutes: 5,
    assetId: 'linalg-3d-planes',
    steps: [
      {
        label: 'Watch 2 planes → 3 planes → parallel collapse',
        mode: 'video',
        chapterId: 'two-planes-line',
        instruction: 'See how two planes meet in a 1D line and a third independent plane pins down a single point x*.',
        estMinutes: 1,
      },
      {
        label: 'Orbit planes & test Parallel vs Line presets',
        mode: 'interactive',
        chapterId: 'unique-point',
        instruction: 'Drag to orbit the 3 planes, toggle Line (∞ solutions) vs Parallel (no solution), and slide b₃ to watch rank([A|b]) jump.',
        estMinutes: 3,
      },
      {
        label: 'Verify rank-nullity geometry',
        mode: 'split',
        chapterId: 'parallel-inconsistent',
        instruction: 'Explain what solution shape rank(A) = rank([A|b]) = 2 produces in ℝ³.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: '5eza0-lec-2',
    courseCode: '5EZA0',
    lectureLabel: 'Before Lecture 2',
    title: 'Matrices as Space Warps & det(A) = Area',
    estTotalMinutes: 5,
    assetId: 'linalg-matrix-transform',
    steps: [
      {
        label: 'Watch basis landing spots & area scaling',
        mode: 'video',
        chapterId: 'basis-vectors',
        instruction: 'Read columns of A as where teal î and coral ĵ land.',
        estMinutes: 1,
      },
      {
        label: 'Squash 2D space with Singular (det=0)',
        mode: 'interactive',
        chapterId: 'singular-collapse',
        instruction: 'Click Singular (det=0) and scrub morph t from 0% → 100%, then try Reflect (det=-1).',
        estMinutes: 3,
      },
      {
        label: 'Lock in geometric invertibility',
        mode: 'video',
        chapterId: 'singular-collapse',
        instruction: 'Re-watch the singular collapse and pass the non-invertibility check.',
        estMinutes: 1,
      },
    ],
  },
  {
    id: '5eza0-lec-5',
    courseCode: '5EZA0',
    lectureLabel: 'Before Lecture 5',
    title: 'Eigenvectors & Orthogonal Projection',
    estTotalMinutes: 6,
    assetId: 'linalg-eigen-and-projection',
    steps: [
      {
        label: 'Watch invariant eigen-spans',
        mode: 'video',
        chapterId: 'non-eigenvectors',
        instruction: 'Contrast a rotated vector against eigenvectors that stay on their dashed span lines.',
        estMinutes: 1,
      },
      {
        label: 'Sweep θ to find eigenvectors (and Rotation)',
        mode: 'interactive',
        chapterId: 'eigenvector-spans',
        instruction: 'Sweep θ to light up 45° and 135°, then try Rotation 60° to see why no real angle aligns.',
        estMinutes: 3,
      },
      {
        label: 'Verify e ⊥ u in Orthogonal Projection',
        mode: 'split',
        chapterId: 'orthogonal-projection',
        instruction: 'Switch the lab to Orthogonal Projection, drag v, and confirm e·û = 0 minimizes ‖e‖.',
        estMinutes: 2,
      },
    ],
  },
]

export const MISCONCEPTION_PRESCRIPTIONS: MisconceptionPrescription[] = [
  {
    id: 'function-input-output-mixup',
    symptomLabel: 'How do I read (x, f(x)) and slope on a graph?',
    keywords: ['function', 'input', 'output', 'graph', 'vertical line', 'rising', 'falling', 'flat', 'machine', 'domain'],
    assetId: 'precalc-functions-and-graphs',
    chapterId: 'reading-the-graph',
    mode: 'interactive',
    labTask: 'Slide x across the cubic preset with Slope regime on, reading (x, f(x)) and spotting where slope flips from positive through zero to negative.',
    reason: 'Separates horizontal input x from vertical output f(x) and links curve shape directly to slope sign.',
  },
  {
    id: 'avg-rate-swap-or-zero',
    symptomLabel: 'How does average rate of change work on [a, b]?',
    keywords: ['average rate', 'rise over run', 'difference quotient', 'two points', 'interval', 'secant slope', 'swap'],
    assetId: 'precalc-average-rate-of-change',
    chapterId: 'secant-line-slope',
    mode: 'interactive',
    labTask: 'Test Exam Q1 [1, 3] on x², click Swap a ↔ b to verify consistent subtraction order, and test [−2, 2] to see why zero average rate can hide motion.',
    reason: 'Connects (f(b) − f(a))/(b − a) directly to the geometric chord connecting two points on the graph.',
  },
  {
    id: 'limit-plug-in-hole',
    symptomLabel: 'Why can a limit exist when plugging in gives 0/0?',
    keywords: ['hole', 'removable', 'undefined', 'plug in', 'two-sided', 'left limit', 'right limit', 'jump', 'discontinuity', 'does not exist'],
    assetId: 'precalc-limits-intuition',
    chapterId: 'two-sided-approach',
    mode: 'interactive',
    labTask: 'Shrink δ down to 0.001 on (x² − 1)/(x − 1), toggle Redefine g(1) to prove g(1) never affects the limit, then compare with the Jump preset.',
    reason: 'Separates approaching c from evaluating at c and contrasts removable holes with jump discontinuities.',
  },
  {
    id: 'complex-exp-mystery',
    symptomLabel: "Why is e^{iθ} a rotation?",
    keywords: ['euler', 'complex', 'imaginary', 'polar', 'phasor', 'sin', 'cos', 'unit circle', 'rotation', 'radian'],
    assetId: 'precalc-unit-circle-euler',
    chapterId: 'euler-rotation',
    mode: 'split',
    labTask: 'Click presets π/2 (×i) and π (e^{iπ}=-1), then adjust r to see angle vs magnitude separate cleanly.',
    reason: 'Connects cos(θ) and sin(θ) on the unit circle directly to complex exponential rotation.',
  },
  {
    id: 'derivative-just-rules',
    symptomLabel: 'Why do derivatives need limits (h → 0)?',
    keywords: ['limit', 'secant', 'tangent', 'derivative', 'slope', '0/0', 'h to 0', 'differentiable', 'rate of change'],
    assetId: 'calc-derivative-tangent',
    chapterId: 'limit-to-tangent',
    mode: 'interactive',
    labTask: 'Drag step size h from 1.2 down to 0.002 and watch the secant slope converge onto f′(x₀).',
    reason: 'Shows visually why finite secants approach a unique local linear approximation as h → 0.',
  },
  {
    id: 'derivative-at-extrema',
    symptomLabel: 'Where is f′(x) zero vs positive?',
    keywords: ['maximum', 'minimum', 'extrema', 'peak', 'flat', 'horizontal', 'critical point', 'derivative graph'],
    assetId: 'calc-derivative-tangent',
    chapterId: 'sweep-derivative',
    mode: 'interactive',
    labTask: 'Enable Show f′(x) and slide x₀ onto a local peak or valley so the gold tangent line flattens out.',
    reason: 'Pairs the tilting tangent line directly with the sign and zero-crossings of f′(x).',
  },
  {
    id: 'integral-vs-derivative',
    symptomLabel: 'Why does d/dx undo an integral (FTC)?',
    keywords: ['integral', 'riemann', 'area', 'ftc', 'fundamental theorem', 'antiderivative', 'accumulation', 'rectangles'],
    assetId: 'calc-riemann-ftc',
    chapterId: 'ftc-accumulation',
    mode: 'split',
    labTask: 'Drag upper bound b slowly and watch the violet area curve F(x) climb fastest where f(t) is tallest.',
    reason: 'Highlights the added strip dA ≈ f(x)·dx so F′(x) = f(x) becomes geometrically obvious.',
  },
  {
    id: 'gradient-direction-3d',
    symptomLabel: 'Where does the gradient ∇f point in 3D?',
    keywords: ['3d', 'surface', 'partial', 'gradient', 'tangent plane', 'saddle', 'multivariable', 'steepest'],
    assetId: 'calc-3d-gradient-surface',
    chapterId: 'tangent-plane-gradient',
    mode: 'interactive',
    labTask: 'Drag the 3D surface to view from above, switch to Hyperbolic saddle, and watch ∇f stay on the 2D floor pointing uphill.',
    reason: 'Clarifies that partial slices span the 3D tangent plane while ∇f lives in the 2D domain.',
  },
  {
    id: 'planes-3d-rank-inconsistent',
    symptomLabel: 'What does a 3×3 linear system look like in 3D?',
    keywords: ['3x3', 'planes', 'intersecting planes', 'rref', 'gaussian elimination', 'inconsistent', 'free variable', 'rank([a|b])', '3d system'],
    assetId: 'linalg-3d-planes',
    chapterId: 'parallel-inconsistent',
    mode: 'interactive',
    labTask: 'Orbit the 3D planes, switch between Unique point, Line (∞ solutions), and Parallel (no solution), and slide b₃ to connect RREF rank to 3D geometry.',
    reason: 'Turns Gaussian elimination rows like [0 0 0 | c] into an immediate 3D visual of parallel or prism planes with no shared intersection.',
  },
  {
    id: 'det-zero-no-inverse',
    symptomLabel: 'Why does det(A) = 0 mean no inverse?',
    keywords: ['determinant', 'det', 'singular', 'inverse', 'invertible', 'rank', 'matrix', 'basis', 'area', 'linear transformation'],
    assetId: 'linalg-matrix-transform',
    chapterId: 'singular-collapse',
    mode: 'split',
    labTask: 'Click Singular (det=0) and drag morph t from 0% to 100% to watch 2D space squash onto a 1D line.',
    reason: 'Zero area scaling means distinct inputs collide on the same output line, so no inverse can unpack them.',
  },
  {
    id: 'eigen-intuition',
    symptomLabel: 'What are eigenvectors geometrically?',
    keywords: ['eigen', 'eigenvector', 'eigenvalue', 'diagonal', 'span', 'lambda', 'characteristic', 'invariant'],
    assetId: 'linalg-eigen-and-projection',
    chapterId: 'eigenvector-spans',
    mode: 'interactive',
    labTask: 'Sweep θ until Av aligns with v (45° and 135° on Symmetric), then switch to Rotation 60° to see why no real direction survives.',
    reason: 'Turns Av = λv from an algebra chore into spotting directions that never leave their own span.',
  },
  {
    id: 'projection-orthogonality',
    symptomLabel: 'Why must projection error be ⊥ (90°)?',
    keywords: ['projection', 'orthogonal', 'perpendicular', 'least squares', 'gram-schmidt', 'dot product', 'inner product', 'residual'],
    assetId: 'linalg-eigen-and-projection',
    chapterId: 'orthogonal-projection',
    mode: 'interactive',
    labTask: 'Open Orthogonal Projection mode, adjust v and subspace angle u, and verify e·û = 0.0000 minimizes ‖e‖.',
    reason: 'Shows the right-angle residual visually so least-squares minimization follows from Pythagoras.',
  },
]

export interface CompoundVisualStep {
  kind: 'prerendered' | 'template'
  /** For 'prerendered': assetId in manifest.json. For 'template': example id in AGENT_EXAMPLES. */
  refId: string
  chapterId?: string
  goal: string
}

export interface CompoundRecipe {
  id: string
  title: string
  courses: string
  whenToUse: string
  steps: CompoundVisualStep[]
}

export const COMPOUND_RECIPES: CompoundRecipe[] = [
  {
    id: 'coupled-odes-via-eigen',
    title: 'Coupled Linear ODEs & Eigenmode Decoupling',
    courses: '2WBB0 (C6a) + 5EZA0 (Eigenvalues)',
    whenToUse: 'Student asks why diagonalization simplifies coupled differential equations x′ = Ax in EE circuits/systems.',
    steps: [
      { kind: 'template', refId: '5eza0_symmetric_eigen', goal: 'Show the two invariant axes where A acts purely as scaling by λ₁, λ₂.' },
      { kind: 'template', refId: '2wbb0_c6a_rc_circuit_ode', goal: 'Show 1D exponential/equilibrium decay along a single decoupled eigenmode.' },
    ],
  },
  {
    id: 'linearization-1d-to-3d',
    title: 'From 1D Taylor Linearization to 3D Tangent Planes & Gradient',
    courses: '2WBB0 (C3) → 5EZA0 / Multivariable',
    whenToUse: 'Student wants to see how tangent lines, Taylor series, and 3D tangent planes are all the same local-approximation idea.',
    steps: [
      { kind: 'prerendered', refId: 'calc-derivative-tangent', chapterId: 'limit-to-tangent', goal: 'Lock in f(x) ≈ f(x₀) + f′(x₀)(x - x₀).' },
      { kind: 'template', refId: '2wbb0_c3_taylor_sin', goal: 'Watch T₁ → T₃ → T₅ → T₇ extend the region of accuracy.' },
      { kind: 'template', refId: '2wbb0_3d_saddle_gradient', goal: 'Lift linear approximation into a 3D tangent plane and floor gradient ∇f.' },
    ],
  },
  {
    id: 'least-squares-geometry',
    title: 'Why Inconsistent Systems Lead to Orthogonal Projection (Least Squares)',
    courses: '5EZA0 (Systems + Orthogonality)',
    whenToUse: 'Student sees an overdetermined/inconsistent system Ax = b and asks why AᵀAx̂ = Aᵀb gives the best approximation.',
    steps: [
      { kind: 'template', refId: '5eza0_linear_system_parallel', goal: 'See geometrically why an inconsistent system has no exact intersection.' },
      { kind: 'template', refId: '5eza0_least_squares_projection', goal: 'Drop the 90° orthogonal projection onto the column subspace to minimize ‖e‖.' },
    ],
  },
  {
    id: 'complex-phasors-to-fourier',
    title: 'Complex Exponentials, No Real Eigenvalues & Fourier Harmonics',
    courses: '2WBB0 (C14) + 5EZA0 (Eigen) → 5ESF0 (Signals)',
    whenToUse: 'Student wants to connect Euler’s formula e^{iθ} to rotation matrices and building waveforms from harmonics.',
    steps: [
      { kind: 'template', refId: '2wbb0_c1_phasor_90deg', goal: 'Interpret e^{iθ} as pure rotation on the complex plane.' },
      { kind: 'template', refId: '5eza0_rotation_no_real_eigen', goal: 'Verify why a 2D rotation matrix has complex eigenvalues and no real invariant line.' },
      { kind: 'template', refId: 'ee_fourier_square_wave', goal: 'Sum rotating complex harmonics to synthesize a square wave.' },
    ],
  },
]

function resolveChapter(asset: VisualAsset, chapterId?: string): VisualChapter {
  return asset.chapters.find((c) => c.id === chapterId) ?? asset.chapters[0]
}

function findMissingPrereqs(asset: VisualAsset, allAssets: VisualAsset[], completedIds: Set<string>): VisualAsset[] {
  return asset.prerequisites
    .filter((id) => !completedIds.has(id))
    .map((id) => allAssets.find((a) => a.id === id))
    .filter((a): a is VisualAsset => a !== undefined)
}

/**
 * Deterministic visual recommender for student sessions & agent tool calls.
 * Always resolves strictly against the loaded manifest assets.
 */
export function recommendForSession(query: SessionQuery, assets: VisualAsset[]): VisualRecommendation[] {
  if (assets.length === 0) return []
  const byId = new Map(assets.map((a) => [a.id, a]))
  const completed = new Set(query.completedIds ?? [])

  // 1. Direct upcoming-lecture recipe match
  if (query.lectureId) {
    const recipe = LECTURE_RECIPES.find((r) => r.id === query.lectureId)
    const asset = recipe ? byId.get(recipe.assetId) : undefined
    if (recipe && asset) {
      const firstStep = recipe.steps[0]
      const chapter = resolveChapter(asset, firstStep?.chapterId)
      return [
        {
          asset,
          chapter,
          startSec: chapter.startSec,
          mode: firstStep?.mode ?? 'video',
          labTask: recipe.steps.find((s) => s.mode !== 'video')?.instruction ?? asset.professorGoal,
          reason: `${recipe.courseCode} ${recipe.lectureLabel}: ${recipe.title}`,
          missingPrereqs: findMissingPrereqs(asset, assets, completed),
          recipe,
        },
      ]
    }
  }

  // 2. Direct misconception / symptom trigger match
  if (query.symptomId) {
    const rx = MISCONCEPTION_PRESCRIPTIONS.find((p) => p.id === query.symptomId)
    const asset = rx ? byId.get(rx.assetId) : undefined
    if (rx && asset) {
      const chapter = resolveChapter(asset, rx.chapterId)
      return [
        {
          asset,
          chapter,
          startSec: chapter.startSec,
          mode: rx.mode,
          labTask: rx.labTask,
          reason: rx.reason,
          missingPrereqs: findMissingPrereqs(asset, assets, completed),
          prescription: rx,
        },
      ]
    }
  }

  // 3. Free-text keyword scoring across prescriptions and manifest text
  const text = (query.query ?? '').trim().toLowerCase()
  if (text.length > 0) {
    const scored: { score: number; rec: VisualRecommendation }[] = []
    for (const rx of MISCONCEPTION_PRESCRIPTIONS) {
      const asset = byId.get(rx.assetId)
      if (!asset) continue
      let score = 0
      for (const kw of rx.keywords) {
        if (text.includes(kw)) score += kw.includes(' ') ? 3 : 2
      }
      if (text.includes(asset.courseCode.toLowerCase())) score += 1
      if (score > 0) {
        const chapter = resolveChapter(asset, rx.chapterId)
        scored.push({
          score,
          rec: {
            asset,
            chapter,
            startSec: chapter.startSec,
            mode: rx.mode,
            labTask: rx.labTask,
            reason: rx.reason,
            missingPrereqs: findMissingPrereqs(asset, assets, completed),
            prescription: rx,
          },
        })
      }
    }
    if (scored.length > 0) {
      scored.sort((a, b) => b.score - a.score)
      return scored.map((s) => s.rec)
    }
  }

  // 4. Default next-up recommendation: first incomplete module whose prerequisites are ready
  const nextAsset =
    assets.find((a) => !completed.has(a.id) && a.prerequisites.every((p) => completed.has(p))) ??
    assets.find((a) => !completed.has(a.id)) ??
    assets[0]
  const recipe = LECTURE_RECIPES.find((r) => r.assetId === nextAsset.id)
  const chapter = nextAsset.chapters[0]
  return [
    {
      asset: nextAsset,
      chapter,
      startSec: chapter.startSec,
      mode: 'video',
      labTask: recipe?.steps[1]?.instruction ?? nextAsset.professorGoal,
      reason: `Next uncompleted prerequisite in your ${nextAsset.courseCode} skeleton.`,
      missingPrereqs: findMissingPrereqs(nextAsset, assets, completed),
      recipe,
    },
  ]
}
