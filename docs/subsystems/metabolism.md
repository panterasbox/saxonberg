# Metabolism

The metabolism subsystem is the body's **intake-and-chemistry driver**:
the consumer the [`Reserve`](./reserve.md) substrate was built for, the
replenishment half of the energy economy [encumbrance](./encumbrance.md)
only drains, and the **first thing in the engine to *drive* vitals
conditions**. It makes `Creature.ingest` real, runs a lazy in-session
reconcile that drives the survival reserves (`satiation` / `hydration`)
and rebuilds `endurance`, spawns/clears [vitals](./vitals.md) conditions
off floored reserves, and (Wave 2) carries a per-toxin burden system with
alcohol/BAC as the worked exemplar.

Everything lives on one mixin — **`MetabolicMixin`**
(`lib/metabolism/Metabolic.ts`). There is **no `MetabolismApi`**: the
clock now-source is the existing `WorldClockApi.getNow()`, the tag-router
is a private method (one caller), and the dials are a module const-object
(`METABOLIC_DEFAULTS`, the `LOAD_BEARING_DEFAULTS` precedent).

> What a dish is, and how its parts meet: [food.md](./food.md). This page is the body's half.

## Composition + the lazy time drive

⭐ **Eating is `EatingMixin`'s, digestion is `MetabolicMixin`'s**
(controllers-are-io D6, `lib/metabolism/Eating.ts`): `eat`, the utensil
claim, the crumbs and the `eat` verb's contribution left digestion; the
seven persisted fields, every reconcile/ingest/toxin method and `vomit`
stayed. Both compose on `Creature`; `EatController` narrows on
`MixinApi.isEating`, and an `airway` refusal carries the body's own line.

`MetabolicMixin` composes on a `Creature`-shaped host **outer of
`Vitals` / `Reserved` / `Posed`** (it drives all three) and **inner of
`LoadBearing`** (the encumbrance gauge keeps reading the reserve surface
metabolism populates). It overrides **`getReserve` / `getReserves`** to
**reconcile-on-read**: every reserve read — the cockpit poll, the
condition cascade, even `LoadBearing`'s `endurance` read dispatched
through the proxy — first runs `reconcileMetabolism()`, then returns a
fresh value. The overrides read the inner `ReservedMixin` storage
(`reserves` + `reserveFromStored`) directly rather than recursing; a
`_reconciling` reentry guard short-circuits nested reads.

`reconcileMetabolism()` integrates elapsed **in-session game-time** since
the last reconcile (`metabolicClockStamp`), read from
`WorldClockApi.getNow()`. It is a cheap no-op when the world clock isn't
running (most unit tests probe `findByTemplatePath(worldClockRegistry)`
and bail) or when too little time has passed. A long gap is **sub-stepped**
into fixed `STEP_SEC` slices (capped at `MAX_STEPS`, remainder collapsed)
so the coupled flows stay honest; the per-slice order is fixed:

1. **Digestion absorption** — drain each pooled tag toward its target.
2. **Basal drain** — satiation + hydration down, mass-scaled × the Q10
   `thermalMultiplier()` (now lit by the thermal build: `Q10 ^ ((core −
   reference)/10)` off the driven `coreTemperature` — ≈1 for an endotherm
   pinned at setpoint, swings for an ectotherm whose core floats; dials in
   `METABOLIC_DEFAULTS`). See [thermal.md](./thermal.md). Mass-scaling
   is **flat** (`mass / referenceMass`, linear) — not Kleiber's
   `mass^0.75` — the defensible-default shape picked over the exact
   allometric exponent until play shows otherwise.
3. **Coupled recovery** — spend both tanks to rebuild endurance (at rest).
4. **Burden clearance** — toxin burdens fall at their clearance rate.

After the slices, `reconcileCascade()` runs once over the final state.

### Drinking restores plasma volume, not red cells

A body that has lost a lot of blood and taken on water has its volume
back and its oxygen-carrying capacity still gone — dilutional anaemia. So
hydration's plasma restore (`Metabolic.restorePlasma`,
`PLASMA_RESTORE_HYDRATION_PCT` / `PLASMA_RESTORE_L_PER_HOUR`) climbs only
to a **fraction** of the species baseline, never baseline. ⚠ That the
ceiling sits below 1.0 is a **shape** decision, not tuning: at baseline
the world could replace blood by drinking and waiting, which deletes the
premise of the blood build (transfusion as the only route back to whole).
Raising it is arguing that. (Consequence build D21; graduated from the
blood slate, 2026-09.)

## The digestion buffer

`Creature.ingest(material, amount, phase)` is real (the no-op base seam
moved here; every `Creature` composes the mixin). Intake fills a
**digestion buffer**:

- **Per-tag pools** (`digestionPools: Record<string, number>`) — a bag of
  per-tag quantities, not a list of swallows. Blending old and new intake
  is honest and cheap to persist (decomposed scalars).
- **Two verb-determined sub-volumes** — `solidVolume` (filled by `eat`)
  and `liquidVolume` (filled by `drink`/`sip`), via the `phase` parameter
  on the seam (`'solid'` | `'liquid'`, default liquid). So a body can
  drink when too full to eat with **no `Material` phase flag**.
- **Overeat cap** — intake is accepted up to the remaining sub-capacity
  and the excess refused; `ingest` returns the litres accepted (the bulk
  `result.applied` shape). No separate overeat mechanic.

`ingest` fans what the food holds through **`routeTag`**, a curated table (NOT
a registry): `water` → hydration, `carb`/`sugar` → fast satiation, `fat` → slow
satiation, `protein` and `vitamin-c` → their own stocks, `caffeine` → the
bladder. Each drains toward its target at **its own rate**, so the vomit window
and "eat before the march" (intake arrives gradually) fall out for free. Toxin
tags (`material.getToxicity()`) add their dose to the pool too (below).

### ⭐⭐ Nutrition counts amounts

`nutrientAmounts` is **mg in a kilogram** of the material, on every row and for
every reader: what it feeds, the label, the residue, the milk that makes curd,
the sugar a must ferments. (Until food-and-drink W3 a tag fed by its presence,
the label read the same figures as per serving, and ferments read them as grams
a liter.) What a mouthful adds is

    yieldPerLitre × litres × min(RICHNESS_CAP, amount ÷ referenceMgPerKg)

over the record's parts at their share of the mass (`Metabolic.richnessOf`).

| route | reference, mg/kg | set by |
|---|---|---|
| `carb` · `sugar` | 90,000 | the plated stew (49 g carbohydrate, 18 g fat, 45 g protein a kilogram): its 0.4 L still gives 24 satiation |
| `fat` | 60,000 | the same energy a point as carbohydrate (9 kcal a gram against 4) |
| `protein` | 45,000 | the same stew: 28 |
| `water` | 1,000,000 | water |
| `vitamin-c` | 265 | one orange restores ~29 %, past the 15 % that clears scurvy |
| `caffeine` | 400 | a cup of coffee |

Rich food counts for at most twice a plain one, liter for liter: a stomach holds
what it holds. A listed nutrient with no amount reads as a plain one's worth;
`lint:producers` arm N keeps shipped rows from relying on that. ⭐ Every amount
counts, whether or not the row lists the tag, so a roast's fat fills you.

### ⭐ A bite takes its own weight

⭐ **A whole food is eaten a portion at a time**, cut or not, in the same words (*You eat a slice of red pizza…*): a
`PortionedMixin` host says what one weighs (`portionKg`), and a portion bigger than a sitting is a bite off it, in the food's own
name. An animal does not eat by the slice: its bite is off the whole. See [crafting.md](./crafting.md) § A whole food in portions.

`Bite` (`lib/metabolism/Bite.ts`) is the one arithmetic for how much a mouth
takes: `eat`, a fed animal (`Bonded.eatFood`) and `taste` all ask it. A portion
stops at `eating.portionKg` (0.4 kg) or at `EAT_PORTION_LITRES` of room, whichever
comes first, and never past what there is: 0.4 kg of roast, 112 g of bread, one
egg. The rest of the food stays (`Tangible.takeBite`), lighter by exactly that,
with the bite mark on a `Provision`; a remainder under a tenth of a bite goes
with it. A dish gives `min(0.4 L, held)`. ⭐ All or nothing:
`Metabolic.roomFor('solid')` is asked first, so *too full* swallows nothing. The
bite is its own host for a dose, so a loaf's poisons are met once however many
bites it takes.

### ⭐⭐ A meal

Somebody who **sits down** to food eats it a bite at a time (food-and-drink D46–D51); on their feet, in the saddle or with
`--quick` it goes down at once. The two feed, poison and infect exactly alike, to the gram. That is `Helping`
(`lib/metabolism/Helping.ts`): one sitting's share off a solid or out of a dish, swallowed whole or in shares. ⚠ Each share
passes `Metabolic.ingest(…, hostKg, share)`: a dose stated by the serving, a germ and a caustic are all met by `share`, or ten
bites of a bad stew would be ten helpings of what is in it.

- `EatingMixin.eat` is the plain act, every creature's: `askFor` says what there would be to eat or why nothing goes in (a
  made body is `not-an-eater`), and `partake` eats of it, reads the mouthful once (one lesson, one afterglow), claims the
  utensil and drops the crumbs. ⭐ Only what comes in a dish takes a utensil unasked; a loaf, a slice or a cookie is held.
- `DiningMixin` (`lib/metabolism/Dining.ts`, on `Character`) is what a person makes of it, around the same two halves: one
  thing at a time (`already-eating`), and somebody sitting with room for the first bite takes only that, now. `sitDownTo`
  starts the `MealEngagement`, `currentMeal` is what `look` reads (*Iffy is eating a slice of red pizza.*); no animal has either. Three to twelve bites, thirteen
  to twenty game minutes by weight (`eating.mealMinS` / `mealMaxS`), less for a scrap.
- `MealEngagement` holds `hands` only and says every ending: finished, full, *The bowl is empty.*, or *You leave the rest of
  the soup.* (standing, walking off, sleep, `cancel`, a fight, a reboot, other work for the hands). The food stays as eaten so
  far. It is runtime: after a restart you are sitting, not eating. Hands already full of work: it is a bite instead.
- **Hurried** food at `eating.scaldingK` or over burns the tongue; sitting to it never does.
- **Dirty fingers** (`Helping.touchedBy`; the food's own `catchFromHands`): what a hand carries from a gut goes into the food it eats from or holds out, and a
  dish remembers whose hand (`handCarried`), so an illness off a shared platter is traced.

**Food held out to a person** (`offer`, `DiningMixin.offerTerms` / `answerOffer` / `wouldTake`): asleep, full and made bodies are
refused by reason rows; somebody at a keyboard is asked, and the question lapses after 30 real seconds (`PromptOpts.lapsesInMs`);
an `NPC` answers for itself. A yes is one mouthful. The feeder is whoever the food's maker is, in the harm ledger, as with any meal.

**What it was** (D64): finished, a meal raises `share-meal` for each person who ate beside them, `finish-plate` to a cook who is
there, and `provide` from whoever's food it was ([narrative.md](./narrative.md)); in company the dish is remembered once more
(`Palate.rememberFondly`). Left, or eaten alone, it raises nothing. ⭐ The one that may be raised for somebody alone is `leave-place`:
whoever laid the table (`arrange`, `DiningMixin.hasLaid`, runtime) for exactly one more than sat down to it, and ate there.

### ⭐ What a person says they don't eat

`DietaryMixin` (`lib/metabolism/Dietary.ts`, on `Character`; food-and-drink D61) keeps `declines`: words a person said (`diet add meat`)
or a row states. It blocks no mouth and eating the thing says nothing. An animal's diet is its species' and unrelated.

- **A word** is one of seven kinds, each a set of material tags (meat · fish · milk · eggs · nuts · wheat · alcohol), or a food by its
  name, the last word of that, a keyword its row files it under as a tag (*olives*, *cheese*, *pork*), or what a recipe asks for it as
  (*fruit*). ⛔ The word is kept as typed and compared with a dish's parts when a dish is read; nothing searches the store for it. It is
  taken when a recipe for food asks for it or a food already in memory goes by it, so one nobody has met is *no food called that*. A kind is true of a dish by what
  went into it (`Palate.partsOf`): lard is meat, a rice loaf is not wheat, a loaf nobody recorded is.
- ⛔ **Who may read it**: `declaredTo(asker)` answers the declarer, or a person in the same place asking for themself, and throws for
  anybody else, never an empty answer. The road to it is the asker's own `dietOf(person)`, which only the one acting may call; so are
  `declare` and `withdraw`. `wouldDecline` is the person's own to ask, or it could be read a food at a time. Nobody is told, nothing is
  witnessed, and the refusal carries the typed word alone. The field is `spoiler: 2` by value and by name.
- **An `NPC`** passes over what it declines: in `Patron.chooseFare` (a good by its parts; a dish by what the plain recipe asks for, by
  its word and by any food in memory that would fill it) and in `wouldTake`, hungry or not.

`BulkableApi.ingest` (liquid) and `BulkableApi.ingestSolid` (solid) are
the two Api bridges; `eat`/`vomit` ride `cmd/bulk/` like `drink`/`sip`.
Both accept an optional **`BulkPayload`** (a derived blend's
per-instance face — see [bulk.md](./bulk.md)): when present, its
parts speak for the meal and the slot's generic
base material only supplies physics — so a derived stew nourishes as
the sum of what actually went into the pot (macros in = macros out),
with zero per-dish Material rows.

## Coupled recovery — the keystone

`endurance` does **not** regenerate for free. At rest the body rebuilds it
by **spending `satiation` + `hydration`**, rate-limited and posture-gated:

```
gain = MAX_RECOVERY_PER_MIN × stepMin × postureBase(posture)
       × restQuality(host) × hydrationThrottle × spo2Throttle
```

`postureBase` is lying > sitting > standing (read from `Posed.getPosture()`);
`restQuality` is read from the host whose posture slot the body occupies
(`Slottable.getOccupiedHost()` → `Postured.getRestQuality()`, default 1.0).
**Hydration is the tighter leash** — it costs more per point of endurance
(`RECOVERY_HYDRATION_COST` > `RECOVERY_SATIATION_COST`) and throttles
recovery as it falls. This is *why* recovery lives in metabolism, not
encumbrance: encumbrance spikes are discrete event-drains; metabolism is
the continuous basal + recovery layer. **They layer on the one `endurance`
reserve — the encumbrance build is unchanged.**

⭐ **Generalized from one consumer to N** — `coupledConsumers()` is a
`@hook` other systems `super`-append to, not a fixed formula.
Magic-items made `mana` the **second** consumer (D10), closing a live
first-law hole (mana used to refill from nothing). Fuel is drawn in
**list order — body before gift**, never pro-rata, so a caster never
recovers endurance *slower* than a non-caster for having a gift nobody
asked for. With nothing appended, the single-consumer (`endurance`-only)
behavior is preserved exactly. This is also why **magic ingestion needs
no separate pathway**: a mana draught is ordinary carbohydrate + water
that feeds this same keystone. See
[magic-items.md § Mana recovery spends satiation and hydration](./magic-items.md).

`restQuality` is a field on **`PosturedMixin`** (the posture-bearing host),
default 1.0 — a bedroll authors ~1.3×, a four-poster ~2.5×. It is **not on
`SlotSpec`** (the universal slot record stays a pure structural mechanism,
the encumbrance `coupling` precedent); it's a behavior field on the
specialized host, the `Vessel.transmissionFactor` pattern.

## The cascade — metabolism as the first condition-driver

After integration, `reconcileCascade()` reconciles conditions against the
reserve/burden state — the first engine system to drive
[vitals](./vitals.md) conditions:

- For each **floored biological reserve**, ensure its
  `floorEffect`-named `Condition` exists and clear it on recovery
  (hysteresis: spawn at ≤0, clear at ≥ a clear band). `satiation→0` →
  `starvation`, `hydration→0` → `dehydration` (both progress to the death
  seam — `setCauseOfDeath` + `setLifecycleState('dead')` — dehydration
  faster), `endurance→0` → `collapse` (acute, reversible). The
  floor-effect → templatePath map is sourced from
  [`TemplatePaths`](../../packages/server/src/mud/lib/paths.ts)
  (`metabolismStarvation` / `metabolismDehydration` / `metabolismCollapse`).
- The **death-spiral** is emergent, not special-cased: a collapsed body
  can't run the intake verbs (gated by `requiresConscious`), so satiation
  keeps falling and starvation keeps progressing toward death.

The condition Ideas are authored seeds at
`seeds/lib/metabolism/conditions/`. Metabolism does **not** build a
general progression scheduler — it drives only its own cascade + toxicity
conditions through the reconcile it already has.

### `requiresConscious`

`lib/command/validators/requiresConscious.ts` (sibling of
`requiresAnimate`) fails when the actor isn't conscious
(`getConsciousness() !== 'conscious'`) **or** carries a `collapse`
affliction. It reuses the existing vitals consciousness surface — collapse
layers onto it as a condition the validator reads, no new agency axis.
Composed on the exertion/intake verbs (`eat`, `vomit`, `drink`, `sip`,
`get`, and the locomotion verbs), not on passive perception.

## The in-session clock + presence freeze

The time-drive is **active-play time, not wall-clock** — you get hungry
from *playing*, never from being away. This is the deliberate spot where
the game-design fairness constraint overrides the physics, and the home
for the `WorldClock` time-source cut from encumbrance.

Absence freezes the clock with **zero connection-layer work** — metabolism
reads presence only:

⭐ **Logout is a night** (the sleep build — [sleep.md](./sleep.md)). The
2026-09-30 decision shipped in this shape: absence has a diegetic mechanism
with a price, and the freeze is bounded rather than gone.

- **Linkdead** — when the host `isHasInteractive` and `isLinkdead()`, the
  reconcile re-stamps and integrates nothing (the body is held in-world).
  ⭐ Bounded: a dropped connection is held for `connection.dropGraceMs` (two
  real hours), then the drop becomes a sign-out, billed from the drop.
- **Logout** — the avatar leaves the world; its metabolic state rides the
  Avatar save/restore. At the return, `Avatar.wakeFromAbsence` bills the gap
  as **at most one night asleep** where the body lies (the rest read prices
  *where* you signed out: the bed, what you wear, the heat). The time past
  the night is basal food and water down to a floor (`drainFallow`, 15 %:
  hungry and thirsty, never starving). A return within an hour is no night.
- ⛔ **There is no far-past guard on a player's body** any more (sleep D14):
  the night bounds the gap. A present body lives every gap it is in.

Recovery accrues while present and at rest, and across the night a return
bills (the `sleep` reserve keeps its own clock, `SleepRegulation.reconcileSleep` —
organism-sleep D2 — brought current before each metabolic reconcile).
`restSleep` and `circadianDrain` are gone from the slice; a slice counts
toward the night's sweat when the body `isSleeping()`.

⭐ **A sleep change settles at the old rates, the heat first**
(`Vitals.settleBeforeSleepChange`, at `fallAsleep` and `wake`): the heat
budget is reconciled, then the metabolism. Every slice reads the core for
its Q10 factor, and with the heat's stamp behind, each read projected the
core afresh — one thermal solve per game-minute of the gap, ~470 for a
person woken after an unwatched night. ⚠⚠ A self-sleeper (an animal) holds
both settles to its sleep stock alone (`_sleepChangeOnly` in
`SleepRegulationMixin`): an unkept stray's metabolism and heat must not be
read, or a day of bouts starves it (pets.md § the guard).

## Rates — what the shipped defaults actually mean

Set by the one-clock build (2026-12-12, D7) from a body's day in **game** time,
pinned by `basal-pin.test.ts`, retuned only by playtest. The clock's scale says
how long a game day is in real time (about five hours forty minutes at 4.25×); it
does not change these.

| constant | value | derivation |
|---|---|---|
| `BASAL_SATIATION_PER_MIN` | `0.055 %/game-min` | three plain meals a game day (a 0.4 L portion ≈ 25 points) ≈ 79 points; eight game hours cost about 26, one meal; full → empty in ~30 game hours |
| `BASAL_HYDRATION_PER_MIN` | `0.15 %/game-min` | about 1.8 L drunk a game day at 120 points a liter; eight game hours cost 72 — from full, *thirsty*; full → empty in ~11 game hours |
| `DEHYDRATION_LETHAL_SEC` | 61 game hours | death about three game days after the last drink |
| `STARVATION_LETHAL_SEC` | 21 game days | death by hunger takes weeks |
| `DYING_WINDOW_SEC` | 3600 (one game hour) | the slow deaths leave the longest chance of help |

⭐ Both are counted in `AfflictionRecord.atFloorSec`, which the cascade alone writes and reads. ⚠ Never in `elapsed`: the body's own
progress (`Vitals.progressAffliction`) adds milliseconds there for the rows' `stage` law, and while the two shared it twenty-one days of
hunger were half an hour (food and drink R30).

So eight game hours from half-fed and fully watered read *hungry* and *thirsty*
(the felt bands, `Exerting.bodyState`), and one portion and a drink clear both
(`Metabolic.day.test.ts`). NPCs eat and drink at the same rates.

### Exertion multiplies it — about 9×

Coupled recovery (§ *Coupled recovery*) spends `RECOVERY_HYDRATION_COST = 0.7`
hydration per point of endurance, at up to `MAX_RECOVERY_PER_MIN = 2.0` — so
sustained recovery draws **1.4 %-hydration per game-minute, about 9× basal**,
and could drain a full bar in a little over a game hour at the cap. A player who
fights, hauls or treks drinks far more than one who talks and trades: consumption
follows **exertion and environment** on top of the day's basal need, which is the
physiologically honest model (you lose water sweating). Tune the exertion end for
the felt curve at the margins; the basal end is the body's day.

## Wave 2 — meal chemistry

### Inspectable nutrition data + the label

`Material` carries the real, inspectable profile: `nutrientAmounts`
(tag → mg in a kilogram) and `toxicity` reshaped to **`ToxinTag[]`**
(`{type, amount}` per SERVING — the row's `servingKg`, else a quarter liter at
its density, `MaterialApi.servingKgOf`; ⭐ a label leaves out a dose under its
condition row's `harmlessUnder`, so brined roots are not *Contains: salt-poisoning* — a list of flat objects,
default-Hydrator round-trip like `composition`). The label prints what is in the
piece or the vessel in front of you: an egg's six grams of protein. The **render** is `NutritionLabelMixin`
(`lib/metabolism/NutritionLabel.ts`) — an **opt-in consumable affordance**
that appends the label to the host's long description via the
`markupAugmenter` seam (the same mechanism bulk puddles and detail-keys
use). It is **not** a `look`-controller special-case: a label belongs on
things that carry packaging, not on every visible object, and reads only
the item's `Material` (viewer-blind).

### Toxin burdens

A toxin is a **named type** with a **sparse per-body burden scalar**
(`toxinBurdens`, created on first exposure, never widened). A burden is
**not a `Reserve`** — it accumulates unbounded above a threshold
(dose-response), where a Reserve clamps and fires one floor event. The
flow:

- **Ingest** — a `ToxinTag` adds its dose to `digestionPools[type]` like
  any tag (un-absorbed dose is what `vomit` can still dump).
  ⭐ For a BLEND the dose is its parts' servings in the host it was
  drunk or eaten from (ceramics re-plan R1-D1): the payload's `makeup` is
  mass fractions, a part's servings are `fraction × hostKg / servingKg`
  (`MaterialApi.servingsOf`), and `ingest(…, hostKg)` is handed the mass
  of the whole glass or loaf before the draw — so a full martini gives 26
  a sip and a half-drunk one 13. No host named, the swallow is its own.
- **Absorption** — the reconcile drains the pool into the burden at the
  toxin's `absorptionRate`: `burden += absorbed × potency / bodyMass`
  (the store-raw alcohol exception below).
- **Clearance** — `burden -= clearanceRate × stepMin`, floored at 0,
  entry deleted at 0.
- **Condition** — each toxin maps to **one banded `Condition`** whose
  severity reads the burden (or BAC) live against the seed-authored
  `bands`; cleared when the level falls below the lowest band. No
  per-band spawn/clear churn.

⭐ **`ToxinTag.labileAtK` — the selective kill.** A dose may declare the
temperature at which a WORKING destroys it (a raw bean's lectin). It rides
the tag the food authors rather than the `Condition` seed, because
lability is a fact about the *substance*: the cook needs to know at what
temperature, while nothing about the body's response changes. Crafting
drops labile doses whose temperature the working actually reached.

⚠ **Three things deliberately author none and honestly survive the pot:**
alcohol; the ptomaine a spoiled input already grew (heat stops the growth,
it does not un-poison what the growth produced — **cooking spoiled food
does not make it safe**); and everything nobody has thought about, because
absence is the safe default. See [spoilage.md](./spoilage.md).

⚠⚠ `Material.setToxicity` rebuilds each entry field by field rather than
spreading it, so a new `ToxinTag` field must be added THERE too or it is
silently dropped at the setter — which is exactly what happened to
`labileAtK` on its first run, with nothing anywhere saying why.

The per-body rate params (`ToxinBehavior`: absorption / clearance /
potency / bands / storeRaw) live on the toxin's **`Condition` seed**
(`Condition.toxinBehavior`), resolved by `<TemplatePathPrefixes.metabolismCondition><type>`
— authored content, not a code table. The toxin types
(`ToxinTag`/`ToxinBand`/`ToxinBehavior` + the Widmark helper) live in
`Metabolic.ts` (types on the owning mixin module, not a standalone file).
v1 ships acute content: alcohol, ptomaine (spoiled food), venom, and lead
(wired, chronic content deferred).

⭐ **Ptomaine is no longer authored per row.** Since the cooking build the
dose is DERIVED from a food's own microbial load at the moment it is
swallowed, on a curve rather than a step, and folded into the ingest
payload at the read — see [spoilage.md](./spoilage.md) § The ingest reach.
The shipped `spoiled-ration` keeps its authored dose as a head start; it
also now grows.

### ⭐⭐ `exposeToPathogens` — where an infection starts

`ingest` is the ONE place food becomes body — every route reaches it (the
discrete arm of `eat`, the dish arm, `drink`, `sip`) — so it is where the
pathogen loads riding a `BulkPayload` become a thing happening inside
somebody. See [spoilage.md](./spoilage.md) for the food side and
[vitals.md](./vitals.md) for what happens next.

Two arms, and only one of them needs anything here:

- **`infect`** — at or above the organism's `infectiousDose`, the
  population is handed to the body as an `AfflictionRecord` carrying a
  live `pathogenLoad`, incubating until `symptomsAt`. A second bad meal
  makes the illness worse rather than starting a second one.
- **`intoxicate`** — nothing to do. The poison was made in the FOOD before
  you picked it up and has already ridden in through the toxin loop above.
  *Killing the population does not unmake it*, which is exactly why
  cooking is not a universal answer.

⚠ A load under the `infectiousDose` does nothing at all. That is not
leniency — it is the difference between "there are some on it" and "you
have eaten enough of them", and it is what makes cooking-and-eating-
promptly a real answer rather than a hope.

⭐ **And the record names the cook.** When the payload carries a `maker`
that is not the eater, an accountability `harm` row is appended (the
trap's producer shape, verbatim). Eating your own risky food is a private
gamble; putting it in front of a paying customer is a choice about
another person, and the ledger is what makes the two different acts.

### `introduceToxin` — the bloodstream seam (past digestion)

`introduceToxin(type, amount)` injects a toxin dose **directly onto the
body burden, bypassing the digestion pool + absorption curve** — the
bloodstream path a poisoned dart or needle uses. Unlike `ingest` (which
fills a pool that the reconcile then drains into the burden at an
`absorptionRate`), the resolved dose lands on the burden immediately; the
banded `Condition` then reads live off the burden (reconcile-on-read),
exactly as an eaten toxin's does. It is *how the dose arrives*, not a new
toxin model. First consumer: a hazard's `delivery.toxin` (a step-dart) —
see [hazard.md](./hazard.md).

### Alcohol / BAC exemplar

The `alcohol` burden is the **store-raw exception**: it stores ethanol
mass (grams) directly, and `getBAC(): Quantity<'g/dL'>` derives BAC via
Widmark — `grams / (bodyMass_kg × r) / 10`, with `r` from
`SexedMixin.getSex()`. A single banded `intoxicated` `Condition` reads
`getBAC()` live against the **`'bac'` tag-scale** (sober → tipsy → drunk →
very-drunk → incapacitated → life-threatening) — drunk and acute
alcohol-poisoning are bands of the **one axis** (the dose makes the
poison). Clearance is **zero-order** (linear BAC fall). The only thing
distinguishing an intoxicant from a pure poison is whether the band map
has a pleasant low rung.

⭐ **A drink's `alcohol` amount is grams of ethanol per serving, by
strength** (idea-rows F1): `dose = serving volume × ABV × 789 g/L`, the
serving volume being `servingKg / ρ`. Every 40% spirit doses alike, about
19 g a 60 ml dram. ⚠ Before the build whisky, brandy, grappa and the
new-makes carried their strength **percent** as grams (whisky 40 a dram,
twice gin's 19), and a 2 ml dash of bitters carried 22 g; neutral spirit's
serving is a 30 ml dram (22 g at 95%). Recipes measure by volume and were
unaffected. The four washes still carry their percent as grams — recorded
in row-composition-slate for the next pass.

### `vomit` + antidote

`vomit` (`cmd/bulk/vomit.yaml`) flushes the **un-absorbed** pools +
sub-volumes; absorbed state (filled reserves, accumulated burdens) stays.
That asymmetry IS the purge mechanic — inducing it early caps further
absorption (caps drunkenness), late doesn't. The **involuntary** path is
not the verb: the reconcile calls `MetabolicMixin.vomit()` directly on
crossing a toxin's top (acute) band while un-absorbed dose remains, so it
fires on an incapacitated body.

**Antidote = accelerated clearance** — `applyAntidote(toxinType)` crashes
the burden in one shot (far faster than natural clearance), so the banded
condition clears on the next reconcile. It is the minimal consumer of the
vitals `ResolutionSpec` treatment seam (the toxin conditions author
`resolution.by`); no treatment verb is required by this build.

⭐ **`dose` asks the body, and the substance decides**
(`Metabolic.dosePlanFor(by, remedy, prescriptions)`, controller-liquidity
W7c): an `antidote:<toxin>` tag on the vial's matter crashes each matching
burden; an `active` tag is introduced as a burden — a controlled active
(its Condition row's `prescriptionOnly`) only by a `competent` medic or
against a `Prescription` for THIS body. A closed `DoseRefusal`
(`no-remedy` · `empty-vial` · `nothing-to-counter` · `wrong-patient` ·
`not-licensed`) is what the verb words; the plan is instant
(`durationMs: 0`) and spends the dose at completion.

## Analgesia and drink (the pain build)

`analgesia` is a read: `Vitals.analgesiaRelief()` — the strongest `relief`
in force, an entry with `atStage` counting only at/above it — scales the
felt pain and a conscious patient's strain on the table. Willow tea is 0.6;
`alcohol.yaml`'s bands 2 · 3 · 4 carry 0.3 · 0.5 · 0.7. See
[harm.md § Pain](./harm.md).

## Deliberately not modeled

**Waste is no longer in this list** (the sanitation build, 2026-12): a
body's output is `EliminationMixin`'s, outer of this one — the bladder
fills from the kidney's share of the water and from diuretics, the bowel
from what digestion leaves behind (fiber is derived), and `relieve` empties
them into a sink: a toilet that flushes down its premises' drain, a vessel,
or the floor. Where the waste goes, and who keeps the place it goes, is the
lesson; the act itself is one short verb. Food mass is still consumed
*into the abstraction* otherwise: it becomes satiation/hydration and the
residue, and never tracks as body mass. See [sanitation.md](./sanitation.md)
and [water-supply.md](./water-supply.md).

## Units

`lib/quantity.ts` gained `mg` (sub-gram mass; `mg ↔ g` converter — toxin /
nutrient amounts + absorbed-dose math) and `g/dL` (blood-alcohol
concentration), which carries the `'bac'` drunk-ladder scale (registered
in-file after the class). Energy reserves stay `%`; `kcal` is deferred.
See [quantities.md](./quantities.md).

## The slow stocks (nutrition-and-fitness W0)

Five more biological reserves ride the slice, steps 6–9 after
`partitionFlesh`: `lean` (muscle — exact-exponential relaxation toward
its seed over `body.leanDetrainDays`, catabolised while satiation sits at
the deficit line; the GAIN is `ExertingMixin`'s), `wind` and
`alcohol-tolerance` (half-life decay, `body.windHalfLifeDays` /
`body.toleranceHalfLifeDays`; tolerance is fed in `absorbToxin` for
alcohol), `vitamin-c` (linear drain, full to empty over
`body.vitaminCDrainDays`; floor effect `scurvy` off the shipped cascade)
and `protein` (now a real reserve the `protein` tag fills — the route
table's `reserve` is an open string — with a basal turnover). Each step
is a no-op on a host lacking its reserve, and each rides THIS clock, so
the linkdead freeze (and, for a player, the night that bills an absence)
holds for all of them for free. Every rate is a per-read `dial()` under
`body.*` (`platform/content/settings/body/body.yaml`); `METABOLIC_DEFAULTS`
is untouched. ⚠ `Vitals.getConditionBand` counts a floored reserve only
when it HAS a `floorEffect` — `wind` and tolerance are seeded empty.

### ⭐ Salt

`salt` (food-and-drink D63): a person's sweat takes it (`body.sweatSaltPerL` points a liter, by the heat the sweat carried off),
and food puts it back by how salty it tastes, which is the salt in it: no row says it twice. A body short of it keeps less of
the water it takes in, half with none, and the rest runs through. Its route is a `trace`: it fills no stomach. No floor effect,
no word, no gauge; somebody who has worked all day in the heat finds broth does more for them than water. ⚠ Animals carry the
stock and spend none.

## Inert seams (wired, no driver here)

- **spo2 read** (respiration): `spo2Throttle()` reads `getVitalSign('spo2')`
  and returns 1.0 — lights up when respiration drives spo2.
- **Protein → healing**: routed into an inert pool that drains nowhere.
- **Wired nutrient deficiencies** (scurvy): a deficiency *is* just a
  `Reserve` (the substrate supports it); deferred to a documented seam —
  wire one when a real consumer appears. The education survives in the
  inspectable food data.

## Files

- `lib/metabolism/Metabolic.ts` — the mixin: buffer, reconcile, recovery,
  cascade, toxin burdens, BAC, `vomit`, antidote, dials + toxin types.
- `lib/metabolism/NutritionLabel.ts` — the opt-in consumable label mixin.
- `lib/slot/Postured.ts` — `restQuality` on the posture-bearing host.
- `lib/command/validators/requiresConscious.ts`,
  `lib/command/validators/mustBeEdible.ts`.
- `platform/idea/cmd/bulk/{Eat,Vomit}Controller.ts` + `cmd/bulk/{eat,vomit}.yaml`.
- `seeds/lib/metabolism/conditions/*.yaml` (cascade + toxin conditions),
  `seeds/lib/material/{food,drink}/*.yaml` (toxic + alcoholic materials).

---

## History — the whiskey build (2026-10-04)

**A third toxin shape: `BulkPayload.dissolvedToxins`** (declared from
`lib/metabolism/DissolvedToxins.ts`). The roster had two and neither could
say what a badly-cut spirit is: `Material.toxicity` is per-serving and per
*substance* (every bottle of whiskey is equally alcoholic, because that is
what whiskey IS), and `formedToxins` is per-instance but still per-serving
and deliberately never blends (a ptomaine dose is a dose).

A cut's methanol is **mg per litre of this matter**, so it blends by
volume on every pour and the dose is `amount × litres`. ⭐ That one
multiplication is the whole distinction, and it is why a badly-cut bottle
hurts the person who finishes it and not the person who tastes it.
`DissolvedToxins` holds the arithmetic (the `Freshness`/`Contamination`
value-class shape); `toxicityOf` is untouched.

⭐ **A second producer of it: the vessel's own inside face** (ceramics W1,
M7). A lead-glazed crock leaches lead into what it holds, at the glaze's
`mgPerLPerDay` (against vinegar) × the contents' acid attack (from their
pH, `Material.acidAttack`) × the days, into this same
per-litre field (the wall's exchange, `Faced.exchangeWith`; see [faces.md](./faces.md) § The wall's exchange).
Vinegar takes it up and water does not, and the ingest doses it with no new
code. ⚠ Silently: no `look`, `smell` or `taste` reports it.

**`toxinMakers`** — persistent runtime state: who made the doses this
body is still carrying, per toxin type. Recorded at ingest for the two
**per-instance** shapes only. ⭐⭐ A Material's own authored toxicity
records nobody: the ledger names the maker for what the *making* put in
it, never for what the thing *is*, so a bartender is not a poisoner for
every drunk patron. Cleared with the burden.

**One harm function, two moments.** `noteMealAccountability` and the new
`noteToxinAccountability` both delegate to `noteConsumptionHarm(maker,
sessionIdFor)`. The pathogen arm fires at the infection as it always did;
the toxin arm fires at the **first band crossing**, because attributing at
the swallow would name a maker for the trace congeners in every honest
bottle in the realm. ⭐ Side effect accepted with it: the shipped
staph/botulinum `intoxicate` arm is attributed now. It never was.

**`Condition/metabolism/methanol.yaml`** — the first toxin on the roster
that is a *decision* rather than an accident. Slow in and slow out, so the
illness arrives after the drunkenness has worn off; bands calibrated
against one sentence (*a well-cut bottle harms nobody however much of it
they drink*), with the arithmetic asserted in
`world/__tests__/fermentation-distilling.test.ts`.

---

## ⭐⭐ Aroma, taste and the palate

`lib/metabolism/DissolvedAromatics.ts` is the **sibling** of `DissolvedToxins`, and the
distinction is the routing: a dissolved toxin routes to a body's burden at the ingest; a
dissolved aromatic routes to a **nose**. A row authors a **word and a number**; the
sentence is derived. The words are `aroma` documents ([senses.md](./senses.md#one-smell-source-air-nose)),
and the ladder is logarithmic because real concentrations sit three to four orders of
magnitude above threshold (a firmly peated malt's hearts are **3,750×**), which is also
the honest shape: odor perception is compressive.

**Tastes have strengths.** `Material.tastes` carries the five closed tastes in g/kg, and
`TASTE_THRESHOLDS` sets each one's threshold: the closed list is physiology. A blend's
amount is its parts' amounts by mass fraction (`TasteModality.flavorOf`), so a pinch of
salt reads barely, brine overpoweringly, and a little bitter cuts through a lot of sugar
with no rule written for it. The ladder is its own, `1 · 3 · 10 · 30 · 100`, because taste
runs close to linear where smell is compressive. A payload's `salinityPpt` outranks the
row, so a well going salty can be tasted.

**What a mouth feels is a list any pack extends.** Heat, cool, dryness and fizz are neither tastes nor smells, so each is
a `sensation` document (`content/sensations/<word>.yaml`, named by path, served by `SensationCatalogue` as
`PerceptionApi.sensations()`): a threshold, a curve, and the words it is said in at each strength, unsaid below the first.
⭐ Any food's row may say which it brings, in g/kg (`EdibilityMixin.sensations`), and most say nothing, which is an answer
and no gap (`lint:material-classes`). ⭐ Two are never authored: alcohol's `burn` is worked out from the dose and fat's `rich`
from the nutrient amounts (`BlendLabel.notes`), so no row says either twice. Two more are the food's own temperature:
`scalding` from `eating.scaldingK` and `stone-cold` under `eating.stoneColdK`, only of a dish whose recipe serves it hot
(`Recipe.isServedHot`: a plate worked over a fire, unless the row says `servedHot: false`; anything else that says
`true`). A row with `habituates: true` (chili's heat) is felt at `strength / (1 + 0.05 × times had)`. Liking reads them all
with the tastes. A mouth names the four strongest things in a mouthful and leaves out a trace beside three plainer ones
(`Savor.tastePhrases`); what goes unsaid still counts in the liking and is still learned.

**A burnt tongue** (`Condition/metabolism/burnt-tongue`) reads nothing: `taste`, `eat` and `drink` say *Your tongue is too
sore to taste much.*, nothing is relished or learned, and nothing warns of rot either. `Palate.scaldTongue(food)` lays it
on for food at `eating.scaldingK` or over, for `eating.soreTongueS` (30 game minutes).

A first mouthful after a restart may name things nobody has loaded, so `taste`, `eat` and `drink` all await
`Palate.settleMouthful(food)` first.

**Tasting is contact and has a cost.** `PalateMixin.taste` takes a real mouthful, on the
same path as eating: a sip out of a vessel, a bite off edible matter, or a lick of a solid
that would do something (`mustBeTastable`). A dose scales by the mouthful, and a caustic
burns (`routeIntake`'s corrosive leg, for every mouth, at `body.head` until mouths are real
anatomy; it ignores coverings, because it is already inside).

**Liking is one read for all three kinds of bad,** on the body and never on the food:
universally gross from the curve, personally gross from your own offset, badly made as the
same curve past its peak. It is `PalateMixin.liking`: per note a curve (a hump for a
pleasant word, monotonic for a repellent one), plus a born offset, plus exposure up to 0.3;
then hunger; then two caps at −0.6, for a repellent note at 300 OU or more and for an
aversion whose symptoms have arrived. ⭐ And past its peak **salt** caps the whole at its own curve (`spoils`): a good stew and
a hungry mouth do not make up for a cup of salt, as sugar does for lime.

⭐ **Blandness is in the curve.** A pleasant mouthful is worth its liking times how much there is to it: the strengths of
its notes added up, against four (`FULL_FLAVOR`). A loaf and a broth have it, hardtack has about half, plain rice a third.
It takes nothing off a bad food, and water, with no notes at all, stays indifferent.

**Born, raised and lived.** What a body is born making of a note is inherited as its height is (`bornOffset(locus, deviation)`, an
[`Inheritance`](./race.md) of an `OffsetSpec`): a locus per note, `taste:salty`, `liking:<a taste, an aroma, a dish>`, `nose:<an aroma>`,
seeded on `bornKey()` and stored nowhere. Half of it is the parents' (a kind's `taste.heritability` says otherwise), so two who love a
thing have children who mostly do and none is a copy. ⭐ Parents' tastes are asked by the note (`BodyHeritage.offsets(locus)`), never listed
beside their sizes: there is no end of notes. Nobody's parents are recorded yet, and until they are both are drawn from the body's own key. The other two are memory, read the same way:

| | field | learned | fades by half in | worth |
|---|---|---|---|---|
| lived | `exposures` | every mouthful: each taste, sensation and plain smell, and the dish (`dish:<key>`), each at most once a game hour | 28 game days | up to 0.3 |
| raised | `childhood` | once, by `raiseIn` ([culture.md](./culture.md)) | a game year | up to 0.3 beside it |

A dish's key is its recipe's word, else its material's path (`dishOf`). Beside the habit a dish has **palling**: each
helping past the second, one after another, takes 0.15 off it, to 0.45, and half of a run is forgotten in eight game
hours, so five in a row is plainly worse and the next day it is good. A bland helping counts for less, a sip or a `taste`
for nothing. `rememberFondly(dish)` counts it once more (a meal in company). A row's `favorites:` are worth 0.3.

`expectedLiking(dish, flavor?)` is what somebody expects before a mouthful: what they made of it last time, else what its
flavor says where that can be read (a loaf on a counter), else a hunch seeded on who they are. It ranks, for the one
choosing. ⛔ Nobody is ever told their own tastes or anybody else's.

**Who keeps it.** A player's and a kept animal's palate rides their own record. ⭐ An authored person has none, and none is kept for them
(R27): what they learn lasts until a restart, and the row makes them again as born, raised and authored. The childhood is seeded afresh
at each mint at the strength it had the first day, neither faded by the time the world has been up nor added to, so a grown person is as
far from home as their row says; a usual drink is `favorites`. At most 64 things lived, 48 of childhood, 32 aversions.

⚠ **Liking stops at a read.** `eat` says how it went down and feeds you either way. A mind takes an afterglow from it
([mind.md](./mind.md)), and an NPC chooses by it ([behavior.md](./behavior.md)).


## The mind (mind build, 2026-12)

`CoupledConsumer` gained `throttle?` — a consumer's own rate, multiplied beside the body-wide throttles. Equanimity
([mind.md](./mind.md)) rides the chain as a third consumer with no fuel cost and the mind's throttle (hunger, pain,
cold, filth, a drunk night); mana's consumer carries the mind's mana factor. Endurance's gain is unchanged. The
mouthful is the palate's: `Palate.takeMouthful(food)` is the one read `eat` and `drink` take (it replaced
`Eating.readBeforeEating`), and `drink` now words the liking as `eat` does; a mind takes an afterglow from a liked one
and relief from each swallow of ethanol (`routeIntake`), tapered by the blood alcohol the dose brings it to.

## Lead arrives (paint build, 2026-10-31)

Every lead dose and leach in the shipped rows named the Condition
(`lead-poisoning`) where `resolveToxinBehavior` looks up the toxin TYPE
(`lead`), so every lead dose was dropped. The rows now say `lead`; the
Condition gains a colic band at a burden of two before the acute one.
Grinding a lead stock and brushing lead paint dose the body.
