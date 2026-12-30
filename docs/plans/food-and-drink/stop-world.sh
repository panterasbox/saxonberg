#!/bin/bash
# stop-world.sh: stop THIS worktree's own test world, and nothing else.
# 2026-12-29: `kill -TERM -- -$(ps -o pgid= $P)` with an empty P listed the user's oldest
# process, the systemd user manager, and closed every session on the machine.
# So: one pid, read off this tree's port; every check before the kill; no pattern, no default.
port=${1:-2013}
root=$(cd "$(dirname "$0")/../../.." && pwd)
pid=$(ss -ltnpH "sport = :$port" 2>/dev/null | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)
[[ "$pid" =~ ^[0-9]+$ ]] || { echo "nothing listens on $port"; exit 0; }
cwd=$(readlink "/proc/$pid/cwd")
case "$cwd" in "$root"|"$root"/*) ;; *) echo "refused: $pid on $port runs in $cwd, not here"; exit 1;; esac
pgid=$(ps -o pgid= -p "$pid" | tr -d ' ')
[[ "$pgid" =~ ^[0-9]+$ && "$pgid" -gt 1 ]] || { echo "refused: no process group for $pid"; exit 1; }
# Every member of the group must be this tree's own.
for m in $(ps -o pid= -g "$pgid" 2>/dev/null; pgrep -g "$pgid"); do
  c=$(readlink "/proc/$m/cwd" 2>/dev/null) || continue
  case "$c" in "$root"|"$root"/*) ;; *) echo "refused: $m in group $pgid runs in $c"; exit 1;; esac
done
echo "stopping group $pgid ($pid on $port)"; kill -TERM -- "-$pgid"
