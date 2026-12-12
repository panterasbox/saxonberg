# Runtime slate — Node or Bun, decided by a spike

> **Status: OPEN** — opened 2026-12-11 with the owner. Nothing is decided; a time-boxed spike runs first.
> **Left:** the spike (§ 3), its numbers, the owner's decision.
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

## Cross-references

- [testing.md](../../testing.md) — the suite's cost model, the boot cost, `isolate: false`
- [hot-reload.md](../../subsystems/hot-reload.md) — the engine's reload pipeline
- [call-security.md](../../subsystems/call-security.md) — the decorators
- [releases-slate § 0](../platform/releases-slate.md) — the always-running destination
