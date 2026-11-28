# App structure and technical edge

Owner: Bart (lead). Rubric and taglines: [problem-pain](../problem-pain/README.md). Source of truth for the content: [architecture](../../foundation/architecture/README.md).

## Purpose
Explain the app at a high level and what makes it technically strong: the Technical share of the rubric is 20%.

## What it must show (whiteboard "structure of the app, high level", S39)
- The three user-facing parts: teacher platform, student modes (visual, Socratic, practice), the knowledge base.
- One agent steered by mode, with code deciding what the model may do (guards, validated roadmap changes, allowlisted tools), the Technical story ([core-loop](../../agent-harness/core-loop/README.md)).
- Hosted on our own AWS server in the event's region; Claude on Bedrock; open source under AGPL-3.0 with LearnHarness credited.
- The whiteboard sketch of a professor with several courses and students below (docs/team-plan.jpg).
- A diagram for the pitch: the tracker lists an Excalidraw request; the structure diagram is built from the architecture doc, not redrawn from scratch.

## Dependencies on the product
Needs the Phase 0 skeleton and the core loop to exist to describe them truthfully; the final figures (latency, tool counts) come from `turn_logs` after Phase 2.

## Open questions
- Which technical points go in the 3 minutes (guards in code, per-mode tools, live Bedrock, tests with a scripted model).
- Whether a trace of an agent turn is shown (the old build planned a trace panel; nothing decides it now).
