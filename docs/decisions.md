# Decision log

Newest first. One entry per decision: what, why, and who decided. Open questions are at the bottom until they are decided.

## 2026-11-28: Socratic mode, multiple-choice follow-ups with guardrails in code (proposed in PR #27)

- **The Socratic element lives in multiple-choice design.** Every wrong option maps to a known misconception; a generated follow-up attacks the one the student picked. Professor-approved foundational questions (anchor + twins) are the same for every student, which makes a class-level wrong-answer report possible. Module: `server/socratic/`, separate from the Teach Kai engine.
- **Code decides, AI only scores, judges, solves blind and phrases.** Each generated follow-up passes structure, student-fit, repeat and digression checks in code, then an AI judge (knows the student) and a blind solver (no answer key) in parallel. At most 2 regenerations, then the first unused professor question, then "explain and move on". AI failures fail closed.
- **Engagement from accuracy only** (team decision): recency-weighted share of correct answers, 85% sweet spot, frustration below, boredom above. Emotion or microexpression cues were judged unreliable.
- **"Explain my thinking"** after a wrong answer: optional, nudged after 2 wrong in a row; diagnosis against known misconceptions with verified quotes; leak-checked reply; unknown misconceptions go to the lecturer report.
- **Model:** Claude Haiku 5.5 (`eu.anthropic.claude-haiku-5-5`, `AnthropicBedrock`, `SOCRATIC_MODEL`), as for the Practice mode.
- **Preliminary thresholds and open questions:** `docs/socratic-to-revise.md`. Owner role still to be assigned.

## 2026-11-28: Visual + Interactive pre-lecture studio (Gonzalo)

- **Added the Visual + Interactive track** (`visuals/`, `public/visuals/`, `src/visuals/`, `docs/visual-cookbook.md`): 7 pre-rendered Manim Community clips (3Blue1Brown-inspired style, Computer Modern typography) paired with 7 interactive 2D/3D browser labs (including step-by-step component isolation and 3D rotation) and a headless prototype CLI (`visuals/render_template.py`) for 14 parameterized templates.
- **Default `/` tab stays `Teach Kai (Socratic)`** so the pinned demo journey remains the landing view; `#visuals` (or the header tab toggle) switches to the Pre-Lecture Visual Studio with browser back/forward support.
- **Dynamic template rendering stays CLI-only for now:** `visuals/render_template.py` writes to `public/visuals/generated/` for local preview and is not yet wired to `server/`; serving dynamic renders in production is a follow-up once hosting/S3 lands.

## 2026-11-28: Practice follows LearnHarness (decided by a collaborator)

- **Practice is the `practice` mode of the single tutor agent** (`server/agent/modes/practice/`), following LearnHarness's practice mode, not the Teach Kai engine (`server/assess.ts` guardrails, keyword grader, `selectNext`). Source: [issue #23](https://github.com/gonnzalofr/hackaTUM-reply/issues/23). Spec: [`docs/agent-harness/practice/README.md`](agent-harness/practice/README.md).
- **Content:** the teacher's uploaded past exams and exercises; questions are taken from the PDF, never generated. **Method:** `pose_exam_problem` / `conclude_problem`, one active problem, the hint ladder, the LearnHarness practice doctrine adapted.
- **For the new agent only, this departs from what `CLAUDE.md` describes for today's Teach Kai app:** always live Bedrock with no canned or offline replies (a scripted fake model only in unit tests), instead of `DEMO_MODE` offline grading; **Claude Haiku 5.5** (`eu.anthropic.claude-haiku-5-5` via `AnthropicBedrock`; issue #23 states it is the only Claude model the event account allows) instead of Opus via Mantle; progress in the database (core `sessions` and `answers` tables) instead of `localStorage`. `CLAUDE.md` is updated when the new agent replaces the app.
- **Demo:** one real pre-calculus past exam, pre-seeded.
- **Clarified by the Practice owner:** photo of handwritten work is in scope as an optional input; the model always commits its own solution, and an uploaded teacher solution wins; the hand-over to the visual and Socratic modes belongs to those modes. Still open: six hint rungs or three; Practice raising `flag_struggle` as its hand-over signal is **proposed**, pending the core loop's choice (it is still an open question there).

## 2026-11-28: name is Vitruvian (decided by Gonzalo)

- **The app is called "Vitruvian"**, matching the project registered on the hackathon platform. This reverts the Socrates rename from PR #10 (and covers what collab PR #6 tried to do). The learner progress key is `vitruvian:learner:v2`; `load()` falls back to `socrates:learner:v2` so progress saved under the Socrates name isn't lost. Teach Kai stays the concept; Kai stays the classmate's name.

## 2026-11-28: student knowledge graph (groundwork)

- **Model the learner as a two-layer Student Knowledge Graph (`PublicKnowledgeGraph` + derived `StudentKnowledgeGraph`) backed by `GET /api/graph`.** Why: flat topic averages and last-round-only `misconceptionIds` lose per-claim reasoning granularity, forget unresolved misconceptions across rounds, and cannot diagnose missing prerequisites. Deriving the student overlay purely from `LearnerState.attempts` keeps `localStorage` small and avoids sync drift.
- **Structure:** 4 node kinds (`concept` with 2-level `topic` → `subconcept`, `claim`, `misconception`, `question`) and 7 typed edges (`part_of`, `prerequisite_of`, `contradicts`, `assesses`, `plants`, `detects`, `targets`). Question-binding edges and primary contradictions are auto-derived from `src/mocks/questions.ts`. `AttemptRecord` gains optional `claimOutcomes`, `plantedBelief.finalStatus`, and `finalMisconceptionIds` (preserving backward compatibility with existing attempts and `POST /api/assess`).
- **Leak boundary:** `src/mocks/graph.ts` is server-only like `src/mocks/questions.ts`. `PublicKnowledgeGraph` omits all `KeyClaim.text`, `Misconception.text`, `Misconception.correction`, probes, and keywords so hidden ("detects") misconception traps are never exposed in the network tab.
- **Scope:** Proposed in PR #18 (`knowledge-graph`) as groundwork; `App.tsx` still uses `selectNext` until wired in via the follow-up task in `TASKS.md`.

## 2026-11-28: renamed to Socrates (superseded)

- *Superseded by "name is Vitruvian (decided by Gonzalo)" above.*
- **The app is called "Socrates"** (replaces "Vitruvian"). Teach Kai stays the concept; Kai stays the classmate's name. The entry below keeps "Vitruvian" as history.

## 2026-11-28: renamed to Vitruvian

- **The app is called "Vitruvian"**, matching the project registered on the hackathon platform. Teach Kai stays the concept; Kai stays the classmate's name. Earlier entries keep the old name "Prove It" as history.

## 2026-11-28: reframe as "Teach Kai"

- **The student teaches a confidently wrong AI classmate (Kai) instead of being examined by an AI.** Why: an "AI examiner that asks Socratic questions" is the obvious entry in this track, and creativity is 40% of the score. Learning by teaching (the protégé effect) is better supported as a learning method and fits both Reply taglines word for word: the student has to *show their reasoning*, and the AI *never takes over the thinking* because Kai doesn't know the answer.
- **The engine stays.** Key claims, guardrails in code, the offline fallback and adaptation are unchanged in spirit. Each question gains Kai's `opening` and a `planted` misconception; the misconception gains a `correction` (revealed only when earned) and a Kai-voice `probe`. Code now also decides Kai's belief status and puts "Kai doubles down" ahead of missing claims.
- **Product name stays "Prove It"** for now; renaming (e.g. "Teach Kai") is open. (Superseded above: renamed to Vitruvian, then Socrates, then back to Vitruvian.)
- Proposed in PR `reframe/teach-kai`; the team confirms or reverts before registration closes.

## 2026-11-27: product (team on site)

- **We build "Prove It"** as scaffolded in #3: the problem, target learner, demo journey and stack in `README.md` and `CLAUDE.md`. The teammates on site are engineering it and have the most information, so their direction stands; the brainstorm framework from #4 (`docs/path-analysis.md`) was removed.

## 2026-11-27: kickoff alignment (a collaborator)

- **Goal: win the Reply prize.** A bold, specific idea and one complete, polished flow, with a narrow scope. Creativity carries 40% of the score.
- **Testing:** anyone we can find at the venue, plus **AI agents simulating different user profiles** for wider coverage. Simulated results are always labelled as simulated and kept apart from observed ones, because the brief asks us to "distinguish benefits you expect from effects you have actually observed" ([`playtests.md`](playtests.md)).
- **Level 3: one bonus that fits the idea,** started only once the core flow works end to end.
- **Language:** all docs, code and commits in English.

## Open

- **Who takes which role** ([`roles.md`](roles.md)).
- **Rules to confirm with organisers:** AI-assistance policy, whether code written before the event is allowed, repo visibility, and the exact submission format and deadline (also in `TASKS.md` → Blockers).
