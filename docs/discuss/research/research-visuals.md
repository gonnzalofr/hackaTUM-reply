# Research: visual stack and agent-facing design for the tutor-agent visuals

Date: 2026-11-28. Repo and registry figures (stars, releases, last push, weekly npm downloads) were read from the GitHub and npm APIs on that day. Tags: **[verified]** = I read the source or ran it; **[reported]** = read in a paper or doc, not reproduced; **[judgment]** = my reasoning, no source; **[not found]** = could not verify.

## 0. Answer in short

- Default stack: **React 19 + Mafs (interactive SVG maths) + KaTeX + a small spec player we write**. Pre-rendered video (Manim) is an optional extra for one or two hero clips, not the main path.
- Agents emit a **constrained JSON scene spec** (Zod, component name + props + steps) via structured output. They do not write code. Numbers on screen are computed by the renderer, never typed by the agent.
- A code path (sandboxed HTML/SVG, as in the reference tutor) is only an escape hatch for something the library cannot express, and each use gets logged as "missing component". Do not build it in the 12 hours.
- Why: the failure data (section 2) says free-form Manim code fails on invented APIs, LaTeX, and layout, and fixing that takes minutes of loops. A spec fails closed at a schema, and the check can run in milliseconds.

## 1. Stack comparison

### 1.1 Table

| Option | Interactive or pre-rendered | Fit in React 19 app | Agent request to pixels | 3b1b-style quality ceiling | LaTeX | Licence | Maturity (2026-11-28) |
|---|---|---|---|---|---|---|---|
| Manim Community (Python) | Pre-rendered mp4/gif | None; render on server, play `<video>` | Render seconds (measured below) plus LLM code-writing and fix loops (minutes in the papers) | Highest; the reference look | Real LaTeX (needs TeX + dvisvgm) | MIT | v0.22.1 (2026-10-27), 43.0k stars, pushed 2026-11-27 |
| ManimGL (3b1b/manim) | Pre-rendered, plus a desktop OpenGL window | None; needs OpenGL, not embeddable | As above | Highest; original | Optional LaTeX | MIT | v1.7.2 (2024-12-13), 97.1k stars, pushed 2026-09-09 |
| manim-web (maloyan) | Interactive in browser, export mp4/WebM/GIF | `ManimScene` React component | Instant client-side | High; claims 429/429 "feasible" ManimCE symbols | KaTeX subset, optional Typst WASM | MIT | v0.42.0 (2026-11-15), 530 stars, created 2026-01-29, 1.8k weekly downloads; README says coding agents wrote it |
| Other Manim web ports | n/a | n/a | n/a | n/a | n/a | n/a | Dead: manim-web/manim-web last push 2021, eulertour/eulerv2 2022, Manim.three.js 2023, isaacvr/manim-js 2019 |
| Motion Canvas (TS) | Interactive player (custom element) plus mp4 | Custom element; no React wrapper in `packages/` (only `player`) | Instant in player | High; generator-based timelines; 2D canvas | MathJax (`mathjax-full` dependency) | MIT | v3.17.2 (2024-12-14), 20.5k stars; last code commits Feb 2025, last commit 2026-07-02 was a docs-domain change; 14k weekly downloads |
| Revideo (TS, Motion Canvas fork) | Browser Player plus headless `renderVideo()` | `@revideo/player-react` | Instant in player; server render for mp4 | High (Motion Canvas model) | MathJax | MIT | Moved to `midrender/revideo`; 0.11.0 (2026-07-10), 4.2k stars, pushed 2026-07-15; 58k weekly downloads |
| Remotion (React video) | Video; in-browser `<Player>` for playback | Native React components | Player instant; Lambda render "multiple minutes of video for a few pennies", no per-render latency figure | High but you build every maths primitive | Any React TeX component (not verified) | Source-available: free for individuals, non-profits, for-profits of 3 or fewer; paid above | 4.0.547 (2026-11-24), 76.3k stars, 3.7M weekly downloads |
| Mafs (React maths) | Interactive SVG (drag, sliders) | React components, peer `react >=18` | Instant | Good for graphs, vectors, transforms; no built-in timeline or video | KaTeX `LaTeX` component (docs list it as experimental) | MIT | v0.21.0 (2024-10-20), 3.5k stars, pushed 2026-11-05, 58k weekly downloads |
| JSXGraph | Interactive SVG/canvas, 2D and 3D | Imperative `board.create(...)`; no React wrapper found | Instant | Strong geometry and function plotting; less 3b1b look | Not verified | LGPL-3.0 or MIT (dual) | v1.14.3 (2026-11-06), 1.5k stars, 90k weekly downloads |
| D3 | Whatever you draw | Low-level; works as helper (scales, shapes, easing) | Instant, but you write everything | Unlimited, no maths primitives | None | ISC | v7.9.2, 114k stars |
| SVG/Canvas + Motion (ex Framer Motion) | Interactive | Native | Instant | You build everything | None | MIT | 37M weekly downloads |
| SVG/Canvas + GSAP | Interactive | Works (timelines) | Instant | You build everything | None | Free for commercial use under GSAP's standard licence (not OSI); forbids building a competitor to Webflow's visual animation builder; "AI-generated GSAP code is not a prohibited use" | 31.4k stars, pushed 2026-11-04 |

Sources for the table:
- Manim CE: https://github.com/ManimCommunity/manim, https://api.github.com/repos/ManimCommunity/manim/releases/latest, `pyproject.toml` (`requires-python >=3.11`, MIT): https://raw.githubusercontent.com/ManimCommunity/manim/main/pyproject.toml
- ManimGL: https://github.com/3b1b/manim (Python 3.10+, FFmpeg and OpenGL required, LaTeX optional, installs as `manimgl`).
- manim-web: https://github.com/maloyan/manim-web, homepage https://maloyan.github.io/manim-web/, npm `manim-web`.
- Dead ports: GitHub search API, query "manim javascript OR typescript OR web".
- Motion Canvas: https://github.com/motion-canvas/motion-canvas, `packages/player` description "A custom element for displaying animations made with Motion Canvas", `packages/2d/package.json` (mathjax-full).
- Revideo: https://github.com/midrender/revideo (old `redotvideo/revideo` URL redirects), https://registry.npmjs.org/@revideo/core, `packages/player-react` listing in the repo.
- Remotion: https://github.com/remotion-dev/remotion, https://raw.githubusercontent.com/remotion-dev/remotion/main/LICENSE.md, https://www.remotion.dev/docs/lambda, https://www.remotion.dev/docs/player
- Mafs: https://mafs.dev, https://github.com/stevenpetryk/mafs, `src/display` and `package.json` (peer `react >=18`, dependency `katex ^0.16`), https://mafs.dev/guides/display/plots
- JSXGraph: https://github.com/jsxgraph/jsxgraph (README: dual LGPL or MIT, no runtime dependencies).
- D3, Motion, GSAP: GitHub API; GSAP licence https://gsap.com/community/standard-license/
- Weekly downloads: https://api.npmjs.org/downloads/point/last-week/<package>

### 1.2 Manim in detail (render time, dependencies, AWS)

**Render time, measured here [verified, one run each, not repeated].** Manim CE 0.21.0 on this laptop (16 cores, 30 GB), one scene: `Axes`, a plotted parabola, `get_secant_slope_group` redrawn every frame by a `ValueTracker` going h = 2 to 0.01 over 3 s, one `Text` label, total video 6.0 s, `--disable_caching`.

| Quality | Wall time (includes Python startup) |
|---|---|
| 480p15 (`-ql`) | 1.2 s |
| 1080p60 (`-qh`) | 4.4 s |
| 2160p60 (`-qk`) | 14.6 s |
| Empty scene, 480p15 | 0.7 s (the startup floor) |

Caveats: this is a desktop CPU, I did not test an EC2 small or mid instance, and I used `Text`, not `MathTex`. The `MathTex` variant of the same scene failed here with `FileNotFoundError: 'dvisvgm'`, because the local TinyTeX has `latex` but not `dvisvgm`. Manim's LaTeX path needs both; its official Dockerfile ends with `latex --version && dvisvgm --version` to check this (https://raw.githubusercontent.com/ManimCommunity/manim/main/docker/Dockerfile). LaTeX compile time per formula: **[not found]**, not measured.

**Dependencies [reported].** Python >=3.11 (`pyproject.toml`), ffmpeg, pycairo/Pango, TeX Live for LaTeX. The docs page I could fetch lists only `pycairo` and points to OS-specific guides (https://docs.manim.community/en/stable/installation.html). Official image `manimcommunity/manim`, 507 MB on Docker Hub (https://hub.docker.com/r/manimcommunity/manim), built from a Dockerfile that pins TeX Live 2025 and installs it in a separate stage.

**On AWS.** No guide for Manim on Lambda **[not found]**. Lambda container images may reach 10 GB and pull from ECR on cold start (https://mikhail.io/2020/12/aws-lambda-container-support/), and a community Manim image with full LaTeX is reported at 3-4 GB (the Sevalla guide in search results; I did not open it). The same Docker image would run on EC2 mid without GPU (Manim CE needs none; TheoremExplainAgent states local Manim rendering needs no GPU, arXiv:2502.19400). A render queue (SQS or a job table), one worker container, and S3 for output is the straightforward shape **[judgment]**.

**Latency from agent request to screen.** Rendering is the cheap part (seconds). The expensive part is the LLM writing and repairing code: TheoremExplainAgent reports about 1,120-2,380 s per video (a multi-scene video over 5 minutes), Code2Video 13.8 min per topic with Claude Opus 4.1 (section 2). A one-scene JSON spec of a few hundred tokens is a single structured-output call, seconds **[judgment, not measured]**.

### 1.3 Findings that change the choice

1. **Mafs is interactive and light, but has no timeline.** Its only animation helper is `useStopwatch` (`time`, `start`, `stop`, `setTime`), source `src/animation/useStopwatch.ts`. A step player and tweening are ours to write. Mafs has no secant, tangent, Riemann sum, or limit-table primitive (components in `src/display`: Circle, Coordinates, Ellipse, Image, LaTeX, Line, MovablePointDisplay, Plot, Point, Polygon, Polyline, Text, Transform, Vector). Manim has them built in (`get_secant_slope_group`, `get_riemann_rectangles`, `get_area`, `plot_derivative_graph` in `coordinate_systems.py`), so Manim is quicker for one hand-made clip, slower for a library.
2. **Mafs works with React 19 [verified], with a peer-dependency warning.** I installed `mafs@0.21.0` with `react@19.3.1` and `react-dom@19.3.1` in a scratch dir, rendered `Mafs` + `Coordinates.Cartesian` + `Plot.OfX` + `Point` in jsdom: an `<svg>` with the plot path, zero `console.error`. `pnpm peers check` flags the transitive `use-resize-observer@9.1.0`, which declares `react 16.8.0 - 18`. Fix it with a pnpm peer-dependency override. A real browser pass is still owed.
3. **Motion Canvas docs moved, and the maintainer cadence is low.** Last tagged release is Dec 2024. The only commit since Feb 2025 is the docs domain change on 2026-07-02. `motioncanvas.io` (no hyphen) and `motion-canvas.io` (hyphen) are different hosts: `WebFetch` on the former returned an unrelated finance-marketing page while `curl` returned a Motion Canvas page. Use `motion-canvas.io` or the GitHub repo. `motion-canvas.io/docs/player` returned 404 when I fetched it, so I could not read the player's embedding docs **[not found]**.
4. **Revideo is the alive fork.** Maintained under `midrender` with a React player package and headless render. Fine, but it brings Motion Canvas's authoring model (generator functions), which is code the agent would write, which is the thing we are trying to avoid.
5. **manim-web is the closest "Manim in React" but is five months old and agent-written**, per its README. It is worth a one-hour spike if the team wants Manim's vocabulary in the browser; it is not a base to bet the demo on **[judgment]**.
6. **Remotion's licence is fine for a hackathon team of individuals**: free for individuals, non-profits, for-profits with three or fewer staff, "anyone evaluating Remotion who isn't yet using it commercially" (LICENSE.md). Cloud rendering by a larger company may require the paid Automators licence (Lambda docs). Its Player embeds in React and changes content at runtime. Remotion has an official agent-skills package (`npx skills add remotion-dev/skills`, https://www.remotion.dev/docs/ai/skills), and the usual agent flow is still code-writing.
7. **LaTeX in the browser is KaTeX, MIT, v0.19.1**, a subset of LaTeX (manim-web README says "large but incomplete"). Fast and enough for pre-calculus. Mafs bundles it.

### 1.4 Verdict for the demo

| Need | Choice |
|---|---|
| Student drags h, sees slope change | Mafs (interactive, instant) |
| Agent latency | JSON spec, no render step |
| Runs on our Node/AWS setup | Pure client rendering, nothing to install on EC2 |
| 3b1b look | Our design tokens (section 3.3) on top of Mafs |
| Video as a shareable asset | Out of scope for the demo; Manim in Docker is the later path |

## 2. Evidence on AI-generated visuals

### 2.1 TheoremExplainAgent (Ku et al. 2025, arXiv:2502.19400)

Source: https://arxiv.org/abs/2502.19400 and https://arxiv.org/html/2502.19400 **[reported]**.

- System: planner agent writes a scene plan and storyboard, coding agent writes Manim CE code, executed to render; narration by TTS. Benchmark TheoremExplainBench: 240 theorems, 5 automated metrics.
- Success rate (Table 1): o3-mini 93.8% (82.1% with RAG), GPT-4o 55.0%, Gemini 2.0 Flash 14.6%, Claude 3.5 Sonnet v1 2.1% (14.6% with RAG). These are 2025-vintage models; current ones will do better, so treat the absolute numbers as a floor.
- Failure modes (section 4.3), in the paper's order: Manim code hallucinations were the majority (nonexistent functions, modules, properties, assets, wrong signatures), then LaTeX errors (syntax, special characters), then general coding errors (missing imports, undefined variables, NumPy mistakes). No percentage breakdown given.
- Layout: most videos have minor layout issues (overlapping text, inconsistent sizes, poor positioning). Element Layout score 0.57-0.65 for agents versus 0.73 for human-made Manim videos. Authors call for "improved spatial reasoning and refinement". Chemistry was hardest because complex objects were built from simple primitives.
- Retries matter: for o3-mini success is 0-7% at N=0 retries and 91-96% at N=5 (Table 3). Fix loop capped at N=5.
- RAG over Manim docs was mixed: retrieved snippets often generic, more tokens and time, and lower success for o3-mini (93.8% to 82.1%).
- Cost: o3-mini about $1.16 and 1,680 s per video.
- Not read: the last 20% of the HTML page (WebFetch truncation); the headline claim "multimodal explanations expose deeper reasoning flaws than text" comes from the abstract.

### 2.2 Newer work on LLMs generating Manim or math visuals

| Paper | What it adds | Source |
|---|---|---|
| Code2Video (Chen, Lin, Shou, NUS Show Lab; NeurIPS 2025 DL4C workshop) | Planner, Coder (parallel, "ScopeRefine" repair at line, block, section scope), Critic (a VLM looks at the render; a 6x6 grid of "visual anchor" positions maps LLM placement to fixed Manim coordinates). Claude Opus 4.1 writing code directly: aesthetics 37.8, TeachQuiz 40.0, element layout 47.5, 2.8 min. Full pipeline: aesthetics 87.9, TeachQuiz 86.0, layout 90.6, 13.8 min, 43.1K tokens. Human 3b1b videos: 99.7 and 97.1. TeachQuiz drop when removing a part: planner -41, asset database -30, visual anchors -27, critic -21. ScopeRefine cut one setup from 42.9 to 15.4 min. | https://arxiv.org/abs/2510.01174, https://arxiv.org/html/2510.01174v1 (read the first 100k of 126k characters) |
| ManiBench (arXiv:2603.13251) | Pilot, 12 problems from 3b1b's ManimGL source. Two failure types: syntactic hallucinations (non-existent or deprecated Manim APIs, 145 documented ManimGL-to-CE incompatibilities) and visual-logic drift (animation runs but the maths is wrong or steps missing). Zero-shot executability: Claude-Sonnet-4 and Kimi-K2.5 66.7%, Gemini-2.5-Pro 33.3%. Average coverage 0.17. Alignment and coverage are keyword heuristics, no human evaluation. | https://arxiv.org/html/2603.13251 |
| ManimCode (arXiv:2611.08294) | A trained 4B model that writes, reviews, revises: render success 96.6% (ManimData-test) and 97.0% (ManimBench) versus 52.6% and 82.0% untrained. | https://arxiv.org/abs/2611.08294 |
| OmniManim, "See Before You Code" (arXiv:2605.15585) | Overlap, misalignment and broken continuity "cannot be reliably detected from the code alone", so quality needs render feedback. Explicit visual planning (coarse layout then bounding-box refinement) gave most of the gain. No headline numbers in the abstract. | https://arxiv.org/abs/2605.15585 |
| ALGOGEN (arXiv:2605.12159) | LLM writes a tracker that emits schema-validated JSON traces; a deterministic renderer with style templates produces Manim, TikZ or Three.js. 99.8% success versus 82.5% for end-to-end methods on 200 LeetCode tasks. Closest to our spec-first idea, but for algorithm visualisation. | https://arxiv.org/abs/2605.12159 |
| Raiven (arXiv:2604.10008) | LLM writes a schema-constrained DSL; a compiler emits D3 or VTK.js. 100% compiled, up to 6x faster and cheaper than direct code generation on a 100-task benchmark. Data visualisation, not maths. | https://arxiv.org/abs/2604.10008 |
| ViviDoc (arXiv:2603.27991) | Intermediate spec (State, Render, Transition, Constraint) planned before any code; frames the gain as controllability, no direct reliability metric. | https://arxiv.org/abs/2603.27991 |
| "From Text to Visuals" (arXiv:2503.07429) | LLMs produce math diagrams through SVG; struggle when the input lacks enough textual and visual information. Abstract only, no results read. | https://arxiv.org/abs/2503.07429 |

**Not found:** a head-to-head of schema-constrained JSON versus free code for interactive maths visuals. The spec-first evidence is from adjacent domains (data viz, algorithm traces). Treat "spec beats code" as strongly suggested, not proven for maths.

### 2.3 What makes generation reliable (pattern across the papers)

1. **Limit what the model can say**: schema or DSL, so hallucinated APIs cannot exist (Raiven, ALGOGEN; ManiBench and TheoremExplainAgent for the failures this removes).
2. **Plan before drawing**: removing the planner cost the most in Code2Video (-41 TeachQuiz points).
3. **Reusable assets and a library** beat generating from scratch (Code2Video -30 without its asset database; TheoremExplainAgent RAG over docs was mixed, a curated library is different from retrieved docs **[judgment]**).
4. **Fixed layout anchors** instead of free coordinates (Code2Video -27 without them; TheoremExplainAgent layout scores).
5. **Check after rendering**, because layout defects are invisible in the source (OmniManim, Code2Video critic).
6. **Bounded retries with errors fed back** (TheoremExplainAgent N=5, ScopeRefine).

### 2.4 The reference tutor as local prior art

Source: the earlier map of the reference tutor, section 5 (file since removed).

- `visual` tool: its visual-maker sub-agent (479 lines) writes SVG, rasterises it with `@resvg/resvg-js`, shows the image back to the model, loops until the model is satisfied. Code renders and shows before finishing if the model skipped it. This is the render-and-look loop; static only.
- `demo` tool: its demo-builder sub-agent (257 lines) writes single-file HTML, `run_demo` loads it in headless Chromium for about 2 s, returns console errors, uncaught errors and failed requests, optional probe expression. Max 24 steps, code re-verifies before delivery. Shown in an iframe with `sandbox="allow-scripts"` plus a bridge script (`demo-resize`, `demo-error`).
- Each request writes code from scratch with no component library. That is the pattern Bart's library replaces.
- Reusable: the sandboxed iframe card with the bridge script (about 40 lines per the map), and the headless "load and read errors" verification idea (puppeteer-core or Playwright). Not reusable as the main path: `resvg` (static) and the free-form demo builder.
- Not found in the reference tutor: Manim, TikZ, Excalidraw (the map says so; `@rive-app/react-webgl2` is a dependency nothing imports).

## 3. Agent-facing design

### 3.1 Spec, code, or both

Recommendation: **spec first, code never in the demo, code fallback later as a logged escape hatch.**

| | JSON spec (validated) | Code against our library | Free code (Manim or HTML) |
|---|---|---|---|
| Failure mode | Schema error with a path, repaired in one retry | Wrong prop or API misuse, caught at runtime | Hallucinated APIs, LaTeX errors, layout (section 2) |
| Check | Zod plus semantic checks in ms | Needs execution | Needs render and a visual critic |
| Consistency | Enforced by renderer | Depends on agent discipline | None |
| Latency | One structured-output call | Write plus run | Write, run, fix loop |
| Expressiveness | Only what the library has | High | Unlimited |

The structured-output feature supports this directly (https://platform.claude.com/docs/en/build-with-claude/structured-outputs) **[reported]**:
- Listed as stable on Amazon Bedrock. `messages.parse` with `zodOutputFormat()` returns `parsed_output`. The SDK drops unsupported constraints from the schema it sends and still validates your original Zod schema client-side.
- Not supported in the schema (HTTP 400): recursive schemas, `oneOf` (use `anyOf`), `minimum`/`maximum`/`multipleOf`, `minLength`/`maxLength`, `minItems` other than 0 or 1.
- Grammar compile makes the first request with a new schema slower; compiled grammars are cached 24 hours.
- Consequences for our spec: flat steps (no recursion), numeric ranges enforced in Zod after parsing, a discriminated union expressed as `anyOf`. A very large union may compile slowly: **not measured**. Keep the per-course catalog small (also keeps the prompt small).

Repair loop: validation errors go back to the agent as the tool result, with the JSON path and a message. Cap at 3 to 5 tries (TheoremExplainAgent used 5).

When the escape hatch is built later: a `custom` component rendering agent-written HTML or SVG in the `sandbox="allow-scripts"` iframe from the reference tutor, tested headlessly before delivery, and each use writes a "missing component" record for Bart. That turns each gap into a library task.

### 3.2 Organising libraries per course

Proposed layout **[judgment]**:

```
viz/
  core/            theme tokens, step player, captions, scrub/play controls, KaTeX, expression evaluator,
                   spec base schema, validators, a11y helpers, screenshot checker
  course-calculus/ components/*.tsx  +  registry.ts  +  examples/*.json  +  SOP.md
  course-circuits/ same shape (later)
```

Each component exports one registry entry: `{ type, description, propsSchema (Zod), Component, example (valid JSON), checks[] }`. The registry produces three things automatically: the Zod union the agent must satisfy, a short catalog (name, one-line use, props, one example) for the prompt or a `list_components(course)` tool, and a gallery page for visual QA. The course type selects which registry is loaded, so a calculus session never sees circuit components. One source of truth means the SOP, the validator and the agent's catalog cannot drift apart.

I found no published guidance on how catalog size affects agent accuracy: **[not found]**. Small catalogs are my recommendation on cost and grammar-compile grounds only.

### 3.3 Shared design system (3b1b-like dark theme)

- Colours from Manim's own constants (https://raw.githubusercontent.com/ManimCommunity/manim/main/manim/utils/color/manim_colors.py): BLUE_C `#58C4DD`, TEAL_C `#5CD0B3`, GREEN_C `#83C167`, YELLOW_C `#F7D96F`, RED_C `#FC6255`, MAROON_C `#C55F73`, PURPLE_C `#9A72AC`, ORANGE `#FF862F`, grays A-E `#DDDDDD`, `#BBBBBB`, `#888888`, `#444444`, `#222222`. Manim's default background is BLACK.
- Contrast, computed by me with the WCAG relative-luminance formula **[verified]**. On `#000000` every palette colour is at least 5.3:1 except GRAY_D (2.2:1). On `#1C1C1C`: BLUE_C 8.4, TEAL_C 9.0, GREEN_C 7.9, YELLOW_C 12.3, ORANGE 7.1, RED_C 5.7, MAROON_C 4.3, PURPLE_C 4.4, GRAY_C 4.8, GRAY_D 1.7. So on a lifted `#1C1C1C` background MAROON and PURPLE are under 4.5:1 for text (fine for 3:1 graphics), and GRAY_D is for decorative grid only. Use pure black or near-black for the stage.
- Semantic colour roles, not raw colours, in the spec: `function` = blue, `focus` = yellow, `derived` (secant, tangent) = green, `warning/contrast` = red, `neutral` = gray. The same role keeps the same colour in every scene and course. Stored in `core` tokens, agents may only use role names **[judgment]**.
- Motion tokens: Manim defaults are `run_time` 1.0 s, `rate_func = smooth`, `wait` 1.0 s (`animation.py`, `constants.py`). Use them as the base: `quick` 0.5 s, `normal` 1.0 s, `slow` 2.0 s, parameter sweeps 3-4 s, ease in-out. Never linear except for continuous sweeps **[judgment]**.
- Typography: KaTeX for all maths, one sans-serif for captions. Specific fonts: not researched.

### 3.4 What the SOP should demand of every visual

Split into rules **code checks** (ship as validators) and rules **a reviewer or critic checks** (ship as a checklist and as the VLM critic prompt).

Code-checkable (fail validation, bounce to the agent):
1. Spec validates against the course schema; all referenced ids exist.
2. Every function evaluates to finite numbers on the shown domain, or declares its discontinuities.
3. Every on-screen number comes from an evaluated expression, not typed text. Where the agent states an expectation (`checks.expect`), the renderer recomputes it and fails on mismatch. This matches the repo's "code decides, model phrases" principle in `CLAUDE.md`.
4. Axes have labels; every plotted object has a label or legend entry; label text under a length cap.
5. Steps: at most 1 new idea per step, at most 8 steps, every step has a caption (the captions double as the transcript).
6. Colours are role names only; contrast of each role against the stage meets 3:1 for graphics and 4.5:1 for text (WCAG 1.4.11 requires 3:1 for graphical parts needed to understand content, https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html).
7. Headless screenshot per step: no label bounding boxes overlapping (SVG `getBBox`), nothing clipped outside the viewBox.
8. `alt_text` present.

Reviewer-checked (learning quality):
1. One stated learning goal per visual, in a sentence.
2. Pre-training: new terms are named before use (Mayer's pretraining principle).
3. Segmenting and signaling: one idea per step, the object being discussed is emphasised (Mayer's segmenting and signaling principles). Coherence: no decoration (Mayer's coherence principle). Source for all four: https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf (summary of Mayer; I did not read the book).
4. Prediction before reveal for any non-obvious result: Miller, Lasry, Chu and Mazur (Phys. Rev. ST PER, 2013) report students are about 20% more likely to observe a demonstration correctly when they predict first, whether or not the prediction is right (https://link.aps.org/doi/10.1103/PhysRevSTPER.9.020113). The search summary I read gives that figure as "roughly 20% (23%)"; I did not open the paper, and the Mazur group's own summaries call the effect small to significant. It also fits the product: confidence rating up front plus prediction gives the calibration data.
5. Visual-first, then symbol: show the picture, then the formula that names it **[judgment]**.

Accessibility:
- Contrast as above. WCAG 1.4.11 (graphics 3:1) fetched; the text 4.5:1 rule (1.4.3) is from my own knowledge, not fetched.
- Motion that runs more than 5 s alongside other content needs a pause/stop/hide control (WCAG 2.2.2, Level A, https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html). Our player has play, pause, step and scrub anyway; auto-play for sweeps over 5 s must be stoppable.
- Honour `prefers-reduced-motion: reduce` (https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion): jump to the end state of each step, keep steps, drop tweens.
- Keyboard: arrow keys for step, space for play; keyboard-movable points (Mafs movable points support arrow keys, https://mafs.dev/guides/interaction/movable-points).
- Do not carry meaning by colour alone: also use dash style, label or marker (WCAG 1.4.1, not fetched).
- `alt_text` plus the captions as the text alternative; screen-reader behaviour of Mafs SVG: **[not found]**.

## 4. Recommendation for the pre-calculus demo (one person, about 12 hours)

### 4.1 Stack

- React 19 + TypeScript, **Mafs** for the stage, **KaTeX** for labels and formulas, **mathjs** to evaluate expression strings, **Zod** for the spec, a small **step player** we write (timeline as a pure function of `(spec, stepIndex, t)`, so scrub and reverse come free; Mafs `useStopwatch` gives `time`, `setTime`, `start`, `stop`) **[judgment]**.
- Tweens by hand (`t` to eased value) or Motion (MIT); no GSAP needed.
- mathjs: Apache-2.0, 15.3.0, 4.7M weekly downloads. Its docs say the parser "actively prevents access to JavaScripts internal `eval` and `new Function`", and recommend disabling `import`, `createUnit`, `evaluate`, `parse`, `simplify`, `derivative`, `resolve` and running heavy evaluation in a worker (https://mathjs.org/docs/expressions/security.html). Never `eval` agent strings.
- Agent call: Claude on Bedrock with `messages.parse` + `zodOutputFormat(SceneSpec)` as the repo already does for its grader.
- Repo rule to respect: `package.json` and the lockfile are "ask Teammate A" files per `CLAUDE.md`, so `mafs`, `katex`, `mathjs` need A's yes first. Also decide the folder (for example `src/viz/`) and owner, since the current module map does not cover it.
- Optional, last: one hero clip pre-rendered with Manim (the secant scene above rendered in 4.4 s at 1080p60 locally), stored in S3 and shown by a `video_clip` component. Needs TeX Live including `dvisvgm`; use the official Docker image. Only if everything else is done.

### 4.2 First 11 components (build order, estimated hours are mine, not measured)

| # | Component | Why for pre-calculus | Est. |
|---|---|---|---|
| 0 | Theme tokens + `SceneShell` (stage, captions, play/pause/step/scrub, reduced motion, keyboard) | Everything depends on it | 3.0 h |
| 1 | `Graph2D` (axes, grid, tick labels, axis names; Mafs Cartesian) | Every scene | 1.0 h |
| 2 | `FunctionPlot` (expression, domain, role colour, label, optional hole or asymptote) | Functions and graphs | 1.0 h |
| 3 | `PointOnCurve` (fixed or driven by a parameter, drop lines to axes, label) | Inputs and outputs | 0.5 h |
| 4 | `SecantLine`, `TangentLine`, `SlopeReadout` (computed by the renderer) | Slopes, derivative intuition | 1.5 h |
| 5 | `ParamSlider` + parameter animation | h to 0, a, k; student interaction | 1.0 h |
| 6 | `Formula` (KaTeX, parts that reveal step by step, linked to values) | Notation | 0.5 h |
| 7 | `PredictPrompt` (choices, pauses the timeline, optional confidence, reveal step) | Prediction before reveal | 1.0 h |
| 8 | `FunctionTransform` (shift, stretch, reflect with sliders: a f(b(x-c)) + d) | Core pre-calculus | 1.0 h |
| 9 | `LimitApproach` (graph with hole, value table for x to a from both sides) | Limits intuition | 1.0 h |
| 10 | `RiemannRectangles` (n slider, sum readout) | Sets up integrals, lecture 1 teaser | 0.5 h |
| 11 | `NumberLine` with intervals or inequality | Domain and range | 0.5 h |

Plus spec schema, semantic validator, headless checker and the prompt: about 2 h. Total about 15 h on this list, so the plan needs a cut. Cut order (last first): 11, 10, 8, the headless overlap checker (keep schema and semantic checks), 9. Components 0 to 7 plus schema and validator are the core and fit in about 12 h. Unit circle and trig are the next candidates if there is time **[judgment]**.

### 4.3 Spec shape

Rules for the shape **[judgment]**: flat, no recursion (structured output rejects recursive schemas); every object has an `id`; positions are maths coordinates or semantic placements (`above`, `right`, `end`), never pixels; colours are roles; steps only reference ids; parameters are named and bounded; numbers shown come from expressions.

Zod sketch (types only, not tested):

```ts
const Role = z.enum(["function", "focus", "derived", "contrast", "neutral"]);
const Placement = z.enum(["above", "below", "left", "right", "end"]);
const Label = z.object({ tex: z.string(), at: Placement.optional() });

const Obj = z.discriminatedUnion("type", [
  z.object({ id: z.string(), type: z.literal("function"), expr: z.string(), role: Role, label: Label.optional(),
             domain: z.tuple([z.number(), z.number()]).optional() }),
  z.object({ id: z.string(), type: z.literal("point"), on: z.string(), x: z.string(), role: Role, label: Label.optional() }),
  z.object({ id: z.string(), type: z.literal("secant"), through: z.tuple([z.string(), z.string()]), role: Role }),
  z.object({ id: z.string(), type: z.literal("tangent"), of: z.string(), at: z.string(), role: Role, dashed: z.boolean().optional() }),
  z.object({ id: z.string(), type: z.literal("readout"), tex: z.string(), value: z.string(), digits: z.number().optional() }),
  // ...one entry per course component
]);

const Action = z.discriminatedUnion("do", [
  z.object({ do: z.literal("show"), ids: z.array(z.string()) }),
  z.object({ do: z.literal("emphasize"), ids: z.array(z.string()) }),
  z.object({ do: z.literal("animate"), param: z.string(), to: z.number(), seconds: z.number(), ease: z.enum(["smooth", "linear"]).optional() }),
  z.object({ do: z.literal("predict"), prompt: z.string(), choices: z.array(z.object({ id: z.string(), text: z.string() })),
             answer: z.string(), reveal_in: z.string() }),
]);

const SceneSpec = z.object({
  spec_version: z.literal(1), id: z.string(), course: z.literal("calculus"), title: z.string(), goal: z.string(),
  stage: z.object({ component: z.literal("Graph2D"), x: z.tuple([z.number(), z.number()]), y: z.tuple([z.number(), z.number()]),
                    axis_labels: z.object({ x: z.string(), y: z.string() }) }),
  params: z.record(z.string(), z.object({ value: z.number(), min: z.number(), max: z.number(), label: z.string() })),
  objects: z.array(Obj),
  steps: z.array(z.object({ id: z.string(), caption: z.string(), actions: z.array(Action) })).max(8),
  alt_text: z.string(),
  expect: z.array(z.object({ after_step: z.string(), value: z.string(), approx: z.number(), tol: z.number() })).optional(),
});
```

Notes on the sketch: `z.record` is a problem for structured output (the Anthropic docs say use `z.object()` for fixed keys), so `params` should become an array of `{name, ...}` objects when this goes live. Numeric `min`/`max` on fields are moved into descriptions by the SDK and validated client-side.

### 4.4 Worked example: secant line turning into a tangent as h to 0

Function `f(x) = x^2/4 + 1/2`, point `a = 1`. By hand: `f'(x) = x/2`, so the tangent slope at a = 1 is 0.5, and the secant slope is `(f(1+h) - f(1))/h = 1/2 + h/4`: 1.0 at h = 2, 0.50025 at h = 0.001. (Checked arithmetically; not yet rendered, since the renderer does not exist.)

```json
{
  "spec_version": 1,
  "id": "secant-to-tangent",
  "course": "calculus",
  "title": "From average slope to instantaneous slope",
  "goal": "Understand the slope at one point as the limit of secant slopes as h shrinks to 0.",
  "stage": {
    "component": "Graph2D",
    "x": [-1, 5],
    "y": [-1, 6],
    "axis_labels": { "x": "x", "y": "f(x)" }
  },
  "params": [
    { "name": "h", "value": 2, "min": 0.001, "max": 3, "label": "h" }
  ],
  "objects": [
    { "id": "f", "type": "function", "expr": "x^2/4 + 1/2", "role": "function",
      "label": { "tex": "f(x)=\\tfrac{x^2}{4}+\\tfrac12", "at": "end" } },
    { "id": "P", "type": "point", "on": "f", "x": "1", "role": "focus",
      "label": { "tex": "P=(a,f(a))", "at": "above" } },
    { "id": "Q", "type": "point", "on": "f", "x": "1 + h", "role": "contrast",
      "label": { "tex": "Q=(a+h,f(a+h))", "at": "right" } },
    { "id": "sec", "type": "secant", "through": ["P", "Q"], "role": "derived" },
    { "id": "tan", "type": "tangent", "of": "f", "at": "1", "role": "derived", "dashed": true },
    { "id": "m", "type": "readout",
      "tex": "m_{\\text{secant}}=\\dfrac{f(a+h)-f(a)}{h}",
      "value": "(f(1+h)-f(1))/h", "digits": 3 }
  ],
  "steps": [
    { "id": "s1", "caption": "Here is a curve f. Pick a point P on it.",
      "actions": [ { "do": "show", "ids": ["f", "P"] } ] },
    { "id": "s2", "caption": "Put a second point Q a distance h to the right and draw the line through both.",
      "actions": [ { "do": "show", "ids": ["Q", "sec", "m"] }, { "do": "emphasize", "ids": ["sec"] } ] },
    { "id": "s3", "caption": "Before we move Q: what will the secant slope do as h shrinks to 0?",
      "actions": [ { "do": "predict", "prompt": "As h shrinks toward 0, the secant slope...",
        "choices": [ { "id": "a", "text": "grows without bound" },
                     { "id": "b", "text": "settles near one number" },
                     { "id": "c", "text": "jumps around" } ],
        "answer": "b", "reveal_in": "s5" } ] },
    { "id": "s4", "caption": "Slide Q toward P. Watch the line and the number.",
      "actions": [ { "do": "animate", "param": "h", "to": 0.001, "seconds": 4, "ease": "smooth" } ] },
    { "id": "s5", "caption": "The secant settles onto the tangent. The slope at P is the limit of these secant slopes.",
      "actions": [ { "do": "show", "ids": ["tan"] }, { "do": "emphasize", "ids": ["tan", "m"] } ] }
  ],
  "alt_text": "A parabola opening upward with a point P on it. A second point Q slides toward P along the curve while the line through them rotates until it touches the curve only at P. The slope readout falls from 1.0 toward 0.5.",
  "expect": [ { "after_step": "s4", "value": "(f(1+h)-f(1))/h", "approx": 0.5, "tol": 0.01 } ]
}
```

What the renderer does with it, in order:
1. Zod validation, then semantic checks: ids resolve; `f` finite on `[-1, 5]`; `h` stays in `[0.001, 3]`; `reveal_in` points to a later step; one `predict` per scene at most.
2. `expect` recomputed independently: at step s4, h = 0.001 gives 0.50025, within 0.01 of 0.5, so it passes. A spec that said 0.7 fails with a message like `expect[0]: computed 0.50025, expected 0.7 +/- 0.01`, and that message goes back to the agent.
3. Playback: steps are states, `animate` is a tween of the named parameter, `predict` pauses and records the student's choice (and confidence if asked), the secant and readout are recomputed from `h` every frame.
4. Headless pass: screenshot at the end of each step, run the overlap and clipping checks (section 3.4), and optionally hand the 5 screenshots to a vision model with the SOP checklist (the Code2Video critic pattern).

### 4.5 Risks

- Mafs has had no tagged release since 2024-10-20 (code was pushed 2026-11-05) and carries the React peer-dependency warning. Fallback if it breaks: plain SVG with d3-scale, which our components already abstract behind `Graph2D`.
- Grammar compile time and size for a large union is unmeasured; test the real schema against Bedrock before writing more than four components.
- Label collision avoidance (section 3.4 check 7) is the least certain piece; the papers show layout is where agents fail (section 2). Mitigation: semantic placements only, never coordinates, and `Graph2D` owns label positions.
- Time: the component list is about 15 h at my estimates; the cut order is in 4.2.

## 5. Not found or not verified

- Manim on AWS Lambda or EC2 small/mid: render times and cold-start numbers. Only my laptop measurement exists.
- `MathTex` render time (my LaTeX setup lacked `dvisvgm`).
- Motion Canvas player embedding docs (404); Revideo's docs and LaTeX details beyond the `mathjax-full` dependency.
- JSXGraph: React wrapper, TypeScript types, TeX rendering, built-in secant or tangent helpers.
- Mafs: official React 19 statement, screen-reader behaviour, a real-browser run (only jsdom).
- Head-to-head JSON-spec versus code generation for interactive maths visuals.
- Effect of catalog size on agent accuracy.
- Desmos API and GeoGebra: not evaluated (licence and embedding terms unchecked).
- Remotion's per-render latency on Lambda; whether Remotion renders LaTeX natively.
- Papers' full texts: TheoremExplainAgent last 20% of the HTML, Code2Video last 26k characters; OmniManim, ALGOGEN, Raiven, ManimCode, ViviDoc, 2503.07429 read at abstract level only.
- ArXiv IDs dated 2026 (2603.13251, 2604.10008, 2605.12159, 2605.15585, 2611.08294) were surfaced by web search and each abstract page was then fetched and read; I did not cross-check them against a second index.
