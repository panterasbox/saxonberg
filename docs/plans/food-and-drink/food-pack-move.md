# The food-and-drink pack: what moves, what stays (owner, 2026-12-29)

⛔ **Nothing moves until sweep-2 (!937) has merged and this branch has taken it.** Until then: the list and a script that can be run again.

## The rulings
1. **Food is a pack of its own**, `food-and-drink`: content only, no `src/`. *"the cooking and baking trades stay what they are but they don't ship with any food."* `base-library` and `generic-objects` are to shrink to
   almost nothing over time, in favor of packs like this one.
2. **Drinks go in it too.**
3. ⭐⭐ **One owner for each substance; as many goods made of it as anybody likes** (*"yes that split feels right"*).
   - A **substance** (a material: ale, red wine, bread, dough, flour, butter) belongs to the trade whose process makes it. There is never a second one: two would be two different things to a palate, to a pile and to a pour.
   - A **good** (what is bought, ordered or served: a loaf, a pizza, a bottle of red, a pint, a cocktail) belongs to the food pack, and so does its recipe.
   - Another pack's version of a good `extends:` it and states only what differs, as Market Street's bags and bottles do. A really different stuff is a new substance that extends its kind and carries its tags (brakk is a beer).
4. **The food pack depends on the trades, never a trade on the food pack.** Recipes ask by tag, not by row. A gate holds it.
5. **What a field grows to be eaten or drunk goes with the food**, seed to harvest (hops, juniper, grapes, agave, tea, coffee and cocoa too). Farming keeps soil, beds, tools, hay, clover and what nobody eats (flax, hemp, madder, woad, weld).
6. **Brakk goes with its culture** (Ninefold Hold), not with brewing nor with the food.
7. Techniques stay with their trade (salting, smoking, rendering, dough, wort, must, the mash), and so do its tools and commands. Smells, tastes and sensations stay in `base-library`: milk, flour and blood speak them.
8. The kitchen gets storage of its own, later, with the bar's money.

## Open, to be answered by the list, row by row
- A material whose grower is a crop (tomato, hops): the substance's owner is whoever grows it, so it goes with the crop.
- A cooked substance with no trade behind it (kimchi, sausage, black pudding, simple syrup): its process is a recipe. Which side, by rule 3?
- Where a culture's own things live: `/culture` is a tree of documents today, and brakk is a material, a recipe, a maturation profile and a keg.
- Which trade still names a food row by path, and what replaces it.
