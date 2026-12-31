#!/bin/bash
# SPIKE: the whole server package, now · pack · pack · now, on a quiet machine only.
# Takes the shared suite lock for one run at a time and gives it up if another worktree asks.
S=$1; WORKTREE=$(cd "$(dirname "$0")/../../../.." && pwd); ROOT=$(dirname "$WORKTREE"); LOCK=$ROOT/.suite.lock; W=6
cd "$WORKTREE/packages/server" || exit 1
unset NODE_OPTIONS VSCODE_INSPECTOR_OPTIONS NODE_COMPILE_CACHE SPIKE_PACK
say() { echo "$(date +%F_%T) load $(cut -d' ' -f1 /proc/loadavg) $*" | tee -a "$S/step4.out"; }
# test runs, worlds, typechecks and suites belonging to any OTHER worktree
others() { for p in $(pgrep -f '[v]itest|[p]reload.js|[t]ypescript/bin/tsc|[t]ools/suite|[t]ools/soak|[p]laywright'); do
  c=$(readlink /proc/$p/cwd 2>/dev/null) || continue
  case "$c" in "$WORKTREE"|"$WORKTREE"/*) ;; "$ROOT"/*) tr '\0' ' ' </proc/$p/cmdline 2>/dev/null | cut -c1-90; echo;; esac; done | grep . ; }
asking() { for p in $(pgrep -f '[t]ools/suite|[t]ools/soak'); do c=$(readlink /proc/$p/cwd 2>/dev/null) || continue
  case "$c" in "$WORKTREE"|"$WORKTREE"/*) ;; "$ROOT"/*) return 0;; esac; done; return 1; }
drop() { [ "$(sed -n 1p "$LOCK/owner" 2>/dev/null)" = "$$" ] && rm -rf "$LOCK"; }
trap 'drop; exit 130' INT TERM; trap drop EXIT
quiet() { local ok=0; while [ $ok -lt 5 ]; do
  if [ -z "$(others)" ] && awk '{exit !($1<2.5)}' /proc/loadavg && [ "$(awk '/^MemAvailable:/{print int($2/1048576)}' /proc/meminfo)" -ge 10 ]; then ok=$((ok+1)); else ok=0; fi; sleep 60; done; }
for run in now-1 pack-1 pack-2 now-2; do
  while :; do
    quiet; mkdir "$LOCK" 2>/dev/null || { sleep 120; continue; }
    printf '%s\n%s\n' "$$" "$WORKTREE" > "$LOCK/owner"
    say "$run start"; s=$(date +%s); busy=0; n=0; cut_short=0
    if [ "${run%-*}" = pack ]; then
      env SPIKE_PACK="$S/pack1536" NODE_COMPILE_CACHE="$S/ncc1536" NODE_OPTIONS=--max-old-space-size=1536 node node_modules/vitest/vitest.mjs run -c spike/test-load/vitest.pack.config.ts --exclude 'spike/**' --minWorkers=1 --maxWorkers=$W --reporter=dot --reporter=json --outputFile="$S/full-$run.json" > "$S/full-$run.log" 2>&1 &
    else
      env NODE_OPTIONS=--max-old-space-size=1536 node node_modules/vitest/vitest.mjs run --exclude 'spike/**' --minWorkers=1 --maxWorkers=$W --reporter=dot --reporter=json --outputFile="$S/full-$run.json" > "$S/full-$run.log" 2>&1 &
    fi
    P=$!
    while kill -0 "$P" 2>/dev/null; do sleep 15; n=$((n+1)); [ -n "$(others)" ] && busy=$((busy+1)); if asking; then cut_short=1; kill "$P"; break; fi; done
    wait "$P"; rc=$?; drop
    if [ $cut_short = 1 ]; then say "$run given up: another worktree asked for the lock"; continue; fi
    say "$run rc=$rc $(( $(date +%s)-s ))s, others busy in $busy of $n samples · $(sed 's/\x1b\[[0-9;]*m//g' "$S/full-$run.log" | grep -E 'Test Files|Tests  |Duration' | tr -s ' ' | tr '\n' ';')"
    break
  done
done
say STEP4 DONE
