# Socratic mode

Owner: Bart. Mode id `socratic`. Loop, tools and `ModeModule`: [core-loop](../core-loop/README.md).

## Purpose
Once a student understands concepts separately, build practical, connected knowledge by asking questions. It is for lecture content and prior content only, not for exploring beyond the lecture (meeting notes).

## Settled
- Socratic is **not** for shaky concepts; it comes after the concepts are understood on their own (S5). The student chooses the mode; visual introduces and Socratic fills gaps (S37).
- No time limit; the only limit is not re-reviewing what the student already masters. The goal is levelling students before the lecture and teaching what the professor wants, not going further. A student who already knows answers about 3 questions and is done; the one who does not is the main focus. The student can ask for a higher or lower level (meeting notes).
- Reuse LearnHarness prompts, copied verbatim where they fit: `teacher/{05-method,20-teaching,28-predictions,30-question-principles}.md` with the "check after every step" rule softened (it is prompt-only in LearnHarness and causes question spam), plus the shared fragments (voice, accuracy, mental model, question tools, confidence, formatting) (S11, S13).
- Socratic is almost done by replication of LearnHarness, adapted to pre-lecture content (meeting notes).
- **Prototype on main (PR #27) and its proposed design:** `server/socratic/` and `tests/socratic-*.test.ts` already implement multiple-choice follow-ups where each wrong option maps to a known misconception, an AI judge plus a blind solver checking every generated follow-up (code guards first, AI failures fail closed), and engagement measured from answer accuracy only (85% sweet spot). The decision entry ([17:58, upstream](../../decisions.md)) is marked **proposed**; preliminary thresholds are in [`docs/socratic-to-revise.md`](../../socratic-to-revise.md); the evidence behind the method is in [`docs/research/socratic/`](../../research/socratic/README.md) (start with its `summary.md`).

## Interface with the core loop
- Folders: `server/agent/modes/socratic/` (prompts `NN-*.md`, tools), `shared/modes/socratic.ts`, `src/features/socratic/` (card).
- Tools: `ask_socratic` (terminal; the model commits `correctAnswer` or a rubric before it sees the reply), `read_concept_note`, shared tools. Extra tools such as a hint are allowed in this folder.
- UI card: `SocraticCard` in `TOOL_CARD_RENDERERS`.
- Code guards that apply here: one question per turn, narration before the question, no key text in the reply (proposed).

## First tasks
1. Copy and adapt the prompt fragments; write the opening diagnosis (about 3 questions).
2. `ask_socratic` and its card; run full sessions with `pnpm mode:repl socratic` against live Bedrock.
3. Test with a strong and a struggling student; note results here.

## Open questions
- **Which approach does Socratic follow?** The LearnHarness replication above (free-text Socratic questions through `ask_socratic`) or #27's multiple-choice design with a judge and blind solver, or a combination (for example #27's guards on `ask_socratic`). The #27 decision is proposed, not adopted; Bart and the core-loop owner to decide, and the Phase 0 skeleton replaces or absorbs `server/socratic/` accordingly.
- Proposed, not settled: fold LearnHarness's prober (diagnosis) into this mode's prompt as a short opening of about 3 questions instead of a separate agent. The diagnostic round was left open on Friday.
- Meeting notes: in per-user question testing, "approach 3 didn't work well and approach 1 gave poor results". The approaches are not named in any source; Bart to say which they were.
- What the model may see: a lecture tutor needs the material to ask good questions, so hiding the key is not enough; the leak check is proposed, not agreed.
- How the student asks to raise or lower the level (a control, or free text the prompt handles).
- Who asks for the switch from Socratic to another mode when a concept turns out to be unseen.
