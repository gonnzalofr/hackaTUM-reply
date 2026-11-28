# Vision

Vitruvian makes sure every student arrives at a lecture prepared and understanding its ideas intuitively. It is for technical fields: maths, physics, engineering, where concepts have a mathematical form, an abstraction and a physical or engineering meaning. Understanding is the core; being prepared for the lecture is the main goal (S24). Why each decision below was taken: [`../decisions.md`](../decisions.md). The problems it answers: [problems](problems.md). How learning works inside it: [learning model](learning-model.md).

## Users
- **Teacher** (a university lecturer, one at a time, not an institution). Sets the context of the class: uploads slides, textbook and past exams per lecture, sets each lecture's date, agrees a short roadmap with the AI and marks the concepts that matter most. Sees how ready the class is. A teacher can have several courses. Screens: [teacher platform](../agent-harness/teacher-platform/README.md).
- **Student.** Starts from the teacher's roadmap for a lecture and works through it with an AI tutor before the lecture, in the mode they choose; practises on past exams towards the exam; keeps what they learned as concept notes. Screens: [student app](../agent-harness/student-app/README.md).

Students do not upload material. The teacher owns what students prepare.

## Focus
1. **Before the lecture:** all students at the same level, covering what the lecture will discuss plus the notions and intuition some of them lack, with as few steps as each needs.
2. **Practice towards exams:** working through the teacher's past exams with the AI.

The AI does not manage the student's calendar or pressure them. Dates are the teacher's.

## What the student gets
- A short roadmap per lecture, the same starting point for everyone, growing only for the student who struggles.
- Three modes the student chooses between: **visual** (interactive, 3Blue1Brown-style scenes), **Socratic** (multiple-choice questions from the professor's foundational questions that find each student's gaps), **practice** (past exams). Every lecture session opens with a short check-in round (hard questions across the roadmap) that sets where teaching starts.
- Concept notes and a map of them: the second brain and the learning tool are one thing (S2).

## MVP scope for the event
In: teacher platform (course, upload, dates, AI-drafted roadmap the teacher approves, readiness overview), student roadmap with overlay, the three modes, concept notes with one simple map, one pre-seeded course. The phases and tasks are in [`../phases/`](../phases/); what is cut for the event is in [`../../TASKS.md`](../../TASKS.md) → Cut list.

Later, outside the event (S31): a free mode where students upload their own content and explore new topics; links between subjects; more proofs of the approach. Data privacy (EU rules, what the teacher may see) is backend work, not evaluated at the event: later.

## Demo course
A pre-calculus introduction before a first calculus lecture (S26): easy for judges to follow and graphical. The demo opens on a start page with a Teacher button and a Student button, no credentials. The demo path is described in [phase 2](../phases/phase-2-integration/README.md).

## Fixed constraints
- A web app hosted by us on AWS (event requirement), Claude on Bedrock ([architecture](../foundation/architecture/README.md), [hosting](../foundation/hosting-aws/README.md)).
- Open source under AGPL-3.0 (S13, S72).
- Reply's rubric and deliverables, and the taglines for the pitch: [problem and pain](../marketing/problem-pain/README.md).
