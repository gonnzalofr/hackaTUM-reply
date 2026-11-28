# Socratic mode: live runs

Live Bedrock runs of the Socratic mode (PR #40). Simulated students, labelled as such: they are scripted, not real testers.

**Setup.** Saturday 2026-11-28, ~20:50. Claude Haiku 5.5 (`eu.anthropic.claude-haiku-5-5`, `AnthropicBedrock`, `eu-west-1`). The seeded demo lecture `lecture-precalc-1` in memory, with the 13 foundational questions from the professor's material (TU/e Calculus 2WBB0, Week 3 Lecture 1). A scripted student drives the real agent loop (`runTurn`) and answers each `ask_socratic` card by policy:
- **strong:** always picks the correct option;
- **struggling:** per node, wrong on the first foundational question and on the first follow-up (picking the targeted misconception), right afterwards.

`pnpm test:live` (the skeleton's smoke test) passed first: visual → check → switch to Socratic, 0.7–1.8 s per call.

## Strong student (10 turns)
- All 10 foundational questions served **in the professor's order** across three nodes (3 + 3 + 4); every right answer moved straight on; no follow-ups.
- Median turn **1.9 s**, slowest 2.8 s.
- Found: the model opened the session by asking which mode to use instead of serving the first question, and often called `ask_socratic` without text first (bounced by the core's guard, then retried).

## Struggling student, before the fixes (9 turns)
- Worked: a wrong answer led to a follow-up on the picked misconception; after a right follow-up the model explained why the first answer was wrong ("15 averaged the two positions…") and served the next foundational question. The blind solver rejected a follow-up with **two defensible answers**.
- Median 2.2 s, but one turn took **47.3 s**: two follow-ups generated and rejected in a row, each with drift + judge + solver.
- The judge rejected good follow-ups with verdicts that contradicted its own reasons ("too hard" while the reason said "easier than the target"; "does not test f(x+h) = f(x)+h" for the counterexample f(1+2)).
- The model wrote the follow-up question into its text before the card, so a rejected follow-up stayed visible in the text, and once the text described a different question from the card.
- On the second node it opened with its own `ask_check` before the professor's question.

## Fixes
1. **Judge vetoes in the mode:** only "does not help understanding" rejects. Difficulty and targeting stay checked by code (declared difficulty ±1, target misconception among the wrong options); the judge's versions are still returned for logs (`MODE_FOLLOWUP_CONFIG` in `tools.ts`; `judgeVetoes` in `server/socratic/followup.ts`, default unchanged).
2. **`ask_check` on nodes with foundational questions:** the prompt now says to use `ask_socratic` only there. Enforcing it in code (refusing `ask_check` on such nodes) breaks `tests/review-fixes.test.ts`, which uses `ask_check` in the Socratic mode on a seeded node; that is the core owner's test, so code enforcement waits for them if the model slips again.
3. **Prompt:** start right away with no mode menu; one or two short sentences before every `ask_socratic` call; never the question or its options in the text. `<socratic_node>` names the exact first call when the session starts.

## Struggling student, after the fixes (9 turns)
| | Before | After |
|---|---|---|
| Slowest turn | 47.3 s | **13.9 s** |
| Rejections and bounces | 5 | **2** |
| Question written into the text | yes, once mismatched | no |
| `ask_check` instead of the professor's question | yes | no |

- Follow-ups were concrete counterexamples aimed at the picked misconception: after "f(x+h) = f(x)+h", *"f(x) = x², a = 1, h = 2: what is f(a+h)?"*, then *"f(3+2)?"*; after "averaging the positions", carts with linear positions.
- The remaining rejection was the blind solver catching a follow-up whose **answer key was wrong** ("solver picked 2, the key says 0").

## Stuck student: the follow-up cap (6 turns)
Scripted to answer the first foundational question and **every** follow-up wrong, to test the second reveal exception (after 3 follow-ups without a right answer, explain and move on; team decision).
- Three follow-ups, each a concrete case of the same slip: f(2+3), f(3+1), f(1+2) for "f(a+h) = f(a)+h".
- Then the tutor revealed the answer with the professor's explanation and moved on: *"That one took three tries, and the pattern is clear: you're treating f(a+h) as f(a)+h. The rule is to put a+h in wherever x was. So for f(x) = x²+1, we get (a+h)²+1 = a²+2ah+h²+1. Let's move to the next question."* Then foundational question 2.
- 0 rejections; turns 1.2–8.6 s (median 5.6 s, follow-up generation included).

## Open
- A regenerated follow-up still costs ~8–14 s; most turns take 1–3 s.
- After a rejected follow-up the model sometimes repeats its lead-in sentence ("…Let me try that again…").
- The "no learner-facing text" bounce still happens about once per session.
- `pnpm mode:repl` crashes when its input is piped and ends (`ERR_USE_AFTER_CLOSE` in `scripts/mode-repl.ts`), for the architecture owner.
- Not yet run: real students, the limits and secant-to-tangent nodes with a struggling student, "explain your thinking" text.
