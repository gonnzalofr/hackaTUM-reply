# Decision making

Owner: Bart (lead). Rubric and taglines: [problem-pain](../problem-pain/README.md). Mechanics: [core-loop](../../agent-harness/core-loop/README.md).

## Purpose
Show how the agent decides what to do and what backs it: sources, LearnHarness experience, and the code that limits the model.

## What it must show (whiteboard "decision making", S39)
- Who decides what: the teacher approves the roadmap; the student chooses the mode (S34, S37); code decides roadmap changes, turn ending and what is revealed; the model phrases and classifies.
- What backs the tutoring: LearnHarness's teaching method and prompts (adapted, AGPL-3.0), the teacher's own material, the Socratic principles (check understanding, predict before reveal), confidence collected with answers.
- How adaptation works: a struggle signal from the student's answers adds neighbouring concepts to that student's roadmap only, with a visible reason ([roadmap](../../agent-harness/roadmap/README.md)).
- The Assessment tagline: reasoning is what is checked, not only the output.

## Dependencies on the product
The behaviour must exist and be tested before it is claimed: guards ([core-loop](../../agent-harness/core-loop/README.md) → Testing), roadmap overlay, Socratic mode.

## Open questions
- Which sources to cite (the papers in [problems](../../product/problems.md) are marked checked or unchecked).
- How much of the prompt doctrine to show on a slide.
