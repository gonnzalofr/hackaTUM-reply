# Vitruvian Architecture & Agent Design Consultation (hackaTUM 2026)

> Context baseline: 4 teammates (the collaborator, Gonzalo, Bart/Tomé, Jaime), ~17.5 hours to Sunday 10:00 deadline, ~3.5 hours until Reply desk closes (Sat 20:00), Vite + React 19 + Hono + Zod + pnpm + Amazon Bedrock (Claude Sonnet).

---

## 1. Hosting on one server

**Recommendation:** Single **EC2 `t3.medium`** (2 vCPU, 4 GB RAM, Ubuntu 24.04 LTS, 30 GB gp3 EBS, Elastic IP) in the team's AWS region (`eu-central-1`), running a 3-service **Docker Compose** stack: `caddy` (HTTPS reverse proxy), `app` (Node 22 + Hono serving `dist/` + `/api` + SSE), and `db` (PostgreSQL 16). Deploy via a 15-line SSH script triggered by GitHub Actions on `main` (and runnable manually).

**Reasoning:**
- **Zero-domain HTTPS in 60 seconds:** Point Caddy's `Caddyfile` at `<elastic-ip-with-dashes>.sslip.io` (or `.nip.io`). Once ports 80 and 443 are open in the EC2 Security Group, Caddy auto-provisions a valid Let's Encrypt TLS cert with no Route 53 or domain purchase.
- **SSE streaming safety:** Configure Caddy with `flush_interval -1` on `/api/*` so Hono's `streamSSE` tokens reach the browser immediately without proxy buffering.
- **Docker Compose over raw pm2/systemd:** Eliminates Node/pnpm/Postgres version drift between laptops and EC2, keeps dev and prod identical (`docker compose up -d db` locally), gives `restart: unless-stopped`, and lets you tag a known-good image (`vitruvian:demo-safe`) before risky Sunday-morning merges.
- **Simplest GitHub deploy flow:** On push to `gonnzalofr/hackaTUM-reply`'s `main`, a GitHub Actions job SSHes into EC2 and runs `git pull --ff-only && docker compose up -d --build app`. Keep `.env` (AWS Bedrock creds, `DATABASE_URL`) directly on the EC2 host (`chmod 600`), never in git. Skip ECR, CDK, Terraform, and Lambda.
- **Keep AWS services tight:** Use S3 only for raw uploaded PDFs (if bucket IAM works smoothly; otherwise local Docker volume `/data/uploads` behind a 2-method `BlobStore` interface). Do not split compute across EC2 + Lambda + AgentCore.

**Main risk:** Hitting Reply AWS IAM limits (blocked EC2 types, security groups, or Bedrock model access) *after* the Reply desk closes at 20:00 today, or breaking the live box right before pitching. **Mitigation:** Provision the EC2 + Elastic IP + Caddy + `/api/health` in the next 60 minutes while the desk is open, and freeze auto-deploys 60 minutes before Sunday 10:00.

---

## 2. Database: PostgreSQL vs SQLite vs DynamoDB

**Recommendation:** **PostgreSQL 16 in Docker Compose on the same EC2** (not RDS), accessed via **Drizzle ORM (`drizzle-orm` + `postgres` [postgres.js] + `drizzle-kit push`)**. Store concept notes (markdown + structured metadata) and extracted document chunks in PostgreSQL; store raw uploaded PDF binaries in S3 (or a mounted volume fallback).

**Reasoning:**
- **Why PostgreSQL wins over SQLite here:** You have a multi-user web app *plus* a planned concurrent Haiku persona swarm hitting `/api/turn` simultaneously. SQLite's single-writer lock (`SQLITE_BUSY`) creates flaky 500s under concurrent multi-turn writes, whereas Postgres gives real row-level locking (`SELECT ... FOR UPDATE` / advisory locks) to cleanly enforce the reference tutor's "one turn at a time per session → 409" invariant.
- **Why PostgreSQL crushes DynamoDB for a 17-hour build:** Your domain is inherently relational (`users` → `courses` → `lectures` → `documents` → `roadmaps` → `student_roadmaps` → `sessions` → `concept_notes`). DynamoDB forces single-table/GSI ceremony and has a **400 KB item limit** that long tool-heavy chat transcripts and visual scene specs will hit.
- **Why co-located Docker Postgres instead of RDS:** Reply's `deep-dive.md` does not even list RDS among the highlighted services (high chance of IAM denial or VPC/subnet-group time sink). Local Docker Postgres on the same EC2 gives sub-millisecond localhost queries, zero VPC debugging, and identical dev/prod setup.
- **JSONB + built-in full-text search:** Keep structured relational columns for foreign keys/status, `jsonb` for roadmap DAGs, message transcripts, and visual `SceneSpec`s, and Postgres `tsvector` for `read_material` chunk search and concept lookup—no separate search engine or rebuildable index file.
- **Why concept notes belong in Postgres (not flat files on S3/disk):** One source of truth eliminates disk-vs-index sync bugs and enables transactional dedup (`UNIQUE` constraints on `(course_id, slug)` and aliases). Keep a `markdown` text column so LLMs still read clean markdown, plus a 15-line `/api/courses/:id/export.zip` endpoint if you want downloadable `.md` files.
- **Why Drizzle over Prisma / Kysely / raw `pg`:** Zero codegen/binary-engine Docker pain (unlike Prisma), instant schema iteration via `drizzle-kit push` without hand-writing migrations (unlike Kysely/raw `pg`), and clean `jsonb.$type<T>()` sharing your Zod types.

**Main risk:** Schema merge conflicts across 4 developers editing `server/db/schema.ts`, or wiping the live DB with `docker compose down -v`. **Mitigation:** the collaborator defines and freezes the core 8 tables in Phase 0 with a `meta jsonb` escape hatch on key tables so mode owners rarely need DDL changes.

---

## 3. The reference tutor's single-agent design applied to Vitruvian

**Recommendation:** Copy the reference tutor's **architecture**, not its packages. Build one ~120-line stateless `runTurn()` loop directly on `AnthropicBedrockMantle` (already in `server/llm.ts`), driven by an explicit `SessionMode` (`visual | socratic | practice | teacher_roadmap`) that selects the prompt fragments, tool allowlist, and code-side guards per turn.

**Reasoning:**
- **How the reference tutor actually switches modes (verified in its source code):**
  1. Every HTTP POST reconstructs a fresh agent from the persisted transcript (`messages`), runs one turn, persists appended messages, and discards the agent.
  2. Prompts compose from plain numbered markdown files (a system prompt file + numbered per-kind files + numbered shared files) with **zero per-user templating**, keeping the system prompt static for prompt caching. Dynamic state enters only through the transcript (tool arguments such as the end of the probe and the plan initialisation, and synthetic marker messages for the hand-over and the next problem).
  3. Within a teach session, the reference tutor folds the transcript to flip `prober` → `teacher` after a clean end-of-probe tool result; `practice` is a separate session kind riding the exact same loop and chat pipeline.
  4. Question/problem tools (`quiz`, `explain`, `problem`) are **terminal** (`terminate: true` + `finishTurn` mixed-batch stopper): a valid call ends the turn immediately and the learner's UI reply arrives as that call's `tool_result` on the next POST. Validation errors (`isError: true`) do *not* terminate, so the model self-repairs inside the same turn.
- **Mapping onto Vitruvian's 4 modes:**
  - `visual`: shared tools (`read_material`, `flag_struggle`, `upsert_concept_note`) + `show_visual` (non-terminal; validates `SceneSpec` via Zod + mathjs and bounces errors back to the model) + `ask_check` (terminal; quick prediction/check MCQ with confidence + thinking field).
  - `socratic`: shared tools + `ask_socratic` (terminal; open/applied question where model commits `correctAnswer`/rubric before seeing the student's reply, the reference tutor's explain pattern) + `read_concept_note`. Prompts lifted/adapted from the reference tutor's teaching prompts (method, teaching, predictions, question principles) with the check-every-step rule softened.
  - `practice`: `pose_exam_problem` (terminal; pulls uploaded past-exam question verbatim + commits `modelSolution`, gated by the reference tutor's intra-turn practice gate), `conclude_problem` (records outcome, hint rung R0–R5, missClass; returns `CONCLUDE_ACK_TEXT`), `flag_struggle`. Prompts lifted from the reference tutor's practice prompts (base and doctrine).
  - `teacher_roadmap`: `read_material` + `propose_roadmap` (emits a validated 3–8 node acyclic high-level DAG JSON rendered live for the lecturer to tweak/approve).
- **What MUST stay identical to the reference tutor:** Stateless per-turn rebuild; file-sorted static prompt composition (cached prefix!); terminal question/problem tools where student UI replies become `tool_result`; distinct tool names per mode (`ask_check` vs `ask_socratic` vs `pose_exam_problem`) so the model doesn't bleed habits across modes; code-side guards (mandatory because `tool_choice: any/tool` returns 400 on Sonnet 5.5 — enforce max 1 terminal tool, narration-before-question, mode allowlist, and max 6 loop iterations in code).
- **What MUST change for our multi-user web app:**
  1. **Explicit `mode` on the session row, not transcript-inferred:** Unlike the reference tutor's one-way `probe → teach` ratchet, Vitruvian students actively choose and switch between `visual`, `socratic`, and `practice` (S16, S37). Store `mode` + `currentConceptId` on `sessions`; when the student switches mode mid-session, inject a synthetic marker message (`[MODE SWITCHED TO SOCRATIC — concept: <slug>]`) into the transcript.
  2. **Multi-tenant `TurnContext` + Postgres turn locks:** Every tool executes with `{ userId, role, courseId, lectureId, sessionId }` so `read_material` is course-scoped, `teacher_roadmap` rejects students, and DB locks prevent concurrent turn clobbering.
  3. **Structured roadmap/progress state in DB:** Pass a compact read-only `<roadmap_state>` block in the latest user turn (or initial session context) rather than templating the system prompt, preserving prompt cache hits.
  4. **Drop the reference tutor's local/Electron machinery:** No `read/ls/find/grep` filesystem tools, no plugin host, no background job wake pipeline (run `flag_struggle` roadmap adaptation synchronously inside the tool call), no complex SSE reconnect/replay layer.

**Main risk:** Inadvertently invalidating Bedrock prompt caches on every turn by injecting dynamic student/roadmap state into the system prompt, or breaking Anthropic message-alternation rules (`tool_use` without matching `tool_result`) when a student switches modes while a question is pending. **Mitigation:** Keep system prompts 100% static per `(mode, courseType)` and auto-resolve any pending question with a synthetic `{ dismissed: true, reason: "mode_switch" }` `tool_result` before switching modes.

---

## 4. Modularity for 4 people in parallel

**Recommendation:** Use a **static `ModeDefinition` plugin interface** in TypeScript (no runtime plugin host) with strict per-mode folders on both server and client, plus domain-split shared contract files (`shared/modes/<mode>.ts`) instead of one monolithic `contracts.ts`.

**Reasoning:**
- **Server boundary (`server/agent/modes/<mode>/`):** Each mode exports one `ModeDefinition`:
  ```ts
  export interface ModeDefinition {
    id: SessionMode
    promptDir: string          // auto-loads NN-*.md sorted
    sharedPrompts: string[]    // allowlist from server/agent/prompts/shared/
    sharedTools: SharedToolName[]
    createTools: (ctx: TurnContext) => ToolDef[]
    beforeToolCall?: (call: ToolCall, state: TurnState) => GuardBlock | null
    afterTurn?: (turn: TurnSummary, ctx: TurnContext) => Promise<void>
  }
  ```
  `server/agent/modes/index.ts` is a 10-line static map. After the collaborator stubs the 4 mode folders in Phase 0, **Gonzalo (`visual`), Bart (`socratic`), and Jaime (`practice`) never touch `server/agent/loop.ts`, `server/app.ts`, or each other's folders.**
- **Frontend boundary (`src/features/` + `src/viz/`):** the collaborator ships `src/components/ui/` (Linear/shadcn primitives) and `src/features/session/SessionView.tsx` with a registry map `TOOL_CARD_RENDERERS` (`show_visual → VisualCard`, `ask_check → CheckCard`, `ask_socratic → SocraticCard`, `pose_exam_problem → PracticeCard`). Mode owners build their card component in their own folder and register one line.
- **Split shared contracts:** Replace single `src/types/contracts.ts` with `shared/core.ts` (the collaborator), `shared/viz.ts` (Gonzalo), `shared/socratic.ts` (Bart), `shared/practice.ts` (Jaime), `shared/roadmap.ts` (the collaborator). Eliminates the #1 cross-repo merge-conflict file.
- **Isolated mode testing without the rest of the app:** Ship one helper `runTurn({ mode, messages, input, callModel })` plus a tiny CLI `pnpm mode:repl <mode>` so Bart, Gonzalo, and Jaime can exercise their prompts and tools against live Bedrock (or a scripted fake model) in 5 seconds without waiting for the UI or other modes.
- **Fits the 2-repo bot setup (`COLLABORATION.md`):** Because the collaborator's PRs import via bot from `hackaTUM-reply-collab` while Bart/Jaime open PRs directly on `gonnzalofr/hackaTUM-reply`, folder isolation guarantees clean squash-merges without rebasing fights.

**Main risk:** `package.json` / `pnpm-lock.yaml` conflicts and contract drift between a mode's tool output and its frontend card. **Mitigation:** Install all agreed packages once in Phase 0 (`mafs`, `katex`, `mathjs`, `drizzle-orm`, `postgres`, `pdfjs-dist`, `lucide-react`, shadcn deps) and have both server tool and UI card import the exact same Zod schema from `shared/modes/<mode>.ts`.

---

## 5. Live Bedrock in development

**Recommendation:** Remove `DEMO_MODE` and all canned replies from the **product** (every dev/prod UI turn calls live Bedrock), **but** keep `pnpm test` / CI strictly offline using an injected scripted `ModelFn` (the reference tutor's exact testing pattern), and add a separate `pnpm test:live` smoke script + hard cost/rate-limit guardrails in `server/llm.ts`.

**Reasoning:**
- **Cost math is manageable if loops are bounded:** With Bedrock prompt caching (8–10K cached prefix, ~1K output), a 2-call Sonnet turn costs ~$0.02–$0.03. Four developers running 30 manual turns/hour for 12 hours is ~$35–$45 total—well within Reply's hackathon credits.
- **The real danger is CI flakiness and rate limits, not manual dev cost:** Your repo's ruleset blocks merges unless `pnpm check` (`lint + typecheck + test + build`) is green on every PR and bot review. Calling live Bedrock inside `vitest run` makes CI slow (30–90s), flaky (LLM wording variance / transient 429s), and **incapable of reliably testing code guards** (you cannot force a live LLM to emit a cyclic roadmap or leak an answer on every CI run).
- **Injectable `ModelFn` is not canned product replies:** The HTTP app *always* injects `bedrockMantleModelFn`; only unit tests inject `scriptedModelFn` to test loop termination, mode allowlists, Zod retries, and DB locking in <1 second. Add an optional `RECORD_CASSETTES=1` wrapper around `ModelFn` only if you want fast replay of real Bedrock traces for UI debugging.
- **Four mandatory safeguards in `server/llm.ts` (20 lines):**
  1. **Prompt caching (`cache_control: { type: "ephemeral" }`)** on the last system block + last tool definition (cuts input cost ~80–90% and speeds up TTFT).
  2. **Sane generation budgets:** Default `max_tokens: 2048` (current `server/llm.ts` has `16000`!) and `output_config.effort: "low"` for interactive turns; `maxIterations = 6` hard cap per turn.
  3. **Concurrency semaphore + 429 backoff:** Cap in-flight Bedrock calls per server (e.g. `BEDROCK_CONCURRENCY=4`) with jittered exponential backoff on throttling so a burst doesn't cascade-fail.
  4. **Per-call spend telemetry:** Log `[llm] mode=socratic model=... in=1200 cached=8400 out=410 $0.014` on every call so any runaway loop is spotted immediately.

**Main risk:** Shared Reply AWS account throttling (429s) or `AccessDeniedException` on `anthropic.claude-sonnet-5-5` discovered late tonight. **Mitigation:** Run a 5-minute model-access & latency probe (`sonnet-5-5`, `sonnet-5`, `haiku-5-5`, `haiku-4-5`) *before 20:00 while Reply desk is open* and pin `BEDROCK_MODEL` to the verified working ID.

---

## 6. The Haiku student-persona test framework

**Recommendation:** Design it as a **two-stage external harness** (`scripts/persona-eval/`) that runs *after* the core demo freezes: (1) an API-level concurrent swarm of Haiku student personas driving real sessions over HTTP/SSE, followed by (2) a headless Playwright pass over every emitted `SceneSpec` to catch visual/SVG/KaTeX defects automatically. Build only 4 tiny hooks for it *now* (30 minutes total).

**Reasoning:**
- **Stage 1 — Concurrent API persona swarm:** Define 5–10 JSON student profiles (`{ name, priorLevel, misconceptions[], preferredMode, patience, confusionStyle }`). Each Haiku worker (via Anthropic Claude API) loops 8–12 turns against `POST /api/sessions` and `POST /api/sessions/:id/turn`, receiving the tutor's text, question schema, and visual spec JSON, and outputting a structured student action (`answer | text | switch_mode | next_problem`). Running 5–10 in parallel simultaneously stress-tests Postgres locking, SSE streaming, and Bedrock throttling.
- **Stage 2 — Visual error detection (API-only Haiku is blind to rendering bugs):** Collect every `show_visual` `SceneSpec` produced during Stage 1, open each in Playwright against a bare `/debug/visual/:specId?step=N` route, and run:
  1. **Deterministic checks (free, 100% signal):** zero `console.error`/`pageerror`, zero `.katex-error` elements, zero `NaN`/`Infinity` in SVG attributes, non-zero stage bbox, and pairwise `getBoundingClientRect()` overlap + stage-clipping checks on `[data-viz-label]` elements.
  2. **Haiku Vision critic (optional):** Pass step screenshots to Haiku with a 4-question pass/fail checklist (overlapping text? broken formula? blank canvas? matches caption?).
- **What to measure:** HTTP 4xx/5xx rate, tool validation retry count, loop-cap hits, Socratic answer-leak hits, whether `flag_struggle` adapted the roadmap for struggling personas (and stayed clean for strong personas), visual check failure rate, and p50/p95 turn latency.
- **4 cheap hooks to build NOW in Phase 0–1 (so Stage 1+2 take <1 hour later):**
  1. **Headless-first API:** Every student action (including answering MCQs and switching modes) goes through a clean JSON endpoint—never trap grading or state transitions only in React state.
  2. **1-click / header dev auth** (`X-User-Id` or simple demo token) so persona workers can impersonate fresh students without OAuth/login friction.
  3. **Automatic `turn_logs` table/JSONL:** Persist `{ sessionId, mode, conceptId, toolCalls, toolErrors, guardBlocks, visualSpecIds, latencyMs, tokens }` on every turn.
  4. **Standalone `/debug/visual/:id?step=N` route** + `data-viz-stage` / `data-viz-label` attributes on Mafs/KaTeX components.

**Main risk:** Spending prime Saturday-night hours building the persona harness before the core demo works, or blurring simulated runs with real user tests in the Reply submission (Reply explicitly requires distinguishing expected vs observed effects). **Mitigation:** Build only the 4 hooks now; run a 5-persona sweep Sunday ~06:00 *only after* the demo flow is green, and label its output clearly as "Simulated Stress Test" alongside 2–3 real human playtests.

---

## 7. Doc structure

**Recommendation:** Keep **5 general docs** at `docs/` root, organize everything else into **4 part directories → 1 item directory per unit of work**, and put a mandatory 10-line **"Read Before Coding"** header at the top of root `CLAUDE.md` pointing straight at `docs/phases.md` and `docs/decisions.md`.

```text
CLAUDE.md                           # <=120 lines: current Vitruvian stack, commands, hard rules,
                                    #   and "Read Before Coding" pointers (REPLACE Teach Kai NOW!)
docs/
  README.md                         # Single index + live milestone status
  decisions.md                      # Append-only Decision Log (newest first; mark Teach Kai superseded)
  phases.md                         # Phase 0..3 plan, exit criteria, freeze time
  roles.md                          # Part/item owners, GitHub handles, folder boundaries
  COLLABORATION.md                  # Existing 2-repo PR/bot workflow
  reply/                            # Read-only reference decks

  foundation/
    hosting-aws/                    # README.md (EC2 + Caddy + deploy runbook)
    database/                       # README.md (Postgres + Drizzle schema contract)
    api-protocol/                   # README.md (REST + SSE turn contract)

  agent-harness/
    core-loop/                      # README.md (runTurn, ModeDefinition, guards)
    visual-interactive/             # README.md, SOP.md (visual standard + Mafs registry)
    socratic/                       # README.md, SOP.md (prompt doctrine + tools)
    practice/                       # README.md, SOP.md (exam parsing + hint ladder)
    roadmap/                        # README.md (2-step teacher→student roadmap + adaptation)
    knowledge-graph/                # README.md (concept note schema + viewer)
    persona-eval/                   # README.md (Haiku swarm + Playwright visual checks)

  design/
    design-system/                  # README.md (Linear/shadcn tokens + 3b1b stage palette)
    teacher-portal/                 # README.md (upload, dates, roadmap co-design flow)
    student-app/                    # README.md (roadmap view, mode switcher, concept map)

  marketing/
    pitch/                          # README.md (3-min script, Reply taglines, stats)
    demo-video/                     # README.md (storyboard, pre-calc walkthrough)
    playtests/                      # README.md (real observations vs simulated Haiku runs)
```

**Reasoning:**
- **Matches the owner's rule exactly:** Few general docs (5), clean `part/item/` folders so each teammate owns their exact directories without collisions.
- **Solves how coding agents actually read repos:** Every coding agent reads root `CLAUDE.md` automatically; almost none browse deep trees unprompted. Putting explicit instructions at the top of `CLAUDE.md` ("Read `docs/phases.md`, top of `docs/decisions.md`, and ONLY your `docs/<part>/<item>/README.md`") keeps context tight and prevents agents from contradicting settled decisions.
- **Urgent cleanup:** Right now `CLAUDE.md` and `docs/decisions.md` still instruct coding agents to build *Teach Kai / GAD / localStorage / `DEMO_MODE=true`*. Until you overwrite `CLAUDE.md`, any coding agent launched by teammates will build the wrong product.
- **Anti-bloat rule for a 17-hour build:** Every item `README.md` should be ≤1 page (interface contract, owned files, acceptance test). Create folders lazily as work starts—don't spend an hour writing 16 empty docs.

**Main risk:** Stale docs causing coding agents to hallucinate the superseded Teach-Kai or Electron architecture, or over-writing docs instead of shipping code.

---

## 8. Mistakes and risks to finishing by Sunday 10:00

**Recommendation:** Ruthlessly cut the MVP to **one bulletproof vertical slice** (Pre-calculus Lecture 1: teacher approves/tweaks 4-node roadmap → Student A completes visual + check quickly → Student B struggles, triggers adaptive prerequisite node, repairs via Socratic/visual → concept notes populate → 1 past-exam practice problem), verify AWS/Bedrock and Mafs-in-React-19 **within the next 60 minutes**, and assign the unassigned UI screens immediately.

**Reasoning:**
- **Severe scope overload for 17.5 wall-clock hours:** The current settled list (AWS deploy + Postgres + multi-course teacher portal + PDF upload + deadline pings + roadmap co-design + 4 agent modes + 8–12 Mafs visual components + step player + knowledge graph with dedup/deep-zoom + Linear design system + mascot + Haiku persona swarm + demo video + 3-min pitch) is a 3-week startup build. Without explicit cuts now, you will have 8 half-working pieces and no end-to-end demo at 09:30 Sunday.
- **Unassigned critical-path UI (15:50 board):** `teacher platform`, `student app`, and `roadmap co-design UI` are currently **unassigned**. Those screens *are* the product judges see in the 3-minute pitch. Assign them before Phase 0 finishes.
- **AWS keys & Reply desk deadline (Sat 20:00):** `S40` shows no AWS credentials on the collaborator's machine yet, no verified Bedrock model access (Opus/Sonnet 5.5 are gated "See Access" on Bedrock!), and no EC2 test. If you hit an IAM or model-access wall at 21:00, the desk is closed.
- **Unverified Mafs on React 19 in a real browser:** `research-visuals.md` only tested `mafs@0.21.0` in `jsdom` and flagged a `use-resize-observer` React 19 peer mismatch. If drag/resize breaks in Chrome at 01:00 AM, Gonzalo's core differentiator stalls. Run a 15-minute Vite browser spike first.
- **Two-repo bot review latency:** Every PR the collaborator opens in `hackaTUM-reply-collab` waits on the automated review/import/sync pipeline. During intense Phase 0 scaffolding or 03:00 AM bugfixes, bot friction can stall all 3 teammates—agree with Gonzalo on a fast-track fallback if the bot blocks a clean PR.
- **Reply rubric alignment:** Reply awards **40% to Creativity** and requires **at least two different learning outcomes** in the demo plus real playtest observations. Your winning combo is the **interactive 3b1b Mafs visual + live adapting pre-lecture roadmap + teacher co-design**—protect those 3 things above everything else.

**Hard cuts to make right now for Sunday 10:00:**
1. **Cut deadline pings/notifications** (show a static "Lecture in 18h — 3/5 concepts ready" badge instead).
2. **Cut real auth/signup** → ship a **1-click role/persona switcher** in the top bar (`Prof. Mueller` / `Student: Alex (Strong)` / `Student: Sam (Struggling)`). Huge time saver AND makes the 3-minute live demo effortless!
3. **Cut embedding + BM25 + LLM-judge graph dedup and infinite on-demand deep zoom** → use Postgres `UNIQUE(course_id, slug)` + alias lookup + 1 simple concept-map view (React Flow or Cytoscape with 10–15 pre-calc concepts).
4. **Cut Manim, headless overlap checker, animated mascot, and multi-course admin polish** → pre-seed 1 rich Pre-Calculus course (with real PDF slides + 1 past exam uploaded), while keeping "Upload PDF & Draft Roadmap" working live for a lecture.
5. **Cap Gonzalo's Mafs library to 6 core components** (`SceneShell`, `Graph2D`, `FunctionPlot`, `PointOnCurve`, `SecantLine/TangentLine/SlopeReadout`, `ParamSlider` + `KaTeX Formula`)—enough to make the secant→tangent and limit scenes look jaw-dropping.

**Main risk:** Trying to be "architecturally complete" instead of shipping a working end-to-end live URL by ~02:00 Sunday so you have 5+ hours for polish, real playtests, Haiku stress test, and the demo video.

---

## Where I disagree with the owner

1. **"Real Bedrock calls all the time" inside automated tests/CI:** Keep live Bedrock 100% on for the app (`pnpm dev` & prod, zero `DEMO_MODE`/canned replies), **but** keep `pnpm test` / CI offline via an injected scripted `ModelFn` (just like the reference tutor does). Live LLM calls in CI break your PR ruleset with flakiness, slow merges, and cannot deterministically test failure guards.
2. **"Sonnet by default for every model call":** Use Sonnet for all interactive tutor/co-design turns where quality is visible, **but** use **Haiku** for mechanical side calls (upload prompt-injection screen, concept dedup/extraction, optional visual critic, and test personas). Calling Sonnet for background plumbing wastes latency and burns shared Bedrock rate limits for zero user-visible gain.
3. **Markdown files on disk/S3 as source of truth for concept notes:** That decision (`S14`/`S15`) made sense for a single-user Electron app, not a multi-user web app running PostgreSQL. Store concept notes in **PostgreSQL** (`markdown` column + typed metadata) with an export-to-`.md` route. One source of truth, zero sync bugs, ACID dedup.
4. **Copying the reference tutor's transcript-inferred mode switching literally:** Keep the reference tutor's single stateless loop, static composed prompts, and terminal tool pattern, **but** do *not* infer Vitruvian's modes (`visual`, `socratic`, `practice`, `teacher_roadmap`) from transcript scans. Students switch modes bidirectionally here—store `mode` explicitly on the session and inject a synthetic `[MODE SWITCH]` marker into the transcript.
5. **Keeping the full feature set (pings, full KG dedup/zoom, unassigned UI, Haiku swarm) in the 17-hour critical path:** Cut pings, real auth, complex dedup, deep zoom, and mascot now; assign the teacher/student UI shells immediately; and treat the Haiku swarm strictly as a Sunday-morning validation pass *after* the live two-outcome demo works end to end.
