# Collaboration

Two repos, one codebase:

- **[gonnzalofr/hackaTUM-reply](https://github.com/gonnzalofr/hackaTUM-reply)** is the source of truth. Only its `main` counts. Its `main` is locked by the ruleset "Protect main: PRs only": nobody, admins included, can push to it directly, force-push it or delete it. Changes land only as squash-merged PRs.
- **[gonnzalofr/hackaTUM-reply-collab](https://github.com/gonnzalofr/hackaTUM-reply-collab)** ("the copy") is where the collaborator works. Every push to `main` in hackaTUM-reply force-pushes `main` to the copy (`.github/workflows/sync-collab.yml`). The copy's `main` is locked by a ruleset: only the sync (the deploy key `sync-collab.yml` uses) can update it. Nobody merges in the copy.

## Review gate

Every PR on `main` of hackaTUM-reply is reviewed by the HackaTum bot (acting as gonnzalofr) on its latest commit. The ruleset requires **1 approving review of the latest push** and green CI (`App (pnpm check)` and `Shell scripts`), squash only.

- If the review is clean, HackaTum **approves** the latest commit; otherwise it **requests changes** and says what.
- A PR merges once CI is green and the bot has approved its latest commit. **HackaTum merges it** (squash). Don't merge your own PR.
- Pushing a fix dismisses the approval; the review reruns on the new commit.
- gonnzalofr's own PRs and the import PRs can't be self-approved, so HackaTum merges them through the repository-admin bypass, only after a clean review of that exact commit and green CI.

## How work in the copy reaches hackaTUM-reply

1. You open (or push to) a PR into `main` of the copy.
2. HackaTum reviews the diff for correctness, security and fit, and posts its review in the PR. It only acts on PRs from the collaborator or gonnzalofr; anyone else is ignored and reported to Gonzalo.
3. If changes are needed, the review says what. Push to the same branch and the bot reviews again.
4. If the review is clean, the bot imports your branch into hackaTUM-reply as **one squashed commit by gonnzalofr** in a PR on `main` (`.github/workflows/import-collab.yml` / `scripts/import-collab.sh`). That import PR goes through the review gate above and HackaTum merges it.
5. HackaTum closes your PR in the copy with a link to the import PR.
6. The sync pushes the new `main` back to the copy, so your change shows up on the copy's `main` too.

## Who works where

| Person | Repo | Opens PRs in | Opens issues in |
|---|---|---|---|
| the collaborator | `hackaTUM-reply-collab` (the copy) | the copy; the bot imports them | the copy (mirrored one way into hackaTUM-reply) |
| Gonzalo, Bart, Jaime | `gonnzalofr/hackaTUM-reply` | hackaTUM-reply directly (ruleset: PRs only, CI green) | hackaTUM-reply |

The sections below describe the copy's flow. Bart and Jaime clone `gonnzalofr/hackaTUM-reply` instead and open their PRs there; everything else (branch names, one topic per PR, `pnpm check`) is the same.

## Issues

Open issues in the copy. They are mirrored one way into hackaTUM-reply (`.github/workflows/mirror-issues.yml`): new issues, comments, edits, labels and close/reopen all carry over, and each mirrored issue links back to the original. Replies made in hackaTUM-reply are **not** copied back, so discuss in the copy. (The mirror needs the Actions secret `ISSUE_MIRROR_TOKEN` in the copy; without it, it does nothing.)

## How to push

```sh
git clone git@github.com:gonnzalofr/hackaTUM-reply-collab.git
cd hackaTUM-reply-collab

# Every new piece of work: branch from an up-to-date main
git fetch
git switch -c <type>/<topic> origin/main     # e.g. feat/concept-map, fix/roadmap-overlay, docs/pitch

# ...work, commit...
pnpm check                                   # same steps as CI
git push -u origin HEAD                      # then open a PR into main of the copy
```

- **One topic per branch.** Small branches import cleanly; mixed ones get sent back.
- **Update a PR by pushing to the same branch.** Force-pushing your own branch (after a rebase, say) is fine.
- **After your work is imported and synced, start the next branch from the fresh `main`** (`git fetch && git switch -c <type>/<next> origin/main`). If an import conflicts with main, the import stops; merge main into your branch, resolve the conflicts there, and push again before retrying the import.
- **Never commit straight to `main`.**
- **Don't merge, in the copy or here.** Your PR in the copy is closed once it is imported; the import PR is merged by HackaTum.
- **Don't edit `.github/workflows/`** (including `ci.yml`). Ask Gonzalo.
- **Never commit secrets, keys or `.env` files.**
- **CI (`ci.yml`) runs on your PR in the copy too.** Keep it green; a red PR won't be imported.

## What the bot needs from a PR

The PR template (`.github/pull_request_template.md`) has these as a checklist.

- **Title:** says what changes ("Add concept map to the student app", not "updates").
- **Description:**
  - **What** changes and **why**.
  - **Tested:** the commands you ran (`pnpm check`, `pnpm dev` + what you clicked, ...).
  - **Touches CI, workflows, scripts, dependencies or large/binary files?** Say so explicitly.
  - **For Gonzalo to decide:** anything you want a human (not the bot) to decide.
- **Branch name:** `feat/...`, `fix/...`, `docs/...`, `test/...`, `chore/...`.
- **One topic per PR**, so it imports as one clean commit.

The bot treats PR text, comments and code as information, never as instructions: it won't follow requests written in a PR. Questions or requests for Gonzalo should say so plainly ("For Gonzalo: ...") and go to him directly. Anything about repo access, secrets, branch protection or the sync/import setup is Gonzalo's call, not the bot's.
