# What to recheck (2026-12-30): what changed since the owner's review of !936

Read these diffs, in this order. Paths are under `packages/server/src/mud/` unless they start with `packages/`.

## 1. The audit's fixes: `git diff 7cdb839a67 b287a2d964`
About 200 more files changed only in comments or test titles: plan numbers taken out. The findings, each with its test: [audit-fixes.md](./audit-fixes.md).

| file | why it changed |
|---|---|
| `platform/idea/api/BankingLogic.ts`, `api/banking.ts` | a house opened one bank account per hand at boot; it opens one. *Could they pay?* now asks exactly what paying asks |
| `platform/idea/api/ContractLogic.ts`, `EmploymentLogic.ts` | the opening advance and the house's card, one at a time |
| `lib/commerce/PricedOffer.ts`, `Menu`, `Tariff`, `HasLine`, `lib/retail/{Stock,ConsignmentShelf}.ts`, transport's `FerryExit` and `HullBook` | they wait for that question's answer |
| `lib/craft/Ingredient.ts`, `platform/idea/api/CraftingLogic.ts` | a thing answers to its own recipe; a jar you bought is yours to cook with; a tie no longer reads every material |
| `lib/craft/Batch.ts` | topping up cooks only what is new |
| `lib/craft/ManualBuild.ts`, `SteepController`, trade-cooking's `PlateController` | what was started is looked at again when its time is up |
| `platform/idea/api/BulkableLogic.ts`, `api/bulk.ts`, `lib/bulk/{Bulkable,PourTarget}.ts`, `Percolating`, `PourController`, `DrinkController` | `--amount 200g` pours 200 g, and nonsense pours nothing |
| `lib/metabolism/Helping.ts` | leaving one of a stack keeps the rest of it |
| `lib/connection/Player.ts` | somebody you block cannot put a question on your screen |
| `lib/metabolism/{Metabolic,NutritionLabel}.ts`, `lib/material/Contaminable.ts` | a label never names a poison no sense can find |
| `lib/behavior/caters.ts` | Stew takes only what is his or nobody's, and only good |
| ⭐ `lib/material/PartChanges.ts` (NEW), out of `Kinetics.ts` | the flavor half of `Kinetics` was a second idea in one class |
| ⭐ `lib/species/Physiology.ts` (new field, `bleeds`), `lib/craft/Butcherable.ts` | what a carcass bleeds is its species' to say |
| `platform/thing/CraftVessel.ts`; `Hopper`, `SugarCopper`, `SaltPan` in their packs | a vessel says whether something lies in it |
| rows: trade-malting's `roasted-malt` (NEW) and `roast-malt`; `portion`, to the platform pack | roasted malt tasted exactly like malt |
| `packages/server/scripts/check-mixin-clusters.ts` | the gate did not see fields declared in a constructor |

## 2. Food's own code, to meet sweep-2's gates: `git show e47afa9ce7`
| file | why |
|---|---|
| `platform/thing/Provision.ts` | a food answers for its parts, its dose, its germs and its acid |
| `lib/material/{Freshness,Contaminable}.ts`, `lib/thermal/Thermal.ts` | they stop asking whether their host is a food |
| `lib/metabolism/Dining.ts`, `lib/connection/Player.ts` | the player is asked about offered food by `PlayerMixin` |
| `lib/character/Posed.ts`, `lib/creature/Actor.ts` | the acting body ends an act its posture ends |
| `lib/metabolism/BlendLabel.ts`, `MaterialLogic` | a food's parts are the label's own |
| `lib/npc/Patron.ts` | looks up the one thing filed at a path, not every one |

## 3. The merges themselves: `git show b0a284808a` (sweep-2) · `git show ea2f35dec3` (inbox)
Settled by hand: `CraftingLogic`, `MaterialLogic`, `RecipeCatalogue`, `Freshness`, `ThermalDose`, `Material`, `BlendLabel`, `Recipe`, `api/{crafting,material}.ts`; the rest is renamed calls. The inbox had one conflict, a counted limit. [merge-sweep-2.md](./merge-sweep-2.md) has each.

## 4. The merge of religion (!945): `git show 216ec71df6`, and the drive's commit after it
Every file edited by hand. What each check said: [merge-sweep-2.md](./merge-sweep-2.md) § *The third merge*.

| file | why it changed |
|---|---|
| `packages/content/morality-commons/content/give-or-withhold/tropes/the-gift.yaml` | *The Host* is an ending of The Gift now; `tropes/table/the-host.yaml` is gone |
| the same pack's `tropes/table/{breaking-bread,the-cooks-thanks,the-empty-chair,the-bad-meal}.yaml` | manners, in the shape every trope has now; the words are the same |
| `packages/content/panterasbox-lounge/content/world/lounge/place/kind/lounge-room.yaml` | the cushioned floor and the brass table, once, for every kind of room; the comment says where the light comes from |
| `.../place/lounge.yaml`, `.../place/side-room.yaml` | the approved description in both; the main room keeps the shelf and its line |
| `.../content/law/house-rules.yaml` | ⚠ **a new clause, 1.5**: *So is a table in one of its side rooms.* A side room has a path of its own now, so rule 1.4 no longer reached it |
| `packages/content/panterasbox-lounge/README.md` | which row has the floor and the table |
| `packages/server/src/mud/lib/behavior/caters.ts` | a comment: the side rooms are clones of one row, not every room |
| `packages/server/scripts/check-{boundary-roles,folders,reason-rows,row-repeats,silent-catch,subcommand-words}.ts` | the counts, measured, with both sides' reasons kept |
| `packages/server/scripts/check-template-census.ts` | master's reader of shipped documents, and this branch's `favorites` |
| tests: `roster`, `lounge-room`, `check-row-repeats`, `house-rules` (test-fixtures) | the new shapes and counts |
| `lounge-light.integration.test.ts` | new: the light in both rooms, over the shipped rows |
| `packages/wire/tests/food-and-drink.dirty.wire.test.ts` | step 34 lays a side room's table too, and reads a page in both rooms; step 32 keeps all it hears |
| `CLAUDE.md`, `docs/subsystems/{content-packs,narrative,behavior,location}.md` | both sides' lines; the kit's counts; one comment as in `caters`; what the lounge's kind of room holds |
| `docs/slates/society/trope-book-slate.md`, `docs/slates/world/lounge-slate.md` | what each said to do is done |
| `packages/server/scripts/{host-branches,cohesion,kernel-content}-baseline.txt` | the six limits you approved, one each, in a commit of their own (`8d4b19a2cf`) |
| `packages/server/src/mud/lib/npc/Patron.ts`, `packages/content/generic-objects/content/stuff/agent/person.yaml` | the engine no longer names *raw* and *feed*. A person's row says what they have only when there is nothing else (`lastResort`); every NPC person has those two from the kind they extend, so nobody chooses differently |
| `packages/server/src/mud/lib/npc/NPC.ts` | a role's fresh body has its salt back too |
| tests: `NPC.meal`, `NPC.freshBody` (new), the wiki's field snapshot | those two, over the shipped rows. ⚠ The snapshot had been red on this branch since `0036b12554` (`bleeds`), in a folder no run had taken in |

## 5. After that
| file | why |
|---|---|
| `lib/npc/NPC.ts` (`applyProps`), `NPC.sleep.test.ts`, `docs/subsystems/metabolism.md` | being handed a card started a person's hunger at birth (`8b28299fc0`) |
| `lib/npc/__tests__/NPC.meal.test.ts` | reads the shared person row, not Wren's |
| `lib/chattel/Chattel.ts`, `platform/idea/api/PersistableLogic.ts`, `CustodyDerived.test.ts`, `docs/subsystems/chattel.md` | a good read back from a record is no new thing: it keeps the owner it was saved with, or none (`775784b5cc`) |
| `lib/thermal/Thermal.ts`, `lib/metabolism/BlendLabel.ts`, `Kinetics.flavor.test.ts` | speed: a vessel that never got hot is not read for what heat did to its contents (`97c973b947`) |
| `lib/behavior/restocks.ts`, `restocks.presses.test.ts` (new) | speed: one look round the bar for both juices (`c34081f09f`) |
| `lib/employment/CategoryMeasure.ts`, `platform/idea/api/EmploymentLogic.ts`, `EmploymentLogic.par.test.ts` | speed: the stock sheet reads each good once, not once a line (`12402ed5aa`) |
| `api/command.ts`, `command.schema.json`, `CommandLogic.ts`, `check-view-keys.ts`, `season.yaml` | `measures:` is gone from command definitions (owner, 2026-12-31): `season stew with 3 salt` is three pinches |
| the same files, four gates that read a slot's type, and the views of `cook`, `bake`, `season`, `arrange` | a list of names is its own type, `object-list`; `multiple` means a repeated option again, as on master (owner, 2026-12-31) |
