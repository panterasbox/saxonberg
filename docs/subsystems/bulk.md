# Bulk — continuous matter as a holder attribute

The substrate for **continuous, formless, measured matter** (liquid in
v1) — the **`Bulkable`** holder attribute: water, coffee. Bulk is the sibling of the discrete fungible-stack
substrate ([stacks.md](./glob.md)), built on a fundamentally different
premise — **bulk is not a Stuff.**

A discrete glob (30 coins) is one Stuff with a `quantity`. Bulk (0.3 L
of coffee) has no containment node and no Stuff identity at all: it is a
`{ material, amount }` **attribute of its holder** — a thermos, a mug,
the floor. Matter moves between holders through one primitive,
`BulkableApi.transfer`; every bulk verb is a thin direction over it.

Design of record: [bulkable-slate.md](../slates/engine/bulkable-slate.md) (the
holds-as-attribute reframe, the per-affordance model, the deferred
tails). This doc is the operational reference for what shipped — the
thermos slice.

## A sack — a `Package` of dry goods (the grain chain)

A sack is a `Package` row extending the commons `sack` kind
(`/stuff/thing/kind/sack`, which states `category: sack`); the `Sack` class it
was until thing-rows W4 is retired. Five things and where each comes
from: **bulk** (`BulkableMixin`), **a grade and a maker's mark**
(`CraftedMixin`), **a kind** (so an empty one says *"an empty flour
sack"* rather than reciting its description), **a temperature**, and ⭐ a
**lid** — a sack starts shut and counts in the census like any package.
Shut does not stop a pour (G1): closed means sealed to look, smell and gas.

⭐⭐ **The grade rides the PAYLOAD, never the holder** (matter-model-overlaps
D2, reversing the grain chain's rule). A batch's grade and miller are facts
about the meal, so the grind writes them onto the sack's contents; the sack
is just a sack, with a making of its own. Same convention a bottle of
graded gin follows.

⭐ `GradedReceptacle` gained `ThermalMixin` (outer of Bulkable, the
`Receptacle` rule) in the same build — which reaches **every `Package`**.
That is the point rather than a side effect: a bottled ale's freshness
gauge had been reading a default holder temperature, so a cellar and a
hearth kept identically. A corked bottle cools exactly as an open one:
only a flask is vacuum-insulated (thermal.md; a corked bottle read as a
vacuum flask until thing-rows W1).

⚠ Granular bulk still does not exist — `requiredClosureFor` answers
`liquidTight` for everything, and a sack of flour is nominal litres. See
the deferred tail.

## ⭐⭐ Composition flows THROUGH a blend

`BulkPayload.makeup` is a `CompositionEntry[]` — what went in, by Material
path and **mass fraction** of the pool (ceramics re-plan R1-D1; it was
`composition: BlendPart[]` in absolute servings). Until the grain chain, `derivePayload` made **one part
per consumed input MATERIAL**, so an input that was *itself* a blend
contributed its blend identity and its own parts were lost.

That is a hole in the middle of any chain more than two steps long.
Flour whose payload says *72 % endosperm, 28 % bran* became, at a
kneading trough, simply "flour" — and the loaf out the far end was white
however dark the flour was, silently, with nothing anywhere to say so.

The rule is now **macros in = macros out, applied to what the input was
actually made of**: a consumed input carrying a makeup expands into its
parts, each `fraction × kg` of what was consumed. A parts-less input behaves
exactly as before (one part, its own material) — pinned by a test,
because every cocktail shipped before this build depends on it.

⚠ The visible consequence: a blend built from a blend reads its inner
ingredients rather than the intermediate's name. A cocktail from a
pressed juice now lists the fruit. More honest, and a real change.

**Five links carry a composition end to end, and every one fails closed
and silent:**

| # | link | where |
|---|---|---|
| 1 | the working stamps the product payload | `ComminutingMixin.planComminution` |
| 2 | a pour banks the source's parts | `BuildContribution.makeup` |
| 3 | `derivePayload` expands a consumed input's parts | `CraftingLogic` |
| 4 | a product swap keeps the payload | `Bulkable.setBulkMaterial` |
| 5 | a tangible mint writes the merged parts | `CompositionMixin` on `Provision` |

`CompositionMixin` is link 5's home: **every food can be made of parts** —
a loaf, a sausage, a cutlet in batter — so it composes on `Provision`, and
an empty list costs nothing. It is the SAME record a bar of steel keeps
its carbon in (`makeup`, by mass fraction); `ComposedMixin`, which carried
a food's parts in servings, was absorbed into it. `Freshness.ingestPayload`
carries it to the mouth and `NutritionLabel` reads it, or the chain would
evaporate at the last inch.

### ⭐⭐ One record, by mass — and servings derive (ceramics re-plan R1-D1)

The makeup is stored as **fractions** of its host, and a part's absolute
mass is `fraction × hostKg` — a piece's `getMass()`, a pool's
`BulkSlot.getMassKg()` (litres × density). Fractions are intensive, which
is why the record survives every pour, draw, split and top-up: a half pot
poured off is made of what the whole pot was, and a top-up folds the two
by volume (`BulkableApi.blendPayloads`). The servings record it replaced
was extensive, so a pour off a pot copied the whole pot's dose into the
bowl, and a pour into a non-empty pot dropped the source's parts.

**Nothing stores a serving.** A part's servings are
`part.servingsOf(fraction × hostKg)` on the Material, over the part
material's `servingKg` (`Material.servingKgOf`: the row's authored
serving, else the `nutrition.servingLitres` dial — a quarter litre — at
its density). So every reader that scales by servings takes the HOST's
mass: `BlendLabel.toxicity`, `MaterialApi.blendToxicity` (nutrients are per
kilogram and take the mass directly, `BlendLabel.amounts`),
and the ingest (`Metabolic.ingest(…, hostKg)`, the mass of the glass or
the loaf BEFORE the draw). A full martini is gin 19 + vermouth 7; a
half-drunk one is 13; a spirit's `servingKg` is its bar measure, so a
recipe that uses it AT its measure is one serving of it. Water that joins
a blend without being part of its makeup (a working's dilution, an ice
melt) thins the fractions so each recorded part keeps its mass.


## ⭐ `category` — the vessel kind, and the tie between an empty and a product

A vessel declares **what kind it is**: `coupe`, `can`, `keg`, `sack`,
`spirit-bottle`. It is a property of the vessel, independent of what is
in it — a coupe is a coupe whether it holds a martini or nothing.

⚠ **It lives on `VesselKindMixin` (`lib/bulk/VesselKind.ts`), NOT on
`BulkableMixin`.** It rode the volume mixin until the bulk decomposition,
which handed a par key to every floor puddle, garden bed, plant pot, air
tank and watering can in the game. It is composed by the classes that
actually have a kind — `Package`, `Vat`, `CraftVessel` and everything
below them — and `MixinApi.isVesselKind` is how a reader asks.

It exists because the empty vessel row (`/trade/bottling/thing/can`)
and the product row that is that vessel filled (`…/can-of-cola`) need a
relationship a reader can ask about at RUNTIME. ⭐ Since the
template-inheritance build the product row genuinely `extends:` the
empty one, so the two are no longer strangers on disk — but `extends`
is a fact about the ROWS, and the three readers below hold live
instances whose parentage is not on them. The shared `category` string
is what an instance carries, and it stays the relationship those
readers ask:

- **The census** ([residency.md](./residency.md)) — an emptied vessel
  counts under `vessel:<category>`, so a drained can of cola joins the
  factory-fresh empties instead of hiding under `vessel:cola`. That is
  the count a deposit or returns market reads, and it is why draining
  the world's gin makes the floor genuinely short.
- **The pool** ([crafting.md](./crafting.md)) — `claimGlass` takes any
  clean empty of the right kind. A washed-out vessel and a new one are
  the same input to a fill, which is what a real line does.
- **The par sheet** ([employment.md](./employment.md)) — glassware and
  kegs are counted by kind, not by product.

Authored on **both** the vessel row and every product row over it. A
holder that declares none falls back to its primary keyword, which is
right for a fixture whose interior is permanent (a plant pot's soil).

### ⚠ OPEN — the word "vessel" is squatted by the enterable class

The vocabulary this section defines is called the **vessel kind**
everywhere (`outputVesselKind`, the `vessel:` census prefix, the
archetype `vesselKind` need) — but the bare class name `Vessel` is the
ENTERABLE container (a boat, a wagon; conveyance-domain), which is
arguably the squatter on the word. A nothing-is-legacy rename of that
class (to something conveyance-flavored) would free the term; parked
here so it isn't lost (surfaced in the fermentation MR review).

### ✅ RESOLVED — `category` now has a home a `Crate` can reach

> Was: *"`category` lives on `BulkableMixin`, so only bulk holders carry
> it. `Crate` is a `Container` and not `Bulkable`, so authoring
> `category: crate` would be silently discarded."*

⭐ The bulk decomposition moved the kind onto its own
**`VesselKindMixin`**, which depends on nothing. A `Crate` can compose it
and author `category: crate` whenever the census wants that convergence —
the blocker was never the crate, it was the kind living on the volume.
The rest of this section stands as the reason to bother.

The consequence is narrow but real: an emptied crate derives
`vessel:<primaryKeyword>` (`vessel:grapefruits`), so **empties do not
converge across a Container holder's kinds** the way empty cans converge
on `vessel:can`. Convergence is the whole point of the vessel kind — a
produce crate is a returnable transport item exactly as a can is one — so
this wants fixing before anything counts or trades `vessel:*`. Nothing
does today, which is why it is deferred rather than urgent.

⚠ **`DetailedMixin` is NOT the home** (ruled out 2026-08-30). Detailed is
about descriptions and detail keys; the vessel kind is a structural fact
about the holder, and parking it there because the three classes happen
to share it would be an accident of composition, not a design.

The real candidates, for whoever picks this up:
- **A small dedicated mixin** composed by `Package`, `CraftVessel` and
  `Crate`. A mixin for one field is heavy, but the field *is* the
  concept, which is the bar this codebase sets.
- **Reconsider whether the pool-claim needs `category` on non-Circulating
  vessels at all.** `CirculatingMixin` already owns `censusKey`,
  `isEmptyHolder()` and `holderKind()` — it would be the natural home
  except that a bar's glasses (`CraftVessel`) are not Circulating. If
  they should be, the field has a home already and this dissolves.

Whichever way: it ripples through the pool-claim (`claimGlass`) and the
par sheet (`stockSheetFor`), so it is a change, not a row edit.

## The model

### `BulkableMixin` (`lib/bulk/Bulkable.ts`)

A host composes `BulkableMixin` to carry up to two **bulk slots**, one
per affordance, each gated by an authored boolean flag:

| Affordance | Flag (`data:`) | Meaning | Example |
|---|---|---|---|
| `interior` | `interiorBulk: true` | a vessel holds liquid | thermos, mug, urn |
| `surface` | `surfaceBulk: true` | liquid pools on a surface | the floor's puddle |

The two affordances are **independent of the spatial mixins**:
interior-bulk does not require `Container` (a fluid-only thermos holds
no pens), and surface-bulk does not require `Placing` (the floor
carries a puddle without being a discrete-resting surface). Composition
is explicit per host — the auto-compose-on-every-Container question is
deferred.

A slot's persistent state (flat fields, per affordance):

- `interiorMaterial` / `surfaceMaterial` — the contained Material's
  templatePath (an identity ref; resolved on read, HMR-safe), `null` ⇒ empty.
- `interiorAmount` / `surfaceAmount` — `Quantity<'L'>`, marshalled via
  `QuantityMarshaller.pathFor('L')`. Defaults `0 L`.
- `interiorCapacity` / `surfaceCapacity` — `Quantity<'L'> | null`; ⚠ **not `interiorVolume`**, which is `ExitableVessel`'s cabin in m³ ([biome.md](./biome.md)). A tank is how much fluid you can pour in; a cabin is how much air is in it. The barge authors `interiorCapacity: 12000` and no cabin at all;
  `null` is an **uncapped** slot (a puddle). Authored only when bounded
  (omit ⇒ uncapped — the persistence layer skips absent fields).
- `closure` — the retention scale (below). Default `liquidTight`.

An **inexhaustible** source (a slot you can draw from forever that never
depletes — the coffee urn) is NOT a flag on the base substrate. It is a
focused capability mixin, `UnboundedSourceMixin` (`lib/bulk/UnboundedSource.ts`),
composed only on source fixtures (`obj/UnboundedReceptacle`). It
overrides three generic slot-policy seams the base exposes —
`getBulkAvailable` (→ `∞`), `isBulkEmpty` (→ false while filled), and
`debitBulk` (→ no-op) — so the base `Bulkable` interface carries nothing
source-specific. The richer regenerating-well model (scheduled refill
over game-time) is deferred; `∞` is the simpler demonstration.

Canonical storage unit is **`L`** ({@link BULK_VOLUME_UNIT}). Authored
or player-typed `cup` / `mL` measures convert to litres at the boundary
(`Quantity.parse` / `Quantity.to`); the converters live in
`lib/quantity.ts`. `cup` / `mL` are tagless volume units (like `m³`).

### Authoring — discrete `Thing` vs `bulk`

A content-author choice, not an engine one — the engine supports both:
**discrete `Stuff`** when a unit has shape and identity and players
treat it as countable (a loaf, an apple, a wheel of cheese, a coin;
fungible + countable → also `Stackable`); **`bulk`** when it is a
formless measured amount that conforms to its holder (water, flour,
sand, oil). The linguistic tell: *three Xs* (discrete) vs *some X* /
*200 g of X* (bulk). The same substance can be both (a wheel of cheese
and grated cheese); the shipped crossing is § `Container` + `Bulkable`'s
melt/solidify, and the conversion verbs are the slate's. Source:
`bulkable-slate` § Authoring guidance.

### `BulkSlot` — the live handle

`host.getBulk(affordance?)` returns a `BulkSlot` handle that reads and
writes the host's flat fields. With no argument it returns the single
present slot and throws when the holder has both or neither. The handle
is what `BulkableApi.transfer` operates on (and accepts `null` for the
discard sink — `drink`):

- `available()` — litres to draw FROM (`∞` for an inexhaustible
  source — see `UnboundedSourceMixin`).
- `remaining()` — litres of headroom to pour INTO (`∞` when uncapped).
- `isEmpty()` — no material, or non-positive amount (an unbounded
  source with a material is never empty).
- `getMaterial()` / `getAmount()` / `getCapacity()` / `getClosure()`.
- `setMaterial()` / `setAmount()` — the low-level primitives `transfer`
  composes (the bulk analog of `Stackable.setQuantity`).

### Closure scale — gated retention

A per-vessel ordered `closure` level governs liquid retention. It is the
vessel's inherent **construction** (a steel bucket vs a steel sieve), so
it can't derive from material; it lives on the `Bulkable` holder, **not**
on `Sealable` (which is a dynamic lid state, orthogonal and out of this
slice):

```
open < liquidTight < sealed        (default: liquidTight)
```

A holder retains matter when `closure ≥ requiredClosureFor(material)`.
v1 bulk is all liquid (`requiredClosureFor → 'liquidTight'`), so an
`open` vessel doesn't retain it — it **drains through** (below).

⭐⭐ **The closure a vessel KEEPS is not only the authored one**
(matter-model-overlaps D4): `getClosure()` returns `open` whenever the
vessel is not liquid-tight — `isLiquidTight()`, the one leak read (pores,
flaws, joints) at capacity, as a share of capacity an hour, under
`faces.holdsLiquidBelowSharePerHour` (0.05). So a cracked crock, a holed
pail, a cask with a sprung stave or slack hoops all drain a pour through,
with no host of their own deciding it (`Vat.getClosure` keeps only its
drying reconcile). What such a vessel already holds runs out on read by the
one drip ([faces.md](./faces.md) § Holding water, and porosity), with ONE
wake at the moment it runs out. A shut non-bulk container
(`Container.closureLevel`) is `open` on an unmended crack or hole, and
keeps its clause that an absorbent material wicks the wet through.
⭐⭐ **`sealed` is exercised now (the fire build, 2026-10)**, and the
phase→required-level mapping is no longer a mapping: `requiredClosureFor`
**derives** from the material's `boilingPoint` against
`atmosphere.standardK`. There is no `phase` field and no `gas` tag read —
a material that boils below room temperature wants `sealed`, and that is
the whole rule.

⛔ Exercising it found that three shipped rows authored **`closure:
none`**, which is not a `ClosureLevel`. The comparison was `NaN`, `NaN <
0` is false, and so the sap-pan, the pail and the salt-pan **retained
liquid as though lidded** — including the salt-pan whose entire mechanism
is that a covered pan does not work. `setClosure` throws on a rung
outside `CLOSURE_ORDER` now, so the next one cannot be silent.

⚠ The retention check is also not quite `closure ≥ required` for a gas:
a sealed vessel **standing open is a hole**, so the transfer step asks
the DESTINATION for its lid directly (`lidHost` / `lidStandsOpen`) and
answers `'escaped'` with the vessel's own words. ⚠ `isGasRetained` cannot
serve that check — it answers about what a slot HOLDS, not about where
matter is going.

> ⭐⭐ **That rung has named consumers now (2026-09-25), and it turns out
> to be an ECONOMY rather than a detail.** Gas cannot be held by anything
> below `sealed`, so **no vessel means no product** — which makes
> containment the whole capital story of any gas trade, exactly as it was
> historically. The first gas that is a *good* is **coal gas from the
> retort** (→ [destructive-distillation-slate](../slates/trades/destructive-distillation-slate.md)),
> not drilled gas; the first gas that is a *hazard* is **firedamp** in a
> working (→ [mining-slate](../slates/trades/mining-slate.md)). A
> **gasometer** — a `Bulkable` with `closure: sealed`, a rising bell in a
> water seal whose height is visible across a city — is the rung's natural
> exemplar and a non-gauge readout of a shared resource.
>
> ⭐⭐ **DECIDED (the fire build, 2026-10): gas is measured per VOLUME,
> and pressure DERIVES.** The question above was the right one and the
> answer is the one it points at — `getGasPressureAtm()` is amount over
> capacity, so *"how much is in there"* is a real quantity and the
> pressure is a reading of it rather than a second stored number. ⚠ The
> constraint came from a trade that does not exist yet: drilling will
> have gas at pressures a fill fraction cannot express, so the model was
> built to its requirement before it shipped. `AirTank`'s own fraction is
> unchanged and still defensible — it costs somebody the vessel.
>
> ⭐ And the read has **no figure in it**: `gasLevelWord` answers in five
> words (*full to the seal* · *riding high* · *about half down* · *low* ·
> empty), which is what makes a gasometer's bell a thing the whole yard
> can see rather than a number on a card.

### `Container` + `Bulkable` — orthogonal slots

Within one affordance, bulk and discrete contents are **independent**: a
`Container` holds its `contents` (a `Set<Containable>`) and its interior
slot, and neither touches the other. `CraftVessel`
(`Crafted(Thermal(Bulkable(Container(Good))))`) is the shipped
case — the olive is a `Containable` in `contents`, the martini is the
interior slot; `drink` drains the slot and the garnish stays. `Feeder`,
`PlantPot` and `GardenBed` compose the same pair. There is no constraint
to police (the inverse of `Stackable ⊥ Container`): a vessel that holds
formless matter is the expected composer of both. Ice is NOT the discrete
half — it is `ice` bulk moved from an ice bin, and its melt is a bulk
credit on the same slot with the temperature clamped at the melting point
([crafting.md § The glass pool](./crafting.md)). The slate's *a
`Containable` becomes bulk* hook shipped for cast Things instead: a
`Meltable` destructs into a molten floor pool and a vessel's liquid
solidifies to a cast Thing ([thermal.md](./thermal.md)).

## ⭐⭐ A slot held by a PLACE — `SourceSlot` (maritime revision 3, 2026-10-11)

`fill pail from river`, `drink from mere`, `wash shirt in river`. A shore
(a waterside place, `ShoreMixin`) is no vessel — water is cited, never
contained, and making a bank `Bulkable` would put it in
`reachable:[mixin.BulkableMixin]` and leak liquid keywords into room
scope. So `BulkableApi.slotFor(holder, via?)` routes a shore to its
`waterSlot(via)` — the shore reads the feature the player named from the
same `via` (`detailPath`); bulk never learns what a feature is — and the
shore hands out a
**`SourceSlot`** (`lib/bulk/SourceSlot.ts`, a `BulkSlot` subclass):

- what it gives is the water's read: **fresh, fouled (below an outfall
  that fouls the reach) or salt**, at **the water's temperature**;
- it **never depletes** (`available()` ∞, `debit` a no-op) — a pail is
  nothing to a river;
- one that cannot give is **empty and says why** — `whyEmpty()`: *frozen
  from bank to bank*, *which water?*, *no water in the lamps*, *you cannot
  tell what you would be drawing yet*. The controllers print it in their
  existing empty branch, so `mustHaveBulkSlot` is unchanged (a shore
  always has a slot).

Three members every `BulkSlot` gained for it, each a no-op for a vessel:
`getTemperatureK()` (the Thermal holder's; the transfer's thermal
coupling now reads the SLOT, not the holder), `whyEmpty()` (`null`), and
`settle()` (resolved at once — a source slot reads its water first, and
Fill / Drink / Wash await it). `getHolder()` is now `Stuff`, not `Stuff &
Bulkable`: a source slot's holder is a place.

⭐ **A draught, not ∞.** `drink` with no amount from a source that never
runs dry takes one draught — `bulk.draughtL` (0.25 L). The shipped tap
(`UnboundedSourceMixin`) had the same unbounded `'all'`; it closes too.

### ⭐ Water in reach — `WaterDrawableMixin` (controller-liquidity W8)

`cool`, `rinse`, `wash` and `water` each want water in reach before they
act, and each carried its own `findWater` copy, which had drifted (`cool`
never looked at a shore). The read is the SOURCE's now:
`drawWaterFor(actor)` → the source and its `WaterDraw` (material,
temperature, hardness when known), or `no-water` / `frozen`. The default
answers for a vessel: its slot, settled, holding something tagged `water`
or `brine`. It is composed only by the classes that hold water (`Tub`,
`Receptacle`, `Flask`, `Well`, `WaterStore`, `WaterFixture`), never by
`BulkableMixin` at large — a wine cask is no source — and a CRAFTED vessel
(a served glass, a made pail) says no. `ShoreMixin` overrides with the
shore's water and the frozen gate. Nothing is drawn; the verb that uses the
water decides how much.

## `BulkableApi.transfer` (`api/bulk.ts`)

The one primitive — the bulk analog of `StackableApi.applyQuantity`
(not of `split` / `merge`). It is **ungated** so controllers call it
directly; the raw slot writes it composes are the low-level layer.
Programmatic-contract violations throw; user-input failures ride the
structured-notes envelope, reusing glob's canonical `@saxonberg/types`
note kinds (`quantity-clamped`, `quantity-clamped-rejected`,
`empty-result`, `target-declined`) — **no new note kinds**.

```
transfer(from: BulkSlot, to: BulkSlot | null, amount, via?): TransferResult
```

⭐ **It is the ONE move between slots.** Anything that sends liquid from one
vessel into another — a pour, a filter's seep, a mould's spent liquor
running off into its tub — goes through it, so every fact the matter carries
(spoilage, water state, pathogens, a vessel's own surface load, the
dissolved doses, solids, hardness, ownership, the batch's grade and maker,
the receiver's survival) moves by one set of rules. ⚠ The ceramics build
hand-rolled two copies (the filter's seep and the bittern drain) and they
silently skipped most of that; the review routed both back here.

`via` is a `TransferVia`. `{ through: 'pores', arrivesAs? }` is a move
through a porous wall: what is **dissolved** passes (toxins, aromas, solids,
hardness), what is **suspended** stays behind (the microbial load, the
pathogens, blood), and the liquid may arrive as the wall's
`Material.filteredTo` (fouled river water comes through as water). The
mismatch check and the closure read the ARRIVING material.

`{ through: 'set', arrivesAs }` is its inverse — what a filter holds back, a
set lets through — and is how a mould's drainings leave a setting solid
(whey off a curd; [mould.md](./mould.md)). A sugar cone's molasses is the
crystallize arm's mother liquor, which leaves by the plain drip
([thermal.md](./thermal.md) § Crystallizing).
The **suspended** passes (the microbial load and the pathogens at the pool's
concentration: a crock of whey is a living starter because it carries the
culture, and a spoiled curd's whey cannot come out clean); the **dissolved**
passes (toxins, formed toxins, aromas, hardness); whose it is and who made
it pass (harm from the whey names the cheesemaker). The pool's **identity**
does not — recipe, makeup, appearance, keywords, age, treatment, thermal
bookkeeping, and the batch's GRADE (the mould grades its drainings, one band
below what sets) — and neither do its
water state or its dissolved-solids strength, which the set is what changed
(a sugar loaf IS the sugar): the drainings arrive as `arrivesAs`, whole, at
that material's own. ⭐ And whatever lands never carries the source
vessel's clocks: `faceCheckedS` and a mould's liquor-drain stamps
(`liquorDrainStampS`/`DueS`, matter-model-overlaps D13) are stripped on
landing. The payload is a whitelist (`throughSet`), so a field a
later subsystem declares stays with the solid until it says otherwise.

`grade` on a `TransferVia` is the batch grade what arrives carries as its
own (`payload.grade`) — how the mould grades its drainings, a band under the
pool; a top-up still takes the lower of it and what the receiver held.

⭐⭐ **Where a drip goes is not the caller's** (matter-model-overlaps D10):
the weep and the filter, a mould's drainings, a spent pan's liquor, a
percolating heap's run-off and a burst pipe's water all leave by
`BulkableApi.drip(matter)`, which asks the source what is under it
(`Containable.dripSlots()` — the vessel it is in, then on, then the floor)
and transfers into each in turn. `{ off: solid, material, litres, payload }`
is liquid a solid gives up, with no slot behind it. The whole rule is
[spatial.md](./spatial.md) § What is under it — the drip.

`amount` is a `TransferAmount`: `{ kind: 'all' }` (the whole source,
clamped to the destination's room — `drink` / `spill` / default `pour`)
or `{ kind: 'measure'; litres; mode }` (a specific volume — `fill`-to-
capacity, `sip`, `pour 2 cups`). Pipeline:

1. **Empty / unresolved source** → `empty-result`, declined.
2. **Material compatibility** — a non-empty destination must hold the
   same material → `target-declined { reason: 'material-mismatch' }`,
   declined. (Mixing is deferred.)
3. **Closure** on an `interior` destination — if its closure can't
   retain the matter, **drain through** to the floor's surface puddle
   (one level of redirection, not recursive); status `'drained'`,
   `drainedTo` set. Surface destinations always accept.
4. **Clamp** `applied = min(requested, from.available(),
   to.remaining())`. A measure shortfall: `strict` rejects entirely
   (`quantity-clamped-rejected`); `lenient` moves what fits
   (`quantity-clamped`, status `'partial'`).
5. **Apply** — debit the source (skipped for an unbounded source; a
   bounded slot that hits zero clears its material), credit the
   destination (adopting the material when it was empty); a `null` sink
   just discards. ⭐⭐ **The batch is the contents'** (matter-model-overlaps
   D2): a fresh fill (empty destination) carries the payload, and with it
   the batch's grade, maker, recipe and time made; a top-up folds the
   destination's grade to the lower of the two (one side ungraded: the
   other's stands) and never re-signs its maker or recipe. `faceCheckedS`
   — the old wall's clock — never rides a pour. **The vessel's own
   `Graded`/`Crafted` face is never written by a pour**: it is the vessel's
   making, so a fine wine in a poor bottle stays fine and the bottle stays
   poor, a ferment in a cooper's cask leaves the cask the cooper's, and a
   potter's jug filled with somebody's milk is still hers to name.

Verb-facing helpers on the same Api:

- `slotFor(holder, via?)` — resolve a holder's slot from the bound
  argument's `via` (`model.field.via`): HOW it was named. A vessel reads
  `via.bulk.affordance` (which slot); a shore reads `via.detailPath`
  (which water). One argument, so no caller passes a holder-specific
  field.
- `amountFromOption(raw, of, fallback, exact?)` — what `--amount` says, in
  liters; a weight by the density of what is poured. `null` for what is no
  amount, or a weight of matter with no density: the verb refuses it
  (`not-a-measure`) and never pours everything instead.
- `floorSurfaceNear(near)` — walk the containment chain to the
  location's floor surface slot (the `spill` target and the
  drain-through destination).
- `floorPuddleSummary(location)` — the room-view puddle line for
  `LookController` (the floor is excluded from the contents list).
- `ingest(actor, material, litres)` — hand consumed matter to the
  actor's `ingest` seam.

## Material identity (`lib/material/Material.ts`)

`Material` composes `PerceptibleMixin` (a keyword pool) and carries an
`appearance` phrase. It does **not** compose `Visible` / `Named` —
substance identity stays out of the perception-target machinery, so
material keywords never leak into room scope.

- **keywords** drive material-keyword resolution (`drink coffee` finds
  the holder).
- **appearance** is the rendered phrase, composed two ways: the verbs
  speak it (`You drink the dark coffee.`), and it rides a
  holder's **description**.

Demo Materials (`coffee`, `water`) are **flat** — appearance + keywords
only, no composition / chemistry depth (fidelity is demand-driven;
nothing in this slice reads past appearance + keywords).

#### Why a Material is modelled at the granularity its interactions read

`Material` carries real chemistry (formula, molar mass, `composition`
weight-fractions, edibility/toxicity — [race.md](./race.md)); that depth
is a **capacity, not a mandate**. The rule: **model a substance at the
granularity its interactions actually read.** Coffee's interactions need
a liquid, an appearance, a caffeine effect and *hot* — none reads a
water-fraction — so coffee is a flat Material and the water in it is
*presumed*; decompose into constituents only when some interaction has
to see them, which for a drink is ~never. Two distinctions this fixes:
**different substance vs. different phase** (bean → brewed coffee is two
Materials related by a process, extraction; ice ↔ water is one Material
in two phases — never conflate a chemical transformation with a phase
change), and **capacity ≠ mandate** (the substrate's *ability* to model
deep chemistry must never leak into *forced* fidelity). What keeps it
honest is a three-layer stack: the **substrate** (materials, bulk,
surfaces, `transfer`, effects — can go deep, defaults shallow); the
**game**, a curated *legible* rule layer on top (oil pool + flame →
spread; poison coats a blade; water conducts) that is **authored, not
simulated** — emergence from a small learnable rule set, not from
physics fidelity; and the **education dial**, the real chemistry an
opt-in the teaching content turns up (Gus's coffee stays *coffee*; a
chemistry lesson models the solution). The general principle is
[design-philosophy.md § The principle](../design-philosophy.md); the
design DNA is MUD bones (the parser, rooms as stagecraft), NetHack's
everything-interacts density got through **composition** rather than
per-case code, and Larian's legible chemistry set — whose surfaces and
clouds ARE this doc's surface-bulk / spill / coat / drain machinery, and
the proof the substrate is fun when the rule layer on top stays legible.
Source: `bulkable-slate` § Material fidelity · § Influences.

### `getContentsDescriptionFor` — the contents augmenter

How a bulk-bearing vessel names itself: **mechanism and presentation are
separate layers.** The vessel + `Material` split is how the thing works
(drink, pour, decant, deplete); the **short is authored per row** and
never composed from them — *"a can of cola"*, *"a healing potion"*, *"a
waterskin"* are literary choices, and *"a vial of X"* is never forced.
The **long** is where the contents show: `bulkContentsAugmenter` (a
`MarkupAugmenter` on every long-description path) appends one sentence
per non-empty slot — *"It holds <contents>."* / *"A puddle of <contents>
pools here."* — and an empty interior slot on a host with a vessel kind
says *"The <kind> is empty."*, so a drained can stops reciting its
authored row. The phrase is `host.getContentsDescriptionFor(viewer,
affordance?)`, **per viewer**: an `Identifiable` material routes through
`describeFor` (a stranger reads *"an iridescent crimson potion"*, a
learner *"a veiling draught"* — [magic-items.md § Potions ride the
MATERIAL](./magic-items.md)); otherwise the blend payload's `appearance`
first (a mixed drink names itself, not its base material), then the
material's own. It reads the payload, not `BlendIdentity`, because
`lib/bulk` may not import `lib/craft`. ⭐ A vessel with no pour that holds
something else is not empty: `holdsMoreThanPour(viewer)`, which answers no by
default. A vessel that is a container too answers for what stands in it
(`CraftVessel`, the hopper, the sugar copper, the salt pan), and one being filled
for what a cook has put in (`CookPot`, `DoughTrough`). ⭐ **Food says how it stands**
after that (`foodStateAugmenter`): burnt off its record (`BlendLabel.isBurnt`),
and *It is too hot to eat in a hurry.* or *It has gone cold.* from the tongue
(`TasteModality.heatLine`), as a piece says it of itself. Amount-aware phrasing (*a splash /
a glass / a pool*) is not built — the slate's open tail.

### `BulkPayload` — what a blend IS, and nothing else

A **derived mixture** (a plated stew, a mixed cocktail) can't be a
Material row without making the material library boundless (the
fixed-vocabulary rule, [race.md](./race.md) § Material). So each slot
optionally carries a **`BulkPayload`**, while the slot's material stays
ONE generic substance (`/platform/idea/material/cooked`,
`cocktail/mixed`). Cleared whenever the slot empties; `transfer` carries a
copy into an empty destination. A payload-less slot behaves
byte-identically to no payload at all.

⭐⭐ **It carries only what cannot be derived.** It used to hold twelve
fields — a Material row's whole identity and metabolism face — which is
how a continuous-volume type came to name seven subsystems' vocabulary
and why `lib/bulk` imported `lib/metabolism`. The bulk decomposition
reduced it to facts nothing else can recover:

| field | why it cannot derive | declared in |
|---|---|---|
| `makeup` | **what went in** — Material PATHS + mass fractions of the pool. Everything below reads this. | `lib/material/Composition` |
| `recipeId` | which recipe made it. Not a property of the ingredients: the same inputs worked by a cook and a bartender are different makings. | `lib/bulk` |
| `choices` | what the cook chose to put in it, in words: the part of a dish's name its recipe cannot say. | `lib/craft/BlendIdentity` |
| `startedOn` | somebody has eaten or drunk from it, so no recipe reaches for it by itself. | `lib/craft/Ingredient` |
| `handCarried` | what an eater's hand left in it, and whose. | `lib/cleanliness/CarriedLoads` |
| `cookedAtK` | the temperature the working REACHED. The heat-labile toxin kill depends on it. | `lib/bulk` |
| `appearance` | ⚠ a boundary: rendered by `bulkContentsAugmenter` in `lib/bulk`, which may not import `lib/craft` to ask the recipe. | `lib/bulk` |
| `keywords` | ⚠ how the blend is FOUND. A missed lookup is not a degraded reading — it is an object that stopped existing. | `lib/bulk` |
| `formedToxins` | toxins that AROSE (a spoiled batch's ptomaine). Nothing in the composition implies them. | `lib/metabolism` |
| `maker` · `grade` · `craftedAt` | ⭐ the batch's making — who made it (an identity path), how well, and when. A fact about the contents, not the vessel: the batch is the payload's (matter-model-overlaps D2). Absent = nobody made it / ungraded (not `fair`). | `lib/craft/Crafted` |
| `freshness` | live state: microbial load + its clock stamp. | `lib/material/Freshness` |
| `purity` · `nucleated` | ⭐ a crystallizing liquor's state (matter-model-overlaps D12, D14): the solute's share of what is dissolved — raised by tempering, lowered by every crop by the mass balance — and whether something has started it. Neither is in the row: the same strike is pure or poor by what was done to it. | `lib/thermal/Thermal` |
| `liquorDrainStampS` · `liquorDrainDueS` | a mould's spent liquor running out over its days (D13) — a fact about THAT mould, stripped on landing. | `lib/thermal/Thermal` |

Everything else is **read**: the tastes and the tags (`BlendLabel` unions
the ingredients', each part's at what heat has made of it: `CompositionEntry.changes`), the whole nutrition label (`BlendLabel`, each part's
servings derived from its share of the host's mass — which is why the
makeup carries shares), the name and
the discipline (`BlendIdentity`, off the recipe, falling back to the
Material).

⭐ **The declared-elsewhere rows are the interesting part: a value object cannot
compose a mixin, so the subsystems that own those facts declare their
fields by DECLARATION MERGING from their own folders.** That is the
payload-shaped equivalent of composing a mixin, and it is a technique the
tree already used — `Engaged`, `CombatSession`, `AbortReason` and
`Bulkable` itself (on the MQL types). It is why `lib/bulk` imports no
subsystem but `lib/material`, and `pnpm lint:imports` holds that.


### Whose a liquid is — `contentsOwner` (potash build)

A liquid bears no title, so whose it is rides its payload:
`contentsOwner`, declared by chattel (`lib/chattel/ContentsTitle.ts`).
An empty destination takes the source's payload whole; a top-up blends by
**agreement** — untitled water makes no claim, two owners make it
nobody's. A pour into a full vessel says so (*"… is already full"*), not
*"nothing to pour"*. See [chattel.md](./chattel.md) § the communal oven.

## MQL surface

A holder's bulk is a non-Stuff facet reached exactly like a `Detail`:
the **holder** Stuff lands on the target field, and a `via.bulk` facet
(declaration-merged onto `MqlMatchVia`, colocated in `Bulkable.ts`)
marks "you reached this holder through its bulk":

- **`:b` transform** (`thermos:b`) — keeps the holder, stamps
  `via.bulk = { affordance: 'interior' }`; capability-gated (drops
  non-holders), like `:i`. `:B` is unallocated (a bare `B` lowercases to
  a `'b'` keyword filter → empty).
- **material-keyword** (`drink coffee`) — the holder answers to what it
  holds: `BulkableMixin.getKeywords` folds in `getHeldKeywords(affordance)`
  (the blend's words, else the Material's, and its name) for each
  non-empty slot, and MQL attributes a match on those words to the slot
  (`via.bulk`) — the holder is the matched Stuff (controllers-are-io W2).
- **`MqlQuantity` measure variant** — `value.kind: 'measure'` carries a
  serializable `{ value, unit }` (the `Quantity.toJSON` shape, not a
  live `Quantity`).
- **`:{N unit}` formal** (`water:{2 cups}`) — `parseQuantity` reads a
  unit bareword after the integer via `QuantityApi.resolveUnitToken`.
- **natural-language measure** (`pour 2 cups water`) — a `desugar`
  branch consumes `<int> <unit>` before the bare-count capture
  (prep-split happens first in the matcher, so desugar only ever sees
  the field's own text). The unit lexicon lives on `QuantityApi`
  (`resolveUnitToken` / `isUnitToken`) — one home for both parser and
  desugar, no free module.

## The Floor (`obj/Floor.ts`)

The floor composes `BulkableMixin` with a `surfaceBulk` slot, so a
spilled, over-poured, or drained-through liquid pools as the floor's
**surface** bulk (a puddle). The floor stays an `Adornment` fixture
(excluded from the room's enumerated contents), **NOT** a placement:
discrete containment is untouched — an apple dropped in the room is
still `container = room`, a sibling of the desk, not *placed on* the
floor. A puddle is the floor's attribute, not a Stuff. The default-floor
seed (`generic-objects/content/stuff/thing/surface/default-floor.yaml`) carries an uncapped
surface slot, so any room with a floor can pool.

## Verbs (`content/platform/cmd/bulk/`, `platform/idea/cmd/bulk/`)

A `bulk/` command category — `fill` / `pour` / `spill` / `drink` /
`sip` — each a thin direction over `transfer` (`void` + envelope, no
`success` flags). The verbs are **carried by the holder** (the
Thermometer-carries-`measure` pattern): `BulkableMixin` contributes them
in the `inventory` / `peers` / `environment` buckets, so they light up
whenever a Bulkable is reachable — not minted from a bespoke verb mixin.

⭐⭐ **`pour` is one act** (controllers-are-io D12): one view, `target:
PourTargetMixin`, one controller. `BulkableMixin.receivePour` is a thin direction
over `transfer` and holds what the pour credits (the rack, the cut, the mould's
fill); `ManualBuildMixin.receivePour` banks a serving or an ingredient. A pot or a
trough composes both: a graded bottle is a serving, an ungraded jug is an ordinary
pour into the holder beneath, and `PourTargetMixin`'s default hands the question
down rather than shadowing it. `KNOWN_COLLISIONS` went with `pour`, its last row.

| Verb | Shape | Amount |
|---|---|---|
| `fill X from Y` | fill to capacity | measure = X's remaining headroom |
| `pour X into Y` | holder → holder | the source measure hint, else all |
| `spill X` | holder → floor surface | all |
| `drink X` | holder → discard sink | all; fires `ingest` |
| `sip X` | holder → discard sink | a fixed small measure; fires `ingest` |

Four verbs joined the category later, each still a direction over
`transfer`: **`eat X`** — the solid analog of `drink`: a sitting's share off
a solid or out of a dish (`Helping`), the rest left where it is
([metabolism.md](./metabolism.md#-a-bite-takes-its-own-weight)); **`water <plant> [with <source>]`** —
`drink` with the plant's moisture reserve in place of `ingest`
([husbandry.md](./husbandry.md)); **`feed <bed> [with <source>]`** —
`water`'s twin, line for line, crediting compost to the ground's nitrogen
reserve ([smallholding.md](./smallholding.md)); **`vomit`** — the
voluntary purge of the digestion buffer's un-absorbed pools
([metabolism.md](./metabolism.md)). `scoop` (surface → carried holder)
was designed and is not built; none of the bulk verbs is durative.

### The ingest seam (`lib/creature/Creature.ts`)

`drink` / `sip` hand the consumed `{ material, amount }` to
`Creature.ingest(material, amount)` (via `BulkableApi.ingest`): a per-entity
method, not a registry (substrate has no content hooks). `MetabolicMixin`
(composed on `Creature`) answers it with `ingest(material, amount, phase,
payload, hostKg, share)`: it reconciles first, caps intake by the digestion
buffer's liquid / solid sub-volume, returns the liters accepted, and routes
what the record says went in to its handlers
([metabolism.md § The digestion buffer](./metabolism.md)). Arcana's
`PotableMixin` rides the same bridge, so a draught's effect fires on every
ingestion route without bulk importing magic
([magic-items.md](./magic-items.md)).

The [respiration](./respiration.md) **air tank** (`obj/AirTank.ts`, a worn
`Bulkable` whose `interior` is `air`) is another consumer of this surface:
the body taps the tank with `BulkSlot.debit` as a depleting carried supply
while submerged, and a depleted tank is refilled via `BulkableApi.transfer`
from an air source — no new bulk machinery.

## Demo content

- Materials: `coffee`, `water` (`seeds/lib/material/bulk/`).
- Holders: one `Receptacle` class (`obj/Receptacle.ts` =
  `BulkableMixin(Good)`, fluid-only — not a discrete `Container`, and
  named to stay clear of the existing enterable-`Vessel`) backing four
  rows (`generic-objects/content/stuff/thing/vessel/`): the unbounded coffee `urn`, the portable
  `thermos`, the destination `mug`, and the `open`-closure `colander`.

## Deferred tails

Each lands in a named home later; none is in this slice.

- **Mixing / solutions** — same-material accumulation only; cross-
  material is rejected, not blended.
- **The `sealed` / gas closure level** and the per-`Material` phase →
  required-level mapping (gas → `sealed`, granular → `open`).
- **The "everything is on a surface" containment inversion** — this
  build adds surface-*bulk*, not the discrete-resting refactor.
- **`Container` + `Bulkable`** (ice cube in water) — **shipped** as
  `CraftVessel` (§ `Container` + `Bulkable` above); the demo vessels stay fluid-only.
- **Universal auto-compose** into Containers / Surfaces.
- **Amount-aware `appearance`**, capacity↔collision unification,
  food-prep conversion verbs, thermal (hot coffee staying hot).
- **Consumption consequences** — **shipped**: `MetabolicMixin.ingest`
  ([metabolism.md](./metabolism.md)); see § The ingest seam.

## File map

| File | Role |
|---|---|
| `lib/bulk/Bulkable.ts` | mixin + `BulkSlot` + closure scale + `via.bulk` + `requiredClosureFor` + `getContentsDescriptionFor` |
| `lib/bulk/UnboundedSource.ts` | `UnboundedSourceMixin` — inexhaustible-source override (urn) |
| `lib/bulk/SourceSlot.ts` | `SourceSlot` — a slot held by a place: the water a shore is beside |
| `obj/UnboundedReceptacle.ts` | the urn's class (`UnboundedSourceMixin(Receptacle)`) |
| `api/bulk.ts` | `BulkableApi.transfer` + `slotFor` / `amountFromOption` / `floorSurfaceNear` / `floorPuddleSummary` / `ingest` |
| `platform/idea/cmd/perception/LookController.ts` | room-view puddle line (the only non-bulk file the build touches) |
| `lib/material/Material.ts` | `PerceptibleMixin` + `appearance` |
| `lib/quantity.ts` | `mL` / `cup` units + converters |
| `api/quantity.ts` | `resolveUnitToken` / `isUnitToken` |
| `api/mql/{lexer,parser,resolver,desugar,scope-walk,types}.ts` | `:b`, material-keyword, `:{N unit}`, measure variant |
| `obj/Floor.ts` | surface-bulk on the floor |
| `content/platform/cmd/bulk/`, `platform/idea/cmd/bulk/` | the verb roster |
| `lib/creature/Creature.ts` | the `ingest` seam |
| `base-library/content/stuff/idea/material/bulk/`, `generic-objects/content/stuff/thing/vessel/` | demo content |

## Cross-references

- [stacks.md](./glob.md) — discrete sibling; reused notes + result-slot
  patterns.
- [quantities.md](./quantities.md) — `Quantity<U>`, unit catalog,
  marshallers (volume units added here).
- [race.md](./race.md) — `Material` (gains `PerceptibleMixin` +
  `appearance`).
- [mql.md](./mql.md) — `MqlMatchVia`, the `via.detailPath` precedent,
  the `:b` transform home.
- [response-envelope.md](./response-envelope.md) — note kinds.
- [bulkable-slate.md](../slates/engine/bulkable-slate.md) — design of record.

---

## History — the whiskey build (2026-10-04)

**A new policy seam.** `getBulkPayloadForDraw(affordance, litres)` on
`Bulkable`, `payloadForDraw(litres)` on `BulkSlot`. The base impl returns
the slot's own payload, so nothing changes for any composer; a host whose
interior is **not homogeneous** overrides it. ⚠ It takes the litres
because a draw that straddles a boundary is two things at once — see
[fractionation.md](./fractionation.md).

**A new declared payload field.** `dissolvedToxins`, from
`lib/metabolism/DissolvedToxins.ts` — the `formedToxins` move, for a dose
that is a **concentration** (mg/L) rather than a per-serving amount, so it
blends by volume on every pour and scales with litres drunk at the ingest.
`lib/bulk` still never learns the word toxin.

**⚠⚠ Two behaviour changes in `transfer`, and both are doctrinal:**

1. **A top-up is weakest-link on the grade.** Identity rides into an
   empty destination only, as before — but quality is a property of the
   *matter*, and without this, pouring good into bad left `poor` while
   pouring bad into good left `fine`: the same mixture with two answers,
   and the second was a laundry. The maker's mark is untouched either
   way; a top-up never re-signs somebody else's work. (Both now read and
   write the payload's `grade`, not the holders' — D2.)
2. **The drawn payload comes from `payloadForDraw(applied)`**, read after
   the clamp, not from `getPayload()`.

**⚠ The insertion count is now EIGHT.** `transfer` carries freshness,
water activity, pathogens, blood identity, thermal, the payload copy, the
batch-identity carry (since matter-model-overlaps W1, the payload's own
grade top-up) and the dissolved blend. `maturation.md` named
poisons as the moment to generalise to a host-side participant hook, and
this build made the eighth in the shipped shape and **filed the refactor
with its count** rather than doing it — per *census then ratchet*, because
refactoring four shipped blends inside a feature build would have hidden
the feature.

---

## History — the whiskey-STYLES build (2026-10-05)

**⭐⭐ One fold, three call sites: `BulkableApi.blendPayloads`.** A new
Api static (logic on `BulkableLogic`) folds exactly the **per-litre
payload domains** of two bodies of matter — `dissolvedToxins`,
`dissolvedAromatics`, and `maturedDays` as a MINIMUM — and returns a
payload based on the destination with every other field untouched.

⛔⛔ **It exists because a RECIPE did not blend.**
`CraftingLogic.applyBulkOutput`'s authored-material branch set the output
material, the amount and the maker, and **carried no input payload at
all**. So a recipe was the one way matter could move in this game without
its concentrations moving with it: vatting two badly-cut bottles produced
one that read clean, and every pour-side anti-laundering guard
(`DissolvedToxins`, `Contamination`, `Freshness`) could be walked around
by anybody with a recipe. The slate's *"blending needs no new mechanism"*
was true of the SLOTS and false of the payload.

The three sites: a **pour** (`transfer` step 5, replacing the inline
toxin block), a **recipe's bulk output**, and a **grind**
(`MillController.fill`, which cloned a fresh sack and dropped the source
payload on the floor — so smoke in a peated malt vanished at the
millstones).

⚠ The insertion count in `transfer` stays at **EIGHT**: one block became
one call. This is the first piece of the participant-hook refactor
actually extracted, taken only as far as the facts forced.

**⭐ The arithmetic was promoted, not the field.**
`lib/bulk/Concentration.ts` holds the volume-weighted blend for both
concentration kinds; `DissolvedToxins.blend`/`.isClean` forward onto it
and `DissolvedAromatics` ships **no forwarders at all**, because
`lint:lib-statics` is a ratchet and a static that only forwards is what
it counts down. `labileAtK` keeps working without `Concentration` naming
it: the fold reconciles every non-`amount` field by **filling gaps and
never averaging**, which is exactly the rule a physical constant of a
substance needs.

**Two new declared payload fields**, each from the subsystem that owns
the word (`lib/bulk` still learns neither):

| field | from | folds by |
|---|---|---|
| `dissolvedAromatics` | `lib/metabolism/DissolvedAromatics` | volume |
| `maturedDays` | `lib/maturation/Maturing` | **minimum** |

⚠ `maturedDays` is the one domain on the payload that is not a weighted
mean, and deliberately: an age statement means the youngest thing in the
bottle.

**⚠ One behaviour change.** `applyBulkOutput` now stamps
`payload.appearance` from the recipe's `outputAppearance` on an
authored-material output, which that branch had **ignored** — so 22
shipped recipes authored prose that never rendered. Seven of them say
something the material cannot (`crush-comb` and `spin-comb` are two
recipes for ONE honey material whose whole difference is how the honey
looks; `flatbread` and `lean-loaf` likewise for bread); the other fifteen
were duplicates or weaker restatements of the material's own line and
their keys were **deleted**, so no shipped prose regressed.

## The pump build (2026-10-09)

- A tap can be plumbed to a main (`WaterFixture.suppliedBy`): its
  `isBulkEmpty` / `getBulkAvailable` policy seams answer empty while the
  main reports a state. See [pump.md](./pump.md).
- ⚠⚠ **`closure: open` means NOT LIQUID-TIGHT**, not *no lid*: every liquid
  requires `liquidTight` (`requiredClosureFor`), and the lid question is
  `sealed`'s. The pail shipped `open` and drained every fill to the floor
  (found by the pump drive; fixed). `salt-pan` and `sap-pan` still say
  `open` — their trades' question.

## The dairy build (2026-10)

- ⚠ **Finding, recorded not fixed:** `transfer` checks closure and blends
  heat, and never asks whether the RECEIVING vessel can take what is
  poured — molten copper into a wooden pail is accepted and the pail just
  gets hot. The first build that melts a vessel owns it.
- ⚠ **Fixed: the `UnboundedReceptacle` row had no interior.** It is the
  transient source a take pours N litres out of (`Producing.pourTake`, the
  smelt's crucible run); with no `interiorBulk`, `slotFor` found no slot
  and every milking into a pail kept nothing. Unit tests stubbed the
  source with an interior, which is how it hid; the row authors
  `interiorBulk: true` now.

## History — matter-model overlaps (MR !644, 2026-11-20)

The batch's grade, maker and craft time ride the PAYLOAD
(`carryBatchIdentity`/`carryTopUpGrade` deleted; a top-up takes the lower
grade), so a vessel keeps its own making. One leak read
(`leakLPerHour`/`isLiquidTight`: pores · flaws · joints) decides every
vessel's `getClosure`; one drip (`BulkableApi.drip`: in → on → the floor,
else `lost`) replaced five receiver finders; the wall's exchange moved to
`Faced.exchangeWith`; `BulkableMixin` answers `stir` (`StirTargetMixin`).

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Choosing Where a Drip or a Vapor Goes — the Source Decides
> **ap** · reach `local:bulk` · guard `judgment` · caught `drive` · live
> **Rule:** Don't pick where a drip or vapor lands — call BulkableApi.drip / BiomeApi.vent and let the source route it.

A liquid leaving a vessel (a weep, a leak, a mould's drainings, a heap's
run-off) and a vapor leaving a liquid or a solid each have ONE route, and
the caller never picks the receiver (matter-model-overlaps D10, D16). Five
drip sites and six vapor sites each used to walk their own chain, and they
disagreed: one fell back to the floor, one to nothing, one to the vessel's
own outside.

| Don't | Do |
|---|---|
| walk `getPlacement()` / `getContainer()` for "what is under me" and `transfer` into what you find, or fall back to `null` | `BulkableApi.drip({ from, litres, via? })` (or `{ off, material, litres, payload }` from a solid) — it asks the source's `dripSlots()` (in → on → the floor), skips a vessel holding another liquid, and reports what soaked away or was `lost` |
| hand a vapor to a Burner, or `addAtmosphereContent` on the room, by hand | `BiomeApi.vent({ from, material, litres })` — head → chamber → room; a scope open to the sky takes none |

A holder that passes a drip on (a mould's open foot) answers the hook
`Bulkable.passesDripsThrough()`; nothing narrows on what it is. See
[spatial.md](./spatial.md) § What is under it — the drip and
[biome.md](./biome.md) § The one vapor route.
