# Socratic mode

Owner: Bart. Mode id `socratic`. Multiple-choice logic today: [`server/socratic/`](../../../server/socratic/). Loop, tools and `ModeModule`: [core-loop](../core-loop/README.md).

## Purpose
After the visual introduction, find each student's gaps in the lecture's prerequisites with **multiple-choice questions built on the professor's foundational questions**, and close them with short, targeted follow-ups. It covers the professor's lesson plan only, not exploring beyond it.

## Settled (Bart, 2026-11-28 18:30; see [decisions](../../decisions.md))
- **Order: Socratic runs after the visuals and the introduction, and it is where the gaps are found.** It does not "fill gaps" found elsewhere; its questions are what identify them. (Replaces "visual introduces, Socratic fills the gaps" (S37) and "Socratic is not for shaky concepts" (S5).)
- **Approach: multiple choice only, no free-text Socratic questions** (team confirmed). The lesson must follow the professor's lesson plan, so the questions come from the professor's foundational questions. This is a teacher-driven lesson-preparation tool.
  - Every wrong option maps to a misconception the professor approved.
  - A wrong answer starts follow-ups that attack the misconception the student picked.
  - The professor gets a class-level wrong-answer report.
- **No time limit** (14:31, still holds): the only limit is not re-reviewing what the student already masters.
- **Opening: every student answers every foundational question.** The professor wants all students to go through all of them, so there is no separate ~3-question diagnosis. Students should be slightly challenged, but they don't need to learn the whole lesson. A right answer moves on to the next foundational question; a wrong one starts the adaptive follow-ups. (Replaces "a student who knows answers about 3 questions and is done".)
- **Code decides, AI only scores, judges, solves blind and phrases** (#27). Each generated follow-up passes code checks (structure, student fit, repeats, digression), then an AI judge that knows the student and a blind solver without the answer key. At most 2 regenerations, then an unused professor question, then explain and move on. AI failures fail closed.
- **Adaptivity from accuracy only.** Engagement is a recency-weighted share of correct answers (85% sweet spot). The difficulty target (1–10) moves by the student's state after every answer and resets per concept (#36, merged; step sizes and tolerance preliminary, `docs/socratic-to-revise.md`).
- **Confidence:** each multiple-choice answer carries the student's confidence (0–100), as the core's answer payload requires (`AskCheckAnswerSchema`). Engagement and difficulty use accuracy only; confidence is recorded for calibration and the lecturer report (#40, merged).
- **Encouragement** (team request, 2026-11-29): the question card shows a short cheering line after a right answer, after a wrong one and while a follow-up is open. Hand-written lines picked by code (`src/features/socratic/encouragement.ts`), never hinting at an answer or claiming anything the app does not know; the tutor's own voice is unchanged.
- **"Explain my thinking"** after a wrong answer: optional, nudged after 2 wrong in a row. The diagnosis redirects the next question; misconceptions not on the professor's list go to the lecturer report.
  - **Wired (2026-11-29):** a button beside the Socratic question in the dock (`explainOffer` in `src/features/session/dock.ts`; the field opens by itself after 2 wrong in a row). The explanation is an ordinary text message that starts with `EXPLAIN_PREFIX` (`shared/modes/socratic.ts`): `TurnInputSchema` is frozen core, so no new input type. At the start of that turn `server/agent/modes/socratic/explain.ts` runs `handleExplanation` on the last wrong answer and gives the tutor `<socratic_explanation>` (diagnosis plus the leak-checked reply, or the stored template). `ask_socratic` then rejects a follow-up that does not target the diagnosed misconception (a slip caps the difficulty). An idea off the professor's list is stored as a neutral summary on the student's message (`uiPayload.socraticExplain`) and `lecturerSignals` shows it as `unknownIdeas` once at least 3 students explained one on a concept: the count always, a summary only when at least 3 students (`MIN_GROUP`) share it; never a quote. Guards: one diagnosis per wrong answer (`answerToolUseId`; the dock then stops offering it), a summary over 120 characters or copying 4 words of the student is dropped, the student's text in the tutor note is capped and JSON-quoted, the diagnosis is cancelled after about 8 s (template fallback), and after 3 follow-ups the block tells the tutor to move on.
- **What a wrong answer reveals: nothing** (team confirmed). The answer key, `whyWrong`, the explanation and misconception ids stay on the server **until the student gets the question right**, so the follow-up still means something. After a right answer following a wrong one, a short formal explanation of why the first answer was wrong. Two exceptions: "explain and move on" when a node's follow-ups and the professor's questions are used up; and after **3 follow-ups** on a foundational question without a right answer (the follow-up budget), the tutor reveals that question's answer with the professor's explanation from the bank, then moves on to the next foundational question.
- **Model:** the same model as every other mode (Claude Haiku 5.5 via `AnthropicBedrock`), configured by the shared `LLM_MODEL` env var.

How the professor chooses concepts and approves the questions: [`lesson-plan.md`](lesson-plan.md).

Preliminary thresholds and their open questions: [`docs/socratic-to-revise.md`](../../socratic-to-revise.md). Evidence behind the method: [`docs/research/socratic/`](../../research/socratic/README.md) (start with `summary.md`).

## What exists
| Piece | File | PR |
|---|---|---|
| The tutor's lecturer signals in the professor's report (`flag_for_lecturer` flags and the wrong `ask_check` options per concept, real-students cohort only) | `server/report/lecturer-signals.ts`, `shared/modes/socratic.ts` | #67 |
| Engagement (frustrated / sweet spot / bored) | `engagement.ts` | #27 |
| Digression score | `digression.ts` | #27 |
| Follow-up checks, regeneration, professor pool | `followup.ts` | #27 |
| "Explain my thinking" | `explain.ts` | #27 |
| Bedrock calls (drift, judge, solver, diagnosis, generator) | `llm.ts` | #27, #36 |
| Lesson-plan format | `lesson.ts` | #27 |
| Follow-up generator (bank + live) | `generator.ts` | #36 |
| 1–10 difficulty target | `difficulty.ts` | #36 |
| The mode in the Phase 0 skeleton: `ask_socratic` v2 (multiple choice), `<socratic_node>`, card, the professor's 13 demo questions, live runs | `server/agent/modes/socratic/`, `shared/modes/socratic.ts`, `src/features/socratic/`, `server/socratic/examples/precalc-demo.ts` | #40 (merged) |
| Example content | `examples/` | #27, #36; the professor's material in #40 |

## Interface with the core loop
- Folders from the core loop ([`roles.md`](../../roles.md)): `server/agent/modes/socratic/` (prompts, tools), `shared/modes/socratic.ts`, `src/features/socratic/` (card).
- **Implemented (Bart's proposal, #40 and the agent-loop PR; decision 2026-11-29):** the multiple-choice logic stays in `server/socratic/` and is called from `server/agent/modes/socratic/`: `ask_socratic` serves the next multiple-choice question and takes the student's pick, and a `SocraticCard` in `TOOL_CARD_RENDERERS` shows it.
- Code guards that apply here: one question per turn; no answer key, `whyWrong`, explanation or misconception ids sent to the client until the student gets the question right; no code check of the tutor's prose against the key (decision 2026-11-28 21:00): the prompts forbid saying it. Only the "explain my thinking" reply is leak-checked (17:58), and generated stems are checked by the judge and the blind solver.

## Next tasks
1. Content: foundational questions, misconceptions and follow-ups from the professor's precalculus material (done in #40: 13 questions from TU/e Calculus 2WBB0, Week 3 Lecture 1).
2. Session loop: foundational question → right/wrong → engagement and difficulty → explain / follow-up → twin → next concept (built: `server/agent/modes/socratic/` with `server/socratic/`).
3. A terminal script to play a student through a lesson, then live runs against Bedrock (done in #40 with scripted students: `live-runs.md` there).
4. Test with real students; note results here.

## Open questions
- Meeting notes: in per-user question testing, "approach 3 didn't work well and approach 1 gave poor results". Bart to say which approaches those were.
- How the student asks for a higher or lower level (a control, or free text). The student can ask (14:31); the adaptive target comes on top.
- Settled: the check-in routes the student before Socratic (decision 2026-11-29 00:10), and inside Socratic the tutor offers a switch with the one-click `suggest_mode` card; the student decides.
- Whether the demo may use the hand-written follow-up bank (offline) or only live generation. `CLAUDE.md` forbids canned **model** replies in the app; the bank is hand-written content, so whether that rule covers it is the open part.
