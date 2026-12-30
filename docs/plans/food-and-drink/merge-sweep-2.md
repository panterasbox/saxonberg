# Merging master (sweep-2, !937) into build/food-and-drink

Started 2026-12-30, 12:10. Branch at `99a2389972`, master at `25c445aca5` (`312694eb25` plus one merge of soak test files). Working log; it goes when the build's plan goes.

## The conflicts (17 files)

git's rerere held build-4's own resolutions, so most came up already resolved. Each was read against both sides, not taken on trust. `build/sweep-2-food` was the reference; its extra
fixes in files git never flagged were found by comparing it with a purely automatic merge of its two parents, and carried over with the `Tracked` names.

| file | how it was settled |
|---|---|
| `platform/idea/api/CraftingLogic.ts` | food's mint (`Batch`) and build matching; sweep-2's doneness arithmetic, `recipesTaking`, `recipesWorkedWith` |
| `platform/idea/catalogue/RecipeCatalogue.ts` | sweep-2's two tracked indexes, with food's `byMaterial` / `wordsMaking` and slots that `answer` |
| `lib/material/Freshness.ts` | the gauge and the mixin only; food's `getPh`, `steepIn`, `getImparted` call `MaterialApi` |
| `lib/thermal/ThermalDose.ts` | no statics; food's `isStillToCook`, `blacken`, `writeDownIfRuined`, and `eda7e87e79` (a room held still bills no heat) |
| `api/crafting.ts` | sweep-2's doneness statics, plus `wantedDoseS` and `scorchedAtS`, which `Batch` asks for |
| `api/material.ts` | sweep-2's spoilage statics, each taking the acid; plus `acidTerm` |
| `lib/material/Material.ts` · `lib/metabolism/BlendLabel.ts` · `lib/craft/Recipe.ts` | servings are the material's own methods; the default hold is `CraftingApi`'s |
| `lib/config/AppSettings.ts` · `metabolism.md` · `FireChemistry.test.ts` | both sides kept |
| `microbial-spoilage.yaml` | master's citation, and 1.5 (acid) and 1.6 (winter stores) citing `MaterialApi.spoilageGrowthRate` |
| `docs/lint-family.md` | both sections kept |
| `check-boundary-roles.ts` | 65, measured: master's 63 and this branch's approved two |
| `check-lib-statics.ts` · `check-silent-catch.ts` | 458 and 951, measured: both lower than either side |

## The four places git keeps both sides and is wrong

1. **Which recipes a build could be.** `mintFromBuildImpl` asks for the union over every contribution: its category, its tags, and `recipe:<word>` for what made it. Test: `CraftingLogic.choices` (*found whichever thing goes in first*).
2. **The key a recipe is kept under.** `inputKeys` is every slot's `asks`, so a `oneOf` is under each of its words. Test: `RecipeCatalogue.tracked`.
3. **Acid in the growth law.** In `MaterialLogic`, defaulting to the material's own; `WINTER_STORES` moved there with it. Tests: `Freshness.ph`, `Freshness.stores`.
4. **A dose nobody's recipe judges.** `donenessOf(…, null)` stops at *overdone*. Test: `ThermalDose`.

Every line either side added to a file both changed was looked for in the result; the only ones missing are the renames above.

## Checks

| check | result | wall |
|---|---|---|
| `pnpm install`, `gen:schema` | nothing to write | 2 s |
| server tsc (tests and packs included) | 0 errors | 125 s |
| wire tsc · client tsc | 0 · 0 errors | 9 · 26 s |
| vitest: material, thermal, craft, metabolism, maturation, connection, catalogue, crafting | 207 files, 1,811 tests, all pass | 175 s |
| `boundary-roles` · `lib-statics` · `silent-catch` | 65 · 458 · 951 | |

## Left

The other named gates · `test:near` · the packs' vitest · the live part.
