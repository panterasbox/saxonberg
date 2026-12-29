# The cuisine pack: what moves, what stays (owner, 2026-12-29)

⭐ **It does not wait for sweep-2 (!937)** (owner, 2026-12-29: *"why do we have to wait on sweep-2?"*). Measured: the two builds share 82 files, 17 of them in conflict, and none of the rows that move. Neither depends on the other; whichever merges
second takes the 17 files, an hour or two.

## The rulings
1. **Food is a pack of its own**, named **`cuisine`** (first called `food-and-drink`; *that name is out*): content only, no `src/`. *"the cooking and baking trades stay what they are but they don't ship with any food."* `base-library` and `generic-objects` are to shrink to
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

9. ⭐⭐ **Its root is `/goods/cuisine`, for content and documents alike** (*"I want the content and document trees to mirror each other … so we can assign the same paths to the same committee members"*; *"okay this works for me"*).
   Content sits at `/goods/cuisine/<branch>/…` (`thing`, `idea`), documents at `/goods/cuisine/<kind>/…` (`recipes`), as a trade's do under `/trade/<industry>`. One title claim covers both.
   - `/goods` answers *what you get*: what is made or grown for people to use. Later: clothing, furniture, tools, arms, tableware. `/trade` is how it is made.
   - Species, materials and smells are not goods; they are there before anybody made anything. They stay where they are now, for a build of their own, perhaps under `/nature`.
   - ⛔ Never `/stuff/<pack>/` (`Stuff` is the live object, and a document is not one), nor `/library` (a trade is one too), nor a root at the very top.
10. The list's other calls stand (owner saw them, 2026-12-29): crop species go to species-and-names; raw cuts of meat stay with cooking; bread and dough as substances stay with baking; brakk and the Hold's place setting go to the culture; sugar and its
    sack to the sugar trade; Market Street's goods stay and re-point; orange juice and spent grain, each defined twice, become one.

## Open, to be answered by the list, row by row
- A material whose grower is a crop (tomato, hops): the substance's owner is whoever grows it, so it goes with the crop.
- A cooked substance with no trade behind it (kimchi, sausage, black pudding, simple syrup): its process is a recipe. Which side, by rule 3?
- Where a culture's own things live: `/culture` is a tree of documents today, and brakk is a material, a recipe, a maturation profile and a keg.
- Which trade still names a food row by path, and what replaces it.
