# Playtest log (Level 2 "Testing" deliverable)

Owner: unassigned ([`roles.md`](../../roles.md)). One row per session. Record what you **observed**, separately from what you expect.

Simulated persona runs (see [persona testing](../../agent-harness/persona-testing/README.md)) must be labelled separately from real playtests: they go only in the simulated table below, never in the observed one.

| # | Date/time | Tester (role, semester) | Mode | Question | First score → final | Confidence | What happened / quotes | Issues found |
|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | |

## Observations
-

## Issues → fixes
-

## Simulated testers (AI personas)

AI agents that each play one user profile let us try many learner paths and edge cases fast. They are **not user evidence**: the brief asks us to distinguish what we expect from what we observed, and a persona only shows what a model predicts a user would do. Rules:

- Log simulated sessions **only in this table**, never in the observed table above. In the pitch and README, call them "simulated testers".
- Record the persona, the model and the prompt file, so a session can be re-run.
- Use them to find bugs, confusing steps and paths we did not design for. Check every finding that changes the product against at least one real tester.

**Persona fields:** programme and semester, prior knowledge, goal and time pressure, attitude (anxious, overconfident, sceptical of AI), language level, accessibility needs, device.

| # | Date/time | Persona | Model + prompt file | Path taken | What happened | Issue found | Confirmed by a real tester? |
|---|---|---|---|---|---|---|---|
| S1 | | | | | | | |
| S2 | 2026-11-29 05:15 to 05:34 | Three Haiku-played students on the live demo (strong, struggling, confused), pre-calculus lecture 1, demo tier | Claude Haiku 5.5 via `AnthropicBedrock`; persona prompts and driver in [`scripts/persona-eval/sweep.mjs`](../../../scripts/persona-eval/sweep.mjs) | Start, check-in, route (Visual or Socratic), 4 to 6 Socratic answers (explain once), Practice (hint, answer); 15 to 19 turns each | Routing as decided for all three, `roadmap_extend` fired in Visual for both weak personas, no errors or 429, no answer key before earning; turn latency median 5.3 s, max 21.2 s | "Just tell me" in Socratic reveals the answer and leaves no question card; internal words ("recorded as told", "foundational") reach the student; Practice repeats a check-in question; [report](persona-sweep-2026-11-29.md) | No |
