# Runtime slate — Node or Bun, decided by a spike

> **Status: SHELVED 2026-12-25** — the owner, after a partial spike (§ 4): *"shelve it and record the numbers in the
> runtime slate."* Node stays. Reopen only with a new reason (§ 4, *what would reopen it*).
> **Size:** a spike (a day or less, no merge); a build if the answer is yes.

The owner, 2026-12-11: *"one thing that's been on my mind … a switch from node to bun. the main reason we were on node
is isolated-vm which we're not really using anymore. I've never used bun for much and I dont know how it would play with
our HMR but we do want people to be doing dev in game … maybe bun or node one or the other is more appropriate for that.
but the biggest thing about bun is if it speeds up the time we spend in the build process running tests, that's big to
me … it's not something we have to decide today but if we were going to do it we'd probably wanna do it before the alpha
starts if we can."*

## 1. The constraints

- **The reason is test time.** The full suite is about 15 minutes, and builds spend most of their life running tests.
- **Live development in the game must survive, or improve** — the destination is a world always running and always being
  debugged, code landing through the game's writers by hot reload ([releases-slate § 0](../platform/releases-slate.md)).
- **Before the alpha, or not soon** — the January shakeout streams, then the community launch mid-February.
- **Not a rewrite of the tests' content.** Bun's runner is Jest-style (`describe`/`it`/`expect`, mocks); what would
  change is the harness edges — `vi.*` helpers, fake timers, setup and bootstrap, config. ⚠ Verify against current Bun:
  it moves quickly.

## 2. The five questions

1. **Where do the 15 minutes go?** World boot, content install and Mongo — which a faster runtime barely touches — or
   process start-up and TypeScript transpiling, which Bun is fast at. **The deciding number; nobody has measured it.**
2. **Decorators.** Call security rests on `experimentalDecorators` + `emitDecoratorMetadata`. Does Bun honor the
   metadata half?
3. **The eval sandbox.** `EvalScript` runs on `node:vm`; Bun's `vm` is partial. Does the wizard's `eval` work?
4. **Hot reload.** The engine's own `HotReloadApi` re-imports modules into a running world. Does it work under Bun —
   and does Bun's `--hot` (state-keeping reload) help or clash?
5. **The rest:** the MongoDB driver, `ws`, Express, the dev watcher (`tsx watch` today), the wire harness.

## 3. The spike — throwaway branch, no merge

Run on a **quiet box** (timings taken beside a build's suite are noise):

1. **Profile the Node suite first** — where the 15 minutes go (question 1), from the existing measurement history
   (`pnpm bench`, [testing.md](../../testing.md) § the suite's cost model) plus one profiled run if needed.
2. **Boot the server under Bun**; note every failure (questions 2, 5).
3. **Run one heavy unit test file and one wire drive** under Bun's runner, with the least shim that makes them run; time
   each against Node, same file, same box.
4. **Hot-reload a module in a running world** under Bun; try `eval` (questions 3, 4).
5. **Report:** the five answers, the timings side by side, and what a real switch would cost (the shims, the harness,
   anything structural).

**A yes looks like:** the suite measurably faster where the time actually goes, nothing structural broken (decorators,
hot reload, eval). Then the switch is a pre-alpha build. Anything else, Node stays.

## 4. What the spike found (2026-12-24/25, partial) — shelved

Bun 1.5.0 against Node 22.14, local Mongo, a throwaway branch (the diff is kept in the soak worktree as
`.soak/bun-spike.patch`). The box crashed mid-spike (a WSL kernel panic, not the spike), so steps 3–4 are unfinished;
the owner shelved it on what was already known.

**Question 1, where the time goes — from the existing measurements, not new runs.** The suite (~880 s wall, 8 workers)
is dominated by vitest's `transform` + `collect` per file under `isolate: true` (testing.md § the cost model). A world
boot (~4 min on local Mongo) is our own work: pack install, the database, module loading through `tsx` (~30 s), the
call-security gates (~20 s), GC (~10 s). A faster runtime touches only the `tsx` slice of a boot; the suite would only
move by changing test RUNNER, which is the expensive half of a switch.

**Question 2, decorators — the metadata half must be OFF under Bun.** Bun honors `emitDecoratorMetadata` and emits
`design:type`, which reads a class at decoration time and throws a TDZ error on an import cycle (`GridCatalogue` ↔
`LineAccess`). tsx (esbuild) never emitted metadata, so Node today runs without it — turning it off under Bun loses
nothing, but the tsconfig claims a feature neither runtime uses.

**Question 5, the rest — the server boots under Bun with three shims:**

1. **The call-security stamp.** `module.register` (the Node loader hook) does nothing under Bun. A `Bun.plugin` `onLoad`
   calling `transformSource` on raw TS stood in for it (2,699 files stamped). **Not ported:** the hook's `resolve` (a
   dependent reload's `?hmr=G` re-pointing) and the import guard (`import-rule.js`) — both security- or HMR-critical.
2. **Decorator metadata off** (above), via `--tsconfig-override`.
3. **The caller walk.** `ModuleApi`'s stack walk reads `CallSite.getFileName()`; JSC reports runtime-internal frames
   (`node:async_hooks`) that V8 does not, so `runAsSystem` refused every call until `node:`/`bun:` frames were skipped.
   Call security resting on engine-specific stack shape is the structural risk of a switch.

**The one timing:** a world from a fresh database was up in **254.9 s under Bun**, at load ~11 (not quiet) — against
~240 s for Node on local Mongo. Not a fair A/B, but no sign of a large win. The quiet Node-vs-Bun boot, one unit file
under Bun, hot reload (question 4) and `eval` (question 3) were not run.

**Why shelved.** The reward is small where the time goes (boot is our own work; the suite needs a runner change), and
the cost lands on call security (the loader hook, the stack walk, the reload resolve all re-proved on another engine).

**What would reopen it:** a measured boot or suite win of ~30 %+ from a cheap A/B (the patch above makes the boot one
command), or Node losing something we need. Until then, test time is won inside Node (testing.md's levers).

## Cross-references

- [testing.md](../../testing.md) — the suite's cost model, the boot cost, `isolate: false`
- [hot-reload.md](../../subsystems/hot-reload.md) — the engine's reload pipeline
- [call-security.md](../../subsystems/call-security.md) — the decorators
- [releases-slate § 0](../platform/releases-slate.md) — the always-running destination
