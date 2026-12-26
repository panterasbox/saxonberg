# Ground — what you are standing on

**The build:** `build/ground`, MR !283, 2026-09-24. Its slate, requirements and
plan retired into this doc at the pre-merge sweep.

Before this, three different things were called *ground* and none of them
answered the question a player asks by standing somewhere:

| | owned by | answered |
|---|---|---|
| the **column** — strata, the orebody | `trade-mining`'s `Deposit` | only where a mine was cut |
| the **surface character** — texture, drainage, pH | `trade-farming`'s `GroundCharacter` | only where a field was ploughed |
| the **floor** — the thing you sit on | a `Floor` row 27 rooms authored | almost nowhere |

⭐ And the third was not merely sparse: `sit`, `lie` and `kneel` were
**refused in the room a brand-new character opens their eyes in**.

---

## Three claims, and the rest follows

**1. Every Location has a floor, by construction.** `Location.ensureFloor()`
runs at `onCreate` — the one lifecycle every clone *and* every `create`
passes through, which is why a warren-minted Lounge room gets its floor from
the same line an authored room does. A room opts out with
`noDefaultFloor: true`; the void is the only shipped user.

⚠ That is why `onCreate` sits in `Location`'s **base** stack.
The mixin's default hook is a **non-chaining no-op**, so a second
composition anywhere above the base *swallows* the base's — which is what
the ten Location classes that used to compose it individually would each
have done. Every override in the family now chains `super.onCreate()`,
and `lint:ground` clause (e) is what keeps it that way.

**2. A floor knows what it is made of, and never has to be told.** Five
rungs, authored first, resolved once at attach and stamped — because every
consumer of a floor's material is synchronous and rung 3 is not:

1. the floor row's own `_materialPath`;
2. the Location's `floor: { material }` spec;
3. **if on grade** — the ground beneath, through a `GroundSource`;
4. `Location.floorDefaults(onGrade)` — the room-kind default;
5. the plain default (a plain floor is a board floor).

⚠ **What the ladder stamps, it loads.** Rungs 2, 4 and 5 stamp a material
PATH, and every reader is synchronous, so `resolveUnderfoot` ends by citing
the stamped material (`MaterialApi.materials().ensureCited`, load-on-use
D2a). Until 2026-11-17 it loaded none of them, and the first `look` or `go`
to read a room's authored `floor: { material }` threw
`DocumentNotResidentError` — `go hesper` at the estuary mouth, its tidal mud
(found by the zone-instancing drive; master threw it too).

**3. The KIND is derived, never authored.** `f(materialClass, onGrade,
worked, standingWater)` over `GROUND_KIND_FOLD`, closed at eleven words:
`rock · set-paving · slab · earth · mire · beaten-floor · loose · boards ·
plate · ice · contrived`. ⭐ `ice` (*"frozen hard"*, from the `ice`
material class) is the one word added since this build: a frozen pool's
sheet IS the ground, and `contrived` would be false of a sheet you stand
on — a puddle frozen over elsewhere stays its earth kind with a skin
(below).

⭐ The point of deriving it is that **two rooms paved in the same stone read
the same without anybody having chosen it** — there is no `kind:` field for
two authors to disagree in. The market square and the goods yards are the
shipped proof, and they reach the same answer from *different rungs*.

⭐ And `contrived` is what lets the list stay closed: a material the fold
does not recognise gets an honest answer and everything downstream keeps
working, so an author can invent matter without a kernel MR.

---

## The two questions that are NOT the same question

> (rubber build) A storey standing `on:` another — a roof terrace — has
> the roof of the place below for a floor: `isOnGrade()` answers `false`
> there. Every other floor keeps the derivation below unchanged.

1. **Is there a floor here at all** — is this place *standable*?
   `noDefaultFloor`. Defaults to yes.
2. **Does the ground continue beneath it** — `onGrade`? Tri-state, `null`
   meaning *derive*: on grade iff the room is **sky-exposed** or sits
   **below datum**.

⚠⚠ Conflating them is the trap. A flying-only room **is sky-exposed**, so
deriving existence from `onGrade` would hand it an *earth* floor and you
could sit down on the sky; a mid-column water band **sits below datum**, so
it would floor open water when only the **bed** has ground under it. Neither
exists in the game yet — the declaration and its test ship so the builder
who arrives finds the seam. See
[underwater-slate](../slates/engine/underwater-slate.md): *a band is not
standable; its bed is.*

⚠ `onGrade`'s sky-exposure limb is only as live as the biome roster —
`BiomeApi.isSkyExposed` answers `false` when no biome resolves, and
a biome loads as its place's constituent (there is no biome catalogue);
see [biome.md](./biome.md).

---

## `/system/ground` — the pack

`Deposit` (the column) and `GroundCharacter` (the surface) live here, not in
the two trades that used to own them. ⭐ The `/system/` test is *a system is
true whether or not anyone is participating in it*: geology is there with
nobody mining and dirt is there with nobody farming. While they were a
trade's, a wood could not read its own ground, a quarry would have had to
depend on a mine, and the kernel's floor had nothing to ask.

⚠ **A system's classes are the pack's; its instances are the realm's.** The
Ferrow deposit stays in `rejection` and names `/system/ground/idea/Deposit`.
Same split as `Locality` and `Government`.

Both models compose **`GroundSourceMixin`** — the capability the *kernel*
declares and the *pack* implements, because the kernel cannot import a pack
and a pack cannot add a field to a kernel class (the failure already
recorded in `SpatialZone.ts`, where the two citations sit as strings the
kernel interprets nowhere). The **address** crosses the seam, never a seed:
each model derives its own.

⭐ **The shape's second instance is the shore** (maritime revision 3):
`WaterSourceMixin` (`lib/place/WaterSource.ts`) — a waterside place
cites a water as a string the kernel never parses, and the water pack's
`WatercourseCatalogue` (a reach) and `WaterExpanse` (a sea) answer for
it, found the same way (a cited path is its own source; else the realm's
default, `water.sourcePath`). See [fishing.md](./fishing.md) § the shore.

⭐ They do not overlap. A character answers within its `topsoilM`; a column
answers from the collar down. That boundary is what lets a field read loam
while the gallery beneath it reads its host rock — **one ladder, two
sources, nothing arbitrating.**

`StrataMixin` (the pack's `lib/`) holds the five position reads lifted out
of `WorkingMixin`, which composes over it: knowing where you are in the
column is the ground's business, cutting it is the trade's.

---

## Reading a floor

⚠⚠ **`floor` and `ground` are keywords on the CLASS, not on the row.** The
MQL scope walk pools a thing's own `getKeywords()`, and `DetailedMixin.getKeywords` folds
in a detail by its id `[<its id>]` and **never** its authored `keywords:`. So a
floor row's `details.floor.keywords: [ground]` is dead text — and attaching
a floor row to all 139 Locations would have fixed `look floor` while leaving
bare `sit` broken. `FloorMixin.getKeywords()` unions both words;
`lint:ground` clause (d) makes every row say them out loud as well.

⚠ For the same reason a floor row must **not** author a detail named `floor`
or `ground`: the detail wins the resolve, and a detail renders without the
host's `markupAugmenters`, so the derived sentence vanishes. Clause (f).
Details naming a real sub-feature — the crossing's worn track, the goods
yards' gutter — are the opposite case and are what details are for.

**One read for the room's floor: `Adornable.getFloor()`**, returning
`FloorThing`. Three resolvers used to answer it three times by scanning
fixtures-then-contents for any Bulkable with a surface slot; they all ask
this now and keep their own `hasSurfaceBulk()` check, because a dry posture
floor is still a floor and a puddle still needs the slot.

⚠ A floor is a **fixture** — in `Adornable.fixtureSlots`, not in contents.
Two consequences that cost real defects: presence cannot keep it resident
(hence `AdornmentMixin.canEvict`), and it has no container (hence
`VisionModality` resolving a fixture's light to its **host's**, without
which every fixture in the game rendered as *"something"*).

---

## What it costs

Measured at the build (400 clones each way, in-memory store):

```
a room clone   bare 0.519 ms   →   floored 1.282 ms   (+147 %, +0.76 ms)
```

⭐ **Cloning a room costs one more object, and that roughly doubles it** — but
the absolute number is what matters: a cold world boot is ~93 s, and 139
Locations × 0.76 ms is **0.11 s**, an upper bound assuming every room clones
at once, which nothing does. Rooms are cloned lazily and culled by residency,
so **an unvisited room costs nothing** and entering one costs 0.76 ms more.

⚠ The rejected alternative is worth recording: minting the floor lazily on
the first `getFloor()` would need `await StuffApi.clone` inside a read that is
**synchronous for all four of its callers**, including the binder's scope
walk. Paying 0.76 ms is cheaper than making the floor's existence
asynchronous — and lens 3 agrees: a floor that appears when somebody looks at
it is the gauge-shaped answer to a sim question.

---

## The census

```bash
pnpm -C packages/server lint:ground            # the gate, clauses (a)–(f)
pnpm -C packages/server lint:ground --report   # every Location and its ground
pnpm -C packages/server lint:ground --seed     # the claim heuristic, for curation
```

List 1 is derived. List 2 is hand-curated — rooms whose prose names a floor
material the room does not author — and its length is a **ratchet**: clause
(c) fails a listed row that has since been answered, so paying the debt and
recording the credit are the same commit. See
[lint-family.md](../lint-family.md).

---


## ⭐ The floor and the envelope

The envelope build (2026-09-24) gave a `Location` a second material
citation beside its floor's: `fabric: { material, thicknessM }` — what
the room is **built of**, as against what it stands **on**.

They are deliberately the same shape, because they are the same kind of
claim. `FloorSpec`'s docstring is the one `FabricSpec` was written
from: *"a room that just wants cobbles, laid writes three words here."*
A room that is a timber shed writes two.

⚠ And the same doctrine holds for both: **a Location represents space,
not matter.** Naming a material confers no `Tangible`, no mass and no
`getMaterial()` — the room *names* what it is made of exactly as it
names its floor's, and the physics reads the Material row.

⭐ The floor itself is **not** part of the envelope's loss term. `U` is
computed over four walls and a roof (`5 · side²`); the floor is the
ground, and the ground does not leak to the sky. Coverings — a rug, snow
over paving — remain the named open seam they were, and if they ever
land they are a floor concern rather than an envelope one.

## ⭐ Snow on the ground, and a puddle frozen over (the climate build, 2026-10)

The first covering to ship, and it is **derived, not stored**:
`FloorMixin.getSnowDepthM()` reads `WeatherApi.snowCoverAt` at the
floor's place — the same function the river's snowpack reads, so the
snow on the ground and the snow in the catchment can never disagree.
The gate is a fact about the PLACE (on grade and under the sky), never a
class test: an indoor floor answers 0 because nothing falls on it.
Memoised per weather segment; an unresolved site or weather locality
answers 0 and is NOT memoised (unknown must never be cached as bare).

`getSnowBand()` reads `none · dusting · ankle-deep · knee-deep · deep`
(dials `climate.snow.bandM.*`); a second markup augmenter appends the
overlay (*"Snow lies ankle-deep."*), and at knee-deep and over the
ground's own sentence is MASKED — nobody standing in it can see what it
is made of. ⚠ The ground KIND is untouched: snow is on the ground, not
what the ground is, so the words stay closed. `isSnowPerennial()`
says *it has not gone in years* where the walk-back found no melt-out.

`isFrozenOver()` is the puddle's frozen read — standing water under air
at or below freezing (the sync air, `BiomeApi.airFor`) — and `look` says
*"A skin of ice lies on the standing water."* The floor is not
`Thermal` and does not become one for this.

Seams: shovelled or trodden snow (a stored `snowRemovedMm` subtracting
from the derivation → the locomotion-on-snow slate); meltwater into the
room's soil (soil still discards `frozen` → field-substrate-slate).
⭐ The **per-area** form of the cleared-snow seam shipped on ONE floor —
the ice sheet's patch log, where a `scraped` patch is bare until the next
snow (storage-and-ice; [watershed.md](./watershed.md) § The frozen pool).
The general `snowRemovedMm` on ordinary ground is still the slate's.

## ⭐⭐ The water's surface — a floor that may not bear you (storage-and-ice, 2026-10-17)

Every floor now answers a **support protocol** on `FloorMixin`, with base
answers that change nothing on ordinary ground: `bears(loadKg)` (`true`),
`supportIsSlotted()` (`false` — standing is the free posture),
`supports(occupant)` (holds the floor's slot), `supportLoadKgOf(occupant)`
(body + everything carried), `openWaterAreaM2()` (`0`), `giveWay` (no-op)
and `reconcileSupport` (no-op). The pool, bare `stand`, bare `swim`, the
shore's `drawAt` gate and the animal's refusal all read this ONE typed
protocol, never shapes.

- **`platform/thing/WaterSurface`** (row `/stuff/thing/surface/water-surface`,
  `TemplatePaths.waterSurface`) answers it the other way round:
  `bears → false` while the water is open, `supportIsSlotted → true`
  (standing here is holding `ground:1`; whoever does not hold it is in
  the water), `canOccupy` refuses a load it will not bear in its own
  words through `Slotted.canOccupyReason` (*"There is nothing here to
  stand on but water."*), and `giveWay(occupant, deliberate?)` is the drop
  — off the slot, swim mode engaged, soaked (`Attired.immerse`), told.
  A plain surface over water that reads FROZEN bears you (no thickness to
  model); a harvest pool names the water pack's `IceSheet`, which bears by
  its thickness and patch history.
- **`Pool` names it as its default floor** (a class default any row's
  `floor:` overrides), so a pool's ground is water — `sit`/`lie` on the
  estuary cove are refused honestly. The pool's hooks are generic over the
  protocol: arriving on foot occupies the floor or gives way; arriving by
  swim is soaked; a drop or a `get` re-runs `reconcileSupport`;
  `canExit` lets an unsupported occupant leave only by swimming (*"You
  are in the water; swim for it."*).
- **An animal will not walk onto ice that will not bear it** —
  `Beast.beforeTraverse` refuses when the destination's floor does not
  bear its mass (the hook's second implementer, after combat's flee). A
  person is let on and falls through; the horse's instinct is the horse's.
- Getting out is bare `stand` (posture.md); going in deliberately is bare
  `swim` (locomotion.md).

## Seams left open

- **`dig` reads the floor** — `getGroundKind()`, `isOnGrade()`, and
  `resolveUnderfoot()` again after a strip → § The worked-act protocol above (the
  extraction slate retired absorbed, 2026-09-24).
- **Coverings** — a rug, mud over paving; a layer *above* the floor,
  and the reason rugs and carpets are excluded from the census →
  [field-substrate-slate](../slates/engine/field-substrate-slate.md).
- **Consequences of the read** — traction, footstep sound, fire across
  boards, a body landing on flagstone rather than mire
  ([materials-response.md](./materials-response.md) — a floor is exactly a
  material plus a construction). ⚠ Two Larian-style surfaces already ship:
  a spill pools in the floor's surface slot, and electricity conducts
  through that puddle. What this build added is the **material** the rest
  of them need.
- **Combat** — `prone` is a session flag, and the bum's rush calls
  `setPosture` rather than `transferPosture`, so a rushed body reads *lie*
  while occupying no posture-bearing slot. That passed only because there
  was no floor to be on. → [combat.md](./combat.md).
- **Two rooms cite no biome at all** (`rejection`'s pithead yard and adit),
  so they take the interior default outdoors. Content debt; the census
  counts it.

---

## ⭐⭐ The worked-act protocol — `dig` and `split` (extraction, 2026-09-24)

`lib/ground/Workable.ts` declares what it means for ground to be **worked**,
as shapes rather than a class hierarchy:

```ts
planWork(by, tool, what): Promise<WorkPlan | WorkRefusal>   // no side effects
completeWork(by, tool, token): Promise<WorkResult>          // once, at completion
```

`Splittable` earned a protocol mixin (`SplittableMixin`, `lib/ground/Splittable.ts`,
three hosts in three packs — controllers-are-io D8a) and `split` asks
`MixinApi.isSplittable`; `Diggable` has one host and stays a shape that the
quarry pack's `OpenWorkingMixin` speaks (`dig.yaml` stays `requires: any`;
the controller narrows on that mixin by name). **Two phases, not one**, because a swing is an engagement and a
barge-in must leave the ground exactly as it was — a single
`dig(by, tool, what)` could not have both planned and committed.

⭐⭐ **The controller knows nothing about stone, peat, clay or worms.**
`platform/idea/cmd/ground/WorkedActController` speaks this protocol and
nothing else: the thing being worked prices its own pace, refuses with **its
own reason** (the controller words it — controllers-are-io D4), mints its own product, and names the Discipline it wants credited
(`WorkResult.credit` — the one field that lets a platform verb earn a *trade's*
competence). Take every content pack away and both verbs still work: they
refuse, naming the tool.

⚠ **The god-verb guard, and it lives in that file because that is where it
would break:** *if a new case needs the controller to branch on what kind of
digging it is, it is not `dig`.* `dig` shipped once before, in the fishing
build, and was **withdrawn in review for hard-coding its yield to a worm**.
The shape that survives that review is one where the controller cannot name a
yield even if it wanted to.

- It extends `GroundWorkController`, so this is the **zeroth** new copy of
  `engageAct` rather than the fourth (`MiningActController` and
  `FieldWorkController` are the first two, and forestry's doc already named the
  third copy as the trigger to promote it).
- `dig`'s resolution ladder is bound target → the room → **the room's floor**.
  The third rung is what makes a foraging `Soil` host a drop-in rather than a
  controller edit.
- ⚠⚠ **`dig`'s tool default is `me:i:[mixin.ToolMixin]`, not
  `[capability.digging]`** — the one instrument arg in the tree that departs
  from the capability atom, and the reason is load-bearing: a spade offers
  `digging`, a pick offers `winning`, and **both are right for some ground**. A
  capability default would silently fail to bind the pick and the player would
  be told *there is no face* rather than *that is the wrong tool*. Pinned by a
  binder test, because nothing else would notice it being "tidied" back.

### ⚠⚠ Bare-handed and wrong-tool are DIFFERENT refusals

A live browser walk caught the ground answering *"A pick will not shift drift
— take a spade to it."* to somebody carrying **nothing at all**. One branch
served both cases with prose written for the second.

⭐ The wire checkpoint passed throughout, because it asserts the refusal
`reason` and the sentence does go on to mention a spade; the unit test was
`expect(prose).toMatch(/take a spade to it/i)`, which is true of **both**
limbs. **A refusal that names a tool the player never had is the progression UI
lying**, so the split is not cosmetic — it is what acceptance criterion 2 of
the extraction requirements actually asked for.

## Ground improvement is the kernel's (extraction W2)

`lib/ground/Improvable.ts` holds the mixin, the jobs (`clearing` · `draining` ·
`liming` — a closed, ordinal vocabulary), the percept bands (`rough` ·
`broken` · `worked` · `in-heart`), the reversion rates and `ImprovementCost`.
It left `trade-farming` on the documented test: **its composers have no common
pack ancestor** (a field, a turbary, and whatever improves next).

⭐ **Three host hooks, not one**, and the shape is worth copying:

```ts
improvementBill(): Promise<ImprovementCost | null>;   // null ⇒ the acts refuse in words
improvementPace(job): number;                          // default 1
improvementSpoils(job): Promise<readonly Stuff[]>;     // default []
```

The bill returns **`null`** rather than a zero cost, so a host that composes
the mixin and answers nothing is *visibly* broken instead of silently free.
`grub`'s spoils are farming's **rows** and its pace reads farming's **sample**;
a kernel controller may know neither, which is what the other two hooks are
for.

⚠ **`plough` nearly went silent in the move.** It was listed in
`ImprovableMixin`'s contributions, and ploughing is not improvement, so it
could not travel with them. The tract (`Tract`) now declares its own
`commandContributions` naming `plow.yaml` (the view was `plough` until
controllers-are-io's one view, one word) — mixins **union** with a class's
own static, so it sits beside the mixin's three platform views. **Every
controller test would still have passed.**

## ⭐⭐ The column's second thing: fluid bodies (the drilling build, 2026-10)

A `Deposit` holds `fluids: FluidBody[]` beside its lode — and the two
share no field, which is the point. A lode is a **plane you cut**; a
fluid body is a **volume you tap**.

Modelling a reservoir as a flat-lying lode was considered and refused on
the geometry alone: `surfaceReadingAt` returns `null` for a flat plane (a
horizontal lode has no horizontal normal, so there is no surface trace to
stand beside), so a `dip: 0` slab would have had **no surface read at
all** — the one read drilling needs.

A body is a **fold**: a crest, an axis, two half-extents, and the
vertical closure under the crest. ⭐⭐ **The fluid leg is derived from
that and not authored** — `legAt(body, x, y)` runs from the structure
surface down to the spill depth, which is the full `closureM` directly
over the crest and **nothing at the rim**. That is what makes a
structural survey worth paying for rather than decorative: a bore at the
rim of a charged trap finds a metre of it and the same money at the crest
finds forty. Capacity derives from the same shape (`π·a·b·closure / 3`).

⭐ Three reads, all pure, all seeded off `seedFor(address)`:
`structureReadingAt` (the readable factor, with the bracket as a
FRACTION of the reading — see drilling.md for why it may not scale off
the truth), `isCharged` (⚠ **no channel reads this, ever**) and
`fluidAt` (the charged body where its leg spans the depth, else the
water table, else nothing).

`BodyRegister` (`/system/ground/idea/BodyRegister`, the `fluid-body` document
kind) holds each body's withdrawal **per straw**, because a reservoir
spans holdings and two bores into one are two straws in one glass.
Capacity is never stored; recharge is **zero**.

⭐ `GroundQueryMixin` (`src/lib/GroundQuery.ts`) is the place-based
position trio — resolve the deposit, convert the cell, derive the seed —
promoted here after being written three times privately.
`GroundPointMixin` composes it and supplies the place from its container,
which is what lets a **fixture** ask about the ground under the room it
stands in without being a room. See
[drilling.md](./drilling.md).

## The floor's soil (2026-10-17)

The `Floor` twin composes `SoilableMixin`: `takesSoil` (a water surface or
an ice sheet takes none), `cleaningMethod()` exhaustive over the ground
kinds, strewing, the sweep, the byre's stalls (the one calendar accrual),
pests derived from debris. An earth floor refuses the scrub in words. See
[cleanliness.md](./cleanliness.md).

## The ground on the foot

`Footing.tread(floor, distanceM, mode)` runs after every crossing a body makes under its own power, beside
`exertTraverse` (`LocomotionLogic.engageAround`), on the floor of the place it came into and over that place's
linear extent. A rider, a body something else moves and a swimmer never tread. ⭐ Everything is **per metre**:
no draw, no clock at the step, and a line is told once, when its state begins.

| on the foot | what happens |
|---|---|
| a shoe | rough ground wears it (`Durable.wear`, so a resoled boot's *wear* part) by `metres × roughness ÷ (hardness × footing.soleLifeM)`; worn through, it lets the ground in |
| a shoe that pinches | `rub.heel` fills by `tightness × metres`; at 1 both heels blister. A pair that says nothing of its fit rubs nothing, so nobody blisters in what they were issued |
| a soft bare sole | `rub.sole` fills on rough ground, less what the `callus` reserve takes; at 1 the soles are raw |
| any bare sole | a mire to the ankle, waste, and a filthy floor's dirt (`Floor.foulBareFeetOf`, never more than a share of what lies there); ice and snow ache at once and freeze a foot in `footing.chillM` |

`Floor.roughness()` is the ground kind's share (rock and loose stone 1, paving and slab 0.4, the rest none) by how
hard its material is, and nothing under snow or ice. **Who:** a person with a body that feels (`isBarefoot`); an animal's
sole, a scale and a hoof are made for the ground, read off the foot's own outside (`footing.naturalSoleHardness`), and a made
body has no feeling foot.

⭐ **The callus** (`callus`, a reserve installed at a soft-soled person's first bare step) builds by distance barefoot
and fades by half-lives in a shoe (`Footing.restFeet`, off the metabolism slice, which also eases the rubs — so an
absence fades nothing). From `footing.callusHardAt` a sole takes any ground. An NPC who comes into the world
barefoot (`costume:` with the shoes removed) starts at 100 (`hardenSoles`).

What `look` says: *You are barefoot* (anybody sees it) from `Creature.soilLookLine`, beside the dirt; the blisters, the
raw soles and *hard as leather* to yourself alone.

---

- **2026-10-18 (storage-and-ice, MR !378).** The floor support protocol
  (`bears` / `supportIsSlotted` / `giveWay` …), `WaterSurface` as the
  pool's default floor, the eleventh kind `ice`, and the per-area snow
  seam on the ice sheet.
