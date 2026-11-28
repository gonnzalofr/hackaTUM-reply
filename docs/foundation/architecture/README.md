# Architecture

Owner: the collaborator (with Claude). Why each choice: [`decisions.md`](../../decisions.md) (16:55 entries). Hosting runbook: [hosting-aws](../hosting-aws/README.md). The agent loop: [core-loop](../../agent-harness/core-loop/README.md). Folder names below are the proposed layout, frozen by the skeleton PR in Phase 0.

## Shape
One EC2 server runs three containers under Docker Compose: **Caddy** (HTTPS reverse proxy), **app** (Node 22, Hono serving the built SPA from `dist/`, `/api` and Server-Sent Events) and **db** (Postgres 16). Uploaded PDFs go to S3, with a local volume `/data/uploads` behind a two-method `BlobStore` interface as fallback if bucket permissions get in the way. Dev is the same except Vite serves the SPA: `docker compose up -d db`, then `pnpm dev`.

```
Browser (React SPA) ── HTTPS ──▶ Caddy ──▶ Hono app ──▶ Postgres (Drizzle)
        ▲  SSE  (turn events)               │  └──────▶ S3 (PDFs)
        └───────────────────────────────────┘  └──────▶ Claude Haiku 5.5 on Bedrock (eu-west-1)
```

## API (headless-first)
Every student or teacher action is a JSON call; no grading or state change lives only in React state.

| Call | Purpose |
|---|---|
| `POST /api/sessions` | create a session `{lectureId, mode}` |
| `POST /api/sessions/:id/turn` | one turn: input type `text`, `answer`, `switch_mode`, `next`; returns when the turn is accepted, events stream on SSE; 409 if a turn is already running for the session |
| `GET /api/sessions/:id/stream` | SSE events: `text_delta`, `show_visual`, `question`, `roadmap_diff`, `note_diff`, `turn_end` (event names proposed) |
| `POST /api/lectures/:id/upload`, `/roadmap/*` | teacher platform |
| `GET /api/courses/:id/export.zip` | concept notes as `.md` files |
| `GET /api/health` | health check for hosting |

Auth is a dev header `X-User-Id` plus a one-click role switch in the UI (no logins).

## Database (Drizzle, `server/db/schema.ts`, `drizzle-kit push`)
Core tables, frozen in Phase 0; key tables carry a `meta jsonb` column so mode owners rarely need DDL changes. Proposed list, final in the schema file:

| Table | Holds |
|---|---|
| `users` | id, role (teacher or student), name (seeded personas) |
| `courses`, `lectures` | a teacher has several courses; a lecture has a date and a course |
| `documents` + chunks | uploaded slides, textbook, exams: raw file key in S3, extracted text chunks with a `tsvector` index for `read_material` |
| `roadmaps` | per lecture: nodes and edges as `jsonb`, `status` draft or published, version |
| `student_roadmaps` | per student and lecture: nodes the student's agent added |
| `sessions` | `mode`, `current_concept_id`, `lecture_id`, `messages jsonb` (the transcript is the agent state) |
| `answers` | one row per answered question: node id, correct, confidence, text |
| `concept_notes` | per course: `slug` (unique with `course_id`), `markdown`, aliases, parent, requires, status |
| `turn_logs` | per turn: mode, concept, tool calls, tool errors, guard blocks, visual spec ids, latency, tokens |

## Code layout
```
shared/                    contracts, split per owner (client and server both import)
  core.ts  roadmap.ts      (the collaborator)
  modes/visual.ts  socratic.ts  practice.ts   one per mode owner
server/
  app.ts  index.ts  env.ts  llm.ts
  db/schema.ts
  agent/
    core/                  loop, run-turn, resolve, compose, registry, transcript, stream, locks (the collaborator only)
    shared/                prompts/ (voice, accuracy, mental model, confidence, formatting), tools/, roadmap/
    modes/<mode>/          index.ts (ModeModule), prompts/NN-*.md, tools/   modes: teacher-roadmap, visual, socratic, practice
  knowledge/               concept notes, export
  routes/                  teacher/, student/
src/
  components/ui/           design-system primitives (shadcn, Linear look)
  features/session/        SessionView and TOOL_CARD_RENDERERS (tool name -> card component)
  features/<mode>/         each mode owner's card and screens
  features/teacher/  features/student/  features/knowledge/
  viz/                     core/ + course-calculus/ (components, registry, examples, SOP)
scripts/persona-eval/      simulated students (after the freeze)
```

## How modules connect
- **Server:** `server/agent/modes/index.ts` is a static map from mode id to its `ModeModule`; adding a mode is one line there plus its folder. `core/` never branches on mode and never imports a mode folder.
- **Client:** `TOOL_CARD_RENDERERS` maps a tool name to a card component. A mode owner builds the card in `src/features/<mode>/` and registers one line.
- **Contract:** a tool's input and result schema lives once in `shared/modes/<mode>.ts`; the server tool and the UI card import it.
- **Dependencies:** all agreed packages are installed once in Phase 0; lanes add none.

## Persona-test hooks (built in Phase 0)
Details: [persona testing](../../agent-harness/persona-testing/README.md).
1. Headless-first API (above).
2. `X-User-Id` header auth so a script can act as any seeded student.
3. `turn_logs` rows on every turn.
4. A bare `/debug/visual/:id?step=N` page, and `data-viz-stage` and `data-viz-label` attributes on visual components.

## Open questions
- Exact table list and column types (proposal above); who writes the `docker-compose.yml` details beyond the collaborator's skeleton.
- Folder and mode id names are proposals; use `teacher-roadmap` (hyphen) for the mode id.
- SSE event names and the turn request body shape are proposals until the first tool round trip runs.
- Whether a lecture's exam bank is a table or a `meta` field on `documents` (see [practice](../../agent-harness/practice/README.md)).
