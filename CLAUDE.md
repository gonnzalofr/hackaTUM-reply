# Project Guidelines (hackaTUM 2026 · Reply "AI on Campus DE")

## Read before coding
These load into every agent session automatically; follow them:
@TASKS.md
@docs/decisions.md
@docs/roles.md

`TASKS.md` is the board (deadlines, phase status, cut list); each phase's tasks and results are in `docs/phases/`. `docs/decisions.md` holds settled decisions, newest first: do not contradict them. Record a decision you take in your item's README and in your PR description; the collaborator adds it to `docs/decisions.md`. Then:
0. What the app is and how learning works: [`docs/README.md`](docs/README.md) (index and reading order) and [`docs/product/`](docs/product/) (vision, learning model, problems). Skim them once; they explain why the rules below exist.
1. Read **only your own** `docs/<part>/<item>/README.md` (owners in `docs/roles.md`). Read another item's doc only when your interface touches it.
2. Before touching the agent loop, tools or a mode: [`docs/agent-harness/core-loop/README.md`](docs/agent-harness/core-loop/README.md).

Brief: https://studentclash.reply.com/challenges/AI_on_Campus_DE.html. Reply's decks are in `docs/reply/` (reference only, never edit). Rubric and taglines: [`docs/marketing/problem-pain/README.md`](docs/marketing/problem-pain/README.md).

## Current state (Saturday 2026-11-28, evening)
- **The code in `src/`, `server/` and `tests/` is still the Teach Kai prototype** (GAD, Kai). The Phase 0 skeleton PR replaces it as a whole; do not build new features on it. Commands marked "after Phase 0" below do not work yet. Until then the prototype's own rules hold:
  - Run: `pnpm install`, `cp .env.example .env` (`DEMO_MODE=true` by default, no AWS needed), `pnpm dev`. Live AI: `DEMO_MODE=false` plus AWS keys. **The prototype's live path still calls the denied Mantle endpoint with `anthropic.claude-opus-5-5`** (`server/llm.ts:21`, `server/env.ts:24`, `.env.example`), so on Reply's account it always falls back to the offline grader; the switch to `AnthropicBedrock` + Haiku 5.5 happens in the Phase 0 skeleton PR ([phase 0](docs/phases/phase-0-foundation/README.md)).
  - `/` opens `Teach Kai (Socratic)` (`#socratic`); `#visuals` opens the Pre-Lecture Visual Studio.
  - `src/mocks/questions.ts` and `src/mocks/graph.ts` are server-only (they hold the answers); the UI gets `PublicQuestion`s from `GET /api/questions` and the stripped `PublicKnowledgeGraph` from `GET /api/graph`.
  - Shared types live in `src/types/contracts.ts` (and `src/types/knowledgeGraph.ts`).
  - Never send key-claim texts, misconception corrections, probes or non-planted misconception texts to the client. Checks: a grep of `dist/` for a claim text after `pnpm build`, and `tests/knowledgeGraph.test.ts`.
  - Learner progress lives in `localStorage` (`useLearnerState`); wrap every storage access in try/catch.
  - Owners of the prototype files until Phase 0: the collaborator for `src/lib/learning.ts`, `src/lib/knowledgeGraph.ts`, `src/types/knowledgeGraph.ts` and `src/mocks/*`; Gonzalo for the visual studio (`visuals/`, `public/visuals/`, `src/visuals/`, `tests/visuals.test.ts`, [`docs/agent-harness/visual/cookbook.md`](docs/agent-harness/visual/cookbook.md)).
  - **The Socratic follow-up prototype (PR #27)** lives in `server/socratic/` (engagement, digression, follow-up, explain; `lesson.ts`, `examples/`) with tests `tests/socratic-*.test.ts`. It already calls `AnthropicBedrock` with Haiku 5.5 through `SOCRATIC_MODEL` (`.env.example`, `server/env.ts`), separate from the Mantle path above. Owned by the Socratic owner (Bart) until Phase 0 replaces or absorbs it; its multiple-choice design is adopted by the Socratic owner (18:30); how it plugs into the core loop is open ([Socratic mode](docs/agent-harness/socratic/README.md), [decision](docs/decisions.md), preliminary thresholds in [`docs/socratic-to-revise.md`](docs/socratic-to-revise.md)).
  - Every model failure degrades to the offline grader (`source: "fallback"`). Do not delete `DEMO_MODE` or the fallback outside the skeleton PR.
- **Model: Claude Haiku 5.5** (`eu.anthropic.claude-haiku-5-5`) through the `AnthropicBedrock` client on `bedrock-runtime`, `eu-west-1`. It is the only Claude model Reply's account allows; the Mantle endpoint is denied ([probe](docs/phases/phase-0-foundation/README.md#aws-access-and-models-probe-saturday-1700)).

## What Vitruvian is
Vitruvian is a web app for universities, used by individual teachers: the teacher uploads a lecture's material and agrees a short roadmap with an AI, and every student works through that roadmap before the lecture (visual explanations, Socratic questions) and practises on past exams afterwards. The goal is that all students arrive at the lecture prepared and understanding the ideas intuitively. One cloud agent, steered by a per-session mode, does the tutoring; the demo course is a pre-calculus introduction.

## Stack and commands
- **Stack:** Vite + React 19 + TypeScript + Tailwind v4 + coss (UI: Base UI primitives via the shadcn CLI; skills `coss` and `vitruvian-design`) · Hono on Node (API and SSE, `server/`) · Zod · Postgres 16 + Drizzle · Mafs + KaTeX + mathjs (visuals) · Vitest · oxlint
- **AI:** Claude on Amazon Bedrock (`@anthropic-ai/bedrock-sdk`), our own tool loop in `server/agent/`. Client and model: `AnthropicBedrock`, Haiku 5.5 (see Current state). Model id in env `BEDROCK_MODEL`.
- **Package manager:** pnpm 12 (pinned in `packageManager`), Node ≥ 22
- **Dev (after Phase 0):** `docker compose up -d db`, then `pnpm dev` (Vite :5173, API :8797, `/api` proxied)
- **Verify all (before every PR):** `pnpm check` = lint + typecheck + test + build (same as CI)
- **Prod:** `pnpm build && pnpm start` (one Node process serves `dist/` and `/api`; respects `PORT`); works on the prototype today
- **Optional Visuals toolchain (Python/Docker):** pre-rendered Manim Community assets live in `public/visuals/` (`./visuals/render.sh` rebuilds them via pinned Docker digest; `visuals/render_template.py` is a standalone prototype CLI not yet wired to `server/`). Not required for `pnpm dev` or `pnpm check`. Usage: [`docs/agent-harness/visual/cookbook.md`](docs/agent-harness/visual/cookbook.md).
- **Planned in Phase 0** (see [`docs/phases/phase-0-foundation/`](docs/phases/phase-0-foundation/README.md)): `pnpm mode:repl <mode>`, `pnpm test:live`, `pnpm db:push`

## Hard rules
- **AI calls only on the server** (`server/`). Never put a key or secret in a `VITE_*` variable, in the repo or in a log. Never commit `.env`.
- **Model:** Haiku 5.5 for every call (Current state). Any other model needs a decision line in `docs/decisions.md`.
- **No canned model replies in the new app (after Phase 0).** Dev and prod then always call live Bedrock. A scripted fake model exists only in unit tests (`pnpm test`, CI); `pnpm test:live` is the live smoke check. Precomputed demo material means seed content and scene JSON, never model replies.
- **Code decides, the model phrases.** Mode, roadmap changes, turn ending and what is revealed are enforced in code (we never rely on forced `tool_choice`: it returns 400 on the newest Claude models, so the guards live in our loop).
- **Mode modules never edit `server/agent/core/`.** A mode adds its own prompt fragments, tools and UI card inside its folder. A change core needs (new UI part type, new input type, new shared field) goes to the collaborator first.
- **Contracts are split per mode** (`shared/`): you edit your mode's file, never another's. Server tool and UI card import the same Zod schema.
- **The student never sees answers early.** Solution texts, key claims and exam solutions stay on the server until earned.
- **Everything reaches `main` through a pull request**, on a short-lived branch, one topic per PR: [`docs/COLLABORATION.md`](docs/COLLABORATION.md). Never push to `main`. The collaborator opens PRs in the collab copy (`gonnzalofr/hackaTUM-reply-collab`); Gonzalo, Bart and Jaime open them in `gonnzalofr/hackaTUM-reply` ([who works where](docs/COLLABORATION.md#who-works-where)). The `main` ruleset requires 1 approving review of the latest push plus CI (`App (pnpm check)`, `Shell scripts`), squash only. HackaTum (the review bot) reviews every PR's latest commit, approves it or requests changes, and merges (squash) once CI is green and it has approved that commit. Pushing a fix dismisses the approval and the review reruns. gonnzalofr's own and import PRs can't be self-approved, so they merge via the admin bypass, only after a clean review of that exact commit and green CI. Don't self-merge, and nobody merges in the copy (only the sync updates its `main`; its PRs are imported and closed).
- **Language:** English in docs, code, commits and issues.

## Ask before touching
| Path | Ask |
|---|---|
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (new dependency) | the collaborator |
| `server/agent/core/`, `server/agent/modes/index.ts`, `shared/core.ts`, `shared/roadmap.ts`, `server/db/schema.ts` | the collaborator |
| `src/features/session/` (tool-card registry), `.env.example`, `docs/decisions.md` | the collaborator |
| `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `.oxlintrc.json`, `index.html`, `src/main.tsx` | the collaborator |
| `.github/**` (workflows, PR template), `scripts/import-collab.sh`, `scripts/mirror-issues.sh`, branch protection and rulesets | Gonzalo |
| `docs/reply/**` | nobody (read-only) |

Who owns every other folder: [`docs/roles.md`](docs/roles.md). Stay inside your folders; do not refactor files you do not own.

## AWS rules (from the event, binding)
From Bart's PR #12; Reply's deck itself confirms the region, small/mid instances, no GPUs and no secrets in Git.
- **Region `eu-west-1` only.** The team's services only work there (default `AWS_REGION` in `server/env.ts`).
- **Prefix everything you create with `team18-`**, especially global names: IAM roles and policies, S3 buckets, CloudFront.
- **Bedrock is EU only.** Use EU routing: on `bedrock-runtime`, use the `eu.` inference profiles (e.g. `eu.amazon.nova-lite-v1:0`). Our Mantle client in `eu-west-1` takes `anthropic.claude-*` IDs. *(Superseded by the 17:00 probe: Mantle is denied; use `AnthropicBedrock` with `eu.anthropic.claude-haiku-5-5`.)*
- **Small and mid-size instances only** (EC2, SageMaker, RDS), no GPUs. Databases: RDS MySQL, MariaDB or PostgreSQL.
- **Stop or delete what you don't use.** Access ends with the event and the accounts are wiped, so keep all code in our Git repo.
- **Never commit secrets** (access keys, passwords), not even to a private repo.

## Working with AI agents here
- One task from the current phase's table in `docs/phases/` at a time. Do not loop on a failing command without reading the error.
- Coding agents (Claude Code): Sonnet for routine work, Opus only for hard architecture or bugs. `/clear` between tasks.
- Changing a prompt fragment: run it live with `pnpm mode:repl <mode>` and note the result in the item's README.
