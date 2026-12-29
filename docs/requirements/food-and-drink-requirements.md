# Food and drink — requirements

> **Agreed** with the owner, 2026-12-25 (*"sure this is all fine"*), with one change: **nobody orders pizza**. Stew brings it. Lines
> marked **⟡** were written after the first agreement; lines marked **◆** after the last, and are read at review.

**Kind:** feature
**Leads from:** kernel — first consumers: Dave's Bar's menu, the lounge's pizza, and the testbed's cookhouse, café and house
kitchen.
**Scope estimate:** ~17 waves · 36 blocking-drive steps · packs: platform, base-library, species-and-names, cultures,
morality-commons, water, the food trades (cooking, baking, milling, malting, brewing, distilling, winemaking, bottling,
hospitality, dairying, farming, ranching, fishing, sugar), eternal-city, panterasbox-lounge, test-fixtures · ⚠ shared mechanisms
change (what a dish is made of, how it tastes, what it feeds, how a person eats, how an NPC picks food), so the plan owes a
consumer census of every food and drink that ships.

*A dish is its ingredients and what was done to them. Whether you like it depends on how you were born, what you grew up on and
what you have eaten since. Eating it can be a bite on the road or an hour's company.* This build makes the food trades complete
enough that a new dish is a recipe and nothing else, gives players and NPCs real tastes, makes the meal an act worth sitting down
for, puts free pizza in the lounge, and gives the lounge the cushioned floor people will eat it on. Seeding slates:
[lounge-slate](../slates/world/lounge-slate.md) § *The alpha: you live here* item 1, and
[food-and-drink-slate](../slates/trades/food-and-drink-slate.md) (its
Part 2 is the survey and Part 9 the reuse ledger the plan accounts for).

⭐ **One build, not two.** The pizza alone needs toppings, slices, new crops, palates, the meal and Stew. Splitting would taste
and drive the same dishes twice.

## What already exists

- **Cooking**: `cook`, `plate`, `cure`, `smoke`, `butcher`, and by hand `pour` / `stir` / `knead` / `heat`; 26 cooking recipes,
  6 baking; browning, doneness, spoilage and contamination are real.
- **Drink**: 26 bar lines, `order`, `mix`, `serve`; malting, brewing, distilling and winemaking as trades; `steep`.
- **Eating**: `eat` (one instant act; a whole item goes, a dish loses a portion), `drink`, `sip`, `taste`, `smell`. A clean
  utensil in reach is used and dirtied. Several people can already eat from one dish.
- **Liking**: a palate that is born, acquires tastes, takes against what sickened it, and rewards a liked mouthful with a lift
  of the mind.
- **Culture**: Terminus and Ninefold Hold, with an upbringing set once per person.
- **Water**: a tap, a well, a river. ⭐ Dirty river water already makes the drinker ill with no visible sign, and boiling
  already makes it safe.
- **Venues**: the bar (stools, a counter), the lounge (no table), and in the testbed a cookhouse with a menu, a café and a house
  kitchen.
- **House customs** as norms that never refuse; **hands that carry illness**; dishes that are claimed, dirtied and washed.
- **Stew**, on the bar's cleaner seat, around the clock.

**Does not work today:** barley cannot be malted, so beer, whisky, gin and vermouth have no path from the ground; a dish cooked
in one act forgets its liquids; every loaf tastes alike; nothing in a recipe can be a choice; no tomato, onion, garlic, potato,
rice, bean, mushroom, chili or pepper exists.

**Therefore what is genuinely new here is** the meal, seasoning, arranging a table, saying what you don't eat, taste that comes
from upbringing, choices in a recipe, the larder, the kitchen, and the check that every ingredient can really be got.

## Goals

- Every ingredient every shipped recipe asks for can be produced from ground, water, plant or animal, in the shape the recipe
  wants, and stays that way.
- Two cooks who put the same things in a pot get the same dish, whichever way they made it.
- A person can predict how a dish will taste from what went in and what was done to it.
- An author can write any of the eight named dishes (§ *The examples it ships*) with rows alone.
- A person's tastes come from birth, upbringing and life, change as they live, and are found out by eating.
- NPCs eat and drink what they like, and still like it after a restart.
- Eating together takes real time and costs nothing to skip.
- Nobody is stranded hungry or thirsty in the launch world.
- Free pizza reaches any occupied lounge room.
- The lounge's floor is where people sit, eat and sleep, and arriving or leaving there reads as waking or dozing off.

## Non-goals

| not here | where it goes |
|---|---|
| hunting and gathering as trades | [hunting-slate](../slates/trades/hunting-slate.md); the owner ruled them not needed for food |
| whaling | nowhere new; its meat is accepted as meat |
| real parents' taste genes | [lineage-slate](../slates/society/lineage-slate.md) § *The demo*; this build leaves the seam |
| an allergy that harms you | [apiculture-slate](../slates/trades/apiculture-slate.md) § *The allergy seam* |
| the pie that shifts with who is in the room | [lounge-slate](../slates/world/lounge-slate.md) |
| Stew's battery, wear and spare parts | [mind-slate](../slates/engine/mind-slate.md) § M6 |
| the first-ever waking's own line, and the regulars greeting only the newly woken | lounge-slate § *The alpha: you live here* items 2–3; the bartenders' lines wait for their full profiles |
| ordering pizza from a room; toppings, screens or games that decide who sits where | lounge-slate § *The room as an arrangement* |
| the wall TV and its remote | [screens-and-channels-slate](../slates/client/screens-and-channels-slate.md) § 7 |
| food foraged in the wild as an activity | the slate, Part 5 (the wild plants' rows ship; nothing gathers them) |
| other cultures' foods | [culture-slate](../slates/world/culture-slate.md), as each culture is built |
| hot and cold spots within one pan | nowhere, deliberately (cooking-slate, settled) |
| calories, diet scores, comments on how much anyone eats | nowhere, deliberately (lens 4) |

## Placement

- **Kernel**: what a dish remembers, how it tastes and feeds, the palate, the meal, recipe choices, seasoning, arranging, what a
  person doesn't eat. A private copy of the game wants all of them, and no one trade owns them.
- **The trades**: each new crop, process and recipe belongs to the trade that makes it. A second kitchen, bar or café needs no
  code.
- **Settings for a table, sensations and seasonings are rows** any pack can add.
- **The cultures pack**: what each people grows up eating. **The lounge pack**: the kitchen, Stew's second seat, the pizza line.
- **The testbed**: every workshop and dish that is not the bar's or the pizza.

## Collisions

- **Every food and drink in the game changes taste** the moment dishes remember their ingredients. All 26 bar lines are tasted
  before and after and read by a person.
- **The cheese wheel** is divided with `split` today. It moves to `cut` with every other food.
- **`offer`** is the taming scene for animals. That scene does not change; people join it.
- **Stew is the cleaner.** Baking and rounds must not leave the restroom unkept.
- **The lounge room** has no table or cushions, and its description names armchairs, a couch and a coffee machine. The floor, the
  table and the description change together, in every room the lounge opens. The console, the stairs and the bar door stay.
- **How you slept** is told in two ways today, well or badly. A middling night gets its own words, so bedrolls and straw, which
  rate the same as the cushions, read differently too.
- **The bar's stock, par sheet and Market Street** are being edited by the front-page build now; this build merges after it.
- **Wearables** owns *implicit parents* and new house norms; **sweep-2** moves
  the sign-in and sign-out code the lounge's lines attach to.
- **The Hinkley kitchen, the cookhouse and the café** gain the wider cookware and must still cook what they cook today.
- **Rations, dog loaf and animal feed** pass through the same change; a kept animal must still eat.

## The surface

### The command sheet

| syntax | what it does | |
|---|---|---|
| `eat <food> [with <utensil>] [--quick]` | sitting: a meal. Otherwise, or with `--quick`: a bite, as today | changed |
| `cancel [eating]` | stops the meal; what is left is left | as shipped |
| `cook <dish> [with <ingredient>, <ingredient>…]` | chooses the optional parts and toppings | changed |
| `cut <food> [with <tool>]` | into portions: a pizza, loaf, pie, roast, cheese wheel | changed |
| `offer <food> to <someone>` | a person may accept or refuse; animals as today | changed |
| `get slice from pizza` | one portion as a thing you can carry; a wedge, a slice of bread or pie the same way | changed |
| `order "tasting flight"` | four small pours, at the bar | as shipped, new menu line |
| `season <food> with <seasoning>` | adds a pinch, a spoonful or a splash | **new** |
| `arrange <table> [for <n>] [as <setting>]` | lays places from what is on hand | **new** ⟡ |
| `diet` · `diet <person>` · `diet add <food>` · `diet remove <food>` | what you don't eat, or what someone here has said | **new** |

- ⟡ **`arrange` replaces `set table`** (the owner: *"probably needs to be retought"*). `set` reads as a setting, and `lay` is the
  fisher's. Arranging pieces on a surface to a pattern is one act, so a shop window or an altar can use it later as rows.
- **No verb for a toast**: `;toast` is an emote. **None for infusing**: `steep`. **None for pickling, fermenting, freezing or
  carbonating**: put it in the crock, the salted ice or the pressure bottle and wait.

### How a person gets the verb

| verb | from | without it |
|---|---|---|
| `eat`, `season`, `arrange`, `offer`, `diet` | every person has them, anywhere | animals, and Stew for `eat`: *You can't eat.* (shipped) |
| `cook` | the hearth or stove, as today | as today |
| `cut` | as today; food needs no tool | — |
| `order "tasting flight"` | the bar's menu | elsewhere: *There's nowhere to order from here.* (shipped) |

### The transcript

**A meal**
```
> eat pizza
You settle in with a slice of red pizza.
It tastes savory, sour and a little sweet. It is delicious.
  (you talk; a bite goes down now and then)
You finish the slice.

> eat pizza                           (standing, or --quick: the shipped line)
You eat the red pizza with your fingers.
```

| when | line |
|---|---|
| already eating something | *You're already eating the soup.* |
| `cancel`, standing up or walking off | *You leave the rest of the soup.* |
| you fill up partway | *You're full, and leave the rest.* |
| the dish is taken or runs out | *The bowl is empty.* |
| hot food in a hurry | *You hurry a mouthful of the soup, and it burns your tongue.* |
| ⟡ tasting anything with a burnt tongue | *Your tongue is too sore to taste much.* |
| too full to start | *You're too full to eat the soup.* (shipped) |

**Cooking with choices**
```
> cook pizza with olives, mushrooms
You cook a red pizza with olives and mushrooms.
```

| when | line |
|---|---|
| bare `cook pizza` | the plain dish: *You cook a red pizza.* |
| not in reach | *There are no olives in reach.* |
| not something it takes | *A pizza doesn't take cobblestones.* |
| too many | *A pizza takes up to three toppings.* |
| a dish with no choices | *There's nothing to choose in a baked custard.* |

**Cutting**
```
> cut pizza
You cut the pizza into eight slices.
```

| when | line |
|---|---|
| no knife | *You pull the pizza apart into eight ragged slices.* |
| a roast with no knife | *You tear the roast into rough pieces.* |
| already cut | *It's already in slices.* |
| cutting raises crumbs or a burnt crust | nothing extra: `look` shows it |

**Seasoning**
```
> season stew with salt
You add a pinch of salt to the stew.
```

| when | line |
|---|---|
| no `with` | *Season it with what?* |
| none in reach | *There's no salt in reach.* |
| not a seasoning | *You can't season food with a lantern.* |
| not food | *You can't season a stool.* |
| too much | no warning: `taste` tells you |

**Arranging a table** ⟡
```
> arrange table for 4 as tea
You lay four places for tea. You're two cups short.
```

| when | line |
|---|---|
| everything there | *You lay four places.* |
| no number | one place for each seat |
| nothing to lay | *There's nothing here to lay it with.* |
| already laid | *The table is already laid.* |
| unknown setting | *You don't know how to lay a table as "banquet". You know plain, bar, shared, hold and tea.* |
| not a surface | *You can't lay places on a lantern.* |
| more places than fit | *There's room for six.* |

**Offering food to a person**
```
> offer soup to Iffy                   Iffy sees:
You hold out the soup to Iffy.         Wren holds out a bowl of soup to you. Eat it? (yes/no)
Iffy takes a mouthful.                 You take a mouthful of the soup.
```

| when | line |
|---|---|
| they refuse | *Iffy shakes their head.* |
| no answer | *Iffy doesn't take it.* |
| asleep or unconscious | *Iffy can't eat right now.* |
| full | *Iffy is too full.* |
| Stew | *"I have no use for it," Stew says. "Thank you."* |
| an animal | every shipped line, unchanged |

**What you don't eat**
```
> diet add meat
You don't eat meat. Anyone with you can see that.
> diet
You don't eat meat or milk.
> diet Iffy
Iffy doesn't eat meat.
> diet remove meat
You eat meat again.
```

| when | line |
|---|---|
| nothing declared | *You haven't said there's anything you don't eat.* |
| they have declared nothing | *Iffy hasn't said.* |
| not in the room | *Iffy isn't here.* |
| already declared | *You've already said so.* |
| wasn't declared | *You never said you didn't eat meat.* |
| an unknown word | taken like any other (R32) |

You may name a kind (*meat, fish, milk, eggs, nuts, wheat, alcohol*) or any one ingredient. Eating it anyway says nothing.

**Taking a portion** ◆
```
> get slice from pizza
You take a slice of red pizza.
```

| when | line |
|---|---|
| it hasn't been cut | *You pull off a ragged slice of red pizza.* |
| none left | *There's no pizza left.* |
| hands full | the shipped line |

**The tasting flight** ◆ (3 zorkmids)
```
> order "tasting flight"
  …the bar's shipped ordering lines…
> look flight
Four small glasses on a board: a dark ale, a dry red wine, a daiquiri and a gin and tonic.
```

**Pizza.** Nobody orders it (the owner: *"I'm not really sure how I want ordering to work from the lounge"*). Stew brings one to a room
with people in it and no pie:
```
Stew sets a red pizza down on the low brass table. "Mind. It is hot."
```
If the kitchen runs short, no pie comes until the bar's next delivery, and nothing announces it.

**The lounge** (owner: the floor is in) ⟡
```
> look
The Lounge
A low-ceilinged room with no furniture to speak of, because the floor is the furniture: rugs laid over rugs, sharp
geometric patterns beside faded ones, and floor cushions stitched with fans, brought from everywhere by whoever passed
through. In the middle stands one low brass table. Someone has taped up a hand-lettered sign that just reads BE NICE.

A doorway north opens onto the warm light of Dave's Bar. Stairs lead down to the restroom.
```

| when | line |
|---|---|
| `look cushions` | *Fans, chevrons and sunbursts, no two from the same place. They are deep enough to sleep on.* |
| `look table` | *Brass, knee-high and wide enough for a pizza.* Then what is on it |
| `sit` | *You sit down on the cushions.* |
| you wake there after a night away | *You slept all right.* A clean, warm night in a real bed is still *You slept well.* |

**Tasting.** The shipped shape stays: *It tastes … It smells … You pick out … You like it.* New words join it:
*hot enough to make your eyes water · cool on the tongue · dry in the mouth · fizzy · rich · scalding · stone cold · burnt.*

### What others see

| act | line |
|---|---|
| sitting down to eat | *Iffy sits down to a slice of red pizza.* |
| finishing | *Iffy finishes the slice.* (never each bite) |
| leaving it | *Iffy leaves the rest.* |
| a quick bite | the shipped line |
| seasoning | *Iffy adds salt to the stew.* |
| taking a portion | *Iffy takes a slice of red pizza.* ◆ |
| cutting | *Iffy cuts the pizza into slices.* |
| cutting with no knife | *Iffy pulls the pizza apart.* · a roast: *Iffy tears the roast into pieces.* |
| arranging | *Iffy lays the table.* |
| offering · taking it · refusing | *Wren holds out the soup to Iffy.* · *Iffy takes a mouthful.* · *Iffy shakes their head.* |
| `look` at someone eating | *Iffy is eating a slice of red pizza.* |
| `look table` | the places and what is on them; half-eaten food says so |
| someone logs out in the lounge | *Iffy stretches out on the cushions and drifts off.* |
| someone logs in there | *Iffy stirs on the cushions and sits up.* |

`diet` is private to the asker: nobody is told you looked.

### Names

`season` · `arrange` · `diet` · `--quick` · **the settings** *plain · bar · shared · hold* · **the dish** *red pizza*, *red pizza with olives*, *white pizza*, a *slice* · *tasting flight* ·
**the place** *the kitchen* · **Stew's seat** *cook*. · **the lounge's** *cushions* and *low brass table*. ⚠ *Meal*, *palate* and *upbringing* are never printed. ⟡ *tea* above is an
example an author adds; it ships in the testbed so `as` has something to choose.

### Defaults and settings

- **Sitting anywhere makes it a meal** (R1): a chair, a stool, the ground, the lounge floor. In the saddle, walking or standing is
  a bite.
- **A meal is about three to five real minutes** for a full portion, and less for less.
- **A bite feeds you exactly as well as the same food eaten slowly.**
- **The place's setting is the default**, from its house rules; with none, *plain*. The game never picks a setting from anyone's
  culture. (A table stating its own was dropped at review, 2026-12-27: `as` already says it.)
- **The cushions** rest you better than the ground and worse than a bed, seat anyone, and don't hold dirt while the game has no
  laundry at launch. Crumbs and pie do not stay on them; what lands on the table does, until Stew clears it.
- **A lounge logout or login** reads as dozing off or waking. Elsewhere the lines are unchanged, and so is where you arrive.
- **Bare `cook`** uses the plain recipe and never spends an optional ingredient.
- **Nothing is declared** on anybody's diet, NPCs included unless their row says so.

### Costs and who may

- **Pizza is free, always**; its ingredients are the bar's expense.
- **Water is free** at the bar, the lounge and any town's commons.
- **The new ingredients** go on Market Street at prices the plan sets from their making, only where the pizza or the bar needs
  them: flour, yeast, olive oil, cheese, tomatoes, basil.
- Anyone may season, cut or eat a dish in reach, as today. Ruining someone else's supper is possible, and people saw you do it.
- **`diet <person>`**: anyone in the room with them (R3).

### What happens on its own

| what | when |
|---|---|
| a bite goes down | at intervals through a meal |
| a meal ends | finished · full · `cancel` · you stand, walk, sleep or log out · you are attacked · the food is taken · a restart |
| a dish cools, goes stale, spoils | continuously, as shipped, on a table as anywhere |
| a taste is acquired, fades or palls | on eating; with time; when one dish is eaten over and over |
| a dish is remembered fondly | when you finish it sitting with other people who ate; fades like any other taste |
| you turn against a food | when it sickens you, as shipped |
| tolerance to chili grows | on eating it |
| an NPC eats or drinks | hungry or thirsty, or off shift with company: it picks what it expects to like among what it can afford |
| Stew bakes and walks his rounds | when a lounge room with people in it has no pie |
| someone dozes off or wakes in the lounge | on signing out, and on signing in to a lounge room; a dropped connection says it only when its hold runs out |
| Stew clears | an empty or stale pie, on his rounds |

### The tropes it plays

| trope | cast | venue and its norm | beats | writes |
|---|---|---|---|---|
| **Breaking Bread** | people who had not met | anywhere people sit and eat; no norm | *share a meal* (new) | warmth between them, once per pair |
| **The Host** | who fed · who could not have fed themselves | anywhere; no norm | *provide* (shipped) | generosity; the fed one's regard |
| **The Cook's Thanks** | cook · eater | wherever the cook is there to see it | *finish the plate* (new) | the cook's regard |
| **The Empty Chair** | who laid the place · who is gone | a table laid for one more than sits | *leave a place* (new) | loyalty; nothing is announced |
| **The Bad Meal** (shipped for animals) | cook · the one made ill | where food is served, the norm is a clean kitchen | *provide*, sickened | regard lost; harm is the Harm Act's |

Eating alone, leaving food and breaking your own diet play **nothing**.

### The law's notes

- **Harm Act**: food you made that sickens another names you; food you made for yourself names no one. Already law and already
  read; a dish must therefore keep who made it through cutting, seasoning and leftovers.
- **House Rules**: washing, shoes and who is served first are norms. They play tropes and never refuse.
- **The laws of nature** on spoilage state their terms. ⟡ Acidity becomes one, so that law's text gains it.
- No office or body changes.

### The author's surface

An author can write each of these as a row, with no code:

- **A recipe** with: an optional part · one of several · one to N of a kind · a count it makes · a portion size · a dish as an
  ingredient · two stages · cookware by what it does.
- **A seasoning**, by saying how much a pinch, spoonful or splash of it is.
- **A sensation** a food gives, and how strongly.
- **A table setting**: its pieces and where each goes.
- **What a culture grows up eating**, each food citing the condition that explains it.
- **What an NPC doesn't eat**, and a favorite if the story needs one; otherwise their tastes come from who they are.
- **A place that brings food to other rooms**, as the lounge's kitchen does.

A recipe **never states what its dish tastes like**. An author who names an ingredient nobody can produce is told so before it
ships.

### Who carries it

| state | player | Cast | Extra | animal | construct |
|---|---|---|---|---|---|
| born tastes | yes | yes | yes | its species' | none: no taste |
| childhood foods | yes | when raised in a built culture | no: an Extra has no past | no | no |
| tastes learned since | yes | yes, until a restart (R27) | while it exists | as shipped | no |
| a meal in progress | yes | yes | yes | eats at once, as today | no |
| what it doesn't eat | yes | by its row | by its row | its species' | no |

### The examples it ships

⭐ Every later author copies these, so each is content with a reason.

**Eight named dishes, the test of the toolkit** (lens 2):

| dish | the story | what it proves |
|---|---|---|
| red pizza | the lounge's supper | toppings, slices, a very hot oven |
| onion soup | patience: an hour turns something sharp sweet | long heat changes flavor; a dish inside a dish |
| chicken curry with rice | a spice blend somebody keeps in a jar | blends; heat you grow used to |
| kimchi | cabbage that outlives the winter | food that makes its own acid |
| a packed lunch box | supper for someone who will be away | several foods, one container, eaten cold |
| a birthday cake | made for one named person | layers, decoration, a count of slices |
| a shared platter on flatbread | nobody has their own plate | the bread is plate and spoon |
| hardtack and salt beef | food for people who will not see land | dryness and salt keeping food; a poor meal, honestly |

**One of every kind** (the testbed, unless it ships already): loaf · flatbread · apple pie · potato dumplings · noodles in broth ·
white pizza · ham sandwich · tomato and cucumber salad · stew · braised pork shoulder · roast · fried eggs · fried potatoes ·
grilled skewers · stir-fried cabbage · omelette of your choosing · custard · honey cake · oat cookies · ice cream · berry jam ·
pickled cucumbers · sauerkraut · sausage · ham · smoked fish · raw fish on rice · tomato sauce · oat porridge · coffee, tea and
cocoa · ginger beer · bitters.

**What a people grows up on**

| people | foods | why (lens 1) |
|---|---|---|
| Ninefold Hold | hard goat cheese, cured meat, dark-hall mushrooms, hard flatbread, *brakk* | little raw food underground, so what keeps and what grows in the dark |
| Terminus | a little from everywhere | a port eats what lands, so its people are broad in taste |

**Settings**: *plain* (plate, fork, knife, cup) · *bar* (one plate) · *shared* (one platter, no cutlery) · *hold* (board, own
knife, mug) · *tea*, in the testbed.

**The larder** is the slate's Part 5 table, as written.

### The screen

No new card. A meal shows on the shipped activity line with its stop control. The inspection card for a dish shows its slices
and whether it is hot, in words.

## Surface decisions

- **R1 · Does sitting make it a meal?** Yes; `--quick` is the way out. *(owner)*
- **R2 · Does a real allergy harm you?** No, it is only declared. Harming a new player through a trait they never chose is a poor
  welcome. *(owner)*
- **R3 · Who can read your diet?** Anyone in the room with you, because the cook may be a friend. *(owner)*
- **R4 · Do all the mouth's sensations arrive now?** Yes: chili's heat, cool, dryness, fizz, alcohol's burn, richness, temperature.
  Each changes how every dish is liked, so adding one later retunes everything. *(owner)*
- **R5 · Does an NPC think better of someone who feeds them well?** Yes, a little, and less each time. *(owner)* · **R5a** Their
  learned tastes survive a restart, with a player's limits. *(owner)*
- **R6 · A good meal is never a bonus.** A seat rests you, company lifts you, food you like lifts you. A meal lasts long enough for
  all three. *(lens 1)*
- **R7 · Skill shows in the food.** A master's stew pleases because the salt is right and nothing burned; no grade adds liking.
  *(lens 1)*
- **R8 · Utensils help and never gate.** A knife makes neat portions, a spoon keeps soup off your hands, bare hands get greasy.
  Dirty hands or a shared spoon can pass on illness. *(lens 1)*
- **R9 · Upbringing is remembered as eating, not as a label.** A culture's foods become what you ate as a child, once. Nothing
  afterward reads the culture, anyone can grow into or out of it, and no line says what a food makes someone. *(lens 4)*
- **R10 · What you like is found by eating it.** There is no list of your tastes anywhere. The bar's tasting flight, four small pours for 3 zorkmids, is where a
  newcomer finds out. *(lens 3a)*
- **R11 · Stew cannot taste.** He cooks by thermometer: each of his pies is made the same way every time, and he cannot say if it is good. *(lens 3a)*
- ⟡ **R12 · Stew holds a second seat, cook, beside cleaner.** A restroom that needs him comes first, then pizza. *(lens 6: two real jobs)* The seat is his alone: no seat at the bar has a player
  opening (the owner, front-page D82, 2026-12-25).
- ⟡ **R13 · The kitchen's oven is hot enough for pizza** (about 700 K) and runs on the lounge's own mana. *(lens 1)*
- ⟡ **R14 · Every dish has a first time.** Anything that can be cooked in one act can first be worked out by hand, bread included.
  *(lens 1)*

- **R15 · The lounge's cushioned floor is in this build.** *(owner)* People eat the pizza on it. No beds, no armchairs.
- ⟡ **R16 · A middling night has its own words**, *You slept all right.* Without them every morning in the lounge would say you slept
  badly, a nag already ruled out for that floor. *(lens 3a)*

- **R17 · Pizza is not ordered, and what is on it means nothing yet.** *(owner: "I'm hoping we don't need any of that for this
  build")* Stew takes three pies in turn: red, red with olives, white. Which pie goes to which room is decided in one place, so the
  lounge's own build can give it meaning ([lounge-slate](../slates/world/lounge-slate.md) § *The room as an arrangement*).
- **R18 · Food eaten in good company is remembered fondly.** *(owner)* It is how comfort food happens; nothing says so. *(lens 4)*
- **R19 · One portion can be carried away.** *(owner)* A slice taken from a pie is the pie: same ingredients, same cook.
- **R20 · The gaps the plan found**, all agreed: loaf 8 slices, flatbread 4 pieces, pie 6, cakes 8, roast 4, cookies 12; an uncut whole
  still eats a portion at a time; other work with your hands ends a meal; an offer lapses after 30 seconds and an NPC answers at
  once; a burnt tongue lasts about 7 real minutes; *You slept all right* covers bedrolls, straw and a tub; short of salt, water helps
  less and nothing says so; lounge pizza does not survive a restart; no water in the lounge room itself; no milk or alcohol
  intolerance; the kitchen's description is read at review.
- **R21 · Three calls during the build** (owner, 2026-12-26): *and* between two names in `cook … with` reads as a comma
  (`cook pizza with olives and mushrooms`); a bystander sees food pulled or torn apart when there is no knife; the sandbox's shared-list limit
  may rise by two, for sensations and table settings.
- **R22 · The bar can serve its menu** (owner, 2026-12-27): every bartender is good enough for the standard drinks, and Tolla for the mojito; a
  bartender on shift presses juice when it runs low, with nothing announced; *brakk* is on the bar's menu at 3 zorkmids; a finished glass is
  set on the bar, and others read *Wren sets a wine glass on the bar.*
- **R23 · Any food, in a row** (owner, at review, 2026-12-27): any food may state a sensation or a pinch; any drinkable food freezes and thaws as
  it was (*a block of frozen milk*, words to be read); a table's setting comes from the place's house rules, never the table.
- **R24 · The player says what they mean** (owner, at review, 2026-12-27: *"make sure you're using the full range of features our CLI affords to
  express intent"*). A default may pick; the player can always say otherwise, and names a thing as in any other command. Added:

  | syntax | what it says | line ⟡ |
  |---|---|---|
  | `cook <dish> [on <fire>] [using <pan>, …]` | which fire, which cookware | the shipped lines |
  | `eat <food> --amount 100g` · `eat <n> slices from <whole>` | how much | *You eat two slices of red pizza with your fingers.* |
  | `eat <food> with fingers` | no cutlery | the shipped *with your fingers* |
  | `season <food> with <n> pinches of <seasoning>` · `--amount 5g` | how much | *You add three pinches of salt to the stew.* · *You add 5 g of salt to the stew.* |
  | `season <food> with salt and pepper` | several at once | *You add a pinch of salt and a pinch of pepper to the stew.* |
  | `arrange <table> … with <pieces>` | which pieces, before any others | the approved lines |
  | `diet add meat, milk and eggs` · `diet remove …` | several at once | *You don't eat meat, milk or eggs. Anyone with you can see that.* |
  | `cut <whole> into <n>` | how many portions | *You cut the pizza into six slices.* |
- **R25 · The open questions, all yes** (owner, 2026-12-27):
  - **Blood**: *The blood runs into the pail.* · *The blood runs out on the ground: you had nothing to catch it in.*
  - **A diet holds sixteen**: *You've named sixteen already. Take one off first.*
  - **Hungry bar staff** may eat from a pizza standing in the kitchen.
  - **`look pizza`** no longer says who owns it: food the house gives away is not marked as somebody's.
  - **Smell words**: *herbal* → *herbs*, *sour* → *souring*, *green* → *cut leaves*.
  - `lint:subcommand-words` stands at 71, for `diet remove`.
- **R26 · A count means that many** (owner, 2026-12-27): `eat 3 olives` eats three, `cook pizza with 3 olives` puts three on. Also approved: *"florb" is not
  an amount — say it like `5g` or `100ml`.* · *The fork isn't clean.*
- **R27 · No collection for what NPCs learn to like** (owner, at review, 2026-12-28; reverses R5a's *kept over a restart*). An NPC's tastes are born,
  raised, and learned while the server is up; a restart takes back only the learned part. A usual drink is authored: `favorites` on the row.
- **R28 · A payment card is made out to one person** (owner, at review, 2026-12-28: *"a card should know who its for and reject if someone else
  tries to use it"*; reverses *a finder can spend it*). It pays only when whoever presents it owns the account it is linked to, or buys for the
  business that does: the shipped house-card rule, for every card. A card listed in an NPC's belongings is made out to that NPC. No code issues one to an
  NPC: with no card and no cash, they cannot buy.
- **R29 · A finished glass goes on the bar by `put`** (owner, 2026-12-28), and others read `put`'s own line; it replaces R22's *sets a wine glass on
  the bar.*
- **R30 · Hunger and thirst kill as slowly as they were designed to** (owner, 2026-12-28): twenty-one game days without food, sixty-one game hours without water. The condition still worsens hour by hour.
- **R31 · The staff's pie** (owner, 2026-12-28): Stew leaves one on the kitchen counter once a game day, whoever is in the lounge, free to the house's own. If the last is still good he bakes no second; a lounge room comes first. Nothing new is said.
- **R32 · Any word is a food you may say you don't eat** (owner, 2026-12-28): `diet add carrot` is taken whether or not the game has met a carrot, and *There's no food called …* is gone.
- **R33 · A card that is not yours says so** (owner, 2026-12-28): *That card doesn't draw on an account you can spend from.*, whatever is behind it, and before anything is made.
- **R34 · The kitchen's bin** (owner, 2026-12-28): *You throw a loaf of bread in the bin.*, and no word of a field. A yard's midden keeps its own line.
- **R35 · Garlic keeps** (owner, 2026-12-29: *"well we should fix the garlic shouldn't we?"*): a raw bulb, tuber or root is a plant's own winter store. A head of garlic or an onion keeps about a season on a shelf, a potato two months, a carrot about a week.
- **R36 · The bar's oregano is dried** (owner, 2026-12-29): the greengrocer's bag holds dried bunches, at the price the fresh was.
- **R37 · No waterskin on Market Street** (owner, 2026-12-29): the street serves the bar and the lounge and nothing else. The test world's general store has always sold one.

## Lens pass

1. **Pedagogy** — cooking, nutrition, hygiene; cooking is dominant, and it is judged by tasting, not recall. Water holding food at
   373 K explains by itself why boiled meat never browns. *Invariant.*
2. **Expression** — the eight named dishes are the audit; none can be made today. *Grain.*
3. **3a Immersion** — hot food is hot, a burnt dish reads burnt, and what is in the pot is what you taste. *Invariant.*
   **3b Participation** — cook, host, server and guest are places somebody fills, though at launch the bar's own seats are its staff's. *Grain.*
4. **Values** — hospitality, sharing, restraint. Choosing to feed someone, and respecting what they won't eat, have no right answer
   the game computes. *Grain.* ⚠ **Gap:** gratitude is thin; only the cook who is present ever learns the plate was finished.
5. **Continuity** — hands, a horn spoon, silver and a takeout box all answer `eat`. Who held the obsolete half: the household cook,
   once anyone can buy supper. *Invariant.*
6. **Economy** — demand is hunger and thirst, which were there first. It adds work for growers, millers, dairies, potters and
   whoever washes up. Free pizza is a cost the bar pays. *Title, for the pizza.*
7. **Governance** — a house sets its own table's customs; the engine never blocks a mouth. A person's diet is theirs to state and
   withdraw. *Grain.*

## The drive

### Blocking drive

| # | step | pace | assert |
|---|---|---|---|
| 1 | At the bar, `order` and `taste` each of several drinks, an old fashioned and a pint among them: each reads as its ingredients | instant | player |
| 2 | Testbed: `steep` harvested barley, malt it, mash it; beer from the ground up (the waits staged) | short | staged |
| 3 | House-made simple syrup goes into a daiquiri | instant | player |
| 4 | Make one stew with wine by hand and one by `cook`: `taste` both, the same words | instant | player |
| 5 | Bake two loaves, one with honey: they taste different | short | player |
| 6 | Boil a cut and sear a cut: only the seared one tastes roasted | instant | player |
| 7 | Burn a dish and plate it: `look` and `taste` both say so | instant | player |
| 8 | Cook onions briefly, and for an hour: sharp, then sweet | short | player |
| 9 | `cook pizza with olives, mushrooms`; bare; with a wrong thing, a missing thing and four toppings: each line | instant | player |
| 10 | `cut` a pizza with a knife, a loaf without, a cheese wheel; cut again: *It's already in slices.*; `get` a slice and a wedge, and a slice from an uncut pie; the slice tastes as the pie did | instant | player |
| 11 | `season` a stew until it is too salty: `taste` at each step; every refusal line | instant | player |
| 12 | Use tomato sauce made earlier in a new dish; the dish tastes of what was in the sauce | instant | player |
| 13 | Deep-fry potatoes: the oil is still there afterward | instant | player |
| 14 | Pickle cucumbers in vinegar and stage two weeks beside fresh ones: the pickles are sound | short | staged |
| 15 | Kimchi staged through its days: tasted sharp, then sour | short | staged |
| 16 | Freeze cream in salted ice; with plain ice it will not set; left out, it melts | short | player |
| 17 | Eat a chili dish: the heat word; stage a month of it: milder | instant | staged |
| 18 | A new cook works out a first loaf by hand, then `cook`s it | short | player |
| 19 | Two fresh players each `order "tasting flight"` and taste all four: they like different things; no page lists it | instant | player |
| 20 | Tolla likes hold cheese more than a Terminus-raised player; nothing shown to anyone says why | instant | staged |
| 21 | Stage a month of hold food for the player: now they like it. Finish a dish alone and with friends: only the second grows on you faster | instant | staged |
| 22 | Eat one dish five times running: it palls; next game day it is good again | short | staged |
| 23 | An off-shift NPC orders a drink from the menu that suits its taste and budget, and passes over a dearer one | short | staged |
| 24 | Sit at the café and `eat` soup: 3–5 real minutes, talking throughout; the room sees two lines. Stand, `--quick`, `cancel`: each as written | short | player |
| 25 | Eat soup straight off the fire with `--quick`: a burnt tongue that tastes little | instant | player |
| 26 | The same food as a meal and as bites: equally full | short | player |
| 27 | `arrange table for 4`; short of pieces; `as tea`; unknown setting; then two people eat at it and the dishes need washing | instant | player |
| 28 | Three people eat from one platter on the ground by a campfire; one with filthy hands: illness can follow | short | staged |
| 29 | `offer soup` to a player (yes, no, silence), a full person, a sleeper, Stew and a cat: each line, the cat's unchanged | instant | player |
| 30 | `diet add`, list, read another's, remove; read someone in another room: refused; eat it anyway: nothing is said | instant | player |
| 31 | Fill a waterskin from the testbed's dirty river, drink: ill later; boiled: not. Hard work in heat, then salted broth: recovers better than on water | short | staged |
| 32 | Two lounge rooms with people and no pie, one empty room: Stew bakes, walks one to each occupied room and none to the empty one, and the pies differ; four people eat from one, and one takes a slice next door; the restroom is still clean. Out of flour: no pie comes; restocked: it does | short | staged |
| 33 | `look` in the kitchen by its own light, day and night; the back door stays barred | instant | player |
| 34 | The lounge, day and night, in the first room and one that opened later: `look`, `look cushions`, `look table`; sit on the floor and eat a slice as a meal | instant | player |
| 35 | A second player watches you sign out and in again: dozing off, then waking. After a staged night away: *You slept all right.*; in a clean bed, *You slept well.* | short | staged |
| 36 | **Restart.** A half-eaten pie, a seasoned stew's taste, a pickle's age, your tastes, Tolla's tastes, your diet and a laid table are all as they were; nobody is stuck mid-meal | short | player |

### Soak drive

`food-and-drink.soak.dirty.wire.test.ts`, run by the soak lane after the merge.

| # | step | pace |
|---|---|---|
| S1 | A game month at the lounge: pizza keeps coming, the bar's stock keeps up, the restroom stays kept, the bar does not go broke on flour | span |
| S2 | A season of each new crop, seed to larder | span |
| S3 | A pig from piglet to ham | span |
| S4 | Kimchi, sauerkraut, bitters and beer on the real clock | span |
| S5 | A month on one diet: tastes drift, chili tolerance grows, childhood favorites fade slowly | span |

Every span step's staged twin is above: S2 in 2, S4 in 14–15, S5 in 17 and 21–22, S1 in 32. ⟡ S3's is step 6, cooked from a
staged pig's shoulder.

## Acceptance criteria

- A player at the bar can name what is in a drink by tasting it.
- Any of the eight named dishes can be written by an author who touches no code, and cooked by a player.
- From bare ground, with patience, a player can reach every line on the bar's menu.
- Two people disagree about the same dish, and both can say what they like only because they ate.
- A regular who eats with the staff for a month is treated a little more warmly, and never sees a number.
- Someone who never sits down to a meal is at no disadvantage.
- A newcomer who never leaves the lounge is never hungry or thirsty for want of money.
- No line in the game tells a person what their food says about them.
- Nobody appears in or vanishes from the lounge: they wake there and doze off there.

## Cross-references

- Seeding: [food-and-drink-slate](../slates/trades/food-and-drink-slate.md), and through it flavor, cooking, preservation,
  daves-bar and lounge slates
- [metabolism](../subsystems/metabolism.md) · [crafting](../subsystems/crafting.md) · [mind](../subsystems/mind.md) ·
  [spoilage](../subsystems/spoilage.md) · [maturation](../subsystems/maturation.md) · [culture](../subsystems/culture.md) ·
  [sanitation](../subsystems/sanitation.md) · [cleanliness](../subsystems/cleanliness.md) · [narrative](../subsystems/narrative.md) ·
  [employment](../subsystems/employment.md) · [butchery](../subsystems/butchery.md) · [watershed](../subsystems/watershed.md)
- In flight: wearables (implicit parents, house norms) · sweep-2 (the sign-in and sign-out code) · front-page (the bar's stock, Market Street)
