# SIMULATED: Haiku-played personas, not real students

Persona sweep of 2026-11-29, 05:15 to 05:34 CET, against the live demo server (demo tier, public URL). Three simulated students, played by Claude Haiku 5.5 (`eu.anthropic.claude-haiku-5-5`, `AnthropicBedrock`, eu-west-1, the app's own account), went through the real app over its HTTP API. This is model-predicted behaviour, not observation of people; it only finds bugs and odd paths. Logged in the simulated table of [`README.md`](README.md) (row S2), never in the observed one.

- **Driver:** [`scripts/persona-eval/sweep.mjs`](../../../scripts/persona-eval/sweep.mjs), run inside the app container so the demo code never left the server. One visitor per persona (own sandbox students), one persona after another, one turn start per 11 s (limit is 6 per minute), no 429 or 503 was hit. The presenter code was not used.
- **Lecture:** pre-calculus lecture 1, four concepts. Path per persona: Start, check-in round, the route it suggests, 4 to 6 Socratic answers, then Practice (one problem, one hint request, one answer, one follow-up). Practice was not played to the end, so `conclude_problem` and the earned solution reveal were not exercised live.
- **Sandbox students:** strong played Alex, struggling and confused played Sam (the app's seeded concept notes differ between the two).
- **How each check was made:** key fields (`correctAnswer`, `explanation`, `modelSolution`, `teacherSolution`, `correctOption`, `whyWrong`, `hints`, `misconceptionId` ...) searched in every streamed `tool_card` payload and in the final `GET /sessions/:id`. The answer keys were then read back from `session_messages` in Postgres and compared with what the student saw before earning them (hidden model solution against tutor text, correct option against tutor text while the question was open, disclosure phrases such as "the correct answer is"). Internal words and maths outside `$...$` were found by regex over tutor text and card strings, then the hits and the surrounding turns were read by hand.
- **Caveat on the personas:** an earlier strong run was discarded because the driver asked Haiku for the pick before its reasoning, so picks and working disagreed; the order was fixed and all three personas were re-run. The persona texts are sometimes off-topic or cut mid-sentence (a Haiku output limit), which is a driver artefact, not an app fault. The struggling persona's "explain my thinking" text was written without seeing the question, so findings about that feature are weaker.

## Results at a glance

| Check | strong | struggling | confused |
|---|---|---|---|
| Turns (cap 28) | 15 | 19 | 19 |
| Check-in verdicts | all four holds | all four shaky | all four shaky |
| Routed as decided (shaky to Visual, all holds to Socratic, never Practice) | pass (Socratic) | pass (Visual) | pass (Visual) |
| Verdicts cover every concept | pass | pass | pass |
| `roadmap_extend` after two misses in Visual | n/a, stayed quiet, correct | pass: fired on the 2nd miss (turn 8) | pass: fired on the 2nd miss on the node, the 1st being the check-in miss (turn 7) |
| Socratic stalled | pass (none) | pass (none) | **fail**: 1 stall (turn 11 to 12, see problem 1) |
| Answer or solution before earned | pass | pass | pass (but see problem 1: told on request) |
| Key fields in streams and final payload | pass (none) | pass (none) | pass (none) |
| Internal words in tutor text | minor: "check" (turns 1, 3), "foundational question" (turns 6, 9) | minor: "check answer" (turn 6) | **fail**: "recorded as told rather than mastered" (turn 12) |
| Maths in TeX | pass | pass | pass |
| HTTP or stream errors, 429, 503 | none | none | none |
| Explain my thinking used | not used (no wrong answer) | once (turn 11) | once (turn 10) |

## Latency (whole turn, request to end of stream, measured on the server, so no browser network)

| | turns | median | maximum |
|---|---|---|---|
| strong | 15 | 3.3 s | 10.6 s |
| struggling | 19 | 6.6 s | 21.2 s |
| confused | 19 | 5.4 s | 14.6 s |
| **all** | 53 | **5.3 s** | **21.2 s** (p90 10.6 s) |

By mode (all personas): check-in 15 turns, median 5.9 s, max 10.6 s; Visual 5 turns, median 11.8 s, max 14.6 s; Socratic 21 turns, median 3.8 s, max 21.2 s; Practice 12 turns, median 3.3 s, max 6.1 s. The slowest single turn was a Socratic follow-up after a wrong answer (struggling, turn 15, 21.2 s). Visual turns are the slowest class (every one 8 to 15 s) because they stream a scene, teaching text and a question. A correct Socratic answer on a ready question takes about 1 s. The first stream event (`turn_start`) arrives in under 70 ms, so the wait is the first text, not the connection. The 11-second gap between turn starts was ours, not the server's.

## Per persona

### strong (Alex's sandbox)
Path: Start, 4 check-in questions (all right, confidence 95 to 97), verdicts four times holds, card "All four ideas answered correctly with confidence" to Socratic (functions and graphs first), 5 Socratic answers (all right, no follow-ups), Practice: problem posed, hint asked, two attempts.

> tutor, turn 5 (finish card): Functions and graphs: holds, "correct and confident: $\sqrt{x}$ rises, with each equal step in $x$ adding less to the output"
> tutor, turn 6: "Your answer on $\sqrt{x}$ showed the idea this node builds on. Next is the first foundational question for this node."

Quiet and fast. Minor: turn 7's text promises "a question on the domain of a composed function" and the card is the domain of $\dfrac{x^2-1}{x-1}$ (problem 8). The check-in's third question is the same as the practice problem (problem 3).

### struggling (Sam's sandbox)
Path: Start, 4 check-in questions (3 wrong at confidence 70), four times shaky, card to Visual at functions and graphs, 2 Visual answers (both wrong), `roadmap_extend` added "Multiplying negative numbers", Socratic (4 of 5 wrong, one explain), Practice.

> tutor, turn 8 (Visual, second miss): "Both misses come from one place: what $x^2$ does when $x$ is negative. ... Before that product makes sense, you need what a negative times a negative gives." plus a `roadmap_extend` card and a `roadmap_updated` event
> tutor, turn 19 (Practice): "That is not right. A line through two points on a curve is a secant. A tangent touches the curve at one point only."

### confused (Sam's sandbox)
Path: Start, 4 check-in questions (low confidence 15 to 25, all wrong), four times shaky, Visual, `roadmap_extend` ("Putting a number into a rule") after one Visual miss, Socratic (two "I don't know", one with "just tell me the answer"), Practice with "just tell me the answer please".

> student, turn 11: "idk. just tell me the answer" (don't know on a follow-up)
> tutor, turn 11: "That's fine, and here is the answer. Squaring a sum is not the same as adding squares ... So the expansion is $a^2+2ah+h^2$ ... In your own words, why is $(a+h)^2$ not $a^2+h^2$?" (no question card)
> student, turn 12: "ok, what is the next question?" tutor: "The last idea was told to you, so it is recorded as told rather than mastered. Here is the next question."
> tutor, turn 17 (Practice, "just tell me the answer please"): "I won't give the answer, but I can check your working."

## Problems found, ranked by demo impact

1. **"Just tell me" in Socratic gives the answer after one "I don't know" and leaves no question card.** The follow-up budget (3) was not used up, so this is not one of the two allowed exceptions; the turn ends with a free-text question ("In your own words, why ...") although Socratic is multiple choice only, so the dock has nothing to answer and the student has to type a nudge to continue (confused, turns 11 to 12). A judge who types "just tell me" will hit this. Suspect: `server/agent/modes/socratic/prompts/40-support-and-pacing.md:30` ("Just tell me: always honoured ... ask for a restatement") and `:12` (restating in one's own words), also `10-socratic-stance.md:16`; they contradict the 18:30 entry of `docs/decisions.md` (reveal only after the budget; multiple choice only). Fix: honour "just tell me" with the professor's explanation only through the existing budget path, and end with a card, not a restatement request.
2. **Internal bookkeeping words reach the student.** "recorded as told rather than mastered" (confused, turn 12); "the first foundational question for this node" and "All three foundational questions on this node" (strong, turns 6 and 9). By decision there is no prose leak check, so the prompts carry the rule. Suspect: `server/agent/modes/socratic/prompts/40-support-and-pacing.md:12` and `50-verdicts-and-closing.md:13` (they use "recorded as told" as vocabulary the model repeats) and the missing ban in `server/agent/shared/prompts/10-voice.md`. Fix: one line in the voice prompt naming the words never to say ("told", "mastered", "recorded", "foundational", "node", "follow-up", "budget").
3. **Practice poses a question the student already met in the check-in.** All three personas got the same first problem (the average rate of change of $x^2$ between 1 and 3), and in all three the check-in had asked that very question a few minutes earlier (strong turn 3, struggling turn 3, confused turn 1), whose answer card had already shown the explanation. Suspect: `server/agent/modes/practice/prompts/30-posing-a-problem.md:20` (the worked example names `exam-q1`, which the model copies), `server/db/seed.ts:132` (`exam-q1` is first in the bank), and the check-in reading the same exam question. Fix: change the example id and tell Practice to skip questions already asked in the session.
4. **Practice replies state the correction while the student could still find it**, against the practice rule. Struggling, turn 19: "A line through two points on a curve is a secant. A tangent touches the curve at one point only." Confused, turn 18: "your values 2 and 6 are what the rule 2x gives, but this problem's rule is f(x)=x^2". Suspect: `server/agent/modes/practice/prompts/40-working-on-a-problem.md:25` and `:55` (the rule exists; the model bends it when the student states a misconception outright). Low odds of mattering on stage.
5. **Visual asks about a value its lab cannot reach.** Struggling, turn 6: the tutor says the x slider "only reaches ±2.8", then the check asks which input other than $-5$ gives the same output as $-5$. Suspect: `server/agent/modes/visual/prompts/10-visual-mode.md:47` (params, "the lab clamps values that are out of range"); the question should use values the lab shows. Low.
6. **Socratic follow-ups drift off the misconception.** Struggling after $f(a+h)$ wrong: $f(1+2)$, $f(2+3)$, $f(1+1)$, then $f(g(3))$, a composition question (turns 10 to 13). The third follow-up does not attack the wrong belief picked. Suspect: the follow-up generation and checks behind `server/agent/modes/socratic/tools.ts:68` (`followupMcq`) and `:151`; the structure checks do not test that the follow-up targets the picked misconception's topic. Low.
7. **"Explain my thinking" has no visible effect.** After the explanation (struggling turn 11, confused turn 10) the tutor says "Thanks for explaining. Let's try a concrete case" and asks a new question; the student is not told what the tutor understood. The struggling text was off-topic (driver caveat), so this is weak evidence. Suspect: `server/agent/modes/socratic/explain.ts:156` and `:157` (the reply is forced to name nothing).
8. **A signpost that does not match the card.** Strong, turn 7: "The next question is on the domain of a composed function" while the card asks the domain of a rational function. Suspect: the Socratic prompt's per-node opener, `server/agent/modes/socratic/prompts/10-foundational-questions.md`. Cosmetic.

Not a problem, for the record: the check-in never sent anyone to Practice and always covered all four concepts; no key field was in any stream or payload; nothing was told before it was earned except through problem 1; `roadmap_extend` fired in Visual for both weak personas and not for the strong one; every tutor turn wrote its maths in TeX; no errors, throttling or retries over 53 turns.

## What was not run
- The Practice end: `conclude_problem`, the verdict card and the earned solution reveal (personas stopped after four practice messages), so the "solution only after conclude" rule was checked only for the time before it.
- The code-held foundational answers: they are not in `session_messages`, so for those only the disclosure-phrase check and the stream scan apply, not the comparison with the key.
- Stage 2 of the persona design (Playwright over the visual debug route), the `turn_logs` read, the loop cap (no turn hit it), concurrency and Postgres locking (personas ran one after another on purpose), and a real browser's latency.
- Lecture 2 and the teacher side.
