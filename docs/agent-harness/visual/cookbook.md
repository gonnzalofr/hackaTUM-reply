# Vitruvian Visual Cookbook — What & When to Use in a Student Session

This cookbook defines **when**, **how**, and **in what order** a student (or the Vitruvian Agent Harness) should use the pre-rendered animations (made with Manim Community, in a 3Blue1Brown-inspired style) and interactive browser labs across TU/e Year 1 Q1 (**`2WBB0` Calculus Variant 2**) and Year 1 Q2 (**`5EZA0` Math 1 · Linear Algebra**).

All IDs, chapter timestamps, and interactive lab keys below match [`public/visuals/manifest.json`](../../../public/visuals/manifest.json) and are mirrored programmatically in [`src/visuals/cookbook.ts`](../../../src/visuals/cookbook.ts) (verified by `tests/visuals.test.ts`).

---

## 1. The Golden Rule: Interactive-First Visuals (Design Decision §E)

> **Active App Rule (settled 2026-11-28, `docs/discuss/2026-11-28-design.md` §E + Claude Council review):** Inside live tutor sessions (`VisualCard`), Vitruvian **always renders the interactive lab** (no `<video>` player in chat, enforced by CI). This guarantees that whenever the tutor coaches *"drag $h$ toward $0$"* or *"press Animate"*, the exact control is on screen immediately. All 10 pre-rendered Manim Community `.mp4` animations remain intact in `public/visuals/clips/` for the **pitch deck**, **demo video**, and a **future v2** explicit `presentation: 'lab' | 'animation'` option.

Every concept pairs a **0 ms interactive lab** (with built-in `▶ Animate` sweep on the 4 Pre-Calculus demo labs) with a **pre-rendered Manim pitch clip** and a **3-step focus arc** (`focusStep`):

| Instrument | Where it is used | Purpose | Typical duration |
|---|---|---|---|
| **Interactive Lab + `▶ Animate`** (`interactive`) | **Tutor chat (`VisualCard`) & `/visuals` hub (default)** | Student manipulates sliders, runs the 60 fps `▶ Animate` sweep, tests lecture/exam presets, and predicts edge cases ("What happens as $h \to 0$?", "What if we redefine $g(1)$?"). | 1–2 min guided experiment |
| **Focus Step Banner** (`focusStep`) | **Tutor chat (`VisualCard` header)** | Displays the cued step's title, key formula, and `"Look for:"` insight above the interactive lab so tutor references land immediately. | Instant cue |
| **Pre-rendered Manim Clip** (`public/visuals/clips/*.mp4`) | **Pitch deck, demo video, offline asset bank** | Crisp 15–19 s 3Blue1Brown-style narrative reveal for non-interactive presentations and future v2 video-mode support. | 15–19 s |
| **Check → Socratic Mode** (`ask_check` → `socratic`) | **Immediately after the visual step** | Confirms understanding with one applied check, then invites the student to consolidate in Socratic mode. | 1–3 min |

---

## 2. Standard Pre-Lecture Visual Tutor Loop

Orchestrated by the **Agent Harness** (`visual` mode → `socratic` mode):

1. **Introduce the motivating question:** Frame *why* the concept matters for the upcoming lecture (`asset.lectureTarget` + `asset.professorGoal`). Optionally ask a `predict` check before showing the lab.
2. **Open the Interactive Lab at an instructive extreme (`show_visual`):** Seed `params` (e.g., `h: 1.5` or `delta: 0.6`) and set `focusStep` so the `"Look for:"` banner highlights the target idea.
3. **Point & Animate / Drag:** Tell the student which exact slider, preset, or `▶ Animate` button to use and what to watch in the live HUD readout.
4. **Verify & Hand Off (`ask_check` → Socratic):** Ask one applied `ask_check` targeting a real misconception. Once it lands with real confidence, offer Socratic mode as the natural next step.

---

## 3. Pre-Lecture Recipes (By Upcoming Lecture)

### Demo Lecture 1 — Pre-Calculus: Preparing for Calculus (*Limits & Derivatives Intuition*)

These 4 recipes align 1:1 with the 4 seeded demo roadmap nodes (`functions-and-graphs` → `average-rate-of-change` → `limits-intuition` → `secant-to-tangent`) and the identity/SOP in [`README.md`](README.md):

#### Demo Recipe 1 — Node `functions-and-graphs`
- **Prerequisite chain:** None (entry point).
- **Resource:** `precalc-functions-and-graphs` ([Manim clip](../../../public/visuals/clips/precalc-functions-and-graphs.mp4) · `function-machine` lab)
- **Session flow (~4 min):**
  1. **Watch (`input-output-machine` → `reading-the-graph`):** Concrete inputs $x$ pass through $f(x) = \frac{1}{2}x^2 - 1$ onto points $(x, f(x))$ with vertical-line sweep.
  2. **Experiment (`interactive`):** Switch to the cubic preset (`¼x³ − 0.9x + 0.8`), enable **Slope regime**, and slide $x$ onto a peak/valley where slope turns flat (`≈ 0`).
  3. **Verify (`ask_check`):** Explain why two stacked points at the same $x$ cannot belong to a function graph.

#### Demo Recipe 2 — Node `average-rate-of-change`
- **Prerequisite chain:** `precalc-functions-and-graphs` → `precalc-average-rate-of-change`.
- **Resource:** `precalc-average-rate-of-change` ([Manim clip](../../../public/visuals/clips/precalc-average-rate-of-change.mp4) · `secant-interval` lab)
- **Session flow (~4 min):**
  1. **Watch (`two-points-rise-run` → `secant-line-slope`):** Exact Lecture 1 Slide 3 & Exam Q1 example: $f(x) = x^2$ on $[1, 3]$ gives $\Delta y / \Delta x = (9-1)/(3-1) = 4$.
  2. **Experiment (`interactive`):** Click **Zero avg: `[−2, 2]`** to see horizontal secant slope `0` despite the curve dipping to $0$, then click **Swap $a \leftrightarrow b$** to verify consistent subtraction order keeps the sign identical.
  3. **Verify (`ask_check`):** Explain geometrically what the number $4$ means on the graph of $x^2$ between $x=1$ and $x=3$.

#### Demo Recipe 3 — Node `limits-intuition`
- **Prerequisite chain:** `precalc-functions-and-graphs` → `precalc-limits-intuition`.
- **Resource:** `precalc-limits-intuition` ([Manim clip](../../../public/visuals/clips/precalc-limits-intuition.mp4) · `limits-approach` lab)
- **Session flow (~5 min):**
  1. **Watch (`hole-at-c` → `two-sided-approach`):** Exact Lecture 1 Slide 4: $g(x) = (x^2 - 1)/(x - 1)$ has a $0/0$ hole at $(1, 2)$, yet $x \to 1^-$ and $x \to 1^+$ both squeeze to $L = 2$.
  2. **Experiment (`interactive`):** Step $\delta$ from `0.6` down to `0.001`, toggle **Redefine $g(1)$** to prove the isolated dot never changes the limit, then switch to **Jump step** (`jump-discontinuity`) where left $\neq$ right (DNE) and **Exam Q2 `[(2+h)² − 4]/h`**.
  3. **Verify (`ask_check`):** Predict what happens to $\lim_{x\to 1} g(x)$ if we redefine $g(1) = 99$.

#### Demo Recipe 4 — Node `secant-to-tangent`
- **Prerequisite chain:** `precalc-average-rate-of-change` + `precalc-limits-intuition` → `calc-derivative-tangent`.
- **Resource:** `calc-derivative-tangent` ([Manim clip](../../../public/visuals/clips/calc-derivative-tangent.mp4) · `derivative` lab)
- **Session flow (~5 min):** Use **Recipe B** below (and switch the `derivative` lab to preset **`x²`** at $x_0 = 2$ to match Exam Q2: secant slope $4 + h \to 4$).

---

### Recipe A — Before `2WBB0` Lecture 1: Functions, Trig & Complex Numbers (C1 / C14)
- **Prerequisite chain:** None (entry point).
- **Resource:** `precalc-unit-circle-euler` ([Manim clip](../../../public/visuals/clips/precalc-unit-circle-euler.mp4) · `unit-circle` lab)
- **Session flow (~4 min):**
  1. **Watch (`0:00` → `0:18`):** Full clip from circular projections to Euler's rotation.
  2. **Experiment (`interactive`):** Click preset **`π/2 (×i)`**, then **`π (e^{iπ}=-1)`**, then sweep modulus $r$. Verify that changing $\theta$ rotates while changing $r$ only scales.
  3. **Verify:** Answer why multiplying $z$ by $e^{i\pi/2}$ rotates $90^\circ$ without stretching.

### Recipe B — Before `2WBB0` Lecture 3: Limits & Differentiation (C2 / C3)
- **Prerequisite chain:** `precalc-unit-circle-euler` → `calc-derivative-tangent`.
- **Resource:** `calc-derivative-tangent` ([Manim clip](../../../public/visuals/clips/calc-derivative-tangent.mp4) · `derivative` lab)
- **Session flow (~5 min):**
  1. **Watch (`0:00` → `0:10`):** Secant slope collapsing into tangent as $h \to 0$.
  2. **Experiment (`interactive`):** Keep $x_0 = 0.75$ and drag $h$ from `1.2` down to `0.002` watching `|error|` vanish. Then enable **Show $f'(x)$** and slide $x_0$ to a peak/valley where the tangent goes flat ($f'(x_0) = 0$).
  3. **Watch (`0:10` → `0:18`):** Confirm how sweeping the tangent traces the full derivative curve.
  4. **Verify:** Explain why $h = 0$ directly gives $0/0$ even though the limit is finite.

### Recipe C — Before `2WBB0` Lecture 6: Integration & Fundamental Theorem (C5)
- **Prerequisite chain:** `calc-derivative-tangent` → `calc-riemann-ftc`.
- **Resource:** `calc-riemann-ftc` ([Manim clip](../../../public/visuals/clips/calc-riemann-ftc.mp4) · `riemann` lab)
- **Session flow (~5 min):**
  1. **Watch (`0:00` → `0:09`):** Midpoint rectangles refining $n = 4 \to 8 \to 16 \to 40 \to \int_a^b f(t)\,dt$.
  2. **Experiment (`interactive`):** Compare **Left**, **Mid**, and **Right** rules at $n = 6$, then drag $n \to 60$. Next, slowly drag the upper bound **$b$** while watching the bottom violet curve $F(x)$ climb steepest where $f(t)$ is tallest.
  3. **Watch (`0:09` → `0:17`):** Lock in the gold strip $dA \approx f(x)\,dx \implies F'(x) = f(x)$.
  4. **Verify:** Predict whether $F(x)$ increases or decreases when $f(x) > 0$ is falling.

### Recipe D — Multivariable & Vector Geometry Bridge (`2WBB0 → 5EZA0 / 5EZB0`)
- **Prerequisite chain:** `calc-derivative-tangent` → `calc-3d-gradient-surface`.
- **Resource:** `calc-3d-gradient-surface` ([3D Manim clip](../../../public/visuals/clips/calc-3d-gradient-surface.mp4) · `surface-3d` lab)
- **Session flow (~5 min):**
  1. **Watch (`0:00` → `0:16`):** Full 3D orbit showing slice curves, tangent plane, and floor gradient $\nabla f$.
  2. **Experiment (`interactive`):** Drag to orbit and scroll to zoom the 3D surface (or toggle **Auto-orbit**). Switch to **Hyperbolic saddle** or **Custom $f(x, y)$** to enter any safe 2-variable expression, move $(x_0, y_0)$ near $(0, 0)$, and watch $\partial f/\partial x$ and $\partial f/\partial y$ change while $\nabla f$ flips direction.
  3. **Verify:** Explain why $\nabla f$ lives in the 2D input plane rather than 3D space.

### Recipe E0 — Before `5EZA0` Lecture 1: 3D Linear Systems & Intersecting Planes (Math 1)
- **Prerequisite chain:** `linalg-matrix-transform` → `linalg-3d-planes`.
- **Resource:** `linalg-3d-planes` ([3D Manim clip](../../../public/visuals/clips/linalg-3d-planes.mp4) · `planes-3d` lab)
- **Session flow (~5 min):**
  1. **Watch (`0:00` → `0:13`):** Two planes intersect in a 1D line, a third independent plane locks down unique $\mathbf{x}^*$, then a parallel plane destroys the intersection.
  2. **Experiment (`interactive`):** Drag to orbit and scroll to zoom the 3 translucent planes. Toggle **Unique point**, **Line ($\infty$ solutions)**, **Parallel (no solution)**, and **Triangular prism**, and slide $b_1, b_2, b_3$ while watching $\det(A)$, $\operatorname{rank}(A)$, and $\operatorname{rank}([A\mid b])$ update live.
  3. **Verify:** Predict the geometric solution set when $\operatorname{rank}(A) = \operatorname{rank}([A\mid b]) = 2$.

### Recipe E — Before `5EZA0` Lecture 2: Matrix Algebra & Determinants (Math 1)
- **Prerequisite chain:** `precalc-unit-circle-euler` → `linalg-matrix-transform`.
- **Resource:** `linalg-matrix-transform` ([Manim clip](../../../public/visuals/clips/linalg-matrix-transform.mp4) · `matrix-2d` lab)
- **Session flow (~5 min):**
  1. **Watch (`0:00` → `0:08`):** See columns of $A$ as landing spots of $\hat{\imath}, \hat{\jmath}$ and area scaling by $|\det(A)|$.
  2. **Experiment (`interactive`):** Click **Reflect (`det=-1`)** to see orientation flip, then **Singular (`det=0`)**, and scrub the morph slider $t$ from `0% → 100%` to watch 2D space crush into a 1D line.
  3. **Watch (`0:08` → `0:15`):** Reinforce rank collapse and why $B^{-1}$ cannot exist.
  4. **Verify:** Give a geometric proof (no formulas) for why $\det(A)=0 \implies$ non-invertible.

### Recipe F — Before `5EZA0` Lecture 5: Eigenvalues & Orthogonality (Math 1)
- **Prerequisite chain:** `linalg-matrix-transform` → `linalg-eigen-and-projection`.
- **Resource:** `linalg-eigen-and-projection` ([Manim clip](../../../public/visuals/clips/linalg-eigen-and-projection.mp4) · `eigen-proj` lab)
- **Session flow (~6 min):**
  1. **Watch (`0:00` → `0:11`):** Contrast an off-axis vector with the two invariant eigenvector spans.
  2. **Experiment — Part 1 (`interactive`, Eigenvector Sweep):** Sweep $\theta$ until $\angle(\mathbf{v}, A\mathbf{v}) = 0^\circ$ lights up emerald at $45^\circ$ ($\lambda = 2.5$) and $135^\circ$ ($\lambda = 1.0$). Then switch to **Rotation $60^\circ$** and discover why no real angle ever aligns!
  3. **Watch (`0:11` → `0:18`) + Experiment — Part 2 (Orthogonal Projection):** Drag $\mathbf{v}$ and subspace angle $u$; verify $\mathbf{e}\cdot\hat{\mathbf{u}} = 0.0000$ holds for every choice.
  4. **Verify:** Explain via Pythagoras why $\mathbf{e} \perp \mathbf{u}$ guarantees shortest distance.

---

## 4. Misconception → Visual Prescription Cheat Sheet (For Socratic / Agent Triggers)

Use this table whenever a student gets stuck mid-session or reveals a misconception during a Socratic check:

| Student symptom / misconception | Prescribe Asset | Cue Chapter | Mode | Guided Lab Task |
|---|---|---|---|---|
| "I mix up $x$, $f(x)$, and the graph itself, or can't read slope sign." | `precalc-functions-and-graphs` | `reading-the-graph` | `interactive` | Slide $x$ across the cubic preset with **Slope regime** enabled and spot where slope changes from $>0$ through $0$ to $<0$. |
| "I swapped $f(a)-f(b)$ and $b-a$, or think average rate $= 0$ means constant." | `precalc-average-rate-of-change` | `changing-interval` | `interactive` | Test **Exam Q1: `[1, 3]`**, click **Swap $a \leftrightarrow b$**, then test **Zero avg: `[−2, 2]`**. |
| "A limit just means plugging in $x=c$, so $0/0$ means no limit." | `precalc-limits-intuition` | `two-sided-approach` | `interactive` | Shrink $\delta \to 0.001$ on $(x^2-1)/(x-1)$, toggle **Redefine $g(1)$**, then compare with **Jump step**. |
| "Trig is only about triangles; I don't get $e^{i\theta}$." | `precalc-unit-circle-euler` | `euler-rotation` | `split` | Click `π/2 (×i)` and `π` presets and compare Cartesian vs Polar readouts. |
| "Derivative is just applying $nx^{n-1}$; why do we need limits?" | `calc-derivative-tangent` | `limit-to-tangent` | `interactive` | Shrink $h$ from `1.2` to `0.002` and watch secant error collapse toward $0$. |
| "At a maximum, $f'(x)$ must be huge." | `calc-derivative-tangent` | `sweep-derivative` | `interactive` | Enable `Show f'(x)` and move $x_0$ to the local peak until tangent turns horizontal ($f'=0$). |
| "Integrals and derivatives are unrelated formulas." | `calc-riemann-ftc` | `ftc-accumulation` | `split` | Drag upper limit $b$ while comparing height of $f(b)$ to slope of $F(b)$. |
| "Riemann sums only work with tiny $n$; left/mid/right don't differ." | `calc-riemann-ftc` | `riemann-rectangles` | `interactive` | At $n = 6$, toggle Left / Mid / Right and compare `|error|` against exact $\int$. |
| "Gradient $\nabla f$ points straight up in 3D." | `calc-3d-gradient-surface` | `tangent-plane-gradient` | `interactive` | Orbit/zoom the 3D surface from above (or enter a custom `f(x, y)`) and observe $\nabla f$ lying flat on the $(x, y)$ floor pointing toward the peak. |
| "I can't picture what a $3\times 3$ system or RREF row `[0 0 0 | c]` means in 3D." | `linalg-3d-planes` | `parallel-inconsistent` | `interactive` | Orbit the 3 planes, compare **Line** vs **Parallel** vs **Triangular prism**, and slide $b_3$ while watching $\operatorname{rank}(A)$ vs $\operatorname{rank}([A\mid b])$. |
| "A matrix is just a table of numbers to multiply row-by-column." | `linalg-matrix-transform` | `basis-vectors` | `interactive` | Adjust $a, c$ (first column) and watch only teal $\hat{\imath}$ move; adjust $b, d$ and watch only coral $\hat{\jmath}$ move. |
| "$\det(A) = 0$ is just a weird algebraic rule for no inverse." | `linalg-matrix-transform` | `singular-collapse` | `split` | Select **Singular (`det=0`)** and drag morph $t$ from `0% → 100%` to see area flatten to zero. |
| "Eigenvectors are just roots of $\det(A-\lambda I)=0$ with no meaning." | `linalg-eigen-and-projection` | `eigenvector-spans` | `interactive` | Sweep $\theta$ on the Symmetric preset until `Av` snaps onto the dashed span line at $45^\circ$ and $135^\circ$. |
| "Every $2\times 2$ matrix has real eigenvectors." | `linalg-eigen-and-projection` | `non-eigenvectors` | `interactive` | Pick **Rotation $60^\circ$** and sweep $\theta$ full $0^\circ \to 360^\circ$—notice `Av` always stays $60^\circ$ ahead. |
| "Why must the least-squares error be orthogonal to the subspace?" | `linalg-eigen-and-projection` | `orthogonal-projection` | `interactive` | Switch to **Orthogonal Projection**, move $v_x, v_y$, and confirm $\mathbf{e}\cdot\hat{\mathbf{u}} = 0$ always minimizes $\|\mathbf{e}\|$. |

---

## 5. Parameterized "Fill-in-the-Blank" Templates (Swap Values Only — Zero Code Gen)

Instead of asking the LLM to write raw Manim Python (slow, fragile LaTeX crashes, security risk), the agent picks **1 of 14 pre-tested parameterized templates** and swaps in only the student's numbers.

- **Prototype Renderer CLI:** [`visuals/render_template.py`](../../../visuals/render_template.py) (standalone prototype CLI — **not yet wired to a `server/` route**; writes SHA-256 cached dev previews to git-ignored `public/visuals/generated/` and prints structured JSON + `computedMath` on stdout. Serving dynamic renders in production requires a follow-up `server/` route or S3 upload.)
- **Strict Zod schemas (Bedrock `zodOutputFormat` ready):** [`src/visuals/templates.ts`](../../../src/visuals/templates.ts) (`VisualTemplateCallSchema`)
- **Ready-to-use JSON examples:** [`visuals/examples/`](../../../visuals/examples/)

### Available Parameterized Templates (14 Templates)

| `templateId` | What the agent swaps | Auto-computed math returned to agent |
|---|---|---|
| `matrix_transform_2d` | `matrix: [[a,b],[c,d]]`, `vector: [vx,vy]` | `imageVector`, `determinant`, `rank`, `invertible` |
| `eigen_2d` | `matrix: [[a,b],[c,d]]`, `testVector` | `hasRealEigenvectors`, `realEigenpairs` (handles complex rotations safely!) |
| `orthogonal_projection_2d` | `u: [ux,uy]`, `v: [vx,vy]` | `scalarFactor`, `projection`, `residual`, `residualNorm`, `dotErrorU` |
| `derivative_tangent` | `fn` (`poly`, `sin`/`cos`/`exp`, or arbitrary `expr`), `x0`, `hStart` | `functionLatex`, `fx0`, `derivativeAtX0`, `initialSecantSlope` |
| `riemann_integral` | `fn` (`poly`, trig/exp, or arbitrary `expr`), `[a, b]`, `rule`, `nSteps` | `exactIntegral`, per-step Riemann sums |
| `unit_circle_phasor` | `thetaDeg`, `radius` | `thetaRad`, `real`, `imag` |
| `ode_slope_field` | `odeKind` (`rc_decay`/`exponential`/`logistic`/`linear`), `k`, `target`, `x0`, `y0` | `odeLatex`, `initialSlope`, RK4 `endPoint` |
| `surface_3d_gradient` | `surface` (`gaussian`/`paraboloid`/`saddle`/`expr`), optional `expr`, `x0`, `y0` | `point` $(x_0, y_0, z_0)$, `gradient`, `gradientNorm` |
| `taylor_approximation` | `targetFn` (`sin`/`cos`/`exp`/`ln1p`), `x0`, `orders` (`[1,3,5,7]`) | per-order approximation error at probe point |
| `linear_system_2d` | `matrix: [[a,b],[c,d]]`, `rhs: [b1,b2]` | `status` (`unique`/`inconsistent`/`infinite`), `solution`, `rankA`, `rankAugmented` |
| `linear_system_3d` | 3×3 `matrix` (3 plane normals), `rhs: [b1,b2,b3]` (`ThreeDScene`) | `status`, 3D `solution`, `determinant`, `rankA`, `rankAugmented` |
| `fourier_synthesis` | `waveform` (`square`/`sawtooth`/`triangle`), `harmonics` (`[1,3,7,15]`) | per-$N$ RMS approximation error |
| `expr_2d_plot` | ANY safe `expr` in $x$, `[xMin, xMax]`, optional `tangentAt`, `shadeRange` | AST-emitted LaTeX, `continuousSegments` (asymptotes split), tangent, integral |
| `bode_pole_zero` | `order` (`1`/`2`), `wn`, damping `zeta`, `gain` | `regime`, `peakMagnitudeDb`, `poles`, `stable` |

### 17 Ready-to-Tweak Examples (`visuals/examples/`)

| File | Scenario | Just swap… |
|---|---|---|
| [`2wbb0_c1_phasor_90deg.json`](../../../visuals/examples/2wbb0_c1_phasor_90deg.json) | Why multiplying by $i$ rotates $90^\circ$ | `thetaDeg`, `radius` |
| [`2wbb0_c3_poly_tangent.json`](../../../visuals/examples/2wbb0_c3_poly_tangent.json) | Tangent to $0.5x^2 - x + 1$ at $x_0 = 2$ | `fn.coeffs` (or `kind:"expr"`), `x0` |
| [`2wbb0_c3_taylor_sin.json`](../../../visuals/examples/2wbb0_c3_taylor_sin.json) | Taylor polynomials $T_1 \to T_7$ of $\sin(x)$ at $x_0=0$ | `targetFn`, `x0`, `orders` |
| [`2wbb0_c5_riemann_parabola.json`](../../../visuals/examples/2wbb0_c5_riemann_parabola.json) | Left Riemann sum of $0.45x^2 + 0.5$ on $[0, 2.4]$ | `rule`, `a`, `b`, `nSteps` |
| [`2wbb0_c6a_rc_circuit_ode.json`](../../../visuals/examples/2wbb0_c6a_rc_circuit_ode.json) | EE RC charging $y' = 0.85(3 - y)$, $y(0) = 0.2$ | `odeKind`, `k`, `target`, `y0` |
| [`2wbb0_expr_rational_asymptote.json`](../../../visuals/examples/2wbb0_expr_rational_asymptote.json) | Arbitrary expr `(x^2 - 1)/(x - 0.5)` with asymptote + tangent + integral | `expr`, `tangentAt`, `shadeRange` |
| [`2wbb0_3d_saddle_gradient.json`](../../../visuals/examples/2wbb0_3d_saddle_gradient.json) | 3D hyperbolic saddle tangent plane & $\nabla f$ | `surface`, `x0`, `y0` |
| [`2wbb0_3d_expr_ripple.json`](../../../visuals/examples/2wbb0_3d_expr_ripple.json) | Arbitrary 3D surface `sin(1.4*x)*cos(1.4*y) + 1.2` | `expr`, `x0`, `y0` |
| [`5eza0_linear_system_parallel.json`](../../../visuals/examples/5eza0_linear_system_parallel.json) | Inconsistent $2\times 2$ system = parallel lines | `matrix`, `rhs` |
| [`5eza0_linear_system_3d_planes.json`](../../../visuals/examples/5eza0_linear_system_3d_planes.json) | 3D intersecting planes in $\mathbb{R}^3$ (`ThreeDScene`) | 3×3 `matrix`, `rhs` |
| [`5eza0_shear_matrix.json`](../../../visuals/examples/5eza0_shear_matrix.json) | Shear $\begin{bmatrix}1&1.5\\0&1\end{bmatrix}$ preserves area ($\det=1$) | `matrix[0][1]` |
| [`5eza0_singular_collapse.json`](../../../visuals/examples/5eza0_singular_collapse.json) | Singular $\begin{bmatrix}2&-1\\-2&1\end{bmatrix}$ collapses to rank 1 | `matrix` |
| [`5eza0_symmetric_eigen.json`](../../../visuals/examples/5eza0_symmetric_eigen.json) | Symmetric $\begin{bmatrix}3&1\\1&3\end{bmatrix}$ ($\lambda = 4, 2$) | `matrix` |
| [`5eza0_rotation_no_real_eigen.json`](../../../visuals/examples/5eza0_rotation_no_real_eigen.json) | $60^\circ$ rotation has no real eigenvectors | `matrix` |
| [`5eza0_least_squares_projection.json`](../../../visuals/examples/5eza0_least_squares_projection.json) | Project $\mathbf{v}=(1,3)$ onto $\mathbf{u}=(2,1)$ | `u`, `v` |
| [`ee_fourier_square_wave.json`](../../../visuals/examples/ee_fourier_square_wave.json) | Building a square wave from $N=1,3,7,15$ harmonics | `waveform`, `harmonics` |
| [`ee_bode_rlc_resonance.json`](../../../visuals/examples/ee_bode_rlc_resonance.json) | 2nd-order RLC Bode magnitude/phase + $s$-plane poles | `order`, `wn`, `zeta`, `gain` |

```bash
# Fast single-frame PNG (~2-3s, great for mid-chat explanations):
python3 visuals/render_template.py visuals/examples/2wbb0_c6a_rc_circuit_ode.json --format png --quality m

# Full animated MP4 + poster (cached by SHA-256 of templateId + params):
python3 visuals/render_template.py visuals/examples/5eza0_symmetric_eigen.json --format mp4 --quality l

# Inline agent JSON (change only the numbers!):
python3 visuals/render_template.py --format png --json '{"templateId":"matrix_transform_2d","params":{"matrix":[[2,1],[1,2]],"vector":[1,-1]}}'
```

---

## 6. Headless Integration for Any Session UI or Agent

### A. Recommend a pre-rendered visual or chapter (TypeScript)

```ts
import { recommendForSession } from '../visuals/cookbook'
import { fetchVisualManifest } from '../visuals/types'

const manifest = await fetchVisualManifest()

// 1. Pre-lecture plan
const preLecture = recommendForSession(
  { lectureId: '5eza0-lec-2', completedIds: ['precalc-unit-circle-euler'] },
  manifest.assets,
)

// 2. Student confusion mid-session
const targeted = recommendForSession(
  { query: 'why does determinant zero mean no inverse?' },
  manifest.assets,
)
// -> { asset, chapter, startSec, mode, labTask, reason, missingPrereqs }
```

### B. Validate, render Manim, AND seed the matching Interactive Lab from ONE JSON call

```ts
import {
  VisualTemplateCallSchema,
  buildTemplateRenderArgs,
  toInteractiveLabConfig,
} from '../visuals/templates'

// 1. Constrain Bedrock structured output with VisualTemplateCallSchema
const call = VisualTemplateCallSchema.parse(modelOutput)

// 2. Render custom Manim MP4/PNG on backend (while streaming the agent's text!)
const args = buildTemplateRenderArgs(call, { format: 'mp4', quality: 'm' })
// spawn('python3', args) -> JSON stdout with { cacheHit, posterUrl, videoUrl, computedMath }

// 3. Seed the browser interactive lab with the EXACT same student values (0 ms!)
const labCfg = toInteractiveLabConfig(call)
// -> <InteractiveLab labId={labCfg.labId} initialParams={labCfg.initialParams} />
```

---

## 7. Handling Complex / Multi-Concept & Out-of-Catalog Requests

Follow this **4-tier escalation ladder** so the agent stays fast and reliable even on complex questions:

1. **Tier 0 — Pre-rendered clip (`0 ms`):** Core intuition already in `public/visuals/manifest.json` → cue straight to `(assetId, chapterId)`.
2. **Tier 1 — Parameterized value-swap (`2–6 s`, cached):** Student brings a specific matrix, polynomial, ODE, Taylor series, linear system, or waveform → call the prototype CLI `visuals/render_template.py` with one of the 14 templates (`--format png` first for speed; `--format mp4` when motion is essential).
3. **Tier 2 — Compound Multi-Visual Chain (`COMPOUND_RECIPES` in `src/visuals/cookbook.ts`):** Cross-topic "how does X connect to Y?" questions combine 2–3 visuals in sequence:
   - **Coupled ODEs via Eigenmodes (`coupled-odes-via-eigen`):** `5eza0_symmetric_eigen` → `2wbb0_c6a_rc_circuit_ode`
   - **1D Linearization → Taylor → 3D Tangent Plane (`linearization-1d-to-3d`):** `calc-derivative-tangent` → `2wbb0_c3_taylor_sin` → `2wbb0_3d_saddle_gradient`
   - **Inconsistent Systems → Least Squares (`least-squares-geometry`):** `5eza0_linear_system_parallel` → `5eza0_least_squares_projection`
   - **Complex Phasors → Rotation Eigenvalues → Fourier (`complex-phasors-to-fourier`):** `2wbb0_c1_phasor_90deg` → `5eza0_rotation_no_real_eigen` → `ee_fourier_square_wave`
4. **Tier 3 — Custom Visual Authoring (when NO template fits):** Choose the right engine first, then follow the anti-pitfall checklist below.

### Choosing the Right Visualization Engine (Beyond Manim)

| Engine | Best for… | Latency | Output |
|---|---|---|---|
| **Manim Community (`Scene` / `ThreeDScene`)** | Geometric intuition, morphing grids, collapsing limits, 3D orbits, animated proofs | 3–18 s | MP4 / PNG |
| **Matplotlib / SciPy (Python)** | Dense numerical plots, phase portraits, Bode/Nyquist plots, heatmaps, spectrograms | < 1 s | PNG / SVG |
| **LaTeX / TikZ / `circuitikz` / PGFPlots** | Exact circuit schematics, commutative/block diagrams, publication vector figures | 1–3 s | SVG / PDF |
| **GNU Octave / MATLAB** | Control systems & Signals (`bode`, `rlocus`, `step`, `fft`, filter poles/zeros) | 1–2 s | PNG / SVG |
| **Interactive Browser Labs (`src/visuals/labs/`)** | Direct parameter manipulation, 3D drag-to-orbit, live error feedback | 0 ms | Live SVG/DOM |

### Custom Manim Community v0.22 Authoring Checklist (Avoid Common Crashes)

When generating or authoring a brand-new complex scene outside the 14 templates:
- **Theme & bounds:** Always import `apply_theme`, `make_header`, `make_formula_pill` from `visuals/theme.py` and keep all objects inside safe 16:9 margins `x ∈ [-6.5, 6.5]`, `y ∈ [-3.5, 3.5]`.
- **Never put `MathTex` inside `always_redraw`:** That invokes `latex` + `dvisvgm` 30 times per second. Use static `MathTex` labels paired with `DecimalNumber(...).add_updater(...)`.
- **`ThreeDScene` HUD order:** Always call `self.set_camera_orientation(...)` *before* `self.add_fixed_in_frame_mobjects(...)`, otherwise titles/pills spin in 3D space.
- **Heterogeneous swaps:** Use `FadeTransform` (not `Transform`) when replacing a `Text` with a `VGroup` formula pill.
- **Riemann API:** `axes.get_riemann_rectangles(...)` expects `input_sample_type="center"` (not `"mid"`).
- **Post-processing in the pinned Manim Community v0.22.1 image:** Manim v0.22 uses PyAV (`av`) + Pillow—`ffmpeg` CLI is not in `$PATH`; use `visuals/postprocess.py`.
- **Fast visual verification loop:** Render last-frame PNG first (`manim -ql -s`), inspect for text overlap, then render full `-qm` MP4.

---

## 8. Security, Non-Hardcoded Edge Cases & Status Audit

### Security & Sandbox Architecture (`visuals/render_template.py` + `safe_expr.py`)
- **Zero `eval()` / Zero raw LaTeX injection:** Arbitrary math strings are parsed by Python `ast.parse(mode="eval")` in `visuals/templates/safe_expr.py` with a strict allowlist of arithmetic ops and 1-arg math functions, max 100 chars, max 42 AST nodes, max depth 8, and exponent cap `<= 8`. All `MathTex` strings are emitted purely from verified AST nodes or bounded numbers.
- **Label & path hardening:** Labels reject TeX commands (`\input`, `\write18`, `\catcode`) and control characters; output slugs match `^[a-z0-9_]+-[0-9a-f]{12}$` to prevent path traversal.
- **Hardened Docker sandbox:** Every render runs against a pinned Manim Community v0.22.1 image digest with `--network=none`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only`, `--tmpfs /tmp:rw,noexec,nosuid,size=256m`, `--memory=1g`, `--cpus=2`, `--pids-limit=128`, narrow read-only `visuals/` mount (never mounts repo root or `.env`), hard wall-clock timeout with forced `docker rm -f`, explicit `--allow-unsandboxed` opt-in for local fallback, and automatic LRU cache eviction (`VITRUVIAN_MAX_CACHE_ENTRIES=80`).
- **Non-hardcoded numerical resilience:** `safe_axis_bounds()` handles flat curves ($y_{\min} = y_{\max}$), extreme outliers, and NaN tails without crashing Manim `Axes`; `continuous_segments()` splits across vertical asymptotes (e.g. $1/(x-0.5)$) and draws dashed discontinuity guides automatically.
- **Automated security tests:** `python3 visuals/tests/test_safety.py` + `pnpm test` (`tests/visuals.test.ts`).

### Status of Previously Identified Gaps

| Area | Status | Notes |
|---|---|---|
| **1. Render latency** | **Resolved by UX** | Stream/pace agent text while Manim MP4 renders; SHA-256 cache serves repeats in < 5 ms; `--format png` stays available for 2–3 s stills. |
| **2. Non-hardcoded math values** | **Resolved** | `safe_expr.py` + `expr_2d_plot` + `surface: "expr"` + asymptote splitting + auto-framed axes handle arbitrary student expressions safely. |
| **3. Security & sandbox** | **Sandboxed (prototype CLI)** | AST parsers (Python + TS), LaTeX/Greek/slug guards, pinned-digest Docker flags (`visuals/:ro`), timeouts, LRU disk cap, and automated Python + Vitest suites. |
| **4. Hosting** | **AWS in progress** | Headless CLI + static assets stay decoupled from infra; ready for EC2/S3 once team hosting lands. |
| **5. Agent-seeded interactive labs** | **Resolved** | All 10 React labs (including the 3 dedicated Pre-Calc Lecture 1 labs `function-machine`, `secant-interval`, `limits-approach`, plus both 3D drag/zoom labs `surface-3d` and `planes-3d`) accept typed `initialParams` (`src/visuals/labParams.ts`, documented by `LAB_PARAM_DOCS`), and `toInteractiveLabConfig(call)` bridges Manim JSON → browser lab directly. |
| **6. Topic coverage (`2WBB0`/`5EZA0`/EE)** | **Expanded (14 templates)** | Added `taylor_approximation`, `linear_system_2d`, `linear_system_3d`, `fourier_synthesis`, `expr_2d_plot`, and `bode_pole_zero`. |
| **7. Silent clips & cache hygiene** | **Kept** | Every render emits `computedMath` JSON for agent narration; `public/visuals/generated/` stays git-ignored. |

---

## 9. Adding a New Visual Recipe or Template

1. Add a parameterized `Scene` class in `visuals/templates/scenes.py` and register its validation rules in `visuals/templates/validation.py` + `src/visuals/templates.ts`.
2. Add a ready-to-tweak JSON example in `visuals/examples/<name>.json`.
3. For a core pre-rendered demo clip, register it in `visuals/catalog.py`, `visuals/render.sh`, and `src/visuals/cookbook.ts`, then run `./visuals/render.sh <scene-id>`.
4. Run `pnpm check` — `tests/visuals.test.ts` validates every manifest entry, cookbook recipe, and JSON example automatically.
