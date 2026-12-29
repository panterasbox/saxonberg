# Food and drink: every changed file outside food's own ground (2026-12-28)

The owner's check: *why is this file changing for a food build, and does the change fit that thing's own design?* Against the merge base `3eebf88845`, quietest first. **Quiet** is the number of commits that touched the
file between 2026-11-20 and the merge base. A path with no package is under `packages/server/src/mud/`.

**Left out as food's own ground**: the packs that grow, make, cook, brew, pour and serve (`trade-cooking`, `-baking`, `-farming`, `-dairying`, `-bottling`, `-brewing`, `-winemaking`, `-hospitality`, `-milling`, `-malting`, `-distilling`); the
kernel's `lib/metabolism`, `lib/perception` for taste and smell, food's material classes, freshness and contamination, `lib/craft`'s recipes, `CraftingLogic`, and the verbs that eat, drink, cook and season. New files are in the plan's *New substrate* table.

**Put back to master by the cleanup batch**: `lib/supply/Battery.ts` · `lib/cleanliness/Hygiene.ts` · `lib/ground/Floor.ts` · `lib/retail/ConsignmentShelf.ts` · `lib/stuff/Template.ts` · `platform/idea/catalogue/MaterialCatalogue.ts` ·
`src/schema/content.yaml` · the three generated tables under `lib/persistence/` · `scripts/check-template-scans.ts`.

## Code

| quiet | lines | file | why, and the pattern of its own it follows |
|---|---|---|---|
| 0 | +14/-1 | `api/quantity.ts` | `measureOf` reads the measure in `--amount 5g`; one more reader beside `resolveUnitToken`, on the Api every verb already asks |
| 0 | +11/-2 | `lib/chattel/MadeFrom.ts` | who may write *made by*: a slice names its whole's owner, and a block that froze names its own; one more entry in the gate's list of makers |
| 0 | +13/-1 | `lib/craft/BlendIdentity.ts` | an item recipe reads as what it makes; its own job (what a blend is called) |
| 0 | +16/-2 | `lib/craft/Cuttable.ts` | `cut … into 6`: the number is one more fact in the request every cuttable already answers |
| 0 | +3/-1 | `lib/craft/Steepable.ts` | what a cured piece brings to a dish; same protocol, one line |
| 0 | +5/-3 | `lib/ground/Splittable.ts` | comment and type only: the cheese wheel left this protocol for `cut` |
| 0 | +1/-6 | `lib/ground/Workable.ts` | the cheese wheel's fact came out (−6); nothing added |
| 0 | +10/-13 | `lib/material/Composition.ts` | a part may carry what heat changed in it; the makeup is this file's one record |
| 0 | +10/-0 | `lib/material/KineticRecord.ts` | a dried bean goes on by its new matter's own changes; the record's own succession |
| 0 | +187/-5 | `lib/material/Kinetics.ts` | heat changes a part's flavor by the shipped rate table; the table gained a clause |
| 0 | +26/-0 | `lib/maturation/MaturationProfile.ts` | a profile may say what it makes (acid in kraut); one authored field on the profile |
| 0 | +3/-2 | `lib/slot/Postured.ts` | `acceptPosture` may say what was sat on (*the cushions*); one optional fact on the host's own answer (cleanup item 6) |
| 0 | +25/-3 | `lib/thermal/Meltable.ts` | what a piece keeps of the pour it set out of, and gives back; two hooks with quiet defaults beside its other reads (cleanup item 3) |
| 0 | +1/-0 | `packages/content/trade-forestry/src/thing/Bole.ts` | a bole answers `cut … into 6`: no |
| 0 | +21/-2 | `packages/server/scripts/check-doneness.ts` | counts the new recipe keys that carry heat |
| 0 | +41/-12 | `platform/idea/api/MaterialLogic.ts` | the makeup fold is one class now, and the parts of a food advance with heat; it already owned the fold |
| 0 | +17/-2 | `platform/idea/api/QuantityLogic.ts` | `measureOf`, as above |
| 0 | +33/-3 | `platform/idea/cmd/crafting/CutController.ts` | `cut pizza into 6`; words the cut's answer as it did |
| 0 | +3/-1 | `platform/idea/cmd/crafting/KneadController.ts` | says the dish by its recipe's name |
| 0 | +53/-2 | `platform/idea/cmd/crafting/SteepController.ts` | tea steeps by hand in a cup or a pot; the verb's own act |
| 0 | +1/-17 | `platform/idea/cmd/ground/SplitController.ts` | the cheese arm came out (−17) |
| 0 | +39/-1 | `platform/idea/cmd/inventory/OfferController.ts` | food held out to a person; `offer` already did it for an animal |
| 0 | +6/-2 | `platform/idea/cmd/posture/SitController.ts` | asks the host what sitting on it is, as `lie` and `stand` do (cleanup item 6) |
| 0 | +6/-0 | `platform/idea/cmd/system/CancelController.ts` | an act that says its own ending is not told twice |
| 0 | +6/-4 | `platform/thing/PaymentCard.ts` | the header: a card is made out to one person (R28) |
| 1 | +5/-0 | `api/prompt.ts` | a question may lapse; one option on the prompt |
| 1 | +3/-2 | `lib/craft/KneadVessel.ts` | dough keeps what went in |
| 1 | +187/-59 | `lib/craft/ManualBuild.ts` | a pot keeps each heat it had and takes a pinch; the pot's own record |
| 1 | +33/-0 | `lib/thermal/Coolbox.ts` | salted ice is the coldest thing in a shut box; its own question |
| 1 | +0/-6 | `packages/content/arcana/src/thing/Reclaimer.ts` | its own copy of arming the mana line came out; the mixin does it |
| 1 | +14/-0 | `platform/idea/Discipline.ts` | which verb makes a discipline's recipes in one go (`bake`); one authored word on the row |
| 1 | +2/-0 | `platform/idea/catalogue/DisciplineCatalogue.ts` | reads that word off the row |
| 1 | +1/-0 | `platform/idea/catalogue/MaturationProfileCatalogue.ts` | reads `makes` off the row |
| 1 | +5/-1 | `platform/thing/AttendancePoint.ts` | a bar takes a glass set on it; `PlacingMixin`, as any counter |
| 2 | +25/-4 | `api/material.ts` | `advanceMakeup` beside `foldMakeup` |
| 2 | +12/-0 | `api/perception.ts` | `sensations()` beside `aromas()` |
| 2 | +19/-1 | `lib/character/Posed.ts` | standing up ends what needed you sitting; `setPosture` is where a posture changes |
| 2 | +23/-2 | `lib/culture/Culture.ts` | `foodways`: what a people's children eat, cited like every other claim on the row |
| 2 | +65/-0 | `lib/material/Fusion.ts` | what is dissolved in it lowers its freezing point; this mixin is the freezing point |
| 2 | +8/-1 | `lib/species/Senses.ts` | checks a kind's share of inherited taste, beside its other checks |
| 2 | +89/-22 | `lib/thermal/ThermalDose.ts` | a piece that is burnt has parts that are; it is the doneness gauge |
| 2 | +9/-2 | `packages/content/arcana/src/lib/ManaPowered.ts` | a device wired to a line stands the line up as it is made; every one of them needed it, and the lamp never had it (cleanup item 9, tested) |
| 2 | +1/-1 | `packages/content/panterasbox-lounge/README.md` | one word |
| 2 | +1/-0 | `packages/content/trade-sugar/src/thing/SugarLoaf.ts` | a sugar loaf answers `cut … into 6`: no |
| 2 | +45/-3 | `packages/server/scripts/check-aromas.ts` | checks sensations beside aromas |
| 2 | +5/-3 | `platform/idea/cmd/bulk/PourController.ts` | a weight is no measure to pour by, and says so |
| 2 | +2/-0 | `platform/idea/cmd/system/testharness/TestHarnessControllerBase.ts` | `palate-stage`, a drive's tool, listed with the others |
| 2 | +34/-4 | `platform/thing/CraftVessel.ts` | a block standing in a jug runs back into it, whichever is looked at |
| 2 | +10/-2 | `platform/thing/Midden.ts` | what goes on the heap is one overridable question (`heaps`), so a kitchen bin can answer more; and nobody picks one up (that line left two rows, see *Tidied*) |
| 2 | +1/-1 | `platform/idea/api/FireLogic.ts` | bad air puts out what draws air; the mana oven draws none (drive step 33) |
| 3 | +11/-1 | `api/scheduler.ts` | an act may say its own ending, and may give way to any other act of the hands; two facts on the engagement |
| 3 | +55/-3 | `lib/behavior/frequents.ts` | a regular has one round (D60); the brain's own visit, one more step |
| 3 | +16/-1 | `lib/commerce/Menu.ts` | answers `fare()` with its dishes; the flight on the card |
| 3 | +1/-1 | `lib/craft/Comminuting.ts` | one renamed call |
| 3 | +1/-0 | `lib/material/Compounding.ts` | passes on what the making put in a food |
| 3 | +3/-0 | `packages/content/eternal-city/package.json` | depends on the packs whose rows it names |
| 3 | +3/-0 | `packages/content/trade-drilling/src/thing/Wellhead.ts` | ⚠ sunk in the ground: a line every wellhead row stated, moved to the class; see *Tidied* |
| 3 | +1/-0 | `packages/content/trade-tailoring/src/thing/CuttingTool.ts` | cloth answers `cut … into 6`: no |
| 3 | +16/-1 | `packages/server/scripts/check-cultures.ts` | a `foodways:` food must be a food and cite its claim |
| 3 | +28/-11 | `platform/idea/api/PromptLogic.ts` | a question another person's command puts to you is in your own bar; it may lapse |
| 3 | +18/-0 | `world/lounge/idea/LoungeWarren.ts` | a closing lounge room hands Stew and his pie to the host; its own `reapMember` |
| 4 | +15/-22 | `lib/behavior/tidies.ts` | its wash water moved to `Commons` (−22) so the cook's brain could use it; off its round it leaves by the way there is |
| 4 | +24/-1 | `lib/cleanliness/Commons.ts` | a table's setting is a house rule, and `washWater`; it reads the place's rules |
| 4 | +3/-2 | `lib/command/CommandDefinition.ts` | reads `measures` off a view |
| 4 | +7/-1 | `lib/command/command.schema.json` | `measures`, and what `multiple` means |
| 4 | +7/-0 | `lib/fractionation/Fractionating.ts` | a still at work keeps its pour when the room freezes |
| 4 | +15/-2 | `lib/material/Tangible.ts` | `lighten`: matter leaves by any hand, carved out of `takeBite` |
| 4 | +45/-15 | `lib/species/Inheritance.ts` | a body inherits what its mouth makes of salt as it inherits a height; the same arithmetic about zero |
| 4 | +4/-1 | `packages/content/panterasbox-lounge/package.json` | the same |
| 4 | +2/-1 | `packages/server/scripts/check-view-keys.ts` | names `measures` |
| 4 | +42/-45 | `platform/idea/api/BulkableLogic.ts` | a splash of nobody's stock no longer makes a stew nobody's; formed poison follows the pour; the measure reader moved out |
| 4 | +2/-0 | `platform/idea/cmd/perception/QueryController.ts` | a glass with a drink in it is not *empty*; its own line was wrong |
| 5 | +2/-0 | `lib/behavior/fends.ts` | nobody gets up from supper for a small thing |
| 5 | +1/-0 | `packages/content/water/src/thing/IceSheet.ts` | ice answers `cut … into 6`: no |
| 5 | +2/-2 | `packages/content/wiki-starter/content/wiki/guide/new-here.md` | the lounge has cushions, not armchairs |
| 5 | +6/-1 | `platform/idea/TemplateApplier.ts` | an aroma or a sensation in a row is a document, not a row to stand up |
| 5 | +41/-17 | `platform/idea/modalities/SmellModality.ts` | smells a dish by its parts, the list the tongue reads |
| 6 | +1/-1 | `lib/archetype/Archetype.ts` | a recipe's hottest stage is asked by its new name |
| 6 | +37/-4 | `lib/bulk/Bulkable.ts` | food says how it stands (burnt, too hot, gone cold) after the batch's verdict; a jug its milk froze in is not empty |
| 6 | +21/-0 | `lib/chattel/Chattel.ts` | `setOutBy`: a pie set out for anybody is nobody's; its owner's own act, beside `handedOver` |
| 6 | +20/-0 | `lib/commerce/PricedOffer.ts` | `fare()`: what a board has to eat, for somebody choosing |
| 6 | +24/-2 | `lib/narrative/Beat.ts` | three beats of a table (`share-meal`, `finish-plate`, `leave-place`); the versioned list grows this way |
| 6 | +4/-9 | `lib/perception/Olfactory.ts` | smells by strength; −9 |
| 6 | +1/-1 | `platform/idea/registry/SchedulerRegistry.ts` | reads `replaceableBy: any` |
| 7 | +4/-0 | `api/narrative.ts` | the diner may raise its beats; one name in the gate's list |
| 7 | +21/-1 | `lib/command/CommandController.ts` | `namesListed`, the one reader of a list slot |
| 7 | +7/-2 | `packages/server/scripts/check-characterization.ts` | the diner is the one new seat that raises a passing beat (agreed, W16) |
| 8 | +57/-1 | `lib/craft/Butcherable.ts` | where the blood went, told at the first cut (R25) |
| 8 | +11/-14 | `lib/husbandry/Bonded.ts` | a dog's mouthful is `Bite`, the arithmetic a person's is; a third copy of it went |
| 8 | +7/-0 | `lib/reserve/Reserved.ts` | `salt`, one more reserve in the table |
| 8 | +10/-1 | `packages/client/src/components/CommandBar.tsx` | on a phone the answer's button ran off the edge; the chip's words give way first |
| 8 | +1/-1 | `packages/server/scripts/check-lib-statics.ts` | ceiling down one |
| 8 | +94/-21 | `platform/idea/cmd/inventory/GetController.ts` | `get slice from pizza`, and what you are too full for stays |
| 9 | +65/-0 | `lib/behavior/restocks.ts` | the bartender presses juice when it runs low (R22); one more thing the back loop makes |
| 9 | +63/-48 | `lib/fire/Burner.ts` | its look line became a method, so the mana oven can say its own, and it says whether it draws air; the words did not move |
| 9 | +1/-1 | `packages/server/scripts/check-boundary-roles.ts` | one more catalogue (approved, W17) |
| 9 | +1/-0 | `packages/server/scripts/check-light-sources.ts` | the mana oven gives heat and no light |
| 9 | +60/-5 | `packages/server/scripts/check-material-classes.ts` | two fields whose blank is an answer; ceiling down |
| 9 | +1/-1 | `packages/server/scripts/check-species-classes.ts` | ceiling down one |
| 10 | +5/-0 | `platform/idea/api/ContainmentLogic.ts` | the heat a thing had on the fire is read before it is moved off |
| 10 | +1/-0 | `platform/thing/Rope.ts` | a rope answers `cut … into 6`: no |
| 11 | +18/-6 | `api/grammar.ts` | *tomatoes*, *loaves*; `joinList` joins with *or*; grammar's own tables |
| 11 | +10/-6 | `lib/metabolism/Elimination.ts` | who put it in the food is read off the payload once, for a shared platter |
| 12 | +5/-0 | `platform/idea/api/LocomotionLogic.ts` | walking off ends a meal, said before the crossing |
| 13 | +4/-4 | `lib/mind/Equanimity.ts` | passes two new arguments through its overrides |
| 13 | +1/-1 | `packages/server/scripts/check-subcommand-words.ts` | `diet remove` (approved) |
| 13 | +8/-1 | `platform/idea/Condition.ts` | hunger and thirst count their lethal hours in a field of their own (R30); one more optional fact on the record |
| 14 | +15/-3 | `api/command.ts` | documents a list slot; `measures` |
| 14 | +8/-1 | `platform/idea/cmd/perception/LookController.ts` | `look` shows a dish's own state |
| 16 | +12/-5 | `lib/spatial/Container.ts` | `canRemoveContainable` has a default, so a slice off a kept pie asks what the pie does |
| 17 | +24/-9 | `lib/character/Character.ts` | a person dines and may say what they don't eat; *You slept all right.* |
| 18 | +10/-0 | `lib/paths.ts` | paths of the rows this build cites by name |
| 19 | +13/-1 | `lib/retail/Stock.ts` | answers `fare()` with the food on its shelf |
| 22 | +279/-72 | `lib/thermal/Thermal.ts` | what is hot goes on cooking (D13); a melt banks heat by time as a freeze does; a dry pan is the holder of what is in it; two calls to `Meltable` when a thing sets or melts, and no food in it (cleanup item 3) |
| 22 | +3/-1 | `packages/server/scripts/check-reachability.ts` | two fields that name a thing and mint none; ceiling down |
| 23 | +4/-4 | `lib/species/Organism.ts` | a body's parents, by what they were born liking |
| 23 | +1/-1 | `packages/server/scripts/check-reason-rows.ts` | ceiling down two |
| 24 | +6/-1 | `lib/character/Persona.ts` | the fourth step of an upbringing: what they ate |
| 28 | +147/-57 | `lib/metabolism/Metabolic.ts` | salt, room in the stomach by name, and a dose by the share swallowed; hunger and thirst count their lethal hours by themselves (R30); it is the gut |
| 29 | +1/-1 | `packages/server/scripts/check-silent-catch.ts` | ceiling down one |
| 31 | +15/-0 | `api/test-harness.ts` | `palateStage` |
| 31 | +17/-1 | `lib/thermal/ThermalRegulation.ts` | sweat costs salt |
| 32 | +284/-79 | `platform/idea/api/CommandLogic.ts` | the binder: a list slot splits itself, `with`/`on`/`using` in any order, a count on a name |
| 33 | +9/-1 | `packages/server/scripts/check-wire-content.ts` | the two food drives name the bar (test only) |
| 34 | +47/-39 | `lib/npc/NPC.ts` | asks its `Patron` half for supper; keeps what an NPC decides (`wouldTake`, `onMealOver`) (cleanup item 10) |
| 34 | +14/-1 | `packages/server/scripts/check-template-census.ts` | reads `favorites` and `sensations`; ceiling down one |
| 35 | +1/-1 | `packages/server/scripts/check-folders.ts` | ceiling down 25 |
| 36 | +29/-28 | `platform/idea/api/BankingLogic.ts` | a card pays for whoever it is made out to (R28): the house card's rule made every card's, and of several your own comes first |
| 38 | +2/-0 | `packages/server/package.json` | `lint:producers` and the flavor census |
| 40 | +18/-0 | `pnpm-lock.yaml` | two packs now depend on the packs whose rows they name |
| 41 | +15/-2 | `packages/server/scripts/check-row-repeats.ts` | ceilings down |
| 45 | +21/-0 | `api/mixin.ts` | `isDining` · `isDietary` · `isPortioned`; the predicate every mixin gets |
| 47 | +7/-1 | `lib/vitals/Vitals.ts` | lying on nothing is lying on the floor, and the lounge's is cushions |
| 49 | +9/-0 | `lib/mixin.ts` | the new mixins' names |
| 56 | +42/-2 | `lib/config/AppSettings.ts` | the dials of eating, salt and a fair night, each named |
| 68 | +29/-4 | `platform/idea/api/TestHarnessLogic.ts` | `palateStage` |
| 69 | +12/-5 | `platform/idea/api/EmploymentLogic.ts` | Dave covers an empty bar though Stew is cooking: cover is asked by discipline (cleanup item 14) |

## Content rows, by what was done

### Tidied so that new rows fit under a counting gate (no change to a player but where marked)

| gate | what it counts | the tidy | rows |
|---|---|---|---|
| `lint:row-repeats`, ideas | one line stated by three rows or more | the line moved to a kind the rows extend | twenty-odd clades of `species-and-names` (`aves`, `mammalia`, `suidae` …: the rank, on `species/kind/`); granite, gypsum, limestone, slate (`rock/kind/stone`); ash, beech, birch, elm, hazel, maple, oak, willow, yew (ash and give, on the wood kind); flesh, muscle and the ten cuts, organ, fruit-flesh, plant-tissue (heat and spoilage, on the tissue kind); loaf, raw and maple sugar; animal fat, leaf fat; `textile/oilskin`, `mahogany` (a line their kind already said); mulberry, hazel-stool (the plant kind) |
| `lint:row-repeats`, things | the same | *nobody picks it up* moved from the rows to the class | `midden`, the campus farm's midden, `wellhead`, `old-brine-bore` |
| `lint:row-repeats`, agents | the same | *a payment card on them* is one abstract kind, `/stuff/agent/account-holder` | the bar's staff, Dave, the counting-house's teller and officer |
| `lint:material-classes` | figures a material's class asks for and its row leaves out | true figures filled in (how far it gives, where it boils, how it splits, what it grew on, what is in it), so new foods' honest blanks fit | bloom-iron, brass, bronze, pewter, steel, sulfurous-iron, aluminium, lead, tin, uranium, zinc, glass, concrete, salt, halite, ice, urine, canvas, hemp, jute, linen, oak-bark, brushwood, cane-fibre, skimmings, silk-gland, the rocks above |
| `lint:producers` (this build's own) | an ingredient nothing in the world makes | given a maker, or its dead end taken out. ⚠ `trade-painting`'s cake of lead white had no maker, so its grinding recipe went and the colorman sells the ground pigment; ⚠ an iron pan of ochre clay tops the clay at Quarry Hill | `lead-white*`, the colorman's counter, `quarry-hill`, `worked-out`, `bristle`, the grist sacks, the yards' outfits and stock, the wall bed at `orchard-close` |

### Changed because food reaches them

| what | rows |
|---|---|
| R25's smell words (*herbs*, *souring*, *cut leaves*): the path only | canvas, hemp, jute, rushes, `dirt/milk`, alum-liquor, casein-glue, cane-fibre, mulberry-leaf, plant-tissue |
| they are eaten or drunk, so they taste, freeze, feed or say their dose | `trade-medicine`'s draughts and herbs, honey, nectar and mead, the syrups and cane, mana and veiling draughts, silkworm pupa, whale meat, blubber, fish |
| what an animal is cut into | the swine's legs and torso, `horn`, `claw-crustacean`, *Sus domesticus*, *Bos taurus*, leaf fat |
| what a people's children eat | the two cultures' `foodways`, and the kind that allows it |
| a verb's own view, for an approved form | `eat`, `offer`, `steep`, `pour`, `split`, `get`, `taste`, `cut`, `order`, `testharness` |
| a dial, each named | `settings/body/freshness`, `body`, `economy/crafting` |
| the law of nature the change made untrue | `microbial-spoilage`, `no-spontaneous-contamination` |
| the testbed's kitchens and counters the drive eats at | cookhouse, bakery, café, general store, bottling and Crowsfoot floors, the testbed yard, the bread counter, the distributor |
| a table says its size, so it says how many it seats; a fork is not found by *table* | table, table fork, table knife |
| a trope that reads a dish by its new record | `the-bad-meal` |
| a card made out to one person (R28) | `PaymentCard` |
| a tag that is a kitchen's word came off what no cook may be handed | `saltpeter` (*salt*), a drawn unit's `blood` (*blood*), `silkworm-egg` (*egg*) |
| a label no longer warns of a well-salted plate | `salt-poisoning` |

## Tests outside food's ground

Each follows the code it tests: a new argument (`into: null`), a new collection count, a moved smell path, a golden re-measured (species capabilities and biology: the pig, the crab, inherited taste). Three wire files lost a step: `paint` 15 (grinding white lead went with its
recipe), `controller-liquidity`'s `split` of a cheese wheel (it is `cut` now), and the dairy's wedge steps, which say `cut`.

## The doubtful ones

- **`trade-painting`'s lead white.** A paint trade's step was removed by a food gate: a player can no longer grind lead white, and its poisoning by dust has no drive. It is honest by `lint:producers` (nothing made the cake) and not by the build's subject.
- **`Wellhead.ts` and its two rows, `midden` and its two.** Right by the rule *a value every row states is the class's*, and here only to make room under `lint:row-repeats`. Put back, the gate reads 844 against 840 (master 841).
- **The metals' figures** (boiling points, elasticity) and **the stone and wood kinds.** True, unasked for, and here for the same reason, under `lint:material-classes` and `lint:row-repeats`.
- **`quarry-hill`'s ochre clay.** A paint and quarry change: the colorman's ochre was sold and never dug.
- **`Coolbox.ts`, `SchedulerApi`, `Container.ts`**: small, and each is a fact of the thing's own that food was the first to need.
