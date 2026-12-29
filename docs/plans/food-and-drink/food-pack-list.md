# The cuisine pack: the list (2026-12-29)

What [food-pack-move.md](food-pack-move.md) rules, carried out on paper. Every file is a line in [move/mapping.tsv](move/mapping.tsv); the rules that wrote it are at the top of
[move/food_pack_move.py](move/food_pack_move.py). Counted at `01bd3a6a39`. **The move is made**: `c5fd1b1f14`, then the steps by hand ([below](#done-by-hand)).

**571 files move: 424 to the new pack, 139 to species-and-names, 6 to the cultures, 2 to sugar.** 432 of them change their path; the 139 species change only which pack ships them. Three more files go because they said a thing twice, and six
small ones are written.

## The tree
One root, one claim: `/goods/cuisine`, held by the Ministry of Trade, as every trade's is. The words are the same on both sides where the thing is the same.

```
/goods/cuisine
  idea/material/          19   what is cooked, brewed or keeps: coffee, tea, sausage, kimchi, pizza, cake, trail ration …
    cereal/ 5   fruit/ 12   vegetable/ 18   pulse/ 4   oilseed/ 3   spice/ 10   kitchen-herb/ 7   kind/ 7
  thing/
    plant/                16   field-crop/ 7   garden-crop/ 25   orchard-tree/ 7   kind/ 3
    seed/                 16   field-seed/ 7   garden-seed/ 24   tree-seed/ 7      kind/ 3
    crop/                 20   what a field gives whole: a sheaf, a root, a head
    produce/              22   what is picked: an apple, a tomato       kitchen-herb/ 7   spice/ 7   kind/ 2
    crate/                11   a crate of a crop
    food/                 21   loaves, cakes, pizza, ham, sausage, a sandwich
    drink/                 5   the coffee urn, coffee, tea, a can of cola   spirit-bottle/ 13   mixer-bottle/ 7
    larder/                9   salt, syrup, coffee and tea sacks, rations, prunes, fish food
  recipes/
    baking/ 13  breakfast/ 3  butchery/ 4  grinding/ 7  hearth/ 21  larder/ 7  supper/ 14
    cocktail/ 20  hot/ 6  poured/ 5
```
No folder holds more than 25. `garden-crop` is full: the next garden plant splits it.

## What moves

| What | Files | From | To | Ruling |
|---|---|---|---|---|
| Food crops as substances | 60 | farming 59, sugar 1 (cane) | `idea/material/{vegetable,fruit,cereal,…}` | 5 |
| Food plants, their seeds, what is picked, crates | 176 | farming 174, sugar 2 | `thing/{plant,seed,crop,produce,crate}` | 5 |
| Crop kinds whose every member moves | 15 | farming 12, base-library 3 | a `kind/` folder beside each | 5 |
| Loaves, cakes, pizza, sausage, ham, noodles, smoked fish | 21 | baking 15, cooking 5, fishing 1 | `thing/food` | 1, 3 |
| Substances only a food's recipe makes | 12 | baking 6, cooking 5, base-library 1 | `idea/material` | 3, case 1 |
| Food recipes | 69 | cooking 54, baking 13, fishing 1, wine 1 | `recipes/…` | 3 |
| Drink recipes | 31 | hospitality 26, wine 3, brewing 1, bottling 1 | `recipes/{cocktail,hot,poured}` | 2 |
| Filled bottles, the can of cola, coffee, tea, the urn | 27 | distilling 13, bottling 8, hospitality 2, cooking 3, generic-objects 1 | `thing/drink`, `idea/material` | 2, 3 |
| The pantry's sacks, rations, prunes, root vegetables and what those are made of | 13 | cooking 5, fishing 1, base-library 4, generic-objects 3 | `thing/larder`, `idea/material` | 1, 3 |
| **Crop species and the plant tree above them** | 139 | farming | **species-and-names**, same paths | 10 |
| Brakk: the beer, its wort, both recipes, its ferment | 5 | brewing | cultures, `/culture/ninefold-hold/…` | 6 |
| The Hold's place setting | 1 | base-library | cultures | 6 |
| Sugar and the sugar sack | 2 | cooking | trade-sugar | 10 |

**Two substances become one each** (ruling 10):
- **Orange juice**: hospitality's pressed juice stays; the carton holds it. What changes for a player: the carton now goes off once opened, as the pressed juice does, and a glass drunk from it counts as a 30 g squeeze where the old row said
  250 g. One line on the pressed row (`servingKg`) would settle that; it is a person's call.
- **Spent grain**: **brewing's stays.** A distiller mashes as a brewer does, mashing is the brewer's craft, and brewing needs nothing from distilling, so the arrow points one way. Distilling's own leaving is its stillage, which it keeps.
  The two sacks were the same word for word, so distilling's sack goes too.

**Six rungs of the plant tree are written** (the citruses' order, family and genus; the vine's), as this build did for every other crop, and five species name theirs. That is what keeps the folder gate under its limit (below).

## What stays, and why
- **Every trade's process and its vessels**: dough, mash, must, wash, salting, smoking, rendering, the presses, bottling's fizz; troughs, tuns, crocks, empty bottles, flour and grist sacks. Rulings 3 and 7.
- **Every trade's substances**: bread, doughs, flours, ale, wines, spirits, sodas, butter, cheese, honey, olive oil, lard, tallow, salted cabbage, pressed juices.
- **What a body gives**: cuts, muscles, blood, offal, gut, fillets, roe, eggs, milk. **What nobody eats**: flax, hemp, madder, woad, weld, kermes, clover, hay, the rubber dandelion, house plants.
- **Crockery, glasses, cutlery, cookware**: not food, and 20 trade rows name them. Place settings with them, but for the Hold's.
- **Kinds a trade's substance also extends**: vegetable, fruit, cereal, flour, oilseed, sugar, dairy, leaf, animal fat. A kind moves when every row under it moves, and only then; the script works it out.
- **Malt**: maltings' by ruling 3, but moving it out of base-library makes a circle. **Ice cream**: dairying's cream names it as what it freezes into.

Case 1. *A substance lives with whatever makes it: a field, a body, a trade's process, or a recipe.* So kimchi, sausage, syrup and cake go with their recipes; bread stays with baking because you named it.

## What the script does, and what is left
`--apply` now also writes `pack.yaml` (root, description, the one claim) and `package.json` (no `src/`), adds the pack to the root list, adds and drops lines in eight other packs, drops brakk's mash from brewing's board, merges the two
substances, gives 21 wire drives the new pack, and makes 85 single edits in 38 files, mostly tests that build a path from pieces. A second run says so and changes nothing.

- **References rewritten:** 1,046 in 451 files. **Collisions, leaves renamed, folders over 25, rows pointing the wrong way, circles between packs:** 0.
- **package.json**: cultures gains base-library, cuisine, brewing, malting; eternal-city gains cuisine, cultures, sugar and drops distilling and farming; the lounge gains cuisine and drops farming; Saxonberg gains cuisine and drops cooking; the
  test fixtures gain cuisine; distilling gains brewing; malting drops farming; sugar drops cooking.
- ⭐ **It runs the same on top of sweep-2**, whichever lands first. Tried on a trial merge of the two branches: the same 571 lines, no new row caught by a default, every single edit still finding its text, and the patch applying.

**Left for a person:**

| What | Why a script cannot |
|---|---|
| `libations-annexes.test.ts`, two assertions | They say each trade ships floor product and that the annexes' recipe folders hold six serving recipes. Ruling 3 made both false: the product and the recipes are cuisine's now. What the test should say instead is a decision |
| `PackLogic.discover.test.ts` | the number of packs, 72 → 73 |
| `species-capabilities` golden | run it with `-u`: exactly five lines change, the five species that name their rung |
| `row-folders.dirty.wire.test.ts:519` | plants a 26th recipe in hospitality's folder of 25, which keeps few recipes now; it needs another full folder of recipes, or a planted plant in `garden-crop` |
| `row-repeats`, `folders`, `material-classes`, `mass` | their counts fell, and a ratchet that is not re-pinned stops ratcheting (below) |
| The glass of orange juice | 30 g or 250 g, above |
| Words | the manifests and READMEs of cooking, baking, hospitality, farming, bottling, distilling, winemaking and brewing still say they ship the food; `docs/subsystems/templates.md:369`; `deploy/needs`' reason; the pack count in the docs |
| Where the trades' food tests live | Some 15 test files in eight trades now read cuisine. They pass, but a trade's test leans on food. A test of a crop or a dish belongs with the kernel's content tests; a test of a mechanism wants a small row of its own |

The script also prints about 85 lines where a test or a comment names a pack's folder. All but the ones above are false alarms (a test that reads base-library's wood); the tests run for this say which.

## `/goods` in the code
Searched: the server, its gates, the tools, the client, the wire harness and the docs.

**Works as it is:**

| Where | Why |
|---|---|
| Pack discovery, the installer, the boot union | a pack's root is read from its manifest; the content walk takes any folder that is not a document kind's |
| Title, the untitled check, access, committees | the roots are worked out from the claims; the longest claim wins. One claim covers rows and recipes, as wanted |
| Class lookup | the longest pack root wins. Cuisine has no code; a later `/goods` pack with some would work |
| Materials | found by `/idea/material/` anywhere in the path, never by a list of roots |
| Recipes, maturation, place settings | found by kind |
| Species | found under `/stuff/idea/species/`, where they stay. ⚠ That one **is** a fixed prefix: moving species to `/nature` will need code |
| MQL, the CMS tree, git, images, search | take any path; the CMS shows whatever levels exist, so `goods` appears by itself |
| The author surface | reads classes, not rows |
| Folders gate | a pack's root and what is above it count as addresses |

**Needs a line** ([move/goods-root-and-gates.patch](move/goods-root-and-gates.patch), 14 files; it applies before or after the move):

| Where | Without it | With it |
|---|---|---|
| Script limits (`ScriptLogic`) | a script shipped under `/goods` gets a player's small budget | the content budget, as `/trade` |
| `lint:instanceable` | a row outside `thing/` or `idea/` passes unseen | refused, as under `/trade` |
| `lint:boot-entries` | a `/goods` boot entry is not held to a reason | it is |
| The wire harness's list of roots | a `/goods` path sent where none should be goes unnoticed | noticed |

**Two left alone, on purpose.** `lint:descriptors` keeps the words of materials under `/stuff` out of magic's disguises. It never read a trade's materials and will not read cuisine's, so five cereals drop out of it; reading them all would forbid *straight*
because a carrot is. And `lint:row-repeats` offers a kind under `/stuff` to every row and any other kind only to its neighbors, so cuisine's kinds are treated as a trade's are. Offering them to everybody finds eight more pasted lines. Mend
those first, then widen it.

**The gates that look only in a pack's top folder** and so would never read brakk are eight, not five: bills, content-refs, template census (twice: menus, and the ferment's citations), menu-staff, reachability, aromas, doneness, producers.
The fix is one shared reader in `pack-roots.ts`, `shippedDocumentFiles(content, kind)`, which looks where the installer looks: the root's folder and one folder down. All eight use it in the patch (the census and menu-staff by the same rule).

## The proof
On a throwaway copy, with the script and the patch applied and `pnpm install` run; then removed.

- **Rows.** Every row was resolved before and after, and compared with the paths renamed. **Nothing differs but what was meant**: six rungs added, five species naming theirs, brakk gone from the brewery's board, three doubled rows merged.
- **References.** No old path is left anywhere in the tree. The one citation that names no row (the Ostrander's wood) is not new.
- **Types.** The server's `tsc`, which takes in every pack's code and tests: clean.
- **Gates.** 58 that read content, run on the moved copy. 43 of them were run on today's tree too, all clean. **54 pass as they are; four say their count fell and want the limit lowered. None goes over a limit.**

| Gate | Today | Moved | What to do |
|---|---|---|---|
| `folders`, subject folders | 263 of 263 | 262 | lower to 262. ⚠ Without the six rungs it would be 268: cuisine's food, drink, larder and produce folders, and the Hold's own, are named for no class |
| `row-repeats`, idea lines | 1705 of 1705 | 1704 | lower |
| `material-classes`, data gaps | 6105 of 6105 | 6090 | lower |
| `mass`, rows with neither mass nor material | 182 of 182 | 181 | lower |

Run: folders, instanceable, untitled, row-repeats, template-census, menu-staff, producers, perishable, aromas, pack-extends, reachability, shopfronts, cultures, laws, bills, content-refs, doneness, descriptors, commons, boot-entries,
material-classes, species-classes, mass, anatomy, acidity, pathogens, toxin-keys, test-content, wire-content, light-sources, ground, biome, biome-sky, locations, location-graph, fraction-schedules, capabilities, presentation, authored-prose,
kept-animals, identity, dossiers, counters, openings, the three water gates, template-scans, document-kinds, roster-stations, reason-rows, no-degree, tropes, committees-are-players, controller-resolution, command-views, deploy-needs, schema.

- **Tests.** About 140 kernel and gate test files, and the content-reading tests of 13 trades and the test fixtures. All pass but the three assertions left to a person above (two in `libations-annexes`, the pack count); the golden was rewritten and shows its five
  lines. Six fixture tests timed out while the machine was busy and pass with a longer limit.

**Not proven:** a boot (so: the real install order, the titles and the citations in a live store), any wire drive or browser walk, the client, the full suite. Recipes were checked by the gates and by the kitchens' tests, not by the row comparison,
which reads rows only.

## The note for CLAUDE.md and content-packs.md, when the move lands
In CLAUDE.md, *The five namespace axes* becomes six, with this row after `/trade`:

> | **what you get** | **`/goods/<pack>`** | what is made or grown for people to use: a pack of goods, its rows at `/goods/<pack>/<branch>/…` and its documents at `/goods/<pack>/<kind>/…`, under one claim. It depends on the trades; no trade depends on it |

and beside it: *a substance has one owner, the trade whose process makes it (or the pack that grows it); as many goods are made of it as anybody likes.* In *Instanceable Lives in…*, `/goods/<pack>/<branch>/…` joins the list of roots. In
content-packs.md: the same row in *The shape of a pack*, cuisine in *The shipped packs*, the count (73), and "goods" on the *who makes · who owns* line of the claims. `document-store.md`'s table of namespaces wants the row too, and the
comment on the Ministry of Trade's own row (`/trade/*` and `/stuff/*`).

## Two gates, proposed
**1. A trade never depends on a pack of goods.** Reads every row's data, `extends:`, class and `recipe:` word, every path in shipped code, and `package.json`. Ceiling zero from the first day: **0 on the moved tree.**

**2. A substance is defined once.** Two substance rows, neither a kind, with one name. **3 on the moved tree**: plaster (base-library's and ceramics' cast plaster: two things, one needs its own name), ash (the wood and the residue) and blood (a
person's and the kitchen's). It may only fall. ⚠ It compares names, so two names for one substance pass it.

## The move, in order
1. `python3 docs/plans/food-and-drink/move/food_pack_move.py`. Read what a default rule caught and any single edit whose text is gone. Commit the mapping.
2. `--apply --root .` on a clean tree; `git apply docs/plans/food-and-drink/move/goods-root-and-gates.patch`; `pnpm install`. Commit the move alone first, so the diff reads as renames.
3. `--dangling`: it must find no old path. (`/stuff/idea/material/wood` on the Ostrander's hull names no row today either.)
4. What is left for a person, above. The goldens: `species-capabilities` again (five species gain a rung, nothing else may change), then the resolved-rows diff: after renaming paths, no row may resolve to anything different but those five.
5. Lower the four limits that fell (the gates print the numbers).
6. The two new gates. `tsc`, the content gates, the touched packs' tests, `test:near`.
7. One boot after a reset (`deploy/needs` already says reset; its reason wants the move in it), then the drive and the walk again.

**Time:** the script, the patch and the install take 3 minutes; the by-hand list and goldens about an hour; checks as before, about 4 hours, most of it waiting.

## Where this strains a ruling
- **"They don't ship with any food"**: cooking keeps the cuts of meat, and baking keeps bread as a substance. You have seen both (ruling 10).
- **One root for content and documents**: true of cuisine. Not of the cultures, whose brakk is written at `/culture/ninefold-hold/…` for both but sits in two folders of the pack; the path is one, which is what a committee is given.

## Done by hand
Steps 3 to 6, 2026-12-29. Step 7 (the boot, the drive, the walk) is not.

- **`libations-annexes`** says what is true now: the floors sell cuisine's goods, all but the bag of ice and Veshko's own bottle; each floor's count; no trade ships a serving recipe. Its check that a hand asks a price for every key had compared nothing since the
  stock took the lines over from the goods; it works again, and names the one key with no price of its own (the reference world's tea, which goes up at the default).
- **Orange juice**: `servingKg: 0.25` on the one row. A recipe states its own measure, so the screwdriver takes its 150 ml; a pour by hand takes a glass, or all there is.
- **`row-folders` step 12** plants its 26th file in `garden-crop`.
- **Tests**: five whose every row is cuisine's (the larder, curing, wheat, produce nutrition, cane inversion) are in `test-fixtures/src/__tests__/cuisine/`. The others stay with their trade and open cuisine's rows by file, which needs no dependency.
- **Two kernel tests the script missed**, for they build a path from pieces: the place-setting fixtures (the Hold's setting is its culture's) and `Kinetics.flavor` (the allium kind). `test:near` cannot see such a test; the 249 kernel tests that read shipped rows were run by name.
- **Two gates**: `lint:goods-packs` (0; it also follows what a trade's dependencies depend on, and does not read tests) and `lint:one-substance` (0, with three words that name two things listed by row: ash, blood, plaster).
- **For the owner**: *plaster* is two substances with one word, the powder and the set cast. A second word would be a player's to read, so none was chosen.
