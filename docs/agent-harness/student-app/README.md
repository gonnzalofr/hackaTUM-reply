# Student app

Owner: **unassigned**. Screens a student uses; the session card registry stays with the collaborator. Design base: [design-system](../../design/design-system/README.md). Loop: [core-loop](../core-loop/README.md).

## Purpose
Let a student start from the teacher's roadmap, choose how to work (visual, Socratic, practice) and see what they have learned.

## Settled
- The student starts from the teacher's roadmap, not free choice (S23); the roadmap adapts to the student (roadmap doc).
- The student actively chooses the explanation mode (S37) and may switch at any time (S16, mode stored on the session, S53).
- Transitions between contexts (deeper, sideways, back out) should feel seamless and natural (S4). The student can see the concept map and the notes created (S14).
- Demo entry: one start page with Teacher and Student buttons, no credentials; a one-click persona switch in the top bar (S53).
- A static badge "lecture in N h, x of y concepts ready" replaces pings (S53; assumed, the collaborator to confirm).
- UI and graphical representation are where we score (S10).

## Interface with the core loop
- Folders: `src/features/student/` (roadmap, home, concept map page), `src/features/session/` (`SessionView`, `TOOL_CARD_RENDERERS`: the collaborator; mode cards come from each mode owner).
- Calls: `POST /api/sessions`, `POST /api/sessions/:id/turn`, SSE stream ([architecture](../../foundation/architecture/README.md)).
- Shows: roadmap with position and added nodes (with their reason), mode switcher, session view with three dots while the agent thinks, concept map and note view.

## First tasks
1. Roadmap view with current and visited nodes and the readiness badge.
2. Session view with mode switcher and card registry (shell exists from Phase 0).
3. Concept map page over the knowledge base.

## Open questions
- Owner (critical path for the demo).
- How a mode switch is offered: a control only, or also suggested by the tutor (the tracker's guidance mapping is not an automatic choice, S16).
- How added roadmap nodes are explained to the student, and whether the student can decline them.
- Mobile width: no source decides it.
