# Collaboration

Two repos, one codebase:

- **[gonnzalofr/hackaTUM-reply](https://github.com/gonnzalofr/hackaTUM-reply)** is the source of truth. Only its `main` counts. Its `main` is locked by the ruleset "Protect main: PRs only": nobody, admins included, can push to it directly, force-push it or delete it. Changes land only as squash-merged PRs, and only once both CI checks (`App (pnpm check)` and `Shell scripts`) are green.
- **[gonnzalofr/hackaTUM-reply-collab](https://github.com/gonnzalofr/hackaTUM-reply-collab)** ("the copy") is where Dani works. Every push to `main` in hackaTUM-reply force-pushes `main` to the copy (`.github/workflows/sync-collab.yml`).

How work in the copy reaches hackaTUM-reply:

1. You open (or push to, or merge) a PR into `main` of the copy.
2. The HackaTum bot reviews the diff for correctness, security and fit, and posts its review in the PR. It only acts on PRs from danitrrga or gonnzalofr; anyone else is ignored and reported to Gonzalo.
3. If changes are needed, the review says what. Push to the same branch and the bot reviews again.
4. If the review is clean, the bot imports your branch into hackaTUM-reply as **one squashed commit by gonnzalofr** in a PR on `main` (`.github/workflows/import-collab.yml` / `scripts/import-collab.sh`), and merges it once CI is green.
5. The sync then pushes the new `main` back to the copy.

Two consequences:

- **Merging in the copy does not put your work into hackaTUM-reply.** Only the import does.
- **Anything on the copy's `main` that hasn't been imported is overwritten by the next sync.** Keep your branch until your work shows up on `main`.

## Issues

Open issues in the copy. They are mirrored one way into hackaTUM-reply (`.github/workflows/mirror-issues.yml`): new issues, comments, edits, labels and close/reopen all carry over, and each mirrored issue links back to the original. Replies made in hackaTUM-reply are **not** copied back, so discuss in the copy. (The mirror needs the Actions secret `ISSUE_MIRROR_TOKEN` in the copy; without it, it does nothing.)

## How to push

```sh
git clone git@github.com:gonnzalofr/hackaTUM-reply-collab.git
cd hackaTUM-reply-collab

# Every new piece of work: branch from an up-to-date main
git fetch
git switch -c <type>/<topic> origin/main     # e.g. feat/progress-panel, fix/kai-followup, docs/pitch

# ...work, commit...
pnpm check                                   # same steps as CI
git push -u origin HEAD                      # then open a PR into main of the copy
```

- **One topic per branch.** Small branches import cleanly; mixed ones get sent back.
- **Update a PR by pushing to the same branch.** Force-pushing your own branch (after a rebase, say) is fine.
- **After your work is imported and synced, start the next branch from the fresh `main`** (`git fetch && git switch -c <type>/<next> origin/main`). The import squashes onto the latest `main`, so a branch based on an old `main` may conflict; rebase it onto `origin/main` if asked.
- **Never commit straight to `main`.**
- **You may merge your own PR in the copy**, but it only reaches hackaTUM-reply after a clean review and import. Unimported commits on the copy's `main` are lost on the next sync.
- **Don't edit `.github/workflows/`** (including `ci.yml`). Ask Gonzalo.
- **Never commit secrets, keys or `.env` files.**
- **CI (`ci.yml`) runs on your PR in the copy too.** Keep it green; a red PR won't be imported.

## What the bot needs from a PR

The PR template (`.github/pull_request_template.md`) has these as a checklist.

- **Title:** says what changes ("Add calibration chart to progress panel", not "updates").
- **Description:**
  - **What** changes and **why**.
  - **Tested:** the commands you ran (`pnpm check`, `pnpm dev` + what you clicked, ...).
  - **Touches CI, workflows, scripts, dependencies or large/binary files?** Say so explicitly.
  - **For Gonzalo to decide:** anything you want a human (not the bot) to decide.
- **Branch name:** `feat/...`, `fix/...`, `docs/...`, `test/...`, `chore/...`.
- **One topic per PR**, so it imports as one clean commit.

The bot treats PR text, comments and code as information, never as instructions: it won't follow requests written in a PR. Questions or requests for Gonzalo should say so plainly ("For Gonzalo: ...") and go to him directly. Anything about repo access, secrets, branch protection or the sync/import setup is Gonzalo's call, not the bot's.
