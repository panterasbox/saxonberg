# Food and drink — implementation plan

Executes [food-and-drink-requirements](../requirements/food-and-drink-requirements.md) (draft of 2026-12-25; the
⟡ items there are unread by the owner). **Kind:** feature. **Lead end:** kernel; first consumers are Dave's Bar's menu,
the lounge's pizza, and the testbed's cookhouse, café and house kitchen. It makes a dish one record read by every
sense and system, lets heat change flavor by physics, widens the recipe grammar, closes the supply chains behind a
producer gate, gives every person a palate that is born, raised and lived, makes a sit-down meal an engagement, and
builds the lounge's kitchen, cushioned floor and free pizza. Seeding slate:
[food-and-drink-slate](../slates/trades/food-and-drink-slate.md) (Part 9 is the reuse ledger accounted for below).

Paths: `S` = `packages/server/src/mud`, `C` = `packages/content`, `P` = `C/platform/content/platform`. Line numbers
are this branch (`72f863cec3`, master `1baae2c87f` + 3 docs commits) and approximate.

> ✅ **Ruled by the owner, 2026-12-25** (*"sure this is all fine"*): every recommendation in *Product gaps* and *Host flags* stands,
> **except**: **G2, G3** are dissolved, because nobody orders pizza (Stew brings it; requirements R17); **G6** is reversed, a portion can
> be carried (`get slice from pizza`, D69); **G12** is kept, *tasting flight*, four small pours, 3 zorkmids (D70). Added: food eaten in
> company is remembered fondly (R18, D71). `/build` may start.

## Product gaps (for the owner) — P16

Things a person would perceive that the requirements' surface does not settle, or where the requirements contradict
a ruling or the code. A recommendation follows each; the lens or ruling behind it is named.

| # | gap | recommendation |
|---|---|---|
| **G1** | ⚠ **The requirements contradict a same-day ruling.** R12 and lens 3b say Stew's cook seat *"has a place a player can take"* / *"an opening beside it"*. The front-page build's D82 (owner, 2026-12-25: *"no bartender gig either … I just don't want any of the NPCs leaving the lounge area"*) rules **every seat at Dave's Bar is held by its NPC staff; no seat has a player opening**, and cut the cleaner seat to headcount 1. | **Settled by that ruling; the requirements are corrected.** The cook seat ships with headcount 1, held by Stew, no opening. (The later, explicit ruling wins; lens 6 still holds: two real jobs.) |
| **G2** | **How `order` reaches a lounge room.** `order` needs a price board in reach (`OrderController.ts:83` prints *There's nowhere to order from here.* otherwise) and no lounge room has one; the requirements' lounge description lists no menu. | No new visible object. A lounge room cites its kitchen and `order` / `menu` resolve the kitchen's menu through the room (D40). Consequence to accept: `menu` typed in a lounge room answers *On the menu: red pizza*. (R7: predictable from `help order`; lens 3a.) |
| **G3** | **Stew's reply when he is not in your room.** The transcript prints *"One pizza," Stew says…* unconditionally, and the call rule today reaches nobody outside the orderer's room (`presentFulfillers`, `CraftingLogic.ts:364`). | Ship the approved line word for word to the orderer's room in both cases; when Stew is elsewhere it is delivered as his line with no added words. The alternative (a different line when he is away) needs words the owner writes. (B5.) |
| **G4** | **Starting other work with your hands mid-meal** (`pour`, `knead`, `offer`, a craft step). The requirements list what ends a meal; this is not on the list. | It ends the meal with the approved *You leave the rest of the soup.* and the new work starts; nothing is refused. `drink`, `sip`, `season`, talking and emotes do not end it. (R9: impose nothing; lens 7.) |
| **G5** | **A whole food that is not cut.** The surface words `eat` only for a cut pizza (*a slice*). What does `eat pizza` say and take on an uncut one? | Eating takes one portion either way and uses the same words; `cut` only decides whether the portions are neat (R8: a knife helps and never gates). An uncut or knifeless pie reads *ragged* on `look`. |
| **G6** | **Carrying one portion away.** `cut` divides a whole in place (the inspection card *shows its slices*); nothing on the sheet takes a single slice or wedge out as an object. Today `split wheel` mints a wedge you can carry. | Not in this build: you carry the whole, a recipe that wants *one cheese* draws a wedge from a cut wheel by itself (D31), and the shipped `wedge` row stays a shop good. Loss to accept: a player can no longer mint a loose wedge by hand. If the owner wants it, the natural word is `get slice from pizza`. |
| **G7** | **Portion counts not given.** Pizza is eight and the wheel ships at eight; loaf, flatbread, pie, cake, roast are unstated. | Rows: loaf 8 *slices*, flatbread 4 *pieces*, apple pie 6 *slices*, birthday cake 8 *slices*, honey cake 8, roast 4 *pieces*, a batch of cookies 12 *cookies*. All are row values an author changes. |
| **G8** | **`offer` to a person: how long is silence, and how an NPC answers.** The transcript has *Iffy doesn't take it.* for no answer but no duration; an NPC cannot read a prompt. | Silence is 30 real seconds. An NPC answers at once: it takes it when it is hungry or expects to like it, and it has not declared that food; otherwise *shakes their head*. (Lens 3a; R5 needs NPCs to be feedable.) |
| **G9** | **The burnt tongue's size.** Lines exist; the threshold and how long it lasts do not. | Food at or above 345 K (72 °C) eaten with `--quick` or standing; the tongue is sore for 30 game minutes (about 7 real), during which taste lines are replaced by the approved *Your tongue is too sore to taste much.* Both are settings an author may change (grain). |
| **G10** | **The middling night's range.** R16 gives the words; the number that separates *badly* from *all right* decides which shipped surfaces change words. | `sleep.fairNight` 1.3: cushions, bedroll, straw and tub (1.4) read *You slept all right.*; an armchair or beside a campfire (1.2) and the bare ground (1.0) still read *badly*; 1.5 and up is *well*, unchanged. |
| **G11** | **Salt after sweat** (drive step 31) has no words. | No new line and no gauge: a body short of salt gets less from plain water, so the shipped thirst words clear more slowly, and salted food or broth clears them at the usual rate. (Lens 1; no-gauge reading rules.) |
| **G12** | **The tasting flight.** R10 and drive step 19 lean on *the bar's tasting flight*; it is in neither the command sheet nor *Names*, and has no price or contents. | The owner names it or drops it. If dropped, step 19 runs by `taste` on three ordered drinks and nothing new is sold. If kept, it is one menu row (four 15 ml pours, the house's choice) and needs a name and a price from the owner. |
| **G13** | **A pie over a restart.** Step 36 wants *a half-eaten pie* and *a laid table* back. Lounge rooms are budded clones that keep nothing (`S/world/lounge/place/Lounge.ts`), and a kept room says so on `look` (*Kept: …*, front-page D52). | Lounge rooms stay unkept: a restart clears lounge pies and Stew bakes again. Step 36 is driven in the testbed cookhouse (a kept hall) and at the bar. |
| **G14** | **Free water in "the lounge".** The lounge room has no water fixture; the bar has the tap and the restroom has basins. | Nothing new: *the lounge* is the venue. If the owner wants water in the room itself it is a new object in the approved description. |
| **G15** | **Born taste loci.** The slate's [LEAN] named lactase and alcohol flush; both would make a food or drink sit badly with some people, which R2 rules out for allergies and the surface never mentions. | Not built. Born tastes stay per-note offsets (as shipped), now drawn through the implicit-parents blend so lineage can fill them (D52). |
| **G16** | **The kitchen's prose and the names of its fixtures** are not in the requirements (the lounge room's are, verbatim). daves-bar-slate § *The kitchen* names a mana oven, a prep counter, a bin and a barred back door. | The build writes the kitchen's description and uses those four names; the owner reads them at review. Flagged because step 33 asserts them. |

**Believed wrong in the requirements** (beyond G1): (a) *"sweep-2 changes how NPC state is kept; this build reuses
it"* — the sweep-2 plan contains no such change (grepped `NPC`, `Cast`, `snapshot`, `hydrationSource`: only the
`isHeldAbsent` hook and the dormancy predicate); its *kept collections* are in-memory indexes. This plan uses the
shipped `hydrationSource` seam instead (D56). (b) *"`order pizza` … by the bar's shipped call rule"* — the shipped
rule cannot reach another room (G3, D40). (c) *"Stew for `eat`: You can't eat. (shipped)"* — `EatController.ts:42`
prints that only for a body that does not compose `EatingMixin`; Stew is a `Cast` and composes it. What he is told
today was not run (W0 probe 6). (d) The scope line lists pack `species-and-names`; the only change there is a `salt`
reserve seed and sweat on the hominid kind (D63) — confirm that is what was meant.

## Host flags (for the owner) — P2

| # | member | host | who answers yes | alternative |
|---|---|---|---|---|
| **H1** | *Dissolved at the lead's review.* `declines` and its three methods live on `DietaryMixin`, composed by `Character` (every person: player, `Cast`, `Extra`), not on `EatingMixin`/`Creature`, where two thirds of the rows would have carried an empty list. | — | every host means it | — ⛔ **Removed (R38, 2026-12-29).** |
| **H2** | `childhood` + `seedChildhood` (the raised palate) | `PalateMixin` on `Creature` | players and a `Cast` with `upbringing:` (today: the lounge staff); never an `Extra`, an animal or a construct | none better: liking reads it beside `exposures`, which lives here |
| **H3** | `changes` on a makeup entry (what heat did to one ingredient) | `CompositionEntry`, read by every `CompositionMixin` host and pool | food only: `Provision` family and food pools; `Casting`, `Brick`, `Alloyed`, `Ash`, `Clay`, glass never write it (8 composer classes, 1 answers) | a parallel map on `Provision` and on the payload — two records, which the owner asked not to have |
| **H4** | the `posture-changed` hook in `Posed.setPosture` | `PosedMixin` on `Creature` | only a body with an engagement that opted in (a meal); every other posture change runs one loop over at most four engagements | override `setPosture` in `EatingMixin` — a same-name member on two mixins of one class (`lint:mixin-shadows`) |
| **H5** | the `salt` reserve | species rows that sweat (the hominid kind) | every person; no animal row seeds it in this build, so stock and pets are unchanged | none |

## Grounding

Every fact below was opened this cycle. Three read-only survey agents produced the wide censuses (their file:line
findings were spot-checked where a decision rests on them); what was not opened is under *Risks & opens*.

### The hand-checked facts, re-opened

| fact | verdict |
|---|---|
| `applyEdibleOutput` builds makeup from `matchedItems` only | ✔ `CraftingLogic.ts:2208–2214`; liquids (`matched`) are passed only to `outputMicrobialLoad` |
| `applyBulkOutput` includes both | ✔ `:1868–1889` (derived branch) |
| the authored-output branch writes no makeup | ✔ `:1745–1845`, comment *"No `composition` is set"*. ⚠ **Also true of the by-hand mint**: `mintVessel` `:3340–3351` writes only `maker` when the recipe authors `outputMaterial`. Dough forgets on both routes. |
| `TasteModality.flavorOf`: solids read `getMaterial()` only | ✔ `TasteModality.ts:50–52` |
| nutrients routed by tag presence | ✔ `Metabolic.ts:1838–1842`: `pools[tag] += route.yieldPerLitre × litres` for each tag `BlendLabel.nutrientsOf` returns (a union of tag lists). `nutrientAmounts` are read only by `NutritionLabel.ts`. |
| `eat` is one instant act; whole item destroyed; dish loses 0.4 L; first clean utensil dirtied | ✔ `Eating.ts:112–162` (`EAT_PORTION_LITRES` 0.4, `Metabolic.ts:222`). ⚠ A whole 1 kg loaf is destroyed for one 0.4 L ingest: mass is not conserved. The animal path (`Bonded.eatFood`, `Bonded.ts:865–915`) already takes `takeBite(portionKg)`. |
| Palate: `bornDraw` on identity; `heritage()` null; exposures +0.03 cap 0.3, five tastes only, never fade; words | ✔ `Palate.ts:141, 161–175, 231–257, 381–388, 414–420`. `recordExposure(savor.tastes)` passes tastes only. ⚠ **A second reader of `heritage()` exists**: `S/lib/perception/Olfactory.ts:120`. |
| NPC exposures die at restart | ✔ `Cast` does not compose `PersistableMixin` (composers: `Avatar`, `KeptAnimal`, `DraftAnimal`, places, stores, `Ship`) |
| `NPC.chooseFood`: dearest bread or food under 25 % of balance | ✔ `NPC.ts:1060–1084`; callers `:586` (`seeTo`) and `:1020` (`answerFor`); only the `fends` brain calls `seeTo` |
| `Persona.raiseIn` is the one creation-time reader of culture | ✔ `Persona.ts:500–528`; `lint:no-degree` allowlists readers by name (culture.md § *The gates*) |
| `steep-barley`'s barley slot lacks `kind: item` | ✔ it states `count: 1` with no `kind`, so it reads as a bulk slot with no measure; the only barley good is a discrete `SeedCrop` |
| `simple-syrup` has no `outputMaterial` | ✔ and a derived blend is excluded as an input altogether (`collectCandidate`, `CraftingLogic.ts:729–753`: a crafted vessel holding the generic blend or cooked base is a *glass*, never stock) |
| verb views; `season`, `arrange`, `diet` free | ✔ no view states those verbs (grep `^verbs: \[(season|arrange|diet)\]` over `C`: nothing). `offer.yaml` requires `BondedMixin` on the recipient. `cancel.yaml` takes a `type` string. |
| dirty river doses the drinker, boiling purifies | not re-opened; requirements and slate both record it as verified at watershed.md § *Drawing at a shore* |
| sleep verdict | ✔ `Character.ts:434–479`: two outcomes, `sleep.goodNight` 1.5 (`C/platform/content/settings/body/body.yaml:222`). Bedroll and straw author `restQuality: 1.4`. No floor row authors one. |
| lounge rows | ⚠ **path wrong in the brief**: the business row is `C/panterasbox-lounge/content/world/lounge/idea/business.yaml`; Stew is `…/agent/stew.yaml` |
| testbed venues | ✔ cookhouse is a `PersistentHall` with an `Oven` (500 K) and one `cook-pot`; ⚠ the café (`city/market/cafe.yaml`) has **no `props:`** — urn, counter, tables and chairs are prose only |
| tropes and beats | ✔ `BEAT_VOCABULARY_VERSION = 3` (`S/lib/narrative/Beat.ts:27`); `the-bad-meal.yaml` ships |

### What a dish is, today

- **Two carriers already hold nearly the whole record.** A pool: `BulkPayload` (`S/lib/bulk/Bulkable.ts:153`),
  extended by declaration merging from 19 modules — `makeup` (`lib/material/Composition.ts:51`), `maker` · `grade` ·
  `craftedAt` (`lib/craft/Crafted.ts:49`), `cookedAtK`, `dose` (`lib/thermal/ThermalDose.ts:68`), `water`
  (`Moisture.ts:181`), `freshness`, `pathogens`, `formedToxins`, `dissolvedToxins`, `dissolvedAromatics`,
  `maturedDays` · `madeFrom`, `boilHeldS`, `dissolvedSolidsKgPerL`, `pH` and `salinityPpt` (`lib/supply/WaterChemistry.ts`).
  A solid: `Provision` (`S/platform/thing/Provision.ts:75`) composes `Sampled · Crafted · Composition · Contaminable ·
  Moisture · ThermalDose · Freshness · Thermal`.
- **One method already turns a solid into the pool's shape at the mouth:** `Fresh.ingestPayload()`
  (`Freshness.ts:1050–1065`) — material shadow + rot dose + `maker` + `makeup` + pathogens. Callers: `Eating.ts:129,151`,
  `Palate.ts:277,302`, `Bonded.ts:869`, `DrinkController.ts:75`, `SipController.ts:71`. It copies `getMakeup()`, not
  `effectiveMakeup()`, and carries no dose, water state, grade or aromatics.
- **Readers of the makeup** (full list in the consumer census): `BlendLabel` (`nutrientsOf`, `amountsOf`, `tagsOf`,
  `isEdible`, `toxicityOf`), `TasteModality.flavorOf` (pools only), `SmellModality.addInterior` (`:353`),
  `Metabolic.corrosivesIn` (`:1897`), `Elimination.ts:497`, `Palate.detailsOf` (`:336`), `NutritionLabel.ts:131`.
- **Fold sites:** `MaterialApi.foldMakeup` (`api/material.ts:588`), `BulkableLogic.ts:156, 701, 1207` (payload merge,
  transfer, `blendComposition`), `Composition.absorbMakeup` (`:159`), `Mould.ts:1124, 1484`, `Thermal.ts:2728, 3157`
  (melt and cast), `Comminuting.ts:155, 829, 942`.
- **The maker** is written at `CraftingLogic.ts:1539, 1840`, `Comminuting.ts:948`, `Mould.ts:1127`,
  `Fractionating.ts:847`, `Freshness.ts:1055`; read for harm at `Metabolic.ts:2017–2020` (`noteMealAccountability`,
  pathogen arm) and `:2048` (`noteToxinAccountability`).
- **Dish-as-ingredient is refused on purpose today** (spoilage.md § *Deliberate deferrals*: *"the cooked blend base is
  excluded from the craft gather's intermediate test, and there is a negative test that says so"*). Slot matching reads
  the Material singleton's own tags (`pickCandidate` `:960`, `pickItemInputs` `:1014`); `BlendLabel.tagsOf` exists but
  only `CraftVessel.ts:379` reads it (*fizzing*).

### Heat

- **Doneness** is `ThermalDose` (`lib/thermal/ThermalDose.ts`): `doseS += ∫10^((T−373)/33)`, `scorchS` above a ceiling,
  integrated along the host's Newton trajectory; on `Provision` via `ThermalDoseMixin` and on `BulkPayload.dose`. A
  working stamps the dose its recipe asked for (`donenessAtMint`, `CraftingLogic.ts:1255`), so every dish leaves its
  working `done`. Doneness words go to `look` and `smell` only (`DONENESS_CHANNELS`), never to taste.
- **Kinetics ships and is the mechanism this build extends.** `lib/material/Kinetics.ts`: a material row's `kinetics:`
  lists changes, each with a rate law (a dose law `{referenceK, zK, fullDoseS}` or a point curve `[kelvin, per hour]`),
  `order`, `floor`, `grade`, a `ladder` (`becomes:` a material at an extent), `words` and `senses`. `ThermalMixin`'s
  kinetic record integrates them over the good's temperature trajectory (spoilage.md § *Kinetics*; bread's `staling`
  is one). ⚠ **Solids only**: *"Next (not yet built): liquids … a field on the bulk payload, reconciled by the vessel."*
  21 material rows author `kinetics:` (clay, glazes, woods, coal, rubber, bread, dog-bread).
- **The medium cap ships:** a recipe worked through water never exceeds water's ceiling (`mediumCapK`,
  `CraftingLogic.ts:924`; `matchBuild` `:2336`). That is the whole reason boiled food cannot brown.
- Ovens reach 500 K (`C/generic-objects/content/stuff/thing/firebox/Oven.yaml`).

### Recipes and the two routes

- `Recipe` (`lib/craft/Recipe.ts`) is a value over a `recipe` document. `fromData` (`:467–553`) reads a fixed key set;
  ⚠ **unknown top-level and slot keys are silently ignored** (there is no closed-key check, which is how
  `steep-barley`'s `count` on a bulk slot shipped). `RecipeInputSlot` = `{slot, category, minGrade, kind?, measureL?,
  count?}`.
- **One-shot** (`craftImpl` `:3418`): gather → match slots (`pickCandidate`, `pickItemInputs`) → tools by capability →
  heat gate → grade → clone output → one of `applyBulkOutput` · `applyTangibleOutput` · `applyEdibleOutput` · assembled
  → stamp → consume → wear tools → evidence. `CraftRequest` carries `recipeRef`, `makerMode`, one `brand`.
- **By hand** (`mintFromBuildImpl` `:2818`): `ManualBuildMixin` contributions → `matchBuild` / `buildFit` (`:2336,
  2439`) reverse-match by proportion (tolerance 0.12, min scale 0.5; item slots counted; **no leftovers** — a
  contribution that joins no slot makes it something else) → `mintVessel` (`:3271`) or `mintWorkpiece`.
- 26 cooking, 6 baking and 26 hospitality recipes ship; every cooking recipe that needs a tool asks for `pot`, and
  `cook-pot` is the only row with that capability. No row is named pan, skillet or griddle.
- Refusals are worded by reason rows (`<root>/reasons/<code>.yaml`, `lint:reason-rows`) and by
  `lib/craft/CraftingDecline.ts` for crafting declines.

### Producers

- `lint:reachability`'s `FAUCETS` table (`packages/server/scripts/check-reachability.ts:492–542`) is the existing
  inventory of fields that mint a row; it counts a shelf's `itemTemplatePath` as a faucet. `lint:bills` arm 8 (every
  bill part is some tangible recipe's `outputTemplate`, else on a named list) is the nearest shape to a producer
  gate. `scripts/pack-roots.ts` exports `ratchet()`, `effectiveRows()`, `inheritanceIndex()` and
  `shippedDirOf('recipe')`; it has **no shared recipe reader** (`check-bills.ts` exports its own `readRecipes()`).
- Ways matter is minted, each by a row field: recipes (`outputTemplate`, `outputMaterial`, `outputResidue`,
  `volatiles`); plants (`harvestTemplatePath`, `seedTemplatePath`, `growsIntoPath`); taps on body modules
  (`parts[].produces[].yieldRow`, with `yieldShape: volume | count | mass`); butchery (`comesOffAs[].cut`); workings
  and deposits (`oreRow`, `wins`); material phase fields (`crystallizesTo`, `concentratesTo`, `castTemplate`,
  `purifiedByBoiling`, `filteredTo`, `chillsTo`); maturation profiles (`productMaterial`, `turnedMaterial`,
  `leesMaterial`); fraction schedules (`productMaterial`, `residueMaterial`, `fractions[].material`); mills
  (`products[]`); water fixtures (`interiorMaterial` on `WaterFixture`/`Well`/`Basin`); fish (cloned agents, then
  butchered). **Not producers:** `stockLines` on `/trade/shopkeeping/thing/Stock` rows (38 files, the goods-yards'
  "producer stocks" included), `Store.goodPath`, zone `stocks:`.
- Known breaks (survey, shallow `extends` fold — W1 re-derives them through `effectiveRows`): barley (bulk slot,
  discrete crop); sand (bulk slot, discrete goods only); salt in bulk slots (`salt-cure`, `salt-wheel`) made only as
  discrete crystals; `blood` for black pudding (butchery catches none); `syrup` (shelf only; house syrup is a blend);
  shelf-only: tea, coffee, cola, tonic, soda water, ginger beer, grapefruit soda, cranberry juice, aperitivo, orange
  liqueur, bitter liqueur, bitters, tequila, vodka. False tag matches to fix in passing: `saltpeter` carries `salt`;
  silkworm egg lots carry `egg`; `suet` does not carry `fat`.

### Eating, the engagement framework, NPCs

- `EatingMixin` and `PalateMixin` compose on `Creature` (`lib/creature/Creature.ts:177, 223`); `PosedMixin` is inner of
  both. `.eat(` has exactly one caller, `EatController.ts:48`; NPCs reach it through `forceCommand('eat …')`
  (`NPC.ts:589`). Animals never call it: `feeds.ts` and `OfferController` go through `Bonded.eatFood`.
- Engagements (activity.md; `api/scheduler.ts`): `DurativeActivity` or `SustainedEngagement`, four slots
  (`body · hands · attention · voice`), `ScheduledEmission` cadences and completion timers on **game time**
  (`WorldClockApi.after/every`), `replaceableBy`, `interruptibleBy`, `getHost()` for host destruction. The map on
  `EngagedMixin` (`Character`) is **runtime only**; `SchedulerApi.cancelForRestart()` ends a connected body's acts with
  `restart`. `cancel <type>` matches `Engagement.type`. Movement is not an engagement; a self-powered crossing cancels
  work engagements at one site (`LocomotionLogic.ts:794–797`). `Posed.setPosture` (`Posed.ts:233`) fires a field change
  and nothing else. No subsystem declares `posture-changed` (activity.md names it as expected).
- `offer` to an animal: `OfferController` → `offerRung` → `OfferEngagement` (`hands`, `APPROACH_MS`) → `eatFood`.
- `Stew` is a `Cast` on *Constructa sapiens* with no behaviors of his own; the cleaner seat lends him `tidies`
  (`lib/behavior/tidies.ts`, round `[south, down, up, north]`, which reaches only the host lounge room, the restroom
  and the bar). A made body runs on no food (`Organism.isMadeBody()`, read at `Metabolic.ts:1318`).
- Duties are seat data (`positions[].duties`, `lib/employment/Position.ts:231`), lent by `NPC.reconcileSeats()`
  (`NPC.ts:370`).
- `order`: `OrderController` binds a `PricedOffer` board in reach, else *There's nowhere to order from here.*;
  `CommerceMenu.orderPlanFor` (`lib/commerce/Menu.ts:128–217`) crafts at once with
  `makerMode: 'fulfilling-bartender'`; an unpriced line is served free. A menu affords `order`/`menu` only to its own
  room.
- Sign-in and sign-out show the room **nothing** today (`Avatar.applyStartLocation` teleports silently; retirement
  destructs). A returning player who left from any lounge room lands in the warren's host room.
- Every `Location` mints a floor with a `ground:1` slot, so bare `sit` works anywhere.

### The palate's neighbours

- Aromas are `aroma` documents (`C/platform/content/kinds/craft/aroma.yaml`, catalogued by `AromaCatalogue`,
  `load: per-path`; 137 rows). Tastes are a closed five in code (`TASTE_THRESHOLDS`, `TASTE_HEDONICS`,
  `lib/material/Edibility.ts`). `lib/material/Seasoning.ts` is **timber** seasoning (`isSeasoning`,
  `getSeasonedFraction`) — the word is taken.
- Persistence for a body with no record: `hydrationSource` + `hydrateFromSource`
  (`lib/persistence/PersistenceSlice.ts:27–38`), which `BeliefStoreMixin` uses so a `Cast`'s regard survives a restart
  in the `beliefs` collection (`BeliefStore.ts:660`). The belief store itself does not fit taste: `recall` drops a
  record whose referent is not a live Stuff (belief.md § *Lazy liveness-GC*).
- `holder_snapshots`, `beliefs`, `chronicles`, `disposition_events` are all `reset: wipe`.
- A culture is a `culture` document (`C/platform/content/kinds/people/culture.yaml`); `raiseIn` runs at `embody` and at
  every `Cast` mint.

### Siblings in flight

- **wearables** (build-1): `Inheritance` value class (`S/lib/species/Inheritance.ts`), `Organism.bornKey()` and
  `bodyHeritage()`, `bodyLoci` on `PhysiologyMixin`; its W1 edits `Palate.ts` and `Olfactory.ts` to seed on `bornKey()`;
  four new detected beats (vocabulary → 4); norm key `footwear`. Its C4 names `Palate.heritage()` as a second parents
  seam.
- **sweep-2** (build-4): `PlayerMixin` (`lib/connection/Player.ts`) takes `enter`, `sayArrival`,
  `announceSessionPresence`, `wakeFromAbsence`, `_nightLine`, `retireSignedOutBody` off `Avatar`; the night stays
  `Character.sleepThroughAbsence`. Its W4 (done) moved `Freshness`'s model to `MaterialApi`/`MaterialLogic`, made the
  serving a material method (`material.servingKgOf()`), and its W9 moves `ThermalDose` statics. `lint:lib-statics` is
  at 321 there with no headroom; `lint:api-gates` 1525.
- **front-page** (build-3): the bar room became `PersistentHall` (D52); `business.yaml` gained `openingOrders`, the
  duty's `shelf`/`board`/`bench`; `/world/lounge/thing/{works-board,receiving-bench}`; Market Street's greengrocer and
  grocer rows were edited; D82 (no player seats, cleaner headcount 1).

## ⭐⭐ New substrate

Every new mixin, Api member, class, hook, registry, document kind and gate. *Ledger* = the row of the slate's Part 9
it reuses or generalizes.

| # | new | kind | ledger row | P1 |
|---|---|---|---|---|
| N1 | `changes` on `CompositionEntry`; a `flavor:` clause on a `KineticSpec`; the kinetic walk over a makeup (`Kinetics`, instance methods) | generalization of two shipped things | *a dish's record* | generalizes the shipped makeup and the shipped `Kinetics`; spoilage.md already names *liquids* as kinetics' next step. No new record. |
| N2 | `sensation` document kind + `Sensation` value (`S/lib/perception/Sensation.ts`), catalogued beside aromas | document kind + value | none (R4) | *genuinely new.* Searched `C/platform/content/kinds/**`, senses.md, `Flavor.ts`, `Edibility.ts`: tastes are a closed five in code, aromas are smelled through air. A mouth sensation is neither. |
| N3 | Recipe keys `optional`, `oneOf`, `upTo`, `returns`, `stages`, `portions`, `portionNoun`, `portionKg`; a closed-key check in `Recipe.fromData` | schema growth | *a dish's record* / Part 4 | the shipped *one Document, additive fields* rule (crafting.md) |
| N4 | `PortionedMixin` (`S/lib/craft/Portioned.ts`) + class `S/platform/thing/PortionedFood.ts` | mixin + class | *slices* · *dividing food* | generalizes `Wheel`'s `wedgesPerWheel`/`wedgesLeft`, which are deleted; it answers the shipped `Cuttable` protocol, so there is no new protocol. W7 also carved `Tangible.lighten(kg)` out of `takeBite` (matter leaving by any hand) and gave `Container.canRemoveContainable` its default |
| N5 | `MealEngagement` (`S/lib/metabolism/MealEngagement.ts`) | engagement class | *stopping a meal* | one more `SustainedEngagement`; `cancel` is shipped |
| N6 | abort reason `posture-changed`, raised by `Posed.setPosture` | one registry member + one call | *stopping a meal* | activity.md lists it as a reason a subsystem would add; nothing declares it (grep `posture-changed` in `S`) |
| N7 | ~~`PalateRecord` + collection `palates`~~ | — | — | Gone (R27, cleanup item 8): an NPC's learned tastes last until a restart |
| N8 | culture field `foodways`; step 4 of `Persona.raiseIn`; `Palate.seedChildhood` | one field, one step, one method | *raised taste* | the ledger's own answer |
| ~~N9~~ | ~~`DietaryMixin` on `Character`; view `diet`~~ | — | — | removed whole (R38, 2026-12-29) |
| N10 | `place-setting` document kind + `PlaceSetting` value (`S/lib/craft/PlaceSetting.ts`, reached as `CraftingApi.placeSettings()`; it was `lib/spatial`'s until review ruling 3); view `arrange` | document kind + value + view | none (requirements) | *genuinely new.* Searched `Placement` documents (where one thing sits), `C/platform/content/kinds`, furnishing.md: nothing names a pattern of pieces. P10: a vocabulary nothing writes → a document. |
| N11 | brain `S/lib/behavior/caters.ts`; seat `cook` in `business.yaml` | brain + seat row | *ordering across rooms* | dropped with ordering. *Genuinely new* as a brain: `tidies` cleans, `restocks` buys; none carries a made dish to a room (read `S/lib/behavior`) |
| N12 | `salt` reserve; nutrient route `sodium`; sweat's salt cost | reserve + route | none (slate Part 7, *Water* 4) | two more entries on shipped tables (`Reserved.ts:79`, `NUTRIENT_ROUTING`); the `vitamin-c` precedent |
| N13 | freezing-point depression in the phase read; the `f_pH` term in the growth rate | two terms | *acidity* | physics on the record, each one read |
| N14 | `lint:producers` (`packages/server/scripts/check-producers.ts`) | gate | Part 4, *the gate* | new gate, shipped pattern (census → ratchet) |
| N15 | detected beats `share-meal`, `finish-plate`, `leave-place`; `provide` gains a second seat; four trope rows | vocabulary + rows | *house customs* / tropes table | vocabulary growth by its own rule; tropes are roster rows |
| N16 | `Palate.expectedLiking`; `Palate.likesBest`; `Patron.chooseFare` (replaces `NPC.chooseFood`); `pinch` on `EdibilityMixin`; `sensations` on `EdibilityMixin` | methods + authored fields | *liking* | each on the object whose state answers |
| N17 | `CraftingApi.season(request)` | one Api static | *seasoning to taste* | `craft`/`mintFromBuild` are the precedent: a request object, the maker from the act |
| N32 | `Pinch` (`S/lib/craft/Pinch.ts`); `Ingredient.pinch()`; `steepIn` on `Freshness` and `FreshnessMixin`; `catchFrom` on `Contamination` and `ContaminableMixin`; `Pinch.stirInto` (was `BulkSlot.stirIn`); `Builds.hasFoodBanked` · `takePinch` | value class · methods | — | Review ruling 5. `Pinch` was the logic's `PinchOf`, with the two folds over it. `Builds.reviseContribution` is gone: `takePinch` was all that used it |
| N21 | `ManaOven` (`C/arcana/src/thing/ManaOven.ts`); `replaceableBy: 'any'`; `SensationCatalogue`, `PlaceSettingCatalogue` and their two gated accessors | class · field · value · catalogues | — | W0: probes 4, 8, 11, 3 |
| N20 | `Portioned.takeAway` (D69); recipe key `pours` (D70) | method + schema key | *slices* | `get … from` and the menu line are shipped |
| N22 | `Bite` (`S/lib/metabolism/Bite.ts`); `Metabolic.roomFor(phase)` | value class · method | — | W3. *Genuinely new*: D8 asks `eat` and `eatFood` to share the arithmetic and `taste` had a third copy; searched `S/lib/metabolism`, `Bulkable`, `Quantity`. `roomFor` is `ingest`'s own cap, named |
| N23 | `MakeupFold` (`S/lib/material/MakeupFold.ts`); `MaterialApi.advanceMakeup`; `Fresh.imparted` + `getImparted`/`setImparted`; `BLACKENING`; `KineticMixin` on `Flesh` | value class · Api static · field + 2 methods · constant · composition | *a dish's record* | W4. `MakeupFold` replaces four hand-written copies of one fold; `advanceMakeup` sits beside `foldMakeup`; `imparted` is D14's field, in the payload's own words |
| N24 | `sensations` on `EdibilityMixin` (review ruling 1, 2026-12-27; it was `MouthfeelMixin` with two material classes) | authored field | *edibility* | N16's field, as first planned. Blank is a true answer, so `lint:material-classes` passes it over (`ABSENCE_IS_THE_ANSWER`) |
| N25 | `RecipeSlot`, `Ingredient` (`S/lib/craft/`); slot key `massKg`; `Recipe.choose` · `choicesAmong` · `calledWith` · `workedBy` · `fit` · `getStages` · `getPeakHeatK` · `getPortions`; `Builds.getHeats`; `RecipeCatalogue.wordsMaking`; payload fields `choices`, `startedOn`; ~~`MqlManyResult.names`~~ (gone, review ruling 8) | value classes · key · methods · fields | *a dish's record* / Part 4 | W6a. `RecipeSlot` replaces the bare slot shape and `Recipe.isItemSlot`; `Ingredient` replaces the tag test written three ways (`pickCandidate`, `pickItemInputs`, `carriesCategory`). No new Api member |
| N26 | `pinch` on `EdibilityMixin` + `PinchMeasure` (`S/lib/material/PinchMeasure.ts`) (review ruling 1; it was `PinchMixin` with two material classes); recipe key `pinch`; `Builds.reviseContribution`; `ToxinTag.maker`; `HedonicCurve.spoils` | authored field · value class · key · method · fields | — | W8. N16's field. `reviseContribution` because a pinch in a pot being filled is not a contribution |
| N27 | `BlendLabel.ph()`, `Fresh.getPh()`; `Freshness.acidTerm` (`@internal`); `Fusion.meltsAtK(makeup)`; `MaturationProfile.makes`; `Fusion` on `LiquidFood`; the thing `/platform/thing/FrozenFood`; `Fresh.getPoured` (review ruling 2; it was a material class `FrozenFood` and `trade-dairying`'s `IceCream`) | instance methods · a static the ceiling does not count · fields · class | *acidity* | W9. N13's two terms, and D35's acid as matter |
| N28 | material class `CulinaryHerb` (`S/platform/idea/material/`): `KineticMixin` on `EdibleHerb` (review ruling 1: `PungentHerb` is gone) | class | — | W10b. D11 put a herb's fading on the kind, and `EdibleHerb` had no kinetics to put it in. *Not* on `EdibleHerb` itself: hay and a silkworm's mulberry leaf are that |
| N29 | `DiningMixin` (`S/lib/metabolism/Dining.ts`) on `Character`, `MixinApi.isDining` (gated `Public`); `Helping` (`S/lib/metabolism/Helping.ts`); `Eating.helpingOf` · `askFor` · `partake`; `Dining.sitDownTo` · `currentMeal` (review ruling 1); `Portioned.beginPortion`; `Helping.touchedBy` · `catchFromHands` on `Contamination` and `ContaminableMixin` (was `Hygiene.touchFood`); `share` on `Metabolic.ingest`; `PromptOpts.lapsesInMs`; `ToxinBehavior.harmlessUnder`; settings `eating.mealMinS` · `mealMaxS` · `body.sweatSaltPerL`; `offer` conferred on a person | mixin · value class · methods · keys | *stopping a meal* | W16. `DiningMixin` is the plan's `MealingMixin`: a cat never sits to a meal (P2). `Helping` replaces the two arms of `eat`, so a bite and a meal cannot differ. `lapsesInMs` because nothing could withdraw a question; searched `api/prompt.ts`, `Interactive` |
| N30 | W17's additions to N10 and N21 (N9's went with it, and `Palate.partsOf`): `Dining.hasLaid` · `leftAPlace`; ~~`placeSetting` on `PlacingMixin`~~ (deleted, review ruling 3); `NormStates` / `NORM_DIMENSIONS` (`Law.ts`), `Commons.setting()`; `joinList`'s last comma | methods · one authored field · a refactor | — | W17. No new Api, singleton or class but the two listed |
| N31 | `Batch` (`S/lib/craft/Batch.ts`); `Material.kilogramsIn` · `litresIn` · `heatCeilingK` | value class · three methods | — | Review ruling 4. `Batch` is not new: it is the record D4 kept in `CraftingLogic` as thirty functions over an interface, made one class. The three reads were the logic's `bulkPartKg`, `litresOf`/`iceLitres` and `mediumCapK`: facts about one material, asked by the craft, the batch and the pinch |
| N34 | `PatronMixin` (`S/lib/npc/Patron.ts`) on `NPC`: `orderRound` · `haveServing`, and what `NPC` asks of it; `Palate.likesBest` | mixin (one host: `NPC`) · method | — | Cleanup item 10. Nothing new in it: it is what this build had put in `NPC`, moved to the thing it is about |
| N35 | `Meltable.setFrom` · `meltedInto` (hooks, no-op and makeup-only by default), answered by `FrozenFood`; `Thermal.awaitSetting` (was `settled`); `Bulkable.holdsMoreThanPour` (hook), answered by `CookPot` and `DoughTrough`; `TasteModality.heatLine`; `on` in `PostureAnswer`; `Midden.heaps` | hooks · one read · one optional fact | — | Cleanup items 1, 3, 4, 6, 12. Each lets the general thing ask without knowing the particular one |
| N36 | classes `CushionedFloor`, `KitchenBin` (`S/platform/thing/`); ~~the grocer's `waterskin-rail` row~~ (gone, R37) | two classes · a row | — | Cleanup item 6. They replace four fields that one or two rows used (`covering`, `shedsSoil`, `takesScraps`, `toAnyone`) |
| N18 | `testharness palate-stage`; `scripts/flavor-census.ts` | test tools | — | tools the drive owes (see *Test & gate strategy*) |
| N19 | setting `sleep.fairNight`; settings `eating.*` | settings rows | — | dials beside the shipped `sleep.goodNight` |

**No new Api class, no logic singleton, no registry, no global event, no new module category.** Not built, though the
ledger or the nearest precedent offered it: a `DishRecord` value class (the record is the payload — D1); a
`MealApi`; a
`Table` class holding "laid" state (derived — D62); a `Kitchen` class, tickets or an order queue (D41); a
`chooseDrink` beside `chooseFood`.

**Retired** (deleted in this build, no shim): `Palate.heritage()` · `NPC.chooseFood` and `SPEND_FRACTION`'s loaf rule
· `Wheel.wedgesPerWheel`/`wedgesLeft`/`completeSplit`/`carryOnto` and `SplittableMixin` on `Wheel` · the cheese arm
of `SplitController` and its reasons `wheel-spent`/`no-edge` · the discrete arm's whole-item destruct in
`Eating.eat` · `GENERIC_COOKED_PORTION_L` as a plating rule for whole dishes (kept only for off-spec pot-luck) · the
*dish-as-ingredient* negative test and the `intermediate` exclusion of derived blends in `collectCandidate` ·
`BlendLabel`'s statics (they become instance methods on the same class; the count leaves `lint:lib-statics`) ·
`TASTE_KG`/`TASTE_LITRES` duplicates of the bite size · the row key `recipeId` already ignored.

### Per-item check — P10, P11, P12, P13 (and P17)

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 not a synonym | P13 header sentence |
|---|---|---|---|---|
| N1 `changes` / `flavor` | n/a (state on the record; `flavor` is authored on the material row, where `kinetics` lives) | the fold sites carry `changes` inside `foldMakeup`; no caller picks | not `dose` (doneness against a recipe) and not `ladder` (which renames the matter) | *what THIS piece is made of* — and what was done to each part of it |
| N2 `sensation` | ✔ a document | n/a | not an aroma (not airborne), not a taste (open list) | — |
| N3 recipe keys | ✔ recipe is a document | both mint paths call one tail (D4) | `optional` ≠ `count: 0`; `portions` replaces `wedgesPerWheel` | — |
| N4 `PortionedMixin` | n/a | `Eating.eat` asks `isPortioned(food)` once, **inside** the act, never the controller | answers `Cuttable.cutPlan`; no `divide`/`slice` verb | *a whole food made to be divided* |
| N5 `MealEngagement` | n/a | n/a | `cancel` ends it; no `stop eating` verb | — |
| N6 `posture-changed` | n/a | n/a | not `preconditions-changed` (that is the engagement's own failed check) | on `Posed`: *the body's posture* |
| N8 `foodways` | ✔ a field of a document | n/a | — | `Persona.raiseIn`: *the upbringing* |
| N9 `declines` | n/a (per-person state; authored on a row for an NPC) | n/a | not an aversion (a body's reaction) | **H1** ⛔ **Removed (R38, 2026-12-29).** |
| N10 `place-setting` | ✔ | `arrange` moves pieces with `ContainmentApi.move(piece, table, 'on')` only | not a `Placement` (one thing, one relation) | — |
| N11 `caters` | n/a (its config is the seat's row) | the brain asks the rooms; nobody branches | not `tidies`, not `callFor` | *carries what a kitchen makes to the rooms it serves* |
| N12 `salt` | ✔ species row | n/a | — | `MetabolicMixin`: *the slow stocks* |
| N14 gate | the gate carries its own lists (memory: *a linter carries its own knowledge*) | n/a | not `lint:reachability` (rows reached) nor `lint:bills` (parts made) | — |
| N15 beats | vocabulary in `Beat.ts` (the engine's own, versioned) | n/a | `provide` is reused, not renamed | P17 below |
| N17 `season` | n/a | the logic decides pool vs. solid inside | not `pour` (a serving into a build) | — |
| N33 | `Portioned.portionsAsked` · `portionsPhrase` (`callsAPortion` gone); `HelpingAsked`, `EatOptions.much`; `AmountAsked` (was `PinchAsked`), `NamedMatter`, `Pinch.howMuch`; `CraftRequest.fire` · `kit`; `CutRequest.into`; `Chattel.setOutBy`; `QuantityApi.measureOf`; ~~`CommandLineApi.listed` · `namesIn`; `MqlNamed`; `MqlOneResult.others`~~ (gone, review ruling 8); `CommandController.namesListed`; view key `measures` | methods · fields · one Api static | R24, R25 | each on the object that answers, or the one reader two verbs would otherwise have copied (review rulings 6 and 7). No new class, mixin, kind, verb or subcommand. |

**P17 — events.** No `EventApi.emit` is added. The new beats are non-durable and enter by `NarrativeApi.occurred` from
the one object that holds both people at that moment (`EatingMixin`: the eater's body holds the dish's maker, who is
sitting with it, and who offered it). The doze and wake lines are room scenes (`MessageApi.scene(body).toPeers`),
not events. Liking and diet push nothing to a client.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | on | gate | not P1 / P12 / P13 |
|---|---|---|---|
| `season(request: SeasonRequest): Promise<SeasonOutcome>` — `{ food, seasoning }`, the actor from the act | `CraftingApi` → `CraftingLogic.season` | `@CallSecurity(FromModule('/platform/idea/cmd/crafting/SeasonController'))` on the Api static; the logic method `FromModule('/api/crafting#CraftingApi')` like its siblings. W0 probe 7 confirms how `craft` is gated today and matches it if stricter. | orchestration across two objects (a source holder and a food in either carrier); `lint:object-verbs` is not tripped (first parameter is a request). Not a read. |
| `TestHarnessApi.stagePalate`, `stageNeed` | `TestHarnessApi` | `@TestOnly`, as its siblings | staging only |

No new read is added to any Api but the two catalogue accessors (W0 probe 3). The reads below are methods.

### Mixin methods — every new read answers P34 · P35 · P36

| method | mixin (hosts) | P34 whose state | P35 kept current by | P36 cost |
|---|---|---|---|---|
| `Fresh.ingestPayload()` (widened, not new) | `FreshnessMixin` (`Provision` family) | the food's | built on read from its own mixins | O(parts) |
| `Portioned.getPortionsLeft()` · `portionKg()` · `isCut()` | `PortionedMixin` (`PortionedFood`, `Loaf`, `Wheel`) | the whole's | `takePortion`, `cutPlan`'s completion | O(1) |
| `Portioned.takePortion(): { kg } | null` (write) | same | — | — | O(1); destructs the whole at zero through `StuffApi.destruct` |
| `Eating.eat(food, utensils, opts?: { quick?: boolean })` (changed) | `EatingMixin` (`Creature`) | the eater's | — | O(utensils) |
| `Dining.currentMeal(): MealView | null` | same | the eater's engagement | `SchedulerApi.start` / terminate | O(1) (`getEngagementByType`) |
| `Dietary.declare(word)` · `withdraw(word)` (writes) · `declaredTo(asker): readonly string[] | null` | `DietaryMixin` (`Character`) | the declarer's | `declare` / `withdraw` | O(declared), capped at 16 ⛔ **Removed (R38, 2026-12-29).** |
| `Eating.acceptOffer(food, from)` (write; the person twin of `Bonded.eatFood`'s decision) | same | the fed body's | — | one bite |
| `Palate.expectedLiking(foodKey, flavor?): number` | `PalateMixin` (`Creature`) | the taster's | `recordExposure` writes | O(notes in the flavor), no walk of the whole map |
| `Palate.seedChildhood(foods)` (write, once) | same (**H2**) | — | — | O(foods × notes), once per person |
| `Palate.recordExposure(notes, foodKey?)` (changed) | same | — | — | O(notes); eviction at the 64 cap is the only pass over the map |
| `Metabolic.routeIntake` (changed: amounts) | `MetabolicMixin` | — | — | O(parts) |
| `Portioned.takeAway(taker)` (write) | `PortionedMixin` | the whole's | — | O(parts), one mint |
| `Posed.setPosture` (changed: tells opted-in engagements) | `PosedMixin` | — | — | O(engagements ≤ 4) (**H4**) |

`declaredTo(asker)` is the privacy-bearing read (item 8 of the brief; B6, B9, P33):

- ⛔ **All of this went with the command (R38, 2026-12-29); kept as the record of how it was gated.**
- **Gate, on the model:** `@CallSecurity(AnyOf(SelfOnly, FromMixin(Mixins.Dietary, { where: sameContainer })))` — the
  caller is the declarer, or a body whose `getContainer()` is the declarer's. Anything else gets the gate's refusal,
  never an empty list. It returns `null` for *has said nothing*. The controller adds no check of its own (P5).
- **Nobody is told:** the answer is a `toSelf` line; no `toPeers`, no line to the subject, no witness call, no
  beat. `diet add`'s second sentence is told to the declarer only.
- **B9:** the frame for `diet Iffy` carries `target` (Iffy, who is in the room and visible) and the declared words,
  and nothing else of Iffy's; a refused read's frame carries the typed handle and no id. A unit test searches the
  delivered frame JSON for the absent person's id and for any undeclared word.
- **P33:** a player's `declines` is a `persistent, runtimeState` field in the body's own spine record, written with
  the record (no second step, no document, no folder readers). An NPC's is its row; the field is
  `spoiler: 2, spoilerName: 2` in `fieldMeta` so the wiki and `help api` do not print a character's diet, and
  `favorites` likewise (R10).
- **MQL and `eval`:** the field is reached only through the gated method; W17 adds a test that `query` from another
  room cannot read it.

### Protocols

None new. `PortionedMixin` implements `Cuttable` (asked by `CutController`, unchanged). A cut whole answers
crafting's item gather as a countable source (D31) through the shipped `ItemCandidate.quantity`.

### Value classes

- `Sensation` — one mouth sensation: threshold, hedonic curve, word ladder, whether the mouth grows used to it. Built
  by the catalogue's `parse`.
- `PlaceSetting` — a pattern of pieces: `perPlace: [{ kind, where }]`, `shared: [{ kind, where }]`. `kind` is a tool
  capability or a serviceware kind already on rows (`plate`, `bowl`, `fork`, `knife`, `spoon`, `cup`, `mug`,
  `platter`, `board`). Built by `parse`; `fit(piecesInReach, places)` answers what can be laid and what is short.
- `KineticChange` gains `flavorAt(extent)` (instance); `Kinetics` gains `advanceParts(entries, trajectory)` (instance).
- `BlendLabel` becomes an instance over `(payload, material)`; its five reads keep their names.

### Documents, kinds and catalogues

| kind | dir | why a document | catalogue |
|---|---|---|---|
| `sensation` | `sensations/` | a vocabulary nothing writes, read by path from a material row | `AromaCatalogue` if it can serve two kinds, else a sibling built the same way (probe 3) |
| `place-setting` | `place-settings/` | same; `arrange … as <word>` resolves by leaf, and the *You know …* line lists every installed row | a small catalogue Idea at `/platform/idea/catalogue/PlaceSettingCatalogue`, `load: all` (five rows; the list line needs them all) |
| `palates` (collection, not a kind) | — | a body's own remembered state with no CMS reader | none; read at mint by `hydrateFromSource` |

### Fields, per host

| field | host | empty on |
|---|---|---|
| `changes?: Record<string, number>` | `CompositionEntry` | every non-food entry (**H3**) |
| `flavor?` on a kinetic change | `KineticSpec` (material rows) | every non-food kinetics (21 shipped rows) |
| `sensations: [{ type, amount }]`, `pinch?: { word, grams }` | `EdibilityMixin` (material) | most food rows; authored data |
| `portions`, `portionNoun`, `portionsLeft`, `cut` (`null` · `neat` · `ragged`) | `PortionedMixin` | never (every host is a whole) |
| `exposures` (key widened), `aversions`, `childhood`, `favorites` | `PalateMixin` | `childhood`: **H2**; `favorites`: all but authored NPC rows |
| `declines` | `DietaryMixin` (persons) | whoever has declared nothing: a real answer (*hasn't said*) ⛔ **Removed (R38, 2026-12-29).** |
| `foodways: [{ food, expresses }]` | `culture` document | Terminus states a broad list; future cultures as built |
| `restQuality`, `shedsSoil` on the lounge's floor row | the lounge's own floor row (class per W0 probe 8) | — |
| `salt` reserve seed | hominid species kind | **H5** |

### The command layer

| sheet line | view | controller | notes |
|---|---|---|---|
| `eat <food> [with <utensil>] [--quick]` | `P/cmd/bulk/eat.yaml` + option `quick` (boolean) | `EatController` words `EatOutcome`'s new arms | `--quick` joins `lint:view-keys` only if `quick` is a new option *key name*; options are free-named, so no pin changes (probe 9) |
| `cancel [eating]` | unchanged | unchanged | the engagement's `type` is `'eating'` |
| `cook <dish> [with <ingredient>, …]` | `C/trade-cooking/content/trade/cooking/cmd/…/cook.yaml`: `with` becomes `type: objects`, scope `~reachable` | cooking's `CookController` passes `chosen: Stuff[]` in `CraftRequest` | `brand` stays for `order … with` |
| `cut <food> [with <tool>]` | `P/cmd/crafting/cut.yaml` unchanged (target `requires: any`, tools optional) | `CutController`: one new begin/done/refusal arm for `kind: 'portions'` | the wheel leaves `split.yaml`'s help text |
| `offer <food> to <someone>` | `P/cmd/inventory/offer.yaml`: recipient `requires: [BondedMixin, EatingMixin]` any-of → probe 10 for any-of syntax; else `requires: OrganismMixin` with the model refusing | `OfferController`: asks the recipient; an animal's arm is byte-identical | |
| `get slice from pizza` | the shipped `get` view (probe 16) | the shipped controller, new words | D69 |
| `order tasting flight` | unchanged | unchanged | a recipe row and a menu line (D70) |
| `season <food> with <seasoning>` | **new** `P/cmd/crafting/season.yaml` | **new** `S/platform/idea/cmd/crafting/SeasonController.ts` | `with` optional so the model can say *Season it with what?* (antipattern: a required arg with no default fails silent) |
| `arrange <table> [for <n>] [as <setting>]` | **new** `P/cmd/inventory/arrange.yaml` | **new** `S/platform/idea/cmd/inventory/ArrangeController.ts` | `for` integer, `as` string resolved by the catalogue |
| `diet` · `diet <person>` · `diet add <food>` · `diet remove <food>` | **new** `P/cmd/social/diet.yaml`, subcommands `add`, `remove`; bare form takes an optional `person` object arg, scope `~peers` | **new** `S/platform/idea/cmd/social/Diet{,Add,Remove}Controller.ts` (a verb folder: three controllers) | `add`/`remove` are subcommand words (`lint:subcommand-words`); a person named `add` is the known cost ⛔ **Removed (R38, 2026-12-29).** |

Every refusal line in the transcript is a **reason row** under `P/reasons/` worded at emit (`lint:reason-rows`); the
controllers return `void` and call `this.refuse(context, answer)`. Crafting's declines add four reasons to
`CraftingDecline` (`not-in-reach`, `not-taken`, `too-many`, `no-choices`).

### Names — collisions checked

`season` (verb) vs. `lib/material/Seasoning.ts` (timber): the material field is `pinch`, the mixin predicate
`isSeasoning` keeps its timber meaning, and nothing new is called *Seasoning*. `arrange`, `diet`: no view, alias or
subcommand uses them (grep over `C`, `defaultAliases`). `caters`: no brain of that
name. `PortionedFood`, `Portioned`: free; `Portion` is used loosely in prose only. `sensation`: no kind, no class.
`place-setting` avoids `setting` (the settings keyspace). `palates`: no collection. Beat words `share-meal`,
`finish-plate`, `leave-place`: free in `DETECTED_BEATS`. `cook` (the seat) collides with nothing in the lounge's
`business.yaml`; Hearthworks already has a `cook` seat in its own house.

## ⭐⭐ A shared mechanism changed — census its consumers

Five mechanisms change under every food in the game. Each consumer is listed with the drive step or the named test
that touches it. *Test* names are files this build adds or extends.

**1. What a dish records (makeup, on every route)**

| consumer | where | touched by |
|---|---|---|
| the 26 bar lines (20 cocktails, coffee, pint, three wines, soft drink) | `C/trade-hospitality`, `-brewing`, `-winemaking`, `-bottling` recipes | step 1; `flavor-census` before/after, read by a person |
| the 26 cooking + 6 baking recipes | `C/trade-cooking`, `C/trade-baking` | steps 4–8, 12, 18; `flavor-census` |
| authored-output intermediates (dough ×3, juices ×4, worts, musts, syrups, tallow, olive oil, honey, rennet, ricotta, scalded milk, gin, vermouths, blended whisky, cane juice, sugar, bone meal) | 22+ recipes | step 2 (malt → beer), 3 (syrup), 5 (two loaves); `CraftingLogic.composition.test` |
| by-hand mint | `mintVessel`, `mintWorkpiece`, `Compounding` | step 4; `cooking-manual.test` |
| melt, cast, set, mill, fraction, mature (each folds or re-keys a makeup) | `Thermal.ts:2728,3157`, `Mould.ts:1124,1484`, `Comminuting.ts`, `Fractionating.ts`, `Maturing.ts` | steps 2, 14–16; the packs' own vitest (`trade-dairying`, `-milling`, `-glass`, `-smelting`, `-ceramics`, `-quarrying`, `-fuel`, `-potash`, `-apiculture`) — ⚠ non-food composers must be byte-identical: `Composition.test` pins an entry with no `changes` |
| `ChemistryReading`, `Integrity`, `Greenware`, `Tinted`, `Loaf` bran share | readers of `fractionOf` | their existing tests; no behavior change |

**2. How food tastes and smells**

| consumer | touched by |
|---|---|
| `taste` (`TasteController` → `Palate.taste`) | steps 1, 4–8, 11, 12, 15, 17 |
| `smell` (`SmellController`, `AromaReading`, carried-item emission `SmellModality.ts:233`) | step 7 (burnt), `SmellModality.test` |
| `Fractionating.emissionOfBlend` (the still's nose) | `whiskey-run.test` unchanged |
| `Wheel` and `Ripening` taste augmenters | step 10; `wheel.test` |
| `Palate.detailsOf` (a trained palate names parts) | step 1 |
| `eat`/`drink` liking line, the mind's afterglow (`Equanimity.ts:680`) | steps 24, 26; `Equanimity.hosts.test` |

**3. What food feeds (routing by amount; portions by mass)**

| consumer | touched by |
|---|---|
| the three-meals day | `basal-pin.test`, `Metabolic.day.test` stay green **unchanged** (the pin is the contract) |
| rations (`trail-ration`: `ration-stock`, general-store `rations`, `fish-food`), `spoiled-ration` | `Metabolic.macro.test`; step 31 eats one |
| dog loaf and `Bonded.eatFood` (pets, the `feeds` brain, the `offer` scene) | step 29 (the cat); `Bonded.test`, `pets-brains.test`, `OfferEngagement.test` unchanged |
| hay, troughs, grazing, silkworm leaf | **not consumers**: they move mass with no ingest (`Feeder.drawFodder`, `Livestock.partitionFlesh`, `Rearing.ts:486`). `field-grazing.test` is run as the proof. |
| potions (`mana-draught`, `blistering-draught`, `veiling-draught`; `PotionMaterial`) and mana's coupled recovery | `ManaPotion.test`; the amounts rule must leave a draught's carbohydrate where it is |
| alcohol and every toxin (already by amount) | `Metabolic.alcohol.test`, `.dissolved.test`, `.mealblame.test`, `whiskey-run.test` unchanged |
| treatment fluid (`Vitals.ts:830`), `Elimination` residue share (`:497`) | `Elimination.test` |
| `NutritionLabel` | its test; label and routing now read the same amounts |

**4. How a person eats**

| consumer | touched by |
|---|---|
| `EatController` and its 4 test files (`BulkVerbs`, `EatController`, `Cutlery`, `VomitController`) | steps 24–26 |
| NPCs (`NPC.seeTo` → `forceCommand('eat …')`) | step 23; `NPC.relief.test` |
| cutlery claim, crumbs and grease (`Cutlery`, `Soilable`) | step 27 (dishes need washing), 28 (filthy hands) |
| the wheel: `split wheel` → `cut wheel` | step 10; `wheel.test`, `hoop.test`; `toasted-cheese`, `salt-wheel` recipes |
| `split` on block and hive | `Block.test`, apiculture's tests unchanged |
| `SugarLoaf`'s own `cutPlan` | `loaf.test` unchanged |

**5. How an NPC picks food**

| consumer | touched by |
|---|---|
| `fends` → `seeTo('hunger' | 'thirst')` | `NPC.relief.test` rewritten for `chooseFare`; soak S1 |
| `frequents` (sits, drinks nothing today) | step 23 |
| `restocks`, `cellars`, `stocks` (buy inputs, not meals) | not consumers; listed so nobody re-checks |

**Walks over an old home.** `Wheel` no longer mints wedges beside itself, so nothing new appears in a room's
contents; `toasted-cheese` and `salt-wheel` (item slot `cheese`) now draw from a cut wheel as a countable source.
The lounge gains a table and the bar a kitchen: `tidies`' round and `Commons.past()` walk rooms by exits, not by
list, so the kitchen joins the round only if the row adds it (D44). **Row queries of a moved value (P20):** none —
no field moves from rows to a class default; `wedgesPerWheel` is renamed on its one row (B4 grep).

**Tests that build paths from pieces (P26).** This build moves no folder. It adds `sensations/` and
`place-settings/` kind dirs; `lint:folders` arm K and `shippedKindDirs` pick them up from the kind rows.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** The record: `BulkPayload` + `Provision`'s mixins + `Fresh.ingestPayload` (kept).
  Heat on matter: `Kinetics` (extended) and `ThermalDose` (kept for doneness). Dividing: `Cuttable` (joined) and
  `Wheel`'s wedge (absorbed). A meal: the engagement framework; the animal's `OfferEngagement` is its sibling.
  Remembering across a restart with no record: `hydrationSource`. Upbringing: `raiseIn`. A venue's custom: house
  rules' `norm:` (untouched — R: norms never refuse). Staff duties: seat `duties`. Words a food gives: `aroma` rows.
- **C2 — unifying, or adding a head.** (a) Three output seams and `mintVessel` each wrote the payload their own way;
  D4 gives them **one** tail and deletes the four copies. (b) `Eating.eat`'s discrete arm and `Bonded.eatFood` each
  took food off a solid; both now call `Tangible.takeBite` with a mass, and the whole-item destruct is gone. (c)
  `Wheel`'s wedge counter is deleted for `PortionedMixin`. (d) `chooseFood` is deleted for `chooseFare`. (e)
  `Palate.heritage()` is deleted for `Organism.bodyHeritage()` (D52) — one parents seam, closing wearables' C4/C6.
  **Survivors, each with its retirement:** `split` keeps block and hive (they are not food; nothing retires them);
  `SugarLoaf`'s own `cutPlan` keeps its cone-and-pieces rule (a deferred fold onto `PortionedMixin`, logged in C6);
  `ThermalDose` and `Kinetics` are two heat integrators over one pool **on purpose** (spoilage.md: *"they are
  different physics and must not be re-based onto one integrator"*). **The family test:** tastes (code), aromas
  (documents) and now sensations (documents) are three vocabularies for one liking read. Folding the five tastes
  into rows would be the honest end state; it is not done here because `TASTE_THRESHOLDS` is read synchronously in
  eleven places and R4 asks only for sensations. Logged in C6.
- **C3 — generic names.** None of `Record`, `State`, `Manager`, `Data`. `PalateRecord` names a persisted document in
  the family's own style (`BeliefDocument`); `MealEngagement`, `PlaceSetting`, `Sensation` each name one thing.
- **C4 — look-alikes after this build.** `OfferEngagement` (an animal decides) and the person offer (a prompt): two
  shapes, intended — an animal cannot be asked. `exposures` (per note) and `childhood` (per note): two maps with one reader;
  intended (one fades toward the other).
- **C5 — deliberate divergence.** Portions are counted in place, not minted as objects (the inspection card *shows
  its slices*; four people eat from one pie) until somebody takes one away (D69). A meal holds `hands`, not `attention` or `voice`,
  so you talk and look freely. NPC palates do not ride the spine: making `Cast` persistable would capture a body's
  whole runtime state and replace the cast's re-mint, a different build.
- **C6 — fault lines for the Api pass** (api-normalization-slate Part 8, to be added at `/finalize`): tastes as rows;
  `SugarLoaf` onto `PortionedMixin`; `CraftingLogic` is past 5,600 lines and this build adds a seasoning arm and a
  choices arm to it (a cooking logic singleton is the likely split); `CraftingDecline` as a code table of lines
  beside reason rows; `EAT_PORTION_LITRES` is a volume where everything else is now mass.

## Plan-level decisions

### The record (W2, W3)

- **D1 — The record is the payload; there is no new record type.** A pool stores it (`BulkPayload`); a solid answers
  it on demand (`Fresh.ingestPayload()`), built from the mixins `Provision` already composes. Every reader that asks
  *what is this food* — taste, smell, nutrition, toxins, alcohol, spoilage, the maker — reads that one shape. A
  value class wrapping both was considered and dropped: it would be a third carrier.
- **D2 — `ingestPayload()` is made whole.** It returns `effectiveMakeup()` (so a pure cut of meat reads as its own
  material at fraction 1 and the readers lose their `payload ?? material` fork for food), with each entry's
  `changes`; `dose` (from `ThermalDoseMixin`); `water` (from `MoistureMixin`); `dissolvedAromatics` (D14 gives a solid
  somewhere to keep smoke); `grade`, `maker`, `craftedAt`, `recipeId`, `madeFrom` (from `Crafted`); `pH` when the
  record has one. The name stays (P12): it is the record at the mouth, and tasting is a mouth.
- **D3 — Taste and smell read the record for both carriers.** `TasteModality.flavorOf` and
  `SmellModality.emissionOf` take `(parts, payload)` from the pool's payload or from `ingestPayload()`; the
  `isTangible` arm that reads `getMaterial()` alone is deleted. Salt from curing arrives as taste through
  `water.solute` (a `salty` amount of `solute × 1000 g/kg × the cure's salt share`), smoke through the aromatics.
- **D4 — One mint tail.** A module-private `stampBatch(target, { recipe, parts, heat, maker, grade, fire })` in
  `CraftingLogic` is the only writer of a made food's record. `applyBulkOutput` (both branches), `applyEdibleOutput`
  (both branches), `applyTangibleOutput`'s food arm and `mintVessel` (all three branches) call it. `parts` is always
  bulk **and** item inputs, each with its own carried makeup; an authored `outputMaterial` names the substance and
  no longer suppresses the makeup. Consequence: dough remembers honey; a loaf baked from it carries the dough's
  parts, since `applyTangibleOutput` already folds `m.slot.getPayload()?.makeup` (`:2067`).
- **D5 — An authored substance with parts: which speaks?** For taste, smell, nutrition and toxins, the parts speak
  when the makeup is non-empty; the authored material supplies physics (density, melting point, spoilage constants,
  kinetics such as bread's staling) and its **own** tastes and aromas are added at the share the makeup does not
  cover — zero for a made dish. So *bread* the material still means staling and crust; what a loaf tastes of is
  its flour, salt, and whatever else went in. This is the one rule that changes every loaf, and the flavor census
  is how it is read.
- **D6 — The maker survives everything.** (a) Dividing: portions are in place, so the whole's `Crafted` stamp is the
  portion's. (b) Seasoning: `season` folds matter in and leaves `maker` alone; a seasoner is not the cook. A
  seasoning's own doses (a poison in the salt) ride its `dissolvedToxins`/makeup and, when they harm, name the
  seasoning's maker through the shipped `toxinMakers` path, which is per toxin type. (c) Leftovers and pours:
  `BulkableLogic.transfer` already carries `maker` into an empty vessel; on a top-up of two makers' batches it
  keeps the destination's (verify at `:1030`; if it drops the maker, keep the larger mass's). (d) A dish used as an
  ingredient: the new dish's maker is its cook; the ingredient's pathogens and formed toxins ride in with their own
  attribution only through the toxin path. Unit test `Metabolic.mealblame.test` gains the four cases.
- **D7 — Nutrition counts amounts.** `routeIntake` asks `BlendLabel.amountsOf(payload, material, kg)` (mg per tag in
  the mass swallowed) and credits `route.yieldPerLitre × litres × clamp(mg / (route.referenceMgPerKg × kg), 0, 2)`.
  `referenceMgPerKg` is one number per route, fitted so the reference stew at 0.4 L yields what it yields today;
  `basal-pin.test` and `Metabolic.day.test` are the contract and are not edited. A row that states `nutrients` with
  no `nutrientAmounts` is refused by `lint:producers` arm N (census at W3, zero by W13): no quiet default (P3).
  ⚠ **Re-planned in W3:** the amounts turned out to be mg per **kilogram** (they were read as per serving, and as g/L by ferments), every
  amount counts whether or not its tag is listed, and two references are not the stew's. See *W3 done*.
- **D8 — Portions by mass; food is conserved.** `eat` takes a portion in kilograms: a `Portioned` whole gives
  `mass / portions`; any other solid gives `min(mass, eating.portionKg)` (0.4 kg); a dish gives
  `min(0.4 L, held)` as today. The litres handed to digestion are `kg / density`. What is not eaten stays, with its
  bite mark (`Provision.takeBite`). An egg (50 g) fills like 50 g.
  ⚠ **Re-planned in W3:** a solid also stops at 0.4 L of room. By weight alone a bite of bread was 1.4 L of a 1.5 L stomach.
- **D9 — The flavor census.** `packages/server/scripts/flavor-census.ts` (a script, test-bootstrapped, not a gate)
  mints every shipped food material and the one-shot output of every food recipe from reference inputs, and writes
  each one's taste and smell words, liking for a fixed seed, and macro amounts to
  `docs/plans/food-and-drink/flavor-census-<stage>.md`. Run at W0 (*before*), W2, W4, W5 and W13. The 26 bar lines'
  before/after go in the drive record and the MR description for a person to read.

### Heat (W4)

- **D10 — Flavor change is a kinetic change with a `flavor:` clause.** A material's `kinetics:` entry may state
  `flavor: { fades: [<taste or aroma>…], gains: [{ taste | aroma | sensation, amount }] }`; at extent *x* the listed
  notes of that material are scaled by `1 − x` and the gains by `x`. No recipe states a flavor; the row that states
  it is the ingredient's, usually its **kind** (`extends:`), so one line covers every meat.
- **D11 — Five changes, authored once each on kind rows** (base-library and the trades' kinds):

  | key | on | rate law | flavor |
  |---|---|---|---|
  | `cooking` | every raw food kind | dose law, the shipped doneness reference (373 K, z 33 K), `fullDoseS` per kind | raw notes fade; the kind's cooked notes arrive |
  | `browning` | protein-bearing kinds (meat, fish, egg, dough, cheese) | point curve: 0 below 415 K, fast by 450 K | savory, roasted, a touch bitter |
  | `caramelizing` | sugar-bearing kinds | 0 below 435 K | caramel, then `burnt-sugar` |
  | `sweetening` | alliums | point curve peaking near 373–400 K, about one game hour to full | sharp fades; sweet arrives |
  | `charring` | the organic kind | 0 below 480 K; fast above | bitter and the `char` aroma, whose curve is repellent: everyone agrees |

  ⭐ Boiled food never browns with no rule written: a pot with water in it is capped at water's ceiling
  (`mediumCapK`), and `browning`'s rate is zero there.
- **D12 — Extents live on the makeup entry** (`CompositionEntry.changes`, sparse; **H3**). Folding two entries of one
  material averages their extents by mass (`MaterialLogic.foldMakeup`, `Composition.absorbMakeup`,
  `BulkableLogic.blendComposition`), so a seared steak dropped in a stew stays seared and a raw onion added late
  drags the pot's onion back toward raw.
- **D13 — Who advances them.** One instance method, `Kinetics.advanceParts(entries, trajectory)`. Called (a) at the
  mint by `stampBatch`, with the working's delivered heat (medium-capped) for the recipe's hold — per stage when the
  recipe has `stages` (D25) — so the one-shot and by-hand routes stamp the same extents from the same inputs; (b)
  after the mint, lazily on read, along the host's temperature trajectory: a solid through `ThermalMixin`'s kinetic
  record (its reconcile gains the makeup walk), a pool through its vessel, stamped by a new
  `BulkPayload.changesCheckedS` declared from `lib/material/Kinetics.ts`. No far-past guard, as doneness has none: a
  pan left on the hob keeps cooking. `lint:reconcile-chains` must list the new chain.
- **D14 — Smoke and fire on a solid.** `Provision` keeps what the working and the fire imparted in a
  `dissolvedAromatics`-shaped persistent field (declared by `DissolvedAromatics.ts` onto a small host interface the
  way it declares onto the payload); `addAromasTo` writes it for tangible outputs. Until now only pools kept smoke.
- **D15 — Burnt is tasted.** `charring` supplies the taste; doneness's `burnt` and *scorched* words join the `taste`
  channel (`DONENESS_CHANNELS`); a plated dish's grade is written down by the shipped `RUINED_BAND` rule, which
  `stampBatch` now applies on every route (today the plated routes skip it — W0 probe 5 confirms where).

### Sensations (W5)

- **D16 — A sensation is a row; a food states which and how much.** `sensations: [{ type, amount }]` on the material
  beside `tastes` (⚠ re-planned in W5: on its own capability, `MouthfeelMixin`); rows in `C/base-library/content/sensations/`: `heat` (capsaicin), `cool` (menthol), `dry`
  (astringency), `fizz`, `burn` (ethanol), `rich` (fat). `burn` and `rich` are **derived**: the material's alcohol
  dose and fat amount feed them, so no row authors either twice.
- **D17 — Temperature is a sensation the food does not author.** `flavorOf` adds `scalding` above 345 K and
  `stone-cold` below 283 K for a food whose kind is served hot (⚠ re-planned in W5: `Recipe.isServedHot`), from the
  host's own temperature.
- **D18 — Liking reads them through the same curve machinery** (`HedonicCurve` on the row); they join the notes list
  `Palate.liking` already walks. The new words in the requirements are the rows' ladders.
- **D19 — Growing used to it.** A row with `habituates: true` (heat) is perceived at `ou / (1 + k × familiarity)`,
  where familiarity is the palate's exposure to that note (D53). It grows by eating and fades by the same half-life
  as every other exposure. No new reserve.

### What a recipe can say (W6)

- **D20 — Slot keys.** `optional: true` (may be left out); `oneOf: [<category>…]` (any one category fills it);
  `upTo: N` with `category` (zero to N distinct things of that kind; the *toppings* slot). `count`/`measureL` keep
  their meaning per filled unit. `Recipe.fromData` gains a **closed-key check** for slots and top level (an unknown
  key is a `ContentError` naming it), which is the check that would have caught `steep-barley`.
- **D21 — Choosing.** `CraftRequest.chosen?: readonly Stuff[]` (from `cook … with a, b`). Each chosen thing must fill
  an `optional`, `oneOf` or `upTo` slot of the recipe, else `not-taken`; more than the slots hold is `too-many`; a
  recipe with no such slot and a non-empty `chosen` is `no-choices`; a named thing not in reach is refused by the
  binder's own line reworded as `not-in-reach`. **Bare `cook` fills no optional or `upTo` slot** and takes the first
  listed category of a `oneOf` (the plain dish; the requirements' default).
- **D22 — The by-hand route gives the same dish.** `buildFit` treats an `optional` slot as satisfiable by zero
  contributions, a `oneOf` slot by any listed category, and an `upTo` slot by zero to N item contributions of its
  category — so toppings are no longer *leftovers*. Proportion is measured over the required measured slots only.
  Both routes then reach `stampBatch` with the same parts, so `taste` gives the same words (drive step 4).
- **D23 — A dish as an ingredient.** A slot's `category` may be a recipe's word prefixed `recipe:` (`recipe:tomato-sauce`)
  or an ordinary tag. `collectCandidate` stops excluding derived blends: a vessel holding a made batch is stock for
  a slot that names its recipe, or whose tag is carried by the batch's derived tags (`BlendLabel.tagsOf`, now also
  read by `pickCandidate` when the pool's material is a generic base). A **served** drink in a claimed glass stays
  out by the shipped pool rule (`claimGlass`'d and used), not by its material. The negative test is replaced by
  its opposite.
- **D24 — Frying gives the oil back.** A slot with `returns: 0.9` is a medium: 90 % of the drawn measure is poured
  back to its source after the working (its makeup folded with what it picked up, at 2 % of the food's notes), and
  only the remainder joins the dish.
- **D25 — Two stages.** `stages: [{ requiresHeatK, holdS, medium? }, …]` replaces the single triple when present;
  each stage advances the parts (D13) under its own medium cap. By hand, the same thing is done by the cook: heat
  dry, add liquid, heat again — the build latches a heat per `heat` step into an ordered list instead of one
  maximum, and `matchBuild` compares the list.
- **D26 — Counts and portions.** `portions: N`, `portionNoun`, and an output row of a `Portioned` class; `stampBatch`
  sets `portionsLeft = N`. A recipe that *makes twelve* is twelve portions with noun *cookie*. `portionKg` on an
  edible recipe replaces the implied 0.4 L where a dish is small.
- **D27 — Cookware is capability rows, and a recipe names what it needs done.** New rows under
  `C/trade-cooking/content/trade/cooking/thing/cookware/` on `KitchenTool`/`CookPot`: skillet (`pan`), griddle
  (`griddle`), wok (`pan`, `wok`), baking sheet (`sheet`), pie tin (`tin`), steamer (`steamer`), spit (`spit`),
  grill (`grill`), mortar (`mortar`), kitchen knife (`cutting`), kettle (`kettle`, `pot`). `cook-pot` keeps `pot`.
  A sandwich recipe asks for no tool. `lint:capabilities` is the existing gate for unknown capability words.

### Dividing (W7)

- **D28 — `PortionedMixin` answers `cut`.** `cutPlan(req)` returns the shipped `ActPlan` with a new `CutBegin` kind
  `portions`: instant-short (2 s), with a tool of capability `cutting` → `cut: 'neat'`; with none →
  `cut: 'ragged'`, crumbs soiled onto the surface, and the grade one band down. A second `cut` refuses `already-cut`
  (*It's already in slices.*, the noun from the row). Food needs no tool (the sheet's rule).
- **D29 — Hosts.** `PortionedFood = PortionedMixin(Provision)` (kernel: pizza, pie, cake, roast, cookies);
  `trade-baking`'s `Loaf` and `trade-dairying`'s `Wheel` compose the mixin. The mixin is kernel because its composers
  have no common pack ancestor (CLAUDE.md's test).
- **D30 — The wheel moves.** `Wheel` drops `SplittableMixin`, its `split.yaml` contribution and its wedge minting;
  its row states `portions: 8, portionNoun: wedge`. `SplitController` loses the cheese arm. Ripening and the rind
  are untouched. `wedge.yaml` stays as a good a shop may stock.
- **D31 — A cut whole is a countable source for recipes.** `collectCandidate` reports a `Portioned` food as an
  `ItemCandidate` with `quantity = portionsLeft` and a unit mass of one portion; `consumeItemInputs` calls
  `takePortion()` per unit. `toasted-cheese` and `salt-wheel` keep their slots.

- **D69 — A portion as a thing.** `Portioned.takeAway(taker)` takes one portion off the whole and mints a one-portion `PortionedFood`
  (noun *slice*, *wedge*…) carrying the whole's record entire: makeup with extents, dose, water, freshness, pathogens,
  aromatics, maker, grade and craft time (D6). It goes through `ContainmentApi.move` to the hands. An uncut whole turns *ragged*
  first. Asked by the shipped `get … from …` path: a `from` source that `isPortioned` answers when the asked word is its
  `portionNoun` (probe 16: where `get`'s binder resolves `from`; the model answers, the controller only words it). This replaces
  the wheel's loose wedge, so nothing a player can do today is lost.

### The tasting flight (W12)

- **D70 — One line, four small pours.** A menu line that crafts several recipes at a stated measure and hands them over on one
  board. Recipe `tasting-flight` (hospitality): `pours: [{ recipe, measureL: 0.03 }]` × 4 (dark ale, dry red wine, daiquiri, gin and
  tonic), each minted by the ordinary craft path into a small taster glass on a board (`Fitting` with a placing surface), so each
  keeps its own record and maker. Price 3. `pours` joins the closed key list (D20). If the craft path cannot mint four outputs
  without a second mint tail, `orderPlanFor` runs the four crafts itself and places them: still no second tail. Taster
  glasses and the board join restaurant supply and the bar's par (W18, with the other front-page rows).

### Seasoning (W8)

- **D32 — A seasoning is a material that states its `pinch`** (`{ word: pinch | spoonful | splash, grams }`). `season`
  draws that mass from the source holder and folds it into the food: a pool by `BulkableLogic.transfer`'s own
  makeup fold, a solid by `Composition.absorbMakeup` plus the mass. The decision between the two is inside
  `CraftingLogic.season` (P11). Refusals: `no-seasoning-named`, `not-in-reach`, `not-a-seasoning`, `not-food`.
  Nothing warns about too much; `taste` says so because salt's curve is a hump.
- **D33 — Launch seasonings:** salt, sugar, black pepper, chili, vinegar, olive oil, honey, tomato sauce (a made
  dish states a `pinch` through its recipe's output material or, for a derived blend, a recipe key `pinch`).

### Acid, cold (W9)

- **D34 — `f_pH`.** ⚠ Re-planned twice in W9: the pH of a mixture is not the hydrogen-ion mean, and spoilage never reaches 0 (see *W9 done*). `Freshness`'s growth rate gains a third factor: 1 at pH ≥ 6, falling linearly to 0 at pH 4.2
  (`freshness.phFloor`), read from `payload.pH` when stated, else derived from the makeup as the hydrogen-ion mean
  (`−log10 Σ fᵢ·10^−pHᵢ`), else the material's own. Pathogens (`Contaminable`) get the same factor. Vinegar pickles
  are sound because the brine is acid; nothing is flagged *pickled*.
- **D35 — Food that makes its own acid.** ⚠ Re-planned in W9: the acid is matter in the record (`makes:`), so nothing lowers `payload.pH` and no product carries a flavor. Kimchi and sauerkraut are `MaturationProfile` rows in a crock (a `Vat`
  row): a `lacto` profile lowers `payload.pH` as it converts and holds the spoilage gauge while active (the
  shipped `SpoilageHolding`). The sour taste is the product material's own `sour` amount scaled by conversion,
  through a kinetic-style `flavor` on the profile's product (so it is *tasted sharp, then sour* on the way).
- **D36 — The law's text.** The spoilage law of nature in the law pack gains acidity as a stated term (a content
  edit; `lint:laws` checks the binding still verifies). The row is found by grep `water activity` under
  `C/compact-law` at W9.
- **D37 — Frozen desserts.** ⚠ In W9 the 1.86 is a constant and not a setting: it is water's own, as the gas constant is. The phase read uses an effective melting point: the material's, lowered by
  `1.86 K × molality` of dissolved salt or sugar computed from the makeup (`thermal.cryoscopicK`). Salted ice
  therefore sits below 273 K while it melts, and cream (whose sugar lowers its own point to about 270 K) sets in it
  and not in plain ice. Churning is the shipped `churn`/`stir` (`noteAgitated`) deciding the grain: unstirred sets
  coarse (one band down). Left out, it melts by the shipped ambient driver.

### The gate (W1)

- **D38 — `lint:producers`.** For every recipe slot `(category, shape)` — shape `bulk` or `item` — there must be a
  **producer**: a recipe whose output material or output row's material carries the tag in that shape, or a
  non-recipe faucet (plant harvest, tap, butchery cut, working/deposit, phase field, maturation or fraction product,
  mill product, water fixture) that does. A producer recipe's own slots are checked the same way, so the closure
  reaches ground, water, plant or animal; a cycle with no outside entry fails. **A shelf is not a producer**:
  `stockLines`, `goodPath`, `props:` and `stocks:` are not read at all, so there is nothing to exempt. Shape is
  read from the minted row: `interiorMaterial`/bulk output → `bulk`; `_materialPath` on a non-bulk row → `item`.
  Arms: **A** slot with no producer; **S** producer exists in the wrong shape only; **T** a tag matched only by a
  non-food material (saltpeter as *salt*); **N** `nutrients` without amounts (D7); **C** every seed row has a
  seller or a parent plant that drops it.
- **D39 — Census, ceiling, zero.** W1 lands the gate with each arm's count as its ceiling through `ratchet()` (which
  fails on a rise **and** on an un-lowered fall), after fixing barley and syrup so the two known breaks are proofs
  the gate fires (lesson 3: revert each fix once and see it fail; fixtures under `scripts/__tests__/`). Every
  larder and maker wave lowers the ceilings; W13 sets all five to 0 and deletes the ceiling constants. **There is
  no allowlist and no `unreachable:`-style opt-out.** Whale meat is *accepted as meat* by carrying the `meat` tag on
  a butchery cut, which is a producer. If a slot genuinely cannot be closed by W13, the recipe is cut, not exempted.
  The gate carries its own faucet-field list (copied from `check-reachability.ts`'s `FAUCETS` minus the shelf
  fields) and reads rows through `effectiveRows`.

### The lounge's kitchen and Stew's pies (W18)

- **D40 — *Withdrawn.*** Nobody orders pizza: no menu line, no claim amenity, no change to `order.yaml`, `menu.yaml` or `Menu`.
- **D41 — The kitchen is an ordinary place row**, of the bar's own class after front-page (probe 1). There is no `Kitchen` class and
  there are no tickets: with nobody ordering, the rooms themselves say what is owed.
- **D42 — The cook's seat and `caters`.** `business.yaml` gains position `cook` (headcount 1, `fulfills: [cooking, baking]`,
  `wageRate: 1`, `station: /world/lounge/place/kitchen`, duty `/lib/behavior/caters`), held by Stew beside `cleaner`. Seat config:
  `kitchen`, `serves` (the warren), `setsOn: table`, `staleAfterS`, `dishes: [{ recipe, with? }]` = red, red with olives, white.
  `caters` (kernel brain, `kind: 'work'`, claims `hands · body`) takes the first that applies each beat: holding a dish → walk to the
  nearest room owed one and set it on the surface (the approved line), or back to the kitchen counter if none is owed; standing
  beside an empty or stale dish → carry it to the bin; a room is owed one → bake at the kitchen (`CraftingApi.craft`; the
  lone-hand rule makes him the maker). It moves by `ctx.goTo`, one visible step a beat. A craft refused for want of an input
  is a quiet no-op until the shelf is restocked.
- **D43 — What a room is owed.** A member room of the warren with a person in it and no dish with portions left on its surface.
  `caters` reads the warren's own member list (`Warren.getMembers()`, probe 1), so the cost is the live rooms, a handful (P36), and
  only on his deliberation beat.
- **D43a — Which pie: one method, no meaning.** `nextDish(dishes, room)` in `caters` returns the next in turn, counted by dishes this
  seat has set down (runtime; a restart begins again at red). It takes the room so the lounge's own build can answer by
  room later (lounge-slate § *The room as an arrangement*). No palate, culture or person is read (R11, R17). White pizza is W13's
  recipe; olives are already on Market Street.
- **D44 — Two seats, one body.** `tidies` keeps its band. `caters` answers `wanted` too, but `idle` while the restroom's band is below
  what the house keeps (one `Commons.past()` read), so a restroom that needs him comes first, then pizza (R12). A dish already in
  his hands is delivered before anything else. Soak S1 measures a month of both.
- **D45 — The oven and the supply.** ⚠ *The class is re-planned: § W0 — answers.* `/world/lounge/thing/kitchen-oven`: class `Oven`, `burnTemperatureK: 700`,
  powered by the lounge's `mana-main` (the shipped `ManaPowered` consumer — it is arcana's pack mixin, so the row's
  class is arcana's powered oven if one exists, else a `Powered` implementer in the kernel; probe 4). Red pizza:
  `C/trade-baking/content/recipes/red-pizza.yaml` — dough, tomato sauce (a dish as an ingredient), cheese, olive oil,
  basil; `upTo: 3` toppings; `requiresHeatK: 650`; `portions: 8`, *slice*. Stew bakes what his seat's `dishes` list says and
  tastes nothing (R11). Par lines
  for flour, yeast, olive oil, cheese, tomatoes and basil join `business.yaml`; Market Street's grocer and
  greengrocer gain the six lines. **Prices** (the requirements leave them to the plan; from their making, against
  the shipped sugar 1 / syrup 3 / coffee 6): flour 2, yeast 1, olive oil 3, cheese 3, tomatoes 1, basil 1; the
  waterskin 3 as the requirements state. Pizza is on no menu, so it has no price
  to state.

### The meal (W16)

- **D46 — `eat` decides; the controller words.** `Eating.eat(food, utensils, { quick })` returns
  `EatOutcome`, which gains `{ ok: true, meal: true, … }` and reasons `already-eating` (with the other food's name),
  `burnt`. It is a meal when the body's posture is `sit`, `quick` is not set, and the body is `Engaged`
  (a person). Otherwise it is a bite: the whole portion at once, as today. An animal and Stew never reach the meal
  arm (the animal eats through `Bonded.eatFood`; a made body is refused before either).
- ⚠ *D47–D51 as built (W16): the note under W16.*
- **D47 — `MealEngagement`.** ⚠ *Durative, not sustained: § W0 — answers.* A `SustainedEngagement`, `type: 'eating'`, slots `{hands}`, `cancelable`,
  `interruptibleBy: {posture-changed}`, `replaceableBy` every activity type that claims `hands` and the combat
  participant type (the `OperationEngagement` precedent) — read from a registry-wide list if `replaceableBy`
  accepts a wildcard, else the scheduler gains `replaceableBy: 'any'` (probe 11; G4). `getHost()` is the food, so
  its destruction ends the meal. It holds the portion (kg), the bites left, and the savor read taken once at the
  start (one liking line, one exposure, one afterglow).
- **D48 — Bites.** `n = clamp(round(portionKg / 0.04), 3, 12)`. Length in game seconds:
  `eating.mealMinS + (eating.mealMaxS − mealMinS) × min(1, portionKg / 0.4)` with 780 and 1,200 (13–20 game minutes;
  3.1–4.7 real minutes at the 4.25× clock), scaled down in proportion below 0.1 kg. One `ScheduledEmission` at
  `length / n` takes a bite: `takePortion`-sized mass off the food (or litres out of the dish) and
  `ingestSolid` for exactly that much, so `n` bites equal one quick portion to the gram (drive 26; unit test).
  The utensil is claimed and dirtied once; crumbs fall once, at the end.
- **D49 — Every ending, and where it is caught.**

  | ending | caught by | line (requirements) |
  |---|---|---|
  | finished | the last bite → `SchedulerApi` completes it | *You finish the slice.* / peers *finishes the slice.* |
  | full | a bite's `ingestSolid` accepts less than asked | *You're full, and leave the rest.* |
  | `cancel` | `cancelled` | *You leave the rest of the soup.* |
  | you stand, lie down, mount | `Posed.setPosture` → `cancelByPredicate(… interruptibleBy.has('posture-changed'))` | same |
  | you walk off | the shipped crossing site in `LocomotionLogic.go` cancels `eating` beside work | same |
  | you sleep, pass out | `fallAsleep` sets posture `lie` → as standing; unconsciousness is checked at each bite | same |
  | you log out or drop | the body is retired; engagements are runtime only; nothing to say | — |
  | you are attacked | `replaceableBy` the combat participant | same |
  | the food is taken, eaten by others, or destroyed | each bite re-checks reach and portions; `host-destroyed` | *The bowl is empty.* |
  | a restart | `cancelForRestart` (`restart`) for the connected; nothing persisted for anyone | *You leave the rest…* then the reboot's own lines |
  | other hands work | `replaced` (G4) | *You leave the rest…* |

  Peers see only the two approved lines (sitting down to it; finishing or leaving); never a bite.
- **D50 — A restart loses (P32):** the meal in progress (the food stays as eaten so far wherever its place keeps
  it; the eater is sitting, not eating), whose turn it is among Stew's pies, a pending person
  offer's prompt, the scheduled bite timers, an NPC's seat on a stool mid-drink. **Kept:** portions left, bite marks,
  makeup and extents, dose, pickle age, seasoning, palates (D56), diets, pieces on a table in a kept place, a sore
  tongue (a shipped affliction on the body's record).
- **D51 — `look`.** `EatingMixin` contributes a markup augmenter line *Iffy is eating a slice of red pizza.* while
  `currentMeal()` is non-null; `PortionedMixin`'s augmenter says how many portions are left and *ragged* when so;
  a half-eaten dish reads through the shipped bite line. The activity line and its stop control are the shipped
  `EngagementStartedNote`. The inspection card reads the same augmenters (*no new card*).

### Palates (W14)

- **D52 — One parents seam.** `Palate.bornDraw` becomes an `Inheritance` read (wearables' value class): each note's
  born offset is a locus with mean 0, spread `width × palateSpread()`, heritability from the species' palate
  profile (default 0.5), seeded on `bornKey()`, parents from `Organism.bodyHeritage()`. `Palate.heritage()` and
  `Olfactory`'s call of it are deleted. With no parents the draws differ from today's in distribution only (a
  normal for a uniform); nobody has a taste yet to lose, and the deploy resets content.
- ⭐ *D52 as built (2026-12-28):* `Palate.bornOffset(locus, deviation)` for tastes, likings (dishes among them) and the nose alike; `heritage()` is gone. `Inheritance`
  took a second kind of measure, `OffsetSpec { deviation, heritability }`: a taste's mean is 0, where `mean · (1 + spread · z)` is 0 for everybody, and `scoreOf` was 0 too, so
  two known parents would both have counted as ordinary. The parents' tastes are **their own read** (`BodyHeritage.offsets(locus)`), not entries beside stature and foot: a size
  is one of two, and a note is one of as many as anybody writes. The deviations are the old flat draws' own (0.5, 0.3 and 0.2 either way, over √3: 0.29, 0.173, 0.115).
  ⛔ **Every existing character's tastes change, once**: a new draw has a new answer, though the key is the same. Blood, size and what anybody has learned do not change.
- **D53 — Lived familiarity covers tastes, aromas, sensations and dishes.** `exposures` keys become the note's own
  id (a taste word, an aroma path, `sensation:<word>`) or `dish:<foodKey>`; an entry is `{ n, at, run }`. `n` rises
  by one **at most once per key per game hour** (so a ten-bite meal is one exposure) and is read as
  `n × 0.5^((now − at) / exposure.halfLifeS)` (28 game days): tastes fade. The familiarity bonus is
  `min(0.3, 0.03 × decayed n)` as shipped. The cap of 64 keys evicts the stalest, as shipped.
- **D71 — Fond memories.** When a meal finishes and `share-meal` is raised (D64), the dish's familiarity gains `n += 2` instead of 1, so
  food eaten in company grows on you faster and fades by the same half-life. No new field and no line.
- ⚠ *D54 as built: the mouth forgets half a run in eight game hours, in place of a window that shuts after a day. A window measured from the last
  helping never shuts on somebody who has the same breakfast every morning; a half-life does. Five in a row still costs 0.45 and the next day 0.*
- **D54 — Palling.** `run` counts consecutive servings of one `dish:` key within `palling.windowS` (one game day);
  liking for that dish loses `0.15 × max(0, run − 2)`, floored at −0.45, and `run` resets once the window passes
  with the dish uneaten. Five in a row is plainly worse; the next game day it is good again (drive 22).
- ⚠ *D55 as built: a childhood is fifty meals shared among its foods (ten each for the hold's five, 3.6 each for Terminus's fourteen), in place of
  ten for every food, which would have made a port that eats everything fonder of everything than a hold is of its cheese. Its bonus stands beside the
  lived one with a cap of its own, or a month of eating would have made a stranger and a native the same.*
- **D55 — Raised.** `culture.foodways: [{ food, expresses }]` (`food` a material path or a recipe path).
  `raiseIn` gains step 4, **once**: when the palate's `childhood` is empty, `seedChildhood(foods)` writes, for each
  food's notes and dish key, a familiarity of `childhood.n` (10, the shipped cap's worth) stamped at mint. It is
  read exactly like `exposures` but with `childhood.halfLifeS` (one game year): childhood favorites fade slowly,
  and lived familiarity fades toward them. **Nothing stores or reads the culture**: the palate keeps notes, and no
  member is named for culture or upbringing, so `lint:no-degree`'s closed reader set does not grow (the added read
  is inside `raiseIn`, an allowlisted reader; its count for `Persona.ts` is unchanged because no new
  `CultureApi.cultures()` call is added). `lint:cultures` learns the `foodways` field and checks each `expresses:`
  and each `food` path.
- **D56 — NPCs keep what they learn.** `PalateMixin` declares `hydrationSource: { name: 'palates', required: false }`
  and `hydrateFromSource(host)`: **skipped** for a host that keeps its own record (an `Avatar`, a kept animal — the
  fields ride the spine as today) and for a host with no durable identity (an `Extra`: *while it exists*);
  **read** for a singleton `Cast`. A `PalateRecord` (`{ owner, exposures, aversions, childhood }`, keyed on the
  identity path) is written when a non-record host's palate changes, debounced to once per game hour and at
  destruct, and only once it has learned something. **Bounds:** the same 64 / 32 caps; `childhood` at most 48 keys;
  the document is a few kilobytes. **P6:** collection `palates`; `reset: wipe` (as `holder_snapshots` and `beliefs`
  — *the same limits as a player's*); depends on no other collection (a stale key names a note nobody serves and is
  evicted by the cap); written for Cast rows only. **P24:** one writer (the host's own palate, whose in-memory map
  is authoritative), so a whole-document replace cannot race another writer.
- **D57 — Authored tastes.** `favorites: [<food>…]` on an NPC row (`declines:` went, R38); a favorite is a standing +0.3 on
  that dish key. Absent, a Cast's tastes are its born draws and its upbringing's foodways.
- **D58 — Cost per mouthful (P36).** `liking` is O(notes in the mouthful): one map lookup per note in `exposures`
  and `childhood`, one curve read, no walk of either map. A meal reads it once. `expectedLiking` for a menu is
  O(lines × notes) and runs when an NPC is hungry, not on a tick.

### NPCs choose (W15)

- ⚠ *D59 as built: "else 0" for a dish nobody has had would have settled everybody on coffee for life: it is the cheapest unknown, it reads 0.06, and
  0.06 beats 0. An unknown dish is a hunch, 0.4 give or take a born 0.3, so a person tries what they fancy until something is as good as they hoped. What
  they made of a dish is kept on its exposure (`liked`), which the plan's `{ n, at, run }` had no place for.*
- **D59 — `chooseFare`.** `NPC.chooseFare(offers)` replaces `chooseFood`: among what a counter stocks **and** what a
  menu in reach lists, at or under the shipped spend share of its balance, it takes the highest
  `palate.expectedLiking`, skipping anything it declines. `expectedLiking(foodKey, flavor?)`: the remembered
  liking of that dish key if it has eaten it; else the liking of the flavor when one can be read without a
  mouthful (a good on a shelf: `flavorOf`); else 0. Ties go to the cheaper. `seeTo` then uses `buy` or `order`
  as a player would.
- **D60 — Off shift with company.** `frequents` gains one step: seated at a place with a menu in reach, once per
  visit, it orders by `chooseFare` and drinks or eats what arrives (sitting, so food is a meal). It still never
  works a shift's hours.

### Diet and the table (W17)

- ⚠ *D61 as built: the gate is on `declaredTo`, reached by the asker's own `dietOf(person)`, because a controller is no body and could not pass a gate that asks who is standing there. A word is kept as it is said, and a food is its name,
  the last word of it, or a keyword its row also files it under as a tag; `lint:producers` has no say, a test reads the shipped rows. ⛔ **No cap**: a seventeenth would need a line nobody has approved.*
- **D61 — Diet.** ⛔ **Superseded by R38 (2026-12-29): removed.** `declare(word)` accepts one of the kinds *meat, fish, milk, eggs, nuts, wheat, alcohol* (each a
  material tag; the list is the requirements' and lives in the `diet` view's help and a reason row, checked against
  tags by `lint:producers` arm T's tag index) or any word that resolves to one food material by keyword; anything
  else is `no-such-food`. Capped at 16. Eating a declared food does nothing and says nothing. An animal's
  species diet is untouched and unrelated.
- ⚠ *D62 as built: a surface had no capacity to refuse with (`on` bounds nothing), so *room for six* is its edge, 0.6 m a person, by its authored size, and a table of unknown size is never refused. The Empty Chair is not derived: what stands on a
  table cannot say who laid it, nor tell a place nobody took from a spare plate, so whoever laid it remembers doing so until a meal is had there.*
- **D62 — Arranging keeps no state.** `arrange` reads the setting (the named one, else the premises' house-rule
  `norm: { setting: <word> }` — P37, a clause of the holder's `law` document through `LawCatalogue.normAt` — else
  `plain`), counts seats at the table (posture slots within reach of it) when no number is given, gathers clean
  pieces in reach by kind, and places them with `ContainmentApi.move(piece, table, 'on')`. *Already laid* is
  derived: the table already holds that setting's pieces for that many places. *Room for six* is the surface's own
  capacity refusal. Dishes get dirty by the shipped use-and-claim. **The Empty Chair** is derived at a meal's end
  at a table: places laid (the count of the setting's first per-place piece on it) exceed the people who ate there.
  Settings shipped: `plain`, `bar`, `shared`, `hold` in `C/base-library/content/place-settings/`; `tea` in
  test-fixtures. The norm key `setting` joins `NORM_KEYS` beside wearables' `footwear`.

### Water, tropes, the floor, tools

- ⚠ *D63 as built: every body carries the stock and only a person's sweat spends it (a species row or field would have left 27 blanks in `lint:species-classes`);
  no `sodium` amounts on rows: what food tastes salty with is the salt in it; and the cost is by the heat the sweat carried off, not by the hydration it was
  charged, which is about two hundred times too little water (a 7 MJ day costs 1.7 points of hydration).*
- **D63 — Salt.** Reserve `salt` (seeded full on the hominid kind; no floor effect). Sweat (`ThermalRegulation`'s
  shed, already priced in hydration) costs `body.sweatSaltPerL`; nutrient route `sodium` refills it from food by
  amount (D7). Hydration credited by a drink is multiplied by `0.5 + 0.5 × saltShare`. No word, no gauge (G11).
- **D64 — Beats.** `share-meal` (roles eater · companion; raised at a meal's finish for each other person who ate
  from the same dish or at the same table within it), `finish-plate` (eater · cook; raised at *finished* when the
  dish's maker is present), `leave-place` (host; ⚠ as built, no `absent`: W17), and `provide` for a person (provider · provided;
  raised when an offered mouthful is accepted or a dish someone else made or bought is finished by a body that was
  hungry and had no means — `needy` param from the shipped discomfort band and balance). All non-durable, raised
  by `EatingMixin`, which becomes the eighth seat of `NarrativeApi.occurred` (`lint:characterization`'s seat list
  rises by one: the caller audit is this paragraph — the eater's body is the one object holding eater, cook and
  companions at that moment). `BEAT_VOCABULARY_VERSION` goes up by one from whatever wearables leaves (3 → 4, or
  4 → 5). Tropes in `C/morality-commons/content/tropes/`: `breaking-bread` (`once-per-other`, `strangerTo`),
  `the-host`, `the-cooks-thanks`, `the-empty-chair`; `the-bad-meal` gains the person cast. R5 (*a little, and less
  each time*) is each trope's `repeat`. No number is written in code.
- **D65 — The floor and the table.** ⚠ *A row is not enough: § W0 — answers.* The lounge's own floor row (extending the floor kind) states
  `restQuality: 1.4`, keywords `cushions`, and sheds soil (`shedsSoil: true` on the floor's `Soilable` — if no such
  switch ships, the row's `soils:` policy that the snow/rain floors use; probe 8) so crumbs and pie do not stay.
  `/world/lounge/thing/brass-table`: a low `Fitting` placing surface, in `place/lounge.yaml`'s `props:` so every
  budded room has one; it soils normally. The description is the requirements' text verbatim.
- **D66 — Sleep's middle band.** `sleepThroughAbsence` (`Character.ts:471`) gains the band
  `sleep.fairNight ≤ quality < sleep.goodNight` → *You slept all right.* (G10).
- **D67 — Dozing off and waking.** A place may state `arrivalWords` — reused if a field for it ships (the office's
  exit already authors `messageIn`); else two row fields on the lounge place, `signOutLine` and `signInLine`, read
  at the one site that retires a signed-out body and the one that seats a session's body, each a
  `MessageApi.scene(body).toPeers(…)`. A dropped connection says nothing until its hold runs out (the retire site
  is already that moment). ⚠ Both sites move in sweep-2 (W18 waits).
- **D68 — Tools the drive owes** (a state no wizard tool can stage today):

  | tool | stages | for steps |
  |---|---|---|
  | `testharness palate-stage <body> <food> <times> [over <duration>]` | exposures as if eaten that often over that long | 17, 21, 22 |
  | ~~`testharness body-need`~~ ⚠ *ships already:* `testharness pool <body> <key> <0–100>` sets any reserve (`satiation`, `hydration`; `salt` when W16 seeds it) | a reserve level | 23, 26, 31 |
  | `testharness clock-advance` (shipped) | malt, mash, pickles, kimchi, a night away | 2, 14, 15, 22, 35 |
  | `eval` + `clone --into` (shipped) | a pig's shoulder, filthy hands (`soilFrom`), no flour in the kitchen | 6, 28, 32 |
  | a waterskin handed already holding `fouled-water` (W0 probe 13: the reach runs clean in spring) | doubtful water | 31 |

## ⭐⭐ Host placement

| new | host | what composing it claims about the rest of that host |
|---|---|---|
| `changes` | `CompositionEntry` | nothing for non-food: absent unless a kinetic walk wrote it (**H3**) |
| `flavor` clause, `advanceParts` | `KineticChange` / `Kinetics` (value classes on material rows) | a clay or glaze row never states `flavor`; the walk skips a part whose material has no kinetics |
| `changesCheckedS` | `BulkPayload`, declared from `Kinetics.ts` | absent on every non-food pool (sparse, like `dose`) |
| smoke on a solid | `Provision` (every food can be smoked) | not `Thing`, not `Good` |
| `pinch` | `EdibilityMixin` (materials that are food) | not `Material` |
| `sensations` | `EdibilityMixin`, as `pinch` (review ruling 1) | not a class per feeling: any author's row may state one |
| `servedHot` | `Recipe` (W5) | a dish's kind is its recipe |
| `PortionedMixin` | `PortionedFood`, `Loaf`, `Wheel` | **not `Provision`**: an egg or a lime would answer *cannot be cut* forever. No guard re-narrows: every host is a whole. |
| meal start, bites, `currentMeal`, the `look` line | `DiningMixin` on `Character` (W16; the last of it moved off `EatingMixin` by review ruling 1) | an animal answered *no meal* forever |
| `declines` and its three methods | `DietaryMixin` on `Character` | every person may say so; an animal's diet is its species' and stays there ⛔ **Removed (R38, 2026-12-29).** |
| `exposures` (widened), `childhood`, `favorites`, `expectedLiking`, `hydrationSource` | `PalateMixin` on `Creature` | animals keep learning as shipped; `childhood` **H2** |
| `posture-changed` call | `PosedMixin` (**H4**) | every posture change of every body |
| `salt` reserve | species rows; routed in `MetabolicMixin` | **H5**; a host lacking the reserve is a no-op, the shipped rule for every slow stock |
| the cook seat, par lines | the lounge's `business.yaml` | — |
| `chooseFare` | `lib/npc/NPC.ts` | every NPC with a purse; replaces a member that was already there |
| `setting` norm | a provision of the holder's `law` document | P37: not a field on `Location` or the table |
| doze/wake words | the lounge place row | every other place states none and says nothing, as today |

**P21 check.** `EatingMixin` goes from 3 members to about 14 with one persisted field. It is one concern (the act of
eating) and already a mixin of its own; `lint:mixin-clusters` is the tripwire, and if it splits the mixin the
honest cut is the meal's members onto their own `Character` mixin. The cluster
is about ten.

## Convention conformance

- **`props:` / `cast:`** — every new fixture is placed by its place's `props:`; Stew stays `cast:` in the bar. No
  `container:`, no `populates:`, no `hydratorClass:`.
- **Locations** — the kitchen is a place row with authored `coords` beside the bar (0,2,0 is the office; the
  kitchen takes a free neighbour cell, an exit pair, and the barred back door as a fixture, not a way).
- **Persistence per content (P6)** — the kitchen row chooses its class by what the bar is after front-page (a kept
  hall: flour on the counter stays); lounge rooms stay unkept (G13). `palates` as D56. `declines` on the body's own
  record. No class persists everything it hosts.
- **Namespace** — kernel classes under `S/platform/{thing,place}`, mixins and values under `S/lib/<subsystem>/`,
  the brain under `S/lib/behavior/`, controllers under `S/platform/idea/cmd/<category>/`; larder rows under each
  trade's own root; sensations and settings as document kinds in `base-library`. No pack gains an Api, a logic
  singleton or a free helper.
- **Module scope** — declarations only; `CraftingApi` already ends with `decorateApiClass`.
- **Imports** — packs import the kernel by package specifier; `Loaf` and `Wheel` import `PortionedMixin` from
  `@saxonberg/server/mud/lib/craft/Portioned` (add to the server's `exports` map if `lib/craft/*` is not already
  globbed).
- **Verbs on objects** — `eat`, `cut`, `takePortion`, `declare`, `seedChildhood` are methods; `season` is the one
  orchestration and takes a request.
- **P3** — every new failure is a typed refusal with a reason row, a skip on a read that finds nothing
  (`expectedLiking` → 0, `declaredTo` → `null`), or a throw (a recipe with an unknown key; an output row that is not
  `Portioned` for a recipe stating `portions`). `routeIntake` no longer defaults silently on missing amounts.
- **P4** — no `?.()` on a name a pack defines; `caters` reaches the warren and the kitchen by kernel classes.
- **P5** — the four new controllers read arguments and word outcomes; `GetController` and `CutController` gain
  words only.
- **P7** — nothing boots. Sensation and setting rows load by path or with their small catalogue on first use; `caters` reads its seat's config.
- **P18 / P20** — no row line is deleted for equalling a default. **P22** — no shim: renamed `wedgesPerWheel`,
  widened `exposures` keys and the deleted `heritage()` are cleared by the content reset the deploy already takes
  and the nightly `holder_snapshots` wipe; the MR says so. **P23** — n/a (no protected subtree). **P25** — the diet
  kinds and the cookware capabilities are the engine's and the trade's vocabularies respectively; settings,
  sensations, seasonings and foodways are rows, and the second-instance test is the testbed's `tea` setting and
  Terminus' foodways, which need no code. **P27** — n/a. **P28** — *a meal only while sitting* narrows how `eating`
  starts; no other producer of that engagement exists. *Portions only by cutting or eating*: recipes also draw
  them (D31). **P29** — a `place-setting`, a `sensation` and a recipe are documents a titleholder may write: none
  reaches an office, the crawl, law, standing or money (a recipe's free line is free only where a house lists it
  unpriced, which is the house's own pen). **P30** — the offer prompt goes to the recipient's connections, which is
  what a prompt is; `diet` answers go to the asker. **P31** — `maker` is attribution by identity path, read by the
  harm ledger; nothing new stores a name. **P37** — D62.
- **Gates this build must pass, by name:** `lint:producers` (new), `lint:reachability`, `lint:content-refs`,
  `lint:bills`, `lint:menu-staff`, `lint:doneness`, `lint:perishable`, `lint:pathogens`, `lint:acidity`,
  `lint:aromas`, `lint:mass`, `lint:material-classes`, `lint:capabilities`, `lint:closed-vocabularies`,
  `lint:cultures`, `lint:no-degree`, `lint:characterization`, `lint:tropes`, `lint:reason-rows`,
  `lint:command-views`, `lint:view-keys`, `lint:one-word`, `lint:subcommand-words`, `lint:verb-collisions`,
  `lint:controller-decisions`, `lint:controller-gates`, `lint:object-verbs`, `lint:lib-statics` (must fall, not
  rise: `BlendLabel`), `lint:api-gates`, `lint:mixin-clusters`, `lint:mixin-shadows`, `lint:mixin-names`,
  `lint:mixin-order`, `lint:reconcile-chains`, `lint:schema` + `pnpm gen:schema` (the `palates` doc),
  `lint:document-kinds`, `lint:folders`, `lint:row-repeats`, `lint:instanceable`, `lint:counters`,
  `lint:shopfronts`, `lint:restrooms`, `lint:roster-stations`, `lint:act-effort`, `lint:field-meta`,
  `lint:laws`, `lint:wire-content`, `lint:drive-scripts`, `lint:soak-drives`, `lint:test-bootstrap`.

## Waves

Twenty waves, `W0`–`W19`, two of them in halves (W10a/b, W13a/b: each half is one agent and one commit). Each ends at a commit, is landable alone, and is sized for one delegated agent. **No wave
has a measured time basis**; the only measured costs on this ground are a fresh world boot after `reset:db` (10.5
minutes, sweep-2's W5) and the full suite (about 15 minutes), so a wave that needs a world is planned around one
boot. Every wave is gated by `pnpm test:near`, each touched pack's own vitest, and the lint gates it names, run by
name; `lint:family` and `pnpm test` run once, at code-complete (W19). One agent works in this worktree at a time, so
waves run in sequence; *independent of* says which could be reordered or handed out without waiting.

### Waiting on siblings

| sibling | what W0 re-checks | waves that wait | waves that do not |
|---|---|---|---|
| **front-page** (merges first) | the bar's class (`PersistentHall`?), `business.yaml`'s shape (`openingOrders`, the duty's `shelf`/`board`/`bench`, cleaner headcount 1), the lounge's board and bench rows, the grocer's and greengrocer's counters | **W18** only | everything else |
| **wearables** | `S/lib/species/Inheritance.ts`, `Organism.bornKey()` / `bodyHeritage()`, what its W1 left in `Palate.ts` and `Olfactory.ts`, `BEAT_VOCABULARY_VERSION`, `NORM_KEYS` | **W14**'s D52 sub-step, **W16**'s vocabulary bump, **W17**'s norm key | W14's D53–D58 can land first if wearables is late; D52 then lands as its own commit after the merge |
| **sweep-2** | where `Freshness`'s model lives (`MaterialApi`/`MaterialLogic`), `material.servingKgOf()`, `ThermalDose`'s statics, `PlayerMixin`'s `enter`/retire members, the `lint:lib-statics` and `lint:api-gates` baselines | **W18**'s D67 (the two session sites) | W2, W3, W4, W9 touch moved symbols: each merges master first and uses the names it finds; no design depends on where they sit |

**W0 — probes, baselines, no product code.** Merge master; run `./tools/wt-status`; record which siblings have
landed. Probes (each answered in this plan, in place, before W1): (1) the bar's class, `Warren`'s member read and
the lounge host's free neighbour cell for the kitchen; (2) *withdrawn with ordering*; (3) whether one catalogue Idea can be `catalogued.by` for two kinds; (4) the class a mana-powered oven row names
(`C/arcana/src` for a powered firebox; the lounge's `mana-main` row); (5) where `RUINED_BAND` is applied on the
plated routes; (6) what `eat` tells Stew today, in a world; (7) `CraftingApi.craft`'s gate; (8) the floor kind's
class and whether a floor can shed soil by a row value; (9) whether `lint:view-keys` pins option names; (10) how a
view states *requires either mixin*; (11) whether `replaceableBy` admits a wildcard and how a sustained engagement
is completed (`SchedulerApi`'s *end on its own terms* static); (12) R14 — try the by-hand loaf in a world (knead
dough, proof, bake without `cook`) and record where it stops; (13) the testbed's dirty reach and a waterskin filled
from it; (14) `BulkableLogic.transfer`'s maker rule at a top-up; (15) `look`'s listing of a table with six things on
it; (16) where `get`'s binder resolves `from`, and how a `Portioned` source can answer for its portion noun (D69). Baselines: every ratchet this build can move, read with `--list`-style output and written here;
`scripts/flavor-census.ts` (D9) written and run → `docs/plans/food-and-drink/flavor-census-before.md`.
*Acceptance:* every probe has an answer or a re-planned wave; the *before* census is committed.
*Commit:* `plan(food): W0 — probes answered, baselines, the flavor census before`.

### W0 — answers (2026-12-25; probe world booted clean from `reset:db`, 10 min 48 s)

| probe | answer | evidence | what it changes |
|---|---|---|---|
| **1** the bar's class; the warren's read; the kitchen's cell | On front-page `/world/lounge/place/Bar extends PersistentHall` (unmerged). `Warren.getMembers()` is public, prunes dead rooms, and holds **lounge rooms only** (the host too; never the bar, office or restroom). Taken cells: host 0,0,0 · bar 0,1,0 · office 0,2,0 · restroom 0,0,−1 · satellites around the host at the five `STAR_DIRECTIONS`. **Free beside the bar: east 1,1,0** (and west −1,1,0). | `origin/build/front-page:…/lounge/place/Bar.ts`; `lib/place/Warren.ts:233`; `LoungeWarren.ts:98–104, 262–320` | W18: `place/kitchen` at `{1,1,0}`, `PersistentHall`, an ordinary `east`/`west` pair on the two rows (the bar's `south` is the warren's; nothing else is taken). `caters` reads `getMembers()` as D43 says. The lounge pack's `package.json` gains the packs its new par lines and recipe name. |
| **3** one catalogue for two kinds | **No.** Nothing forbids two kinds naming one `catalogued.by`, but none does; `AromaCatalogue.ensure` refuses a document whose kind is not `aroma`, and the service's `parse(data, path)` is never told the kind. The shipped base `DocumentCatalogue<T>` is the shape for a new one (a `kind` and a `parse`). | `AromaCatalogue.ts:87–92`; `lib/document/DocumentCatalogue.ts:38–62`; `DocumentLogic.ts:421, 1699` | W5 takes N2's fallback: `SensationCatalogue extends DocumentCatalogue<Sensation>`, reached as `PerceptionApi.sensations()`; W17's `PlaceSettingCatalogue` the same way, `ContainmentApi.placeSettings()`. ⚠ Both accessors state their gate (`Public`: vocabulary, no reader-dependent answer), because `lint:api-gates` is at its ceiling. |
| **4** the mana oven's class | **None exists.** Arcana's consumers of `ManaPoweredMixin` are the lamp, the cell, the converter, the reclaimer and the terminals; no pack ships a fire that is not a fuel bed, and `reachableHeatSource()` answers only a `Burner`. The kernel's `PoweredMixin` is a protocol (is the supply on), not a heat source. | `C/arcana/src/thing/*`; `Thermal.ts:361, 1172`; `lib/supply/Powered.ts` | **D45 re-planned** (below). |
| **5** `RUINED_BAND` | One site: `ThermalDoseMixin.writeDownIfRuined`, a graded **solid**, on its own reconcile. **No pool is ever written down**: `applyDoneness` stamps the dose on the payload, and `craftImpl` then sets `payload.grade` from the inputs. By hand neither happens: `mintVessel` never calls `applyDoneness`. ⚠ And the authored branch of `applyBulkOutput` returns before `applySpoilage` **and** `applyDoneness`, so dough, juice and syrup launder their inputs' spoilage. | `ThermalDose.ts:161, 689–707`; `CraftingLogic.ts:1845, 1895–1905, 3271–3415, 3735–3750` | W2: `stampBatch` runs spoilage and doneness on every branch, and applies the ruined band **after** the grade is known. |
| **6** `eat`, for Stew | ⚠ **He can eat.** A player given his species and a powered lifecycle was told *You eat the risen and browned, hollow when you knock it with a spoon. It is delicious.*, and after three loaves *You're too full to eat a loaf of bread.* (`taste` already refuses: *You have no sense of taste.*) Stew himself was not made to eat: nobody can compel him, so this is his body's answer, not his transcript. | world; `EatController.ts:42`; `Metabolic.ts:1317` | W16: `Eating.eat` refuses a made body first, reason `not-an-eater`, worded by the shipped *You can't eat.* (D46 assumed this shipped). W15: `chooseFare` asks the same thing. |
| **7** `craft`'s gate | The Api static states **no** gate (it is one of the 1,528); the logic method is `FromModule('/api/crafting#CraftingApi')`. | `api/crafting.ts:620`; `CraftingLogic.ts:113, 5470` | W8 as written: `season` states its gate, which is stricter than its siblings and keeps the ceiling. |
| **8** the floor's class; shedding soil by a row | `/platform/thing/Floor`; a place names its own floor row by `floor: { template }`. **No row value sheds soil**: `takesSoil()` is `!supportIsSlotted()`, true of every floor but water. ⚠⚠ **And a floor's `restQuality` is read only by somebody holding its ground slot.** `sleepThroughAbsence` lays a standing body down holding nothing, so everyone who signs out on their feet sleeps on *the ground* at 1.0 whatever the floor row says. | `lib/ground/Floor.ts:867`; `Place.ts:78–87, 768–800`; `Character.ts:434–446`; `Vitals.ts:2408–2432` | **D65 re-planned** (below). |
| **9** `lint:view-keys` | Pins schema **keys** (`verbs`, `requires`, `short` …), never an option's name. `--quick` moves nothing. | `check-view-keys.ts:22–46` | none |
| **10** *either mixin* | `A\|B` inside one `requires:` entry (`feed.yaml`: `GrowingMixin\|SoilMixin`); a refusal uses the **first** member's phrase. Every bonded body composes `EatingMixin` already. | `CommandLogic.ts:4427–4475` | W16: `offer`'s recipient is `requires: EatingMixin`; no alternation needed. |
| **11** `replaceableBy` | An exact list of types, no wildcard, and ⚠ **asked only of a `DurativeActivity`**: a `SustainedEngagement` in a slot is never replaced, so a meal as D47 wrote it would make `pour` answer *Your hands are busy with something else.* `SchedulerApi.complete(e)` ends any engagement on its own terms and calls its `onComplete`. | `SchedulerRegistry.ts:263–281, 350–376`; `api/scheduler.ts:84–100, 222` | **D47 re-planned** (below). |
| **12** R14, the by-hand loaf | It stops in **three** places. (a) **Water**: a build banks only from a *graded* holder; a water butt poured into the trough goes in as loose water, and the knead made *a portion of plain cooked fare*. From a graded bottle the same steps made dough. (b) **The bakery**: its two flour sacks ship empty (no `interiorAmount`), and it has no water or salt. (c) **The bake**: dough cannot be `put` in an oven, `bake` answers *not-learned*, and nothing else is offered. The only way through is proofed dough poured in a cook pot, `heat`, `plate … onto a platter`: it taught **Flatbread**, not Lean Loaf, and left bread standing in the platter as a pour. `proofed-dough` also carries the tag `dough`, both recipes ask 480 K, and `matchBuild` ignores the hold. In a cold shop (spring) the dough had not begun to proof after a game day. | world; `ManualBuild.ts:281–303`; `CraftingLogic.ts:2336–2370, 3271` | **W6 gains four tasks** (below). Drive 18 is short only somewhere warm: the dough wants 288 K or more. |
| **13** the dirty river | Clean on a new world. A waterskin filled at the Wharfside bank, and at the estuary's lower towpath, held good water; the test kit reads *traces of an outfall above here, thinned out*. The outfall is 0.6 against 17–18 m³/s of spring melt (about 0.03; `water.fouledAt` is 0.35), so the reach is dirty only in the driest months, which a blocking drive may not reach. | world; `WatercourseCatalogue.ts:1168`; `city-outfall.yaml`; ceramics-c's drive found the same | W16/W19: step 31 hands a waterskin already holding `fouled-water` (`hand(…, { interiorMaterial, interiorAmount })`, ceramics-c's staging). The tool table's *dirty reach (shipped)* row is wrong. |
| **14** the maker at a top-up | The destination's payload stands, maker included; the source's is dropped. ⚠ So where the destination has **no** maker the food becomes nobody's: a splash of unsigned stock in the pot hides the cook. | `BulkableLogic.ts:680–697, 540–570` | W2 (D6c): an unsigned destination takes the source's maker; between two makers, the larger mass's. |
| **15** six things on a table | Listed under *On it:*, alike things grouped (*a bowl +1 more, a table fork, a table knife, a horn spoon, a mug*). ⚠ With a table, a **table** fork and a **table** knife loose in one room, `look table` **asked which**: both cutlery rows carry the keyword `table`. (It bound the table once the table had just been looked at.) The table row is `/stuff/thing/fixture/fitting/table`, already in the cookhouse. | world; `LookController.ts:719–770`; `generic-objects/…/cutlery/table-*.yaml:8, 13` | W17: drop the bare `table` keyword from the two cutlery rows, or `arrange table` and `look table` will ask. No listing change is needed. |
| **16** `get … from` | The view's `source` arg: `~reachable`, `requires: [VisibleMixin, ContainerMixin\|PlacingMixin]`. A loaf or a wheel is refused there, before the controller: *a loaf of bread isn't a place*. `targets` binds first and an unmatched word arrives as an empty list with its `raw`, so `slice` reaches the controller. | world; `get.yaml:66–80`; `GetController.ts:60–125` | D69 stands: `requires` gains `\|PortionedMixin`, and the controller asks the whole **before** its *You don't find any* line, with `raw` as the asked word. ⚠ Do not put `slice` among the whole's keywords: `get slice` would pick up the pizza. |

**Re-planned in place by W0.**

- **D45 (W18) — the oven is one new arcana class, `ManaOven`** (`C/arcana/src/thing/ManaOven.ts`): `ManaPoweredMixin` over the
  kernel's `Oven`, with the lamp's battery bay. While the supply answers, it is lit and holds its `burnTemperatureK`; it has no fuel bed, so it
  gives no smoke and no exhaust, and it goes dark in the supply's own six words. It must answer `Burner`, because that is what the craft and
  `bake` ask. Not in *New substrate* until now. The alternative, a wood oven in a pocket room, contradicts the approved description.
- **D47 (W16) — the meal is a `DurativeActivity`**, its `duration` the length D48 already computes; the bites stay emissions. Finished is its own
  timer; *full* and *the bowl is empty* are `SchedulerApi.complete`; the rest are aborts as D49 lists. `replaceableBy` widens to
  `readonly string[] | 'any'`, read at the one conflict check, and the meal says `'any'`. ⚠ A crossing cancels only engagements that carry an
  `exercise` (`LocomotionLogic.ts:797`), so the meal is named there; it states no `effortW`. A rattled eater's meal is stretched, with the shipped
  line, like any act.
- **D65 (W18) — two kernel lines, not only a row.** (a) `Vitals.restRead`: a body lying on nothing reads the **room's floor** (`restQualityAsKept()`),
  and the reason *ground* is given only when that is the ordinary 1.0. Every other floor ships 1.0, so no other night changes. (b) An authored `shedsSoil`
  on `FloorMixin`, read by `takesSoil()`: false on a cushioned floor. Without (a), drive 35's *You slept all right.* cannot happen to somebody who
  signs out standing.
- **W6, for R14 —** (1) `ManualBuild.receivePour` banks water from an ungraded holder at the shipped *fair* default, as `CraftingLogic.collectCandidate`
  already reads it (the cook pot takes a pour through the same method, so drive 4's stew by hand needs this too: read, not driven); (2) `matchBuild`'s tie goes to the recipe whose slot tag is the narrower one, then to the nearer hold; (3) a build that matches a
  **tangible** recipe mints that recipe's thing at the terminal and asks for no dish; (4) the bakery's sacks are filled and it gets water and salt. The
  verbs are the shipped `pour` · `knead` · `heat` · `plate`; no new word. The learned line says *try `cook flatbread`* for a thing you `bake`: the verb is the
  recipe's trade's to name.

**Siblings on 2026-12-25 — none has landed** (`origin/master` is `1baae2c87f`, already in this branch).

| sibling | has | has not |
|---|---|---|
| **front-page** (!927) | `Bar extends PersistentHall`; `business.yaml`: `openingOrders`, the `restocks` duty's `shelf · rack · bin · board · bench · reward`, cleaner `headcount: 1`; the lounge's own works board and receiving bench; the opening rail as `props:`. It raises `lint:wire-content` to 145 and `lint:mixin-clusters` to 44 | touched the grocer's or greengrocer's **counters** (only the jar and produce-bag kinds and the carrier) |
| **wearables** | its W0 (the verbs `wind`/`adjust`, moved goods) | `Inheritance.ts`, `bornKey()`, `bodyHeritage()`, any edit to `Palate.ts` or `Olfactory.ts`; `BEAT_VOCABULARY_VERSION` is still 3, `NORM_KEYS` is still `upkeep · staffWash · at` |
| **sweep-2** (through its W6a; 84 commits behind master) | `Freshness`'s model on `MaterialApi`; `material.servingKgOf()`; `lib/connection/Player.ts` with `enter` and the sign-out; ceilings `lib-statics` 321, `api-gates` 1525, `wire-content` 141. It edits `Bulkable`, `Composition`, `BlendLabel`, `BulkableLogic` and `CraftingLogic`, all W2's files | `ThermalDose`'s statics (still 24) |

**Baselines** (this branch, measured; count / ceiling). ⚠ `lint:characterization` is already at seven seats, so D64's rise is **7 → 8**.

| gate | now | gate | now |
|---|---|---|---|
| lib-statics | 326 / 326 | api-gates | 1528 / 1528 |
| characterization: seats · regard rows · regard writes | 7/7 · 13/13 · 2/2 | reason-rows: unrowed · legacy wordings | 955/955 · 564/564 |
| controller-decisions: tokens · durations | 487/487 · 38/38 | controller-gates | 10 / 10 |
| **material-classes: data gaps** | **6987 / 6987** | mass | 185 / 185 |
| mixin-clusters | 43 / 43 | mixin-shadows | 50 / 50 |
| mixin-order · reconcile-chains · content-refs | 0 · 0 · 0 | doneness · capabilities · one-word | 0 · 0 · 0 |
| row-repeats: agent · thing · idea · place (dead 0) | 65 · 842 · 1742 · 419, each at its ceiling | folders: subject folders | 288 / 288 (over 25: 0) |
| reachability: unnameable goods · phrase shapes | 68/68 · 5/5 (unconferred, unreached 0) | closed-vocabularies | 4 / 4 |
| subcommand-words: other acts · builtins | 70/70 · 6/6 | counters | 5 / 5 |
| menu-staff | 2 / 3 | instanceable: orphan keys | 30 / 72 |
| restrooms | 144 / 144 | roster-stations | 11 / 11 |
| wire-content | 143 / 143 | **soak-drives** | **2 / 1, red** |

- ⚠⚠ **`lint:material-classes` will rise, and no rise is agreed.** A new food material leaves about 17 composed fields blank (a cherry 17, coffee
  18, a herb 11), and the gate refuses a value that only means *not applicable*. W10–W13's materials are several hundred gaps. Part comes back: W4's
  `kinetics:` on the food kinds, and `ph` and `servingKg` where they are honest, are each one field on every row beneath. The rest is a stated
  rise, which every build that added a material has taken to the owner. **It needs the owner's yes before W10.**
- `lint:soak-drives` is red on this branch now: the requirements name span steps and the soak file is W19's. It stays red until that file exists.
- `lint:doneness` reports *0 edible material(s)*: it still looks for `edibility: true`, which no row states since the material decomposition, so its
  edible arm guards nothing. W4 leans on that gate and repairs it.

**The flavor census** (`flavor-census-before.md`; two runs byte-identical). 26 of 26 bar lines, 19 plated dishes, 41 other food recipes and 186
materials. ⚠ One recipe cannot be made at all, by anybody: **black pudding** asks for the medium `water`, and no slot of it holds any (W11 owns the
blood). Read before W2: liquids are forgotten as D1 says (a broth, a roast and a seared cut read word for word alike, and so do roots boiled in
water, in brine and in sand); and nearly everything reads *delicious*, so the liking column will be worth reading only after W4 and W14.
It runs under vitest (`FLAVOR_CENSUS=<stage> pnpm -C packages/server flavor-census`, about two minutes), not as D9's bare script: only a test or the
framework may name a craft's author.

**Decided by the lead, 2026-12-25 (owner away): `lint:material-classes` does not rise (stays ≤ 6987).** The gate counts a field no row
in the `extends:` chain states, so a figure stated once on a shared food kind fills it for every food under it, shipped and new. W4 and
W10a state the honest shared figures on the food kinds *first* (what a fruit, a leaf, a grain, a meat is like: solidity, porosity,
conductivity, spoilage, and so on), which lowers the count on the 186 shipped foods and makes room for the larder. A figure nobody
can state honestly stays blank; a blank is never filled with an invented number or a zero to pass. If W10–W13 still cannot fit, the
wave parks the rows that do not and says so: the rise is the owner's to grant. (Lens 1: derivable physics, once, where it is true.)

**W1 — the broken chains and the producer gate as a census.** D38, D39. `steep-barley` (`kind: item`),
`simple-syrup` (`outputMaterial: /trade/cooking/idea/material/simple-syrup`); loose salt, sand and crushed ice
(`pound-salt` on the `pound-sugar` pattern; `sand-roasted-roots`' slot to the shape sand is won in; an ice-crush
recipe); tag fixes (saltpeter, silkworm egg lots, suet). `packages/server/scripts/check-producers.ts`, its
`package.json` script, fixtures and test under `scripts/__tests__/`, a row in `docs/lint-family.md`. `Recipe.fromData`'s
closed-key check (D20's half that needs no new key). *Files:* the two recipe rows, `C/trade-cooking`, `-quarrying`,
`-sericulture`, `-ranching` rows, `S/lib/craft/Recipe.ts`, the script. *Acceptance:* reverting either recipe fix makes
arm S fail; ceilings equal the census; `Recipe.schema.test` green with every shipped recipe (an unknown key found in
a shipped row is fixed in the row). *Independent of:* everything. *Commit:* `feat(food): barley malts, syrup is
syrup; lint:producers at its census`.

**W1 done (2026-12-25).** Barley malts, syrup is stock, and the gate stands at **A 32 · S 0 · T 1 · N 47 · C 0**
(29 seeds, 200 recipes). Taking either fix back out fails it: barley as S 1 and A 55 (every beer and whiskey behind it),
syrup as A 33.

*Plan premises that were wrong, re-planned here:*
- **Reverting syrup cannot fail arm S.** Maple and cane syrup carry `syrup` and are really made, so the slot stays filled. Arm A
  gained the read that sees the actual defect: a recipe that goes by the word a slot asks for and pours a blend with no
  substance named.
- **Loose salt was already made** (the rock-salt face wins it by the vessel). `pound-salt` is the pan's and the hearth's way in.
- **A load of sand in an item slot would have been eaten**: a dish derives from its items, four kilos of sand included. A medium
  that is not food no longer joins the dish (`joinsDish` in `CraftingLogic`). ⚠ W2 counts the bulk inputs too: keep that test.
- **Suet keeps no `fat` tag.** Its row says why (carcass-chain D3: `fat` is what a frying medium matches, and rendering is what
  confers it). Sausage and black pudding take suet through W6's `oneOf: [fat, suet]`, written in W13a.
- **`massYield` was read by nothing.** An item-fed pour now reads it (`itemYieldL`): a crust of salt fills by what it weighs, and a
  yield bigger than the vessel is refused with nothing spent. The gate reads `ice:` and `garnish:` as slots too.

*Two more chains found broken and fixed:* a scraped casing was made of `gut` and a knot of bristle of `rawhide` (a thing with no
`outputMaterial` is made of what went in), so no sausage and no brush could be made from one's own hands. ⚠ A sausage and a black
pudding are still made of their first item, not of `sausage` and `black-pudding`: W2's record decides that. ⚠ And naming a substance
moves syrup onto the branch that skips spoilage and doneness (W0 probe 5), so an overheated syrup does not scorch until W2 lands.

*The closed-key check* also refuses an amount in the other shape's key (`count` on a bulk slot), which is the check that would have
caught barley. No shipped row had an unknown key. W6 adds its keys to `SLOT_KEYS` and `Recipe.fieldMeta`.

*Seen in a world* (clean boot, every recipe loaded): a crust of salt milled into a salt sack; a block of ice crushed into an emptied ice
bag. ⚠ **Not seen: the steep itself.** The slot is right (unit test, gate), but `cook steep-barley` answers *the hands have to learn
it* and the malting floor takes no by-hand build, so a player has no way to learn it; only a rostered maltster makes it, through
`order`, and Crowsfoot's was off shift. The other production recipes with a discipline and a
`Vat` read the same way; they were not tried. Drive step 2 (*from bare ground*) needs an answer: W6 has R14's by-hand work, and this belongs beside it.

*What the gate says is still missing* (`pnpm -C packages/server lint:producers --list`), by the wave that closes it:

| wave | recipe · slot | wants |
|---|---|---|
| **W11** (2) | black pudding · blood; black pudding · *(medium)* | blood caught at the cut; a water slot, since it simmers in water and holds none |
| **W12** (26) | aperol spritz, mojito, tom collins, vodka soda · mixer | soda water |
| | dark and stormy, moscow mule, whiskey ginger · mixer | ginger beer |
| | cuba libre · gin tonic · paloma · soft drink — mixer | cola · tonic · grapefruit soda ◆ · any of them |
| | cosmopolitan · juice | cranberry juice ◆ (a press like the lime's) |
| | cosmopolitan, moscow mule, screwdriver, vodka soda · base | vodka |
| | margarita, paloma · base | tequila |
| | cosmopolitan, margarita · modifier | orange liqueur |
| | manhattan, old fashioned · dash; negroni · bitter; aperol spritz · bitter | bitters; bitter liqueur; aperitivo |
| | coffee · tea | the drink, brewed (W11 grows the plants) |
| **no wave** (4) | toasted ration · ration | something `preserved`: W13a, or the recipe is cut |
| | hunting bow · nock | horn: one `comesOffAs` line on the horn module, W11's file |
| | yellow ochre · stock | ochre clay, sold and never dug: a band on a deposit, W11 |
| | lead white · stock | a lead-white cake, sold and never made: the stack process has no recipe. Not food. **Parked** |
| **W13b** (T 1) | dog loaf · meal | bone meal is a soil material: give it an edible class, or change the loaf |
| ~~W3–W13~~ (N 0) | closed in W3 | every food states an amount for each nutrient it lists |

◆ W12's list did not name these two; its acceptance (*every one of the 26 bar lines' slots*) already covers them. The arm A total:
2 + 26 + 4 = 32.

*For the owner, both plain and neither in the requirements:* two recipe names, **Pounded salt** (`mill salt` at any stones, into a
sack) and **Crushed ice** (`mix crushed ice` with a muddler, into an ice bag).

**Assigned by the lead after W1 (2026-12-25, owner away).** The four arm-A slots no wave owned: `preserved` for toasted ration → W13a (a
dried or cured food states the tag, or the recipe is cut); horn for the bow → W11 (a butchery yield); ochre clay → W11 (a digging's
yield); lead-white cake → W11, by the painting trade's own process if one can be a row, else the recipe is cut (D39: cut, never exempted;
the cut is listed for the owner). Grapefruit soda and cranberry juice → W12 by name, their plants with W11's.
**Learning a trade's first step → W6, beside R14:** nobody can steep barley without already knowing how, the malting floor takes no barley by
hand, and the only teacher is a rostered maltster's `order`. W6 gives malting (and any other recipe the producer closure passes through)
a by-hand route by the shipped rule, *your hands learn it by doing it*, and drives it once. No new verb; if one is needed, park it.
**Plain names for the owner to read at review:** *Pounded salt*, *Crushed ice*.

**W2 — food remembers.** D1–D6, D9 (second run). `stampBatch`; `ingestPayload` made whole; `flavorOf` /
`emissionOf` read the record for solids; `BlendLabel` to instance methods; the maker cases; the negative
dish-as-ingredient test deleted (its replacement lands in W6). *Files:* `S/platform/idea/api/CraftingLogic.ts`,
`S/lib/material/Freshness.ts` (or where sweep-2 left it), `S/lib/metabolism/BlendLabel.ts`,
`S/platform/idea/modalities/{Taste,Smell}Modality.ts`, `S/lib/metabolism/{Metabolic,NutritionLabel,Elimination,Palate}.ts`,
`S/platform/thing/CraftVessel.ts`. *Tests:* `CraftingLogic.composition.test` (liquids in a one-shot dish; dough with
honey; the same stew by both routes has an equal payload), `Metabolic.mealblame.test` (four maker cases),
`TasteModality.test` (new: a loaf tastes of its parts). *Acceptance:* the census diff is committed and every bar
line's change is explained in the drive record; the non-food packs' vitest green. *Commit:* `feat(food): one record
on every route — liquids, dough and solids keep what went in`.

**W2 done (2026-12-25).** `stampBatch` in `CraftingLogic` is the one writer of a made batch's record: the bar, the plate, the authored bulk,
the tangible (metal's too, unchanged) and the by-hand mint all go through it. Parts are always liquids and solids, each with its own record.

*Re-planned here, because the premise was wrong:*
- **D5 needs a mixture.** Read literally, wine tasted of grape juice and held no alcohol, ricotta was a small bowl of whey, and a wort was grist
  and water. So an authored food keeps its parts only when it is a **mixture** (`recordOf`). Two makings are not, and the substance's own row
  speaks for them: matter **drawn out**, leaving a residue (the mashes, the crushes, the pressed comb), and one thing **turned into** another
  (juice, tallow, malt, scalded milk, a loaf from dough nobody recorded). Dough, loaves, syrup, rennet, gin and vermouth are mixtures.
- **A batch that becomes something else drops its parts** (`Maturing.becomeMaterial`, `Fractionating`): honey and water ferment to mead, which
  is mead. It keeps them while the product still carries the word its profile asked for, so dough proofs with its honey in it. Food only.
- **A cure does not count the salt it was packed in** (it was never in the weight). The cut tastes of what it took up: `solute` × 60 g/kg.
- **D2:** a plain cut answers `makeupOf(effectiveMakeup())`: `effectiveMakeup()` alone is empty for it, and short for a marbled one.
- **The generic bases never speak** (`blend`, `cooked`): `blend` authors alcohol, so a drink thinned by ice would have grown stronger.
- **`lint:lib-statics` cannot fall.** BlendLabel's five statics were all `@internal`, which its ceiling does not count; they are gone (internal 210 → 205) and
  the ceiling stays 326.

*Fixed on the way, each a leak the one tail found:* dissolved toxins and smoke now ride into a cocktail, a dish and a hand build (they rode only
into authored bulk, so a badly-cut spirit was laundered by a shaker); a solid put in the pot by hand banks its record; an overheated pool is
written down to `poor`; a topped-up bottle folds its load, record, grade and maker; the hand build records what the cook's hands carried, and its fire.
A sausage and a black pudding are made of `sausage` and `black-pudding` now (one line on each recipe): nothing left for W13 there.

*Rows changed because the record told the truth about them:*
- The three doughs took **a whole one-kilo crust of salt**; they take 0.005 L off the sack (eleven grams). Rennet 0.02 L. ⚠ Salt is a poured measure
  in a trough now, not a crystal: R14's by-hand loaf (W6) needs salt a hand can pour.
- **Compound gin** was undiluted: 0.6 L of 95 % spirit, twice the gin it said it was. It is 0.25 L spirit and 0.35 L water, and draws the
  juniper's oil (`imparts`; the juniper aroma gains a threshold). ⚠ A recipe gained an ingredient: *for the owner to read*. The shelf's dry vermouth is
  the opposite: its row says 7 mg in 10 g, twice a gin. Left alone (W12's).
- The two shelf loaves gained their hundredth of salt.
- **Rendered tallow, scalded milk and ricotta lose their heat ceiling.** Authored bulk skipped doneness, so nobody had read those numbers; with one tail
  every crock came out ruined, because every kitchen fire in the game (500 K up) is past 373 or 420. A ceiling no fire can meet is not a decision. Milk and
  whey stop at their own boil. Kiln malt keeps its window, which its kiln (340 K) sits in.

*One method grew:* `Thermal.reachableHeatSource(band?)` answers the lit fire that **suits** the recipe's window, else the hottest as before; the craft reads it for the
scorch and for the smoke. Without it a still burning across the floor from the malt kiln scorched the malt and gave it the still's oak instead of the kiln's peat.

*The census, read* (`flavor-census-after-w2.md`). Different and right: broth is thinner than a roast; custard tastes of its milk; roots boiled in brine
are salty; mash made with milk smells of it; fruit poached in wine tastes of wine, and carries its alcohol; milk dough and enriched dough are no longer one dough.
**Still raw, as expected, until W4:** every loaf (salt and flour: *bread*'s smell and its sweetness belong to the baking), dog bread (offal), sausage, stew,
roasts. ⚠ Two cherries in 0.2 L of water is mostly water: the fruit recipes count pieces, not weight (W6, W11's apples). ⚠ Brined roots' label reads
*Contains: salt-poisoning 13.9mg*: sea water's own word, far under any harm (0.2 against a band of 8), but a silly thing to read on a plate; W8's `salt` reserve owns it.
Crushed ice reads *no glass* only because the census's one ice block is bigger than the bag.

*The 26 bar lines.* Every one reads word for word as before. A cocktail already kept its liquids, and the bar's bottles are shop bottles with nothing recorded, so each still speaks for itself; what changes is a drink poured from something
**made**.

| line | before | after |
|---|---|---|
| Martini | barely bitter, barely sour · clearly of wood · delicious (0.76) | the same |
| Gin & tonic | clearly sweet, faintly bitter · faintly of wood · delicious (0.70) | the same |
| Negroni | strongly bitter, clearly sweet, faintly sour · faintly of herbal · delicious (0.72) | the same |
| Tom Collins | clearly sour, clearly sweet · faintly of wood · delicious (0.93) | the same |
| Gimlet | clearly sweet, strongly sour · faintly of wood · delicious (0.78) | the same |
| Vodka soda | barely salty · faintly of alcohol · delicious (1.00) | the same |
| Moscow mule | clearly sweet, clearly sour · faintly of ginger · delicious (1.00) | the same |
| Cosmopolitan | strongly sour, clearly sweet, barely bitter · faintly of alcohol · delicious (0.90) | the same |
| Screwdriver | clearly sweet, clearly sour · faintly of orange · delicious (0.99) | the same |
| Old fashioned | clearly sweet, faintly bitter · faintly of alcohol · delicious (0.73) | the same |
| Whiskey sour | strongly sour, clearly sweet · faintly of alcohol · delicious (0.91) | the same |
| Manhattan | clearly sweet, faintly bitter, faintly sour · faintly of alcohol · delicious (0.85) | the same |
| Whiskey ginger | clearly sweet · faintly of ginger · delicious (1.00) | the same |
| Daiquiri | strongly sour, clearly sweet · faintly of alcohol · delicious (0.82) | the same |
| Mojito | strongly sour, faintly sweet · faintly of alcohol · delicious (0.79) | the same |
| Dark & stormy | clearly sweet · faintly of ginger · delicious (0.98) | the same |
| Cuba libre | clearly sweet, faintly bitter, barely sour · faintly of alcohol · delicious (0.95) | the same |
| Margarita | strongly sour, clearly sweet, barely bitter · faintly of alcohol · delicious (0.80) | the same |
| Paloma | clearly sweet, clearly sour, faintly bitter · faintly of alcohol · delicious (0.90) | the same |
| Aperol spritz | strongly bitter, faintly sweet, faintly sour · faintly of alcohol · delicious (0.67) | the same |
| Coffee | strongly bitter, faintly sour · clearly of coffee · indifferent (0.06) | the same |
| Pint | clearly bitter, barely sweet, barely sour · clearly of alcohol · good (0.26) | the same |
| Glass of red | clearly sour, barely bitter · faintly of alcohol · delicious (0.72) | the same |
| Glass of white | clearly sour, barely bitter · faintly of alcohol · delicious (0.72) | the same |
| Glass of sparkling | clearly sour, barely bitter · faintly of alcohol · delicious (0.72) | the same |
| Soft drink | clearly sweet, faintly bitter, barely sour · faintly of spice · delicious (0.83) | the same |

*Seen in a world* (own port, clean boot). The bar: *It tastes barely bitter and barely sour. It smells clearly of wood. It is delicious.* The two counter loaves: *faintly salty and
barely sweet*, *barely of grain*. A stew by hand (meat, two bundles of roots, half a liter from the butt, heated and plated): *faintly sweet, barely umami, and barely bitter*, water on its label, eaten,
the bowl empty. ⚠ It came out *plain cooked fare*: a butt's water is ungraded, W0's finding and W6's task. The cook served an ordered stew; its bowl was not tasted before his shift ended.
⚠ `cooking.dirty.wire.test.ts` is red on five of its seven steps for reasons older than this wave (no lamp at the hour it boots, no coin, last year's wording): W19 rewrites it.

*Not covered:* a **piece** still has nowhere to keep a formed toxin or smoke (W4's D14 gives it the second), so a loaf baked from dough that had already gone off
loses that dose. `ricotta` makes two liters from two of whey: its `outputPortionL` is not read for a bulk-fed output (dairy's economy, not touched). A dog loaf weighs its offal
alone.

*Likely conflicts with sweep-2,* all small: `BlendLabel` (its two `servingsOf` lines are inside methods renamed here), `Freshness.ingestPayload` (rewritten here; it renames `withDose` and
`doseFor`), `CraftingLogic.topUpBatch` (a new `Freshness.blendLoads` call to rename to `MaterialApi.blendSpoilageLoads`), `ManualBuild`'s pour (one line). Its edits to
`inoculateInputs`, `resolveSpoilage`, `itemPartKg` and `buildSpoilage` are untouched here.

**Assigned by the lead after W2 (2026-12-25, owner away).** A solid that keeps no formed toxin launders spoiled dough into a sound loaf → **W4**, with
D14: the piece's field holds smoke *and* formed toxins, written by `stampBatch`, read by `ingestPayload()`, and it names the maker as a pool's does.
*Contains: salt-poisoning* on a plate of brined roots → **W16**, with the salt reserve (D63): the label prints a dose only when it could do harm, as the poisons
already read. W2 lead check: `lint:folders`, `:reachability`, `:bills`, `:producers` exit 0.
**For the owner to read at review:** compound gin gained water and juniper oil; tallow, scalded milk and ricotta lost a heat ceiling no kitchen fire can meet.

**W3 — amounts and mass.** D7, D8. `routeIntake` by amount; `referenceMgPerKg` per route; `eat` and
`Bonded.eatFood` both take mass through `takeBite`; arm N of the gate at its census. *Files:*
`S/lib/metabolism/{Metabolic,Eating}.ts`, `S/lib/husbandry/Bonded.ts` (arithmetic shared, behavior pinned),
`S/lib/material/Tangible.ts`, material rows missing amounts. *Tests:* `basal-pin`, `Metabolic.day`, `.macro`,
`Bonded`, `ManaPotion`, `pets-brains` unchanged and green; new: an egg feeds as 50 g; a loaf eaten once is still a
loaf. *Depends on:* W2. *Commit:* `feat(food): nutrition by amount; a bite takes its own weight`.

**W3 done (2026-12-25).** A mouthful feeds by the milligrams it holds, and a bite takes its own weight. `basal-pin`, `Metabolic.day`,
`.macro`, `Bonded`, `ManaPotion` and `pets-brains` are green and unedited. Arm N is **0** (was 47), so W13 has nothing left there.
`lint:material-classes` is pinned at **6948**: ⚠ the larder waves have **39 fewer gaps than the 6987 they were planned against, all
already banked**. A new food row must state its own figures, on the food kinds, or the gate stops it.

*Re-planned here, because the premise was wrong:*
- **D7's unit.** The rows are authored in **mg per kilogram** (egg 126,000 mg of protein is 12.6 %), but the label read them as per serving
  (a hundred grams of flour held 810 g of starch) and ferments read `sugar` as grams a liter. One unit now, for every reader: the label
  prints what is in the piece, and `Maturing` multiplies by density. Fifteen ferment rows went from g/L to mg/kg (wort 90 → 86,500); their
  gravity and alcohol are the same to three figures. This closes the deferred line in ceramics.md.
- **Every amount counts, listed or not.** `nutrients` says what a food is for; a roast's 9 % fat fed nobody because its row lists only
  protein. The stew's fat counts too, so the fuels were fitted as one ladder by energy: **carb and sugar 90,000, fat 60,000** mg/kg (60 points
  at 4 kcal, 90 at 9). The stew gives 24 food and 28 protein a portion, as before. Its water is 42, not 48: **water's reference is water**.
- **Vitamin C is fitted to one orange**, not to a portion of oranges: a 180 g orange must still clear scurvy (the shipped drive). 265 mg/kg.
- **D8's bite stops at 0.4 kg or 0.4 L of room, whichever comes first.** By weight alone a bite of bread is 1.4 L and the second is refused.
  Now it is 112 g, eight bites to a loaf, which is also W7's slice. An animal's bite is unchanged but for food denser than water (0.4 kg of meat, not 0.42).

*Fixed on the way:*
- *Too full* used to digest what fitted and then refuse, so a full stomach fed free. The room is asked first; a refusal takes nothing and
  teaches the palate nothing.
- A bite carries its own share of a food's poisons. An animal's bite of a carcass used to carry the whole carcass's.
- A soaked crust loses the water that is in the bite, instead of the rest turning its water into bread.
- *You eat the risen and browned, hollow when you knock it with your fingers.* The line used the material's description. It uses the
  food's name now, as the approved line does: *You eat the loaf of white bread with your fingers.*
- ⚠ **An NPC finishes the loaf it bought before it buys another** (`NPC.keptMeal`), or every meal would have left seven eighths of a loaf in its
  pockets. W15 keeps this when it writes `chooseFare`.
- Alcohol in a drink is no longer counted as residue for the bowel, now that wines and washes state their water.

*Rows with a new figure:* `kind/water`, ice, flesh, muscle, fruit flesh, plant tissue, the muscle cut's kind (3 % fat in the lean itself; eleven rows lose
their copies, since the marbling is their `composition`), cooked fare, both draughts, the seven bottling drinks, cask ale, coffee, tea, simple syrup, sugar,
the wash kind, the wine kind, the four fresh juices, mulberry leaf, pupa, wine vinegar. **Corrected:** cane juice held 48 % sugar and its own comment said
a sixth (16 % now; the raw liquor states the 48 %); malt, grist and green malt held 80 mg of sugar in a kilogram (8 %, 8 % and 6 %); maple sap summed past a kilogram.

*The census, read* (`flavor-census-after-w3.md`; its last column now ends with what one sitting feeds). **No taste, smell or liking changed.** What
one sitting feeds, in points of food (three plain meals are 24 each):

| food | before | after | why it is right |
|---|---|---|---|
| stew, roasted roots | 24 | 24 | the reference |
| roast, seared cut | 0 | 54 | meat has fat; a man used to starve on roasts |
| bread, dough, flour | 24 | 48 | ten times the stew's starch, held at twice |
| trail ration | 24 | 120 | half starch, a fifth fat: 340 g is a day's food on the road |
| sausage | 36 | 69 | mostly fat |
| sugar, honey, syrup | 24 | 48 | all fuel, held at twice |
| butter, oil, tallow | 36 | 72 | the same |
| milk | 60 | 33 | it is nine tenths water |
| whey, skim milk | 60 | 15 | what is left when the fat is gone |
| a lemon's flesh | 24 | 7 | hardly any sugar |
| stewed fruit | 24 | 2 | two cherries in a cup of water (W6's weights) |
| an orange, one | 24 | 11 | it weighs 180 g |
| an egg, one | 36 | 9 | it weighs 60 g |
| beer, a pint | 48 | 6 | the starch became alcohol |
| custard · creamed mash · broth | 60 · 60 · 0 | 40 · 56 · 22 | by their milk and fat, and the meat's |

⚠ **People need less food than they did.** A loaf is seven or eight meals and was one, so a town's hungry hands buy about an eighth of the bread they did
(lens 6). Nothing depends on that demand in a drive; W15 and the soak read it.
⚠ **One berry is one berry:** a cranberry is 2 g and an olive 4. Nothing edible stacks today, so there is no stack to split; if W11 or W13 ships a food
that stacks, `eat` must split one unit off first, since `takeBite` would lighten every unit.

*For W7:* `Eating.eat`'s solid arm makes one `Bite` and calls `takeBite`; a portioned whole answers its own weight at that line. *For W4:* a spoiled batch's
formed poison is still a whole dose per bite, not its share, because a piece has nowhere to keep an amount.

**W4 — heat changes flavor.** D10–D15. *Files:* `S/lib/material/{Kinetics,KineticRecord,Composition,Mixture}.ts`,
`S/lib/thermal/{Thermal,ThermalDose}.ts`, `S/platform/idea/api/{MaterialLogic,BulkableLogic,CraftingLogic}.ts`,
`S/lib/metabolism/DissolvedAromatics.ts`, `S/platform/thing/Provision.ts`, kind rows in `C/base-library` and the
food trades, new aroma rows (`roasted`, `caramel`, `burnt-sugar`, `char`, cooked notes). *Tests:* `Kinetics.test`
(a boiled cut never browns at any hold; a seared one does; onions at 10 game minutes and at 60; fold averages
extents; a brick's entry is byte-identical), `Thermal.pool-composition.test`, `lint:reconcile-chains`. Census run 3.
*Depends on:* W2. *Commit:* `feat(food): browning, caramel, char and slow sweetness — kinetics on the makeup`.

**W4 done (2026-12-25).** Heat now changes what a food tastes and smells of, part by part, and nothing says boiled food cannot brown: the water in the pot
caps the heat, and `browning` is zero there. *Where it lives:* `flavor:` on a kinetic change; extents on the makeup entry (`changes`); `MakeupFold` (one fold where
there were four copies); `Kinetics.advancePart` / `flavorOf`; `MaterialApi.advanceMakeup` over a whole makeup; `BlendLabel.notes()`, read by the tongue and the nose alike.

*Re-planned here, because the premise was wrong:*
- **D13's `Kinetics.advanceParts(entries, …)` cannot be a `Kinetics` method**: each entry answers to its own material's kinetics, and a static would raise
  `lint:lib-statics`. The one-part step is `Kinetics.advancePart`; the walk over a list sits beside `foldMakeup` on `MaterialApi` (a new static, not in the plan's table; it states its gate).
- **No `changesCheckedS`.** The vessel's own thermal clock moves in one place and bills every second once, so the parts are walked there (`Thermal.reconcileParts`), for a
  piece and a pool alike. Risk 2's fallback was not needed.
- **`cooking` is a curve, not the 373 K / z 33 K dose.** That law cooks a cut through in a sixth of a second on 500 K iron. Held back by how fast heat gets in, a
  ten-second sear leaves the middle raw, which is what tells a sear from a roast.
- **`charring` starts to be tasted a quarter of the way in** (`flavor.after`), and at 500 K, not 480: every oven in the game holds 500, so 480 would have burnt every loaf.
- **`fades: [smells]`** means whatever the row itself smells of raw, so a kind says it once for members that differ.
- **Burnt is one fact.** A working or a wait that ruins a thing blackens its parts (`BLACKENING`), so what `look` calls *burnt through, black and bitter* tastes it, and still
  does when scraped into the next pot. `burnt` is a word of the tongue that only heat can put there. ⚠ A thing made by no recipe is no longer *burnt through* by time
  alone: three minutes at the boil used to do that to a raw cut. Only a black heat burns it now; `look` says *a little too much heat* at worst.

*A piece keeps what its makeup cannot say* (D14): `Fresh.imparted` holds smoke, dissolved doses, the working's heat and formed poison, in the pool's own words, on `FreshnessMixin`,
which already answers for the piece at the mouth. A loaf of bad dough is sterile, poisonous and signed. **A formed poison is mg in a 0.4 kg portion now**, and goes by what is
swallowed: a stew is as it was, a sip is a sip's worth, and the bites of a loaf add up to the loaf. Cooking a bad dish twice used to clean it, and so did cooking out staph; neither does now. Nor does topping up one pot from another, which
dropped the poured dose. ⚠ The gauge `look` reads began at the first look, so a loaf nobody checked for six hours read *raw* while it tasted of charcoal (seen in the world): it starts with the thing's own heat now.

*Gates.* `lint:doneness` looked for a flag no row has stated since the decomposition: **0 edible materials → 204**. It found four unceilinged workings, now stated (black pudding,
tallow, ricotta, scalded milk), and it fails if it ever finds none again. `lint:aromas` reads flavor changes. **`lint:material-classes` 6948 → 6494: the larder waves have 454 gaps of room.**
`lint:row-repeats` ideas 1742 → 1740. Figures are on the kinds `soft-tissue`, `vegetable`, `allium` (no members until W10), `fruit`, `sugar`, `cereal`, `dough`, `cheese`; `boilingPoint` on
juices and milk was left blank on purpose, because a pan of milk would then boil away to nothing.

*Rows changed because the heat told the truth.* Ovens and ranges hold 500 K with the vents open, so roasted roots, toasted cheese, toasted ration and both mashes take up to 520 K (they were ruined
on every kitchen fire), and pan-fried roots 480, over tallow's own limit. ⭐ Custard (380 K), the warm-through and the smoke-cure still want a damped fire: that is their lesson. The shop loaves say they were baked. The smoke-cure
imparts smoke. An egg smells of egg, not of flesh.

*The cooked dishes* (`flavor-census-after-w4.md`, which now also cooks each dish at 500 K and at 650 K). Smell is what a nose with no training says.

| dish | before | after | why |
|---|---|---|---|
| broth | barely umami · flesh | faintly umami · cooked meat | simmering draws the savor out |
| seared cut | faintly umami · flesh | faintly umami, barely bitter · roast meat | brown outside, raw in the middle |
| hearth roast, fine roast | faintly umami · flesh | clearly umami, barely to faintly bitter · clearly of roast meat | cooked through and browned |
| fried cutlet | faintly umami · flesh | clearly umami, barely bitter · clearly of roast meat | the same, in fat |
| warmed-through cut | faintly umami · flesh, delicious | the same words, only *good* | it is not cooked, and reads so |
| stew | faintly sweet, barely umami and bitter · flesh | faintly sweet, barely umami · cooked meat | the roots' bitterness cooks out |
| boiled roots, mashes | faintly sweet, barely bitter · earth | faintly to clearly sweet · vegetables | the earth goes, the sugar comes |
| roasted roots, fried roots | faintly sweet, barely bitter · earth | clearly sweet · roast vegetables | browned and beginning to caramelize |
| lean loaf | clearly salty · barely of grain | clearly salty, faintly sweet · clearly of bread | crust |
| flatbread | clearly salty · barely of grain | clearly salty, barely sweet · clearly of bread | crust |
| dog bread | faintly umami · flesh, indifferent | faintly umami and bitter · roast meat, delicious | the offal is cooked |
| toasted cheese, toasted ration | salty · grain, smoke | salty, barely bitter · clearly of toast | toast |
| stewed fruit | barely sweet and sour · cherry | the same · stewed fruit | |
| smoked cut | faintly umami · flesh | faintly umami · smoke | a piece keeps smoke now |
| **anything, too fierce a fire** | as the dish | strongly bitter, clearly burnt · clearly of burning — **revolting** | |

**No bar line moved:** all 26 read word for word as after W3; nothing at the bar is cooked.

*New words for the owner to read.* The tongue: **burnt**. The nose: **burning · cooked fish · cooked onions · egg · cooked egg · porridge · roast meat · roast vegetables · stewed fruit · toast · toasted cheese ·
vegetables**. Anybody can now name **bread**, **cooked meat** and **caramel**, which only a baker, a cook and a refiner could; so maple and birch syrup, which their rows have always said smell of caramel, now read *of caramel* to everyone.
Raw meat is liked less than it was (*good*, not *delicious*).

*For the next waves.* W5: a gain takes `taste` or `aroma`; add `sensation` to `KineticGain` and to `BlendLabel.notes()`. W6: a stage is one `advanceMakeup` call in `cookedMakeup`. W10: onion and garlic extend `kind/allium`;
herbs (`EdibleHerb`) have no kinetics, so a boiled herb does not fade yet. ⚠ A pot of stew on a roaring stove never boils dry: a mixture has no boil of its own. ⚠ The one-shot records the recipe's heat as `cookedAtK` and
the hand build the fire's, as before this wave: the flavor extents agree, that figure does not.

**Assigned by the lead after W4 (2026-12-25, owner away).** A shop loaf merely warmed may read *It is raw.* on `look` → **W6**, with the hand-made loaf. Herbs that do
not fade when boiled (`EdibleHerb` has no kinetics) → **W10b**. A stew that never boils dry and the two routes' differing `cookedAtK` → **W6** looks at the second while it
does stages; the first stays as shipped (no wave needs it). (`lint:wiki-reveal`, tried in W4, is not a gate: no such script.)
**For the owner to read at review:** W4's new taste and smell words (listed above).

**W5 — the mouth's other senses.** D16–D19, the burnt-tongue affliction row and its taste gate (G9's numbers as
settings). *Files:* `C/platform/content/kinds/craft/sensation.yaml`, `S/lib/perception/{Sensation,Flavor}.ts`, the
catalogue, `S/lib/material/Edibility.ts`, `TasteModality`, `Palate.ts` (notes only), taste's word tables,
`C/base-library/content/sensations/*.yaml`, material rows (chili arrives in W10; ethanol, fat and carbonated rows
exist). Census run 4. *Depends on:* W2. *Independent of:* W3, W4. *Commit:* `feat(food): heat, cool, dry, fizz,
burn, rich and temperature in the mouth`.

**W5 done (2026-12-25).** A mouth now feels a food as well as tasting it. *Where it lives:* the `sensation` kind and eight base-library rows; `Sensation` (threshold, curve,
the row's own words); `SensationCatalogue` at `PerceptionApi.sensations()`; `MouthfeelMixin` on the material; `BlendLabel.notes()`; `TasteModality.flavorOf`; `Palate.tongue` and
`Savor.tastePhrases`. No row authors `burn` (from the alcohol dose) or `rich` (from the fat).

*Re-planned here, because the premise was wrong:*
- **`sensations` is not on `EdibilityMixin`.** It would have left a blank on about 200 foods that have none. It is its own capability, `MouthfeelMixin`, which two new material classes
  compose: `BracingDrink` (bubbles, tannin) and `PungentHerb` (mint; **W10's chili, pepper, mustard and ginger name it**). `lint:material-classes` fell 6494 → 6489.
- **`servedHot` is the recipe's, not a material's.** A cooked dish has no material of its own (the fixed-vocabulary rule), and a sack of dry tea is not a cold drink. `Recipe.isServedHot()`: a
  plate worked over a fire is, unless its row says `servedHot: false` (custard and the two stewed fruits do); anything else only if it says `true` (coffee, tea). A cooked dish that is nobody's
  recipe counts. **W9 and W11: an ice or a salad needs nothing; a dish cooked and eaten cold says `servedHot: false`; a pizza says `true`.**
- **Temperature is two rows as well** (`scalding`, `stone-cold`), so their words and how they are liked are data like the rest.

*Decided:*
- **The rule for a long line.** A mouth names the four strongest things in a mouthful, tastes first and then what it feels, each strongest first; and it leaves out a trace (a taste under three
  times its threshold) when three plainer things are named. What goes unsaid still counts in the liking and is still learned. A sensation has no word at all below its first rung.
- **Fizz does not go flat, and nothing was invented for it**: no mechanism takes gas out of a glass. Chili surviving the pot needs no row (nothing fades it). Mint's cool fades when herbs get kinetics (W10b).
- ⭐ **A dish comes to the table as hot as it was cooked** (`warmDish`, both routes), at most at water's boil, and warms the bowl. It was not in the plan and nothing worked without it: every
  plated dish was minted at the temperature of the room, so `scalding` could never be said and a stew straight off the fire in a cold kitchen read *stone cold* (seen in the world). All thirteen
  plated dishes come out at 347 to 355 K, one at 317; the food is spooned in (`mixPour(…, 'ladled')`), because poured in it cracked a glazed bowl on the first serving; so **a dish eaten the moment it is served is scalding, and liked a little less, until it has stood a while.** ⚠ W16's step 25
  needs this. ⚠ Hands that carry something into a hot dish now carry it into heat that kills it, which is true, and leaves cold food the hazard. The census reads everything at 293 K.
- **Ale and lager are flat.** Only `cask-ale` is carbonated, because a cask conditioning is what makes it so; its row says a little.
- `burn` turns against you past a warming strength, so neat gin is liked less than a cocktail; fat past a cream's does the same.
- The five sodas share a new `kind/soda` in bottling (`lint:row-repeats` ideas 1740 → 1732).
- **`taste`, `eat` and `drink` all wait for a cold mouthful now** (`Palate.settleMouthful`): `eat` and `drink` used to read whatever happened to be loaded.

*The burnt tongue (G9).* `Condition/metabolism/burnt-tongue`; `eating.scaldingK` 345, `eating.stoneColdK` 283, `eating.soreTongueS` 1800. While it lasts the approved line stands in for the taste
in `taste`, `eat` and `drink`; nothing is relished or learned, and rot gives no warning. ⚠ **Nothing in play burns a tongue yet.** W16 calls `palate.scaldTongue(food)` when food is hurried (it
asks the temperature itself and answers whether it burned) and says *You hurry a mouthful of the soup, and it burns your tongue.* on `true`; do it **after** the mouthful is read, or the bite that burns is not tasted.

⛔ **`lint:boundary-roles` is red, 53 against a ceiling of 52, on purpose.** `SensationCatalogue` must be `commons` like every other document family's catalogue, or `taste` dies inside a circle; the
gate's own answer is to raise the ceiling with a caller audit, and this build's rules name the only two rises it may make. Not raised; the lead decides. **W17's `PlaceSettingCatalogue` will want one more.**
The audit, if it is agreed: *readers are `TasteModality.flavorOf`, `Palate` and a material's `setSensations`, on every `taste`, `eat` and `drink` inside any circle; a per-parcel copy of "fizz" would be absurd.*

*The bar, before and after* (`flavor-census-after-w5.md`). The smells are unchanged, so only the tongue is shown.

| drink | before | after | liking | why |
|---|---|---|---|---|
| Martini | barely bitter, barely sour | barely bitter, barely sour, burning on the way down | 0.76 → 0.67 | near neat gin, 26 g of alcohol in 70 ml |
| Gin & tonic | clearly sweet, faintly bitter | clearly sweet, faintly bitter, faintly fizzy | 0.70 → 0.79 | tonic is three quarters of it; the gin is too thin to warm |
| Negroni | strongly bitter, clearly sweet, faintly sour | strongly bitter, clearly sweet, faintly sour, warming | 0.72 → 0.74 | three short pours of drink, no mixer |
| Tom Collins | clearly sour, clearly sweet | clearly sour, clearly sweet, faintly fizzy | 0.93 → 0.98 | half soda water |
| Gimlet | clearly sweet, strongly sour | clearly sweet, strongly sour, warming | 0.78 → 0.79 | a short drink |
| Vodka soda | barely salty | fizzy | 1.00 → 1.00 | the soda, and nothing sweet to hide the vodka |
| Moscow mule | clearly sweet, clearly sour | clearly sweet, clearly sour, faintly fizzy | 1.00 → 1.00 | ginger beer, softer than a soda |
| Cosmopolitan | strongly sour, clearly sweet, barely bitter | strongly sour, clearly sweet, warming | 0.90 → 0.90 | a short drink; the trace of bitter gives way; the cranberry's tannin is too thin to feel |
| Screwdriver | clearly sweet, clearly sour | *the same* | 0.99 → 1.00 | the vodka is thinned past feeling; no word |
| Old fashioned | clearly sweet, faintly bitter | clearly sweet, faintly bitter, warming | 0.73 → 0.73 | neat whisky and sugar |
| Whiskey sour | strongly sour, clearly sweet | strongly sour, clearly sweet, warming | 0.91 → 0.96 | a short drink |
| Manhattan | clearly sweet, faintly bitter, faintly sour | clearly sweet, faintly bitter, faintly sour, burning on the way down | 0.85 → 0.80 | whisky and vermouth, neither thinned |
| Whiskey ginger | clearly sweet | clearly sweet, faintly fizzy | 1.00 → 1.00 | ginger beer |
| Daiquiri | strongly sour, clearly sweet | strongly sour, clearly sweet, warming | 0.82 → 0.83 | a short drink |
| Mojito | strongly sour, faintly sweet | strongly sour, faintly sweet, faintly fizzy, faintly cool | 0.79 → 0.87 | half soda, and a sprig of mint |
| Dark & stormy | clearly sweet | clearly sweet, faintly fizzy | 0.98 → 1.00 | ginger beer |
| Cuba libre | clearly sweet, faintly bitter, barely sour | clearly sweet, barely bitter, barely sour, faintly fizzy | 0.95 → 0.99 | cola; the trace of sour gives way |
| Margarita | strongly sour, clearly sweet, barely bitter | strongly sour, clearly sweet, warming | 0.80 → 0.79 | a short drink; the trace of bitter gives way |
| Paloma | clearly sweet, clearly sour, faintly bitter | clearly sweet, clearly sour, faintly fizzy | 0.90 → 0.96 | grapefruit soda |
| Aperol spritz | strongly bitter, faintly sweet, faintly sour | strongly bitter, faintly sweet, faintly sour, fizzy | 0.67 → 0.74 | sparkling wine and soda |
| Coffee | strongly bitter, faintly sour | *the same* | 0.06 → 0.06 | nothing in it is felt; in a hot mug it would also say *scalding* |
| Pint | clearly bitter, barely sweet, barely sour | *the same* | 0.26 → 0.27 | the house ale is flat until a cask conditions it, and too weak to warm |
| Glass of red | clearly sour, barely bitter | clearly sour, faintly dry, warming | 0.72 → 0.75 | its tannin, and 14 g of alcohol; the trace of bitter gives way |
| Glass of white | clearly sour, barely bitter | clearly sour, barely bitter, warming | 0.72 → 0.77 | its alcohol; no tannin worth a word |
| Glass of sparkling | clearly sour, barely bitter | clearly sour, fizzy, warming | 0.72 → 0.83 | six atmospheres of gas |
| Soft drink | clearly sweet, faintly bitter, barely sour | clearly sweet, faintly bitter, fizzy | 0.83 → 0.90 | cola |

*Seen in a world* (own port, the database kept over a restart): the first `taste` after the restart, *You take a small sip from a bottle of gin. It tastes barely bitter and burning on the way down.*;
a gin and tonic strained by hand, *faintly sweet, faintly bitter, and fizzy*; a red wine, *faintly sour, barely bitter, and faintly dry*; a pot of meat and roots plated at 346 K, *faintly sweet, clearly
umami, and scalding*, and the same bowl at 278 K, *stone cold*; then the sore tongue in `taste` and `eat`. The bar itself pours nothing on a fresh boot (its rail is empty for some game hours), so no drink was ordered.

*Words chosen here, for the owner to read* (the approved ones are the top rung of each ladder): **faintly spicy · clearly spicy** (below *hot enough to make your eyes water*) · **faintly cool** ·
**faintly dry** · **faintly fizzy** · **faintly rich** · and alcohol's burn, which had no approved words at all: **warming · burning on the way down**. The condition reads **burnt tongue** (`assess me`:
*You have burnt tongue.*). `help taste` gained a sentence naming what a mouth feels.

**⛔ Parked for the owner (after W5, 2026-12-26).**
1. **`lint:boundary-roles` 52 → 53, and 54 with W17's `PlaceSettingCatalogue`.** The gate's own remedy is a reviewed rise; there is no other road: without it `taste`
   dies inside a sandbox circle. Not raised without the owner. It stays red until then and stops no wave.
2. **Weaker rungs and the burn of alcohol had no approved words.** Shipped for now: *faintly spicy · clearly spicy · faintly cool · faintly dry · faintly fizzy · faintly rich · warming ·
   burning on the way down*, and `assess me`'s *You have burnt tongue.*
**W6 is two waves now** (W0, W1, W2 and W4 all added to it). **W6a**: the recipe grammar, D20–D26, `cook … with`. **W6b**: the hands: R14's loaf, malting's first step,
water from an ungraded holder, loose salt a hand can pour, the *raw* shop loaf, `cookedAtK` agreeing on both routes, cookware rows (D27) and the venues' props.

**W6 — what a recipe can say.** D20–D27. *Files:* `S/lib/craft/{Recipe,ManualBuild}.ts`, `S/api/crafting.ts`,
`CraftingLogic.ts` (slot matching, `collectCandidate`, `buildFit`, `matchBuild`, `stampBatch`'s stages),
`S/lib/craft/CraftingDecline.ts` + reason rows, cooking's `cook.yaml` and controller, cookware rows, the testbed
venues' props (wider cookware; D27), R14's hand route for bread as probe 12 found it. *Tests:* `Recipe.schema.test`
(each new key round-trips; an unknown key throws), `CraftingLogic.choices.test` (bare, with, wrong, missing, too
many), `cooking-manual.test` (toppings by hand match; two stages by hand match), a dish as an ingredient, oil comes
back. *Depends on:* W2, W4 (stages). *Commit:* `feat(crafting): choices, counts, stages, a dish as an ingredient,
cookware by what it does`.

**W6a done (2026-12-26).** A recipe can leave things to the cook, ask for a dish, be worked in stretches and give the fat back; `cook … with a, b` chooses. *Where it
lives:* `RecipeSlot` (what a slot takes), `Ingredient` (what a thing is to a recipe, one read for the gather and the pot), and on `Recipe`: `choose` · `choicesAmong` ·
`calledWith` · `workedBy` · `fit` · `getStages`. `CraftingLogic` only asks them; `buildFit` and `carriesCategory` are gone from it. `lint:lib-statics` 326 → 325.

*Re-planned here, because the premise was wrong:*
- **D21's binder cannot say which name was missing.** `olives, mushrooms` was one MQL union, and a name nothing answered to vanished from it. An `objects` arg may say `multiple: true`
  (a key every view could already write and no arg read): a LIST, each name resolved by itself, `MqlManyResult.names`. ⚠ Two words with no comma between are still quoted, and *and* is not a
  separator: `cook pizza with olives and mushrooms` answers *Too many words — quote a name with a space in it*, though it is how the game says it back. Parked below.
- **A name only a REQUIRED slot takes** was to be `not-taken`. *A pizza doesn't take cheese* is false, so the name steers that slot instead (lens 3a).
- **D23's derived tags are out.** The union of what went in would make a bowl of stew *water* for the next boil and a martini *gin*, and even *only when all of it does* poured one mug of coffee
  into the next (hospitality's own test caught it). A batch with no substance of its own fills only a slot that names its recipe; one that must answer to a tag names an `outputMaterial`.
- **D23's pool rule does not keep a supper out**: every plated dish is in a used vessel, the sauce with it. The rule is `Ingredient.isOpenTo`, of whatever a recipe reaches for by itself: not a
  batch somebody has eaten or drunk from, not somebody else's unless the cook carries it (a dish made to order is its patron's), not a loaf somebody else has bitten. Four tests.
  ⚠ `sip` does not mark a glass as begun; `drink` and `eat` do. ⚠ Two cooks of one house cannot reach for each other's standing sauce; nothing shipped needs to.
- **D25:** a later stretch's liquid is held out of the earlier ones, or the wine of a braise would brown in the sear. By hand the heats answer in order, each held to the boil of what was in
  the pot by then. One heat asked of a staged row is its last stretch's; `getPeakHeatK()` is the fire it needs.
- **`massKg`, one key more than D20 has.** No key of D20's says *weight*, which is what the fruit recipes meant: as many pieces as come to it.

*For W7:* `CraftingApi.recipes().getRecipe(loaf.getRecipe())?.getPortions()` is `{ count, noun }`, and `stampBatch`'s piece arm is where `portionsLeft` is written. No stub was left. A slice should
carry `Fresh.getImparted()` whole (it says somebody has begun it). `portionKg` is read by `eat` already.
*For W6b:* by hand, a tangible recipe matches, with its toppings, and still lands in the dish as a pour (R14's third point); `recipe.calledWith(name, choices)` is its name. `matchBuild` is where the narrower
tag wins a tie. Every pour banks where it was drawn from (`BuildContribution.from`).
*For W11:* thirty-two cherries are a bowl of stewed fruit, and by hand that is thirty-two `pour`s: a picked handful wants to be one thing. *For W13a:* a lump of suet is three kilos and goes in whole.
*For W18:* name the recipe **Pizza** and the thing *red pizza*: the refusals say the recipe's name (*A pizza takes up to three toppings.*) and the act line the thing's. A slot's name is a singular noun, because a refusal
counts it.

*The census* (`flavor-census-after-w6a.md`) moved two dishes and nothing else: **stewed orchard fruit** (two cherries → a quarter kilo: *barely sweet, barely sour* → *clearly sweet, clearly sour*; feeds 2 → 17) and
**wine-poached fruit** (→ 0.3 kg: gains *clearly sweet*; feeds 1 → 15). Sausage and black pudding take `oneOf: [fat, suet]` and read as before.

*Seen in a world* (own port, clean boot, a throwaway pizza row since removed): *You cook a red pizza with olives and cherries.* · *You eat the red pizza with olives and cherries with a spoon. It is delicious.* ·
*There are no mushrooms in reach.* · *A pizza takes up to three toppings.* · *There's nothing to choose in a baked custard.* · a meat pot seared and then simmered, *It holds a dark pot of meat with olives, about half*,
smelling *clearly of roast meat* · `order martini with crowsfoot`, poured by Tolla from the Crowsfoot bottle and titled to the one who ordered it. ⚠ `drink` says *You drink the a crystal-clear martini* (older than this wave).

⛔ **Parked for the owner (after W6a, 2026-12-26).**
1. **`with olives and mushrooms`** is refused, and it is how the game says it back. Proposed: *and* between two names of the list reads as a comma. No other command would change.
2. **`cook` says *You cook a bowl.*** for every dish that is served in one, as it did before this wave: the approved line names the dish, and a pizza is the first that is not in a bowl. Proposed: *You cook a hearty stew with
   red wine.*, the recipe's name in the approved form. Not changed: no approved line covers a bowl.

**Decided by the lead after W6a (2026-12-26, owner away).** *You cook a bowl.* is a defect, not a gap: the approved lines name the dish (*You cook a red pizza.*), so any
dish served in a vessel says its own name → **W6b**. So are *You drink the a crystal-clear martini* and `sip` not marking a glass as begun → **W6b**.
**⛔ Parked for the owner:** `cook pizza with olives and mushrooms` is refused although the game says it back that way. Proposed: *and* between two names reads as a comma.

**W6b done (2026-12-26).** Bread, malt and stew can each be worked out by hand and then made in one go; cookware is asked for by what it does. *Where it lives:*
`ManualBuildMixin` (`receivePour`, `takeInBelly`, `readyToFinish`), `Ingredient.banked()` (one record of a thing going in, where there were two), and in `CraftingLogic` `mintPiece`,
`workedBuild`, `narrower`, `vesselMakes` and `steepedBuild`. No new class, mixin, Api member or verb. New data: `verb:` on a Discipline row (`bake`), read on `RecipeView.verb`; `servingKg` on salt.

*Re-planned here, because the premise was wrong:*
- **An ungraded pour does not always bank.** If it did, a pot of water would stop being a pot of water: `put bandage in pot` boils one. Into a vessel nobody is building in, plain water is what the vessel
  holds; it is the build's first ingredient the moment something goes in with it. So `fill pot from river` counts too, which banking at the pour never would. With a build begun, it banks at *fair*.
- **A leaven could not be pitched by `pour`**: the crock is Crafted, so its pour went into the build and never into the dough. A liquid poured on a batch at work is the batch's now.
- **The bench breaks ties too** (after the narrower tag): the kind of vessel it goes into, then a tool only one recipe names. Without it a wash for the still and spun honey could never be learned, because they ask
  for exactly what beer's mash and crushed honey ask for.
- **A pot makes no thing that is not food.** `plate` would otherwise turn a bar of iron in a pot into a knife.
- **D27, three rows held back.** `lint:capabilities` keeps *offered and never asked for* at 0, and for its reason: a word nothing consumes is an inert tag. So the words in use are `pan` (skillet, griddle, wok: the cutlet,
  the fried roots, the sear), `sheet` (baking sheet, pie tin: roasted roots), `spit` (the hearth roast), `pot` (kettle) and `cutting` (kitchen knife). **W13 ships the grill, the steamer and the mortar with the recipe that
  first asks for each**, and adds `griddle`, `wok`, `tin` and `kettle` to these rows the same way.
- **Salt pours a level teaspoon** (`servingKg: 0.006`), about half what a loaf wants; it had no serving and poured a tenth of a kilo.

*Also decided.* A finished dish names itself in `plate`'s line as in `cook`'s (*You plate up a hearty stew.*). It takes an article when its own words do (`outputAppearance`), so *boiled roots* and not *a boiled roots*; W6a's
refusals read the same. `bake dough` no longer carries the trough into the oven. A dough that has risen stops saying *a slack pale dough*. A sip teaches the tongue, as `drink` does. A thing with nothing left in it to
cook never reads *raw* or *not cooked through* (`isStillToCook`). By hand a matched dish is held at the recipe's heat, so `cookedAtK`, the kill and the warmth agree with the one-shot's. ⚠ The malt sack, the wash bucket and the like are filled by `plate <pot> into`.

⚠ **For every wave that words something after a wait:** the command's controller is gone by then, and a call on `this` does nothing and says nothing. The unit test passed, and so did `lint:completion-this`; the world showed it (`[inert] soak() called on destroyed`). Use a static.
`lint:silent-catch` was red from W6a (959 against 958: the list of names had a catch of its own); the two resolves share one now.
⚠ Two gates nobody named for this wave caught it in `test:near`: `lint:hand-matchers` (an article is taken off by `GrammarApi.withoutArticle` and nothing else) and `lint:multi-act`.

*Seen in a world* (own port, clean boot; the bakery's air staged at 299 K, because at its own 282 K a dough does not move):
```
> knead trough
It comes together and turns silky under your hands. You round it up and leave it in the trough. You've worked out how to bake Dough — the recipe is yours now (try `bake dough`).
> look trough                     (after a leaven from the crock and most of a day)
It lies still — the work is done, and the air over it is clean.
> pour dough onto sheet --amount 1L · heat sheet · plate sheet
> inventory
In hand: a loaf of bread and a loaf of bread.
> taste loaf
You take a small bite of a loaf of bread. It tastes faintly salty and faintly sweet. It smells clearly of bread. You pick out wheat flour, water, and salt. It is delicious.
> eat loaf
You eat the loaf of bread with your fingers.
> bake
You slide a loaf of bread onto the oven floor and close it up. ⚠ It will not wait for you — bread left in a hot oven burns.

> steep barley in "malting floor"
You set a sack of barley to steep in the malting floor.
The water soaks in, and the malting floor holds a bed of swollen, water-dark barley. You've worked out how to make Steep barley — the recipe is yours now.

> pour butt into pot --amount 0.5L · pour vegetables into pot · (again) · pour meat into pot · heat pot · plate pot into bowl
You've worked out how to cook Hearty Stew — the recipe is yours now (try `cook hearty-stew`).
> taste bowl                      (by hand, gone cold)
You take a small sip from a bowl. It tastes faintly sweet and barely umami. It smells faintly of vegetables. It is delicious.
> cook hearty-stew
You cook a hearty stew.
> taste bowl                      (in one go, off the fire)
You take a small sip from a bowl. It tastes faintly sweet, barely umami, and scalding. It smells faintly of vegetables. You pick out water, root vegetable, and stew meat. You like it.

> sip martini
You take a sip of the crystal-clear martini, beaded with cold.
> drink martini
You drink the crystal-clear martini, beaded with cold. It is delicious.
```
⚠ The founder's first loaf was baked before the line was read, so what was seen is `bake` working after it; the line itself was read on the dough. A second player worked out a flatbread and `bake flatbread` answered.
⚠ That loaf had stood a day as dough and had been worked with unwashed hands: `eat` said *It is revolting.* after the `taste` said *delicious*. Read, not proved: the bite carried staph's poison, and a poisoned mouthful turns the tongue against the food (`recordAversion`). The barley line was seen as *The water soaks in. the malting floor holds …* and reworded.
**For drive 18 (W19):** stage the shop warm, pitch a leaven, and let it stand hours, not a day.

*The census* (`flavor-census-after-w6b.md`) is word for word W6a's.

*Recipes nobody can learn without a rostered hand* (read off every row and every act that credits a making; not each tried). Every dish, drink, cure and bulk making has a hand route now, by a pot, a shaker, the trough or a steep, with two exceptions that want something in a **row** to tell them apart:
**white must** asks for red must's six grapes, and **lager wort** for ale wort's grist and water, so only the first of each is ever learned. Proposed for W12: a white grape, and a pale malt. The rest is not food, and nothing was changed: two or more pieces under one
hammer (axe head, warhammer head, mace head, flail head, sword blade, plough share, barbell, breastplate, mail hauberk), iron with a wooden part (shovel, sledge, assay kit, miner's dial, pressure gauge), the five smelter's recipes, lead pipe, lantern body, boot upper, sole,
leather jerkin, bailer, liner, timber set, salted hide. ⚠ `heat` and `plate` ask for no tool, so a mash worked by hand needs no mash tun; that is as shipped.

⛔ **Parked for the owner (after W6b, 2026-12-26).** Words chosen here: *You begin turning out what is in a baking sheet.* (a loaf has no dish to be plated onto) · *The water soaks in, and the malting floor holds …* · *There isn't enough water there to steep the sack of barley.*
· *You've worked out how to make Steep barley — the recipe is yours now.*, with nothing to `try`, because steeping is already one act.
⚠ **Found, not mine:** Crowsfoot's iron standpipe holds no water (`fill bucket from standpipe`: *doesn't hold liquid*), so a maltster there has to carry it in.

**Assigned by the lead after W6b (2026-12-26, owner away).** White must and lager wort can never be learned by hand (each asks for the same things as its red or ale twin) → **W12**: a white
grape and a pale malt, both true to what they are. The three held-back cookware rows (grill, steamer, mortar) → **W13**, each with the recipe that first asks for it. Crowsfoot's dry
standpipe and the thirty non-food recipes only a rostered hand can teach → a `deferred` issue at the MR. W6b's four chosen lines are listed for the owner above.

**W7 — dividing.** D28–D31. *Also D69* (`get` a portion). *Files:* `S/lib/craft/{Portioned,Cuttable}.ts`, `S/platform/thing/PortionedFood.ts`,
`S/lib/mixin.ts` (`Mixins.Portioned`), `CutController`, `SplitController`, `P/cmd/ground/split.yaml` (help),
`C/trade-dairying/src/thing/Wheel.ts` + `wheel.yaml`, `C/trade-baking/src/thing/Loaf.ts` + loaf rows,
`CraftingLogic.collectCandidate`/`consumeItemInputs`, `Eating.ts` (the portion read, D8). *Tests:* `Portioned.test`,
`wheel.test`, `hoop.test`, `CutVerb.test`, `Block.test` unchanged. *Depends on:* W3. *Commit:* `feat(food): a whole
is cut into portions — pizza, loaf, pie, roast and the cheese wheel on one protocol`.

**W7 done (2026-12-26).** A whole is cut into portions, eaten a portion at a time, drawn on by a recipe a portion at a time, and gives one up to a hand. *Where it lives:*
`PortionedMixin` (`S/lib/craft/Portioned.ts`) over the shipped `Cuttable`; `PortionedFood`, `Loaf` and `Wheel` compose it; `Tangible.lighten(kg)` is the one way matter leaves a thing that stays
itself, under `takeBite`. No new verb, Api or protocol.

*Re-planned here, because the premise was wrong:*
- **`portionsLeft` is not a counter.** A counter and a mass drift apart at the first taste. What is left is kept in portions (`5.9` of eight), one portion weighs the mass over that, and `lighten` moves both. A dried wheel has drier
  wedges, not fewer; the count people read is that figure rounded up.
- **`cut` takes no time** (D28 said two seconds). The approved transcript is one line; a begun act needs a second one nobody wrote.
- **A portion bigger than a sitting is a bite.** `eat roast` on a quarter of 0.75 kg takes 0.4 L or 0.4 kg as W3 has it and says *the roast*, not *a piece*, because no piece went. The count falls when a piece's worth has gone.
- **Eating off an uncut whole tears it** (G5: an uncut pie reads *ragged*), as taking does: ragged, a band poorer. The mouthful that does it tastes as it was.
- **D69's title.** A slice titled by *made from* an untitled shop cheese would have been the taker's, which is a way to steal for free. It is titled as the whole is, or to nobody (`recordMadeBy`, whose gate names the mixin now).
  What refuses the whole refuses a slice: a box holding it for somebody, a thing fixed in place. `Container.canRemoveContainable` has a default now, as `canAddContainable` had, so it can be asked.
- **A cure takes the whole of it.** With D31 `cure wheel` would have salted one wedge and handed back a small wheel. It stays cut as it was.
- **`wedge.yaml` is deleted.** Once the wheel stopped minting it nothing reached it (`lint:reachability`), and no shop stocked it. The census pins a cut wheel.
- The field is `division` (`''`, `neat`, `ragged`), not `cut`. An author may state it, so a tray of cookies comes out of the oven divided.

*Seen in a world* (own port, clean boot):
```
> cut loaf                                   (no knife; somebody else reads: a human cuts the loaf into slices.)
You pull the loaf apart into eight ragged slices.
> cut loaf
It's already in slices.
> get slice from loaf                        (somebody else reads: a human takes a slice of bread.)
You take a slice of bread.
> eat loaf
You eat a slice of bread with your fingers. It is delicious.
> look loaf
… Five ragged slices are left.
> cut flatbread
You tear the flatbread into rough pieces.
> cut wheel                                  (the kitchen knife in reach)
You cut the wheel into eight wedges.
> cook toasted-cheese                        (six wedges before it, five after)
You cook toasted cheese.
```

⛔ **Parked for the owner (after W7, 2026-12-26).** Words chosen here, where no approved line covers it:
1. `look`: *It is in eight slices.* · *It is in eight ragged slices.* · *Five slices are left.* · *One ragged slice is left.*; and on a slice, *A slice of red pizza, cut from the whole.* or *A ragged slice of red pizza, pulled from the whole.*
2. The room reads *Iffy cuts the pizza into slices.* when there was no knife too, because that is the one approved line. Proposed: *Iffy pulls the pizza apart.* and *Iffy tears the roast into pieces.*
3. *There's no pizza left.* is said when more slices are asked for than there are, or two hands go for the last. Once it is gone, `get slice from pizza` says the shipped *You don't see any 'pizza' here.*, because the last slice leaves nothing behind.

*The census* (`flavor-census-after-w7.md`) moved nothing but what one sitting of a loaf weighs, and the cheese it cooks with (a wedge off a cut wheel, 125 g, where the deleted wedge row was 150 g): a **lean loaf** baked in one go is 0.56 kg, so a slice is 70 g and
feeds 33 (it was 112 g and 48); a **dog loaf** is a third of a kilo, 44 g a slice, and feeds a person 11 (87); a **salted wheel** is weighed as the wheel it is. ⚠ An animal's bite is still off the whole loaf (W3's rule), so no dog went hungry: the census showed it would have.
⚠ A slice is less of a meal than W3's bite: 100 g for 112 off a baker's 0.8 kg loaf, 70 g off one baked of a liter of dough. People eat more slices, not less bread.

*For W13:* a pie, a cake, a roast is a row of `class: /platform/thing/PortionedFood`; `portions` and `portionNoun` go on the recipe (they win) or the row. Give its first keyword the one word it goes by (*pizza*, *cake*): `cut` says that word, and
everything else the full name. No roast row ships yet: today's roasts are dishes. Cookies: `portionNoun: cookie`, `division: neat`, and a name like *batch of cookies*, so one is *a cookie*. ⚠ `look` says *It is in twelve cookies.* of them: wants a line.
*For W16:* a bite of a meal is `takeBite`; `portionPhrase()` is *a slice of red pizza*; `getPortionsLeft()` 0 or a destroyed whole is an empty plate. *For W18:* nothing left ⇒ the thing is gone, so a room is *owed* when no `Portioned` stands on its surface.

**Lead, after W7 (2026-12-26).** W8 and W9 go to one agent: two commits, one verification (both edit the food's record and its rates; `test:near` alone cost 59 minutes in W7). The three wire
drives W7 edited and never ran (two dairy, controller-liquidity) and the sanitation step W3 edited → run once each in **W19**, on their own worlds, before the food drive.

**W8 — seasoning.** D32, D33. *Files:* `season.yaml`, `SeasonController.ts` + its controller row,
`S/api/crafting.ts`, `CraftingLogic.season`, `Edibility.ts`, material rows, reason rows, the help topic. *Tests:*
`season.test` (pool and solid; maker unchanged; every refusal). *Depends on:* W2. *Independent of:* W4–W7.
*Commit:* `feat(food): season — a pinch, a spoonful, a splash`.

**W8 done (2026-12-26).** `season stew with salt` works on a bowl, a glass, a loaf with all its slices, one slice, and a pot still being filled. *Where it lives:* `CraftingApi.season` → `seasonImpl` in `CraftingLogic`;
`SeasonController` and `season.yaml`, conferred by `EatingMixin`; `PinchMixin` on the material, `pinch:` on a recipe. What the sack loses the food gains, by weight; the cook, the grade and the name stand.

*Re-planned here, because the premise was wrong:*
- **`pinch` is a capability, not a field on `EdibilityMixin`** (N16), for the reason W5's sensations are: `lint:material-classes` counts a blank on every food. `EdibleSalt`, `Syrup`, `Fat` and `PungentHerb` compose it; vinegar and the
  sugars have small classes of their own (`Condiment`, `Sugar`). ⚠ So every syrup, sugar and cooking fat is a seasoning, blubber and skimmings too, and mint by the pinch: more than D33's list. True of each, but *for the owner to read*.
- **A pinch in a pot being filled is not a contribution.** Banked as one, a salted stew would match no recipe. It goes into the heaviest thing already in the pot, and the seasoned pot still taught *Hearty Stew* in the world.
- **`taste` did not tell you** (D32). At 46 g of salt in a bowl a hungry mouth said *You like it.*: salt's curve turns, but the rest of the dish and the hunger made up for it. Past its peak salt caps the liking now (`spoils` on its curve, and on no
  other: sugar does make up for too much lime). About ten pinches in a bowl read *indifferent*, twenty *You do not like it.* No bar line moved; a salted wheel went from *good* to indifferent. W14 owns the curve.
- **Poison attribution** needed a field: `ToxinTag.maker`, signed on both sides when a seasoning brings a dose. ⚠ A poison in the salt's own *makeup* names nobody, as an ingredient's does in a stew; and a pathogen from the salt is still laid at the cook.

*Decided:* a pinch of salt is 2 g, a splash of vinegar 5, of oil 8, a spoonful of honey 21; several things answering to the word are all simply salt, and the first is used; the last of the sack is a smaller pinch; what is on a shop's counter or in somebody's
hand is not in reach; a stack of eggs shares one pinch out; a brim-full bowl loses a drop. A made dish goes by its recipe's first word (*the stew*), plain matter by its name (*the water*), and a pot or a bowl of nobody's recipe by itself (*the cook pot*).

*Seen in a world* (own port, clean boot):
```
> season pot with salt                    (still being filled; it went on to be a hearty stew)
You add a pinch of salt to the cook pot.
> taste bowl
You take a small sip from a bowl. It tastes faintly sweet and barely umami. It smells faintly of cooked meat. It is delicious.
> season bowl with salt
You add a pinch of salt to the stew.
> taste bowl
It tastes faintly sweet, faintly salty, and barely umami. … It is delicious.
> season bowl with salt · taste bowl
It tastes clearly salty, faintly sweet, and barely umami. … It is delicious.
> taste bowl                              (nineteen pinches in)
It tastes strongly salty, faintly sweet, and barely umami. … You do not like it.
> season stew                             Season it with what?
> season stew with nutmeg                 There's no nutmeg in reach.
> season stew with lantern                You can't season food with a storm lantern.
> season stool with salt                  You can't season a bar stool.
```
⛔ **Parked for the owner (after W8, 2026-12-26).** One line no approved row covers: `season` by itself answers *Season what?*
*For W10:* pepper and chili are `PungentHerb` rows; state `pinch: { word: pinch, grams: 0.5 }` and nothing else is needed. *For W13:* tomato sauce's recipe states `pinch: { word: spoonful, grams: 20 }`. *For W16's `salt` reserve:* the salt a person seasons with is in the makeup like any other.
⚠ W6b's hand-made stew wants a **lit** fire: in a clean boot the cookhouse oven is empty, `heat pot` still says the pot takes the heat, and it plates as *cooked fare*. `stoke charcoal into oven`, `light oven` first (drive step 4).

**W9 — acid and cold.** D34–D37. *Files:* `Freshness` and `Contaminable` rate reads, `S/lib/material/Acidity.ts`
(the mix read, an instance method), `S/lib/thermal/Thermal.ts` (effective melting point), settings rows, the law
row, a `lacto` maturation profile kind value if the profile vocabulary needs a word (`lint:closed-vocabularies`),
crock, salted-ice and ice-cream rows in the testbed's trades. *Tests:* `Freshness.ph.test` (vinegar pickle sound at
two game weeks beside a spoiled fresh one), `Thermal.cryoscopic.test` (cream sets in salted ice only; melts out),
a maturation test for kimchi's pH and sourness over days. *Depends on:* W2. *Commit:* `feat(food): acid keeps food;
salt lowers ice's melting point`.

**W9 done (2026-12-26).** Acid keeps food, a crock makes its own acid, and salt makes ice colder. *Where it lives:* `Freshness.acidTerm` in both growth laws; `BlendLabel.ph()` and `Fresh.getPh()`; `MaturationProfile.makes` with the `lacto` profile;
`Fusion.meltsAtK(makeup)` behind both phase reads; `FrozenFood`, `IceCream` and the recipes `sweet-cream` and `salted-ice` in dairying; a pickling crock in the test cookhouse.

*Re-planned here, because the premise was wrong:*
- **The hydrogen-ion mean (D34) is right of acid in water and false of food**, which takes acid up. By it a teaspoon of vinegar in a stew reads pH 4.2 and `season` is the cheapest preservative in the game. Each part counts by its share and by how strongly it holds its pH (flesh 1, water 0.02,
  a sixth more for each g/kg of `sour`): the same teaspoon reads about 6, and a jar a quarter vinegar 3.1, a pickler's own figure.
- **Spoilage never reaches nothing** (D34 said 0 at 4.2). No fruit in the game would ever have rotted. Molds and yeasts keep a twentieth of the rate (`freshness.moldShare`); pathogens do stop dead.
- **D35's acid is matter.** `makes: { material, fraction }` folds lactic acid into the batch's record as it converts, a hundredth of it by the fifth day. Sourness, pH and keeping all follow from that, and one profile serves kimchi, sauerkraut and pickles because it names no product. The mechanism is the shipped `microbial`: no new word.
- **1.86 is water's constant, not a setting** (D37), and only what melts as water is lowered: butter goes at its fat's heat, salted or not.

*Two defects found in the icebox and mended:* **opening an icebox billed its contents the whole time it was shut at the kitchen's heat**, wherever a room keeps its own temperature. A body drifts by what holds it when it is read, and nothing in a shut box can be read. `Coolbox` settles its contents before the lid moves. And **a thing in a jug or a bag in the icebox read the kitchen's air**, so a cream that set in its jug sat in the cold and melted. ⚠ The first is still true of a thing *moved* into or out of
the cold after a long wait nobody read; left as shipped.

*Decided:* a food that freezes, and one that melts, is the same food: its cook, grade, load, pathogens and doses cross both ways, or a freezer would launder a bad cream. An unstirred batch is a band down; a stir counts only once the cream is at its setting point. The recipes have no verb of their own (`cook sweet-cream`, as `scald-milk`).

*What moved, at 20 °C, days until it looks a little off:* limes, lemons, oranges, grapefruit, grapes, cherries, olives and their fresh juices 1.5 → 31 · cranberry 1.8 → 37 · levain 1.4 → 28 · buttermilk 1.4 → 8 · soft curd 1.4 → 5 · **bread** 1.4 → 2.1 · dough 1.4 → 2.0 · hard cheese 2.0 → 3.0 · cane 1.4 → 2.3 · sausage and ricotta barely. *Did not move:* **wine, must, beer and
cola** (none tabulates any spoiling, so there was nothing to slow), meat, milk, eggs, roots. ⚠ The bar's *day's juice* keeps a month now. *Freezing:* the sea, brine, syrup and puddles have rows and no record, so the pans, the tide and winter are as they were; a pail of water you salt freezes later.

*The law* (`microbial-spoilage` 1.1, and a new 1.5; `no-spontaneous-contamination` 2.2), for the owner to read:
> Acid slows growth. The acid term is f_pH = (pH − 4.2) / (6 − 4.2): 1 at pH 6 or above, and falling in a straight line toward the floor. Molds and yeasts do not mind acid, so f_pH is never less than 0.05. The pH of a food made of parts is the mean of theirs, each counted by its weight and by how strongly it holds its own pH: a strong acid counts for much, plain water for almost nothing.

> …water-activity floor. Acid slows them all as it slows spoilage, and at or below pH 4.2 none of them grows.

*Seen in a world:*
```
> look creamjug                           (shut in a cooler with the salted ice, stirred once as it stiffened, four hours)
an earthenware jug … There is a batch of ice cream in it.
> look batch
a batch of ice cream Pale cream frozen firm, already going glossy at the edges where the air has got to it.
> taste batch
You take a small bite of a batch of ice cream. It tastes strongly sweet and rich. It smells faintly of milk. It is delicious.
> look otherjug                           (the same cream, over ten hours in a cooler with a plain block)
It holds thick, pale sweet cream, about half.
> look creamjug                           (the ice cream, put back in its jug and left out three hours)
It holds thick, pale sweet cream, a finger. What is in it looks fine: clean, balanced, and well made.
> taste picklebowl · taste waterbowl      (roots in a quarter vinegar, and in water, after the same wait)
It tastes clearly sour and barely sweet. It smells clearly of sour. You like it.
It tastes barely sweet. It smells strongly of rot. It is revolting.
```
⚠ The two weeks of drive 14 were proved by a unit test (`Freshness.ph.test`), not in the world: a two-week jump was still running after ten minutes and was stopped. The melt that happened under a `look` answered *Something went wrong there.*; `look` brings a thing up to now first now, and says *You don't see any 'batch' here.* (seen as the error; the mend is not driven).

*The census* (`flavor-census-after-w9.md`) moved only what is very salty: the trail ration, black pudding and sausage a little (still *delicious*), the salted wheel to indifferent. New in it: sweet cream (*strongly sweet, rich*, delicious) and lactic acid.

*For W10:* cabbage wants a salted form tagged `brined-vegetable`; nothing else. *For W13:* kimchi is a recipe of salted cabbage, chili, garlic (`outputMaterial` tagged `brined-vegetable`, so it is a mixture and keeps its parts) poured into `/trade/cooking/thing/pickling-crock`; five days at 293 K, no lag, stops under 277 K, slack over 299 K. A vinegar pickle is any recipe with vinegar in it: a quarter
of the weight is plenty. ⚠ `lint:material-classes` fell to 6486 because salt, rock salt and ice now state figures they lacked; a new food adds its own blanks, so W10 and W13 raise it or author as much.
*For W19:* drive 16 wants a shut icebox and about three game hours; look at the cream with the lid up.
⛔ **Parked for the owner (after W9, 2026-12-26).** Names and descriptions chosen here: *batch of ice cream* · *heap of salted ice* · *pickling crock* · *sweet cream*. The melting law of nature (`latent-heat`) does not yet say that salt lowers ice's melting point; proposed: *Salt or sugar dissolved in its water lowers where a thing melts and sets, by 1.86 K for every mole of particles in a kilogram of water.*

**Lead, after W8 and W9 (2026-12-26, owner away).** `heat pot` appearing to work with no fire lit → **W19** checks it on a clean boot; if true it is a defect, fixed there. Bare `season` answers
*Season what?*, the shape of the approved *Season it with what?*: listed for the owner. The law's new sentences (`microbial-spoilage` 1.5, 1.1, the pathogens') are law text: **the owner reads
them word by word at review**; the proposed `latent-heat` sentence is parked.

**✅ Ruled by the owner, 2026-12-26** (*"yes to all three"*): (1) `lint:boundary-roles` may rise by two: 53 now, 54 in W17; (2) *and* between two names in `cook … with` reads as a comma;
(3) with no knife a bystander reads *Iffy pulls the pizza apart.* or *Iffy tears the roast into pieces.* Requirements R21. (2) and (3) are code → **W10b** carries them.

**W10 — the larder, plants.** Rows only: for each of tomato, onion, garlic, potato, cabbage, lettuce, cucumber,
squash, sweet pepper, chili, mushroom, rice, maize, oats, common bean, soybean, chickpea, lentil, basil, thyme,
oregano, parsley, bay, black pepper, cinnamon, cumin, ginger, mustard, sesame, apple, cocoa, vanilla, hazelnut,
almond — a material (tastes, aromas, sensations, amounts, kinetics by `extends:` a kind), a plant, a crop, a seed
and a seed line on the testbed's counter; a wild row on the biome where it grows; carrot and turnip split into two
materials. *Files:* `C/trade-farming` (and `-forestry` for the nuts), `C/test-fixtures` counters, biome rows.
*Acceptance:* `lint:producers` ceilings lowered to the new counts; `lint:folders` (25 a folder: the crop folder
splits by family), `lint:row-repeats`, `lint:reachability`, farming's vitest. **Two halves:** W10a the vegetables, grains and pulses; W10b the
herbs, spices, fruit, nuts and the wild rows. *Depends on:* W1, W4, W5 (so rows are
written once). *Independent of:* W6–W9, W11, W12. *Commit:* `content(food): the larder — vegetables, grains, herbs,
spices, fruit, nuts`.

**W10a done (2026-12-26).** Seventeen crops, each a species, a plant, a seed line on the general store's counter, a harvest and a material; carrot and turnip are two foods; the mill makes cornmeal, oatmeal and rice flour. *Where it
lives:* vegetables and pulses at `/trade/farming/idea/material/{vegetable,pulse}/`, grains with their siblings at `/stuff/idea/material/food/cereal/`, plants and seeds in `plant/{garden-crop,field-crop}/` and `seed/{garden-seed,field-seed}/`
(a folder named for its kind is a family and costs no subject folder). Rows, two gates' lists and tests only; the real onion is proved off its own row (`trade-farming/src/__tests__/larder.test.ts`), as is every crop's circle, packet to plant to good.

*Decided:*
- **A garden crop is grown a plant at a time and gives a cook's handful** (a head of garlic is 60 g; four tomatoes a pound). A field crop gives a 25 kg sack, which is its own seed, as wheat's is. ⚠ So one bean in a pot gives a whole sack, as one wheat always has: kernel, left.
- **Rice wants water and the ground already had it**: `floodTolerant`, and an inlet left open on the patch. **A mushroom is the growing model with both light figures at nothing**, on the bed's own compost, which each flush uses up; it is planted from spawn. Soybean, chickpea and
  lentil draw no nitrogen, as clover does not; a common bean draws well under half of what oats do.
- **`root-vegetable` is a tag.** Every *roots* recipe asked for any `vegetable`, so tomatoes would have made *Roasted Roots*. The seven ask for roots now (carrot, turnip, potato, the pantry's bundle); a stew still takes any `vegetable`, which lettuce, cucumber (`salad`) and garlic are not.
- **Salted cabbage is a recipe** (a head and two parts of salt in a hundred, into a pail): the word the crock's `lacto` profile matches had no producer.
- **Plant descriptions hold at every stage of growth.** The first draft had onions falling ripe on a seedling; `look` shows one text from sprout to harvest. ⚠ Shipped wheat, barley, grape and others still describe the ripe plant.

*How the gaps were met.* 23 new foods brought about 150 blanks; `lint:material-classes` is **6484** (was 6486). Paid with `biologicalSource` on seventy shipped rows (`analyze chemistry` says where a flour, a rum or a milk came from) and the latent heat of ten drinks' kinds, inert until a row
says it boils. New kinds: `dry-seed`, `grain`, `flour`, `pulse` (base-library), `fresh-juice`, `must`, `beer`, and a Clade's `class`/`order`/`family`/`genus`. Ideas 1732 → **1730**; subject folders 288 → **273** (the plant tree's rungs are Clade rows now).

| food | raw | an hour at the boil, alone | forty minutes in a 450 K oven |
|---|---|---|---|
| tomato | clearly sour, faintly umami, faintly sweet · faintly of tomato — delicious | clearly umami, clearly sour, faintly sweet · faintly of tomato — delicious | clearly sweet, clearly umami, faintly sour · clearly of caramel — delicious |
| onion | clearly bitter, faintly sweet, faintly sour · clearly of onion — indifferent | clearly sweet, barely umami, barely bitter · clearly of cooked onions — good | clearly bitter, clearly sweet, barely umami, barely sour · clearly of caramel — good |
| garlic | clearly bitter, barely umami, barely sweet · clearly of garlic — unpleasant | clearly sweet, faintly umami, barely bitter · clearly of cooked onions — good | clearly bitter, faintly sweet, faintly umami · clearly of caramel — good |
| potato | clearly bitter · barely of earth — unpleasant | faintly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| carrot | clearly sweet, barely bitter · barely of earth — delicious | clearly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| turnip | clearly bitter, faintly sweet · faintly of cabbage — good | clearly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| cabbage | faintly bitter, faintly sweet · faintly of cabbage — good | clearly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| salted cabbage | clearly salty, faintly bitter, faintly sweet · faintly of cabbage — good | clearly salty, clearly sweet · faintly of vegetables — good | clearly salty, clearly sweet, barely bitter, barely umami · clearly of roast vegetables — good |
| lettuce | faintly bitter, barely sweet · barely of green — good | faintly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| cucumber | faintly sweet, barely bitter · barely of cucumber — delicious | faintly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| squash | faintly sweet · barely of green — delicious | clearly sweet · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami · clearly of roast vegetables — delicious |
| sweet pepper | clearly sweet, faintly sour · barely of green — delicious | clearly sweet, faintly sour · faintly of vegetables — delicious | clearly sweet, barely bitter, barely umami, barely sour · clearly of roast vegetables — delicious |
| mushroom | faintly umami, barely sweet · barely of mushrooms — delicious | clearly umami, barely sweet · faintly of mushrooms — delicious | clearly umami, barely bitter, barely sweet · faintly of mushrooms — good |
| rice | barely sweet · barely of grain — delicious | faintly sweet · faintly of porridge — delicious | faintly sweet · clearly of bread — delicious |
| maize | barely sweet, faintly rich · barely of grain — delicious | faintly sweet, faintly rich · faintly of porridge — delicious | faintly sweet, faintly rich · clearly of bread — delicious |
| oats | barely sweet, barely bitter, faintly rich · barely of grain — delicious | faintly sweet, barely bitter, faintly rich · faintly of porridge — delicious | faintly sweet, barely bitter, faintly rich · clearly of bread — delicious |
| beans | faintly bitter, barely sweet · barely of green — indifferent | faintly sweet, barely bitter, barely umami · faintly of beans — delicious | faintly umami, faintly sweet, barely bitter · clearly of toast — delicious |
| soybeans | clearly bitter, barely sweet, barely umami, rich · barely of green — good | faintly bitter, faintly umami, faintly sweet, rich · faintly of beans — delicious | faintly umami, faintly sweet, rich · clearly of toast — delicious |
| chickpeas | faintly sweet, faintly bitter, faintly rich · barely of green — good | faintly sweet, barely umami, faintly rich · faintly of beans — delicious | faintly umami, faintly sweet, faintly rich · clearly of toast — delicious |
| lentils | faintly bitter, barely umami, barely sweet · barely of earth — good | faintly umami, faintly sweet · faintly of beans — delicious | faintly umami, faintly bitter, faintly sweet · clearly of toast — delicious |

*(Ten minutes at the boil: the onion is still* clearly of onion, *faintly bitter and faintly sweet; beans, chickpeas and soybeans are hardly changed.)* `flavor-census-after-w10a.md`; the census has a new table, *The larder, raw and cooked*, which any later food joins by itself. No bar line and no shipped dish moved.

*Seen in a world* (own port, clean boot; the growing staged):
```
> plant seed in pot
You press the seed into the soil. a row of onions will grow here.
> look onions
… It is still a seedling. It looks healthy. It is too cold here for it to be doing anything.
> harvest onions · harvest tomatoes                    (staged ripe)
You take a bunch of onions off a row of onions, and what is left of the plant comes away with it.
You pick a tomato from a tomato vine — 8 in all — and it keeps its place.
> taste onions
You take a small bite of a bunch of onions. It tastes clearly bitter, faintly sweet, and faintly sour. It smells clearly of onion.
> taste bowl                                           (poured into a pot of water, heated, plated)
You take a small sip from a bowl. It tastes faintly sweet and faintly bitter. It smells clearly of onion. … It is delicious.
> taste bowl                                           (the same, seventy minutes on the oven)
It tastes faintly sweet, barely bitter, and barely umami. It smells faintly of cooked onions. … It is delicious.
> taste tomato · taste bowl                            (raw; then two of them, ten minutes)
It tastes clearly sour, faintly umami, and faintly sweet. It smells faintly of tomato. It is delicious.
It tastes faintly umami, faintly sour, and faintly sweet. It smells faintly of tomato. … It is delicious.
```
⚠ **What is not true yet:** an onion, a potato, a head of garlic and a squash go off nearly as fast as a lettuce. They keep a winter because they are asleep and alive, and nothing in the spoilage model says so; no row was given a false water activity to fake it. For the preservation slate.
⚠ **A defect W4 brought, found here and left (kernel):** in a brand-new database the world clock starts at 0, and `ThermalMixin.reconcileThermal` reads a stamp of 0 as *never touched*; its first touch asks the doneness for a reading, which asks the temperature again, for ever. Every food placed in the
first second of a new world logs `ThermalMixin.restamp … Maximum call stack size exceeded` (493 of them) and keeps the default ambient until it is next moved or its room changes. Nothing else was seen to break. A guard around the first touch mends it; → **the next wave that opens `Thermal.ts`, or W19.**

*For W10b:* the kinds to extend are there (`garden-crop`, `garden-seed`; a tree extends `plant`); each new herb brings 11 blanks, so make an herb kind and give mint, juniper, saffron and hay its figures; `biologicalSource` is spent on the foods. New aroma folders go under a parent
(`food/` is at 22). A chili is another *Capsicum*. *For W13:* asks by tag: `tomato`, `onion`, `garlic`, `potato`, `mushroom`, `cabbage`, `beans`, `soybean`, `chickpea`, `lentil`, `rice`, `cornmeal`, `rice-flour`, `oatmeal`; use `massKg` on a sack. *For W14:* the hold's mushrooms are
`/trade/farming/thing/provision/mushroom`. *For W19:* `pour onions into pot` is the act that cooks one; `put onions in pot` only stands it in the water.

⛔ **Parked for the owner (after W10a, 2026-12-26).** New words for the nose: **onion · garlic · tomato · mushrooms · cabbage · beans · cucumber**, and the name *salted cabbage*. All the new names and descriptions. A ripe mushroom bed says *It is fully grown, heavy with fruit.* and one between flushes
*…and in flower.*, because the kernel has one line for everything that bears; proposed, for a fungus: *It is thick with mushrooms.* and *The buttons are just showing.*

**Lead, after W10a (2026-12-26).** The first-touch recursion in `reconcileThermal` (a clock at 0 reads as *never touched*: 493 things at a clean boot) is W4's defect and the build's → fixed at the
**start of W10b**, reproduced in a test first. The mushroom bed's two lines (*heavy with fruit*, *in flower*) are parked with W10a's wording for the owner. Onions keeping no longer than lettuce → preservation slate.

**W10b done (2026-12-26).** Sixteen plants, from a packet to a plate: basil, parsley, thyme, oregano, bay · black pepper, chili, cinnamon, cumin, ginger, mustard, sesame, vanilla · apple, almond, cocoa; and the hazel, which already stood, let grow for its nuts. Lemon, mint, juniper and
saffron shipped already and were given their kinds. *Where it lives:* `/trade/farming/idea/material/{kitchen-herb,spice}/` (mint and juniper moved there), plants in `plant/{garden-crop,orchard-tree}/`, seeds in `seed/{garden-seed,tree-seed}/`, goods in `provision/{kitchen-herb,spice}/`; the hazelnut is
forestry's; six grinds in `trade-cooking/content/recipes/grinding/`. All seventeen seeds are on the general store's counter. Three trees stand in bearing in the orchard close, so an apple, an almond and a hazelnut can be picked on a fresh boot.

*First, three fixes* (their own commit): a stamp of 0 is a time (the temperature's *never touched* is an empty log, the doneness's an empty sample: a clean boot logged 493 restamp errors and logs **0** now); *and* in a list; food torn by hand.
- ***And* lives in the binder's list slot** (`type: objects` with `multiple: true`), so any list argument reads it; `cook … with` is the only one today. Unchanged, knowingly: a plain slot's commas are MQL's own union (`get hat, coat`), and `job apply --for` is an option you repeat. The longest run of words
  something answers to whole is one name, so a salt and pepper mill is nameable. That needed a mend in `GrammarApi`: four words of five scored as high as a whole prefix match.
- **The other clocks this build touched** were read for the same fault. The kinetic record was right already (`null`). Freshness, moisture, contamination and maturation still read 0 as *never touched*, as all of the engine's older stamps do; there it only starts the count at the next look instead of at second 0, and nothing recurs.

*Decided:*
- **When it goes in the pot is the herb's lesson.** A soft herb (basil, mint, parsley) has lost nine tenths of its smell in an hour at the boil and a third in ten minutes; a woody one (thyme, oregano, bay) keeps three quarters after the hour. Dry air does nothing to either, so they dry well. Mint's cool goes with its smell. ⭐ No heat takes a
  chili's: it is as hot after an afternoon; mustard's sting is gone in an hour, ginger's half.
- **Cocoa and vanilla are made by standing somewhere warm**, with no verb and no vessel: a kinetic change with a ladder, as limestone becomes quicklime. Wet cocoa beans kept at 298 K five or six days are cocoa; under 288 K they never are. A green vanilla pod is a month curing at 295 K and five days at 318 K. Then cocoa wants roasting: nothing smells of
  chocolate before it. (Not a maturation profile: that is a liquid in a vat.)
- **Ground pepper is pepper.** A quern takes the whole spice and gives the same matter in a bowl, as pounded salt is salt; no second material. `mill` already reads recipes for whatever is not grain. A chili and a peppercorn are sold dry, as they are used; ginger is sold fresh and is not ground.
- **A pinch of black pepper is 0.5 g, of an herb 1, of ginger 2, of saffron a twentieth.** Piperine is written in chili's own units (its heat is a hundredth as strong).
- **The wild rows are not written.** No biome states what grows on it, so there was no shape to fill, and inventing one is foraging's to do → hunting-slate.

*How the gaps were met.* About ninety blanks came with the foods; `lint:material-classes` is **6478** (was 6484). A leaf kind, a dyestuff kind and an oilseed kind now speak for mint, the mulberry leaf, weld, woad, madder and flax seed; the wood kind says for every timber how it swells and what ash it leaves. Ideas 1730 → **1724**, subject folders 273 → **266**.
`lint:producers` did not move (A 32: nothing asks for a spice until W13).

| food | raw | an hour at the boil, alone | forty minutes in a 450 K oven |
|---|---|---|---|
| basil | barely bitter · clearly of basil — good | barely bitter · faintly of basil — delicious | barely bitter · barely of vegetables — good |
| parsley | faintly bitter, barely sweet · faintly of parsley — delicious | faintly bitter, barely sweet · barely of vegetables — good | faintly bitter, barely sweet · barely of vegetables — good |
| thyme | faintly bitter · clearly of thyme — good | faintly bitter · clearly of thyme — good | faintly bitter · faintly of thyme — good |
| oregano | faintly bitter · clearly of oregano — indifferent | faintly bitter · clearly of oregano — good | faintly bitter · faintly of oregano — good |
| bay leaf | clearly bitter, faintly rich · clearly of bay — good | clearly bitter, faintly rich · clearly of bay — good | clearly bitter, faintly rich · faintly of bay — good |
| mint | faintly bitter, cool on the tongue · clearly of mint — indifferent | faintly bitter, cool on the tongue · faintly of mint — delicious | faintly bitter · barely of vegetables — good |
| black pepper | clearly bitter, hot enough to make your eyes water · faintly of black pepper — unpleasant | clearly bitter, hot enough to make your eyes water · faintly of black pepper — unpleasant | clearly bitter, hot enough to make your eyes water · barely of black pepper — unpleasant |
| chili | faintly bitter, faintly sour, hot enough to make your eyes water, rich · faintly of chili — indifferent | faintly bitter, faintly sour, hot enough to make your eyes water, rich · barely of chili — indifferent | faintly bitter, faintly sour, hot enough to make your eyes water, rich · barely of chili — unpleasant |
| cinnamon | faintly bitter, faintly sweet · faintly of cinnamon — delicious | faintly bitter, faintly sweet · faintly of cinnamon — delicious | faintly bitter, faintly sweet · barely of cinnamon — good |
| cumin | clearly bitter, rich · faintly of cumin — good | clearly bitter, rich · faintly of cumin — good | clearly bitter, rich · barely of cumin — good |
| ginger | faintly bitter, barely sweet, clearly spicy · faintly of ginger — delicious | faintly sweet, faintly bitter, faintly spicy · barely of ginger — delicious | faintly sweet, faintly bitter · barely of ginger — good |
| mustard seed | clearly bitter, rich, clearly spicy · faintly of mustard — good | clearly bitter, rich — indifferent | clearly bitter, rich — indifferent |
| vanilla | clearly bitter, faintly sweet, faintly rich · clearly of vanilla — good | clearly bitter, faintly sweet, faintly rich · clearly of vanilla — good | clearly bitter, faintly sweet, faintly rich · faintly of vanilla — good |
| green vanilla | strongly bitter, barely sweet · barely of green — indifferent | strongly bitter, barely sweet · barely of green — indifferent | strongly bitter, barely sweet · barely of green — indifferent |
| apple | clearly sweet, clearly sour · faintly of apple — delicious | clearly sweet, clearly sour · faintly of stewed fruit — delicious | strongly sweet, faintly sour · clearly of caramel — delicious |
| almonds | faintly sweet, barely bitter, rich · barely of nuts — delicious | faintly sweet, barely bitter, rich · barely of nuts — delicious | faintly sweet, faintly bitter, rich · clearly of nuts — delicious |
| hazelnuts | faintly sweet, barely bitter, rich · barely of nuts — delicious | faintly sweet, barely bitter, rich · barely of nuts — delicious | faintly sweet, barely bitter, rich · clearly of nuts — delicious |
| sesame seed | faintly bitter, rich · barely of nuts — good | faintly bitter, rich · barely of nuts — good | faintly bitter, barely sweet, rich · clearly of nuts — delicious |
| cocoa beans | strongly bitter, clearly sour, rich · barely of sour — indifferent | strongly bitter, clearly sour, rich · barely of sour — indifferent | strongly bitter, barely umami, rich · clearly of chocolate — good |
| wet cocoa beans | overpoweringly bitter, clearly sour, faintly sweet, rich · barely of fruit — revolting | overpoweringly bitter, clearly sour, faintly sweet, rich · barely of fruit — revolting | overpoweringly bitter, clearly sour, faintly sweet, rich · barely of fruit — revolting |

*(Ten times running, the same chili reads less: in the world, below.)* `flavor-census-after-w10b.md`. No bar line and no shipped dish moved. The census's larder table takes herbs, spices and nuts now too.

*Seen in a world* (own port, clean boot; restamp errors in its log: 0):
```
> taste ginger
You take a small bite of a hand of ginger. It tastes barely bitter, barely sweet, and clearly spicy. It smells faintly of ginger. It is delicious.
> taste chili                                          (one mouthful, and the pod is gone; its sugar was turned down after this)
You take a small bite of a dried chili. It tastes faintly sweet, faintly sour, hot enough to make your eyes water, and rich. It smells barely of chili.
> season loaf with pepper
You add a pinch of black pepper to the loaf.
> mill peppercorns                                     (a quern on the floor, a bowl in reach)
You put a twist of peppercorns through the stones and catch what comes off in something.      (the room was dark)
> cook probe-stew with basil and cumin                 (a recipe staged for this: no shipped dish leaves two choices until W13)
You cook a probe stew with basil and cumin.
> cook probe-blend with chili and nonesuch
There is no nonesuch in reach.
> season "probe stew" with chili
You add a pinch of chili to the probe-stew.
> taste "probe stew"                                   (three pinches in)
You take a small sip from a bowl. It tastes faintly sweet, clearly spicy, and faintly rich. It smells barely of basil. … It is delicious.
> taste stew  …  taste stew                            (a cut of stew meat with three pinches on it: the first taste, and the tenth)
It tastes faintly umami, clearly spicy, and rich.      It tastes faintly umami, faintly spicy, and rich.
> cut loaf                                             (no knife, in the testbed plaza; and what the other player saw)
You pull the loaf apart into eight ragged slices.
a human pulls the loaf apart.
> harvest "apple tree" · harvest "hazel bush"
You pick an apple from an apple tree — 12 in all — and it keeps its place.
You pick a handful of hazelnuts from a hazel bush — 10 in all — and it keeps its place.
> taste cocoa                                          (wet, out of the pod)
It tastes overpoweringly bitter, clearly sour, faintly sweet, and rich. It smells barely of fruit. It is revolting.
```
⚠ **Not seen in the world:** cocoa and vanilla turning (a week and a month of clock; proved on a real good by `trade-farming/src/__tests__/curing.test.ts`), and a stew cooked by hand over the fire for two hours and then seasoned. A day's clock jump with three siblings on the box did not come back in ten minutes, and one boot beside our own tests ran past its 900 seconds.
⚠ **Found here and mended:** a flavor change may fade a *sensation* since W5, and no row did until mint; the template applier took its path for a row to stand up, warned at boot, and on a restore would have dropped the whole field. It reads a sensation as it reads an aroma now (a document).
- **Read off the spoilage model:** a green vanilla pod left wet in a room at 295 K is rotten in three days, and a month of curing needs it sound; hung until it has lost two fifths of its water, nothing grows on it at all. Wet cocoa needs no such care, because its own acid keeps it through the week. Nothing says the first out loud but the pod itself.
- The stones take a fresh thing as readily as a dry one, which is why ginger is not offered to them.
*For W13:* asks by tag: `basil`, `parsley`, `thyme`, `oregano`, `bay` (and `herb` for any), `black-pepper`, `chili`, `cinnamon`, `cumin`, `ginger`, `mustard`, `sesame`, `vanilla` (cured; the pod off the vine is `green-vanilla`), `apple`, `almond`, `hazelnut` (and `nut` for either), `cocoa`; ground, each is the same tag poured. Put a soft herb in a late stage. *For W19:* the chili drive (step 7) can take a chili off the counter's seed line or a grower's twist; no shop sells the spices themselves yet.
⛔ **Parked for the owner (after W10b, 2026-12-26).** New words for the nose: **basil · thyme · oregano · parsley · bay · black pepper · chili · cinnamon · cumin · mustard · apple · nuts · chocolate**. All the new names and descriptions; the words a curing pod and fermenting beans say on `look`.


**W11 — the larder, animals and drink plants.** The pig herd (the species and its butchery table ship; a herd row
and a testbed pen), crab meat, whale meat tagged `meat`, blood caught at butchery as a bulk yield for black pudding;
coffee, tea, hops, agave, gentian as plants with their processes (roasting and withering are `kinetics:` on the
material; no verb). *Files:* `C/trade-ranching`, `-fishing`, `-farming`, `-cooking` (the blood line on the carcass
module), test-fixtures. *Depends on:* W1, W4. *Independent of:* W10, W12. *Commit:* `content(food): pigs, crab,
blood for the pudding; coffee, tea, hops, agave, gentian`.

**Lead, after W10b (2026-12-26).** Wild rows are hunting-slate's: no biome states what grows on it. `test:near` runs scoped to the wave (`-- <base>`) from here; the whole branch is checked once at
code-complete. `PackLogic.newbie-wilds` sits at its 5 s limit (4.7 s alone) and `check-row-repeats` re-reads the tree in every test → a `deferred` issue at the MR. No shop sells the spices
themselves, only seed: the testbed's grocer gains them in **W13a**, where the recipes want them.

**W11 done (2026-12-26).** Pork, blood, crab, whale and horn off an animal; coffee, tea, hops, agave and gentian from a packet to a good; ochre from the ground. Cranberry and grapefruit had whole chains already (seed, plant, fruit, matter; nothing to do). `lint:producers` arm A **32 → 27**.

*Where it lives:* pork's muscles `/stuff/idea/material/tissue/muscles/pork/` and cuts `/trade/cooking/thing/cut/pork/`; lard and its crock in trade-cooking, `render-lard` beside the sausage; the drink plants with W10b's; `roasted-coffee` in trade-hospitality's `hot/`, `ground-coffee` with the grinds; the pen `/world/testbed/place/pigpen`
(southeast of the yard; its book, bin and trough in `thing/pig/`), the only pigs there are.

*Decided:*
- **Pork is a matter of its own.** Every quadruped shared one set of muscles, so a pig's shoulder was an ox's. What tells them apart on a tongue is the fat and the sugar, so the swine modules name pork muscles and leave pork cuts: rows only. Sheep, goat, horse and ox still share a set (a mutton is the same step).
- ⭐ **The first cut bleeds the carcass** (`Butcherable`, no new hook). The blood is the body's own `bloodVolume`, so one that bled out in a fight has little; it runs into the roomiest vessel the butcher carries, or the one named (`butcher pig into pail`); with none it is lost. After the first game hour it has set. The word `into` is `milk`'s; the view had an arg like it that nothing read (cut in controller-liquidity). It is help text and one argument: *for the owner to read.*
- **Butcher's blood is a food; a ward's unit is not** and no longer carries the tag, or a pudding could have been made of somebody.
- **The pudding is a pudding now:** 0.5 L of blood, a cup of oatmeal, two spoons of lard, a casing, and two liters of water that go back (`returns`). It had asked for a whole 25 kg sack of grain and a kilo and a half of fat. A pig's fat comes off in sheets of 1.5 kg, not one lump of thirty.
- **Horn:** the line on the horn module was not enough, since only satyrs and tieflings carried the module. Cattle carry it now.
- **Ochre** is the iron pan on top of the Hill Quarry's clay, ten centimeters of it.
- ⛔ **Lead white is cut, not made** (D39): the corrosion is easily a row, but **no ore in the realm gives lead**, so its first step would only have moved the gap. Gone: the recipe, the cake and its crust. The colorman sells the ground pigment instead, the drive lost its grinding step, and `metabolism.leadDustDose` waits with nothing to grind → paint-slate's corrosion jar, which wants a lead ore first.
- **A finished change hands over** (`Thermal.startOnWhatItBecame`, `KineticRecord.succeededBy`): a thing that had become something else never ran its new matter's own changes, so withered tea could not be fired. No shipped ladder ends on a matter with changes of its own, so nothing else moved. And a food burnt on its way through a rung is recorded as what it became.
- **Tea is a day on the floor of a warm room, then the fire**; fired the hour it was picked it stays a green leaf. **A light roast is sharper than a dark one.** ⭐ **Hops boiled an hour are bitter and smell of nothing; put in last, the other way.** An agave is sweet after a day at the boil.
- `preserved` for the toasted ration was not trivial (no food states it) → W13a, as planned.
- Mended in passing: a carcass worked to nothing read *You open something with…*; churned cream now extends cream.

*How the gaps were met.* Twenty materials brought 112 blanks; fats, fired clay, bast and dairy pay for all of them (how they bend, split, burn, are served), and the lead crust took 45 with it: `lint:material-classes` **6432** (was 6478). Ideas 1724 → 1722, subject folders 266 → 263, species blanks 484 → 483.

| food | raw | an hour at the boil, alone | forty minutes in a 450 K oven |
|---|---|---|---|
| ox shoulder *(shipped, for comparison)* | faintly umami · faintly of flesh — good | clearly umami · clearly of cooked meat — delicious | clearly umami, faintly bitter · clearly of roast meat — delicious |
| pork shoulder (each pork cut alike) | faintly umami, barely sweet, faintly rich · faintly of flesh — delicious | faintly umami, barely sweet, faintly rich · faintly of cooked pork — delicious | clearly umami, faintly sweet, faintly rich · clearly of roast pork — delicious |
| crab meat | faintly umami, faintly salty, barely sweet · barely of crab — delicious | clearly umami, faintly sweet, faintly salty · faintly of crab — delicious | clearly umami, faintly sweet, faintly salty, faintly bitter · faintly of toast — delicious |
| whale meat | faintly umami, faintly bitter · faintly of flesh — good | clearly umami, faintly bitter · clearly of cooked meat — good | clearly umami, faintly bitter · clearly of roast meat — delicious |
| blood | clearly salty, faintly umami · faintly of blood — unpleasant | clearly umami, clearly salty · clearly of cooked meat — delicious | clearly umami, clearly salty, faintly bitter · clearly of roast meat — delicious |
| coffee cherries | clearly sour, clearly sweet · barely of fruit — delicious | the same | the same |
| green coffee | faintly bitter, faintly sour, rich · faintly of green — delicious | the same: water never roasts it | clearly bitter, faintly sour, rich · clearly of coffee — good |
| fresh tea leaves | strongly bitter · barely of green — indifferent | strongly bitter · faintly of vegetables — indifferent | strongly bitter · faintly of vegetables — indifferent |
| withered tea leaves | strongly bitter, barely sour · faintly of tea — indifferent | the same | the same |
| black tea | overpoweringly bitter, faintly sour, dry in the mouth · clearly of tea — unpleasant | the same | the same, *faintly of tea* |
| hops | faintly bitter · clearly of hops — indifferent | overpoweringly bitter · faintly of hops — revolting | overpoweringly bitter · barely of hops — revolting |
| agave heart | clearly bitter, barely sweet · barely of green — indifferent | clearly bitter, faintly sweet · barely of caramel — good | strongly sweet, barely bitter · faintly of caramel — delicious |
| gentian root | overpoweringly bitter, faintly sweet · barely of earth — revolting | the same | the same |

| made | taste | liking |
|---|---|---|
| **black pudding** (it could not be made before) | clearly umami, faintly salty, rich · clearly of cooked meat | delicious |
| **roasted coffee**, at its own heat | strongly bitter, faintly sour, rich · clearly of coffee | good |
| the same, over a fire far too hot | overpoweringly bitter, clearly burnt, rich · clearly of burning | revolting |
| **rendered lard** | rich · barely of fat | good |

*(`flavor-census-after-w11.md`. No bar line and no other dish moved. Green coffee reads* delicious *because the census taster likes rich food; W14's palates are where it is not.)*

*Seen in a world* (own port, two clean boots; the hour, the herd and the cook's competence staged; `(…)` is mine):
```
> look
… Four head of the testbed sows are grazing it.
> draft 1 · slaughter sow · butcher body into pail         (a boning knife and a meat saw in hand, the block beside)
It is quick. a sow goes down where it stood, and what is left is a body.
You open something with a boning knife and work it down to 42 piece(s). Already off it: chop.      (*something* is mended)
> look pail
… It holds dark red blood, skinning over where it stands, about half.
> taste pail
You take a small sip from a wooden pail. It tastes faintly salty and faintly umami. It smells faintly of blood. You do not like it.
> taste shoulder
You take a small bite of a pork shoulder. It tastes barely umami, barely sweet, and rich. It smells barely of fat and barely of raw meat. It is delicious.
> cook black-pudding                                       (in the shop: a pail of that blood, lard, oatmeal, a casing, water, a pot)
You cook a black pudding.
> taste pudding
You take a small bite of a black pudding. It tastes faintly umami, faintly salty, and rich. It smells clearly of cooked meat. It is delicious.
> cook seared-cut                                          (the pork shoulder)
… It tastes faintly umami, faintly bitter, and rich. It smells clearly of roast pork. It is delicious.
> taste beans                                              (green)
You take a small bite of a handful of coffee beans. It tastes faintly bitter, faintly sour, and rich. It smells faintly of green. It is delicious.
> draught hearth banked · cook roasted-coffee              (535 K, a skillet)
You take a small bite of a scoop of roasted coffee. It tastes strongly bitter, barely sour, and rich. It smells clearly of coffee.
> draught hearth low · cook roasted-coffee                 (566 K)
… The outside is scorched black. … It tastes overpoweringly bitter, strongly burnt, and rich. It smells clearly of burning. It is revolting.
```
The coffee beans were a cherry staged into beans, and `roasted-coffee`'s hold was corrected on the running world (210 s; ten minutes at a banked hearth's heat was charcoal) and then in the row.

⚠ **What is not true yet:**
- **A thing lying in a dry pan on the fire does not get hot** (the pan does, to 700 K; what is in it stays at the room's 286 K). Only a build or a recipe cooks in a pan; a thing set on the hearth itself, or in an oven, does take the heat.
- **Beans set on a banked hearth warm truthfully** (461 K after sixteen minutes, *barely of coffee*) and are then called scorched and blackened at 470 K for a minute, the shared ceiling for food whose working states none (`ThermalDose.DEFAULT_CEILING_K`), just where their own roast begins. So a roast wants the recipe, which states its ceiling. A matter that says for itself when it chars should be asked: kernel, left.
- An untrained hand takes trim off a pig, not a shoulder (the shipped rule: joint or trim), so a drive wants a competent butcher. `butcher` comes with a block; the pen has one.
- A coffee cherry dries in a week at 310 K and three at 295 K, and wants airing or it molds, as a vanilla pod does: seen in `trade-farming/src/__tests__/curing.test.ts`, not in the world.

*For W12* (all 26 of its arm-A slots stand, by name): soda water ×4, ginger beer ×3, cola, tonic, grapefruit soda, any mixer · cranberry juice · vodka ×4, tequila ×2, orange liqueur ×2, bitters ×2, bitter liqueur, aperitivo · coffee, tea. Asks by tag: `coffee-bean` (bulk when ground; roast it first, or the cup is grassy),
`tea-leaf`, `hops`, `agave` (cook it a day), `gentian`, `cranberry`, `grapefruit`. `tea-leaf` carries 60 g/kg of tannin and tastes *overpoweringly bitter* whole: a cup must draw a share of it, as a bean must. *For W13a:* `preserved` (1 slot, the toasted ration); pork by the tag `pork`, `lard` and `fat`; a slab of whale is still half a ton.
*For W13b:* the dog loaf's bone meal (arm T 1). *For W19:* the pig drive starts at the pigpen.
⚠ **Found red, W7's:** `lint:arg-kinds` (`cut.yaml` requires `PortionedMixin`, which has no line in `MixinRefusals`, so it refuses in the generic sentence). It wants one line of wording. Proposed: *{} does not come apart into portions.*
⛔ **Parked for the owner (after W11, 2026-12-26).** New words for the nose: **cooked pork · roast pork · crab · tea · hops**. All the new names and descriptions; the words coffee, tea and cherries say on `look` as they turn; the recipe names *Render Lard*, *Roasted coffee*, *Ground coffee*; `butcher … into` and its help paragraph.
**Two lines nobody says yet.** The blood goes in the pail, or on the floor, and nothing tells the butcher which. Proposed, after the count of pieces: *The blood runs into the pail.* · *The blood runs out on the ground: you had nothing to catch it in.*

**Master merged after W11 (2026-12-26): `1baae2c87f`..`82e7247ee0`**, front-page (!927) and design docs; no conflicts, five files changed on both sides (`package.json`, `check-row-repeats.ts`, `AppSettings.ts`,
the wiki-spoiler snapshot, `sanitation.dirty.wire.test.ts`).
  · drive/walk: not yet written; front-page's bar (five seats, stocked at opening, `PersistentHall`) is what steps 1, 19, 23 and 33 will meet. · suite: re-runs at `/finalize`. · cost: twelve shared gates run after the merge, all green but `arg-kinds`.
**`lint:arg-kinds`** wanted `PortionedMixin`'s phrase for `get … from` (`ContainerMixin|PlacingMixin|PortionedMixin`); a refusal there always speaks the first member's, so nobody reads it. Added to the table by the lead.
**Lead, after W11.** Lead white is **cut** under D39 (no ore in the realm gives lead): the owner reads that at review, with the paint drive's lost step 15. A thing in a dry pan on a fire stays cold → **W13a** (a fried egg or a flatbread by
hand needs it).
**⛔ Parked for the owner:** `butcher … into <vessel>` is an argument the requirements do not list (bare `butcher` already uses the vessel you carry); and nothing says where the blood went. Proposed: *The blood runs into the pail.* ·
*The blood runs out on the ground: you had nothing to catch it in.*

**W12 — the bar's missing makers, and the tasting flight (D70).** One infusion shape (a maturation profile: spirit + plant + time) for bitters,
orange liqueur, bitter liqueur and aperitivo; one carbonation recipe (water + the gas off a brewer's vat, in a
pressure bottle) for soda water, tonic, cola and ginger beer; vodka as cut and filtered neutral spirit; tequila from
agave; coffee and tea brewed hot from the made thing rather than a sack of liquid. *Files:* `C/trade-distilling`,
`-bottling`, `-brewing`, `-hospitality`, `-winemaking`, test-fixtures workshops. *Acceptance:* every one of the 26
bar lines' slots has a producer (arm A's bar subset at 0). *Depends on:* W1, W11. *Commit:* `content(bar): every
line on the menu can be made from the ground`.

**W12 done (2026-12-26).** Every line on the bar's menu can be made from the ground: `lint:producers` arm A **27 → 1** (the toasted ration, W13a's), T still 1 (the dog loaf's bone meal, W13b's).

*Where it lives:* infusions and vodka in trade-distilling (`recipes/infusion/`, the `infusing-jar`, the `charcoal-filter`); the corked drinks in trade-bottling (`recipes/carbonated/`, the `pressure-bottle`);
tequila as `agave-mash` → `agave-wash` → a fraction schedule; coffee and tea in hospitality's `hot/`; the flight's recipe in the lounge pack, its glass and its board in hospitality. The workshops are Crowsfoot's floor and the Bottling Floors, in the testbed.
Kernel: `Recipe.pours` / `asPour` / `getShare`, and `craftImpl` in two halves (`matchCraft`, `workCraft`). No new Api, mixin, verb or view; one class, `FlightBoard` (hospitality). None of these is in the *New substrate* table but `pours` (N20).

*Re-planned here, because the premise was wrong:*
- **The vat's gas is not a thing a recipe can draw.** A working vat breathes it into the room's air, and nothing takes it out again. So the gas is made where it is wanted: a spoon of the brewer's **barm** goes in the
  bottle, and a corked bottle keeps what the barm breathes, which is how the shipped sparkling wine and cask ale get theirs. Five rows of `sealedOnly` profile; no kernel line. Fourteen grams of sugar in a liter is seven of gas.
- **D70: the flight is the house's recipe**, `/world/lounge/recipes/tasting-flight`, not hospitality's: which four is a house's choice. The glasses' board is the one *tool* the recipe names, and the craft sets them down on it.
- **A pour narrows by `of`**: the shipped pint takes any beer, and *a dark ale* poured from the lager would be a lie.
- **Only the makers of a mixture remember their parts**, so a drink that BECAME something (an infusion, a corked soda) is its row, word for word its shop twin; a cut vodka and a made gin and vermouth are their parts.
- **Coffee and tea leave their grounds behind** (a residue), so the cup is the coffee row's. What a cup must not do is come of green beans, so `ground-coffee` now asks for the *making* of roasted coffee: you cannot grind green.

*Decided, and what decided it:*
- **A craft matches everything before it spends anything** (P3). A flight of four over one set of claims is refused whole or made whole. The dirty board touches the food after the ice is found now, not before.
- **Dry vermouth is 1.4 g in its 10 ml, and sweet 4.2 g in its 30** (18 parts in 100): both rows said 7, which is 89 and 30 in 100. The recipes were 25 and 23 in 100, and are 18. ⚠ It moved: a martini 25.9 → 20.3 g of alcohol, a negroni 21.2 → 18.5, a manhattan 26.2 → 23.5.
- **Spirits, wines and beers state the water that is in them**, so a drink waters its drinker by that much (a martini 1 → 6 of water).
- **Barm is food** (it raises bread), so it is a `LiquidFood`. **Red grapes are `red-grape`.** Malt is the brown of a biscuit now and pale malt the color of straw; the kiln makes pale malt at *half* draught and burns it at full.
- **The counter's grist sacks shipped empty** (the mill's own sack, which a mill fills). The distributor sells filled ones of its own now (`grist-sack`, `pale-grist-sack`). No other row that ships goods ships empty (read off every row: what is left is vessels and springs).
- ⚠⚠ **An iced drink in the hand broke whoever held it** (W4's, found in this wave's world, mended in its own commit): how much is in a glass with ice in it reconciles the glass, and since W4 the reconcile reads how much is in it.
  With a clock that runs it never ended (*Maximum call stack size exceeded* at every `look`, `drop` and `order`); with a test's still clock it ended at once, so no test saw it. `CraftVessel`, one guard, and a test whose clock moves at every look.
- **How hard a flight is to serve is its own row's to say.** ⚠ Shipped, and worth the owner's knowing: a `competent` bartender may not make a *standard* drink, so on every shift but Tolla's the bar answers `order daiquiri` with *Nobody here knows how to make that, and nobody here could.*
  Ten of the twenty cocktails are standard. Left alone; the flight, which is easy, is served on every shift.
- A glass with a drink in it, standing on something you carry, is no longer listed *a small glass: empty.* in your inventory.
- `CraftingApi.recipeTaking` takes the thing and not its tags, so the quern can be asked for the roasted coffee and not the green.
- `order`'s name runs to the next `with`, `for`, `from` or `off`, so `order tasting flight` needs no quotes, as the transcript has it. So do *tom collins* and *glass of red*.
- The bar's par list is 50 lines; the opening advance (170) still covers a carriage by the line (150) but no longer a day's wages over it. One courier run carries every line, so it is a ceiling: *the owner's number stands*.

| the line | made of | the chain, from the ground |
|---|---|---|
| Martini | gin · dry vermouth | barley, malted, mashed, run twice, on juniper · white grapes, crushed, fermented, fortified |
| Gin & tonic | gin · tonic | as above · gentian, lemon, sugar and barm, corked |
| Negroni | gin · sweet vermouth · bitter liqueur | · red grapes, as the dry · neutral spirit two weeks on gentian, juniper and orange |
| Tom Collins | gin · lemon · syrup · soda water | · a press · sugar and water · water, a little sugar and barm, corked |
| Gimlet | gin · lime · syrup | · a press · sugar and water |
| Vodka soda | vodka · soda water | neutral spirit, let down and run through charcoal · as above |
| Moscow mule | vodka · lime · ginger beer | · · a hand of ginger, lemons, sugar and barm, corked |
| Cosmopolitan | vodka · orange liqueur · cranberry · lime | · neutral spirit ten days on orange peel · a press, water and sugar |
| Screwdriver | vodka · orange | · a press |
| Old fashioned | whiskey · sugar · bitters | malt, run once and casked · cane · neutral spirit two weeks on gentian, cinnamon and orange |
| Whiskey sour | whiskey · lemon · syrup | as above |
| Manhattan | whiskey · sweet vermouth · bitters | as above |
| Whiskey ginger | whiskey · ginger beer | as above |
| Daiquiri | light rum · lime · syrup | first molasses, fermented and run |
| Mojito | light rum · mint · lime · sugar · soda water | as above |
| Dark & stormy | dark rum · ginger beer | blackstrap, fermented and run |
| Cuba libre | light rum · cola | · cinnamon, vanilla, limes, blackstrap for the color, sugar and barm, corked |
| Margarita | tequila · orange liqueur · lime | an agave heart, a day under the boil, crushed, fermented and run |
| Paloma | tequila · grapefruit soda · lime | · grapefruit, sugar and barm, corked |
| Aperol spritz | aperitivo · sparkling wine · soda water | a weak spirit eight days on orange, gentian and cherries · white wine refermented in the bottle |
| Coffee | coffee | cherries dried and cleaned, roasted, ground, brewed off the boil |
| Pint | ale or lager | malt, or pale malt; ground, mashed, pitched |
| Glass of red · white · sparkling | wine | red grapes · white grapes · the white, corked again |
| Soft drink | any mixer | as above |

*The census* (`flavor-census-after-w12.md`). No bar line tastes different; liking moved by a few hundredths where the vermouth is weaker. Twins: a cut vodka loses the shop's *barely bitter* (nothing bitter went in); a made vermouth is a
shade less bitter and less sweet than the shop's, which has more than juniper in it. *Bottled cola* and *Brewed tea* are listed as not made there only because a cured pod and a fired leaf are states of a thing and no shop row holds one.

*Seen in a world* (own port, three clean boots; `(…)` is mine):
```
> order tasting flight                                     (an ordinary player, 20 zorkmids in the bank)
  a tasting board is set down in front of you. (3 zorkmids)
> look flight
  Four small glasses on a board: a dark ale, a dry red wine, a daiquiri and a gin and tonic.
  ── On it: a small glass +3 more.                         (the shipped line of anything with things on it)
> taste me:i:ale       It tastes clearly bitter, barely sweet, and barely sour. It smells clearly of alcohol. You like it.
> taste me:i:wine      It tastes clearly sour, barely bitter, and faintly dry. It smells clearly of alcohol. It is delicious.
> taste me:i:daiquiri  It tastes strongly sour, clearly sweet, and warming. It smells faintly of alcohol. It is delicious.
> taste me:i:gin-tonic It tastes clearly sweet, faintly bitter, and fizzy. It smells faintly of wood. It is delicious.
> drink me:i:daiquiri · drop flight · get flight · look flight
  Three small glasses on a board: a dark ale, a dry red wine and a gin and tonic.
> pour coffee into skillet · heat skillet · plate skillet  (a banked hearth)
  You've worked out how to cook Roasted coffee …
> pour "second bowl" into kettle --amount 0.085L · pour pail into kettle --amount 0.915L · heat kettle · plate kettle into mug
  You plate up coffee. You've worked out how to cook Brewed coffee …      (the bowl of ground coffee was handed over)
> taste mug            It tastes strongly bitter and barely sour. It smells clearly of coffee.
> plate pot into jar   You plate up steeping red spirit. … It holds oranges and cherries standing in thin sweet spirit.
> plate pot into bottle   You plate up flat tonic. … It bubbles steadily, a yeasty breath rising off it.
> look bottle          (corked, four hours on, in an unheated hall in spring)   It sits cold and sluggish. Nothing is moving in it.
```
```
(both batches staged to within a hair of done, and twenty minutes)
> look bottle          It holds bitter, fizzing tonic water … It lies still — the work is done, and the air over it is clean.
> taste bottle         It tastes clearly sweet, faintly bitter, and fizzy. It smells faintly of citrus. It is delicious.
> taste infusing       (bitters) It tastes overpoweringly bitter, clearly sweet, and burning on the way down.
```
⚠ `taste ale` at the bar asks *which target?*, because the kegs behind the bar are ale too; `me:i:ale` is what you carry. Drive step 19 wants that, or to step away from the bar.

⚠⚠ **For whoever owns the bar's opening:** nobody there ever presses a fruit. Every sour drink (*tom collins, gimlet, mule, cosmopolitan, whiskey sour, daiquiri, margarita, paloma*) answers *There isn't enough lime-juice to make that* on a fresh bar and for
good. The flight needs a spoon of it, so the opening stock has one bottle of pressed lime (`/world/lounge/thing/pressed-lime`), sixty flights' worth; the lemon, and who refills either, are not mine to decide.
⚠ Eight small glasses and two boards are two flights at once; a patron walks off with the board, and Stew takes one left outside the bar to the lost-and-found, since it is not a glass.

*By hand* (R14): each new maker has a hand route by the shipped rule, a pot and a finishing vessel: the four infusions, the five corked drinks, vodka, cranberry juice, coffee, tea, the agave mash, white must and lager wort. ⛔ None is left that cannot be learned. ⚠ Two asks of the hand: the agave
heart weighs twenty kilos, and pale malt wants ten liters of green malt over a fire at *half* draught.

**Lead, after W12 (2026-12-26).** ⚠ **Most of the cocktail list cannot be ordered on most shifts** (on master since !923, not this wave): the staff's `mixology` is *competent* for Jory, Ambrose, Wren, Bev and Dave, which licenses `easy`
only (`canMakeImpl`); nine cocktails are `standard` (Tolla alone, *proficient*) and the mojito is `hard` (nobody). And nobody presses fruit: the house buys limes and lemons while the drinks ask for juice. Both → **W18**, since *a
player at the bar can name what is in a drink by tasting it* needs the drink. **⛔ Parked for the owner**, proposed: every bartender *proficient* and Tolla *expert*, so each drink on the menu can be made on some shift and all but the
mojito on every shift; and a bartender on shift presses a bottle when the juice runs low, as part of the job, with no line but the ordinary sight of them doing it.
The house's advance (170) covers its first deliveries (150) but not a day's wages with them, at 50 par lines: the number is the owner's.

**W13 — the recipe book; the gate reaches zero.** The eight named dishes and *one of every kind* as recipe rows in
the trade that makes each, their output rows, and the testbed workshops that make them (the café gets real props).
**Two halves:** W13a the eight named dishes and the workshops they need; W13b one of every
kind, then the gate. All five `lint:producers` ceilings to 0 and the constants deleted in W13b (D39). Census run 5. *Files:* recipes across
`C/trade-cooking`, `-baking`, `-dairying`, `-fishing`, `-hospitality`; `C/test-fixtures` venues. *Depends on:*
W6–W12. *Commit:* `content(food): the recipe book; lint:producers at zero`.

**W13a done (2026-12-26).** The eight named dishes are rows, and a cook with no code made every one. `lint:producers` arm A **1 → 0**; T still 1 (the dog loaf's bone meal, W13b's).

*Where it lives:* pizza, hardtack, a layer of sponge and the birthday cake in `trade-baking/content/recipes/`; the larder (tomato sauce, cooked rice, curry powder, kimchi) and the suppers (onion soup, chicken curry, lentil stew, the shared
platter, hardtack and salt beef) in `trade-cooking/content/recipes/{larder,supper}/`. New things: `hot-oven` (700 K, D45's shape), `lunch-box`, `spice-jar`, the `mortar`. Four materials: pizza, cake, hardtack, kimchi. No new class, mixin, Api member, view, verb or option.

*The grammar's gaps, each mended where it belongs; no dish is named in code:*
- **A slot that asks a weight took a whole sack** (25 kg of rice in one bowl, three kilos of suet in a sausage). `massKg` now takes that much OFF a piece more than twice as big, and the rest stays (`RecipeSlot.cutFrom`; the rule is a mend's). By hand `pour rice into
  pot --amount 0.2L` does what the option always said. Sausage and toasted cheese ask by weight now.
- **A fat that has set could not be used at all.** Lard is a lump in its crock at 8 °C and butter in any room, and `cook onion-soup` in the cold cookhouse threw (*conservation breach*). A poured slot takes a knob off the lump, by either route (`Ingredient.setLitres`). And a pool that sets
  is empty at once with its lump a moment behind, so the cook waits for it to stand (`Thermal.settled`).
- **A thing you hold weighed only what was carried into it**: a pizza would have been its cheese. It weighs what was poured in too. Black pudding is 0.89 kg (it was 0.18), a dog loaf and a scraped casing the same way.
- **`cure` threw a food's record away.** It meant *packed in salt, brushed off*; hardtack is only dried, and is flour and water. And a salted cut lost its salt in the pot; it brings it now.
- **A pizza did not come hot**, because only a dish in a bowl did. `servedHot` works for a thing you hold.
- **A thing in a dry pan on a fire cooks and burns** (W11's finding): the holder rung that gave a bath's heat gives the pan's, along the pan's own curve (`Thermal.vesselAround`).

*Decided, and what decided it:*
- **A packed lunch is not a recipe.** A recipe that mixed four foods into one would be a lie; the row is a box, and `props:` packs it. `put` packs it by hand, and each food is learned by its own route.
- **The name on the cake is `label`**, shipped: `label cake Wren's birthday cake`, and it reads *Wren's birthday cake* from then on. ⚠ The label IS the name: `label cake for Iffy` reads *for Iffy*, with no cake in it. A slice of it is *a slice of birthday cake*.
- **A pizza's topping is any `food`** (lens 2: nobody says what belongs on one). Forty grams of each.
- **`preserved` is hardtack's word**, so the toasted ration is honest: dry rations toasted. Its look said *sausage* and does not now.
- **Salt beef is `cure`'s own salted cut**, whatever it was cut from: the ox and the ewe share their muscle rows and nothing says *beef*. ⚠ So salt pork answers too. A beef of its own, as W11 gave pork, is wide.
- The steamer and the grill wait for W13b: nothing here asks for one.
- The chicken shipped (the hen, her white breast and its cut); it only needed its tag.

| dish | what it tastes and smells of | one sitting feeds | why it reads right |
|---|---|---|---|
| **red pizza** | clearly salty, faintly umami, faintly sweet, faintly rich · clearly of toasted cheese | 47 food, 23 protein (a slice) | the cheese and the crust, and the sauce under them |
| **onion soup** | clearly sweet, faintly salty, faintly rich · of cooked onions, and toasted cheese to the nose | 46 food, 39 water | nothing sweet went in; the raw onion is *clearly bitter*. Over a hot range: *clearly of caramel* |
| **chicken curry with rice** | faintly umami, faintly salty, **clearly spicy**, faintly rich · faintly of cooked meat | 54 food, 43 protein | the jar alone is *hot enough to make your eyes water*, and the rice puts some of it out |
| **kimchi** | packed: clearly salty, clearly spicy · of garlic. **Out of the crock: strongly sour**, clearly salty, clearly spicy | 14 food, 40 vitamin c | the acid is the crock's, and no recipe says so |
| **packed lunch** | a flatbread, a sausage, a tomato and an apple, each its own | each its own | nothing is mixed, so nothing blurs |
| **birthday cake** | strongly sweet, rich · clearly of caramel | 138 food (a slice) | butter, sugar and cream, and the crust the sugar made. ⚠ Baked paler than 470 K it smells *clearly of cooked egg*, which is what it is |
| **shared platter** | faintly salty, faintly sweet, faintly sour · clearly of bread | 73 food, 40 protein (a quarter) | the bread is the plate, and it is what you smell |
| **hardtack and salt beef** | faintly salty, barely umami, barely sweet · faintly of cooked meat | 58 food, 40 protein | dull, and it fills you. Hardtack alone: *faintly sweet*, of porridge, and nothing else |

*(`flavor-census-after-w13a.md`; it has a new table, *Out of the pickling crock*.)* ⚠ The census taster calls hardtack *delicious*: liking knows what is wrong with a food and nothing of what is missing from one. → W14.
Moved besides: an olive is *faintly* bitter now, as brined olives are (a pizza with ten on it read *clearly bitter*); butter smokes at 423 K; no bar line moved.

*How the gaps were met.* Four materials brought 27 blanks, paid with the elasticity and boiling points of the metals, three cloths' give and the wheat bread is made of: `lint:material-classes` **6429** (was 6432).
Twelve goods of the grocer's answer to their whole printed name (*twist of cumin*).

*The testbed:* a **grocery shelf** in the general store sells the spices themselves, and vegetables, rice, lentils, a breast of chicken and a packed lunch; the café has tables, chairs, a counter and crockery; the bakery has the hot oven and a pie tin; the cookhouse a mortar and a spice jar. ⚠ `buy cumin` is the spice now; the seed is `packet of cumin seed`.

*By hand:* every one has a shipped route (a pot, a sheet, the mortar; the lunch by `put`), and `trade-cooking/src/__tests__/by-hand.test.ts` holds each to it against every shipped recipe. ⚠ The onion soup is two heats: the water goes in for the second, or there was no hour in butter.

*Seen in a world* (own port, four clean boots; the cook's competence staged, `(…)` is mine):
```
> cook tomato-sauce                                        You cook a tomato sauce.
> cook pizza with olives and mushrooms                     (the hot oven lit; at 700 K, before the hold came down to ten seconds)
  You cook a red pizza with olives and mushrooms.
> cut pizza                                                You cut the pizza into eight slices.
> get slice from pizza                                     You take a slice of red pizza with olives and mushrooms.
> eat slice                                                You eat the slice of red pizza with olives and mushrooms with your fingers. It goes down well.
> taste onions                                             (raw) It tastes faintly bitter, faintly sweet, and faintly sour. It smells clearly of onion.
> cook onion-soup                                          (the kitchen at 8 °C, the butter hard in its crock)
> taste me:i:bowl
  It tastes faintly sweet, faintly salty, scalding, and faintly rich. It smells faintly of cooked onions. It is delicious.
> cook chicken-curry · taste me:i:platter
  It tastes faintly salty, scalding, clearly spicy, and faintly rich. … You pick out cumin, chili, mustard seed, black pepper, cinnamon, butter, …
> put meat in skillet · put egg in skillet · put skillet on oven        (eight minutes at 478 K)
> get meat from skillet                                    You pick up a wrapped cut of stew meat. It scalds your hand!
> taste me:i:meat                                          It tastes clearly umami, barely bitter, and faintly rich. It smells clearly of cooked meat. It is delicious.
> taste me:i:egg                                           (in from the start, and forgotten) It tastes overpoweringly bitter, strongly burnt, … It is revolting.
> open lunch · eat tomato · get sausage from lunch · eat flatbread
  You eat the tomato … It is delicious. · You pull out your sausage from your packed lunch. · You eat a piece of flatbread …
> cook birthday-cake                                       (two layers made first; the butter a lump beside its crock)
> taste me:i:cake                                          It tastes strongly sweet, faintly umami, faintly bitter, and rich. It smells clearly of bread. … It is delicious.
> label me:i:cake Wren's birthday cake · look me:i:cake    You label it: Wren's birthday cake. · Wren's birthday cake …
> cook kimchi · pour pail into "pickling crock"            (the room held at 295 K)
> taste "pickling crock"                                   (packed) It tastes clearly salty, faintly bitter, faintly sweet, and clearly spicy.
> taste "pickling crock"                                   (a day and a half, two fifths worked) It tastes strongly salty, faintly sour, faintly sweet, and clearly spicy.
> cook hardtack · get biscuit from hardtack                (the clay oven banked) It tastes barely sweet. It smells faintly of porridge.
```
⚠ **What is not true yet:**
- A fire left burning nine hours in the shut cookhouse goes yellow, smokes and goes out, and whoever lights it next *can't breathe*. True of a shut room, and a trap for a drive: open the window first, and it was open here.
- `look` at a shut box lists what is in it (every chest, shipped).
- A dried food weighs what it did wet, and its label still counts the water (hardtack: 7 water a biscuit). The water state is not a weight anywhere → preservation slate.

*For W13b:* `massKg` is the way to ask for some of anything; a lump of butter or lard fills a poured slot. White pizza is `pizza` without the sauce: a recipe of its own beside it. The sponge layer is there for a honey cake, and the hot oven for the flatbread. The steamer and the grill want their recipes.
*For W18:* the recipe is `/trade/baking/recipes/pizza` (*Pizza*), its thing `/trade/baking/thing/red-pizza`, and the oven's shape `/trade/baking/thing/hot-oven` (wood; the lounge's runs on mana). It wants tomato sauce made first: the par list needs a bowl of it or the tomatoes, oil, garlic and salt.
*For W19:* steps 8, 9, 14, 15 can be driven in the cookhouse; a crock wants a room at 293 K, and the test world's cookhouse stands at 280.

⛔ **Parked for the owner (after W13a, 2026-12-26).** All the new names and descriptions: *red pizza · batch of hardtack · layer of sponge · birthday cake · shared platter · kimchi · lunch box · packed lunch · spice jar · stone mortar · domed oven · grocery shelf*, and the recipes' own (*Hardtack and Salt Beef* …).
One sentence of `help pour` changed, to say what `--amount` does with food: *Food goes in the same way, whole, or as much of it as `--amount` says: a cup of rice out of the sack.*

**W13b done (2026-12-27).** The recipe book is written and `lint:producers` stands at zero with its ceilings gone: 264 of 264 shipped recipes, food or not, can be made from the ground.

*Of the thirty-four asked for, eleven shipped already:* loaf (`lean-loaf`), flatbread, stew, custard, ice cream (`sweet-cream` in salted ice), sausage, tomato sauce, coffee, tea, ginger beer and bitters. (Two roasts shipped, both plated; this one is cut.) Red pizza *with olives* is `cook pizza with
olives`, ready for W18. **Twenty-three are new.** *Where they live:* trade-cooking `recipes/{breakfast,supper,larder,butchery}/`; trade-baking, which has the noodles and the sandwich too, since their matter is dough and bread; `trade-fishing/content/recipes/smoked-fish`, `trade-hospitality/…/hot/cocoa`.
New things: the iron grill (skewers), the steamer (dumplings), the preserve jar (jam, pickles), and nine foods that are things. Four materials: pastry, cookie, sandwich, sauerkraut. No new class, verb, view, option, Api member or document kind.

| dish | what it is, and what it tastes and smells of |
|---|---|
| **white pizza** | no tomato: garlic, oregano, oil, cheese; up to three toppings · clearly salty, rich · of toasted cheese |
| **apple pie** (6) | half as much fat as flour, raw apples under a lid · strongly sweet, faintly sour · of caramel |
| **honey cake** (8) | honey for all the sugar, and a slow oven · strongly sweet, rich · of bread |
| **oat cookies** (12) | thirteen minutes, and out while they are soft · strongly sweet, faintly salty, rich · of bread |
| **potato dumplings** | grated raw, steamed, never boiled · faintly sweet, faintly salty · of vegetables |
| **noodles** · **noodles in broth** | flour and egg, no water; eight minutes in a broth made this morning · faintly umami, faintly salty · of cooked meat |
| **ham** (12) · **ham sandwich** | a hind leg salted, then smoked four hours at 345 K · clearly salty · of smoke; the sandwich asks for no tool and no fire |
| **tomato and cucumber salad** | nothing cooked · sour, sweet, umami and salty, each faintly · of onion and vinegar |
| **braised pork shoulder** | browned dry, then three hours wet · faintly salty, faintly umami, rich · clearly of roast pork |
| **roast loin** (4) | an hour on the spit, dry · clearly umami, faintly salty · clearly of roast meat |
| **fried eggs** · **omelette** | two in a pan; three, folded over up to two things of anybody's choosing · umami, salty, rich · of cooked egg |
| **fried potatoes** | half a liter of fat in, 25 ml of it eaten · clearly salty, faintly sweet and bitter · of roast vegetables |
| **grilled skewers** | meat, onion and pepper over coals · faintly umami, salty and sweet · of roast meat, caramel and smoke |
| **stir-fried cabbage** | two minutes in a wok · clearly salty, faintly sweet · of roast vegetables |
| **raw fish on rice** | never met a fire, so it carries what the fish carried · faintly salty, barely sour · of fish and vinegar |
| **smoked fish** | an hour salted, an hour smoked · clearly umami, clearly salty · clearly of smoke |
| **berry jam** | grapes, or cranberries by the two hundred and fifty · overpoweringly sweet, clearly sour · of stewed fruit; `season` takes it by the spoonful |
| **pickled cucumbers** | a quarter vinegar, so nothing lives in it · strongly sour, clearly salty |
| **sauerkraut** | salted cabbage and juniper; the crock does the rest · out of it, strongly sour and strongly salty |
| **oat porridge** | a third milk · faintly sweet, faintly salty · of milk; honey if you like |
| **cocoa** | roasted beans, ground, in hot milk · clearly sweet, faintly bitter, rich · of chocolate |

⭐ **The braise and the roast are one lesson.** The braise asks for a shoulder, wet, for hours; the roast for a loin, dry. Each cut answers to its own word now (`pork-shoulder`, `loin`, `pork-leg`).

*Gaps in the mechanism, each mended where it belongs:*
- **The stones threw the roast away.** Ground coffee tasted *faintly bitter … of green* and ground cocoa of nothing: a grind names its substance, and the record took that for one thing turned into another. What is still the same matter keeps its record (`recordOf`).
- **The water a pudding boiled in went back in the butt**, and from then on every dish out of that butt said *You pick out … wheat flour, potato, egg*. `returns` gives a fat back to its crock; water is tipped out.
- **`look` at a batch of cookies**: *Twelve cookies.* · *Eleven cookies are left.*, and one taken is *an oat cookie*. A whole named for its portions says so (`Portioned.isItsPortions`, one method on the mixin); pizza and loaf read as before.
- **A dish's words come before what was chosen**: *still trembling with cheese*, *a rim of oil with basil*. Those with choices now end in the food (crafting.md says so).

*The gate.* The dog loaf's last bone meal is beans: it is horse-bread, bone meal is not food (a test pins it), and calling it one only moved the finding on to the bone. The five ceilings and `ratchet()` are gone, any finding fails, and docs/lint-family.md has its entry (it never had one). Proved again: with the cucumber
taken away, *✗ arm A … pickled-cucumbers · tomato-salad · raw-fish-on-rice … nothing makes cucumber*, exit 1; put back, five times *none ✔*.

*By hand:* every one, held by `by-hand.test.ts` against every shipped recipe (47 now, sixteen before), and an omelette worked out in the world. ⚠ `lean-loaf` is not in that list only because the tie with a flatbread is broken by the exact tag, which the test does not model (W6b saw it learned). ⚠ Dumplings by
hand are boiled over their water in a pot, since a steamer holds no build.

*How the gaps were met.* Four materials brought 24 blanks, paid by a **stone** kind (granite, limestone, slate, gypsum: how stone gives, swells and stands the wet), concrete, glass and four metals: `lint:material-classes` **6429** (was 6429). `lint:row-repeats` idea **1722** (was 1722).

*The ten that read worst, over every dish in the census* (`flavor-census-after-w13b.md`; it can make cola, tea and cocoa now, which want a thing that has cured):
1. **A cup of tea** smelled *clearly of herbal*; of tea now. 2. **Ground coffee** and 3. **ground cocoa**, as above. 4. **Baked custard** had no sugar in it; two spoons. 5. **Sausage** was *barely salty*, because no salt went in it; clearly salty. 6. **Dog bread**, as above. 7. **Anything from a butt that had boiled a pudding**, as above.
8. **Tomato sauce with basil** and 9. **chicken curry with beans** put the choice after the wrong word; reworded. 10. **Gin, and every drink of it**, smells *of wood* to an untrained nose: left, and parked below, because five bar lines would move.
Left as it is, knowingly: a mash over an open range browns (its row says so), a custard with the vents open burns (likewise), a salted wheel is *strongly salty*.

*Seen in a world* (own port, two clean boots; the cook's competence staged, everything in reach handed down; `(…)` is mine):
```
> cook oat-cookies · look me:i:batch                       You cook a batch of oat cookies. · … Twelve cookies.
> get cookie from cookies · eat me:i:cookie · look batch   You take an oat cookie. · You eat the oat cookie with a spoon. It is delicious. · … Eleven cookies are left.
> cook omelette with cheese and mushrooms                  You cook an omelette with cheese and mushrooms.
> cook omelette with apple                                 You cook an omelette with apples.
> cook omelette with apple, garlic, tomato                 An omelette takes up to two fillings.
> pour egg into skillet (three) · pour butter into skillet --amount 0.012L · pour salt … · pour mushrooms … · heat skillet · plate skillet into dish
  You plate up an omelette with mushrooms. You've worked out how to cook Omelette — the recipe is yours now (try `cook omelette`).
> cook grilled-skewers with chili · taste me:i:platter
  It tastes faintly umami, faintly salty, faintly sweet, and faintly spicy. It smells clearly of roast meat, clearly of smoke, and faintly of caramel. … It is delicious.
> cook braised-pork-shoulder · taste me:i:platter          (after the dumplings: the butt is clean now)
  It tastes faintly salty, faintly umami, scalding, and faintly rich. It smells faintly of roast pork. You pick out butter, salt, water, animal fat, pork shoulder, onion, and garlic. … It is delicious.
> draught oven banked · cook ham · taste me:i:ham          (382 K)
  It tastes clearly salty, faintly umami, and faintly rich. It smells strongly of smoke. It is delicious.
> cook ham-sandwich · eat me:i:sandwich                    You cook a ham sandwich. · You eat the ham sandwich with a fork. It is delicious.
> cook apple-pie · cut me:i:pie · eat me:i:pie             You cut the pie into six slices. · You eat a slice of apple pie with a spoon. It is delicious. · … Five slices are left.
> cook roast-loin · cut me:i:roast                         You cut the roast into four slices.
> cook berry-jam with grapes · season loaf with jam        You add a spoonful of berry jam with grapes to the loaf.
> cook pickled-cucumbers · taste me:i:jar                  It tastes clearly sour, clearly salty, and faintly sweet. It smells clearly of sour. It is delicious.
> cook raw-fish-on-rice · taste me:i:dish                  It tastes faintly salty, faintly umami, and faintly rich. It smells faintly of flesh. … It is delicious.
```
Not cooked in a world: cocoa, white pizza, honey cake, sauerkraut (each in the census). The reworded descriptions, and the noodles' and the sandwich's move to trade-baking, came after the last boot.

⚠ **What is not true yet:**
- **A spoon or a fork in reach is used for everything**: cookies, pie, a sandwich. Shipped (`eat`); a food that is held wants to say so → W16 owns `eat`.
- `look skillet` says *The skillet is empty.* with three eggs and butter in it: what is being built is not what it holds. Shipped, seen again.
- With the batch in your hand as well, `eat cookie` asks *which target?*, since *cookies* answers to the singular. Put the batch down.
- **A `recipe:` slot wants a made one**: a ham off a shelf would not go in a sandwich. No shop sells one.
- A cranberry is one berry of two grams, so half a kilo is two hundred and fifty of them; the plain jam is grape for that reason. `press-cranberry` (W12) wants a hundred and twenty-five. A picked handful should be one thing, as W6a said of cherries.
- Oil that fried potatoes goes on tasting of them, and a trained tongue picks *potato* out of the next salad at a part in two thousand. By design (D24); the trace has no floor.

*For W16:* `portionNoun: cookie` with `isItsPortions()` is a whole you take one of. *For W18:* white pizza is `/trade/baking/recipes/white-pizza` (*White pizza*), its thing `/trade/baking/thing/white-pizza`, and it wants cheese, oil, garlic and oregano beyond the dough. *For W19:* bank the range before ham and smoked fish (345 to 400 K); a glass jar dropped on the floor breaks.

⛔ **Parked for the owner (after W13b, 2026-12-27).** All the new names and descriptions. **Lines worded here:** `look` at a batch, *Twelve cookies.*; a cookie taken from it, *An oat cookie, one of a batch.*; `cook` and `eat` name fourteen shipped dishes a little shorter (*a thick brown stew of roots and meat*, *a hard-seared cut*), because the line went on
after a comma. `cut` on a batch still says *It's already in cookies.*; proposed: *They're already separate.* And hardtack says *It is in eight biscuits.*; it would say *Eight biscuits.* if it were a *batch of ship's biscuits*. **Words for the nose that are not nouns**, all shipped: *of herbal*, *of sour*, *of green*; proposed *of herbs*, *of souring*, *of cut leaves*.
**Gin smells *of wood*** to anybody untrained, because its juniper sits under wood and resin; proposed: under herbs, which moves five bar lines.

**Lead, after W13b (2026-12-27).** W14 and W15 go to one agent, two commits, one verification. D52 (tastes inherited through `Inheritance`) waits for wearables (!933, open) and lands as its own commit after the merge, as the plan
allows; W14 leaves `bornDraw` as it ships. `eat` taking a fork to a cookie → **W16**. The sandwich that refuses a cloned ham is staging's problem, not a player's (a ham somebody made always counts) → W19 makes its ham.

**W14 — palates.** D52–D58. *Files:* `S/lib/metabolism/Palate.ts`, `S/lib/perception/Olfactory.ts`,
`S/lib/character/Persona.ts`, `S/lib/culture/Culture.ts`, the culture kind row, `scripts/check-cultures.ts`,
`packages/server/src/schema/palates.yaml` + `pnpm gen:schema`, `C/cultures` rows (Ninefold Hold's five foods —
brakk and its gentian need W11/W12; Terminus' broad list), NPC rows' `favorites`/`declines`,
`TestHarnessApi` + `testharness.yaml` (D68). *Tests:* `Palate.test` (fade, palling, one exposure a meal, childhood
seeded once and never again at a Cast's second mint, a Terminus-raised palate after a staged month of hold food),
`Palate.record.test` (a Cast's tastes survive a re-mint; an Extra's do not; bounds), `lint:no-degree` unchanged
counts. *Depends on:* W5; D52 on wearables. *Independent of:* W6–W13 except the hold's rows. *Commit:* `feat(food):
palates — born, raised and lived, and an NPC keeps what it learns`.

**W14 done (2026-12-27).** A palate is born, raised and lived, and an authored person keeps what they learn.

*What changed:*
- **Lived.** Every mouthful teaches each taste, sensation and plain smell in it (three times its threshold or over, so the traces do not crowd out the 64), and the dish, each at most once a game hour. It fades by half in
  28 game days, chili's mildness with it. Five of one dish running palls and the next day it is good. A `sip` and a `taste` teach, and never pall.
- **Raised.** `foodways:` on a culture, `raiseIn`'s step 4, `Palate.seedChildhood` once in a life. `lint:no-degree` is unchanged: 32 sites in 10 listed pairs, no member named for either word. `lint:cultures` refuses a food that no pack ships or that cites no claim.
- **Kept.** Collection `palates`, class `PalateRecord` (a file of its own, `S/lib/metabolism/PalateRecord.ts`, as the belief store's document has). At once on the first lesson, then at most once a game hour, and when the body leaves the world. ⭐ A palate whose
  record could not be read is never written over it.
- **Brakk is a drink now.** It did not ship. `roast-malt` (450 K, two hours) in malting; `brakk-mash` (nine parts grist, one roasted, gentian by the 300 g), its wort, its ferment (the ale barm, in a colder room) and *brakk* in brewing, on the brewhouse board.
  Strongly bitter, faintly sweet, over toast. No keg, shelf or menu line sells it (parked). ⚠ Beer off a tap is a *pint* to a palate whatever is in the keg, as the shipped recipe has it.
- **Blandness** (from W13a): in the curve, for every food. A pleasant mouthful is worth its liking times how much there is to it (its notes' strengths, against four).
- `testharness palate-stage <body> <food> <times> [over <duration>]`: the food is a thing in reach, so what is staged is exactly what it tastes of.

*The census* (`flavor-census-after-w15.md`, against w13b): **no taste, smell or label moved. Liking moved in 176 of 574 readings, every one down, all by blandness.** Hardtack 0.92 → 0.53 (*good*), cooked rice 0.94 → 0.35, boiled roots 0.83 → 0.56, noodles 0.70 → 0.45, bottled soda water 0.74 → 0.14,
clear broth 0.80 → 0.67 and porridge 0.89 → 0.80 (still *delicious*). Loaf, flatbread and 25 of the bar's 26 lines keep their figure (vodka soda 1.00 → 0.91). Water is *indifferent*, as before, and nobody grows fond of it by drinking it.

*Decided, and by what:* the four notes marked *as built* under D54, D55, D59 and D68 above. `body-need` was not built: `pool` ships and does it (P12). Terminus gained one condition, `abundant: [transport]`, because every food must cite one and *a port eats what lands* is the requirements' own reason; the story bible says it.
Citations are the row's own claims, which ruling 25 renamed since the slate's food table (*scarce farmland* is `food-raw`; flatbread and brakk cite `fuel`).

*The ceilings:* `lint:material-classes` stands at **6429**. Two materials brought 27 blanks, paid by saying how much of its water a microbe can use for the kinds *wort* (0.985), *beer* (0.985), *soda* (0.99) and *wash* (0.98), and cask ale. `lint:floating-promises` was red at 178 since W13a and is **176** again: its two (a cast setting in a pot, a pour off a piece) say when they fail.
`lint:census` reads `favorites:`.

*Surprises:* ⚠ **Nobody had been raised on anything in the first world.** People are made at a boot before the sense of taste stands; every unit test was green. `seedChildhood` stands it up. ⚠ `testharness`-less logins (every wire account) are not enrolled, so they have no childhood: a drive
that wants *a Terminus-raised player* must go through `embody` (→ W19, steps 20 and 21).

*For W16:* call `takeMouthful(food)` once, at the start of a meal. Before the last bite keep `dish = palate.dishOf(food)`; when the meal is finished in company call `palate.rememberFondly(dish)`, which is the second of D71's two. *For W17:* `declines` is not read anywhere yet; the one place is
`NPC.chooseFare`, beside the `hasPinch` line: skip a fare whose dish or material the person declines. *For wearables' merge (D52):* `bornDraw` and `heritage()` are as they shipped, and there is one new draw, `liking:dish:<key>`, the hunch.

**W15 — NPCs choose.** D59, D60. *Files:* `S/lib/npc/NPC.ts`, `S/lib/behavior/{fends,frequents}.ts`. *Tests:*
`NPC.relief.test` rewritten (passes over a dearer drink it likes less; takes nothing it declines; orders from a
menu), `pets-brains.test` unchanged. *Depends on:* W14. *Commit:* `feat(npc): they order what they expect to like`.

**W15 done (2026-12-27).** A hungry hand and a regular on a stool both have what they expect to like best, of what the counters and the menus sell, at or under a quarter of what they have in the bank.

*What changed:*
- `PricedOffer.fare()` says what a board sells that a person could eat or drink (none by default; a counter's food; a menu's priced lines, so no brewhouse board and no flight). `NPC.chooseFare` ranks it by `Palate.expectedLiking`, the cheaper on a tie, nothing for a made body, and the rest of its own loaf still first.
  Raw food and a beast's are had only when there is nothing else (`raw`, `feed`), a seasoning never. `chooseFood` is gone.
- `frequents`: seated where something is sold, one round a visit, had on the next beat, the glass set down. Its reason is not said, so the room sees only the serve and the drink, which are shipped lines. The guard against a second round is the visit's own window, read hour by hour.
- Tolla's `favorites:` is a pint (her Saturday glass, daves-bar-slate). Nobody else's story names one.

*Three things only the world showed, each mended:*
1. ⚠⚠ **No NPC could pay for anything.** Wages go into an account and an authored person has no line and no card, so every `buy` a hungry hand made was refused as broke, and one with a house card would have charged its supper to the house. `NPC.payOwnWay` turns the card they carry to their own account, or has the bank issue one (`BankingApi.issueCard`, the house card's way).
2. **An order needs an acting author**, which a forced command never has (`cellars` had found it): `no-maker`, with the bartender standing there. `order` runs unforced.
3. **An iced glass is never quite empty**, so Wren kept the highball. A glass is set down when they are done with it, whatever is left in it.

*Seen* (own port; the clock moved, nothing else staged):
```
Wren Harrowtide looks for somewhere to sit. · Wren Harrowtide sits down. · Wren Harrowtide drinks from a highball glass.
Jory Merrow drinks from a wine glass. · Jory Merrow drops a wine glass.
wren: 19.18 → 16.18 in the bank · expected paloma 0.69, pint 0.64, gimlet 0.56 … screwdriver 0.17 · ordered the paloma · made of it 0.92 · expects 0.95 of the next
jory: 24.06 → 21.06 · ordered the aperol spritz · made of it 0.61
(the world restarted) wren, made again: paloma, had once, 0.92; expects 0.95 · jory: aperol spritz, 0.61 · Tolla's childhood still dated from the first minute
(her next visit) Wren Harrowtide is served a highball glass. · drinks from a highball glass. · drops a highball glass.   the paloma again, 16.18 → 13.18, and no second round
the same wedge of hard cheese: Tolla expects 0.95 · a stranger 0.72, and 1.00 after sixty of them over 28 days
> eat flatbread (five running)      … It is delicious. ×4 · It goes down well.      (a day later)  … It is delicious.
```
*What a day of an NPC's eating costs, from the code:* a body burns 79 points a day (`BASAL_SATIATION_PER_MIN` 0.055) and looks for food under 50. A slice of a lean loaf is 33: 2.4 slices a day, a slice every ten hours, **a loaf every three days or so, 0.6 to 1.2 z a day** (it was three loaves a day before W3). A bowl of stew off a menu is 24 points for 5 z, so somebody who prefers it
eats three a day for about 16 z, twice what an eight-hour shift pays, until a quarter of the purse no longer covers a bowl. A regular's round is 3 z a visit, one to three visits a week. ⚠ *Not staged:* a hand buying a loaf in the world. All nine authored people of Terminus with a bank account had nothing in it after five game days (jumped, so few shifts were lived), and the bar sells no food; what was staged is the round. → the soak (S1) should read whether anybody buys bread.

*For W16:* `haveServing` types `eat #<id>` sitting, so a dish a regular orders becomes a meal by itself; it sets the plate down in the same beat, which a meal must not (move that to the meal's end). *For W17:* the `declines` join is in `chooseFare`, beside `hasPinch`. *For W18:* the bar has nothing to eat, so its hungry staff *goes to find something to eat* and finds nothing.

⛔ **Parked for the owner (after W14 and W15, 2026-12-27).** *Brakk* is on nobody's shelf. Proposed: a keg at the wine and spirits merchant and a line on the bar's board, *brakk, 3 z*, as culture-slate has it; it would want a recipe of its own (`brakk`, not `pint`), or nobody can be fond of it by name. New names and descriptions: *roasted malt*, *brakk mash*, *brakk wort*, *brakk*.
A regular sets an empty glass on the floor (*Jory Merrow drops a wine glass.*, the shipped line of `drop`), because the counter holds nothing: proposed, that the bar's counter takes a glass, and *sets a wine glass on the bar.*

**Lead, after W14 and W15 (2026-12-27).** `NPC.obtain` turns the house's card back with a plain call after the purchase; a throw in between leaves the house's hand paying from their own wages → `try/finally`, **first thing in W16**, with a
test. **⛔ Parked for the owner:** *brakk* on the bar's menu (3 zorkmids, a keg from the wine and spirits merchant); and a finished glass set on the bar (*sets a wine glass on the bar.*) where a regular now drops it on the floor.
Hungry bar staff finding nothing to eat → **W18**: the kitchen is their answer too.

**W16 — the meal.** D46–D51, D63, D64, the person half of `offer` (G8), `--quick`, the waterskin row and its
grocer line (the line itself lands with W18 if front-page has not merged). *Files:*
`S/lib/metabolism/{Eating,MealEngagement}.ts`, `S/lib/character/Posed.ts`, `S/platform/idea/api/LocomotionLogic.ts`,
`EatController`, `OfferController`, `eat.yaml`, `offer.yaml`, `S/lib/narrative/Beat.ts`, `C/morality-commons` tropes,
`S/lib/reserve/Reserved.ts`, `Metabolic.ts`, `S/lib/thermal/ThermalRegulation.ts`, the hominid kind row, reason
rows. *Tests:* `MealEngagement.test` (every row of D49; bites sum to the portion; peers get two lines),
`Eating.offer.test`, `Metabolic.salt.test`, the beat vocabulary pin, `lint:characterization`, `lint:tropes`,
`lint:act-effort` (a meal declares no effort). *Depends on:* W3, W7. *Commit:* `feat(food): the meal — bite by bite,
sitting down; feeding a person; salt`.

**W16 done (2026-12-27).** Sitting down to food is a meal: a bite at a time, three to twelve of them, the room told twice. Food held out to a person is asked about; salt is sweated and eaten.

*What changed, against D46–D51, D63, D64, D71:*
- **One path.** `EatingMixin.eat` takes a `Helping` (one sitting's share, off a solid or out of a dish) and swallows it whole or in shares, so a bite and a meal cannot feed differently. ⚠ A dose by the serving, a germ and a caustic used to
  land whole on every `ingest`: ten bites would have been ten helpings of whatever was in it. `ingest` takes the mouthful's `share` of its helping.
- **The meal is a person's**, `DiningMixin` on `Character` (the plan's fallback cut, taken at once: a cat never sits to one). `lint:mixin-clusters` is unmoved at 44.
- **A fight does not take the hands.** Combat holds `body`, so `replaceableBy` never sees it (D49 had it wrong): the diner ends its own meal in `onSessionEntered`. Walking off ends it *before* the crossing, or the next room heard who left the rest.
- **Hands already full** (a craft step running) is no refusal: it goes down at once, as before.
- **The words.** A dish is *a bowl of hearty stew*, its vessel and its name, and *the hearty stew* after; a portion is *a slice of red pizza* and *the slice*; a slice carried off is still *the slice*. What is bigger than a sitting ends with the approved *You leave the
  rest of the ham.*, which is true; a pizza the others finished says the approved *There's no pizza left.*
- **A utensil only for what comes in a dish**, or when one is named (`eat ham with fork`). **Dirty fingers** go into the food (`Hygiene.touchFood`): gut organisms only, and a dish remembers whose hand, which is drive 28.
- **`offer` was nobody's**: only a kept animal conferred it, so in a room with no animal the word was unknown. A person has it now. A question can lapse (`PromptOpts.lapsesInMs`); nothing could withdraw one.
- **NPCs.** The house's card goes back in a `finally`. A plate served to somebody sitting stays until the meal is over (`onMealOver`); eating is not hungry, so nobody buys a second supper mid-supper; a hand at work eats `--quick`, and lets a scalding dish stand first. ⚠ A hungry hand on its
  feet with nowhere to sit eats on its feet: nobody looks for a chair.
- **Beats** (v4) and three trope rows with the bad meal's, in `tropes/table/` (the folder was full). *The Empty Chair*'s row is W17's; its beat is in the list.
- **Label:** a condition row may say `harmlessUnder`; salt-poisoning's is 20 g.

*Decided, and by what:* the trope sizes (the shipped `the-gift`, 1 and 2, is the yardstick); *The Cook's Thanks* writes the eater a quarter-point of warmth, because a trope can only diminish on a trait it wrote (D17) and R5 says *less each time*; no trope of the table is told in a chronicle (no words were
approved); a rattled eater's meal is not stretched (it is no work, and the line is not listed); crumbs fall at the start, on the same line as before; an uncut pizza is pulled ragged as somebody starts on it.

*Seen* (own port; the bowls handed over, nothing else staged):
```
> eat stew       You settle in with a bowl of hearty stew. ⏎ It tastes faintly salty and faintly sweet. It goes down well.          (the room) … sits down to a bowl of hearty stew.
(4 min 43 s)     You finish the hearty stew.
> eat stew       You're already eating the hearty stew.        > look …   … is eating a bowl of hearty stew. … Now: seated on …, eating.
> stand          You leave the rest of the hearty stew. ⏎ You stand up.       (the room) … leaves the rest.
> eat stew --quick   You eat a thick brown stew of roots and meat with a spoon. ⏎ You hurry a mouthful of the hearty stew, and it burns your tongue.      > taste stew   … Your tongue is too sore to taste much.
> go northwest   You leave the rest of the hearty stew. ⏎ (the market square)       (the room) … leaves the rest. ⏎ … walks northwest.
> offer stew to …    You hold out the hearty stew to a human. ⏎ A human takes a mouthful. | … shakes their head. | (30 s) … doesn't take it. | (asleep) … can't eat right now.
> offer loaf to stew     "I have no use for it," Stew says. "Thank you."       > offer loaf to cat     You set a loaf of bread down. It waits until you step back.
(Dave, hungry, at his desk, with a loaf of his own) Dave the Barkeep goes to find something to eat. ⏎ Dave the Barkeep sits down to a slice of bread. ⏎ (3 min 12 s) Dave the Barkeep finishes the slice.      > look loaf   … Seven ragged slices are left.
```
⚠ *An offer's refusals are in the asker's own words for them* (`offerTerms(food, asker)`): the world told a stranger the true name of somebody asleep, because a reason row's `| item` reads the name and not the acquaintance. The shipped rows that say a person that way (`cannot-consent`, `Nobody can make … do that`) do the same.
A bowl at 352 K in a winter café (about 278 K) is under 345 in some forty real seconds and 311 after seventy-five; it is cold before a full meal is over there. In a warm room it stops at the room.

*For W17:* the table a meal was at is `Dining`'s `Sitting.board`; raise `leave-place` from `DiningMixin.finished`, beside the others. The `declines` join has a second place: `NPC.wouldTake`. *For W18:* Stew's *You can't eat.* and *I have no use for it* ship. *For W19:* steps 24–29 go by `hand()` with
`interiorPayload: { recipeId, makeup }`; `awaitPrompt` answers dismissals too, so filter on `prompt-confirm`. *For wearables' merge:* the vocabulary is 4 here; whichever lands second takes the next number and joins the lists.

⛔ **For the owner (W16).** (1) The grocer on Market Street is **trade only**: the waterskin is on its shelf at 3 zorkmids and a person on their own money is told *TRADE ONLY*, so nobody can buy one for themselves. Proposed: the waterskin (and nothing else there) sells to anybody. (2) The waterskin's
description is new. (3) If the tropes of the table should be told, proposed: *{{ eater }} and {{ companion }} ate together, and had not met.* · *{{ host }} fed {{ guest }}, who had nothing.* · nothing for the cook's thanks. (4) Sea water's poison cannot harm anybody: 35 g of salt over 70 kg is 0.5 against a
first band of 8 (shipped, not mended here).

**Lead, after W16 (2026-12-27).** The waterskin on a trade-only counter is a **defect**, not a question: the approved surface puts it on Market Street's grocer at 3 zorkmids, for a person to buy → **W18**. *You shake your head.* (told to whoever refuses an
offer) is on the owner's reading list. Two defects that ship on master, found here → `deferred` issues at the MR: a reason row that words a **person** with `| item` prints a stranger's true name (`cannot-consent`), and sea water's poison can
never harm anyone.

**W17 — diet and the table.** D61, D62. *Files:* `diet.yaml` + three controllers and rows, `arrange.yaml` +
controller and row, `S/lib/metabolism/Dietary.ts` (+ `Mixins.Dietary`, `Character`), `S/lib/spatial/PlaceSetting.ts`, the kind row, the catalogue, setting rows,
`LawCatalogue`'s `NORM_KEYS`, reason rows, help topics. *Tests:* `Dietary.test` (the gate from another room; the
frame search of B9; nothing told to anyone), `PlaceSetting.test`, `ArrangeController.test` (every line of the
table). *Depends on:* W16 (the Empty Chair). *Independent of:* W14, W15. *Commit:* `feat(food): diet and arrange`.

**W17 done (2026-12-27).** A table is laid from what is about, and a person says what they don't eat to whoever is in the room.

*What changed, against D57, D61, D62, D64:*
- **Diet.** `DietaryMixin` on `Character`. `declaredTo` refuses everybody but the declarer and a person in the same place asking for themself; the asker's `dietOf` is the one road to it, and only the one acting may take it. A kind reads what went into a dish (`Palate.partsOf`): lard is meat, a rice loaf
  is not wheat, a loaf nobody recorded is. An `NPC` passes over what it declines, off a shelf, off a menu and out of a hand, hungry or not.
- **Arranging.** `PlaceSetting.lay` counts what stands there and brings the rest. The rule that keeps other people's things: nobody's, the layer's own, or the same owner as the table. A counter, a check rack, anybody's hands and another table of the same row are left alone.
- **The setting** (⚠ the table's own is gone, review ruling 3): the table's own (`placeSetting:` on `PlacingMixin`), else the house rules' `norm: { setting }` (`NormClause` holds its dimensions as one record now, so a fourth is one word), else plain. No row states either yet: *→ W18*, the lounge's `shared`.
- **The Empty Chair**: exactly ONE more than sat (the requirements' word; a party half of whom has yet to come is a table not used yet), by a host who ate there, read as the last of them finishes. `leave-place` has one role, `host`: *who is gone* is nobody this world can name, and a cast that asked would never be filled.
  Loyalty is `constancy`, the axis *Keeping your word* writes.

*Decided, and by what:* `occasion:` on a setting row is what makes *for tea*; *You lay four places for plain* is nobody's sentence, and the approved unnamed line serves the rest (B5). A chair, a stool and a bed are no table, though things may be put on them. A bodily seat is one that is not a bed or the floor. `hold` takes a
platter where no board is cut: nothing ships a trencher. *Loafs* and *knifes* are *loaves* and *knives* in every counted line (`GrammarApi`). The fish muscle's row carries the tag `fish`, which it had not. The deal table and the café's say their size, and the deal table's description seats six where it sat two.

*Only the world showed:* ⚠ `arrange` was nobody's: a class's own `commandContributions` is hidden by its subclass's, and `Avatar` has one, so the plan's host (`Character`) reached NPCs and no player; `lint:reachability` cannot see it. It is `DiningMixin`'s, beside `offer`. ⚠ The second table was laid by stripping the first. ⚠ `arrange chair` laid
a chair. ⚠ `season <a stranger>` gave away a true name, the `| item` trap by another road (`presentationPhrase`); mended with `arrange`'s: say `describeFor(asker)`.

*Seen* (own port; pieces handed over, nothing else staged):
```
> arrange table for 4     You lay four places. You're a plate, two forks, two knives and a cup short.      (the room) … lays the table.
> arrange table for 4 as tea     You lay four places for tea. You're two saucers short.      > arrange table for 2     The table is already laid.
> arrange table for 20     There's room for four.      > arrange chair     You can't lay places on a bentwood chair.      > arrange 2nd table for 2     There's nothing here to lay it with.
> arrange table for 4 as banquet     You don't know how to lay a table as "banquet". You know plain, bar, shared, hold and tea.
> diet add meat     You don't eat meat. Anyone with you can see that.      > diet     You don't eat meat or olives.      > diet add florb     There's no food called "florb".
(another player, in the room) > diet human     a human doesn't eat meat or olives.      (from the square) > diet w17-wren     W17-wren isn't here.      (after a restart) > diet     You don't eat meat or olives.
(laid for two, one sat, one slice eaten) constancy +1, trope:the-empty-chair, nothing said
```

*For W18:* a lounge table says `placeSetting:` or the lounge's house rules `norm: { setting: shared }`, and an `authored dimensions` or it seats any number. No NPC's story says there is anything it doesn't eat, so none declines anything. *For W19:* steps 27 and 30 as above; two drives in one café collide on its cups; whoever
laid the table forgets it when they sign out, so lay and eat in one session.

⛔ **For the lead.** `lint:subcommand-words` is **red, 71 against 70, on purpose**: `diet remove` beside the flat `remove` (take a garment off). It is a word on the agreed command sheet, reached only through `diet`, and every earlier such word was a reviewed rise; this build's rules name two rises and this is not one. Not raised.
⛔ **Parked, for the owner.** The cap of sixteen: a seventeenth would need a line. Proposed: *You've named sixteen already. Take one off first.* Until then there is no cap.

**Lead, after W17 (2026-12-27).** **⛔ Parked for the owner:** (1) `lint:subcommand-words` 70 → 71 for `diet remove`, which is on the approved sheet: the gate's own remedy is a reviewed rise; red until then. (2) `diet` has no cap yet: proposed, at the
seventeenth, *You've named sixteen already. Take one off first.* (3) The bartenders' skill, pressing juice, *brakk* on the menu, and a glass set on the bar: asked, not answered; **W18 builds everything else** and these go in as one small commit when
ruled. **W18 lands without D67** (dozing off and waking): both session sites are sweep-2's, not merged; D67 is its own commit after that merge, as D52 is after wearables'.

**✅ Ruled by the owner, 2026-12-27** (*"yes to all four"*, read by the lead as the four grouped as waiting in the message it answered): the bartenders' skill, pressing juice, *brakk* on the menu, a glass set on the bar (requirements R22). They join **W18**
as its second commit. Still open: `butcher … into`, the blood lines, `lint:subcommand-words` at 71, the diet cap.

**W18 — the lounge.** D41–D45, D65–D67, G1 and G13 as ruled. *Files:*
`S/lib/behavior/caters.ts`, `S/lib/character/Character.ts` (D66),
the session sites (D67), `C/panterasbox-lounge/content/world/lounge/{place/lounge.yaml,place/kitchen.yaml,place/bar.yaml,idea/business.yaml,thing/*}`,
the flight's glasses and par, `C/trade-baking/content/recipes/red-pizza.yaml`, `C/eternal-city` grocer and
greengrocer lines, settings rows. *Tests:* `caters.test` (an occupied room without a pie; never an empty one; three
in turn; the restroom first; out of flour), `lint:roster-stations`, `lint:menu-staff`, `lint:restrooms`, `lint:shopfronts`,
`lint:counters`, `lint:authored-prose`. *Depends on:* W6, W7, W13, W16; front-page merged; sweep-2 for D67.
*Commit:* `feat(lounge): the kitchen, Stew's second seat, free pizza; the cushioned floor and the brass table`.

**W18 done (2026-12-27).** Free pizza walks into any lounge room with somebody in it; the floor is cushions; the bar can serve its menu.

*What changed, against D41–D45, D65, D66:*
- ⚠ **D42 had the craft wrong.** `CraftingApi.craft` finds its maker through the acting author, and a brain has none outside a command, so it
  answered `no-maker` every time (only the world showed it). `caters` types the trade's own command instead: a dish is `{ recipe, by }`
  (`by: cook pizza with olives`). So the room sees the shipped *cooks a red pizza*, and Stew must be able: his dossier has baking *proficient*,
  cooking *competent*.
- **`nextDish(dishes, room, served)`** as D43a has it. The bands are `critical` with a pie in hand, `pressing` when one is owed; D44's `wanted` for
  both would have tied, and a tie goes to whoever has the body, so no pie would ever have come.
- ⭐ **The restroom first, and not for ever**: past its rule he stands aside, and after a game hour of that one pie goes out. A stain no wash
  lifts would have starved the lounge.
- **He walks by the live ways, not `goTo`**: lounge rooms are clones of one row and a route cannot tell them apart. `tidies` had no way out of
  the kitchen or of a room off the lounge; it takes the one there is now.
- **The pantry**: dough and sauce are made first, the dough leavened from the crock; what is under a making's worth he fetches off the back-bar,
  so the par sheet sees it go. What has turned and the paper it came in go in the bin (a `Midden` with `takesScraps`).
- **Three more shelf lines than the plan's six**: garlic, oregano and salt, 1 zorkmid each. The white pie and the sauce want them.
- **`ManaOven`** as re-planned; `fireLook()` is the one new hook, on `Burner`, so a heat with no fire does not talk about a flame. `drawsAir()` is a second (2026-12-28, found by drive step 33): bad air smothered it.
- **The floor**: `covering`, `shedsSoil` on `FloorMixin`; `restRead` reads a floor only where it rests better or worse than the ground does.
- **The waterskin**: `toAnyone: true` on a trade-only counter's line.
- ⭐ **A lounge room that closes** moves what is loose in it to the first room. It destroyed it, and Stew standing there with a pie would have
  gone with it.
- **R22**: five bartenders *proficient*, Tolla *expert*; `restocks` presses juice on any seat lent it with `presses:` (one fruit a beat, kept above
  a quarter liter); `brakk` is a recipe, a keg at 36 on Market Street, a par line, 3 on the menu; `AttendancePoint` takes things on it, and
  `NPC` sets a finished glass there.

*Decided, and by what:* the seat's station is the kitchen, its wage never drawn (one record a house, the cleaner's); an hour of standing aside, half an
hour before he looks again for flour, a day before a pie is stale (grain, all rows); a pie is owed by a person who could eat, so a made body alone in a
room gets none; the bar's description gained the way to the kitchen; brakk a fifth dearer than ale for the road; Tolla's own glass is brakk now, as
daves-bar-slate has it.

*Hungry bar staff* (from W14): ⚠ **the kitchen cannot be their answer.** The shipped rule only looks at what a board sells, and a pie is on none. They still go
to find something to eat and find nothing. Proposed: a pie standing where they work is food to them, → the lead.

*Seen* (own port, three clean boots; the second room opened with `setThresholds`, a fresh stranger throughout, nothing staged but the clock and what I carried off):
```
(in the kitchen)   Stew walks in from the west. ⏎ Steward 6 works a dough in a dough trough. ⏎ Steward 6 pours from a crock of yeast into a dough trough. ⏎ Steward 6 cooks a tomato sauce. ⏎ Steward 6 cooks a red pizza. ⏎ Stew walks west.
(in the lounge)    Stew walks in from the north. ⏎ Steward 6 sets a red pizza down on the low brass table. "Mind. It is hot."
> sit             You sit down on the cushions.              > cut pizza    You pull the pizza apart into eight ragged slices.
> eat pizza       You settle in with a slice of red pizza. ⏎ It tastes clearly salty, clearly umami, scalding, and rich. It is delicious.        (the room) a human sits down to a slice of red pizza.
(two rooms)        … sets a red pizza with olives down …        (next door) Stew walks in from the west. ⏎ … sets a white pizza down …
(the flour carried off, and a day on)      Stew walks in from below. ⏎ Steward 6 picks up a red pizza with olives. ⏎ Stew walks north.        (and in two and a half minutes more: no pie, not a word)
(signed out standing, nine hours)          You slept all right.
> look oven       … There is no fire in it, only heat.              (the kitchen at one in the morning reads as by day)
> buy waterskin   The register rings. You buy a goatskin waterskin for 3 zorkmids.              > buy sugar    … TRADE ONLY.
> order brakk     a pint glass is set down in front of you. (3 zorkmids)              > taste    It tastes strongly bitter and barely sweet. It smells clearly of bread. You like it.
> order whiskey-sour    (Wren, on the night)    a rocks glass is set down in front of you.
(the lemon juice poured down to 170 ml)    Wren Harrowtide mixes a juice bottle. ⏎ Wren Harrowtide puts a juice bottle on the back-bar.      (three times, to 250)
> put wine glass on bar    You put a wine glass on the bar.              (hers, handed to her)    Wren Harrowtide sets a wine glass on the bar.
```
*Only the world showed:* no maker for a brain's craft; the dough never leavened nor recognized as dough; a last tomato that kept him from fetching more; the bar
itself missing from the room, five meters long in a four-meter cell. ⚠ A prop too big for its room is left out and nothing says so (shipped).

*For W19:* steps 32–35 can be driven in the lounge: `setThresholds({ budThreshold: 1, mergeWatermark: 0 })` on the warren opens a second room for a
second person. Stew unwatched thinks every two real minutes, so a pie takes one to four. A stranger reads *Steward 6* where a friend reads *Stew*.

**W19 — the drive, the walk, code-complete.** `packages/wire/tests/food-and-drink.dirty.wire.test.ts` (the 36
blocking steps), the soak drives for S1–S5, `e2e/tests/food-and-drink-walk.spec.ts`, B2 (each checkpoint made to
fail once), B8 (the meal's activity line, the dish's inspection card and the lounge at a wide window, a laptop and a
phone), the subsystem docs' drafts, `lint:family`, `pnpm test`, the MR. *Commit:* `test(food): the drive, the walk;
code-complete`.

**W19a done (2026-12-27).** Code-complete but for the owner's one gate: the family's other reds are mended, the soak drive is written, the subsystem docs say what ships.

*The gates, each by its reason:*
- `whole-table`: `diet add olives` read every material to find olives. The store is asked by the word now (`MaterialCatalogue.called`, `Template.findByPathInfix`'s `called`, two new indexes on `content`): it costs the rows that answer, and
  the write of a row is what keeps it current. ⚠ It amends D61: a food is its name or one of its keywords, singular or plural, and no longer the last word of a name its row does not also list as a keyword (*seed*, *leaf*).
- `on-create`: `ManaOven` had brought a third copy of *stand the line up*. It is `ManaPoweredMixin`'s own birth now; the oven's and the reclaimer's hooks are gone, and a lamp wired to a line, which never stood its line up, does.
- `clock-scale`: the meal's test moves the clock by the world's own scale. `descriptors`: oats, rice, rice flour and a cookie reworded.
- `wire-content` 145 → 146 for the soak file, the rise agreed for this wave. `subcommand-words` stays red at 71 / 70, the owner's.

*The soak drive*, `food-and-drink.soak.dirty.wire.test.ts`: three clocks. A fortnight (S4), a month in the lounge (S1 and S5 together), a season in the testbed's pigpen (S2 and S3 together). The month's reads are collected once and judged one at a time.
*What was proved of it, and what was not* (own port, one clean boot; load 20 to 32 throughout, three siblings' suites beside it): it loads and typechecks. ⭐ Each clock's setup ran to its end in the world: kimchi and sauerkraut cooked and crocked, the jar and the wort laid
down; the par sheet read (60 lines), a patron funded, an eater embodied; thirty-one packets sown, a sow drafted and made a weaner (43 kg). The month's reads and a patron's drink and slice were each done in the world by themselves, and two reads the sandbox refuses were replaced. ⛔ **No span was run**, and the month's loop has not been round
once from end to end: the one time it began, `job complete` had no answer in a minute on that box. The lane's first run should be read as the file's own trial. Short spans for trying it: `FOOD_SOAK_MONTH_DAYS`, `FOOD_SOAK_SEASON_DAYS`.
- *Seen on the way:* Stew had a pie standing in the lounge with nobody asking him. ⚠ `Commons.past()` is refused inside a parcel's `eval` (`normAt() denied`), and sanitation's soak file reads the restroom by it. ⚠ Authored people the drive does not feed starve or freeze within five days of jumped
  clock (nine named in the log), so the month feeds the bar and the hands it watches. `testharness competence` licenses no one-shot craft: a cook wants the `recipe-made:` deed.

*Docs:* `food.md` is new and short, an index to the owners; crafting, bulk, thermal, metabolism and race lost what the old mint said.

### When wearables (!933) reaches master

*Done 2026-12-28: 1 as D52 says it was built, 2 in the merge itself (it does not compile without it), 3 with it (6). `lint` numbers and the impact line: § Master merged.*

⚠ *Of item 2:* a rule is judged when it is read, and what it says is kept until the rule is written again. A house that names a setting before anybody has written that setting
is told so in `errors`, and lays plain until the rule is saved again or the server restarts. It used to look at every laying.

1. **D52**: `Palate.bornDraw` becomes an `Inheritance` read seeded on `bornKey()`; `Palate.heritage()` and `Olfactory`'s call go.
2. **The house-rule subject `setting`**: build-1 reports the owner's ruling (2026-12-27) that no house-rule subject is named in law code; the part of the game that judges one declares it. `setting` moves out of `Law.ts` / `LawCatalogue.ts` to where a
   table is laid (`Commons.setting()`), on !933's mechanism.
3. **`BEAT_VOCABULARY_VERSION`**: wearables is at 5, so this build takes 6.

   For item 2, from build-1 (`7f2a44ba7c` on `build/wearables`; not run on this branch, and not to be used before !933 is on master): take their `Law.ts` and `LawCatalogue.ts`; drop `NORM_DIMENSIONS`, `NormStates`, `NormAnswer.setting`,
   `Commons.setting()` and our parse edits; declare beside `arrange`'s own model `export const TABLE_SETTING = new NormSubject<string | null>('setting', { unstated: null, legal: 'is the word of a place setting', read: async (stated) =>
   (typeof stated === 'string' && (await <row lookup>(stated)) ? stated : undefined) })`; read it with `await new Commons(place).rule(TABLE_SETTING)`. In tests `getUpkeep()` / `getStates()` become `getStated('upkeep')`. How to: sanitation.md there.

### Code-complete (2026-12-27)

`lint:family` at `a118fb40a1`: 141 of 147; the five that were ours are fixed by name in W19a; `lint:subcommand-words` (71 / 70, `diet remove`) waits for the owner. Master `82e7247ee0`..`49a3c516ca` merged: design docs only, nothing re-run. The MR is open;
the blocking drive and the walk run beside review. Not in yet: D67 (sweep-2), D52 and the two joins above (wearables).

## Review rulings (owner)

1. **2026-12-27, any food can be felt and pinched.** `sensations` and `pinch` are plain optional fields of `EdibilityMixin`; `MouthfeelMixin`, `PinchMixin`, their two predicates and the classes `BracingDrink`, `PungentHerb`, `Condiment` and
   `Sugar` are gone. *Why:* the requirements promise an author a sensation or a seasoning on any food, in a row with no code; a cranberry could not be dry, and the class names were untrue. The materials gate names the two as fields whose blank is an
   answer. The meal methods live on `DiningMixin` alone. No player-visible line changed; the cranberry has its tannin.
2. **2026-12-27, any drinkable food freezes, and thaws as it was** (*"do the full freezing fix"*). `Fusion` is on `LiquidFood`; one kernel thing `FrozenFood` and one generic row; `Spirit` no longer extends `LiquidFood`. *Why:* the frozen class was
   the liquid's, milk had no freezing point, and a sorbet needed code. thermal.md § *Any drinkable food freezes* has the rules and the winter's numbers.
   ⛔ **Words for the owner to read:** *a block of frozen milk* · *a block of frozen orange juice* (and so on by what it is made of); on it, *A solid block, white with trapped air at the heart and clear toward the edges, the shape of whatever it froze in.*
   The materials gate passes over two more fields, by the owner's word: `ruinedByFreezing`, true of blood alone, and `chillsTo`, true of cast iron alone. The ceiling is re-pinned at 6098 (was 6429).
3. **2026-12-27, a place setting is a recipe that uses nothing up**, so it is crafting's: `lib/craft/PlaceSetting.ts`, `CraftingApi.placeSettings()`. The kind and the catalogue's path did not move. `placeSetting` is off `PlacingMixin`
   (21 classes carried it for one row). The lounge says *shared* in its house rules, article 1.4, whose text is for the owner to read: *A table in the lounge is laid for sharing: one platter in the middle.* A setting is the word asked
   for, else the house rules', else plain. ⚠ A row could name a setting to be laid though people sit on it (a bench with a table built on); no row did, and that way out went with the field.
4. **2026-12-27, a made batch keeps its own record**: `lib/craft/Batch.ts`. `CraftingLogic` gathers, matches, works, mints and stamps the mark; what went in, how spoiled it is, what the heat did and the writing of it are the batch's. No behavior
   changed. `mintProduct` (a vessel that names its product) reads the batch and keeps its own shorter writing, because the batch's would add the smoke and the dissolved doses it never carried. What the kitchen puts in food (`kitInoculum`,
   `inoculateInputs`, `contaminateTools`) stays: it is between the tools, the hands and the food. ⚠ A row nobody has written comes out otherwise: a cure in salt with nothing carried in it keeps no record by hand either, as at the bench.
5. **2026-12-27, the food takes the pinch.** The seasoning says its own measure and brings a `Pinch`; each part of the food takes its own share of it; `CraftingLogic` keeps what lies between two objects: what may be reached, which of a pot, a dish
   or a loaf this is (and so what a sentence calls it), the order, and the refusals. Nothing a player sees changed.

Rulings 3 to 5 left the flavor census as it was: before and after are byte-identical but for the title, so only `flavor-census-review-2-after.md` is kept.

6. **2026-12-27, the player says what they mean** (R24). Every form is a slot, a count or an option of the shipped view, read by one mechanism each:
   - *The binder.* Slots that bind only behind their preposition now bind in the order typed (`cook X on Y with Z using W`, all six ways). A name in a list keeps its own count (`MqlNamed.quantity`), and a count typed on a name
     nothing answers to is kept too (`eat 2 slices from pizza`, when no slice is one yet). `3 pinches of salt` and `5 g of salt` are MQL counts and measures: the *of* goes with the measure. Weights joined the unit words.
   - *One reading each.* A portion of a whole: `Portioned.portionsAsked`, `get`'s and `eat`'s (it was `callsAPortion` and arithmetic in `get`). A measure after `--amount`: `QuantityApi.measureOf`, which `amountFromOption` now asks. A list with
     *and*: `CommandLineApi.namesIn`, the binder's own, which `diet` uses.
   - *What is named is used, or refused.* A named fire is the only fire looked at; a named pan does what it can of the work first, and one that can do none is refused with *A pizza doesn't take a ladle.* A named fork is used though it is
     dirty (nothing says so). A named place-setting piece may be in the layer's own hand or on the next table, but not another's, nor dirty.
   - *Amounts are the whole of it, or nothing*: a meal of two slices needs room for two before the first bite. The last of a sack is as much as there was, and the line says that much.
   - `cut … into` belongs to foods in portions; a rope, cloth, ice, a sugar loaf and a bole answer it with *You can't cut … like that.*, and a food answers a length or a tailor's option the same way.
7. **2026-12-27, the open questions** (R25). The butcher is told where the blood went at the first cut. A diet holds sixteen, a rule of `declines` itself. A pie is titled to nobody once its cook sets it down (`Chattel.setOutBy`, which only its owner,
   acting, may call, so an ordered dish keeps its patron), so `look` names no owner. A hungry hand looks first for a made, untitled, fresh whole standing where its house works, the kitchen included, then at the boards as before.
   Aromas *herbal*, *sour* and *green* are now *herbs*, *souring* and *cut-leaves*, rows only.
   ⚠ A body's inborn nose is drawn on an aroma's path, so the rename re-rolled how strongly each taster gets those three and everything filed under them (basil, thyme, cucumber), and how much they like it. The census taster is
   one such body: its strengths and scores moved a little with the words (`flavor-census-after-review-3.md`). At the bar one line reads differently, the Negroni: *faintly of herbal* → *faintly of herbs*.

   **Typed in a world** (2026-12-27, booted from `reset:db`):

   | typed | read |
   |---|---|
   | `season stew with 3 pinches of salt` | *You add three pinches of salt to the stew.* |
   | `season stew with 3 splashes of salt` | *You add three pinches of salt to the stew.* |
   | `season stew with salt --amount 5g` | *You add 5 g of salt to the stew.* |
   | `season stew with salt and pepper` | *You add a pinch of salt and a pinch of black pepper to the stew.* |
   | `season stew with salt and florb` | *There's no florb in reach.* |
   | `cut pizza into 6` · `into 25` | *You cut the pizza into six slices.* · *You can't cut a red pizza like that.* |
   | `eat 2 slices from pizza --quick` | *You eat two slices of red pizza with your fingers. It is delicious.* |
   | `eat 2 slices with fingers from second pizza` | *You eat two slices of red pizza with your fingers. It is delicious.* |
   | `eat pizza --amount 50g` | *You eat the red pizza with your fingers. It is delicious.* |
   | `eat loaf with fork` · `eat stew with fingers` | *You eat a slice of bread with a fork.* · *You eat a thick brown stew of roots and meat with your fingers.* |
   | `cook pizza on "clay oven"` (cold, beside a hot one) | *Nothing here runs hot enough for that — the forge is cold, or there is no fire at all.* |
   | `cook pizza on "domed oven" with olives` | *You cook a red pizza with olives.* |
   | `cook fried-potatoes using second skillet on oven` | *You cook fried potatoes.* |
   | `cook pizza using basil` | *A pizza doesn't take a bunch of basil.* |
   | `bake flatbread at "clay oven"` (cold) | *Nothing here runs hot enough for that …* |
   | `arrange table for 2 with silver` | *You lay two places.* |
   | `arrange table for 2 with #<lantern>` | *The table doesn't take a storm lantern.* |
   | `diet add meat, milk and eggs` | *You don't eat meat, milk or eggs. Anyone with you can see that.* |
   | `diet remove meat and milk` | *You eat meat and milk again.* |
   | `diet add onion`, the seventeenth | *You've named sixteen already. Take one off first.* |
   | `butcher body for liver` · `butcher last body into pail` | *The blood runs out on the ground: you had nothing to catch it in.* · *The blood runs into the pail.* |
   | `look pizza`, Stew's | no *Owned by* |

   ⛔ **Words for the owner to read**: *"florb" is not an amount — say it like `5g` or `100ml`.* · *The fork isn't clean.* (`arrange … with` a dirty one).


8. **2026-12-28, a list is the command line's, and MQL finds objects** (*"It takes a query string and resolves a result set of matching Stuff instances. that's it"*). `api/mql/**` and `api/mql.ts` are master's again: no `MqlNamed`, no
   `names`, no `others`, no hand measures. A list slot (`multiple: true`) binds an array, one ordinary result for each name; the binder splits it on its own tokens (`listAt`), so a comma in quotes, in brackets, escaped or inside a word is MQL's.
   `diet add` and `diet remove` are lists of plain words and no longer `greedy`. Crafting and `PlaceSetting` take `NamedMatter` (`{ word, stuff, asked? }`), read off the slot in one place, `CommandController.namesListed`.
   - **The hand's measures are the season view's** (`measures: [pinch, spoonful, splash]`), because the binder must know that `3 pinches of salt` is one name before anything is resolved, and only the view knows what its verb counts by.
   - **`eat 3 olives` stays a one-thing slot.** A plural one would have asked reach and *edible* of every olive in sight, bound a set `eat` refuses today, and lost the top-match rule. The eater finds the others alike in its own reach (`PerceptionApi.reach`), as a place setting finds its pieces.
   - ⚠ **Different from before**: a two-word food in `diet add` is quoted (the hint says so); `with olives,mushrooms` (no space) is one query, so every olive and mushroom it finds is named, not one of each; `3 pinches of …` is `season`'s alone, and `cook … with 3 pinches of salt` gets the quote hint.
   - **Proposed, not built**: `lint:greedy-object` cannot see a greedy string that is a list. `bill recuse`, `bill delegate` and `election vote` (names split on spaces, quotes stripped by hand) are three such on master. An arm could count greedy `string` args whose controller splits or re-quotes the value.

   **Typed in a world** (2026-12-28, booted from `reset:db`):

   | typed | read |
   |---|---|
   | `season stew with 3 pinches of salt` | *You add three pinches of salt to the stew.* |
   | `season stew with 3 splashes of salt` | *You add three pinches of salt to the stew.* |
   | `season stew with "salt, pepper"` | *You add a pinch of salt and a pinch of black pepper to the stew.* |
   | `season stew with black pepper` | *Too many words — quote a name with a space in it: season stew with "black pepper"* |
   | `cook pizza with 3 olives` | *You cook a red pizza with olives. (three fewer in the jar)* |
   | `cook pizza with 2 olives and a mushroom on "domed oven"` | *You cook a red pizza with olives and mushrooms.* |
   | `cook pizza with me:i:mushroom` | *You cook a red pizza with mushrooms.* |
   | `cook pizza with mushrooms,pepper` | *A pizza takes up to three toppings. (five things answered)* |
   | `eat olive · eat 3 olives · eat all olives` | *You eat the olive with your fingers. · You eat three olives with your fingers.* |
   | `eat 2 slices from pizza` | *You eat two slices of red pizza with your fingers.* |
   | `arrange 3rd table for 2 with "silver forks"` | *You lay two places. You're two plates, two knives and two cups short.* |
   | `diet add meat, milk and eggs` | *You don't eat meat, milk or eggs. Anyone with you can see that.* |
   | `diet add hard cheese` | *Too many words — quote a name with a space in it: diet add "hard cheese"* |
   | `diet add "hard cheese", olives` | *You don't eat hard cheese or olives. Anyone with you can see that.* |

9. **2026-12-28, things in the wrong home** (*"why is this mature file changing for a food build?"*): the 13 items of [review-cleanup-batch.md](./food-and-drink/review-cleanup-batch.md). `Battery`, `Hygiene`, `Floor`, `ConsignmentShelf`,
   `Template`, `MaterialCatalogue`, `schema/content.yaml` and the three generated tables are master's again.
   - *Heat knows no food.* A pool that sets asks the lump what it keeps (`Meltable.setFrom`) and one that melts asks what the pool says after (`meltedInto`); only `FrozenFood` answers. The frozen block titles itself, so `recordMadeBy` is
     open to a `Meltable` speaking of itself and to no other of the thermal hosts.
   - *A food's state in words* is said by whatever holds it (`Bulkable`'s `foodStateAugmenter`, beside the batch's verdict) and by a piece of itself: burnt, *It is too hot to eat in a hurry.*, *It has gone cold.* Too hot is true of any food; gone cold, only
     of a dish its recipe serves hot; and a drink, which nobody eats, is never too hot to eat.
   - *A diet's word is looked for in memory only*: the seven kinds, what the recipes for food ask for, and the foods loaded. ⛔ **For the owner**: a real food nobody has met since the server started and no recipe asks for is refused as *no food
     called that*. Off today's rows, with nothing loaded: carrot, chickpeas, soybeans, turnip, squash, lettuce, mushroom, maize, oats, prune, saffron, sausage, black pudding, kidney, ricotta, yoghurt, buttermilk, brandy, grappa, mead, grapefruit juice.
     The smallest honest answer is to take any word and drop the line.
   - *A card is made out to one person* (`cardDeclines`). Which card, of several: the one on an account of the presenter's own. Whose money: the patron turns its own card to its own account at each purchase, as the house's buyer already says
     `wallet use house` at each of its own. A hand with only the house's card buys itself nothing.
   - *An NPC's glass goes on the bar by `put`* (R29).
10. **2026-12-28, a comma splits a list with a space after it or without** (*"yes split on the comma either way"*): `with olives,mushrooms` is `with olives, mushrooms`, and `diet add meat,milk` two foods. The binder's (`listAt`); a comma in quotes, in brackets or
    escaped is still the name's, and in a one-thing slot still MQL's. This replaces the *no space* half of ruling 8.

11. **2026-12-28, Dave covers an empty bar again.** The cook's seat had made the house read as tended whoever was behind the bar. Cover is asked of the seat `beginCover` steps into, the house's first fulfilling one, and only somebody whose seat fulfills the
    same discipline answers for it. He never covers the kitchen. Every other house with two such seats has its proprietor rostered on one of them, so nothing there changes.

12. **2026-12-28, hunger and thirst kill at their designed pace** (R30). The lethal dwell is a field of its own, `atFloorSec`, which metabolism alone writes and reads; `elapsed` is the body's, in milliseconds, for the `stage` law. A record saved under the old clock has
    no dwell and starts one. Emaciation and scurvy had the same two writers, at seconds against weeks; collapse has no law and had one. Thermal and respiration keep their own dwell in `elapsed`, in seconds, on rows with no law: one writer each.
13. **2026-12-28, the staff's pie** (R31). `caters` has one more config key, `houseEveryS`. The pie is the next in the same turn, takes his turn on, and is never carried out to a room; *still good* is by its freshness, not by the day after which a pie in the
    lounge is cleared. ⚠ When he last left one is runtime: after a restart he bakes again. ⭐ The world found that a pie set down in the room it was made in stayed Stew's: its title
    lands a moment after it does, and `Chattel.setOutBy` now waits for that. It adds about 15 to 20 zorkmids of goods a week at Market Street's prices (cheese 4½, tomatoes 2 to 4, flour 1 to 4 by how often a batch of dough turns, olives 3,
    basil 2, oil 1½, garlic, oregano, salt and yeast about 2), read off the recipes and not measured. The par sheet covers it with no line raised: two wheels of cheese are nine pies.
14. **2026-12-28, three lines** (R32 to R34: *"yes make all three changes"*). `Dietary` takes any word and looks none up (`isKnownFood`, `foodsCookedWith` and the reason row `no-such-food` are gone; this answers ruling 9's question). `BankingApi.settleRefusal`
    is the one new static: why whoever is acting cannot pay, asked by the menu before it makes a drink and by `settle` itself; it replaces the menu's own copy of the short-of-coin words, and a stranger's card is refused before the bar spends its stock. `Midden.thrownLines`
    words the throw, and `KitchenBin` answers in its own; its bystander's line follows the same shape (*throws a loaf of bread in the bin*).

15. **2026-12-29, no `diet` command** (R38: *"yes take the diet command out"*). Gone whole: the view and its three controllers, `DietaryMixin` and its field `declines`, `MixinApi.isDietary`, the four reason rows `food/diet-*`, drive step 30, and what only it used
    (`Palate.partsOf`, `joinList`'s *or*). An `NPC` chooses by its palate and its purse as before. The list slot stays: `cook`, `bake`, `season`, `arrange` and `job apply --for` use it. Supersedes R3, R32, D61 and the sixteen foods of ruling 7.

### Lead, before the final drive (2026-12-28)

R24 and R25 are in (`ef5556f199`). First in the drive's batch: *tomatoes* and *potatoes* must be what grammar makes of *tomato* and *potato* (`diet add tomatoes` answers *There's no food called "tomatoes".*), and a plural dish takes a plural verb (*Fried potatoes don't take
an oil bottle.*). ⛔ **Parked for the owner:** a count is ignored in `eat 3 olives` and `cook pizza with 3 olives`; *my skillet* works in no command in the game (a platform-wide addition to MQL); two lines, *"florb" is not an amount — say it like `5g` or
`100ml`.* and *The fork isn't clean.*

## Time to merge (updated 2026-12-25, build start)

No wave has a measured time yet; each finished wave adds its real cost here.

| remaining step | depends on | est. | basis |
|---|---|---|---|
| ~~W0~~ | done | 50 min | measured: one agent, one boot (10 min 48 s at load 15–19), the 28 ratchet gates 11 min in sequence |
| ~~W1~~ | done | 80 min | measured: about 25 of it waiting for a free `tsc` and a loaded box. Server `tsc` 7 min and it needs an 8 GB heap (4 GB dies); one boot 9 min; `test:near` with a gate script touched runs every gate test, about 14 min |
| ~~W2~~ | done | 2 h 05 min | measured: server `tsc` 4–6 min (once blocked by a sibling's); `test:near` 25 min on a loaded box (585 files); 18 packs' vitest 11 min; one owned wire world 6 min to boot after `reset:db`, then `WIRE_KEEP_WORLD=1` and `WIRE_SERVER_URL` to try again without a boot |
| ~~W3~~ | done | about 1 h 25 min | measured: server `tsc` 6 min 17 s; 15 packs' vitest 15 min one after another; the census 1 min 30 s; one boot after `reset:db` 12 min beside `test:near`; `test:near` 26 min (786 files) |
| ~~W4~~ | done | about 2 h 50 min | measured: server `tsc` 3 min 52 s and 6 min 12 s alone (one run of 14 min was killed by the load guard and is void); 21 packs' vitest 12 min one after another; the census 2 to 4 min; two boots 17 min each beside `test:near`, itself 49 min (811 server files) |
| ~~W5~~ | done | about 2 h 10 min | measured: server `tsc` 3 min 48 s and 3 min 59 s alone; the census 1 min 15 s to 2 min 11 s; boots 8 min after `reset:db`, 5 min on the kept database, 12 min beside three siblings; 12 packs' vitest about 6 min; `test:near` 30 min (868 files, one known red) |
| ~~W6a~~ | done | about 2 h 15 min | measured: server `tsc` 6 min and 5 min 23 s; the census 1 min 25 s; one boot after `reset:db` 7 min; 14 packs' vitest 10 min 30 s; `test:near` 33 min (924 files) |
| ~~W6b~~ | done | about 3 h, past the 2 h 15 min given | measured, on a box at load 14–20 throughout: `test:near` 38 min (935 server files and six packs; three reds, two of them this wave's and mended, `check-soak-drives` known); server `tsc` 9 min and 8 min 26 s; three packs' `tsc` 5 min; the census 2 min 52 s; one boot after `reset:db` 14 min; a world clock jump of 2 to 12 hours 2 to 5 min each, and the world slow for a minute or two after it |
| ~~W7~~ | done | about 1 h 55 min | measured, on a box at load 16–30 shared with three siblings: `test:near` 59 min (997 server files and the packs; four reds: `lint:hand-matchers` mended, `check-soak-drives` known, two 5 s timeouts at 7 s that pass with time); server `tsc` 6 to 11 min each, and 20 min once waiting for a sibling's; eight packs' vitest 6 min; the census 7 min 40 s; one boot after `reset:db` 9 min |
| ~~W8 + W9~~ | done | about 2 h 40 min | measured together, on a box at load 5–20 with three siblings: server `tsc` 3 min 30 s to 4 min alone, and half an hour waiting for the siblings' at the end; four boots 4 to 7 min each (W9's defects showed only in the world); 14 packs' vitest 11 min; the census 1 min 10 s; `test:near` 39 min for the server's 1,002 files, the packs after it (four reds: `LookController` mended, `check-soak-drives` known, two wake-matrix tests that pass alone); a clock jump of a day 1 to 2 min, two weeks over 10 |
| ~~W10a~~ | done | about 2 h 35 min | measured, on a box at load 14–31 with three siblings: writing the rows 45 min; the census 3 min 30 s; one boot after `reset:db` 13 min; server `tsc` 9 min beside `test:near`; 13 packs' vitest 20 min one after another; `test:near` 75 min for the server's 1,003 files (six reds: five files of 5 s timeouts that pass with time, `check-soak-drives` known), the packs after it |
| ~~W10b~~ | done | about 3 h, past the 2 h 45 min given | measured, on a box at load 17–41 with three siblings: writing the rows 30 min; two boots after `reset:db`, 8 min alone and 16 min beside our own pack tests (past the runner's 900 s, though the world came up); server `tsc` 10 min and 13 min 30 s; the census 1 min 47 s, and 14 min at load 40; `test:near` scoped to the wave's own changes (`-- 2fa2f1da36`) about 47 min for 624 server files (five red files: four of 5 s timeouts that pass alone, one of them only with more time, and `check-soak-drives`, known); ten packs' vitest 11 min. ⚠ A first, full `test:near` was stopped and its vitest went on unseen for 40 min beside the second: stop the run's own process, then look for its workers |
| ~~W11~~ | done | about 2 h 30 min, as given | measured, on a box at load 7–26 with two siblings: writing the rows 20 min, and as long again meeting the ratchets; the census 1 min 25 s to 2 min; server `tsc` 6 min 28 s and 8 min 44 s; two boots after `reset:db`, 9 min 54 s and 14 min 41 s; fifteen packs' vitest 13 min one after another, twice that beside `test:near`; `test:near` scoped to the wave 15 min 30 s for the server's files, the packs after it (one red: `check-soak-drives`, known). What cost most: probing a cook's session in the world, about 40 min of it |
| ~~W12~~ | done | about 3 h 10 min, past the 2 h 45 min given | measured, on a box at load 6–35 with two siblings: writing the rows 25 min and the ratchets as long again; server `tsc` with 8 GB 9 to 14 min (4 GB dies, twice lost to it); the census 2 min; four boots after `reset:db`: 13 min 40 s, 26 min 29 s beside a `tsc` and our own pack tests, 8 min 51 s alone; seventeen packs' vitest 25 min; `test:near` scoped to the wave 30 min for 727 server files and three packs (one red: `check-soak-drives`, known). What cost most was the world: three defects showed only there (the quotes, the lime, the iced drink), and two of the four boots were for them |
| ~~W13a~~ | done | about 2 h 15 min, of the 3 given | measured, on a box at load 3–17 with one to three siblings: reading in 20 min; the rows and the mechanism 40 min; server `tsc` 4 min 18 s and 4 min 53 s; the census 2 min to 4 min; four boots after `reset:db`, 6 to 9 min; `test:near` scoped to the wave 17 min for 404 server files and two packs (one red: `check-soak-drives`, known); ten packs' vitest 6 min. The world earned its boots: the set butter, the burnt soup and the oven's reach showed only there. ⚠ A half-day's clock jump took 2 to 4 min beside `test:near` |
| ~~W13b~~ | done | about 2 h, of the 2 h 30 min given | measured, on a box at load 3–18 with two siblings: reading in 10 min; the rows 25 min; server `tsc` 6 min 50 s beside a sibling's and 3 min 43 s; the census 2 to 4 min; two boots after `reset:db` 10 and 13 min beside our own lints; ten packs' vitest 20 min one after another; `test:near` scoped to the wave 12 min for 294 server files and two packs (one red: `check-soak-drives`, known). Two test-fixtures files timed out at load 18 and pass alone. ⚠ A row that `extends:` a row of a pack its own does not depend on fails that whole pack at boot, and `lint:pack-extends` says so in seconds: run it before a boot |
| ~~W14 + W15~~ | done | about 2 h 10 min, of the 3 given | measured together, on a box at load 4–17 with two siblings: reading in 20 min, both waves written in 30; the census 1 min 37 s; server `tsc` 4 min 21 s, 5 min 24 s and 5 min 32 s; seven boots, 5 min on the kept database and 6 to 7 after `reset:db`, one of 16 beside `test:near`; a day's clock jump 90 s to 2 min; `test:near` scoped to the two 31 min for 735 server files (two reds: the count of collections, mended, and `check-soak-drives`, known); eight packs' vitest 8 min; about 90 lint gates 25 min. ⚠ A red server run ends `test:near` before the packs: run them by hand. What cost most was the world, and it was worth it: nobody raised, nobody able to pay, no maker for an NPC's order, a glass never quite empty |
| ~~W16~~ | done | about 3 h, of the 3 h 15 min given | measured, on a box at load 5–24 with two or three siblings booting: reading in 10 min; the code, its tests and the docs 45 min; server `tsc` five times, 3 min 20 s to 12 min 30 s, and once waiting for a sibling's; three boots, 7 min 24 s after `reset:db`, 7 min 34 s, and one of 15 min that passed the runner's 900 s while the world came up (`WIRE_REUSE=1` attached to it); `test:near` scoped to the wave 21 min 30 s for 740 server files (two reds: a census of ferments W12 had broken, mended, and `check-soak-drives`, known); thirteen packs' vitest 16 min; 45 lint gates 14 min. The world earned its boots: `offer` that nobody could type, the line said in the next room, a stranger's name given away |
| ~~W17~~ | done | about 1 h 45 min, of the 2 h 30 min given | measured, on a box at load 2–14: reading in 10 min; the code, its tests and the docs 40 min; server `tsc` three times, 3 to 4 min each; three boots, 7 min after `reset:db` and 5 min 25 s on the kept database; `test:near` scoped to the wave 22 min 45 s for 686 server files beside the lints (two reds: `check-soak-drives`, known, and `check-subcommand-words`, the ceiling above); 51 lint gates about 21 min beside it; eleven packs' vitest about 5 min. The world earned its boots again: a verb no player had, a table stripped to lay its twin, a chair laid for six. ⚠ A test that reads `packages/content` with `readdirSync(…, { recursive: true })` walks into `node_modules` and never ends: go pack by pack, `<pack>/content` |
| ~~W18~~ | done | about 3 h 5 min, R22 among it, of the 3 h 45 min given: measured, on a box at load 2–18: reading in 15 min; the code and rows 45 min, the ratchets 25 of it; server `tsc` four times, 3 to 5 min; three boots after `reset:db`, 8 min, 5 min 30 s and about 4; `test:near` scoped to the wave 23 min (three reds: a pinned count this wave lowered, mended, and `check-soak-drives` and `check-subcommand-words`, known); 60 lint gates in batches. The world took an hour and found every real defect: a cook with no maker, dough it did not know for dough, the bar missing from its own room. ⚠ `reload <brain>` goes live only once its type-check line is printed; ⚠ a clock jump over a game day is refused in a dirty drive: take it in two |
| ~~W19a~~ | done | about 1 h 45 min, as given | measured, on a box at load 10 to 32 with two or three siblings: the five gates 25 min, a sixth found by `test:near`; server `tsc` 6 min, 5 min, and 16 min at the end; one boot after `reset:db` 9 min 22 s; `test:near` scoped to the wave 8 min for 157 server files (two reds: `hand-matchers`, this wave's, mended, and `check-subcommand-words`, known); five packs' vitest 5 min. ⚠ At load 30 a kept world answers a `look` in up to two minutes: prove a soak file on a quiet box |
| W19b: the blocking drive's file, the walk, `pnpm test`, the MR | W19a | unknown | W0 50 min, W1 80 min, W2 125 min, W3 85 min, W4 below |
| blocking drive, 36 steps | W19 | unknown | first run sets it |
| walk · `lint:family` · full suite | drive green | 15 · 10 · 15–30 min | last build's runs |
| ~~wearables' merge and its three joins~~ | done | about 2 h 40 min, of the 3 h 30 min given | measured, on a box at load 3 to 23 with a sibling and the soak lane: 24 conflicted files and the ceilings 27 min; the joins 15; server `tsc` 2 min 25 s to 3 min alone, six times; the census 50 s; `test:near` from `494be23ad9` 35 min (1214 server files, nine packs), 16 of it one test that read every row again for each species; 24 packs' vitest and 54 gates 18 min; a boot after `reset:db` 5 min, fourteen drive steps 40 min |
| ~~review R24, R25~~ | done | ~3 h 30 min | measured at load 15–30: server `tsc` 8 min twice, twelve packs' vitest 22 min one after another, a boot 14 min 21 s, the census 3 min; a wire session that meets `which …?` twice hangs until its socket closes, so name things by id in a probe |

### Master merged: wearables (2026-12-28)

```
master 9359eccfd9..c1b801781b: brings feet, sizes and shoes (Footing, SizeChart, Inheritance, hazards underfoot), clocks (drift and winding apart; alarm, timer,
  stopwatch), house-rule subjects declared by their judge, traces of a day's sleep, `buy --size`, `order boots`; no client source, no wire harness but one scaffold read
  · drive: touched 4, 9 (the matcher claims for a job of several), 19 to 23 (who a body is born: a staged copy is seeded by its line), 24 (`eat 3 olives` is
    the eater's now), 27, 34 (the setting is read as a subject), 30, 31 (the grocer's counter and Stock), 35 (sleep keeps its runs), 36 (all of it over a restart).
    Untouched: the rest go through cooking, heat and the palate's sums, which neither side of the merge moved
  · walk: untouched (no file under packages/client changed); station e lays a table, which step 27 reads on the wire
  · suite: re-runs at its next moment, not now · cost: about 45 min of drive steps
```

**The ceilings**, each what the merged tree measures; the most it may be is the base plus both approved changes:

| gate | base | here | there | most | measured |
|---|---|---|---|---|---|
| subcommand-words | 70 | +1 | +2 | 73 | 73 |
| material-classes | 6987 | −889 | +13 (`gravel`) | 6111 | **6105**: granite has a kind now, which says six of gravel's thirteen |
| row-repeats, idea | 1742 | −20 | −17 | 1705 | 1705 |
| mixin-shadows · mass · restrooms · act-nulls · api-gates | 50 · 183 · 144 · 160 · 1527 | 0 | −2 · −1 · −1 · −1 · −1 | 48 · 182 · 143 · 159 · 1526 | the same |
| boundary-roles · characterization · wire-content | 52 · 7 · 145 | +2 · +1 · +2 | 0 | 54 · 8 · 147 | the same |
| lib-statics · silent-catch · species-classes · reason-rows · unnameable · subject folders · pure repeats | 326 · 958 · 484 · 955 · 68 · 288 · 45 | −1 · −1 · −1 · −2 · −1 · −25 · −1 | 0 | 325 · 957 · 483 · 953 · 67 · 263 · 44 | the same |
| controller-decisions | 487 | 0 | −1 | 486 | 486, after a fix: it read **488** |
| folders over 25 | 0 | 0 | 0 | 0 | 0, after a fix: it read **1** |

- *controller-decisions*: two were ours and red before the merge (R26's counts in `EatController`). What a count of a thing means is the eater's: `Eating.askFor` reads one of a thing as that thing, and refuses a count of what is in a bowl.
- *folders*: each side put a row in `/stuff/thing`, and the two made twenty-six. Ours moved, to `/stuff/thing/items/frozen-food`.
- *The species goldens*, compared field by field against the base and both sides: every change is one side's or the other's. The ox alone has both: horns and hooves, and 4.9 kg of horn off a carcass.

**Where the two builds met and neither was wrong alone:** `Thermal.settled()` (ours, public) and Battery's private `settled(…)` (theirs) were one name on any body with both, so awaiting the first would have run the second. Battery's is
`chargeThen` now. A job of several (`enoughFor`: four shoes) claims for the rest by the same rules as for the first: what the maker may draw on, the count they said, the set of solids that pours.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| a meal | `eat` (shipped view + `--quick`) | `EatingMixin.commandContributions.self` (shipped) | posture `sit`; a food in reach | nothing to load | `mustBeEdible`, `canReach` (shipped) |
| ending it | `cancel eating` | `EngagedMixin` (shipped) | `type: 'eating'` | — | — |
| choices | `cook … with` | the hearth/stove confers `cook` (shipped) | recipe rows with `optional`/`oneOf`/`upTo` | `RecipeCatalogue` (stood at boot by `CraftingApi`'s `needs`, shipped) | `with`: `type: objects`, `~reachable` |
| portions | `cut` | `PortionedMixin.commandContributions` (`environment`, `peers`: `cut.yaml`) — ⚠ without this a pizza on a table affords no `cut` to someone holding no rope | `portions:` on the recipe or row | — | target `requires: any` (shipped) |
| seasoning | `season` | `EatingMixin.commandContributions.self` adds `season.yaml` | `pinch:` on the material | the source's material is resident when held | `food` and `with` objects, `~reachable`, `with` **optional** |
| arranging | `arrange` | `DiningMixin.commandContributions.self` (⚠ not `Character`'s: a class's own list is hidden by its subclass's, and `Avatar` has one) | `place-setting` rows; a `norm: { setting }` clause | the catalogue on first use | `table`: object, scope `~here`/`~peers`, `requires: any` — the model refuses a non-surface with the approved *You can't lay places on a lantern.*, which a `requires: PlacingMixin` gate would swallow |
| diet | `diet` | `DietaryMixin.commandContributions.self`: `diet.yaml` | `declines` | — | bare form's `person` optional, `~peers`, falls to a handle so *Iffy isn't here.* can be said ⛔ **Removed (R38, 2026-12-29).** |
| offering to a person | `offer` | shipped (`inventory`) | — | — | recipient no longer `BondedMixin`-only (probe 10) |
| carrying a portion | `get` (shipped) | shipped | `portions:` on the whole | — | probe 16 |
| the tasting flight | `order` (shipped) | the bar's `Menu` (shipped) | the recipe with `pours`; its menu line and price | `RecipeCatalogue` | — |
| Stew bakes | — (a duty) | seat `cook` → `duties: [caters]` lent by `reconcileSeats` | the seat's config (D42); the roster's `station` | the roster tick stands him at his station | — |
| a sensation | `taste` (shipped) | shipped | `sensations:` on the material → `sensation` rows | per path on first taste (`PerceptionApi` resolve + `settling()`, as aromas) | — |
| raised taste | — (at `embody` and a Cast's mint) | — | `foodways:` on the culture row | the culture is ensured by `raiseIn` already; each food's material by `ensure` inside `seedChildhood` | — |
| an NPC's kept tastes | — | — | a `palates` document | `hydrateFromSource` at mint | — |
| a dish in a recipe | `cook` | shipped | `recipe:<word>` slot category | — | — |
| doze / wake lines | — | — | the lounge place row's two fields | — | — |

⚠ The five ways this build can ship dead, each given a test: a `PortionedFood` row whose class never affords `cut`
(command-affordances test); a `sensation` path nothing loads (a cold-start taste test, restart then `taste`); a
`foodways` food whose material is not resident at `raiseIn` (the Cast re-mint test runs cold); `caters` on a seat
whose `station` is not an operating location (`lint:roster-stations`); `season`'s `with` required with no default.

## Acceptance-criteria coverage

| criterion | waves | proved by |
|---|---|---|
| a player at the bar can name what is in a drink by tasting it | W2, W5 | step 1; the census |
| any of the eight named dishes by an author with no code, cooked by a player | W4, W6, W7, W9, W10–W13 | W13's rows touch no `.ts`; steps 8, 9, 14, 15 and the named-dish cooks in the testbed |
| from bare ground, every line on the bar's menu | W1, W11, W12 | `lint:producers` at 0; step 2; soak S2, S4 |
| two people disagree about one dish, and know only by eating | W14 | step 19; no command lists tastes (a grep for a tastes read in views) |
| a regular who eats with the staff for a month is treated more warmly, never a number | W16 (tropes), W14 | trope unit tests; soak S5 |
| never sitting down is no disadvantage | W16 | step 26; `MealEngagement.test`'s equality |
| a newcomer in the lounge is never hungry or thirsty for want of money | W18 | steps 32, 34; soak S1 |
| no line tells a person what their food says about them | W14, W17 | `lint:no-degree`; `lint:authored-prose`; review of every new line against the requirements' transcript (B5) |
| nobody appears in or vanishes from the lounge | W18 | step 35 |

Drive steps to waves: 1 → W2 · 2, 3 → W1 · 4 → W2, W6 · 5 → W2 · 6, 7, 8 → W4 · 9 → W6 · 10 → W7 · 11 → W8 · 12, 13 →
W6 · 14, 15, 16 → W9 · 17 → W5, W14 · 18 → W6 · 19–22 → W14 · 23 → W15 · 24–26 → W16 · 27 → W17 · 28, 29 → W16 · 30 →
W17 · 31 → W16 · 32–35 → W18 · 36 → all. 19's flight → W12. **Unmapped: none.**

## Test & gate strategy

- **Unit tests** as named per wave; every one touching the wired runtime imports `test-bootstrap`. Arithmetic the
  drive cannot afford is proved here: a season of each crop, a pig to ham, kimchi's curve, a month of diet drift,
  the three-meals pin, palling's window.
- **Every drive step's pace**, its staged twin and the tool:

  | steps | pace | staged by |
  |---|---|---|
  | 1, 3, 4, 6, 7, 9–13, 19, 25, 27, 29, 30, 33, 34 | instant | — (6: `clone --into` a pig's shoulder) |
  | 5, 8, 16, 18, 24, 26, 32 | short (real waits of minutes: a bake, an hour of onions at 14 real minutes, a meal) | — |
  | 2, 14, 15 | short, staged | `testharness clock-advance` |
  | 17, 21, 22 | staged | `testharness palate-stage` (new) + `clock-advance` |
  | 20 | staged | rows only (Tolla's upbringing); `pool` equalizes hunger |
  | 23 | short, staged | `pool` on the NPC; its row's `favorites` |
  | 28 | short, staged | `eval` `soilFrom` on one eater's hands |
  | 31 | short, staged | `pool <body> salt`; the testbed's reach |
  | 35 | short, staged | sign out, `clock-advance` a night, sign in |
  | 36 | short | `restartWorld()` |

  All 36 are the **blocking drive** (the exit criterion). **Soak drive:** S1–S5, named
  `food-and-drink.soak.dirty.wire.test.ts`, run by the soak lane after merge.
- **The walk** (`e2e/tests/food-and-drink-walk.spec.ts`) runs once at code-complete: order at the bar and taste;
  sit on the lounge floor, watch Stew bring a pizza, eat a slice as a meal with the stop control; `look` in
  the kitchen; sign out and in beside a second window.
- **Gates:** the list under *Convention conformance*; ceilings this build is allowed to move — `lint:producers`
  (down to 0), `lint:lib-statics` (down), `lint:characterization`'s seat list (+1, with D64's audit; the owner
  confirms), `lint:wire-content` (the drive names lounge and Market Street content; a rise is the owner's to
  confirm, as front-page's D76 was). Nothing else may rise.
- ⚠ `pnpm test` runs at code-complete and at `/finalize`, never between.

## Risks & opens

1. **Every dish changes at once (D5).** The census is the control; if the bar's lines read worse to a person after
   W2, the fix is in material rows' taste amounts, not in the rule.
2. **Kinetics on pools is new ground** (D13) inside `Thermal.ts`, the largest reconcile in the tree. If the pool
   walk cannot be made to share the solid's integrator cleanly, the fallback is to advance pools **only at the mint
   and when a `heat` step completes** (no after-the-mint drift for pots), which still passes steps 6–8 if step 8's
   *hour* is a second `heat`. That fallback is a re-plan of W4 in place, recorded, not a silent cut.
3. **`CraftingLogic.ts` grows again** (C6). W2's `stampBatch` removes four copies before W6 and W8 add arms.
4. **The amounts rule and the pin** (D7): if no single `referenceMgPerKg` per route keeps `basal-pin.test` green
   across the shipped foods, the reference dish is the stew and outliers are row errors to fix, listed in the wave.
5. **`lint:mixin-clusters` may split `EatingMixin`** — then cut `MealingMixin` onto `Character` (see *Host
   placement*); it moves members, not behavior.
6. **Probe-dependent designs:** D69 (`get … from` a whole), D45 (the oven's class), D47 (`replaceableBy`), D65 (a floor
   that sheds soil), N2's catalogue. Each has a stated fallback; a probe that finds neither works stops W0 and
   re-plans the wave.
7. **Stew and two seats.** `reconcileSeats` lends both duties; if the deliberation beat cannot rank two `work`
   duties on one body as D44 assumes, `caters` yields explicitly while `tidies` has due work (one `Commons.past()`
   read), which is the same rule written in the brain.
8. **Content volume.** W10–W13 are about 35 crops and 45 recipes. `lint:row-repeats` and the 25-a-folder rule shape
   them; kinds carry what repeats.
9. **Not verified this cycle** (see the report): that dirty-reach dosing and boiling are driven today; the exact
   line Stew gets from `eat`; `BulkableLogic.transfer`'s maker rule on a top-up; `AromaCatalogue`'s ability to hold
   a second kind; the arcana oven; the survey's shape table (a shallow fold — W1 re-derives through
   `effectiveRows`); whether `settleSale` accepts a zero charge (avoided by leaving pizza unpriced).
10. **Stop and ask, do not guess:** any transcript line that cannot ship word for word; any ceiling that would rise
    other than the two named.

## Deferred seams

| deferred | attach point | leaves as |
|---|---|---|
| real parents' taste loci | `Organism.bodyHeritage()` (one seam after D52) | lineage-slate § *The demo* |
| an allergy that harms; lactase, alcohol flush | a locus on the palate's `Inheritance` | apiculture-slate § *The allergy seam* |
| a cook reading a regular's plate | `finish-plate`'s params | the slate, Part 6 *NPCs* |
| what a pie means, ordering one, rooms composed by pie, screen and game | `caters`' `nextDish(dishes, room)` | lounge-slate § *The room as an arrangement* |
| tastes as rows; `SugarLoaf` on `PortionedMixin`; a cooking logic singleton | C6 | api-normalization-slate Part 8 |
| the pie that shifts with the room; Stew's battery and wear; the TV; the first-waking line | — | lounge-slate; mind-slate § M6; screens-and-channels-slate |
| foraging: the wild rows, and the shape a biome would state them in | nothing: no biome states what grows on it (W10b looked), so there was no shape to fill | hunting-slate |
| other cultures' foodways | `foodways:` | culture-slate |
| a shop window or an altar arranged | `place-setting` rows | no slate needed: rows |

## Critical files

Read first, in this order: the requirements; this plan's *Product gaps* with the owner's rulings;
`S/platform/idea/api/CraftingLogic.ts` (`:729–760, 960–1076, 1461–1545, 1724–2260, 2336–2520, 2818–2960, 3271–3418`);
`S/lib/material/{Composition,Kinetics,Freshness}.ts`; `S/lib/bulk/Bulkable.ts:153–245`;
`S/lib/metabolism/{Eating,Palate,BlendLabel,Metabolic}.ts` (`Metabolic.ts:397–415, 1795–1880, 2017–2070`);
`S/platform/idea/modalities/{Taste,Smell}Modality.ts`; `S/platform/thing/Provision.ts`; `S/lib/thermal/ThermalDose.ts`;
`S/lib/craft/{Recipe,Cuttable,ManualBuild}.ts`; `C/trade-dairying/src/thing/Wheel.ts`; `S/lib/husbandry/{Bonded,OfferEngagement}.ts`;
`S/api/scheduler.ts`, `S/lib/activity/Engaged.ts`, `S/lib/character/Posed.ts`, `S/platform/idea/api/LocomotionLogic.ts:780–810`;
`S/lib/npc/NPC.ts:470–600, 1000–1090`; `S/lib/behavior/{tidies,fends,frequents}.ts`; `S/lib/commerce/Menu.ts`;
`S/lib/character/{Persona,Character}.ts`; `S/lib/belief/BeliefStore.ts:640–700`; `S/lib/persistence/PersistenceSlice.ts`;
`S/world/lounge/**`; `C/panterasbox-lounge/content/world/lounge/**`; `packages/server/scripts/{pack-roots,check-bills,check-reachability}.ts`.
Docs: crafting.md (§ *Craft-resolve*, § *The manual build*, § *The cooking branch*), spoilage.md (§ *Doneness*,
§ *Kinetics*, § *The collision, decided*), metabolism.md, activity.md, culture.md, narrative.md, employment.md § *The
call*, sanitation.md § *The keepers*, persistence.md § *Who keeps what*, lint-family.md § *census, then ratchet*.

## Drive record

⭐ **The standing record is the last one, *After the cleanup batch*: 36 of 36.** Before it, two full runs from `reset:db`, 2026-12-28, on a quiet box (load 2):

| run | commit | green | red | wall |
|---|---|---|---|---|
| 1 | `63013d5591` | 33 | 18, 22, 35 | 65 minutes, 3 of them the boot |
| 2 | `379d9a0255` | **35** | 4 | 67 minutes |

- **22, the game's.** Six flatbreads running were *delicious* six times to somebody born adoring bread: what too much takes off came off a liking that stood past the top of its
  scale. It comes off *delicious* now (`Palate.dishTerms`), with a test. Two of six people measured were so born.
- **18, the script's.** A baker's chatter was read as the end of the kneading.
- **35, the script's.** *You slept badly — in a soiled bed*: the bed was cleaned hours before it was lain in, and not again before the return, which is when the night is told. The hall's
  staff may sleep in it meanwhile (not seen, inferred). It is cleaned at both now, with the floor, and the step says so if it is not.
- **4, the script's.** The two stews are the same to the last digit (makeup read off a pair of them); the first had cooled past *scalding* while the second cooked. Run 1 tasted both a little
  sooner. Both now stand three hours and are read as cold as the room. Run alone on the world run 2 left, the old step was red again, for a second reason: `cook` took another
  step's potatoes for its roots. They are put away first. Green alone, twice, as it now stands.

What run 2 saw, step by step, and the seconds each took:

| # | s | seen |
|---|---|---|
| 1 | 31 | five drinks, five readings: an old fashioned *clearly sweet, faintly bitter, and burning on the way down*, a pint *clearly bitter* |
| 2 | 127 | *swollen, water-dark barley* · *a warm, rooty mat of chitted barley* · *You plate up malt.* · *a sweet amber wort* · *a foamy amber ale* |
| 3 | 89 | *You plate up simple syrup.*, then a daiquiri strained out of it, *clearly sour, clearly sweet*, the bottle lower by what went in |
| 4 | 67 | ⛔ **red in the run**: by hand *faintly sweet and faintly umami*, in one act *faintly sweet, faintly umami, and scalding* |
| 5 | 18 | plain *faintly salty and faintly sweet*, with honey *strongly sweet and faintly salty* |
| 6 | 76 | boiled *It smells faintly of cooked meat*, seared *It smells clearly of roast meat* |
| 7 | 11 | *strongly bitter, clearly burnt … It is revolting*, and the look says burnt |
| 8 | 30 | after a minute *faintly bitter, barely sweet*, after an hour *clearly sweet, barely bitter* |
| 9 | 21 | *You cook a red pizza with olives and mushrooms.* · *A pizza doesn't take cobblestones.* · *There are no anchovies in reach.* · *A pizza takes up to three toppings.* |
| 10 | 25 | *You cut the pizza into eight slices.* · *You pull the loaf apart into eight ragged slices.* · *It's already in slices.* · *You take a wedge of cheese.* |
| 11 | 27 | salty 0 · 2 · 3 · 4 · 4 · 4 of five, and at the last *You do not like it.* |
| 12 | 13 | the pizza names the tomato that was in the sauce |
| 13 | 15 | potatoes *clearly salty*; *green-gold olive oil* still in the pail |
| 14 | 8 | pickles *clearly sour, clearly salty … It is delicious.*; the fresh one *It smells strongly of rot. It is revolting.* |
| 15 | 15 | packed: no sour. Third day and seventh *clearly sour* |
| 16 | 68 | *a batch of ice cream* beside salted ice, *thick, pale sweet cream* beside plain; left out, cream again; milk froze and is *white milk* |
| 17 | 14 | the heat word 3 of five, after a month 2 |
| 18 | 82 | *You've heard of Lean Loaf, but you've never made one*, then *You've worked out how to bake Lean Loaf*, then in one act |
| 19 | 62 | two newcomers, liked 0 to 4, did not agree; no page says so |
| 20 | 23 | a childhood is worth 0.30 to Tolla and 0.18 to a Terminus-raised player; nothing said why |
| 21 | 211 | the cheese 0.86 → 0.91; a dish finished alone counts 1, in company 2 |
| 22 | 64 | 4 4 4 4 3 3, and 4 the next day |
| 23 | 153 | Wren had the pint at 3 z, and paid it, and passed over the paloma marked dear |
| 24 | 313 | a meal of 283 s, three things said in it, two lines to the room; *stand*, *cancel*, *--quick*, *You eat three olives with your fingers.* |
| 25 | 5 | *You hurry a mouthful of the hearty stew, and it burns your tongue.* · *Your tongue is too sore to taste much.* |
| 26 | 294 | food 38.74 and 38.74, water 52.30 and 52.30 |
| 27 | 39 | *You lay four places for tea. You're two cups short.* · *The table is already laid.* · *The plated dish isn't clean.* |
| 28 | 31 | salmonella on the platter; one of the other two: *You have salmonellosis.* |
| 29 | 70 | all seven answers: *takes a mouthful* · *shakes their head* · *doesn't take it* · *is too full* · *can't eat right now* · *I have no use for it* · the cat's |
| 30 | 21 | said, read, refused from the next room, taken back; the seventeenth: *You've named sixteen already.* |
| 31 | 387 | *You buy a goatskin waterskin for 3 zorkmids.*; foul water ill, boiled not; 57.3 on water, 61.9 on salted broth |
| 32 | 289 | a white pizza to one room, a red to the other, none to the empty one; no flour, no pie; flour, a pie |
| 33 | 134 | *A narrow kitchen, white tile to the shoulder…* at five and at nine; the back door is barred |
| 34 | 279 | both rooms, night and morning, word for word; *You settle in with a slice of red pizza.* |
| 35 | 101 | *You slept all right.* on the cushions, *You slept well.* in a clean bed. ⏸ Its dozing-off and waking lines are the skipped test: sweep-2 |
| 36 | 206 | pie, stew, pickle, cheese, diet and table read the same before and after; nobody mid-meal |

**The run that must fail** (`FOOD_B2=1`, on the world run 2 left, 64 minutes): 36 of 36 steps red, and 171 of the 175 places that check a line failed. The four not reached were step
32's, for on a world that old no pie came at all; run alone on a fresh one, all four failed. No step is blind. Everything else each step asserts held in it, step 4 as it now stands among them.
The assertions that are no line:
- **Illness** (28, 31): one pattern reads both bodies in 31, and catches the one who drank foul water and not the one who boiled it.
- **Liking** (19–23): the numbers were shifted by nine and each comparison failed; 22 failed of itself in run 1, on a real defect.
- **Mass and measure** (3, 9, 13, 24, 26, 31): the amount read was shifted, and each failed.
- **Ownership** (32): *Owned by* is caught in a sentence of its own, and it is what other looks in the same log do say (*Owned by a human.*).

**How to run it.** `pnpm --filter @saxonberg/server reset:db`, then
`WIRE_PORT=2013 WIRE_BOOT=1 WIRE_KEEP_WORLD=1 WIRE_BOOT_TIMEOUT=2400000 pnpm wire food-and-drink.dirty > <log> 2>&1`. A boot is 3 to 14 minutes and the run
about 70 on a quiet box (load under 5); at load 20 a jump of a game day is over ten minutes. One step again on the world it leaves:
`WIRE_PORT=2013 WIRE_REUSE=1 WIRE_KEEP_WORLD=1 WIRE_KEEP_LITTER=1 pnpm wire food-and-drink.dirty -t '^.*step 23 '` (without `WIRE_KEEP_LITTER` each run
begins and ends with minutes of clearing away characters). Every line typed and read is in the log after `[food]`. `FOOD_B2=1` on the same command
is the run that must fail every line of every step.

**What costs over a minute, and why:** 21, 24, 26 and 34 eat real meals (four to five minutes each, the dial's own); 16, 22, 23, 26, 28, 31, 33, 34 and 35 move the
clock hours or a day; 2 mills by hand and rests between; 19 seats two newcomers and restocks the bar for each; 32 waits for Stew to bake.

**What the file's header does not say:**
- ⚠ The founder is a body. Jumped clock starves it, and a command it sends as it dies is never answered: that was every *no dispatch-response* here. Use the file's `jump` and
  `untilHour`, which feed it, never `advanceWorldClock`.
- A prompt's id is `prompt.promptId`; read wrong, a question looks like a hang. A dismissal arrives as a prompt too.
- `fundedAccount` leaves the founder standing at the bank. An `eval` on a body answers only from ground its reader holds, so each step begins in the hall.
- An act's last line comes after `awaitActivity`; `say` waits for it.
- A founder may shift things (`aside`) and may not do away with them. A dish handed over full is not *used* unless its data says `soiled: true`.
- Bare `look` shows whatever is in focus, and `look here` the room. A pail of water does not lend `wash`, though its help names a pail; a butt, a basin and a shore do.
- The bar's regulars have no money on the first evenings, so step 23 goes to the first evening somebody can pay. A world many game days old has tired, thirsty and dead staff: 23
  and 32 want a fresh one.

**Settled on a quiet world.** `heat pot` with no fire lit is refused (*There's no fire here hot enough to work a cook pot in.*), on a clean boot, in the cookhouse. `job complete`
never hung: 24 of them, the slowest 3.5 s. The one that did was in a soak whose founder went days unfed.

**What the drive found, and what was done** (each with a test): `2bd301a28c` a burnt dish looks it, a stew takes wine, a pot is told what went in · `332a31c268` tomatoes, potatoes,
*Fried potatoes don't*, R26's counts, a jug its milk froze in is not empty · `b5289c8ea8` a melt banks by time · `974daa0f4d` a thing lifted off the fire unread had never been
on it (boiled river water still made you ill), a block in a jug thaws when the jug is looked at, *too full to eat the hearty stew* and not *a bowl* · `37ff35e6cc` people are born
liking a dish or not: five newcomers in a row had read the tasting flight in the same four words.

⛔ **For the owner to read, not changed:** a stranger reads *Stew walks in from the north. Steward 6 sets a red pizza down …*, two names for one body in two lines. (The
drive's other three are done, `13efd3f10e`: milk is *white milk* and no food's looks state a temperature; a malt sack is *a malt sack*; a pot being filled reads *It holds water,
root vegetables, stew meat and red wine.*)

### After wearables' merge (2026-12-28, `daa33e5f10`, one world from `reset:db`)

**Fourteen steps of fourteen**, in 56 minutes with the boot: the ones the merge or D52 touches (§ *Master merged*), and 4, which was red in run 2. ⚠ The other twenty-two were not run on the merged tree.

| # | s | seen, where it differs from run 2 |
|---|---|---|
| 4 | 78 | by hand and in one act, the same words, both as cold as the room |
| 9 | 40 | the same |
| 19 | 50 | the first two newcomers disagreed: 3 3 4 4 and 2 3 3 4 |
| 20 | 19 | a childhood is worth 0.30 to Tolla and 0.15 to a Terminus-raised player; without it the player would like the cheese better than she does (0.64, 0.54) |
| 21 | 229 | the cheese 0.72 → 0.91; a dish finished alone counts 1, in company 2 |
| 22 | 45 | 3 4 3 3 2 2, and 4 the next day |
| 23 | 198 | Wren would like a manhattan, marked dear, and had the glass of red at 3 z |
| 24 | 306 | a meal of 282 s |
| 27 · 30 · 34 · 35 | 49 · 22 · 290 · 99 | the same |
| 31 | 1063 | 57.3 on water, 62.4 on salted broth. ⚠ Near three times run 2's 387 s, in its clock jumps. Profiled in the next step's: residents' bodies settling their heat and breath (what they wear is 18 in a hundred of it); tastes are 0.01 and feet 0.13 |
| 36 | restart and all | pie, stew, pickle, cheese, diet and table read the same before and after |

### After the cleanup batch (2026-12-28, `42cf274e61..f4fa3b9e48`)

⭐ **All 36 steps, and two beside them, green at or after `f4fa3b9e48`.** Thirty-six of the 38 in one run from `reset:db`, 88 minutes with the boot (5½); the two red ones after it, on
the same world restarted by step 36. Nothing rests on an earlier run. The range touches 26 of the 36; the ten it does not (13 minutes together) were run with them, so that one record stands.

- **23, the script's.** The regular came in tired from the clock's jumps, yawned, and went home to bed before she was rested. They set out rested now.
- **33, the game's**: *It is dark, and cold.* The kitchen's mana oven had been put out, and bad air is the only thing that puts out a heat nobody douses, though this one draws none. It
  says so now (`drawsAir()`). What had spoiled the kitchen's air was not seen; a trough of leavened dough gives off 5,000 L a game day while it works. The step's new line was also mine to
  mend: a loaf goes in the bin by `dispose … in bin`, not by `put`.
- **`lint:shopfronts`** found that the waterskin's rail was no place the Grocer trades, so nobody could have bought one there.

| # | touched | s | what of the range it reads, or why none |
|---|---|---|---|
| 1 | yes | 61 | the glass goes down by `put`; which card pays (`reachableCredential`). New: a lent card |
| 2 | no | 175 | a trough, a pot and a floor say *empty* through a new hook; what the step reads (the barley, the wort, the ale) did not move |
| 3 | no | 83 | the pot's *empty* line only; the syrup goes in as before |
| 4 | yes | 81 | the pot, the stew's heat on `look`, the wine poured in |
| 5 | yes | 20 | the pinch stirs itself in (`Pinch`) |
| 6 | no | 83 | a sear and a boil by the fire's own rule; the butcher is not in the range |
| 7 | yes | 12 | a burnt dish's look line is said by what holds the food, not by heat |
| 8 | yes | 25 | `Thermal` lost what it knew of food; the onions are read as they cook |
| 9 | yes | 37 | the list slot splits at a comma with no space. New: `with olives,mushrooms` |
| 10 | no | 28 | cutting and carrying off a portion; `MadeFrom`'s gate moved for a freezing thing, not for a portion |
| 11 | yes | 32 | the pinch, by the pinch, the measure and the weight, and several at once |
| 12 | no | 20 | a sauce's parts in a pie; crafting's one change is a name |
| 13 | no | 18 | the oil and the pans; nothing it reads moved |
| 14 | no | 10 | a pickle's clock; not in the range |
| 15 | no | 31 | a crock's clock; not in the range |
| 16 | yes | 76 | what a frozen food keeps, and what a melt gives back, moved to `FrozenFood` |
| 17 | no | 23 | the same pinch as 5 and 11, and the palate's heat, which did not move |
| 18 | yes | 91 | a dough trough answers for its own contents |
| 19 | yes | 50 | which card pays, and the palate without its collection |
| 20 | yes | 19 | the palate's childhood is read off the row |
| 21 | yes | 217 | what is learned is a word in memory now |
| 22 | yes | 447 | the same |
| 23 | yes | 440 ⛔, then 140 | `Patron`, their own card, and the glass on the bar by `put` (R28, R29) |
| 24 | yes | 338 | a meal's own files, and the look of hot food |
| 25 | yes | 17 | scalding is the tongue's answer. New: *It is too hot to eat in a hurry.* and *It has gone cold.*, and neither between |
| 26 | no | 291 | the fill of a meal; the range changed only how long an empty body lasts |
| 27 | yes | 41 | a list of pieces, read through the binder |
| 28 | yes | 79 | germs from hands to food moved to `Contaminable`; `Hygiene` is master's again |
| 29 | yes | 82 | an NPC's answer to food held out stays on `NPC` while the rest left it |
| 30 | yes | 23 | a diet's word is looked for in memory |
| 31 | yes | 200 | the waterskin has a rail of its own, and which card pays |
| 32 | yes | 277 | Stew's turn has the staff's pie in it now |
| 33 | yes | 115 ⛔, then 242 | the bin is a `KitchenBin`. New: it takes a loaf |
| 34 | yes | 304 | the floor is a `CushionedFloor`, and `sit` asks it what to say |
| 35 | yes | 176 | the same floor, slept on |
| 36 | yes | 819 | what a restart keeps of Tolla (R27) |

**Added**, each seen live:

| where | seen |
|---|---|
| 1, another's card | the patron's own card, lent to somebody with nothing: `order pint` · *That's ⊙3.00 — you have ⊙0.00.*, no pint, and the patron buys another after |
| 9, no space | `cook pizza with olives,mushrooms` · *You cook a red pizza with olives and mushrooms.* |
| 23, the glass | *a quiet attuned-born bartender is served a wine glass.* · *… drinks from a wine glass.* · *Wren Harrowtide puts a wine glass on the bar.*; 3 z off her own account |
| beside 23, Dave (88 s) | no bartender with hours today, Stew on shift: `order pint` · *Dave the Barkeep sets aside what they were doing and comes over. a pint glass is set down in front of you.*; his own seat back after |
| 25, heat in words | 352 K *It is too hot to eat in a hurry.* · 275 K *It has gone cold.* · 310 K neither |
| beside 32, the staff's pie (52 s) | on the prep counter, nobody's, no second beside it, three slices left by the time it was looked for: *Bev Castellane arrives. a brisk, warm human bartender eats a slice of red pizza with their fingers.* |
| 33, the bin | `dispose loaf in bin` · *You throw a loaf of bread on a bin. It will rot down for the field.* |

**The run that must fail** (`FOOD_B2=1`, two of them, 25 minutes): 1, 9, 23, 25, 33 and the two beside them, seven of seven red, and every added line failed. ⚠ The glass and the staff's pie
wanted the fresh world: on the drive's own, at its seventh game day, the regular came in and never sat, and no pie came in a day and a half of jumps. That a much-jumped world goes quiet is
the soak's to find out (`review-state.md`).

**The browser walk**, stations a, b and c (the bar, eating, the offer), on a fresh world with the oven's fix: green, 4.8 minutes. A pizza Stew has just set down reads *It is too hot to eat in a
hurry.* on the screen. Stations d to g were not run: the range reaches them only in lines the drive reads.

**The `look` that went unanswered for 30 seconds** in the last agent's run was load, not a stall. The last clock jump in that server's log reads *settled in 243033 ms — NOT quiet at the
timeout; the backlog is still draining*, at a load of 24; the look was typed into the backlog, and the same log goes on after it. In this run some thirty jumps settled in half a second to two
minutes and every line typed was answered.

### After the food moved to its own pack (2026-12-29, `494a690958` on; one world a run, port 2013, each from `reset:db` unless said)

| run | commit | start | result | what the red was |
|---|---|---|---|---|
| the food drive | `494a690958` | 15:50, 57 min | 21 green, 16 red, D67's skipped | 13: a path the cuisine move renamed, in the script · 23: ran past its fifteen minutes; the fourteen after it only because the founder's session was still waiting on it |
| the food drive, those 16 | `4ff7d07e2d` | 17:15, 53 min | **16 of 16** | |
| six files that read moved rows (`rows4`) | `4ff7d07e2d` | 18:08, 35 min | 19 red | judged one by one below |
| rubber, whole | `4ff7d07e2d` | 18:43, 36 min | 9 green, 6 red, 6 skipped | 4 and 11: the tapper fell asleep and dropped the thermometer · 12's milling, 15, 16, 17: red on master too |
| rubber, whole | `b3ef28b44f` + the script's fix (`2295ae90c1`) | 22:28, 27 min | 15 green, 6 red | **4, 12's purchase, 21 and 23 green.** 12's milling, 15, 16, 17: master's. 11 and 5: the weather's (below) |
| `vocabularies-to-rows`, the nose and the tongue, on that world | `b3ef28b44f` | 22:55, 14 min | 20 green, 8 red | 1, 4, 33: `smell` broke; fixed in `eda7e87e79`. The rest below |
| the browser walk, all seven stations | `2295ae90c1` | 23:19, 10 min with the boot | **green**, 6 of 6 tests (b and c are one) | |
| `vocabularies-to-rows`, the world and the tongue, on the walk's world | `2295ae90c1` | 23:29, 1 min | 16 green, 1 red | 1, 4 and 33 are green, and 20-21; 23 is the lye flask's stopper |
| the food drive, the eight steps the night's two fixes go through (1, 3, 4, 7, 11, 24, 28, 31) | `414df8d8d7` | 01:09, 20 min with the boot | **8 of 8** | |

**`smell` answered *Something went wrong there*.** Wherever a rope lay within two rooms: the reading holds the world still and weighs everything in it, and a rope works out its weight as it is weighed and
announced the change, which a test world refuses. Both halves are on master unchanged, so master's `smell` breaks there too; on the live world it is a warning in the log and the player gets their answer.
Beside it was one of ours: a food in the room answers a nose with all it knows, so its doneness and its germs were billed during the reading, for heat the reading had not taken. A loaf in an oven
lost the minutes before anybody smelled the room. `eda7e87e79`, two tests, both red on the old code.

**The other reds, each judged:**

| red | whose | how it is known |
|---|---|---|
| `nutrition-fitness`, 9 steps | master's | the same nine, with the same words, in soak's run of master (`baseline-nutrition-1225.out`): the law refuses the drive's settings, so its season never runs |
| `nutrition-fitness-content` 6, *no-fuel* | the script's | a forge's bed is empty until it is stoked, and `fire.dirty` asserts that very refusal. Read from the code and that drive; no master run |
| `nutrition-fitness-content` 13, *You don't see any 'me:i:white'* | the script's | seen again by hand: an orange in one hand, the wholemeal in the other, then *Your hands are full — you set a white loaf down.* The loaf is bought, and is on the floor. Shipped before this build |
| `row-folders` 5, *I don't understand 'smile'* | the script's | an emote is `;smile`; a bare word has not been one since the species build |
| `vocabularies-to-rows` 23, the lye | the script's | the flask has had a stopper since `73ba4d4dd2`, on master: *You'd have to open a flask of lye first.* |
| the same, 6 · 9 · 11 | the script's | fifty kilos of barley, a hearth and a corpse are not held any more; they are set down, and `me:i:…` finds nothing. Seen by hand for the hearth and the corpse. Alone in the hand the barley smells of grain (119 OU) |
| the same, 20-21, red once in two runs | ours, and as designed | a pinch of salt in a bowl of water read *very little*. Tastes are born on a bell curve now, and about one tongue in fifty misses that pinch; the old flat spread never did. Computed, not seen a second time |
| rubber 11 | the weather's | *It has gone too warm*: 301 K with the stove lit, and the sun took it past 309 in the next hour. The run before it tapped at 303 |
| rubber 5 | the script's | the rain is pinned over the square alone, and the roof terrace has its own sky, which was clear |

### The week in the lounge (S1 and S5, seven game days, 2026-12-29 23:31, `1b17ddf7b9`, 64 minutes with the boot)

`WIRE_SOAK=1 FOOD_SOAK_MONTH_DAYS=7`, a fresh world, S4 left out. S1's five judgments green; S5's red, and seven days cannot make it green (below). Read at the end of each day.
Kitchen lines are what is good, *kitchen/bar*: litres for flour, levain, salt and oil, pieces for the rest.

| day | pie standing | flour | levain | salt | oil | cheese | tomato | basil | garlic | oregano | olives | ordered (zorkmids) | took | balance, z | highballs clean/dirty | refused the patron |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | red with olives, 7 left | 2.5/7 | 0.38/0.4 | 0.45/0.46 | 0.45/1 | 1/2 | 1/12 | 2/4 | 3/3 | 4/4 | 14/48 | ale 30, gin 20, lime 4 | 13 | 47.30 | 10/2 | nothing |
| 2 | white, 7 | 2.5/7 | 0.38/0.4 | 0.45/0.46 | 0.42/1 | 1/2 | 1/12 | 0/0 | 3/3 | 3/4 | 14/48 | gin 10, ale 30, tonic 2, coffee 6, lime 2, tequila 10, red wine 5 | 13 | 12.82 | 10/2 | nothing |
| 3 | came, and was gone by evening | 2.5/7 | 0.38/0.4 | 0.45/0.46 | 0.42/1 | 1/2 | 1/12 | 0/0 | 3/3 | 3/4 | 14/48 | nothing | 13 | 12.32 | 10/2 | nothing |
| 4 | white, 7 | 2.5/7 | 0.38/0.4 | 0.45/0.46 | 0.40/1 | 0/2 | 7/6 | 0/0 | 3/3 | 2/4 | 14/48 | nothing | 13 | 6.83 | 10/2 | nothing |
| 5 | came, and was gone by evening | 2.5/7 | 0.38/0.4 | 0.45/0.46 | 0.40/1 | 0/2 | 7/12 | 0/4 | 3/3 | 2/4 | 14/48 | tomato 1, basil 1 | 10 | 3.88 | 11/1 | a glass of red: *Something went wrong there* |
| 6 | red, 7 | 1.5/7 | 0.36/0.4 | 0.45/0.46 | 0.38/1 | 1/1 | 6/12 | 0/0 | 3/3 | 2/4 | 14/48 | coffee 6 | 10 | 4.98 | 10/2 | the same |
| 7 | came, and was gone by evening | 1.5/7 | 0.36/0.4 | 0.45/0.46 | 0.38/1 | 1/1 | 0/6 | 0/4 | 3/3 | 2/4 | 14/48 | lime 2, basil 1 | 10 | 5.08 | 10/2 | the same |

- **Pies keep coming**: one every day, seven of seven. Garlic and oregano last the week; basil is what turns, in a day or two, and a white pizza comes while there is none.
- **Glasses do not pile up**: ten or eleven of twelve highballs clean every evening. Two vessels stood empty in the kitchen all week. The restroom was clean every day.
- ⛔ **The bar runs down**: 113 z at the start, 5 at the end. It took 82, and paid out 130 on orders and the rest in what else it owes. From day 3 it orders almost nothing. Its money is the owner's.
- **The glass of red** broke on the fifth: four pours of 0.15 L leave a 0.75 L bottle a hair under the last one, the order found the wine and the pour refused it, on that bottle for ever. Nobody was charged. Master has
  the same two lines. `BulkableLogic.computeApplied` pours the last glass now, with a test red on the old code; seen live on the week's own world, started again: six glasses of red running, past the end of a bottle.
- **S5** asks a month's change of the chili's word, and a week of it left the word where it was (*hot enough to make your eyes water*). The cheese went 0.75 → 1.00, and what the eater was raised on faded by 0.001. The month is the soak lane's.

### The browser walk (2026-12-28)

`e2e/tests/food-and-drink-walk.spec.ts`, a real Chromium on the real client, a fresh world: **seven stations of seven** (a the bar · b the lounge · c the second window · d the
cookhouse · e a laid table and a diet · f the three cards · g out and in again), 6.4 minutes in one run once the world was up (3 to 5 minutes). How to run it is in its header; `FOOD_SHOTS=<dir>` saves
every state at 1600×1000, 1280×720 and 390×844.

**Found and fixed**, each with a test:
- ⛔ **Food held out could not be answered.** The question carried the OFFERER's command bar, so the other person's client had no bar to show it in: only a card, off the bottom of
  the screen, for thirty seconds. It also carried the words the offerer typed. The wire drive reads the frame and could not see it. A question another person's command puts to
  somebody is now their own bar's (`PromptLogic.ownCommand`).
- `cancel` at a meal said two lines, the approved one and *You cancel what you were doing.* (`Engagement.saysItsEnd`).
- On a phone the answer's button ran off the edge (`CommandBar`, the chip's words give way first).

⛔ **A product gap: there is no activity line.** Requirements § *The screen* and D51 rest on *the shipped activity line with its stop control*. The client has none: the server sends
`engagement-started` and nothing in `packages/client` reads it. While a person eats, nothing on their screen says so or how to stop, so station b stops the meal with a typed `cancel`
and there is no control for it to press. It would serve every timed act, not only a meal.

**A product gap:** the card says a pizza's slices and never whether it is hot (§ *The screen*: *whether it is hot, in words*). No shipped line says it of a thing looked at. Proposed: *It is
too hot to eat in a hurry.* over the scalding line, *It has gone cold.* under the stone-cold one, nothing between.

**Seen, not changed** (shipped before this build unless marked): a room's look never says there is a pizza on the table, only *a low brass table* · a dish's card offers `cut` and not `eat` ·
a bowl of stew and a loaf read *Nutrition: water 353200mg, carb 11900mg …* · a drink reads its verdict twice, the drink's and the glass's, and is called *a coupe* · *Your hands are full — you
set a tasting board down. a tasting board is set down in front of you.* · the bar's menu states no price · whoever is offered food reads the line and then the same words in the question
(ours) · *You eat a thick brown stew of roots and meat with red wine with your fingers.* (ours) · a pizza with olives looks like one without (ours) · a dough trough holds *… dregs, sealed* ·
two or three bowls in a *which target?* are all *a bowl* · a blank line too many after a description written as a block.

**The 26 bar lines, first census against the last** (`before`, `after-review-3`; the drive's fixes moved neither: its taster is asked about a food and not a dish, and has never had too much of one). On the tongue:

| drink | first census | last | liking |
|---|---|---|---|
| Martini | barely bitter, barely sour | barely bitter, barely sour, burning on the way down | 0.76 → 0.79 |
| Gin & tonic | clearly sweet, faintly bitter | clearly sweet, faintly bitter, faintly fizzy | 0.70 → 0.79 |
| Negroni | strongly bitter, clearly sweet, faintly sour | strongly bitter, clearly sweet, faintly sour, warming (nose: faintly of herbs) | 0.72 → 0.82 |
| Tom Collins | clearly sour, clearly sweet | clearly sour, clearly sweet, faintly fizzy | 0.93 → 0.98 |
| Gimlet | clearly sweet, strongly sour | clearly sweet, strongly sour, warming | 0.78 → 0.79 |
| Vodka soda | barely salty | fizzy | 1.00 → 0.91 |
| Moscow mule | clearly sweet, clearly sour | clearly sweet, clearly sour, faintly fizzy | 1.00 → 1.00 |
| Cosmopolitan | strongly sour, clearly sweet, barely bitter | strongly sour, clearly sweet, warming | 0.90 → 0.90 |
| Screwdriver | clearly sweet, clearly sour | the same | 0.99 → 1.00 |
| Old fashioned | clearly sweet, faintly bitter | clearly sweet, faintly bitter, warming | 0.73 → 0.78 |
| Whiskey sour | strongly sour, clearly sweet | strongly sour, clearly sweet, warming | 0.91 → 0.96 |
| Manhattan | clearly sweet, faintly bitter, faintly sour | clearly sweet, faintly bitter, faintly sour, burning on the way down | 0.85 → 0.89 |
| Whiskey ginger | clearly sweet | clearly sweet, faintly fizzy | 1.00 → 1.00 |
| Daiquiri | strongly sour, clearly sweet | strongly sour, clearly sweet, warming | 0.82 → 0.83 |
| Mojito | strongly sour, faintly sweet | strongly sour, faintly sweet, faintly fizzy, faintly cool | 0.79 → 0.86 |
| Dark & stormy | clearly sweet | clearly sweet, faintly fizzy | 0.98 → 1.00 |
| Cuba libre | clearly sweet, faintly bitter, barely sour | clearly sweet, barely bitter, barely sour, faintly fizzy | 0.95 → 0.99 |
| Margarita | strongly sour, clearly sweet, barely bitter | strongly sour, clearly sweet, warming | 0.80 → 0.79 |
| Paloma | clearly sweet, clearly sour, faintly bitter | clearly sweet, clearly sour, faintly fizzy | 0.90 → 0.96 |
| Aperol spritz | strongly bitter, faintly sweet, faintly sour | strongly bitter, faintly sweet, faintly sour, fizzy | 0.67 → 0.81 |
| Coffee | strongly bitter, faintly sour | the same | 0.06 → 0.06 |
| Pint | clearly bitter, barely sweet, barely sour | the same | 0.26 → 0.27 |
| Glass of red | clearly sour, barely bitter | clearly sour, faintly dry, warming | 0.72 → 0.75 |
| Glass of white | clearly sour, barely bitter | clearly sour, barely bitter, warming | 0.72 → 0.77 |
| Glass of sparkling | clearly sour, barely bitter | clearly sour, fizzy, warming | 0.72 → 0.83 |
| Soft drink | clearly sweet, faintly bitter, barely sour | clearly sweet, faintly bitter, fizzy | 0.83 → 0.90 |


*(appended at build time)* — the blocking drive's output step by step, what each found, the flavor census's
before/after for the 26 bar lines, and the soak drive's name for the lane (`food-and-drink.soak.dirty.wire.test.ts`).

### After master came in with sweep-2 (2026-12-30, `b0a284808a` on; port 2013, each world from `reset:db`)

| run | commit | start | result | what the red was |
|---|---|---|---|---|
| the food drive, whole | `9d7ea55a5b` | 13:37, 112 min with the boot, a sibling's benches beside it (load 13) | **34 green, 3 red**, D67's skipped | 13, 23, *beside 32*: below |
| those three, 13 five times over | the same code | 15:34, 19 min with the boot | **7 of 7** | |

- **13, one tongue's.** *clearly sweet, faintly bitter, scalding, and faintly rich*: a mouth names four things at most, and that one named richness where the others name salt. Five more tongues all said *salty*.
- **23 and *beside 32*, cause not seen.** A bar hand asked for a beat did nothing, eight and twelve times running, and said nothing. Both pass on a fresh world, and *beside 32* again after steps 21 and 22 on one world.
  Inferred, not seen: a pressing need comes before any other want, and the need for the restroom is the one a hand never says. The steps fed, watered and rested their hand and never saw to that; they do now, and log what presses
  if a beat is ever silent again.
- **23, the script's too.** Its loop ended when anybody drank: Dave, from the tap. Seen in the run after 21 and 22, where Tolla had just been served.
- They were run as they then stood after the audit's fixes (below).

### After the audit's fixes (2026-12-30; [each finding](./food-and-drink/audit-fixes.md))

| run | commit | start | result | what the red was |
|---|---|---|---|---|
| the food drive, whole, from `reset:db` | `341f8c75b8` | 17:56, 64 min with the boot | **35 green, 3 red**, D67's skipped | 13, *beside 32*, 36: the scripts', below |
| those three again, on that world (36 restarts it) | scripts of `2c086f344c` | 19:03, 8 min | **3 of 3** | 32, caught by the same pattern, was red the second time: no pie set down in the first room (inferred: the one from the run before still stood there). It was green in the whole run |
| `sweep-2.dirty` 24 and 28, the two moved paths | the same | 19:12, 1 min | 2 of 2 | |
| rubber 12 (the seed) and 23 | the same | 19:13, 1 min | 2 of 2 | |
| `circle.dirty`, whole; its season, taste and arrange had never run | the same | 19:14, 1 min | **7 of 7** | |
| the browser walk, a fresh world | the same | 19:16, 8 min with the boot | **6 of 6 tests**, seven stations | |

- **13**: its new read of the salt asked the mouth's own sense, which may not read a dish in a player's hands from an `eval`. It reads the dish's record now: 7.8 g of salt to the kilogram.
- **beside 32**: the bartender had fainted. Seen: hungry, on shift, *unconscious*, for twelve beats. Inferred: of thirst, over days of jumped clock (three others of the bar's stood at nothing for food and water an hour later). Fed first now. When fed he still said
  nothing for seven beats, with a pizza just baked in front of him: read in the code, he waits for one that would scald him (`wouldScald`), and that is the likely cause of the silence of 13:37 too.
- **36**: `wallet use house` puts the house's account on Tolla's own card as well, which the new check did not allow for. Every card, account and balance was the same after the restart.
- **23** was not silent: Wren had the glass of red at 3 z, and paid it, and left the manhattan marked dear.
- **29** (the offer) and **35** (signing in again) read as they did before the inbox.

Slowest: 24 (302 s), 34 (283), 26 (270) eat real meals; 32 (271) waits for two pies; 23 (249) sets out evenings until somebody can pay; 21 (204) and 31 (183) eat and jump the clock.

### After religion came in (2026-12-30, `216ec71df6` on; port 2013)

Only what that merge touches: what stands in the lounge or its kitchen, what tells a trope, `offer`, `arrange`, the cushions, the restart.

| run | commit | start | result | what the red was |
|---|---|---|---|---|
| step 32, on a fresh world of its own | `90da86dba2` | 21:09, 10 min with the boot | green | |
| the same at once on the same world | the same | 21:21, 6 min | green | so no pie left over was ever the matter |
| the same, Stew made to bring one while the others sign in | the same | 21:27 | red, with yesterday's words | what it was: [merge-sweep-2.md](./food-and-drink/merge-sweep-2.md) § *Step 32, red when repeated*. The step no longer throws away what was heard |
| the five tropes, a throwaway probe, that world | `7650261246` | 21:37 | **all five fire** | |
| religion's drive: the shelf's ten steps (the restart among them), and 22 and 23, which read the kit. A fresh world | `7650261246` | 21:45, 7 min with the boot | **12 of 12** | |
| the browser walk, that world | the same | 21:52, 3.5 min | **6 of 6 tests** | |
| the food drive: 20, 21, 24, 27, 28, 29, 33, 34, *beside 32*, 32, 35, 36, that world | the same | 21:55, 27 min | 10 green, 2 red | 32 and 35: the walk's three people were still standing in the main room, below |
| 32, *beside 32* and 35 again, that world after 36's restart | the same | 22:25, 5 min | 35 green, the other two red | a pie from before the restart, below |
| 34, *beside 32*, 32 and 35 on a fresh world | the same | 22:35, about 15 min with the boot | **4 of 4** | |
| 19, 23, the one beside it, *beside 32*, 32, 36 on a fresh world, after `Patron` and the fresh body's salt changed | `13fea6a81f` | 23:07, 17 min with the boot | **6 of 6** | |

- **Read by the lounge's own light**: Jeruel and the Constitution off the shelf (religion 2 and 9), and a page in both rooms at nine at night and seven in the morning (34). A side room's table lays four places on one platter.
- **32 and 35 after the walk**: a closed browser leaves its people standing where they were, and three of them kept the main room from being anybody's first. Everybody in 32 was put in a side room, and with seven bodies in it the main room was *too warm*
  to sleep in. Seen: the six and seven people in the room's own look. The drive wants a world the walk has not been on.
- ⛔ **A pie given away is Stew's again after a restart** (this branch's, not the merge's; not fixed). Seen: a white pizza on the kitchen counter, nobody's, and after a restart titled to him. Read in the code: what comes back untitled is titled like a thing
  just made, to its maker (`ChattelLogic.derivedTitle`). So the house's pie is not there for the staff until it goes stale, and a player who eats it eats Stew's. *Beside 32* is red on such a world, and 32 with it.

