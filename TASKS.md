# Tasks: Vitruvian

- **Submission:** Sunday 2026-11-29, **10:00** (pitches 10:15–12:30). Reply AWS desk closes **Saturday 20:00**.
- **Proposed times, the collaborator to confirm:** Phase 0 done Saturday ~21:00 · **feature freeze Sunday 02:00** · persona sweep ~06:00 · **deploy freeze 09:00**.
- **Demo URL:** `TODO` (Phase 0, hosting)
- Owners and handles: [`docs/roles.md`](docs/roles.md). Details per item: `docs/<part>/<item>/README.md`.
- Rule for every task: one branch, one PR, `pnpm check` green. A task is done only when its done-check passes.

## Phases
Each phase folder holds the goal, the tasks with owner and done-check, and the phase's decisions and results.

| Phase | Status (Sat 17:00) | Plan and results |
|---|---|---|
| 0 Foundation (the collaborator + Claude; blocks the lanes) | in progress: AWS key and model probe done, model choice open | [phase-0-foundation](docs/phases/phase-0-foundation/README.md) |
| 1 Parallel lanes | not started | [phase-1-lanes](docs/phases/phase-1-lanes/README.md) |
| 2 Integrate the demo path, then feature freeze | not started | [phase-2-integration](docs/phases/phase-2-integration/README.md) |
| 3 Sunday morning: evidence, video, pitch, submit | not started | [phase-3-sunday](docs/phases/phase-3-sunday/README.md) |

## Cut list (agreed; do not build)
Real login and signup (one-click role switch instead) · deadline pings (static badge; assumed, the collaborator to confirm) · knowledge-graph dedup and infinite deep zoom · Manim · animated mascot · headless label-overlap checker · more than 6 core visual components.
