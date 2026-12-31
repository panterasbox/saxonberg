# Food and drink slate — what a dish is, who likes it, and the act of a meal

> **Status: MOSTLY BUILT** — designed 2026-12-25 with the owner; shipped in !936, 2026-12-31 → [food.md](../../subsystems/food.md)
> **Left:** the recipe book · foraging, and other peoples' foods as each culture is built · a kitchen with its own storage ·
> a line on screen for a timed act and how to stop it · lists and *my* for every command · a nutrition label a person can
> read · the soak's month and season, never yet run · Part 11 holds them
> **Size:** a small build, joined to others
> **Maturity:** designed · 2026-12-25 (the owner's rulings in Part 1; every **[LEAN]** is a proposal to confirm)

The owner: *"I wanna do a complete food & drink build and cover all the little features and requirements we missed along the
way."* · *"we want something that works with our future mom/dad based lineage stuff"* · *"make sure all the different types of
foodstuffs are actually craftable given you turn on all the right systems"* · *"the ritual of eating which in real life is
very cultural and personal … all aspects of sustaining your body's metabolism and staying hydrated."*

**Absorbs or finishes:** [flavor-slate](./flavor-slate.md) whole · the *slices*, *seasoning*, *doneness* and *free cooking*
items of [cooking-slate](./cooking-slate.md) · the acidity term of [preservation-slate](./preservation-slate.md) ·
[daves-bar-slate](../world/daves-bar-slate.md) § *The kitchen and Steward 6* and B1, B5 ·
[lounge-slate](../world/lounge-slate.md) § *The lounge for the demo*, item 1 · the food rows
[culture-slate](../world/culture-slate.md) promised Ninefold Hold.

---

## Part 1 — What the owner has ruled **[DECIDED, 2026-12-25]**

1. **Free lounge pizza is in this build.**
2. **NPCs have real palates**, the same as players'.
3. **A sit-down meal takes about three to five real minutes**, eaten bite by bite while you talk. A quick bite stays instant
   and feeds you just as well.
4. **Eating alone costs nothing.** Company only ever adds.
5. **A person can declare what they don't eat.** Cooks can see it; nothing enforces it.
6. **Red pizza at launch**, with tomato and basil.
7. **Pickling by acid, kimchi and frozen desserts are in this build.** Without them *"a wide variety of foods"* is not true.
8. **Launch sells only the bar's offerings and the pizza.** *"all the fancier stuff is just going into the testbed right now."*
   ⚠ That is about **content**. The systems (food that tastes of its ingredients, palates, the meal, water) apply everywhere,
   so launch players meet them at the bar and over a pizza.
9. **Whaling, and hunting and gathering as trades, are not needed here.** *"that's really just a prehistoric rung of the
   trades that already shipped."*

---

## Part 2 — What is true today

Surveyed at `1baae2c87f` by reading rows and code. ⚠ **Nothing was cooked in a running world**: *closes* below means the rows
and the matcher agree. Claims marked ✓ were checked a second time by hand.

### The chains

- **4 of the bar's 26 menu lines can be made from raw ground:** the daiquiri and the three wines. All 26 work from bought
  stock.
- ✓ **Barley cannot be malted.** `steep-barley`'s barley slot asks for a bulk measure; the harvest is a discrete bundle, and an
  item never fills a bulk slot. Beer, whisky, neutral spirit, gin and both vermouths sit behind it.
- ✓ **House-made simple syrup is not accepted as syrup**: the recipe names no output material, so it makes a generic blend.
- **Salt, ice and sand come in the wrong shape**: crystals and blocks where recipes want them loose.
- **No source at all, or only a shop's:** vodka, tequila, orange and bitter liqueurs, aperitivo, bitters, soda water, tonic,
  cola, ginger beer, coffee, tea.
- ✓ **Four crops could not be started** (carrot, turnip, saffron, clover): nobody sold the seed. **Pigs** are a species with a
  butchery table and no herd.
- **Produced and used in almost nothing:** cream, skim milk, buttermilk, yogurt, ricotta, honey, maple and raw sugar, wine
  vinegar, whale meat, crab.
- **Absent:** tomato, every allium, potato, rice, maize, oats, every legume, cabbage and lettuce, mushrooms, chili, black
  pepper, nearly every herb and spice, nuts, cocoa, most orchard fruit. Of 27 famous dishes tested, all were blocked; onion
  alone would unlock about fourteen.

### The toolkit

- ✓ **A one-shot `cook` records only the solid ingredients.** Wine, milk, oil and water add no taste, nutrition or alcohol; the
  same dish built by hand keeps them.
- ✓ **Dough forgets what went into it**, so every loaf is identical.
- ✓ **Solid food tastes of its one material**, though it carries a record of its ingredients.
- **Heat changes no flavor.** A finished stew still smells of raw meat. Smoke and salt from curing are never tasted.
- **Nobody notices a burnt plated dish, or a masterful one.**
- ✓ **Nutrition counts presence, not amount**: a trace of protein feeds as fully as a steak. An egg fills you like a loaf.
- **A recipe cannot say** *any three toppings*, *milk or cream*, *optional*, *makes twelve*, or *use this sauce*.
- ✓ **NPCs buy the dearest bread or food they can afford** and never consult a palate. They cannot order a dish or a drink.

### Preference

The palate ships and works: a curve per taste and smell, born offsets, acquired taste, aversion after sickness, hunger. Two
faults matter here:

- ✓ **Acquired taste tracks only the five basic tastes, never smells or dishes, and never fades.** Each reaches its cap after ten
  mouthfuls, so within days everyone carries the same bonus on everything they commonly eat. You can acquire a taste for
  *salty* and never one for anise or blue cheese.
- **An NPC's acquired tastes and aversions are lost at every restart.**

---

## Part 3 — Food remembers what it is

⭐⭐ **The rule: a dish is its ingredients, how much of each, and what was done to them.** Taste, smell, nutrition and safety are
all read from that one record. No recipe states what its dish tastes like. *(lens 1, invariant)*

1. **Every route keeps every ingredient**, liquid or solid, one-shot or by hand, dough included. Two routes to one dish give
   the same dish.
2. **A solid is tasted by its record**, exactly as a pot is.
3. **Heat transforms flavor, by physics a player can predict** **[LEAN]**:

   | what happened | what it does |
   |---|---|
   | cooked through | raw notes go; cooked notes arrive |
   | a dry surface past about 415 K | browning: savory, roasted, a touch bitter |
   | sugar past about 435 K | caramel, then burnt sugar |
   | past that | char: bitter, and everyone agrees |
   | long wet heat | alliums turn sweet, tough cuts turn rich |

   ⭐ **Boiled food never browns**, because water holds it at 373 K. That one fact explains searing, roasting and why a stew
   starts in a dry pan.
4. **Curing and smoke are tasted**: salt as salt, smoke as smoke.
5. **Nutrition counts amounts.** The three-meals day stays pinned; the arithmetic under it changes.
6. **Skill shows through the food, never as a bonus on it** **[LEAN]** (lens 1). A master's stew pleases more because the salt
   sits nearer its peak, the meat is not overdone and nothing scorched. There is no "grade adds liking".
7. **Burnt is burnt** on a plate as much as on a loaf: the words, the taste and the maker's grade all say so.
8. **Sensations beyond taste and smell** **[LEAN]**: chili's heat, menthol's cool, astringency, fizz, alcohol's burn, richness
   from fat, and the food's temperature. Real physiology treats most of these as touch and temperature, so they are felt by
   the mouth and liked or disliked by the same palate. Tolerance to chili grows with exposure.

---

## Part 4 — What a recipe can say

1. **Choices**: an optional slot, one of several, and *one to N of a kind*. Pizza, salad, omelette and stew all need it.
2. **Counts and slices**: a recipe makes twelve; a loaf, pie, joint or pizza is cut into portions that remember the whole.
   The cheese wheel's wedge already works this way and is generalized, not copied.
3. **Portions by mass**: an egg is a small thing to eat.
4. **A dish can be an ingredient**: a sauce, a stock, a filling, last night's stew.
5. **Seasoning to taste**: adding salt, a sauce or a dressing to something already made, by the cook or the eater.
6. **Two-stage cooking**: sear, then simmer in what the searing left.
7. **Frying gives the oil back.**
8. **Acid keeps food**: acidity joins heat, dryness and cold as something microbes hate. Quick pickles take vinegar; kimchi and
   sauerkraut make their own acid over days, in a crock you can taste as it turns.
9. **Frozen desserts**: salt lowers ice's melting point, so a salted ice bath freezes cream; churning keeps it smooth; it melts.
10. **Cookware is rows** **[LEAN]**: skillet, griddle, wok, baking sheet, pie tin, steamer, spit, grill, mortar, kitchen knife,
    kettle. A cook should not need a pot in reach to make a sandwich.

**Not modeled, on purpose:** hot and cold spots within one pan (cooking-slate, settled).

⭐ **The gate that keeps this closed:** a build-time check that every ingredient every recipe asks for has a producer of the
right material **and the right shape**, starting from ground, water, plant or animal. A shop's shelf is not a producer. It
starts as a census with a ceiling and is driven to zero by Part 5. *(This is the check that would have caught barley.)*

---

## Part 5 — The larder and the recipe book

### The larder **[LEAN — the list is a proposal]**

| kind | add |
|---|---|
| vegetables | tomato · onion · garlic · potato · cabbage · lettuce · cucumber · squash · sweet and chili pepper · mushroom |
| grains and pulses | rice · maize · oats · common bean · soybean · chickpea · lentil |
| herbs | basil · thyme · oregano · parsley · bay |
| spices | black pepper · cinnamon · cumin · ginger · mustard · sesame |
| fruit and sweet | apple · cocoa · vanilla |
| nuts | hazelnut (the hazel already stands) · almond |
| animals | the pig herd · crab meat · whale meat accepted as meat |
| drink | coffee · tea · hops · agave · gentian (the hold's bittering) |

- **Carrot and turnip become two things** that taste different.
- **Every seed has a seller.**
- **Wild kinds are rows on the biomes** where they grow, so foraging works when somebody designs it.

### The bar's missing makers

- **One infusion shape** covers bitters, orange liqueur, bitter liqueur and aperitivo: a spirit, a plant, time.
- **One carbonation step** covers soda water, tonic, cola and ginger beer. **[LEAN]** The gas comes off the brewer's vats.
- **Vodka** is the neutral spirit that already exists, cut and filtered. **Tequila** needs agave.
- **Coffee and tea** become plants, a process (roasting; withering and firing) and a brew, hot.

⭐ **None of this changes how the bar is supplied at launch**: it keeps buying from Market Street. It makes the bar's stock
*possible* rather than conjured, and the workshops stand in the test world.

### The recipe book

⭐ **These are the examples every later author copies**, so each is content, chosen for the story it tells and the lens that
picked it, never as coverage.

- **At least one of every kind of dish**: loaf, flatbread, pie, dumpling, noodle, pizza, sandwich, salad, soup, stew, braise,
  roast, fry, deep fry, grill, stir-fry, omelette, custard, cake, cookie, frozen dessert, jam, pickle, ferment, sausage, cured
  meat, smoked fish, raw fish, sauce, spice blend, porridge, hot drink, soft drink, infusion.
- **Named-work test** (lens 2). Before this is done an author can make, with rows alone: *a Neapolitan pizza · a French onion
  soup · a chicken curry with rice · kimchi · a bento · a birthday cake · a full Ethiopian platter on flatbread · a ship's
  hardtack and salt beef*.
- **The first one you ever make.** The survey found no hand route to a baker's first loaf (read in code, not tried). Every
  dish needs a way to learn it by doing.

---

## Part 6 — Preference: born, raised, lived

| source | where it comes from | when it is set |
|---|---|---|
| **Born** | your parents' taste genes | at creation; never changes |
| **Raised** | what you grew up eating | at creation; fades as you live |
| **Lived** | what you have eaten since, and how it went | always |

### Born

[lineage-slate](../society/lineage-slate.md) § *The demo* fills the palate's empty parents' seam with a handful of real loci:
bitterness, cilantro, lactase, alcohol flush, a sweet tooth. **This build names the loci and reads them**; it gives everyone a
derived pair of parents' alleles until lineage makes real parents **[LEAN]** — the *implicit parents* the wearables build
chose for body size, so both use one idea.

### Raised — and why this does not break the no-degree rule

⭐⭐ A culture's row lists the foods its people grow up on, each citing what in their conditions explains it. **When a person is
raised, those become a childhood eating history on their palate, once.** After that nothing reads the culture: the game knows
only what you grew up eating.

- It needs no exception to `lint:no-degree`; the upbringing is already the one place that reads a culture.
- **You can grow out of it, and anyone can grow into it**: a Terminus-raised regular who eats hold food for a month likes it.
- **Ninefold Hold is the first**: hard goat cheese, cured meat, dark-hall mushrooms, hard flatbread, and *brakk*, bittered with
  gentian (culture-slate). **Terminus** eats from everywhere, which makes its people broad rather than bland.
- ⛔ **Food is never shown as evidence of who someone is.** A line may say what a person ordered, never what that makes them.

### Lived

1. **Familiarity covers smells and whole dishes**, not only the five tastes, and fades toward where you were raised **[LEAN]**.
2. **Too much of one thing palls** for a while, and comes back. That is why a varied kitchen is worth keeping **[LEAN]**.
3. **Food you ate in good company is remembered fondly**, and one that made you sick is not **[LEAN]**. Comfort food falls out.
4. **What you like is discovered, never listed.** There is no preferences page. The bar's **tasting flight** is where a
   newcomer finds out, and the bartender learns your usual.

### NPCs

- **The same palate**, with the same three sources. Tolla's usual follows from hers.
- **They choose by it**: what they expect to like, among what they can afford, from shelves *and menus*. They order drinks.
- **They keep what they have learned across a restart.**
- ⭐ **A cook can learn a regular's taste** by watching what comes back uneaten and what gets finished. There is no reading that
  says so; the plate says so.
- **Stew has no palate.** He is a machine with no taste module and cooks by thermometer. His pizza never varies, and he cannot
  tell you whether it is good.

---

## Part 7 — The meal

Follows sanitation's shape: **the act is one short verb, and the lesson is everything around it.** One decision is made on the
body; the place answers how.

### Lens pass

1. **Pedagogy** — nutrition, thermodynamics, hygiene. Dominant: hygiene. Most table manners encode a reason: wash, because
   hands carry illness; use a spoon, because soup scalds. *(invariant)*
2. **Expression** — a setting, a course, a toast, a tea ceremony are things an author or a player makes with no code. Named
   works: a family dinner, a tea ceremony, a shared Ethiopian platter, a trail lunch, a state banquet. Only the trail lunch can
   be made today. *(grain)*
3. **3a Immersion** — hot food is hot and cools on the table; a meal goes down bite by bite where others can see.
   **3b Participation** — host, cook, server and guest are roles somebody fills.
4. **Values** — hospitality, sharing, gratitude, restraint. Tropes below. ⚠ The heading that was hardest to fill: today nothing
   records feeding a *person* as more than handing over an object.
5. **Continuity** — hands, bread, horn spoon, chopsticks, silver, a takeout box: every epoch answers the same `eat`.
6. **Economy** — settings are demand for the potter, smith, carver and weaver, and work for whoever washes up.
7. **Governance** — a house sets its own table's rules, through the norms sanitation built. The engine never blocks a mouth.

### Rulings

1. **A good meal is never a bonus** (1). A seat already gives rest, company already lifts the mind, food you like already leaves
   an afterglow. A meal lasts long enough for all three to work at once. Nothing says *+meal*.
2. **Sitting down to eat takes about 13–20 game minutes**: three to five real ones. You eat a bite at a time, talking freely;
   stop whenever you like and what is left is left. A bite on the go is instant.
3. **Utensils do something real and are never required** (1). A knife cuts a roast; a spoon keeps soup off your fingers;
   chopsticks lift a noodle; bread mops. Without one you tear, drink from the bowl or make a mess.
4. **Hot food burns a hurried mouth, and cold food is worse than it was.**
5. **The place answers how you eat** (2):

   | where | how |
   |---|---|
   | a set table | the setting, courses, a host |
   | the bar | on a stool, one plate, among strangers |
   | the lounge | on the cushioned floor around the low brass table, by hand, out of the pan |
   | a campfire | from the pot, passed around |
   | on the road, in the saddle | something that fits in a hand |
   | a sickbed | somebody feeds you |

6. **A place setting is a row** (2): which pieces, laid how. A venue, a culture's table and your own home each state theirs;
   setting a table lays it from what is on hand, and missing pieces are simply missing.
7. **Sharing is one vessel and many eaters** (3b), pizza included. Who ate from it is known to the people there.
8. **Washing matters, and so does a shared spoon** (1): hands already carry illness; now the common bowl does.
9. **Ritual is offered, never enforced** (7). It comes from the house or the host: shoes, hand-washing, who is served first, a
   word before eating, the toast. A house may state it as a norm; guests decide. No code reads your culture.
10. **You can feed somebody**: a child, a patient, a friend. They can refuse.
11. **What you don't eat is yours to say** (4): no meat, a fast, an allergy. A cook who looks sees it. Nothing stops you, nothing
    checks up on you, and no one is told you broke it but whoever saw.
12. **No calories, no portions judged, no comment on how much anyone eats** (4). Hunger and fullness stay in words. Declaring or
    skipping food never scores.

### Tropes this plays **[LEAN]**

*Breaking bread* (strangers who eat together) · *The Host* (feeding someone who could not have fed themselves) · *The Empty
Chair* (a place laid for someone gone) · *The Cook's Thanks* (a plate finished, and said so). Each needs a **shared meal** beat:
who fed whom, and who sat together. The lounge's morality commons reads them; the kernel records only that it happened.

### Water

1. **Something to carry it in at launch.** The only waterskin is in the test world.
2. **Doubtful water is doubtful.** Rivers already record what flows into them, with no sign you can see. Drinking it already
   makes you ill, and boiling already fixes it. Boiling makes it safe, which is why the world drinks tea and
   small beer.
3. **Hot drinks** warm you; cold ones cool you.
4. **Heavy sweat costs salt as well as water** **[LEAN]**: why laborers salt their food, and why broth helps.
5. **Water stays free** at the bar, the lounge and any town's commons. Nobody is ever stranded by thirst.

---

## Part 8 — The lounge: the kitchen, the pizza, and Stew

The design is daves-bar-slate § *The kitchen and Steward 6*; what this build settles or adds:

- **The kitchen** is the bar's last room, with the barred back door, the mana oven, a prep counter and a bin.
- **The pizza is red**: dough, tomato, cheese, olive oil, basil. Flour, oil, cheese, tomatoes and basil go on Market Street's
  shelves and the bar's par list. ⚠ A real pizza oven runs at 650–700 K; the shipped ovens reach 500 K, so the mana oven must be
  hotter or the pizza is a slow pan pie.
- **One round pie, eight slices**, set on the lounge room's low brass table. It cools, it goes stale, it gets cleared.
- ⚠ **Nobody orders pizza** (the owner, 2026-12-25; what a pie means and how anyone would choose one is lounge-slate § *The room as
  an arrangement*). The sentence below about ordering is superseded.
- **Stew bakes and walks his rounds** to occupied rooms with no pie. `order pizza` from any lounge room brings him. He shipped
  as the cleaner, so he has two jobs: pizza must not leave the restroom unkept.
- **Free, always.** It is consumption at a price of zero.
- **Later, not here:** the pie that shifts with who is in the room (lounge-slate, the consensus toy) · Stew's battery, wear and
  charging (daves-bar-slate; mind-slate § M6).

---

## Part 9 — Shape of the build

In this order, because each part makes the next worth doing:

1. The broken chains, and the producer gate as a census.
2. Food that remembers (Part 3).
3. What a recipe can say (Part 4).
4. The larder, the bar's makers, the recipe book; the gate reaches zero.
5. Palates, then NPC choice (Part 6).
6. The meal and water (Part 7).
7. The lounge (Part 8).

⚠ **Part 3 changes every dish in the game at once.** Every shipped food and drink is tasted before and after, and the twenty-six
bar lines are read by a person, not only by a test.

**Shared ground with builds in flight:** wearables (build-1) for *implicit parents* and house norms · sweep-2 (build-4) for how
NPCs keep state across a restart · lineage, later, for real parents.

### Reuse ledger

| needed | what already does it |
|---|---|
| a dish's record | the ingredient makeup every blend carries; the hand-build route already keeps liquids |
| liking | `Palate.liking`; `heritage()` is the empty parents' seam |
| raised taste | `Persona.raiseIn`, once per person; acquired taste is what it writes |
| the mind's reward | the afterglow, company and rest reads; nothing new |
| acidity | preservation-slate's `f_pH`; fermentation profiles already run |
| a solid that ferments | the cheese wheel's ripening |
| slices | the cheese wheel's wedge |
| house customs | sanitation's `norm:` on house rules |
| hands that carry illness | sanitation; food safety's second population |
| serviceware | cutlery, bowls and plates, claimed and washed |
| ordering across rooms | the bar's call rule; the attendant's queue |
| declaring what you don't eat | nothing found (searched code, content, slates): genuinely new |
| offering food to a person | `offer`, today only to a bonded animal |
| dividing food | `split` on the cheese wheel and `cut`'s family; food moves to `cut` |
| stopping a meal | `cancel` and the engagement framework |

## Part 10 — Closed at requirements **[DECIDED — the owner, 2026-12-25]**

1. **A real allergy does not harm you here**; it is only declared. The harm waits for apiculture-slate § *The allergy seam*.
2. **Anyone in the room with you can read what you don't eat.** The cook may be a friend.
3. **Every mouthfeel arrives together**, chili heat included.
4. **An NPC you feed well thinks a little better of you**, and less each time.
5. **An NPC's learned tastes survive a restart**, with a player's limits.
6. **Sitting down anywhere makes it a meal**; `--quick` is the way out. The venue table and utensils (Part 7) stand.
7. **Laying a table is not `set table`** (*"probably needs to be retought"*). Proposed: `arrange <table> for <n> as <setting>`.

8. **The lounge's cushioned floor is in this build**, with its low brass table and the dozing-off and waking lines.

Verified at requirements: water drawn from a dirty reach already sickens the drinker, and boiling already makes it safe
([watershed.md](../../subsystems/watershed.md) § *Drawing at a shore*). Nothing shipped records what a person doesn't eat.

## Part 11 — What the build left

- **The kitchen's own storage** (the owner, 2026-12-29). The pantry stands on the bar's back shelf, because that is the shelf the
  par sheet reads. With the bar's money: it went from 113 z to 5 in a week with no customers.
- **A line on screen for any timed act**, and how to stop it. The client reads no `engagement-started`.
- **Lists and *and* for every command, and `my <thing>`** (#429): the command line's, never MQL's. The list type is
  `object-list` ([command-spec](../../subsystems/command-spec.md)).
- **A nutrition label reads like a lab report** (*water 353200mg*).
- **Somebody else's card** at a shop shelf or the ferry is refused in older words than the approved *That card doesn't draw on an
  account you can spend from.*
- **People die of thirst when nobody is by** (#409): a body is not brought current between beats, a need that cannot be met blocks
  the next, and Counting-Houses lists no commons, so the infirmary and the market square find no water.
- **A fresh body is not refilled with protein or vitamin C**, as it is with food, water, salt and sleep.
- **The soak drive**, `food-and-drink.soak.dirty.wire.test.ts`, has never run whole; the lounge's month first.
- Filed: #422 to #426, #429, #434, #435, #443 (no ore gives lead, so lead white was cut).
- **Hunting, whaling, taste genes from real parents, an allergy that harms**: [hunting](./hunting-slate.md) ·
  [lineage](../society/lineage-slate.md) · [apiculture](./apiculture-slate.md) § *The allergy seam*. Other peoples' foods:
  [culture](../world/culture-slate.md).
