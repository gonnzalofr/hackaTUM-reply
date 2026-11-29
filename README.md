# Vitruvian

hackaTUM 2026 · Reply Student Tech Clash: *AI on Campus DE* (brief: [studentclash.reply.com](https://studentclash.reply.com/challenges/AI_on_Campus_DE.html); Reply's decks: [`docs/reply/`](docs/reply/)).

## What it is
Vitruvian makes sure every student arrives at a lecture prepared. The teacher uploads the lecture's slides, textbook and past exams, and agrees a short, high-level roadmap with an AI. Each student works through that roadmap before the lecture with an AI tutor, in **Prepare**: a short check-in round routes the student to **visual** (interactive, 3Blue1Brown-style explanations) or **Socratic** (questions that build connected understanding), and the student can switch. When the tutor sees a student cannot follow a concept, that student's roadmap grows to cover the neighbouring concepts. **Practice**, the second mode, works through the teacher's past exams towards the exam. What the student learns is kept as concept notes. (See the table below for what is built.)

- **For:** university teachers (they set content, dates and the roadmap) and their students (they prepare and practise).
- **Demo course:** a pre-calculus introduction before a first calculus lecture, plus a second lecture (the derivative as a function) that builds on the first and reads the students' notes from it.
- **AI's role:** one tutor agent per session, steered by the session's mode. Code enforces what the model may do: tool allowlist per mode, validated roadmap changes, turn ending, what is revealed. See [`docs/agent-harness/core-loop/README.md`](docs/agent-harness/core-loop/README.md).
- **Licence:** AGPL-3.0 (`LICENSE`, `NOTICE`).

## Run Vitruvian locally
```bash
pnpm install
cp .env.example .env            # fill in the AWS values; never commit .env
docker compose up -d db         # Postgres 16
pnpm db:push                    # create the tables
pnpm db:seed                    # demo teacher, two students, one pre-calculus lecture
pnpm dev                        # http://localhost:5173
```
Without `DATABASE_URL` (skip the `docker` and `db:` lines) the API runs on a seeded in-memory store, so the UI and API work with no database; nothing persists across restarts.
Vitruvian always calls live Bedrock, so the AWS variables are required (region `eu-west-1`; rules in [`CLAUDE.md`](CLAUDE.md)). The demo entry page has a Teacher button and a Student button, no login.

| Command | What it does |
|---|---|
| `pnpm dev` | Vite (:5173) + API (:8797), `/api` proxied |
| `pnpm check` | lint + typecheck + tests + build (same as CI) |
| `pnpm build && pnpm start` | production: one Node process serves the app and the API |
| `pnpm mode:repl <mode>` | talk to one tutoring mode in the terminal (live Bedrock) |
| `pnpm test:live` | live smoke check against Bedrock |
| `pnpm persona:run [outDir]` | scripted students (strong, struggling, confused) through the four student modes on live Bedrock; one markdown transcript per pair |
| `pnpm db:push` / `pnpm db:seed` | create the Postgres schema / load the demo course |

## Demo steps
The live demo address and the access code are shared outside Git. A judge needs about 10 minutes; the recorded walkthrough is the backup ([script](docs/marketing/demo-video/script.md)). Use a large window (1920x1080 is best) and the dark theme.

1. Open the address, type the access code on the "Demo code" page and press "Enter the demo". The entry page shows "Continue as" with the personas: Prof. Müller (teacher), and the students Alex (strong) and Sam (struggling). Each visitor works in their own sandbox; "Reset demo" (bottom corner of the entry page, and the bottom of the student sidebar) clears it.
2. **Student, first path (struggling).** Under "Continue as", pick **Sam**. Open the Pre-calculus course and the card "Limits & Derivatives Intuition" and press **Start**.
   - **Check-in:** answer the round: one question per concept, up to 8 (you do not choose how many). Each takes an option, a confidence slider and an optional "Why this answer?"; give at least one confident wrong answer. A "Where you stand" card marks each concept holds, shaky or unseen and ends with a single button (its text is written by the model). With a shaky concept the button starts **Visual**; click it.
   - **Visual:** play with the interactive lab, then answer its check wrongly. The tutor adds a prerequisite concept to your roadmap ("Added to your roadmap", a dashed node in the roadmap column).
   - **Socratic:** press "Socratic" at the top right. A wrong answer reveals nothing and brings a follow-up aimed at your mistake; a right answer then explains the first one.
   - **Practice:** press "Practice" under the lecture in the sidebar. Ask for a hint in the working box, headed "Practice · your working" (a nudge, not the answer), then attach a photo of handwritten working with the paperclip icon (tooltip "Attach a photo of your working") and send it; the tutor reads it and gives a verdict, and a result card with an outcome label chosen by the model shows the teacher's solution.
3. **Student, second path (strong).** Switch to **Alex**, open "The Derivative as a Function" (Lecture 2), press Start and answer every check-in question correctly. Every concept is marked "holds" and the button routes you to the professor's questions (Socratic), not to Visual or Practice. Stop at that card: Lecture 2 has no seeded professor questions yet, so its Socratic is generic. The Socratic path above (Lecture 1) is the one to explore.
4. **Teacher.** Open the sidebar menu and pick **Prof. Müller**. Tabs per lecture: **Class Readiness** and **Socratic Insights** show a labelled simulated class of 30 students (switch to "Your students" for the real ones, hidden below 3 students for privacy); in Socratic Insights open a question and press "Suggest how to adapt the lecture". **Lesson Plan** is read-only on the public access code: its buttons ("Suggest concepts from slides", "Generate missing questions") are disabled and the server refuses every lesson-plan write. Drafting and generating (about a minute for the questions) work only with the presenter code, which the team uses; use Lecture 2 (Lecture 1 is the locked demo lecture: drafting works there, approval is locked).

The AI answers take 5 to 20 seconds. If a call fails, an inline Retry button reappears. If the model asks to "hold here" instead of serving the next Socratic question, ask for it in words.

## What is functional vs simulated
Reply asks us to separate what we expect from what we observed. In this table, **Functional (live AI)** means a real Claude Haiku 5.5 call on Amazon Bedrock answers on the spot (no canned replies; a scripted model exists only in unit tests). **Functional (code)** means deterministic code, no model. **Simulated / seeded** means data or content we prepared for the demo. **Not built** is stated plainly.

| Feature | Status | Detail |
|---|---|---|
| Entry, persona switch (Teacher, Alex, Sam) | Functional (code) | One click, no login by design (cut). The personas are seeded demo users, not real students. |
| Demo gate and sandboxes | Functional (code) | Access code; one sandbox per visitor, resettable. |
| Courses and lectures | Simulated / seeded | 4 courses: Pre-Calculus (the demo, 2 lectures with slides and a past exam), Linear Algebra I, Physics I, and the past course Mathematical Methods, each with a published roadmap. Written by us, not uploaded by a teacher in the app. |
| Check-in round | Functional (live AI) | The model writes the hard questions and phrases the verdicts from your answers. |
| Check-in routing and what the verdicts may change | Functional (code) | Code turns verdicts into the start card (Visual, or Socratic when everything holds, never Practice) and never marks a concept mastered. |
| Roadmap and live updates | Functional (code) | Seeded roadmap per lecture; per-student additions go through validated tools (ids exist, no cycle, capped). |
| Remedial concepts added when you struggle | Functional (live AI) | The model proposes the prerequisite; code validates the change. |
| Visual interactive labs | Functional (code) | Pre-authored interactive labs (SVG and 3D, no videos); the tutor chooses which and writes the checks (live AI). |
| Socratic multiple choice | Simulated / seeded + Functional (code) | The professor's foundational questions for Lecture 1 are authored by us (seeded); grading, the follow-up budget and what is revealed are code. |
| Socratic follow-ups | Functional (live AI) | The model writes a follow-up against the misconception you picked; code checks structure and fit, and a judge call and a blind solver call vet it. |
| "Explain my thinking" after a wrong answer | Functional (live AI) | After a wrong Socratic answer the student explains; code diagnoses the idea against the professor's misconceptions (leak-checked) and the follow-up targets it; once per wrong answer. |
| Practice: problems, hints, verdict | Functional (live AI) | Problems come from the seeded past exams (text we entered); hints and the honest verdict are model calls inside a hint ladder enforced by code. |
| Photo of handwritten work | Functional (live AI) | A separate model call transcribes the image; the tutor reads the transcription. |
| Concept notes, remembered across lectures | Functional (live AI) | A separate model call writes one note per concept after you finish it; code validates it. Notes from earlier courses are seeded. There is no notes page in the app yet. |
| Teacher: Class Readiness | Simulated / seeded | The default view is a simulated class of 30 students, labelled "Simulated". The "Your students" view computes real progress with code, and hides groups under 3 students. |
| Teacher: Socratic Insights | Simulated / seeded | The class wrong-answer report runs on the simulated class and is labelled. The tutor's class-level flags are aggregated by code. "Suggest how to adapt the lecture" is a live model call on those numbers and the slides. |
| Teacher: Lesson Plan | Functional (live AI) | The model drafts concepts and foundational questions from the slides; blind-checked; the teacher edits and approves. Read-only on the public access code (buttons disabled, writes refused); drafting and generating work only with the presenter code. |
| Teacher upload screen, roadmap co-design screen | Not built | The upload API works; the screens do not exist. The seeded course stands in for an uploaded one. |
| Deadline reminders | Not built | A static "Lecture in N h" badge only (cut by decision). |
| Real login | Not built | One-click persona switch (cut by decision). |

**Observed vs expected.** Nothing here measures learning. The simulated class and the simulated student paths show what the product does with data we made up; they are not evidence that students learn more. Observations from real testers go in [`docs/marketing/playtests/README.md`](docs/marketing/playtests/README.md) (its observed table was still empty when this was written); simulated persona runs are labelled there as simulated and kept in their own table. The expected benefit, that students arrive prepared and teachers see where to adapt, is what we would check with a real class.

## Docs
- Conventions for people and coding agents: [`CLAUDE.md`](CLAUDE.md)
- Index of all docs and reading order: [`docs/README.md`](docs/README.md); what the app is: [`docs/product/`](docs/product/)
- Deadlines and phase status: [`TASKS.md`](TASKS.md); tasks and results per phase: [`docs/phases/`](docs/phases/)
- Decisions: [`docs/decisions.md`](docs/decisions.md) · who owns what: [`docs/roles.md`](docs/roles.md)
- Parts: `docs/foundation/`, `docs/agent-harness/`, `docs/design/`, `docs/marketing/` (one folder per item)
- How to push and what a PR needs: [`docs/COLLABORATION.md`](docs/COLLABORATION.md)

## Collaboration

- `main` of `gonnzalofr/hackaTUM-reply` is the source of truth. Every PR on it is reviewed by the HackaTum bot on its latest commit; it merges once CI is green and the bot has approved that commit, and HackaTum merges it. Pushing a fix dismisses the approval and the review reruns. Don't self-merge. (gonnzalofr's own and import PRs can't be self-approved; they merge via the admin bypass, only after a clean review of that commit and green CI.)
- [gonnzalofr/hackaTUM-reply-collab](https://github.com/gonnzalofr/hackaTUM-reply-collab) ("the copy") is synced from `main` on every push; only the sync can update the copy's `main`, so nobody merges there. The collaborator works there on branches; reviewed PRs are imported into `gonnzalofr/hackaTUM-reply` as one squashed commit, merged there, and the copy's PR is closed with a link to the import PR.
