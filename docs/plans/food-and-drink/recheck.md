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
