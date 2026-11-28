# Socratic agent: to revise later

Preliminary decisions we took to move fast. Each one needs a second look once we have playtest data.

## 6. The professor's Socratic report (preliminary)
**Where:** `server/socratic/report.ts`, `suggestion.ts`, `report-data.ts`; design in `docs/agent-harness/socratic/report.md`.

**Revisit:**
- [ ] Anonymity threshold: groups under 3 students are hidden. Enough for a lecture of 30; check for small seminars.
- [ ] "Struggled" uses the accuracy-based engagement estimate (moderate/high frustration at any point on the topic), which flags about half the demo class; tune with real data.
- [ ] The suggestion filter drops sentences that describe the results by keyword; check it does not drop useful advice.
- [ ] Unknown misconceptions from "explain my thinking" are not in the report yet (explain.ts is not wired into the mode).

## 5. Difficulty: a 1–10 scale with a moving target (preliminary)
**Where:** `server/socratic/difficulty.ts`

**Decision (2026-11-28):** three levels were too coarse.
- **Scale:** 1–10, with anchored descriptions shared by professors, the generator and the judge (`DIFFICULTY_SCALE`). 1–2 = one step with every number given … 9–10 = edge case or transfer.
- **Target per student:** starts at the concept's foundational question (team choice: **reset per concept**, so every concept is a clean comparison point for the lecturer report). After each answer it moves by the engagement state: high frustration −3, moderate −2, low −1, sweet spot 0, low boredom +1, moderate +2, high +3, clamped to 1–10. Background: adaptive "staircase" procedures from psychophysics.
- **On target** = within ±1. The code check and the judge both compare against the same target, so the judge's difficulty veto applies in every state. Off target is reported as `too_hard_for_frustrated`, `too_easy_for_bored` or `difficulty_off_target`.

**Revisit:**
- [ ] Step sizes are guesses. A strong student climbs fast (5 right answers: 4 → 9). Tune on playtests.
- [ ] Difficulty labels are the author's or the generator's estimate. Once students use it, calibrate each question's real difficulty from answers (Elo or IRT, as in adaptive testing).
- [ ] A ±1 band needs a dense bank. Today some misconceptions have follow-ups only at 2 and 7, so a student at 4 falls back to the professor twin. Add follow-ups at more levels, or widen the band for bank questions.
- [ ] Reset per concept wastes a few easy questions for strong students. Revisit after playtests (carrying the target over was the alternative).
- [ ] Check the background claim (weighted up-down staircase, Kaernbach 1991) before citing it in a doc or the pitch.

## 4. Follow-up generator (preliminary)
**Where:** `server/socratic/generator.ts`, `generateMcqLive` in `server/socratic/llm.ts`, bank in `server/socratic/examples/integration-followups.ts`

**Decision (2026-11-28):** code decides what to ask, a generator only produces a candidate, and every candidate goes through `nextFollowUp()`'s checks.
- **Difficulty (code):** the student's target on the 1–10 scale (see section 5), never above their cap (2 after a slip).
- **Target (code):** the misconception the student picked (or the one their explanation revealed); none after a slip.
- **Bank generator (offline):** hand-written follow-ups (11 for the integration example, every misconception covered, every answer recomputed in tests). It prefers the student's misconception and the closest difficulty, and skips asked or rejected ones. Offline checks trust the bank for the AI checks and keep every code check; a question not in the bank fails offline.
- **Live generator:** Haiku writes the question; code shuffles and relabels the options (A, B, C…) so the correct answer isn't always first, assigns the id and concept, and passes the rejection reason on a retry.

**Revisit:**
- [ ] `docs/decisions.md` says the new tutor agent has no canned or offline replies. The bank is for testing, tailoring and as a demo backup; decide whether the demo uses it at all.
- [ ] For maths, verify the generated correct answer numerically in code (as the example tests do) instead of relying only on the Haiku solver, which shares the generator's blind spots.
- [ ] No check yet that the generated stem doesn't give the answer away (e.g. restating a correction).
- [ ] The bank needs 2+ follow-ups per misconception at different difficulties; today some misconceptions have only one.
- [ ] Generation runs at effort `medium` with 6000 tokens; measure latency with the checks on top.

## 3. "Explain my thinking" after a wrong answer (preliminary)
**Where:** `server/socratic/explain.ts` (logic), `diagnoseLive` in `server/socratic/llm.ts` (AI call)

**Decision (team, 2026-11-28):** after a wrong answer the student may explain their reasoning (max 300 characters). It's optional, and actively suggested after 2 wrong answers in a row on the same concept. One AI call diagnoses it against the concept's known misconceptions and drafts a 1–2 sentence reply. Code decides the rest:
- **Diagnosis must quote the student.** If the quote isn't really in their text, the explanation is ignored and the next question targets the option's misconception.
- **Known misconception:** the next question targets it, even if it differs from the option they picked (`redirected`).
- **Slip** (they actually understand): no target, and the next question is capped at difficulty 2 (`CONFIRMATION_DIFFICULTY`, a quick confirmation). The wrong answer still counts.
- **Unknown misconception:** reported to the lecturer ("not in your list"); the next question targets the option's misconception.
- **Reply:** leak-checked against the correct option, the key concept and every correction; max 2 sentences / 300 characters; must not name the right option. Any problem → stored template. "Just tell me" always gets the fixed template.

**Revisit:**
- [ ] One AI call both diagnoses and writes the reply, so the reply writer sees the key concept. With Haiku, reasoning-based leak defences are weak (research: 38–61% leakage left on small models), so the code check carries most of the load. It now catches the answer by option id, by position ("the second option", "option 2") and near reveal words. If leaks still show up in playtests, split into two calls so the reply writer never sees the key.
- [ ] Leak check is word-overlap plus a few patterns ("the answer is B"). Red-team it with ~20 extraction attempts.
- [ ] Nudge threshold (2 wrong in a row) is a guess.
- [ ] Should a slip count as wrong for the engagement estimate? Today it does.
- [ ] Unknown-misconception summaries come from the AI: check they're neutral and short enough for the lecturer report; group similar ones.
- [ ] No API route or UI yet; the UI (role B) needs the button, the nudge and a 300-character limit.

## 2. Generated follow-up checks: digression, correctness, repeats, student fit (preliminary)
**Where:** `server/socratic/followup.ts` (pipeline), `server/socratic/digression.ts` (distance + score), `server/socratic/llm.ts` (AI calls)

**Decision (2026-11-28):** every generated multiple-choice follow-up passes these checks, cheapest first. Any failure rejects it.
1. **Budget (code):** after 3 generated follow-ups → professor question pool.
2. **Structure (code):** 3–4 options, exactly one correct; each wrong option maps to a known misconception of the concept; no duplicates; the target misconception is among the wrong options.
3. **Student fit (code):** must target the misconception the student picked, and be within ±1 of the student's target difficulty in every state (section 5), never above their cap.
4. **Repeats (code):** word overlap ≥ 0.8 with any question already asked in this concept → reject.
5. **Digression:** graph hops from the original concept (2+ → reject) and drift 0–10 from a cheap, low-effort model call. Score = 0.5 × hops/3 + 0.5 × drift/10; above 0.5 → reject.
6. **Judge + solver, in parallel, both veto-only, both fail closed:**
   - **Judge** knows the student (picked misconception, frustrated/bored state, last exchanges): helps understanding? targets their mistake? difficulty fit?
   - **Solver** answers blind (no key, no misconception labels, options shuffled). Wrong key or a second defensible option → reject.

**After a rejection:** regenerate at most **2 times** (3 attempts in total), with the rejection reason as feedback. Then use an **unused** professor question for the concept (anchor + twins): one within the student's difficulty cap if possible, then the closest to their target difficulty, then the professor's order. The cap is a preference, not a limit: if every unused question is above the cap, the closest one is still used. Pool used up → **explain and move on**, and flag the concept for the lecturer report.

**Revisit:**
- [ ] In the Phase 0 mode (`server/agent/modes/socratic/`), follow-up checks run inside `ask_socratic`'s `run`: up to 2 rejected follow-ups × (drift + judge ∥ solver) while the student waits, and `ctx.signal` is not passed to these calls, so an aborted turn still finishes them. Measure on the first live run; pass the signal through `server/socratic/llm.ts`.
- [ ] Latency: the worst case is 3 attempts × (generate + drift + judge ∥ solver), each under the shared `LLM_TIMEOUT_MS` (15 s). The solver runs at effort `medium`; if it times out, every follow-up is rejected and the professor pool is used. Measure before the demo; generate the next question in the background while the student answers.
- [ ] Tune `safeScore` (0.25, now unused since the judge always runs), `maxScore` (0.5) and the 50/50 weights on hand-labelled generated questions.
- [ ] The judge runs on every candidate (team choice). Revisit if cost or latency is too high.
- [ ] Repeat check uses word overlap, so paraphrases with different words slip through. Consider asking the drift scorer to flag "same as an earlier question" too.
- [ ] All calls use Haiku 5.5 (the only model the event account allows), so the solver, judge and generator share the same blind spots. Consider a second blind solve with reshuffled options, and for maths, verifying answers numerically in code.
- [ ] Difficulty is declared by the generator (1–10, see section 5) and checked by the judge. On the live path the code check trusts the model's own estimate, so the judge is the real difficulty check; nothing measures difficulty from real answers yet.
- [ ] The judge vetoes off-target difficulty in every state. With the ±1 band, expect more live rejections and fallbacks to the professor pool: measure on the first live run.
- [ ] 1-hop questions (direct prerequisites) are allowed whenever the score is low. Only allow them when the student is frustrated and the prerequisite is blocking?
- [ ] Small-model drift scores vary between runs. Check how much; consider averaging 2 calls.
- [ ] Confirm with one live call per function that `eu.anthropic.claude-haiku-5-5` (`SOCRATIC_MODEL`) works with structured output and `effort` on the `AnthropicBedrock` client, and that no call hits `max_tokens` (Haiku thinks by default; budgets are 1500–4000 tokens).
- [ ] Hook `graph` and the misconception ids up to the knowledge graph (`src/types/knowledgeGraph.ts`, merged in #18).
- [ ] `Mcq`, `McqOption` and `KnownMisconception` are local types that overlap `src/types/knowledgeGraph.ts` and `contracts.ts`. Before any question reaches the client, add a shared public type WITHOUT the answer key, `whyWrong`, `explanation` or misconception ids (owner A).
- [ ] Decide whether this module moves to `server/agent/modes/socratic/` once the core loop's `ModeModule` lands (docs/decisions.md: one tutor agent, one module per mode).
- [ ] Not built yet: a leak check on the generated stem (does it give away the answer?). Reuse `leaksClaim` from `server/assess.ts`.

## 1. Engagement estimate from accuracy only (preliminary)
**Where:** `server/socratic/engagement.ts`

**Decision (team, 2026-11-28):** don't try to read the student's emotional state from cues such as microexpressions; the team judged that unreliable. Start with something basic and non-AI: the share of questions the student gets right.
- **Sweet spot:** ~85% correct ("85% rule", [Wilson et al. 2019](https://www.nature.com/articles/s41467-019-12552-4)).
- **Below it:** frustration (low / moderate / high). **Above it:** boredom (low / moderate / high).
- **Recency-weighted:** a moving average (α = 0.2, starting at 85%), so recent answers count more.

| Success rate | State |
|---|---|
| < 50% | High frustration |
| 50–65% | Moderate frustration |
| 65–80% | Low frustration |
| 80–90% | Sweet spot |
| 90–94% | Low boredom |
| 94–97% | Moderate boredom |
| ≥ 97% | High boredom |

In practice: 1 / 2 / 3 wrong in a row → low / moderate / high frustration; 2 / 5 / 8 right in a row → low / moderate / high boredom. Climbing back from high frustration to the sweet spot takes 5 right answers in a row.

**Revisit:**
- [ ] Tune the bands and α on real playtests. The thresholds are guesses.
- [ ] The 85% rule comes from machine-learning models, not students. Check whether it holds for humans.
- [ ] What counts as "correct"? Today it's a yes/no per answer. Consider partial credit (share of key claims covered).
- [ ] Accuracy alone can't tell "bored" from "already knows it", or "frustrated" from "trying hard and learning". Consider adding other numbers: answer length, "just tell me" requests, confidence vs. correctness, time per answer.
- [ ] Per concept or per session? Today it's one running estimate; a hard new concept might deserve a fresh start.
- [ ] Recovery is slow: 3 wrong → high frustration, but it takes 5 right to get back to the sweet spot. Maybe recover faster (e.g. a larger α on right answers after frustration) so a struggling student feels progress sooner.
- [ ] Should a high-confidence wrong answer count differently from a low-confidence one?

## Later (not needed for the hackathon)
Useful extensions, left out to keep the proof of concept focused (Bart, 2026-11-28).

**Question-quality flags for the professor** (classical item analysis, from the same answer data). Built and tested once in PR #47, then removed from the hackathon scope; the approach:
- **A wrong option nobody picks:** it isn't a misconception the students actually hold, so the option tells the professor nothing. Flag when its share is 0 with at least 10 answers.
- **A question almost everyone gets right** (≥ 90% on the first try, at least 10 answers): too easy to tell the professor anything about the class.
- **A wrong option picked more often than the right one by strong students:** the question may be ambiguous, or its answer key wrong. "Strong" = at or above the median first-try accuracy on the OTHER questions; flag when, among at least 5 strong students, a wrong option beats the correct one.

