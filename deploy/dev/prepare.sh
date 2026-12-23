#!/usr/bin/env bash
# The box's start: systemd runs this as `ExecStartPre`
# before every start of the server — the first boot, a crash restart, and
# the reboot the Prime Minister schedules. So a reboot IS the deploy of
# everything that was waiting for one.
#
#   1. fast-forward the checkout to the followed ref ($SAXONBERG_FOLLOW,
#      `origin/master` in the unit file) — never a merge, never a reset;
#   2. pnpm install --frozen-lockfile;
#   3. build @saxonberg/types (the server imports its dist);
#   4. fetch CI's client bundle for this checkout, if the one served is
#      not it — this box never builds the client;
#   5. authorship from git (standing plan D28): `gen:authorship` writes the
#      projection the game reads for who wrote each pack row — the game
#      never runs git. Blamed through a cache, so a start re-blames only
#      the rows that changed. A merge applied live is credited from the
#      next start's projection;
#   6. fetch CI's newest reference (`build-reference`, cms W3) if
#      the one the game reads is not it — the engine's reference for `help`,
#      which this box cannot build (TypeDoc needs a heap the box does not
#      have). It may lag master by up to a week (CI builds it with the
#      Friday release); the follower fetches a newer one while the world
#      runs.
#
# Steps 1, 4, 5 and 6 never keep the world down: a fast-forward git refuses (a
# live edit in the way, a diverged checkout) boots the checkout as it
# stands, and a bundle or a reference that cannot be had leaves the served
# one in place — each says so in the journal. Steps 2 and 3 failing fail the start: the
# server cannot run without them, and `journalctl -u saxonberg` shows why.
#
# Run as the service user. By hand it is harmless: it only ever moves the
# checkout forward.
set -euo pipefail
ROOT="${SAXONBERG_ROOT:-/srv/saxonberg}"
cd "$ROOT"

# ── 1. the followed ref ──
REF="${SAXONBERG_FOLLOW:-}"
if [ -n "$REF" ]; then
  case "$REF" in
    refs/*) ;; # a local ref (a drive's) is read as it stands
    *) git fetch --quiet origin || echo "prepare: git fetch failed — booting the checkout as it stands" >&2 ;;
  esac
  if git merge --ff-only --quiet "$REF"; then
    echo "prepare: at $(git rev-parse --short HEAD) ($REF)"
  else
    echo "prepare: could not fast-forward to $REF — booting $(git rev-parse --short HEAD) as it stands" >&2
  fi
else
  echo "prepare: SAXONBERG_FOLLOW is unset — booting $(git rev-parse --short HEAD) as it stands"
fi

# ── 2. dependencies ──
pnpm install --frozen-lockfile

# ── 3. the type package ──
pnpm --filter @saxonberg/types build

# ── 4. the client bundle ──
# The key is the newest first-parent commit that touched the client or its
# shared types — the commit CI's `build-client` built and uploaded.
DIST="${CLIENT_DIST:-$ROOT/packages/client/dist}"
BUNDLES="${SAXONBERG_CLIENT_BUNDLES:-https://gitlab.com/api/v4/projects/panterasbox%2Fsaxonberg/packages/generic/client}"
KEY="$(git log --first-parent -1 --format=%H -- packages/client packages/types)"
sha_of() {
  [ -f "$1/build.json" ] || return 0
  node -e 'try{const s=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).sha;process.stdout.write(typeof s==="string"?s:"")}catch{}' "$1/build.json"
}
# Fetch a package file — `fetch_package <url> <out>`: a `file://` root is
# copied (a drive's), anything else downloaded. The one fetch steps 4 and 6
# share.
fetch_package() {
  case "$1" in
    file://*) cp "${1#file://}" "$2" 2>/dev/null ;;
    *) curl -fsSL --max-time 300 -o "$2" "$1" ;;
  esac
}
# A bundle is read before it is unpacked: every member a plain file or a
# directory, at a relative path that never climbs out — a link, a device or
# an absolute path could write outside the bundle or point the client anywhere.
bundle_is_safe() {
  tar -tzf "$1" | awk '/^\// || /(^|\/)\.\.(\/|$)/ { bad = 1 } END { exit bad }' || return 1
  tar -tvzf "$1" | awk 'NF && substr($0, 1, 1) != "-" && substr($0, 1, 1) != "d" { bad = 1 } END { exit bad }' || return 1
}
SERVED="$(sha_of "$DIST")"
if [ -z "$KEY" ]; then
  echo "prepare: no commit touches the client — nothing to fetch"
elif [ "$SERVED" = "$KEY" ]; then
  echo "prepare: client ${KEY:0:7} already served"
else
  WORK="$(mktemp -d)"
  trap 'rm -rf "$WORK"' EXIT
  URL="${BUNDLES%/}/$KEY/client-dist.tgz"
  fetched=0
  fetch_package "$URL" "$WORK/client-dist.tgz" && fetched=1
  if [ "$fetched" = 1 ] \
    && bundle_is_safe "$WORK/client-dist.tgz" \
    && rm -rf "$DIST.incoming" && mkdir -p "$DIST.incoming" \
    && tar -xzf "$WORK/client-dist.tgz" -C "$DIST.incoming" --no-same-owner --no-same-permissions \
    && [ -f "$DIST.incoming/index.html" ] \
    && [ "$(sha_of "$DIST.incoming")" = "$KEY" ]; then
    rm -rf "$DIST.previous"
    if [ -d "$DIST" ]; then mv "$DIST" "$DIST.previous"; fi
    mv "$DIST.incoming" "$DIST"
    echo "prepare: client ${KEY:0:7} fetched and served"
  else
    rm -rf "$DIST.incoming"
    echo "prepare: the client bundle for ${KEY:0:7} could not be had ($URL) — the bundle already served stays" >&2
  fi
fi

# ── 5. authorship from git (standing plan D28) ──
pnpm --filter @saxonberg/server gen:authorship \
  || echo "prepare: gen:authorship failed — pack rows are credited by the in-game authoring record alone until the next start" >&2

# ── 6. the reference (cms W3) ──
# The newest version CI has published: the GREATEST key — `<UTC date of the
# commit>-<sha>` (`build-reference`), so by the commit's date, never by when
# a run uploaded it: a manual run on an older commit cannot become the
# reference (cms /finalize). The registry's list (its newest hundred) or,
# for a `file://` root, the folder names. Its stamp
# (`reference.json`'s `key`) must name the version asked for, and the stamp
# is put in place last, so a start stopped half-way fetches again.
API="$ROOT/packages/server/docs/api"
REFERENCES="${SAXONBERG_REFERENCE_PACKAGES:-https://gitlab.com/api/v4/projects/panterasbox%2Fsaxonberg/packages/generic/reference}"
REFERENCES="${REFERENCES%/}"
key_of() {
  [ -f "$1/reference.json" ] || return 0
  node -e 'try{const k=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).key;process.stdout.write(typeof k==="string"?k:"")}catch{}' "$1/reference.json"
}
case "$REFERENCES" in
  file://*) REF_KEY="$(find "${REFERENCES#file://}" -mindepth 2 -maxdepth 2 -name reference.tgz 2>/dev/null | sort | tail -1 | xargs -r dirname | xargs -r basename)" || REF_KEY="" ;;
  */packages/generic/*)
    LIST="${REFERENCES%/packages/generic/*}/packages?package_type=generic&package_name=${REFERENCES##*/}&order_by=created_at&sort=desc&per_page=100"
    REF_KEY="$(curl -fsSL --max-time 30 "$LIST" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const v=JSON.parse(s).map(p=>p?.version).filter(v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}-[\w.+-]+$/.test(v)).sort().pop();process.stdout.write(v??"")}catch{}})')" || REF_KEY="" ;;
  *) REF_KEY="" ;;
esac
SERVED_REF="$(key_of "$API")"
if [ -z "$REF_KEY" ]; then
  echo "prepare: no reference could be read at $REFERENCES — the reference already here stays" >&2
elif [ "$SERVED_REF" = "$REF_KEY" ]; then
  echo "prepare: reference $REF_KEY already served"
else
  RWORK="$(mktemp -d)"
  URL="$REFERENCES/$REF_KEY/reference.tgz"
  if fetch_package "$URL" "$RWORK/reference.tgz" \
    && bundle_is_safe "$RWORK/reference.tgz" \
    && mkdir -p "$RWORK/x" \
    && tar -xzf "$RWORK/reference.tgz" -C "$RWORK/x" --no-same-owner --no-same-permissions \
    && [ -f "$RWORK/x/author-surface.json" ] \
    && [ "$(key_of "$RWORK/x")" = "$REF_KEY" ]; then
    mkdir -p "$API"
    for f in author-surface.json authorable-fields.json; do
      if [ -f "$RWORK/x/$f" ]; then mv -f "$RWORK/x/$f" "$API/$f"; fi
    done
    mv -f "$RWORK/x/reference.json" "$API/reference.json"
    echo "prepare: reference $REF_KEY fetched and served"
  else
    echo "prepare: the reference $REF_KEY could not be had ($URL) — the reference already here stays" >&2
  fi
  rm -rf "$RWORK"
fi
