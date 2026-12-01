# Architecture

Owner: the collaborator (with Claude). Why each choice: [`decisions.md`](../../decisions.md) (16:55 entries). Hosting runbook: [hosting-aws](../hosting-aws/README.md). The agent loop: [core-loop](../../agent-harness/core-loop/README.md). Folder names below are the layout on main.

## Shape
One EC2 server runs three containers under Docker Compose: **Caddy** (HTTPS reverse proxy), **app** (Node 22, Hono serving the built SPA from `dist/`, `/api` and Server-Sent Events) and **db** (Postgres 16). Uploaded PDFs go to S3, with a local volume `/data/uploads` behind a two-method `BlobStore` interface as fallback if bucket permissions get in the way. Dev is the same except Vite serves the SPA: `docker compose up -d db`, then `pnpm dev`.

```
Browser (React SPA) ── HTTPS ──▶ Caddy ──▶ Hono app ──▶ Postgres (Drizzle)
        ▲  SSE  (turn events)               │  └──────▶ S3 (PDFs)
        └───────────────────────────────────┘  └──────▶ Claude Haiku 5.5 on Bedrock (eu-west-1)
```

Diagrams (light and dark HTML, regenerate with `python3 docs/foundation/architecture/diagrams/generate.py docs/foundation/architecture/diagrams`): [the architecture overview](diagrams/vitruvian-architecture.html) and [one student turn](diagrams/vitruvian-turn.html).

## API (headless-first)
Every student or teacher action is a JSON call; no grading or state change lives only in React state.

| Call | Purpose |
|---|---|
| `POST /api/sessions` | create a session `{lectureId, mode}` |
| `GET /api/sessions/:id` | the session, its public messages, the effective roadmap and `canContinue` |
| `POST /api/sessions/:id/turn` | one turn. Input `type`: `text`, `start`, `answer`, `switch_mode`, `next`, `retry`, `continue` (`TurnInputSchema` in `shared/core.ts`). The response is the SSE stream of that turn: `turn_start`, `text_delta`, `tool_card`, `answer_graded`, `mode_changed`, `node_states`, `roadmap_updated`, `turn_end`, `error` (`SSEEventSchema`). A failure before the first event is a plain status (409 if a turn is already running for the session) |
| `POST /api/lectures/:id/documents`, `GET /api/lectures/:id/documents`, `POST /api/lectures/:id/roadmap/publish` | teacher: upload, list, publish |
| `/api/lectures/:id/lesson-plan/...` (`server/routes/lesson-plan.ts`) | teacher: the Socratic lesson plan (suggest, edit, rewrite, confirm and approve questions), see [lesson plan](../../agent-harness/socratic/lesson-plan.md) |
| `GET /api/lectures/:id/readiness`, `GET /api/lectures/:id/socratic-report` (+ `POST .../questions/:questionId/suggestion`) | teacher: class readiness and the Socratic report, which also carries the tutor's lecturer signals (flags and `ask_check` misconceptions per concept, `server/report/lecturer-signals.ts`) |
| `GET` and `PUT /api/lectures/:id/documents/:docId/questions` | teacher: review the exam questions extracted from an exam upload (`documents.meta.questions`) |
| `POST /api/sessions/:id/transcribe` | student, in an open Practice problem: read a photo of handwritten working into editable text (`server/routes/transcribe.ts`); nothing is stored |
| `GET /api/courses`, `GET /api/lectures/:id`, `GET /api/lectures/:id/roadmap` | student: courses, a lecture, its effective roadmap |
| `GET /api/courses/:id/notes`, `GET /api/courses/:id/notes.md` | the student's concept notes, as JSON and as one markdown file |
| `GET /api/health` | health check for hosting |

Auth is the header `X-User-Id` plus a one-click role switch in the UI (no logins). A public deploy puts the demo gate in front (`DEMO_CODE`, `server/access.ts`): `POST /api/demo/enter` swaps a code for a signed cookie that limits which users a visitor may act as, and `server/limits.ts` rate-limits turns.

## Database (Drizzle, `server/db/schema.ts`, `drizzle-kit push`)
Core tables, frozen in Phase 0; key tables carry a `meta jsonb` column so mode owners rarely need DDL changes. The schema file is the source:

| Table | Holds |
|---|---|
| `users` | id, role (teacher or student), name (seeded personas) |
| `courses`, `lectures` | a teacher has several courses; a lecture has a date and a course |
| `documents` + chunks | uploaded slides, textbook, exams: raw file key in S3, extracted text chunks with a `tsvector` index for `read_material` |
| `roadmaps` | per lecture: nodes and edges as `jsonb`, `status` draft or published, version |
| `student_roadmaps` | per student and lecture: `added_nodes` the student's agent added, and the cached per-node `node_states` |
| `sessions` | `kind` (student or teacher roadmap), `mode`, `current_concept_id`, `lecture_id`, the turn-lock columns; one resumable session per student, lecture and kind |
| `session_messages` | the transcript, one row per message with `content jsonb` and `ui_payload`, unique on `(session_id, seq)`; it is the agent state |
| `answers` | one row per answered question: node id, correct, confidence, text |
| `concept_notes` | per course and student: `slug` (unique with `course_id` and `student_id`), `markdown`, aliases, parent, requires, status |
| `turn_logs` | per turn: mode, concept, tool calls, tool errors, guard blocks, visual scene ids, latency, tokens |

## Code layout
```
shared/                    contracts, split per owner (client and server both import)
  core.ts  roadmap.ts      (the collaborator)
  modes/                   one file per mode owner
server/
  app.ts  index.ts  env.ts  auth.ts  access.ts  limits.ts
  db/                      schema.ts, ports.ts, seed
  llm/                     client, profiles, structured, fake (scripted model for tests)
  agent/
    core/                  compose, contracts, guards, handoff, heal, latex, locks, loop, recap, registry, run-turn, transcript (the collaborator only)
    shared/                prompts/ (the shared numbered fragments: stance, voice, accuracy, teaching method, question craft, turn shape, formatting, untrusted material, and others), tools/, roadmap/
    modes/<mode>/          index.ts (ModeModule), prompts/NN-*.md, tools.ts   modes: teacher-roadmap, diagnose, visual, socratic, practice
  socratic/                the Socratic logic (judge, solver, follow-ups, report), called from modes/socratic/
  knowledge/  ingestion/  retrieval/    concept notes and the after-turn extractor; PDF ingestion, exam-question extraction and blob store; chunk search
  photo/  report/          photo transcription (model call and file checks); the tutor's lecturer signals for the teacher report
  routes/                  sessions.ts, transcribe.ts, teacher.ts, student.ts, lesson-plan.ts, health.ts
src/
  components/ui/           design-system primitives (coss, Linear look); components/brand/ (Logo, Orb)
  features/session/        SessionView and TOOL_CARD_RENDERERS (tool name -> card component)
  features/<mode>/         each mode owner's card and screens; features/teacher/, features/student/
  visuals/                 the interactive labs and the clip stage (VisualHub, VideoStage)
public/visuals/            manifest.json (the scene catalog) and the pre-rendered clips
scripts/                   mode-repl.ts, persona-run.ts (simulated students), test-live.ts
```

## How modules connect
- **Server:** `server/agent/modes/index.ts` is a static map from mode id to its `ModeModule`; adding a mode is one line there plus its folder. `core/` has no per-mode logic of its own: it reads each mode only through its `ModeModule`, apart from the check-in routing (`modes/diagnose/routing`, the one mode import in `run-turn.ts`) and the mode rules for `diagnose` and teacher sessions.
- **Client:** `TOOL_CARD_RENDERERS` maps a tool name to a card component. A mode owner builds the card in `src/features/<mode>/` and registers one line.
- **Contract:** a tool's input and result schema lives once in `shared/modes/<mode>.ts`; the server tool and the UI card import it.
- **Dependencies:** all agreed packages are installed once in Phase 0; lanes add none.

## Persona-test hooks (built in Phase 0)
Details: [persona testing](../../agent-harness/persona-testing/README.md).
1. Headless-first API (above).
2. `X-User-Id` header auth so a script can act as any seeded student.
3. `turn_logs` rows on every turn.
4. A bare `/debug/visual/:id` page (`?focusStep=N` picks the chapter) and `data-viz-stage` attributes on the visual stage.

## Settled since the skeleton
- A lecture's exam bank is a `meta` field on `documents` (`meta.questions`, schema in `server/agent/modes/practice/exam-bank.ts`).
