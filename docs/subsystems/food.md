# Food

What a dish is, what it does to whoever eats it, and what a person makes of it. Food has no system of its own: each
part below lives with the substrate it is one case of. This page says what the parts are, how they meet, and who owns
each.

One rule holds them together. ⭐ **No row and no recipe says what a dish tastes like, feeds, or does to you.** A
material says what it is; the dish records what went in and what was done to it; everything else is read off that
record, by whoever is asking.

## What a dish records

Every food, a bowl of soup or a loaf, carries one record. The mint writes it, by either route (`cook` or by hand), and
every pour, cut, bite and craft folds it.

| recorded | what it is | owner |
|---|---|---|
| `makeup` | the materials that went in, as shares of the mass, each with how far heat has changed it | [bulk](./bulk.md#one-record-by-mass--and-servings-derive-ceramics-re-plan-r1-d1) |
| the recipe | its word: the name, the look, the discipline | [crafting](./crafting.md) |
| `choices` | what the cook chose to put in (*with olives*) | [crafting](./crafting.md#cooking-with-choices-food-and-drink-d21-d22) |
| smoke, dissolved doses, formed poison, the heat it reached | what the makeup cannot say; on a piece, `Fresh.imparted` | [spoilage](./spoilage.md) |
| maker, grade, owner | whose work it is, how good, whose it is | [crafting](./crafting.md), [chattel](./chattel.md) |

A pool keeps it on its `BulkPayload`; a piece keeps the same record in its own fields. `BlendLabel`
(`lib/metabolism/BlendLabel.ts`) is the one reader: tastes, smells, sensations, nutrients, poisons and tags all come
from it. A dish made of another dish holds that dish's parts, so a sauce is still tomatoes in the pizza it went on.

A bottled or grown thing nobody made here has a material and no parts, and is read off its own row.

## Heat and flavor

Cooking is chemistry on the parts. A material kind states its `kinetics:` changes with a `flavor:` (what fades, what
arrives): proteins cook and brown, sugars caramelize, an onion turns from sharp to sweet over an hour, anything
blackens. The craft applies the working's heat for the recipe's hold; the food's own thermal clock goes on after.
Water stops a pot at its boil, so nothing browns in soup, and the same cut boiled and seared is two dishes with no
table saying so. See [spoilage § Kinetics](./spoilage.md#kinetics--what-a-substance-does-by-itself-over-time) and
[thermal](./thermal.md).

## Sensations

A burn, a bite, a cool, a fizz, a pucker: what a mouth feels that is neither taste nor smell. Each is a `sensation`
document any pack ships, and a material says how much of it it brings. Alcohol's burn, fat's richness and the food's
own temperature are worked out and never authored. See [metabolism § Aroma, taste and the
palate](./metabolism.md#aroma-taste-and-the-palate).

## Choices

A recipe's slot may be optional, take one of a list, or take up to a number of things. The plain dish is the recipe
with nothing chosen; the name says what was. See [crafting § Cooking with
choices](./crafting.md#cooking-with-choices-food-and-drink-d21-d22).

## Portions, and a bite

A pizza, a loaf, a pie, a roast or a wheel is divided: `cut` it neat with a knife, pull it apart without, take a slice
away, or eat one off the whole. A mouth takes a portion or what a sitting holds, whichever is less, and the rest stays
where it is. `Bite` is the one arithmetic of how much, for people and animals both. See [crafting § A whole food in
portions](./crafting.md#a-whole-food-in-portions-food-and-drink-2026-12-26) and [metabolism § A
bite](./metabolism.md#a-bite-takes-its-own-weight).

Whatever the kitchen picks for you, you can say yourself: the fire and the cookware (`cook … on <fire> using <pan>`), how
many portions (`cut pizza into 6`, from 2 to 24, before it is cut), how much (`eat 2 slices from pizza`, `eat roast
--amount 100g`) and what with (`with fingers`, `with fork`). What is named is used, or refused, and never swapped. How many
portions a word means is `Portioned.portionsAsked`, for a hand and for a mouth.

## Seasoning

`season` adds a pinch of whatever says it is a seasoning to a dish, a piece or a pot being filled. It is still the same
dish by the same cook. Too much salt can be tasted and not taken out. `3 pinches of salt` counts the seasoning's own
measure, `--amount 5g` weighs it, and several go in at once or none does. See [crafting §
Seasoning](./crafting.md#seasoning-food-and-drink-2026-12-26).

## Keeping

Salt, sugar, drying, smoke, cold and acid each slow what spoils food, by what they do to its water, its acidity or its
heat. A crock of cabbage makes its own acid. See [spoilage](./spoilage.md) and [maturation](./maturation.md).

## Palates

Two people disagree about one dish. What somebody likes was born with them, was raised into them by the foods of the
place they grew up, and is learned by eating: a month of anything makes it better liked, and it fades. Five of the same
thing running and it palls. An authored person keeps what they learn. See [metabolism](./metabolism.md#aroma-taste-and-the-palate) and
[culture](./culture.md).

⛔ Nobody is told their own tastes, or anybody else's, and no line says what a food says about the person eating it.

## The meal

Sit down to food and you eat it a bite at a time, over a few minutes, free to talk; the room is told twice. Standing,
or with `--quick`, it goes down at once. The two feed exactly alike, so nobody loses by never sitting down. A meal
finished in company is remembered more fondly, and is what the table's tropes read. See [metabolism § A
meal](./metabolism.md#a-meal) and [narrative](./narrative.md).

## Diet

`diet` keeps what a person says they don't eat. Somebody in the same place may ask; nobody else is answered. It stops no
mouth. An authored person passes over what they decline. Several may be named at once, and sixteen in all. See [metabolism § What a person says they don't
eat](./metabolism.md#what-a-person-says-they-dont-eat).

## Settings

`arrange` lays a table to a pattern, any pieces somebody names (`with "silver forks"`) before the rest: a `place-setting` document, chosen by name, by the house's rule or plain. A laid
table is only the pieces standing on it. See [spatial § `arrange`](./spatial.md#arrange-a-surface-laid-to-a-pattern).

## Who eats what

An authored person who is hungry, or off shift with company, ranks what the boards in reach sell by what they expect to
like, at no more than a quarter of what they have, and pays with their own card or coin (`Patron`,
[behavior](./behavior.md)). What they learn to like lasts until a restart; a usual drink is `favorites` on the row.

## Stew's kitchen

Dave's Bar has a kitchen, and its cook is Stew's second seat. Nobody orders: a room of the lounge with somebody in it
and no pie is owed one, and he bakes the next in turn that he has the makings of and carries it there. The restroom comes first. A pie is
nobody's once he sets it down (`Chattel.setOutBy`), so `look` names no owner, and a hungry hand of the house may have a
portion of one standing in the kitchen. ⭐ Once a game day he leaves one there for them, whoever is in the lounge (R31). What he bakes
with is on the bar's par sheet like the gin, so a bare shelf is a night with no pizza. ⚠ Garlic, basil and oregano turn within a day
in those rooms, so pies last hardly longer than that past the last delivery, however much was laid in. The brain is `caters` ([behavior
§ `caters`](./behavior.md#caters-food-taken-to-people-food-and-drink-w18)); every word and place in it is the seat's
row, so another house's cook is rows.

## Where it ships

The food and drink themselves, the crops they come from and every recipe for them are the **`cuisine`** pack's, at
`/goods/cuisine`. A trade ships how a thing is made and the substance its process gives: dough and bread are baking's, ale
is brewing's, a cut of meat is cooking's. So a substance has one owner, and any number of goods are made of it. The goods
depend on the trades and never the other way: a trade asks for *any grain*, by tag. A culture's own food is its culture's
(brakk is Ninefold Hold's). See [content-packs](./content-packs.md#-a-trade-and-a-pack-of-goods).

## Writing a food

- **A raw food** is a material row: what it is made of, a few tastes in grams a kilogram, a smell, its water, and the
  kind that says how it cooks. State nutrients in milligrams a kilogram.
- **A dish** is a recipe row: what goes in, how hot, how long. Write a sentence for how it looks, ending in the food.
- **A food people divide** says its portions and their noun on the recipe.
- `lint:producers` refuses an ingredient nothing in the realm can make.
