#!/usr/bin/env bash
# Import a branch from the private copy gonnzalofr/hackaTUM-reply-collab as a
# single commit on the current branch, using your own git identity.
#
# Usage: scripts/import-collab.sh <branch> [message]
#
# Flow: the friend works on their own branch in the copy (never main — main
# there is overwritten on every sync); you import it with this script or the
# "Import collab branch" workflow; once it lands on main, sync-collab.yml
# pushes main back to the copy.
set -euo pipefail

REMOTE=collab
REMOTE_URL=https://github.com/gonnzalofr/hackaTUM-reply-collab.git

if [ $# -lt 1 ] || [ $# -gt 2 ] || [ -z "$1" ]; then
  echo "Usage: $0 <branch> [message]" >&2
  exit 2
fi
branch=$1
message=${2:-"Import $branch"}

if ! git check-ref-format --branch "$branch" >/dev/null 2>&1; then
  echo "Invalid branch name: $branch" >&2
  exit 2
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is not clean; commit or set aside your changes first." >&2
  exit 1
fi

if git remote get-url "$REMOTE" >/dev/null 2>&1; then
  git remote set-url "$REMOTE" "$REMOTE_URL"
else
  git remote add "$REMOTE" "$REMOTE_URL"
fi

git fetch --no-tags "$REMOTE" "+refs/heads/$branch:refs/remotes/$REMOTE/$branch"

if ! git merge --squash "refs/remotes/$REMOTE/$branch"; then
  echo >&2
  echo "Squash-merge conflicts in:" >&2
  git diff --name-only --diff-filter=U >&2
  echo "Resolve them and commit, or undo with: git reset --merge" >&2
  exit 1
fi

if git diff --cached --quiet; then
  echo "Nothing to import: '$branch' has no changes relative to $(git rev-parse --abbrev-ref HEAD)."
  exit 0
fi

# An explicit message replaces the generated SQUASH_MSG, so no commit list
# or author lines from the copy are carried over.
printf '%s\n' "$message" | git commit -F -
echo "Imported '$branch' as $(git rev-parse --short HEAD)."
