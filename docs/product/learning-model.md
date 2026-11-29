# Learning model

How a student learns in Vitruvian. Rules come from the collaborator's settled decisions ([`../decisions.md`](../decisions.md), the discussion record in [`../discuss/`](../discuss/)); what is still open is at the end. Product and users: [vision](vision.md). Data, tools and code: the docs under [`../agent-harness/`](../agent-harness/).

## Principle
Learning is segmenting knowledge into the pieces needed to reach the goal, with the resolution adjustable: bigger pieces for a student who knows the ground, smaller ones for one who does not. The AI breaks the content up accordingly. In the MVP the resolution moves in three ways: the teacher's roadmap is high level, a struggling student's roadmap gains neighbouring concepts, and the student can ask for a higher or lower level.

## Roadmap in two steps
1. **Lecturer-agreed roadmap.** For each lecture the AI drafts a short, high-level roadmap from the uploaded material; the teacher edits and approves it, so every student gets the same one. It covers the concepts the lecture will discuss plus the notions and intuition a student may lack (for pre-calculus: the concepts and how they relate to higher-level maths). Each lecture's roadmap is independent: there is no chain from lecture 1 to 2 to 3. The teacher marks the key concepts to prioritise; the AI's structure is later expanded into smaller concepts per student.
2. **Student overlay.** When the tutor sees that a student cannot follow a concept, that student's roadmap adds the neighbouring concepts, each with a visible reason. The approved roadmap is never rewritten. A student who already knows the material skips the obvious and finishes in a few steps.

Data design, struggle signal and validation: [roadmap](../agent-harness/roadmap/README.md).

## Modes
The student app has two modes: **Prepare** and **Practice**. Prepare is the pre-lecture work: every lecture session opens with a short **check-in** round (hard questions across the roadmap, ending in a verdict per concept: holds, shaky or unseen), then Visual and Socratic are its sub-modes. The check-in only routes: unseen or shaky concepts go to Visual from the first such concept, everything holding goes to Socratic, never to Practice, and it marks nothing mastered. The student chooses the mode and can switch at any time; the tutor may suggest a switch with a one-click card but never switches itself. The session stores the mode ([core loop](../agent-harness/core-loop/README.md)).

| Mode | Role | Detail |
|---|---|---|
| Visual | Introduces a concept so the student can put it to use; interactive scenes, then checks that what was understood is correct | [visual](../agent-harness/visual/README.md) |
| Socratic | Runs after the visual introduction and finds each student's gaps with multiple-choice questions built on the professor's foundational questions (every wrong option is a known misconception), then closes them with short adaptive follow-ups. Every student answers every foundational question. Covers the professor's lesson plan only | [socratic](../agent-harness/socratic/README.md) |
| Practice | Goes over the teacher's past exams with the AI. On a misconception it suggests the visual or Socratic mode and does not teach itself; it creates no notes | [practice](../agent-harness/practice/README.md) |

The expected flow is introduction first (visual), then the Socratic questions, which find the gaps and close them. A mapping from a concept's state to the right mode (never seen, shaky, understood, solid) is guidance for the tutor, not an automatic choice.

## Pace and level
- No time limit on a session. The only limit is not re-reviewing what the student already masters.
- The goal is to level students before the lecture and teach what the professor wants, not to go further. Every student answers every foundational question of the Socratic mode; a right answer moves on at once, so a student who already knows is done quickly, and the student who does not is the main focus.
- The student can ask for a higher or lower level to stay in the learning sweet spot.
- Feedback in the visual and practice modes: multiple-choice checks (`ask_check`) reveal the answer; open answers get what was misunderstood, and perhaps a reflective question. **The Socratic mode is the exception:** a wrong answer reveals nothing until the student gets it right, because the follow-up attacks the misconception they picked ([socratic](../agent-harness/socratic/README.md)).

## Knowledge base
Knowledge is a graph of concepts; a tree (course → lecture → concept) is only one view of it. What a student learns is kept as markdown concept notes, one concept per note, no content repeated across notes; richness comes from links. Concepts link up to container objects (lecture, chapter, course), each with its own note. Links to source material stay minimal and non-intrusive. Exam questions are not nodes: each concept note says which exercise types it appears in. Exams are only the teacher's past exams; no exam-style questions are generated. Detail: [knowledge base](../agent-harness/knowledge-base/README.md).

## Our teaching design
The tutor's method and prompts are our own, written from our requirements spec.

- The check-in round probes where understanding ends. In the Socratic mode the professor's foundational questions do it, with no separate short diagnosis.
- Content is segmented into pieces on a roadmap; the visual mode can introduce material the student has never seen.
- Feedback style as above, with the student's confidence collected with answers.
- There is no question after every reasoning step: a prompt-only rule would make the tutor spam.
- The roadmap can grow during the session instead of being fixed once planned.
- One agent steered by prompts per mode, with stateless turns.
- Visuals instead of mostly text.
- A teacher-approved roadmap and a knowledge base that persists across sessions.

## Open
- Whether the student sees calibration (confidence against correctness) and how a mode switch is offered or suggested.
- Gemini's five epistemic modes (orient, sandbox, confront, bridge, arena), a standard concept skeleton across technical fields (formal, mechanism, representation, physical) and a finish line of "rebuild the idea, predict how it breaks, recognise when to use it" were proposed in the session and not adopted ([archive](../discuss/2026-11-27-problem-definition.md), "Ideas on the table").
- How the student asks for a different level (a control or free text).
- Whether a solid concept can be broadened into related fields for a wider view (S6, from before the pivot) or whether the pre-lecture goal "level the students, not go further" rules it out.