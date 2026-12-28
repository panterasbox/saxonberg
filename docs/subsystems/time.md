# Time — world clock, celestial, calendar

The game-time substrate: a single global time authority, the
scheduling primitives that ride it, real solar/lunar geometry, a
calendar, and the pedagogical verb/instrument surface on top. Three
layers, all under `lib/time/` plus the two Apis `api/worldclock.ts`
and `api/celestial.ts`.

Graduated from the world-clock slate (now retired — its forward-looking
design surface, multi-region latitude / locale / weather / NPC
schedules / second celestial profiles / celestial→light wiring, is
captured in [Future work](#future-work) below).

---

## ⭐⭐ `WorldClockApi.advance` — ⛔ a TEST SEAM, not an in-world act

Added by the taps build (2026-10-01), and the reason is one sentence:
**a world whose slow systems are reconcile-on-read cannot be DRIVEN
without moving time.** A game day is about five hours and forty real
minutes (4.25×; two real hours when this was written, at 12×), so every seasonal
behaviour the game has shipped — a lactation curve, a fleece's year, a
nectar flow, a sap run — was invisible to any test or drive that
finished. `taps.dirty.wire.test.ts` is the first drive in the repo that
walks a season.

⛔⛔ **It carries `@TestOnly`, so in a normal runtime calling it is
refused.** The body is replaced at class-load time by one that throws,
naming the seam, the three signals that would make a process a test
environment, and ⭐ what to reach for instead — *nothing in the game
moves the realm's clock; pin the arithmetic in a unit test, and a drive
that needs the interval walked must own its world (`WIRE_BOOT=1`)*. It
works only where `SecurityApi.isTestEnvironment()` is true: an
in-process vitest run, or a world the wire runner booted and marked
(`SAXONBERG_TEST_WORLD=1`). A development world carries no such marker.

⚠⚠ **This corrects what this section said for a build and a half**, and
it took three review rounds. It first shipped as *"moving time from
inside the game"* and *"reachable from the `eval` sandbox, which is the
code-trust axis"* — which made a global, irreversible,
immersion-breaking capability sound like an authoring affordance, on the
strength of a precedent that did not exist (the claim that `setScale`
was already sandbox-reachable was false; the only reference to it
outside the clock's own files was the sentence asserting it).

⭐ **Nothing a player does moves the realm's clock.** There is one
clock, it is global, and a jump ages every reconcile-on-read system in
the world at once. Being receipted does not make that acceptable; it
only makes it diagnosable.

⛔ **And the sandbox route could never have worked anyway**, which is
the part worth keeping. An `eval` always runs inside a sandbox boundary
— a quarantined circle (`/home/<player>`, the default) or a parcel-bound
jurisdiction (`--parcel`) — and a jump of GLOBAL time is precisely what
a bounded context must not do: the quarantined route is refused by
`assertNotQuarantined`, and the governed route dies on the jurisdiction
boundary the moment the drain creates a Stuff outside the extent. ⚠ Both
failed **silently** (no note, no matching prose) while the drive
reported 15/15. The clock now lives in `backend/TestHooks.advanceClock`
behind `POST /auth/test-clock`, which is where scaffolding belongs.

The slow systems themselves need nothing from the clock — they are
reconcile-on-read and the realm reaches them by living. Only a
*scheduled* act needs the interval actually walked, which is why the
jump drains. And the arithmetic is pinned where arithmetic belongs:
`Producing.test.ts` (30 cases) and `SapStandard.test.ts` (14) walk real
game years through the celestial model with no clock jump at all, the
way `colony.test.ts` does over `_advanceForTesting`.

⚠ The two clock-dependent checkpoints in the taps drive therefore
**skip** when the wire run is merely attached to a dev server rather
than owning a world it booted (`isOwnedTestWorld()` in the harness).

```
WorldClockApi.advance(by: Quantity<'s'> | string): void
```

⭐⭐ **It DRAINS the skipped interval rather than skipping it.** Every
schedule whose deadline now sits in the past fires, in deadline order:
a one-shot once, an `every` **once per missed period**. A jump that
silently dropped them would make the clock a liar, which is the whole
reason the method exists rather than a bare anchor bump.

- ⛔⛔ **NOT reachable from the `eval` sandbox, by any route.**
  `WorldClockApi` is **off `SANDBOX_NAMES`** — see § *Nothing in the
  game can advance the clock* below, which this build broke and the
  pre-merge sweep restored. The harness moves time from outside the
  fiction (`POST /auth/test-clock` → `TestHooks.advanceClock`), where a
  root frame carries no sandbox scope and no jurisdiction bound, which
  is exactly what a global jump needs. ⛔ No new verb and no `isWizard`
  check; `shutdown` stays `SystemRoot`.
- ⛔⛔⛔ **But NOT from a quarantined circle.** Every clock MUTATOR
  (`advance`, `pause`, `resume`, `setScale`, `restore`) refuses when the
  caller sits inside a wire circle, because world time is global and
  **there is no per-circle clock** — a clock mutation from inside a
  quarantine breaches containment by construction. ⭐ This is
  `shutdown`'s own argument applied to its inverse: if nothing in-world
  may FREEZE world-time, nothing quarantined may skip it either. A
  governed jurisdiction passes and is receipted. Reads are always
  allowed — containment is about effects escaping, not secrecy.
  ⚠ Shipped ungated and corrected in review; see
  `WorldClockRegistry.assertNotQuarantined`.
- ⚠ **It is recorded.** A `WorldClockApi: ADVANCED by …` server-log line
  per jump, because a jump is irreversible and ages every
  reconcile-on-read system at once.
- ⚠ **It throws while the clock is PAUSED.** A paused clock fires
  nothing, so a jump there would bank the game-time and strand every
  schedule in the interval — the exact silent skip the drain prevents.
  `resume()` then `advance()` is the honest sequence.
- ⚠ **A cascade does not catch up.** A callback that re-arms off `now`
  lands *after* the jumped time, because that is where `now` is. An
  `every` catches up; a chained `after` does not. The intuition goes the
  other way, so it is pinned as a test.
- ⚠ A jump of years is a loop of thousands of fires. Jump a season at a
  time; the TSDoc says so.

**Distinct from `_advanceForTesting`.** Both are test seams; they are
protected by *different questions* and move *different clocks*:

| | moves | protected by | the caller it is for |
|---|---|---|---|
| `_advanceForTesting(realMs)` | the injected REAL clock | `assertTestOnly` — a test frame on the stack | an in-process unit test (needs a now-provider) |
| `advance(by)` | the game-time ANCHOR | `@TestOnly` — this process is a test world | a wire drive (speaks over a socket; can inject nothing, and has no test frame in the server) |

⭐ Both share one `drainDue` loop, so the two seams cannot diverge.
See [call-security.md § `@TestOnly`](./call-security.md#test-seams).


## Layer 1 — Time axis (`WorldClockApi`, `api/worldclock.ts`)

The single global authority for "what time is it in the world." A
thin static Api facade over the `WorldClockRegistry` singleton (which
holds the clock state), decorated with `SecurityApi.decorateApiClass`.
Everything that needs game-time goes through `getNow()`.

### Own-thing model (D1)

> ⭐ **2026-10-29 — Coordinated Metaversal Time (the owner):** this clock is the one arrow across
> every place, circle and realm; a locality's clock is derived from it through a registry, never
> independent → [stage-and-simulation-slate](../slates/world/stage-and-simulation-slate.md) § 1.

Game time advances **only while the server is up**. It pauses at
shutdown and resumes from the persisted `elapsedGameTime` on the next
boot. There is no coupling to wall-clock time across downtime — a
crash or a week offline both just resume where the clock last
persisted. This is the deliberate choice over a real-clock-coupled
model (which would "catch up" elapsed real time on restart).
⭐ **The boot holds it too** (live-ops): a cold boot is minutes on the
box, so a boot into a closed world restores the clock **paused**
(*restored at … held until the world opens* in the log) and
`AppBootstrap` resumes it beside `AppApi.openWorld()` — before that a
993 s boot ran the clock 4,143 game seconds past where it stopped. And
the stop saves it: a reboot's zero runs `Server.stop` under a root of
its own, so `shutdown()`'s `SystemRoot` gate admits it (see
[live-ops.md](./live-ops.md)).

### Anchor math

`getNow()` is computed from an in-memory anchor `(anchorGameTimeS,
anchorRealMs)` and a `scale` — all held on the `WorldClockRegistry`
singleton; `WorldClockApi.getNow()` delegates to it:

```
now_s = anchorGameTimeS + ((realNowMs − anchorRealMs) / 1000) × scale
```

`setScale` / `pause` / `resume` **re-anchor** (capture the current
game-time into `anchorGameTimeS`, reset `anchorRealMs`) so there is
no time discontinuity. While paused, `getNow()` returns the frozen
`anchorGameTimeS`; `resume()` re-anchors real time without advancing
game time, so no time is gained or lost across a pause.

Every real-clock read goes through an injectable `nowMs()` on the
Registry (defaults to `Date.now`) so tests control time
deterministically — see *Test seams* below. It's `private nowMs`, not
`#nowMs`: the Registry is a Stuff host whose instance methods dispatch
through the call-security proxy, where `#`-private slots are
unreachable.

The scale is **4.25×** (a game day ≈ 5 h 39 m real), the module
constant `WorldClockApi.DEFAULT_SCALE`. ⭐ **It is a code constant, not
clock state** (one-clock D5, 2026-12-12): it is not stored in
`world_state` nor in the snapshot, and every boot and every `restore()`
sets `DEFAULT_SCALE`. `setScale()` exists **for tests** — nothing in
production calls it, and it refuses any caller that is not test code
(`SecurityApi.assertTestOnly`, D18), and the clock's mutators refuse a quarantined
caller (above). A live `world_state` row may still carry a stale
`scale: 12` key from before; `Document` loads `fieldMeta` fields only,
so it is never read, and no migration exists or is needed.

### Why 4.25×

> The law cites this section: the Compact's *The World Clock*, provision
> **1.2** — *"World time runs four and a quarter times faster than real
> time while the server is up: a day is about five hours and forty
> minutes, a season of 90 days about 21 real days, a year of 360 days
> about 85 real days. A body's needs, and everything a person keeps, run
> on world time."* Decided by the owner 2026-12-12 →
> [pace-slate](../slates/engine/pace-slate.md) §§ 5a–5b, built by the
> one-clock build.

| Scale | Day | Season (90 d) | Year (360 d) |
|---|---|---|---|
| 12× (shipped until 2026-12) | 2 h | 7.5 real days | 30 real days |
| **4.25×** | **5 h 39 m** | **≈ 21 real days** | **≈ 85 real days** |
| 4× (rejected) | 6 h | 22.5 real days | 90 real days |

- **A game year is a real quarter.** 360 game days are about 85 real
  days with no downtime — and ⭐ **the world clock stands still while the
  server is down** (own-thing model, above), so downtime lengthens every
  game year in real terms; with about a week of downtime a quarter the
  year lands near 91 real days. The nominal year runs a little short so
  the real one lands on a quarter, and game years can be reasoned about
  as *2027Q3*.
- **One clock for the world and the body.** An honest body fits a
  session: a two-hour session is about 8½ game hours — about one meal —
  so metabolism, the dying windows and everything a person keeps (plants,
  animals) run on the world clock with honest physiological rates
  ([metabolism.md § Rates](./metabolism.md),
  [mortality.md](./mortality.md), [husbandry.md](./husbandry.md)). There
  is no second "body clock" and no absence pace; a crisis is made fair by
  *stabilize fast, treat slow*, not by a local clock.
- **The hour drifts.** At exactly 4× a game day divides the real day
  evenly, so a player who always plays at the same real time would see
  the same time of day forever; at 4.25× they are a quarter-day later
  each real day and see every hour over four days.
- **Nobody converts 4.25× in their head** — so the phone's clock app
  answers in real minutes (bare `calendar`,
  [calendar.md](./calendar.md)), and every player-facing real span is
  computed through `toRealSeconds` and worded by `GrammarApi.aboutSpan`,
  never written out as a figure.
- **Tests are independent of the scale.** No test assumes a value: a
  real-time expectation goes through `WorldClockApi.toRealSeconds`, and
  only the clock's own tests call `setScale` with a value of their
  choosing (`lint:clock-scale`; [testing.md](../testing.md)).
- **A later change is a constant and a law, nothing else.** The Compact
  may revise the rate: the change is `DEFAULT_SCALE` and provision 1.2's
  text, with no deploy step (no stored copy to edit) — the world keeps
  its date and changes rate at the restart. ⚠ A change re-reads the
  census below: everything on real seconds stays put, every engaged act
  and every honest rate moves in real time with the scale.

```ts
WorldClockApi.getNow(): Quantity<'s'>;   // game-seconds since epoch
WorldClockApi.getScale(): number;
WorldClockApi.setScale(scale: number): void;   // re-anchors; tests only
WorldClockApi.toRealSeconds(gameS: number): number;  // gameS / scale
WorldClockApi.toGameSeconds(realS: number): number;  // realS * scale
WorldClockApi.realAt(gameS: number): number;         // when it fell (epoch ms)
WorldClockApi.pause(): void;
WorldClockApi.resume(): void;
WorldClockApi.isPaused(): boolean;
```

⭐ **`realAt` converts an INSTANT, the other two a span.** The game clock
stands still while the world is down and a jump passes many game seconds at
once, so a past game instant cannot be reckoned from a span. It is for asking a
record kept in game time against one kept in real time (a seat's dates against
a vote's close), and answers on the clock `wallNowMs` reads.

⭐ **`toRealSeconds` / `toGameSeconds` are the ONE conversion off the
world clock.** A duration that must run on real seconds (a held breath,
a standby draw in watts, the clock app's answer) converts here; no
caller reads `getScale()` and does the arithmetic itself. Production
`getScale()` is read only by the clock's own three files and
`TimeReading` (`analyze time` prints it), and every production caller of
the two conversions is listed, with its count and reason, in
`lint:clock-scale` (`scripts/check-clock-scale.ts`) — **19 sites in 17
files** after the one-clock build. A new real-time duration is a
reviewed rise of that list; see
[lint-family.md](../lint-family.md) and the census below.

### Persistence — `WorldClockState` + lifecycle

`WorldClockState extends Document` (`lib/time/WorldClockState.ts`) — a
plain Mongo record (NOT Stuff), `collectionName = 'world_state'`,
persisting two scalars: `elapsedGameTimeS` and
`lastShutdownRealMs`. ⚠ **Not the scale** — it was stored here until the
one-clock build (D5) and is a code constant now; `WorldClockSnapshot`
carries no scale either. It is meta/config, which is the `Document`
track's remit (D3).

**Singleton via `find({})`, not a fixed id.** Mongo's `ObjectId`
constructor rejects a human-readable `_id` like `'world-clock'`
(`findById`/`save` both throw on it), so `WorldClockState.loadOrSeed()`
finds the sole row via `find({})` and lets Mongo assign the `_id` on
first insert. A loaded instance carries its real ObjectId, so
subsequent saves upsert in place.

The **lifecycle is owned by the Api**, invoked from the backend layer:

- `WorldClockApi.boot()` — `loadOrSeed` → `restore` (held paused while
  the world is closed, resumed at `openWorld`) → start backstop →
  register system schedules. Called once as a sequencer step in
  `AppBootstrap.run()` (after `BootstrapManager.run()`, so any Stuff
  re-establishing a schedule in `onCreate` has a live clock).
  Fresh DB ⇒ zero clock; every boot runs at `DEFAULT_SCALE`.
- `WorldClockApi.shutdown()` — pause + persist the snapshot. Called
  from `AppBootstrap.shutdown()` (the backend-layer teardown
  counterpart to `run()`), which `Server.stop()` invokes. Transport
  code (`services/Server.ts`) carries no game logic — it just calls
  `AppBootstrap.shutdown()`.

> **Why not BootstrapManager?** That manager clones Stuff from the
> manifest; the clock state is a `Document`, not a clonable template,
> so its restore can't live there. It's a sequencer step on
> `AppBootstrap` instead.

**`boot()` / `shutdown()` are `SystemRoot`-gated**
(`@CallSecurity(SecurityPolicies.SystemRoot)`). They only ever run at
the empty-stack process boundary (`AppBootstrap.run` / the SIGTERM/
SIGINT shutdown handler), where the call-security caller is `null`.
Every in-world / `eval` / scheduled-callback / network context runs
under a frame with a non-null target, so all of them are denied —
nothing reachable from in-game can re-anchor the clock or freeze
world-time. (Precedent: `StuffApi.forceDestruct` gates a static the
same way.) `pause` / `resume` stay `Public` for now — their gating is
deferred to the eventual admin-command layer; `setScale` is a test
seam in practice (nothing in production calls it) (and
`shutdown()` itself relies on `pause()` being callable from within
its own frame).

### Crash handling

Two tiers:

- **Graceful (SIGTERM/SIGINT)** — `shutdown()` writes a full snapshot
  before `process.exit(0)`. Zero loss; the world resumes exactly.
- **Ungraceful (crash, `kill -9`, `uncaughtException`→`exit(1)`, power
  loss)** — a **periodic real-time backstop** (`ScheduleApi.recurring`,
  `SNAPSHOT_INTERVAL_MS = 5 min`, real time so it ticks regardless of
  pause/scale) persists the snapshot. Recovery loses at most one
  interval: on reboot the clock **rewinds** to the last saved
  `elapsedGameTimeS` and resumes. Because of the own-thing model this
  is harmless — there's no external clock to desync against.

`lastShutdownRealMs` is recorded but **not used in the recovery math**
(downtime contributes zero game-time). It's advisory/debug only.
Known gap: `uncaughtException` exits without a snapshot, so it always
loses up to one backstop interval (an unhandled rejection is reported and
the world goes on); a
best-effort handler write is the lever that would shrink it.

### Scheduling primitives

A deadline-ordered registry driven by a **single real-time
heartbeat**, built on `ScheduleApi` (so attribution / `runRoot`
plumbing is reused). All transient, in-memory only.

```ts
WorldClockApi.after(delay: Quantity<'s'> | string, cb, opts?): ClockHandle;
WorldClockApi.at(deadline: Quantity<'s'>, cb, opts?): ClockHandle;
WorldClockApi.every(interval, cb, opts? & { startAt?; runs? }): ClockHandle;
WorldClockApi.cancel(handle): void;
WorldClockApi.cancelByTag(tag, host?): number;
WorldClockApi.cancelByHost(host): number;
// calendar-aware (Layer 3):
WorldClockApi.onDate(date: CalendarDate | string, cb, opts? & { calendar? }): ClockHandle;
WorldClockApi.cron(pattern: CronPattern, cb, opts? & { calendar? }): ClockHandle;
```

- **`ClockHandle`** is a live view onto the schedule: `id`,
  `nextFireAt` (`null` once cancelled/expired), `fireCount`,
  `cancel()`.
- **String durations** (`'5 minutes'`, `'3 days'`) parse on the
  calendar-free convention: minute = 60 s, hour = 3600 s, day =
  86 400 s.
- **Arm-next-deadline, not fixed tick.** On each (re)arm, the earliest
  game-time deadline across live schedules is converted to a real-ms
  delay (`gameDelta / scale`) and a single `ScheduleApi.schedule`
  one-shot is armed. Pause disarms; `setScale`/`resume` re-arm against
  the new scale (higher scale fires sooner, pause defers indefinitely).
  Recurring schedules catch up by looping if the heartbeat was late, so
  cadence stays correct. A small `FIRE_EPSILON_S` absorbs float drift
  from accumulating fractional-second deadlines.
- ⭐ **What is due is asked of a heap, never of every schedule** (sweep-2
  K12). The registry holds each schedule by its deadline (`KeptDeadlines`)
  and under its host, its tag and the circle it was armed in (`KeptIndex`),
  so a heartbeat, an arm and a cancel cost what they touch. `retime` is the
  one writer of a deadline. ⭐ **The order is a contract**: earliest first,
  and at one second in the order the schedules were registered (a repeating
  one keeps its first place). `WorldClockApi.order.test.ts` holds it against
  the walk it replaced. A schedule held because its host is out of the story
  is in no deadline until `rebaseHost` lets it go.
- **Host-scoped auto-cancel.** With `opts.host`, the schedule
  subscribes to `Events.StuffDestructed` (the same hook `SchedulerApi`
  uses) and cancels when the host destructs.

### Scheduling model: never persisted

**Schedules are pure runtime state. The clock never persists them.**
The pattern is **persist state, not schedules**: a Stuff that wants to
fire later stores its deadline as a persistent field and
re-establishes the schedule in `onCreate`, owning its own
missed-event semantics (fire-immediately / skip / log-and-reschedule).
This is what makes "deferred-not-skipped" work across downtime — on
crash-recovery the clock rewinds slightly, so a persisted deadline is
still in the future and re-arms (fired late, never silently dropped).
Hot-reload is free: clone-replace destructs the old clone (cancelling
its host schedules); the new clone re-establishes in `onCreate`.

### Test seams

Gated by `SecurityApi.assertTestOnly` (a test frame on the stack) —
`advance` is the fourth seam and is gated differently, by `@TestOnly`;
see the section at the top:

- `_setNowProviderForTesting(fn)` — inject the real clock (AC1/AC2
  tests step it directly).
- `_resetForTesting()` — clear schedules + heartbeat, reset anchors/
  scale/paused, install a frozen test clock.
- `_advanceForTesting(realMs)` — advance the injected clock and
  synchronously drive `#onHeartbeat` until nothing is due, bypassing
  the real timer. In test mode the live arm is suppressed
  (`#rearmHeartbeat` no-ops) so `_advanceForTesting` is the *only*
  driver — no real `setTimeout` can double-fire.

### The real clock — `wallNowMs` (front-page D1)

`WorldClockApi.wallNowMs()` is the one wall-clock read for anything that
keeps a REAL deadline (the floor's windows and votes). It is `Date.now()`
plus a test world's jump: `advanceWall(ms)` (`@TestOnly`; `testharness
wall-advance <dur>`) moves it with nothing fired and no cap, since a real
deadline acts at the first read past it. Memory only. The two clocks never
move each other.

### Activity integration (D5)

`SchedulerApi` (`api/scheduler.ts`) rides game-time. Completion
(`DurativeActivity.duration`) and emission cadence
(`ScheduledEmission.intervalMs`) are scheduled through
`WorldClockApi.after` / `every` rather than raw Node timers, so
**pausing the clock pauses in-flight activities and `scale` speeds
them up**. `Engagement.startedAt` is a game-time stamp.

Unit reconciliation: the existing `duration` / `intervalMs` /
`startedAt` fields stay **game-milliseconds** (converted `/1000` at
the `WorldClockApi` seconds boundary), preserving the 100-game-ms
duration floor and the wire-silent `completed-sync` path without
renaming public fields. The world clock runs each fire inside its own
`runRoot(WorldClockApi, 'heartbeat')`; the scheduler keeps its inner
`#runAtRoot(SchedulerApi, …)` wrap so the privileged
`_setEngagement` / `_clearEngagement` calls still pass `ApiOnly`.

---

## What runs on real seconds, and what was tuned at 12×

The census the one-clock build took before the scale moved (one-clock W0, 2026-12-12). Everything that takes time is
on the world clock unless it reads the scale to get off it; `WorldClockApi.toRealSeconds(gameS)` and
`toGameSeconds(realS)` are the one conversion, and every reader below goes through them. A reference list, one line
per item; paths are from the repo root. Taken at W0 and kept current through the build: the readers list is what
`lint:clock-scale` holds (19 conversion sites in 17 files), and the ✅ marks say which items the build changed.

### Real-time readers of the scale

- `packages/server/src/mud/platform/idea/registry/SchedulerRegistry.ts` `elapsedFraction` — an engagement's progress is wall time since it started, raised to game ms against its game-ms duration (`toGameSeconds`).
- `packages/server/src/mud/platform/idea/cmd/inventory/cordage/PullController.ts` — a haul's effort is reckoned in real seconds (time at the keyboard) and engaged as game ms (`toGameSeconds`).
- `packages/server/src/mud/platform/idea/cmd/movement/LocomotionControllerBase.ts` — a swim's crossing is real seconds, as the breath is, engaged as game ms (`toGameSeconds`).
- `packages/server/src/mud/lib/vitals/Vitals.ts` `payStandingBill` — a sustained working's standby draw is watts, real power, billed over real seconds (`toRealSeconds`).
- `packages/server/src/mud/lib/vitals/Vitals.ts` the body alarm — the next transition is a game moment; the courtesy alarm is a real-ms `ScheduleApi.schedule` (`toRealSeconds`).
- `packages/server/src/mud/lib/magic/Charged.ts` `reconcileCharge` — the always-on standby draw, real watts over real seconds (`toRealSeconds` into `Charge.standbyDraw`, which takes real seconds).
- `packages/content/arcana/src/lib/ManaPowered.ts` `reconcileStandby` — the same standby draw for a mana-powered host; one-for-one when no clock runs.
- `packages/server/src/mud/lib/respiration/Respiration.ts` `respirationNowSeconds` — a held breath is done at the keyboard, so the breath's own intervals run on real seconds (`toRealSeconds`). ⚠ Its **rescue window** is game seconds since one-clock W3, like every dying window.
- `packages/server/src/mud/lib/respiration/RespirationDrain.ts` `breathBeatMs` — the breath's beat is a real interval written as a game-ms emission, never finer than one real interval (`toGameSeconds`).
- `packages/server/src/mud/lib/spatial/Line.ts` `nowS` — a line's tug signals are read in real seconds, as the breath is (`toRealSeconds`).
- `packages/content/trade-diving/src/behavior/tends.ts` — the tender counts a diver's silence in the line's real seconds (`toRealSeconds`).
- `packages/content/transport/src/idea/FerryExit.ts` `crossingRealS` — the poling is game seconds, handed back as the real wait the crossing engages (`toRealSeconds`).
- `packages/content/water/src/idea/ReachWarren.ts` `crossingSecondsFor` — a stroke through moving water is game seconds (the patch drifts in game time), returned as real (`toRealSeconds`).
- `packages/content/transport/src/idea/cmd/movement/JourneyStatusController.ts` (`journey`) — prints the road left in game minutes and *"by the clock on the wall"* (`toRealSeconds`).
- `packages/server/src/mud/platform/idea/cmd/social/gathering/calendar/CalendarController.ts` (bare `calendar`, one-clock W6) — the sun's next change and the house's next opening change, in real time (`toRealSeconds`, two sites).
- `packages/server/src/mud/lib/calendar/CalendarEntry.ts` `realSecondsUntil` — how long until a game-time entry, in real time (one-clock W6).
- `packages/server/src/mud/lib/banking/Terms.ts` `describeRatePerGameYear` — a rate quoted per game-year says what that is in real time (*"about 85 days in real time"*); the counter, a loan paper's face and the Governor's dashboard all word it here (one-clock W3).
- `packages/server/src/backend/TestHooks.ts` — the wire harness's `/auth/test-clock` answers the scale (one-clock W1); test scaffolding, not a duration.
- `packages/server/src/mud/platform/idea/reading/TimeReading.ts` (`analyze time`) — prints the scale; not a conversion.

### Engaged-act durations (game ms)

Every constant below is the length of a durative act in **game** milliseconds, run through
`SchedulerRegistry.elapsedFraction`. Verdict for all: **unchanged in game time; takes 2.8× longer in real time at
4.25×.** ⚠ marks the four whose comments stated a real-time intent (reworded in game time, W3 ✅).

- `packages/server/src/mud/platform/idea/cmd/crafting/SteepController.ts` — `STEEP_MS`
- `packages/server/src/mud/platform/idea/cmd/crafting/BatheController.ts` — `BATHE_MS`
- `packages/server/src/mud/platform/idea/cmd/crafting/RepairController.ts` — `REPAIR_MS`
- `packages/server/src/mud/platform/idea/cmd/device/FireController.ts` — `FIRE_MS`
- `packages/server/src/mud/platform/idea/cmd/inventory/BrushController.ts` — `BRUSH_MS`
- `packages/server/src/mud/platform/idea/api/MagicLogic.ts` — `MAGIC_DEFAULTS.PIN_DURATION_MS`
- `packages/server/src/mud/platform/thing/GlazeTub.ts` — `DIP_MS`
- `packages/server/src/mud/platform/thing/Tariff.ts` — `BATH_MS`
- `packages/server/src/mud/lib/bulk/Bulkable.ts` — `STIR_LIQUID_MS`
- `packages/server/src/mud/lib/cleanliness/Washable.ts` — `WASH_MS`
- `packages/server/src/mud/lib/craft/HandWorked.ts` — `CHURN_MS`
- `packages/server/src/mud/lib/craft/ManualBuild.ts` — `POUR_MS`, `STIR_MS`, `HEAT_MS`
- `packages/server/src/mud/lib/material/Compounding.ts` — `KNEAD_MS`, `STIR_MS`
- `packages/server/src/mud/lib/material/Keen.ts` — `KEEN_DEFAULTS.SHARPEN_MS` (setting `crafting.keenness.sharpenDurationMs`)
- `packages/server/src/mud/lib/fire/Heated.ts` — `HOLD_MS`
- `packages/server/src/mud/lib/fire/Burner.ts` — `GRATE_RAKE_MS`
- `packages/server/src/mud/lib/fire/Flued.ts` — `FLUE_SWEEP_MS`
- `packages/server/src/mud/lib/ground/Floor.ts` — `FLOOR_SWEEP_MS`
- `packages/server/src/mud/lib/husbandry/Bonded.ts` — `APPROACH_MS` (the offer's engagement)
- `packages/server/src/mud/lib/behavior/Behaved.ts` — `BEAT_MS` (a brain's engaged beat; the brain *cadences* `DEFAULT_BEAT_*` are real time and unaffected)
- inline literals: `packages/server/src/mud/platform/thing/Rope.ts` (5 s), `packages/server/src/mud/lib/mould/Mould.ts` (2 min), `packages/server/src/mud/lib/material/Greenware.ts` (3 min), `packages/content/trade-papermaking/src/thing/PulpVat.ts` (20 s)
- `packages/content/arcana/src/thing/Spellbook.ts` — `FULL_STUDY_MS`, `MIN_STUDY_MS`
- `packages/content/trade-baking/src/thing/DoughTrough.ts` — `KNEAD_MS`
- `packages/content/trade-carpentry/src/lib/PatternStock.ts` — `PATTERN_MS`
- `packages/content/trade-ceramics/src/thing/Wheel.ts` — `THROW_MS`
- `packages/content/trade-cooking/src/idea/cmd/crafting/PlateController.ts` — `PLATE_MS`
- `packages/content/trade-dairying/src/thing/Wheel.ts` — `SPLIT_MS`
- `packages/content/trade-drilling/src/thing/Wellhead.ts` — `SWING_MS`, `LINE_MS`
- `packages/content/trade-dyeing/src/lib/DyeBath.ts` — `DYE_BASE_MS`, `MORDANT_BASE_MS`
- `packages/content/trade-farming/src/place/Tract.ts` — `PLOW_BASE_MS`
- `packages/content/trade-farming/src/thing/Field.ts` — `MOW_BASE_MS`
- ⚠ `packages/content/trade-forestry/src/lib/Fellable.ts` — `FELL_MS` (comment was *"2.5 real seconds at the default 12×"*; ✅ reworded)
- `packages/content/trade-forestry/src/thing/Bole.ts` — `CROSSCUT_MS`, `RIVE_MS`
- `packages/content/trade-forestry/src/thing/SapStandard.ts` — `SET_SPILE_MS`
- ⚠ `packages/content/trade-fuel/src/thing/CharcoalPit.ts` — `BURN_MS` (three game days; the fuel yard's comment prices it in real hours)
- `packages/content/trade-glass/src/thing/Blowpipe.ts` — `SHAPE_MS`
- `packages/content/trade-glass/src/thing/Gather.ts` — `CRACK_MS`, `REHEAT_MS`
- `packages/content/trade-glass/src/thing/GlassSheet.ts` — `FLATTEN_MS`
- ⚠ `packages/content/trade-glass/content/settings/glass.yaml` — `glass.hotwork.gatherRFactor` (comment was *"near 40 real seconds"*, ✅ reworded; a hot-work window, not an `_MS` constant)
- `packages/content/trade-hospitality/src/idea/cmd/crafting/` — `GARNISH_MS`, `MUDDLE_MS`, `STRAIN_MS`
- `packages/content/trade-mining/src/lib/Working.ts` — `HEW_MS`, `DRIVE_MS`, `SHORE_MS`, `DRAIN_MS` (`MIN_STEP_MS` the floor)
- `packages/content/trade-quarrying/src/lib/OpenWorking.ts` — `ACT_MS`
- `packages/content/trade-quarrying/src/thing/Block.ts` — `SPLIT_MS`
- `packages/content/trade-sericulture/src/thing/Cocoons.ts` — `REEL_BASE_MS`
- ⚠ `packages/content/trade-smelting/src/thing/SmeltingFurnace.ts` — `SMELT_MS` (comment was *"ten real seconds at the default clock scale"*; ✅ reworded)
- `packages/content/trade-smithing/src/lib/Hammerable.ts` — `HAMMER_MS`
- `packages/content/trade-smithing/src/lib/Quenchable.ts` — `QUENCH_MS`
- `packages/content/trade-sugar/src/thing/SugarLoaf.ts` — `NIP_MS`
- `packages/content/trade-tailoring/src/thing/CuttingTool.ts` — `BASE_MS`
- `packages/content/trade-tailoring/src/thing/CutPieces.ts` — `SEW_BASE_MS`
- `packages/content/trade-textiles/src/lib/TextileWork.ts` — `SCUTCH_BASE_MS`, `SPIN_BASE_MS`, `WEAVE_BASE_MS`

Not act durations (same grep): game-ms emission ticks (`FishingEngagement.TICK_GAME_MS`, `Propel.BEAT_GAME_MS`)
stay game time; the rest are real-time timeouts, sweeps, cadences and calendar spans (`AirPocket.POCKET_TICK_MS`,
`ResidencyLogic`, `CardRegistry`, `Behaved.DEFAULT_BEAT_*`, `Avatar.DROP_GRACE_MS`, `WallTime`, …) and are
unaffected.

### Settings and text that cite 12× or a real span

Verdicts: **W2** — text a player reads, changed when the scale moves; **W3** — a comment reworded in game terms, the
value unchanged; **real** — real time by design, unaffected; **W3?** — a code comment stating 12× arithmetic that the
plan's consumer table does not list (reword with W3's pass). **✅ — W3 done (one-clock W3):** every W3 item below is
reworded in game time, its value unchanged unless it says so.

Settings:
- `packages/content/platform/content/settings/world/expanse.yaml` `expanse.watchGameHours` — W3 ✅ (reworded).
- `packages/content/platform/content/settings/world/transport.yaml` `transport.defaultEdgeMinutes` — W3 ✅ (reworded).
- `packages/content/platform/content/settings/world/ship.yaml` `ship.leak.*` — W3 ✅ (reworded); noted for playtest (a weekend is 10.6 game days now, not 24).
- `packages/content/platform/content/settings/social/renown.yaml` `renown.receptionWindowS` — W3 ✅ (reworded).
- `packages/content/platform/content/settings/economy/reserve.yaml` — W3 ✅ (reworded).
- `packages/content/platform/content/settings/economy/husbandry.yaml` `husbandry.vigorTauSec` — W3 ✅ (172800, two game days).
- `packages/content/platform/content/settings/economy/treasury.yaml` estate absence — real (real days by design).

Law and player-facing text:
- `packages/content/compact-law/content/law/rules/world-clock.yaml` l.5, l.16, l.31–34, l.37, l.42 — W2 ✅ (provision 1.2 replaced verbatim; *"five real minutes"* of the snapshot cadence is real and stays).
- `packages/content/trade-ranching/content/trade/ranching/cmd/ranching/milk.yaml` help — W2 ✅.
- `packages/content/trade-ranching/content/concepts/husbandry-clock.yaml` summary, l.15 — W2 ✅.
- `packages/server/src/mud/lib/banking/Terms.ts` l.119–128 *"(a real month)"* — W3 ✅ (a game-year's real span computed through `toRealSeconds` + `GrammarApi.aboutSpan`, in `Terms.describeRatePerGameYear`).
- `packages/server/src/mud/platform/idea/api/ContractLogic.ts:1149` *"(a real month)"* — W3 ✅ (a game-year's real span computed through `toRealSeconds` + `GrammarApi.aboutSpan`, in `Terms.describeRatePerGameYear`).
- `packages/server/src/mud/platform/idea/cmd/banking/reserve/ReserveDashboardController.ts:57` — W3 ✅ (a game-year's real span computed through `toRealSeconds` + `GrammarApi.aboutSpan`, in `Terms.describeRatePerGameYear`).
- ⚠ `packages/content/terminus/content/world/terminus/city/counting-houses/banking-hall.yaml:48` the rate board, *"A GAME-YEAR (A REAL MONTH)"* — W2 ✅ (the parenthesis dropped).
- `packages/content/compact-law/content/law/interpretation-act.yaml:102`, `estate-act.yaml:5` — real (estate clocks in real days).

Content comments:
- `packages/content/trade-farming/content/trade/farming/thing/plant/peace-lily.yaml` l.3–7, l.39 — W3 ✅ (reworded, corrected to its 0.35 L pot).
- `packages/content/trade-forestry/content/trade/forestry/thing/plant/oak-standard.yaml:8`, `ash-standard.yaml:8` — W3 ✅ (reworded).
- `packages/content/trade-forestry/content/trade/forestry/thing/plant/hazel-stool.yaml:9` — W3 ✅ (reworded).
- `packages/content/rejection/content/world/terminus/hills/rejection/thing/fuel-yard-panel.yaml:19` — W3 ✅ (reworded).
- `packages/content/rejection/content/world/terminus/hills/rejection/place/fuel-yard.yaml:58` — W3 ✅ (reworded).
- `packages/content/trade-distilling/content/maturation-profiles/whiskey-aging.yaml:13` — W3 ✅ (reworded).
- `packages/content/generic-objects/content/stuff/thing/gear/hollis-pal.yaml:27` — W3 ✅ (reworded).
- `packages/content/terminus/content/world/terminus/city/counting-houses/bank-counter.yaml:42` — W3 ✅ (reworded).
- `packages/content/transport/content/archetypes/passenger-conveyance.yaml:6` *"five real minutes"* — W3 ✅ (reworded).
- Business shift schedules, *"⭐ Real hours (envelope S8)"* (22 rows, 26 schedules, under `terminus`, `rejection`, `hearthworks`, `hearts-delight`, `trade-haulage`; `rejection/.../foundry-business.yaml:3`) — **game hours; no change.** *"Real"* there means *realistic*, not
  wall-clock: the envelope build (S8, `277dc0584d`) moved 22 houses off `[0, 24]` onto a trade's hours of the game
  day (a baker `[4, 14]`, works floors `[6, 18]`), read by `ShiftSchedule` against the world calendar's hour, so
  the street empties at the game's night. A business's opening hours (one-clock W6) are the same calendar hours.

Code comments:
- `packages/server/src/mud/api/worldclock.ts:187`, `platform/idea/registry/WorldClockRegistry.ts:752–755`, `packages/server/src/backend/TestHooks.ts:48`, `packages/server/src/services/auth/TestAuthRoutes.ts:40` — W2 ✅ (W2 item 4).
- `packages/server/src/mud/lib/respiration/Respiration.ts:160, 1527, 1564`, `RespirationDrain.ts:34` — W3 ✅ (the window is game seconds; no conversion there).
- `packages/server/src/mud/lib/magic/Charge.ts:44`, `Charged.ts:92` — W3 ✅ (reworded).
- `packages/server/src/mud/lib/supply/Battery.ts:29` — W3 ✅ (reworded).
- `packages/server/src/mud/lib/husbandry/Producing.ts:32`, `Handling.ts:54`, `Growing.ts:148` — W3 ✅ (reworded).
- `packages/server/src/mud/lib/ground/Improvable.ts:178–180, 454` — W3 ✅ (reworded).
- `packages/server/src/mud/lib/metabolism/Metabolic.ts:284` — W3 ✅ (rates re-derived there).
- `packages/server/src/mud/lib/species/Species.ts` (then `platform/idea/species/Species.ts:186–187`; moved by the species build) — W3 ✅ (reworded).
- `packages/content/trade-quarrying/src/place/Turbary.ts:56, 98, 114` — W3 ✅ (reworded).
- `packages/content/transport/src/idea/FerryService.ts:92` — W3 ✅ (reworded).
- `packages/server/src/mud/lib/calendar/CalendarEntry.ts:16`, `lib/time/WallTime.ts:8`, `lib/character/Avatar.ts:2052, 2109`, `platform/idea/api/PlayerLogic.ts:330`, `api/player.ts:158`, `lib/config/AppSettings.ts:401–405` — real.

---

## Layer 2 — Celestial (`api/celestial.ts`, `lib/time/CelestialProfile.ts`)

Real solar/lunar geometry plus the queries on top.

⭐⭐ **D6 — the wiring into ambient light — is CLOSED** (the envelope
build, 2026-09-24). It had waited in writing since Wave 2 for *"the
perception branch to merge"*; the branch merged and nobody came back,
so the world knew where the sun was and nothing asked.

`CelestialApi.skyIlluminanceFactor(profile, lat, t, opts?)` is the pure
seam — plain numbers in, a fraction of a clear noon sun out, sitting
beside the altitude formulas it is checked against. `skyFactorNow()` is
a **per-game-minute memo** over it on the `CelestialLogic` singleton,
and it is **synchronous**, because the light walk is: every room, every
`look`. See [light.md](./light.md) § The sky is a sync memo.

⭐ `skyFactorDailyPeak()` is its coarser twin — **the brightest the sky
gets today**, memoized per game *day* rather than per minute, found by
scanning the day and refining across the winning sample's neighbours.
It answers *how good is this place* where `skyFactorNow()` answers
*what is it doing right now*, and the two have different consumers:
perception reads the instant, a growth model reads the peak. See
[light.md § Two questions](./light.md).

⭐ **Latitude is a place's** (the climate build, 2026-10): a `SpatialZone` field
resolved through the zone chain (`ZoneApi.climateSiteFor`), with
`CAMPUS_LATITUDE` (42) surviving as the DEFAULT for a chain that authors
none. The location-taking calls (`isDayAt`, `sunAltitude`,
`currentSeason`, `daylightFractionAt`, `nextSunrise`…) resolve it;
`skyFactorNow(latitudeDeg?)` / `skyFactorDailyPeak(latitudeDeg?)` memoise
per ½° of latitude within the minute / day, and the vision walk passes
the room's memoized site — so a polar station sits in its polar night
while the campus has a dawn, and `analyze sky` says *polar night* /
*polar day*. `seasonFor(profile, t, latitudeDeg)` shifts a southern
latitude half a year. ⚠⚠ **Still one celestial PROFILE for the world:**
`profileFor` throws on a second (a different tilt or day), and
`lint:light-sources` (f) refuses a row that authors one. ⚠ The lamp
schedule's realm-wide arming tick keeps the default latitude; the
per-street dusk gate reads the street's own (`PublicLighting`).

⭐ The sun also drives **temperature**: the climate expression derives
each day's insolation from the same declination and sunrise hour angle
(weather.md § the climate).

### `CelestialProfile` + `EARTH_LIKE`

```ts
interface CelestialProfile {
  dayLengthSeconds: number;              // 86_400
  yearLengthDays: number;                // 360 (D7)
  axialTiltDegrees: Quantity<'degrees'>; // 23.5
  suns: SunDef[];                        // one
  moons: MoonDef[];                      // one, synodicPeriodDays 30
}
```

`EARTH_LIKE` is the universe default. The **360-day year** (not
365.25) reconciles seasons (90-day quarters) with the 360-day
`DefaultCalendar`. The moon's 30-day synodic period lands a full moon
once per calendar month. `'degrees'` is a unit in the `Quantity`
catalog (`lib/quantity.ts`), added for axial tilt / altitude /
azimuth; computed live, never persisted, so no tag table or
marshaller.

### `CelestialApi`

Async (profile resolution walks the async `Zone.lookupField`). The
high-level surface returns `Quantity`-packaged values; the
`── pure geometry ──` section is the pedagogical seam — stateless
static methods taking plain numbers and returning plain numbers so an
astronomy student can compare engine output to textbook formulas.

```ts
CelestialApi.profileFor(location): Promise<CelestialProfile>;
CelestialApi.isDayAt / sunAltitude / sunAzimuth / currentSeason(location, time?);
CelestialApi.nextSunrise / nextSunset(location, time?): Promise<Quantity<'s'>>;
CelestialApi.nextFullMoon(time?) / moonPhase(time?);
CelestialApi.moonAltitude / moonAzimuth(location, time?);
CelestialApi.atNextSunrise / atNextSunset / atNextFullMoon(...): ClockHandle;
// pure geometry: declinationDeg, hourAngleDeg, altitudeFor, azimuthFor,
//   solarAltitudeDeg, solarAzimuthDeg, isDay, sunriseHourAngleDeg,
//   sunrise/sunsetSecOfDay, nextSolarEvent, seasonFor, moonPhaseFor,
//   nextFullMoonFor, solarEclipticLongitudeDeg, moon{Declination,HourAngle,
//   Altitude,Azimuth}Deg
```

The geometry was originally a free-floating `solar.ts` module; per MR
review it was **folded into `CelestialApi`** as static methods (the
codebase rule: cross-cutting static helpers default to an Api class,
not a loose module). The two names colliding with the high-level
surface are the geometry-level `moonPhaseFor` / `nextFullMoonFor` (vs
the `Quantity`-returning `moonPhase` / `nextFullMoon`).

- **Declination** `δ = tilt · sin(2π · dayOfYear / yearLength)`;
  altitude/azimuth from `δ`, latitude, hour angle by the standard
  formulas. Conventions: dayIndex 0 = vernal equinox = Arienle 1; hour
  angle 0 at noon, positive west; azimuth from north, clockwise.
- **Sunrise/sunset** via `cos(H0) = −tan(lat)·tan(δ)`, with explicit
  polar-day / polar-night guards.
- **First-order lunar model** (honest but simplified): the moon is a
  point on the ecliptic whose longitude leads the sun's by `360°·phase`
  (full moon opposite the sun, riding high at local midnight). Ignores
  the 5° lunar inclination and orbital eccentricity — first order, not
  an ephemeris — so `measure altitude moon` is a *real* reading, not a
  fake.
- **Profile resolution** walks the zone-inheritance surface
  (`zone.lookupField<CelestialProfile>('celestialProfile')`) with
  `EARTH_LIKE` as the universe fallback. No per-zone authoring is
  required for v1; the override path is supported but unexercised until
  a second profile lands. `Zone.readField` tolerates a missing
  property (returns null → fallback), so no `celestialProfile` field
  declaration was needed on `Zone`/`SpatialZone`.

### Geography config — module constants, NOT settings (R8)

`CAMPUS_LATITUDE = 42` (the DEFAULT latitude since the climate build),
`CAMPUS_LONGITUDE = 0`, `scale`'s default, and
`SNAPSHOT_INTERVAL_MS` are **module constants**, not EnvironmentMixin
settings. `resolveSetting` resolves defaults by walking the host's own
prototype chain (no global registry), and the clock consumes its
config where no carrying host exists — at startup (before any player)
and inside `CelestialApi` with a `Location` host whose chain doesn't
include `Avatar`. A `world.*` setting would resolve to `undefined`
there and silently fall through — a dead, misleading setting. The
future home for genuine world-level settings is a universe/world
singleton host queried directly; not minted this cycle. (This corrects
the slate/requirements D2/Q4 framing — same values, a mechanism that
actually resolves.)

---

## Layer 3 — Calendar (`lib/time/Calendar.ts`, `DefaultCalendar.ts`)

`Calendar` is the seam between raw game-seconds and a human-readable
date; `compose` is the basis for `onDate`/`cron`. The substrate
supports multiple calendars on one axis (cross-calendar conversion =
ask the target calendar to decompose the shared time); v1 ships only
`DefaultCalendar`, and locale selection is stubbed to the universe
default.

**`DefaultCalendar`** — 360 days/year = 12 months × 30 days; 4 seasons
× 90 days; 7-day weeks; 24-hour days; **no leap years**. Epoch:
`t = 0` ⇒ `{year 1, Arienle 1, Oneday, 00:00:00}`.

- Months: Arienle, Teliminus, Lorien, Ysaril, Karmina, Heliune,
  Brendarn, Ingot, Alystos, Gettrellyn, Rozgayn, Blayhrr.
- Weekdays: Oneday … Sevenday.
- `decompose` / `compose` round-trip exactly. **Weekday drifts** (30
  mod 7 = 2 ⇒ Teliminus 1 is Threeday; 360 mod 7 = 3 ⇒ the new year
  shifts 3) — a feature, asserted by tests.
- `formatDate` (token string, default `'{weekday}, {day} {month} {year}
  {hh}:{mm}'`) / `parseDate` (inverse of the default shape) round-trip.
  `{dayOrdinal}` words the day as `3rd` — the clock app's *Fourday the
  3rd of Ingot* (one-clock W6).

**`cron`** computes the next absolute game-time matching a partial
pattern (`weekday`/`monthday`/`month`/`hour`/`minute`, names resolved
against the calendar rosters) and self-reschedules: each fire
recomputes the next match and re-arms, so irregular calendar cadences
stay correct. The returned handle survives the reschedules. System-
scope recurring schedules (festival / market reset) register from the
`AppBootstrap` boot step (`registerSystemSchedules`, empty in v1)
rather than a pack `boot:` entry.

---

## Wave 4 — Pedagogical surface

Two audiences, one engine: casual prose by default, physics/astronomy-
grade values on the analytical path.

| Verb | Controller | Instrument | Reveals |
|---|---|---|---|
| `analyze time` | `AnalyzeTimeController` | — | game-time, scale, calendar date |
| `analyze sky [here]` | `AnalyzeSkyController` | — | day/night, season, sun altitude/azimuth, moon phase, next full moon |
| `measure shadow` | `MeasureShadowController` | `Sundial` | solar elevation / azimuth |
| `measure altitude <sun\|moon>` | `MeasureAltitudeController` | `Sextant` | angular altitude / azimuth |

`measure altitude` routes by argument: `sun`/`moon` → the celestial
(sextant) branch; anything else → the existing barometric-altitude
path. Instruments are `Thing`s carrying the verb via
`commandContributions.inventory`. Topic strings reuse the free-form
`sense.reading.*` family (no perception-file edit).

---

## Timepieces — the display seam (`Timekeeping`)

The clock authority above answers "what time is it"; **`Timekeeping`**
(`lib/time/Timekeeping.ts`) is the in-world capability of *displaying*
that time. Anything you can look at to read a clock face — a pocket
watch, a wristwatch, a sundial — composes `TimekeepingMixin`. Its whole
inter-Stuff contract is a single read method:

```ts
interface Timekeeping {
  currentReading(): Time | null; // null = no legible reading right now
}
```

`Time` (`lib/time/Time.ts`) is the return shape — a small named
value-object (peer of `Quantity`/`Reserve`) holding a wrapped
minute-of-day (`0..1439`) and formatting it `HH:MM`. It fills the one
gap `DefaultCalendar` leaves: the calendar decomposes the game-time axis
into a full `{year, month, day, …}` date, but a clock face shows only
the hour-and-minute, wrapping at midnight. Derived on read, never
persisted, immutable.

The base `currentReading()` returns null; every real timepiece overrides
it with its own read physics. `TimekeepingMixin` deliberately grants
**no verbs** — the capability marks "reads time", not "operates a
mechanism". An accurate timepiece is plain `Timekeeping` reading
`WorldClockApi` straight, so it affords nothing extra. That is why the
read seam stays general in `lib/time/`: a future default player
timepiece is electronic/aether (designed, not built), and it still needs
this seam without any of the clockwork below.

### The clock tower is prose, not Stuff

The University Avenue crossing's tower is **not** a `Timekeeping` object
and there is no `ClockTower` class. It's a dynamic `tower` *detail* on
the room that reads `WorldClockApi` directly at look-time and renders the
civic time in prose. Fixed scenery whose only job is to show true time
needs no mechanism and no instanceable class — the detail seam is
enough. The tower is the honest reference: it always shows true civic
time.

### `MechanicalMovement` — the drift source

A *mechanical* timepiece drifts because nobody ever sets it right and its
mainspring runs down. That physics lives in
**`MechanicalMovementMixin`** in `lib/time/`, beside `Timekeeping`
(content packs wave 4b graduated it out of
`world/terminus/eternal/university-avenue/` — the A23 verdict: a mixin is
substrate wherever it happens to live, and any pack's clockwork may
compose it). The concrete timepiece (`Watch`) is the kernel's
(`platform/thing/Watch`, thing-rows W3); its two verbs stay locality content,
named by the locality's subclass (`/world/terminus/city/university-avenue/thing/Watch`);
the only realistic mechanical timepiece is still that antique. The mixin folds
`TimekeepingMixin` over `ReservedMixin` (a composing class is
`isTimekeeping` and `isReserved` for free), re-defining the read with its
drift model:

```
displayed = setTo + runningElapsed × rate
```

`rate` sits a touch under 1.0 (`0.995`) — the honest drift that makes it
disagree with the tower. `runningElapsed` (`runSeconds`) is the game-time
the mainspring has *permitted* the movement to run since it was last set.
The mainspring is a `Reserve` depleted lazily against elapsed game-time
(the `Campfire.reconcileFuel` non-biological-reserve pattern); when it
floors, `runSeconds` freezes and the movement holds at its stop-time
until wound. The full spring installs lazily on first touch (a stored
`reserves` record from hydrate is honoured wholesale), so no mixin
constructor is needed.

Two content verbs, both in the locality bundle — the views at
`terminus/content/world/terminus/city/university-avenue/cmd/` and the
controllers at `terminus/src/city/university-avenue/idea/cmd/`:

- **`wind <timepiece>`** (`WindController`) — refills the mainspring to
  full; the movement resumes ticking.
- **`adjust <timepiece> <HH:MM>`** (`AdjustController`, renamed from an
  earlier `set`) — sets the hands to an explicit time and re-anchors the
  drift. There is no clock to sync to: the player reads the tower and
  dials it in by hand, which is exactly why it re-drifts.

⭐⭐⭐ **The mixin is the GATE. `Watch` is the CONFERRER.** Both halves,
because for the whole life of this locality only the first was written
down — and `wind watch` answered *"I don't understand 'wind'"* to every
player as a result.

Both verbs gate on the **presence of `MechanicalMovementMixin`**, not on
`instanceof Watch` — a local `MixinApi.hasMixin(s,
Mixins.MechanicalMovement)` guard in the bundle's controllers (the verbs
are the locality's, so the gate stays bundle-local rather than a global
`MixinApi.is*` predicate). An accurate/aether timepiece composing plain
`Timekeeping` fails that gate, which is the whole point.

⚠⚠ What this paragraph used to end with was *"affords neither verb"* —
and `Watch.ts`'s own docstring drew the conclusion out loud: *"the verbs
are gated on the presence of `MechanicalMovementMixin`, so Watch
contributes none."* Every clause of that is true except the conclusion.
It picks the right GATE and then forgets to pick a CONFERRER, and since a
verb reaches a player through `commandContributions` and nothing else
(`command-routing.md:378-381`), the two verbs `CLAUDE.md` names as THE
exemplar for domain-local commands had **never run once**. Their two
siblings in the same directory (`Whistle.ts`, `CrossingLog.ts`) got it
right, which is what made the omission invisible.

The mixin cannot fix it for the class, either: it is kernel substrate
(`lib/time/MechanicalMovement.ts`) and these views belong to the terminus
locality, and a kernel class may never name a locality's or a trade's
view (`command-routing.md:418-424`). So the pack's concrete timepiece
carries the static — `Watch.commandContributions` names both views on
`inventory` and `environment` — and a second mechanical timepiece in
another pack composes the mixin for the gate and names its own pack's
views. `lint:reachability` refuses the old state now.

`Watch` (`platform/thing/Watch.ts`) is the concrete demonstrator —
a brass hunter-cased pocket watch = `Sealable` (the lid; shut → dial
hidden → `currentReading()` null) + `MechanicalMovement` + `Detailed`
over `Good`. It adds only the two lid-aware overrides and names no verbs;
University Avenue's `Watch` subclass carries `wind`/`adjust`.

**The drift-reveal (the payoff):** the tower shows true civic time, the
watch reads slightly slow, and they disagree with no UI pointing it out —
the world is legibly inconsistent because its objects have honest
physics.

---

## Module placement

| Artifact | Category | Path |
|---|---|---|
| `WorldClockApi` (+ `ClockHandle` / `ScheduleOpts` / `CronPattern` / `WorldClockSnapshot`) | Api | `api/worldclock.ts` |
| `WorldClockRegistry` | Stuff (singleton `Idea`) | `obj/WorldClockRegistry.ts` |
| `CelestialApi` (+ folded geometry) | Api | `api/celestial.ts` |
| `WorldClockState` | Document | `lib/time/WorldClockState.ts` |
| `Calendar` / `CalendarDate` | domain | `lib/time/Calendar.ts` |
| `DefaultCalendar` | domain | `lib/time/DefaultCalendar.ts` |
| `CelestialProfile` / `EARTH_LIKE` / `SunDef` / `MoonDef` / `Season` | domain | `lib/time/CelestialProfile.ts` |
| `Sundial` / `Sextant` | Stuff | `obj/instrument/` |
| `TimekeepingMixin` (+ `Timekeeping`) | Mixin | `lib/time/Timekeeping.ts` |
| `Time` | Named value-object | `lib/time/Time.ts` |
| `MechanicalMovementMixin` (+ `MechanicalMovement`) | Mixin | `lib/time/MechanicalMovement.ts` (in `lib/time` since content packs wave 4b) |
| `Watch` | Stuff (kernel; no verbs) | `platform/thing/Watch.ts` |
| `Watch` (University Avenue's; names the locality's two views) | Stuff (locality content) | terminus `src/city/university-avenue/thing/Watch.ts` |
| `WindController` / `AdjustController` | Controller (locality content) | `world/terminus/city/university-avenue/idea/cmd/` |
| `Analyze{Time,Sky}Controller`, `Measure{Shadow,Altitude}Controller` | Controller | `platform/idea/cmd/` |
| `analyze` / `measure` subcommands | Command YAML | `cmd/perception/analyze.yaml`, `cmd/perception/measure.yaml` |
| `scale` default / `CAMPUS_LATITUDE` / `CAMPUS_LONGITUDE` / `SNAPSHOT_INTERVAL_MS` | module constants | on the two Apis (NOT settings) |

The `WorldClockApi` ↔ `WorldClockRegistry` split exists for HMR
survival: the Api is a thin facade holding only a cached `#registryRef`,
while the anchor, scale, schedules, and `heartbeat: ScheduleHandle`
live on the singleton Registry so they survive a reload of the Api
file.

`'degrees'` was added to the `Unit` union + `unitOps` in
`lib/quantity.ts`.

---

## Cross-references

- [activity.md](./activity.md) — `SchedulerApi` / `EngagedMixin`; D5
  moves its completion/emission cadence onto this clock.
- [quantities.md](./quantities.md) — `Quantity<U>`; `'s'` and
  `'degrees'` units.
- [persistence.md](./persistence.md) / [state-model.md](./state-model.md)
  — the `Document` track `WorldClockState` rides.
- [zone.md](./zone.md) — `Zone.lookupField` profile-inheritance walk.
- [call-security.md](./call-security.md) — `SystemRoot` gating on
  `boot`/`shutdown`; static-Api `@CallSecurity`.
- [bootstrap.md](./bootstrap.md) — `AppBootstrap` boot/shutdown
  sequencing.
- [Future work](#future-work) — the deferred design surface (was the
  now-retired world-clock slate).

## ⚠⚠ Nothing in the game can advance the clock

Found by the apiculture build's browser walk (2026-09-30). There is **no
clock verb in any category**, and the `eval` sandbox allowlist is
`StuffApi · MqlApi · ContainmentApi · MixinApi · console · self · target`
— so no in-world instrument, not even a wizard's, can move game time.

⭐⭐ **The taps build broke this for three review rounds and the
pre-merge sweep put it back**, which is the strongest evidence this
section is load-bearing. W0 added `WorldClockApi` to that allowlist so a
drive could skip a season; the sweep removed it again and moved the jump
to `backend/TestHooks.advanceClock` behind `POST /auth/test-clock` (a
route mounted only when `AUTH_MODE === 'test'`). The drive now asserts
the absence directly: `eval return WorldClockApi.getNow()` must answer
*not defined*.

Two seams reach the clock, both test-only and both outside the fiction:
`_advanceForTesting` (unit-test surface, moves the injected real clock)
and `advance` (`@TestOnly`, moves the game-time anchor, reached only
through the harness route).

⭐⭐ **The consequence is a whole class of mechanism being unobservable
rather than merely slow.** A game day is ~2 real hours, so every
subsystem whose behaviour is *seasonal or multi-day* can be proven only
by arithmetic in a unit test: apiculture's swarming, winter burn,
absconding, starvation and fruit set; maturation's cellar; spoilage's
clocks; husbandry's growth. Apiculture's requirements drive even had a
step — *"run the year forward"* — that **no instrument could perform**,
and the drive had to pin it as arithmetic instead.

⚠ This is a gap, not a decision: nothing in this doc or in
[uncertainty.md](../uncertainty.md) argues that game time should be
unmovable by an officeholder or a wizard. Whoever picks it up should
decide **who** may move it (an office? the code-trust axis?) before
deciding what the verb looks like — a clock is a shared resource and
moving it is not a private act.

## Future work

~~Celestial → ambient-light wiring (deferred until `perception`
merges)~~ — **shipped, the envelope build**; friendly time tags (`morning`/`midnight`) in
`config/quantity-tags.yaml`; ~~per-zone latitude~~ (shipped, the climate
build); longitude time zones; per-actor locale subsystem; a second celestial
profile (Narnia / fey realm) — ⚠ now **guarded**: `profileFor` throws on
one while `skyFactorNow()` is global, so the seam fails loudly rather
than half-working; weather; NPC schedules / routines; admin
verbs for `pause`/`resume` (not `setScale` — a rate change is a
constant and a law, § Why 4.25×); a best-effort crash snapshot on
`uncaughtException`.

The **academic calendar** (class schedule / exam dates) is its own
future slate, not a wave here — it couples to the learning-platform
integration and lands cleanly as just another `Calendar` (or set of
them) over this substrate when it's pulled. Two content tails are
deferred but spec'd: a newbie-friendly **28-day-month variant
calendar**, and the **proper naming passes** — the two provisional
month names (Heliune / Brendarn, shipped alongside the ten carried-over
names) and the ordinal weekday placeholders (`Oneday`–`Sevenday`)
become real names at a future naming pass. The **time-axis epoch**
(what `t=0` in game-time is, in Saxonberg lore) is also TBD — it
doesn't affect the substrate.

## Design → implementation notes (load-bearing shifts)

- **World config is module constants, not settings (R8).** The slate/
  requirements framed `scale` / geography as `world.*` settings;
  `resolveSetting` can't resolve those in the clock's consumption
  contexts, so they're constants. `Avatar.ts` is untouched. (The scale
  was also stored in `world_state` until the one-clock build made it a
  constant only — § Why 4.25×.)
- **Celestial year reconciled to 360 days (D7)** — aligns seasons with
  the calendar; the slate's 365.25 was dropped.
- **Fixed-string id won't upsert** — Mongo rejects `ObjectId('world-clock')`,
  so the singleton is a `find({})` row, not a pinned `_id`.
- **Lifecycle ownership moved to the backend layer** (MR review):
  `WorldClockApi.boot()` / `shutdown()` called from `AppBootstrap`, not
  inlined into `AppBootstrap.run`'s tail or `Server.ts`.
- **`solar.ts` folded into `CelestialApi`** (MR review) — a static-only
  function module isn't a value-object class; it belongs on the Api.
- **`boot`/`shutdown` `SystemRoot`-gated** (MR review) — they were
  public; now only the empty-stack process boundary can call them.

## History — the Timekeeping seam

The display layer landed with the **University Avenue crossing** build,
not the world-clock waves above. It arrived first (Phase 1A,
`e31ad023`) as a single `Watch` class carrying all the clockwork, then
was refactored into the shape documented here: `206745f1` /
`e99404ce` split it into the general `Timekeeping` read seam (kept in
`lib/time/`) + the `MechanicalMovement` movement (locality content
until wave 4b moved it beside `Timekeeping`), and
demoted the clock tower from a would-be Stuff to a dynamic room-detail
prose reader — the rejected-`Timepiece`/rejected-`ClockTower` lesson
that keeps the engine seam general while the antique clockwork stays
content.

## ⭐⭐ Daylength (farmstead W6)

`CelestialApi.daylightAt` / `daylightFractionAt` / `daylightSecondsFor` —
**arithmetic on two calls this Api already had**, and nobody had ever
asked for it. The declination is real orbital geometry, the hour angle at
altitude 0 falls out of it, and daylength is `2·H0/360` of a rotation.

It drives three systems: crop dormancy, hens going off lay in short days,
and the breeding season — so **lambing in spring is a consequence of the
calendar, not a flavour decision anybody authors.**

⚠ Polar day answers the whole rotation and polar night answers zero,
which are the honest limits rather than special cases: at 66.5° and
beyond, both genuinely happen.

