# Visual and interactive mode

Owner: Gonzalo. Mode id `visual`. Loop, tools and `ModeModule`: [core-loop](../core-loop/README.md).

## Purpose
Introduce a concept so the student can put it to use: a box in the page where the AI draws interactive, 3Blue1Brown-style scenes with LaTeX, followed by checks that what was understood is correct. Visuals are core to how we score (S10, S25).

## Existing prototype: the Manim and interactive studio
The Teach Kai prototype already contains a visual studio (landed in upstream #19): pre-rendered Manim Community clips in `public/visuals/`, interactive 2D/3D browser labs in `src/visuals/`, a template CLI in `visuals/` (not yet wired to `server/`), and a session cookbook that says which clip or lab to use when: [`cookbook.md`](cookbook.md). It is pre-rendered content, so it complements the JSON scene spec below instead of replacing it and it overlaps the "no Manim" cut recorded under Settled (S53, written before #19 landed). Gonzalo decides how the two meet in the skeleton.

## Settled
- **No videos in the app (2026-11-28 20:58, the collaborator): visuals are interactive animations the student plays with**, for mathematical intuition. The pre-rendered Manim clips are not used; the tutor always opens the interactive lab. The stage is **dark in both themes**; the hub and cards use the app's frame, type and controls (design system), the inside of the stage stays yours.
- Visuals are core; base components so agents do not rebuild everything; a standard agents must follow; a **component library per course** (calculus differs from circuits) (S25).
- Demo course is pre-calculus (S26). For demo and video, easy, practised, precomputed examples in a folder, extended later (meeting notes). Precomputed means seed content and scene JSON, never model replies in the app (S48).
- Agents emit a **validated JSON scene spec** (Zod), not code; `show_visual` validates it with Zod plus mathjs and returns errors to the model for repair. Stack: React 19 + Mafs + KaTeX + mathjs + our own step player (research-visuals, taken up in the consultation).
- Cuts (S53, before the studio above landed): no Manim, no label-overlap checker, 6 core component groups: `SceneShell`, `Graph2D`, `FunctionPlot`, `PointOnCurve`, `SecantLine`/`TangentLine`/`SlopeReadout` (one group), `ParamSlider` with `Formula` (one group) (S53).

## Interface with the core loop
- Folders: `server/agent/modes/visual/` (prompts, `show_visual`, scene schema), `shared/modes/visual.ts` (scene and `ask_check` contract), `src/viz/` (`core/`, `course-calculus/` with `components/`, `registry.ts`, `examples/*.json`, `SOP.md`), `src/features/visual/` (the cards).
- Tools: `show_visual` (not terminal), `ask_check` (terminal, owned by core), shared tools.
- UI card: `VisualCard` registered in `TOOL_CARD_RENDERERS`.
- Persona hooks: `/debug/visual/:id?step=N` page and `data-viz-stage` and `data-viz-label` attributes on components ([persona testing](../persona-testing/README.md)).
- Each component exports `{type, description, propsSchema, Component, example, checks}`; the registry generates the schema, the prompt catalogue and a gallery page.

## First tasks
1. 15-minute browser spike: Mafs on React 19.3 in Chrome (drag, resize); it was only run in jsdom and needs a pnpm override for the `use-resize-observer` peer.
2. Scene schema, then the secant-to-tangent scene from JSON; test the real schema against Bedrock before writing more than four components (grammar compile time is unmeasured).
3. The 6 components, `show_visual`, `VisualCard`, the debug route.
4. SOP for recreating diagrams (what code checks, what a reviewer checks).

## Open questions
- Proposed by the visuals research, not settled: colours as semantic roles (`function`, `focus`, `derived`, `contrast`, `neutral`), never raw colours; no pixel positions or typed numbers in the spec (numbers come from evaluated expressions).
- Who writes the visuals SOP: Bart at 14:55 (S25), then Gonzalo on visuals (S39, S51). The collaborator to confirm.
- **Who writes the SOP and the demo component library.** The 14:55 decision names Bart (S25); the 15:50 board gives visual and interactive to Gonzalo. Not reconciled.
- Whether Mafs holds up in a real browser; the fallback is plain SVG with d3-scale behind `Graph2D`.
- Whether a free-form escape hatch (sandboxed iframe, each use logged as a missing component) is ever built.
- Pre-rendered Manim hero clip for the video: cut for now.
