#!/usr/bin/env bash
# Boot the world of one tree on this worktree's own database, wait until it answers, stop it, and say how it went.
#   world.sh <tree> <log>        the database is build-1's: reset it first, or not, as the step asks
set -uo pipefail
TREE=$1 LOG=$2 HERE=$(cd "$(dirname "$0")/../.." && pwd)
unset NODE_OPTIONS VSCODE_INSPECTOR_OPTIONS
set -a; . "$HERE/packages/server/.env"; set +a
export PORT=2031 AUTH_MODE=test SAXONBERG_TEST_WORLD=1 FOUNDER_GOOGLE_EMAIL=founder@e2e.local
export SAXONBERG_ROOT=$HERE/packages/wire/.wire/pack-folders HOST_FILTER_FILE=$HERE/packages/wire/fixtures/host-filter.txt
mkdir -p "$SAXONBERG_ROOT/var"
cd "$TREE/packages/server" || exit 1
if curl -sf -m 3 "http://localhost:$PORT/healthz" >/dev/null; then echo "something already answers on $PORT"; exit 1; fi
START=$(date +%s)
node --import tsx src/preload.js > "$LOG" 2>&1 &
PID=$!
for _ in $(seq 1 180); do
  curl -sf -m 3 "http://localhost:$PORT/healthz" >/dev/null && break
  kill -0 "$PID" 2>/dev/null || { echo "the world died"; tail -20 "$LOG"; exit 1; }
  sleep 5
done
curl -sf -m 3 "http://localhost:$PORT/healthz" >/dev/null && echo "up in $(( $(date +%s) - START ))s" || echo "never answered"
[ "$(readlink "/proc/$PID/cwd")" = "$TREE/packages/server" ] && kill -TERM "$PID"
wait "$PID"; echo "stopped ($?)"
