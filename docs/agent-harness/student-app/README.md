# Student app

Owner: the collaborator (with Claude; decision 2026-11-28 22:40). Screens a student uses; the session card registry stays with the collaborator. Design base: [design-system](../../design/design-system/README.md). Loop: [core-loop](../core-loop/README.md).

## Purpose
Let a student start from the teacher's roadmap, choose how to work (Prepare or Practice) and see what they have learned.

## Settled
- The student starts from the teacher's roadmap, not free choice (S23); the roadmap adapts to the student (roadmap doc).
- The student actively chooses the explanation mode (S37) and may switch at any time (S16, mode stored on the session, S53).
- **Two modes in the UI (owner, 2026-11-28; `MODE_GROUPS` in `shared/core.ts`): Prepare and Practice.** Prepare is the pre-lecture work: the check-in round (stored mode `diagnose`) opens every lecture session, then Visual and Socratic are its sub-modes. The check-in only routes (decision 2026-11-29 00:10): unseen or shaky concepts go to Visual from the first such concept, everything holding goes to Socratic, never to Practice; it marks nothing mastered. Practice is the teacher's past exams. The stored mode stays one of the five ids; the grouping is presentation only, and a switch inside or across groups is the `switch_mode` input.
- Transitions between contexts (deeper, sideways, back out) should feel seamless and natural (S4). The student can see the concept map and the notes created (S14).
- Demo entry: one start page with Teacher and Student buttons, no credentials; a one-click persona switch (S53). Built: the entry page and, on `/student` and `/student/lecture/:id`, the sidebar shell `StudentShell` + `Sidebar`; the top bar (`src/components/TopBar.tsx`) remains only on `/`, `/teacher` and the debug routes.
- **Navigation (2026-11-28 20:15; sidebar and lecture screen built in main #68; dashboard bento and course page decided, not built):** a Linear-style sidebar, no top bar in the student app. **Student dashboard → course page → lecture.** The student is enrolled in several courses; the **dashboard** is a bento of Linear-style panels (courses, to-dos, nearest deadlines, readiness per course). Built today: `/student` is a list of the student's lectures, one card each with deadline and readiness (`src/pages/StudentHome.tsx`), straight to the lecture. Laptop and desktop only; phones are out of the demo.
- **Knowledge-graph page** in the sidebar (decided, not built; the sidebar has no entry for it yet), a main element of the app ([knowledge base](../knowledge-base/README.md)).
- **LaTeX in every question and explanation; diagrams drawn by Pele** ([design system](../../design/design-system/README.md#content-rendering)). Keyboard: a shortcut map with a `?` cheat sheet, no command menu.
- **Each page is prototyped and approved before it is built.**
- A static badge "lecture in N h, x of y concepts ready" replaces pings (S53; assumed, the collaborator to confirm).
- UI and graphical representation are where we score (S10).

## Interface with the core loop
- Folders: `src/features/student/` (`StudentShell`, `Sidebar`, `RoadmapView`; the pages are `src/pages/StudentHome.tsx` and `LecturePage.tsx`), `src/features/session/` (`SessionView`, `TOOL_CARD_RENDERERS`: the collaborator; mode cards come from each mode owner).
- Calls: `POST /api/sessions`, `POST /api/sessions/:id/turn` (its response is the SSE stream) ([architecture](../../foundation/architecture/README.md)).
- Shows: roadmap with position and added nodes (with their reason), mode switcher, session view with the orb, "Thinking…" and "Worked for N sec" while the agent works (`Transcript.tsx`), concept map and note view (not built).

## First tasks
0. Prototypes of the dashboard, course page, lecture and knowledge-graph page, approved by the collaborator.
1. Roadmap view with current and visited nodes and the readiness badge.
2. Session view with mode switcher and card registry (shell exists from Phase 0).
3. Knowledge-graph page over the knowledge base.
4. Student dashboard (bento) and course page.

## Open questions
- How a mode switch is offered: a control only, or also suggested by the tutor (the tracker's guidance mapping is not an automatic choice, S16).
- How added roadmap nodes are explained to the student, and whether the student can decline them.
- ~~Mobile width~~: out of the demo (2026-11-28 20:15).
