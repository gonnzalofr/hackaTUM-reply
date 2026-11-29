# Teacher platform

Owner: Bart (decision 2026-11-28 22:40: teacher dashboard and statistics). Not a mode: web screens plus routes. Roadmap logic: [roadmap](../roadmap/README.md); loop: [core-loop](../core-loop/README.md).

## Purpose
Let a teacher set the context and content of their classes: courses, uploaded material per lecture, lecture dates, and a high-level roadmap agreed with the AI, so students arrive prepared.

## Settled
- Product for universities, used by individual teachers (S21). The teacher uploads all content (slides, textbook, past exams) and sets each lecture's deadline; students do not upload (S22).
- MVP (S34): create a course; upload per lecture; set dates; an AI-drafted roadmap the teacher edits and approves; a readiness overview of the class. A teacher has several courses. An upload section lists courses, documents per course and lecture deadlines.
- **Professor pages** (Bart, 2026-11-29): `/teacher` lists the lessons with a "New lesson" box (only the demo lesson for now); `/teacher/lesson/:id` is the report in three tabs (Overview, Briefing, Focus); `/teacher/new` is the lesson plan in four steps (drafts on the first lecture that is not the demo one, since no route creates one; upload not connected). **The teacher's entry point changed:** the tabbed teacher page, with the readiness, roadmap and upload tabs, moved to `/teacher/full` and is reached by link.
- **Professor dashboard** (Bart, 2026-11-29): `/teacher` now opens like the student dashboard: the limits lecture with its class numbers, a to-do list (suggested from the class report; the professor's own items stay in that browser only), the next three lecture dates, and the two pre-calculus lessons. The report's Overview is more compact and adds follow-up figures and accuracy per topic.
- **Class Readiness on the two seeded pre-calculus lectures shows the same simulated class of 30 as the Socratic report** (2026-11-29, `server/socratic/examples/demo-readiness.ts`): labelled on the screen, never mixed with real students, with the same *Demo class (simulated) / Your students* switch (`?cohort=`). The class-level minimum of 3 (`MIN_GROUP`) stays for real students; inside the simulated class it does not apply. One helper (`onlyHandWrittenQuestions`) decides for both screens whether the simulated class is available, so they always agree.
- The teacher must fully agree the roadmap every student receives, with a nice UI to sketch and visualise it with the AI (S34). The teacher can mark key concepts to prioritise (meeting notes).
- Demo entry is a Teacher button on the start page, no login (meeting notes, S53).
- Cuts: pings become a static badge (assumed, the collaborator to confirm); multi-course admin polish is minimal; seed one pre-calculus course but keep "upload PDF and draft roadmap" working live (consultation §8, S53).

## Interface with the core loop
- Folders: `src/features/teacher/`, `src/pages/TeacherPage.tsx`, `server/routes/teacher.ts`. Mode used: `teacher-roadmap` (tools `read_material`, `propose_roadmap`).
- Needs: upload route, PDF text extraction into document chunks, S3 or volume storage (`BlobStore`), the `roadmaps` table, the `roadmap_updated` SSE event for the live roadmap view.
- UI cards: roadmap editor (nodes and edges, edit titles and sections, mark key concepts, approve button).

## First tasks
1. Upload route and PDF extraction (`pdfjs-dist`, no OCR); document list per lecture.
2. Roadmap co-design screen: chat with the roadmap mode beside a live graph the teacher edits.
3. Approve button, then the readiness overview (students and their position per node).

## Open questions
- Proposed in the roadmap doc, not agreed: publishing the approved roadmap is a UI button.
- Readiness overview content: which numbers per student (position, struggle flags, answers).
- What "lecture in N hours, x of y concepts ready" counts for the student badge.
- Resolved: the teacher sees class-level aggregates only, groups under `MIN_GROUP = 3` withheld (#74, #76).
- Deadlines per lecture: unseen in other tools for teachers; to be discussed (meeting notes).
