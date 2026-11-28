# Discussions and research

The permanent record of how the decisions were reached. It is history: files here are not edited later, may contradict each other, and contain ideas that were rejected. What is true now is in [`../product/`](../product/), [`../decisions.md`](../decisions.md) and the phase folders under [`../phases/`](../phases/). The ids S1 to S55 and Q1 to Q31 used across the docs are the numbers in the Saturday tracker below.

New sessions go here as `YYYY-MM-DD-<topic>.md`; the research they ask for goes in `research/`.

## Sessions
| File | What it is |
|---|---|
| [`2026-11-27-problem-definition.md`](2026-11-27-problem-definition.md) | Friday night session between the collaborator and Claude: the direction (technical fields, LearnHarness as base), the collaborator's positions, the 14 problems and 4 guardrails, the verified evidence with DOIs, the ideas on the table and the agenda for Saturday. Copied from `handoff.md` |
| [`2026-11-28-direction.md`](2026-11-28-direction.md) | Saturday tracker, 09:00 to 17:00: settled items S1 to S55 with times (superseded ones stay marked), open questions, the 14:55 pivot to a teacher-led product, the meeting notes, summaries of the research as it came back, and the 17:00 status including the Bedrock probe. Copied from `decisions-and-questions.md`, with the IAM user name and a contact address replaced by placeholders |

## Research (`research/`)
Copies of the files the sessions produced, with the collaborator's name replaced by "the collaborator" (as on main since #24). The AWS region is `eu-west-1` (see [`CLAUDE.md`](../../CLAUDE.md)); the `eu-central-1` mentions in `2026-11-28-direction.md` (S-items on AWS env vars) and in `research/gemini-architecture-consultation.md` and `research/research-agent-harness.md` are early guesses, since overruled.

| File | What it is |
|---|---|
| [`learnharness-map.md`](research/learnharness-map.md) | map of LearnHarness: features, code, prompts, data model |
| [`research-learnharness-agent.md`](research/research-learnharness-agent.md) | LearnHarness as one stateless loop; blueprint for our single-agent port |
| [`research-agent-harness.md`](research/research-agent-harness.md) | how to run the tutor agent on Bedrock: loop, tools, guards, options rejected, cost estimate |
| [`research-visuals.md`](research/research-visuals.md) | visual stack (React, Mafs, KaTeX, JSON scene spec), failure data for AI-generated Manim, component build order |
| [`research-knowledge-graph.md`](research/research-knowledge-graph.md) | how to store and show concept notes: storage options, dedup, renderers |
| [`gemini-essay.md`](research/gemini-essay.md) | Gemini's essay on the ideal learning product |
| [`gemini-problem-critique.md`](research/gemini-problem-critique.md) | Gemini's critique of the pruned problem list |
| [`gemini-architecture-consultation.md`](research/gemini-architecture-consultation.md) | Gemini's architecture and agent-design review; the collaborator accepted its converged recommendations at 16:55 (S53) |
| [`gemini-brief-1-philosophy.md`](research/gemini-brief-1-philosophy.md), [`2-problem-list`](research/gemini-brief-2-problem-list.md), [`3-architecture`](research/gemini-brief-3-architecture.md) | the briefs given to Gemini for the three files above; brief 2 holds the original 32 problems before pruning |

Not archived: the `probe/` scratch folder of the session (five small Bedrock probe scripts); its results are in the 17:00 status of the tracker and in [phase 0](../phases/phase-0-foundation/README.md).
