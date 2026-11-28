# Visual and Interactive Mode — Guide & SOP

Owner: Gonzalo. Mode id: `visual`. Loop, tools and `ModeModule`: [core-loop](../core-loop/README.md). Session recipes & misconception prescriptions: [`cookbook.md`](cookbook.md).

---

## 1. Purpose & Active Architecture

The **visual** mode introduces a roadmap concept before the lecture so the student builds a crisp geometric mental model before consolidating in Socratic mode or practising past exams.

### How the catalog, Manim clips, and interactive labs work together
Instead of asking the LLM to emit raw drawing code (slow, brittle, prone to overlap/LaTeX crashes), Vitruvian pairs **two pre-verified instruments per catalog entry** inside `public/visuals/manifest.json`:

1. **Pre-rendered 3Blue1Brown-style Manim Community animations** (`public/visuals/clips/*.mp4` + posters in `public/visuals/posters/*.png`) with measured chapter timestamps (`focusStep`) for big-picture motion and narrative reveals.
2. **Instant 0 ms React interactive labs** (`src/visuals/labs/`) with typed, clamped `initialParams` (`src/visuals/labParams.ts`) so the tutor can pre-seed sliders, presets, or safe math expressions to match the student's exact problem.

> **Decision note (reconciling `#19` with earlier S53 notes):** The pre-rendered Manim + React SVG interactive lab catalog (`public/visuals/manifest.json` + `src/visuals/`) **is** the active visual system wired to `show_visual` in the Phase 0 skeleton (`shared/modes/visual.ts`). Zero extra runtime dependencies (no Mafs) are required. The standalone parameterized CLI (`visuals/render_template.py`, 14 templates) remains available for future dynamic server-side rendering.

---

## 2. Visual Identity (Linear-Style Chrome × Obsidian Math Stage)

Every visual in Vitruvian splits cleanly into **two layers**: a minimal Linear-style card frame matching [`branding/README.md`](../../../branding/README.md) (`#29`) and an **always-dark obsidian math stage** (`#08090A`) so glowing curves, equations, and Manim video clips blend seamlessly in both light and dark app themes.

### 2.1 Card Chrome Palette (aligned with `branding/README.md`)

| Role | Dark theme | Light theme | Usage |
|---|---|---|---|
| Card ground | `#08090A` | `#FBFBFC` | Outer card surface (`VisualResourceCard` / `VisualCard`) |
| Hairline / border | `#1C1D21` | `#E6E7EA` | 1 px dividers, control panels, chapter tiles |
| Primary text | `#F7F8F8` | `#0F1011` | Scene title, active values |
| Muted text | `#8A8F98` | `#62666D` | Chapter timestamps, hints, secondary labels |
| Brand accent | `#5E6AD2` → `#828FFF` | `#5E6AD2` | Active tab, active chapter ring, slider accent, focus highlight |

### 2.2 Math Stage Semantic Palette (`visuals/theme.py` & `src/visuals/labs/`)

**Always name colours by semantic math role, never arbitrary hex values:**

| Semantic role | Token (`visuals/theme.py`) | Hex | Used for |
|---|---|---|---|
| Stage obsidian ground | `BG_COLOR` | `#08090A` | Manim camera & SVG canvas background (always dark) |
| Raised HUD surface | `SURFACE_COLOR` | `#0E1015` | Live numeric readout bar, floating plates |
| Axes & ticks | `AXIS_COLOR` | `#8A8F98` | Coordinate axes, subtle tick marks |
| Grid lines | `GRID_MUTED` / `BLUE_DEEP` | `#1C1D21` / `#1C758A` | Low-opacity coordinate grid (`opacity <= 0.24`) |
| **Function / primary object** | `BLUE_3B1B` | `#58C4DD` | Primary curve $f(x)$, unit circle, primary plane |
| **Focus / secant / highlight** | `GOLD_3B1B` | `#F9DC5C` | Active point $(x_0, f(x_0))$, secant line, hole ring, zero-slope peak |
| **Derived / verified / rising** | `EMERALD_3B1B` | `#68E39A` | Tangent line, derivative $f'(x)$, converged limit $L$, rising slope |
| **Run / left probe / $\hat{\imath}$** | `TEAL_3B1B` | `#5CD0B3` | Horizontal run $\Delta x$, $h$, left approach $x \to c^-$, $\cos\theta$ |
| **Rise / right probe / alert** | `CORAL_3B1B` | `#FC6255` | Vertical rise $\Delta y$, right approach $x \to c^+$, undefined $0/0$, jump DNE |
| **Brand bridge / machine / band** | `LAVENDER_BRAND` | `#828FFF` | Function machine outline, $\epsilon$-convergence band, Euler exponential |

### 2.3 Typography & Motion

- **App chrome & controls:** **Inter** (semibold titles, tight tracking) + **JetBrains Mono** for numeric readouts, coordinates, and timestamps.
- **Math stage equations & axis labels:** **Native LaTeX Computer Modern** (`Tex` / `MathTex` in Manim; `'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif` in SVG labs). Never mix raw sans-serif inside a Manim frame.
- **Motion:** Purposeful, calm easing (`ease_in_out_cubic`), 15–19 s total clip duration split into **3 chapters of ~4–6 s each**. No jittery bounces; SVG labs update smoothly at 60 fps and respect `prefers-reduced-motion`.

---

## 3. Standard Operating Procedure (SOP) — What Every Scene Must Have

Every catalog scene (pre-rendered Manim clip + paired interactive lab) MUST satisfy this checklist before merge:

### 3.1 Pedagogical Structure
1. **Prediction before reveal (tutor cycle):** The tutor introduces the motivating question, optionally poses a `predict` check before showing the scene, shows the scene via `show_visual`, **points at specific controls/chapters by name**, and follows with one applied `ask_check`.
2. **Three-beat chapter arc (`focusStep`):** Every clip records **at least 3 measured chapters** via `ChapterRecorder` so the tutor can cue directly to the relevant moment (`startSec` strictly non-decreasing, `< durationSec`):
   - *Step 1 (Setup / Concrete case):* One concrete, lecture-faithful example (e.g., $f(x)=x^2$ on $[1,3]$).
   - *Step 2 (Core mechanism):* The dynamic limit, sweep, or transformation that creates the "click".
   - *Step 3 (Edge case / Contrast):* A counterexample or generalization that defeats the common misconception (e.g., symmetric $[-2, 2]$ zero average rate; jump discontinuity where limit DNE; singular $\det = 0$ collapse).
3. **Interactive twin with live readouts:** Every clip pairs with a React lab under `src/visuals/labs/` that lets the student test the exact edge cases themselves, with live numeric readouts and at least one preset matching the lecture slides / past exam.

### 3.2 Stage & Visual Hygiene (Manim + SVG)
1. **Axes, ticks & labels:** Every coordinate plot must have labelled axes (`x`, `f(x)` or `g(x)`), numeric ticks, and a readable curve legend. Never leave unlabeled lines.
2. **Safe frame margins (Manim):** Keep all geometry and floating plates inside `x ∈ [-6.5, 6.5]`, `y ∈ [-3.5, 3.5]`. Use `make_header(...)` at UL and `make_floating_plate(...)` (translucent `#08090A` plate + thin bottom accent rule—no heavy opaque SaaS boxes).
3. **LaTeX safety & performance (Manim):**
   - Never place `MathTex` inside `always_redraw` (compiles LaTeX 30×/sec). Pair static `MathTex` labels with `DecimalNumber(...).add_updater(...)`.
   - Always render `<` and `>` inside `MathTex` (math mode), never `Tex` text mode (OT1 Computer Modern renders `<`/`>` as `¡`/`¿`).
   - Escape any plain text via `make_tex_label()` (`escape_tex_text`).
4. **Dynamic framing & clamping (Interactive Labs):**
   - Clamp every `initialParams` number/enum defensively so an LLM parameter outside range never breaks rendering (`Number.isFinite` check + `[min, max]` clamp).
   - Auto-scale or clip SVG plot regions (`<clipPath>`) so steep functions (like $f(x) = x^2$ at $x_0 = 2, h = 1.8$) never overflow the SVG bounds.
   - Include `data-viz-stage="<id>"` and `data-viz-label="<role>"` attributes for automated persona/browser verification.
5. **Visual QA Gate (Mandatory):** Before committing any rendered clip, inspect the generated poster PNG **and** at least one frame from each chapter (`ch1`, `ch2`, `ch3`) to verify zero text overlap, zero clipped equations, and exact numeric agreement between dynamic readouts and static plates.

---

## 4. Demo Roadmap Mapping (Pre-Calculus Lecture 1)

The seeded demo lecture (*Limits & Derivatives Intuition*) has 4 roadmap nodes. Each node maps 1:1 to a dedicated 3Blue1Brown-style clip, chapters (`focusStep`), and interactive lab matching the exact examples from `SLIDE_PAGES` and `EXAM_QUESTIONS`:

| Roadmap Node (`nodeId`) | `sceneId` (Manifest Asset) | Interactive Lab (`sceneId`) | Chapters (`focusStep`) | Lecture / Exam Alignment & Recommended `params` |
|---|---|---|---|---|
| `functions-and-graphs` | `precalc-functions-and-graphs` | `function-machine` | `input-output-machine` · `reading-the-graph` · `slope-and-curvature` | Input $x \mapsto f(x) = \frac{1}{2}x^2 - 1$, vertical-line rule, rising/flat/falling regimes on cubic. Try `{ fnId: "cubic", x: -1.1, showSlopeRegime: true }`. |
| `average-rate-of-change` | `precalc-average-rate-of-change` | `secant-interval` | `two-points-rise-run` · `secant-line-slope` · `changing-interval` | Exact Slide 3 & Exam Q1: $f(x) = x^2$ on $[1, 3] \implies \frac{9-1}{3-1} = 4$; symmetric $[-2, 2] \implies 0$; `Swap a ↔ b` defeats sign-flip slip. Try `{ fnId: "x2", a: 1, b: 3 }`. |
| `limits-intuition` | `precalc-limits-intuition` | `limits-approach` | `hole-at-c` · `two-sided-approach` · `jump-discontinuity` | Exact Slide 4: $g(x) = \frac{x^2-1}{x-1}$ hole at $(1, 2)$, two-sided probes $\to 2$, `Redefine g(1)` toggle, jump discontinuity DNE, plus Exam Q2 `secant-quotient` preset. Try `{ preset: "hole", delta: 0.5 }`. |
| `secant-to-tangent` | `calc-derivative-tangent` | `derivative` | `secant-slope` · `limit-to-tangent` · `sweep-derivative` | Exact Slide 5 & Exam Q2: shrinking $h \to 0$ collapses secant to tangent; auto-scaled `x2` preset handles $f(x)=x^2$ at $x_0 = 2$ cleanly. Try `{ fnId: "x2", x0: 2, h: 1.0 }`. |

*(Additional TU/e `2WBB0` Calculus and `5EZA0` Linear Algebra scenes—unit circle & Euler, Riemann/FTC, 3D gradient surface, 2D matrix transforms, eigen/projection, 3D intersecting planes—stay registered in `public/visuals/manifest.json` for broader courses.)*

---

## 5. How to Add a Scene to the Catalog (End-to-End Checklist)

Follow these 7 steps to ship a new scene so the visual tutor (`show_visual`) can pick, cue, and seed it automatically:

1. **Author the Manim scene** in `visuals/scenes/<slug>.py` importing tokens and helpers from `visuals/theme.py` (`apply_theme`, `make_header`, `make_axes`, `make_backdrop_grid`, `add_glow`, `make_floating_plate`, `ChapterRecorder`). Mark all 3 chapters with `rec.mark(self, "<chapter-id>")` and finish with `rec.save(self)`.
2. **Register in the render pipeline** (`visuals/render.sh` `SCENES=(...)` with a chosen `poster_seek_sec`) and **catalog metadata** (`visuals/catalog.py` `CATALOG` list with `id`, `interactiveLab`, `chapters`, `keyFormula`, `summary`, `quickCheck`).
3. **Render & visually inspect** via pinned Docker digest:
   ```bash
   ./visuals/render.sh <scene-id>
   ```
   Inspect `public/visuals/posters/<scene-id>.png` and sample frames from every chapter to verify zero overlap and exact values. `render.sh` automatically updates `public/visuals/manifest.json` with measured `startSec` and `durationSec` while preserving timings for untouched clips.
4. **Build the paired interactive lab** in `src/visuals/labs/<Name>Lab.tsx`:
   - Add the new lab id to `InteractiveLabIdSchema` in `src/visuals/types.ts`.
   - Define `<Name>LabParams`, add it to `AnyLabParams`, **and add its one-line key summary to `LAB_PARAM_DOCS`** in `src/visuals/labParams.ts` (single source of truth—no hand-copying into prompts!).
   - Wire the case into `src/visuals/labs/InteractiveLab.tsx`.
5. **Add cookbook recipe & misconception trigger** in `src/visuals/cookbook.ts` and document it in [`cookbook.md`](cookbook.md).
6. **Attach to roadmap nodes** by adding the `sceneId` (and optionally its `interactiveLab` id) to `sceneIds` in `server/db/seed.ts` (or via the teacher roadmap).
7. **Verify all checks pass** without DB or AWS:
   ```bash
   env -u DATABASE_URL pnpm check
   ```
   `tests/visuals.test.ts` automatically validates the manifest schema, clip/poster existence, strictly non-decreasing chapter timings, prerequisite integrity, `LAB_PARAM_DOCS` coverage, and cookbook references.

---

## 6. Interface with the Core Loop (`show_visual` & `VisualCard`)

- **Shared contract (`shared/modes/visual.ts`):** `show_visual({ nodeId, sceneId, params?, focusStep? })` resolves `sceneId` against `public/visuals/manifest.json` (`id` or `interactiveLab`) and validates `focusStep` against the asset's chapter IDs.
- **Mode module (`server/agent/modes/visual/`):**
  - `catalog.ts` loads `public/visuals/manifest.json` and describes each node's scenes (and lab parameter keys from `LAB_PARAM_DOCS`) inside `<scene_catalog>`.
  - `prompts/`: `05-method.md`, `10-visual-doctrine.md`, `30-question-principles.md`.
  - Tools: `show_visual` (non-terminal), `ask_check` (terminal), `read_material`.
- **Chat card (`src/features/visual/VisualCard.tsx` → `src/visuals/VisualResourceCard.tsx`):** Renders inside the chat column with compact Linear-style chrome, Animation/Interactive Lab toggle, clickable chapter pills, and `initialLabParams` forwarded cleanly regardless of whether `kind` is `'asset'` or `'lab'`.

---

## 7. Live Tuning Log (`pnpm mode:repl visual`)

*(All 4 seeded demo nodes in `server/db/seed.ts`, `<scene_catalog>` + `LAB_PARAM_DOCS` injection in `server/agent/modes/visual/catalog.ts`, `10-visual-doctrine.md`, and compact `VisualCard` chrome in `src/features/visual/VisualCard.tsx` are wired and verified via `pnpm check`. Fill the table below once AWS Bedrock credentials are configured in `.env` and `pnpm mode:repl visual` runs live against Haiku 5.5.)*

| Demo Node | Chosen `sceneId` / `focusStep` | `params` set by tutor | Followed by `ask_check`? | Offered Socratic after correct check? | Notes |
|---|---|---|---|---|---|
| `functions-and-graphs` | _pending `.env` AWS keys_ | — | — | — | — |
| `average-rate-of-change` | _pending `.env` AWS keys_ | — | — | — | — |
| `limits-intuition` | _pending `.env` AWS keys_ | — | — | — | — |
| `secant-to-tangent` | _pending `.env` AWS keys_ | — | — | — | — |
