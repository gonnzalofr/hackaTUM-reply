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

## Current state
- **The app** has the agent loop, five modes (`teacher-roadmap`, `diagnose`, `visual`, `socratic`, `practice`), the design system, the demo gate and the teacher and student screens; the Teach Kai prototype is gone (git history keeps it). Build inside your item's folders ([`docs/roles.md`](docs/roles.md)); mode owners work in `server/agent/modes/<mode>/`, `shared/modes/<mode>.ts` and their UI card, and never edit `server/agent/core/` or the frozen contracts (the files listed for the collaborator in "Ask before touching"): ask the core owner on an issue.
- **Model: Claude Haiku 5.5** (`eu.anthropic.claude-haiku-5-5`) through the `AnthropicBedrock` client on `bedrock-runtime`, `eu-west-1` (`LLM_PROVIDER=bedrock`, `LLM_MODEL`). It is the only Claude model Reply's account allows; the Mantle endpoint is denied ([probe](docs/phases/phase-0-foundation/README.md#aws-access-and-models-probe-saturday-1700)). Thinking blocks are bound to the conversation prefix: the transcript is append-only and the tutor's reasoning is replayed; only a mode switch drops earlier reasoning ([core loop](docs/agent-harness/core-loop/README.md)).
- **Prototypes that became parts:** the visual studio (`visuals/`, `public/visuals/`, `src/visuals/`, `tests/visuals.test.ts`, [cookbook](docs/agent-harness/visual/cookbook.md); its manifest is the scene catalog of the visual mode; the tutor's card shows labs only, the Manim clips stay in the Visual Hub) and the Socratic follow-up pipeline (`server/socratic/`, `tests/socratic-*.test.ts`, model via `LLM_MODEL` like every other call), called from `server/agent/modes/socratic/`.

## What Vitruvian is
Vitruvian is a web app for universities, used by individual teachers: the teacher uploads a lecture's material and agrees a short roadmap with an AI, and every student works through that roadmap before the lecture (visual explanations, Socratic questions) and practises on past exams afterwards. The goal is that all students arrive at the lecture prepared and understanding the ideas intuitively. One cloud agent, steered by a per-session mode, does the tutoring; the demo course is a pre-calculus introduction.

## Stack and commands
- **Stack:** Vite + React 19 + TypeScript + Tailwind v4 + coss (UI: Base UI primitives via the shadcn CLI; skills `coss` and `vitruvian-design`) · Hono on Node (API and SSE, `server/`) · Zod · Postgres 16 + Drizzle · KaTeX + temml + Pele (diagrams; the visuals are the manifest catalog and the labs in `src/visuals/`) · Vitest · oxlint
- **AI:** Claude on Amazon Bedrock (`@anthropic-ai/bedrock-sdk`), our own tool loop in `server/agent/`. Client and model: `AnthropicBedrock`, Haiku 5.5 (see Current state); model id in env `LLM_MODEL`.
- **Package manager:** pnpm 12 (pinned in `packageManager`), Node ≥ 22
- **Dev:** `pnpm dev` (Vite :5173, API :8797, `/api` proxied). Without `DATABASE_URL` the API uses a seeded in-memory store (demo users, the pre-calculus lecture). With Postgres: `docker compose up -d db`, set `DATABASE_URL`, `pnpm db:push && pnpm db:seed`.
- **Verify all (before every PR):** `pnpm check` = lint + typecheck + test + build (same as CI)
- **Prod:** `pnpm build && pnpm start` (one Node process serves `dist/` and `/api`; respects `PORT`)
- **Optional Visuals toolchain (Python/Docker):** pre-rendered Manim Community assets live in `public/visuals/` (`./visuals/render.sh` rebuilds them via pinned Docker digest; `visuals/render_template.py` is a standalone prototype CLI not yet wired to `server/`). Not required for `pnpm dev` or `pnpm check`. Usage: [`docs/agent-harness/visual/cookbook.md`](docs/agent-harness/visual/cookbook.md).
- **Agent tools:** `pnpm mode:repl <mode>` (talk to one mode live), `pnpm test:live` (live Bedrock smoke test; needs AWS keys in `.env`), `pnpm persona:run [outDir]` (scripted students through the four student modes, live Bedrock), `pnpm db:push`, `pnpm db:seed`

## Hard rules
- **Every UI change uses the project's two design skills and nothing else.** Before building or restyling any page, card, chart or component, load `vitruvian-design` (the look: Linear's identity, the theme in `src/index.css`) and `coss` (the components in `src/components/ui/`; charts in `src/components/data/`). Do not use any other design, frontend or UI skill or plugin, any other component or chart library, or hand-picked colours (hex, `slate-*`, `white`): only the theme's classes. Check the result against `/debug/gallery` in dark and light.
- **AI calls only on the server** (`server/`). Never put a key or secret in a `VITE_*` variable, in the repo or in a log. Never commit `.env`.
- **Model:** Haiku 5.5 for every call (Current state). Any other model needs a decision line in `docs/decisions.md`.
- **No canned model replies in the app.** Dev and prod always call live Bedrock. A scripted fake model exists only in unit tests (`pnpm test`, CI); `pnpm test:live` is the live smoke check. Precomputed demo material means seed content and scene JSON, never model replies.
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
| `server/agent/core/` (including `contracts.ts`), `server/agent/modes/index.ts`, `shared/core.ts`, `shared/roadmap.ts`, `server/db/schema.ts`, `server/db/ports.ts` | the collaborator |
| `src/features/session/` (tool-card registry), `.env.example`, `docs/decisions.md` | the collaborator |
| `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `.oxlintrc.json`, `index.html`, `src/main.tsx` | the collaborator |
| `.github/**` (workflows, PR template), `scripts/import-collab.sh`, `scripts/mirror-issues.sh`, branch protection and rulesets | Gonzalo |
| `docs/reply/**` | nobody (read-only) |

Who owns every other folder: [`docs/roles.md`](docs/roles.md). Stay inside your folders; do not refactor files you do not own.

## AWS rules (from the event, binding)
From Bart's PR #12; Reply's deck itself confirms the region, small/mid instances, no GPUs and no secrets in Git.
- **Region `eu-west-1` only.** The team's services only work there (default `AWS_REGION` in `server/env.ts`).
- **Prefix everything you create with `team18-`**, especially global names: IAM roles and policies, S3 buckets, CloudFront.
- **Bedrock is EU only.** Use EU routing: on `bedrock-runtime`, use the `eu.` inference profiles (e.g. `eu.amazon.nova-lite-v1:0`). Claude requests use `AnthropicBedrock` with `eu.anthropic.claude-haiku-5-5`.
- **Small and mid-size instances only** (EC2, SageMaker, RDS), no GPUs. Databases: RDS MySQL, MariaDB or PostgreSQL.
- **Stop or delete what you don't use.** Access ends with the event and the accounts are wiped, so keep all code in our Git repo.
- **Never commit secrets** (access keys, passwords), not even to a private repo.

## Working with AI agents here
- One task from the current phase's table in `docs/phases/` at a time. Do not loop on a failing command without reading the error.
- Coding agents (Claude Code): Sonnet for routine work, Opus only for hard architecture or bugs. `/clear` between tasks.
- Changing a prompt fragment: run it live with `pnpm mode:repl <mode>` and note the result in the item's README.
