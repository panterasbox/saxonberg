# Thing rows — requirements

**Kind:** refactor/sweep — the thing branch's taxonomy, made whole once
**Leads from:** content, with kernel class changes (renames, moves, merges, class defaults, two composition fixes)
**Scope estimate:** about 6 waves · an 18-step blocking drive · about 60 packs (rows) · about 45 classes renamed, moved, merged or retired. Three shared mechanisms change, so the plan owes a consumer census of each: what a sealed vessel conducts, whether a bare `Thing` is fixed in place, and where a `Fuel` or lamp's fire comes from.

The thing pass of the template taxonomy, after the agent pass (!757) and the place pass (!771). The owner's brief (2026-12-02): *"we're only gonna do this exercise once hopefully … I want to have one working taxonomy that expresses everything we want to express so that we can build off it and not have to second guess ourselves later."* So this build does four things:
- names every thing class for what it is;
- merges the duplicates;
- puts every row on the class that is true of it, **including where that changes how the thing behaves**, because an honest model is the point; every behavior change has its own drive step;
- arms the `thing` branch of the row-repeats gate.

Seeded by [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (the thing pass) and [object-taxonomy-slate](../slates/tech-debt/object-taxonomy-slate.md) (naming the compositions; the recorded structural duplicates). The reuse ledger is in the row-composition slate.

## What a thing row is

**A kind of object** ("a stoneware jar", "a canvas apron"), minted as often as the world needs. Sibling thing rows pasting the same line are therefore a **family** nobody wrote down, never a coincidence. What makes one kind this kind is its **measurements, its material, its words and its price**.

## What already exists

- **The thing branch:** 1,391 rows in 66 packs; 360 classes named by rows; 129 rows already `extends:` a concrete parent, none abstract.
  - Arm P counts **3,728 copied lines in 360 clusters**.
  - 2,094 of them are measurements and materials that agree by coincidence (mass 907, material 719).
  - The rest are shared mechanics: shop counters, garments, plants, tools, the bulk vessels, weapons, wands, ovens, doors, lamps.
- **Three surveys of all 360 classes**, resolved to source: containers, fire and light · goods, tools and garments · fixtures, records, transport and living things. Every class file mirrors its template path, and nothing instances `/lib/`. What they found is the taxonomy below.
- **The builds in flight** touch 7 thing rows between them: organism-sleep's testbed bedding and hiring-mods' market stall.

Therefore what is genuinely new here is:
- the taxonomy below, with its renames, merges and re-homed rows;
- thing's per-individual fields;
- family kinds in the commons;
- values a whole class agrees on, moved onto the class;
- two composition fixes: what a sealed vessel conducts, and that a bare `Thing` is fixed in place;
- arm P armed for `thing`.

## The taxonomy

Each family: what its classes are after the build. **B** marks a change a player can perceive; each B has a drive step.

### Containers — what holds things, and what holds bulk

| class | is | change |
|---|---|---|
| `Vessel` (the twin) | a container a row may stock | absorbs farming `Rick` and its 4 ricks |
| `Chest` | a lidded box with a surface | takes the Duncan Hall footlocker (**B**: a lid and a top) |
| `Receptacle` | an open bulk holder: a bowl, a pan, a bin | its docblock stops claiming liquids only; takes the milling toll bin |
| `GradedReceptacle` | a bulk holder whose contents carry a grade | kept: a sheaf is graded straw you pour into a retting pit (a `/trade/farming/thing/sheaf` kind) |
| **`Package`** (was `Bottle`) | the sealed, graded, census-counted retail unit: a bottle, can, keg, cask, sack, bag of ice | absorbs `Sack`. Takes the dry-goods sacks (compost, potting soil, malt, spent grain, frass) and the sealed chemicals (vitriol, naphtha, lye, glycerin, soft soap) off `Receptacle` (**B**: they read sealed while closed, carry a grade and are counted) |
| `Flask` | a vacuum flask | absorbs `Thermos`; **the only vessel that is vacuum-insulated when closed** (**B**, below) |
| `Vat` | a big open bulk vessel you can also set things on | absorbs sugar's `CuringPot` and quarrying's `Tub` (**B**: every vat has a top surface) |
| `Fitting` | a fixed piece of furniture | takes the coat pegs off `Chest` (things hang *from* it) |
| `Station` | a built-in place to work at | takes the open grave plot off `Chest` (things go *in* it) |

Everything else in this family keeps its name: `Pack`, `Locker`, `Crate`, `Barrel`, `Icebox`, `Mould`, `ServingVessel`, `Dish`, `PlantPot`, `FlowerPot`, `WaterStore`, `AirTank`, `Midden`, `Still`, and the trade pots.

### Fire and heat

| class | is | change |
|---|---|---|
| **`Firebox`** (was `Forge`) | a fire in a box | the twin of its base; absorbs potash's `AshPit`; `SmeltingFurnace` extends it |
| new **`Hob`** base | a flued fire you set a pot on | substrate only, never a row's class |
| `Oven` | a hob with a chamber | only true ovens and kilns stay |
| `Hearth` | a hob that warms the room | takes the brine hearth, sugar's arches and the forestry evaporator off `Oven` (**B**: they warm the room; nothing goes in them). ⚖ The creamery's low hearth **stays on `Oven`**: it is a closed firebox on purpose, because a room-warming hearth took the creamery to 301 K and broke butter and curd (dairy D6) |
| `Brazier` | an open fire in a pan | takes the practicum braziers off `Campfire` (**B**: you cannot sit at a brazier) |
| `Campfire` | a brazier you sit around | — |
| **`Fuel`** (was `Firewood`) | a piece of fuel that burns | absorbs `Turf` and `Bagasse`; takes charcoal off the food class, cordwood off `Crop` and brash off `Good`; gains a moisture state (every fuel row starts dry) and a grade, but is not counted as a made good, so coal, logs and sulfur stay recipe inputs (**B**: charcoal and cordwood stop spoiling; brash burns) |

The kernel laundry `Copper` (a water fixture, so it cannot sit under `Hearth`) gains a real fire: **B**, it burns fuel instead of a lit/unlit switch. ⚖ It ships fueled and lit; when the fuel is gone the copper goes cold and there is no hot wash until someone stokes it, which is the laundress's work.

### Light

| class | is | change |
|---|---|---|
| **`ColdLight`** (was `PortableLight`, out of `equipment/`) | a light that burns nothing: glowcap, a battery headlamp | — |
| `SconceLamp` | a cold light hung on a wall | extends `ColdLight`; its copied light rule is deleted |
| `Lamp` | a light that burns oil | takes the 8 lanterns and 2 oil lamps off `SconceLamp` (**B**: they hold oil and burn it); can be carried until it is hung |

### Goods and materials-as-objects

| class | is | change |
|---|---|---|
| `Thing` | immovable matter, part of a place | **fixed in place by default** (**B**: a wall, a noticeboard or a byre can no longer be picked up) |
| `Good` | a carryable article somebody owns | takes the likeness off `Thing` |
| new kernel **`Lump`** (quarrying's, moved) | a pooling piece of raw matter, not made | takes field stone, marl, slag and bone off the food class, and moulding sand and pulp off `Thing` (**B**: they stop spoiling); `Ore` extends it |
| `Pigment`, `Grog` | made stock | kept separate from `Lump`: a made good is gathered differently from raw matter |
| kernel **`Brick`** (ceramics', moved) | a fired brick | takes the commons firebrick off `Scrap` (**B**: a grade, durability, a green state) |
| `Casting` | a made shape that melts | takes the beeswax cake and the rubber sheet off `Thing` (**B**: they melt) |
| `MetalCasting` | a cast metal shape | takes the lead sheet |
| `Ash` | ash with an alkali share | takes the spent ash |
| `TextileStock` | fiber stock | takes oakum and down |
| **`BarStock`** (was smithing `Stock`) | metal in bars | retail's `Stock` is the counter |
| **`GlassSheet`** (was glass `Sheet`) | a sheet of glass | paper's `Sheet` is the page |

### Tools, parts, instruments, weapons

| class | is | change |
|---|---|---|
| new kernel **`Part`** | a made piece meant to be fitted: a head, a blade, a rivet, a sole | takes the 32 parts sitting on `Tool` (axe and pick heads, blades, crossguards, rivets, soles, the compass pieces …) and the brush handle and bristle (**B**: they stop counting as tools; fitted, they still make one) |
| `Tool` and its verb-bearing subclasses | a thing you work with | kept |
| kernel **`KitchenTool`** (cooking's, moved) | a tool that touches food or drink | the bar's muddler, strainer, spoon and juicer move onto it (**B**: they get dirty and can carry contamination into a drink) |
| `ScrewPress` | a press | gains the `press` capability; the wine presses move onto it |
| `Assembly` | a thing made of parts | takes the Hesper's rigging off `Tool` |
| smithing `Anvil` | an anvil | the goods yard's commons anvil moves onto it (**B**: `hammer` and `quench` work there) |
| **`GardenSpade`** (was farming's `Spade`) | a spade for beds | it extends the kernel `Spade`, which keeps the name |
| **`FishTrap`** (was fishing's `Trap`) | a net, pot or keepnet | the kernel `Trap` becomes `Hazard` (below) |
| `CocktailShaker` | — | moves into the hospitality pack, the only trade that uses it |
| `IdentifiableThing` | — | **retired**; its one unplaced row ("a potion of healing", a solid) goes, and real potions are `Potion` |

### Wearables and carried things

| class | is | change |
|---|---|---|
| `Garment` | anything worn over the body: armor, a jumpsuit, a shirt | kept: purpose is which channel it intercepts |
| `Watch` | a pocket watch | moves from a locality into the kernel |
| **`HandSign`** (was `Paddle`) | a sign on a stick | — |
| **`Screen`** (was `Tablet`) | a screen you read or watch | the gazette's fixed screen is not a tablet |

Row fixes, no class change: the diving weight belt claims the waist, not the torso, and the diving boots claim the feet, not the legs (**B**: covering moves). The four identical bandage rows become one commons row.

### Furniture and fixtures

| class | is | change |
|---|---|---|
| **`Furniture`** (was `Chair`) | something a body rests on: a stool, chair, bed or cot | absorbs Duncan Hall's `Bed`; things can rest on it (**B**: `put cup on stool`) |
| **`FoldingFurniture`** (was `FoldingChair`) | furniture that folds: a camp chair, a bedroll | — |
| Duncan Hall `Desk` | the dorm desk | re-parented onto `Fitting` (**B**: fixed in place) |
| new kernel **`Signboard`** | a sign you can mark | absorbs `Signpost` and painting's `SignBoard` |
| **`Hazard`** (was the kernel `Trap`) | an armed trap in a place | water's `RiverHazard` extends it (**B**: an armed trap cannot be picked up; `TrapKit` stays the portable form) |
| kernel **`Bell`** | a bell that rings its own note | absorbs smelting's `Bell` and the ferry bells; diving's `SignalBell` extends it (**B**: the ferry bells ring in the air, where you can place them) |
| **`DivingBell`** (was diving's `Bell`) | the bell you go down in | — |
| **`ManaConduit`** (was arcana's `Conduit`) | a conduit for mana | water keeps `Conduit` |
| `Herdbook`, `ClaimsRegister`, `JobBoard` | records and boards on a wall | fixed in place (**B**: they can no longer be carried off) |

### Transport

| class | is | change |
|---|---|---|
| kernel **`Cart`** (was `Handcart`, out of `equipment/`) | a cart you push, pull or hitch | takes the campus farm's handcart off `Good` (**B**: it can be hitched and loaded) |
| transport `HaulageRig` | a rig an animal draws: wagon, travois, sledge | extends `Cart` |

### Living and growing things

| class | is | change |
|---|---|---|
| **`SeedCrop`** (was `PlantableCrop`) | a crop you sow from seed | an adjective is a mixin's name |
| **`KeptGardenBed`** (was `PermanentBed`) | a garden bed that keeps what grows in it | `Panel` extends it |
| **`KeptRearingTray`** (was sericulture's `HouseTray`) | a silkworm tray that keeps its rearing | — |

### Two naming rules this build writes down

- **`Singleton<Base>`** is a variant with one instance, cited by its path. **`Kept<Base>`** is a singleton that also keeps what is inside it across a restart, using the player's own word ("Kept:" in `look`).
- **Coppers.** The kernel's laundry copper keeps `Copper`. Textiles' cloth-boiling pan becomes **`ScouringCopper`**, and sugar's boiling vat becomes **`SugarCopper`**.

## Goals

- **Every thing behaves as before, except the B changes above**, each of which now matches what the thing is.
- **The next thing an author writes states only what makes it this kind of thing.** That is its measurements, its material, its words and its price, plus `extends:` its family.
- **A value every row of a class states is the class's own.** It applies to mechanics only, on classes of three or more rows.
- **Every class's name says what its rows are, and every class lives where its users are.**
- **An author pasting a family's lines onto a new thing is told before merge** which family to extend.

## Non-goals

Each of these is a mechanism, not a class, and each is recorded in row-composition-slate § *What the thing-rows build left*:

- **Hands derived from a body's size** (a spear that a big body wields in one hand) → [embodiment.md](../subsystems/embodiment.md)'s open questions. No such mechanism exists, so the spear keeps its two hands.
- **Underwater sound that no one can place**: `SignalBell` stays as the stand-in → the senses slate.
- **A fuel's two wetness states** (combustible saturation and moisture): composing both is accepted and recorded → fire.md.
- **Affordances as data**, which would collapse the verb-bearing `Tool` subclasses → base-class-narrowing-slate N3.
- **Who keeps the lamps filled** → vocations.md. ⚖ The lanterns burn honestly (G2 (a), 2026-12-03): each ships full and lit, burns about a pint a night, and goes dark when it is empty. The rooms they light are dark until someone refills them, which makes the lamplighter a real job now, and the laundress's stoking of the copper with it. Designing those jobs is not this build's; no stopgap keeps the lamps lit.
- **A lid that stops pouring.** ⚖ (G1 (b), 2026-12-03) "Closed" keeps its shipped meaning: the vessel reads sealed, holds gas and keeps its smell in, and pour, fill and drink do not read the lid. A lid check is a bulk mechanism → bulk.md, not a classification.
- **The `idea` branch** is the idea pass, a later build in the row-composition slate.

## Placement

- **Family kinds** are abstract rows in the commons at `/stuff/thing/<family>` (generic-objects). A family only one trade uses goes in that trade's root.
- **Classes follow the five namespace axes.**
  - A class only one pack uses moves into that pack (`CocktailShaker`).
  - A class two packs with no common ancestor need goes to the kernel: `Lump`, `Brick`, `Bell`, `KitchenTool`, `Cart`, `Signboard`, `Watch`.
- **A second jar, coat or spade needs no code**, only a row extending its family.

## Collisions

- **Every row, test, drive and doc that names a renamed, moved or retired class** changes its `class:` line or its import. The plan's census lists them, and `lint:family` plus a grep of `packages/` must find no old name.
- **The live dorm rows (Duncan Hall's bed, desk and footlocker) change class.**
  - A row's class is read when its record is restored, and records are keyed by template path.
  - A class change therefore keeps a record only if the new class has every mixin the old one had. The bed and footlocker merges keep them all.
  - A restart step reads a dorm room back.
- **The shop counters, the bar's cans and the general store's shelves** keep working under their renamed or defaulted classes.
- **Rooms lit by lanterns:**
  - the warming huts' storm lanterns;
  - the creamery cellar;
  - the silk house;
  - the Hesper's hold;
  - the ropewalk;
  - the diving shop.

  ⚖ Each ships full and lit and goes dark after about a night; the room is dark until somebody refills it (G2 (a)).
- **The Hearthworks cookhouse and the creamery** lose nothing: a hearth still heats a pot set on it, and the creamery's firebox does not move.
- **The lavoir's copper** burns fuel now; once it burns out there is no hot wash until it is stoked.
- **Sibling builds:** organism-sleep (testbed bedding) and hiring-mods (the market stall). The build merges master before each wave that touches those packs.

## The surface

- **The command sheet:** none. No verb, subcommand or option is added or changed. Some verbs now **work** where they were refused (`put … on` a stool, `hitch` the campus handcart, `hammer` at the yard's anvil), and some are now **refused** where they used to work (`get` an armed trap, a noticeboard or a wall; `sit` at a brazier).
- **The transcript**, for each B change:

  ```
  > look flour sack
  A flour sack, sealed. …        (closed: it holds and keeps; pouring is not gated by the lid)

  > get noticeboard
  The noticeboard is fixed in place.

  > put cup on stool
  You put the cup on the stool.

  > look storm lantern
  A storm lantern, lit. It holds about a pint of lamp oil.
  … the next night …
  > analyze light
  (the room reads dark: the lantern has burned out)

  > sit brazier
  There is nowhere to sit at the brazier.
  ```

  (The exact wording is the existing refusal rows'; this build adds no new reason rows.)
- **What others see:**
  - the ferry bell's ring is heard in the air, from where the bell is;
  - a lantern's room goes dark when its oil runs out, after about a night, and stays dark until it is refilled;
  - the lavoir's copper goes cold when its fuel is gone.
- **Names:** every class name in the taxonomy above. The ones an author writes most are `Package`, `Fuel`, `ColdLight`, `Lamp`, `Furniture`, `Part`, `Lump`, `Hazard`, `Cart` and `Bell`. Family kind names (`/stuff/thing/<family>`) are chosen in the plan from the census, each named for what it is:
  - garments by where they are worn (`top`, `legwear`, `footwear`, `headwear`, `long-coat`, `apron`, `belt`);
  - tools by what they do (`edge-tool`, `pick`, `sledge`);
  - weapons by how they are used (`blade-weapon`, `bludgeon`, `firearm`);
  - `lantern`, `sack`, `bed`, `seat`, `wand`.
- **Defaults and settings:** no new setting. Class defaults are listed under *What already exists*: `interiorBulk`, `fixedInPlace`, Stock's self-service, Wand's descriptor fields. A lantern ships lit and full.
- **Costs and who may:** none change.
- **What happens on its own:**
  - a lantern burns its oil;
  - a closed bottle, cask or sack now cools or warms like what it is; only a closed flask holds its temperature for hours.
- **The author's surface:**
  - a new thing row is `extends: <family>` plus its measurements, material, words and price;
  - arm D refuses a value its class already answers (with `--fix`);
  - arm P refuses a pasted family line and names the family;
  - authors write the renamed classes in `class:`.
- **The screen:** none.

## Surface decisions

Decided by lens, with the limb named. ⚖ marks the owner's ruling.

- ⚖ **The planner's four gaps, ruled** (2026-12-03, *"go with your recommendations, a for G2"*): G1 closed means sealed, no lid gate · G2 lanterns burn honestly and go dark · G3 the creamery's firebox stays an `Oven` · G4 the laundry copper ships fueled, cold when out.
- ⚖ **The names in the taxonomy, both naming rules and `Package` beside `Packet`, are approved** (2026-12-03: *"names are fine"*).
- ⚖ **One taxonomy, once, aggressively** (2026-12-02): behavior changes are in scope when they make a class honest.
- ⚖ **A value every row of a class states moves to the class** (fork (a), 2026-12-02): mechanics only, on classes of three or more rows.
- **Thing's per-individual fields** are measurements (mass, dimensions and shape, interior capacity and amount, quantity, length), material (its own and what it holds), a lamp's light and burn numbers, fuel capacity, price, and a plant's growth values. `lit:` stays authored on every burner. *Lens 1: what a thing weighs and is made of is what it is.*
- **Only a flask is vacuum-insulated.** Today every closed sealable vessel reads as vacuum, so a capped beer bottle holds its heat like a thermos. *Lens 1 (honest model).* This must land before `Sack` and the dry goods merge into `Package`.
- **One `Furniture` class for seats and beds.** A bed's difference (its slot and posture) is data, and two classes with the same members break the twin rule. *Lens 2.*
- **Sheaves stay bulk holders.** Retting pours a sheaf into its pit; moving it to `Crop` would break the linen chain's first stage. *Lens 1 (the mechanism is the truth).*
- **Raw `Lump` stays separate from made `Pigment` and `Grog`.** The recipe gather tells raw stock from made goods by whether a thing was made, and merging them would stop limestone feeding recipes in silence. *Lens 1.*
- **`Part` is a sibling of `Tool`, not its base.** Rebasing would reorder every tool's mixin chain for no behavior gain. *Lens 2.*
- **A bare `Thing` is fixed in place.** Its own docblock already says so. Made goods sitting on it move to `Good` first, so none of them becomes immovable. *Lens 1.*
- **Lanterns burn oil, honestly** ⚖ (G2 (a), 2026-12-03). A lantern that never runs out betrays the fiction (lens 3a). Each ships full and lit, burns out in about a night, and its room is dark until refilled.
- **The Vessel/Receptacle three-way swap is declined.** A ship *is* a vessel, and the two names are each defensible; `Receptacle`'s docblock is corrected instead. *Lens 2.*
- **The wand rows' maker line goes.** It names a maker that exists nowhere in the tree.

## Lens pass

- **1 Pedagogy.** Things now behave as what they are: sealed sacks, oil lamps, raw stone that does not rot, a bottle that cools. Each is a small, true lesson. For an author, the taxonomy is teachable: a jar is a bulk vessel plus its size and clay.
- **2 Creative expression.** A new garment, tool or vessel is one `extends:` line plus what makes it this one. A bespoke thing still overrides anything.
- **3a Immersion.** The B changes remove betrayals: a lantern that never empties, field stone that spoils, a beer bottle that keeps heat like a thermos, an armed trap you can pocket. *3b Participation:* the lamplighter becomes a job-shaped hole.
- **4 Values.** None decided.
- **5 Continuity.** A class path is read at mint and at restore. Live records survive where the new class keeps every mixin of the old one, and a restart step proves it for the dorm room and a kept tray.
- **6 Economy.** Packages are still counted and sold; the sacks now join the census. Lamp oil gains a real demand.
- **7 Governance.** None.

## The drive

Every step is `instant`, `short` or `staged`, and every step is driven. Steps 1–16 assert through player verbs (`player`) unless marked `staged`.

### Blocking drive

1. **A package** (`instant`): at the bottling yard's counter (the bar sells no can of cola), `buy` a can of cola, `pour` it into a glass and `drink`. It reads as before.
2. **A sack** (`instant`, `staged`): handed a flour sack (now a `Package`), `look` at it: it reads sealed. `pour` some into a bin; it pours as before. It is counted in the regional census.
3. **Only a flask holds heat** (`short`, `staged`): fill a flask and a corked bottle with hot water, close both, and advance an hour. The flask is still hot; the bottle has cooled toward the room.
4. **A hearth** (`instant`, `staged`): at one of the hearths that moved off `Oven` (the plan picks which: the brine hearth or a sugar arch), `put` a pot on it and read the room's warmth. Nothing can be put *in* it. In the creamery, the low hearth is still a closed firebox and the room stays cool.
5. **Fuel** (`instant`): put a split oak log and a piece of charcoal on a hearth and `light` them. Both burn. `look` at the charcoal shows no spoilage.
6. **A lantern** (`short`, `staged`): at night in the Hearts Delight silk house, `analyze light`: it is lit by its lantern. `look` at the lantern: lit, holding oil. Advance an hour: it still burns, with less oil. Stage its oil to nearly empty and advance: it goes out and the room reads dark. Refill it and `light` it: lit again.
7. **The laundry copper** (`short`, `staged`): at the lavoir, the copper is lit and heats its water; stage its fuel to empty and advance: it goes cold.
8. **A cold light** (`instant`, `staged`): in the Ferrow winze foot at Rejection, `analyze light`: lit by the glowcap, burning nothing.
9. **Furniture** (`instant`): at the bar, `sit` on a stool, then `put` a cup on it. In a Duncan Hall dorm room, `lie` on the bed.
10. **Fixed in place** (`instant`): in the terminal hall, `get noticeboard` is refused (the market has none). In the testbed, `get` an armed trap is refused, and a trap kit can still be carried.
11. **A part** (`instant`, `staged`): handed an axe head and a haft, `fit` the head to the haft. It makes an axe. The head alone is not offered as a tool.
12. **Raw matter** (`short`, `staged`): handed field stone and slag, advance a day. Neither shows spoilage.
13. **A bar tool gets dirty** (`instant`, `staged`): at the bar, `muddle` with the muddler, then `look` at it. It reads used. `wash` cleans it.
14. **Garments** (`instant`): handed a shirt from a garment family and the diving boots, `wear` both. `look` at yourself: the shirt is worn where it always was, and the boots cover the feet.
15. **A cart** (`instant`, `staged`): at the campus farm, `hitch` the handcart and load it.
16. **A bell** (`instant`, `staged`): at the Nesbit ferry, `ring` the near bell. Someone at the far landing hears it from the bell's direction.
17. **Restart** (`instant`, `staged`): restart the world. Then steps 1 and 6, the Duncan Hall dorm bed (still there, still lain on), and the silk house's kept tray (its rearing kept) read as before.
18. **The gate** (`instant`, `staged`): a planted thing row pasting a garment family's slot lines fails `lint:row-repeats`, which names the family to extend.

### Soak drive

*None.* No step needs more than an hour of game time.

## Acceptance criteria

- Every thing reads, weighs, holds and works as before, except the B changes, each of which a player can see matches what the thing is.
- A shop counter serves itself, and a bulk vessel holds bulk, without any row saying so.
- Only a closed flask holds its temperature for hours.
- An armed trap, a noticeboard and a wall cannot be picked up; a trap kit and every made good can.
- Lanterns burn oil and go dark when empty until refilled; glowcap and battery lights burn nothing. The laundry copper burns fuel and goes cold when it is out.
- An author adding a garment, tool or vessel writes `extends:` and only what makes it this one.
- An author pasting a family's lines is told, before merge, which family to extend.
- No row, code or doc names a retired or old class name.
- Nothing about any thing changes after a restart, including the dorm room's bed and the kept silk tray.

## Cross-references

- [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (seed; reuse ledger; what the passes left) · [object-taxonomy-slate](../slates/tech-debt/object-taxonomy-slate.md)
- [templates.md](../subsystems/templates.md) · [lint-family.md](../lint-family.md) · [bulk.md](../subsystems/bulk.md) · [thermal.md](../subsystems/thermal.md) · [fire.md](../subsystems/fire.md) · [light.md](../subsystems/light.md) · [crafting.md](../subsystems/crafting.md) · [assembly.md](../subsystems/assembly.md) · [spoilage.md](../subsystems/spoilage.md) · [textiles.md](../subsystems/textiles.md) · [furnishing.md](../subsystems/furnishing.md) · [hazard.md](../subsystems/hazard.md) · [conveyance.md](../subsystems/conveyance.md)
- The place-rows build (!771): the kind rule, and the precedent for the proof.
