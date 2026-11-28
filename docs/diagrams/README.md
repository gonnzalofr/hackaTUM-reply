# Diagrams

| File | What it shows | How to update |
|---|---|---|
| `phases.excalidraw` | Phases 0–3: every task with owner and status, open problems, decisions waiting on the collaborator, and what comes next | Edit `phases.spec.json` (status = `role`: done, doing, todo, problem, decision; counts in `sub`), then regenerate with `python3 scripts/diagrams/excal.py docs/diagrams/phases.spec.json docs/diagrams/phases.excalidraw`. The generator is [`scripts/diagrams/excal.py`](../../scripts/diagrams/excal.py) (stdlib only; it reads the colours from `scripts/diagrams/color-palette.md`). Never edit the `.excalidraw` by hand. Update it whenever a task changes state. Neither `pnpm check` nor CI runs the generator; check the result with `python3 scripts/diagrams/excal.py --check docs/diagrams/phases.excalidraw`. |
| `app-parts.excalidraw` | The owners board: the parts of the app and who owns them (decided 15:50, see `decisions.md`) | Edit it in Excalidraw; it is not generated. |
