# The professor's Socratic report

What the professor sees about the class before the lecture, from the Socratic mode's answers. Owner: Bart (Socratic).
Screens: `/teacher/lesson/:id` with three tabs, **Overview** (two rings), **Briefing** (what to fix in class) and **Focus** (one question at a time) (`src/features/teacher/professor/`); the full report stays as "Socratic Insights" on `/teacher/full` (`src/features/teacher/SocraticReport.tsx`). Routes: `GET /api/lectures/:id/socratic-report`, `POST /api/lectures/:id/socratic-report/questions/:questionId/suggestion` (teacher of the lecture only). Numbers: `server/socratic/report.ts` (pure code). Contract: `shared/modes/socratic.ts`.

## Decisions (Bart, 2026-11-28)
- **Class level only.** The professor never sees which student picked what; no student id or name appears in the report. A question or topic answered by **fewer than 3 students** shows neither its count nor a breakdown. With fewer than 3 students **who actually answered** (whatever the class size), every count is withheld, because "1 finished" can say who took part. The spread over score bands is also withheld when any band of a real cohort would hold 1 or 2 students.
- **First try only** for accuracy: each student's first answer to a foundational question. Follow-ups never lift it.
- **Engagement is estimated from answers, not emotions**, and the screen says so: *struggled* = the accuracy-based engagement estimate reached moderate or high frustration on the topic; *found it easy* = every first try on the topic right.
- **Class engagement spread** (Bart, 2026-11-29): the Overview tab shows how many students end in each zone of that estimate (frustrated, sweet spot, bored), over all their Socratic answers, follow-ups included. Withheld whole with fewer than 3 students, or when a zone of a real cohort would hold 1 or 2. The thresholds are a first, untuned estimate, and the card says so.
- **Suggestions: code ranks, AI writes.** Code picks what matters (the question's split, its most common misconception and the professor's correction, what happened after a wrong answer, slide excerpts, never past exams). Haiku writes 1–3 concepts to revisit, how to adapt the lecture, and which slide to change. It may not describe the results: the screen shows the real numbers, and a code filter drops any sentence about how the class did (live, Haiku once called a 50% question "mostly right"). Any AI failure falls back to the professor's own correction text. On demand, cached per question.
- **Question-quality flags** (unused wrong options, too-easy questions, strong students preferring a wrong option) are **left for later**: not needed to prove the concept. The approach is recorded in `docs/socratic-to-revise.md`, "Later".
- **Demo:** the demo lecture has a **simulated class of 30 students** (`server/socratic/examples/demo-class.ts`, deterministic), shown by default and labelled on the screen. **It is never mixed with real answers** (review of #47): the simulated data is public and deterministic, so a teacher could subtract it and recover one or two real students' answers. A switch shows *Demo class (simulated)* or *Your students*; the real view applies the anonymity rules on its own (`?cohort=students|simulated`). The report on a lecture without foundational questions is an empty report plus the tutor's lecturer signals, not a 404 (2026-11-29).

## What the professor sees
1. **Overview:** first-try accuracy (class average of each student's own share), finished / in progress / not started out of the roster (real students: as in the readiness overview, those who worked on this lecture; the demo view: the simulated 30), and how students spread (below 50%, 50–79%, 80% and above).
2. **Per topic:** first-try accuracy, struggled, found it easy, "I don't know" rate, median time between a student's first and last answer.
3. **Most challenging questions** (lowest first-try accuracy, top 5) and the full list.
4. **One question:** how the class answered (each option with the misconception behind it), the most common misconception with the professor's correction, after a wrong first try (fixed in the follow-ups / needed the answer after 3 / still working), and the suggestion.

## Checked
- Unit and route tests: `tests/socratic-report.test.ts`, `tests/socratic-report-api.test.ts` (statistics, anonymity, the simulated class, the suggestion fallback and filter, access control).
- Live: the suggestion for fg-1, st-2, st-3 and arc-1 took 2–3.5 s and cited real slide pages of the seeded lecture (e.g. "lecture-1-limits-and-derivatives.pdf, page 5: add the general step (a+h)² − a² = 2ah + h²…").
- End to end on the running API: the teacher gets the report; a student gets 403.
