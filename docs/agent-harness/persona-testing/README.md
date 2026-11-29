# Persona testing

Owner: **unassigned** (the four hooks are the collaborator's, Phase 0). Runs after the demo path works. Hooks: [architecture](../../foundation/architecture/README.md). Real playtests are separate: [playtests](../../marketing/playtests/README.md).

## Purpose
Many Claude Haiku agents, each with a different student identity, learn through the system to surface errors, visuals included (S49).

## Settled
- Run after development, via the Claude API (S49). Build only the four hooks now: headless JSON API, `X-User-Id` header auth, `turn_logs`, `/debug/visual/:id` (`?focusStep=N`) with `data-viz-*` attributes (S53). `pnpm persona:run [outDir]` (`scripts/persona-run.ts`) already runs 3 scripted personas through 4 student modes on live Bedrock and writes one markdown transcript per pair.
- Output is labelled "Simulated Stress Test" and kept apart from real playtests; Reply asks us to distinguish expected from observed effects (kickoff rule, consultation §6).

## Design (consultation §6)
- **Stage 1, API swarm** (`scripts/persona-run.ts` is the scripted first version): 5 to 10 JSON profiles `{name, priorLevel, misconceptions[], preferredMode, patience, confusionStyle}`. Each worker loops 8 to 12 turns on `POST /api/sessions` and `/turn`, and answers with `answer`, `text`, `switch_mode` or `next`. It stress-tests Postgres locking, SSE and Bedrock throttling.
- **Stage 2, visual checks:** open every emitted catalog scene in Playwright on the debug route and check: no `console.error` or `pageerror`, no `.katex-error`, no `NaN` or `Infinity` in SVG attributes, a non-empty stage. The label-overlap check is cut. A Haiku vision critic with a four-question checklist is optional.
- **Measure:** 4xx/5xx rate, tool validation retries, loop-cap hits, Socratic answer leaks (read the transcripts: there is no leak guard in code), whether `roadmap_extend` adapted the roadmap for struggling personas and stayed quiet for strong ones, visual failure rate, p50 and p95 turn latency.
- **When (proposed, the collaborator to confirm):** a 5-persona sweep around Sunday 06:00, only after the demo path is green.

## Interface with the core loop
No mode code. It uses the public API and reads `turn_logs`. Persona fields and run records go in the simulated table of the playtests doc (persona, model, prompt file, path, issue, confirmed by a real tester).

## First tasks
1. Owner decision. 2. Five profiles and the Stage 1 script. 3. Stage 2 Playwright check over the debug route.

## Open questions
- Owner.
- Credentials: S49 says the Claude API (the collaborator, 16:10: "We will use claude API for that testing"); Haiku also runs on the team's Bedrock. Which one carries the persona sweep is not decided.
- Haiku on the team's Bedrock: answered, `eu.anthropic.claude-haiku-5-5` works ([probe](../../phases/phase-0-foundation/README.md)). The live demo and a persona sweep share that account's quota.
