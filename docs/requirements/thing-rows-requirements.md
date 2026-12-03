# Thing rows — requirements

**Kind:** refactor/sweep (content rows plus legibility renames)
**Leads from:** content, with kernel class edits (class defaults, renames, moves). No new substrate.
**Scope estimate:** 4 waves · a 9-step blocking drive · about 60 packs touched (rows), about 15 classes renamed or moved · the shared mechanisms that change are class defaults and class paths, so the plan owes a consumer census of every row and test naming a renamed class.

The thing pass of the template taxonomy, after the agent pass (!757) and the place pass (!771). Its subject is that **a thing row is almost always a kind of object** ("a stoneware jar", "a canvas apron"), minted as often as the world needs. So when sibling thing rows paste the same line, it is a family nobody wrote down, not a coincidence. The pass names those families, moves every value a whole class agrees on onto the class, arms the `thing` branch of the row-repeats gate, and makes the thing classes' **names and homes legible**: a class whose name says one thing while its rows model another gets the name of what it models. Seeded by [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (the thing pass, sketched) and [object-taxonomy-slate](../slates/tech-debt/object-taxonomy-slate.md) (naming the compositions; its recorded structural duplicates). The reuse ledger is in row-composition-slate § *Reuse ledger for the plan (thing rows)*.

## What already exists

- **The gate and the rule.** Arm D (dead lines) holds at 0 on every branch. Arm P is armed for `agent` (68) and `place` (433), with the place pass's kind rule: a line a kind states counts from two rows, and the finding names the kind. `thing` is measured, not armed: **1,391 rows, 3,728 copied lines in 360 clusters** across 66 packs; 129 rows already `extends:` a concrete parent and none is abstract.
- **What the copied lines are.**
  - 2,094 are measurements and materials that agree by coincidence: mass 907 lines in 72 clusters, material 719 in 43, then interior capacity and amount, quantity, shape, a lamp's light and burn numbers, price, a plant's growth stage.
  - The rest are shared mechanics, concentrated in families:
    - the shop counters (`staffingPolicy`, `discipline`, `serverPositionKeys`, 122 lines);
    - garments (`slotClaims` and `constructionForm` by kind of garment, 91);
    - plants (76) and tools (`capabilities`, `constructionForm`, `epoch`, 70);
    - the bulk vessels (`interiorBulk: true` on nearly every row of seven vessel classes);
    - weapons, wands, ovens, doors and lamps.
- **Values a whole class states.** Every row of 3+ rows states the same mechanic for:
  - Stock's `staffingPolicy: self-service` (40 rows);
  - `interiorBulk: true` on Receptacle, Mould, ServingVessel, PlantPot, Sack, WaterStore, Still and GradedReceptacle;
  - `fixedInPlace: true` on Helm, Locker, Bollard, GlazeTub, ScrewPress, Conduit and RiverHazard;
  - SpiritBottle's `category`, HaulageRig's `travelMode`, Wand's four descriptor fields, and Rod's and Trap's tool fields.
- **The class naming survey** (all 360 thing classes named by rows, resolved to source). Every class file mirrors its template path and nothing instances `/lib/`. The legibility findings, ranked by payoff:
  - **Bottle** is "the stock vessel every floor product is a row over" and holds kegs, casks, cans, an ice bag and five sacks.
  - **Firewood** holds coal, sulfur, tinder and a straw dummy.
  - **PortableLight** calls itself "the light that burns nothing" and holds a fixed glowcap bed and a wall lamp, while generic-objects' `SconceLamp` copies its flux override verbatim.
  - **trade-smithing's `Stock`** (bar stock) shares a leaf name with retail's `Stock` (the counter, 40 rows).
  - **`Forge`** is `extends Firebox {}` with no members, so by the twin rule it shares its base's name.
  - **`PlantableCrop`** has an adjective name.
  - **`CocktailShaker`** is a kernel class only trade-hospitality uses.
  - **`university-avenue/thing/Watch`** is a generic pocket watch in a locality.
  - **`Paddle`** is a STOP sign on a stick.
  - Several pack classes share a leaf name with an unrelated class: the fishing `Trap`, the diving `Bell`, the dairying `Wheel`, a bittern `Tub`.
  - Findings that would change how rows behave if fixed, such as lanterns that should burn fuel or field stone that should not spoil, are listed under Non-goals with their destination.
- **The builds in flight** touch few thing rows: organism-sleep 6 testbed and fixture rows, hiring-mods one market-stall class.

Therefore what is genuinely new here is: thing's per-individual fields; family kinds in the commons; values moved onto the classes that all their rows agree on; arm P armed for `thing`; and a set of renames and moves that change no behavior.

## Goals

- **Every thing reads, weighs, holds and works exactly as before.** The only differences are lines that no longer need to be written.
- **The next thing an author writes states only what makes it this kind of thing.** That is its measurements, its material, its words and its price, plus `extends:` its family when it has one.
- **A value every row of a class states is the class's own.** The class answers it, and no row writes it.
- **A class's name says what its rows are.** Bottle's rows are packages, PortableLight's lights are cold, Firewood's goods are fuel.
- **An author pasting a family's lines onto a new thing is told before merge** which family to extend.

## Non-goals

- **Re-homing rows whose fix changes behavior.** These are recorded in row-composition-slate § *What the thing-rows build left*, for a later build that drives each change:
  - the 8 lantern rows that should burn fuel;
  - the non-food `Provision` rows (field stone, marl, slag, charcoal, bone, salt) that should not spoil;
  - the dry-goods sacks on the fluid-only `Receptacle`;
  - the braziers on `Campfire`, which gives them seats;
  - the hearths on `Oven`;
  - the sheaves on `GradedReceptacle`;
  - the coat pegs and a grave on `Chest`;
  - the malting floor on `Vat`;
  - the mash tuns on `Tool`;
  - made goods on bare `Thing`, which lack the chattel stamp.
- **Merges whose classes differ in behavior.** Same destination as above:
  - `Sack` into the renamed Bottle (census and seal);
  - quarrying `Lump`, painting `Pigment`, ceramics `Grog` and `Scrap` into one kernel lump (`Crafted` on unmade lumps);
  - `Handcart` and transport's `HaulageRig` into one cart;
  - eternal-university's `Bed` promoted to the kernel (a live-row class edit is a data migration).
- **The three-way `Vessel`/`Receptacle`/`ExitableVessel` rename** that Receptacle's own docblock files. Decided not to do it (lens 2): a ship or a coach *is* a vessel, and the rename would churn the whole container chain to swap two defensible names. The docblock is corrected instead.
- **A naming convention for kept-singleton variants** (`SingletonWaterStore`, `PermanentBed`, `HouseTray`). This goes to the object-taxonomy slate § 8 (the naming committee).
- **The `idea` branch.** That is the idea pass, a later build in the row-composition slate.
- **The composition primitive** (a row with two parents) stays in row-composition-slate, waiting on content volume.

## Placement

- **Family kinds** are abstract rows in the commons at `/stuff/thing/<family>`, in `generic-objects`. A family only one trade uses goes in that trade's root (`/trade/<industry>/thing/<family>`).
- **Class defaults** live on the class itself, kernel or pack.
- **Renamed and moved classes** follow the five namespace axes: a class only one pack uses moves into that pack, and a generic one moves into the kernel.
- The test still holds: a second jar, coat or spade needs no code, only a row that extends its family.

## Collisions

- **Every row and test that names a renamed or moved class** changes its `class:` line or its import. No row changes what it is.
- **The shop counters** (40 `Stock` rows in many venues) lose a line each to the class default; every counter still serves itself.
- **The bar's mixers and cans, and the general store's shelves**, are Bottle rows that keep working under the renamed class.
- **Sibling builds:** organism-sleep edits 6 testbed and fixture thing rows, and hiring-mods edits one market-stall class. The build merges master before each wave that touches those packs.
- **Collision of names:**
  - **`Package`** (the renamed Bottle) is unused as a class. The words "pack" (a content pack, and the `Pack` class, a worn or hung container) and `packages/` (the repo's npm folders) are near but distinct.
  - **`Fuel`** (the renamed Firewood) sits beside the `/trade/fuel` pack root and the kernel's `FuelStore`. Both are about fuel, and the class *is* a piece of fuel.

## The surface

- **The command sheet:** none. No verb, subcommand or option is added or changed.
- **The transcript:** none changes for a player. Every `look`, `buy`, `pour`, `wear` and `dig` reads as it did. For an author, the gate's finding:

  ```
  $ pnpm -C packages/server lint:row-repeats
  ✖ arm P — thing pasted lines 1,214 / ceiling 1,212
    2 rows state slotClaims: {"…biped":["torso"]} — /trade/tailoring/thing/apron, /world/x/thing/smock — extend `/stuff/thing/body-garment`
  ```

  (The numbers are illustrative; the ceiling is set by the build's measurement.)
- **What others see:** none.
- **Names**, every one an author or a reader of the code meets:

  | was | becomes | why |
  |---|---|---|
  | `Bottle` | `Package` | its rows are the retail units: bottles, cans, kegs, casks, sacks, a bag of ice |
  | `Firewood` | `Fuel` | its rows are logs, coal, sulfur, tinder |
  | `PortableLight` (in `equipment/`) | `ColdLight` (out of `equipment/`) | it burns nothing, and two of its rows are fixed |
  | `SconceLamp` | `SconceLamp`, extending `ColdLight` | it copies ColdLight's flux rule verbatim |
  | trade-smithing `Stock` | `BarStock` | retail's `Stock` is the counter |
  | `Forge` | `Firebox` | it is its base with no members (the twin rule) |
  | `PlantableCrop` | `SeedCrop` | an adjective is a mixin's name |
  | kernel `CocktailShaker` | `/trade/hospitality/thing/CocktailShaker` | only the bar trade uses it |
  | `university-avenue/thing/Watch` | `/platform/thing/Watch` | a pocket watch is anybody's; the general store sells it too |
  | transport/`Paddle` (the STOP sign) | `HandSign` | a paddle is what you row with |
  | fishing `Trap` · diving `Bell` · dairying `Wheel` · the bittern `Tub` | `FishTrap` · `DivingBell` · `CheeseWheel` · `BitternTub` | each shares a leaf with an unrelated class |

  Family kind names (`/stuff/thing/<family>`) are chosen in the plan from the census, each named for what it is: a garment family by where it is worn, a tool by what it does, a vessel by what it holds.
- **Defaults and settings:** no new setting. The class defaults listed under *What already exists* become those classes' own values.
- **Costs and who may:** none.
- **What happens on its own:** none.
- **The author's surface:**
  - A new thing row is `extends: <family>`, plus its measurements, its material, its words and its price.
  - A row stating a value its class already answers is a dead line, refused by arm D with a `--fix`.
  - A row pasting a family's line is refused by arm P, which names the family.
  - The renamed classes are what an author writes in `class:`.
- **The screen:** none.

## Surface decisions

- **What a thing row is.** A kind of object, so pasted lines between thing rows mean a missing family, never a coincidence among individuals. *Lens 2.*
- **Thing's per-individual fields.** Measurements (mass, dimensions and shape, interior capacity and amount, quantity, length), material (the thing's own and what it holds), a lamp's light and burn numbers, fuel capacity, price, and a plant's growth stage and seeded growth values. `lit:` stays authored on every burner (`lint:light-sources` clause (g)). *Lens 1: what a thing weighs and is made of is what it is, as a species is for an animal.*
- **A value every row of a class states moves to the class** — the owner's ruling (fork (a), 2026-12-02). It applies to mechanics only, on classes with three or more rows. A measurement, a material or a word is never a class default, however many rows agree.
- **Legibility renames and moves are in scope** — the owner's ruling (2026-12-02): *"just rename and relocation code to make things more legible should all be in scope."* The line the build holds is **no behavior change**. A rename, a move, a docblock that told an untruth, and a merge of two classes identical in composition and members are in. Anything that changes how a row behaves is recorded for a later build. *Scope by verification: the proof stays one empty `rows:diff`.*
- **Bottle becomes `Package`.** The class is the retail unit a floor product is sold in. `StockVessel` would collide with retail's `Stock`, and `Container` with the mixin.
- **The Vessel/Receptacle swap is declined.** See Non-goals. *Lens 2.*

## Lens pass

- **1 Pedagogy.** Nothing a player learns changes. For an author, the families make the taxonomy teachable: a jar is a vessel that holds bulk, plus its size and clay.
- **2 Creative expression.** The ordinary case gets cheaper: a new garment, tool or vessel is one `extends:` line plus what makes it this one. The bespoke case is unchanged, because a row may still override anything.
- **3a Immersion / 3b Participation.** Nothing perceivable changes; that is the build's line. The behavior misfits it found go to a build that can drive them.
- **4 Values.** None decided here.
- **5 Continuity.** Class renames change class paths. Live things keep their template paths, and a class path is read at mint, so nothing persisted names a class. The plan confirms this per renamed class: a restart step reads renamed things back.
- **6 Economy.** None changes: stock counters, packages and prices read as before.
- **7 Governance.** None.

## The drive

Every step is `instant` and `staged` (a wizard session placed, an item handed). A restart is a step, because renamed classes are read when a row materializes.

### Blocking drive

1. **A package at the bar** (`instant`, `player`): at the lounge bar, `buy` a can of cola from the counter, `pour` it into a glass and `drink`. It reads as before (the renamed `Package`).
2. **A self-service counter** (`instant`, `player`): at the general store, `look` at a shelf counter and `buy` from it. It is self-service as before, with no row stating it.
3. **A garment of a family** (`instant`, `player`): handed a garment that now extends a garment family, `wear` it. `look` at yourself lists it worn in the same slot as before.
4. **A tool of a family** (`instant`, `player`): handed a spade, `dig` in a garden bed. It digs as before.
5. **A cold light** (`instant`, `staged`): `analyze light` in the Ferrow winze foot at Rejection, lit by its bed of glowcap (`ColdLight`), and in the Hearts Delight creamery cellar, lit by its cellar lantern (a sconce lamp). Both read lit as before, and neither burns anything.
6. **Fuel** (`instant`, `staged`): put a split oak log (`Fuel`) on a hearth and `light` it. It burns as before.
7. **A renamed trade class** (`instant`, `staged`): handed an iron ingot (`BarStock`) and a cocktail shaker (moved to hospitality), `look` at each. Both read as before.
8. **Restart** (`instant`, `staged`): restart the world; repeat steps 1, 3 and 5. They read the same.
9. **The gate** (`instant`, `staged`): a planted thing row pasting a garment family's slot lines fails `lint:row-repeats`, which names the family to extend.

### Soak drive

*None.* No step depends on the clock running.

## Acceptance criteria

- Every thing a player can find reads, weighs, holds and behaves as before the build.
- A shop counter serves itself, and a bulk vessel holds bulk, without any row saying so.
- An author adding a garment, tool or vessel writes `extends:` and only what makes it this one, and it works like its siblings.
- An author pasting a family's lines onto a new thing is told, before merge, which family to extend.
- Every class named in the table above is found under its new name, in its new home, and no row or code names the old one.
- Nothing about any thing changes after a restart.

## Cross-references

- [row-composition-slate](../slates/tech-debt/row-composition-slate.md) (seed; reuse ledger; what the agent and place passes left)
- [object-taxonomy-slate](../slates/tech-debt/object-taxonomy-slate.md) (naming the compositions; the structural duplicates; § 8 the naming committee)
- [templates.md](../subsystems/templates.md) § *A row states only what is its own* · [lint-family.md](../lint-family.md) (`lint:row-repeats`) · [retail.md](../subsystems/retail.md) (`Stock`) · [bulk.md](../subsystems/bulk.md) · [textiles.md](../subsystems/textiles.md) (garments)
- The place-rows build (!771): the kind rule and the precedent for every step here.
