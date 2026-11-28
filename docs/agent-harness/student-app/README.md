# Student app

Owner: **unassigned**. Screens a student uses; the session card registry stays with the collaborator. Design base: [design-system](../../design/design-system/README.md). Loop: [core-loop](../core-loop/README.md).

## Purpose
Let a student start from the teacher's roadmap, choose how to work (visual, Socratic, practice) and see what they have learned.

## Settled
- The student starts from the teacher's roadmap, not free choice (S23); the roadmap adapts to the student (roadmap doc).
- The student actively chooses the explanation mode (S37) and may switch at any time (S16, mode stored on the session, S53).
- Transitions between contexts (deeper, sideways, back out) should feel seamless and natural (S4). The student can see the concept map and the notes created (S14).
- Demo entry: one start page with Teacher and Student buttons, no credentials; a one-click persona switch, in the sidebar (S53; no top bar since 2026-11-28 20:15).
- **Navigation (2026-11-28 20:15):** a Linear-style sidebar, no top bar. **Student dashboard → course page → lecture.** The student is enrolled in several courses; the **dashboard** is a bento of Linear-style panels (courses, to-dos, nearest deadlines, readiness per course). Laptop and desktop only; phones are out of the demo.
- **Knowledge-graph page** in the sidebar, a main element of the app ([knowledge base](../knowledge-base/README.md)).
- **LaTeX in every question and explanation; diagrams drawn by Pele** ([design system](../../design/design-system/README.md#content-rendering)). Keyboard: a shortcut map with a `?` cheat sheet, no command menu.
- **Each page is prototyped and approved before it is built.**
- A static badge "lecture in N h, x of y concepts ready" replaces pings (S53; assumed, the collaborator to confirm).
- UI and graphical representation are where we score (S10).

## Interface with the core loop
- Folders: `src/features/student/` (roadmap, home, concept map page), `src/features/session/` (`SessionView`, `TOOL_CARD_RENDERERS`: the collaborator; mode cards come from each mode owner).
- Calls: `POST /api/sessions`, `POST /api/sessions/:id/turn`, SSE stream ([architecture](../../foundation/architecture/README.md)).
- Shows: roadmap with position and added nodes (with their reason), mode switcher, session view with the orb and a shimmering "Thinking…" while the agent works, concept map and note view.

## First tasks
0. Prototypes of the dashboard, course page, lecture and knowledge-graph page, approved by the collaborator.
1. Roadmap view with current and visited nodes and the readiness badge.
2. Session view with mode switcher and card registry (shell exists from Phase 0).
3. Knowledge-graph page over the knowledge base.
4. Student dashboard (bento) and course page.

## Open questions
- Owner (critical path for the demo).
- How a mode switch is offered: a control only, or also suggested by the tutor (the tracker's guidance mapping is not an automatic choice, S16).
- How added roadmap nodes are explained to the student, and whether the student can decline them.
- ~~Mobile width~~: out of the demo (2026-11-28 20:15).
