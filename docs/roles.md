# Team roles

**Status:** not assigned. Roles are assigned once the strategy and the product are settled ([`path-analysis.md`](path-analysis.md)), because the idea decides how much UI, AI, content and testing work there is. Until then everyone brainstorms.

## Team

All four of us are at **TU/e** (Eindhoven University of Technology).

| Name | Programme | Strengths / wants to do |
|---|---|---|
| Daniel Tárraga | Applied Physics + Mathematics | |
| Jaime Blanchard | Electrical Engineering | |
| Gonzalo Ferrero | Electrical Engineering | |
| Bartolomé Lanjarín | Electrical Engineering | |

## Phases

| Phase | Until | Who does what |
|---|---|---|
| 0. Brainstorm | Idea chosen (Saturday before 10:00) | Everyone: pain-point inventory, candidates, scoring. |
| 1. Build | Feature freeze (Sunday early morning) | One role each (below); one task per person at a time from `TASKS.md`. |
| 2. Ship | Submission, Sunday 10:00 | Everyone: final testing round, pitch rehearsal, backup video, submit. |

## Roles to fill in phase 1

These are the four work areas the scaffold in `main` already uses (A–D in `CLAUDE.md` → Module ownership), so files and roles line up. If the idea changes, we adjust the scope of each role, not the split.

| Role | Owns | Responsible for | Owner |
|---|---|---|---|
| **A. Product, integration & pitch** | `src/types/contracts.ts`, `src/lib/learning.ts`, `README.md`, `CLAUDE.md`, `TASKS.md`, `docs/pitch*` | The Level 1 story (problem, user, scenario, AI justification, evidence); the contract between UI and server; the demo script; the 3-minute pitch; asking organisers about rules and deadline; final submission. Approves new dependencies and config changes. | |
| **B. UI & learner flow** | `src/App.tsx`, `src/components/`, `src/hooks/`, `src/lib/api.ts`, `src/index.css` | The experience a juror clicks through: the loop, both outcomes visible, loading and error states, mobile width, screenshots for the deck. | |
| **C. AI, server & deploy** | `server/`, `.env.example`, hosting config | Collecting the AWS and OpenRouter keys at the Reply desk (Saturday 09:00–20:00); prompts and model calls; guardrails in code; fallback when the model fails; logs; the public demo URL. | |
| **D. Content, testing & evidence** | `src/mocks/questions.ts` (or the idea's content files), `tests/`, `docs/playtests.md` | Course content grounded in our TU/e courses; recruiting testers at the venue; the AI persona testers; the playtest log, keeping observed and simulated results apart. This is the "Testing" deliverable and the evidence for Impact. | |

**Cross-cutting, also assign by name:**

| Duty | Owner |
|---|---|
| Pitch speaker(s) | |
| Live demo driver on stage | |
| Keeps the time and calls feature freeze | |

## How we assign

When the idea is chosen, each person names a first and a second choice. Where two people want the same role, the one whose strengths fit the chosen idea takes it. Record the result here and in [`decisions.md`](decisions.md).
