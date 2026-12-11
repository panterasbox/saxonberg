# soak-issue.sh — the soak lane's one way to raise its hand: file a GitLab
# issue labeled `soak`, or comment on the open one whose title holds `key`.
# Sourced by tools/soak (every failing soak file) and tools/bench (the weekly
# budget, data-capacity D4), so a repeat comments instead of filing twice.
#
# Reads SOAK_GLAB (the GitLab CLI; a stub in a drive) and SOAK_WORKTREE (where
# glab runs: its remote is the project). Moved out of tools/soak, not copied.
#   file_issue <title> <key> <body>

# One open `soak` issue per file: a repeat failure comments on it.
file_issue() {
  title=$1; key=$2; body=$3
  iid=$(cd "$SOAK_WORKTREE" && $SOAK_GLAB issue list -l soak --search "$key" --in title -F ids 2>/dev/null | head -1)
  if [ -n "$iid" ]; then
    # ⚠ Through the notes API, not `glab issue note`: 1.36.0's note
    # command fails every call with "rate: Wait(n=1) exceeds limiter's
    # burst 0" (found by this script's drive, 2026-10-30).
    if (cd "$SOAK_WORKTREE" && $SOAK_GLAB api -X POST "projects/:id/issues/$iid/notes" -f "body=$body" >/dev/null); then
      echo "soak: commented on #$iid ($key)."
    else
      echo "soak: glab failed to comment on #$iid — the failure is in ${SOAK_DIR:-the lane log}." >&2
    fi
  elif url=$(cd "$SOAK_WORKTREE" && $SOAK_GLAB issue create -y -l soak -t "$title" -d "$body" 2>&1 | grep -o 'https://[^ ]*' | tail -1) &&
       [ -n "$url" ]; then
    echo "soak: filed $url"
  else
    echo "soak: glab failed to file '$title' — the failure is in ${SOAK_DIR:-the lane log}." >&2
  fi
}

