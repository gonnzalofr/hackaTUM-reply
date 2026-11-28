# Phase 2: integrate the demo path

Target: the path runs live on the public URL, then feature freeze. Follows [phase 1](../phase-1-lanes/README.md); next: [phase 3](../phase-3-sunday/README.md). Proposed time of the freeze: Sunday 02:00, the collaborator to confirm.

Goal: one demo path that shows at least two different learning outcomes, as Reply requires ([problem and pain](../../marketing/problem-pain/README.md)).

## The demo path
From the architecture consultation: the teacher uploads the pre-calculus slides and approves a roughly 4-node roadmap, then a strong student finishes the visual mode and one check quickly, then a struggling student triggers a prerequisite node and repairs it in Socratic or visual mode, then concept notes fill, then one past-exam practice problem is worked.

## Tasks

| Task | Owner | Done when |
|---|---|---|
| Wire the path with live Bedrock on the public URL | the collaborator | the path runs start to finish from a clean browser, three times in a row |
| Fix what integration breaks, mode by mode | each mode owner | no open issue labelled `demo-path` |
| **Feature freeze** | the collaborator | after it only fixes and polish are merged |

"Live Bedrock" is subject to the open model decision in [phase 0](../phase-0-foundation/README.md).

## Decisions and results
Decisions: no canned model replies, the demo uses the real model ([`decisions.md`](../../decisions.md), 16:10); demo entry is a start page with Teacher and Student buttons, no login (meeting notes, 14:31). Results: none yet.
