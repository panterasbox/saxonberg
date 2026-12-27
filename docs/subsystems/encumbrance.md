# Encumbrance

The encumbrance subsystem answers three questions about a body that
carries things: **how much is it bearing**, **how much can it bear**, and
**what happens when it bears too much**. It is the first *driver* built on
the vitals substrate — the first system that reads vital state
(`endurance`, the condition band) and pushes consequences back into the
world (a lift declines, a climb is vetoed, endurance drains).

The whole gauge is **derived-on-read** — nothing is stored. A bearer's
burden and capacity are recomputed every call from its contents, its worn
/ held items, its body mass, and its physiology.

## The gauge — `LoadBearingMixin`

⭐ The water's question — displacement and net buoyancy — is
`BuoyantMixin`'s (`lib/encumbrance/Buoyant.ts`, carved off at
controllers-are-io D6; `LoadBearing` reads its `NEUTRAL_DENSITY_KG_M3`).
The burden stays here. Both compose on `Creature`.

`lib/encumbrance/LoadBearing.ts` is the single home for the capability:
the gauge, the consequence helpers, the recursive tree-walk (a private
module function), and the engine dials (`LOAD_BEARING_DEFAULTS`, a
top-of-file `const` — the `Vitals` precedent, not a separate Api or a
registry). There is **no `EncumbranceApi`**.

`LoadBearingMixin` **declares and runtime-enforces** its composition
requirement: a load-bearer is `Container + Slotted + Tangible + Reserved +
Vitals`. It reads all five, so it composes **outer** of all of them in the
`Creature` stack (the same placement logic as `Vitals` outer of
`Reserved`). Today only `Creature` assembles the prerequisites, but the
door is open — a future non-`Creature` bearer composes the mixin, not the
class tree. Drivers narrow on `MixinApi.isLoadBearing(actor)` and call the
surface directly:

| Method | Meaning |
|---|---|
| `getBorneBurden(rho?): Quantity<'kg'>` | the weighted weight currently borne; given a fluid density `rho`, each item counts at `mass × (1 − ρ/ρ_item)` — what the water does not hold up (clamped ≥ 0) |
| `getCarryCapacity(): Quantity<'kg'>` | what the body can comfortably carry |
| `getStrainCeiling(): Quantity<'kg'>` | the absolute lift cap (`capacity × OVERLOAD_FACTOR`) |
| `getLoadRatio(rho?): number` | `burden / capacity` (dimensionless), in that fluid when `rho` is given |
| `wouldExceedCeiling(candidate): boolean` | the lift-gate predicate |
| `burdenBand(): BurdenBand` | the load as a band — `none · light · fair · laden · heavy · over`, cut on the gauge's own dials; words are the reader's: `burdenWords()` gives `i` its sentence, `score`'s glance a short word (*light load* … *more than you can bear*) |

⚠ `drainForTraversal()` is gone (nutrition-and-fitness W1): the loaded
traverse is one **exertion** now — `ExertingMixin.exertTraverse(mode)`
raises the walk's power by `1 + loadPowerPerRatio × (ratio −
LIGHT_LOAD_FLOOR)`, and the body debits the excess. Same felt cost at the
seed, one producer. And `getCarryCapacity` gains a **lean margin** (`×
0.6 + 0.8 × lean/100`, 1.0 at the seed) — the strength read the tape, the
water and the lift gate all share. See `lib/exertion/Exerting.ts`.

**Why there is no `PorterMixin`** (graduated from the encumbrance slate,
2026-09). *Another bearer* — a pack mule, a hired porter — is not a term
of the gauge. The bearer is any Creature; load routes onto its own gauge;
whether it is driven by a player, a brain, or nothing is invisible to
encumbrance, and a mule is just a Creature with a small capacity. The
porter who sets the crate down and refuses the last hill is a **brain**
deciding to drop load — behavior, not encumbrance. The only genuinely
new sliver is the **handoff**, and even that splits into two existing
primitives: the *transfer* is containment onto the other bearer, the
*come along* is following or leading. Nothing encumbrance-specific.

### Borne burden — the weighted tree-walk

`getBorneBurden` walks **both** carried stores and sums a weighted
contribution per item. Every content of a body is honest since the carrying
flip (size and carrying W7 — [carrying.md](./carrying.md)): it is a slot
occupant (held or worn) or it is **placed** on a worn host (a key in a
pocket, a pouch hung from the belt) or inside one of those. So the walk is:

- **Slot occupants first** (`Slotted.getAllOccupants()`) — held and worn
  things, each at its slot's coupling.
- **Then the body's other contents** (`Container.contents`) — the placed
  things, at the worn floor `1.0`. A thing already counted as a slot
  occupant is skipped by the `visited` set.

Two coupling factors shape the sum:

- **Transmission** — a running *product* of every enclosing
  `Vessel.transmissionFactor` (default `1.0`) down to an item. A bag of
  holding (`transmissionFactor ≈ 0.05`) multiplies its whole subtree
  toward zero. Only a `Vessel` attenuates (it owns the field); a
  non-`Vessel` container passes weight through at `1.0`.
- **Placement** — a per-attachment surcharge fixed at the top-level
  attach point and carried down the subtree unchanged. A **hand** slot
  (`Attired.handSlots()` — a slot whose body part serves manipulation)
  couples at `HELD_SURCHARGE` (1.25); every other slot, and everything
  placed on a worn host, at the `1.0` floor. A backpack worn on the back
  applies the worn floor to itself *and* its contents; a chest held in the
  hands applies the held surcharge to both.

⭐ **Slots before the rest.** A worn or held thing is in the contents too;
when the contents pass went first it reached a worn coat before its slot
did and charged it the held surcharge. A **held** load is also multiplied
by its **awkwardness**, `LoadBearing.awkwardnessOf`: `1 + AWKWARD_LENGTH ×
max(0, longest/stature − 1) + AWKWARD_BULK × volume/bodyVolume`
(`LOAD_BEARING_DEFAULTS` in `lib/encumbrance/LoadBearing.ts` — the gauge's,
since W8) — a 3 m pole costs more to
carry than its mass, and a pole the same mass strapped to a pack does not.

⭐ **Weight is mass × the place's gravity**: the total (and the lift
gate's prospective walk) is scaled by `gravityNow() / 9.81` of the
bearer's enclosing place — a pack weighs nothing at zero g and 38 % of
itself on Mars, and keeps its mass, its size and the hands it takes. The
water's buoyancy (`rho`) is applied per item as before.

Safety: a `visited` set (by `stuffId`) plus `MAX_DEPTH` guard against
cycles and pathological nesting — containment is a DAG via the move
chokepoint, but the walk does not assume it. The same item appearing in
both stores is counted once. The walk reads only the method surface
(`getMass` / `getContents` / `getAllOccupants` / `getSlotSpec` /
`getTransmissionFactor`), never fields.

> ⚠ **Footgun.** Borne burden and true mass share the *same*
> `Quantity<'kg'>` type — burden is a **load-equivalent** ("what mass,
> borne ideally, would tax me the same"), not a physical weight, but
> nothing in the type stops a call site from adding a real mass to a
> burden. They're the same dimension but semantically distinct: mass is
> what a scale reads, burden is what the gauge accumulates. A discipline
> note, not worth a branded type.

#### Held, worn, placed — the loose-carry model retired

Until the carrying flip (2026-11-12), `get` claimed no hand: a thing picked
up sat *loose* in the body's contents and paid the held surcharge under the
name `LOOSE_CARRY_SURCHARGE`. That model is gone. Every way onto a body is
`ContainmentApi.move(item, body)`: the body places it (`Creature.arrivalFor`
admits nothing loose; a carrier's puts it in a hand, a pocket or on a hook)
and a carrier routes the rest into a worn or carried bag, else sets it down
at its feet — so nothing is ever loose on a body to be charged
([carrying.md](./carrying.md)). The surcharge kept its number and took its honest name,
`HELD_SURCHARGE`, and it is paid only by what a hand holds. A worn `Pack` is
still strictly better than carrying the same load in your arms: the
contents drop from the held surcharge to the worn floor, and the hands stay
free.

The lift gate (`wouldExceedCeiling`) prices a candidate at the held
surcharge — the worst place it could land.

### Carry capacity — physiology-derived

There is **no general strength stat**, and none is coming — the vitals
build deliberately omitted scalar STR/CON. Carry capacity is **derived,
encumbrance-specific**, from physical properties of the body (and, when
an augment-capacity term lands, its augmentations), and this is
deliberate: it reads physiology directly for one purpose and does **not**
wait on the deferred general stat system
([capability-magic-slate](../slates/engine/capability-magic-slate.md)).
One consequence: capacity barely moves over a character's lifespan — the
fun has to come from the interaction library (coupling, placement,
haulage), not from growing the number.

```
capacity = bodyMass × CAPACITY_FRACTION × conditionBandMargin × enduranceMargin
ceiling  = capacity × OVERLOAD_FACTOR
```

- **`bodyMass`** is the bearer's `getMass()`, seeded from
  `BodyPlan.baseMass` (see below).
- **`conditionBandMargin`** maps the derived `getConditionBand()`
  (`healthy → 1.0`, down through `critical`) to a multiplier ≤ 1.0 —
  injury lowers what a body can bear.
- **`enduranceMargin`** is the **spiral** term: the `endurance` reserve's
  `current/capacity` fraction maps to `[ENDURANCE_FLOOR, 1.0]`. Low
  endurance shaves capacity — and over-capacity loads drain endurance —
  but never to zero (the floor is "exhausted", not "can't lift a feather").

Both margins pull capacity *down* off the body-mass baseline. Environmental
margins (spo2) are deferred — nothing drives them off baseline yet
(gravity scales the burden, not the capacity: size and carrying W4).

## Body mass — `Species.getBaseMass()` + `Creature.getMass()`

`BodyPlan` carries an authored `baseMass` (plain kg number) and, since
the textiles build, a sibling `baseStature` (m). A `Creature` seeds its
`getMass()` lazily, the first time mass is read: `Creature.getMass()`
returns an explicitly-authored mass unchanged (the deviation wins), else
adopts the species' mass at its age by the square of its own height against
the kind's mean ([race.md](./race.md) § *Size*), else stays at `0` (sessile / no plan —
graceful, no throw). The "is mass still 0?" check is the idempotency
guard; there is no persistent "seeded" flag.

> ⚠⚠ **The resolution is one layer deeper than it was.** It reads
> **`Species.getBaseMass()`**, which resolves *own → plan → 0* —
> **not** `bodyPlan.getBaseMass()` directly.
>
> Before that, no species overrode `biped`'s 70 kg, so all ten playable
> species massed the same: a halfling and a dragonborn carried the same
> weight, punched with the same energy, ate the same, and cooled at the
> same rate. Fit cannot key on a constant, which is what forced the fix.
>
> ⭐ **Three production reads changed and only three** —
> `Creature.seedMassFromBodyPlan`, combat's mass-scaled fist, and the
> natural-attack `largeBody` threshold. Everything else (capacity here,
> metabolism's basal drain, `Thermal.getTau`) reads
> `Creature.getMass()` and inherited it for free. That is the point of
> the one accessor: lineage will later vary mass on the **individual**
> without either layer changing.

The seed runs at read-time rather than from a post-hydrate hook because the
`onCreate` chain is not uniformly threaded below `CommandGiver`
(`Avatar.onCreate` does not `super`-call), so a `getMass()` override is
the one seam that makes mass honest for *every* reader of *every* Creature
subclass.

> `baseMass` is a **shared body-size signal**, not encumbrance-private.
> Metabolism reads it for basal drain and thermal for the body's thermal
> mass; `BodyPlan` has since gained the sibling `thermalStrategy` field
> (endotherm / ectotherm) the thermal build added.

## `Vessel` — the container-object

A bag, box, chest, cart, and ship are one category — *a `Thing` that holds
things* — at different **scales**; carry / drag / ride / can't-budge is
emergent from mass vs. capacity, never a type flag. `Vessel` is **already
`Tangible`**, so a carriable container works mechanically today. This build
added:

- **`transmissionFactor`** (field, default `1.0`, validated `0..1`) — the
  attenuation the burden walk reads. A bag of holding sets it low.
- **`Adornable` narrowed off the `Vessel` base onto `ExitableVessel`.**
  Fixtures (`getFixtures()`) were needed then only by the Door →
  `BoundaryAnchor` retrofit (retired with the anchors by the boundary
  build, 2026-11), an `ExitableVessel` concern. Every fixture
  consumer already narrows on `MixinApi.isAdornable`, so a bare `Vessel`
  being `!isAdornable` is observably identical to the old
  Adornable-with-empty-fixtures state.

The deferred per-item refinement — a hip-belt frame pack that couples
*better* than a bare worn slot — rides on the **item** (like
`transmissionFactor`), never on `SlotSpec`.

## The consequence ladder

Encumbrance is an **actor-experience** concern, not a physics-of-
containment concern. The raw move / containment substrate
(`Mobile.traverse`, `ContainmentApi.move` / `place`, `forceMove`) carries
**zero** encumbrance code — a dev or script moving a 200 kg anvil onto a
sparrow Just Works, no block, no drain. The consequences live in the layers
that own the actor experience:

- **Lift gate** → `GetController.pickUpOperand`. Before the move, if the
  giver `isLoadBearing` and `wouldExceedCeiling(operand)`, decline
  diegetically — a `controller-rejected` note (`reason:
  'too-heavy-to-lift'`) + a scene line ("you strain, but it doesn't
  budge"). The item is skipped (a `get all` still picks up lighter items).
  An item over *capacity* but under the *ceiling* still lifts — the body
  is now overloaded (locomotion-gated, drains on traverse), but the lift
  succeeds.
- **Locomotion veto** → `LocomotionApi.canTraverseExit`
  (`#checkEnablementScope`), *alongside* the existing capability check. An
  overloaded body (`getLoadRatio() ≥ HEAVY_LOAD_THRESHOLD`) is refused
  climb / swim / fly with `gate: 'encumbrance'`. Walk has no enablement
  mixin, so it is never gated — load taxes endurance, not pace, and gates
  *modes* (movement-speed effects are a non-goal). **Open seam:** the veto
  could relocate to `ExitableMixin` / the boundary; the predicate moves
  unchanged.

  ⭐ **In the water** (underwater build): a mode whose medium is water reads
  the **in-water** ratio (`getLoadRatio(ρ_water)`) — a diver's air bags
  lift, a belt still pulls — and the veto refuses only the way **up**.
  Weight sinks you; it never refuses going in or going down (the browser
  walk found a weighted diver refused `descend` and a diver in the
  hard-hat suit unable to enter the water at all). Rising is refused by
  the column's own `canRise` as well. See
  [underwater.md](./underwater.md).
- **Traversal drain** → `LocomotionApi.engageAround`, which
  the act (`LocomotionApi.go`) runs every self-powered crossing inside, after the
  crossing *happened* — as `actor.exertTraverse(mode)` on `ExertingMixin`
  (the load raises the traverse's power; the body debits the excess). A
  loaded body tires whatever initiated the step (player command, NPC
  brain, follow/lead automation, a `Journey` leg). A carried rider
  (the bare `Mobile.traverse`, the vehicle's ripple — no act), a
  passthrough rider (its mount acts instead) and `forceMove` never reach it — the walked-vs-rode
  exclusion is **structural, not a coded check**. Light
  loads (ratio ≤ `LIGHT_LOAD_FLOOR`) cost nothing.

`Mobile.traverse` and `LocomotionControllerBase` are **not** modified — any
edit to `Mobile.traverse` for encumbrance is a red flag (it would re-couple
the primitive and force walked-vs-rode / skip-forced checks into it).

### Recovery is deferred (v1 drain is one-way)

Endurance **recovery** is a metabolism concern, not an encumbrance one:
encumbrance *drains* a reserve; how a reserve *replenishes* is metabolism
(the convergence of rest + fuel + fatigue clearance). So v1 ships **one-way,
gentle** drain — a body that hauls over-capacity loads loses endurance and
stays diminished until the metabolism build closes the loop with **coupled
recovery** (endurance refilling by burning satiation + hydration,
posture-gated by a rest-quality factor on the furniture, on the in-session
metabolic clock). The `endurance.floorEffect = 'collapse'` likewise stays
**unconsumed** here — metabolism's exhaustion cascade is its designed
driver.

## Observability

The gauge surfaces through the existing `subscribableFields` projection
(the `Tangible.mass` precedent) — the live-query / inspection substrate
reads `borneBurden` / `carryCapacity` (`{ value, unit: 'kg' }`) and
`loadRatio` (number) off any bearer. These are derived reads, no event
wiring in v1.

## Engine dials — `LOAD_BEARING_DEFAULTS`

Numeric tuning is a non-goal this build, so the dials are named, greppable,
and retunable in one record at the top of `LoadBearing.ts`:
`CAPACITY_FRACTION`, `OVERLOAD_FACTOR`, `HEAVY_LOAD_THRESHOLD`,
`HELD_SURCHARGE`, `LIGHT_LOAD_FLOOR`, `DRAIN_PER_TRAVERSAL`,
`ENDURANCE_FLOOR`, the `CONDITION_BAND_MARGIN` table, and `MAX_DEPTH`. They
live in the capability's own module; **GameConfig is the eventual home**
when it lands.
The textiles build added **`TIGHT_FIT_SURCHARGE`** (0.5, overridable by
the `textilesFitTightnessBurden` app setting): extra placement coupling
per unit of a worn garment's `tightness` — clothes cut for a smaller body
bind, and binding is a real load on a body that has to move in them; a
garment cut for you, or cut generous, adds nothing
([textiles.md](./textiles.md) — fit as two numbers and a stamp).

## Demo content

Real templates, each exercising one axis (three under
`generic-objects/content/stuff/thing/gear/`):

- **`backpack`** (`/lib/equipment/Pack`, a wearable `Vessel`) — placement
  coupling: a stowed load counts at the worn floor, hands free.
- **`bag-of-holding`** (a plain `Vessel`, `transmissionFactor: 0.05`) —
  transmission: 100 kg of cargo barely registers.
- **the goods yards' anvil** (`/world/terminus/city/goods-yards/thing/anvil`, a
  smithy anvil at 200 kg, extending `/trade/smithing/thing/anvil`) — the
  lift gate: over the strain ceiling, `get anvil` declines. (The commons
  `gear/anvil` row it replaced was retired by the thing-rows build.)
- **`handcart`** (`/platform/thing/Cart`, a `Haulable` `Vessel`,
  `draftFactor: 0.04`) — the draft term: 300 kg of cargo hitched behind
  you costs ~9 effective kg.

`biped.yaml` authors `baseMass: 70` and `baseStature: 1.75` (a human-ish
body) — the defaults every species that authors none inherits. The ten
playable species all override; see [race.md](./race.md) § *Size*.

## Haulage — the cart (the draft term)

A **cart** is a wheeled `Vessel` you hitch and pull. It is the encumbrance
consumer the `Vessel` section anticipated (*carry / drag / cart /
can't-budge emergent from mass vs. capacity*) and the "cart hinge" the
slate deferred. The relationship, the verbs, and the tow live in
[conveyance.md § Haulage](./conveyance.md#haulage--pulling-a-cart); the
**encumbrance side is one term**.

Cargo loaded into a cart lives in the *cart's* container, which the burden
walk never visits — so offloading onto a cart removes the weight **for
free**. The only cost is moving the cart itself, modeled as the
pushing-side analog of `transmissionFactor`:

```
draftLoad = (cartSelfMass + cartEffectiveContents) × draftFactor
```

`draftFactor` (`0..1`, on `HaulableMixin`) is the rolling-resistance ×
mechanical-advantage coupling — wheels turn carry-weight into a small
push-weight (a four-wheel cart ~0.03; a dragged sledge ~0.35; carried in
arms 1.0). `cartEffectiveContents` runs the cart's contents through the
**same** weighted walk (a bag of holding inside a cart still weighs ~0).

While a bearer is hitched, `getBorneBurden` adds `draftLoad` as **one
extra term** (read dynamically via `MixinApi.isHauling` so the `Creature`
base carries no haulage dependency — a non-hauler bearer skips it). The
**entire consequence ladder then reuses unchanged**: the draft raises
`getLoadRatio`, gates climb/swim/fly, and drains endurance on
traverse — though a well-wheeled cart's draft usually sits under
`LIGHT_LOAD_FLOOR`, so hauling it costs no endurance (only a sledge /
overload / bad coupling taxes you). Two **move-time gates** (in
`LocomotionApi.canTraverseExit`, the veto layer allowed to read
encumbrance — *not* the raw move) are haulage-specific: **terrain** (the
cart's `wheeled` passage vs the exit) and **breakaway** (`draftLoad` over
the strain ceiling → "won't budge"; the ceiling is endurance-shaved, so a
tiring hauler can hit it). See
[conveyance.md § Haulage](./conveyance.md#haulage--pulling-a-cart) and
[locomotion.md](./locomotion.md).

## Deferred tails

- **Recovery + survival ticks + the `collapse` cascade** → the
  **metabolism** build (slate written; the seam above is concrete).
- **The spo2 capacity-margin** → the **respiration** build (slate written).
- **Cart / conveyance carry handoff** — **shipped** (the draft term
  above; the relationship in [conveyance.md § Haulage](./conveyance.md#haulage--pulling-a-cart)).
- **Tissue-derived mass,
  augment-conferred capacity, numeric tuning, the per-item placement
  refinement (a frame pack beating the worn floor)** — genuinely undriven;
  land when a consumer appears.

## History

- **Size and carrying (2026-11-12, `39d4ba23e..50f562ed4`).** The v1
  loose-carry model retired: nothing sits loose on a body, `held` is a hand
  slot everywhere, `LOOSE_CARRY_SURCHARGE` became `HELD_SURCHARGE` and
  is paid by hand slots only (× the load's awkwardness); the walk reads
  slots before the placed contents; weight is mass × `gravityNow() / 9.81`
  of the bearer's place. `burdenWords()` gives `query --ledger me:i` (`i`) its line. See
  [carrying.md](./carrying.md) and [size.md](./size.md).
