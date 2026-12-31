#!/bin/bash
# run.sh <name> [prof]   one traced boot, stopped gracefully at Ready
rm -f "$(dirname "$0")/$1.json"
B=$(cd "$(dirname "$0")" && pwd); S=$(dirname "$B"); R=/home/bobalu/play/saxonberg/build-3; W=$R/packages/wire; cd $R/packages/server || exit 1
[ "$(sed -n 2p $(dirname $R)/.suite.lock/owner 2>/dev/null)" = "$R" ] && { echo "step 4 is running; not booting"; exit 4; }
ss -ltn | grep -q ':2033 ' && { echo "port 2033 busy"; exit 5; }
unset NODE_OPTIONS VSCODE_INSPECTOR_OPTIONS; mkdir -p $W/.wire/runtime-bt/var
echo "$1 load $(cut -d' ' -f1-3 /proc/loadavg)"
if [ "$LIVE" = 1 ]; then MODE=(); else MODE=(AUTH_MODE=test SAXONBERG_TEST_WORLD=1); fi
if [ "$2" = plain ]; then PRE=(); touch $S/bt/$1.json; echo x > $S/bt/$1.json; else PRE=(--import $B/pre.mjs); fi
env -u SAXONBERG_FOLLOW ${MODE[@]} PORT=2033 SAXONBERG_ROOT=$W/.wire/runtime-bt FOUNDER_GOOGLE_EMAIL=founder@e2e.local HOST_FILTER_FILE=$W/fixtures/host-filter.txt ARCHIVE_DIR=$W/.wire/archive ARCHIVE_OFFBOX_URL=file://$W/.wire/archive BT_OUT=$S/bt/$1.json $([ "$2" = prof ] && echo BT_PROF=1) \
  node --import tsx ${PRE[@]} src/preload.js > $S/bt/$1.log 2>&1 &
P=$!; s=$(date +%s)
while kill -0 $P 2>/dev/null; do grep -q "HTTP server listening" $S/bt/$1.log && [ -s $S/bt/$1.json ] && break; [ $(( $(date +%s)-s )) -gt 600 ] && break; sleep 1; done
echo "$1 ready after $(( $(date +%s)-s ))s load $(cut -d' ' -f1-3 /proc/loadavg)"; kill -TERM $P 2>/dev/null; wait $P; echo "stopped rc=$?"; grep -E "booted in|shutdown took" $S/bt/$1.log
