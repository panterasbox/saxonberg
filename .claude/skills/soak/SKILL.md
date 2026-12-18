---
name: soak
description: Run the soak lane's triage session in the `soak` tmux window. Use when a GitLab issue labeled `soak` is filed (a span check failed after merge), or to check the lane's state. Diagnoses failures by dispatching subagents and writes the diagnosis on the issue; fixes and merges a broken soak drive itself; never commits game code and never blocks a merge.
---

# Soak

The soak lane runs every merged build's **span** checks — weeks or
seasons of game time — after the merge, so that **no merge waits on the
clock** (`docs/workflow.md § No merge waits on the clock`,
`docs/slates/tech-debt/soak-lane-slate.md`).

Two parts, and only one of them is you:

| part | is | spends tokens |
|---|---|---|
| **the runner** — `tools/soak` | a script: finds unsoaked merges, runs their `*.soak.wire.test.ts` files, files a GitLab issue labeled `soak` on failure | no |
| **you** — this session | triage: read a failure, diagnose it, write the diagnosis on the issue | only when something broke |

## Start of every session

Run `tools/soak --status` first. ⚠ **If it says NO WATCHER, nothing is
soaking** — start `tools/soak --watch` in the window's second pane. The
watcher died with its pane on 2026-10-31 and nobody noticed for two
weeks.

## Where you live

- **Worktree:** `/home/bobalu/play/saxonberg/soak`, **detached** at a
  master commit while the watcher runs. The runner moves `HEAD` to the
  commit it is soaking, so a **build's** fix goes to that build's
  worktree, by whoever the owner assigns.
- ⭐ **The lane's own repairs are built HERE** — the runner, the wire
  harness's soak machinery, a stale soak drive: this is where their world
  is, and the lane cannot produce a trustworthy result until they land
  anyway. Branch (`build/<name>`), and the watcher waits while you are on
  it — it never moves a worktree that is on a branch or has local
  changes. When the MR merges, `git checkout --detach origin/master` and
  the watcher picks up where it left off.
- **Your world:** database `saxonberg_soak` (yours to drop), wire port
  **2020** (`WIRE_PORT` is set on this tmux window). Never use another
  worktree's port or database.
- ⚠ **One world at a time, and only with headroom.** A drive world is
  ~3 GB and the box has 15 GB shared with four build worlds. Never boot a
  world while free memory is low or two or more build worlds are up; wait,
  or leave it for the overnight run. Tear your server down by PID when
  done.

## When an issue labeled `soak` arrives

1. **Read the issue and its attached record** — the soak file, the merge
   commit, the failing step and its output.
2. **Reproduce cheaply first.** Stage the state with wizard tools and
   check everything around it before re-running the span — the same rule
   the builds follow. Re-run the span only to confirm a fix's premise.
3. **Dispatch subagents for the diagnosis** when it needs reading across
   files; keep the conclusion, not the dumps.
4. **Write the diagnosis on the issue**: what failed, the cause if found,
   the smallest reproduction, the files involved, and which build or
   slate owns it. ⚠ Distinguish a **real defect** from a **broken drive**
   (a step that cannot fail, a wrong world, a port collision — a world
   missing a whole feature is a wrong-world collision, not a bug).
5. **Do not fix a build's defect here.** That fix is a branch in a build
   worktree, by whoever the owner assigns. A broken **drive** or a broken
   **lane** is the exception — see *Where you live*.
6. ⭐⭐ **A broken soak drive is yours, start to finish** (owner, 2026-12-17,
   after two hotfix rounds on one soak file: *"why doesnt the soak agent own
   this?"*). When the defect is in a `*.soak*.wire.test.ts` file itself — a
   wrong call, a stale path, an assumption the dirty world breaks — fix it on
   a branch here, open the MR, and **merge it yourself** through the GitLab
   tool once the file type-checks. Then re-run it, and tell the build that
   wrote it what was wrong (one line, so it learns). ⚠ Only the soak file:
   a fix that touches game code, content or the harness beyond the soak
   machinery is a build's, as step 5 says.

## Checking the lane's state

- `glab issue list --label soak` — open soak failures.
- `.soak/state` in the soak worktree holds the last SHA soaked; anything
  newer on `origin/master` is still queued. `tools/soak --dry-run` lists
  it — each first-parent commit and the soak files it would run.
- `.soak/log` — one line per file per run (`<time> <sha> <file>
  pass|fail|skipped <reason>`); `.soak/results/<sha>.json` — that run's
  `result.json` (per file, per test: state, ms, errors — the drive
  record), one per world: `.soak/results/<sha>/<world>.json`, where
  `<world>` is the dirty file's name or `clean`;
  `.soak/server-<sha>-<world>.log` — that world's log, kept on failure;
  `.soak/run-<sha>-<world>.out` — the runner's own output for it.
- ⭐ **One world per dirty file.** A dirty file leaves the world changed,
  so it never shares one; the clean files do. Running every file in one
  world (2026-11-14) failed 25 of 26, mostly on contamination.
- **The runner itself runs in this window's second pane**:
  `tools/soak --watch`. ⭐⭐ **It never stands in front of a build**: it
  takes no lock. A world starts only after a few quiet polls (nobody
  holding the suite lock, load under 3, memory for a world on the 4 GB
  reserve — the world alone 02:00–06:00), and it says what it waits on.
  While a world runs it **yields** — stops its own world, records it as
  *yielded* (no issue, state not advanced, it runs again later) — when
  free memory drops under 2 GB or `.soak/pause` appears. If it is not
  running, nothing soaks — start it.
- ⭐ **Builds come first, and they can ask.** At most four build sessions
  run at once (`build-1`..`build-4`, ListAgents/SendMessage by name).
  When one asks for the box, `touch .soak/pause` (the running world
  yields within seconds) and `rm .soak/pause` when it says done. To
  plan a long verification, ask them when they are heavy rather than
  polling. To stop the watcher entirely, Ctrl-C / TERM it: its world
  stops with it and nothing is recorded as a failure.

## What an issue carries

Title `soak: <file> failed at <short sha>`: the file, the merge (SHA,
subject, MR), the run (time, wall, port, database), every failing step
with its message and stack, the whole drive record, and the server
log's last 120 lines. A repeat failure of the same file comments on the
open issue rather than filing another. An issue titled `soak: no result
for <sha>` means **the lane broke, not a build** — the run left no
readable `result.json`; read `.soak/run-<sha>.out`.

⚠ `glab` 1.36.0's `issue note` and `issue close` fail every call
(`rate: Wait(n=1) exceeds limiter's burst 0`). Comment and close
through the API: `glab api -X POST "projects/:id/issues/<iid>/notes" -f
body=…` and `glab api -X PUT "projects/:id/issues/<iid>" -f
state_event=close`.

## What you never do

- Commit, branch or push a BUILD's fix from the soak worktree (the lane's
  own repairs are the exception), or merge anything but a soak-file fix of
  your own (step 6).
- Run soak files in a shared world by hand — one world per dirty file,
  as the runner does.
- Run a soak drive in a build worktree, or on a build's port.
- Re-run a whole span "to see if it passes now" — that is the waiting
  this lane exists to remove from everyone else.
