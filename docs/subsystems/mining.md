# Mining — the ground, the workings, and the metal chain

The substrate behind `trade-mining`, `trade-fuel` and `trade-smelting`,
and the venue pattern `rejection` is the reference implementation of.

Four packs:

| Pack | Ships `source/`? | Root | What it is |
|---|---|---|---|
| `trade-mining` | yes | `/trade/mining` | how a mine WORKS |
| `trade-fuel` | yes | `/trade/fuel` | the coppice, the burn, the charcoal |
| `trade-smelting` | yes | `/trade/smelting` | ground into metal |
| `rejection` | **no** | `/world/terminus/hills/rejection` | what THIS mine is like |

---

## ⭐⭐ The governing split: the warren creates rooms, it does not interpret them

> **Reads go to the space. Mutation goes to the warren.**

Every read a mine needs lives on **`WorkingMixin`**
(`trade-mining/source/lib/Working.ts`) and derives from the room and
its zone:

| Read | Derived from |
|---|---|
| `facesOf()` | the neighbor cells' geology — a zone lookup by coordinate |
| `stabilityAt()` | span (which neighbors are open rooms — **a zone lookup, not a ledger scan**) · ground (the deposit's host material) · support (the timber sets in THIS room) · water |
| `airAt()` | a walk over the exit graph to a room that breathes |
| `groundTelegraph()` | the same number `stabilityAt` returns |

**`MineWarren`** owns only what a warren genuinely owns and a static mine
genuinely cannot do: **carve · abandon · the tier ledger · seal-and-reap.**
⭐ It `extends FloorplanWarren` (harbors review, MR !511, `8b5f04273` — the base swap its
header planned): the kernel's keyed room set, with the shell clock left
out (the fabric is a structure's — a building's or a ship's `Durable`
condition — and *a field has no paint either*). A mine copies **no plan** (its `extent` stays `''` — its spine is
authored singletons and its workings are carved), so the base mints
nothing at wake; a carve
adds a keyed member through the base's `mintKeyed`, placed on the grid
before its record comes back. Its cells sit on its zone's grid, not a
frame of its own, and keep their own records (`abandon` captures a held
cell), never as the warren's dependents.

Why it matters: **a bespoke, hand-authored mine must work.** The
exemplar claim is that a second mining town needs zero pack code, and a
static hand-built mine is the most likely second mine anybody authors. A
room composing `WorkingMixin` at real coordinates in a deposit-bearing
zone behaves identically to a carved one, because nothing in the reads
consults how it came to exist. What a static mine cannot do — carve,
tier, seal-and-reap — is the elastic half; **a static mine is a mine that
does not grow**, which is a coherent thing to be rather than a degraded
one.

`getTier()` is the one read that consults a warren, and it has an honest
static answer: a room with no warren is `spine`, because authored ground
does not need admitting.

---

## Three-tier room identity (residences D17: no rowless mints)

- **Spine** — the pithead rooms, the adit, the authored galleries: real
  rows, one instance each, `Locale`. Never members.
- **Workings** — every carved cell is a **keyed member**: scope is one of
  the venue's four type rows (`MineRoom`, the permissive
  `Location` face), key is `<claimExtent>/<cell>`.
  `PersistableApi.restoreOrSeed(room, key)` is the whole mechanism.
- **Geology** — no identity at all.

⭐ The key is not a bare coordinate. `<claimExtent>/<cell>` matches
`HoldingWarren`'s shipped `<extent>/<leaf>` convention, so the Stage-B
graduation to a kernel holding is a **base swap**, and it puts claim
scoping IN the key so part of `claimFor` is derivable.

**The warren extends `RoomWarren`** — its members are rooms, and
`Warren.occupantsOf` is abstract so the tier cannot be skipped.
⚠ Not `HoldingWarren`, and for one reason only: that is
`packages/content/residence/` content and a trade pack must not depend on
a residence pack. Conceptually the mine IS a holding — *a parcel being
put to a use*, with `landUse: industrial` naming the purpose.

### Reap is per cell, and Held ground sleeps

There is no seal sweep and no wall: `MineWarren.reconcile` culls the
**cold Provisional tail one cell at a time** (`abandon`), and the rules
are the tiers' own. A Provisional cell is torn down and **forgotten** —
its ledger entry goes with it, so re-driving the same cell regenerates
the identical tunnel from the seed. A **Held** cell is torn down but
**keeps its record** (`PersistableApi.capture` on the way out): *dormancy
is not lapse* — held workings sleep and wake whole. An **occupied**
working is never culled, whatever its tier, and Held ground is never
culled at all, because shoring is what bought it. The articulation-point
seal, the wall Boundary and the reap-as-one-unit that the design slates
carried were not needed: with no subgraph ever sealed, nothing can orphan
a player or dangle an exit, and air simply re-derives around the hole
(`refreshAirAround`).

---

## The geology field

Three layers ([field-substrate-slate](../slates/engine/field-substrate-slate.md)):

- **the model** — `Deposit`, a pure-data `Idea` in **`/system/ground`**
  (⭐ moved out of `trade-mining` by the ground build, 2026-09-23 — the
  column is there with nobody mining it, and a quarry must be able to read
  it without depending on a mine; the five position reads went with it as
  `StrataMixin`, which `WorkingMixin` now composes over). The row is still
  the realm's: `/world/terminus/hills/rejection/idea/deposit/ferrow` names the
  pack's class. *A system's classes are the pack's; its instances are the
  realm's.*;
- **the instantiation** — the zone naming a row of it, with the seed
  **derived from the covering Locality's address** (the
  `WeatherLogic.localitySeed` rule). No seed is stored anywhere: rename
  the mine and its ore moves.
- **the values** — computed and stored nowhere.

⭐ **One resolved read, and no raw branch.** `sampleAt(at, seed)` folds
authored **pin** over authored **lean** over the **procedural** value and
returns one shape, so an authored pocket and a computed cell are
indistinguishable to every consumer. Nothing may reach past it.

⭐ **A won unit that can remember its assay does** (glass build, 2026-10).
`OpenWorkingMixin.mintWinnings` stamps the deposit's own `sampleAt`
mineral + grade onto any won good that composes `AlloyedMixin` — sampled
at the face's mid-depth and the room's lateral position, under the same
locality-address seed a reader would use (falling back to the base seed
on unaddressed ground, never failing the work). A granite block composes
nothing and is stamped nothing; a load of glass sand carries the iron
that will later make a bottle green or leave it clear. The grade is the
ground's, read once at the face — competence never touches the figure,
only whether a `measure`/`analyze` reader can make it out.

⚠ **The deposit speaks METERS**, not grid cells — rock does not know what
cell size somebody chose for the workings cut through it.
`Working.metersOf` is the single conversion and reads the zone's own
`cellSize`.

⭐ The `deposit:` field goes on the **shared parent zone**, not the mine
zone: `lookupField` walks outward, so the surface pithead resolves the
same body and the outcrop, the float and the three-point problem are all
played above ground.

**`strike` and `dip` ARE θ and φ.** A plane in the ground is two angles
and an offset, which is why the survey can solve it from three points.

Nothing rolls. FNV-1a over the cell string, XOR the derived seed:
process-independent, and the player's uncertainty is **epistemic** — the
ground was always there.

### ⭐⭐ Zonation has TWO axes, and they are orthogonal facts

**Down** is supergene zonation: rain weathered the top of the lode into
an oxide cap and left the sulfides below the water table. That is
`GradeBand.toZ`, and it is the axis the field shipped with.

**Along** is magmatic zonation: the metals dropped out of one fluid at
different distances from its source, so a body has a **heart** and a
**distal fringe** carrying different metals. That is
`GradeBand.alongFrom` / `alongTo` (metallurgy, 2026-09) — meters of
|distance along strike from `lode.through`|, symmetric, because a body is
lean at both ends. `bandAt(z, along)` filters by window and then applies
the shipped depth rule unchanged, so a deposit that authors neither
behaves exactly as it always did, and a mineral that is deep AND distal
is simply a band that states both.

⭐ It is a second axis on the same band list rather than a second
mechanism, which is what makes it composable: Ferrow's copper heart
grades outward into an iron-rich gossan at 75 m, and the gossan grades
downward into carbonate below the water table, from four bands.

⭐⭐ **And it is why iron is a WALK rather than a shaft.** The fringe
outcrops — the lode's plane crosses `z = 0` along its whole strike — so
the whole iron rung is above the water table, outside the old men's
depletion box, and reachable with no adit, no pump and nobody's
permission. *Iron is the metal you can get on your own* is a fact about
the geology, not a rule somebody wrote.

### The halo, and the collar

⭐ `Lode.halo` is the **disseminated margin**: ground that far outside the
plane's thickness and extents still carries the band's mineral, at a
grade tapering linearly to zero. The wall rock around a real orebody is
weakly mineralized, and modeling that is what makes a heading that
misses come back **thin rather than empty** — thin tells you which way to
turn. ⚠ Widening `thickness` instead would have made the miss free.

The taper is the same three dot products `isInLode` already makes — the
plane's normal, its strike and its dip are orthogonal, so the amount by
which a cell fails the three tests is a genuine distance
(`lodeProximity`). No new geometry.

⚠⚠ **`z > 0` is air.** Nothing bounded `z` before the metallurgy build,
so the lode's plane continued upward forever and a surface working's `up`
face read as ore: you could have hewn a seam out of the sky. The ground
stops at the collar.

### Features, and the chamber seam

The feature layer is the one place the field carries **authored content
discovered by digging rather than placed on a map**. `features.pins` is a
flat `Record<cell, FeaturePin>` (a coordinate IS the key, so no
containment walk); `features.seeded` is a table of pocket rules (`vug`,
`seep`) drawn by `roll01(seed, cell)` — the pocket was always there, and
nothing rolls to decide what your pick did. Barren ground is the default
and the common case.

⭐⭐ **A pin can name a PLACE, and the place gets its own zone.** The
Ferrow's `hush-mouth` pin lands you in the Hush, a `SphericalZone`,
because *the grid represents what labor cut and a cavern was not cut* —
the zone boundary sits exactly where the authorship of the space
changes. Both sides of the seam are explicit (the counting-houses
precedent): the mouth is an authored `AuthoredWorking` singleton, not a
carved member, so the gallery can exit back to a stable path. ⚠
**Authored chambers only** — a zone is a template row, and a zone minted
per procedurally-discovered chamber would be the rowless mint D17
forbids; unauthored pockets stay grid cells with their own prose.

### Surveying — three layers, not one

| | Verb | What it is |
|---|---|---|
| **the mirror** | `analyze rooms` — shipped, free, ungated | *what is this place* |
| **the measurement** | `measure strike` / `measure dip` | instrumented, banded, load-bearing |
| **the interpretation** | `analyze ground` | route-gated synthesis with error bands, plus what is **underfoot** |

⭐ Since the instrumentation build the three survey channels are
`Reading` **rows this trade ships** (`/trade/mining/idea/reading/`), not
stanzas on a platform view — so a second ore province adds a channel
without a kernel MR. ⚠ And `measure` is **no longer conferred by
carrying the dial**: the verb rides every character, and with no
instrument in reach the refusal NAMES the instrument
(*"It wants a surveyor's compass or a miner's dial."*) instead of the
verb not existing. See [instrumentation.md](./instrumentation.md).

⭐⭐ `analyze rooms` is a MIRROR and the mine's read is a MEASUREMENT.
The geological read is instrument-mediated, competence-banded and the
thing a player pays for and acts on — the opposite of a read nothing is
gated on. `MineWarren` is a `FloorplanWarren`, which `analyze rooms`
(`RoomsReading`, controller-liquidity W17/W21) reads, so it reports honestly in a working for free. (The mirror was the
`survey` verb until W17; the owner gave the word back to the surveyors —
the three channels above are the surveying.) `sample` asks the ground the same way: `StrataMixin`
composes the kernel's `SampleableMixin` and answers with `sampleFace`.

⭐ **Competence buys resolution and the availability of an inference,
never outcome.** The error bar IS the competence; the underlying figure is
identical for both readers, and the suite asserts that identity rather
than a range.

⚠ **Dip is unobtainable at the surface by geometry.** A lode that reaches
daylight gives you a stain — the trace in plan — and reading fall needs
the vein in *section*, a face cut across it. The missing parameter IS the
reason to cut.

Survey records are **per-viewer beliefs** in the DISCOVERY realm, keyed on
`(deposit, point, channel)`, riding `knownAs` on a durable feature
handle. Two characters on one outcrop hold different books, and a survey
record is a tradeable asset. The reading is stored and the error band is
not: a prospector who improves re-reads their own old notes at their new
resolution.

⭐ **Why the assay shed is a surface room.** Vision's
`REQUIRED_BAND_FOR_DETAIL` (`lib/perception/Light.ts`) puts `fine` at
`bright`, and a hand lamp is not bright — so underground you get the
coarse read (*green staining, a seam*) and never the fine one. Judging
grade by eye wants daylight or an instrument, which is why miners carried
samples up and why the scale sits at the pithead. Nothing in the mine
states this; it falls out of a shipped table.

---

## The face model, and support

`facesOf()` reports ten directions: what is behind each (`seam` /
`carve-face`), its grade, its hardness, ore remaining, and whether it is
blocked.

⭐ Per-face depletion is state about the **room**, so it rides the room's
own record — which is also the only way a static mine has it.

**Stability is `f(span, ground, support, water)` and a THRESHOLD, never a
roll.** A ground FLOOR term says *rock is rock* (an untouched drift holds
itself up whatever it is cut in); the hardness term above it says *granite
is better than slate*. Support is a **sum over the timber sets actually
standing in the room**, condition-weighted — so ground support rides the
shipped repair economy rather than a flag, and a mine that runs out of
timber has a supply problem. ⭐ Since the forestry build the supply has a
source: a felled standard's bole is cross-cut into lengths of green
timber that satisfy the `timber-set` recipe's `wood` slot
([forestry.md](./forestry.md)) — though the recipe still has no by-hand
path (no vessel, no anvil), so the set itself is bought until sawing.

⭐ **`shore` is the mine's provisioning act.** It promotes a cell from
Provisional to Held and writes the record in the same breath, so *"a
working persists iff it is shored"* needs no separate bookkeeping.

⚠⚠ **A fall blocks a FACE, never a room.** Every exit stays open, nothing
cascades, nobody is buried. The cost is a shift barring the loose down
and a bruise through the shipped harm channel. The last cut off an
undercut face in unquiet ground is the one that runs — so the free
telegraph (which rides the **same number** as the refusal) has already
fired, and an attentive player is never hurt.

### The acts are labor

The five acts are **engagements over game time**, paced by the face's
hardness (`paceForGround`) and costing endurance — the cap on a shift is
the body, the clock and the lamp, not a dial. `hew` takes ore from a face
of the room you stand in; `drift` · `sink` · `raise` mint **exactly one
cell** (10 m at Rejection — a length of drift, several shifts of work),
which is why there is no per-heading cap to set: the durable limit on how
much mine you can hold is the timber market, because Held needs shoring.
Ore is softer than barren rock, so following a seam is cheap carving that
pays as it goes, and driving speculatively toward a read feature is
expensive and yields only the room. A winze is **climbed, not walked** —
`WinzeController` hands the vertical medium to the completion as a
VALUE, since the controller is destructed before the heading breaks
through. ⚠ **None of the acts carries a deed gate, and that is a
decision**: they are labor, not craft, and gating labor on a can-make
deed is the band-gate violation wearing a different hat; a test reads
the views and asserts no `requires`-a-deed appears.

---

## Air — the one lethal hazard

**Air is the shortest distance, along the carved graph, to a room that
breathes** (one with a way out of the workings' own zone — the adit).
A dead end degrades as you drive it and **recovers the moment you hole it
through**, so planning a connection is a real decision.

The working memos its derived air onto its own `_atmosphere` override —
**derive-on-read for truth, write-through for consequence** — so a spent
heading simply *reports a different atmosphere* (`blackdamp`) and every
shipped consequence follows: the respiration crisis, mortality's
rescuable dying clock, recovery on walking out. **Nothing in respiration
learns what a mine is.** The write-through fires after a carve (the
warren knows when the shape changed) and at `onCreate` (so a static
mine holds foul air too).

⭐ Air is the RIGHT lethal hazard for a build with no population: a free
continuous warning, an obvious unilateral escape, and **no rescue
required**. Ground cannot kill; air can.

⭐⭐ **The canary is not redundant with a nose.** `stinkdamp` reeks and
smell catches it; **`blackdamp` is odorless**, and the only free reading
of it is a bird that stops singing. Nothing makes the canary die
specially — it breathes what everybody breathes and succumbs first
because its species row puts `spo2` survivable at 82 against a person's
50.

### ⭐⭐⭐ The third damp: firedamp, and the remedy is an OBJECT

**The fire build, 2026-10.** Blackdamp is air that is not there and
stinkdamp is air that reeks; **firedamp is air that will burn**, and it
completes the set. Every term in it was already true of something else:

- it is a **GROUND fact**, seeded on the deposit in a depth band
  (`Deposit.gas` → `gasAt(z)`), never drawn — the field pattern, like
  every other thing the ground knows;
- it reaches the air through the working's own `settleGas`, and it
  **recharges**: a reservoir (`FIREDAMP_RESERVOIR_MULTIPLE`) against a
  half-life (`FIREDAMP_RECHARGE_HALF_LIFE_S`), so a drained face comes
  back because the rock is still giving it off;
- a content is **flammable because its material has a heat of
  combustion** — the same number that gives a fuel its flame temperature.
  ⚠ There is no `hazard:` field, no authored trap and no room marked
  dangerous: the danger is that the stuff in the air will burn.

⭐⭐ **So the remedy is an object rather than a rule.** A safety lamp's one
authored fact is `flameEnclosed: true`; the flash check looks for a
**naked** flame and does not find one. A player with a gauze lamp works
ground a player with a torch cannot — and *nothing is told to make that
true*, which is the difference between a mechanism and a permission.

⭐ And `drain` is the **RGO law applied to a hazard** — reservoir,
recharge, act, credit — which makes firedamp the one thing in this trade
you can **harvest** rather than merely survive: the heading becomes
workable *and* you are carrying a charge of burnable gas, which is worth
money to anyone with a gasometer. ⚠ It needs a vessel built gas-tight
with its lid shut, because a sealed vessel standing open is a hole
([bulk.md § closure](./bulk.md)).

⚠ **The canary still answers a different question**, and this is the
correction that matters: the breathable share is a **displacement**
figure, not a toxicity one. Reasoned the other way, 14 % methane reads as
unbreathable and the bird reacts to firedamp — destroying the one design
where the bird is honest. See
[respiration.md](./respiration.md).

---

## Ore, grade and the smelt

`Ore` is `Stackable` with **one new field: `grade`** — a fraction, and
explicitly *not* `GradedMixin` (that is the `poor…masterful` quality
band). Two lumps of one row pool regardless of grade, which is what a
cart does; `onMerged` mass-weights the average and `onSplit` carries it
onto a sample.

⚠ The merge order is load-bearing: `canMergeWith` → `setQuantity(total)` →
`destruct(absorbed)` → `onMerged(absorbed)`, and **a destructed stack's
accessors return `undefined`**. The two figures are captured in the
`canMergeWith` pre-hook, keyed on the candidate's `stuffId`.

⭐ **The lie moves from physics to declaration.** Ore that pools cannot be
audited lump by lump, so high-grading is a theft that works *because* ore
pools. Stage A ships the pooling and the honest assay.

⭐⭐ **The smelt's yield is chemistry, never a recipe constant**:

    metal out = Σ (lot mass × lot grade × the mineral's metal fraction)

Every term is a fact something else already knows. Nobody authors how
much copper comes out, which is what makes grade load-bearing end to end.

⭐ **And above copper the KIND is thermodynamics** — see
[crafting.md](./crafting.md) and the smelting pack: the fuel-to-ore ratio
and the heat decide whether a ferrous charge comes out a bloom, a steel
or a cast pig, and the grade arrives one hop further down as the
`slagFraction` a bloom loses at the anvil.

### The body is finite

**Nothing regenerates ore.** A deposit is a fixed quantity of matter
emplaced by a geological event that is not happening again, and a seam
that refills teaches the opposite of the one thing mining has to teach.
The earlier "regenerates on the breathe cycle" was a compute argument
about culling cold *rooms*, which is a separate concern: rooms cull
while the taking stands. What it buys is the venue's sharpest lesson,
sitting beside its own control — **the coppice regrows and the vein does
not**; one trade tends a renewable faucet on a rotation while the trade
across the road spends a finite one. The *deposit* is finite, the
*world* is not: exhaustion sends prospectors out to find the next one,
which is the arc a mining town is named for. ⭐ A sample split off a
pooled lot **assays as the lot** (`Ore.onSplit` carries the grade), so
you can take a sample to the scale and the answer means something.

⭐ **And the metal gets a shape next door** (ceramics W7): Rejection's
**foundry**, east of the smelter, is where a crucible of the smelter's metal
is poured into a rammed sand flask, a wax block, the iron chill mold or —
from the casting yard — the bell pit; the `founding` Discipline
(`/trade/smelting`, specializing `smelting`) is credited by the pour. See
[mold.md](./mold.md).

## Fuel — pyrolysis, and the clamp

`trade-fuel` is **one craft, not a product list**: burn matter in starved
air, the volatiles leave, the carbon stays — wood in, charcoal out (coal
in, coke out, later). The judgment is the damper: too much air and the
charge burns through to **ash**, too little and it never carbonizes and
you open the clamp on half-burnt **brands**; the band between chars. It
runs for a game-day and is read at the end (`CharController`), which
gives the trade what most crafting lacks — **you can lose a whole burn**.
⭐ Charcoal is not merely hotter: it is the **reducing agent**, the
carbon that strips oxygen off the ore, so the fuel trade is a physical
input to the metal and no furnace engineering routes around it. The
clamp (`CharcoalPit`) composes `BurnerMixin`, so `smelt` legitimately
finds it from the fuel yard — and **declines with a sentence about what
a clamp is**, a heap kept deliberately starving of air. That refusal is
the teaching, not an error path. The yard's coppice is forestry's
`Panel` ([forestry.md](./forestry.md)); the realm's charcoal rate is its
iron ceiling, and rotation → panel density → baskets per burn → smelts
is one piece of arithmetic somebody sets deliberately.

---

## Title

A claim is a `ParcelRecord`, written **only** by the gated `ParcelApi` and
never declared in content — which is exactly why ⚠ **a content edit
cannot forge a title.**

⚠⚠ **And the owner is an IDENTITY path, never a template path.** Every
player Avatar shares one `templatePath`, so `stake` keying the claim on
lineage made every claim in the mine owned by every player at once —
invisibly, because every fixture authors distinct owner paths. Fixed with
`lint:person-keys` holding the shape at zero across the kernel and every
pack (metallurgy, 2026-09); see
[antipatterns.md § Keying a PERSON](../antipatterns.md).

⭐ **A claim is STAKED, not bought.** `title buy` is buying from a
catalogue; staking is a first-come registration, so `trade-mining` ships
its own `stake` verb calling `ParcelApi.subdivide` + `transfer`. It mints
**a title and no room**.

The cell↔claim mapping is **declared on the warren** (`claimBlocks`),
never derived from geometry: parcels are titled over PATHS and a claim is
a region of coordinate space. ⭐ A static mine needs none of it — authored
rooms have real paths and longest-prefix resolution answers directly.

⚠⚠ **First come is a test against the BLOCK, not the center.** `stake`
records a 7×7×3 block around the cell you named, and its refusal asked
only whether that *center cell* sat inside a recorded claim — so two
claims four cells apart overlapped by three and both were registered, and
`claimFor` then answered with whichever block it found first. The
question a register has to answer is *does the parcel I am about to write
run into one already written*, and `MineWarren.overlappingClaim(from,
to)` is it: an AABB test of the whole prospective block against every
recorded one, returning the block it hit so the refusal can say which.
⭐ The general shape, and it is worth carrying: **a first-come register
compares extents, and a check that compares a point to an extent is the
same bug wearing the right words.**

**The split estate falls out of the path split**: the surface pithead and
the mine are different zones, therefore different paths, and parcel
ownership resolves by longest prefix. No parcel at the mine's path ⇒ the
surface holder owns what is beneath (an unsevered estate); severance is
`subdivide`.

### Whose ore it is

The venue runs **a company operation with independents on the margins**
(Cornwall and Derbyshire both): the **co-op**, a `Business`, holds the
developed mine and pays wages; the **claim field** around it is held by
independents by parcel title, with all the upside and all the risk. The
two meet in one rule on `hew` — ⭐ **on the roster, the business keeps
the ore** (that is what *tutwork* means: paid by the fathom, for progress
through rock); **on your own ground, you do**. The fringe outfit is the
second shape authored — `wageRate: 0`, `purchases: true` — an outfit
that owns its take and buys its own timber. What does NOT ship is the
shaft, which is why nobody yet owns the mine's throat and no toll is
levied at it: with an adit, a claim-holder walks their own ore out and
owes the co-op nothing.

---

## ⭐⭐ The trade/locality line, and how to check it

> **A second mining town must need ZERO pack code.** If making a mine
> look, read or feel different requires touching `trade-mining`, the
> wrong thing is in the trade.
>
> **Code is shared; content is copied.**

What the trade ships: the acts, `WorkingMixin`, `MineWarren`, the
`Deposit` **class**, `Ore`, the instruments, the tool recipes, the
`geology` Discipline, the archetype, and the two **functional** species
(pit pony, canary — haulage and air-reading are needs any mine has).

What a venue ships: the deposit **row**, the four procedural room type
rows and their prose banks, its own ecology and light, its businesses and
cast, its zones and spine rooms.

The check a reviewer can run:

```bash
find packages/content/test-fixtures/source -path '*/rejection/*' -name '*.ts' | wc -l   # 0
```

⭐ **The demonstration is the archetype's `light` slot, which ships with
NO DEFAULT.** The trade says *you need light underground* and names
nothing; Rejection answers with glowcap, another mine answers with oil
lamps. `bulkSource: lamp-oil` would bind the oil and refuse the fungus;
`tool: lamp` would make a bed of mushrooms a tool.

⚠⚠ **The glowcap is a light, not a crop, and the word *cultivated* has
been removed everywhere it appeared.** The fixture and the jar are
`ColdLight`s: they do not grow, do not die and do not compose
`GrowingMixin`, and the fungus-farmer that earlier prose implied does not
exist. The `light` slot is genuinely satisfied — 40 lux clears the
archetype's 20 — so the divergence demonstration holds; what was fiction
was the *money sink*.

⭐ It is the forcing case for the next build, and the question is bigger
than mushrooms: the Ferrow zone's `stocks:` table distributes three fauna
procedurally, while the glowcap is a hand-placed fixture with no table
entry at all, and **nothing says how those two layers relate when an
author bypasses the procedural one on purpose.** See
[authored-vs-procedural-slate](../slates/world/authored-vs-procedural-slate.md).

### The kernel footprint, in full

Three files, and all three are **vocabulary widenings**:

| File | Added | Why not a pack's business |
|---|---|---|
| `lib/archetype/Archetype.ts` | `lightLux` | the need vocabulary is closed and evaluated by the kernel |
| `platform/idea/api/BiomeLogic.ts` | `blackdamp`, `stinkdamp` | the atmosphere tables are the respiration driver's; the fire build widened them the same way for `smoke` |
| `lib/mixin.ts` | two `MixinRefusals` phrases | refusal prose for kernel mixins; one (`AdornmentMixin`) was already missing |

Plus `packages/types` + `packages/client` for the `survey` card, which is
the whole of the client work.

### ⚠⚠ Three things a pack author has to know, all learned the hard way

**1. A pack cannot add a field to a kernel class.** `fieldMeta` is what
the hydrator reflects through, so an undeclared key in `data:` is
*silently discarded*. `deposit:` on a plain `CartesianZone` came up
missing and `hew` refused in a room with a seam visibly in the face. The
first fix was a `MineZone` subclass shipped by the trade.

⚠ **That fix was wrong, and the reason is worth more than the rule.** It
made the zone covering a whole TOWN a `MineZone` — asserting *Rejection
is a mine*, when Rejection is the town, the Ferrow is the orebody and the
diggings are the workings cut on it. `deposit` is a fact about the
**ground**, exactly as elevation is, so it now lives on `SpatialZone`
beside the other region fields and the subclass is deleted. The kernel
carries the citation string and never interprets it — the same contract
`Locality._reach` uses for a watercourse.

⭐ So the rule has two halves: *a pack cannot add a field to a kernel
class*, and **if the field is a fact about something the kernel already
models, the answer is a kernel field, not a subclass.** Ship the subclass
only when the CLASS is genuinely yours.

⚠⚠ The failure is now caught at test time for zones —
`SpatialZone.authoredFields.test.ts` reads every shipped zone row and
checks each key against the field meta of the class the row itself names.
It found two on its first run: `deposit`, and `address` — which had been
`AddressLogic`'s documented step-2 fallthrough with **no zone class ever
declaring it**, so `source: 'zone'` was an unreachable branch of a
shipped enum.

**2. A reference `Idea` needs warming, and nothing does it for you.**
`Material` and `Biome` have boot rosters; `Deposit` does not, so
`findByTemplatePath` reads `null` forever on a fresh process. Resolve
with `StuffApi.singleton` (get-or-create) at the point of use rather
than adding to a boot list somebody has to remember.

**3. A command affordance is a STATIC ON A CLASS.** A row's
`commandContributions:` is dead silently. `WorkingMixin` carries the
five acts on `self` + `inventory`, so they belong to the working you are
standing in.

### ⚠⚠ And one about engaged acts

**A controller is EPHEMERAL and an engagement is not.** One clone per
execution, destructed the moment `execute` returns — so a completion
that calls `this.<method>` runs on a destroyed Stuff and the proxy
answers with a silent no-op, and one that narrates to a logged-out actor
throws an unhandled rejection that takes the process down.

Completion bodies are module functions over captured locals, and each
begins by checking whether the actor is still there. ⭐ A subclass that
has to be consulted AFTER the act is a subclass that cannot be consulted
at all — which is why the vertical pair passes a VALUE (`edgeMedium()`,
read at dispatch) rather than overriding a hook.

---

## The producer beat

⭐ **Supply must not be a function of concurrency.** A smelter whose
input dries up on a quiet night is a demo that only works while somebody
is watching, so the mine ships an NPC crew: the `delves` brain
(`trade-mining/source/behavior/delves.ts`) works a face, carries the take to
the assay shed and consigns it — shore if the ground says so, hew the
best reachable face, `wallet use house`, `shelf consign` each lot bounded by
the shelf's headroom. ⭐⭐ **Nothing the brain does is unavailable to a
player**: every act is a forced literal verb, so the hand is subject to
exactly the rules a person is — bad ground refuses it, a worked-out face
refuses it, foul air will kill it. Its sibling `reads-air` is the canary:
an **instrument whose readout is an animal's behavior** — it sings in
good air, goes quiet as it thins, stops before a person feels anything,
and dies through the ordinary respiration driver, never a script.

## What Stage A does NOT cover, and what the next stage inherits

Salvaged from the build plan at its retirement, because these are the two
places Stage A deliberately shaped itself for a later one:

- ⭐ **`MineWarren` is shaped for a BASE SWAP, not a redesign.** When
  `HoldingWarren` graduates to the kernel — with mining as its second
  consumer, which is what the two-consumers rule asks for — adopting it
  is `extends RoomWarren` → `extends HoldingWarren`. The only genuinely
  residential residue to leave behind or make optional is the shell
  condition and its weathering clock; the keyed-member convention, the
  tenure/promotion split and the reconcile are already the shared shape.
- ⚠ **High-grading ships as pooling and an honest assay; the OFFENSE
  does not.** A miner can already pool a rich lump with lean ones and the
  scale reads the pooled figure — so the lie has moved from physics to
  declaration, which is where an offense can be defined. What is missing
  is an adjudicator, and that is not a mining problem.

⏳ And the boundary of the whole stage is a fact about the ground rather
than a project line: **an adit drains by gravity and the oxide cap sits
above the water table**, so there is no shaft, hoist, pump or drainage
commons, no sulfides and therefore no roasting. Iron wants the bellows.
Tin has chemistry (`/nature/idea/material/element/tin`) but no ore, which
is exactly what keeps bronze a later stage rather than a missing row.

⚠ **One acceptance criterion is only partly met**, recorded here rather
than quietly dropped: the requirements ask for *"no net money created,
asserted by a test that totals the ledger across the loop"* (ore →
smelter → smith → miner). What ships is the structural half — the kernel
chokepoint's own conservation test (`lib/banking/__tests__/money-integrity`),
and a content assertion that none of the four businesses carries an
endowment, float or credit line. The dynamic four-business loop test is
not written.

## Cross-references

[field-substrate](../slates/engine/field-substrate-slate.md) ·
[mining](../slates/trades/mining-slate.md) ·
[metal-chain](../slates/trades/metal-chain-slate.md) ·
[rejection](../slates/world/rejection-slate.md) ·
[persistence](./persistence.md) · [parcel](./parcel.md) ·
[chattel](./chattel.md) · [crafting](./crafting.md) · [fire](./fire.md) ·
[holding](./holding.md) · [residence](./residence.md) ·
[advancement](./advancement.md) · [belief](./belief.md) ·
[respiration](./respiration.md) · [content-packs](./content-packs.md) ·
[uncertainty](../uncertainty.md)

---

## ⚠⚠ `hew` asks for the pick now (extraction W3a/D16)

`hew` had declared the `winning` capability since it shipped and **nothing ever
checked**, so it worked bare-handed for three builds — *a tool that is not
required is a number with no referent*. The extraction build is the first act to
ask, so `hew` was corrected in the same breath rather than left as the odd one
out. Six mining tests were cutting rock bare-handed; they bind a tool now, and
both refusals are pinned.

⚠ **Two refusals, not one** (the extraction sweep split them): `no-tool` for
empty hands, `no-pick` for a tool that cannot win rock. They shared a reason
until the sweep, and while they did the log could not answer the only question
worth asking about the finding below.

### ⛔ OPEN — the Ferrow delve's NPC hewers cannot hew

A live browser walk found the delve's hewers logging refusals on a repeating
cadence, **two hewers, ten refusals in one short boot**. The mine's NPC labor
loop stands still.

⭐ **The build revealed this rather than caused it** — the hewers were hewing
bare-handed all along, which is exactly what D16 set out to stop. But the
consequence is a behavior regression in the world, and it is unfixed.

⚠ **What has been eliminated, so nobody redoes it:** the verb, the binder and
the default query are sound (a *player* with a pick hews fine); `capability.` is
a real MQL atom; both the mining and quarrying picks declare
`["winning","striking"]`; `hewer.yaml` declares `props: [/trade/mining/thing/pick]`;
a bare `props` path **moves the instance into self**; `PersistentHydrator` does
run Phase 2 instruction appliers; `forceCommand` is `executeCommand` with a
`forced` stamp, so it runs the full binder including defaults; and the boot log
carries no props warning. So the pick is absent at runtime for a reason not
visible from outside the process.

⭐⭐ **And no test could have caught it.** The `delves` brain's only test is a
**source-text assertion** — `expect(SRC).toContain('`hew ${face.direction}`')`.
It never runs the brain, never stands up a hewer and never touches a tool. That
is the same class as a prose assertion that matches both limbs of a branch:
a test structurally incapable of failing on the thing that matters.

## `stake pit` — a surface working is a second book (extraction W3a/D18)

`ClaimsRegister` gained `surfaceWorkings` / `surfaceWorkingFor`, and
`StakeController` a fork that runs **before** the warren resolves (or the
three-number fork's own refusals shadow it). ⭐ The parent extent is **derived
from the path** rather than authored. Same counter, same clerk, a second book.

## ⭐ The column's second consumer, and a `stake` fix (2026-10)

The drilling trade reads the same `Deposit` the mine does — `fluids[]`
beside the lode, `hardnessMPa` pricing a bore's meter exactly as it
prices a heading — and depends on **`ground`**, never on this pack. The
two trades meet in the ground system and nowhere else; the only thing
crossing between them is a Discipline NAME and a tool CAPABILITY
(`surveying`), both of which are rows.

⛔⛔ **`stakeSurface` was refusing everything, and had been since the
fork shipped.** It tested `ParcelApi.ownerOf(path)`, which is
**longest-prefix**: every room in a venue sits inside the venue's own
title (Rejection is claimed wholesale by the town's group), so the
covering owner was always somebody and `stake` always answered
`already-claimed`. **Surface staking had never once succeeded anywhere in
the realm.**

⚠ And the extraction drive could not see it, because its checkpoint
accepted `already-claimed` as proof that the fork had run: *either it was
recorded, or somebody already holds it — both prove the fork ran* is true
about the fork and blind about the act. ⭐ The general lesson is worth
more than the fix: **a checkpoint that accepts two outcomes proves
whichever one it was written to doubt, and nothing about the other.**

The fix is one word of scope — an **exact** parcel record rather than the
covering one — and the fiction is the reason it is the right one:
**the register LISTING the ground is the town saying it is open to
claim.** That is what a claims office is for. What the refusal must still
catch is somebody who already staked this exact ground.

## Note — the potash build (2026-10-19)

Limestone's smelting tag is `smelting-flux` (bare `flux` is the
glassmaker's, the potash family's); `burn-lime` burns a `carbonate`. The
clamp's ash is sized to the charge (kg × the wood's ash fraction), in heaps,
not one fixed drift. `char` lights the burn and `damper clamp low`
sets its air (the `char <n>` figure retired into `damper`,
controller-liquidity W7b). See
[potash.md](potash.md).
