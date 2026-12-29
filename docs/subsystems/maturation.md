# Maturation — the durative transform

**The liquid leg's kernel** (fermentation build, 2026-09-01): a batch
converts over game-time under conditions. *Growth accretes, maturation
converts* — the husbandry SHAPE (reconcile lazily on read, staged, no
far-past guard, no linkdead freeze) with a different equation: the mass
is already present and what changes is what it IS.

> ✅ **FIXED (cold-storage build, 2026-10-01).** This gauge has the longest
> horizon in the tree, so sampling its driver once was the worst case:
> `reconcileFerment` used to read `getTemperature()` and rate the whole span
> from it, so a cellar that warmed for a day reconciled a three-month batch
> at whatever the thermometer read on the visit — grade, mark and strain all
> rode the outcome. It now reads the vat's `temperatureTrajectory(stamp,
> now)` and **folds the conversion integral over the samples** (the kill is
> the peak over samples, the worst stretch the minimum); culture and
> evaporative windows take the time-weighted mean. The ratchet
> `lint:reconcile-chains` holds it. [uncertainty.md § The second abstraction
> law](../uncertainty.md) · [thermal.md § The trajectory contract](./thermal.md)

## ⭐⭐ The second evaporative consumer: sap → syrup (2026-10-01)

The taps build added `birch-sap` and `maple-sap` profiles, and the
argument for having built `evaporative` as a MECHANISM is that
**nothing in this subsystem changed to make sugaring work.** ⭐⭐ *Before
designing a mechanism, look for the shipped one with a different
feedstock* — the brine pan IS the sap pan, and what differs is three
numbers and where the heat comes from.

| | brine (quarrying) | sap (forestry) |
|---|---|---|
| the heat | ⭐ the **SUN**, so the rate is the air's and a wet week is a setback | ⭐ a **FIRE**, so `happyK: 370` is a rolling boil and an unlit arch does nothing at all |
| `productFraction` | 0.1 | 0.02 birch / 0.04 maple — ⚠ the real 50:1 and 25:1, and the whole economy of the trade rests on it being this bad |
| what ruins it | boiled dry and burnt to a bitter scale | the same, and nothing else |

⚠⚠ **The calibration that had to be checked rather than chosen.** The
arch's `burnTemperatureK` must sit **above** `happyK` (or the trade does
not work) and **below** `damageAboveK` (or every batch scorches no
matter who is watching). The first draft authored 480 against a
`damageAboveK` of 400, which would have made attention worthless — the
exact inverse of the design — and a row test caught it. It is 390.

⭐ So a lit arch **cannot scorch by temperature at all**, and what ruins
syrup is **boiling dry**: this subsystem's own `damageSat` path. Which
means the thing a sugarer watches for is the pan getting low — which is
what a sugarer actually watches for.

⚠ And both profiles author **no strain** (`requiresFlora` absent):
nothing lives in a boiling pan, and two shipped evaporative profiles
were silently frozen by the strain gate once already.


## ⭐⭐ Which failure is it? (`stalled` / `killed`)

A ferment fails in three ways that feel completely different to whoever
owns it — and until the grain chain the augmenter said **the same
sentence for all three**:

| what happened | what you should do | what it used to say |
|---|---|---|
| too cold — **held** | carry it somewhere warmer | *"A first few beads track up through it."* |
| scalded — **killed** | throw it away | *"A first few beads track up through it."* |
| genuinely just started | wait | *"A first few beads track up through it."* |

That is not cosmetic. It makes the lesson **unlearnable**: you cannot
tell *move it* from *bin it* from *wait*, so the mistake teaches nothing
and the same person makes it again next week.

`MATURATION_LINES` now carries `stalled` and `killed` for all three
mechanisms, and the augmenter branches on the host's temperature **now**
against the profile's own `stallBelowK` / `stallAboveK` / `killK`.

⭐ **Read at look-time, never stored** — so it is a fact about where the
vessel is standing, and carrying the trough to the hearth changes what
the next `look` says. That is what makes the recoverable failure
*actually* recoverable rather than merely described as such.

⚠ **Killed is checked before stalled**, deliberately: the recoverable
reading must never shadow the unrecoverable one, or somebody carries a
dead vat to the fire and waits.

⚠ **Known limit, recorded rather than claimed correct:** a batch is
"killed" by *being hot now*, so a scalded batch that has since cooled
reads `stalled` again. A culture carries real `viability` and does not
have this problem; a batch has no stored dead state. The honest fix is a
`killed` flag on the batch, and it is a deferred seam rather than a thing
this build pretended to do.


## ⭐⭐ It is MATURATION, and fermentation is one mechanism of it

It shipped as `FermentingMixin` and was renamed once the substrate
outgrew the name. The shape is *put it somewhere, time and conditions
transform it, judge when to stop* — and fermentation is one mechanism
with that shape, not the only one. Flax **retting** joined it (genuinely
fermentation: pectinolytic bacteria digesting the pectin that glues bast
fibre to the woody core) and so did **grass-bleaching linen**, which is
not fermentation at all but photochemistry.

⚠⚠ **A data model that asserts a false mechanism is a defect on a
platform that teaches**, and this one asserted it in prose too: the
sensory augmenter was written for a wine cellar and never asked who else
composed the mixin, so a bleaching green — an acre of grass with linen
pegged out in the sun — rendered *"It bubbles steadily, a yeasty breath
rising off it."* A retting pit, whose entire authored character is that
the smell arrives a second before you do, reported when finished that
*"the air over it is clean."*

⭐ So a profile now declares its **`mechanism`** — `microbial ·
photochemical · chemical`, a closed vocabulary — and the prose reads it.
Same move `Dyestuff.chemistry` already makes: one substrate, two
chemistries, the DATA says which. **Nothing in the clock branches on
it**; it steers only what the thing looks like while it works.

⚠ Names that stayed: `getFractionConverted`, `batchStrain`, the `turned`
phase. They are mechanism-neutral or belong to the microbial case, and
renaming them would have been churn without a claim behind it.

Kernel: `lib/maturation/` (`Maturing.ts`, `MaturationProfile.ts` — a
value class, no statics), `platform/thing/Vat` (the one concrete every
trade's vessel rows name), `platform/idea/catalogue/MaturationProfileCatalogue`
(a `DocumentCatalogue` reached as `BulkableApi.maturationProfiles()` — the
profile lookups live there, never on the value class). Zero new verbs: crush/mash/distil are
recipes `order`ed off unpriced work boards (the kitchen-menu shape);
rack = `pour`, seal = `close`, bottle = `fill`, pitch/feed = `pour`.

## The transform rides the VESSEL (D2)

`MaturingMixin` composes on a Bulkable host (composition-validated)
— bulk matter has no identity, vessels do (the pot-as-bed precedent).
`Vat` = `Fermenting(Crafted(Sealable(Thermal(Bulkable(Good)))))` (Crafted is the cask's OWN making — the batch's mark is its payload's);
a carboy, a conditioning bottle and the cask are ROWS over it (sizes
are data). The vat's `category` defaults `'vat'` (rows depart).

**The batch is detected, not hooked**: the mixin keys its batch to the
interior material path and notices a change on reconcile — a new
material is a fresh fill (a fresh batch), an emptied interior resets
to idle, and the mixin's own product/turn/lees swaps re-key so they
never read as fills. A same-material top-up continues the batch (the
payload rule).

## ⭐⭐⭐ `imparts` — what the VESSEL gives (it is the WALL's now)

⚠ **Moved (matter-model-overlaps D11).** What a cask gives its contents is
no longer maturation's: it is the wall's one exchange,
[`FacedMixin.exchangeWith`](./faces.md#-the-walls-exchange--one-model-two-sources),
and the figures are the wall MATERIAL's `imparts` (`ExtractionMixin`). Oak's
row gives oak 25 and vanilla 3 mg/L at full give; a charred cask is the same
oak cask with a set coat of `charred-oak` on its inside face, whose own
`imparts` are vanilla 40, char 120, oak 15. Two casks of one wood still make
two whiskies — one has a coat — and a third is a row.

What changed for maturation:

- The give runs on the WALL's clock, not the batch's: it reaches full over
  `faces.wallGiveDays` (90 — the whiskey-aging profile's length, so a first
  fill at maturity reads as it did) of contact, whatever the liquid and
  whether or not a batch is converting. Water in an oak cask tastes of oak.
- `imparts`, `charredImparts`, `impartsSpent`, `fillCount`,
  `fillsSinceRefire`, `charLevel`, `impartedFraction`, `applyImparts`,
  `effectiveImparts`, `refire` and `isSpent` are gone from `MaturingMixin`,
  and the setting `maturing.impartsSpentPerFill` with them. Spending is the
  wall's (`faces.wallSpentPerFill`, counted by the transfer into an empty
  vessel), re-firing is `repair`'s rung calling `Faced.refireFace` with the
  coat the cask's bill names, and `look`'s *"less left to give"* line is
  `coatAugmenter`'s. See [assembly.md](./assembly.md) § Coopering and the
  cask.
- Oak is `absorbent`: the cask remembers what it held and gives it to the
  next fill — a batch that follows whiskey carries some of it.

## ⭐⭐ `productAtFraction` — *when to bottle* as a decision

`MaturationProfile.productAtFraction`, in `(0, 1]`, default **1**: the
conversion at which the interior becomes the product. At 1 the product
exists only at full conversion, which is what every profile did before
and what every shipped profile but the two whisky casks still does.

Below 1 it opens a window, and `gradeBatch` gains a **third weakest
link** — a maturity term climbing from `poor` at `productAtFraction` to
`masterful` at 1:

```
band = min(damageBand, inputGradeCap, maturityBand)
```

⭐ So bottling early costs quality and bottling late costs time, and the
fork has a consumer that already shipped: the Lounge's whiskey sour takes
`minGrade: fair`, so a cask opened too soon yields whiskey the bar will
not buy. ⚠ **Vacuous at `p = 1`** — the product only exists where the
maturity term is `masterful` and `min` leaves the other two untouched —
so it cannot change behaviour nothing opted into.

⚠ It never RAISES a band. A `fair` cut left in oak for a year is still
fair whisky: time improves whiskey, it does not absolve a distiller.

## ⭐ The age statement

`getBulkPayloadForDraw` stamps `BulkPayload.maturedDays` — game-days the
batch has been sitting — on anything drawn out of a maturing vessel, and
the taster's palate (`PalateMixin`) reads it at `proficient` **in words,
naming game-days**.

⚠⚠ **It is `min`-folded on every blend, never averaged.** An age
statement means *the youngest thing in the bottle* — that is what it
legally means and what a drinker is entitled to read — so a 90-day malt
vatted with a 20-day grain reads **twenty**. Averaging to fifty-five
would be the one way to ship the feature as a lie. A parcel with no age
at all (water, new spirit) has nothing to say and does not drag the
statement to zero.

⚠ It counts ELAPSED days, not converting days: a cask that stood too cold
to work still sat there. The grade is what reports whether the time was
well spent. And it is a **statement**, not a gauge — no recipe, par line
or price reads it.

## Profiles are the whole authoring surface (D1/D4)

`maturation-profile` **documents** (any pack's `content/maturation-profiles/<key>.yaml`,
at `<root>/maturation-profiles/<key>`; the leaf is the key, no `class:`, no
`key:` line; matched by
the must's material TAGS against `inputCategory`; a double match is a
warned authoring error resolved by lowest key — never a roll):
temperature band (`stallBelowK`/`happyK`/`damageAboveK`), `ratePerDay`,
`productMaterial`, `turnedMaterial` + `turnDays` (D3 — an OPEN finished
batch becomes vinegar; sealed holds), `sealedOnly` (bottle/cask
conditioning — sparkling and real ale), `killK` (hot pitch dies; a
batch run past it goes sterile — the stuck ferment), `stallAboveK`
(authored dormancy — lager's warm refusal), `requiresStrain`,
`spontaneousLagDays` (a sterile must in an OPEN vessel catches wild
flora after the lag; sealed never starts), `wildStrain`,
`leesFraction`/`leesMaterial`, culture kind: `strain` + `starveDays`.
⛔ **`foreshotCharacter` is RETIRED** (whiskey build, 2026-10-04). It was
inert authored prose for the life of the field, with exactly one reader —
a test asserting it was non-empty — and the cuts rung it was waiting for
has shipped. The character belongs **per fraction**, on a
`FractionSchedule` row, because there is more than one of them and they
are not all poison. ⭐ That rung is its own subsystem now:
[fractionation.md](./fractionation.md) — *a batch that yields in ordered
fractions as it is drawn*, driven by volume where this one is driven by a
clock, and generalising the lees split from one boundary to many. The
refinery is the same mechanism with a different feedstock, which is rows
(see [drilling-slate](../slates/trades/drilling-slate.md) § *Refining is
the distiller's deferred cuts rung*). **A new drink is rows alone** —
proven by the cider test
(`world/__tests__/fermentation-cider.test.ts`).

⭐⭐ **And the fill CAPS the batch** (`inputGradeCap`). The band was
`bandFor(_worstStretch)` and ignored what was poured in, so a `poor` must
made `fine` wine provided the cellar was kept well — a laundry, and a
contradiction of `Grade.deriveAtFixedControl`'s weakest-link rule one
folder over. ⭐ The cap is the CONTENTS' grade, read off the payload when the
batch starts (matter-model-overlaps D2), and `gradeBatch` writes the derived
band back onto the payload — **never the vessel's own `Graded` face**, which
is its making (a ferment in a cooper's cask leaves the cask the cooper's).
Ungraded contents carry no cap, so nothing caps an ungraded ferment at
`GradedMixin`'s `'fair'` default — the trap the retired `setGrade` witness
existed to dodge, gone with it. Proved both ways in
`__tests__/InputBandCap.test.ts`.

⭐ A fifth `MaturationMechanism`, **`enzymatic`** — *the thing does it to
itself*. A steeped barleycorn turns its own starch over with its own
amylase: nothing was added and nothing is living on it. Added rather than
reused because `microbial` asserts an organism (the one thing a maltster
keeps out of the bed) and `chemical` asserts a reagent. Its six lines are
all about the CORNS, and a world test refuses prose containing *yeast*,
*bubble*, *ferment*, *microbe* or *breath*. First consumer:
`trade-malting`'s floor.

⭐ **Profiles are documents, stood at boot as `BulkableApi`'s `needs`**
(load-on-use round two; W10): `() =>
BulkableApi.maturationProfiles().ensureAll()` — one `listOfKind`, readied
by `AppBootstrap` — because the match runs inside sync reconcile-on-read,
which cannot wait. No vessel's `onCreate` and no path setter readies them.
The catalogue's `afterRead` loads each profile's materials (product, turned, lees, transforms, off-gas), so a
sync reconcile finds them too. `forMaterial(material)` (the tag match) and
`cultureForStrain(strain)` run over the resident profiles. ⭐ **The vessel
holds the profile's PATH**, not a key: `maturationProfilePath`,
`ripeningProfilePath`, `finishingProfilePath`, each read with `need(path)`
and restored through a plain setter — the whole kind is already resident
from boot, so a vessel restored after a restart finds its profile.
`Hopper` and `GluePot` cite their profiles by path. The catalogue's
`parse` is `new MaturationProfile(path).applyData(data)`, so every
authored field still runs through its validating setter. Fixture:
`lib/maturation/__tests__/profiles.ts` (`rememberProfile`,
`rememberShipped`, `forgetProfiles` — the memory outlives
`StuffApi.clearAll()`).

## The numbers are derived and discoverable (D4)

Starting sugar reads off the input material: its row's `nutrientAmounts.sugar`
(mg in a kilogram, as every food states it) at its density, in g/L. ABV% = converted g/L ÷ 17; specific gravity = 1 + remaining ×
0.0004 (both constants exported). Windows are segmented at EVENTS
(seal toggles and moves reconcile first — the `Vat` overrides), each
credited at the vessel's own reconciled `ThermalMixin` temperature —
the cold cellar is a PLACE (`_temperature` on the room), never a rule.
Grade: `_worstStretch` is the monotone-min damage satisfaction (1
at/below `damageAboveK`, 0 fifteen K past it) mapped through the
husbandry harvest thresholds and written to the host's Graded face
every reconcile. No `Math.random` in the tree (source-scanned).

## The transfer seam carries the batch's identity (D6/P3, W0)

⭐⭐ **The batch is the contents'** (matter-model-overlaps D2). Its grade,
maker (an identity path) and time made ride the PAYLOAD, so
`BulkableApi.transfer` into an EMPTY destination carries them with the
payload, and a top-up folds the grade to the lower of the two without
re-signing the maker ([bulk.md](./bulk.md) § `transfer`). The batch is
signed when it starts (`signBatch`: the maker carried in, else the acting
author's `getIdentityPath()` — the lineage-key defect `Fractionating`
recorded is fixed). No pour, ferment or temper writes the vessel's
`Graded`/`Crafted` again: any holder of a graded batch appends the
contents' verdict to look (`BulkableMixin`'s batch verdict, off the
payload — crafted holder or not), and a bottle somebody made says its own
making on its own line. The
mismatch branch offers a cross-material pour to a Fermenting interior
as an INOCULATION before declining: a strain-bearing pour into a
sterile batch is a PITCH (the jar's `batchStrain`, or a material's
`strain:<x>` tag), sugar into a culture is a FEED.

## Yeast, wild and kept (D13/D14)

A microbe is a MATERIAL (D13): the living thing is the lees
(`biologicalSource` → the fungi species rows — S. cerevisiae,
S. pastorianus in base-library). **The lees split at the rack** (P12):
a finished batch holds `leesFraction` back as a rack floor
(`getBulkAvailable` shadow); racked down to it, the residual swaps to
`leesMaterial` and re-keys AT ONCE as a culture batch — strain from
the lees' culture profile, the batch's mark untouched on its payload (the
trace back to the harvested batch). A culture's "conversion" is viability:
starves over `starveDays` (×0.25 below the band — the cellar; ×3 past
damage — the shelf), killed above `killK`, fed by a pour of
sugar-bearing must; dead is terminal and pitches nothing.

## Byproducts and the cellar's air (P11/D12)

Recipes carry `outputResidue` (template + count), cloned beside the
maker at resolve — pomace at the press, spent grain at the tun; both
are `compost`-tagged feed (the reverse B2B: the growers buy nitrogen
back), pomace distils to grappa, and unsold residue stands where it
was left (the ambient-burden rule). A CONVERTING batch drains its
room's authored `air` reserve; an unventilated cellar flips to a
`carbon-dioxide` atmosphere (a fourth row in every biome table —
unbreathable, no contaminant: asphyxia) and an open door recovers it.

## The producer beats (P7)

`lib/behavior/cellars.ts` — kernel commons beside `consigns` (both
sibling trades bind it; a cross-trade dep is what the `distribution`
cut removed, D10). One concern per beat off the home floor's vats:
bottle-and-consign a finished vat (the W0 seam stamps every bottle);
`order` a crush/mash off the board, pour the bucket, pitch the jar
(the lager leg carries the cold mash down and pitches the cold
strain); the distills leg ignites the still (its own furnace — the
351 K recipes), runs the charge, compounds, and consigns SPIRIT as
well as gin (the vintner's fortification buys it — the B2B leg);
compound legs for the vermouths; a buys LIST on the house card.
Bounded, literal player verbs, home in `finally` — the farms rules,
asserted by the bounded test.

## Reads (D5) and credits (D9)

Senses first: the ferment augmenter derives the vat's face from state
(bubbling / sweet-and-silent / still / the vinegar edge / the creaming
or dead culture) — never a number. Numbers cost the **hydrometer**
(`measure density <vessel>`, a measure SUBCOMMAND; instrument class +
generic-objects row): a Fermenting vessel answers its batch's specific
gravity — the two-vat experiment recovers the authored slopes.
Credits: recipes carry `discipline: fermenting|distilling` (craft-
resolve credits at the act); the rack and the bottling credit
`fermenting` in Pour/FillController when the source batch is finished.

## The switchover (W8) and the home brewer (D15)

The winemaking/brewing floor-product faucets are RETIRED — the vessel
faucets (`wine-bottle`, `keg`, `spirit-bottle` empties at target)
supply the glass, and every drop on the distribution counter is a
batch a beat made. Bottling and farming faucets are untouched; malt
is the honestly-labelled imported-input faucet (base-library material,
the sack + par at the distribution counter). The homebrew kit rides
the general store (carboy + culture jar in the commons, small
press/tun/still with their trades, all stipend-priced): verbs ride the
instrument, never the venue — the same profiles, physics being fair.

**The venue archetypes** (`content/archetypes/` — winery, brewhouse,
still-house): each trade's needs as capability slots, the hospitality
shape, over a new `vesselKind` need (the vat is capital that is
neither a tool nor a bulk source; the need reads the kernel's own
vessel-kind `category`, empty or full — `vesselKind`, not `vessel`,
since bare `Vessel` is the enterable-container class). `industry` stays null — the
shared `fermenting` discipline would cross-derive the sibling trade's
tools, so the floors are authored residue; the work boards (Menus) are
deliberately not needs (the bathroom rule). Reported by `analyze rooms`,
never enforced; a second winery anywhere satisfies from any rows.

## ⭐ What a working MAKES in the batch (food-and-drink, 2026-12-26)

`makes: { material, fraction }` on a profile: matter the working forms out of the batch as it converts, folded into the
batch's own record a little at a time. The `lacto` profile (trade-cooking, `inputCategory: brined-vegetable`) makes one
part in a hundred of lactic acid, and everything follows from that being matter: the taste goes sharp by the second day
and sour by the fifth, the pH falls from 6 to about 3.4, and when the culture stops holding spoilage off
(`holdsSpoilage`) the acid already does. One profile serves kimchi, sauerkraut and a barrel of pickles, because it names
no product: the batch goes on being its own cabbage and chili. `productMaterial` is what a batch turns *into*; this is
what turns up *in* it.

## ⭐ Standing on the root, and corked on the yeast (food-and-drink W12, 2026-12-26)

Two families of rows over the shipped clock, with nothing added to it.

- **An infusion** (`trade-distilling`'s `recipes/infusion/`, `maturation-profiles/infusion/`): spirit let down with water, sugar
  if it is a liqueur, roots and peel, laid in an `infusing-jar`. `mechanism: chemical`, `sealedOnly`; a week or two
  stoppered and the batch becomes bitters, orange liqueur, bitter liqueur or aperitivo. The recipe's own proportions come
  to the strength and the sugar the product's row states (`bar-makers.test`). A fifth is three rows.
- **A corked drink** (`trade-bottling`'s `recipes/carbonated/`): water, sugar, a flavoring and a spoon of a brewer's barm in a
  `pressure-bottle`. ⭐ The gas is the barm's: a working vat breathes its carbon dioxide into the room, and a corked bottle has
  nowhere to put it but the drink. So `sealedOnly: true` with `offGas` stated as nothing, which is sparkling wine's profile
  again. Fourteen grams of sugar in a liter is seven of gas; the rest stays sweet. An open bottle stays flat.

Both products are the substance their row describes, so a made bottle reads word for word as its shop twin does.

## Generalization notes — bread, yogurt, cheese (parked 2026-09-01)

Assessed against the shipped model so the coming food trades inherit
the analysis instead of rediscovering it:

- **Yogurt — rows only.** Milk's lactose IS `nutrientAmounts.sugar`
  (~50 g/L, honest); a profile with `requiresStrain` + a ~316 K happy
  band (its culture authors the higher `killK`); pitched by `pour`.
  Backslopping falls out: a culture-kind profile over the yogurt
  MATERIAL itself makes a kept jar the culture. Needs one taxonomy row
  D13 pre-answered: a `bacteria` kingdom clade beside `fungi` for the
  Lactobacillus/Streptococcus species rows.
- **Bread — designed for (D14's baking seam).** The starter is a kept
  culture over a levain material, fed by a flour-water pour — works
  verbatim. The rise is a proofing-bowl row (Vat family) + a dough
  profile, and D3's machinery hands over-proofing over for free
  (finished + open + fractional `turnDays` → collapsed dough as the
  turned material). The exit from bulk is CRAFTING's: the bake is a
  recipe (dough bulk + oven heat → a tangible loaf), grade flowing
  weakest-link. The lactic family will eventually want an ACIDITY read
  (the hydrometer pattern, a different number) — the SG/ABV reads mean
  little for dough.
- **Cheese — fresh yes, aged is the gap.** ⭐ The lees split IS a
  curd/whey split: cultured milk sets, the whey pours off down to a
  residual fraction (`leesFraction`, proportions inverted) and the
  residual swaps to curd — no new mechanism; whey rides the P11
  byproduct economy (ricotta over it, feed); pressing a wheel is a
  recipe. **The gap: ripening a DISCRETE thing.** A wheel is a Crafted
  Thing, and `MaturingMixin` requires a Bulkable interior — months in
  a cave has no mechanism (note whiskey does NOT share this gap: it
  ages as bulk in a Vat-family cask, a future aging profile). Aged
  cheese + cured meats are the follow-on build's question.
- **Two coarsenesses to design with, not around:** (1) one profile per
  input material (the double-match rule) — strain-dependent FORKS from
  one input (raw milk → yogurt vs clabber) take process-differentiated
  input materials, the lager-wort move, usually honest anyway; (2) the
  transfer seam's domain branches (thermal blend · grade/mark carry ·
  inoculation) are explicit, narrow-gated steps in `BulkableLogic` —
  fine at three; if a FOURTH domain wants in (whey handling, dyeing,
  poisons), that is the moment to generalize to a host-side participant
  hook rather than a fourth branch.

## File map

- `lib/maturation/Fermenting.ts` — the mixin: reconcile, batch detection,
  strain/culture/lees, the cellar air, the sensory augmenter
- `lib/maturation/MaturationProfile.ts` — the value class (no statics)
- `platform/idea/catalogue/MaturationProfileCatalogue.ts` — the `maturation-profile`
  `DocumentCatalogue` (`ensureAll`, `forMaterial`, `cultureForStrain`);
  rows in each pack's `content/maturation-profiles/`
- `platform/thing/Vat.ts` — the concrete; seal/move window events
  (+ ⭐ an emptying `debitBulk` ends the batch NOW, not at the next read —
  a cask spilled and refilled unread kept its batch; assembly drive 17)
- a cask is a `Vat` with a bill — staves, heads and hoops (the `Cask`
  twin was folded into `Vat` by the repair build, 2026-10-17): it weeps
  through a sprung stave or a slack hoop and dries out standing empty
  (`emptySince`, on every vat now); a carboy or a crock is a vat of one
  piece — see [assembly.md](./assembly.md)
- `platform/idea/api/BulkableLogic.ts` — the payload's grade top-up +
  `tryInoculate` on the transfer
- `lib/behavior/cellars.ts` (+ `__tests__/`) — the producer beats
- `platform/thing/instrument/Hydrometer.ts` +
  `platform/idea/cmd/perception/MeasureDensityController.ts`
- Tests: `lib/maturation/__tests__/` (the transform, yeast),
  `world/__tests__/fermentation-{brewing,distilling,cider}.test.ts`
  (real rows), `lib/bulk/__tests__/GradeCarry.test.ts` (the seam)

Cross-references: [husbandry](./husbandry.md) (the shape) ·
[thermal](./thermal.md) · [bulk](./bulk.md) · [crafting](./crafting.md)
· [fire](./fire.md) · [content-packs](./content-packs.md) ·
[behavior](./behavior.md) · [advancement](./advancement.md).

---

## ⭐ `evaporative` — the fourth mechanism (extraction W1)

The closed mechanism vocabulary gained a fourth member beside `microbial`,
`photochemical` and `chemical`:

> **`evaporative`** — ⭐ **the air does it, by taking water away.** A salt pan,
> a brine hearth, a drying green for a solution rather than a solid.

Two things distinguish it from the other three, and both are load-bearing:

- **the batch gets SMALLER as it converts** (the water leaves), which is what
  `productFraction` is for — the fraction of the original volume the finished
  good occupies; and
- ⭐⭐ **rain puts it back.** It is the only mechanism with a **setback that is
  not a failure**: `reconcileEvaporativeWindow` walks the window segment by
  segment, the rate is the air's measured against `BRINE_EQUILIBRIUM_RH_PCT`,
  and rain adds litres through a derived aperture so `f` goes *backwards*. A
  pan left out in a wet week is not spoiled; it is behind.

⚠⚠ **It authors NO strain, and the absence is deliberate** — see the
`requiresFlora` finding below.

### ⚠⚠ The strain gate froze two shipped features

`requiresFlora(profile)` is new, and it exists because a flora-less mechanism
turned a latent bug into a rule. The strain gate arrived with the fermentation
build and asks *has it been pitched?* — and **`retting.yaml` and
`bleaching.yaml` author no strain at all**, so `strainOk` was false forever and
**a retting pit and a bleaching green never converted**, while the room read
*"It sits sweet and silent."*

The rule is now: **a profile demands flora only when it names a required strain
or declares it catches one.** Two related gates moved with it — the augmenter's
*sweet and silent* line fires on the same predicate as the conversion, and
`reconcileCellarAir` is gated to `microbial` (an unguarded bleaching green was
draining its room's air reserve toward unbreathable).

⭐ The lesson generalizes past maturation: **a gate added for one mechanism
silently freezes every mechanism that does not answer it.**

---

## ⭐ Two spontaneous profiles: mead, and the honey that ferments itself (2026-09-30)

Apiculture added `mead` (`trade-winemaking`) and `honey-wild`
(`trade-apiculture`), and they are worth reading together because they are
**one mechanism used twice** — once as a product and once as a defect.

| row | input tag | lag | product | turns to |
|---|---|---|---|---|
| `mead` | `honey-must` | 4 days | mead | wine vinegar |
| `honey-wild` | `honey` | 6 days | fermented honey | nothing |

Both lean on `spontaneousLagDays > 0`, which is the shipped
`requiresFlora` predicate's **third clause**: a vessel left **open**
catches wild flora out of the air after the lag, a pitch from a
`wine-culture` jar starts it at once, and a vessel sealed from the start
never starts at all. Three behaviours, two rows, no code — and
historically that is exactly how mead was made.

⭐ What makes the pair legible is the water activity: honey keeps forever
because `a_w 0.60` is at the microbial floor, and diluting it three-to-one
is the preservation hurdle run **backwards**. See
[spoilage.md](./spoilage.md).

⚠⚠ **Honest limit.** The clock reads temperature and openness, not ambient
humidity, so *"honey somewhere it can take up damp"* is realised as
*"honey left open"* — which is how honey takes up damp, and therefore the
honest form of the same fact rather than a weaker one. A humidity term on
`spontaneousLagDays` is the follow-on.

⚠ Tag hygiene against the double-match rule: `honey` carries `honey`;
`honey-must` carries `honey-must` and **not** `honey`, or a bucket of must
would match both profiles and the resolver would pick one with a warning.

## ⭐⭐ The dairy build (2026-10): a pour may change what a batch IS, and a solid ripens

**`transforms`** (`MaturationProfile`, `{category, becomes}[]`) — a pour of
matter carrying `category` into an **active** batch REKEYS it in place
(`rekeyBatch`): the interior becomes `becomes`, the profile is re-matched,
and the strain, days, worst stretch, input band, mark and scald are KEPT.
`classifyForeignPour` returns a third kind, `'transform'`, checked before
pitch and feed. Rennet (`coagulant`) into milk makes renneted milk — a
firm curd — whatever the order of rennet and starter.

**The scald mark** — `batchPeakK` (persistent, the peak over every
reconcile's samples since the fill) against the profile's `scaldAboveK`:
past it the band is capped `poor`, a **fourth weakest link** in
`gradeBatch`. Vacuous for every profile that authors none.

**`leesShare`** — a `CompositionShare` (`lib/material/`) evaluated against
the material the batch was MADE from, overriding the literal
`leesFraction`: curd is the fat and protein the milk had, so ewe's milk
gives about twice the cow's curd from one row.

**`madeFrom`** — maturation's own `BulkPayload` field: the input material,
written once at a batch's first fill and kept across the lees split and a
rekey; carried onto a set wheel so it can say what milk it was.

⚠ **Found by the dairy tests: a vat poured its whey labelled MILK.**
`BulkableApi.transfer` reads the source's material before anything
advances the batch, so a vat nobody had looked at since its curd set still
answered *milk*. `getBulkMaterialPath` now reconciles first (re-entry
guarded) — the guard `Fractionating` already had.

`rateAt` / `damageSat` are now the **profile's own methods**, shared by
the discrete twin.

### ⭐ The discrete twin — `RipeningMixin` (`lib/maturation/Ripening.ts`)

A SOLID that converts by its own temperature: a wheel of cheese. It keeps
the time-and-temperature half of the shape (the same `MaturationProfile`
rows, matched by the host's material TAGS — `soft-cheese`, `hard-cheese`,
which only a set wheel carries) and drops the bulk half (no strain, no
lees, no pour). Phases `idle · active · finished · turned · killed` —
`killed` stored, because a wheel cannot be re-pitched; `turned` only when
the profile authors a `turnedMaterial` (a soft cheese goes over, a hard one
keeps). The grade is the weakest of the worst stretch, the band it was MADE
at (recorded by a `setGrade` witness while idle — reading the face at start
capped every wheel at the default `fair`), and how far along it is
(`productAtFraction`); `getGrade()` reconciles first, so a buyer reads the
ripened grade. It holds spoilage while `active`. The augmenter speaks on
`look` and `taste`, never `smell`, and carries no digit. Composed by
`trade-dairying`'s `Wheel` only; a cured ham is the named second consumer.

## Note — the potash build (2026-10-19)

`soda-from-lye` is retired: boiled wood-ash lye is potassium carbonate —
potash, never washing soda — and a fire-heated boil belongs to the thermal
plateau, not to an `evaporative` profile. The lye hopper still runs
`lye-leach`, but its STRENGTH is derived at the fill (`Hopper.leach`). See
[potash.md](potash.md).

## History

- **2026-11-11 — load-on-use round two (MR !575).** Maturation profiles
  became `maturation-profile` documents (37 rows across 12 packs moved to
  `content/maturation-profiles/`); the instanceable twin, the statics and
  the boot line went; vessels store the profile's path behind a restore
  door and load the kind in `onCreate` (§ Profiles are the whole authoring
  surface). ⭐ W10 (same review): the kind became `BulkableApi`'s `needs`,
  stood at boot; the `onCreate` loads went and the path setters are plain.

- **2026-11-20 — matter-model overlaps (MR !644).** The vessel's eleven
  imparts members (`imparts` … `refire`, `isSpent`) and
  `maturing.impartsSpentPerFill` were deleted: a cask's give is its wall
  material's, read by `Faced.exchangeWith`, and a charred cask's is its char
  coat. The batch is signed and graded onto the payload
  (`signBatch`/`gradeBatch`); a ferment never writes its vessel's
  `Graded`/`Crafted`.
