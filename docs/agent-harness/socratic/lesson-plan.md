# The professor's lesson plan

How the professor decides the foundational questions. Owner: Bart (Socratic). Server only so far: the screens are built separately.
Code: `server/socratic/authoring/` (`ai.ts` model calls, `plan.ts` rules, `store.ts` saving), routes `server/routes/lesson-plan.ts`, contract for the screens `shared/modes/socratic-authoring.ts`. Tests: `tests/socratic-authoring.test.ts`.

## The flow (Bart, 2026-11-28)
| Step | Who | What | Must the professor act? |
|---|---|---|---|
| 1. Upload | Professor | Slides and textbook pages (existing upload route) | Yes |
| 2. Concepts | AI | 3–8 concepts from the material, most important first, each with a key idea and 2–4 misconceptions; the 3 most important are preselected, in teaching order | No |
| 3. Choose | Professor | 3 to 5 concepts: suggested ones, or typed (the AI fills in key idea and misconceptions); misconceptions can be edited | No |
| 4. Questions | Writer AI | 3 per concept, every wrong option tied to a misconception | No |
| 5. Check | Solver AI | Solves each question without the key | No |
| 6. Review | Professor | Edit, remove, add own questions, or describe what they want instead | No |
| 7. Approve | Professor | Only now do students get the questions | Yes |

## Rules enforced in code
- Teacher of the lecture only: the plan holds answer keys.
- Every question: 3–4 options, exactly one correct, every wrong option a misconception of its concept. Options are shuffled.
- A question the solver disagrees with is rewritten up to 2 times. If it still fails it is **flagged**, and approval is refused until the professor edits, removes or confirms it.
- Approval needs 3–5 concepts and 2–5 questions each.
- A professor's own key stands: the solver only warns. Wrong options without a misconception are labelled by the AI, which may add a new one to the concept.
- Past exams are never read (as `read_material`).
- In the public demo, visitors can read a plan but not change it (403 `demo_read_only`); the team's presenter code can.
- An AI or file failure changes nothing. One change at a time per lecture.
- Edits after approval stay in the draft until the professor approves again.

## The demo lecture is locked
On the demo lecture (`lecture-precalc-1`) a plan can be drafted and reviewed but **not approved** (decided by Bart, 2026-11-29): the demo keeps its hand-written questions, roadmap and simulated class. The lesson plan is a proof of concept until it has screens and has been used with real material. The 13 demo questions were not made by this tool.

## What approval does
- Registers the questions for the Socratic mode and the professor's report.
- Publishes the chosen concepts as the lecture's roadmap, all marked key. A concept with the name of an existing node keeps its id, summary and visual scenes; the others replace the old nodes.
- **This replaces the published roadmap, it does not merge into it:** nodes the professor did not choose are dropped, and when the set of nodes changes, the edges become one straight chain (the teacher's other edges are lost). Students' added nodes and progress on dropped nodes no longer show.
- Saves the plan as `lesson-plans/<lectureId>.json` in the upload store (S3 or local volume), so it survives a restart. No database change.

## API
All under `/api/lectures/:id/lesson-plan`; every call answers `{ plan, blockers }` (`blockers` empty = ready to approve).

| Call | Does |
|---|---|
| `GET` | The current plan (404 before the first one) |
| `POST /suggest` | Step 2: propose concepts (replaces the draft's concepts and questions) |
| `PUT /concepts` | Step 3 |
| `POST /questions` | Steps 4 and 5 for every concept without questions |
| `POST /concepts/:conceptId/questions` | Add the professor's question |
| `PUT` / `DELETE /questions/:questionId` | Edit / remove |
| `POST /questions/:questionId/rewrite` `{ instruction }` | "I want something else" |
| `POST /questions/:questionId/confirm` | Keep a flagged question |
| `POST /approve` | Step 7 |

## Live runs (2026-11-28, Haiku 5.5)
`pnpm exec tsx --tsconfig tsconfig.server.json server/socratic/examples/authoring-live.ts` (saves nothing).
- Concepts 7–9 s; 9 questions with checks 18–30 s; typed concept 2 s; own question 3 s; rewrite on request 13 s.
- First version wrote the reasoning into the options ("…because setting h=0…"), so wording gave answers away. Fixed by a writing rule: options state only the answer.
- Upload → suggest → questions → approve → a student's Socratic turn serves the new question, with no key sent: checked over the API (before the demo lecture was locked).
- One run hung for over 7 minutes and was stopped; not reproduced. Each call times out after 90 s and question writing retries, so the worst case is about 5 minutes.

## Limits and open
- **Screens:** none yet.
- Approving needs a second lecture, and the seed has only one, so the last step is shown by the tests, not by the running demo.
- The solver is the same model as the writer, so they share blind spots. The professor's review is the real check.
- Material is cut at 40,000 characters.
- To agree with the roadmap owner: approval publishes the roadmap, bypassing the `teacher-roadmap` mode.
