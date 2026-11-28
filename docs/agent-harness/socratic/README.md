# Socratic mode

Owner: Bart. Mode id `socratic`. Multiple-choice logic today: [`server/socratic/`](../../../server/socratic/). Loop, tools and `ModeModule`: [core-loop](../core-loop/README.md).

## Purpose
After the visual introduction, find each student's gaps in the lecture's prerequisites with **multiple-choice questions built on the professor's foundational questions**, and close them with short, targeted follow-ups. It covers the professor's lesson plan only, not exploring beyond it.

## Settled (Bart, 2026-11-28 18:30; see [decisions](../../decisions.md))
- **Order: Socratic runs after the visuals and the introduction, and it is where the gaps are found.** It does not "fill gaps" found elsewhere; its questions are what identify them. (Replaces "visual introduces, Socratic fills the gaps" (S37) and "Socratic is not for shaky concepts" (S5).)
- **Approach: multiple choice, not LearnHarness free-text.** The lesson must follow the professor's lesson plan, so the questions come from the professor's foundational questions. This is a teacher-driven lesson-preparation tool.
  - Every wrong option maps to a misconception the professor approved.
  - A wrong answer starts follow-ups that attack the misconception the student picked.
  - The professor gets a class-level wrong-answer report.
- **Opening: every student answers every foundational question.** The professor wants all students to go through all of them, so there is no separate ~3-question diagnosis. Students should be slightly challenged, but they don't need to learn the whole lesson. A right answer moves on to the next foundational question; a wrong one starts the adaptive follow-ups. (Replaces "a student who knows answers about 3 questions and is done".)
- **Code decides, AI only scores, judges, solves blind and phrases** (#27). Each generated follow-up passes code checks (structure, student fit, repeats, digression), then an AI judge that knows the student and a blind solver without the answer key. At most 2 regenerations, then an unused professor question, then explain and move on. AI failures fail closed.
- **Adaptivity from accuracy only.** Engagement is a recency-weighted share of correct answers (85% sweet spot). The difficulty target (1–10) moves by the student's state after every answer and resets per concept (#36).
- **"Explain my thinking"** after a wrong answer: optional, nudged after 2 wrong in a row. The diagnosis redirects the next question; misconceptions not on the professor's list go to the lecturer report.
- **After a right answer** following a wrong one, a short formal explanation of why the first answer was wrong.
- **Model:** the same model as the other modes (Claude Haiku 5.5 via `AnthropicBedrock`), with its own env var `SOCRATIC_MODEL`.

Preliminary thresholds and their open questions: [`docs/socratic-to-revise.md`](../../socratic-to-revise.md). Evidence behind the method: [`docs/research/socratic/`](../../research/socratic/README.md) (start with `summary.md`).

## What exists
| Piece | File | PR |
|---|---|---|
| Engagement (frustrated / sweet spot / bored) | `engagement.ts` | #27 |
| Digression score | `digression.ts` | #27 |
| Follow-up checks, regeneration, professor pool | `followup.ts` | #27 |
| "Explain my thinking" | `explain.ts` | #27 |
| Bedrock calls (drift, judge, solver, diagnosis, generator) | `llm.ts` | #27, #36 (open) |
| Lesson-plan format | `lesson.ts` | #27 |
| Follow-up generator (bank + live) | `generator.ts` | #36 (open) |
| 1–10 difficulty target | `difficulty.ts` | #36 (open) |
| Example content (placeholder) | `examples/` | #27, #36 (open) |

## Interface with the core loop
- Folders from the core loop (`docs/roles.md`, Phase 0 skeleton #38): `server/agent/modes/socratic/` (prompts, tools), `shared/modes/socratic.ts`, `src/features/socratic/` (card).
- **Proposed (Bart):** keep the multiple-choice logic in `server/socratic/` and call it from `server/agent/modes/socratic/`: an `ask_socratic`-style tool serves the next multiple-choice question and takes the student's pick, and a `SocraticCard` in `TOOL_CARD_RENDERERS` shows it. To agree with the core-loop owner.
- Code guards that apply here: one question per turn; no answer key, `whyWrong`, explanation or misconception ids sent to the client before the student answers; leak check on every reply.

## Next tasks
1. Content: build the foundational questions, misconceptions and follow-ups from the **precalculus material** Bart is providing (the integration example is a placeholder).
2. Session loop: foundational question → right/wrong → engagement and difficulty → explain / follow-up → twin → next concept.
3. A terminal script to play a student through a lesson, then live runs against Bedrock.
4. Test with a strong and a struggling student; note results here.

## Open questions
- **Where the code lives and how it plugs into the core loop** (proposal above), with the core-loop owner. #38 ships LearnHarness free-text Socratic prompts with an opening probe of about 3 questions; that and the decisions here need one design and a merge order.
- Meeting notes: in per-user question testing, "approach 3 didn't work well and approach 1 gave poor results". Bart to say which approaches those were.
- How the student asks for a higher or lower level (a control, or only the adaptive target).
- Who asks for the switch to another mode when a concept turns out to be unseen.
- Whether the demo may use the hand-written follow-up bank (offline) or only live generation.
