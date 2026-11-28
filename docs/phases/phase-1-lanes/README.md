# Phase 1: parallel lanes

Starts when [phase 0](../phase-0-foundation/README.md) is merged. Each lane works in its own folders and edits nothing in `server/agent/core/`, `shared/core.ts` or the database schema without asking the collaborator ([`CLAUDE.md`](../../../CLAUDE.md) → Ask before touching). Next: [phase 2](../phase-2-integration/README.md).

Goal: each lane delivers its part, testable alone through `pnpm mode:repl <mode>` or a gallery page, so integration is wiring.

Rule for every task: one branch, one PR, `pnpm check` green; a task is done only when its done-check passes. Owners and handles: [`roles.md`](../../roles.md); the detail of each lane is in its own README (linked in the Lane column).

## Tasks

| Lane | Task | Owner | Done when |
|---|---|---|---|
| [Core](../../agent-harness/core-loop/README.md) | Shared tools (`read_material`, notes, `flag_struggle`, `ask_check`), guards, `scriptedModelFn`, `pnpm test:live` | the collaborator | one scripted-model test per guard, each shown failing with the guard off |
| [Roadmap](../../agent-harness/roadmap/README.md) | `roadmap` and `student_roadmap` tables, `teacher-roadmap` mode (propose, publish), student overlay and struggle signal | the collaborator | a lecture roadmap is proposed, edited, published; a struggling test student gets an added node |
| [Knowledge base](../../agent-harness/knowledge-base/README.md) | Concept note tables, `upsert_concept_note` and read tool, `.md` export, one simple concept map view | the collaborator + Claude | notes created in a session appear in the map; export returns `.md` files |
| [Visual](../../agent-harness/visual/README.md) | `SceneSpec` schema, 6 core components, `show_visual`, `ask_check` card, `/debug/visual/:id` | Gonzalo | the secant-to-tangent scene renders from JSON in Chrome and passes the schema checks |
| [Socratic](../../agent-harness/socratic/README.md) | Prompt fragments, `ask_socratic`, Socratic card, opening diagnosis of about 3 questions | Bart | `pnpm mode:repl socratic` runs a full session; a strong student finishes in about 3 questions |
| [Practice](../../agent-harness/practice/README.md) | Past-exam upload and extraction, `pose_exam_problem`, `conclude_problem`, practice card | Jaime | one pre-calculus past exam practised end to end; the spec conflict to settle first is in the practice README |
| [Design](../../design/design-system/README.md) | Linear design system (tokens, components, gallery; PR #20), then a prototype of every page, approved before it is built | the collaborator | components in a gallery page in both themes; each page's prototype approved |
| [Marketing](../../marketing/problem-pain/README.md) | Problem and pain with statistics; app structure; decision making | Bart | drafts reviewed by the collaborator |
| Content | Pre-seed one pre-calculus course: real slides, one past exam, seed script | Unassigned | `pnpm db:seed` rebuilds the course on an empty database |
| [Teacher platform](../../agent-harness/teacher-platform/README.md) | Course and lecture pages, upload, roadmap co-design UI, readiness overview | Bart | the teacher completes the [phase 2](../phase-2-integration/README.md) path in the UI |
| [Student app](../../agent-harness/student-app/README.md) | Linear sidebar, student dashboard (bento), course page, roadmap view, mode switcher, session view, knowledge-graph page, "lecture in N h, x/y ready" badge | the collaborator (with Claude) | the student completes the phase 2 path in the UI |

## Decisions and results

Decisions that set the lanes: the owners board (15:50) and the later owner entries in [`decisions.md`](../../decisions.md); the Excalidraw board with the parts is [`app-parts.excalidraw`](../../diagrams/app-parts.excalidraw).

Unresolved at the start of the phase, each recorded in the lane's README:
- Practice: Jaime's spec (Teach Kai engine, teacher-authored exercises) and the tracker's plan (practice mode with a hint ladder on uploaded past exams) differ; neither is chosen ([practice](../../agent-harness/practice/README.md)).
- Visual: who writes the SOP and the demo component library, Bart (14:55) or Gonzalo (15:50) ([visual](../../agent-harness/visual/README.md)).
- Teacher platform: Bart; student app: the collaborator (both decided 2026-11-28, about 22:40). Content is still unassigned.

Results: none yet.
