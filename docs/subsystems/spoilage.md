# Spoilage

Food goes off, and the reason it goes off is a **population**, not a
timer.

⭐⭐ **There are TWO populations, and the difference between them is the
whole subject.**

> **Spoilage is a CLOCK. Contamination is an EVENT.**

- The **spoilage flora** grows on its own, everywhere, forever. It is
  what makes a ration go off in a pack, and it *tells you*: the band, the
  smell, the ptomaine. By the time it can hurt you it has been warning
  you for a while. This is `FreshnessMixin`.
- The **pathogens** never appear on their own. Something has to have
  *happened* — an animal opened, a dirty knife, a board — and once one is
  there, **no sense reports it at all**: no reading, no smell, no taste,
  no tell. This is `ContaminableMixin`.

And a third fact, which is about the matter rather than about anything
living in it: how much water is actually available to grow in. That is
`MoistureMixin`, and it is what drying and salting change.

Every `Provision` carries all three, and they are three different
questions about one cut of meat: *what is growing in it on its own*,
*what somebody put in it*, and *how much water either of them has to work
with*.

⚠⚠ **The doc used to say the gauge "teaches before it punishes"** — that
the dose onset sits inside the tainted band on purpose, so you get a
smell warning before you get a dose. **That is still exactly true of the
spoilage flora, and it is false of the system.** The second population
punishes without teaching, by design, and what keeps *that* fair is a
different thing entirely: the *risk* is legible even though the *hazard*
is not. You can see that the meat is raw, that the board was used for
gutting, that the stew has been out since morning. **Invisible to the
senses, knowable by procedure.**

Source: `lib/material/Freshness.ts` (the spoilage mixin + the slot
gauge), the spoilage model on `MaterialApi` → `MaterialLogic`
(`spoilageGrowthRate`, `advanceSpoilage`, `killOver`, `freshnessBandFor`,
`withSpoilageDose` …; sweep-2 moved it off `Freshness`'s statics), `lib/material/Contaminable.ts` (the silent population),
`lib/material/Moisture.ts` (the water state), `lib/material/Material.ts`
(the two tabulated constants), the `freshness.*` / `cure.*` dials in
`lib/config/AppSettings.ts` and their seeds in the platform pack's
`content/settings/`. The pathogen roster is authored as `Condition` rows
under `/platform/idea/Condition/pathogen/`. Read alongside
[thermal.md](./thermal.md) (the gauge asks its host what temperature it
is), [metabolism.md](./metabolism.md) (where the dose lands and where an
infection starts), [vitals.md](./vitals.md) (where an infection grows)
and [bulk.md](./bulk.md) (the blend half of every gauge here).

## ⚠ An egg KEEPS — and a design once said otherwise

A clean unwashed egg keeps for **weeks**: the bloom is intact and the
shell is the hurdle. It is a `Provision` and perishable, just slowly.

⭐ Worth recording because the ranching build's eggs failed by
*"spoiling in the nest past what a clutch holds"*, and that is simply
false biology. The taps build replaced it with the real mechanism — a
hen is an indeterminate layer, so a full clutch left sitting makes her
**broody** and she stops laying — which is a choice at the act rather
than a punishment on a clock. See [taps.md](./taps.md).

⚠ The general lesson is this doc's own thesis pointed at a design:
**spoilage is a CLOCK**, and reaching for it to express *you should have
come sooner* is reaching for the wrong instrument when the honest answer
is that the animal changed its behaviour.


## The rate law

```
μ = μ_max · f_T(T) · f_aw(a_w) · f_pH(pH)   growth, logistic toward capacity
```

Two terms, and each is the honest one:

- **`f_T`** is **Arrhenius** over the food's own tabulated activation
  energy (`Material.spoilActivationEnergy`, J/mol; real foods sit around
  50–130 kJ/mol). Warm food spoils faster, and *how much* faster is a
  property of that food rather than a global multiplier.
- **`f_aw`** is the **water-activity** term. `Material.waterActivity` is
  how much of the material's water a microbe can actually use — fresh
  meat ≈ 0.99, a hard ration ≈ 0.64, honey ≈ 0.60, dried salt ≈ 0.15.
  Below the floor (`freshness.awFloor`, 0.60) nothing grows at all.

Above the floor `f_aw` is a **linear ramp** — `(a_w − 0.60) / 0.40`, full
rate at 1.0, nothing at the floor — so 0.99 → 0.80 roughly halves the
rate, 0.70 quarters it, and 0.60 stops it dead. Partial treatment earns
honest partial credit and full treatment is a cliff, with nothing added
to make hurdle stacking pay off. (A Gibson-type square-root term is the
real model; the ramp keeps its monotone shape without pretending to a
precision the tabulated `a_w` values do not have.)

⭐ **That floor is the whole preservation curriculum in one number.**
Salt, sugar, drying and candying are not four mechanisms; they are one —
take the water away and the population cannot start. Nothing in the
library carries a `shelfStable: true`, and the reason a sack of salt
keeps forever is legible from its own row. ⭐ Since idea-rows (2026-12)
salt is not perishable at all: `EdibleSalt` no longer composes
`PerishabilityMixin`, and salt's 0.15 water activity (which never let it
grow) went with it — a mineral never spoils, and the freshness clock no
longer runs on one. The other way round, raw skin is a `Hide` and spoils
until tanned: fish skins and hide scraps moved from `StructuralTissue`
(the durable parts — bone, horn, wool, leather) and carry rawhide's spoil
figures.

Three regimes fall out of the same law, with no branches beyond the two
temperature bounds:

| regime | what happens | why |
|---|---|---|
| below `freshness.freezingK` (273 K) | growth **pauses** | the water is ice; a thawed thing resumes where it left off — freezing is not a reset |
| between | logistic growth at `μ` | the ordinary case |
| at/above `freshness.killK` (333 K) | the population **dies** exponentially | 60 °C is the pasteurization floor: this is what cooking does |

Growth is closed-form logistic from an inoculum
(`L(t) = L₀e^{μt} / (1 − L₀ + L₀e^{μt})`) and death closed-form
exponential, so a week-long gap costs exactly what a minute does.

### ⭐⭐ Acid (food-and-drink, 2026-12-26)

`f_pH` (`MaterialApi.acidTerm`) is 1 at pH 6 and above and falls in a straight line to 0 at 4.2 (`freshness.phFull`, `freshness.phFloor`). A
vinegar pickle keeps for that reason and no other: nothing is flagged pickled. Two flora answer to it differently:

- **Spoilage** never falls under `freshness.moldShare` (0.05). Molds and yeasts do not mind acid, so a lemon goes off
  in about a month where it used to take two days, and it does go off. At nothing at all below 4.2 no fruit would ever rot.
- ⭐ **A raw bulb, tuber or root** grows it at a small share of the rate (1/100, about 1/60, about 1/8): a plant's own winter store,
  alive and asleep in its skin. Read off the material's `biologicalSource.tissueType` and its `raw` tag, so a new one is a row.
- **Pathogens** (`Contamination.growthRate`) stop altogether at the floor. Like cold, acid cleans nothing.

**The pH of a food** is `BlendLabel.ph()` (a piece's is `Fresh.getPh()`): what the payload states (a water's own), else
the mean of its parts, each counted by its share and by how strongly it **holds** its pH. Flesh and leaf count 1,
each g/kg of `sour` adds a sixth, water and dry salt count 0.02. ⚠ Not the hydrogen-ion mean: that is right of acid in
water and false of food, which takes acid up. By it a teaspoon of vinegar in a pot of stew reads 4.2 and `season` would
be the cheapest preservative in the game; by this one it reads about 6, and a jar a quarter vinegar reads 3.1.

### ⭐ Light-strike — a THIRD, photochemical driver on the same gauge (glass build D8)

`MaterialApi.advanceSpoilage` takes an optional `extraRatePerHour`, **added to a
non-negative microbial `μ`** (the thermal-death curve, `μ < 0`, is
photochemically untouched). It is what makes a `light-sensitive` material
spoil under light — and because it is *additive*, not multiplicative, it
drives spoilage even on a material with **no `spoilActivationEnergy` at
all**: beer (`ale`/`lager`) carries no microbial clock, so without this a
rate multiplier would multiply zero. Beer goes off in the light; it does
not microbially rot in a cellar.

The rate is computed by the module's own `lightStrikeRatePerHour(holder,
material)`:

```
rate/h = freshness.lightStrike.ratePerHour
       × min(lux / freshness.lightStrike.referenceLux, 1)
       × blueTransmittance(holder)
```

- **`light-sensitive`** is a Material tag (on `ale`/`lager`; wine and oil
  may follow). No material gets light-strike without it.
- **The holder is the filter.** `lightStrikeRatePerHour` duck-probes the
  holder for the `LightFilter` shape (`lightTransmittance(): Colour`,
  declared beside `Colour`) — a stained `Window` and the glass pack's
  `Tinted` both answer it; a holder that does not (a steel keg, a barrel)
  is opaque and gets **zero**, the honest default. The term reads the
  holder's **blue** transmittance, because photochemistry lives in the
  blue: a brown bottle (low blue) protects, a clear one does not, and the
  amber-vs-clear difference is *derived*, not authored.
- **`lux`** is the vision modality's `signalAt` at the holder's enclosing
  container scope.

⚠ **Sampled once per reconcile, not integrated across the gap** — a
bottle carried from sun to cellar is aged at the cellar's light for the
whole stretch. A stated fidelity limit; the trajectory integration (the
way temperature already does it) is a follow-on. The kill curve and the
microbial `f_T`/`f_aw` are entirely unchanged — `lint:perishable` is
untouched because no `Ea` was added to beer.

## The gauge

`FreshnessMixin` composes onto exactly **one** class: `Provision` — "the
one class in the library of which [being food] is true by name". Bulk
holders (`Package`, `Receptacle`, `UnboundedReceptacle`) do **not** compose
it; their gauge is the payload field, read through
`Freshness.loadOf(slot)`.

⭐ **`Cut` is a `Provision`** (the butchery build), so every joint off a
carcass rots, cures, dries and smokes on the shipped clock and the shipped
recipes with nothing added here. ⚠ And its clock starts at the KILL, not
at the knife: `ButcherController` stamps the load the meat has already
earned lying where it fell, so butchering a stale carcass does not hand
you back the hours. ⚠⚠ `gut` and `casing` are the fastest-spoiling things
in the game (50000 / 55000 against flesh's 80000) and a scraped casing is
**usable, never safe** — see [butchery.md](./butchery.md).

⚠ **It took two rounds to land there, and both wrong answers had the same
shape.** First `ThingBase` — all 152 `Thing` classes — which put five
spoilage methods on the documented author surface of a rock, a lantern and
a pair of socks. Then `Prop`, the deliberately-empty generic `Thing`,
which taxed the anvil and the toilet instead. Both were argued from *"a
prop is often food"*, which is a claim about ROWS; the four rows in
question (`stew-meat`, `root-vegetables`, `ration-stock`, `rations`) were
simply on the wrong class, and `prime-cut` — in the same pantry chest —
was already a `Provision`. **The fix for a mixin on too wide a host is
usually to move the rows, not to widen the class further.**

⭐ **The thing-rows build moved the rest out** (W5–W6). Charcoal (a
`Provision`) and cordwood (a `Crop`) are `Fuel` — they burn, they hold
their own water, they carry a grade, and they do not spoil (charcoal loses
its maker's mark with the clock; see [fire.md](./fire.md)). Field stone,
marl, slag and bone (all `Provision`) are `/platform/thing/Lump` — raw
matter, `Thermal(Stackable(Good))`, with no freshness and no contamination.
Each left `lint:perishable`'s roster, and each is now recipe stock where
`Provision`'s stamp used to keep it out of the gather.

⭐⭐ **What makes the narrowing safe is a GATE, not a judgement.**
Perishability is a property of the **Material**, not the class — the same
class is an anvil or a cut of stew meat depending on its `_materialPath`,
and only 30 of the library's 107 materials tabulate an activation energy.
Read too far, that argues for composing as wide as possible (it is what
produced both wrong answers above). So narrowing by hand risks the worst
failure this codebase knows: food authored onto an inert class would
**silently never rot**, exactly as `eat` shipped with no affordance and
`feel`/`taste` never ran.

`pnpm lint:perishable` closes that: every shipped row whose
`_materialPath` names a material that rots must resolve to a class
composing `FreshnessMixin`. CI-gating, no exemption list — a row that
legitimately holds perishable matter on an inert class is a design
conversation, not a list edit.

⚠⚠ **The gate shipped with two blind spots, both found by the farmstead
merge and both now closed.** It reads the class chain TEXTUALLY (a lint
that boots the world is a lint nobody runs), and the two consequences of
that were not free:

- it read only the first identifier in an `extends` clause, so
  `class HayBale extends SelfHeatingMixin(Provision)` resolved the
  *mixin* and never the base carrying the gauge — a false alarm on a row
  that was fine. It now follows **every** identifier in the clause,
  because a composed base is a base;
- more seriously, it matched `FreshnessMixin` **inside comments**, and
  `lib/stuff/Thing.ts` carries the line *"`FreshnessMixin` is
  deliberately NOT here."* Every row on the bare `/platform/thing/Thing`
  therefore passed by reaching a sentence asserting the opposite — which
  is the single largest class of offender the gate exists to catch. It
  strips comments first now.

⚠ **What the gate still cannot see, stated rather than implied:** a
RUNTIME `setMaterial(perishable)` onto a non-`Fresh` host. A gate reads authored
rows; it cannot read a craft's output assignment. The gap is narrow — the
craft paths flow material onto outputs of known classes — and it is the
price of the narrowing.

**Inert by default**, therefore, is what carries the design: a Material
tabulating no activation energy never advances past zero. An anvil does
not rot, and no flag says so.

⚠⚠ **The sparse-storage guarantee is an ORDERING, and it is easy to lose.**
`reconcileFreshness` checks perishability **before** it reads the clock,
so inert matter reads and writes nothing at all. Get that order wrong —
stamp first, ask later — and the first `look` at an anvil writes a
non-default `freshnessClockStamp` into its snapshot forever, for matter
that can never rot. It shipped that way for one review round: "two scalar
fields at their `0` defaults" was true only until somebody looked at the
thing. Two tests now pin it.

Reconcile-on-read over game-time, with **two deliberate divergences from
`WetMixin`**:

1. ⚠ **No far-past guard.** Wetness drops a long gap because real absence
   never dries you. Food rots over the *whole* absence — coming back to a
   week-old stew is the point, and it is the difference between a
   spoilage gauge and a wetness one.
2. ⚠ **No linkdead freeze.** An item has no `Interactive`, and a carried
   ration does not stop rotting because its owner dropped link.

✅ **The trajectory contract (cold-storage build, 2026-10-01).** It used to
read the temperature ONCE, at the end of the interval — `advance()` took a
single `tempK` and billed the whole `elapsedS` at it, so a driver that
*moved* during the gap was reconstructed as though it had always been at
its final value. Food in a fridge through a power cut insta-spoiled if you
looked during the outage and — worse — **under-spoiled silently if the
power came back first.**

Now `FreshnessMixin` (and `ContaminableMixin`) **fold the logistic over the
host's `temperatureTrajectory`**: the growth/death are multiplicative in
the odds, so folding `advance` across the trajectory's midpoint samples is
exact for a piecewise-constant rate and correct for the warm-then-cool
curve. The host publishes the curve from a bounded breakpoint ring
([thermal.md § The trajectory contract](./thermal.md)); the water-activity
arm stays an end sample (justified — no stepped state for an enclosed
slot's humidity). The ratchet `lint:reconcile-chains` holds every spoilage
gauge to the trajectory. See
[uncertainty.md § The second abstraction law](../uncertainty.md).

The temperature the gauge reads is the host's own (`Thermal`), which is
why `Provision` — the class every food row is over — composes
`ThermalMixin` alongside `FreshnessMixin`; the two travel together. A cold larder and a warm windowsill are then different
answers to the same question, for free.

⭐ **The clock starts at an ACT, never at ownership** — and that is the
Law-2 clearance (*never tax absence; never demand scheduled
maintenance*), by construction rather than by policy. An unharvested
crop is a plant and a live animal is a `Creature`; neither is a
`Provision`, so neither carries the gauge. Harvest, kill, butcher and
cook each hand matter onto a class that rots, and that is the moment the
clock begins — *you put it in flux*. The same host narrowing is why gear
never rusts in a pack: a blade is not a `Provision`, so no flag is needed
to say it does not spoil.

**Freshness never touches `Grade`.** `Grade` is the maker's verdict and
the load is entropy; `MaterialApi.gradeConditionScale` already multiplies
grade × condition, and freshness is a **third gauge** beside those two,
not a decrement of either. A masterwork rots like anything else and stays
a masterwork. (`Freshness.ts` references no grade at all; the one place
heat writes a grade down is doneness's *ruined*, below, which is the
working's own verdict.)

## The blend half

Bulk matter carries the same gauge on `BulkPayload.freshness`
(`{ load, stamp }`), reconciled through its **holder** — the vessel is the
Thermal host. Both halves call the same model on `MaterialApi`, so a bowl of
stew and the roast it was made from can never age by different rules.

The gauge is **seeded lazily**: a slot holding perishable matter gets one
the first time anybody asks, and nothing else does. The shadow payload
written at that moment mirrors the Material field for field
(an empty payload — every reader falls back to the material), so every `payload ?? material` reader is
unaffected by its arrival.

Each gauge declares its **own** payload field from its own module —
`freshness` from `Freshness.ts`, `pathogens` + `pathogenStamp` from
`Contaminable.ts`, `moisture`/`solute` from `Moisture.ts` — rather than
sharing one `{ load, stamp }`. A shared shape could not hold the
pathogens' per-organism map, and per-module declaration is what lets the
pour blend and the material shadow keep working as each subsystem adds a
field: each declares and blends its own.

⭐ **Transfers blend loads by mass on every pour** — unlike the payload's
identity, which rides into an empty vessel only. That asymmetry is
load-bearing: it is what closes the pour-to-reset exploit. Decanting a
spoiled pot into a clean bowl moves the spoilage with the matter, and
tipping half of it into a fresh pot raises the fresh one rather than
laundering the spoiled one.

## The ingest reach

`MaterialApi.spoilageDoseFor(load)` maps a load to a `ptomaine` dose — a **curve,
not a step**: nothing at all below `freshness.dose.onsetLoad` (0.3), then
rising superlinearly, so a barely-turned ration is a bad afternoon and a
rotten one is a real poisoning.

⭐ **The dose is folded at the READ and never stored.** The food does not
*contain* ptomaine the way a nightshade contains its alkaloid; it
contains a population, and the dose is what that population has produced
by the moment you swallow it. Storing it would let a refrigerated pot
keep a dose it no longer deserves.

Two folds, one function (`MaterialApi.withSpoilageDose`):

- **bulk** — `Freshness.ingestPayloadOf(slot)`, read by `drink`, `sip`
  and `eat`'s dish arm.
- **discrete** — `EatController` builds a transient payload from the
  target's own mixin gauge.

Downstream is the shipped metabolism path, untouched: the dose lands in
the digestion pool, absorbs into the `ptomaine` burden, bands into the
`food-poisoning` Condition, and `vomit` inside the window dumps what has
not absorbed yet.

⚠ When there is no payload, the fold **synthesizes the whole material
shadow**, because metabolism reads `payload?.nutrients ?? material…`: a
payload carrying only the ptomaine would silently drop the food's real
nutrition.

## What cooking does to it

⭐⭐ **"Hot enough" is a RATE, not a line you cross.** The death rate is
Arrhenius over `freshness.killK`: at the kill temperature it is the
tabulated base rate and it climbs steeply from there. So a long hold at a
lower heat and a brief moment at a higher one achieve the same kill —
which makes a **sear**, a **simmer** and a **lazy warm-through** three
genuinely different acts rather than one boolean.

A recipe expresses that as the pair `(requiresHeatK, holdS)`.

⭐⭐ **`holdS` absent means "the author did not say" — NEVER
"instantaneously", and the difference was a real bug** (the grain-chain
build, D3). It used to short-circuit the kill to a flat `0`: a recipe
that merely forgot to mention a hold sterilised *perfectly*, so the sear
and the lazy warm-through this section is about came out identical
whenever neither authored a number. An unauthored hold now reads
`thermal.dose.defaultHoldS` (1200 game-seconds) and is integrated like
any other.

The threshold still exists — it lives in **one** place, inside
`MaterialApi.killOver`, which returns the load untouched below `killK`. So
nothing under the kill changed at all. Above it, the census says the
visible change is confined to a narrow band: at 345 K and up a 20-minute
hold leaves a survival fraction under 1e-11 (indistinguishable from the
old flat zero), and exactly **one shipped recipe** sits in the band where
it differs — `simple-syrup` at 340 K, which now leaves ~1.4e-4 of its
load instead of nothing. A syrup warmed to 67 °C *is* a lazy
warm-through, and it should not sterilise.

`seared-cut` (500 K / 10 s) and `warmed-through` (335 K / 120 s) are the
shipped authored pair; the second is a trap, and it is the row that makes
the lesson a thing a player can be wrong about. `Recipe.getHoldS()` is
the effective hold; `getAuthoredHoldS()` is the raw field, for anything
that needs to know whether a number was written down.

Then, two different facts, and keeping them apart is the design:

- **The load** falls at that rate over the hold — to nothing when the
  recipe authors no hold; below `killK`, the inputs' loads blend through
  by mass. A lazy warm-through launders nothing.
- ⭐⭐ **…and the dose that load had already earned is deposited into the
  dish as a real, FORMED toxin** — authoring no `labileAtK`, so nothing
  later destroys it either. Heat kills the population; it does not
  destroy what the population made. Cook rotten meat and you get a
  sterile dish that will keep, and poison yourself with it.
- **The rate afterward** comes from the OUTPUT material's own constants.
  `/platform/idea/material/cooked` tabulates the fastest rate in the
  library — warm, wet, nutrient-rich, with nothing left to compete — so a
  cooked dish goes off *faster* than the raw stock it was made from.
  ⚠ That is what leftovers do, and it is the hazard the whole gauge
  exists to make real.

⚠⚠ **Cooking spoiled food does not un-poison it**, and that is true of
both halves: an *authored* dose survives unless it declares
`labileAtK` (see [metabolism.md](./metabolism.md) — a raw bean's lectin
does, ptomaine does not), and a *derived* one is deposited as formed
toxin by the kill itself.

⚠ **The second half was missing until a live drive found it.** The reset
took the derived dose with it, so cooking rotten meat produced a clean
dinner — a free lunch the design explicitly denies, invisible to a suite
that only ever cooked sound stock. Standing the kitchen up is what caught
it.

⭐ **The working heat is not the room's heat.** The craft's heat *gate*
asks whether the setup can supply the recipe's demand; what the food was
held at is the recipe's own demand. A stew simmered beside a roaring
forge was simmered, not forged, and conflating the two would have every
dish in a kitchen cooked at the hottest thing in the room.

⚠ **…and there is a SECOND figure, which the resolve used to throw
away.** The pinning above is right for the kill and exactly wrong for the
ceiling (below): *"was the fire fiercer than this working wanted?"*
cannot be answered by a number pinned to what the working wanted, so it
answered *no* for every recipe ever. `deliveredHeatK` is what the setup
actually put on the food — medium cap included, so a wet recipe beside a
roaring forge still cannot scorch, because the water stops at 373 K. The
kill reads `workingHeatK`; the ceiling reads `deliveredHeatK`.

## ⭐⭐ Doneness — the OTHER thing heat does, and it is not this gauge

`lib/thermal/ThermalDose.ts` (the gauge) over `CraftingApi.doseOver` /
`scorchOver` / `donenessBandFor` (the arithmetic). Spoilage models the *microbial* consequence
of heat; nothing modelled the *culinary* one. A loaf was done because
`bake` said so, and then stayed done forever inside a 500 K oven.

Doneness is a **dose**, accumulated while the food is hot and — this is
the point — **still accumulating after the working ends**:

```
doseS   += INTEGRAL 10^((T(s) - Tref) / z) ds     for T >= floorK
scorchS += INTEGRAL 1 ds                          for T >  ceilingK
```

⚠⚠ **It is not re-based onto the kill and must not be.** `z = 33 K` is a
*browning* decade interval; the kill's Arrhenius (`Ea = 200 kJ/mol`) is
roughly `z ≈ 7 K` near 333 K. They are different physics, and one
integrator serving both would make one of them a lie. Twelve integrators
is the right number.

- **The gauge** rides `ThermalDoseMixin` on `Provision` (every food can
  be cooked — true of the class by name) and `BulkPayload.dose` for a
  dish in a pot. ⚠ **No far-past guard and no linkdead freeze**, for
  `Freshness`'s reason exactly: a loaf left in an oven overnight burns.
- **It integrates, it does not sample.** A body in an oven is on a Newton
  trajectory and the rate is exponential in T, so the gauge stores the
  temperature at its last reconcile and runs Simpson along
  `Decay.toward` between the two samples. A rectangle from the start
  reads zero; from the end, half again too much.
- **Doneness is a RATIO** — `doseS` against what the recipe asked for
  (`holdS` at `requiresHeatK`, in the same reference-seconds). So a sear
  and a braise are both `done` at 1, and a recipe is its own yardstick.
  Bands: `raw < 0.5 ≤ underdone < 1 ≤ done < 1.5 ≤ overdone < 3 ≤ burnt`.
- **Scorch is separate**, and a thing can be both: an outside burnt black
  by too fierce a fire while the middle is still underdone is exactly
  what a too-hot oven does. `Recipe.maxHeatK` is the working's ceiling
  (sentinel `0` = states none, the char point applies).
- ⭐ **A fire over the ceiling still MINTS.** Never a decline — the bread
  came out, it came out black. Declining would protect the player from a
  mistake worth being able to make. **Burnt is the object with the
  band**: no burnt template, no second terminal.
- ⭐ **Ruined writes the Grade down to `poor`**, monotone, the
  `Maturing.gradeBatch` shape. It only ever lowers, so nothing can
  be nursed back by cooling it — a grade that can be recovered is a grade
  worth grinding.
- **A working stamps the dose it earned**, so every dish comes out of its
  own working `done` and only physics afterwards takes it past.

`lint:doneness` gates both silent failures: a cookable working that
states no ceiling (0; edible is what the material's class composes), and a bread row on a class that cannot
stale.

## ⭐⭐ Staling — the THIRD clock, and it runs the other way

Bread goes stale, and **staling is not spoilage.** Spoilage is microbial:
warm and wet is where things grow, so the freshness gauge runs faster as
it gets hotter and pauses at freezing. Staling is not alive at all. It is
**retrogradation** — the starch that gelatinised in the oven slowly
re-crystallising — and its rate **peaks a few degrees above freezing**,
falls away as it warms, and stops when actually frozen.

| where you put the loaf | spoils | stales |
|---|---|---|
| the bread box (293 K) | slowly | slowly |
| the cold larder (277 K) | hardly at all | **fastest** |
| frozen (270 K) | stopped | **stopped** |
| the oven (330 K+) | killed | **reversed** |

⭐ That table is the one piece of real kitchen knowledge the grain chain
exists to make discoverable: **the icebox is the worst place for bread.**
It keeps a loaf from going mouldy by making it go hard faster, and most
people have it exactly backwards. Nobody is told; two loaves in two
rooms overnight say it (`help retrogradation` predicts the table before
a loaf is put anywhere).

Heat reverses it: a stale loaf back in the oven **comes back** — not all
the way (`refreshFloor`), and only so many times before it is a rusk.

**Where it lives — kinetics (since the sugar build, 2026-10-24).**
Staling is the bread MATERIAL's **kinetics**: a `kinetics:` change keyed
`staling` on `bread.yaml` (and `dog-bread.yaml`), run by the kernel's
`ThermalMixin` (its kinetic record — `KineticMixin` folded into it,
2026-10-28), which `Provision` composes beneath `FreshnessMixin`. So a loaf spoils AND stales, on two gauges that
share no band word. Baking's `StalingMixin` retired into it, along with
sugar's `InvertingMixin` (cut cane's sucrose inverting), because the two
were one mechanism with one curve each.

### Kinetics — what a substance does by itself over time

`Kinetics` (`lib/material/Kinetics.ts`, a value object on the material row,
the `Crosslinking` shape) lists the changes a substance undergoes — the
same evaluator a firing runs (see
[thermal.md § Kinetics](./thermal.md)), whose dose law
(`rate: { referenceK, zK, fullDoseS }`) is the other rate law. A
point-curve change has:

- **`order`:** 0 accumulates at the rate (staling); 1 turns what is left
  (inversion, first order);
- **`rate`:** points of `[kelvin, per hour]`, interpolated and flat past
  the ends. One form covers a Q10 rise, a peak just above freezing that
  stops at ice, and a reversal (a NEGATIVE rate: heat un-crystallises the
  starch);
- **`floor`:** how far a reversal brings it back (never all the way, and
  it never raises an extent already under it);
- **`grade`:** `[extent, bands lost]` from the grade the good started at;
- **`ladder`:** the material it becomes at an extent (`- { atDegree: 1,
  becomes: … }` — a top-level `becomes` is refused);
- **`words`** and **`senses`:** what `look` says, by extent, through which
  channels.

`ThermalMixin`'s kinetic record holds an extent per change, one clock
stamp and the starting grade. It is inert until the material declares
kinetics (the sparse rule: inert matter reads and writes nothing). ⚠ A
curve's clock starts at the good's FIRST READ (of its temperature or its
kinetics), not when it is made — nothing records a good's making time to
integrate from. It **integrates over the good's
temperature trajectory** rather than sampling, so a loaf cooling through
the fast band and a bundle of cane carried from sun to shade are both
honest. Like `Freshness`, there is no far-past guard.

⚠ **Not spoilage, and never one model with it.** `Freshness` is a
POPULATION (multiplicative, set by water activity, killed by a heat hold,
seeded by contamination) and decides SAFETY. Kinetics is a reaction
running toward completion and decides QUALITY. They point opposite ways in
the cold, which is the lesson. Nor maturation: there the VESSEL runs a
profile on its contents on purpose; here the substance changes on its own.

⭐⭐ **A change with a `flavor:` runs on a PART of a food, not on the good** (food-and-drink W4). `flavor: { after, fades, gains }` says what it
does to taste and smell; its extent lives on the makeup entry (`CompositionEntry.changes`), folded by mass in every pour, mix and craft
(`MakeupFold`), and `PartChanges` (`Kinetics.parts()`) moves it. Cooking, browning, caramelizing, an allium's sweetening and charring are stated once each on the food kinds
(`…/material/kind/*`). The mint applies the working's heat for the recipe's hold; after that the body's own thermal clock does
(`BlendLabel.partsAfter`; `Thermal.reconcileParts` asks it for a pool and `Provision` for a piece), a pool stopping at the boil of the liquid in it, which is why nothing browns in a pot of soup.
`BlendLabel.notes()` is what the tongue and the nose read. Burnt through or scorched blackens the parts (`BLACKENING`), so what `look` calls
burnt tastes burnt, and nobody likes it.

⭐ **A piece keeps what its makeup cannot say** (`Fresh.imparted`): smoke, dissolved doses, the working's heat, and the poison spoiling
formed, which is mg in a 0.4 kg portion and goes by what is swallowed.

**Next (not yet built):** a pool's own changes (as against its parts'). Cane juice inverts in the tub faster
than the cut stalk; that is a field on the bulk payload, reconciled by the
vessel. It was held out of the sugar build because juice losing grade in
the estate's cistern over a shift could tip its strike into blackstrap.
Candidate rows needing no code: sweetcorn and peas (sugar to starch after
picking), coffee staling after roasting, tea oxidation, fish quality,
spices and hops losing aroma, latex setting.

`lint:doneness` gates the second silent failure this clock could have: a
bread row on a class that cannot stale.

## The water state — what drying and curing actually change

`MoistureMixin` (`lib/material/Moisture.ts`) carries two scalars that describe
the **matter**, not anything living in it:

- **`moisture`** `[0, 1]` — how much of the material's own water is still
  in it. `1` is as-harvested. Drying lowers it.
- **`solute`** `[0, 1]` — how much of the remaining water is bound up by
  dissolved salt or sugar. `0` is untreated. Curing raises it.

Water activity then derives, **multiplicatively**:

```
a_w = a_w(material) · moisture · (1 − solute)
```

⭐ **The multiplication is the whole design.** It is real hurdle
technology: drying and salting are the same lever seen twice — take the
water away, or bind what is left — so they **stack** rather than compete,
and partial treatment earns partial benefit, with nobody enumerating
"salt cod" anywhere.

⭐ `moisture: 1, solute: 0` is the **identity**, which is why every row
that shipped before the axis existed keeps exactly as well as its
Material always said it would. It is pinned by a test, not assumed.

**The asymmetry, and it is the lesson.** Curing does not reverse: salt
that went in stays in, and `solute` has no passive arm at all. Drying
does — a dried thing left somewhere damp climbs back toward the ambient
equilibrium. So a dry store is worth building and a steamy kitchen is the
worst place to hang a ham.

⭐⭐⭐ **Curing preserves the contamination.** Lowering water activity
suspends *every* population, pathogens included — `Contaminable` reads
the same `a_w` and returns a zero rate under each organism's own floor —
and it kills nothing. A cured ham from clean meat keeps forever; a cured
ham from dirty meat is a **shelf-stable poison** still dangerous next
winter. That is the mirror of the cooking rule (*heat kills the
population; it does not destroy what the population made*): **heat kills
but does not clean; curing cleans nothing and kills nothing — it only
stops the clock.** Neither half of "cook it or cure it" is safe alone,
which is why traditional curing is a *sequence* — salt the sound animal,
promptly — and never a rescue.

### ⭐⭐ Drying is a RATE, and the prohibition was lifted with a reason

⚠⚠ **This paragraph used to say the opposite.** It read *"the passive arm
only ever RAISES moisture — nothing dries on its own"*, on the fear that a
gauge which quietly dried things would preserve every ration in the
pantry. Run the numbers the engine already ships and the fear answers
itself: **equilibrium moisture IS ambient humidity** and the microbial
floor sits at `a_w` 0.60 against a 0.97 default, so passive drying only
crosses the floor **below roughly 62 % ambient humidity**. A damp cellar
preserves nothing; a dry loft preserves slowly; an arid place preserves
well. All three are correct, and the doc already wanted a dry store to be
worth building.

So the rule is lifted, and **the preserving trades' product becomes making
air drier than the weather** — a fire, a kiln, salt — rather than being the
only way to take water out.

⭐ **What replaces the prohibition is EXPOSURE, not a weaker prohibition.**
Three rungs, and between them they keep the store sparse. They are
`Wet.weatherReach()` (matter-model-overlaps D19 moved them there from this
mixin's private `exposureOf`): the SAME reach decides how much rain lands
on a thing's film and how much soaks into its body, so rain and drying can
never disagree about where a thing stands.

| the host is… | exposure | what happens |
|---|---|---|
| in a sack, a chest, a pack, a pot — anything whose immediate container is **not a `Location`** | `0` | **nothing dries.** A ham in a closed sack does not dry, which is honest, and this is the common case for nearly every good in the world. |
| **placed** on a host | the host's own `Placing.getAirExposure()`, default `1` | a rack, a meat hook, a slatted shelf. ⭐ A ham HUNG from a hook (`from`, exposure `1`) is in the air on every side; an author turns the number down for a close surface. |
| lying on **bare ground** | the `cure.groundExposure` dial, `0.35` | one face to the air and nothing underneath — which is exactly why turf is built into an openwork lattice and cheese sits on slatted shelves. |

⚠ A placing `ContainmentApi.move` puts an item into **the host's container**
and *then* stamps the placement pair, so a ham on the cookhouse rack and a ham
dropped on the cookhouse floor share a container and share the air.
`getRestingOn()` is the only thing that tells them apart, which is why the
exposure fraction hangs on the **support** and not on the room.

⭐ **The sparse-storage guarantee, restated.** It used to be *untreated
matter returns before it reads the clock*, which worked because nothing
dried. It is now: **a read that would change nothing writes nothing** —
enclosed-and-untreated, and exposed-at-equilibrium, both return before
touching the stamp. ⚠ The gate consults the air *as it reads now*, so
matter still at full moisture that sat through a dry spell and is first
looked at during a wet one loses that spell; anything already below `1` has
a stamp and integrates the whole window exactly, segment by segment
(`BiomeApi.airSegmentsFor`). The trade is deliberate: the alternative is
stamping every fresh `Provision` in every open room on every `look`.

⭐⭐ **It is the ONE model of a solid drying in air (ceramics review,
2026-10-28).** Wood used to season on a clock of its own (`SeasoningMixin`'s
fraction on the maturation curve) and the two disagreed where a player could
see it — a ham in a damp shed took water back and a board beside it only
stalled; a pot checked for drying too *fast* and a board for drying too
*hot*. Now `Timber` and `SoapBar` compose this mixin too, and green clay's
leather-hard and a board's seasoned are both READINGS of its moisture. What
the shared walk does for every exposed host, segment by segment:

- **the air is the ENCLOSING scope's** — a stack placed `in` a drying
  chamber reads the chamber's air, not the room's;
- ⭐⭐ **rain SOAKS back in, bounded** (matter-model-overlaps D19) — off the
  rain record (a segment's rain is `0` under a roof): what lands is
  `mm × cure.rewetPerMm × exposure`, and it soaks in at the body's own rate
  — `dryingRatePerHour()` × `cure.soakFactor` (4) toward full,
  `(1 − moisture)(1 − e^(−k·t))` in a segment — never more than landed.
  So a body stops at what it can hold however hard it rains, and ordinary
  rain is all taken (the bound is out of its way: green ware's timing did
  not move). ⭐ **Through a sealed outside the soak is ZERO** — a glazed pot
  takes no rain into its body, while its film takes a fifth
  ([weather.md § Wetness](./weather.md)). The unbounded per-mm add is gone;
  `cure.rewetPerMm` survives only as the millimeter-to-moisture
  conversion;
- **drying too fast CHECKS it** — dryness gained per hour (per segment, so a
  hot afternoon is not averaged away by the night) × the host's
  `dryingCrackRisk()` hook past `cure.crackRate` lays one `check` flaw. The
  default risk is `0` (food does not check); green clay's is its
  composition's (fat high, sand and grog low); a board's is scaled to its
  own species' rate, so it checks when the air dries it four times harder
  than good drying air (a careless kiln) and never in weather;
- **the base rate is the host's** — `dryingRatePerHour()`, `undefined` for
  the `cure.dryingPerHour` dial; a seasoning host derives its species' from
  `Material.seasoningDays`.

`dryness()` is moisture read against the air's equilibrium — *as dry as
this air will let it get* — and is what green clay's states are bands of.

⭐ **The rate itself is `lib/material/Evaporation.ts`** — one value object,
no statics, `evaporationFactor(equilibriumRhPct = 100)` = the vapour
deficit × the wind term × a doubling per 10 K, capped at 373 K. Read
through `BiomeApi.airFor(scope)` (sync; the containment walk plus the live
weather deviation where the scope is sky-exposed and its `Locality` is
known). Its second consumer is maturation's `evaporative` mechanism, where
the equilibrium argument is a brine's ~75 % rather than water's 100 % —
which is the whole reason solar salt is a dry-climate industry.

⚠ Composed **beside** `FreshnessMixin`, never folded into it. Leather,
timber and grain are all dried and none of them rot on a microbial curve;
folding water activity into the spoilage gauge would make a tannery
compose a microbial load in order to express drying.

⚠ **And not on `WetMixin`, which is the gauge that looks free.** Wetness
models *surface* saturation and drains toward ambient on its own — it is
built to return to dry. Internal moisture must not: hang `a_w` on it and
a dried fish walks through fog and comes back fresh. The honest coupling
runs the other way and is much weaker — humid storage slowly raises
`moisture` (the passive arm above) — a term, not the carrier.
⭐ **Two records, one rain** (D19): rain feeds the film (`Wet.takeRain`,
pushed where somebody is) and the soak (above, off the rain record, for a
brick nobody stands beside) through one reach and one face, and no water
moves between them — the soak never debits the film, so nothing is counted
out of one into the other.

The acts are `trade-cooking`'s: `cure` (salt, consumed from a sack) and
`smoke` (a fire, deliberately **13 K under the kill** so that smoking
preserves without sterilising) are recipe rows with a
`cure: { moisture?, solute? }` block, applied as the **stronger** of each
axis — so a weaker second treatment never un-cures, and two separate acts
stack.

⚠ **`dry` is no longer one of them.** Its recipe (`air-dry`, whose whole
content was `cure: { moisture: 0.35 }`) is **deleted**: an instant constant
is not a treatment, it is a lookup table dressed as physics. `dry <thing>
[on <rack>]` now does what hanging a ham actually is — it puts the thing
where the air can reach it (a placing `ContainmentApi.move`) — and narrates the
**prospect in words** (*"In this air it will take about a week or so."* ·
*"Nothing will dry in this air."*), never a figure, because the weather is
free to make any figure a lie. The drying is then the thing's own clock.

## The silent population

`ContaminableMixin` (`lib/material/Contaminable.ts`) carries
`Record<pathogenKey, load>` and it is **`{}` until something put a load
there**. There is no seeding path in the file and there is not meant to
be one: the reconcile returns immediately on an empty map, so *no food a
player owns ever becomes dangerous on its own*, at any temperature, over
any span. That invariant is arithmetic rather than policy.

**Hosts — food equipment, and nothing else.** Two kernel classes and three
of the cooking trade's own:

| host | why it can hold a load | what puts one there |
|---|---|---|
| `Provision` | it IS the food | the gut spill; a craft's tangible output |
| `CraftVessel` | a pot, a bowl, a platter — what food sits in | a fill from a dirty vessel |
| `ButcherBlock` | the board you open a carcass on | the gut spill |
| `BoningKnife` | a cook's blade — food kit, not a weapon | the gut spill |
| `KitchenTool` | the sieve, the press — tools that work food | a craft dirties the tools it used |

⚠ Not `Cutlery`, which touches a mouth rather than a carcass.

⚠⚠ **And deliberately NOT the two kernel classes those last two descend
from.** `ContaminableMixin` was composed on `Weapon` and on `Tool` for
one build, on the argument that *"this can carry pathogens between things"*
is true of a clasp knife and a kitchen sieve. It is — and it was the wrong
question, because it is false of most of both host sets: a mace, a flail, a
warhammer, a whip and a fire poker; a felling axe, a sledge, a pick, a
pick-haft, a pinch bar, a smith's hammer, an assay kit and a shovel.
`callable == visible == cared-about` settles it.

⭐ **The answer was not to delete but to NARROW.** `BoningKnife` and
`KitchenTool` are the food-work subclasses, and the split they express is
the real one: **cutting and carrying are different facts.** `butcher` gates
on an EDGE, so the store's clasp knife opens a carcass exactly as the
kitchen's boning knife does — it just does not *remember* what it cut,
because a pocket knife is a general tool and a cook's knife is food kit.
Likewise a shovel is offered the same contamination a sieve is, at the same
seam, and is structurally unable to take it. **The narrowing does the work,
never a guard.**

⚠⚠ **And not `Weapon`.** It was composed there for one build so the clasp
knife a player buys could carry pathogens off a carcass — which put
`getPathogenLoad()` on the documented author surface of a mace, a flail, a
warhammer and a whip. *Most weapons are never used on food*, so the claim
the mixin makes is false of most of that host set, and
`callable == visible == cared-about` settles it.

⭐ **Cutting and carrying are different facts, and only one of them is a
weapon's.** `butcher` still gates on an **edge**
(`constructionForm: bladed`), so any blade opens a carcass — the store's
clasp knife included. What the blade does not do is remember what it found
there. The carrying lives on the **block**, which is food equipment and is
the canonical cross-contamination vector besides: *do not prep vegetables
on the board you cut raw meat on.*

⚠⚠ **A vessel carries TWO loads and they are different facts.** Its
contents carry their own on the bulk payload; the mixin gives the vessel
a *surface* load as well. A dirty pot and a bad stew are genuinely
different things, and only one of them survives emptying the pot. All
three consequences are live and pinned by
`__tests__/VesselContamination.test.ts`:

1. **Filling a contaminated vessel contaminates its contents** — folded in
   at the transfer, at full strength rather than mass-weighted, because
   what is on the pot is on everything the pot touches however little you
   poured.
2. **Emptying does not clean.** The surface load rides on the mixin, which
   a transfer never touches, so one unwashed pot is a chain of poisonings.
3. **Washing clears the surface, never the contents.** ⚠ `CraftVessel.wash()`
   does this itself. It lived in `WashController` alone for one build,
   which meant `wash()` claimed to make a pot clean while leaving
   salmonella on it — every other caller (a dishwasher, an NPC cleanup
   brain, a `wash all`) got a lie. A method that says "washed" has to mean
   it.

Every constant comes from the organism's own `Condition` row rather than
a dial, because these differ from each other in exactly the ways that
matter:

| what it says | why it is not a dial |
|---|---|
| its own temperature floor, ceiling and Arrhenius steepness | a cold cellar stops one and not another |
| its own **water-activity floor** | *Staph aureus* grows at 0.86, which is why it is the cured-ham organism and why salting alone is not an answer to it |
| a **survival fraction** | the spore-formers: boiling REDUCES them and never removes them |
| a **germination ceiling** | as a cooked dish cools past it, the survivors' rate turns positive again |
| a **reach** — `infect` or `intoxicate` | one grows in you; the other already made a poison, and killing it does not unmake that |

⭐⭐ **`reach` and spore-forming are not alternatives**, and a build that
treats them as a two-way choice cannot author the shipped roster:
*C. botulinum* is a spore-former whose survivors germinate as food cools
and *then* produce a toxin. Both mechanisms, one row.

**The roster** (five rows, and between them every answer is on the table):

| row | reach | what it teaches |
|---|---|---|
| `salmonella` | infect | cooking removes it **entirely** — so cook it and eat it promptly, and curing preserves every cell that was already there |
| `e-coli` | infect | the lowest dose in the roster: a knife that touched a carcass and then a salad is a real route |
| `perfringens` | infect | spores survive the pot and **wake as the dish cools** — the most common real food poisoning there is, and the lesson nobody believes until it happens to them |
| `staph-aureus` | intoxicate | a heat-**stable** toxin: kill the population, keep the poison. Boiling does not save you |
| `botulinum` | intoxicate | spore-former **and** toxin-maker, and its toxin IS heat-labile (358 K). Boiling fixes this one and not the other |

⚠⚠ **`lint:pathogens` is what keeps the roster honest**, and it catches
the silent case: an `intoxicate` row whose `toxin.type` resolves to no
`Condition` deposits a dose that `resolveToxinBehavior` returns null for
and the caller skips — green suite, poisoned food, healthy eater. It also
refuses a non-empty `channels`.

**Where a load comes from:** `butcher`, and nothing else in this build.
Gut spillage is the dominant real contamination route and it is exactly
what an unskilled hand does, so one band read of the `butchery`
Discipline decides both the yield and the mess. ⚠ An expert still
deposits a floor of it: the answer to this hazard has to be cooking and
cold, never a good enough butcher.

**Where it goes:** onto the board and the blade at the butchering, onto
the **tools a working used** (before the inputs are consumed — a destroyed
Stuff is an inert proxy that answers `undefined`), onto whatever a dirty
surface touches next (`transferContaminationTo`), through every pour by
mass, through both craft paths, and across **both arms of `eat`** into the
body.
⚠ That last bridge is the one that fails silently and completely — a
pathogen that does not cross it leaves the suite green, the food
contaminated and the eater fine.

**Where it ends:** `wash` clears a surface outright. ⚠ Which needed the
verb widened: it was `instanceof CraftVessel`, so nothing but glassware
could be washed — not a block, not a pot's surface, not a tool.

## In the body

An ingested `infect` population at or above its `infectiousDose` becomes
an `AfflictionRecord` carrying a live `pathogenLoad`, seeded in
`Metabolic.ingest` (the one place food becomes body) and grown by
`VitalsMixin.reconcileConditions`. See [vitals.md](./vitals.md).

⭐ **Nothing shows until the incubation is up.** Illness arrives hours
after the meal, not at the table — which is the entire pedagogy: the
information is in what you *did*, so a player has to reason backwards
rather than forwards from what they feel.

⭐ **Nothing new kills anyone.** A severe infection drains hydration —
what dysentery actually does — and dehydration already has a lethal
cascade with a rescuable dying window at the end of it.

⭐ **The record names the cook.** A dish reaches a body as
`(material, litres, payload)` and the eater never sees the bowl, so the
maker rides on the **payload** (`lib/craft/Crafted.ts` declares it) and an
accountability row is written when the maker is somebody else. Eating
your own risky food is a private gamble; putting it in front of a paying
customer is a choice about another person, and the ledger is what makes
the two different acts.

## What a player sees

A band phrase on `look`, never a number — the banding-is-presentation rule. A
fresh (or inert) thing says nothing at all. A nose reads rot as a source in the one
smell model ([senses.md](./senses.md#one-smell-source-air-nose)), so a rotten side of
beef reaches the next room, and a tongue reads the same note in the palate.

A **treated** thing gets its own line on the same two channels — *"It has
been thoroughly dried and heavily salted."* Two axes, band words, no
number. ⚠ It is deliberately a **separate line and not a fifth freshness
band**: the population and the water state are different facts, and one
gauge reporting both is how the split gets quietly undone at render time.

⭐⭐ **And a contaminated thing says NOTHING**, on any channel, ever.
`ContaminableMixin` ships no `markupAugmenters` at all, and the pathogen
rows author `channels: []` — which `lint:pathogens` enforces, so the
silence is a gate rather than a habit. The test that pins it asserts that
a contaminated item's rendering **equals** a clean one's, with a control
alongside proving the same seam does report a cure; asserting the words
twice would have passed a build whose renderer said nothing at all.

## Dials

All in `AppSettingKeys` with seeded-literal fallbacks, seeded by the
platform pack. ⚠ The per-material half of the law (activation energy,
water activity) is tabulated on the `Material` and is deliberately NOT
dialled here — a global "meat spoils faster" knob would erase the point.

| key | default | what it is |
|---|---|---|
| `freshness.muMaxPerHour` | 0.35 | max specific growth rate at the reference temperature |
| `freshness.referenceK` | 303 | the Arrhenius reference, where `f_T = 1` |
| `freshness.freezingK` | 273 | at/below, growth pauses |
| `freshness.killK` | 333 | at/above, the flora dies |
| `freshness.killRatePerHour` | 6 | the death rate AT the kill temperature |
| `freshness.killActivationEnergy` | 200000 | the steepness of the death curve — what makes the kill a rate |
| `freshness.awFloor` | 0.60 | the water-activity growth floor |
| `freshness.awDefault` | 0.97 | assumed a_w for a perishable that tabulates none |
| `freshness.inoculum` | 0.002 | the seed population growth starts from |
| `freshness.ambientK` | 293 | what a gauge on a non-Thermal host reads |
| `freshness.lightStrike.ratePerHour` | 30 | the photochemical spoilage rate/h at the reference lux through a fully blue-transparent holder (D8) |
| `freshness.lightStrike.referenceLux` | 50000 | the illuminance (≈ clear midday) at which that full rate is reached; brighter clamps to it |
| `freshness.band.{tainted,spoiled,rotten}At` | 0.25 / 0.6 / 0.85 | the band thresholds |
| `freshness.dose.onsetLoad` | 0.3 | below this an ingest carries no dose at all |
| `freshness.dose.scaleMg` | 900 | the dose a fully rotten serving carries |
| `cure.rehydrationPerHour` | 0.02 | fraction of the moisture gap a dried thing closes per game-hour |
| `cure.ambientHumidity` | 60 | the relative humidity (%) assumed where nothing authors one |
| `cure.band.{dried,drying,cured,curing}At` | 0.5 / 0.85 / 0.35 / 0.05 | presentation cutoffs for the cured-state line |
| `freshness.phFloor` · `.phFull` · `.moldShare` | 4.2 · 6 · 0.05 | where acid stops the bacteria, where it slows nothing, and what the molds keep |

### The doneness dials (`thermal.dose.*`)

⚠⚠ **Deliberately NOT `freshness.dose.*`** — those keys already exist and
mean the **ptomaine** dose a spoiled serving carries. Same word, two
subsystems.

| key | default | what it is |
|---|---|---|
| `thermal.dose.referenceK` | 373 | what the dose is denominated in — one dose-second = one second of simmering |
| `thermal.dose.zK` | 33 | the **browning** decade interval; not the kill's |
| `thermal.dose.floorK` | 323 | below this nothing cooks, however long |
| `thermal.dose.defaultCeilingK` | 470 | the char point for a working stating no `maxHeatK` |
| `thermal.dose.scorchedAtS` | 60 | seconds above the ceiling that read as scorched |
| `thermal.dose.defaultHoldS` | 1200 | the hold an unauthored recipe gets — the D3 zero that used to sterilise |

`z` and the band ratios are playtest numbers by design; they set how
sharply a fierce fire beats a patient one.

## Calibration (what a player actually feels)

The dose curve was fitted against the **shipped** `ptomaine` seed's bands
(2 / 6 / 12) and its `clearanceRate: 0.02` per game-minute — the seed was
not moved to suit the curve. Burden ≈ `dose × potency / bodyMass`, at the
70 kg reference body:

| load | band | dose (mg) | peak burden | severity | clears in |
|---|---|---|---|---|---|
| 0.30 | tainted | 0 | — | none | — |
| 0.50 | tainted | 73 | 1.0 | none | ~1 h |
| 0.60 | spoiled | 165 | 2.4 | 1 | ~2 h |
| 0.80 | spoiled | 459 | 6.6 | 2 | ~5.5 h |
| 0.90 | rotten | 661 | 9.5 | 2 | ~8 h |
| 1.00 | rotten | 900 | 12.9 | 3 | ~11 h |

Which reads: **tainted food is unpleasant and harmless**, spoiled food
costs you an afternoon, and rotten food is a real poisoning that takes
most of a day to clear. The onset sits *inside* the tainted band on
purpose — you get a smell warning before you get a dose, so **this gauge**
teaches before it punishes.

⚠⚠ **Which is true of the flora and NOT of the system.** The second
population gives no warning at all, and never will; see the header. Read
the two claims together or the doc actively misleads.

⭐ The authored `spoiled-ration` (700 mg) lands at severity 2 and ~8 h,
which is a load of ≈0.92 — "rotten", exactly what that row's name and
appearance already claimed. The hand-authored row and the derived curve
agree without either being tuned to the other, which is the check worth
having.

## ⚠⚠ Fermentation is the one collision to watch

`Vat` composes **both** `MaturingMixin` and `BulkableMixin`, so a
fermenting vessel's slot is also a spoilage-gauge slot. Fermentation *is*
deliberate microbial growth; spoilage is the undeliberate kind. Two
microbial models, one slot.

**Nothing collides today**, and only because of a data fact: every
fermenting material — `wort`, `lager-wort`, `distillers-wort`,
`red-must`, `white-must`, `wash`, `ale` — tabulates **no**
`spoilActivationEnergy`, so `Freshness.loadOf` returns 0 and never seeds.

⚠ That is luck resting on a decision, not a guard. Wort is a sugary
liquid that genuinely spoils, so the day somebody tabulates an `Ea` on it
(entirely reasonable — a ruined batch is real, and the fermentation build
already models cultures and viability) a vat will accrue a *spoilage*
load while deliberately fermenting, and the ferment's own product will
read as rotten.

**Before adding a spoilage constant to any fermentable, decide which
model owns the vessel.** The likely answer is that `MaturingMixin`
suppresses the gauge for as long as a ferment is live — a working culture
IS the flora, and it out-competes what would otherwise grow — and hands
back over when the ferment completes, which is exactly when a finished
ale starts to be spoilable. That is a fermentation build's decision, not
this one's, and it is written down here so it is a decision rather than a
surprise.

## A carcass, and its cuts (fishing A3/A5, 2026-09)

**`Postmortem.freshnessLoad()`** — a dead body's flesh spoils on the
shipped law from its `diedAtGameSec`, so a landed fish that dies in the
hand reads *dead, and fresh* → *beginning to turn* → *turned* → *rotten*
in the shipped band words (fishing's `turnedLine`), and a shelf refuses
past `fresh` ("turned" = not `fresh` — `Bonded.wouldEat`'s rule, so an
animal and a shelf agree). **`ButcherController` carries the carcass's own
contamination onto every cut** — a fish landed below the outfall carries
the city's `e-coli` in its flesh (`Fish = ContaminableMixin(KeptAnimal)`;
nothing else kept can — the `Weapon` lesson), and the fillet inherits it.
⚠ `butcher` is afforded by the cookhouse block only; the transfer is a unit
test, not a driven act.

## Deliberate deferrals

- **Wetness does not feed water activity.** A rain-soaked biscuit really
  does spoil faster, and the conversion from `WetMixin` saturation to an
  effective a_w is a follow-on. v1 reads the authored value only.
- **Alcohol and acidity are not modelled as preservatives.** Spirits,
  vinegar and bitters are inert by authoring no activation energy, with
  the reason recorded here rather than pretended at in the rate law.
  Staling by oxidation (coffee, oil going rancid) is not a microbial
  story and the gauge says nothing about it.
- **Stock into soup** carries its load and its poisons with it: a dish may be
  an ingredient of a recipe that names it ([crafting.md](./crafting.md#a-dish-as-an-ingredient)).

## History — `CuredMixin` became `MoistureMixin` (2026-09-24)

The water-state mixin was called **`CuredMixin`** from the food-safety
build until the extraction build, and its own opening line always said
what it actually models: *the water state of a particular piece of
matter*. The name was one consumer's verb for that substrate, and by the
time `Turf = CuredMixin(Firewood)` shipped it was visibly wrong — nobody
cures turf, they dry it — with timber (*seasoned*) and grain (*dried*)
already named here as the next hosts, and hydraulic **concrete** curing
being the opposite process (water is chemically consumed, so you keep it
wet; drying it early is the defect).

So the substrate now names the quantity it derives:

| was | is |
|---|---|
| `Cure` (the arithmetic) | `Moisture` |
| `CureState` (the two scalars) | `WaterState` |
| `Cured` (the host interface) | `Moist` |
| `CuredMixin` | `MoistureMixin` |
| `Mixins.Cured` · `MixinApi.isCured` | `Mixins.Moist` · `MixinApi.isMoist` |
| `getCureState` · `setCureState` · `reconcileCure` | `getWaterState` · `setWaterState` · `reconcileWater` |
| `cureClockStamp` (persistent) | `waterClockStamp` |
| `BulkPayload.cure` · `.cureStamp` | `BulkPayload.water` · `.waterStamp` |
| `lib/material/Cured.ts` | `lib/material/Moisture.ts` |

⭐ **The act keeps its word, and that is the line.** `cure` is still a
verb, `CureController` still packs meat in salt, `salt-cure` is still a
recipe, `Recipe.cure` is still a recipe's authored treatment, and the
operator dials are still `cure.*` (`cure.dryingPerHour`,
`cure.band.curedAt`). What was dishonest was naming the **substrate**
after one act performed on it — not the act.

⚠ Two persistent names changed (`waterClockStamp`, `BulkPayload.water`),
so a dev DB that holds the old keys wants dropping; there is no migration
and there is not going to be one.

## ⭐⭐ The collision, decided: a live ferment HOLDS the gauge (the dairy build, 2026-10)

The fermentation collision above is decided, the way it predicted.
`Freshness` declares `interface SpoilageHolding { holdsSpoilage(): boolean }`
and asks it of the holder (a bulk slot) or the host (a discrete good),
duck-probed. **While held, the stamp moves and the load does not**, so a
release never bills the held span. Two implementers:

- `MaturingMixin` — an `active` batch with a strain, or a culture with
  viability: *a working culture IS the flora*. A sterile fill, a stuck
  batch, a finished product and a dead starter are not held.
- `RipeningMixin` — a wheel while it is `active` (the rind's flora).

⚠ **Contamination is NEVER held.** A raw-milk cheese keeps its pathogens,
which is the point of pasteurizing — `Contaminable` asks nothing.

Milk is the first fermentable to tabulate an `Ea`: **60 kJ/mol at a_w
0.99**, which puts the tainted band at ≈ 31 game-hours at 294 K and ≈ 80 at
283 K (pinned by `Freshness.hold.test.ts` to `[0.75, 1.5]` and `≥ 3` game
days). The cream, whey, curds and cheeses carry their own constants
(`trade-dairying`'s rows).

⚠ **Finding, recorded not fixed:** the kill curve is about half as
temperature-sensitive as real milk pathogens, so a flash pasteurization
(72 °C for seconds) under-kills here; a batch hold at ~63 °C behaves
honestly. A retune of the kill's activation energy is this subsystem's,
not dairy's.

## Cleanliness: pests and the kitchen (2026-10-17)

- **Pests** add `cleanliness.pests.ratePerHour` to an open food's growth
  while the room's floor has them — derived from debris over
  `cleanliness.pests.debrisAt` plus open food, never a field; sampled once
  per reconcile beside light-strike.
- **The kitchen tier** — a board, knife or hand short of *sanitised*
  inoculates the food it touches with `staph-aureus` before the working's
  kill (perishable inputs only). See [cleanliness.md](./cleanliness.md).

## Rot away (cleanliness, 2026-10-18)

Food that has read **rotten** for `freshness.rotAwayAfterS` (three game
days), lying loose in a room, rots AWAY: it is destroyed, and what is left
is crumbs on the floor (`rottenSince` is the one stamp). In a pot, a pack
or a hand it waits. A midden takes rotten food as refuse whatever its
material (`Midden.takeRefuse`). How waste gets to being gone is
[waste-slate](../slates/trades/waste-slate.md).

## History — matter-model overlaps (MR !644, 2026-11-20)

Exposure moved to `Wet.weatherReach()` (one reach for film and soak). The
rain arm of `reconcileWater` is a bounded soak — the body's own drying rate
× `cure.soakFactor`, up to capacity, zero through a sealed face; the film
and the soak are two records fed by one rain, with nothing moved between
them.
