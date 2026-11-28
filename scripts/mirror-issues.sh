#!/usr/bin/env bash
# Mirror one issue of the collab copy, with its comments, into hackaTUM-reply.
# Run by .github/workflows/mirror-issues.yml in gonnzalofr/hackaTUM-reply-collab.
#
# Each run reconciles the whole issue rather than replaying a single event, so
# a run that GitHub drops from the concurrency queue loses nothing: the next
# run copies the latest title, body, state, labels and comments.
#
# Mapping (one way; nothing is copied back):
#   - The mirrored issue's body starts with
#       <!-- mirror-of: <SRC_REPO>#<n> -->
#     and is found again by that marker.
#   - Each mirrored comment starts with
#       <!-- mirror-of-comment: <comment id> -->
#     and is updated in place when the original is edited.
#   - Labels on the mirrored issue are set to the copy's label names; labels
#     missing in the target are created with the same colour and description.
#
# Issue and comment text is untrusted: it only travels as JSON data through jq
# and gh, never through the shell or a workflow expression.
#
# Env: SRC_REPO, DST_REPO, ISSUE_NUMBER, SRC_TOKEN (reads SRC_REPO),
#      DST_TOKEN (Issues read/write on DST_REPO; empty = skip with a notice).
set -euo pipefail

: "${SRC_REPO:?}" "${DST_REPO:?}" "${ISSUE_NUMBER:?}" "${SRC_TOKEN:?}"

if [ -z "${DST_TOKEN:-}" ]; then
  echo "::notice::Secret ISSUE_MIRROR_TOKEN is not set; skipping the issue mirror."
  exit 0
fi
if ! [[ $ISSUE_NUMBER =~ ^[0-9]+$ ]]; then
  echo "::error::Invalid issue number: $ISSUE_NUMBER"
  exit 1
fi

src() { GH_TOKEN=$SRC_TOKEN gh api "$@"; }
dst() { GH_TOKEN=$DST_TOKEN gh api "$@"; }
# `gh api --paginate` prints one array per page; merge them into one.
merge_pages() { jq -s 'add // []'; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

src "repos/$SRC_REPO/issues/$ISSUE_NUMBER" >"$tmp/issue.json"
if jq -e '.pull_request' "$tmp/issue.json" >/dev/null; then
  echo "#$ISSUE_NUMBER is a pull request; not mirrored."
  exit 0
fi
src --paginate "repos/$SRC_REPO/issues/$ISSUE_NUMBER/comments?per_page=100" |
  merge_pages >"$tmp/comments.json"

marker="<!-- mirror-of: $SRC_REPO#$ISSUE_NUMBER -->"

# --- Labels: create any the target repo lacks ---------------------------------
dst --paginate "repos/$DST_REPO/labels?per_page=100" | merge_pages |
  jq 'map(.name | ascii_downcase)' >"$tmp/dst-labels.json"
jq -c '.labels[]' "$tmp/issue.json" | while read -r label; do
  name=$(jq -r '.name' <<<"$label")
  if ! jq -e --arg n "$name" 'index($n | ascii_downcase)' "$tmp/dst-labels.json" >/dev/null; then
    jq '{name, color, description: (.description // "")}' <<<"$label" |
      dst -X POST "repos/$DST_REPO/labels" --input - >/dev/null ||
      echo "::warning::Could not create label '$name' in $DST_REPO; continuing."
  fi
done

# --- Desired state of the mirrored issue --------------------------------------
# GitHub caps bodies at 65536 characters; leave room for the header.
jq --arg marker "$marker" '
  def clip: if length > 60000 then .[0:60000] + "\n\n_(Truncated; see the original.)_" else . end;
  {
    title,
    body: ($marker + "\nMirrored from " + .html_url + " (opened by @" + .user.login + ")\n\n---\n\n"
           + ((.body // "") | clip)),
    labels: [.labels[].name] | sort,
    state
  }
  + (if .state == "closed"
     then {state_reason: (if .state_reason == "not_planned" then "not_planned" else "completed" end)}
     else {} end)
' "$tmp/issue.json" >"$tmp/desired.json"

# --- Find the mirrored issue by its marker, or create it ----------------------
dst --paginate "repos/$DST_REPO/issues?state=all&per_page=100" | merge_pages |
  jq --arg m "$marker" '
    map(select(.pull_request == null and ((.body // "") | startswith($m))))
    | sort_by(.number) | .[0] // empty
  ' >"$tmp/target.json"

if [ -s "$tmp/target.json" ]; then
  target=$(jq -r '.number' "$tmp/target.json")
else
  jq '{title, body, labels}' "$tmp/desired.json" |
    dst -X POST "repos/$DST_REPO/issues" --input - >"$tmp/target.json"
  target=$(jq -r '.number' "$tmp/target.json")
  echo "Created $DST_REPO#$target for $SRC_REPO#$ISSUE_NUMBER."
fi

if jq -e --slurpfile want "$tmp/desired.json" '
  # Label names match case-insensitively on GitHub.
  def norm: {title, body: (.body // ""), state, labels: (.labels | map(ascii_downcase) | sort)};
  ({title, body, state, labels: [.labels[].name]} | norm) != ($want[0] | norm)
' "$tmp/target.json" >/dev/null; then
  dst -X PATCH "repos/$DST_REPO/issues/$target" --input "$tmp/desired.json" >/dev/null
  echo "Updated $DST_REPO#$target."
else
  echo "$DST_REPO#$target is already up to date."
fi

# --- Comments: create missing ones, update edited ones ------------------------
dst --paginate "repos/$DST_REPO/issues/$target/comments?per_page=100" | merge_pages |
  jq '
    map(
      (.body // "") as $b
      | ($b | capture("^<!-- mirror-of-comment: (?<src>[0-9]+) -->")?) as $m
      | select($m != null)
      | {key: $m.src, value: {id, body: $b}}
    ) | from_entries
  ' >"$tmp/mirrored-comments.json"

jq -c '.[]' "$tmp/comments.json" | while read -r comment; do
  jq '
    def clip: if length > 60000 then .[0:60000] + "\n\n_(Truncated; see the original.)_" else . end;
    {
      id: (.id | tostring),
      body: ("<!-- mirror-of-comment: " + (.id | tostring) + " -->\n@" + .user.login
             + " commented in " + .html_url + ":\n\n" + ((.body // "") | clip))
    }
  ' <<<"$comment" >"$tmp/comment.json"
  src_id=$(jq -r '.id' "$tmp/comment.json")
  existing=$(jq -r --arg id "$src_id" '.[$id].id // empty' "$tmp/mirrored-comments.json")

  if [ -z "$existing" ]; then
    jq '{body}' "$tmp/comment.json" |
      dst -X POST "repos/$DST_REPO/issues/$target/comments" --input - >/dev/null
    echo "Mirrored comment $src_id."
  elif ! jq -e --arg id "$src_id" --slurpfile c "$tmp/comment.json" \
    '.[$id].body == $c[0].body' "$tmp/mirrored-comments.json" >/dev/null; then
    jq '{body}' "$tmp/comment.json" |
      dst -X PATCH "repos/$DST_REPO/issues/comments/$existing" --input - >/dev/null
    echo "Updated mirrored comment $src_id."
  fi
done
