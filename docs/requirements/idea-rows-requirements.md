# Idea rows — requirements

**Kind:** refactor/sweep — the idea branch's taxonomy, made whole once
**Leads from:** content, with kernel class changes (renames, merges, relocations, class defaults, field convergences, one reading fix)
**Scope estimate:** about 7 waves · a 19-step blocking drive · about 50 packs (rows; materials alone sit in 38) · about 16 classes renamed, merged, moved or retired and 7 fields converged or retired. Four shared mechanisms change, so the plan owes a consumer census of each: **how a species' kingdom is found** (every animacy check reads it), **what an empty list or map means to the gate**, **what a catalogue reads when a row states less**, and **the material merges** (a class that now burns, melts or poisons only by its figure).

The idea pass of the template taxonomy, after the agent pass (!757), the place pass (!771) and the thing pass (!776). It keeps the owner's brief for the series (2026-12-02): *"we're only gonna do this exercise once hopefully … I want to have one working taxonomy that expresses everything we want to express"*, and for this pass, *"finding appropriate names for classes where two ideas converge … rename and relocation … in scope."* So this build does five things:
- names every idea class for what it is, and gives each idea a single home;
- puts every row on the class that is true of it, **including where that changes behavior**; every **B** change has a drive step;
- gives placeholder physics its honest figures (lens 1: a derivable world);
- reads a species' kingdom from what it inherits, so every animal is animate;
- arms the `idea` branch of the row-repeats gate.

Seeded by [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (the idea pass, § *What the thing-rows build left*: the counter's lines were this pass's; its queue order is deleted, below). **The reuse ledger is in the row-composition slate**, § *Reuse ledger for the plan (idea rows, 2026-12-04)*.

## What an idea row is

**A definition the world reads, not an object in it**: a substance (*oak*, *gin*), a kind of living thing (*Sus domesticus*), a condition, a discipline, an institution, a zone, a way between places. Most are minted once and cited by path from everything else, so an idea row's path is an identity and its **figures are what other rows compute with**. What makes one idea this idea is its **measurements and its links**; sibling rows pasting the same figure are either a family nobody wrote down or a placeholder copied, and this pass tells the two apart.

## What already exists

- **The idea branch:** 1,302 rows with data (plus 662 data-less controllers). Arm P counts **4,249 pasted lines in 524 clusters**; its `idea` ceiling is unset.
  - **Materials** 418 rows, 50 classes: 2,379 of the pasted lines, 1,914 of them physical constants. 31 rows extend a parent; none is abstract.
  - **Living things:** 88 species, 50 conditions, 16 body plans, 13 locomotion modes, 4 clades, 7 modalities: 1,010 lines.
  - **Institutions and the rest:** 705 rows (99 disciplines, 106 organizations, 125 zones, 58 readings, 22 spells, 27 localities, 33 exits, 23 structures, 30 water and expanse rows, 17 warrens, 20 corpo rows): 858 lines.
- **Three surveys** (materials · living things · institutions), resolved to source; their findings are the taxonomy below.
- **Organism-sleep (build-3, MR !768)** adds the first species kinds — `mammal`, `hominid`, `cetacean`, `bird`, `fish`, `amphibian`, `arthropod` — carrying sleep fields, and re-parents about 45 species onto them. **This build lands after it** and extends those kinds.
- ✅ **The discipline catalogue fix (MR !782).** The agent-rows `--fix` cut `channel: skill` from 87 discipline rows because it is the class's default, but the catalogue reads raw row data, so 87 of 100 disciplines vanished from `competence` and from crediting. !782 makes a row with no channel a skill. The general lesson is a goal below.
- **Found while surveying, unconfirmed:** 11 species sit outside the taxonomy folders — the **shade**, cat, wolf, hog, and 7 fish — and the game finds a species' kingdom by its folder, so they read as not animate. Every verb that requires an animate actor refuses them, which would leave a dead player's shade unable to open a door or drink. Mortality.md designs the shade animate. The drive confirms the defect on master first.

Therefore what is genuinely new here is:
- the taxonomy below, with its renames, merges and re-homed rows;
- honest figures for the placeholder physics;
- the kingdom read from inheritance, and the plant, fungus and animal kinds;
- idea's per-individual fields and family kinds;
- an empty list or map counted as a default;
- arm P armed for `idea`.

## The taxonomy

Each family: what its classes and rows are after the build. **B** marks a change a player can perceive; each B has a drive step.

### Materials — what a substance is

| class | is | change |
|---|---|---|
| **`StructuralTissue`** (was `HideHorn`) | the durable parts of an animal: bone, horn, ivory, wool, feather, silk, chitin, leather | its 19 rows are none of them hide or horn; `Hide` and `Horn` extend it. Takes kermes (dried insects) off `Herb` |
| `Hide` | raw skin, which spoils until tanned | takes fish skin and hide scraps (**B**: they rot until tanned) |
| **`Lipid`** (was `FatOilWax`) | fats, oils and waxes: they melt, boil and burn | takes whale oil off the petroleum class (not a B: its row never stated a toxin, so it was never toxic). `Fat` extends it |
| `Fat` | a lipid a body eats, which turns rancid | takes **butter** off `Food` (**B**: butter melts above its melting point, burns and turns rancid) |
| **`Hydrocarbon`** (was `Oil`) | petroleum, coal tar, asphalt, turpentine: they burn, boil and poison | true of every row once pine gum and whale oil leave (turpentine is a terpene, a hydrocarbon). Gains solidity, so asphalt and paraffin wax are hard; paraffin wax moves here off `Lipid` |
| **`Finish`** (was `PigmentPaint`) | what is laid on a surface, and its colors: paint, glaze, ink, varnish, gesso, whitewash, pigments | **absorbs `CoatingOil`** (linseed oil, pitch, wood tar). Whether a finish burns is its own figure, not its class (**B**: varnish, oil paint and printing ink burn, once the honest figures give each its heat of combustion; none states one today) |
| `Glue`, `Resin` | an adhesive; a natural resin that sets, softens and burns | `Glue` takes papermaking size; `Resin` takes pine gum |
| **`Alkali`** (was `Lye`) | a caustic base: lye, potash, quicklime, washing soda | the sibling of `Acid`; takes wood ash and spent ash off the fuel class (**B**: ash does not burn; the ashery still leaches it) |
| `ElementalMetal`, `Alloy` | metals | **`ToxicMetal` and `ToxicAlloy` are retired**: whether a metal poisons or leaches is its figure (lead and pewter keep theirs). `RadioactiveMetal` extends `ElementalMetal`. `Metal` names no row, so it is substrate |
| `SolidFood` | a food with a texture | takes cheese, cooking sugar, the fruits and the remaining solid rows off `Food` (each gains a real hardness) |
| **`LiquidFood`** (was `Drink`) | a food that is poured, drunk or not: wort, wash, must, milk, juice, wine | the 12 process liquors are honestly here. Takes wine vinegar off `Food` |
| `Syrup` | a solution boiled down | takes simple syrup and honey. A boiled-down row extends the juice it came from, never the reverse (cane juice and raw liquor swap) |
| `Spirit` | a distilled drink, which burns | takes the four liqueurs off `Drink` (**B**: aperitivo, bitters and orange liqueur catch when warmed and lit) |
| `Food` | what a body eats | names no row except those the plan's census finds are neither solid, poured nor boiled down (cooking's generic `cooked` and `blend` are the candidates), each recorded |
| `EdibleSalt` | salt | stops spoiling; it never could (lens 1) |
| `FuelGas` | a gas or airborne dust that burns | takes turpentine vapor off the petroleum class (**B**: it fills a closed room and reads as a flammable vapor) |
| `Plaster` | a mixture that sets | takes concrete off `Ceramic` (concrete is cast, not fired). `Plaster` gains frost damage, so concrete keeps it |
| `Stone` | rock | takes chalk off `Finish` |
| `Muscle` | the flesh of one working muscle | **kept**: it is the butchery mixin made concrete on flesh, the twin pattern, and the name is true |

**Status-quo rows.** Where a move would break a chain's stage (as the sheaf did in the thing pass), the row stays and is recorded: bone meal stays `Soil` if fertilizing reads its class; chalk stays a `Finish` if any recipe lays raw chalk as a coat; the silkworm egg stays as found (an overwintering egg that must not spoil is sericulture's mechanism, below).

### Honest figures

Each placeholder below gets the value its substance measures. A **family kind** carries the family's figures, so a new oak or a new gin states none of them; the plan's figure table cites a source for each.

| what | today | becomes |
|---|---|---|
| the 13 spirits and 4 liqueurs | pure ethanol's heat capacity and conductivity | their own strength's (**B**: a dram warms in the hand and chills on ice more slowly) |
| neutral spirit | a 40% spirit's density | a 95% spirit's (a liter carries about 14% lighter), and a dram-sized serving of about 30 ml, so about 22 g of ethanol (today a 120 ml charge at 45). Recipes measure by volume and are unaffected |
| **alcohol dose** | grams of ethanol per serving, but whisky, brandy, grappa and the new-makes carry their strength *percent* as grams (whisky 40 per dram; gin, vodka and rum 19), and bitters carries 22 in a 2 ml dash | grams per serving by strength: every 40% spirit doses alike at about 19 (**B**: whisky is no longer twice as strong as gin; new-make, grappa and the liqueurs fall to their honest doses) |
| cheese, butter | milk's figures | a cheese's and a fat's, butter with its own melting point |
| alum, copperas, tannin | moist wood's conductivity; alum's figures on tannin | a dry salt's; tannin its own |
| gypsum, shell | water's conductivity | a rock's |
| lead glaze, lead white | a silicate's density and heat capacity | a lead compound's |
| the hardness and toughness floor of 1 (58 rows: flesh, dough, sand, peat, paper, beeswax, enamel …) | a stand-in so the row passes a gate | each substance's own; felt where a blade or blow meets it |
| syrups' conductivity | meat's | a sugar solution's |
| varnish, oil paint, printing ink | no heat of combustion | their oil's, by share, so they burn |

### Living things

| class or row | is | change |
|---|---|---|
| species kinds | `animal` (new, the parent of build-3's seven), `plant` (new), `fungus` (new) | **each states its kingdom**; the game reads a species' kingdom from what it inherits (**B**: the shade, cat, wolf, hog and the 7 fish are animate). The one Constructa species (the tutor-bot) fits no kind and states its own kingdom. The folders stay and decide nothing |
| `_parentCladePath` | — | **retired**: stated on 86 rows, read by nobody |
| the family facts | lifecycle, sex system, default material and body plan, diet, rhythm | move onto the kinds; the hominid kind carries what every people shares (biped, sentient, the fist, casting) |
| `Species` | — | `reproductiveMode` defaults to sexual (81 of 88) |
| **`adultMass`** | a grown one's mass | absorbs `baseMass` (10 hominid rows state one, 24 animals the other, never both) |
| the hog | one species | `/stuff/idea/species/hog` merges into the one *Sus domesticus*; cooking's hanging carcass and the testbed cite it (**B**: the carcass is a swine's, so its cuts are a pig's) |
| `Condition` | a state a body is in: an affliction, an infection or a physiological state | one class; two kinds, `toxin` and `infection`, carry their progressions. Its header stops calling pregnancy and sleep afflictions (the kernel holds no moral opinion) |
| **`HearingModality`** (was `SoundModality`) | the hearing sense | every other modality is named for its channel |
| body plans | shapes any species can take | `silkworm-larva` → **`caterpillar`**, `silkworm-pupa` → **`pupa`** (a second moth reuses them); `fowl` extends `avian`, as `canid` extends `quadruped`; a body plan's `thermalStrategy` moves to the species, where physiology lives |

**Unit and spelling bugs**, fixed by lens 1:
- **Lifespans in years.** The bee (720–1,800) and the silkworm (40–60) are authored in days (**B**: they age on their real span; neither lives centuries).
- **The fungi** spell `saprotrophy` and a sex system of `none`, once each.
- **The six crops with `diet: none`** (crocus, barley, sugarcane, wheat, turnip, clover) inherit the plant kind: photosynthesis, the sessile plan, no daily rhythm. Crocus and sugarcane keep `asexual`.
- **Vision, checked and unchanged.** An unauthored eye perceives light as it is; it does not see in the dark. The 13 rows restating it are dead lines. A night eye or a night-blind one is per species, authored where content wants it.

### Institutions, zones and ways

| class, field or row | change |
|---|---|
| discipline rows | a **`magic` kind** (arcana) for the 18 grid disciplines. **None of the nine trade disciplines the platform ships moves** (⚖ 2026-12-05): the platform's own verbs or rows exercise cooking, butchery, smithing, diving, medicine, mixology and ropework, and platform rows name bartending and retail sales as edges. `specializes: ""` (3 rows) becomes a list |
| organization **`name`** | one field: absorbs `label` (60 rows say `name`, 15 `label`, one both) |
| a house's bank | **stays as found** (⚖ 2026-12-05): each house keeps naming its bank, and the 87 lines stay counted. A realm-level house bank is a non-goal, below |
| who appoints | a **`crown-outfit` kind** (the realm's prime minister appoints) for the 21 crown houses; a company's owners appoint its officers without the row saying so; the drilling outfit's authority, malformed today, is its owner |
| `call` | **a house's own**, never defaulted: employment.md's rule (a default would make the call optional, and `lint:menu-staff` exists to force it) |
| the counter's queue order | **deleted** (⚖ 2026-12-05): `discipline: scrum` on a counter is read by nothing, and *discipline* is the skill word everywhere else. The field and its 41 row lines go until something reads it |
| `Company` | starts a shift on hire by default (5 of 5) |
| the seven zone classes | move into **one zone cluster** in the idea branch (three sit under `idea/place/`, which reads as a place) |
| exits | one spelling, **`conditional`** (6 rows say `_conditional`); a ford, ferry, snowbound or ice crossing is conditional because of what it is, and the gate learns to read that from the class. Whether wheels pass stays each row's own: a ford, a ferry and an ice crossing take a wagon, a snowbound pass does not |
| addresses | zones' `address` and localities' `_address` become one spelling, `_address` (the place branch's) |
| Terminus | the platform pack stops shipping Terminus: the `terminus` and `terminus-city` localities, both Terminus governments, the `terminus-city` ship register and its four registered ships move to the `terminus` pack. Recorded as left: the reserve's Terminus counters, the constabulary's Terminus lines and two kernel defaults that name Terminus |
| readings, spells, locomotion modes, modalities | each row is its own definition; their fields are per-individual, and nothing is inherited |
| a ship's company | `/stuff/idea/Business/ship-company` keeps its path, because minted companies are keyed under it |

### The vocabulary

**"Kind" means an abstract row**, the word all four passes use. Material classes are called **material classes**: the docstrings and the material gate say so, and the gate is renamed `lint:material-classes`. *Lens 2: one word, one thing, and the row's sense is the one authors meet everywhere.*

## Goals

- **Every idea behaves as before, except the B changes and honest figures above**, each now matching what the thing is.
- **Every animal is animate**, wherever its row sits.
- **The next idea an author writes states only what makes it this one**: its measurements and links, plus `extends:` its family.
- **A definition read by a catalogue keeps working when its row states less.** A line the gate calls dead, or a value moved to a kind, never silently empties a catalogue (disciplines, spells, marks, governments, readings); the gate and `--fix` cannot cut a line a catalogue depends on.
- **Every class's name says what its rows are; every field has one name; every idea lives with the pack that uses it.**
- **A copied figure stays visible.** Physical constants stay counted by the gate, so a placeholder pasted onto a new substance is caught.
- **An author pasting a family's lines is told before merge** which kind to extend.

## Non-goals

Each recorded in row-composition-slate § *What the idea-rows build left*:

- **Airborne matter.** Flour dust, flax dust, smoke and salt vapor carry a 100 K boiling point to stay in the air. An honest boiling point would make smoke condense, which is a worse betrayal, so the device stays as a known dishonest figure until the airborne state is a mechanism → [fire.md](../subsystems/fire.md).
- **A living egg as a material**: the silkworm egg stays as found → [sericulture.md](../subsystems/sericulture.md).
- **Locality inheritance** (children restating a parent's reach, lighting and commons) and **a river's latitude derived from its realm**: mechanisms → [address.md](../subsystems/address.md), [watershed.md](../subsystems/watershed.md). The values stay stated.
- **A counter's business derived from its room**: the link stays per row → [retail.md](../subsystems/retail.md).
- **A realm-level house bank.** Nothing in a realm can name the bank its houses use, and a business has no link to its realm; the mechanism is undesigned → [banking.md](../subsystems/banking.md). Every house keeps its own line.
- **Moving material folders, or a live institution's path** (the market's businesses outside `idea/`, the `outfit`/`business` leaves). A path is an identity: things cite materials by path, and an institution's bank account is keyed by its path. → nowhere, deliberately.
- **Undead on the ghoul and troll.** No reader exists → [mortality.md](../subsystems/mortality.md) when one does.
- **Ship as an idea**: stays an idea. Whether a structure with physical state belongs elsewhere → [construction.md](../subsystems/construction.md).
- **The composition primitive** (a row with two parents: a dairy that is also a drink) → row-composition-slate, gated on volume.

## Placement

- **Family kinds** are abstract rows in the commons: `/stuff/idea/material/<family>`, `/stuff/idea/species/kind/<family>` (beside build-3's). A family only one trade uses goes in that trade's root (the `magic` discipline kind is arcana's).
- **A pack whose species extend a kind declares that dependency.** The seven plant-bearing packs, apiculture and sericulture today cite species rows without one.
- **Classes follow the five namespace axes.** A world without the `terminus` pack ships no Terminus.
- **A second spirit, wood, people or crown house needs no code**, only a row extending its kind.

## Collisions

- **Every row, test, drive and doc naming a renamed, moved or retired class or field** changes. The plan's census lists them, and `lint:family` plus a grep of `packages/` must find no old name.
- **Persisted records.** A zone's saved class must read back under its new name; a restart step reads it back. (Organizations are not persisted, so no saved `label` exists.)
- **Animacy** gates hundreds of verbs, so the kingdom change reaches every agent. The census proves that no species which was animate stops being so.
- **Dave's Bar**: whisky drinks at gin's strength; the cocktails with bitters or liqueur are flammable when warmed.
- **The Hearts Delight creamery**: butter melts only above its own melting point, so the cool creamery keeps it firm; cheese ripens as before.
- **The ashery**: ash leaves the fuel class; the hopper still makes lye from it.
- **Trade-cooking's hanging carcass** yields a pig's cuts.
- **Sibling builds:** organism-sleep (!768, lands first; this build extends its kinds); durable-record renames a data-less warden row; court touches no idea rows. The build merges master before each wave that touches species-and-names.

## The surface

- **The command sheet:** none. No verb, subcommand or option is added or changed. Verbs now **work** where they were refused (a shade's `open`, `drink`, `say`; a cat's `eat`).
- **How a person gets the verb:** unchanged.
- **The transcript**, for each B change:

  ```
  > enroll                       (choosing a people)
  Dwarf (Homo khazadicus)
    Classification: Animalia · Chordata · Mammalia · … · Homo
    Sexes: male, female, intersex          (every people: the owner's ruling)

  (as a shade, after dying)
  > open door
  You open the door.
  > get cup
  (refused: a shade has no body to hold it, as designed)

  > drink whisky                 … > drink gin
  (each leaves you equally merry; whisky is no longer doubly strong)

  > look butter                  (on a warm hearthside, an hour on)
  A pat of butter, melting.

  > assay whale oil
  … no toxin.

  > butcher carcass
  You break the carcass into a pig's cuts: …

  > competence
  (every discipline, skills included, as !782 restored)
  ```

  (The wording is the existing rows'; this build adds no reason rows.)
- **What others see:** a lit liqueur's flame; a shade moving through doors.
- **Names:** the classes in the taxonomy (`StructuralTissue`, `Lipid`, `Hydrocarbon`, `Finish`, `Alkali`, `LiquidFood`, `HearingModality`); the body plans `caterpillar` and `pupa`; the fields `kingdom`, `adultMass`, `name`, `conditional`, `_address`; the gate `lint:material-classes`. Kind names come from the census, each named for what it is: materials by substance family (`wood`, `muscle-cut`, `spirit`, `liqueur`, `dairy`, `fruit`, `glaze`, `fired-ceramic`, `wort`, `wash`, `wine`, `cereal`, `dough`, `bast-fiber`, `cast-iron`, `pigment`, `animal-fat`, `potash`, `water`); species `animal`, `plant`, `fungus`; `toxin`, `infection`; `magic`; `crown-outfit`.
- **Defaults and settings:** no new setting. Class defaults: sexual reproduction, a company's shift on hire, a crossing's conditionality.
- **Costs and who may:** none change.
- **What happens on its own:** spirits and cheese warm and cool at their own rates; butter melts above its point; bees and silkworms age on their real span; raw skin rots.
- **The author's surface:**
  - a new idea row is `extends: <kind>` plus its measurements and links;
  - a species states no kingdom: its kind does;
  - arm D counts an empty list or map as a default (with `--fix`), and never cuts a line a catalogue needs;
  - arm P refuses a pasted family line and names the kind;
  - authors write the renamed classes and fields.
- **The screen:** none.

## Surface decisions

Decided by lens, the limb named. ⚖ marks the owner's ruling.

- ⚖ **Whole-taxonomy scope, behavior changes included; wrong physics fixed here; one inheritance for species; an empty list is a default; after !768; zones stay ideas; the discipline fix separate** (2026-12-04, all "fine").
- **Physical constants stay counted; family kinds carry family values.** Measured state points, amounts, pH and water activity are per-individual. *Lens 1, ruled.*
- **`StructuralTissue`, `Lipid`, `Hydrocarbon`, `Alkali`**: each the chemistry's own name, and each true of every row it holds. *Lens 1: a name that teaches.*
- **One `Finish`, burning by its figure.** Varnish and oil paint burn in the world and do not today; two classes split by whether they burn is a figure pretending to be a kind. *Lens 1.* `Glue` and `Resin` stay apart: a resin is not a glue's variant, and the merge would carry no figure gain. *Lens 2.*
- **Toxic metals are a figure.** Copper leaches into acid as surely as lead; single inheritance chose two classes for one fact. *Lens 1.*
- **`SolidFood` / `LiquidFood` / `Syrup`, with no bare food.** The rule a reader can apply is texture. *Lens 2.*
- **`Muscle` keeps its name.** *Lens 2: the twin rule's default is the shared name.*
- **Kingdom on the kinds, folders free.** *Lens 2: one inheritance mechanism, not two.* Moving the 11 rows into folders would change their paths, which every body that cites them stores. *Lens 5.*
- **`adultMass`**, not `baseMass`, which is the body plan's word for its default. *Lens 2.*
- **One hog, in the commons.** One species, one row; the cook and the rancher cite it. *Lens 1.*
- **`call` stays a house's own.** Employment.md's ruling that a default makes the call optional stands. *Lens 2.*
- ⚖ **Each house names its bank** (2026-12-05): no realm object can state one today, so the lines stay and the mechanism is a non-goal.
- ⚖ **The counter's queue order is deleted** (2026-12-05): nothing reads it, and `queue` already names the people waiting.
- ⚖ **The nine trade disciplines stay in the platform** (2026-12-05): each is exercised or named by the platform's own verbs or rows, and a missing discipline throws. *Lens 1.*
- **"Kind" is the row's word.** *Lens 2.*

## For the owner

1. ⚖ **The peoples' sexes — ruled 2026-12-04: inherit `xy`.** Ten peoples said `dioecious` (a plant word) and offered *male, female*; six said `xy` and also offered *intersex*, an accident of authoring. Every people now inherits the mammal kind's `xy`, so every people offers *male, female, intersex* at character creation (**B**). A people whose fiction differs states its own, on purpose.

Nothing else here is a values call: every other fork above has a derivable answer or a lens 2 one.

## Lens pass

- **1 Pedagogy.** Substances carry their real figures: a dram at 40%, butter that melts, a dry salt that does not conduct. Names teach chemistry (lipid, hydrocarbon, alkali), and the kingdom is biology rather than a folder.
- **2 Creative expression.** A new spirit, wood, people or crown house is one `extends:` line plus what makes it this one. A bespoke idea still overrides anything.
- **3a Immersion.** It removes betrayals: a shade that cannot open a door, whisky twice as strong as gin, butter that never melts, a bee that lives centuries. **3b Participation:** none new.
- **4 Values.** One: the peoples' sexes (ruled: inherit `xy`). The Condition header stops ranking pregnancy among afflictions.
- **5 Continuity.** Paths are identities, so no material, species or institution path moves. A class or field rename keeps every saved record readable, and a restart step proves it.
- **6 Economy.** Lamp oil, whale oil and turpentine keep their uses.
- **7 Governance.** Who appoints a crown house or a company's officers is now stated once, by kind or class, and the drilling outfit's malformed authority becomes its owner.

## The drive

Every step is `instant`, `short` or `staged`, and every step is driven. Steps assert through player verbs (`player`) unless marked `staged`.

### Blocking drive

0. **The defect, on master** (`instant`, `staged`), run before the first wave: a staged shade tries `open door`; record whether it is refused. The cat's and a trout's animacy is recorded the same way.
1. **A shade is animate** (`instant`, `staged`): die (staged). As the shade, `say` something, `open` a door and walk through; `get cup` is refused as designed.
2. **A cat is animate** (`short`, `staged`): a cat beside a full bowl eats from it by itself within the hour.
3. **Character creation** (`instant`, `player`): `enroll` and page through the peoples. Each shows a classification, and offers male, female and intersex.
4. **A dram's strength** (`short`, `staged`): two bodies drink a dram each, of whisky and of gin. After a quarter hour, `look` at each: equally affected.
5. **A spirit's heat** (`short`, `staged`): pour a room-warm dram over ice and advance an hour. `measure` its temperature, which matches the plan's value from the honest figures.
6. **A liqueur burns** (`instant`, `staged`): warm a pan of orange liqueur on a lit hearth and put a flame to it. It catches, as brandy does.
7. **Butter** (`short`, `staged`): a pat by a hot hearth melts within the hour; a pat in the Hearts Delight creamery stays firm. A cheese there ripens as before.
8. **A finish burns** (`instant`, `staged`): a pot of varnish set on a lit hearth catches; a pot of glaze slip does not.
9. **Turpentine vapor** (`instant`, `staged`): spill turpentine in the painter's shut workshop. `analyze air` reads a flammable vapor.
10. **Whale oil** (`instant`, `staged`): a regression step, since it was never toxic: `assay` whale oil reads no toxin before and after; a lamp burns it as before.
11. **Raw skin rots** (`short`, `staged`): fish skin and hide scraps, advanced a day, read spoiling; leather does not.
12. **Ash** (`instant`, `staged`): ash on a lit hearth does not burn. At the ashery, the hopper still runs lye from it.
13. **The hog** (`instant`, `staged`): `butcher` trade-cooking's hanging carcass. The cuts are a pig's, the same as a ranching pig's.
14. **Real lifespans** (`instant`, `staged`): a silkworm staged at nine weeks and a worker bee staged past a season, `look`ed at, read old; a young queen reads young.
15. **Disciplines** (`instant`, `player`): `competence` lists every discipline. Exercising carpentry (a trade pack's) and mixology (the platform's) credits both.
16. **A business's name** (`instant`, `player`): a help-wanted sign and a hiring line read the house's name, for a house that used to say `label`.
17. **Restart** (`instant`, `staged`): restart the world. Then steps 2 and 16 read as before, and a minted warren (a Duncan Hall dorm room, whose zone class moved) reads back.
18. **The gate** (`instant`, `staged`): a planted material row pasting the wood kind's figures fails `lint:row-repeats` and names `wood`; a planted `requires: []` is reported dead. After `--fix` over the tree, step 15 still holds.

### Soak drive

*None.* Every span (a queen's life, a winter) has its staged twin above.

## Acceptance criteria

- Every idea reads and behaves as before, except the B changes and honest figures, each of which a player can see matches what the thing is.
- A shade, a cat, a wolf, a hog and a fish are animate, and no species that was animate stops being so.
- Every people's dossier shows its classification, and every people offers male, female and intersex.
- Whisky and gin at the same strength affect a drinker alike; butter melts above its point; a liqueur catches; whale oil is not toxic (as before); raw skin rots; ash does not burn.
- A butchered hog carcass yields a pig's cuts.
- `competence` lists every discipline, before and after the gate's `--fix`.
- A business's name reads from one field.
- An author adding a substance, species or institution writes `extends:` and only what makes it this one; an author pasting a family's lines is told which kind to extend.
- No row, code or doc names a retired class or field name.
- Nothing about any idea changes after a restart.

## Cross-references

- [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (seed; reuse ledger; what the passes left)
- [templates.md](../subsystems/templates.md) § *A row states only what is its own* · [lint-family.md](../lint-family.md) · [race.md](../subsystems/race.md) · [mortality.md](../subsystems/mortality.md) · [char-gen.md](../subsystems/char-gen.md) · [advancement.md](../subsystems/advancement.md) · [metabolism.md](../subsystems/metabolism.md) · [spoilage.md](../subsystems/spoilage.md) · [fire.md](../subsystems/fire.md) · [thermal.md](../subsystems/thermal.md) · [painting.md](../subsystems/painting.md) · [potash.md](../subsystems/potash.md) · [butchery.md](../subsystems/butchery.md) · [employment.md](../subsystems/employment.md) · [banking.md](../subsystems/banking.md) · [civics.md](../subsystems/civics.md) · [zone.md](../subsystems/zone.md) · [boundary.md](../subsystems/boundary.md) · [instrumentation.md](../subsystems/instrumentation.md)
- Organism-sleep (!768): the species kinds this pass extends. The discipline fix (!782): the catalogue lesson.
