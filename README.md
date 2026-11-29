# Vitruvian

hackaTUM 2026 · Reply Student Tech Clash: *AI on Campus DE* (brief: [studentclash.reply.com](https://studentclash.reply.com/challenges/AI_on_Campus_DE.html); Reply's decks: [`docs/reply/`](docs/reply/)).

## What it is
Vitruvian makes sure every student arrives at a lecture prepared. The teacher uploads the lecture's slides, textbook and past exams, and agrees a short, high-level roadmap with an AI. Each student works through that roadmap before the lecture with an AI tutor, in **Prepare**: a short check-in round routes the student to **visual** (interactive, 3Blue1Brown-style explanations) or **Socratic** (questions that build connected understanding), and the student can switch. When the tutor sees a student cannot follow a concept, that student's roadmap grows to cover the neighbouring concepts. **Practice**, the second mode, works through the teacher's past exams towards the exam. What the student learns is kept as concept notes.

- **For:** university teachers (they set content, dates and the roadmap) and their students (they prepare and practise).
- **Demo course:** a pre-calculus introduction before a first calculus lecture, plus a second lecture (the derivative as a function) that builds on the first and reads the students' notes from it.
- **AI's role:** one tutor agent per session, steered by the session's mode. Code enforces what the model may do: tool allowlist per mode, validated roadmap changes, turn ending, what is revealed. See [`docs/agent-harness/core-loop/README.md`](docs/agent-harness/core-loop/README.md).
- **Licence:** AGPL-3.0 (`LICENSE`, `NOTICE`).

## Run Vitruvian locally
```bash
pnpm install
cp .env.example .env            # fill in the AWS values; never commit .env
docker compose up -d db         # Postgres 16
pnpm db:push                    # create the tables
pnpm db:seed                    # demo teacher, two students, one pre-calculus lecture
pnpm dev                        # http://localhost:5173
```
Without `DATABASE_URL` (skip the `docker` and `db:` lines) the API runs on a seeded in-memory store, so the UI and API work with no database; nothing persists across restarts.
Vitruvian always calls live Bedrock, so the AWS variables are required (region `eu-west-1`; rules in [`CLAUDE.md`](CLAUDE.md)). The demo entry page has a Teacher button and a Student button, no login.

| Command | What it does |
|---|---|
| `pnpm dev` | Vite (:5173) + API (:8797), `/api` proxied |
| `pnpm check` | lint + typecheck + tests + build (same as CI) |
| `pnpm build && pnpm start` | production: one Node process serves the app and the API |
| `pnpm mode:repl <mode>` | talk to one tutoring mode in the terminal (live Bedrock) |
| `pnpm test:live` | live smoke check against Bedrock |
| `pnpm persona:run [outDir]` | scripted students (strong, struggling, confused) through the four student modes on live Bedrock; one markdown transcript per pair |
| `pnpm db:push` / `pnpm db:seed` | create the Postgres schema / load the demo course |

## Demo steps
TODO (filled in Phase 3, once the demo path runs end to end). The path is described in [phase 2](docs/phases/phase-2-integration/README.md).

## What is functional vs simulated
TODO (Phase 3; Reply asks for this in the README).

## Docs
- Conventions for people and coding agents: [`CLAUDE.md`](CLAUDE.md)
- Index of all docs and reading order: [`docs/README.md`](docs/README.md); what the app is: [`docs/product/`](docs/product/)
- Deadlines and phase status: [`TASKS.md`](TASKS.md); tasks and results per phase: [`docs/phases/`](docs/phases/)
- Decisions: [`docs/decisions.md`](docs/decisions.md) · who owns what: [`docs/roles.md`](docs/roles.md)
- Parts: `docs/foundation/`, `docs/agent-harness/`, `docs/design/`, `docs/marketing/` (one folder per item)
- How to push and what a PR needs: [`docs/COLLABORATION.md`](docs/COLLABORATION.md)

## Collaboration

- `main` of `gonnzalofr/hackaTUM-reply` is the source of truth. Every PR on it is reviewed by the HackaTum bot on its latest commit; it merges once CI is green and the bot has approved that commit, and HackaTum merges it. Pushing a fix dismisses the approval and the review reruns. Don't self-merge. (gonnzalofr's own and import PRs can't be self-approved; they merge via the admin bypass, only after a clean review of that commit and green CI.)
- [gonnzalofr/hackaTUM-reply-collab](https://github.com/gonnzalofr/hackaTUM-reply-collab) ("the copy") is synced from `main` on every push; only the sync can update the copy's `main`, so nobody merges there. The collaborator works there on branches; reviewed PRs are imported into `gonnzalofr/hackaTUM-reply` as one squashed commit, merged there, and the copy's PR is closed with a link to the import PR.
