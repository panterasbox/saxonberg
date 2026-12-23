# Residency — scheduled object self-maintenance

The **residency** substrate hosts a family of scheduled sweeps that share
one shape: the engine periodically visits objects and lets each decide a
maintenance action on itself — *engine informs, object decides*. Two
sweeps live here:

- **Eviction (shipped)** — a real-time background sweep that lets
  abandoned in-memory `Stuff` **evict itself**, reclaiming the cold tail
  of clones that were made, drifted, and then forgotten (a dropped item
  nobody returns for, a room nobody re-enters, an NPC nobody visits, a
  shadow lifted off its host and orphaned). Before it, the only way a
  live `Stuff` left memory was an explicit `StuffApi.destruct()`.
- **Reset (SHIPPED — same shape, same home)** — a **game-time** repop
  sweep over `ResettableMixin`, restorative-of-self (the eviction
  sibling). `ResidencyApi.boot` installs it alongside eviction
  (`installResetSweep()` on the game-time `WorldClockApi.every` clock, so
  it freezes with a paused world — the eviction divergence);
  `runResetSweep` visits every resettable and lets it restore itself, and
  `residency.reset.*` knobs govern it. See *The reset sweep* below. Only
  the general store's `Stock` is wired as a consumer today.

The rest of this doc describes the eviction sweep, then the reset sweep.

**This is a garbage-culler, not a swapfile.** Memory *scaling* is an
explicit non-goal (the answer to that is a distributive model). The
culler never promises rehydration and never snapshots drift: an evicted
object is simply *gone*, and if it's referenced again the existing
Pattern-A / Pattern-C resolution re-clones it fresh from its template.
That's acceptable by construction — the premise is that nobody cared
about the drift, because nobody touched it. This collapses the hard
"passivate stateful clones" problem entirely: there is no state to
preserve, because we only cull what's already abandoned.

The seeding slate (`residency-slate.md`) was absorbed into this doc on 2026-09-20; this doc is the reference.
(The requirements doc was retired at the pre-merge sweep; this doc is the
record of what shipped.)

## ⭐ An empty HOLDER is not product

`CirculatingMixin.getCensusKey()` derives from **state**: a holder that is
empty counts under `vessel:<kind>` rather than under its authored key. A
holder is empty when every dimension it *has* is empty — a `Bulkable`'s
interior slot, a `Container`'s contents, both when it is both. A thing
that is neither is not a holder and keeps its authored key (a grapefruit
is product, not an empty vessel).

Without this the faucet lies in both directions: a world drunk dry read
as *at target* while the shelf stood bare, and a bar that emptied four
crates of grapefruit left four crates the census still counted as full,
so the produce floor never restocked. Empties get their own count, which
is also what a deposit or returns market reads.

⚠ The empty's *kind* comes from `category` where the holder has one — see
[bulk.md](./bulk.md), including the open question about `Crate`, which
cannot carry `category` today and so derives from its primary keyword
instead.


## The whole mechanism

Deliberately small: **one method, one signal, one sweep.**

> **The veto roster stays hand-written, deliberately.** The
> reference-lifetime build declares field lifetimes (`weak` /
> `symmetric` / `owned`) and it is tempting to derive the eviction
> vetoes from them — a holder of `owned` targets vetoes, and so on. It
> does not, because the two shipped vetoes that matter both carry
> case-specific carve-outs a mechanical rule would flatten:
> `Container.canEvict` does NOT veto on contents when the host is
> `Persistable` (its contents are captured before the cull), and
> `Exit.canEvict` does not veto for an unbound post-clone exit. Both are
> pinned by regression tests so the build could prove they did not move.

### One method — `Stuff.canEvict`, default cull, override to prevent

The decision is fully inverted: the sweep asks, the object decides.
`Stuff.canEvict(context: EvictionContext): VetoResult` defaults to
`{ ok: true }` — a fresh backing class is reclaimable by default and only
becomes sticky when its author deliberately vetoes (the correct bias for
a leak-plugger). It is a public, ungateable `@hook` (a subclass's
`super.canEvict()` is author code), landing in the **extension** doc
tier. There is **no scope filter and no class-keyed default**; every
`Stuff` is asked the same question. Vetoes layer on the mixin/class that
*owns* the relevant relationship, composed via `super.canEvict(context)`
— base `Stuff` stays permissive and never reaches into
Container/Shadow/Avatar/Exit knowledge.

`EvictionContext` is thin and **extensible** — `{ idleMs, reason }`
today. It carries only runtime facts the object can't self-derive; the
sole reason `canEvict` takes a context rather than being no-arg is so a
future resource-pressure trigger (the property slate's compute-dormancy)
can add fields (`memoryPressure`, …) and a new `reason` without touching
a single existing override.

### One signal — recency (`lastTouched`)

A coarse, transient `lastTouched` timestamp on `Stuff` base (never
persisted, not in `fieldMeta`'s persistent entries; resets to construction time on
every clone/hydrate). `touch()` / `getLastTouched()` are the surface.
The security gate calls `touch()` on the raw target after **every
successful non-getter method dispatch** — being *used* is being touched,
so anything a player or the system exercises stays warm for free, and
only genuinely un-called objects go cold. Denied dispatches don't touch;
getter reads don't touch (a passive read shouldn't keep an object
resident).

**Presence is the strongest form of touch.** A connected player sitting
silently in a room may dispatch nothing, so before each scan a *presence
walk* (`ConnectionApi.getAllInteractives()` → holder → room →
`getDeepContents()`, the `WeatherLogic.runBoundaryFanout` pattern)
refreshes the recency of every occupied room and everything nested in it
(co-occupants, floor items, and — since the player is himself
deep-contents of his room — each player's inventory). This is a touch
*source*, not a pin.

> **The enumeration-is-not-use rule.** `StuffApi.getAllObjects()` checks
> liveness on the **raw** target (`ProxyApi.unwrap(obj).isDestroyed()`),
> not the proxy. Enumerating the registry — which the sweep does every
> tick — must not dispatch-touch every object, or the sweep would refresh
> all recency before reading it and could never cull anything.

### One sweep — a lazy O(n) scan

`ResidencyLogic` (at `/platform/idea/api/residency`, behind the thin gated
`ResidencyApi`) drives a real-time `ScheduleApi.recurring` sweep:

```
presenceWalkImpl()                                  // refresh presence first
for obj in StuffApi.getAllObjects():                // proxies
  raw = ProxyApi.unwrap(obj)
  idleMs = now - raw.getLastTouched()                // RAW: idle check must not touch
  if idleMs < idleThresholdMs: continue              // LRU grace
  if not obj.canEvict({ idleMs, reason: 'idle' }).ok: continue   // PROXY: this-relative vetoes resolve
  observe → log(candidate);  enforce → StuffApi.destruct(obj)
```

The split is deliberate: recency is read on the **raw** target so the
idle check itself is never a touch (that's what keeps idle detection
honest), but `canEvict` is asked on the **proxy** — a veto's
self-knowledge can be `this`-relative through the framework (a shadow's
host lives in a proxy-keyed WeakMap, so `this.host` only resolves when
`this` is the proxy). The touch proxy-dispatch incurs is harmless: only
cold-tail candidates (past the idle threshold) are asked, and only
*after* the idle decision — a culled candidate is moot, a vetoing one is
merely refreshed.

**Not an ordered LRU list.** The textbook LRU structure is for eviction
*on the hot access path* (find-a-victim-now under memory pressure); ours
is a lazy background timer, which flips the tradeoff. An ordered list
would move cost onto the touch path (every dispatch a move-to-front;
presence bursts a whole subtree); a plain scan keeps touch at a single
write and reads `n` timestamps once per sweep — cheaper in aggregate.
Budgeted/incremental slicing, then a true LRU, are drop-in escalations if
`n` ever makes a single scan spike; `canEvict` never changes.

**Eviction is `StuffApi.destruct`, not a new teardown path.** Culling
runs the ordinary choreography (`onDestruct` → mixin `cleanupOnDestruct`
(R2.4) → shadow detach → unregister), so a culled object's live-ref
holders are cleaned/self-healed by the existing R2.x rules — a dangling
Pattern-B ref is a hazard `destruct` already handles, not one eviction
introduces (which is why residency needs **no reverse-ref index**).
`canEvict` and `canDestruct` are independent: an object that permits
eviction may still `canDestruct`-veto, so the enforce path tolerates a
`DestructError` (log + continue).

## Observe-first, then tune

Because the go-live memory profile is unknown, the sweep **ships in
observe mode** — it logs what it *would* cull (cold-tail size + a sample)
and destructs nothing. Watch that against real load, then flip
`residency.eviction.mode` to `enforce`. Mode is re-read each sweep (no
restart). Knobs are per-sweep-namespaced (`residency.eviction.*` here;
the reset sweep will add `residency.reset.*`), seeded in
`config/app-settings.yaml`:

- `residency.eviction.mode` — `observe` | `enforce` (default `observe`)
- `residency.eviction.intervalMs` — sweep cadence (default 60000)
- `residency.eviction.idleThresholdMs` — grace window (default 1800000)

Settings reads are try/catch-guarded and fail **safe** (to `observe`,
never cull) when AppSettings isn't warmed (pre-boot / tests).

## The veto roster

`Stuff.canEvict` base returns `{ ok: true }`. Two kinds of veto layer on:

**(A) Categorical infrastructure.**

- **All `*Logic` singletons**, via a shared **`ApiLogic extends Idea`**
  base whose `canEvict` vetoes unconditionally. Logic singletons are a
  finite, load-bearing set underpinning every system; they'd self-heal if
  culled (`StuffApi.singletonSync` re-warms), but there's no benefit to
  churning them, so the veto is applied once on the base rather than as
  ~65 per-class overrides. `ApiLogic` is the sanctioned home for future
  shared logic-singleton concerns. (`instanceof Idea` still holds.)
- **Stateful registries + `Interactive`** (`ReactionRegistry`,
  `MqlSubscriptionRegistry`, `OfficeRegistry`, the catalogues,
  `Interactive`, …) veto per-instance: they hold irreplaceable in-memory
  state and can't ride `ApiLogic` (not `*Logic`) nor be blanket-protected
  on `onCreate` (also worn by cullable `NPC`).

**(B) Relational / structural — derived from the R2.x ref-cleanup
rules.** The attachment relationships that require coordinated cleanup on
destruct (see [ref-shapes.md](../ref-shapes.md)) are exactly the ones
that require veto-coupling on evict: **an object in an R2.1-owned or
R2.2-symmetric relationship vetoes while its anchor is alive.** This is
self-knowable — the object sees its own side of the edge (its container,
its host, its owner) — so it never reintroduces the rejected reverse-ref
index.

| Host | Vetoes while… | Owns |
|---|---|---|
| `Container` | non-empty **AND not a persistence host** | cold contents cull first; the emptied container culls a later sweep (bottom-up — R2.4 owning-cascade never surprises). A **persistable host** (`PersistableMixin`) falls THROUGH this veto — the sweep culls it through `PersistableApi.retire` (snapshot and destruct in one tick, money-sweep D8), so contents are durably captured then re-materialize on next reference (see [persistence.md § eviction seam](./persistence.md#the-eviction-seam)) |
| `Containable` | inside a `HasInteractive` holder | protects a disconnected-but-in-memory avatar's inventory that presence-touch can't reach |
| `HasInteractive` | always (Avatar / Login) | the session holder itself; lifecycle owned by connection teardown |
| shadow | its host is alive | one-directional (checks `host.isDestroyed()`, never `host.canEvict()` — no recursion); orphaned shadow culls |
| `Exit` / `Adornment` | its source room / host is alive | R2.1 owned — else an exit is culled out from under a live room, or the floor out from under a room somebody is sitting on. ⚠ Presence cannot substitute: `presenceWalkImpl` walks `getDeepContents()` and a fixture is **not** contents, so a warm room says nothing about its fixtures. `Adornment.canEvict` was written down here for two builds before it existed in code — the ground build added it (2026-09-23) |
| `Behaved` | it holds a behavior spec | authored NPC cast; re-clone would erase it |
| `WarrenMember` | it's in a live warren (`getWarren() !== null`) | culling a satellite out from under the elastic graph (host designation, hub exits, migration) is the Warren's call, not residency's |

A plain `Location` does **not** veto. Rooms are path-addressable, so an
empty, unreferenced, idle room culls and simply re-clones from its
template on next entry (exits carry `destinationPath` to re-resolve). A
room with contents is held by the `Container` veto; a room in the Warren
graph by the `WarrenMember` veto — nothing else about a room is worth
keeping resident.

Occupied furniture and engaged actors get **no explicit veto** — the
occupant is present, so presence + dispatch touch already keep them warm.

## Module homes

- `api/residency.ts` — `ResidencyApi` gated forwarding shell (`boot`
  installs the residency sweeps; `evictNow` / `spawnNow` / `pinNow` for
  test/manual).
- `platform/idea/api/ResidencyLogic.ts` — the `@internal` logic singleton, home to
  the scheduled sweeps: `installEvictionSweep()` + `runEvictionSweep` +
  the presence walk today, one retained handle per sweep (the reset
  sweep's `installResetSweep()` + `runResetSweep` land alongside).
  `extends ApiLogic`, so it self-exempts.
- `lib/stuff/Stuff.ts` — `canEvict`, `EvictionContext`, `lastTouched`,
  `touch()` / `getLastTouched()`.
- `lib/stuff/ApiLogic.ts` — the logic-singleton base carrying the
  categorical veto.

## The reset sweep

The second sweep this substrate hosts (SHIPPED) — a **game-time repop**
scan, restorative-of-self, never destructive-of-others. It shares the
eviction sweep's home (`ResidencyLogic`), the presence walk, and the
observe/enforce discipline, but diverges on three axes:

- **Clock.** `installResetSweep()` rides `WorldClockApi.every` (game
  time), not `ScheduleApi.recurring` (real time) — so restock freezes
  with a paused world (the employment-tick / crafting precedent). One
  retained `ClockHandle`; re-install is a no-op.
- **Predicate.** Not eviction's idle + `canEvict`; instead
  **presence-SKIP + object-override**. `runResetSweep` visits every
  `MixinApi.isResettable(raw)` object and, if it sits (at any depth) in a
  room a player occupies, **skips** it — *unless* the object opts in via
  `resetsWhilePresent()` (the shop restocks while browsed). To share the
  present-room set, `presenceWalkImpl` now **returns** the visited-room
  `stuffId` set (the eviction sweep ignores the return; reset reads it).
- **Default mode.** `residency.reset.mode` ships **`enforce`** (repop is
  additive and safe), where `residency.eviction.mode` ships `observe`
  (culling is destructive). `residency.reset.intervalS` is the game-time
  cadence.

`ResettableMixin` (`lib/residency/Resettable.ts`) is the marker + the
two-decision contract (engine informs, object decides): `reset()`
(restorative-of-self, **never a money leg** — Law 2) and
`resetsWhilePresent()` (default `false`). The **first and only wired
consumer** is the general store's `Stock` (see [retail.md](./retail.md)):
its `reset()` tops each stock line back to authored par by cloning fresh
goods (items, never coin), and it overrides `resetsWhilePresent() → true`.
The `Stock` also self-stocks on standup by calling `reset()` from
`onCreate`, so the same one mechanism handles boot-stock and ongoing
topup. (Note the subsumption: a *cold* resettable object is simply culled
and re-cloned fresh by eviction — its template state *is* its reset state
— so explicit reset only earns its keep for **warm/resident** objects
like a browsed shop.)

### ⭐ Single-flight, with a trailing run (assembly build, 2026-10-15)

The reset and spawn sweeps are each **single-flight**: a firing that lands
while one is running does not start a second, overlapping pass. But it is
**not dropped either** — it sets a pending flag (`resetPending` /
`spawnPending`), and when the running sweep finishes it runs **once more**.
Any number of mid-sweep firings collapse to one trailing run; none is lost.

⚠ Why it matters: the running sweep may already be past the shelf the new
firing was for. The assembly drive found it — a timber yard bought out and
then forty game days skipped stayed bare until the next hour, because the
forty-day firing landed inside a sweep that had already passed the yard and
was thrown away. A clock jump is the common trigger (`WorldClockApi.every`
coalesces a backlog into firings that arrive together). Pinned by
`ResidencySweep.trailing.test.ts`.

Other reset consumers (respawning NPCs, resource nodes, container/door
repop) are deferred — the sweep ships complete-at-tier, only the shop is
wired.

## Deferred

- **Note — first elastic-content consumer:** the leased dorm room
  dorms-when-empty over exactly this eviction seam (its `DormWarren` reaps an
  empty room capture-then-cull, and runtime floor corridors reap top-down);
  see [residence.md](./residence.md).

- **Memory-pressure-driven aggressiveness** — a sweep-side threshold
  modulation (shrink the grace window under heap pressure), *not* an
  input to `canEvict`. Documented seam; not built.
- **Per-object retained footprint** — a future `EvictionContext` field
  for the property slate's compute-dormancy trigger (a resource-pressure
  eviction that rides this same `canEvict` + `destruct` seam). True
  retained size needs a heap walk we can't afford per-sweep.
- **Ordered LRU / incremental sweeping** — escalations if observe-mode
  data ever shows the O(n) scan spiking.
- **Reset scope stays restock-only.** `Resettable.reset()` is a bare
  contract — nothing ships a template-baseline diff, so a resettable
  object can top itself back up (the shop's `Stock`) but cannot yet
  *revert drifted fields* to their authored baseline (a door someone
  repainted, a sign someone re-carved). Field-revert needs that diff
  machinery and is still open (salvaged from the retired
  `residency-slate.md`).

## ⚠⚠ Walk RAW all the way up, not just the first hop

The sweeps unwrap (`ProxyApi.unwrap`) so that **enumeration never counts
as a residency touch** — a sweep that touched what it inspected would
keep the whole world warm and there would be no cold tail to find.

The trap: `getContainer()` **returns a proxy**. Unwrapping only the
object you start from leaves every hop *after* the first going back
through the security proxy, which

- **touches** each ancestor, so the sweep warms every container in the
  world one hop at a time — the correctness half, and it silently
  defeats eviction; and
- **costs a gated call** per hop, and a gated call captures a JS stack.

`isInPresentRoom` had exactly this shape, and it runs for EVERY object
in the world on every reset sweep. A live drive of the libations branch
found the server pinned at a full core with **five of five debugger
pauses landing in `runResetSweep → isInPresentRoom → getContainer`**.

⭐ **And it was player-triggered.** The function early-returns when
`presentRooms` is empty, so an idle world costs nothing and the cliff
appears the moment somebody logs in — which is the one time it must not.
That is also why a sampling profile alone was misleading: it named a
verb controller that happened to be running in the sample window, while
repeated `Debugger.pause` sampling named the real steady state five
times out of five.

The rule: **if a walk unwraps, it unwraps at every hop**, and the site
that chooses raw carries the guards that the proxy would have applied
(the `isDestroyed()` break, and a `seen` set against a corrupted cycle).

## The presence walk and the sandbox boundary

`presenceWalkImpl` runs from a field root and reads each connected
holder's room — but a holder may be a wire body standing in a circle,
which is a cross-boundary dispatch. Residency spans the boundary **by
definition**: it keeps alive whatever is in use, and a room someone is
standing in must not be culled out from under them, circle or field.

The per-holder body therefore goes through
`SecurityApi.projectAcross`. Skipping circle holders instead would not
do: an uncaught deny aborts the whole walk at the first circle
occupant, so one player stepping into their own circle silently turned
off residency keep-alive for the entire world. See
[sandbox.md](./sandbox.md).

## The corpse joins the veto roster (2026-07-31)

`PostmortemMixin` vetoes `canEvict` while a dead body has not finished
decaying — "a body still lies here". At the terminal `spent` stage it stops
objecting rather than destructing itself: **withdrawing an objection**, so
the ordinary sweep decides, and goods on the corpse evacuate through the
shipped container behaviour instead of dying with it. See
[mortality.md](./mortality.md).

Note the eviction sweep ships in **observe** mode, so a spent corpse
permits collection but is not actually culled in production; the contract
is tested directly.

## Zone fields the spawn sweep reads

All three come off the ordinary `zone.lookupField` walk, so a parent
zone's declaration covers its descendants and a child can narrow it.

| Field | Effect |
|---|---|
| `stocks` — `{censusKey: count}` | overrides an item's own `regionTarget` |
| `favours` — material tags | multiplies draw weight for matching items |
| `blessingOdds` — BUC weights | **overrides an item's own generation odds, zone-wide** (see [magic-items.md](./magic-items.md) § Generation odds) |

⭐ All three are declared on **`SpatialZone`**, not on `Zone`
([zone.md](./zone.md)): only a region *in space* can stock goods, while a
`FolderZone` is a namespace root (`/wiki`, `/home`, `/studio`) where the
question does not arise — and an `authorable` field on the base would
offer it, in the studio panel, for every zone in the game. The
inheritance walk is unaffected either way: `lookupField` consults
ancestors, so a zone that declares nothing simply walks on.

All three were read but never hydrated before being declared — the
Hydrator only reflects into fields it finds in the merged `fieldMeta`
chain, so an authored value on an undeclared field is **silently
dropped**. `stocks` and `favours` were fixed in libations;
`blessingOdds` had the same bug for longer and is fixed with them, which
is what makes the documented zone-wide BUC override able to fire at all.
Veshko's yard is the first shipped zone to author `stocks`; nothing
ships an authored zone `blessingOdds` yet.

A region that declares nothing leaves every item on its own baseline and
a neutral affinity, so distribution works in un-authored regions rather
than silently placing nothing.

## ⭐ The sweep is a faucet — template candidates, the home region, the batch draw (libations)

⛔⛔ **Superseded for the producer floors (the scan sweep's review,
2026-10-15): a producer's stock NAMES ITS LINES** (`stockLines`, each
made up to par by `Stock.reset`), and the good says nothing about where
it is made. The goods rows lost `container:` and `regionTarget`
(their `censusKey` stays — it is the good's kind bucket, which a
consign ask reads); Veshko's and the infirmary's zone `stocks:` went
with them. The spawn sweep now draws only from rows that author a
`regionTarget` beside their `censusKey` — a row saying *I appear from
nothing, this many to a region* (today the magic loot) — and it
**places nothing**: a mint stays in the null environment. ⚠ So a row draws
only in the region its mint counts in, its own path's (`Census.regionOfPath`).
Drawn for every zone with stock, as it did until 2026-11-07, the mints counted
nowhere it looked: each game day minted the lot again, per zone, unbounded and
unreachable.
Its v1 live-candidate source is retired (it made any good it saw
respawn at the default target, a spawn nobody authored). What becomes
of unstaged content generally is deferred design (foraging, hunting).
The history below is what the sweep was:

The spawn sweep was the **sanctioned faucet** a producer's floor stock
stood at target through (D4: never a second faucet). Three changes made
it one:

- **Candidates are template-derived.** As shipped the candidate set was
  *live circulating things only* — on a fresh DB there was nothing to
  copy, so a floor could never stand up. `ResidencyLogic` now unions the
  live set with every template row that authors `censusKey`
  (`Template.findWhereDataHas('censusKey')`) whose class composes
  `Circulating`. A row candidate carries a **home region** — the zone of
  its `container:` — and is drawn only there; the shipped `applyContainer`
  places the clone (so a floor bottle row naming its outfit's `Stock`
  lands in it with no new code). Live candidates without a home are
  drawn anywhere (the v1 behaviour, kept). A zone-less producer counts in
  the unplaced region `''`, where the row's own `regionTarget` governs —
  a zone `stocks:` is the optional override.
- **Draw until decline, per region.** One census, many placements: the
  loop keeps a local copy of the census honest as it places, stops when
  the table declines, and is capped by `residency.spawn.perRegionCap`
  (`AppSettingKeys.residencySpawnPerRegionCap`; the platform ships **512** —
  the authored floor, ~360 items across the trades' stocks, most in the
  zone-less region `''`, must fit under it or a fresh boot stands short;
  the code default is 64).
- **A recurring game-time sweep, in `enforce`.** `ResidencyWarden.warm()`
  arms `installSpawnSweep()` alongside eviction and reset
  (`WorldClockApi.every`, cadence `residency.spawn.intervalS`) — not a
  single boot-time call — so a region that falls short of target keeps
  drawing on every tick, not just at startup. The platform's
  `settings/economy/residency.yaml` ships `residency.spawn.mode: enforce` — the
  "stands at target on a fresh boot, and stays there" criterion.
  `rollBlessing` is untouched.

⚠ **Cost**: `ContainmentApi.move` is O(room contents), so the boot sweep
placing ~180 bottles and ~32 crates × 12 items takes tens of seconds on a
fresh DB (the pack tests scale targets down for this reason). A cheaper
placement is a kernel follow-up, not a content dial.

The BUC roll fires on the freshly cloned object at the mint site inside
the sweep — deliberately **not** in `StuffApi.clone`, so an author's
clone, a crafted output and a restocked consignment never roll.

## ⭐ The load half — the residency pin (pets build, 2026-09-17)

Everything above is the **unload** half: what may be culled, and when.
The pin is its mirror, and it is deliberately small.

**The question it answers.** *What loads X* has one answer in this game:
whatever needs to observe X. Nearly everything reconciles on read, so an
unloaded thing still *ages* — a cat gets hungry, thinner, dead of it,
all correct the moment anything looks. What an unloaded thing cannot do
is **emit**: wander, come to a door, get fed by a neighbour, die in
front of somebody instead of retroactively. So the set that needs to be
resident while unobserved is exactly *objects with a brain whose events
must happen while nobody is looking*. A chair is never in it; a cask is
not (maturation reconciles); a kept animal is.

**The mechanism.**

- `Persistable.pinsResidency()` — a `@hook`, default false. A class
  answers true to say *I emit while unobserved*. `KeptAnimal` does
  (on the class body — a mixin composed inside `Persistable` cannot
  override its default, and the canonical order fixes no mixin's place
  outside it; the class body always is).
- The pin **rides the host's own record** (persistence-model D8,
  2026-11-24): capture writes `pinned: true` on the `holder_snapshots`
  row when the class opts in and the host has an explicit key. A partial
  index `{pinned: 1}` holds exactly the pinned set, so a world with no
  pets pays nothing. (It was the `chattel` row's `pin` column, written on
  the chattel `place` write, until the estate's goods half retired.) A
  kept animal captures when it changes place (`KeptAnimal.onMoved`), the
  write the `place` used to make.
- `ResidencyLogic.pinNow()` — **the roll**, armed once by
  `ResidencyWarden.warm()` beside the three sweeps (after the chattel
  and parcel registries: standing a good up resolves its place, which
  reads title). It reads `PersistableApi.pinned()` (the index, never the
  rows), `PersistableApi.standUpKeyed` per pin
  (resolve-or-mint, so an owner who logged in first does not get a
  second cat), and a pin whose place cannot resolve is logged and
  skipped — the animal reads as *lost*, which is a thing that can happen
  to an animal, rather than a boot failure.
- ⭐ **Where it lands is the good's own record**, not the pin: the roll
  says *which*, `HostPlacement` says *where*. And where is **anchored**
  — `container` names the nearest ancestor with an address (a keyed
  host → `admitFor`, the exact unit; a `Location` → the singleton, or the
  warren re-lands a member; a singleton), never an intermediate
  container, because a chest's template path is every chest in the
  world. The way down is `via` — the intermediate containers' template
  paths — matched hop by hop **within** the anchor and stopping at the
  deepest hop that resolves: a missing cage leaves the bird in the room,
  never in the first cage anywhere. ⚠ Two rules the pets build found by
  test, not live: a kept animal (`Behaved`, so cast) keeps its own
  placement even inside a room that persists itself (the room's slice
  skips it, so nothing else refers to it), and a plain non-singleton room clone
  has no address to name — a good left in one comes back in *a* room
  of that kind, which is the honest limit of a transient place.
- ⭐ **One record owns each placement fact, and the skip list decides
  which.** A room's container slice skips avatars and cast; exactly
  those keep their own `HostPlacement`.
  Everything else is placed by its referrer's `{ref, key}` and records
  nothing of its own. So no two records claim the same good's position
  in steady state. Where they *can* disagree is time skew, and each case
  has a rule: **two rooms both referring to one keyed host** (carried
  between them, one record stale) — `cloneHost` resolves first, the
  second record moves the standing instance, last-to-materialize wins,
  the stale record heals on its next capture (before: a second mint,
  `assertUniqueKey` threw, that room's whole restore aborted);
  **a good carried by somebody** — records no placement at all (a `via`
  hop naming an avatar could land it in a stranger's pockets: every
  avatar shares one template path); it is in its carrier's own record.

⭐ **Pinning, not swap.** Page-in happens at boot and at login — a
process start or a human act, never an *access*. Page-out is only the
cold-tail sweep above, once the pin lapses (a stamped, living animal
vetoes eviction today; the slate below is where the veto learns to
lapse). And there is **no fault**: nothing in the game can trigger a
load by touching a good, and no room asks for what is recorded as
standing in it. ⚠ That last one was tried and reversed in the same
build — `reclaimOwnedGoods` on every `Location.onCreate`,
439 indexed point queries at boot — and it is the room scan wearing a
different face. The day a fault is wanted ("a neighbour walks onto the
lane, so load the lane's cats") the design has become a pager, and this
section is the place that says so.

**What is slated, not built** — `eager-residency-slate`: the roll admits
every pin today. Who may honour a pin — the owner's activity tier, the
parcel's compute allowance, the degradation order under pressure — is
governance, and the property slate already holds the vocabulary.

## ⚠ A second installed sweep

`CardApi.boot` installs one recurring `ScheduleApi` callback that evicts
the cold tail of the **card set** — the same shape as the eviction sweep
here, for a different population. See
[card-surface.md § One sweep, and exactly one clock](./card-surface.md).

Worth cross-referencing for two reasons:

- ⚠ It is a **second** installed sweep, so the pattern is now a pattern
  rather than a one-off. A third wants the same three properties: one
  handle for the whole population, a coarse cadence with a fine window,
  and an explicit principal.
- ⚠ **The principal is re-planted.** A scheduled callback fires long
  after the frame that installed it, so the execution context has no
  target and a gated registry call would be denied on every tick —
  silently, because a scheduled callback has nobody to report to. The
  card sweep wraps itself in `ExecutionContextApi.runRoot` with its
  logic singleton as principal; the eviction sweep reaches only
  ungated surfaces and does not need to.

## Keepers that run with nobody online (economic bootstrap, 2026-09)

A brain on an unspawned NPC never fires, so the beats the economy runs
on are pinned by `boot:` entries of their packs (`role: producer`, the
cash-and-carry precedent): the general store's shop floor and business
(the keeper's `stocks` beat — buying, borrowing, shelving), every
producer floor and outfit (the hands' `consigns` beats), the avenue
block and the Gazette (the editor's `prints` beat), the infirmary's ward
and collection room with their window and bloodworks, and the lounge's
bar. ⭐ **These are the only content rows still booted** (the scan sweep,
2026-10-14): every entry cites `unobserved-economy-slate`, which owns the
question of whether and how the NPC economy runs unobserved, and
`lint:boot-entries` refuses a content entry that does not. A house that
only advertises is stood up when somebody arrives at a place it operates
(the location graph attaches it there).
`Stock.reset()` now
skips a line with a `supplier` — the sweep is the faucet for IMPORTS
only (goods nobody produces), never for a line somebody sells. See
[credit.md](./credit.md).

## History — the pin moves to the record (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): the
residency pin moved from the `chattel` row (`pin`, written with the
retired chattel `place`) to `holder_snapshots.pinned`
(`PersistedRecord.pinned`, `PersistableApi.pinned()`); a kept animal is
one that chose somebody (`Bonded.isKept`), not one that was named. The
residency sweep still declines to cull a kept place whose capture failed
(persistence.md § Who keeps what).

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Unwrapping the first hop of a proxy walk and not the rest
> **ap** · reach `local:residency` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't unwrap only the start of a raw walk — unwrap every hop, and add your own isDestroyed break and seen set.

**Don't** unwrap the object you start from and then walk on through
whatever its getters hand back. **Do** unwrap at every hop.

```ts
// WRONG — `getContainer()` RETURNS a proxy, so only hop one is raw.
let node = MixinApi.isContainable(raw) ? raw.getContainer() : null;
while (node) { …; node = node.getContainer(); }   // gated, and it TOUCHES

// RIGHT
const up = (s) => {
  if (!MixinApi.isContainable(s)) return null;
  const next = s.getContainer();
  return next ? ProxyApi.unwrap(next) : null;
};
```

Both halves of the reason matter, and the correctness one is easy to
miss because nothing breaks loudly:

- **It defeats what the unwrap was for.** The residency sweeps unwrap
  precisely so enumeration never counts as a touch. A walk that
  re-proxies at hop two touches every ancestor in the world, so the
  cold tail the eviction sweep looks for can never go cold.
- **It is expensive.** Every proxied call runs the security gate, and
  the gate captures a JS stack.

⭐ The live evidence: `ResidencyLogic.isInPresentRoom` ran this walk for
every object in the world on every reset sweep, and **five of five
`Debugger.pause` samples** landed in it while the server sat pinned at a
core. It was player-triggered — the function early-returns on an empty
`presentRooms`, so the cliff arrives with the first login.

⚠ Two lessons about MEASURING, not just fixing:

1. **A sampling profile named the wrong function.** Its inclusive-time
   attribution pointed at a verb controller that happened to be running
   in the window. Repeated `Debugger.pause` on the live process named
   the real steady state, unanimously. When a profile and a pause
   disagree, the pause is the one holding the actual stack.
2. **The site that chooses raw owns the framework's guards.** Reading
   raw skips the proxy's `ref: 'instance'` self-heal, so the walk needs
   its own `isDestroyed()` break — and a `seen` set, because nothing
   else is left to stop a corrupted cycle.

See [residency.md](./residency.md) § *Walk RAW all the way
up*.
