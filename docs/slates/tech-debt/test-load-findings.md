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

*(being measured)*

## What the real build would involve

1. An incremental pack, rebuilt by content hash before a run, kept per worktree and never shared.
2. The runner hook, with a test that fails if the pack is bypassed or stale.
3. The attack file kept as a real test, run both ways.
4. A switch back to the ordinary way, and a scheduled ordinary full run to catch drift.
5. The capability packs' and the client's own test configs: not looked at.
