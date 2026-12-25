# Flavor slate — dishes that taste of what went into them

> ⭐ **Absorbed by [food-and-drink-slate](./food-and-drink-slate.md)** (2026-12-25), Parts 3 and 5, which re-verified the
> gaps below. Gap 6 is stale: `trade-hearth-cooking` no longer exists (it became `trade-cooking`).

> **Status: UNBUILT** — audited 2026-11-28 (the owner: *"for cooking and baking and anything we need for
> tastes do we have everything we need?"*). What ships: five closed tastes (sweet · salty · sour ·
> bitter · umami, g/kg, `lib/material/Edibility.ts`), 134 aroma documents (`base-library/content/aromas/`),
> about 147 of ~167 edible materials authoring both tastes and smells, and ⭐ **bulk payloads that taste of
> their makeup** — drinks and pot dishes blend their ingredients by mass fraction
> (`TasteModality.flavorOf`; nothing authors a per-dish flavor). The palate's liking read ships
> ([metabolism.md](../../subsystems/metabolism.md) § *Aroma, taste and the palate*).
> **Left:** solid dishes tasting of their ingredients · heat changing flavor · the missing sensations ·
> the pantry · a seasoning step · `trade-hearth-cooking`'s empty pack
> **Size:** a build

Why it matters: the bar and the lounge's palate design ([daves-bar-slate](../world/daves-bar-slate.md)
§ *What a drink is for*, B1 and B5) makes **liking restore equanimity** and **cooking's variety come from
different palates** — which only works if dishes actually differ. The mind build
([mind-slate](../engine/mind-slate.md) § *The build, scoped*) does not wait on this; it needs only the
liking read.

## The gaps (audit, 2026-11-28)

1. **Solid dishes taste only of their own material.** With no interior payload, `flavorOf` falls back to
   `thing.getMaterial()` and ignores the makeup crafting records on the item — a loaf or a cured cut
   tastes like its single row.
2. **Cooking does not change flavor.** `cookedAtK` is recorded and nothing on the taste or smell path
   reads it: no browning, no Maillard, roasted and boiled alike. The aromas exist (`sugar/caramel`,
   `burnt-sugar`, `char`, `flesh/cooked-meat`) only on fixed rows.
3. **Missing sensations** — chili heat (no field, no aroma) · menthol's cooling (only `green/mint`) ·
   astringency (`tannin` only as a smell) · richness from fat (a nutrient and aromas, no mouthfeel) ·
   texture (solidity and porosity exist; the palate does not read them) · serving temperature (`liking()`
   takes none) · carbonation (a tag that changes prose) · alcohol's burn (aromas and toxicity, no burn).
4. **A thin pantry** — absent: black pepper, chili, cinnamon, cumin, garlic, onion, nutmeg, clove,
   thyme, basil, mustard, soy, fish sauce, bacon, ham, salami; ginger only as ginger beer; five
   `EdibleHerb` rows (mint, juniper, saffron, hay, mulberry leaf). Present: lemon, lime, orange,
   grapefruit and their juices; wine vinegar; olive oil, tallow, lard, butter; soft and hard cheese,
   ricotta, curds; cures as processes, sausage, black pudding.
5. **No seasoning or sauce step for food** — `garnish` is drinks-only.
6. **`trade-hearth-cooking` holds no content.**

## Open

1. Which sensations are tastes, which are aromas, and which are new channels — chemesthesis (heat,
   cooling, astringency) is neither taste nor smell in real physiology.
2. Whether heat's effect on flavor rides the shipped kinetics evaluator (cooking-slate's *doneness onto
   the one kinetics evaluator*).
3. How regional cuisine (biome, anthrome, season — daves-bar B5) picks the pantry's first rows.
