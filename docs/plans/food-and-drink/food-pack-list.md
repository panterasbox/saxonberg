# The food-and-drink pack: the list (2026-12-29)

What [food-pack-move.md](food-pack-move.md) rules, carried out on paper. Every row is a line in [move/mapping.tsv](move/mapping.tsv); the rules that wrote it are at the top of
[move/food_pack_move.py](move/food_pack_move.py). Counted at `e91dfef13b`. **Nothing has moved.**

**571 files move: 424 to the new pack, 139 to species-and-names, 6 to the cultures, 2 to sugar.** 416 of them change their path; the rest change only which pack ships them.

## What moves

| What | Files | From | To | Ruling |
|---|---|---|---|---|
| Food crops as substances (tomato, wheat, hops, grapes, coffee beans, cane) | 60 | farming 59, sugar 1 | `/stuff/idea/material/food/{garden,orchard,cereal,pulse,spice,…}` | 5 |
| Food plants | 55 | farming 54, sugar 1 | `/stuff/thing/plant/…` | 5 |
| Their seeds | 54 | farming | `/stuff/thing/seed/…` | 5 |
| What is picked, dug or cut (dried oregano too) | 56 | farming 55, sugar 1 | `/stuff/thing/{crop,produce}/…` | 5 |
| Crates of a crop | 11 | farming | `/stuff/thing/crate/…` | 5 |
| Crop kinds whose every member moves (garden crop, pulse, spice) | 15 | farming 12, base-library 3 | a `kind/` folder beside each | 5 |
| Loaves, cakes, pizza, sausage, ham, noodles, sandwich, smoked fish | 21 | baking 15, cooking 5, fishing 1 | `/stuff/thing/food/…` | 1, 3 |
| Substances only a food's recipe makes (pizza, cake, kimchi, sausage, syrup, dog bread) | 12 | baking 6, cooking 5, base-library 1 | `/stuff/idea/material/food/…` | 3, case 2 |
| Food recipes | 69 | cooking 54, baking 13, fishing 1, wine 1 | `/food-and-drink/recipes/…` | 3 |
| Drink recipes (cocktails, pint, the pours, coffee, tea) | 31 | hospitality 26, wine 3, brewing 1, bottling 1 | `/food-and-drink/recipes/{cocktail,hot,poured}` | 2 |
| Filled bottles, the can of cola, roasted coffee, grounds, the coffee urn | 25 | distilling 13, bottling 8, hospitality 2, cooking 1, generic-objects 1 | `/stuff/thing/drink/…` | 2, 3 |
| Coffee and tea, brewed | 2 | cooking | `/stuff/idea/material/food/prepared` | 2, case 2 |
| The pantry (salt, coffee and tea sacks, a twist of fish food) | 6 | cooking 5, fishing 1 | `/stuff/thing/food/larder` | 3 |
| Prunes, rations, root vegetables, and what they are made of | 7 | base-library 4, generic-objects 3 | same, substances keep their path | 1 |
| **Crop species and the plant tree above them** | 139 | farming | **species-and-names**, same paths | case 4 |
| Brakk: the beer, its wort, both recipes, its ferment | 5 | brewing | cultures, `/culture/ninefold-hold/…` | 6 |
| The Hold's place setting | 1 | base-library | cultures | 6, case 6 |
| Sugar and the sugar sack | 2 | cooking | trade-sugar | 3 |

## What stays, and why
- **Every trade's process and its vessels**: dough, mash, must, wash, salting, smoking, rendering, the presses, bottling's fizz; troughs, tuns, crocks, empty bottles, flour and grist sacks (the mill fills them). Rulings 3 and 7.
- **Every trade's substances**: bread, doughs, flours, ale, wines, spirits, sodas, butter, cheese, honey, olive oil, lard, tallow, salted cabbage, pressed juices.
- **What a body gives**: cuts, muscles, blood, offal, gut, fillets, roe, eggs, milk (case 5).
- **What nobody eats**: flax, hemp, madder, woad, weld, kermes, clover, hay, the rubber dandelion, the house plants. Ruling 5.
- **Crockery, glasses, cutlery, cookware**: they are not food, and 20 trade rows name them.
- **Kinds a trade's substance also extends**: vegetable, fruit, cereal, flour, oilseed, sugar, dairy, leaf, animal fat (case 3).
- **Malt**: maltings' by ruling 3, but moving it out of base-library makes a circle (distribution's malt sack → malting → farming → distribution).
- **Ice cream**: dairying's cream names it as what it freezes into, as every drink names its own ice.

## Hard cases

1. **Where it lives.** *A root of its own:* rows and recipes at one address, and the folder gate is happier. *`/stuff`:* the axes ask "what things are", and food is exactly that; a root of its own is needed only by a
   pack with code, and each pack that thins out `generic-objects` would claim another one. **`/stuff` for the rows. Recipes are documents and sit under the pack's document root whatever we choose, so
   `/food-and-drink/recipes`**, the way base-library's smells do. Cost: eight new folders named for a subject and not a class, and the ceiling on those (263) needs your yes to be 271.
2. **A substance no trade makes** (kimchi, sausage, black pudding, simple syrup, brewed coffee). *With the trade:* somebody cooked it. *With the recipe:* the recipe is the only thing that makes it. **With the recipe.** The rule
   in one line: *a substance lives with whatever makes it: a field, a body, a trade's process, or a recipe.* Bread stays with baking because you named it; cake, cookie, hardtack, pastry, pizza and sandwich go.
   Tomato sauce has no row of its own (it is its recipe).
3. **Shared kinds.** **A kind moves when every row under it moves, and only then**; the script works it out. Today: allium, pulse, grain. Vegetable stays because salted cabbage and a medicinal root extend it; pork stays with the muscles.
4. **Species.** *With the crop:* seed to harvest. *With the other species:* barley is named by ale, malt, gin and whiskey as what they came from. If crop species moved to the food pack, **109 rows in trades and the shared packs
   would point at it**. **All of farming's plant tree goes to species-and-names**, flax and madder too, since the rungs above them are shared. A species is neither the seed nor the harvest. ⚠ This is the one place I read
   ruling 5 narrowly.
5. **Cuts, muscles, blood, offal, fish, eggs, milk.** *Food:* you eat them. *The body:* the anatomy rows name each piece a carcass gives. Moving them would make 91 lines point the wrong way, two of them kernel code. **They stay.**
   Ham, sausage and black pudding are recipes' goods and go. ⚠ So cooking still ships meat, which strains "they don't ship with any food".
6. **Place settings.** *Food:* a table is laid for a meal. *Not:* they list crockery, and the kernel names `plain` by path. **They stay in base-library, except the Hold's, which goes with its culture.** Cultures do not
   read them; `arrange` and the lounge's house rule find them by word, so no reference changes.
7. **Brakk.** The cultures pack can hold it today: rows at `/culture/ninefold-hold/idea/material/`, recipes and the ferment in their own folders beside the language. It is found the same way as any beer. Three things follow: five gates must learn to look there (the proof run), that pack
   now depends on brewing, and **brewing's own board must drop its brakk line**, or a trade names a culture. The keg stays on Market Street. Ale yeast's leavings stay brewing's.
8. **Market Street's goods.** **They stay and re-point**: 37 lines of it name a food row, and only the path changes. That is ruling 3's second half already working.
9. **Sugar.** The recipe that pounds a loaf and the refiner's code both fill cooking's sugar sack. **The substance and the sack go to the sugar trade**, which makes the one and fills the other.
10. **Cane** is grown to be eaten, so it goes with the food as agave does. The sugar trade asks for it by tag and never notices.

## Trades that would still need the food pack
Run over the moved tree, rows and code: **none names it by path.** Four would have, and this is what ends each:

| Who | Named | What ends it |
|---|---|---|
| Generic objects' coffee urn | coffee | the urn is a coffee urn: it goes |
| Fishing's fish food | the ration it is crumbs of | it goes to the larder, as the dog's loaf does |
| Sugar's recipe and its refiner | the sugar sack | the sack is sugar's own (case 9) |
| **Brewing's board** | brakk's mash | **by hand: drop the line** |

**Tests are the real tail.** 15 test files in seven trades name food rows: farming 7, milling 2, sugar 2, and one each in cooking, hospitality, apiculture and quarrying. Each is a trade's test leaning on food. A test of a crop or a dish moves to the kernel's content tests (`packages/server/src/mud/world/__tests__`, where the farming families and the bar makers already are); a test of a mechanism gets a small row of its own.
Archetypes and the kitchen and bar rooms name tools only. No outfit, concept or wiki page in a trade names a row that moves.

## The dry run's totals
- **To move:** 571. **Collisions:** 0. **Folders over 25:** 0 (`garden-crop` is full: the next garden plant splits it).
- **References to rewrite:** 965 in 424 files.

| Rows | Pack tests | Drives | Gate scripts | Kernel tests | Browser walks | Docs | Code and READMEs |
|---|---|---|---|---|---|---|---|
| 773 in 357 | 56 in 15 | 60 in 23 | 30 in 2 | 27 in 12 | 11 in 7 | 5 in 5 | 3 in 3 |

- **Left for a person:** 76 lines in 45 files, printed by the script: a test that reads a pack's own folder, or builds a path from pieces. Many are false alarms (a test that reads base-library's wood).
- **21 drives** list their packs and need `food-and-drink` added.
- **Bare recipe words** (`cook pizza`, `recipe:tomato-sauce`) change nowhere: no recipe is renamed and no two share a word.
- **Dependencies:** the food pack needs 13 packs. Five name it, and should: the cultures, Market Street, the lounge, Saxonberg, the test fixtures.

## The proof run
Applied to a throwaway copy of `e91dfef13b`, checked, and removed.

**Left dangling: one path and no citation.** `trade-quarrying`'s salt test still reads cooking's salt sack by its file (one of the 76). Every path a moved row or its readers state names a row that ships. (`/stuff/idea/material/wood` on the
Ostrander's hull names no row today either.) Built paths in tests, the 76 lines, would also fail when their tests run; no test was run.

**22 content gates run on the moved copy: 18 pass, 4 fail**, all four clean today:

| Gate | What it says | What it needs |
|---|---|---|
| folders | 271 subject folders, ceiling 263 | your yes (case 1), or a root of its own |
| row-repeats | idea lines 1711, ceiling 1705 | six pasted lines: crop kinds are now shared, so more rows are asked to extend them. Mend, do not raise |
| template-census | brakk's recipe is no recipe | **the gate's own gap**, below |
| menu-staff | brewing's board offers brakk's mash | the board drops the line |

⚠ **Five gates look for recipes only in a pack's top `recipes/` folder**, and a culture keeps its own one folder down, where the installer does find them. The template census fails brakk outright; the bills, content-refs, menu-staff and
reachability gates would just never read it. They should all use the reader the cultures gate uses. Until then brakk would go unchecked.

Not proven: a boot, `tsc`, any test, and `pnpm install`.

## Two gates, proposed
**1. A trade never depends on the food pack.** Reads every row's data, `extends:`, class and `recipe:` word, and every path in shipped code, of any pack that is not a place, a people or the test scaffold; and its `package.json`. Ceiling
zero from the first day. **Today, as if the pack existed: 2** (the coffee urn, the fish food). Brewing's board naming brakk is the same mistake about a culture: **1 more**.

**2. A substance is defined once.** Two substance rows, neither a kind, with one name. **Today: 3 names shared across packs, 2 more inside one.**

| Name | Rows | My reading |
|---|---|---|
| orange juice | bottling's · hospitality's | a real breach of ruling 3: keep the pressed one, and the carton extends it or goes |
| spent grain | brewing's · distilling's | a real breach: one row, which both name |
| plaster | base-library's · ceramics' cast plaster | two things; one needs its own name |
| ash (one pack) | the wood · the residue | two things; "ash wood" |
| blood (one pack) | a person's · the kitchen's | two things on purpose; name the kitchen's |

It starts at 5 and may only fall. ⚠ It compares names, so two names for one substance pass it.

## The move itself, in order
1. Sweep-2 merges; this branch takes it; `pnpm install`.
2. Run the script. Read what a default rule caught (new rows) and any new wrong-way line; fix the rules, not the mapping. Commit the mapping.
3. Apply, on a clean tree. Commit it alone, so the diff reads as renames.
4. `pnpm install` for the lock file. By hand: brewing's board, the 76 lines, the 21 pack lists, a README, the manifests' descriptions that still claim the food, the pack counts in the docs, and `deploy/needs`: **a reset**, because a
   saved thing remembers the path it was made from.
5. Regenerate the baselines and goldens (their keys hold paths and their order changes), then the resolved-rows diff: **after renaming paths, no row may resolve to anything different.** That is the strongest check there is, and it is cheap.
6. The two gates, with their tests, and the five that miss a culture's recipes. Move the trades' food tests.
7. Checks: every content gate (rows changed root), server `tsc` (tests and one line of code changed), the flavor census (it lists rows by path), every touched pack's tests, `test:near`.
8. One boot after a reset: only the installer proves that the pack order, the titles and the citations hold. Then the drive and the walk again: the food drive cooks, grows, pours and buys rows whose paths all changed.
9. The full suite once, at `/finalize`.

**Time**, from this build's own ledger (box at load 15 to 30):

| Step | Measured before | Here |
|---|---|---|
| Merge sweep-2 | 2 h 40 min with three joins | 1 to 2 h |
| Script, by-hand list, goldens, tests, gates | — | 1 h 30 min |
| Gates, one by one | 11 min for 28 | 30 min |
| `tsc`, twice or three times | 3 to 9 min each | 20 min |
| Packs' tests, `test:near` | 12 to 22 min · 25 to 59 min | 1 h |
| Boot, all 36 drive steps, the walk | 5 to 17 min · 14 steps in 40 min · 15 min | 2 h 30 min |
| **After the merge of sweep-2** | | **about 6 hours, most of it waiting** |

## Where this strains a ruling
- **"They don't ship with any food"**: cooking keeps the cuts of meat, and baking keeps bread as a substance (cases 2, 5).
- **"Seed to harvest"**: not the species (case 4).
- **"The good belongs to the food pack, and so does its recipe"**: a trade's technique is written as a recipe too (dough, mash, salt-cure, the presses, vermouth, gin). Those stay, by ruling 7.
- `review-state.md` still says this build merges before sweep-2. The newer ruling says after.
