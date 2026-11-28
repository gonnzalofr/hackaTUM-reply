# Hackathon Tasks: Vitruvian

- **Demo URL:** `[pending: C]`
- **Submission deadline:** Sunday 2026-11-29, **10:00** (hack.tum.de schedule; confirm with organisers). Project registration closes Saturday 10:00; pitches Sunday 10:15–12:30; finals and awards 14:00–16:30.
- **Feature freeze:** `[deadline − 4 h]`
- **Demo journey (Teach Kai):** Kai's wrong take → confidence 4 → weak reply agrees with Kai → Kai's notes: mistake reinforced + checklist → Kai doubles down → student corrects Kai → mistake struck through, score ↑ → reflect → progress shows overconfidence → next question confronts the mistake · then strong reply → mistake spotted unprompted, no follow-up → harder question

## Current milestone
- [x] Hour 2.5: repo scaffold + `contracts.ts` + seeded questions + DEMO_MODE + `pnpm check` green
- [ ] Hour 2.5: empty shell deployed to a public URL (C)
- [ ] Hour 6.0: first vertical slice **live with Bedrock** on the deployed URL
- [ ] Hour 14.0: pitch outline drafted (A)
- [ ] Hour 16.0: feature freeze + browser QA pass (desktop + 390 px)
- [ ] Final −2 h: submitted + 60–90 s backup video recorded

## Active work (1 task per person)
- **A (Integration / Pitch):** confirm rules + deadline (see Blockers); own the demo script; then draft the Level 1 story (problem, user, scenario, AI justification, evidence), framed with the deck's Assessment tagline "Show Your Reasoning, Not Just Your Output" (`docs/reply/01_HackaTUM_2026_Pitch_Reply.pdf`)
- **B (UI):** walk the full journey in the browser, fix rough edges; add a "Kai is typing" bubble and a summary card after reflection
- **C (Backend / Deploy):** the Kai prompt in `server/llm.ts` is new and has never run live: run weak + strong on 2 questions and log the result in `docs/playtests.md` (CLAUDE.md rule). Then run `npm run verify` from `typescript/` in a clone of https://github.com/DataReply/makeathon with team AWS creds; confirm the Bedrock Mantle endpoint + model access in `eu-west-1`; flip `DEMO_MODE=false` locally; deploy (Render/Railway, Amplify as fallback)
- **D (Content / QA):** grow the bank to 8 questions over 3 concepts (add one more concept, e.g. sorting lower bound or union-find). Every question now needs Kai's `opening` (a confidently wrong take), a `planted` misconception with `correction` + Kai-voice `probe`, and weak (agrees with Kai) + strong (corrects Kai) replies that pass `tests/api.test.ts`

## Next up (must-have, parallel, hours 6–16)
- [ ] C: live-path sanity on 2 questions × weak/strong; log latency (target p95 < 8 s; if slower, try `BEDROCK_EFFORT=low`, then a faster model)
- [ ] C: agent trace panel data: return/log prompt-free step list (grader → guardrails → decision) for the "Technical" slide
- [ ] B: progress panel polish: per-concept history, first → final score sparkline
- [ ] A + B: wire student knowledge graph into `App.tsx` and `ProgressPanel` (fetch `api.graph()`, compute `buildStudentGraph`, switch to `selectNextFromGraph`, surface active misconceptions & prerequisite gaps)
- [ ] B: show *why* the next question was picked (already in `NEXT_REASON_TEXT`; make it prominent)
- [ ] D: playtest with 3–5 non-team students; record before/after claim coverage + quotes in `docs/playtests.md` (**required Level 2 deliverable**)
- [ ] A: README sections "functional vs simulated", architecture diagram, prompts overview (Level 2 deliverables)
- [ ] A: one pitch slide mock of a lecturer view: "top misconceptions this week" (do not build)

## Acceptance checks (pass/fail)
1. [x] Weak seeded answer → ≥1 claim `missing` + follow-up that does not leak any key-claim text (`tests/api.test.ts`)
2. [x] Strong seeded answer → `followUp === null`, `final`, score 1; `selectNext` picks a harder question (`tests/`)
3. [x] Empty answer → Submit disabled + 400 `VALIDATION`; invalid model output → 1 retry → offline fallback card, no blank screen (`tests/`)
4. [x] `DEMO_MODE=true`, no AWS creds, offline → full journey works, < 1 s per step (`tests/` + manual)
5. [ ] Public URL, fresh incognito, 390 px width: full journey works; live p95 assess latency < 8 s (manual, C + D)

## Blockers / Decisions needed
- **Rules** (ask organisers in the first 15 min): AI-assistance policy, pre-existing-code policy, repo visibility, required submission format. The brief only *requires* the presentation; materials are "if you can".
- **Idea confirmation:** reframed as "Teach Kai" (learning by teaching a confused AI classmate), see `docs/decisions.md`. Team to confirm before project registration closes (Sat 10:00).
- **AWS:** do hackathon accounts allow creating access keys for a third-party host, and is `anthropic.claude-opus-5-5` enabled on Bedrock Mantle in our region? If not, set `BEDROCK_MODEL` to an enabled Claude model. Note: models older than Claude 4.7 need an older pinned `@anthropic-ai/bedrock-sdk` (ask C before changing).

## Cut list (do NOT build unless frozen core is 100% solid)
- Voice / speech input (would be more oral-exam-realistic; pitch it as future work)
- Moodle / TUMonline integration (Level 3 Bonus 3)
- RAG over lecture slides (copyright + time)
- Accounts / auth (localStorage only)
- Lecturer dashboard (pitch mock only)
- Lean-AI benchmark (Bonus 5), streaming responses
- Bedrock Guardrails (our code guardrails are stronger and testable; mention as defence in depth)
