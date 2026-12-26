# Hazards & traps

The flagship consumer of the [concealment](./concealment.md) gate: a
`HazardMixin` (`lib/hazard/`) that generalizes the lounge's `GlassAlley`
one-off (`onEntered → inflict`, whose own docstring said it was
explicitly *"NOT a `HazardMixin`"*) into a real **armed→sprung** hazard
substrate. ⚠ **That class is retired** — this mixin superseded it and no
row ever named it; the loop it demonstrated is proved by
`packages/wire/tests/injury.wire.test.ts`. See
[harm.md](./harm.md) § *The demonstrator*. A
trap's *delivery* is the weapon grammar (armor mitigates a trap exactly as
it does a blow); its *trigger* is the locomotion traverse; its
*concealment* is the detection gate (you can spot and disarm one). The
taxonomy is **compositional axes → authored data**, with **zero
per-archetype subclass**.

## The self-resolving `HazardMixin` — no `HazardApi`

**There is NO `HazardApi` / `HazardLogic`.** A hazard is **self-contained**:
it holds its own state, its trigger/delivery/consequence descriptors, and —
crucially — **its own resolution**. There is no shared state, no registry,
no cross-trap coordination for a `*Logic` singleton to own; and the
*powerful* steps a spring orchestrates (`ConditionApi.inflict`,
`PerceptionApi.perceives`, the metabolism / locomotion / posture Apis) are
each **already gated**, so wrapping them in one more gate buys nothing.
Gating an orchestrator over already-gated primitives is the redundant
layer. This was exactly `GlassAlley.onEntered` — a plain Stuff method
calling the gated `inflict` seam — now made reusable content. A mover
reaches a trap through its `resolveTraversal` **method**, honoring the
inter-Stuff methods-only contract.

`HazardMixin` (`lib/hazard/Hazard.ts`, `_mixinName = 'HazardMixin'`)
carries the authored descriptor fields (all `@authorable`;
`fieldMeta`'s persistent entries = `hazardState`, `trigger`, `delivery`,
`traverseConsequence`, `groundTriggered`, `dropDestination`,
`springMessage`):

| Field | Axis | Values (v1 · reserved) |
|---|---|---|
| `hazardState` | **State** | `armed` → `sprung` (one-shot) · `disarmed` (third terminal) |
| `trigger` | **Trigger** | `traversal` (fired at the move), `interact` (open/pull/grab) · `proximity` / `timer` / `remote` (authored-representable, unhandled — no code fires them) |
| `delivery` | **Delivery** | a `HazardDelivery` value-object (below) |
| `traverseConsequence` | movement veto/redirect | `none` / `pin` / `trip` / `drop` |
| `groundTriggered` | modality clear | `true` (default) → a fly/swim crossing clears it; `false` catches every medium (a ceiling deadfall) |
| `dropDestination` | the `drop` "below" | an authored template path — *not* computed geometry |
| `springMessage` | flavor | an optional authored victim line; blank → a generic spring line |

The **Locus** axis is free — implicit in the host type (a deployable
`Hazard`, or a `Location`/`Exit`/`Container` composing the mixin). The
**Concealment** axis rides `ConcealableMixin` (a `Hazard` composes both).

### Footing — what a floor does to a step

The same mixin with `standing: true` is a feature of the ground, not a trap: a loose cobble, a root, wet
stone, broken glass. Springing never spends it, `disarm` does not apply, and a place that lists none trips
nobody — footing is never on the floor itself.

| Field | What it says |
|---|---|
| `underfoot` | how it takes a foot: `catch` (a toe on it) · `slick` (nothing to hold) · `''` (what its delivery does: glass) |
| `difficulty` | the care that clears it, `1` being a sober walk by day in shoes that fit. On a slick one, the difficulty for a foot that holds nothing; what the sole holds comes off it |
| `presence` | when it is there: `{ every: <game hours>, share }` — a schedule seeded from the place, the same for everybody — or `{ when: wet \| frozen }`, read off the floor. Absent it is neither armed nor perceived |

⭐⭐ **The step is decided, never rolled.** `FootingMixin` (`lib/ground/Footing.ts`, on `Creature`) answers
`stepClears(hazard, mode)`: care starts at 1 and loses for a loose shoe, a run, the dark, drink and a load, and
gains for a slow pace and for a hazard seen coming (`footing.*` dials). The step clears when care is at least the
difficulty. `soleAt(foot)` is the outermost shoe, else the foot's own integument; grip is a material's
(`SolidityMixin.grip`, dry and wet; `gripAgainst` the geometric mean of the pair) times the shoe's `tread`.
Only a body going under its own power steps: a rider, a swimmer and a body thrown through a way do not, and
what stands on a shelf is not underfoot. One step is one fall.

`takeFall` is the one fall, a trap's `trip` included: the hands let go, the body lies down, and the foot is
bruised or — at a run — turned (`sprain`). A body on more than two feet scrambles up.

⭐ **What somebody left.** A brittle thing breaks into its material's `brokenTemplate`; when that is a hazard
(`Shards`: sherds, broken glass) it remembers what it was and who let it fall (`ImpactSpec.by` → `leftBy`). A
bare foot is cut on it and a sole as hard as shoe leather or stout cloth turns it. The cut writes one `harm`
row, unconsented, whose `leftOn` says whether the floor was a kept one. ⛔ `placedBy` is `neverAuthored`: the
applier refuses a row that states it, `leftBy` takes only whoever is acting, and `setPlacedBy` only the trap
kit — nobody can be framed for a harm by a line of YAML.

⭐ **The launch world's footing** is light on purpose, and pinned beside the content
(`test-fixtures/src/launch/__tests__/footing.test.ts`): the lounge and Saxonberg list none. Market Street
lists one loose cobble and the wet stone, at `difficulty` 0.44 and 0.65, so that somebody sober who WALKS in
the shoes they were issued clears both in any light, the lamps out included; a run in the dark, or in drink,
may not. Dave's Bar lists a broken bottle (a quarter of the six-hour watches) and a spill (a third). Any shoe
turns the glass; it cuts a bare foot and is on nobody's record. Pieces with a `presence` are fixed in place:
nobody pockets what is only sometimes there. The commons' own rows are harder (a loose cobble is 0.7), for a
place that means it.

### Method surface + resolution

The outward `Hazard` interface: `isArmed` / `getHazardState` /
`getDelivery` / `setDelivery` / `getTrigger` / `getTraverseConsequence` /
`isGroundTriggered` / `getDropDestination` (accessors), `disarm()` (state
flip, armed → disarmed; no-op once sprung), and the interaction/resolution
methods. `spring()` is `protected` and sets `sprung` **first** (the
drop-reentrancy guard).

- **`resolveTraversal(mover, mode)`** — the mover entered this hazard's
  locus. Returns early if not armed or not a `traversal` trigger. The mover
  **avoids** it (`moverAvoids`) iff they've already discovered it
  (`PerceptionApi.hasDiscovered`), actively perceive it now
  (`PerceptionApi.perceives(mover, self, PerceptionApi.modeAttention(mode))`
  — this is where the care↔speed axis enters), or a ground hazard is cleared
  by their air/water medium (`clearedByMedium` → fly/swim over it). Else it
  springs: `spring()`, then `narrateSpring`, then `deliverHarm`, then
  `applyTraverseConsequence`.
- **`resolveInteract(actor)`** — the interact-touch trigger. Springs an
  armed `interact` hazard (spring → narrate → deliverHarm) but applies **no**
  traverse veto (you weren't moving; you touched it).
- **`disarmBy(actor)`** — defuse on behalf of `actor`: flip to `disarmed`
  and narrate. **The disarm *interaction* (state flip + narration) lives
  here on the mixin**, symmetric with `narrateSpring` — the command
  controller keeps only the command machinery (below). No-op once
  sprung/disarmed.

**`narrateSpring`** is the player-facing beat. `ConditionApi.inflict` is
**silent** (it only mutates body state), so without this a player walks into
a trap, takes the wound, and sees nothing. The victim gets the authored
`springMessage` if set, else a generic line ("Something gives way beneath
you — a hidden trap springs!"); witnesses always get a generic
"…springs a hidden trap." on the `act.deed` topic.

**`deliverHarm`** runs `ConditionApi.inflict(mover,
delivery.toInflictSpec(mover))` (the covering stack mitigates armor for
free), then, if the delivery carries a toxin and the mover is `Metabolic`,
`mover.introduceToxin(type, amount)` (the metabolism seam, below).

**`applyTraverseConsequence`** routes through the existing locomotion /
posture ladder, never a bespoke hazard-movement path:

- `pin` — a `HazardActivity` holds the mover's **`body`** slot for
  `hazard.pinSeconds` (a snare; the body-slot hold is the substrate's honest
  representation of being locked in place, the `Coup` precedent).
- `trip` — `mover.setPosture(Postures.Lie)` (knocked prone).
- `drop` — fall into the authored `dropDestination`, then take the fall
  blunt on landing (`hazard.dropFallEnergy`). See the caveat below.

## `HazardDelivery` — the delivery value-object

`lib/hazard/HazardDelivery.ts` is the pure `Channel × energy × site →
InflictSpec` producer (the `WeaponProfile` / `Construction` category — a
data carrier with one projection method, no Stuff, no state, deterministic).
Fields: `channel` (a materials-response `Channel` — a spike's `point`, a
scythe's `edge`, a deadfall's `blunt`, an electrified floor's `shock`),
`energy`, `siteSelector` (ordered `body.*` part keys), optional `toxin`
(`ToxinTag`), and the reserved `range`.

- **`resolveSite(mover)`** picks the first `siteSelector` entry the mover
  actually has (the glass alley's FOOT_SITES first-match scan, gated on
  `isVitals`); `null` for a non-woundable mover or a non-matching anatomy —
  the graceful "no cut" no-op (a non-biped over a foot-spike takes no wound).
- **`toInflictSpec(mover)`** returns the exact discriminated `InflictSpec`
  `ConditionApi.inflict` consumes: a `ShockInflictSpec` for `shock` (the
  `energy` scalar read as amperes, the current skips the covering fold — the
  circuit was already resolved by the [electricity](./electricity.md)
  substrate), else an `EnergyInflictSpec` for a mechanical channel (the
  covering stack resolves severity + type). `null` when no site resolves.
- **The `range` field — seam ADOPTED.** `'contact'` means the trap harms
  whoever physically meets it; **`'ranged'`** means the delivery crossed a
  band gap (a thrown flask, a dart from the far wall) and had already
  found its victim when it resolved. `resolveTraversal` therefore skips a
  ranged delivery: walking through where it landed is not what springs
  it. See [ranged.md](./ranged.md).

  *(A LINGERING residue that does harm the next person through is a real
  feature — it needs a lifetime/expiry model hazards do not have yet, and
  it defers with cover.)*
- `from()` / `toJSON()` round-trip the value-object through persistence
  capture (`HazardMixin.setDelivery` normalizes a raw seed object or an
  instance).

## `Hazard` + the trigger hook

**`Hazard = HazardMixin(Good)`** (`platform/thing/Hazard.ts`; the class
was the kernel `Trap` until thing-rows, after the
`Bandage = DressingMixin(Good)` / `Coin = StackableMixin(Good)` precedent
— a Thing plus its capability mixin). Because `Good` composes
`ConcealableMixin`, a `Hazard` is concealable out of the box. The water
pack's `RiverHazard` extends it.

⭐ **An authored trap is part of its place** (thing-rows D10): `Hazard`'s
class default is `fixedInPlace = true`, so `get` refuses a spike pit with
*"… is fixed in place."* ⭐ **A trap you set, you can take back**:
`TrapKit.armBy` unfixes the trap it sets (`setFixedInPlace(false)`)
beside stamping `placedBy`, so `get` reaches its own-trap branch — the
setter lifts it, and a stranger is told *it isn't yours, and it's live*.

**Traversal trigger** — from `Mobile.traverse` at the post-move `onEntered`
site (mode in hand), a `MixinApi.isHazard` scan over the entry's candidates
(the destination if it's a hazard host, its deployable hazard contents, or
the traversed `exit` itself) calls `hazard.resolveTraversal(mover, mode)` on
each. It fires on **walked/ridden/conveyed** entry only — teleport arrival
uses `autoSenseOnArrival`, a different path (the glass alley's `onEntered`
semantics, generalized). A `hazardSeen` set dedups the scan.

**Interact trigger** — `OpenController` calls `opened.resolveInteract(actor)`
when opening a container; a plain (non-hazard) chest is a no-op, an armed
`interact` hazard springs (the trapped-chest case).

**`HazardActivity`** (`lib/hazard/HazardActivity.ts`) is one
`DurativeActivity` with two registered types — `HAZARD_PIN_TYPE` (holds the
victim's `body` for `hazard.pinSeconds`) and `HAZARD_DISARM_TYPE` (holds the
disarmer's `hands` for `hazard.disarmSeconds`, barge-in-abortable so an
interrupted disarm defuses nothing). The semantics differ only in slot +
completion, so a single configurable activity avoids two near-identical
files.

**Player-placed traps + accountability (stealth & deployables build).** A
`HazardMixin` carries a durable `placedBy` field — empty (`''`) for an
authored/environmental hazard (a dungeon pit — no culpable placer), the
placer's `templatePath` when a player deployed it via `arm` (see
[stealth.md](./stealth.md)). When set, `deliverHarm` appends a single
`harm` row to the unified accountability ledger (`AccountabilityApi.record`,
co-located with the `inflict` chokepoint — the producer that knows the
consent: a snare is never agreed to), from which `crime` derives on a
non-consenting person. An authored trap (`placedBy === ''`) appends
nothing — an unlucky pit is not a crime. See
[accountability.md](./accountability.md).

## `disarm` — verb machinery on the controller, interaction on the object

`disarm <trap>` (`cmd/device/disarm.yaml` + `DisarmController`, the
**`device`** category = "operating a mechanism"). The controller keeps
**only** the command machinery: target resolution, the **found gate**
(`PerceptionApi.hasDiscovered` — you must perceive a trap to defuse it, so
`search`/`look` it first), the armed gate, the costed `HazardActivity`
(`HAZARD_DISARM_TYPE`, warming the `awareness` band so the completion reads
a live snapshot), and the disarmer's `awareness`-graded `ActSignature` deed.
The **interaction itself** — the state flip and the narration — is
`hazard.disarmBy(actor)` on the mixin.

## The `introduceToxin` metabolism seam

`MetabolicMixin.introduceToxin(type, amount)` (`lib/metabolism/Metabolic.ts`)
is the bloodstream seam a poisoned dart / needle uses — it injects a toxin
dose **directly onto the body burden, past digestion**. Unlike `ingest`,
there is no digestion pool + absorption curve: the dose lands immediately,
and the banded `Condition` then reads live off the burden
(reconcile-on-read), exactly as an eaten toxin's does. It is *how the dose
arrives*, not a new toxin model. See [metabolism.md](./metabolism.md).

## The `/stuff/thing/traps/` generics + the Sunken Delve demonstrator

The **trap taxonomy is authored data, not subclasses** — a spike pit, a
poisoned dart, and a pressure-blade are all one `Hazard` with different
`delivery` / `trigger` / `traverseConsequence` field combinations. Three
**generic trap objects** live in `/stuff/thing/traps/` (`spike-pit`, `step-dart`,
`pressure-blade`) and are cloned into rooms via `props`:

- **`spike-pit`** — `trigger: traversal`, `delivery: { channel: point }`,
  `traverseConsequence: drop` to an authored `pit-below`, `groundTriggered`
  (fly/swim clears). `concealment: hidden`.
- **`step-dart`** — `trigger: traversal`, `delivery: { channel: point,
  toxin: { type: venom } }`, no movement consequence. A puncture through the
  covering stack (a boot mitigates) plus a toxin dose past digestion.
- **`pressure-blade`** — `trigger: traversal`, `delivery: { channel: edge }`,
  `traverseConsequence: trip`.

The **demonstrator is the "Sunken Delve"** — a **sub-area of the
newbie-wilds locality** (`newbie-wilds/content/world/newbie-wilds/delve/`), its own
`CartesianZone`, hung off the newbie-wilds treeline by a **single ordinary
ground exit** (vestibule → trapped corridor → vault; the traps clone in via
`props`, plus a concealed shortcut `Exit` and a `hidden-cache` concealed
`Thing`). Every secret has an obvious alternative — the far room is reachable
by a plainly-visible path; traps wound/redirect but never hard-gate.

> **Not a `domain/traps` sphere.** The plan proposed a fresh `domain/traps`
> sphere; in review that was rejected — *"traps isn't a domain."* The
> generic trap *objects* are content-agnostic `/stuff/thing/traps/` generics; the
> *demonstrator* is content, homed under the newbie-wilds locality it
> belongs to.

The delve host was chosen the way [harm.md](./harm.md)'s GlassAlley failure
teaches: the treeline stands up via the char-gen spawn override, not a boot
cascade, and asserts no exit count, so an added exit pulls this sphere into
**no** standup/fast-travel test (the three ways GlassAlley broke — cross-
domain standup cascade, the exit-count assertion, the fast-travel cascade —
all avoided by construction; the delve composes no `FastTravelMixin` and
appears in no TPA manifest).

### The `dropDestination` placement-coupling caveat

The `drop` consequence's "below" is an **authored template-path redirect**,
not computed geometry — a designer names where down is. A fall is modeled as
a **containment move** to that location (`ContainmentApi.move`), *not* a
door-traverse, so it **never re-enters `Mobile.traverse`** and can't trigger
another trap on the way down. `sprung` is already set before the relocation
(the reentrancy guard), so even a trapped below-room can't re-fire *this*
hazard. The Sunken Delve's `pit-below` climbs back up, so a fall wounds and
delays but never strands. Left unset, a `drop` inflicts the fall blunt but
relocates no one.

## AppSettings dials

`hazard.pinSeconds`, `hazard.dropFallEnergy`, `hazard.disarmSeconds`. Per-
trap **wound energies** are authored content data (a trap's energy is
authored like a weapon's), **not** dials — only the global consequence
constants are dials. (The concealment/detection dials — including the
`awareness`-graded gate a trap resolves against — live in
[concealment.md](./concealment.md).)

## Deferred

- **Ranged / remote delivery** — the `HazardDelivery.range` reserved seam;
  the ranged build grafts distance onto the same spec for weapons *and*
  traps at once.
- **`proximity` / `timer` / `remote` triggers** — authored-representable
  descriptor values, unhandled.
- **Resettable / rearming traps + a trap crafting economy** — one-shot v1.
- **Alarm/signal traps** (effect = an NPC alert; wants the deferred
  detection/response wave), **area/gas traps** (the reserved ranged/AoE
  seam), and **magic traps** (the magic build).
- ~~**Migrating `GlassAlley` onto `HazardMixin`**~~ — ✅ moot. The class
  was retired unrowed by the base-class narrowing build rather than
  migrated: no row ever named it and none could (every real content host
  broke a standup or fast-travel invariant), so there was nothing to
  migrate. ⭐ The distinction it was kept for survives as **data, not a
  class** — an *obvious* underfoot hazard is always perceived and
  therefore always avoided, a *spottable* one resolves against the
  detection gate, and `HazardMixin` says which it is.

## Cross-references

- [concealment.md](./concealment.md) — the detection gate a trap resolves
  against; `search`/`disarm`, the `awareness` Discipline, the care↔speed
  axis.
- [harm.md](./harm.md) — `ConditionApi.inflict`, the covering stack, and
  the `GlassAlley` one-off this substrate generalized (since retired).
- [materials-response.md](./materials-response.md) — `Channel`, the
  `InflictSpec` shapes, the covering-stack mitigation.
- [metabolism.md](./metabolism.md) — `introduceToxin`, the bloodstream seam.
- [electricity.md](./electricity.md) — the `shock` channel a hazard can
  deliver.
- [locomotion.md](./locomotion.md) — the traverse seam the trigger fires at;
  the `sneak`/`run` care↔speed modes.
- [activity.md](./activity.md) — `HazardActivity` (pin / disarm) and
  `SearchActivity`.

---

## ⭐⭐ Venom rides the WOUND (apiculture W1, 2026-09-30)

`HazardMixin.deliverHarm` injected a delivery's toxin **unconditionally**:
whenever one was authored and the mover was metabolic, the dose landed —
even when the covering stack had fully attenuated the blow, and even when
`toInflictSpec` had answered `null` because the mover has no body part
the delivery's `siteSelector` names. The shipped step-dart's own text says
*"a boot mitigates"*; for the venom it did not.

The dose is now gated on `InflictOutcome.afflicted`, which is true iff the
target was a wound-able body and the trauma was actually afflicted. So a
covering the channel cannot breach, a missing site, and a body veto each
refuse the dose as well as the wound.

⭐ A colony of bees applies the same rule from the same value object
without composing `HazardMixin` at all — it builds a `HazardDelivery`,
calls `ConditionApi.inflict`, and doses only on `afflicted`. That is what
makes a veil work: cloth over the place bees go for, resolved by the
shipped covering stack, with no mitigation table anywhere. See
[apiculture.md § The sting](./apiculture.md).

⚠ Calibrating it surfaced an honest limit worth knowing: **steel plate
does not turn a `point` channel** at low energy (a spike punches through
plate at severity 0.35), and `CLOTH_PROFILE` is poor/poor/poor — no cloth
resists a point at all. The dart's "a boot mitigates" is therefore true of
some coverings and not others, which is the materials grid being right
rather than a defect.

## River build (2026-10-21)

A hazard with a **side and an approach** (`RiverHazard`, water pack): a
strainer or hydraulic catches a body by how it comes at it (passive,
feet-first, swimming), through `resolveProximity`; `applyPin` holds it until
`pull <person>` frees it or the hold lapses and the river carries them on.
