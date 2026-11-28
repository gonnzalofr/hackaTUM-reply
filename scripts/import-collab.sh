#!/usr/bin/env bash
# Import a branch from the private copy gonnzalofr/hackaTUM-reply-collab as a
# single commit on the current branch, using your own git identity.
#
# Usage: scripts/import-collab.sh <branch> [message]
#
# Run it on a fresh branch whose HEAD is origin/main, e.g.
#   git switch -c import/<topic> origin/main
# It refuses to run when HEAD differs from origin/main, since the import commit
# is built from origin/main's tree and would silently revert other commits.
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
git fetch --no-tags origin main
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "HEAD is not origin/main. Start from a fresh branch off origin/main (git switch -c import/<topic> origin/main)." >&2
  exit 1
fi

collab_head=$(git rev-parse "refs/remotes/$REMOTE/$branch")
merge_output=$(git merge-tree --write-tree --name-only origin/main "$collab_head") || {
  printf '%s\n' "Import conflicts with fresh origin/main:" >&2
  printf '%s\n' "$merge_output" | awk 'NF == 0 { exit } NR > 1 { print }' >&2
  exit 1
}
merge_tree=${merge_output%%$'\n'*}

git read-tree -u --reset "$merge_tree"

if git diff --cached --quiet; then
  echo "Nothing to import: '$branch' has no changes relative to $(git rev-parse --abbrev-ref HEAD)."
  exit 0
fi

# An explicit message replaces the generated SQUASH_MSG, so no commit list
# or author lines from the copy are carried over.
printf '%s\n' "$message" | git commit -F -
if [ "$(git rev-parse 'HEAD^{tree}')" != "$merge_tree" ]; then
  echo "Import tree differs from the verified merge tree; refusing to continue." >&2
  exit 1
fi
echo "Imported '$branch' as $(git rev-parse --short HEAD)."
