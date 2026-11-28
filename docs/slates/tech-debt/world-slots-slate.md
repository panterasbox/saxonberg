# World slots slate — every world on the box asks for room before it boots

> **Status: UNBUILT** — written 2026-11-28 with the owner, out of the question "should we
> move to a central orchestration agent?". The answer was **not yet**: what went wrong is
> mechanical (too many heavy processes at once on a 15 GB box), and it has a mechanical
> fix. An orchestrator stays the option for when scheduling needs *judgment*. If it comes,
> it grows from the soak session's tooling, and this slot mechanism is what it would manage.
> **Left:** the admission rule · what a waiting boot does · the holder record and `tools/box`
> · which consumers join · whether a drive world ever yields
> **Size:** a wave — `tools/lib/` plus `packages/wire/src/runner/boot.ts`

## 0. The problem

The box is 15 GB, shared by four build sessions, the soak lane, the editor and the agents.
On 2026-11-27/28, with four builds running:
- Claude Code reaped background commands at 12 GB used;
- the soak lane's river-a world stopped itself more than six times under its 2 GB floor,
  starting over each time;
- every build was booting its own drive worlds.

**The one shared lock covers only some of the heavy work.** `tools/lib/suite-lock.sh` (one
`mkdir` lock beside the bare repo, plus a 4 GB memory reserve) is taken by `tools/suite`,
`tools/soak` and `tools/wire-indifference`. **A blocking drive's world**
(`WIRE_BOOT=1 pnpm wire …` → `bootOwnedWorld()`, about 3 GB, 8 minutes to boot) **takes
nothing.** Neither does `test:near` or a dev server. Drive worlds are the largest unmanaged
consumer, and every build boots them.

## 1. The shape (proposed)

A world asks for a **slot** before it boots, and holds it until it stops:

- `bootOwnedWorld()` (and the soak lane's run) claims a slot, and releases it on stop, on
  exit or on crash. A stale holder is cleared, as `lock_holder` already does.
- **Admission** is memory, not a fixed count: a world starts only when `MemAvailable`
  ≥ the world's measured size plus the shared reserve. Otherwise it waits, saying who
  holds what.
- The full suite keeps its **exclusive** lock (it is the one job that must run alone, or a
  green tree reads as flake), and a world does not start while it is held. Its pool sizing
  already reads free memory.
- No workflow change: a build's drive still runs the same command. It just waits its turn
  instead of booting into a full box.

## 2. Questions

1. **Admission rule.** Memory-only, or memory plus a cap (at most N worlds) as a backstop?
   What is a world's size, measured or declared? A cold boot peaks higher than a steady
   world.
2. **A waiting boot.** `WIRE_BOOT_TIMEOUT` (15 min) starts at the boot. Does the wait count
   against it, or get its own budget? Does a build's drive say *"waiting for room: build-3
   holds a world, soak holds one"* so its session can decide to do something else?
3. **The holder record.** One directory of slots beside the bare repo, each with
   `pid · worktree · kind (suite|drive|soak|dev) · started · MB at start`. A `tools/box`
   that prints it, which is what a session reads before asking a sibling.
4. **Which consumers join.** Drive worlds and soak worlds surely. `test:near`? A dev server
   (long-lived; it would hold a slot for hours)? The client's vitest?
5. **Yield.** A soak world yields mid-run under the floor today. Should a *drive* world ever
   yield? (Probably not: a blocking drive is a build's exit criterion, and the soak lane is
   the one that gives way.)
6. **Fairness.** First come, first served, or does a build at `/finalize` go ahead of a
   build mid-wave? If this needs judgment, that is the signal the orchestrator is due.

## 3. What already exists to build on

- `tools/lib/suite-lock.sh`: the atomic `mkdir` lock, the stale-holder clearing, the
  `MemAvailable` read, the reserve.
- `tools/soak`: the quiet gate (no lock holder, load, memory over several consecutive
  polls), the mid-run yield, and the `.soak/pause` switch.
- `packages/wire/src/runner/boot.ts`: `bootOwnedWorld()`, the one place every owned world
  starts, and the kept-world record (`WIRE_KEEP_WORLD` / `WIRE_REUSE`), which would hold a
  slot for as long as it is kept.
