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
| server tsc, after the gates' fixes | 0 errors | 159 s |
| `test:near` (vs master), at `e47afa9ce7` | 1,328 server files, 13,652 tests, and the packs beside them: none red | 1,648 s |
| the tests beside what master changed, and every test that reads shipped rows or builds a path | 537 files, 5,668 tests, none red | 785 s |
| vitest of the 35 packs either side touched, whole | none red | 1,146 s |
| the gates that read what moved, 63 by name | red: `host-branches`, `mixin-clusters`, `kernel-content`, `ceiling-rises` (below) | 540 s |
| `boundary-roles` · `lib-statics` · `silent-catch` | 65 · 458 · 951 | |

## The new gates on this branch's code

Fixed for the gate's reason (second commit):

| gate | what it said | the fix |
|---|---|---|
| `set-scans` | `Patron.theOne` read every instance of a row | `findByIdentityPath`: the bucket filed at exactly that path is the question |
| `object-verbs` | `MaterialApi.advanceMakeup(parts, …)` | gone from the Api and the logic: `BlendLabel.partsAfter`, beside the other reads of a food's parts |
| `host-branches` | `Freshness` 4, `Contaminable` 2 asked whether their host was a food | hooks a food answers (`Provision`): its parts, its dose, what it caught, how acid it is. `Freshness` 2 → 0, re-pinned |
| `host-branches` | `Dining` asked for a keyboard, `Posed` for engagements | `PlayerMixin.wouldTake` asks the person; `Actor` ends the act that needed the posture |
| `host-branches` | `Thermal` 13, `ManualBuild` 13 | the food's half is `Provision`'s, the dough's is `DoughTrough`'s |

⛔ Still red, each for the owner's word (a rise is a commit of its own that quotes them):

| gate | file | allowed | now | what it is |
|---|---|---|---|---|
| `host-branches` | `Bulkable` | 11 | 12 | *not empty: something lies in it*: about ten vessels are containers too |
| `host-branches` | `ManualBuild` | 11 | 12 | the liquid already in the pot counts: some builds are not vessels |
| `host-branches` | `Thermal` | 10 | 11 | what is in a hot vessel goes on cooking: some hot things hold no pool |
| `mixin-clusters` | `Pinch` · `RecipeSlot` · `Helping` · `MealEngagement` · `Midden` | 1 each | 2 each | new classes; the split is an interface's own member or a row's independent fields |
| `mixin-clusters` | `Kinetics` | 1 | 3 | flavor beside setting beside the list |
| `kernel-content` | `Patron` | 0 | 4 | two moved from `NPC.ts` (2 → 0, line removed); two new (*raw*, *feed*) |
| `kernel-content` | `Portioned` · `Butcherable` · `paths` | 0 · 2 · 12 | 1 · 3 · 13 | a portion's row, a butcher's blood, salt |
| `ceiling-rises` | six commits already on this branch | | | approved rises made beside other work, before the gate existed. Only rewriting history would mend it; they fall away once they are master's |

## The food drive on it (2026-12-30, 13:37, `9d7ea55a5b`)

34 green, 3 red (13, 23, *beside 32*), D67's skipped. The three are judged in the plan's Drive record; all passed on a fresh world, and their scripts are fixed since. ⚠ As they now stand they have not been run.

## The second merge: the inbox (!946), `ea2f35dec3`

Master at `fcbaa41ccb` (`b4038b4d13` and a docs merge). One conflict, `check-subcommand-words.ts`: 78, measured; this branch adds none. Read by eye in the files both sides changed: every line of either side is there
(`AppBootstrap`, `mixin.ts`, `CommandLogic`, `EmploymentLogic`, `RecognitionLogic`, `Player`, `CommandBar`). None of the names it took away is in this branch's code, no `forkSlice_*` is ours, and we send no structured data with a line, so
nothing of ours rides the frame it now copies.

| check | result | wall |
|---|---|---|
| server · wire · client tsc | 0 errors each | 202 · 9 · 28 s |
| 29 gates by name | red: the same four as before it, with the same lines | 191 s |
| `test:near` against the branch before it | 915 files, 10,459 tests, none red | 1,139 s |
| client: the command bar and the phone, which both sides touched | 4 files, 53 tests, none red | |

**Live steps it goes through, not run:** 29 (the offer asks on the person's own connection, `PlayerMixin` and `Interactive`), 35 and 36 (signing in again, and after a restart: `Player.enter`), 23 and the one beside it (`EmploymentLogic`, who is on shift),
and the walk (`CommandBar`, the sign-in screen). `circle.dirty` too, which gained steps of ours here and has not been run with them: a line crossing a circle's edge is copied now.

## The third merge: religion (!945), `216ec71df6`

Master at `0d0ca567db`. Twelve conflicts, the twelve expected.

| file | how it was settled |
|---|---|
| `check-boundary-roles` · `folders` · `reason-rows` · `silent-catch` · `subcommand-words` · `row-repeats` (thing) | 66 · 263 · 951 · 950 · 80 · 837. Each is what the merged tree measures **and** what the two sides' approved numbers add up to; both sides' reasons kept |
| `check-row-repeats.test.ts` | 837 |
| `check-template-census.ts` | master's reader of shipped documents (it reads a culture's own recipes too), with this branch's `favorites` |
| `the-bad-meal.yaml` | this branch's place, comment and cast, in master's shape |
| `place/lounge.yaml` | master's row and shelf, with the approved description; the floor and the table went to the kind |
| `CLAUDE.md` · `content-packs.md` | both sides' lines |

Read by eye where both sides changed a file: every line of either is there (`mixin.ts`, `grammar.ts`, `ContainmentLogic`, `EmploymentLogic`, `TestHarnessLogic`, `LoungeWarren` and its test, `pack-roots.ts`). Of what master took away
(`FixtureMixin`, the `account` authority, greedy options) nothing was in this branch's code, rows or tests, and no app of ours is hosted or an edition stated.

**The tropes**, as [trope-book-slate](../../slates/society/trope-book-slate.md) said: *The Host* is an ending of The Gift, the other four are manners in `tropes/table/`. The kit is 19 tropes, 12 manners, 36 endings.
**Seen live, all five** (a throwaway probe): warmth +1 and regard 3 each way for two strangers at one meal; generosity +1 and regard 4 for somebody hungry with nothing; warmth 0.25 and regard 2 for the cook; constancy +1 for the
empty chair; regard −25 for a bad meal. ⚠ The empty chair cannot happen at a table laid for sharing, which has one platter and no places: it is a `plain` table's.

**The rooms.** The floor and the table are on `place/kind/lounge-room`, once; both rooms state the approved description. ⚠ Rule 1.4 of the house rules (*a table in the lounge is laid for sharing*) named the one row every room was a clone
of, so it stopped reaching a side room: 1.5 says it of `place/side-room`.
**The light**, over the shipped rows (`lounge-light.integration.test.ts`): the main room **75 lux** (25 its own, 40 the bar's, 10 the kitchen's, which is this branch's lamp), a side room **90**. Print wants 60. The floor and the table give none.
**Stew** serves both: he finds them through the warren, and was seen setting a pie down in the main room and then in a budded one.

### Step 32, red when repeated

Not a pie left over. On a world of its own it is green, and green again at once on the same world, with two pies standing from the run before: `clearPies` takes them. What it is: **the drive threw away what its first reader had heard.** With a
pie ready (*beside 32* leaves the oven hot and the turn made) Stew brings the first room its pie while the other two are signing in, and the step then drained every line before it began to listen. The pie is there; the line about it is gone.
Reproduced by having him bring one in that window: the same `[null, "white pizza"]`, the same *Stew walks north* as the first thing heard. The drain is gone from the step.

### Checks

| check | result | wall |
|---|---|---|
| server · wire · client tsc | 0 errors each | 135 · — · 28 s |
| `test:near` against `b1ffca8960` | 1,000 server files, 11,350 tests, and five packs: none red | 991 s |
| the other kernel files that read shipped rows | 123 files, 1,511 tests, none red | 165 s |
| the 33 packs either side touched that have tests, whole | 319 files, 2,668 tests, none red | 776 s |
| 33 gates by name, then 12 again after the owner's six limits and `Patron`'s fix | none red | |
| after those: server tsc · `lib/npc`, `mud/__tests__`, the lounge's, `platform/agent` | 0 errors · 105 and 226 tests, none red | |

Live: the plan's Drive record, *After religion came in*. **Not run**: the full suite, `lint:family`, the food drive's other steps. `ceiling-rises` is red for the same six old commits and no new one.

## Left

The owner's recheck ([recheck.md](./recheck.md)), then `/finalize`, which the owner starts.
