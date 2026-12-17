#!/usr/bin/env bash
# The operator's one command on the box (live-ops D11): restart the server
# THROUGH the in-game countdown, then wait for the world to answer.
#
#   deploy/dev/update.sh                      # the box's 10-minute countdown
#   deploy/dev/update.sh --in 2m              # a shorter one (never under a minute)
#   deploy/dev/update.sh --in 5m --reason "the new reserve"
#
# There is nothing to deploy by hand any more: the box follows master by
# itself, and every start runs `deploy/dev/prepare.sh` (fast-forward,
# install, types, the client bundle) — so a restart IS the deploy of
# everything waiting for one. In the game the Prime Minister's `reboot`
# does the same; this is the box's door to it, for an operator at a shell.
#
#   1. `--in`/`--reason` write `<root>/var/stop-request.json`, which the
#      server reads at the SIGTERM (unarmed it stops at once; the unit file
#      arms it with SAXONBERG_PLANNED_STOP=1);
#   2. `systemctl restart saxonberg` — it returns once the countdown, the
#      save and the new start have run (TimeoutStopSec covers them);
#   3. poll /healthz until it answers `world: open`, for ten minutes (a
#      cold boot on the box measured ~8); past that, fail and print the
#      boot's tail (#47).
#
# Run as the `saxonberg` user. The restart needs a sudoers rule:
#   saxonberg ALL=(root) NOPASSWD: /usr/bin/systemctl restart saxonberg
#
# Overrides (the drive's; the box sets none): SAXONBERG_UPDATE_RESTART (the
# restart command), SAXONBERG_UPDATE_LOGS (the command that prints the
# tail), SAXONBERG_HEALTH_URL, SAXONBERG_UPDATE_WAIT_S.
set -euo pipefail
ROOT="${SAXONBERG_ROOT:-/srv/saxonberg}"

IN=""
REASON=""
while [ $# -gt 0 ]; do
  case "$1" in
    --in) IN="${2:-}"; shift 2 ;;
    --reason) REASON="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "update: unknown argument $1 (usage: update.sh [--in <90s|5m|1h>] [--reason <text>])" >&2; exit 2 ;;
  esac
done

if [ -n "$IN" ] || [ -n "$REASON" ]; then
  MS=""
  if [ -n "$IN" ]; then
    if [[ "$IN" =~ ^([0-9]+)(s|m|h)?$ ]]; then
      n="${BASH_REMATCH[1]}"
      case "${BASH_REMATCH[2]:-m}" in
        s) MS=$((n * 1000)) ;;
        m) MS=$((n * 60000)) ;;
        h) MS=$((n * 3600000)) ;;
      esac
    else
      echo "update: --in takes a duration like 90s, 5m or 1h" >&2
      exit 2
    fi
    if [ "$MS" -lt 60000 ]; then
      echo "update: A reboot needs at least a minute." >&2
      exit 2
    fi
  fi
  mkdir -p "$ROOT/var"
  node -e '
    const [file, ms, reason] = process.argv.slice(1);
    const req = { reason: reason || "deploy" };
    if (ms) req.inMs = Number(ms);
    require("fs").writeFileSync(file, JSON.stringify(req));
  ' "$ROOT/var/stop-request.json" "$MS" "$REASON"
  echo "==> stop request: ${IN:-ten minutes}${REASON:+ — $REASON}"
fi

RESTART="${SAXONBERG_UPDATE_RESTART:-sudo systemctl restart saxonberg}"
LOGS="${SAXONBERG_UPDATE_LOGS:-journalctl -u saxonberg -n 80 --no-pager}"
HEALTH="${SAXONBERG_HEALTH_URL:-http://localhost:${PORT:-2010}/healthz}"
WAIT_S="${SAXONBERG_UPDATE_WAIT_S:-600}"

echo "==> restart (the countdown runs in the game first)"
bash -c "$RESTART"

echo "==> waiting for the world (up to ${WAIT_S}s)"
start=$(date +%s)
while :; do
  body="$(curl -fsS --max-time 5 "$HEALTH" 2>/dev/null || true)"
  if printf '%s' "$body" | grep -q '"world":"open"'; then
    echo "==> the world is open ($(( $(date +%s) - start ))s)"
    exit 0
  fi
  if [ $(( $(date +%s) - start )) -ge "$WAIT_S" ]; then
    echo "!! the world did not open within ${WAIT_S}s — the boot's tail:" >&2
    bash -c "$LOGS" >&2 || true
    exit 1
  fi
  sleep 5
done
