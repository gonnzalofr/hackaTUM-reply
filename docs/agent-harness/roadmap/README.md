# Roadmap

Owner: the collaborator. Modes: `teacher-roadmap` (and the student overlay used by the other modes). Loop context: [core-loop](../core-loop/README.md) → Roadmap in two steps.

## Purpose
Give each lecture a short, high-level roadmap the teacher fully agrees with, and let it grow for a student who struggles, so every student is prepared with as few steps as possible.

## Settled
- Per lecture and independent; no chain from lecture 1 to 2 (S35). Each covers the concepts the lecture will discuss plus the notions and intuition a student may lack (S35).
- High level only: no nitty-gritty; a student skips obvious concepts and finishes in a few steps (S23).
- Step 1: the AI drafts, the teacher edits and approves it; the teacher can mark **key concepts to prioritise** (S34, meeting notes). Step 2: it adapts per student when the tutor finds the student cannot follow a concept; neighbouring concepts are added (S23, S47).
- The teacher must fully agree the roadmap sent to every student (S34). The teacher has a UI to sketch and visualise it with the AI (S34; the UI is the [teacher platform](../teacher-platform/README.md)).

## Design (proposed in the LearnHarness port, not yet agreed in detail)
- `roadmaps(lecture_id, status draft|published, nodes, edges, version)`: nodes `{id slug, title, summary?}`, edges `{from, to}` meaning prerequisite; validated as a DAG; 3 to 8 nodes. Written only by `teacher-roadmap` mode through `propose_roadmap`. Publishing is a **UI button** that writes `published` in code.
- `student_roadmaps(student_id, lecture_id, added_nodes[{id, title, attaches_to, reason}])`: an **add-only overlay**; the approved base is never rewritten (LearnHarness's whole-tree rewrite is not copied).
- Position (current and visited node) is derived from the `nodeId` tags on checks, as LearnHarness does (`contracts/plan.ts:135-155`); code never walks the roadmap.
- Struggle signal, computed in code from `answers` per node: wrong count, wrong at confidence 70 or more, "don't know". It enters as a context block; the model decides, and code validates the addition.
- `roadmap_extend{nodes[{id, title, attachesTo, reason}]}`: code checks the slug, an unused id, that `attachesTo` exists in base or overlay, no cycle, a cap per node. The student sees the added node with its reason.

## Interface with the core loop
Folders: `server/agent/modes/teacher-roadmap/`, `server/agent/shared/roadmap/` (DAG validation, status, struggle signal), `shared/roadmap.ts`. Tools: `propose_roadmap`, `roadmap_extend`, `flag_struggle`. UI: roadmap view in the teacher platform and the student app.

## First tasks
1. Tables and DAG validation with tests (cycle, unknown id, cap).
2. `teacher-roadmap` mode: draft from uploaded slides, edit, publish.
3. Student overlay, struggle signal, one scripted-model test where a struggling student gains a node and a strong one does not.

## Open questions
- How "key concept" is stored (a flag on a node is assumed).
- Whether a teacher's edits after publishing reach students who already started.
- Node count cap (the demo path assumes about 4 nodes); LearnHarness itself contradicts itself on plan size.
- `flag_struggle` versus code-computed trigger (shared with core-loop).
