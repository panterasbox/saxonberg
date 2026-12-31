# Can the server tests load from one pre-built file? — findings

> **Status: SPIKE, 2026-12-31. Branch `spike/test-load`, never merges.** Asked by `test-time-slate.md` § 6. The code is in
> `packages/server/spike/test-load/`.

## The answer so far: YES (steps 1 to 3); step 4 not run yet

Every guard on, the call-security transform applied, no guard, policy or test changed. Fresh loading per file stays.

## How each piece keeps its true file

A guard learns its caller from V8: `ModuleApi` reads `CallSite.getFileName()`, and V8 answers with the name of the **script** the
code was compiled in. The test tool already compiles every module as its own script under its own path. The pack does the same,
with one difference: the text and the compiled form come out of one file instead of from 1,455 requests.

So it is **not a bundle** and needs no position-to-file table. One blob, one index, one script per module.

- `build-pack.mjs` runs the test tool's own pipeline (`callSecPlugin` included) over every non-test source file: 3,807 modules.
- `pack-loader.mjs` compiles each under its own path, with V8's saved compiled form.
- `setup-pack.mjs` points the test tool's runner at it. The test file, `?hmr=` copies, files written during a test and any test
  file with a mocked module go the ordinary way.

## Numbers

8 cores, other builds running throughout; load average beside each. `NODE_COMPILE_CACHE` was on for both sides of the
step 2 and 3 runs, so the "now" side there is a little better than today's.

| | now | pack | load |
|---|---|---|---|
| one file on its own, whole run | 18.0 to 22.8 s | 2.0 to 2.1 s | 9 to 11 |
| the wired game, one more warm load | about 3.2 s | 1.0 to 1.3 s (bare loader) | 12 |
| 48 security and escape files, wall / collect | 92.0 / 226 s | 36.4 / 59 s | 11 to 12 |
| 40 mixed files, wall / collect | 71.5 / 168 s | 40.5 / 76 s | 10 to 12 |

Building the pack: 25 to 30 s for everything. The one load splits into about 0.35 s of our code and 0.7 s of outside libraries.

⚠ 0.5 s a file (the slate's figure) was not reached: 1.2 s a file in the security set, 1.9 s in the mixed set, whose two mocked
files load the ordinary way. Each side ran once, on a busy machine.

## Is it honest?

- **441 security, escape, sandbox and loader tests** (48 files): same tests, same results, both ways.
- **574 tests in 40 mixed files**, picked by a seeded script: same. They include `vi.spyOn`, dynamic imports,
  `import.meta.url` reads and both `vi.mock` files.
- **19 attacks** from a mud file with no rights (`src/mud/lib/spike/Attacker.ts`): direct calls to the construction, branch, frame
  and delivery gates; `new Function` and `eval` naming another file with `sourceURL`; an emptied stack; a forged
  `prepareStackTrace`; stamping under another file's name. Same answer both ways, word for word: every gate refused and no
  stamp was forged.

**How someone could fool it.** Write to the pack: whoever writes it chooses which code carries which name. That is the power
of anyone who can edit the source or `node_modules`, so the pack belongs beside them, never in a shared or downloaded cache.
In a test process the runner itself is also reachable from a global, as it is today. The live server does not use any of this.

## What gets worse

- ⛔ **A stale pack runs old code, silently.** Shown: an edited file was ignored. Checking all 3,807 dates took 21 ms, so the real
  thing must check every run and rebuild what changed. A date check misses a checkout that keeps old dates; a content hash does not.
- ⛔ **The compiled form is tied to node's settings.** Recorded without the full suite's `--max-old-space-size=1536` and read with
  it, all 1,449 pieces were rejected with no message, and a load went from 0.9 s to 1.6 s. It must be recorded under the settings it
  runs with, and the run must count rejections and say so.
- **Stack traces:** same files and lines in the one failure compared; the source excerpt printed under it came from a different
  frame.
- **Debugging:** not tried.
- **Tests near a change** gain the most (20 s to 2 s) but pay for the rebuild first. An incremental rebuild was not built or timed.
- **Mocks:** a file that mocks a module gets no gain (2 files today).
- It reaches into the test tool's insides (`directRequest`, the module cache), so an upgrade of the tool can break it.

## Not a win

681 of the 1,455 modules a wired file loads are the Amazon storage library. Handing it to node instead: 56.9 and 71.6 s against
60.4 and 57.5 s today (38 files, load 7 to 8). No gain that can be told from noise.

## A drive's start

One ordinary drive (`boundary.wire.test.ts`, 5 steps), its database dropped first, load 5 to 9, one run.
**About 235 s before the first step; about 24 s of steps.** Read off the server's log, whose stamps are good to a second or two:

| part | about |
|---|---|
| the process starts and loads its code | 8 s |
| database and indexes, then reading the packs | 21 s |
| installing the packs into the empty database | 36 s |
| conditions, commands and other catalogues | 21 s |
| the map | 11 s |
| **standing the rest of the 67 boot entries** (one shop: see *What the 108 seconds are*, below) | **108 s** |
| opening the world | 14 s |
| the harness: the clock moved 12 game hours, first logins | 15 s |

Loading code is 8 s of it, so the pack would barely help a drive. A world stood up once and copied would. A drive on a
database that already holds the packs was not timed.

## What the real build would involve

1. An incremental pack, rebuilt by content hash before a run, kept per worktree and never shared.
2. The runner hook, with a test that fails if the pack is bypassed or stale.
3. The attack file kept as a real test, run both ways.
4. A switch back to the ordinary way, and a scheduled ordinary full run to catch drift.
5. The capability packs' and the client's own test configs: not looked at.

---

# What the 108 seconds are

> **Measured 2026-12-31 on build-3, load 4 to 7, other builds running. Nothing fixed.** The clock marks are added to the server's
> code in memory as it loads (`packages/server/spike/boot-trace/`). Time to ready moved a lot between like runs (66 to 94 s), so trust
> the order and the shares, not the seconds.

**One boot entry: the cash-and-carry in Terminus.** A place loads the far side of each of its exits and waits for it
(`Exitable.applyExits` → `StuffApi.singleton(destination)`), so one shop loads the street, the crossing, the terminal, and on through
the city: 8,981 of the 9,662 objects made in the whole start. The other 66 entries took about 6 s together.

⭐ **The live game does not pay it.** Terminus ships in `test-fixtures`, which is test-only. The live game's 30 entries take 0.2 s.

| | empty database | restart, nothing changed |
|---|---|---|
| **test world** | 211 s (untraced), 323 s (traced) | 182 s; 191 s with the profiler |
| **set up like the live game** | 130 s | 66, 83 and 83 s traced; 94 s untraced |

"Set up like the live game" means no test flag and no test packs, on this machine. The live box itself was not measured. A restart
after a pack has changed was not measured either.

| restart, nothing changed: seconds (busy) | test world | live-style |
|---|---|---|
| process and code | 9 (7) | 6 (5) |
| installing packs that have not changed | 35 (25) | 21 (15) |
| settings, hooks, commands | 11 (7) | 5 (3) |
| the boot entries | **102 (90)** | 0.2 |
| after them: the places stood up, doors open | 16 (11) | **33 (25)** |

**August's finding has not come back.** A database trip is about 1 ms here (30 then), and the database accounts for 12 of the 96 s in
the cash-and-carry and under 4 of 66 s in the live-style restart. The rest is our own code on one thread, so running entries side by side
would gain little: the thread is already busy about 90% of that entry. The time comes down by doing less, or by doing it cheaper.

## Slowest first, and what would mend it

1. **A place loads everything it connects to.** 96 s in the test world. The live world has the same chain: the Post in Saxonberg →
   the square → its travel console → the lounge's → Market Street's, about 30 s, and the doors wait for it. *Mend:* load the far side when
   somebody goes or looks, as `DeferredDestinationExit` already does for some ways. Not free: people who work while nobody is there
   need their places standing, and some reads expect a neighbor to be loaded. **Helps the live game.**
2. **An unchanged install still loads every class any row names**, one after another: 1,894 code files, spread over nearly all of its
   21 to 28 s live-style (35 s test). It is how a bad class name is caught. *Mend:* skip packs whose files have not changed, or check that the
   class exists without loading it. Some of those files are needed later anyway, so not all of it comes back. **Helps the live game.**
3. **Stock is made twice.** On a restart each jar and bag is filled from its row, then `clearSeededContents` destroys that and the saved
   contents are made. Live-style: 2,024 pieces of produce made, about half of them thrown away; the count is the same every restart, so
   nothing piles up. *Mend:* do not fill a thing that is about to be restored. **Helps the live game.**
4. **Every olive is an object.** 432 olives, 336 cherries, 336 cranberries: produce is 2,024 of the 3,526 objects in a live-style restart,
   and each is made, moved and saved on its own. *Mend:* one stack with a count. A content and design question. **Helps the live game.**
5. **What one object costs:** about 10 ms each across the slow entry. In its profile the proxy and the security checks are the
   largest single group, then moving a thing into its place (size, heat, commands). No single line stands out. **Helps both.**

## The harness's own time

About 15 s from ready to the first step: the 12-hour clock jump about 7 s, then the first characters signing in, 2 to 3 s each.
That is apart from everything above.
