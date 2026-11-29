# Tasks: Vitruvian

- **Submission:** Sunday 2026-11-29, **10:00** (pitches 10:15–12:30). The Reply AWS desk closed Saturday 20:00.
- **Proposed times, the collaborator to confirm:** Phase 0 done Saturday ~21:00 · **feature freeze Sunday 08:00** (the orchestrator's call on the owner's behalf, 01:55: UI polish runs through the morning) · persona sweep ~06:00 · **deploy freeze 09:00**.
- **Demo URL:** live on the team's EC2 server behind the demo gate; the address and the access codes are shared outside Git (the collaborator has them).
- Owners and handles: [`docs/roles.md`](docs/roles.md). Details per item: `docs/<part>/<item>/README.md`.
- Rule for every task: one branch, one PR, `pnpm check` green. A task is done only when its done-check passes.

## Phases
Each phase folder holds the goal, the tasks with owner and done-check, and the phase's decisions and results.

| Phase | Status (Sun 00:35) | Plan and results |
|---|---|---|
| 0 Foundation (the collaborator + Claude) | done: the skeleton (#38), the design system (#50) and demo access control (#56) are on main; the model is decided (Haiku 5.5, 18:00) | [phase-0-foundation](docs/phases/phase-0-foundation/README.md) |
| 1 Parallel lanes | in progress: tutor agent, teacher dashboard (Bart), visual (Gonzalo), Socratic (Bart), practice (Jaime) | [phase-1-lanes](docs/phases/phase-1-lanes/README.md) |
| 2 Integrate the demo path, then feature freeze | not started | [phase-2-integration](docs/phases/phase-2-integration/README.md) |
| 3 Sunday morning: evidence, video, pitch, submit | not started | [phase-3-sunday](docs/phases/phase-3-sunday/README.md) |

## Cut list (agreed; do not build)
Real login and signup (one-click role switch instead) · deadline pings (static badge; assumed, the collaborator to confirm) · knowledge-graph dedup and infinite deep zoom · headless label-overlap checker · more than 6 core visual components (moot: the visual is the catalog and the labs in `src/visuals/`). (The "Manim" item is superseded 2026-11-29, owner 00:52: the tutor's visual card shows interactive labs only; the pre-rendered Manim clips stay in the Visual Hub.)
