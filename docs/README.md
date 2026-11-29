# Docs

Where to find what. Current truth lives in `product/`, `decisions.md`, the phase folders and the part folders; `discuss/` is history.

## Reading order
1. [`product/vision.md`](product/vision.md): what Vitruvian is, for whom, and the MVP scope.
2. [`product/learning-model.md`](product/learning-model.md): how learning works in it.
3. [`product/problems.md`](product/problems.md): the problems it answers and the risks it must not create, with evidence.
4. [`decisions.md`](decisions.md): every settled decision with its reason, newest first; do not contradict it.
5. [`../TASKS.md`](../TASKS.md) and the folder of the current phase under [`phases/`](phases/).
6. Your own item, `<part>/<item>/README.md` (owners in [`roles.md`](roles.md)); agents and mode owners also read [core loop](agent-harness/core-loop/README.md).

## Index
| Path | What it holds |
|---|---|
| [`product/`](product/) | the conceptual foundation of the app: `vision.md`, `problems.md`, `learning-model.md` |
| [`phases/`](phases/) | one folder per phase (0 foundation, 1 lanes, 2 integration, 3 Sunday): goal, tasks with done-checks, decisions and results |
| [`discuss/`](discuss/) | permanent record of the discussion sessions and the research behind the decisions |
| [`decisions.md`](decisions.md) | decision log, append-only |
| [`roles.md`](roles.md) | who owns which item and folder; how to tag an owner |
| [`COLLABORATION.md`](COLLABORATION.md) | the two repos, PR flow and review bot |
| [`foundation/`](foundation/) | `architecture` (stack, API, tables, code layout), `hosting-aws` (EC2 runbook) |
| [`agent-harness/`](agent-harness/) | one folder per item of the tutor: `core-loop`, `roadmap`, `knowledge-base`, `visual`, `socratic`, `practice`, `teacher-platform`, `student-app`, `persona-testing` |
| [`design/`](design/) | `design-system`, `mascot` |
| [`marketing/`](marketing/) | `problem-pain` (also the Reply rubric and taglines), `app-structure`, `decision-making`, `demo-video`, `playtests` |
| [`diagrams/`](diagrams/) | `app-parts.excalidraw` (a snapshot of the parts and owners from Saturday evening; `roles.md` is current) and `phases.excalidraw` (the phases progress board, generated from `phases.spec.json`) |
| [`research/`](research/socratic/README.md) | `socratic/`: research behind the Socratic mode (summary, full report, value proposition, notes) |
| [`socratic-to-revise.md`](socratic-to-revise.md) | preliminary thresholds and decisions of the Socratic follow-up prototype, to revisit with playtest data |
| [`../branding/`](../branding/README.md) | logo, slogan, palette and type, and the orb mascot (proposed; the app loads the logo and the orb from here; the orb shows in the session view and the design gallery) |
| [`reply/`](reply/) | Reply's decks for the event; reference only, never edit |
| `team-plan.jpg` | the team's whiteboard plan from Saturday |

## Rules
- A fact lives in one current doc; other docs link to it.
- A new decision is recorded in the item's README and the PR description; the collaborator adds it at the top of `decisions.md`. Phase results go in the phase folder's "Decisions and results".
- `discuss/` is not edited after the fact. A new discussion session is a new dated file there.
