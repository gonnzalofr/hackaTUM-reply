# Visual and Interactive Mode — Guide, SOP & Decision Record

Owner: Gonzalo (`@gonnzalofr`). Mode id: `visual`. Loop, tools and `ModeModule`: [core-loop](../core-loop/README.md). Session recipes & misconception prescriptions: [`cookbook.md`](cookbook.md).

---

## 1. Purpose & Active Architecture

The **visual** mode introduces a roadmap concept before the lecture so the student builds a crisp geometric mental model before consolidating in Socratic mode or practising past exams.

### How the catalog, interactive labs, and pre-rendered clips work together
Instead of asking the LLM to emit raw drawing code (slow, brittle, prone to overlap/LaTeX crashes), Vitruvian uses a pre-verified visual catalog in `public/visuals/manifest.json` backed by **instant 0 ms React interactive labs** (`src/visuals/labs/`) with typed, clamped `initialParams` (`src/visuals/labParams.ts`):

1. **In-session tutor card (`VisualCard` — Interactive Lab only):** When the tutor calls `show_visual({ nodeId, sceneId, params?, focusStep? })`, `VisualCard` **always** renders the concept's interactive SVG/3D lab with `params` applied (no `<video>` element in chat, enforced by CI). If `focusStep` is supplied, the matching chapter's title, formula, and intuition note render as a compact **"Look for:"** focus caption above the stage so tutor references match what is on screen. The 4 Pre-Calculus demo labs also include a 60 fps **`▶ Animate`** sweep button (respecting `prefers-reduced-motion`) so students get smooth 3Blue1Brown-style motion directly on the interactive canvas and can pause/drag at any instant.
2. **Pre-rendered 3Blue1Brown-style Manim Community animations (`public/visuals/clips/*.mp4` + posters):** All 10 rendered MP4 clips (including the 4 Pre-Calculus demo nodes) stay in `public/visuals/` for the **pitch deck opening**, **demo video**, and a **future v2** explicit `presentation: 'lab' | 'animation'` contract option. The standalone `/visuals` hub defaults to **Interactive Lab** and aligns with the Linear design system.
3. **Standalone parameterized template CLI (`visuals/render_template.py`, 14 templates):** Remains available offline/CLI-only for future dynamic server-side rendering.

---

## 2. Decision Record & Problems Found (Pitch & Retrospective Log)

This log records every architectural decision and issue uncovered during integration so the team can trace why each choice was made (and reference it in the pitch / post-mortem).

### 2.1 Problems Discovered & Root Causes

| # | Date / Source | Problem Observed | Root Cause | Resolution |
|---|---|---|---|---|
| **P1** | 2026-11-28 ~20:58 (`docs/discuss/2026-11-28-design.md`, `04-lecture-turn.png`) | Tutor told the student *"drag $h$ to see the secant converge"* while `VisualCard` displayed a passive MP4 `<video>` with no slider visible. | `opensLab()` returned `false` whenever `kind === 'asset'` had no `params`, causing `VisualResourceCard` to default to `'video'` while `10-visual-doctrine.md` always coached interactive dragging. | Made `VisualCard` **Interactive Lab only** (zero `<video>`, enforced by CI test) and aligned `tools.ts` / `catalog.ts` / `10-visual-doctrine.md` to always describe interactive labs and real controls from `LAB_PARAM_DOCS`. |
| **P2** | 2026-11-28 22:58 (`origin/main` commit `595767ae`, PR `#47`) | PR `#47` merge-conflict resolution accidentally reverted two PR `#46` visual files on `main`. | `src/features/visual/VisualCard.tsx` reverted to the old light-only `slate-200`/`sky-200` `InteractiveLab` branch; `server/agent/modes/visual/prompts/10-visual-doctrine.md` lost the 4 pre-calc lab parameter table rows (replaced by a stray one-liner). | Restored the 4 pre-calc rows in `10-visual-doctrine.md`, cleaned out-of-scope drift, and rebuilt `VisualCard.tsx` cleanly on the Linear design system. |
| **P3** | 2026-11-28 22:45 (`#50` Linear design system landing) | Visual cards, `/visuals` hub, and interactive lab control panels looked bright white (`bg-white`, `bg-[#FBFBFC]`, `border-slate-200`, `text-slate-900`) against the new dark-by-default app (`#08090a`). | Visual components predated `#50` and used hardcoded light-mode hex/Tailwind slate colors instead of semantic tokens from `src/index.css`. | Migrated all outer card chrome, `/visuals` hub, and all 10 interactive lab control panels to `src/index.css` semantic tokens (`bg-card`, `bg-surface-2`, `border-border`, `surface-ring`, `text-foreground`, `text-text-secondary`, `text-muted-foreground`, `bg-primary`, etc.) + coss UI primitives, keeping the `#08090A` math stage dark in both themes (E24 & E26). |
| **P4** | 2026-11-28 23:40 (Claude Architectural Council review) | Product tension between collaborator's §E decision (*"No videos — always the interactive lab"*) and the visual owner's 10 pre-rendered 3Blue1Brown Manim animations. | Passive videos inside a chat turn compete with tutor text and caused P1, yet narrative 3B1B animations remain strong for pitch/demo video and future v2 video-first explanations. | Adopted the council synthesis: **(1)** in-session `VisualCard` is strictly interactive-lab-only (tested in CI); **(2)** added built-in `▶ Animate` 60 fps parameter sweeps directly inside the 4 pre-calc labs so students still experience smooth 3B1B motion on the interactive canvas; **(3)** kept all 10 Manim `.mp4` clips in `public/visuals/` for the pitch/demo video and future v2. |

### 2.2 Settled Visual Decisions (Proposed for `docs/decisions.md` via PR description)
*(Per `CLAUDE.md`, mode owners record decisions here and in the PR description; the collaborator appends them to `docs/decisions.md`.)*
- **Session `VisualCard` renders only the interactive lab (no `<video>` in tutor chat), enforced by a CI unit test.** Why: adopts design decision §E (`docs/discuss/2026-11-28-design.md`), eliminates the "drag slider over video" mismatch structurally, and keeps `focusStep` useful via a compact "Look for:" focus caption.
- **Pre-calc interactive labs include a 60 fps `▶ Animate` parameter sweep (respecting `prefers-reduced-motion`).** Why: delivers §E's *"interactive animations the student plays with"* and 3Blue1Brown-style continuous motion directly on the interactive canvas without passive video playback.
- **Pre-rendered Manim `.mp4` clips stay in `public/visuals/` (not shown in tutor chat).** Why: zero maintenance cost tonight, immediately usable in the pitch deck opening and demo video, and preserves the path to a post-hackathon `presentation: 'lab' | 'animation'` contract option.
- **Visual card chrome, `/visuals` hub, and all 10 lab control panels use Vitruvian's Linear design tokens (`src/index.css`) while the `#08090A` math stage stays dark in both themes (E24 & E26).** Why: dark mode is now the default (`#50`), and hardcoded light surfaces clashed with the app shell.

---

## 3. Visual Identity (Linear-Style Chrome × Obsidian Math Stage)

Every visual in Vitruvian splits cleanly into **two layers** (per `docs/discuss/2026-11-28-design.md` E24 & E26 and `.claude/skills/vitruvian-design/SKILL.md`):
1. **App Chrome & Controls (theme-aware Linear tokens from `src/index.css`):** adapts automatically across Dark (default) and Light themes using coss primitives and semantic classes (`bg-card`, `bg-surface-2`, `bg-surface-3`, `border-border`, `surface-ring`, `text-foreground`, `text-text-secondary`, `text-muted-foreground`, `bg-primary`, `text-link`, `bg-accent`, `bg-selected`, `rounded-card`, `rounded-xl`). Never hardcode `bg-white`, `border-slate-*`, or `text-slate-*` in visual chrome.
2. **Obsidian Math Stage Interior (`#08090A`, always dark in both themes):** SVG canvases, live numeric HUD strips (`#0E1015`), and Manim frames stay obsidian dark so glowing 3Blue1Brown curves and equations hold high contrast in both dark and light app themes.

### 3.1 Card Chrome Semantic Tokens (`src/index.css`)

| Role | Semantic Class | Dark (`default`) | Light | Usage |
|---|---|---|---|---|
| Page / frame ground | `bg-background` | `#08090a` | `#efeff0` | Outer page & `/visuals` canvas |
| Content panel | `bg-card` | `#0f1011` | `#f9f9fa` | Control panels, `/visuals` sidebars, focus captions |
| Card surface | `bg-surface-2` | `#141516` | `#ffffff` | `VisualCard` outer container, preset buttons |
| Hairline / border | `border-border` / `surface-ring` | `#23252a` | `#e9e8ea` | 1 px dividers, card frames, control rows |
| Primary text | `text-foreground` | `#f7f8f8` | `#282a30` | Scene title, active values, labels |
| Secondary prose | `text-text-secondary` | `#d0d6e0` | `#3c4149` | Insights, rationale, descriptions |
| Muted meta | `text-muted-foreground` | `#8a8f98` | `#62666d` | Hints, numeric units, secondary labels |
| Brand accent | `bg-primary` / `text-link` | `#5e6ad2` / `#828fff` | `#5e6ad2` / `#4e59be` | Active preset, focus ring, primary action, slider accent |

### 3.2 Math Stage Semantic Palette (`visuals/theme.py` & `src/visuals/labs/`)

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

### 3.3 Typography & Motion

- **App chrome & controls:** **Inter Variable** (`font-medium` 510, `font-semibold` 590, `text-sm` 13 px for UI controls, `text-xs` 12 px for badges/captions) + **JetBrains Mono** for numeric readouts and formulas.
- **Math stage equations & axis labels:** **Native LaTeX Computer Modern** (`Tex` / `MathTex` in Manim; `'Latin Modern Roman', 'CMU Serif', 'STIX Two Text', Georgia, serif` in SVG labs). Never mix raw sans-serif inside a math stage.
- **Motion:** Purposeful, calm easing (`ease-out-quad`, `duration-160` UI transitions); interactive `▶ Animate` sweeps run smoothly at 60 fps, stop immediately on user slider interaction, and respect `prefers-reduced-motion`.

---

## 4. Standard Operating Procedure (SOP) — What Every Scene Must Have

Every catalog scene MUST satisfy this checklist before merge:

### 4.1 Pedagogical Structure
1. **Prediction before reveal (tutor cycle):** The tutor introduces the motivating question, optionally poses a `predict` check before showing the scene, opens the interactive lab via `show_visual` at an **instructive starting value** (e.g., `h: 1.5` so the secant clearly misses the tangent), **points at specific controls/presets by name** (e.g., *"drag $h$ toward $0$ or press Animate"*), and follows with one applied `ask_check`.
2. **Three-beat focus progression (`focusStep`):** Every catalog asset defines **at least 3 focus steps** (`chapters` in `public/visuals/manifest.json`) so the tutor can cue a clear "Look for:" focus caption above the lab:
   - *Step 1 (Setup / Concrete case):* One concrete, lecture-faithful example (e.g., $f(x)=x^2$ on $[1,3]$).
   - *Step 2 (Core mechanism):* The dynamic limit, sweep, or transformation that creates the "click".
   - *Step 3 (Edge case / Contrast):* A counterexample or generalization that defeats the common misconception (e.g., symmetric $[-2, 2]$ zero average rate; jump discontinuity where limit DNE; singular $\det = 0$ collapse).
3. **Interactive lab with live readouts & motion:** Every catalog entry maps to a React lab under `src/visuals/labs/` that lets the student test edge cases themselves with live numeric readouts, lecture/exam presets, and (for demo labs) a `▶ Animate` sweep button.

### 4.2 Stage & Visual Hygiene (SVG Labs + Optional Manim Assets)
1. **Axes, ticks & labels:** Every coordinate plot must have labelled axes (`x`, `f(x)` or `g(x)`), numeric ticks, and a readable curve legend. Never leave unlabeled lines.
2. **Dynamic framing & clamping (Interactive Labs):**
   - Clamp every `initialParams` number/enum defensively so an LLM parameter outside range never breaks rendering (`Number.isFinite` check + `[min, max]` clamp).
   - Auto-scale or clip SVG plot regions (`<clipPath>`) so steep functions (like $f(x) = x^2$ at $x_0 = 2, h = 1.8$) never overflow the SVG bounds.
   - Include `data-viz-stage="<id>"` and `data-viz-label="<role>"` attributes for automated persona/browser verification.
   - Style outer control containers with `src/index.css` semantic tokens (`bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`) so dark and light themes both pass WCAG contrast.
3. **Optional Manim asset hygiene (for pitch / demo video clips):**
   - Keep geometry inside `x ∈ [-6.5, 6.5]`, `y ∈ [-3.5, 3.5]`. Never place `MathTex` inside `always_redraw`. Always put `<`/`>` in math mode. Inspect poster PNG + 1 frame per chapter before committing.

---

## 5. Demo Roadmap Mapping (Pre-Calculus Lecture 1)

The seeded demo lecture (*Limits & Derivatives Intuition*) has 4 roadmap nodes. Each node maps 1:1 to a dedicated interactive lab, focus steps (`focusStep`), and pre-rendered pitch clip matching the exact examples from `SLIDE_PAGES` and `EXAM_QUESTIONS`:

| Roadmap Node (`nodeId`) | `sceneId` (Manifest Asset) | Interactive Lab (`sceneId`) | Focus Steps (`focusStep`) | Lecture / Exam Alignment & Recommended `params` |
|---|---|---|---|---|
| `functions-and-graphs` | `precalc-functions-and-graphs` | `function-machine` | `input-output-machine` · `reading-the-graph` · `slope-and-curvature` | Input $x \mapsto f(x) = \frac{1}{2}x^2 - 1$, vertical-line rule, rising/flat/falling regimes on cubic + `▶ Animate` $x$-sweep. Try `{ fnId: "cubic", x: -1.6, showSlopeRegime: true }`. |
| `average-rate-of-change` | `precalc-average-rate-of-change` | `secant-interval` | `two-points-rise-run` · `secant-line-slope` · `changing-interval` | Exact Slide 3 & Exam Q1: $f(x) = x^2$ on $[1, 3] \implies \frac{9-1}{3-1} = 4$; symmetric $[-2, 2] \implies 0$; `Swap a ↔ b` defeats sign-flip slip + `▶ Animate` $b$-sweep. Try `{ fnId: "x2", a: 1, b: 3 }`. |
| `limits-intuition` | `precalc-limits-intuition` | `limits-approach` | `hole-at-c` · `two-sided-approach` · `jump-discontinuity` | Exact Slide 4: $g(x) = \frac{x^2-1}{x-1}$ hole at $(1, 2)$, two-sided probes $\to 2$, `Redefine g(1)` toggle, jump discontinuity DNE, Exam Q2 `secant-quotient` preset + `▶ Animate` $\delta \to 0.001$. Try `{ preset: "hole", delta: 0.6 }`. |
| `secant-to-tangent` | `calc-derivative-tangent` | `derivative` | `secant-slope` · `limit-to-tangent` · `sweep-derivative` | Exact Slide 5 & Exam Q2: shrinking $h \to 0$ collapses secant to tangent; auto-scaled `x2` preset handles $f(x)=x^2$ at $x_0 = 2$ + `▶ Animate` $h \to 0.002$. Try `{ fnId: "x2", x0: 2, h: 1.5 }`. |

*(Additional TU/e `2WBB0` Calculus and `5EZA0` Linear Algebra scenes—unit circle & Euler, Riemann/FTC, 3D gradient surface, 2D matrix transforms, eigen/projection, 3D intersecting planes—stay registered in `public/visuals/manifest.json` for broader courses.)*

---

## 6. How to Add a Scene to the Catalog (End-to-End Checklist)

1. **Build the interactive lab** in `src/visuals/labs/<Name>Lab.tsx`:
   - Keep the SVG/canvas stage obsidian dark (`#08090A`) and style outer controls with `src/index.css` semantic tokens.
   - Add the lab id to `InteractiveLabIdSchema` in `src/visuals/types.ts`.
   - Define `<Name>LabParams`, add it to `AnyLabParams`, **and add its one-line key summary to `LAB_PARAM_DOCS`** in `src/visuals/labParams.ts` (single source of truth injected automatically into `<scene_catalog>`).
   - Wire the case into `src/visuals/labs/InteractiveLab.tsx`.
2. **Register catalog metadata** in `visuals/catalog.py` (with `id`, `interactiveLab`, `chapters` / focus steps, `keyFormula`, `summary`, `quickCheck`) and optionally author + render a Manim clip (`visuals/scenes/<slug>.py` + `./visuals/render.sh <scene-id>`) for the pitch/demo asset bank.
3. **Add cookbook recipe & misconception trigger** in `src/visuals/cookbook.ts` and document it in [`cookbook.md`](cookbook.md).
4. **Attach to roadmap nodes** via `sceneIds` in `server/db/seed.ts` (or via the teacher roadmap).
5. **Verify all checks pass** without DB or AWS:
   ```bash
   env -u DATABASE_URL pnpm check
   ```
   `tests/visuals.test.ts` automatically validates the manifest schema, asset integrity, `LAB_PARAM_DOCS` coverage, `10-visual-mode.md` synchronization, lab-only `VisualCard` enforcement (no `<video>`), and cookbook references.

---

## 7. Interface with the Core Loop (`show_visual` & `VisualCard`)

- **Shared contract (`shared/modes/visual.ts`):** Unchanged (`show_visual({ nodeId, sceneId, params?, focusStep? })`). Resolves `sceneId` against `public/visuals/manifest.json` (`id` or `interactiveLab`) and validates `focusStep` against the asset's chapter IDs.
- **Mode module (`server/agent/modes/visual/`):**
  - `catalog.ts` loads `public/visuals/manifest.json` and describes each node's interactive labs, focus steps, and `LAB_PARAM_DOCS` inside `<scene_catalog>`.
  - `prompts/`: `10-visual-mode.md`, `20-visual-checks.md`.
  - Tools: `show_visual` (non-terminal), `ask_check` (terminal), `roadmap_extend`, `suggest_mode` (terminal), `read_material`, `read_concept_note`, `flag_for_lecturer`.
- **Chat card (`src/features/visual/VisualCard.tsx`):** Always renders the interactive lab directly inside Linear-styled app chrome (`bg-surface-2`, `surface-ring`, `rounded-xl`), displays a compact **"Look for:"** banner when `focusStep` is provided, and forwards `ui.params` cleanly for both `kind: 'asset'` and `kind: 'lab'`. Never imports `VideoStage` or renders `<video>`.

---

## 8. Live Tuning Log (`pnpm mode:repl visual` / Live Bedrock EU Haiku 5.5)

Verified live against `eu.anthropic.claude-haiku-5-5` on `eu-west-1` (`pnpm test:live` + 4-node live `runTurn` sweep + `pnpm mode:repl visual`) on **2026-11-28 23:55**.

### Prompt Tuning Findings (Pass 1 → Pass 2)
- **Caught in Pass 1:** (1) Haiku occasionally leaked raw JSON keys (`showSlopeRegime`, `preset`, `delta`) into student prose; (2) hedged on the Animate button (*"press Animate if it is available"*); (3) once set `fnId: "quad"` ($\frac{1}{2}x^2 - 1$) while calling it $x^2$; (4) literally echoed *"Point at the sliders"* from the prompt.
- **Fixed before Pass 2:** Added exact on-screen UI labels, preset equations (`quad` = $\frac{1}{2}x^2 - 1$ vs `x2` = $x^2$), and Animate button labels (`▶ Animate x`, `▶ Animate b → a`, `▶ Animate δ → 0`, `▶ Animate h → 0`) into `LAB_PARAM_DOCS` (`src/visuals/labParams.ts`), updated `server/agent/modes/visual/tools.ts`, and refined `server/agent/modes/visual/prompts/10-visual-doctrine.md` (*"Guide their eye through on-screen UI labels — never leak raw JSON keys, never hedge, never mention a video"*).
- **Verified in Pass 2:** Zero JSON key leaks, zero video mentions, zero Animate hedging, exact UI button references, and consistent Socratic hand-off across all 4 nodes.

| Demo Node | Chosen `sceneId` / `focusStep` | `params` set by tutor | Followed by `ask_check`? | Offered Socratic after correct check? | Notes |
|---|---|---|---|---|---|
| `functions-and-graphs` | `precalc-functions-and-graphs` / `input-output-machine` | `{ fnId: "x2", x: -1.5, showSlopeRegime: true }` | Yes (`type: "check"` on flat point $x=0, f(0)=0$) | Yes (prose + `Test me in Socratic` suggestion) | Coached **x** slider, **▶ Animate x**, and **Slope regime** cleanly; matched `x2` equation accurately. |
| `average-rate-of-change` | `precalc-average-rate-of-change` / `two-points-rise-run` | `{ fnId: "x2", a: 1, b: 3 }` | Yes (`type: "predict"` before reveal on $[1,3] \to 4$) | Yes (`Test me in Socratic` suggestion emitted) | Used prediction-before-reveal, then opened `[1, 3]` secant lab and guided **▶ Animate b → a** + **Zero avg: [−2, 2]**. |
| `limits-intuition` | `precalc-limits-intuition` / `hole-at-c` | `{ preset: "hole", delta: 0.6, showBothSides: true }` | Yes (`type: "check"` explaining why $\lim_{x\to 1} g(x)=2$ despite $0/0$) | Yes (prose + `Test me in Socratic` suggestion) | Opened at wide $\delta=0.6$, guided **δ** slider and **▶ Animate δ → 0**, contrasted hole vs jump discontinuity cleanly. |
| `secant-to-tangent` | `calc-derivative-tangent` / `secant-slope` | `{ fnId: "x2", x0: 2, h: 1.5, showDeriv: false }` | Yes (`type: "check"` distinguishing tangent slope $4$ from height $f(2)=4$) | Yes (prose + `Test me in Socratic` suggestion) | Opened at wide instructive extreme $h=1.5$, guided **h** slider + **▶ Animate h → 0**, nailed Exam Q2 intuition. |
