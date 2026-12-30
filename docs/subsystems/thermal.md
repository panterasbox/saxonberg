# Thermal

The third vitals **driver**: a generic `Thermal` heat-exchange
capability (lazy Newton's-cooling-on-read) that drives object
temperature everywhere — algor mortis on a corpse, a thermos that holds
coffee hot, a campfire that burns down to embers — and, layered over it,
Option-C thermoregulation that finally **drives** `coreTemperature` on
the living body.

Source: `lib/thermal/` (`Thermal.ts`, `ThermalRegulation.ts`); content
in `platform/thing/` (`Flask.ts`, `Campfire.ts`, `Receptacle.ts`). Mirrors
`MetabolicMixin` beat-for-beat — read [metabolism.md](./metabolism.md)
alongside this.

## The two layers

| Layer | Mixin | Drives | On |
|---|---|---|---|
| Generic capability | `ThermalMixin` | a bulk `getTemperature()` | any Tangible+Containable Stuff (thermos, corpse, campfire, body) |
| Living regulation | `ThermalRegulationMixin` | `coreTemperature` (Vitals) | every `Creature` (composes over `ThermalMixin`) |

⭐ **Food is a Thermal host, and that is not decoration.** `Prop` and
`Provision` — the classes every food row in the library is over — compose
`ThermalMixin` since the cooking build, because the spoilage gauge asks
its host what temperature it is. A cold larder and a warm windowsill are
then different answers to the same question, for free, and preservation
becomes a subject rather than a flag. Thermal is reconcile-on-read and
costs nothing until something reads it, so the anvil and the toilet carry
it unharmed. See [spoilage.md](./spoilage.md).

A bare `Thermal` object drifts toward ambient. The regulation layer
defends a setpoint by spending metabolism's reserves; when it fails (out
of fuel, an ectotherm, a corpse) the body falls back to the passive
`ThermalMixin` drift.

## `ThermalMixin` — the generic capability

Lazy reconcile-on-read mirroring metabolism: a stamped temperature
(`stampedTemperatureK`) + a game-time stamp (`thermalClockStamp`), a
`WorldClockApi.getNow()` now-source that returns `null` (idle) when no
clock is bootstrapped, a first-touch seed, a linkdead freeze (the far-past
absence guard was retired by sleep D14), and the `_thermalReconciling`
reentry guard.

- **`getTemperature(): Quantity<'K'>` is SYNC.** It reconciles against
  the **cached** ambient (`lastAmbientK`) with the closed-form Newton's
  step `T(now) = ambient + (T0 − ambient)·e^(−Δt/τ)` — no biome call on
  the read path. Exact for a piecewise-constant ambient, so no
  sub-stepping.
- **`restamp(): Promise<void>` is async** — the one `await` in the model.
  It freezes the current temperature under the *old* `lastAmbientK`,
  resolves the new scope's ambient (`BiomeApi.resolveTemperatureFor`),
  and re-anchors. Every ambient discontinuity fires it.
- `getSurfaceTemperature()` blends core↔ambient by the medium exposure —
  a sealed, high-R vessel reads ~ambient though its contents scald (the
  surface-vs-contents sensory gate); a bare object reads ~its own core.
- `getContentsTemperature()` is the held-fluid temperature (= the
  object's own temperature for a vessel whose Thermal IS its contents).

### Cached-ambient (the load-bearing decision)

`getTemperature()` reads `lastAmbientK`, never the async biome chain.
This keeps the read sync — critical because the body's `getVitalSign`
override (below) would otherwise force the *entire* vitals read surface
async. The cache is refreshed only at **re-stamp events**; correctness
rests on every ambient change firing one:

1. **Containment move** — `ThermalMixin.onMoved` (the witness
   `ContainmentApi.move` fires on every mover) calls `restamp()`. This is
   the one event thermal listens to (the genuine divergence from
   metabolism's pure-lazy model — a sync read can't lazily re-resolve, so
   a move that didn't re-stamp would drift toward a stale ambient
   forever).
2. **In-place ambient shift** — `AtmosphericMixin.setTemperature` fans
   out `restamp()` over the scope's Thermal contents.
3. **Seal toggle** / **bulk transfer** — see the thermos.
4. **A furnace's lit state changes** — `BurnerMixin.restampHeated()`
   fans out over the furnace's **heat scope** from `_setLit()` and from
   the burnout branch of `reconcileFurnaceFuel()`. The same shape as (2).

### ⭐⭐ The furnace couple — a heat source that HOLDS you outranks the biome

`restamp()` asks `heatSourceK()` before it walks the biome chain: if the
host's container is a lit, fuelled `Furnace`, or the host **rests on**
one, that furnace's `getHeldTemperatureK()` **is** the ambient.

The couple is read here, on the body being heated, rather than added as
a furnace term to `BiomeLogic` — because `resolveTemperatureFor` walks
`Atmospheric` ancestors and a `Furnace` deliberately is not one: **a lit
forge must not warm the room it stands in.** The distinction the couple
preserves is exactly that one — *inside the fire* is not *near the
fire*, and near-the-fire already has its own mechanism
(`Furnace.heatContents`, a radiant walk over the furnace's room
SIBLINGS, for Meltables only).

⭐ **The firebox stays pinned; what climbs is what is in it.**
`BurnerMixin.getTemperature()` is unchanged — a lit furnace is hot
instantly, with no warm-up. The body inside drifts toward that held
temperature over **its own** `τ = R·C`, so a loaf takes loaf-time and a
pot of water takes pot-time, and `reconcilePhase` still pins boiling
water at 373 K inside a 500 K oven. An oven's own thermal mass is a
deferred seam, not an omission.

`Oven` composes **both** `ContainerMixin` and `PlacingMixin` (a range is
a firebox you put a loaf in *and* a plate you stand a pot on — the
shipped kitchen-range row's prose already said so) — the `Placing` is its
`Hob`'s, which `Hearth` shares; `Brazier` and `Campfire` compose
`PlacingMixin`. `Firebox` and `Kiln` compose neither: a forge is not a
chamber, and its Meltable path is the radiant one.

> ⚠⚠ **A stepped driver is not reconstructible from two endpoint
> samples** (2026-09-30). A coolbox that loses power warms on a Newton
> curve, but two samples of 4 °C are equally consistent with *nothing
> happened* and with *six hours at ambient* — and every gauge that reads
> this host's temperature integrates on that reading. ✅ **BUILT**
> (2026-10-01) — see *The trajectory contract* below: a publisher keeps a
> breakpoint ring and dependents integrate over the reconstructed curve.
> [uncertainty.md § The second abstraction law](../uncertainty.md) has the
> rule; `reconcile-chains-slate` graduated into this doc.

### ⭐⭐ The trajectory contract — a body drifts toward a MOVING ambient

Built by the cold-storage build (2026-10-01), graduating
`reconcile-chains-slate`. The rule
([uncertainty.md § The second abstraction law](../uncertainty.md)):
reconcile-on-read is exact only when the driver's trajectory is
reconstructible. A gauge that sampled its driver's END value and spread it
over an unobserved gap guessed — and the guess depended on *when you
looked*. A coolbox that lost power, warmed, and re-cooled read *nothing
happened* if sampled cold and *insta-spoiled* if sampled mid-outage, from
one history.

The fix is one primitive, `lib/Trajectory.ts`:

- **`Piecewise`** — a trajectory as ordered exponential-relaxation
  `Stretch`es. `integrate(f, subSteps)` (Simpson, `ThermalDose`'s
  integrator lifted), `samples(subSteps)` (midpoint, for a closed-form
  gauge to fold over), `at(t)`.
- **`TrajectoryLog`** — a publisher's bounded **ring** of breakpoints
  `(atS, value, target, tau)`; `window(fromS, toS)` reconstructs the curve
  over any window inside the ring's horizon. ⚠ A ring, not one field — a
  scope read by many bodies at *different* stamps needs each body's curve
  from its own stamp (plan F2). The ring is runtime state; a reboot loses
  the history and re-seeds a flat segment.

**Publishers** implement `TemperatureTrajectory.temperatureTrajectory(fromS,
toS)`: `ThermalMixin` (a body's own temperature, ring `thermalLog`) and
`AtmosphericMixin` (a scope's air, ring `envelopeLog`). **Dependents** ask
their publisher for `[myStamp, now]` and integrate — no push, no fan-out;
two gauges on one host may hold different stamps and both are exact within
the horizon. `ThermalMixin.reconcileThermal` is itself a dependent: it
drifts toward the scope's MOVING air via the two-exponential closed form
`driftTowardMoving` (per `Stretch` the ambient is one decay, so the body's
response is exact). A lit furnace / shut coolbox is still a constant
stretch — *what holds you outranks the room* unchanged. ⚠ The pull side
reads a scope's trajectory **only when its envelope applies**; an authored
`_temperature` or no-envelope scope is owned by the push side (`restamp` →
the full biome chain into `lastAmbientK`), exactly as the scalar pull did.

The census-ratchet `lint:reconcile-chains` holds the line: a new
`reconcile*` that samples `getTemperature()` / `hostTemperatureK` /
`getOwnTemperatureK` over its gap without reading a trajectory (or a
`@samples` marker) fails the gate. ⚠ The far-past absence guard below is
**retired** (sleep D14) — every body integrates its whole gap; it was
**narrowed to `ThermalRegulation` hosts** — a living body drops a long gap
(a logout), but dead matter integrates its absence, which is what makes a
fridge losing power for a week spoil its contents.

### ⭐⭐⭐ Kinetics — a body carries what heat and time did to it (ceramics M1)

Firing is ONE rule, and it lives here — and since 2026-10-28 it is the
same rule as staling and inversion: the ceramics build's heat transitions
and the sugar build's kinetics folded into ONE evaluator,
`lib/material/Kinetics.ts` (`KineticChange`), read off the material row's
`kinetics:` list. `ThermalMixin` keeps one persistent runtime record,
`kineticRecord: KineticRecordData | null` (plain data; the arithmetic over
it — progress, the dose-weighted atmosphere, the mass factor, the grade a
table lowers to, the credits — is the `KineticRecord` value class in
`lib/material/KineticRecord.ts`, B105; Thermal keeps the driver and the
consequences on the host), and one private
`reconcileKineticRecord()` called at the end of `reconcileThermal()` — after
the phase pass, outside the reentry guard, under its own guard. It is
**inert** (one material lookup that answers no) unless the body's material
declares `kinetics`; a plate on a shelf never keeps a record, and a cold
lump of limestone keeps none until it has been hot. `KineticMixin` retired
into it: the change needs the good's own temperature trajectory, which is
this mixin's, so the record is too.

A change's **rate law** is one of two (`rate:` on the row):

- **a dose to completion** — `rate: { referenceK, zK, fullDoseS }`, the
  firing law below; it accrues only while the body is near its reference
  heat (`referenceK − 3·zK`), and integrates from the body's own history;
- **a point curve** — `rate: [[K, perHour]…]` with an `order` (0
  accumulates, 1 turns what is left), negative for a reversal held at
  `floor`; it runs at every temperature, and its clock starts at the good's
  first read (staling and inversion — see
  [spoilage.md](./spoilage.md#kinetics--what-a-substance-does-by-itself-over-time)).

Everything else is either law's to use: a `ladder`, `grade` bands lost by
extent (from the grade the clock started at), `words`/`senses` that `look`
reads (the `ThermalMixin` markup augmenter), `massRetained`, `volatiles`,
`scorchAboveK`/`scorched`, `agent`/`over` (a dose law's), `vapor`,
`discipline`. A rung's material is a rung on a `ladder` — there is no
top-level `becomes`, and the row says so loudly.

For each dose-law change:

- **dose** `+= ∫ 10^((T − referenceK)/zK) dt` off the body's OWN
  `temperatureTrajectory` since `kineticRecord.checkedS` — so a brick nobody read
  for three days is credited for three days (the trajectory contract above,
  and the same integrand as `ThermalDose`);
- **degree** `= min(1, dose/fullDoseS) · min(1, agent/optimum)`, the agent
  read off the piece's OWN composition (`fractionOf(agent.material)`) — never
  summed from neighbours (ruling B);
- a **rung** is reached when the degree passes its `atDegree`: the piece's
  MATERIAL swaps (its reducing twin when the dose-weighted burner
  completeness sat below `thermal.heatWork.reducingBelow` — the dial keeps
  its name: heat-work is the potter's word for the dose; the `over`
  material when its agent is at or past `agent.over`; the `scorched`
  material past `scorchAboveK`), its mass follows `raw · Π(1 − degree ·
  (1 − massRetained))`, and its prose is restamped (the old material's name
  swapped, or the rung's `describes` word put in front — never stacked);
- **volatiles** leave as the degree rises, by the ONE vapor route
  (`BiomeApi.vent`, matter-model-overlaps D16; `routeVolatile` is gone):
  the holding `Burner` takes what it can (`receiveVolatiles`, a `@hook`
  returning the litres taken — a retort hands them to its receivers, B105;
  any other LIT chamber keeps them as its own air less
  `fire.chamber.leakShare`), and the rest goes into the air of the place.
  ⭐ A solid past its material's `vaporizesAboveK` in a lit chamber
  (`vaporizeIfHot`) becomes its `vapourMaterial` row by the same route —
  litres = kg ÷ the vapor row's density — and a material that vaporizes but
  names no vapor throws (a row defect). The kinetic `vapor:` map is keyed
  by the VAPOR row the chamber's air carries (salt-vapor → salt glaze);
- standing in a `Mould` that is not its own cast, the piece instead hands
  the mould a pool at the rung (`castInto`) and is destructed once the cast
  exists (B105 — a cast that cannot be made leaves the charge, and is
  logged) — the cast `adoptKineticRecord`s the record, so a cure keeps
  grading as its degree rises;
- `requiresStarvedAir` (pyrolysis) accrues only in a burner chamber below
  `fire.air.flamingCompleteness` — the dial `FireLogic.mediumBurns` reads; a
  `Burning` combustible accrues nothing.

The changes read are the ORIGIN material's (`kineticRecord.origin`), so a clay
keeps climbing through terracotta to stoneware. ⭐ When its ladder is DONE and what it
became has changes of its own, the record starts over on those (`succeededBy`,
food-and-drink W11): withered tea then wants firing. ⭐ The piece keeps its
identity throughout: the same jug comes out of the kiln it went in. `fire`
stamps `kineticRecord.firedBy`; a rung records its `discipline` in
`kineticRecord.uncredited`, which `Burner.settleFiring` drains to the firer
(`drainKineticCredits`, after `settleKinetics` awaits the casts of this mould or this charge) — an
unwatched rung waits for whoever held the firing. Two stacks of different
material, or fired differently, no longer merge (`Stackable.canMergeWith`).

⭐⭐ **A food's parts change too, in a pool as in a piece.** A change with a
`flavor:` is not the body's but its ingredients': `reconcileParts` runs each
part's own changes over the same trajectory and writes how far they have gone on
the makeup entry (`CompositionEntry.changes`), so an onion goes on sweetening in
the pot it was cooked in. A pool is held at the boil of the liquid in it. What it
does to taste and smell is [spoilage.md](./spoilage.md#kinetics--what-a-substance-does-by-itself-over-time)'s.

⚠ The ring is 24 breakpoints: a long burn re-stoked many times unread could
lose its oldest stretch. The settle reads every body at the end of a hold.

⚠ Ceramic heat-work is STEEP in temperature (an Orton cone drops ~20 K for a
ten-times-longer soak), so `earth/clay` authors THREE transitions —
terracotta, earthenware, stoneware — each with its own reference heat: time
finishes the band you are in and cannot carry a terracotta firing to
stoneware.

**A molten pool keeps its composition** (ruling C): `BulkPayload.makeup`
(one record with a drink blend's since ceramics re-plan R1) is seeded by
`doMelt` from the melting piece's `getMakeup()`, folded by volume on every
pour, and set
back into a `Composition` cast at the freeze edge — so a green bottle remelted
comes back green. `doMelt` pools into a vessel standing in the same chamber
(empty, or holding the same material; never a mould) before it falls to the
floor.

### ⭐ Evaporation carries heat away (ceramics M8)

A wet body in AIR sits below the air by what evaporation carries off:
`evaporativeDepressionK(airK)` = wetness × (T_air − T_wetbulb) ×
`thermal.evaporation.efficiency` (0.8), the wet-bulb from the one formula,
`Evaporation.wetBulbK()` (ThermalRegulation's sweat reads it too). It is taken
off the air on BOTH sides — the trajectory the pull side reads (each stretch
shifted) and the ambient `restamp` resolves — because the day they disagree a
wet jar is cool in one and not the other. `0` immersed in a bath, in a lit
fire, in a shut cold box, or dry: air only. A vessel WEEPING a liquid through
a porous body (see [faces.md](./faces.md)) counts its surface fully wet, which
is the weeping jar: its water reads ≈ 6 K under a 300 K room at half humidity.
⭐ Wet clothes and sweat are the next readers (recorded for exertion and
textiles).

A `Faced` body also fuses its wet coats on the same lazy read
(`reconcileCoats`): the peak since the last look, never the lifetime's, so a
glaze laid on a bisque is fused by a glost firing and not by the bisque's past.

### ⭐⭐ The cold twin — `holderK()` and a Coolbox

The rule under `heatSourceK` was never about heat: **what HOLDS this
body outranks the biome chain.** A shut icebox holds its contents
exactly as a lit oven does, and the chain cannot answer for either,
because a `Coolbox` is not `Atmospheric` and must not be — *a cold box
does not cool the kitchen*, for the same reason a lit forge does not
warm the room.

So `restamp()` and `refreshAmbientFromEnvelope()` each ask, in the
same position and in this order: `heatSourceK()` → `holderK()` → the
chain. ⚠ Both sides must ask identically; the day they disagree is the
day a box keeps its cold on one path and not the other, which is why
the scope read is one shared `ambientScopeOf()`.

`CoolboxMixin` (`lib/thermal/Coolbox.ts`) composes on a
`Container & Thermal & Sealable` host and adds two reads:

- **`coldestMass()`** — the contained `Thermal` with the lowest
  temperature, or null.
- **`getContentsTemperature()`** — overridden: the coldest mass while
  the lid is shut, else the box's own body. ⭐ A READ, computed each
  time, never a cached ambient: `restamp` rewrites `lastAmbientK` from
  the chain on every move, so anything stashed there is undone by the
  next thing put in the box. The box's walls staying near the room is
  not a fudge — it is what a zinc-lined chest full of ice is, and it
  is why `getContentsTemperature` and `getTemperature` are two
  methods.

And two seams in `ThermalMixin`, both on the **body being held**:

| seam | what it does |
|---|---|
| `holderK()` | a body in a shut Coolbox takes the box's interior as its ambient |
| the lent-insulation clause in `effectiveR()` | the **coldest mass** borrows the box's `insulationR`, so the ice warms toward the ROOM through the walls |

⭐ **Moving the lid settles what is inside first** (food-and-drink W9). A body drifts on read, by what holds it *when it is
read*, and nothing in a shut box can be read: so a box opened in the morning billed its food the whole night at the
kitchen's heat, in any room whose walls keep a temperature. `Coolbox` brings its contents up to now under the air they
had, then moves the lid. ⭐ And a thing in a jug or a basket in the box is in the box: `enclosingCoolbox` walks outward to
the first thing with air of its own, where it used to ask the immediate holder and answer a bagged loaf with the kitchen.

### ⭐⭐ Two questions, one step apart: *what holds me* vs *what air reaches me*

`Thermal` asks both, and they are different functions in the same file:

| | function | question | reader |
|---|---|---|---|
| **holder** | `ambientScopeOf` | the immediate enclosing placement host, else the container — **one step** (a pocketed key's host and container are both its coat since size and carrying W9, so the step is the same) | `enclosingCoolbox`, because what you are IN outranks the room and an icebox two hops away is not holding you |
| **air** | `airScopeOf` | the nearest scope outward that is `Atmospheric` — a **walk**, under the same depth cap the biome chain uses | both ambient paths, pull (`refreshAmbientFromEnvelope`) and push (`restamp`) |

They were the same call until the base-class narrowing build. Before it a
bag WAS atmospheric (every `Vessel` was), so one step always landed on
something with air — it just had no *envelope*, and that is the defect:

> ⚠⚠ **A perishable in a bag was frozen at whatever ambient it was
> stamped with when it went in.** Carry a loaf from a cold street into a
> warm bakery and it stayed street-cold indefinitely, with nothing in the
> game saying so. The pull side asked the bag for
> `envelopeTemperatureLast()`, got `null`, and left the cached ambient
> alone; the push side resolved the bag's own temperature, which walks
> the chain for the BIOME value and so missed the shop's envelope. Two
> paths, one cause.

⭐⭐ **And "one step outward" would not have fixed it** — measured, not
argued. **A worn bag's container is the WEARER**: a `Creature` is a
`Container`, so bag → carrier → room is two hops and the carrier has no
air either. Capping the walk at two turns exactly one case of
`Thermal.bagged.test.ts` red — the worn one, which is the journey a
player actually takes.

⭐ **A documented limit, asserted so it stays visible:** the holder read
stays immediate, so a loaf in a bag inside a shut icebox reads the
**room**, not the cold. What holds the loaf is the bag.

⚠⚠ **The coldest mass is excluded from `holderK`.** It is the thing
MAKING the interior cold; handing it its own temperature as ambient is
a body in equilibrium with itself — no drift, no melt, no clock. It
reads the room instead, through the borrowed walls. That is the whole
clock an icebox runs on, and it is asserted directly.

⚠ `effectiveR()` runs on every reconcile of every Thermal body in the
game. Both clauses short-circuit on the enclosing scope not being a
shut `Coolbox` before any other read — for a body standing in a room
that is one mixin lookup answering no.

### τ = R·C

- `C = mass × specificHeat` — `Tangible.getMass()` × the host's
  `Material.getSpecificHeat()` (falling back to a dial). ⭐ A spirit's
  figures are its STRENGTH's (idea-rows F1): a 40% spirit is ρ 948,
  Cp 3,605 J/kg·K (mass-weighted mixing of ethanol 2,440 and water 4,186),
  k 0.386 W/m·K (Filippov's rule), where every spirit used to carry pure
  ethanol's — so a dram warms in the hand and chills on ice about half as
  fast again. Cheese and butter carry their own composition's figures
  (Choi & Okos), not milk's. A `Bulkable`
  vessel's `C` is its **contents plus its own body** (more fluid → larger
  C → slower cooling). ⚠ Until the matter-model-overlaps drive it was the
  contents ALONE whenever there were any: a curing pot holding the first
  drip of molasses had the drip's heat capacity, a τ of a fraction of a
  second, and `reconcileShock` read its first step toward the room as
  thousands of kelvin a second and cracked it.
- `R` = series resistance: the surrounding medium's conductivity
  (`BiomeApi.conductivityOf`, dominant) + the wall material's (minute)
  + ⭐ **any insulation lent by a shut `Coolbox` holding it**, for the
  one body that is making the cold. ⭐ **Only a flask is
  vacuum-insulated**: a shut `Flask` switches its barrier to `vacuum` (τ
  in hours) and opened it collapses to the air term (τ in minutes). Any
  other shut vessel — a corked bottle, a lidded cask, a culture jar, a
  tied sack — exchanges through air exactly as it would open: a lid keeps
  the contents in, not the heat. (Until thing-rows W1 every closed
  `Sealable` read as vacuum, so a shut cask held its brew's heat for
  hours and the outside of a corked bottle of hot water felt like the
  room.)

⚠ **`R` is geometry and material, not mass** — which is why a bare
block of ice has a tiny `R` and an enormous leak. A 4 kg block left in
a warm kitchen is gone in game-MINUTES; inside a box it borrows the
walls and lasts hours. That is not a dial to tune, it is the reason a
cold box is an object worth owning, and content that keeps ice keeps
it in the box.

## The thermos (`Flask`)

`WaterDrawableMixin(ThermalMixin(SealableMixin(BulkableMixin(Good))))`.
The vessel's Thermal temperature IS its contents. Shutting it is the
barrier switch (vacuum vs air) — `Flask` overrides `mediumConductivity`,
the vacuum is the flask's fact and nobody else's; seal toggles re-stamp.
Gus's thermos and hospitality's `IceBin` (vacuum open or shut, by its own
`setBarrier`) are flasks. The bulk couplings ride a gated thermal tier
on `BulkableApi.transfer`:

- **Fill and mix** → ⭐ one calorimetric blend, `ThermalMixin.mixPour`:
  the incoming `m·c` at its temperature against what the vessel already
  holds **plus its own body** (`mass × specificHeat`), settling at the
  energy-weighted temperature. A drip barely moves a heavy pot; a kettle
  into a cold mug still shocks it (the step the wall feels is the step
  to the mixed temperature); a cold mould chills the metal poured into
  it, as an unheated mould does. (Until the matter-model-overlaps drive
  a fill into an EMPTY vessel adopted the incoming temperature outright
  — the pot's clay uncounted — and a glazed curing pot cracked on every
  drip of molasses.)
- **A plated dish** → the same blend, `'ladled'`: it lands at the heat it was cooked at (never over water's boil, 373 K) and
  warms the bowl a spoonful at a time, so there is no shock and no crack (`Batch.warm`, both routes).
- **Partial pour** → the source's C shrinks → the remainder cools faster
  (re-anchored at the reduced capacity).

A plain `Receptacle` (`ThermalMixin(BulkableMixin(Good))`) is the
non-sealable case (a mug): no barrier → it cools in minutes. A shut
`Package` or `Vat` cools exactly like it.

## Senses (`feel`, burn)

`feel <thermal object>` reports the object's **surface** band
(`Touch.bandFor`). A shut flask reads ~ambient though scalding inside
— "measuring requires unsealing" is a fact of touch. A shut bottle of
hot water feels hot. The general
**scalding-band (≥ 345 K) burn hook** afflicts a `burn` trauma on contact
— wired on `feel` and a bare-handed `get`, gating on `Touch.bandFor`
(no new verb, no thermal Api). The campfire is one consumer of this
hook, not its own mechanic. Contact-touch (external) stays separate from
the body's interoceptive shiver/sweat cues (sensing its own core).

## `ThermalRegulationMixin` — the living body (a heat budget)

Composes on `Creature` outer of `ThermalMixin`/`MetabolicMixin`, inner of
`LoadBearing`. Drives `coreTemperature` by overriding **`getVitalSign`**
(the `getReserve` analogue) — and it stays **SYNC** because the reconcile
reads a **cached effective ambient** (`effectiveAmbientK`), never a live
biome call. Every cockpit poll, condition cascade, and `getConditionBand`
read sees the core the reconcile WOULD store now — a projection, never a
write (next section).

### ⭐⭐ Reading a body never changes it; bodies wake on the game clock (organism-biology D17)

The core used to integrate **on read**: `getVitalSign('coreTemperature')`
ran the slices and stamped. So a body nobody looked at never cooled — a
frog left in a cold pond overnight was as warm at dawn as at dusk — and
every `look` moved the body it looked at.

- **The read projects.** `getVitalSign` runs the reconcile's own guards
  (`wouldIntegrate`) and its own slices on a **probe** — the core, the
  heat load and the reserves the slice spends, held aside — and returns
  the probe's core. Nothing is stamped, spent or cued. ⭐ One formula: the
  same segment solver runs for both on a copy of the state, and only the
  reconcile applies it, so the projection equals what the reconcile
  stores (a unit test pins this).
- **The reconcile is the only writer**, and at its end it **arms a wake**:
  `thermalWakeAtS`, a host-bound `WorldClockApi.at` (tag
  `thermal-regulation`) at the next projected crossing of a threshold the
  cascade reads (survivable min/max, the hyperthermia onset, plus
  `extraColdLines()` for subclasses), **never more than one game hour
  away** — the cap bounds what the projection holds still (the room, the
  weather). The wake reconciles, which re-arms.
- ⚠ **Retired (sleep D14):** there is no far-past guard on any body now —
  a player's absence is billed as a night at the return
  ([sleep.md](./sleep.md)). Historically: **the guard dropped a gap only
  for a body with NO wake armed** (`billsTheGap`). Absence is still not billed — a body stood up
  from a save with no wake keeps its core — but a resident body whose
  wake fires late (a restart, a day's clock jump) integrates the whole
  gap. ⚠ A player's body is **never** billed for a gap: its absence is a
  logout.
- **Linkdead disarms** and does not re-arm; the body is frozen until the
  reconnect's re-stamp. A body that is not living (`isLivingBody`) arms
  nothing. A world with a clock but no event bus (a unit world) arms
  nothing either, as the reconcile idles with no clock.
- ⚠ **A test that relied on a read advancing state** now calls
  `reconcileThermalRegulation()` — the thermal suites' `advance` helpers
  do. Seeding the stamp is a reconcile, not a read.

### ⭐⭐ A heat budget, solved in segments (cast-in-winter W1)

Until 2026-11-29 the core was a **comfort band**: inside `setpoint ± 8 K −
clo·8 K` free, below it satiation spent per degree of gap, work heat
ignored while losing. The world's cast died of it in winter. Now a body
keeps a budget:

| term | what it is |
|---|---|
| `A` | skin area, Meeh (`0.1·m^(2/3)`) |
| `M` | heat made: **1 met** (58.2 W/m² × A) × `(1 + sustainedEffort())` |
| usable | `(1 − thermal.insensibleShare) · M` — breath and diffusion take the rest |
| `R_ca` | `0.155·clo + R_air/f_cl`, over `1 + wetAmp`; `R_air = 1/(h_c + 4.7)`, `h_c = max(3.1, 8.3·v^0.6)`, `v` the wind through what the outer layer does not stop |
| need | `A·(t_skin − T_air)/R_ca` at ISO 11079's **neutral skin** `35.7 − 0.0285·M/A` °C |

The regimes, each held over a **segment** that ends at the first event (a
reserve or the carried load reaching zero, the core crossing a cascade
line, the end): **neutral** (need ≤ usable; carried heat sheds free up to
the vasodilated loss — `thermal.tissueCloMin` — then by sweat), **shiver**
(the shortfall, at satiation's own price: a basal minute buys a resting
minute's watts; **carried work heat pays first**), **losing** (sustained
shivering, `COLD_SPEND_MAX_BASAL_MULT` = 3× rest, is not enough: the core
relaxes exactly toward `T_air + (usable + shiver)/G`, `τ = C/G`),
**sweat** (a surplus sweated at hydration's price, capped by the wet-bulb
ceiling and `1/(1 + clo)`), **overheating** (more than sweat can carry).
A cooled body rewarms on whatever is spare. An ectotherm, or a body that
runs no living processes, drifts passively (`bodyTau`).

- ⭐ **Wind and wet are conductance, not a colder air** — `effectiveAmbientK`
  is the air plus a seat's warmth, a working's offset, or the water's
  immersion fold; the old wind-chill and wet subtractions are gone.
- ⭐ **The stored core always READS the load** (`set + load/C`):
  `absorbHeatLoad` raises it at once; the solver works on the core
  without it.
- **Work warms.** `sustainedEffort()` is a `@hook`: `EmployedMixin`
  answers the on-shift seat's `positions[].effort` (else
  `employment.shiftEffort`, 1).
- `heatBudget()` is the read: `testharness body` prints it.
- **The calibration** (`Thermal.cold.gym.test.ts`): 1 clo, 1 met, still
  air is neutral at **21.5 °C** (the clo's definition, ±1 K), and the
  required insulation sits within ±0.4 clo or ±20 % of ISO 11079's dry
  balance at 70/115/175 W/m², +10…−20 °C. `insensibleShare` was fitted
  to **0.15** to do it. ⚠ The standard's own tables were not to hand;
  the bench cites the balance it pins to.

### ⭐⭐ Under the open sky the pull side reads the weather (#139)

The air over an open-sky scope IS the weather, and the weather is a pure
function of the place and the time (`WeatherApi.temperatureAt(site,
locality, t)`), so `ambientTrajectory` samples it across the reconcile's
gap — an hour a stretch, at most 240 — for an air scope that does not hold
its own air, authors no `_temperature`, has resolved where on the world it
is, and holds no body in WATER (the push side's medium read owns that).
The push side alone restamped only the direct contents of an OCCUPIED sky
room at a weather boundary, so ice in a temper pit, or anything in a yard
nobody stood in, drifted all summer toward the winter it was last told
about (the soak lane, 2026-11-26: the temper pit stayed frozen in the warm
season; the mere never froze in winter). An envelope room keeps its own
trajectory, and a scope still resolving its site keeps the cached ambient
for that one read.

### ⭐⭐ Worn insulation is SURFACE-WEIGHTED PER PART, and `clo` DERIVES

Both halves changed in the textiles build, and both were the same
defect: a number that should have come from physics was a flat sum over
an authored field.

**`clo` derives.** The persistent `clo` field on `WearableMixin` is
gone. A wool coat is warm because wool conducts at 0.04 W/mK and its
form traps air:

```
clo   = (t / k_eff) / R_CLO           R_CLO = 0.155 m²·K/W
t     = mass / (density × A_covered)
k_eff = k_fibre·(1 − loft) + k_void·loft
k_void = material.wetProperty(k_air, k_water, wetness)
```

⭐ **The wet law is the material's** (storage-and-ice D9):
`Material.permeability()` is `0` at or under
`wetness.impermeableBelowPct` (2 % water absorption — rubber, oiled
leather) and `min(1, wAC / textiles.clo.absorptionReference)` above it;
`wetProperty(dry, fluid, s) = dry + s·permeability()·(fluid − dry)`.
Cloth's clo, the icehouse's sawdust packing and rubber's contact
resistance all read it, so wet wool and wet sawdust cannot disagree.

⭐ `loft` is the **construction form's**, which is why *form sets the
band* is not merely an ordering rule — a knit traps air and a plain
weave does not, so the same wool insulates differently by how it was
made. `A_covered` comes from the garment's own `slotClaims`, so it
states its `clo` **with no wearer** (the inspection card needs that).

⭐⭐ **A WORN layer also holds still air against the body**
(`textiles.clo.enclosedAir`, 0.5 local clo per layer; the soak lane,
2026-11-26). Most of what clothing is worth is not the cloth: a linen
shirt's own 0.3 mm derives ~0.04 clo, where the standard tables put a
shirt near 0.25 clo whole-body — because of the air it traps. Without the
term a shipped outfit summed to **0.07 clo**, naked by the cold bench (which
always assumed 0.6 for shirt and trousers and 1.0 for the cast's outfit),
and once resident bodies integrated continuously every Cast in the realm
was dead of the cold by morning. The term is the WEARER'S, like the fit
penalty: `Attired.insulationAt` adds it per worn layer (scaled by the same
fit factor, and lost as the layer's own wetness rises), and the
wearer-free `getClo()` — the shelf card, the covering fold — is the cloth
alone.

⭐ **Wet cloth is a different object.** Water floods the loft, and the
loft is where the insulation lived — `k_water` is 23× `k_air`. Wet wool
retains more than wet linen because `waterAbsorptionCapacity` differs
(33% vs 20%), not because anything is special-cased. And `getMass()` is
wetness-aware on `Tangible`, so a soaked cloak is genuinely heavier to
encumbrance. ⚠ **Organisms are excluded from that**, deliberately: flesh
authors a 25% absorption capacity, so without the carve-out a rained-on
character would gain a quarter of their mass and move carry capacity,
thermal mass, basal drain and the mass-scaled fist at once. A body's
water is metabolism's business.

**The sum is per part.** The budget's `clo` reads
`Attired.bodyInsulation()`, which weights each part's covering by its
share of the body's surface — Meeh's law (`m^(2/3)`) over the tissue
masses `BodyPlan.bodyParts` already authors, organs excluded. ⚠ A
body-wide sum **cannot** teach that bare extremities cost you: gloves
and a cloak of the same clo were worth exactly the same, and going out
with nothing on your hands was free. Now a bare hand costs its surface
share and a cloak beats a shirt because it covers more.

**Wind.** `windproofing()` is the surface-weighted average of each
part's **outermost** layer's `weaveDensity`, discounted by that layer's
wetness, and it scales the wind-chill term down by
`textiles.windproofWeight`. ⭐ There is no `shell` role word: *the dense
oiled thing simply is one*. A jumper under an open coat does not break a
wind, and a soaked shell stops working.

### ⭐ A body's own coat (organism-biology D3)

A body's integument `coat` and `under` layers (fur, feather, down, the
fleece) insulate by the **same law as a garment** — `thickness / k_eff /
R_CLO`, the void filled through `material.wetProperty` with the **body's**
wetness, so wet fur loses most of its worth for the same reason wet wool
does. `ThermalRegulationMixin.coatInsulation()` sums each exterior part's
coat by its share of the skin and adds it to `bodyInsulation()` at the
reconcile's one clo read. It is counted **beside** what the body wears,
never inside `Attired` (whose concept is *a body with clothes on it*). A
coat's depth follows its `cycle` (a daylength band and a thickness factor
— the winter coat, derived on read, nothing persisted) and, for a coat that
is also a tap (the sheep's fleece), how full that tap stands: shear her and
the term falls to nothing, and she reads colder. Bare skin is worth 0, so
no person's numbers moved.

### ⭐⭐ Immersion — the place says who is in its water

"In the water" is derived from **support**, never a flag
(storage-and-ice D10). `SwimmableMixin.immersionOf(occupant)` answers
`{mediumTag: 'water', temperatureK}` unless the occupant holds the
host's floor slot (`Pool` overrides only the temperature — the reach's
draw, 274 K under ice). `effectiveAmbient` asks it for a swimmable
scope and folds through **`exchangeWithWater(waterK, dtS)`** — the ONE
immersion fold, also called per step by a bath or a river shore: the gap
below `thermal.waterNeutralK` (297 K) is counted again, because water
conducts ~23× better than air. No wet amplifier in water (the water IS
the wetness — that term is a wet body's extra loss in air), so a summer
swim chills nobody and a mountain mere chills you in July; 274 K water
cools a body ~2.4× as fast as 274 K air. Going in soaks you and every
exterior layer (`Attired.immerse(parts?)` — wets, computes no heat), and
`restamp` re-immerses while you stay in, so the drain does not dry a
swimmer.

### Cascade → conditions

`reconcileThermalCascade` spawns/clears seeded `Condition` Ideas off the
driven core (the metabolism cascade pattern): **hypothermia** (endotherm)
or **torpor** (ectotherm — alive but immobile, read by
`requiresConscious`) below `survivableMin`; **hyperthermia** above
`survivableMax`. Lethal dwell → `setCauseOfDeath` + `setLifecycleState
('dead')`. Seeds: `seeds/lib/thermal/conditions/`.

⭐ **The cold edge has a near line too, for an ectotherm** (organism-
biology D9): `sluggish` below `setpoint − SLUGGISH_ONSET_K` (6 K) and
above the floor, torpor past it (which relieves sluggish — one band, not
two) — the hot edge's shape, an onset and then the far line. A slow body
pays more to cross: `traversePowerW` multiplies by `1 + bands ×
exertion.suppressedPowerPerBand`. The fish, the crustacean and the frog's
own `anuran` plan are ectotherms; `trade-fishing`'s ectotherm test holds
each at the edges of the water its row tolerates.

⭐⭐ **A body's seasons ride this reconcile** (D9): after the cascade it
calls `VitalsMixin.reconcilePhenology()`, which carries or relieves each
condition on the species' `phenology` schedule (the den, the rut, in
season, in milk, in lay). The hourly wake (D17) is why phenology needs no
wake of its own; `testharness daylight-pin` fans out to every living body
at once.

### Q10 (the metabolism edit)

`MetabolicMixin.thermalMultiplier()` (previously inert) reads the driven
`coreTemperature` and scales basal drain by `Q10 ^ ((core − reference) /
10)` (dials in `METABOLIC_DEFAULTS`). An endotherm pinned at setpoint ≈ 1;
an ectotherm whose core floats cold burns far less fuel.

### The warming slot — outdoor proximity without geometry

The engine has no positions within a room, so a naïve campfire would
warm the whole room uniformly — wrong outdoors, right indoors. The
split rides `SkyExposedMixin`: **indoors**, trapped convection would
warm the room's ambient (**still a follow-on** — not wired); **outdoors**,
the fire is radiant-only and warms nobody who isn't *at* it, and "at" is
**slot occupancy, not coordinates**. `Campfire` composes `Postured`
log-seats carrying a `warmth` attribute (alongside `restQuality` — the
same seat that lets you rest also keeps you warm), read by
`ThermalRegulationMixin.effectiveAmbient()` when occupied. **Capacity is
the huddle limit**: the number of seats caps how many bodies the fire
warms, for free — no distance math, no collision geometry, just how many
logs there are. This is the shipped instance of a general pattern
(microclimates as *occupiable* features, not *located* ones); a generic
"any hot `Thermal` object radiates to nearby bodies" read (a hot rock,
not just an authored fixture) remains open — see
[thermal-slate](../slates/engine/thermal-slate.md).

## ⭐⭐ The internal heat load — heat that is not the weather's

**The regulation model was ambient-only, and that was a hole.** A body
inside its comfort band was pinned to the setpoint **at zero cost on
every slice**, which meant heat put INTO it was erased on the next read.
`ThermalMixin.depositHeat` worked on objects and did nothing at all to a
person — so the η < 1 losses `arcane-science.md` places squarely in the
caster had nowhere to land, and its published claim that *"Destroy·Fire
is limited by thermoregulation, not by mana"* could not be true of the
engine.

- **`heatLoadJ`** (persistent, runtime state) — joules absorbed by an
  internal source and not yet shed. **`absorbHeatLoad(j)`** is the one
  writer.
- **`shedAndOffset(slice, ambient)`** runs in **every regulated branch**
  (within-band, cold-stress and heat-stress — a caster working in a cold
  room is still carrying what they absorbed). It sheds up to
  `HEAT_SHED_W` (400 W for a 70 kg body; scaled by its skin, below),
  charges the shedding to hydration on the shipped
  `HEAT_SPEND_PER_DEGREE` scale, and returns what is left as a real
  temperature: `ΔT = Q / (m·c)`. A 70 kg body is ≈ 293 kJ/K, so 1 MJ
  unshed is **+3.4 K**.
- ⭐ **This makes over-working a PACE problem, not a total one.** Space
  the load and you shed between and never warm; chain it and you
  accumulate faster than 400 W can carry away.
- ⚠ **Shedding is sweating**, so it stops entirely past the wet-bulb
  ceiling and with no hydration left. You cannot cool yourself in a
  sauna, and that is the honest failure rather than a special case.

⭐ Its first consumer is magic (a frost caster absorbs `Q + W`), but the
seam is **not magic's** — it is a plain joule load precisely so that
exertion, which wants it next, does not have to invent a second one.

### Hyperthermia starts at `setpoint + 2.5 K`

The row used to spawn at `survivableMax` — **315 K, which is heat
STROKE.** Clinical hyperthermia is a core above ~38.3 °C, so the shipped
constant named the condition at the wrong temperature, and a player who
knows physiology would have been surprised *wrongly*.

⭐ Keying it to the setpoint also separates two facts an author should be
able to write independently: *when does this species get sick* and *when
does it die*. Keyed to `survivableMax`, tuning survivability silently
moved a different condition's onset. **The lethal dwell still reads
`survivableMax`** — being ill is not the same as dying of it, and a body
that sits at 313 K is miserable rather than doomed.

## Dials

All tuning constants live in `THERMAL_DEFAULTS` (`lib/thermal/Thermal.ts`)
— τ geometry, the budget's physiology (met, neutral skin, air film), body specific heat,
wet-bulb ceiling, wind-chill, torpor band, lethal dwell — except the Q10
coefficient + reference, which live in `METABOLIC_DEFAULTS` (its consumer
is `basalDrain`). **Rates are playtest-tuned, not plan decisions.**

## Honest scope (the abstraction)

The skeleton is real physics — lumped-capacitance Newton's cooling,
`τ = R·C`, the standard first-order model — not a tuned curve. What's
approximated: **one temperature per object** (no internal gradients — a
log's core and its crust read the same); **tabulated effective `R`** (no
thickness/area geometry — vessel-type and garment constants fit to
realistic hold-times, not derived from wall thickness); and a **single
barrier + single wall** per object (a two-wall flask lumps to one term).
Honest engineering numbers, game-tuned — not CFD.

## ⭐⭐ The envelope — a room holds a state different from its outside

> ⭐ **Since the rubber build (2026-10) the envelope reads the
> construction** — [construction.md](./construction.md): a place's own
> `enclosure:`/`roof:` (one layer, a list in series, or `none`), its loss
> area from `Exposure.exteriorAreaM2()` (a face onto an enclosed member of
> its structure loses nothing to the weather), solar gain through a
> transparent face, and heat shared with its neighbours (shut ⇒
> conduction, open ⇒ flow), all as terms of one closed form. The prose
> below describes the base it extends.

The envelope build (2026-09-24). Indoor temperature used to be a
**decree**: one biome row authored 294 K and every interior in the realm
inherited it, in January, at 4 a.m., with the door standing open.

Now a room's warmth is **derived** — it drifts toward outside at a rate
its construction and its openings set, and is pushed up by whatever is
burning in it. The state lives on `AtmosphericMixin`
(`envelopeTemperatureK` / `envelopeClockStamp` / `envelopeOutsideK`),
because *every scope that can carry an atmosphere can hold a state
different from its outside* — true of a room and of a wardrobe, and
**inert where `getVolume()` is null**, which is the geometry answering
rather than a guard.

⚠ **The integration is lazy, so a change of heater settles first.** The
envelope integrates on read, with the heaters as they are AT the read.
A `Burner` that warms its room (`SpaceHeating`) therefore calls
`reconcileEnvelope()` on its room *before* its lit state or its draught
changes, so the gap up to the change is billed at the old output and the
new output bills only forward. Without it, a stove lit in a cold room
was credited for every hour nobody had read the room (found driving the
rubber build in a browser, 2026-10-18).

### ⭐ Authors author CAUSES, not EFFECTS

> *You cannot author "well-insulated"; you author granite and the
> physics decides.*

```yaml
enclosure:
  material: /stuff/idea/material/rock/granite
  thicknessM: 0.45
```

⭐⭐ **`EnclosureSpec { material, thicknessM }` — and it is not the
thermal subsystem's.** It answers *what physically bounds this place, and
what is it made of*, which is one fact with several possible readers; the
envelope is the first. Its vocabulary lives at
[`lib/spatial/Enclosed.ts`](../../packages/server/src/mud/lib/spatial/Enclosed.ts),
`AtmosphericMixin` implements it, and that module carries the naming
argument — briefly: *fabric* is the right UK building term and collides
with cloth, *walls* is untrue because **a fence is not a wall**, *shell*
is `holding.md`'s word for condition and weathering, and an **enclosure**
covers drystone, palings, hedge and hurdle while also being the technical
term on this side. A pen has an enclosure and no envelope, which is why
the two are named separately.

⭐ **A vessel needs no `enclosure:` at all** — it IS matter, so its
envelope is made of whatever it is made of, and `ExitableVessel`
overrides `enclosureDefaults()` to say so: the row's `_materialPath` at a
one-centimetre wall. A box, a barrel and a carriage are millimetres of
stuff, not the third of a metre a BUILDING defaults to, and the
conduction is linear in the thickness — handing a coach a wall like a
wall would make it a thermos. ⚠ That override lived on `Vessel` and moved
to `ExitableVessel` with `AtmosphericMixin` in the base-class narrowing
build, where it would otherwise have been orphaned: no `super` to call
and no interface to implement.

A Location **names** a material exactly as it names its floor's, and
stays space rather than matter. A U-value is an *effect*, and an authored
effect is a room warm for no reason a player can be told. The 154 content
rows that already carry a real `thermalConductivity` are what make the
honest version cheap.

This **dissolves** the agreement problem rather than working around it:
a granite shopfront with a timber stockroom behind it is *a stone shop
with a timber lean-to*. The dishonesty was never *rooms differ* — it was
*rooms differ for no reason*, and a material is a reason.

### The arithmetic

`T ← Decay.toward(T, outside + P/U, elapsed, C/U)` with

- `U_enclosure = A / (t/k + R_films)` — conduction through the wall **in
  series with the still-air films either side of it** (~0.17 m²K/W).
  ⚠ Without the film term a high-conductivity enclosure is absurd rather
  than merely bad: an iron sheet computes to 16 000 W/K. With it the
  same shed is ~265 W/K, and real granite (2.9 W/(m·K)) gives a 3 m cell
  ~165 W/K instead of 435.
- `U_open = openingUPerM3 · V · n` — an open door is the inside air
  leaving, not conduction, so it scales with volume.
- `C = C_air + ρ·c·A·activeDepth` — the **skin** of the enclosure that
  answers within the hour. The stone holding the day is literally this
  term.
- `P` and `G` — what the occupants do to the air, one shape
  (`RoomHeatExchange`, read by shape off `roomHeatExchange()`): a
  `SpaceHeating` source pushes `fixedW`; a store of melting ice pulls
  through its packing as a **conductance** `G` to its anchor (273.15 K).
  ONE closed form, `AtmosphericMixin.envelopeSteadyStateK(outsideK, atS)`:
  `T_ss = (U·T_out + ΣfixedW + driveW + ΣG·anchor) / (U + ΣG)`,
  `τ = C / (U + ΣG)` — and a store integrating its own unwatched gap asks
  the room the same question per weather segment (see
  [storage.md](./storage.md)).

⚠⚠ **A reentry guard, and it is load-bearing.** The contents walk asks
each heat source for its output; `spaceHeatOutputW()` asks `isLit()`,
which runs the fuel reconcile, whose burnout edge calls
`restampHeated()` → `ThermalMixin.restamp()` → `effectiveAmbient()` →
`BiomeApi.resolveTemperatureFor(container)` → **this room's envelope
again**. Four subsystems, each individually correct, closing a ring.
`ThermalMixin` has had `_thermalReconciling` for the same reason since
it shipped. Found by the drive as a `feel` that never answered.

⚠⚠ **No far-past guard, deliberately.** A body's long absence is a
logout and is dropped; a **room's** is a fact about the world, and a
room left overnight is cold in the morning.

### ⭐⭐ People and beasts warm the room they share (cast-in-winter W2)

The room-heat protocol (`RoomHeatExchange`) has four implementers now:
`SpaceHeating` (a fire's fixed watts), `Store` (cold stock's conductance
to 273 K), **every body** (`ThermalRegulationMixin.roomHeatExchange`: its
budget's conductance, anchored at its core — so the room gains exactly
what the body loses, and a crowd cannot heat a room past skin; a corpse
answers its drift conductance), and a **housed herd's book**
(`Herdbook.roomHeatExchange`, trade-ranching: `tally × Kleiber × maintenance`,
nothing while the herd is out). The body's conductance is cached at its
last reconcile or re-stamp, so the room's loop walks no slots.

⭐ **An arrival or departure that exchanges heat is a breakpoint.** The
place's `onContainableAdded` / `onContainableRemoved` bring the envelope
current with the occupants it had DURING the gap (the arrival excluded,
the departure still counted); `Herdbook.setHoused` does the same before
the herd goes in or out. `analyze rooms` says it in words —
`occupantWarmingK()` against the same room empty: *a little*, *markedly*,
*a great deal*.

### ⭐⭐ The room integrates itself; bodies READ it

`envelopeTemperatureLast()`, not `envelopeTemperatureSync()`. A body's
reconcile calling the integrating read closes a ring **through an
await**, which no per-call reentry guard catches: the room's integration
walks its contents → lighting a fire restamps every Thermal body
standing in it → a restamp resolves the room's temperature → round it
goes. Four subsystems, each individually correct, and a `feel` in a
cookhouse with a lit hearth that never answered.

⚠ It costs a body nothing in accuracy. The room re-integrates whenever
anything **resolves** its temperature — every `feel`, every `measure`,
and the body's own re-stamp path one level up — so the value a body
reads is never more than one event stale.

### Reaching bodies and food: the PULL side

`lastAmbientK` is a cache stamped at placement and movement events, and
a room whose temperature drifts *continuously* produces no such event.
So both `ThermalMixin.reconcileThermal` and
`ThermalRegulationMixin.reconcileThermalRegulation` re-read the room's
envelope at the top of their reconcile — three lines each, no scheduler,
no fan-out. The body caches the **offset** (wind chill, a warming seat,
a soaking) and re-derives on the raw number.

### ⭐ Cold is a cost, not a corpse

The band's retunes (2026-09-24: `CLO_TO_KELVIN` 8, `COLD_SPEND_PER_DEGREE`
0.005) are gone with the band (cast-in-winter W1). What survives: the
ceiling on shivering (now the **sustained** 3× rest, not the 5× peak a
body holds for minutes), so the hard case fails by **cooling** — a naked
body at −5 °C is hypothermic in twelve hours with fuel left — and worn
`clo` in `bodyTau()` for a body that no longer regulates.

## Non-goals (deliberate)

Object-to-object conduction (a hot pot doesn't warm the table),
~~ventilation (no inter-room air mixing — weather-adjacent)~~ — ⭐
**narrowed, not lifted**: a room exchanges heat with **outside** and its
openings set the rate; rooms still do not mix air with each other as a
general mechanism, and an interior doorway counts for nothing. Installed
thermal gear (augment cooling), temperature-blending glob merge, heated
vehicle cabins, sauna
rooms (the heat-index/wet-bulb *model* is in; rooms are not), campfire
fidelity tiers (smoke/cooking/spread), behavioral AI, fever content
(the movable `setpoint` is the structure only). Each rides an existing
seam when wanted.

⭐ **One of these came off the list, and one HALF of another.** *Magic
content* is the frost spell, arrived by an existing seam as this section
predicted. *Per-region frostbite* is now a **wound the engine can
express** — the `cold` channel resolving at a `body.*` site through the
covering fold (materials-response.md) — but ⚠ **only a delivered cold
blow produces it.** Cold *weather* still drives the core alone and spawns
hypothermia without ever touching a hand, which is the wrong order for a
real cold day (fingers go first). The producer is
`physiology-slate § Part 7g`. **Exertion as a heat load** joins the
list: `absorbHeatLoad` is the attach point and nothing calls it from the
body's own work yet.

⭐ **Worn insulation damps the shed rate** (injury build): `HEAT_SHED_W ·
skinFactor() · SHED_BODY_CLO / (SHED_BODY_CLO + clo)`, one resistance in
series with another, so the parka that keeps you warm standing still is
what cooks you working hard in it.

⭐ **The cap scales by the body's skin** (organism-sleep finalize):
`skinFactor() = (mass / HEAT_SHED_REFERENCE_KG)^⅔` (70 kg), the budget's
own surface law, so a 70 kg person sheds exactly the 400 W it always did
and a 650 kg draft horse about four times that. *Why:* every body used to
sweat a person's 400 W against its own resting heat, and a coated horse in
a pinned 20 °C yard cooked over a fortnight of clock jumps. A combat
exchange's work scales by the same read (exertion.md). ⚠ A carried load
under a millijoule (`NEGLIGIBLE_LOAD_J`) is dropped into the core: a load
shed to a float's last digits made every segment `load / rate` zero long,
and 400 empty segments threw out of the solver.

⭐⭐ **And that `clo` is now the ONE insulation number.** The covering fold
used to score a thermal blow by a conductivity heuristic of its own; it
now reads `Wearable.getClo()` — the same derivation that widens the
comfort band and damps shedding. Three readers, one number; each keeps
its own physics (steady-state loss here, a pulse in the fold). See
materials-response.md § One insulation number, and thermal-slate § Open
questions 7 (resolved).

The Wave-2 indoor convection room-bump and a standalone
radiant-from-nearby-Thermals helper (Steps 2.1 / 2.4 indoor) are partial:
the outdoor warming-slot `warmth` path is wired end to end; the indoor
room-ambient bump is a follow-on.

## Phase change (the fire build)

the host's own `depositHeat` + `reconcilePhase` (sealed mixin methods since the Api OO sweep — `ThermalApi`/`ThermalLogic` are retired; the phase engine is module-private in `lib/thermal/Thermal.ts`; the
`api/thermal.ts` + `platform/idea/api/ThermalLogic.ts` pair — the heat-delivery /
phase-change surface `ThermalMixin` deliberately keeps off its own class).
**`depositHeat(joules)`** is the heat-DELIVERY primitive the sync model lacked
(the reconcile only *cools toward ambient*): `ΔT = Q / C`, thermal inertia
gating the rise — the same joules barely warm a heavy log but shove a shaving
hot, which is what makes ignition a derivable energy balance. **`MeltableMixin`**
(`lib/thermal/Meltable.ts`) + **`reconcilePhase`** is the bidirectional
transition engine, driven by *any* heat source (hearth / sun / fire, not
fire-specific): a solid past its material's `meltingPoint` holds a **latent-heat
plateau** (clamp temperature to the melting point, absorb the overshoot into the
accumulator until `mass × latentHeatOfFusion`) then **melts** — destructing and
flowing its mass to a molten `Bulkable` pool in the scope's `Floor`; a
liquid-holding vessel **boils** to gas above its boiling point and **solidifies**
to a cast `Thing` below its melting point. Bidirectional — **ice → water → steam
falls out of the shipped water material**. The **furnace family** (`BurnerMixin`,
generalizing the `Campfire` pin — see [fire.md](./fire.md)) heats the Meltables
in its scope toward its held temperature; a body's `reachableHeatK()` (on ThermalMixin) reads the
hottest reachable furnace — the crafting-control read `CraftingLogic`'s heat
gate consumes (`recipe.requiresHeatK`; see [crafting.md](./crafting.md)). See
[fire.md](./fire.md) for the combustion driver + the full high-heat physics.

### ⚠⚠ What drives the phase check — a defect, fixed 2026-09-28

Until the placement build, `reconcilePhase()` had exactly **three
callers in the whole tree**: a lit `Furnace`'s heat pass, two spell
endpoints, and tests. So **nothing in the world melted from being
warm.** A block of ice on a hot floor sat at its melting point
forever with the latent accumulator untouched, because the engine
above was complete and had no ambient driver — a fire or a wizard had
to be pointed at a thing before its phase was ever reconciled.

`reconcileThermal()` drives it now, **immediately after the drift
that makes a body warm**. The call sits outside the reentry guard so the
plateau's own `setContentsTemperature` is not swallowed; `reconcilePhase()`
carries its OWN reentry guard (for every caller — the purification clock
below reads the trajectory, which reconciles the body).

⭐⭐ **And a pool freezes because it is COLD** (the climate build,
2026-10): the call was narrowed to `Meltable` hosts on the belief that
"a `CraftVessel` drives the bulk rung from its own reconcile" — it never
did (it calls `absorbIntoIce`), so a jug of water in a winter street
never froze. It now runs for `Bulkable & Thermal` hosts too: the jug
plateaus at the melting point, banks its latent heat, and empties into
its material's cast. Safe twice over — a second pass at `T == mp` banks
nothing, and the slot empties before the cast mints. ⭐ **The freeze
banks by TIME** (ceramics, 2026-10-22): it used to bank the undershoot it
FOUND at a read, so one long unread gap banked one cooling's worth and a
pool set only after several looks — a damp-blown flask of pewter sat
liquid three game hours under one read (drive run 24). On the plateau a
pool loses `C·(mp − amb)/τ` a second, and the reconcile drifted it as if
nothing froze to `T = amb + (mp − amb)·e^(−t/τ)`; inverting that gives the
heat from `T` alone, `C·(mp − amb)·ln((mp − amb)/(T − amb))` — the old
`(mp − T)·C` for a short gap, everything once the pool has reached the air,
and only the time after it reached `mp` for a pool that started above it.
⭐ And what holds a thing has had its say before it goes (`settleBeforeMove`, called by `ContainmentApi.move`): the
curve is drawn from where a body stands, so a kettle lifted off the fire before anybody read it used never to have boiled.
⭐ The melt banks by time too (food and drink, 2026-12-27), by the same sum with the air on the
other side: a block of frozen milk left out all afternoon and looked at once has run back to milk. ⭐ The same driver sets molten metal
in a crucible or an ingot mould (the dairy build's moulds, which had
narrowed an earlier freeze driver to non-`liquid` pools to spare tallow
crocks — superseded by this one at the merge; see `mould.md`).

⚠⚠ **The phase pass has its own reentry guard (`_phaseReconciling`).**
It runs after `_thermalReconciling` is released, and it READS the
temperature, which reconciles again. On the scaled real-time clock a few
game-milliseconds pass between those two reads, so without the guard
every nested read integrated again and called the phase pass again,
recursing until the stack blew. It hung the server under load, on a
blood unit in a cold camp. `Thermal.freeze.test.ts` pins this with a
clock that ticks on every read.

⭐ It is one line on the lazy read path, and it is the reason an
icebox has a clock at all.

### ⭐⭐ The active twin — ClimateControl (Thing ≡ Location)

The cold-storage build (2026-10-01) added the **active** cooler/heater.
Where a furnace pins a *body* at a fuelled temperature,
**`ClimateControlMixin`** (`lib/thermal/ClimateControl.ts`) drives an
**air** — the `Atmospheric` envelope — toward a `setpointK` while its
supply is live, and lets it drift when cut. Because it drives the envelope
and not a lumped body, the **same mixin** composes on a Thing (a fridge, a
freezer, an iced cabinet) and on a Location (a walk-in cold room, an AC'd
hall): both run the same `reconcileEnvelope`, the same `envelopeDriveW`
hook, the same supply segments, and a thing inside either reads its air by
the same `airScopeOf`. ⭐ That is the Thing≡Location promise, delivered —
a two-fixture unit test runs one assertion set over both and asserts they
land on the same temperature.

- It composes over `Stuff & Container & Atmospheric & Powered`. **Powered**
  is a kernel shape (`lib/supply/Powered.ts`) the energy pack's
  `GridPoweredMixin` implements structurally (the `TravelNode`↔`tpa`
  pattern); the kernel reads it through a **structural probe**, never an
  import.
- Two authored CAUSES: `setpointK` (the dial) and `coolingCapacityW` (the
  nameplate — **positive cools, negative heats**, the sign of `capW − leak`
  deciding, no direction flag). The pull-down time is the envelope's own
  `C/U`; a thermostat **holds at** the setpoint (the steady-state clamp)
  and does not sail past it.
- The drive is folded into the envelope budget through `envelopeDriveW(T,
  powered)` — `−capW` while supplied and on the wrong side of the setpoint,
  `0` otherwise. `reconcileEnvelope` **segments the gap by the supply's
  `poweredTrajectory`**, so a cut mid-outage and a splice after it are
  separate closed-form stretches even if nobody watched — the warm-up is
  read correctly however you look.
- After the air integrates, ClimateControl **drives the phase of what it
  holds** (`Bulkable & Thermal` contents) — the freezer freezes the water
  in its ice pan. Guarded against the reentry a content's own reconcile
  would cause.

⭐ The narrowing test holds: nothing reads `isClimateControl` in `Thermal`,
`Atmospheric` or the archetype — the body reads the scope, the envelope
reads the hook, the `coldStorage` satisfier reads a temperature (its holder
rung gained one clause: an Atmospheric sealable container at `≤ 283 K` is
cold storage too, reading its own air, not a class).

**Heat rejection is a documented abstraction**: a real fridge rejects
`capW·(1 + 1/COP)` into its kitchen, but COP is the billing build's one new
quantity, so no waste heat ships on either host (a running fridge does not
warm its kitchen this build). The attach point is exact — the Thing
composer answers `spaceHeatOutputW()` the day COP exists; a walk-in's
condenser is outdoors and answers nothing.

### ⭐⭐ Phase change both ways — the freeze honours its latent heat too

The melt plateau always honoured latent heat; the **freeze** used to be a
threshold flip (zero the pool, mint a cast the instant `T ≤ mp`). The
cold-storage build made it the mirror: a pool at/below its melting point
**plateaus at `mp`** while the undershoot `(mp − T)·C` is banked into
`BulkPayload.latentRemovedJ`, and only solidifies once the bank reaches
`mass × latentHeatOfFusion` — real ice-tray time (a 4 L pan at 255 K is a
few game-hours). The frozen pool clones the **material's cast template**
(`Material.getCastTemplate()`: authored, else `/stuff/thing/casting/metal-casting`
for a `metal`-tagged material, else `/stuff/thing/casting/Casting`; water authors
`ice-lump`, an `IceBlock` that pools in a store — see
[glass.md](./glass.md) for composition vs temper), mass stamped always,
material/prose only when the clone authored none.

⚠ The boil became a plateau in the silk build, and its STEAM goes into the
air since matter-model-overlaps D16 (see § The bath, and the boil). Still
no steam burn and no pressure.

⭐ **Freezing RUINS some materials.** `Material.ruinedByFreezing` (blood):
at the solidify edge no cast is minted — the pool stays liquid at `mp`, its
freshness load is stamped ruined (reads *rotten*; `transfuse` refuses
*spoiled*), and the accumulator clears so a thaw does not re-trigger. Only
the powered cold source drives a `Bulkable` freeze (the ClimateControl
content pass); a jug of water in a cold weather room does not freeze this
build (`thermal-slate`).

⭐ **Where a melt goes is found BEFORE the solid is destroyed** (B105):
the vessel holding it when it will take it (ice in a pail melts into the
pail), else a pot standing beside it (a bottle in a kiln, ruling C), else
the nearest floor walking outward (ice in a sack runs onto the floor the
sack stands on). A walk that ends in a place with no floor (a water place,
the open air) lets the melt join that place's medium. A solid standing
nowhere throws `DetachedError` and stays solid. (It used to destruct first
and look only for a floor in its immediate container, so ice in a pail, a
sack or a cooler vanished.) The freeze's lump and the crystallize arm's
crop check their place before the pool is touched, the same way, and a
lump or crop row that will not mint throws (it was swallowed).

⚠ **One meltwater edge is an accepted limitation** (→ `thermal-slate`): a
cold **ROOM**'s own floor puddle does not
re-freeze — the content phase pass drives a scope's loose contents, and a
`Floor` is a fixture, not a loose content.

### ⭐⭐ Salt and sugar lower it (food-and-drink, 2026-12-26)

Both phase reads, a piece's (`Meltable.getMeltingPointK`) and a pool's, ask `Fusion.meltsAtK(makeup)`: the row's
melting point less 1.86 K for every mole of particles in a kilogram of the water in it. Sugar is counted off the
nutrient amounts, alcohol off the dose, an ionic compound twice off its molar mass, and the drop stops at 21 K, salt's own
limit. With no record it is the row's own sugar and alcohol that count, for a row that freezes at water's 273 K. A row that says a lower
point has counted what is in it (the sea, a bought brine); a metal, a glass, and butter, whose water is not what melts, go where their row says.

- **Salted ice** (dairying's recipe) sits near 263 K: the ice above its new melting point melts a little and cools itself
  to it. Put in a shut icebox it is the coldest thing there, and so the air of it.
- **Sweet cream** sets near 271 K, so in salted ice and not in plain.
- **A food that sets, and one that melts, is the same food**: maker, grade, load, pathogens, doses and owner cross both ways
  (`FrozenFood.setFrom` / `meltedInto`), and what a piece has no word for it keeps for the melt
  (`Fresh.getPoured`), or a freezer would launder a bad cream. ⭐ Heat says WHEN: `Thermal` calls the two hooks of `Meltable`, which
  keep nothing by default, and knows no food.

### ⭐⭐ Any drinkable food freezes (food-and-drink, review ruling, 2026-12-27)

`LiquidFood` composes `Fusion`, so a drink's row says where it freezes (273 K, on the kind: dairy, fresh juice, must, wort,
beer, wash, wine, soda), its latent heat by its share of water, and what it sets as. Milk sets near 272.7 K, juice a little under
it, wine near 268.6.

- **One frozen thing for all of them**, `/stuff/thing/items/frozen-food` (class `/platform/thing/FrozenFood`, a `Meltable`
  `Provision`), named as it sets by what it is made of: *a block of frozen milk*. A material whose frozen form is a thing of
  its own names that row instead (ice cream), so ⭐ a sorbet is two rows and no code: the syrup, and what it sets as.
- **The grain is the hand's, for a food meant to be eaten set** (one with a row of its own): `stir` while it is setting stamps
  `nucleated`, and without it it comes out a band poorer. Milk that froze in its pail is only milk that froze.
- ⭐ **Where no block could stand, or a block would be the end of it, it stays put** (`staysInIt`): in a bottle, a keg or a skin,
  which hold no things, in a setting pan, and in a vat whose batch is at work. It goes no colder than its freezing point, loses
  nothing, and works on when it is warm. ⚠ Nothing says it is slush, and it still pours.
- **An ordinary winter does not reach a pail.** Terminus's winter quarter averages 274 K and its coldest clear dawn 268.5. At that dawn,
  held, a cup of milk is through in under two hours, a jug in about six, a ten-liter pail in about 57; a vat's ferment had stopped long before.
- ⛔ Not these: spirits (`Spirit` is not a `LiquidFood`: at forty parts in a hundred nothing here is cold enough), a mixed drink and a
  cooked blend (a stew, a soup: the generic bases state no freezing point), a potion, a syrup boiled down from sap or cane.

### ⭐ A body may author its own starting temperature

`ThermalMixin.stampedTemperatureK` is `authorable` (2026-09-28). A
*space* could always state its own (`Atmospheric._temperature` — the
279 K cold store); a **body** could not, so a row shipping a block of
ice minted one at the model's default room temperature: above its own
melting point, therefore not ice, satisfying no cold check, and
melting from the instant it existed.

Every other route to a cold solid is a **history the world plays
out** — a freeze, a quench — and an authored object has no history,
so it says so itself.

⚠ It SEEDS and does not pin: the reconcile takes over from there, so
an authored 268 K block in a 293 K room warms exactly as it should.
Content that wants a thing to *stay* at a temperature authors the
SPACE, not this.

---

## ⭐ A loss coefficient WITHOUT an applying envelope (apiculture, 2026-09-30)

`AtmosphericMixin.envelopeCoefficients()` needs only a volume and an
exposed area; it does not consult `envelopeApplies()`. That matters,
because apiculture's beehive reads `uWperK` off it to compute what a
winter costs a colony while its own envelope **never applies** — a hive
standing on a field is sky-exposed, so the shipped predicate answers
false and no interior temperature is integrated.

⭐ That split turns out to be the right shape rather than a loophole: *how
badly does this box leak* is a fact about the box, and *what temperature
is inside it* is a question only worth answering when something is inside
that you can read. The hive answers the first and declines the second, and
the colony's own cluster arithmetic is what uses the number.

⚠ `AtmosphericMixin` is composed **on the `Hive`**, not inherited: the
base-class narrowing moved it off `Vessel` onto `ExitableVessel` (*inside
is something you can only BE for a vessel you can go into*), and a hive is
the counter-case — you cannot go inside one and the interior climate is
the entire mechanism. See [apiculture.md](./apiculture.md).

The deferred half is a `feel hive` reading, which wants the exposure rule
for a Vessel outdoors — a thermal-slate item.

## ⭐⭐ The set site asks the container first (the dairy build, 2026-10)

The solidify edge of `reconcileBulkPhase` no longer always clones the
material's `castTemplate` beside the vessel. It asks `MixinApi.isMould(v)`
first: a **mould** keeps what set in it, in its own shape, inside it
(`castInto`); any other vessel falls back to the material's fallback shape,
kept IN the vessel when it is a container (the temper pit's ice, which then
thaws back into it — the ceramics finalize) and dropped beside it when it is
not (a jug). Water's fallback is now
`/stuff/thing/casting/ice-lump` (*a lump of ice*); the ice pan is a mould and gives
the squared `ice-block`. See [mould.md](./mould.md).

⭐ **A molten pool sets because it has cooled** — the same post-drift
driver that freezes a winter jug (climate D7, above) sets molten metal, so
a crucible left to cool holds a lump and a filled ingot mould holds an
ingot. ⓘ The dairy build first shipped a narrower driver for
non-`liquid` pools only (to spare tallow crocks); the climate build's
general rule superseded it at the merge, and the chandlery's own suite
passes under it.

- **2026-10-16 (dairy build, the smelt).** ⚠ *A cached ambient is stale
  until a restamp.* A crucible put into an unlit furnace caches the room
  as its ambient; a furnace that later went out in a preheat and came
  back alight with the charge left the pot drifting toward the cold room
  inside a lit furnace, and the copper run into it set before the pour.
  `SmeltController.runIntoCrucible` now restamps the crucible and sets
  both ends of the run to the furnace's heat before the transfer. Which
  path back to *lit* skips `restampHeated` is not traced.
- **2026-10-18 (storage-and-ice, MR !378).** The wet law moved onto
  `Material` (`permeability` / `wetProperty`; cloth's clo byte-identical);
  immersion became the place's say (`immersionOf`) and one fold
  (`exchangeWithWater`, the neutral-water gap); the envelope's heat
  budget became `RoomHeatExchange` so a cold store is a sink the room
  feels.

## The bath, and the boil (silk build, 2026-10-18)

- ⭐ **The immersion rung.** `holderK` has a second rung after the shut
  Coolbox: a body whose immediate holder is a `Bulkable` + `Thermal` +
  `Container` with interior bulk reads that holder's
  `getContentsTemperature()`. A bolt in a copper, a wheel in brine, a fish
  in a keepnet is at the bath's temperature, not the room's air. Any
  interior bulk counts (there is no cheap phase predicate; a body buried
  in grain is at the grain's temperature too).
- ⭐ **A dry vessel gives what lies in it the heat it has** (food-and-drink
  W13a). The same rung with nothing poured in: a steak in a skillet on the
  fire is at the skillet's temperature, so it cooks by hand and burns by
  neglect, and it cools with the pan once the pan is off. The body follows the
  vessel's own **trajectory**, not where it got to, so a pan that was slow
  to warm did not cook anything while it was cold. Only a vessel made to
  hold a pour (`interiorBulk`): a loaf in a bag is still in the room's air.
- ⭐⭐ **The latent-heat plateau for a boiling vessel.**
  `reconcileBulkPhase` used to flash a vessel's whole interior to steam
  the instant it reached the boil, so every pot on every fire boiled dry
  at 100 °C — despite `Material.latentHeatOfVaporization`'s own doc. The
  heat above the boil now turns liquid to steam at that latent heat and
  the liquid HOLDS at the boil while it lasts (the boil twin of
  `reconcileMelt`); a material with no latent heat still flashes.
- ⭐⭐ **The steam goes somewhere** (matter-model-overlaps D16–D17). What
  boils off leaves as the material's `vapourMaterial` row (water →
  `/stuff/idea/material/gas/water-vapor`), litres = boiled kg ÷ the vapor's
  density, by the one vapor route (`BiomeApi.vent`): into the chamber the
  pot stands IN when it is a lit one, else the room's air — where, tagged
  `water-vapor`, it is HUMIDITY (`BiomeApi.resolveHumidityFor` /
  `localHumidityFor` / `airFor` add its fraction over the air's saturation
  share at its temperature, `Evaporation.withVapor`, capped at 100 %). A
  boil in a shut kitchen fogs it and the drying rack by the copper dries
  nothing; the room's air changes take it back down. ⚠ A pot ON a fire
  stands in the room (its container is the room), so its steam is the
  room's. ⭐ A SOLUTION that names no vapor of its own boils off its
  SOLVENT's (`Solution.getSolvent()` — water, loaded with any row that
  authors `solidsKgPerL`): the plateau keeps the solids and discards water,
  so a copper of sugar liquor, a brine pan or a lye kettle steams the
  boiling floor like a kettle, with no row to author. A plain liquid that
  names no vapor gives the air nothing it keeps.
- ⭐⭐ **A boil concentrates** (ceramics, 2026-10-22). The steam is water,
  so what is dissolved stays behind: each boiled-off step scales the
  bulk's `dissolvedSolidsKgPerL` (or the material's own `solidsKgPerL`)
  by `before ÷ after`. Before, the solids left with the volume, and brine
  on the brine hearth never reached saturation — the crystallize arm
  never fired. Boiling down is now the hearth's road to salt, as the sun's
  evaporative window is the pan's.
- ⭐⭐ **What is IN the boil is held at the boil** (controllers-are-io D8c).
  The boil arm calls `holdAtHeatFor(bp, vessel)` on each Soilable occupant
  beside `purifyIfHeld`: the liquid's clock says how long the LIQUID boiled,
  the occupant's own says how long IT was in it, read off the vessel's
  trajectory. `ThermalMixin.onContainableAdded`/`Removed` start and stop that
  clock. See [cleanliness.md](./cleanliness.md).
- ⭐⭐ **Purification is the plateau's, not a verb's** (2026-10-19, `boil`
  retired to an alias of `heat`; the alias itself deleted by
  controllers-are-io). While a vessel's contents
  sit on the boil plateau and their material names a `purifiedByBoiling`
  arrow, `boilHeldSeconds` integrates the time at the boil off the
  vessel's own trajectory (the cocoon stifle idiom; banked on the bulk
  payload as `boilHeldS`/`boilCheckedS`, a first read looking back at most
  `PURIFY_LOOKBACK_S` and never past the trajectory's horizon); at
  `PURIFY_HOLD_S` (60 s) the material swaps. Fouled water → water, wood
  tar → pitch (tar gained a latent heat so it plateaus instead of
  flashing). No clock (a unit test, a clockless spell) means no hold.
- ⭐⭐ **A fire has power, not just a temperature** (sugar W1a, D2, closing
  the item silk left open). `Burner.heatTransferFraction` (authorable,
  default 0.5) is the share of `burnPowerW` that reaches what the fire
  heats; `deliveredPowerW()` is the product. `ThermalMixin.heatSource()`
  is the lit furnace a body is in or on, so a reader can ask the fire for
  its power as well as its temperature. The power enters as a **resistance
  in `effectiveR()`**: `R_fire = (T_fire − T_room) / P_delivered`, a
  constant of the fire. That keeps the curve one exponential, so a watched
  pot heats exactly as an unwatched one.
  - A pot **set on** a fire is in the flame, so the flame replaces the
    still-air term: `R = R_wall + R_fire`. A 30 L copper on a hearth now
    warms at the hearth's watts, where before it took the air's ~10 hours.
  - A body **in** an oven sits in the oven's hot air, so the slower
    coupling limits: `max(R_air + R_wall, R_fire)`. A loaf bakes as
    before, and a huge charge can no longer heat faster than the fire
    delivers.
  - **At the boil**, `reconcileBulkPhase` spends the fire's power at the
    boil, `(T_fire − bp)·C/τ`, over the seconds spent there. Those seconds
    come from `Piecewise.secondsAtOrAbove`, which is exact, not sampled.
    The boil clock runs for every plateau material and starts where the
    phase pass last looked: a transient stamp, seeded from the persisted
    thermal stamp after a restart. So an unread pot boils off what the
    fire gave it, not one capacity's worth per gap. With no fire the
    overshoot still stands: a pot taken off the boil boils on a moment,
    then stops.
  - Rough scale: 4 kW delivered boils off ~5 L an hour. Silk's 12 L copper
    on a range now boils dry in about three hours unattended.

## ⭐⭐ Crystallizing — the third arm (ceramics S17, W8; matter-model-overlaps D12–D14)

`reconcileBulkPhase` has three arms, and the third fires at ANY temperature,
so it runs before the boil and the freeze: **a solution sets crystals when
it holds more than its material dissolves at its heat — once something has
STARTED it** — whether the water left (a salt pan in the sun) or the heat
did (alum liquor cooling, a sugar strike in its cone). This is the one
model of graining: sugar, maple, salt, alum and saltpeter all set here, and
the strike's old drain-set swap (`becomesAs`, `drainPerBand`, the band
rule) is gone.

- ⭐⭐ **Supersaturation waits (D14).** Past saturation a liquor HOLDS until
  one of four terms fires, and there is one piece of state:
  - **a seed** — derived: the vessel holds a solid of the crop (its
    `product` or a `productAs` material) — `put piece in cone`, or the crop
    already set there. ⭐ The seed joins the first crop (its mass, and the
    piece is gone);
  - **a stir** — `payload.nucleated`, stamped by `Thermal.noteAgitated()`
    (the `stir` protocol's liquid arm, `StirTargetMixin` on `Bulkable`), and
    by every set, so a crop once started keeps growing as the liquor cools;
  - **deep cooling** — derived: held/solubility ≥ the row's
    `crystallizesTo.metastableRatio` (sucrose 1.7 — a strike cooled to 20 °C is at 1.53 and
    holds; salt 1.1; alum 1.3; saltpeter 1.4; absent = 1, any excess starts
    at once). ⭐ A crop started THIS way alone is a coarse mass, a grade
    lower;
  - **the drying edge** — derived: the liquor is losing water in the open,
    on the boil plateau or in a maturing vessel with an active batch (the
    shipped `concentrating` test) — so a salt pan and a boiling brine hearth
    behave as they always did.

  A read that finds the liquor back UNDER saturation clears `nucleated`;
  the flag rides the payload through a pour. `Thermal.supersaturation()` →
  `{ ratio, started } | null` is the read (`null` for a liquor too impure
  ever to grain); the sugar pack's `analyze boil` words a held liquor from
  it.
- ⭐⭐ **What is left is less pure (D12).** A sugar liquor carries
  `payload.purity` — the crystallizing solute's share of its dissolved
  solids — starting at the row's `crystallizesTo.purity` (raw liquor 0.8)
  and raised by
  the sugar pack's tempering and skimming. The crystals are solute ONLY, so
  for `x` kg set out of `S` the liquor left is `(S·p − x)/(S − x)` pure:
  molasses is poorer than its strike by arithmetic, and each re-strike
  poorer again. The liquor's `payload.grade` is read off its purity by the
  row's `gradeByPurity` thresholds, and a liquor under `minCrystalPurity`
  (all four facts live ON `crystallizesTo` — they are how it crystallizes,
  and a loose capability field would be a gap on every solution row)
  will not grain at all — blackstrap, which the strike arrow names by
  `ConcentrationArrow.minPurity` (it had `minBand`).

- **The facts are the solution's.** `Material.solubility: [[K, kgPerL]…]`
  (K ascending, piecewise linear, flat past the ends — `solubilityAt(T)`),
  `crystallizesTo { product, residue }`, and `solidsKgPerL`, a fresh liter's
  dissolved solids (sugar's accessor pair, copied). The bulk payload's
  `dissolvedSolidsKgPerL` (sugar's declaration, verbatim, from this file) is
  the running figure; absent, the material's own. A pour folds it by volume
  (sugar's `BulkableLogic` hunk); the evaporative maturation window rescales
  it as the volume falls (`Maturing.rescaleDissolvedSolids`) — the salt is
  conserved, so a pan of sea water at 35 g/L saturates near a ninth of its
  volume.
- **The excess sets.** `(held − solubilityAt(T)) × L` kg (never more
  solute than there is): in a mold, kept in its shape (`castInto`), its
  material the shape's — `crystallizesTo.productAs[cast template]`, else
  `product` (a cone's loaf is loaf sugar, a hogshead's block raw sugar) —
  and a crop already there of that material GROWS rather than a second one
  minting; in any other vessel, the product's own `castTemplate` beside it,
  grown the same way. Its grade is `min(batch, mould)` (`carryPayload`), a
  band lower when it started on its own. The liquor keeps its volume (a
  solute's share is small, and the volume is the water's — the evaporative
  window moves it).
- **The liquor left is saturated, and its fate is the one choice.** ⭐ While
  the vessel is still CONCENTRATING it (a maturing host whose batch is
  `active` — the pan the sun is working) it stays, its own material, so the
  total crop is the same however often anybody reads the pan. Otherwise it
  is SPENT: its material swaps to `crystallizesTo.residue` (brine →
  bittern; alum and saltpeter liquors name themselves, the mother liquor
  that goes back to the boil; a strike → molasses) and, in a mold, it runs
  off by the one drip (`BulkableApi.drip`, matter-model-overlaps D10) — into
  the vessel the mold stands in or on, else to the ground
  ([mould.md](./mould.md)). ⭐ With `crystallizesTo.drainDays` it runs out
  over those game-days (D13): two payload stamps (`liquorDrainStampS`,
  `liquorDrainDueS` — facts about the MOULD, stripped on landing like
  `faceCheckedS`), each read drips the share of what is left that the time
  since is of the time still to go, and ONE persisted wake
  (`Thermal.liquorWakeAtS`, re-armed by its setter) runs the rest out at
  the due time with nobody reading. Without `drainDays` it leaves at once,
  as salt's bittern does. ⭐ A spent
  pan's bittern with nothing under the pan runs to the ground; a pan still
  concentrating keeps its brine. A mold standing over nothing at all (no
  vessel, no floor) lets its liquor run away — the drip reports it `lost`
  (pre-merge audit: a read never throws); the CROP still needs a place,
  checked before the liquor changes.
- **The rows.** Sea water (`bulk/salt-water`: 0.035 kg/L; 0.316 → 0.329
  kg/L freezing to boiling — salt barely cares about heat, which is why it is
  made by taking the water away); `bulk/bittern`; the saltpeter liquor (0.9
  kg/L; 0.127 → 1.04 — made by cooling) and `mineral/saltpeter`; trade-dyeing's
  `alum-liquor` (0.6; 0.055 → 0.95) setting its `alum`. The `brine` profile's
  product is the brine itself taken to 3 % of its volume, and the salt is
  what that water could not keep; `food/salt`'s `castTemplate` is
  `/stuff/thing/salt-crystals`.
- **Sugar and maple (D12).** `trade-sugar`'s `raw-liquor` authors sucrose's
  solubility in kg per litre of solution (by `s = w / (1 − 0.375 w)`, the
  kernel's `solidsMassFraction`): 0.89 at 293 K, 0.98 at 323, 1.10 at 353,
  1.20 at 373, 1.38 at the strike's boil (395 K) and on up past every
  boiling point the elevation curve reaches — so the pan never grains on
  the fire (a row test walks the curve). `crystallizesTo { loaf-sugar,
  molasses, productAs: { raw-sugar-block: raw-sugar }, drainDays: 4,
  metastableRatio: 1.7, purity: 0.8, minCrystalPurity: 0.86, gradeByPurity:
  poor · fair 0.88 · fine 0.92 }`; every sugar liquor inherits them by `extends:` (caramel and
  burnt sugar null `crystallizesTo` — broken down, they will not grain).
  The four arrows stay as what the boil REACHES (syrup, strike, caramel,
  burnt): names, and no solute leaves at one. A clean strike (0.93) leaves
  first molasses at ≈ 0.89 (fair), whose re-strike leaves ≈ 0.84 (poor, under
  0.86): the season ends in blackstrap by arithmetic. Maple sap authors the
  same fields (purity 0.97, the crop `trade-forestry`'s `maple-sugar`, its
  mother liquor maple syrup, `drainDays` 1).
- ⚠ A cooling crystallization in a plain vessel (no maturing batch) sets and
  spends at the first read past saturation once started; a liquor that names
  itself as the residue keeps setting as it cools further (it is stamped
  `nucleated`), so the crop is still whole. Sugar's staged boil
  (`concentrateIfReached`) is the boil arm's sibling.

## Note — the potash build (2026-10-19)

The second consumer of the latent-heat boil plateau: lye authors
`latentHeatOfVaporization`, so an iron pot of it holds at the boil and
loses water instead of flashing empty. The pot (`trade-potash` `IronPot`)
reads the strength the sugar build's solids-keeping plateau writes and casts
black salts at saturation; its own pack-local count of the alkali was deleted
when the two converged (`potash-on-sugar`, landed with sugar, MR !439 —
[potash.md](potash.md)).

## Thermal shock is Integrity's judgment (B105)

Thermal reports the heat: a step (`setContentsTemperature` past 5 K) and
the steepest rate since the last look, off the body's own curve. How a
brittle body answers is `IntegrityMixin`'s, as an impact is:
`thermalShockToleranceK()` (`impact.shockStrain ÷ α`, raised by porosity
and grog — a refractory body counts as grog-opened — lowered by a glaze,
and ⭐ scaled by the material's thermal conductivity over a fired clay's,
`impact.shockConductivityRef` (cordage D29: a cast-iron pot, brittle by
tag, cracked at its first lye until a conducting wall counted))
and `sufferThermalShock(stepK, rateKPerS)` (past the tolerance a dunt,
twice past a crack). It was two private Thermal methods until the
ceramics review.

## A made body keeps no heat (sanitation W10b, 2026-12)

`Organism.isMadeBody()` — a body on a machine's lifecycle (`powered` / `unpowered` / `destroyed`, the constructed
people's row): thermal regulation (`regulatesHeat`) lets its core drift to the air with no shiver, sweat, work heat or
thermal harm, and metabolism (`runsOnFood`) runs no digestion or basal drain for it. ⚠ Not keyed on the absent
`Physiology` capability — 121 test files build a living body on the bare `Species` base. Stew is the one row.

## History — matter-model overlaps (MR !644, 2026-11-20)

Sugar crystallizes by solubility: a supersaturated liquor HOLDS until
nucleated (a seed, `stir` → `noteAgitated`, cooling past `metastableRatio`,
the drying edge), each pass's purity falls by the mass balance and grades
it, and a liquor under `minCrystalPurity` is blackstrap. Spent liquor drips
out over `drainDays` on one wake. `routeVolatile` became `BiomeApi.vent`; a
boiling solution steams its solvent's vapor.
- **Sleep build (2026-11-30, MR !756).** The far-past guards are retired (ThermalRegulation's with `billsTheGap`, passive Thermal's); a bed's `warmth` enters the night's rest read through the heat budget. See [sleep.md](./sleep.md).
