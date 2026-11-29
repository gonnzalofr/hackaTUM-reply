# Decision log

Append-only, newest first. One line of what, one line of why. A new decision goes at the top; a changed decision gets a new entry, never an edit. Entries that stopped holding after the pivot sit in the "Superseded" section at the end. Ids like (S19) are the item numbers in the Saturday tracker, [`discuss/2026-11-28-direction.md`](discuss/2026-11-28-direction.md), and are only a lookup aid. What is true now, by topic, is in [`product/`](product/).

## 2026-11-29 (branding)
- **The branding in `branding/` is settled, and the logo files get the demo-critical fix now: the wordmark and slogan outlined to paths by hand (path constants in `branding/generate.mjs`, no font library dependency), clear space in every logo viewBox (symbol files padded by 8 units), and the animated text mask resting past the wordmark.** Deferred until after submission: `-bg` slide variants, stacked / mono / indigo lockups, favicon.ico and PNG / PWA / social exports, `branding/preview.html`, a usage guide, and dropping the glow on `-light` and small marks (no brand doc calls light variants flat). Why: standalone uses (slides, pitch title, demo video) showed a system font and clipped strokes; the app's view is unchanged. Settles the "to confirm" of 19:20 and 20:15.

## 2026-11-29 18:20
- **The collab copy is retired: all work happens on branches in this repo, as PRs into `main`; the sync, import and issue-mirror workflows and scripts are removed.** Why: the owner's call; everyone now works directly in this repo.

## 2026-11-29 09:00
- **An unknown-idea summary in `lecturerSignals` is listed only when at least `MIN_GROUP = 3` students share it** (was 2); the per-concept count keeps its own `MIN_GROUP` bar. Why: the owner's call (issue #51): idea summaries follow the same minimum group size as every other class-level figure.

## 2026-11-29 07:00
- **Professor statistics are class-level only:** `/api/lectures/:id/readiness` and `/api/lectures/:id/socratic-report` (including `lecturerSignals`) show no student name, ID, per-student row or student quote, and any group, bucket or complement under `MIN_GROUP = 3` students is withheld (`null` / `hidden`) (#55, #74, #76). Why: the teacher sees the class, never an individual student.

## 2026-11-29 06:20
- **In Socratic, "just tell me" and "I don't know" are not reveal exceptions:** the answer is revealed only after 3 follow-ups without a right answer, or when a node's questions are used up, or when a tool result says to explain and move on (the 18:30 rule); code says so in the node directive. **The check-in never asks a past-exam problem verbatim** (code refuses it; the refusal lapses after two attempts so the round cannot stall). **Practice does not pose a bank question the student already met as a card while another is left, and prefers one they have not practised.** Why: the simulated persona sweep (playtests, 2026-11-29) found the early reveal and the repeated question.

## 2026-11-29 03:30 (design, the collaborator): decided, not yet built
These hold for every UI agent; the builds are on unmerged branches for the collaborator's morning review.
- **The student's concept notes live inside the Knowledge page:** a node graph of the student's concepts (dots and plain hairlines, titles only when zoomed in close), where a concept's note opens in a floating side pane; no separate Notes page. Why: one place for the second brain and the map (product vision). Supersedes the audit's `/student/notes` proposal and the design discussion's "your notes panel, map later".
- **Buttons: no large size; the indigo accent at most once per screen, never on repeated per-turn actions (submit, send, next); labels in sentence case, never uppercase mono.** Why: the collaborator's call: indigo was used too often.
- **Entry page: a split layout,** the brand, the orb (looping its idle, corrected and wrong moods; no "confused") and "Prepare to learn." on the left, "Continue as" personas on the right; no top bar on `/`.
- **Sidebar: Home, Knowledge, then courses;** a bigger logo, the theme switch at the top, the account switcher at the bottom (no settings in the MVP), minimal fold chevrons, past courses folded under "Earlier". **Dashboard:** this quartile's course cards plus the collapsed earlier courses; no course colour.
- **Roadmap language:** no star for key concepts; plain words for the completed and current states; a node the tutor adds when the student is stuck appears live with a short reveal.

## 2026-11-29 03:24 (LaTeX rendering, the collaborator)
- **One KaTeX copy, 0.19.1, forced by a pnpm override in `pnpm-workspace.yaml`.** Why: `rehype-katex` 7.0.1 pulled KaTeX 0.16 while the app loaded 0.19's stylesheet, and after KaTeX 0.18 renamed its layout classes (`sizing`, `base`, `strut` -> `katex-*`) the HTML no longer matched the CSS: superscripts full size, limits inline, fractions overlapping. 0.16 was excluded because of GHSA-238p-pmpm-9mq7 (fixed in 0.18.2). `tests/markdown.test.tsx` fails if the two copies diverge again.
- **Diagram labels typeset TeX with KaTeX instead of Temml.** Why: KaTeX's Computer Modern fonts ship with the app, the labels' own face; Temml's MathML needed a system math font, and on Linux the fallback drew a sans face with a tiny floating prime. Supersedes "math in labels through Temml" (2026-11-28 20:30). `temml` stays in `package.json` until the next dependency change.
- **Math is spacious: inline math stays small; a fraction, limit, sum, integral or environment goes on its own display line, and an inline limit stacks its subscript underneath.** The formatting prompt asks for it and `Markdown` enforces it in sentences; answer options and table cells keep the formula on the line in display style (full-size fractions). Why: the collaborator's call; "limits with the subscript to the right" and cramped inline formulas read badly.

## 2026-11-29 03:00
- **The seed adds three courses besides pre-calculus for breadth only: Linear Algebra I (3 lectures, one held 4 days ago), Physics I: Mechanics (2 upcoming) and the past course Mathematical Methods (3 lectures 8–12 weeks ago), each with an approved roadmap, no documents and no foundational questions, plus stored concept notes for Sam and Alex with a few links across courses.** Pre-calculus stays the demo path and is unchanged. No progress is seeded outside pre-calculus (the roadmap state is recomputed from answers on the first turn); past courses show progress through the notes. Why: the collaborator wants the dashboard and sidebar organised by course, with earlier courses folded away, and a knowledge graph that spans courses. Refines the 16:55 "seed one pre-calculus course".

## 2026-11-29 02:05
- **The photo of handwritten work is attached in the chat composer, like any AI chat, in any mode; it shows as an attached image in the student's message; no separate photo area and no confirm step.** Why: the owner's call: it should feel like any AI chat. Supersedes the "this is what I read" confirm step of the photo flow and the Practice-only gate on `POST /sessions/:id/transcribe` ([`agent-harness/practice/`](agent-harness/practice/README.md), section 10).

## 2026-11-29 00:52
- **The tutor's visual card shows the interactive lab only, never a video** (Gonzalo's #58); the pre-rendered Manim clips stay in the Visual Hub (`src/visuals/VisualHub.tsx`, a "Manim clip" view for the pitch), not in the tutor. Confirms the design discussion's 20:58 "no videos" for the tutor and replaces the owner's 00:31 "keep clips and labs"; the 16:55 "no Manim" cut no longer holds for the hub. Why: what #58 built, accepted by the owner at 00:52; no rework before the demo.

## 2026-11-29 00:33
- **The student app shows two modes, Prepare and Practice (the owner's call, about 21:00): the UI groups the stored modes as Prepare = the check-in (`diagnose`), Visual and Socratic, and Practice** (`MODE_GROUPS` in `shared/core.ts`; presentation only, the stored mode stays one of the five ids). Why: the product has two jobs, the pre-lecture preparation and the practice towards the exam. Refines the 13:05 "three modes" line.
- **Visuals are the manifest catalog (`public/visuals/manifest.json`) and the labs in `src/visuals/`; no Mafs, no SceneSpec; diagrams are Pele (Mermaid syntax).** Why: what was built (#46).
- **The Socratic logic lives in `server/socratic/` and is called from `server/agent/modes/socratic/`** (Bart's 18:30 proposal, implemented by #40 and the agent-loop PR). Closes the open item of the 18:30 entry.
- **No prose leak check: answer keys never reach the browser and the prompts forbid saying them** (restates the 21:00 entry for the docs that still described a guard).
- **One-time redaction of this append-only log:** the name of the reference tutor was removed from older entries and from the history in `discuss/` (the owner's rule: it was inspiration only and is never named); meanings are unchanged; two research files that mapped its source code were deleted.

## 2026-11-29 00:11 (design session, the collaborator)
- **The roadmap graph is a persistent column beside the conversation, with a control to hide and show it (remembered per browser); the A/B toggle is gone.** Why: the student should always see where they are in the lecture; below the `md` breakpoint the same map opens from the top bar as a popover.
- **The roadmap looks academic, like the diagrams: labels in Computer Modern (`--pele-font`), measured in that font so boxes fit, square unfilled boxes, ink lines.** Why: one visual language with the diagrams; structure, states and the halo are unchanged.
- **The roadmap is live and interactive: concepts the tutor adds fade and grow in place, edges re-route, the graph pans so the current concept stays in view, state icons pop when a state changes, and the current concept is marked "you are here" (pointer, halo, heavier outline, a line above the graph).** Why: the roadmap must update as the tutor goes deeper so the student always sees where they are; "intuitive". Clicking a concept focuses it, as before.
- **No "Ask something instead"; "I don't know" is always an option and requires the student to say where they get stuck (at least 20 characters and 3 words), sent as `thinking` with `dontKnow: true`; beside a real answer the thinking field is visible and optional ("Why this answer?").** Why: the reasoning gives the tutor everything it needs to find what is unclear, and it stops "I don't know" from being an exit.
- **A reloaded session honours `canContinue` from `GET /api/sessions/:id`, so Continue survives a refresh.** Why: gate-review fix; the client reads the field, the server side is in the core-loop branch.

## 2026-11-29 00:10
- **The check-in round stays the opener of every student lecture session and only routes: unseen or shaky concepts -> Visual from the first such concept; everything holding -> Socratic, never Practice. Its verdicts never skip a concept or mark it mastered.** Why: the owner: know where the student comes from to choose the visual path or go straight to Socratic; and every student answers every foundational question (Socratic, 18:30). Supersedes the 22:00 entry (a "holds" answered right was consolidated and skipped).

## 2026-11-29 00:01
- **Every AI path reads `LLM_MODEL` (Haiku 5.5); `SOCRATIC_MODEL` is removed and `BEDROCK_MODEL` is not used.** Why: one shared client and one setting; supersedes the variable name in the 19:45 entry.

## 2026-11-28 23:48 (design session, the collaborator)
- **Charts are shadcn's chart components (Recharts), the collaborator's call; new dependency `recharts` (3.8.0); colours from `--chart-1` to `--chart-5`.** Why: the owner wants the dashboard charts to be exactly shadcn's chart examples, not hand-drawn SVG. `src/components/ui/chart.tsx` is shadcn's `chart` source with `cn` imported from `@/lib/utils` (the registry file imports the npm package `cn`, which we do not install) and the tooltip, legend and grid on our theme. The chart set is teal, blue, orange, violet, pink in both themes, contrast-checked against the card; concept states keep the state tokens; a bad series is red. Wrappers and rules: `src/components/data/`, the `vitruvian-design` skill ("Data display"). Replaces the plain-SVG `LineChart`, `BarChart` and `Sparkline`.

## 2026-11-28 22:40
- **Bart owns the teacher platform (teacher dashboard and statistics); each page is built by its lane owner, not by the design session, which only set up the design system.** Why: the collaborator's call; Bart wants to build the teacher side and the design system is on main (#50).
- **The student app is the collaborator's (with Claude).** Why: it follows the session layout the collaborator approved.

## 2026-11-28 22:00
- **A check-in verdict of "holds" marks a concept consolidated only when the round asked about it and the answer was right; an inferred or unbacked "holds" starts as introduced (one short confirming question later).** Why: the collaborator's call after both reviewers flagged that inferred verdicts filled the teacher's readiness board without evidence.

## 2026-11-28 21:34 (design session, the collaborator)
- **Two new dependencies: `@dagrejs/dagre` (roadmap graph layout) and `remark-gfm` (Markdown pipe tables).** Why: the roadmap needs a layered layout that works without a browser (so it is testable), and tutor answers use tables.
- **Markdown renders no images and no links from model text:** an image shows as `[image: alt]`, a link as its text. Why: a live `<img>` or `<a>` from model output loads external content (tracking, exfiltration); `tests/markdown.test.tsx` checks it.
- **Status text uses `text-*-foreground`, raw accents are for icons and fills; the danger Button is solid `--destructive` with white text.** Why: raw accents on light surfaces fell to 3.1 to 4.4:1; `scripts/contrast.mjs` now checks status text on cards, the pills and the danger Button in both themes.

## 2026-11-28 21:00 (agent-loop session: how the tutor behaves)
- **Thinking stays on and every tutor call runs at effort `high`, in every mode** (the Socratic side calls in `server/socratic/llm.ts` run at `low` or `medium`). Why: quality first; the latency difference is judged small. Replaces "`effort: low` for interactive turns".
- **The transcript the model sees is append-only: each turn's notes are stored where first sent, and the tutor's reasoning is replayed.** Why: Bedrock rejects replayed reasoning when anything before it changed, which had forced the skeleton to throw all reasoning away.
- **Cap of 6 model calls per turn, with a Continue button when it is hit.** Why: room for a visual turn plus repairs; a confused turn cannot run on.
- **Whole-transcript replay, no compaction; a code-built recap after more than 2 hours away; the student's concept notes from earlier lectures in context, with `read_concept_note`.** Why: sessions are short; the tutor should remember the student across days and lectures. Price is not a concern for the MVP.
- **Concept notes are written after a concept finishes by a separate model call, checked by code; the tutor has no write tool.** Why: the tutor stays on teaching; code keeps notes one concept each and linked.
- **Every lecture session opens with a diagnostic round** (hard questions across the roadmap, a recorded verdict per concept: holds / shaky / unseen) that sets where teaching starts; each concept then opens with one prediction question; **the explanation-before-a-question guard is dropped.** Why: the collaborator's call: "a more fluid and adaptive framework; we cannot just force explanations first."
- **The tutor suggests a mode with a one-click card; the student decides.** Why: fluid, and keeps "the student chooses the mode" (S16, S37) and the Socratic owner's design.
- **Socratic follows its owner's design (#27): misconception-mapped multiple choice graded in code; free-text answers never move a concept's state; no roadmap extension in Socratic.** Why: the Socratic owner's documents win for Socratic; the rest of the loop takes the established design.
- **No prose leak check, no turn-log viewer.** Why: keys never reach the browser and the prompts forbid saying them; a viewer adds nothing for the demo.
- Detail and the per-question record: [`agent-harness/core-loop/`](agent-harness/core-loop/README.md), "Turn behaviour".

## 2026-11-28 20:58 (design session, the collaborator)
- **Transitions are simple and Linear's** (collapsing the sidebar, the mode switch sliding, state icons filling, remedial concepts fading in, graded cards changing in place; routes instant with a short fade). Why: the collaborator's call; nothing elaborate for the demo.
- **Visuals are interactive animations only, no videos** (confirmed for the tutor's card 2026-11-29 00:52; the clips stay in the Visual Hub); the visual stage is dark in both themes; the hub and cards use the app's frame, type and controls. Why: the visuals are for mathematical intuition the student plays with; pre-rendered clips add nothing there. Affects the visual item (Gonzalo): the Manim clips in `public/visuals/` are not used in the app.

## 2026-11-28 20:55 (design session, the collaborator)
- **The design PR moves onto coss** (Base UI primitives, coss toasts), as the 19:45 entry and the `vitruvian-design` skill say; the Radix-based primitives of the first design pass are replaced. **This session's decisions stand over the skill's older rules**: several accents each with one job (19:20), "introduced" yellow and indigo used sparingly (20:15), Pele diagrams in a LaTeX style, the confidence slider and the roadmap graph (20:30, 20:40). The skill is updated to match. Why: the collaborator's call; one design system for every agent that loads the skill.

## 2026-11-28 20:40 (design session, the collaborator)
- **Lecture screen (group C) settled**: roadmap column + tutor conversation; the roadmap graph (a layered graph of the concepts, `src/components/roadmap/`) opens over the page; one question-card family; a lecture not started shows one Start button; errors inline for the MVP, error toasts later. Detail: [`discuss/2026-11-28-design.md`](discuss/2026-11-28-design.md).
- **Confidence is a slider** (six stops 0–100, red to green, arrow keys move one stop, "I don't know"), not a segmented picker. Why: the collaborator's call; better to use and to read.
- **Diagrams look academic (LaTeX/TikZ style)**, not Linear: Computer Modern, ink lines, square unfilled nodes. Why: it is academic material, and that look is more compelling for students and teachers.

## 2026-11-28 20:30 (design session, the collaborator)
- **Diagrams are drawn by [Pele](https://pele.run/)** (Mermaid syntax to themeable SVG, MIT), math in labels through Temml. Why: light, synchronous and styleable with our tokens. New dependencies: `pele`, `temml`.

## 2026-11-28 20:27
- **The tutor is our own; no third-party credit.** The prompts were rewritten from our requirements spec by a writer who never saw the earlier prompts (clean room; measured similarity at most 0.30) and the agent code was reimplemented from its interfaces and tests; the attribution in `NOTICE` is removed and the project stays AGPL-3.0 (S72). Why: the collaborator's decision to own the tutor rather than credit an inspiration.

## 2026-11-28 20:15 (design session, the collaborator)
- **Concept state "introduced" is yellow** (Linear's "in progress"), not indigo; **indigo is used sparingly** (the one primary action per screen, focus, selection). Why: indigo added nothing as a state colour; yellow reads as "seen, not yet shown understood".
- **Navigation: a Linear-style sidebar, no top bar; student dashboard → course page → lecture; teacher courses → lecture tabs; laptop and desktop only.** The **student dashboard** is a bento of Linear-style panels (courses the student is enrolled in, to-dos, nearest deadlines). Why: the collaborator's call; replaces "no course page" and "slim top bar".
- **No command menu; keyboard through a shortcut map** (`?` cheat sheet, direct shortcuts). Why: a ⌘K palette does not fit the app.
- **A knowledge-graph page is a main element of the app** (a force-directed graph of the student's concepts). **Every question and explanation renders LaTeX; diagrams are drawn by Pele** (20:30).
- **Prototypes before pages:** every page is mocked up and approved before it is built; the design session builds the design system first.
- **Proposed by the collaborator: Jaime's branding as settled, open to his improvements; Jaime (branding owner) to confirm** (refines 19:20). Until he does, `branding/README.md` keeps his own status line.

## 2026-11-28 19:45
- **Every AI path uses `BEDROCK_MODEL` with EU Haiku 5.5 (`eu.anthropic.claude-haiku-5-5`) through `AnthropicBedrock`.** Why: the event account denies Mantle and only allows Haiku 5.5; remove the separate `SOCRATIC_MODEL` setting and all Mantle/Opus usage.
- **UI primitives come from coss (coss.com/ui: Base UI primitives installed with the shadcn CLI), not shadcn's Radix set.** Why: the collaborator's call; no primitive was installed yet, so nothing is rewritten, and coss installs through the same CLI and variable names. Replaces "Library: shadcn" (S39). How to use it: the `coss` skill in `.claude/skills/coss/`.
- **The theme is Linear's own tokens, read off linear.app's stylesheets** (dark default and light, Inter Variable with Linear's 510/590 weights and type ramp, its easings), with four changes for contrast and licensing listed in the `vitruvian-design` skill. Why: "replicate Linear's identity"; models without a reference produce generic designs. Settles the design-system's open question on palette and type scale.

## 2026-11-28 19:20 (design session, the collaborator)
- **Proposed by the collaborator: adopt Jaime's branding as the app's identity, the orb mascot included** (logo, wordmark, slogan "Prepare to learn.", palette, type, illustration, orb); **Jaime, the branding owner, to confirm** its status in `branding/`. Why: the collaborator's call for the app; Jaime keeps improving the orb and the logo, and the app loads his files from `branding/` directly, so his improvements reach the app without app changes. Using the orb in the app reverses the S53 cut of an animated mascot (the collaborator's call; the orb itself is Jaime's proposal).
- **The design system is Linear's, rebuilt as ours**: palettes, type, spacing, radii, motion, components and patterns measured from linear.app (research in [`research/`](research/)), shadcn restyled to match. Why: the collaborator's main goal for the design; a measured reference keeps every screen and mode card consistent. Linear's logo, icons and licensed fonts are not copied. Spec: [`design/design-system/`](design/design-system/README.md).
- **Dark by default**, light fully supported. **Several accents like Linear** (indigo brand plus red, green, yellow, orange, blue, teal, each with one job), not indigo only. **Concept states, first pass:** upcoming grey, introduced indigo (changed to yellow at 20:15), struggling coral, consolidated green, drawn with Linear's status-icon geometry.
- **New dependencies** (the collaborator's approval): `inter-ui` (the only Inter build with Linear's `cv01`/`ss03`), `@fontsource-variable/jetbrains-mono`, `motion`, `@number-flow/react`, `radix-ui`, `sonner` (`cmdk` dropped at 20:15 with the command menu).

## 2026-11-28 18:30 (Bart, Socratic owner): Socratic approach decided
- **Socratic runs after the visuals and the introduction, and it is where the gaps are found.** Why: the Socratic questions are what identify the gaps; running Socratic to fill gaps found elsewhere reverses the order. Replaces "visual introduces, Socratic fills the gaps" (S37, 15:30) and "Socratic is not for shaky concepts" (S5, morning).
- **Multiple choice built on the professor's foundational questions, not the reference tutor's free-text.** Why: the lesson must follow the professor's lesson plan; this is a teacher-driven lesson-preparation tool. Every wrong option maps to a professor-approved misconception, which also gives the professor a class-level wrong-answer report. Adopts the design proposed in #27 (17:58 entry). For this mode it departs from "copy its tutoring prompts verbatim" (S11, morning) and from the meeting-note line "Socratic is almost done by replication of the reference tutor" (quoted in the earlier Socratic spec, not in this log). The single-agent design (S45) still holds: how the multiple-choice logic runs inside that loop is open, see below.
- **No free-text Socratic questions: the Socratic mode is multiple choice only** (confirmed by the team, ~21:15). Why: the lesson follows the professor's foundational questions, and grading stays exact code. Replaces the free-text `ask_socratic` the Phase 0 skeleton (#38) ships; #40 adapts it.
- **A wrong answer reveals nothing until the student gets the question right, with two exceptions** (confirmed by the team, ~21:15): (1) explain-and-move-on when a node's follow-ups and the professor's questions are used up; (2) after 3 follow-ups on a foundational question without a right answer (the follow-up budget, `MAX_FOLLOWUPS`), the tutor reveals that question's answer with the professor's explanation from the question bank, then moves on to the next foundational question. Why: the follow-up must still mean something; the explanation and why the first answer was wrong come after the right answer. For the Socratic mode this replaces the reference tutor's "multiple-choice answers reveal the answer".
- **Every student answers every foundational question; no separate ~3-question diagnosis.** Why: the professor wants all students to go through all of them, slightly challenged, without having to learn the whole lesson. A right answer moves on; a wrong one starts adaptive follow-ups. Replaces "a student who knows answers about 3 questions and is done" (14:31).
- **Owner of the Socratic mode: Bart** ([spec](agent-harness/socratic/README.md)). Settles "owner role still to be assigned" in the 17:58 entry.
- **Open, not decided here (closed 2026-11-29: the logic stays in `server/socratic/`, called from `server/agent/modes/socratic/`):** where the code lives and how it plugs into the core loop. Bart's proposal: keep the multiple-choice logic in `server/socratic/` and call it from the core loop's `server/agent/modes/socratic/`. To agree with the core-loop owner, together with the merge order of #37 and the Phase 0 skeleton (#38), which ships the reference tutor's free-text Socratic prompts with an opening probe of about 3 questions.

## 2026-11-28 18:00
- **Model: Claude Haiku 5.5 (`eu.anthropic.claude-haiku-5-5`) through `AnthropicBedrock` on `bedrock-runtime`, for every call.** Why: it is the only Claude model the event's Bedrock account allows (no Sonnet option); replaces "Sonnet for every call" (16:10, 16:55).
- **Practice follows the reference tutor's practice mode** (`pose_exam_problem`, `conclude_problem`, hint ladder, practice doctrine prompts, on the teacher's uploaded past exams and exercises), not the Teach Kai engine. Why: the collaborator's call; it is the mode the reference tutor already does well. Jaime's rewrite of the Practice docs landed in #26 (issue [`gonnzalofr/hackaTUM-reply#23`](https://github.com/gonnzalofr/hackaTUM-reply/issues/23), mirrored from collab issue #12).

## 2026-11-28 17:58 (upstream, #27): Socratic mode, multiple-choice follow-ups with guardrails in code

Proposed in PR #27; not yet adopted as the design of the Socratic mode (open question in [`agent-harness/socratic/`](agent-harness/socratic/README.md)).

- **The Socratic element lives in multiple-choice design.** Every wrong option maps to a known misconception; a generated follow-up attacks the one the student picked. Professor-approved foundational questions (anchor + twins) are the same for every student, which makes a class-level wrong-answer report possible. Module: `server/socratic/`, separate from the Teach Kai engine.
- **Code decides, AI only scores, judges, solves blind and phrases.** Each generated follow-up passes structure, student-fit, repeat and digression checks in code, then an AI judge (knows the student) and a blind solver (no answer key) in parallel. At most 2 regenerations, then the first unused professor question, then "explain and move on". AI failures fail closed.
- **Engagement from accuracy only** (team decision): recency-weighted share of correct answers, 85% sweet spot, frustration below, boredom above. Emotion or microexpression cues were judged unreliable.
- **"Explain my thinking"** after a wrong answer: optional, nudged after 2 wrong in a row; diagnosis against known misconceptions with verified quotes; leak-checked reply; unknown misconceptions go to the lecturer report.
- **Model:** Claude Haiku 5.5 (`eu.anthropic.claude-haiku-5-5`, `AnthropicBedrock`, `SOCRATIC_MODEL`; superseded 2026-11-29 00:01: only `LLM_MODEL` exists), as for the Practice mode.
- **Preliminary thresholds and open questions:** `docs/socratic-to-revise.md`. Owner role still to be assigned.

## 2026-11-28 17:41 (upstream, Gonzalo): Visual + Interactive pre-lecture studio

- **Added the Visual + Interactive track** (`visuals/`, `public/visuals/`, `src/visuals/`, `docs/agent-harness/visual/cookbook.md`): 7 pre-rendered Manim Community clips (3Blue1Brown-inspired style, Computer Modern typography) paired with 7 interactive 2D/3D browser labs (including step-by-step component isolation and 3D rotation) and a headless prototype CLI (`visuals/render_template.py`) for 14 parameterized templates.
- **(Superseded: the prototype tabs are gone; the app opens on the role start page.) Default `/` tab stays `Teach Kai (Socratic)`** so the pinned demo journey remains the landing view; `#visuals` (or the header tab toggle) switches to the Pre-Lecture Visual Studio with browser back/forward support.
- **Dynamic template rendering stays CLI-only for now:** `visuals/render_template.py` writes to `public/visuals/generated/` for local preview and is not yet wired to `server/`; serving dynamic renders in production is a follow-up once hosting/S3 lands.

## 2026-11-28 17:36 (upstream, a collaborator): Practice follows the reference tutor

- **Practice is the `practice` mode of the single tutor agent** (`server/agent/modes/practice/`), following the reference tutor's practice mode, not the Teach Kai engine (`server/assess.ts` guardrails, keyword grader, `selectNext`). Source: [issue #23](https://github.com/gonnzalofr/hackaTUM-reply/issues/23). Spec: [`docs/agent-harness/practice/README.md`](agent-harness/practice/README.md).
- **Content:** the teacher's uploaded past exams and exercises; questions are taken from the PDF, never generated. **Method:** `pose_exam_problem` / `conclude_problem`, one active problem, the hint ladder, the reference tutor's practice doctrine adapted.
- **For the new agent only, this departs from what `CLAUDE.md` describes for today's Teach Kai app:** always live Bedrock with no canned or offline replies (a scripted fake model only in unit tests), instead of `DEMO_MODE` offline grading; **Claude Haiku 5.5** (`eu.anthropic.claude-haiku-5-5` via `AnthropicBedrock`; issue #23 states it is the only Claude model the event account allows) instead of Opus via Mantle; progress in the database (core `sessions` and `answers` tables) instead of `localStorage`. `CLAUDE.md` is updated when the new agent replaces the app.
- **Demo:** one real pre-calculus past exam, pre-seeded.
- **Clarified by the Practice owner:** photo of handwritten work is in scope as an optional input; the model always commits its own solution, and an uploaded teacher solution wins; the hand-over to the visual and Socratic modes belongs to those modes. Still open: six hint rungs or three; Practice raising `flag_struggle` as its hand-over signal was **proposed**; settled later: there is no such tool, the core computes the struggle signal in code and Practice suggests a mode with `suggest_mode`.

## 2026-11-28 17:30
- **Bedrock probe: Mantle is denied for the team, and on `bedrock-runtime` only `eu.anthropic.claude-haiku-5-5` works** (Sonnet 5.5, Opus 5.5, Sonnet 4.6/4.5 and Haiku 4.5 are explicitly denied by the event policy). Why it matters: "Sonnet for every call" cannot be met on Reply's account. **Model and client: OPEN, the collaborator to decide**; interim: `AnthropicBedrock` + Haiku 5.5. Detail: [phase 0](phases/phase-0-foundation/README.md).
- **Gonzalo owns visual** (S51, 16:10: "Gonzalo on visuals"). Why: confirms the 15:50 "to confirm".

## 2026-11-28 17:20 (upstream, Gonzalo)
- **The app is called Vitruvian, matching the project registered on the hackathon platform** (Gonzalo; hackaTUM-reply #21). The prototype's progress key is `vitruvian:learner:v2`, falling back to `socrates:learner:v2`.

## 2026-11-28 17:05
- **The knowledge base is owned by the collaborator, with Claude** (S54; not Gonzalo or Jaime). Why: the collaborator's call.
- **The app's name stays Vitruvian** (Bart's rename to Socrates reverted). Why: owner's decision.

## 2026-11-28 17:02 (upstream, Gonzalo)
- **Student knowledge graph groundwork on the Teach Kai prototype** (hackaTUM-reply #18): a two-layer graph (`PublicKnowledgeGraph` + derived `StudentKnowledgeGraph`) behind `GET /api/graph`, 4 node kinds and 7 typed edges, GAD domain graph in `src/mocks/graph.ts` (server-only). Why: per-claim granularity, remembered misconceptions, prerequisite diagnosis. How it carries into Vitruvian's knowledge base (owned by the collaborator since 17:05; pre-calculus, concept notes in Postgres) is open.

## 2026-11-28 16:55
- **Hosting: one EC2 t3.medium, Docker Compose (Caddy, app, Postgres 16), HTTPS on sslip.io** (S53). Why: valid TLS without buying a domain, dev and prod identical, no RDS or VPC time sink.
- **Postgres on the same EC2 through Drizzle** (S53). Why: multi-user app plus a concurrent persona swarm; relational domain; row locks enforce one running turn per session.
- **Concept notes live as markdown in Postgres, with `.md` export** (S53; replaces files as the store from S14/S15). Why: one source of truth, unique slugs enforced by the database, notes stay markdown for the model.
- **The session stores its mode; a marker message is added on a switch** (S53). Why: students switch modes both ways, so the mode cannot be inferred from the transcript as the reference tutor does.
- **Mode folders, contracts split per mode, `pnpm mode:repl`** (S53). Why: four people work in parallel without editing each other's files; a single contracts file is the main merge-conflict source.
- **Live Bedrock in the app; a scripted fake model only in unit tests; `pnpm test:live` for a live smoke check** (S53; refines the no-canned-replies rule). Why: CI must be fast and deterministic and must be able to test guards that a live model will not trigger on demand.
- **Four persona-test hooks are built now** (S53). Why: the simulated-student sweep then takes under an hour on Sunday.
- **Scope cuts:** one-click role switch instead of login; no knowledge-graph dedup or deep zoom; no Manim (superseded 2026-11-29: the clips ship), no animated mascot, no label-overlap checker; 6 core visual components; seed one pre-calculus course (S53, consultation §8). Why: the full list is a three-week build for 17 hours.
- **Sonnet for every call; Haiku only for a chore proven slow** (S53). Why: the collaborator's rule (S46); Gemini's wish for Haiku on side calls stays conditional on measurement.
- **Deadline pings are a static "lecture in N h" badge: assumed, the collaborator to confirm** (S53; the collaborator asked for pings in S34). Why: pings add infrastructure for no demo value.
- **AWS: team account, region `eu-west-1`** (S53). Why: the event's accounts only work there. Programmatic keys are still needed; the console password does not work for the SDK.

## 2026-11-28 16:10
- **Plan before building: no skeleton until structure, hosting and agents are planned** (S43). Why: the skeleton had started before those were discussed.
- **One server, everything hosted by us** (S44). Why: it is a web app and a hackathon requirement.
- **One cloud agent, steered by prompts per mode, the reference tutor's way** (S45); a phase "core agent loop and tools" sets it up and mode owners add tools with SOPs. Why: separate specialised agents would multiply what can break.
- **Sonnet by default for every call** (S46). Why: no reason recorded beyond the collaborator's call.
- **Roadmap in two steps:** a simple roadmap the AI and the lecturer agree, then a student-dependent one (S47). Why: keep it simple and close to the reference tutor.
- **No canned AI replies during development; real Bedrock** (S48; replaces the old `DEMO_MODE`). Why: real behaviour is what we ship.
- **A test framework of many Haiku agents with different student profiles runs after development** (S49). Why: finds errors, visuals included, that four people will not find by hand.
- **Modular design so parts are built and tested without breaking others** (S50). Why: parallel and sequential work, speed and simplicity.
- **Docs: few general docs; one folder per part and one subfolder per item** (S52). Why: every decision must reach the agents that read the repo.

## 2026-11-28 15:50
- **Owners:** the collaborator: design system, AWS hosting and deploy, core loop, pre-lecture roadmap; Gonzalo visual and interactive (to confirm); Bart Socratic, marketing lead, app structure, decision making, problem and pain; Jaime practice and demo video; knowledge base was Gonzalo (to confirm, Jaime also working on it; moved to the collaborator later, see the top entry). Unassigned: teacher platform, student app, roadmap co-design UI, mascot. Why: the collaborator's call on the whiteboard split.

## 2026-11-28 15:40
- **Bart and Tomé are the same person; the team is four** (S41). Why: hack.tum.de allows 2 to 4 members.
- **Two synced repos:** the collaborator works in `hackaTUM-reply-collab`, Bart and Jaime in `gonnzalofr/hackaTUM-reply` (S42). Why: an outside collaborator must not appear as a contributor, so a bot opens the PRs.

## 2026-11-28 15:30
- **Web app hosted on AWS; Vite + React + TypeScript with Hono, Zod, pnpm** (S32; replaces Electron-only). Why: hosting on AWS is a hackathon requirement.
- **PR-only workflow with CI rules; teammates new to GitHub are guided** (S33). Why: clean merges across four people.
- **Teacher platform:** create course, upload per lecture, set dates, AI-drafted roadmap the teacher edits and approves, readiness overview; several courses per teacher; the teacher must fully agree the roadmap every student gets (S34). Why: the teacher owns what students prepare.
- **Pre-lecture roadmaps are per lecture and independent, no chain** (S35). Why: each covers its lecture's concepts plus the intuition a student may lack.
- **Concept links to sources stay minimal and non-intrusive** (S36). Why: exactness across input types is hard to control.
- **The student chooses the explanation mode;** visual introduces, Socratic fills the gaps (S37). Why: the collaborator's model of the learning flow.

## 2026-11-28 14:55 (pivot)
- **Product for universities, used by individual teachers; focus on pre-lecture preparation and practice towards exams** (S21). Why: Reply's table liked it; it stays close to what the reference tutor already does.
- **Teacher portal: the teacher uploads all content and sets lecture deadlines; students no longer upload** (S22; supersedes S7). Why: the teacher defines what the lecture needs.
- **The student starts from the teacher's high-level roadmap; it adapts to neighbouring concepts when the tutor sees the student cannot follow** (S23). Why: students skip the obvious and finish in a few steps.
- **Goal: be prepared for the lecture and understand it intuitively; understanding is the core** (S24).
- **Visuals are core: Manim-style simulation and video structure inspired by 3Blue1Brown, built from base components, with a library per course** (S25). Why: speed, and control of look and quality through a standard agents follow.
- **Demo course: pre-calculus introduction before a first calculus lecture** (S26). Why: easy for judges to follow and graphical.
- **The agent harness is the hardest part; models come through Reply's credentials** (S27).
- **The collaborator and Claude build the skeleton before the teammates start** (S28). Why: the parts are then built in parallel and in sequence on one base.
- **Docs per part, work in phases and lanes, a roles file to tag owners on issues** (S29).
- **Later, not MVP:** a free mode where students upload their own content and connect subjects (S31).

## 2026-11-28 14:31 (meeting notes, Spanish; the collaborator's chat statements win on conflict)
- **Socratic sessions have no time limit;** the only limit is not re-reviewing what a student already masters. A student who knows answers about 3 questions and is done; the student can ask for a higher or lower level.
- **Design: Linear.app reference, futuristic, minimal, spacious, dark and light; the generic cream colour is rejected.** Why: models without a reference produce generic designs. Mascot later; three dots while thinking.
- **Demo entry: one start page with a Teacher and a Student button, no credentials.**
- **Teacher marks key concepts to prioritise;** the AI suggests a structure that is later expanded into smaller concepts per student.
- **Demo and video use precomputed, practised examples in a folder.** Marketing follows the product: design and development first, then demo and video, then pitch.

## 2026-11-28 13:05
- **Fully open source, AGPL-3.0** (S13). Why: copying a reference tutor's AGPL prompts would have made the app a derivative; the app stays AGPL-3.0 (the prompts were rewritten clean-room at 20:27).
- **Notes are concept-based, one concept per note, linked to container objects (lecture, chapter, course); no content repeated across notes** (S15). Why: richness comes from connections, not from big notes.
- **The user chooses the mode; three modes: explain, Socratic, practice** (S16).
- **The Prove It / Teach Kai build in the repo is replaced** (S18). Why: it was a proof of idea.
- **Exams: only past exams the teacher provides; no generated exam-style questions; exam questions are not graph objects** (S19). Why: generated questions are not controllable in the time we have.
- **No managing agent: the AI does not track exams or pressure** (S20). Superseded in part by the pivot (teachers now set deadlines).

## 2026-11-28 morning
- **Do not fork the reference tutor: distil its principles, rebuild from scratch, copy its tutoring prompts verbatim** (S11; the Electron part was replaced at 15:30; superseded by 20:27: the prompts were rewritten clean-room). Why: fix and simplify what it does badly.
- **Socratic is not for shaky concepts; it comes once concepts are understood separately** (S5; superseded by 18:30). Why: Socratic builds connected knowledge; it cannot teach what was never understood.
- **UI/UX and graphical representation are where we score** (S10). Why: more intuitive than the reference tutor.

## Open

- **Rules to confirm with the organisers:** AI-assistance policy, whether code written before the event is allowed, repo visibility, and the exact submission format and deadline.

## Superseded (entries of the Teach Kai builds and the pre-pivot plans)

The pivot replaced these. They stay as history, copied from `main` as they stood. Only the kickoff rules at the end still hold: win the Reply prize, simulated testers are always labelled and kept apart from real ones, all text in English.

### 2026-11-28: renamed to Socrates (superseded)

- *Superseded by the 17:20 entry "The app is called Vitruvian, matching the project registered on the hackathon platform" above.*
- **The app is called "Socrates"** (replaces "Vitruvian"). Teach Kai stays the concept; Kai stays the classmate's name. The entry below keeps "Vitruvian" as history.

### 2026-11-28: renamed to Vitruvian

- **The app is called "Vitruvian"**, matching the project registered on the hackathon platform. Teach Kai stays the concept; Kai stays the classmate's name. Earlier entries keep the old name "Prove It" as history.

### 2026-11-28: reframe as "Teach Kai"

- **The student teaches a confidently wrong AI classmate (Kai) instead of being examined by an AI.** Why: an "AI examiner that asks Socratic questions" is the obvious entry in this track, and creativity is 40% of the score. Learning by teaching (the protégé effect) is better supported as a learning method and fits both Reply taglines word for word: the student has to *show their reasoning*, and the AI *never takes over the thinking* because Kai doesn't know the answer.
- **The engine stays.** Key claims, guardrails in code, the offline fallback and adaptation are unchanged in spirit. Each question gains Kai's `opening` and a `planted` misconception; the misconception gains a `correction` (revealed only when earned) and a Kai-voice `probe`. Code now also decides Kai's belief status and puts "Kai doubles down" ahead of missing claims.
- **Product name stays "Prove It"** for now; renaming (e.g. "Teach Kai") is open. (Superseded above: renamed to Vitruvian, then Socrates, then back to Vitruvian.)
- Proposed in PR `reframe/teach-kai`; the team confirms or reverts before registration closes.

### 2026-11-27: product (team on site)

- **We build "Prove It"** as scaffolded in #3: the problem, target learner, demo journey and stack in `README.md` and `CLAUDE.md`. The teammates on site are engineering it and have the most information, so their direction stands; the brainstorm framework from #4 (`docs/path-analysis.md`) was removed.

### 2026-11-27: kickoff alignment (a collaborator)

- **Goal: win the Reply prize.** A bold, specific idea and one complete, polished flow, with a narrow scope. Creativity carries 40% of the score.
- **Testing:** anyone we can find at the venue, plus **AI agents simulating different user profiles** for wider coverage. Simulated results are always labelled as simulated and kept apart from observed ones, because the brief asks us to "distinguish benefits you expect from effects you have actually observed" ([`marketing/playtests/README.md`](marketing/playtests/README.md)).
- **Level 3: one bonus that fits the idea,** started only once the core flow works end to end.
- **Language:** all docs, code and commits in English.
