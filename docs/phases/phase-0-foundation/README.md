# Phase 0: foundation

Owner: the collaborator with Claude. The skeleton blocked the lanes ([phase 1](../phase-1-lanes/README.md)); it is on main since #38, so the lanes run. The tasks still open below (demo access control, `mafs` and its browser spike) do not block them. Parts that need AWS go first, while the Reply desk is open (until Saturday 20:00). Proposed finish: Saturday about 21:00, the collaborator to confirm.

Goal: a skeleton every lane can build on, a live model that works from the app, and a public URL.

Rule for every task: one branch, one PR, `pnpm check` green; a task is done only when its done-check passes. Owners and handles: [`../../roles.md`](../../roles.md).

## Tasks

| Task | Owner | Done when | Status (Sat 23:00) |
|---|---|---|---|
| Programmatic AWS keys for the team account in `.env` on the host (the console password does not work for the SDK) | the collaborator | `aws sts get-caller-identity` works with the keys | Key created and in `.env`; Bedrock calls succeed with it. The `sts` check itself was not run |
| Model access probe on `bedrock-runtime` (`AnthropicBedrock` client, EU inference profiles `eu.anthropic.*`) in `eu-west-1`; pin `BEDROCK_MODEL` to one that works | the collaborator + Claude | one call per model logged with latency; `.env.example` has the pinned id | Done: Haiku 5.5 is the model (decided 18:00); pin it in the skeleton PR |
| One tool round trip on `bedrock-runtime`: tool use, streaming, `z.toJSONSchema` schema accepted, prompt caching | the collaborator + Claude | a script sends a tool-using request and gets a `tool_use` plus a `tool_result` turn back | Tool use and streaming done on Haiku 5.5. Schema acceptance and prompt caching not yet reported |
| EC2 t3.medium + Caddy + Postgres up ([hosting](../../foundation/hosting-aws/README.md)) | the collaborator | `https://<ip>.sslip.io/api/health` returns 200 from the public internet | Done: the server runs the skeleton behind the demo gate; the gate's code is collab PR #27 (not yet on main) |
| Skeleton: folders from [architecture](../../foundation/architecture/README.md), one file per module holding a `TODO` comment, `docker-compose.yml`, `pnpm db:push` | the collaborator + Claude | `pnpm check` green on the skeleton; every mode folder exists and is registered | Done: on main (#38) |
| Contracts: `shared/core.ts`, `shared/roadmap.ts`, one empty `shared/modes/<mode>.ts` per mode | the collaborator + Claude | server and client both import them; `pnpm check` green | Done: on main (#38) |
| DB schema (core tables, `meta jsonb` on key tables), frozen after this PR | the collaborator | `pnpm db:push` creates all tables on a fresh Postgres | Done: on main (#38) |
| `ModeModule` interface and a `runTurn` with one dummy tool ([core loop](../../agent-harness/core-loop/README.md)) | the collaborator + Claude | `pnpm mode:repl socratic` completes one live turn with the dummy tool | Done: on main (#38), with `pnpm mode:repl` and `pnpm test:live` |
| Persona-test hooks: JSON turn API, `X-User-Id` header auth, `turn_logs`, `/debug/visual/:id` stub | the collaborator + Claude | each hook has a call or a row that proves it | Done: on main (#38): `X-User-Id` auth, JSON turn API, `turn_logs`, `/debug/visual/:id` |
| Design-system base: tokens, dark and light theme, coss primitives, app shell with role switch | the collaborator | shell renders in both themes; teacher and student buttons on the entry page | Done: on main (#50): coss primitives on Linear's tokens, dark and light, gallery at `/debug/gallery` |
| All agreed packages installed once (`mafs`, `katex`, `mathjs`, `drizzle-orm`, `postgres`, `pdfjs-dist`, `lucide-react`, coss deps) | the collaborator | one PR touching `package.json` and the lockfile; lanes add none | Mostly done (#38, #50); `mafs` is not installed yet |
| `LICENSE` (AGPL-3.0) and `NOTICE`; `.env.example` rewritten (no `DEMO_MODE`, add `DATABASE_URL`) | the collaborator | file present; `.env.example` matches `server/env.ts` | Done: on main (#38) |
| Mafs real-browser spike on React 19.3 (drag and resize; pnpm override for `use-resize-observer` peer) | Gonzalo | a page with a draggable point works in Chrome; result noted in [visual](../../agent-harness/visual/README.md) | open |

Status "open" means no report reached the tracker; it does not mean untouched.

## Decisions and results

Decisions that shaped this phase (hosting, database, mode folders, persona hooks, scope cuts, plan before building): the 16:10 and 16:55 entries of [`../../decisions.md`](../../decisions.md).

### AWS access and models (probe, Saturday 17:00)
- **Access key:** created in the console for the team's IAM user (description `team18-vitruvian-local-dev`) and written to `.env` (local, git-ignored, `chmod 600`), region `eu-west-1`. It never goes in the repo.
- **Bedrock Mantle is denied.** The event policy `hackatum-student-bedrock-models` explicitly denies `bedrock-mantle:CreateInference` for the team, so the `AnthropicBedrockMantle` client does not work for us.
- **`bedrock-runtime` with the `AnthropicBedrock` client:**

| Model (EU profile unless noted) | Result |
|---|---|
| `eu.anthropic.claude-haiku-5-5` | works: 0.7 s (676 ms) for a one-word reply |
| Sonnet 5.5 (`eu.`, `global.` and plain id), Opus 5.5, Sonnet 4.6, Sonnet 4.5, Haiku 4.5 | explicitly denied by the same policy |

- **Tool round trip with streaming on Haiku 5.5:** the tool call arrives in 2.8 s in total (first event 2.5 s); the answer after the tool result takes 1.6 s. `output_config.effort` is accepted.

### Decided (18:00): Claude Haiku 5.5
The model is `eu.anthropic.claude-haiku-5-5` through the `AnthropicBedrock` client on `bedrock-runtime`, for every call: the only Claude model the event account allows ([`../../decisions.md`](../../decisions.md), 18:00). `.env.example` and `server/llm.ts` now use `BEDROCK_MODEL` and `AnthropicBedrock` on `main` (the variable is `LLM_MODEL` since 2026-11-29, see [`../../decisions.md`](../../decisions.md)).
