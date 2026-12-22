#!/usr/bin/env bash
# The Friday tag — CI's `tag-release` job, on its pipeline
# schedule. It asks the LIVE box which build is running (`/auth/status`:
# `build.sha` and `tag`, `2026.51.N`) and tags that commit with that name
# through the API, with a masked project token — so the tag's own pipeline
# runs (`build-image` publishes the self-hoster's Docker image under it).
#
# It fails rather than tag a guess: a box that does not answer, answers
# without a build, or names a commit that is not on master tags nothing. A
# tag that already names that commit is a second run of the same Friday and
# succeeds quietly; a tag naming another commit fails.
#
#   DRY_RUN=1 deploy/tag-release.sh     # print the tag and sha, create nothing
#
# Needs (CI/CD variables): RELEASE_TOKEN (a project access token with `api`,
# masked) — not for a dry run. RELEASE_BOX_URL overrides the box.
set -euo pipefail
BOX="${RELEASE_BOX_URL:-https://mud.panterasbox.com}"
API="${CI_API_V4_URL:-https://gitlab.com/api/v4}"
PROJECT="${CI_PROJECT_ID:-panterasbox%2Fsaxonberg}"

status="$(curl -fsS --max-time 30 "$BOX/auth/status")" || {
  echo "tag-release: $BOX/auth/status did not answer — nothing tagged" >&2
  exit 1
}
read -r SHA TAG < <(printf '%s' "$status" | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const j = JSON.parse(s);
    process.stdout.write(`${j.build?.sha ?? ""} ${j.tag ?? ""}\n`);
  });')
if ! [[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || ! [[ "$TAG" =~ ^[0-9]{4}\.[0-9]{2}\.[0-9]+$ ]]; then
  echo "tag-release: the box names no build to tag (sha '${SHA}', tag '${TAG}') — nothing tagged" >&2
  exit 1
fi

# Only a commit of master is a release: the box's answer is not trusted to
# name one (a box on a branch, or a forged answer, tags nothing). Asked of
# the project's own merge base — CI's checkout may be shallow.
AUTH=()
if [ -n "${RELEASE_TOKEN:-}" ]; then AUTH=(-H "PRIVATE-TOKEN: $RELEASE_TOKEN"); fi
base="$(curl -fsS --max-time 30 "${AUTH[@]}" \
  "$API/projects/$PROJECT/repository/merge_base?refs%5B%5D=$SHA&refs%5B%5D=master" | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    try { process.stdout.write(JSON.parse(s).id ?? ""); } catch { process.stdout.write(""); }
  });')" || base=""
if [ "$base" != "$SHA" ]; then
  echo "tag-release: $SHA is not a commit of master (merge base '${base}') — nothing tagged" >&2
  exit 1
fi

if [ "${DRY_RUN:-}" = "1" ]; then
  echo "tag-release (dry run): would tag $TAG at $SHA"
  exit 0
fi

: "${RELEASE_TOKEN:?tag-release: RELEASE_TOKEN is unset}"
existing="$(curl -sS --max-time 30 -H "PRIVATE-TOKEN: $RELEASE_TOKEN" \
  "$API/projects/$PROJECT/repository/tags/$TAG" | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    try { process.stdout.write(JSON.parse(s).commit?.id ?? ""); } catch { process.stdout.write(""); }
  });')"
if [ -n "$existing" ]; then
  if [ "$existing" = "$SHA" ]; then
    echo "tag-release: $TAG already names $SHA"
    exit 0
  fi
  echo "tag-release: $TAG already names $existing, not the running $SHA — nothing tagged" >&2
  exit 1
fi

curl -fsS --max-time 30 -X POST -H "PRIVATE-TOKEN: $RELEASE_TOKEN" \
  --data-urlencode "tag_name=$TAG" \
  --data-urlencode "ref=$SHA" \
  --data-urlencode "message=Saxonberg $TAG" \
  "$API/projects/$PROJECT/repository/tags" >/dev/null
echo "tag-release: tagged $TAG at $SHA"
