# Thing rows — implementation plan

The thing pass of the template taxonomy: rename, move, merge and retire about 45 thing classes so each is
named for what it is and lives where its users are; put every row on the class that is true of it (the **B**
changes); make only a flask vacuum-insulated and a bare `Thing` fixed in place; move the values a whole class
agrees on onto the class; add family kinds; and arm the `thing` branch of `lint:row-repeats`. It executes
[thing-rows-requirements](../requirements/thing-rows-requirements.md). **Kind:** refactor/sweep. **Leads
from:** content, with kernel class changes.

## ⛔ Where the code contradicts the requirements — read first

Found by opening the files (2026-12-03, `reqs/thing-rows` at `1c095585cf`, 52 commits behind
`origin/master`). ✅ **All ruled or accepted, 2026-12-03** (requirements `3156dcd61e`): X1–X4 are the four gaps below, now
closed; X5, X6, X8 and X9 are written into the requirements; X7 and X10 are the plan's own. The table is kept
as the record of why the plan reads as it does.

| # | the requirements say | the code says |
|---|---|---|
| X1 | A closed sack refuses `pour` (*"The flour sack is closed."*, the first draft's step 2) | **Nothing refuses a pour, fill or drink from a closed bulk vessel.** No `isOpen()` test exists in `PourController`, `FillController`, `DrinkController`, `lib/bulk/Bulkable.ts` or `BulkableLogic` transfer (the only lid tests there are for gas: `isGasRetained`, `lidStandsOpen`). A closed can of cola pours today. What "closed" does today: `look` says *sealed* (`Bulkable.ts` ~1887), smell and `taste` are blocked (`SmellModality` ~68, `Palate.taste` ~240), gas is retained. → **G1** |
| X2 | Lanterns hold *"about a pint"* and ship *"with enough oil for the soak lane's longest run"* | `Lamp` burns 300 W (`platform/thing/Lamp.ts` `LAMP.MAX_BURN_POWER_W`; its own comment: half a litre lasts ~16 game hours). Soak drives jump up to 56 game days. A pint cannot last; a reservoir that lasts 56 days at 300 W is ~42 L. → **G2** |
| X3 | The creamery's low hearth moves to `Hearth` and *"warms the room"* | Its row says why it is an `Oven`: *"a lit `Hearth` warms the ROOM, and the creamery read 301 K with the fire in, too warm for butter to come or a curd to keep"* (dairy D6, found by a drive; `hearts-delight/.../creamery/thing/hearth.yaml`). `SpaceHeatingMixin`'s default is 1500 W. → **G3** |
| X4 | The kernel `Copper` is *"re-seated over `Hearth`"* and burns fuel | `Copper extends WaterFixture` (plumbing: `SupplyServing`, 730 lines) with a `copperLit` boolean. It cannot also extend `Hearth`; D13 composes the fire mixins onto it instead. Nothing in the requirements says what it ships with or what happens when it burns out. → **G4** |
| X5 | *"At the market, `get noticeboard`"* (now step 10, corrected) | The market has no noticeboard. The public noticeboard is `/world/terminus/terminal/thing/job-board` in the terminal hall. The drive uses it (*Test & gate strategy*). The only `JobBoard` row that is already fixed is the Wharfside harbor board. |
| X6 | *"At the lounge bar, `buy` a can of cola"* (step 1) | The lounge bar stocks cola by the litre (`lounge/idea/business.yaml` par line `category: cola`); `can-of-cola` is a stock line of the bottling yard's counter (`goods-yards/bottling/thing/stock.yaml`). The drive buys the can there unless the build's probe finds it on the lounge bar's `menu`. |
| X7 | *"Each B has a drive step"* | Eighteen steps cover about half the B changes. No step covers: the brazier (`sit`), a vat's top, the footlocker's lid, the desk, coat pegs, the grave, brick, casting melt, timber, the anvil, the wine presses, records fixed in place. Each gets a **named test** here (*Acceptance-criteria coverage*). |
| X8 | `Fuel` *"gains a moisture state and a grade"* (the survey: add `Crafted`) | `CraftingLogic.isItemCandidate` (~700) refuses a `Crafted` non-food that neither melts nor seasons as a recipe input. A `Crafted` fuel would take coal, sulfur and logs out of every recipe. D12 gives `Fuel` the grade alone (`GradedMixin`). And `MoistureMixin` defaults to *as harvested* (wet): an unseeded fuel is *"too sodden to catch"* (the charcoal row's own comment). D12 seeds each row. |
| X9 | A bare `Thing` is fixed, *"made goods … move to `Good` first"* | One made good the surveys missed sits on bare `Thing`: `/trade/apiculture/thing/drawn-comb`. It moves to `Good` in W6 with the others. |
| X10 | The survey: *"some `fixedInPlace` lines are already dead (set in constructors)"* | True, and wider: about 28 classes assign it in a constructor. Arm D treats a constructor assignment as *unknown*, so those lines survive. D9 converts the constructors to initializers. |
| X11 | Counts | Thing branch 1,391 rows, 360 classes, 3,728 pasted lines in 360 clusters: confirmed by `lint:row-repeats` today. |

## ✅ Product gaps (P16) — RESOLVED 2026-12-03

The four gaps this plan returned are closed by the owner (*"go with your recommendations, a for G2"*); the
requirements carry each ruling. **Nothing is open. A build agent treats this section as settled.**

| # | the gap | the ruling | where the plan applies it |
|---|---|---|---|
| G1 | nothing refuses a pour from a closed vessel | **(b) No lid gate.** *Closed* keeps its shipped meaning: the vessel reads sealed, holds gas, keeps its smell in; pour, fill and drink ignore the lid. No reason row, no controller edit | drive 2; D6 |
| G2 | a pint of oil cannot last a soak run | **(a) Lanterns burn honestly.** Each ships full and lit, burns about a pint a night (the shipped 300 W wick on half a litre: ~16 game hours), goes dark when empty, and its room stays dark until someone refills it. No stopgap, no bigger tank; the lamplighter is a real job and not this build's | D14; census 3; drive 6; R13 |
| G3 | the creamery's low hearth | **It stays on `Oven`**: a closed firebox on purpose (dairy D6). The brine hearth, sugar's two arches and the forestry evaporator still move to `Hearth` | census 4; W5; drive 4 |
| G4 | the laundry copper's fire | **It ships fueled and lit, and goes cold when its fuel is gone.** No hot wash until someone stokes it. The composition stands (fire mixins on `Copper`, a `WaterFixture`) | D13; census 6; W5; drive 7; R14 |

Nothing else the plan introduces is perceivable beyond the requirements' surface. Items the requirements'
words cover, but the owner may not have registered, are under *Risks & opens* (R4–R9); the owner has read
them and they stand as risks.

## Grounding

Verified 2026-12-03 by opening each file. Run scripts from `packages/server` with
`NODE_OPTIONS= VSCODE_INSPECTOR_OPTIONS=` cleared. ⚠ The shell is zsh: an unquoted `$list` does not split —
wrap multi-word greps in `bash -c '…'`, and `grep` is aliased (use `/usr/bin/grep` or `bash -c`).

**The tools.**

- `rows:dump [--fold-defaults]` / `rows:diff <before> <after> [--allow <file.yaml>]`
  (`scripts/resolved-rows.ts`). A row's class is its own dumped key; a class change is reported as the field
  **`(class)`** (`old → new`), a new or vanished row as `(row)`. `--fold-defaults` writes each absent field
  that has a derived default, by the row's **effective class**. ⚠ An allowance matches on `{row, field}`
  only; its `change:` key is not checked.
- `lint:row-repeats` (`scripts/check-row-repeats.ts`): arm D (dead lines, zero, `--fix`), arm P (pasted
  lines; `INDIVIDUAL_FIELDS`, `PASTED_CEILINGS` — `agent: 68`, `place: 433`, `thing: null`, `idea: null`),
  the kind rule (`kindsStating`, `kindIsFor`, a cluster with a kind counts from two rows), `--also <dir>`.
- **How arm D learns a default** (`scripts/pack-roots.ts` `fileInitializers` ~1215, `chainInitializers`,
  `fieldRulesWithDefaults` ~1368): the literal **property initializer** in the nearest class of the chain.
  A field assigned in a **constructor, `onCreate` or `postRegister`** (or through `this.setFoo(…)`) is
  *unknown*. A **non-zero number** and a **string starting `/`** are never defaults (calibrations, edges).
  Only string, number, boolean and `null` literals count: **an array or object is never a derived default**.
- `lint:instanceable` invariant 12 refuses a data key the row's class does not declare. It is the net
  under every re-homed row.

**Class facts** (`ext` = the class's `extends` expression today).

| class | file | composition today |
|---|---|---|
| `lib/stuff/Thing` | `server/src/mud/lib/stuff/Thing.ts` | `Wet(Visible(Detailed(Perceptible(Tangible(Shaped(Containable(Stuff)))))))` |
| `platform/thing/Thing` (twin) | `platform/thing/Thing.ts` | `extends ThingBase {}`; subclassed only by `StoreBook`, `Signpost`, `RateBoard` (haulage), `DeedDesk` (residence). ⚠ `JobBoard`, `Herdbook` (`FixtureMixin(Thing)`), `ClaimsRegister`, `Station`, `Firebox`, `Corpse`, `WaterStore` and about thirty more extend **`lib/stuff/Thing`**, not the twin |
| `lib/stuff/Good` | `lib/stuff/Good.ts` | `Slottable(Faced(Integrity(MadeFrom(Chattel(Concealable(Thing))))))` |
| `Bottle` | `platform/thing/Bottle.ts` | `VesselKind(Circulating(Sealable(GradedReceptacle)))`; constructor: `interiorBulk`, 0.75 L, `liquidTight`, keywords |
| `Sack` | `platform/thing/Sack.ts` | `VesselKind(GradedReceptacle)`; `static defaultShape = 'flexible'`; constructor: `interiorBulk`, `category: sack`, 25 L. Not `Sealable` |
| `Flask` / `Thermos` | `platform/thing/Flask.ts`, `Thermos.ts` | `WaterDrawable(Thermal(Sealable(Bulkable(Good))))`; `Thermos extends Flask {}`. Hospitality's `IceBin extends Thermos` and already calls `setBarrier('vacuum')` |
| `Receptacle` | `platform/thing/Receptacle.ts` | `WaterDrawable(Assembled(Durable(Thermal(Bulkable(Good)))))` |
| `GradedReceptacle` | `platform/thing/GradedReceptacle.ts` | `Thermal(Branded(Crafted(Bulkable(Good))))` |
| `Vat` | `platform/thing/Vat.ts` | `Soilable(Assembled(Durable(VesselKind(Maturing(Crafted(Sealable(Thermal(Bulkable(Good)))))))))`; sugar `CuringPot` and quarrying `Tub` are `PlacingMixin(Vat)` |
| `Chest` | `platform/thing/Chest.ts` | `Staged(Placing(Sealable(Container(Good))))` |
| `Fitting` / `Station` | `platform/thing/` | `PlacingMixin(Good)` / `PlacingMixin(Thing)`; both set `fixedInPlace` in a constructor |
| `lib/fire/Firebox` | `lib/fire/Firebox.ts` | `Burner(LightSource(Thermal(Thing)))`; `Forge` and potash `AshPit` are `extends Firebox {}`; `SmeltingFurnace` = `Assembled(Durable(Container(Forge)))` |
| `Oven` | `platform/thing/Oven.ts` | `Assembled(Durable(Flued(Container(Placing(Firebox)))))` + `fuelSlot()` (a sealed flammable vessel set on it is its fuel) |
| `Hearth` | `platform/thing/Hearth.ts` | `Flued(SpaceHeating(Placing(Firebox)))`; `lit = false`, own `burnTemperatureK`, `maxBurnPowerW` |
| `Brazier` / `Campfire` | `platform/thing/` | `SpaceHeating(Placing(Firebox))` / `SpaceHeating(Postured(Slotted(Placing(Firebox))))` |
| sugar `Train` | `trade-sugar/src/thing/Train.ts` | `Assembled(Durable(Oven))` (both mixins applied twice) |
| `Firewood` | `platform/thing/Firewood.ts` | `Combustible(Thermal(Reserved(Good)))`; `Turf`, `Bagasse` = `MoistureMixin(Firewood)` |
| `Lamp` | `platform/thing/Lamp.ts` | `Soilable(Assembled(Crafted(Durable(Burner(LightSource(Bulkable(Thermal(Good))))))))`; `lit = false`; interior is the tank |
| `PortableLight` | `platform/thing/equipment/PortableLight.ts` | `Wearable(Slottable(LightSource(Switchable(Good))))` |
| `SconceLamp` | `generic-objects/src/thing/SconceLamp.ts` (class path `/generic-objects/thing/SconceLamp`) | `Adornment(LightSource(Switchable(Good)))` |
| `Tool` | `platform/thing/Tool.ts` | `Assembled(Named(Keen(Crafted(ToolMixin(Durable(Constructed(Good)))))))`; `capabilities` is **data** on `ToolMixin` (`lib/craft/Tool.ts` ~91): `[cutting]` or `[{ kind: press }]` |
| `ScrewPress` | `platform/thing/ScrewPress.ts` | `Turnable(Placing(Good))` |
| `Chair` / `FoldingChair` | `platform/thing/` | `Soilable(Assembled(Crafted(Durable(Postured(Slotted(Good))))))`, constructor sets `fixedInPlace` / `Foldable(Chair)` |
| Duncan Hall `Bed`, `Desk`, `Footlocker` | `eternal-university/src/duncan-hall/thing/` | `Soilable(Postured(Slotted(Placing(Good))))` · `PlacingMixin(Good)` + the `remodel` contribution · `StagedMixin(Vessel)` |
| kernel `Trap` / water `RiverHazard` | | both `HazardMixin(Good)` |
| `Handcart` / `HaulageRig` | `platform/thing/equipment/Handcart.ts`, `transport/src/thing/HaulageRig.ts` | `Haulable(Postured(Slotted(Sealable(Vessel))))` / `Vehicular(Bulkable(` the same `))` |
| quarrying `Lump` / mining `Ore` | | `Thermal(Stackable(Good))` / `Sampled(Stackable(Good))` |
| smelting `Bell` / diving `SignalBell` | | `Ringable(Audible(Crafted(Thermal(Good))))` / `Ringable(Audible(Good))`, whose `ringSound()` hard-codes *"from nowhere you can place"* |
| kernel `Copper` | `platform/thing/Copper.ts` | `extends WaterFixture` (= `WaterDrawable(Switchable(Thermal(Bulkable(Thing))))`) + `copperLit`, `heatsToK` |

Every class moving into the kernel (`Lump`, `Brick`, `KitchenTool`, `Watch`, smelting's `Bell`) imports
only `@saxonberg/server/…` specifiers today, so each move is a file move plus import rewrites.

**The vacuum rule.** `ThermalMixin.mediumConductivity()` (`lib/thermal/Thermal.ts` ~1169): a host that is
`Sealable` and shut reads the medium `vacuum`; else its `barrier` override; else immersion; else `air`.
`getSurfaceTemperature()` uses the same number. `Flask` restamps on `open`/`close`.

**Fixed in place.** `fixedInPlace = false` is `ContainableMixin`'s initializer (`lib/spatial/Containable.ts`
~471). `GetController` (~504) refuses with *"… is fixed in place."* (the transcript's wording, hard-coded).
`ContainmentApi.move` ignores it.

**Restore.** `PersistableLogic.standsUpAloneByClass` (~1150) reads `row.class` through
`StuffApi.loadClassByPath` at restore; nested records are `{ ref: <template path>, key? }`. No record stores
a class path. Row paths do not change in this build except the four bandage rows (D17).

**The moved rows lose almost nothing.** Computed for all 123 re-homed rows against each target's declared
fields: the only keys a target does not declare are `open` on the two coat-peg rows, `on` on the ten
lanterns, `capabilities` on the two wine presses, `category` on the toll bin, `gradeBand` on slag,
`bulkMaterial` on the vitriol flask, the four bulk keys on the pomace cake, and the milling sacks'
`interiorCapacityValue`/`Unit` (rewritten as `interiorCapacity`). On `Part`, the 32 tool rows lose
`capabilities: []` and nothing else.

**Drive ground** (paths checked): the terminal noticeboard (X5); `/world/testbed/thing/trap` in
`testbed/place/passage`; the trap kit at `newbie-wilds/crossroads/watchpost`; the near bell in
`/world/terminus/estuary/lower-towpath`, the far bell in `/world/terminus/nesbit-ferry/landing`; the
handcart in `eternal/campus-farm/place/yard`; the glowcap fixture in `rejection/ferrow/winze-foot`; the silk
house's lantern (an **adornment**, `slot: lamp:silk-house`) and trays in `hearts-delight/silk-house/place/floor`;
the low hearth in `hearts-delight/creamery/place/floor` (stays an `Oven`, G3); sugar's `arch` in
`goods-yards/sugar-house/place/ground/boiling-floor`; the copper (`/stuff/thing/fixture/copper`) in
`wharfside/lavoir/place/laundry`, `market/bathhouse/place/baths` and the Hinkley house bathroom; six stools and the muddler in
`/trade/hospitality/place/bar` (the lounge bar extends it); the dorm unit
`eternal/duncan-hall/unit/room` (bed, desk, footlocker as `props`).

## ⭐⭐ New substrate

The reuse ledger is row-composition-slate § *Reuse ledger for the plan (thing rows)*.

| item | ledger row, or *genuinely new* |
|---|---|
| `lib/fire/Hob` — `FluedMixin(PlacingMixin(Firebox))` + `Oven`'s `fuelSlot()` | *renaming a class* does not cover it: **genuinely new** substrate class. Searched `lib/fire/` (Burner, Burning, Combustible, Firebox, Flued, Heated): the composition is written twice today (`Oven`, `Hearth`) and `fuelSlot()` once. Two inheritors on day one (`Oven`, `Hearth`), a third by composition order (the brine hearth's gas feed needs `fuelSlot` on a `Hearth`) |
| `/platform/thing/Part` — `Named(Keen(Crafted(Durable(Constructed(Good)))))` | **genuinely new** class, `Tool`'s stack less `ToolMixin` and `Assembled`. Searched `platform/thing/` and `lib/craft/`: `Assembly` has no `Keen`/`Named`/`Constructed`, which `CraftingLogic` (~5240) carries into the whole |
| `/platform/thing/Signboard` — `MarkedMixin(Good)` | *moving a class*: painting's `SignBoard` moved and respelled; absorbs `Signpost` |
| `/platform/thing/Lump`, `Brick`, `KitchenTool`, `Watch`, `Bell`, `Cart` | *moving a class into the kernel* / *renaming a class*: no new members |
| the vacuum fact on `Flask` — one `mediumConductivity()` override | *generalize*: the rule already exists in `ThermalMixin`; it moves to the one class it is true of. No new field, no new method name |
| `ToolMixin` on `ScrewPress` | *reuse*: the shipped mixin; a capability is its data |
| fire mixins on the kernel `Copper` (D13) | *reuse*: `Burner`, `LightSource`, `Flued`, `SpaceHeating`, as `Still` composes `Burner` over its own interior |
| class defaults (D9) | *a value every row of a class states*: reuse the initializer arm D already reads |
| family kinds — abstract rows | *a parent for thing rows that share lines*: reuse |
| `INDIVIDUAL_FIELDS` additions, `PASTED_CEILINGS.thing` | *thing's per-individual fields*: reuse |
| `rows:diff --class-map`, and `change:` checked when an allowance states it | **genuinely new** options on the shipped tool. Searched `resolved-rows.ts`: a class change is only ever a per-row `(class)` failure |

No new mixin, Api, hook, registry, catalogue, document kind, command, event or broadcast (P17: none).

**Per item, P10–P13.**

- *`Hob`* — P10: a class, not metadata. P11: no caller branches; `fuelSlot()` stays the burner's own hook.
  P12: no new call name. P13: `Firebox`'s header is *a fire in a box*; a flue and a top to set a pot on are
  the hob's, and the gas-vessel fuel rule is about *a pot set on a fire*, which is the hob, not the oven's
  chamber.
- *`Part`* — P10: a class. P11: `fit` and the recipe gather ask mixins (`isKeen`, `isNamed`), never
  `Part`. P12: not a synonym for `Tool`: it offers no capability. P13: composes only shipped mixins on
  `Good`.
- *`Signboard`, the moved classes* — P10–P12: n/a (no member added). P13: unchanged headers.
- *The vacuum fact* — P10: n/a. P11: it **removes** a branch on what the host is (`isSealable(self)`) from
  the mixin. P12: same method. P13: `Thermal`'s header is heat exchange with the surrounding medium; that a
  particular vessel has a vacuum jacket is that vessel's fact. `Flask`'s docblock already says *vacuum
  flask*.
- *`ToolMixin` on `ScrewPress`* — P13: `ToolMixin`'s header is *a host that offers capabilities a recipe
  requires by kind*; a press a recipe requires is that. See R6 for the share of presses that answer.
- *The copper's fire* — P11: `Thermal.heatSource()` already finds a burner; the copper's
  `getTemperature()` special case is deleted, not added to. P13: `Burner` on a vessel whose interior is
  what it heats is `Still`'s shape.
- *Class defaults, kinds, the gate list* — P10: the gate carries its own list (the owner's ruling). P11,
  P12: n/a. P13: an initializer on the class whose rows all state it; P18 is answered per default in D9.
- *The diff options* — scripts, where exported functions are ordinary; no kernel surface.

## ⭐⭐⭐ The surface, by kind

- **Api statics** — none added, none removed.
- **Mixin methods** — none added. `ThermalMixin.mediumConductivity()` loses its `Sealable` clause (hosts:
  every Thermal body; see the census). Not P1, P12 or P13 (above).
- **Protocols / interfaces** — none.
- **Value classes** — none.
- **Documents, kinds and catalogues** — none. A family "kind" is a template row.
- **Classes** — new: `lib/fire/Hob`, `platform/thing/Part`. Composition changes: `Oven`, `Hearth` (over
  `Hob`); `Campfire` (over `Brazier`); `Train` (over `Hearth`); `Fuel` (+`Graded`, +`Moisture`); `Lamp`
  (+`Adornment`); `SconceLamp` (over `ColdLight`); `Furniture` (+`Placing`); `Vat` (+`Placing`); the
  `Vessel` twin (+`Staged`); `ScrewPress` (+`Tool`, +`Durable`); `Copper` (D13); `Ore` (over `Lump`);
  `HaulageRig` (over `Cart`); Duncan Hall `Desk` (over `Fitting`); `Flask` (one override).
- **Fields, per host** — no new field. Removed: `Copper.copperLit`.
- **Rows** — about 30 abstract kinds (D15); 123 rows re-homed; ~40 classes' rows renamed in `class:`.
- **Retired** — classes: `Sack`, `Thermos`, `IdentifiableThing`, `Signpost`, painting `SignBoard`, farming
  `Rick`, potash `AshPit`, sugar `CuringPot`, quarrying `Tub`, quarrying `Turf`, sugar `Bagasse`, Duncan
  Hall `Bed` and `Footlocker`. Rows: `/stuff/thing/items/blue-vial`; three of the four bandage rows; the
  wand rows' `makerId` lines. Members: `SconceLamp`'s copied flux override; `Copper.getTemperature()`'s
  special case; every constructor assignment D9 turns into an initializer.
- **The command layer** — none. The requirements' command sheet is empty; no view, option, validator or
  output line is added. Verbs that newly work or refuse do so through shipped arg gates (`sit` requires
  `PosturedMixin`; `put … on` requires `Placing`; `get` reads `isFixedInPlace`).
- ⚠ **Names** — every class name is the requirements' (approved 2026-12-03). Checked for collisions after
  the build: `Bell` (kernel) vs `DivingBell` · `Hazard` (class) vs `HazardMixin` and `hazard.md` (the class
  is the mixin's one generic host; `RiverHazard` extends it) · `Screen` vs `DisplayMixin` and display.md's
  *screens* (same thing, intended) · `Package` vs papermaking's `Packet` (approved) · `Fuel` vs energy's
  `FuelStore` (a store of it) · `Part` vs assembly.md's *part* (the same word for the same thing) ·
  `Signboard` vs `NeonSign`/`OnAirSign` (lit signs; no shared class). Kind names: D15.

## ⭐⭐ A shared mechanism changed — census its consumers

**1. What a sealed vessel conducts** (`mediumConductivity()`). Every class composing both `Sealable` and
`Thermal`, from the source:

| class (rows) | after W1 | drive / test |
|---|---|---|
| `Flask` (3 with the merged thermos), `IceBin` (1; states its own barrier) | vacuum when shut, as today | drive 3; `platform/__tests__/Flask.test.ts` |
| `Package` (24) + `SpiritBottle` (15) + `GlassBottle` (1) | air: a shut bottle, can, cask or sack cools in minutes | drive 3 (the corked bottle); `Thermal.senses.test.ts` case *a shut bottle's outside reads its contents* |
| `Vat` (22) + `DyeVat`, `WoadVat`, `DoughTrough`, `Hopper`, `BleachingGreen`, `RettingPit`, `Tub`, `CuringPot`, sugar's coppers | air. ⚠ `Maturing` reads the vessel's temperature samples (`lib/maturation/Maturing.ts` ~560): a shut cask or culture jar now tracks its cellar | unit: a shut `Vat` reaches room temperature within the hour; the pack suites of `trade-brewing`, `trade-winemaking`, `trade-distilling`, `trade-dairying`, `trade-dyeing`, `trade-textiles`, `trade-sugar`, `trade-baking`; drive 17 reads the kept tray and the creamery |
| `Icebox` (3), energy's `ColdStore` | air on the box's own mass. Its contents keep cold through `Coolbox` (`lentInsulationR`), which does not read the vacuum rule | `lib/thermal/__tests__` Coolbox tests unchanged and green; `trade-ice` and `energy` pack suites |
| `Envelope` (1) | air | none needed: paper has no heat anyone reads; `platform/thing/__tests__` green |
| `getSurfaceTemperature()` — `feel`, the scald check on `get` | a shut bottle of hot water now feels hot | `Thermal.senses.test.ts` |

**2. `Thing`'s `fixedInPlace`** (D10). Rows that flip from movable to fixed, all on classes the taxonomy
names or their subclasses:

| class | rows that flip |
|---|---|
| `platform/thing/Thing` | `/stuff/thing/fixture/toilet`, campus-farm `byre` and `yard-wall` (the other seven bare-`Thing` rows already state it; the eight made goods leave in W6) |
| `RateBoard`, `DeedDesk` (subclasses of the twin) | haulage `rate-board`; the realty and registry `desk` |
| `JobBoard` | haulage `works-board` (the lounge bar, the knackers' yard, the lower towpath), Rejection `pithead-board`, terminal `job-board`, testbed `job-board` |
| `Herdbook` | seven books (campus farm, Hearts Delight ×5, Rejection) |
| `ClaimsRegister` | Rejection `claims-counter` |
| `Hazard` | the five commons traps (the testbed trap already states it) |

Readers of `isFixedInPlace()` (grep, non-test): `GetController` ~504 (drive 10) · `Carrying.ts` ~912 ·
`Container.ts` ~672 (loose contents) · `Bulkable.ts` ~1303 · `Marked.ts` ~468/538 (a fixed surface is
written on where it stands) · `Rope.ts` ~747 and `BelayEngagement` ~133 (**a fixed thing is an anchor**: a
noticeboard and a byre become things a rope can be tied to) · `Ship.ts` ~2305 and `ShipWarren.ts` ~231 (what
stays with a hull) · mining's `Assaying.ts` ~130 · `GotoController` ~260. Named test:
`lib/spatial/__tests__/Containable.fixed.test.ts` gains one case per reader class above for a bare `Thing`;
the cordage pack suite and `trade-ranching`'s (the herdbook is filed at, never carried) run in W8.

**3. A lamp's fuel** — every place lit by a row that moves to `Lamp`:

| row | place | check |
|---|---|---|
| `/stuff/thing/fixture/storm-lantern` | the warming huts (`/stuff/place/warming-hut` and Hollow Mere's shanties) | walk |
| hollow-mere `lantern` | Hollow Mere | named test `hollow-mere` pack suite: the place is lit at night |
| hearts-delight creamery `lantern`, `cellar-lantern` (`slot: lamp:cellar`) | the creamery floor and cellar | drive 4 (its creamery leg reads the floor lit), drive 17 |
| hearts-delight silk-house `lantern` | the silk house floor | drive 6, 17 |
| hesper `hold-lamp` | the Hesper's hold | `terminus` pack suite |
| wharfside ropewalk `walk-lamp`, diving `shop-lamp`, colorman `shop-lamp`, lavoir `laundry-lamp` | the ropewalk, the diving shop, the colorman's, the lavoir | walk (ropewalk, diving shop); `lint:light-sources` for all ten |

⚠⚠ **After G2 each of these ten rooms is dark about sixteen game hours after it loads, and stays dark until
somebody refills and lights its lantern** (R13). The table above is the census the MR description hands
the soak lane.

`lint:light-sources` clauses (g) (`lit:` authored on every burner) and (h) (a fuel path) judge all ten.
⚠ They are placed as **adornments**; `Lamp` gains `AdornmentMixin` first (D14), or the place rows fail to
stage them.

**4. `Oven` → `Hob` / `Hearth`** — every `Oven` row and what reads it. The creamery's hearth changes
its base (`Hob` under `Oven`) and nothing else; drive 4 reads its room cool.


| rows | after | check |
|---|---|---|
| stay `Oven` (10): the creamery's low `hearth` (G3), `/stuff/thing/Oven`, `Kiln`, `fixture/range`, ceramics `updraft-kiln`, malting `malt-kiln`, quarrying `limekiln`, rubber `oven`, sericulture `stifling-oven`, smelting `core-oven` | same members, now `Assembled(Durable(Container(Hob)))` | pack suites of `trade-ceramics`, `trade-malting`, `trade-quarrying`, `trade-rubber`, `trade-sericulture`, `trade-smelting`, `trade-cooking`, `trade-baking`; `fire … for` in the rubber suite |
| → `Hearth` (4): quarrying `brine-hearth` (gas-fed: needs `fuelSlot` from `Hob`), sugar `arch` and `kettle-arch`, forestry `evaporator` | lose the chamber, gain room heat | drive 4; named tests: `trade-quarrying` *the brine hearth burns bore gas*, `trade-sugar` *the train boils on its arches* (`Train` re-seated), `trade-forestry` *the evaporator boils sap* |
| `Train` (sugar) | `Assembled(Durable(Hearth))` | `trade-sugar` suite |
| `put <pot> on <hearth>`, `heat`, `stoke`, `light`, `douse`, `draught`, `rake` | unchanged: all ask `Burner`/`Placing` | drive 4, 5 |
| `put <x> in <oven>` on the four moved rows | refused by the shipped `put` gate (no `Container`) | drive 4 |

**5. The recipe gather** (touched by `Part`, `Lump`, `Fuel`): `isItemCandidate` and `collectCandidate`
(`CraftingLogic.ts` ~700–790). A `Part` is `Crafted` and not a `Tool`: it is no longer collected into the
tool pool and is still not raw stock (as today, where `!isTool` excluded it). A `Lump` is not `Crafted`: it
is stock (field stone, slag, bone, marl **become** recipe inputs where `Provision`'s stamp excluded them).
A `Fuel` is `Graded`, not `Crafted`: stock as today. Named tests: `lib/craft/__tests__` gather cases for a
part, a lump and a log; drive 11; the smithing, tanning, tailoring, textiles, mining and painting suites.

**6. The laundry copper's heat** (D13). One row, `/stuff/thing/fixture/copper`, placed in three places:
the Wharfside lavoir's laundry, the market bathhouse's baths and the Hinkley house bathroom. Readers of its
temperature: `wash`'s hot-water tier (`lib/cleanliness`), the laundress's and the attendant's work, and
`feel` with the scald check. After the build each copper is hot while its fuel lasts and at the room's
temperature after (R14). Checks: drive 7 (the lavoir); `platform/thing/__tests__/Copper.test.ts` *a lit
copper heats its water; out of fuel it cools; stoked and lit it heats again*; the cleanliness suite's
hot-wash cases re-seated on a lit copper; the `terminus` and `hinkley-hills` pack suites.

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** Every piece sits on a shipped thing: `extends:` and `abstract: true`;
  arm D's derived default; `rows:diff`; the twin rule; the capability rung for a class that leaves the
  kernel. `Hob` is the composition `Oven` and `Hearth` both spell out. `Part` is `Tool` without the offer.
- **C2 — Unifying, or adding a head?** Every *absorbs* deletes the absorbed class in the same wave (the
  Retired list). Survivors, deliberately: `SignalBell` (the requirements' stand-in; the senses slate
  retires it), `GradedReceptacle` (sheaves pour), `Pigment`/`Grog` beside `Lump` (made vs raw). No old class
  file is left as an alias: a re-export would keep the old name alive in `packages/`.
- **C3 — Generic names.** `Part`, `Package`, `Fuel`, `Screen`, `Hazard` are common words, chosen and
  approved for that. Checked that none already names a different concept in the kernel (*Names* above).
- **C4 — Look-alikes after the build.** The creamery's `Oven` that nothing goes in, beside `Hearth` (G3: a
  closed firebox is a hob with a door, and no row class says so); `Brazier` beside `Hearth` (flue or none); `ColdLight`
  beside `SconceLamp` (hung or not: one mixin); `Chest` beside `Locker` (kept goods); `Lump` beside `Scrap`
  (salvage by `UNIT_KG`) and `Pigment`/`Grog`. All intended by the requirements; the first is recorded for
  the slate.
- **C5 — Deliberate divergence.** (a) `Fuel` takes `GradedMixin`, not `CraftedMixin` (X8). (b) `Copper`
  composes the fire mixins and does not extend `Hearth` (X4). (c) Class defaults stop at the requirements'
  list (D9): `Mould`'s `gradeBand: fine`, `SpiritBottle`'s `category`, `HaulageRig`'s `travelMode` and the
  fishing tools' `capabilities` are unanimous too and go to kinds or stay counted. (d) Status quo where a
  merge would flip something the taxonomy does not name (D8).
- **C6 — Fault lines** for api-normalization-slate Part 8: `fixedInPlace` is read by eleven sites with
  three meanings (cannot be taken · is an anchor · belongs to the hull); the recipe gather tells stock from
  goods by `isCrafted` plus three exceptions.

## Plan-level decisions

**D1 — Wave order.** W0 tools and baselines → **W1 the vacuum fix** → W2 kernel renames → W3 pack renames
and moves → W4 containers → W5 fire and light → W6 goods, parts, tools → W7 furniture, fixtures, transport,
wearables → **W8 class defaults and the fixed `Thing`** → W9 kinds and arming → W10 docs, drive, walk. The
three orderings the requirements fix: the vacuum fix (W1) precedes `Sack` and the dry goods becoming
`Package` (W4); `Thing`'s default (W8) follows every made good leaving `Thing` (W6); each rename wave (W2,
W3) is pure and precedes the behavior waves, which are written in the new names. Merge `origin/master`
before W0 and before each wave that touches `test-fixtures`, `terminus/market` or `eternal-university`
(organism-sleep's testbed bedding; hiring is merged).

**D2 — The proof per wave is `rows:diff`, with two additions to the tool (W0).**

- `rows:diff --class-map <file.yaml>`: a `{ <old class path>: <new class path> }` map applied to the
  **before** dump's `class` values before comparing. A map entry no row uses fails (as an unused allowance
  does). A **rename wave's** proof is `rows:diff --class-map` with **no allow file and zero differences**:
  every `(class)` change is the map's, and nothing else moved. `rows:dump` does not fold the class into
  anything; `--fold-defaults` folds by the effective class, which a pure rename leaves equal.
- An allowance that states `change:` must equal the reported detail (`old → new`). Behavior waves write
  `change:` on every `(class)` allowance, so a row cannot land on the wrong class under a bare `{row,
  field}`.
- A **behavior wave's** allow file lists exactly: one `(class)` entry per re-homed row (with `change:`), one
  entry per field the row loses or gains by the taxonomy, and under `--fold-defaults` the folded defaults
  that differ between the two classes. Allow files live in the scratchpad, generated by a script from the
  wave's move table, never hand-typed; the wave's commit message carries the count.
- What `rows:diff` cannot see, and what proves it instead: a composition change with no row field (a vat's
  top, furniture's surface, the vacuum rule, `Hob`) → a unit test named in the wave; a constructor default
  (D9) → the conversion commit.

**D3 — Rename mechanics, one class at a time, one commit per wave.** For each class:

1. `git mv` the file (and its `__tests__` sibling); rename the class and its `Base` alias. A twin keeps
   its base's name and imports the base as `<Name>Base` (`Firebox` twin: `import FireboxBase from
   '../../lib/fire/Firebox'`).
2. Rewrite every import. Kernel → kernel: relative paths. Pack → kernel: `@saxonberg/server/mud/platform/thing/<Name>`.
   ⚠ The server's `exports` map is a wildcard (`./mud/platform/thing/*`), so **no `exports` edit** is
   needed for a file moved within `platform/thing/` (including out of `equipment/`).
3. Rewrite every row's `class:` (a `sed` over `packages/content/**/**.yaml` anchored on `^class: <old>$`).
4. Class resolution needs no table edit: `classFileOf` (`scripts/pack-roots.ts` ~102) and the runtime
   class-source table resolve by longest pack root, then the kernel tree. A class that **enters the kernel**
   resolves there once its file is there; a class that **leaves** (`CocktailShaker` → hospitality) resolves
   into the pack. Packs whose rows name a kernel class they did not use before need nothing. Packs whose
   `src/` imported a pack class that is now the kernel's drop that pack dependency only if nothing else
   uses it (check `package.json` and `pack.yaml` `requires` per pack; `lint:pack-extends` and the pack's
   `tsc` say).
5. Call-security strings: grep `FromModule(`, `FromTemplate(`, `FromClass(` for the old path. Census today:
   **none** names a moved thing class (the only non-test code strings are comments in `Chair.ts`,
   `FoldingChair.ts`, `Bed.ts`, water's `Conduit.ts`, `lib/retail/Stock.ts`, and `check-openings.ts`'s
   shopkeeping `Stock`, which is not renamed).
6. Docs in `docs/subsystems/` and pack READMEs that name the class, in the same commit. ⛔ Not `CLAUDE.md`
   (it names `Chair`/`FoldingChair` and `Thermos`-era prose): index files are the sweep's; list them in the
   MR description.
7. The old-name gate, before the commit: for each old **class path** and each old **import specifier**
   (never the bare word — `Bell`, `Trap`, `Stock`, `Sheet`, `Copper`, `Conduit`, `Spade`, `Tub`, `Bed` are
   ordinary words), `grep -rn` over `packages/ e2e/ docs/subsystems/ tools/` finds nothing.

Reference census per class — **regenerated in W0 against merged master (cb50caae04)** by a scratchpad
script over `git ls-files packages docs e2e tools` (generated `docs/api/` excluded; `docs/plans/` and
`docs/requirements/` excluded, they name every class by design). **rows**: rows whose own `class:` names it
(the `sed` target), with the effective count when `extends:` children inherit it. **code**: non-test
source files naming the path string outside an import line. **tests**: test files naming the path or
importing the module. **docs**: `.md` files naming the path. **importers**: non-test source files whose
import resolves to the module (relative, `@saxonberg/server/mud/…` and `@saxonberg/content-<pack>/…`
specifiers resolved exactly — no longer tail-matched upper bounds).

| old | new | rows | code strings | tests | docs | importers |
|---|---|---|---|---|---|---|
| `/platform/thing/Bottle` | `Package` | 22 (24 effective) | 0 | 8 | 3 | 2 |
| `/platform/thing/Forge` | `Firebox` | 2 | 0 | 15 | 0 | 1 |
| `/platform/thing/Firewood` | `Fuel` | 7 | 0 | 3 | 0 | 2 |
| `/platform/thing/equipment/PortableLight` | `/platform/thing/ColdLight` | 4 | 0 | 2 | 0 | 0 |
| `/platform/thing/Chair` | `Furniture` | 6 | 1 | 15 | 2 | 2 |
| `/platform/thing/FoldingChair` | `FoldingFurniture` | 2 | 1 | 3 | 0 | 0 |
| `/platform/thing/Trap` | `Hazard` | 6 | 0 | 4 | 0 | 0 |
| `/platform/thing/Paddle` | `HandSign` | 1 | 0 | 1 | 0 | 0 |
| `/platform/thing/Tablet` | `Screen` | 4 | 0 | 6 | 2 | 0 |
| `/platform/thing/equipment/Handcart` | `/platform/thing/Cart` | 1 | 0 | 4 | 0 | 0 |
| `/platform/thing/PlantableCrop` | `SeedCrop` | 3 | 0 | 3 | 0 | 0 |
| `/platform/thing/PermanentBed` | `KeptGardenBed` | 1 | 0 | 0 | 1 | 1 |
| `/platform/thing/CocktailShaker` | `/trade/hospitality/thing/CocktailShaker` | 2 | 0 | 3 | 0 | 0 |
| `/trade/quarrying/thing/Lump` | `/platform/thing/Lump` | 12 | 0 | 1 | 0 | 1 |
| `/trade/ceramics/thing/Brick` | `/platform/thing/Brick` | 4 | 0 | 3 | 0 | 1 |
| `/trade/cooking/thing/KitchenTool` | `/platform/thing/KitchenTool` | 4 | 0 | 2 | 0 | 0 |
| `/world/terminus/university-avenue/thing/Watch` | `/platform/thing/Watch` | 2 | 0 | 6 | 0 | 0 |
| `/trade/smelting/thing/Bell` | `/platform/thing/Bell` | 3 | 0 | 1 | 0 | 0 |
| `/trade/smithing/thing/Stock` | `BarStock` | 7 | 0 | 8 | 0 | 0 |
| `/trade/glass/thing/Sheet` | `GlassSheet` | 2 | 0 | 2 | 0 | 5 |
| `/trade/farming/thing/Spade` | `GardenSpade` | 1 | 0 | 0 | 0 | 0 |
| `/trade/fishing/thing/Trap` | `FishTrap` | 3 | 0 | 3 | 0 | 1 |
| `/trade/diving/thing/Bell` | `DivingBell` | 1 (2 effective) | 0 | 1 | 0 | 0 |
| `/system/arcana/thing/Conduit` | `ManaConduit` | 2 | 1 | 0 | 1 | 0 |
| `/trade/sericulture/thing/HouseTray` | `KeptRearingTray` | 1 (4 effective) | 0 | 1 | 0 | 0 |
| `/trade/textiles/thing/Copper` | `ScouringCopper` | 1 | 0 | 2 | 0 | 0 |
| `/trade/sugar/thing/Copper` | `SugarCopper` | 2 | 0 | 2 | 0 | 3 |

Merged or retired (their rows change class in a behavior wave, not a rename wave) — re-derived in W0,
unchanged: `Sack` 4 rows · `Thermos` 1 · `Signpost` 2 · `IdentifiableThing` 1 · farming `Rick` 1 (+3
children: 4 effective) · potash `AshPit` 1 · sugar `CuringPot` 1 · quarrying `Tub` 1 · `Turf` 1 · `Bagasse` 1 ·
Duncan Hall `Bed` 1 and `Footlocker` 1 · painting `SignBoard` 1. (The kernel's `/platform/thing/Tub`, 1 row,
is not on this list.)

**D4 — Live persisted rows survive by the superset argument, and a test restores each.** A record is keyed
by template path and hydrates by field name into whatever class the row names now. So it survives iff every
field the old class persisted is declared by the new one, which holds when the new class composes every
mixin the old one did.

| row | old → new | old mixins ⊆ new? |
|---|---|---|
| Duncan Hall `bed` | `Soilable(Postured(Slotted(Placing(Good))))` → `Furniture` = `Soilable(Assembled(Crafted(Durable(Postured(Slotted(Placing(Good)))))))` | yes; gains `Assembled`, `Crafted`, `Durable` (defaults: no bill, one piece) |
| Duncan Hall `desk` | `PlacingMixin(Good)` → `Desk extends Fitting` (`PlacingMixin(Good)`) | identical; the class keeps its `remodel` contribution |
| Duncan Hall `footlocker` | `Staged(Vessel)` = `Staged(Slottable(Integrity(MadeFrom(Chattel(Concealable(Container(Thing)))))))` → `Chest` = `Staged(Placing(Sealable(Container(Good))))` | yes; gains `Placing`, `Sealable`, `Faced`. ⚠ `Sealable` defaults **shut**: a restored footlocker comes back closed with its goods inside (the B: a lid) |
| the silk house trays | `HouseTray` → `KeptRearingTray` | identical (rename) |
| the silk house walk, the four coppice panels | `PermanentBed` → `KeptGardenBed` | identical (rename) |

Tests: `eternal-university/src/duncan-hall/__tests__/DormResidence.test.ts` gains a case that captures a
dorm room under the **old** class shapes (a fixture record written with only the old fields), then
materializes it under the new rows and reads the bed's occupant slot, the desk's placed pot and the
footlocker's contents; `trade-sericulture` gains the same for a tray's rearing state. Drive 16 restarts a
real world.

**D5 — `Flask` owns the vacuum fact.** Delete the `isSealable(self) && !self.isOpen()` clause from
`ThermalMixin.mediumConductivity()`. `Flask` overrides the (protected) method: shut → `vacuum`, else
`super`. `Thermos` is deleted; its one row and hospitality's `IceBin` name `Flask` (`IceBin` keeps its own
`setBarrier('vacuum')`: an ice bin is insulated open or shut). The header paragraph of `Thermal.ts` (~24),
the `SURFACE_EXPOSURE_K` comment and thermal.md say *a flask*, not *a sealed vessel*. ⚠ `/trade/fuel/thing/gas-bladder`
is a `Flask` row today and so reads as vacuum-jacketed. The taxonomy does not name it, so it stays where it
is (D8) and the slate records it as a row on the wrong class.

**D6 — `Package` absorbs `Sack` by rows, not by constructor.** `Package` keeps `Bottle`'s constructor
defaults (W8 turns the `interiorBulk` one into an initializer). `Sack.ts` is deleted. The three milling
sacks become `Package` rows that state what `Sack`'s constructor and static gave them: `shape: flexible`
and `interiorCapacity: 25` (replacing `interiorCapacityValue`/`Unit`); `category: sack` comes from the
kind. They start shut (`Sealable`'s default), carry a census key and join the census. The toll bin moves to
`Receptacle` and drops `category`. A new test in `trade-milling` proves the quern and the grist mill still
fill a `productVessel` that starts shut (bulk transfer does not read the lid, X1).

**D7 — `Hob`, and the classes over it.** `lib/fire/Hob.ts`: `class Hob extends FluedMixin(PlacingMixin(Firebox))`
with `fuelSlot()` moved from `Oven` unchanged. `Oven` = `AssembledMixin(DurableMixin(ContainerMixin(Hob)))`;
`Hearth` = `SpaceHeatingMixin(Hob)`; `Campfire` = `PosturedMixin(SlottedMixin(Brazier))`; `Train` =
`AssembledMixin(DurableMixin(Hearth))`. ⚠ Three mixin orders change (`Flued`/`SpaceHeating` on `Hearth`,
`SpaceHeating` inside `Postured` on `Campfire`, `Container` outside `Flued` on `Oven`): before editing,
read each mixin's overrides for a shared method name (`getEmittedFlux`, `burnPowerW`, `canPlace`,
`onDestruct`) and keep the outer one outer; the fire suite (`lib/fire/__tests__`,
`fire.soak.dirty.wire.test.ts`'s staged twin in `lib/`) is the check. `Hob` is never a row's class
(`lint:instanceable` invariant 1 holds: nothing instances `/lib/`).

**D8 — Status quo where the taxonomy is silent.** When a merge or a class default would change something
the requirements' B list does not name, the row states the old value and the item is listed under *Risks &
opens* for the owner. Applied to: the Duncan Hall bed (`fixedInPlace: false`; `Furniture` is fixed) · the
two wine presses (`fixedInPlace: false`) · the milling sacks' `shape: flexible` and cooking's sacks staying
`block` · the campus-farm handcart's loose state · every moved fire row keeping its own `lit`,
`burnTemperatureK` and `maxBurnPowerW` (all four already state them).

**D9 — Class defaults are property initializers, and the list is the requirements'.** A default is written
`public override <field> = <literal>;` in the class body (the precedent: `Lamp`, `Hearth`, `Brazier` `lit`).
Never a constructor line: arm D cannot see one. Two steps, two commits:

- **W8a — make the existing constructor defaults visible.** In every class that assigns `fixedInPlace`,
  `interiorBulk`, `staffingPolicy` or `category` in a constructor, replace the assignment with an
  initializer. Classes (from `grep "fixedInPlace = "`): `Chair`→`Furniture`, `PipeRun`, `Floor`, `Chamber`,
  `Fitting`, `BilgeWell`, `RegisterBook`, `Flagstaff`, `Well`, `Bollard`, `WaterStore`, `WaterFixture`,
  `Icebox`, `Station`, `lib/retail/Stock`, arcana `ManaLamp` and `ManaMain`, energy `LineAccess` and
  `FuelStore`, hospitality `IceBin`, `Tap`, `GlassRack`, tpa `TpaTerminal`, water `Gate`, `ObservationWell`,
  `StaffGauge`; and `interiorBulk` in `Bottle`→`Package`, `Sack` (gone), `IceBin`. ⚠ Not fishing's `Trap`
  (it assigns both `true` and `false`: state, not a default). No runtime change; under `--fold-defaults`
  the diff is exactly *absent → value* on those classes' rows, generated as the allow file; then
  `lint:row-repeats --fix` deletes the lines that are now dead (expect `Stock` ×4, `Bollard` ×3,
  `WaterStore`, `DryingRack`, and every `Package` row's `interiorBulk`).
- **W8b — the new defaults.** `fixedInPlace = true` on: the `Thing` twin, `JobBoard`, `Herdbook`,
  `ClaimsRegister`, `Hazard` (B, census 2); and with no behavior change on `Helm`, `Locker`, `GlazeTub`,
  `ScrewPress`, water `Conduit`, `BroadcastDesk`, `CharterBook`, `HireBook`, `HullBook`, `HarborBook`
  (every row already states it). `interiorBulk = true` on each class of three or more rows where every row
  states it — today `Receptacle`, `Mould`, `ServingVessel`, `GlazeTub`, `PlantPot`, `WaterStore`, `Dish`,
  `Still`, `GradedReceptacle`, forestry `Panel`; re-measure after W4–W7 with the recipe in W0 (`Vat`,
  `Flask`, `CraftVessel` are candidates). `staffingPolicy = 'self-service'` on shopkeeping's `Stock` twin.
  `censusKey = 'wand'` and `descriptorClass = 'wand'` on arcana's `Wand`.
- **P18, per default.** `interiorBulk`: the class's meaning (a receptacle *is* a bulk holder), a boolean.
  `fixedInPlace`: each class's docblock says built-in or mounted. `staffingPolicy`: an enum, 40 of 40.
  The wand strings: identity of the family, not a calibration. ⚠ Not moved, because they are arrays or
  objects the gate cannot derive (and so a row line would never read as dead): `Wand`'s `slotClaims` (goes
  on the wand kind), `PlantPot`'s `staticSlots`, any `capabilities`. Not moved because the requirements'
  list does not have them (C5c).
- After W8b, `--fix` again. The `--fold-defaults` diff is exactly census 2's flips plus *absent → true* on
  nothing else.

**D10 — `Thing` is fixed on the twin, not on the abstract root.** `lib/stuff/Thing` is the base of `Good`,
`Holder`, `Firebox`, `Corpse`, `Floor` and thirty more; a default there would bolt down a campfire, a
firepot and a corpse, none of which the requirements name. The initializer goes on `platform/thing/Thing`
(the class bare-`Thing` rows name), and on `JobBoard`, `Herdbook` and `ClaimsRegister`, which extend the
root. `RateBoard` and `DeedDesk` extend the twin and inherit it (R4).

**D11 — `Part` and the gather.** `platform/thing/Part.ts` as in *New substrate*. Forty rows move: the 32
`Tool` rows stating `capabilities: []`, the six the survey lists on `Thing`/`Good` (`case-half`, `spile`,
`copper-kettle`, `liner`, `lead-pipe`, `iron-pipe`), painting's `brush-handle` and `bristle`. Each drops
`capabilities`. Before the rows move, grep every recipe, bill and brain that names one of the forty by
template (`packages/content/**/recipes`, `bill:` blocks, `needs: { tool: … }` in archetypes) and confirm
none reaches it **as a tool**; one that does is a row that stays on `Tool`, recorded.

**D12 — `Fuel`.** `Fuel` = `GradedMixin(MoistureMixin(CombustibleMixin(ThermalMixin(ReservedMixin(Good)))))`
(X8). `Turf.ts` and `Bagasse.ts` are deleted. The shared `reserves.fuel` block the survey would put on the
class stays on rows or the firewood kind: it is an object, not a derivable default (D9). Every row that
arrives without a moisture seed gets one, so it lights as it did: the seven former `Firewood` rows, brash
and cordwood state `dryness` (the charcoal row's mechanism, applier phase 3). The **value** preserves today's
behavior and no more: the driest value at which the row's existing ignition test passes unchanged; the
wet log keeps its `_saturation` and stays wet by that. Turf and bagasse keep seeding nothing (fresh-cut
turf refusing the flame is fire.md's lesson). Charcoal and cordwood lose `Provision`'s freshness,
contamination and maker's mark (the B, plus the mark: R5). Named test: `platform/thing/__tests__/Fuel.rows.test.ts`
mints every `Fuel` row and asserts each lights or refuses exactly as its row did before (a table of
expectations captured **before** the wave).

**D13 — The kernel `Copper` composes a fire; it does not extend `Hearth`** (X4; G4). `Copper` =
`SpaceHeatingMixin(FluedMixin(BurnerMixin(LightSourceMixin(WaterFixture))))`; `copperLit` and the
`getTemperature()` override go; the water heats as anything on a burner does (`Thermal.heatSource()`).
`heatsToK` stays only if a reader remains (`wash`'s hot-water test in `lib/cleanliness`; grep `getHeatsToK`).
The wiki spoiler snapshot (`wiki-spoiler-fields.snapshot.test.ts`, `Copper.copperLit`) is regenerated.
The commons row ships **fueled and lit** (G4): `lit: true`, a `fuelCapacityKg` and a full `fuelBed` of
firewood in the shape the commons `/stuff/thing/Hearth` row authors, and `maxBurnPowerW`/`burnTemperatureK`
set so the water reaches what `heatsToK: 330` gave (a wash-hot copper, not a boiling one; `Copper.test.ts`
pins it). All three placed coppers inherit it. No brain is added: nobody stokes it (R14).

**D14 — Light.** `PortableLight` → `platform/thing/ColdLight` (W2, pure). W5: `SconceLamp` =
`AdornmentMixin(ColdLight)` and its copied flux override is deleted (⚠ `ColdLight` is also `Wearable` and
`Slottable`: the five sconces gain a `slotClaims`-less wearable surface; confirm `wear sconce` is refused by
the shipped gate for a thing with no claims, else `SconceLamp` stays as composed and only the flux rule is
shared). `Lamp` = `AdornmentMixin(…)` outermost of the non-fire mixins (`Burner` stays the outermost fire
mixin). The ten lantern rows change class to `Lamp`, drop `on`, state `lit: true`, `interiorBulk`,
`interiorMaterial: /stuff/idea/material/bulk/lamp-oil`, `interiorCapacity: 0.5` and `interiorAmount: 0.5` (G2: full, about a pint), and no
`maxBurnPowerW` line (the class's 300 W is the *pint a night*). ⚠ Brightness is kept, not copied: a burner's
`emittedIntensity` is a ceiling the soot model sheds 0.6 of (the general-store lantern's comment), so each
moved row's figure is its old one ÷ 0.6, and `Lamp.test.ts` asserts a full-wick lantern lights its place
within 5% of what the row lit before. The `lantern` kind (D15) carries `interiorMaterial`. Four rows stay `ColdLight` (glowcap ×2, the
testbed lamp, smithing's headlamp); five stay `SconceLamp`.

**D15 — Family kinds.** Abstract rows, each `abstract: true` with a class, a leading comment using every
word of its leaf (`lint:instanceable` 18), and only the lines the family shares. In the commons at
`/stuff/thing/<family>` (`generic-objects`); a family one trade uses, in that trade's root. **A kind exists
when three or more rows in two or more directories state its lines, or the requirements name it and at
least two rows would extend it.** A row extends a kind only when the kind's name is true of it and at
least one line goes. Measured candidates (cluster · rows · directories):

| kind | class | lines | evidence today |
|---|---|---|---|
| `top` | `Garment` | `slotClaims: [torso, arms]` | 13 rows, 3 dirs |
| `vest` | `Garment` | `[torso]` | 9 garments, 7 dirs (with packs) |
| `long-coat` | `Garment` | `[torso, arms, legs]` | 3, 2 |
| `legwear` · `footwear` · `handwear` · `headwear` | `Garment` | `[legs]` · `[feet]` · `[hands]` · `[head]` | 3/3 · 4/3 (5 with the diving boots) · 3/3 · 3/4 |
| `belt` | `Garment` | `[waist]` + `placements: [from]` | 2 garments today, 3 with the diving weight belt (requirements-named) |
| `apron` | `Garment` | `[torso, legs]` | requirements-named; **create only if two rows extend it** |
| `pack` · `shoulder-bag` | `Pack` | `[back]` + `from` · `[torso]` + `from` | 4/3 · 3 |
| `sheath` | `Pack` | `shape: rod`, `shapedTo: WieldableMixin` | re-measure |
| `edge-tool` | `Tool` | `capabilities: [cutting]`, `constructionForm: bladed`, `epoch: medieval` | 6 rows, 6 dirs |
| `pick` · `sledge` | `Tool` | `[winning, striking]` · `[striking]` | re-measure · 3/3 |
| `hafted-tool` | `Tool` | the hafting `bill` | re-measure |
| `/trade/smithing/thing/blade` | `Part` | `constructionForm: bladed` | smithing's blades |
| `blade-weapon` · `bludgeon` · `firearm` | `Weapon`/`Launcher` | `slotClaims: [hand:right]`, `constructionForm` | 12 weapons share the hand; 7 are bladed |
| `wand` | arcana `Wand` | `slotClaims`, `deliveryEfficiency`, `capacityTau`, `regionTarget`, `blessingOdds`, `selfIdentifying` | 7 rows; the kind is the commons' (`/stuff/thing/wand`), the class arcana's — `generic-objects` must then depend on `arcana`, or the kind lives at `/system/arcana/thing/wand`: take whichever `lint:pack-extends` allows without a new dependency |
| `lantern` | `Lamp` | `interiorBulk`, `interiorMaterial` | 10 rows after W5 |
| `sack` | `Package` | `category: sack` | 8 rows, 2 dirs. `/trade/cooking/thing/sack` is the empty sack today; the kind is new and the empty sack extends it |
| `seat` · `bed` | `Furniture` | the `sit:1` · `lie:1` `staticSlots` | 4/4 · 3/3 |
| `firewood` | `Fuel` | `charMaterialPath: carbon`, `reserves` | 5 rows, 3 dirs |
| `/trade/bottling/thing/mixer-bottle` (made abstract only if nothing stocks it; else a new parent) · `/stuff/thing/vessel/culture-jar` · `cask` · `/trade/rubber/thing/mould` · `/trade/farming/thing/sheaf` · `/stuff/thing/Kiln` parent for the three kilns · `/trade/sugar/thing/arch` | as surveyed | | 8 · 4 · 4 · 6–8 · 2 (requirements-named) · 3 · 2 |

The build re-measures after W8 (`pastedClusters` filtered to `thing`, grouped by directory), writes the
final table into this plan, and only then edits rows. A candidate that fails the rule is not created and is
itemized in the ceiling.

**D16 — Arming `thing`.** `INDIVIDUAL_FIELDS` gains, under a comment block *what a thing measures, is made
of, holds and costs*: `mass`, `dimensions`, `shape`, `length`, `lengthM`, `heightM`, `diameterMm`,
`quantity`, `interiorCapacity`, `interiorAmount`, `_materialPath`, `interiorMaterial`,
`_detailMaterialPaths`, `emittedIntensity`, `emittedColorTemperature`, `burnTemperatureK`, `maxBurnPowerW`,
`bellowsMultiplier`, `fuelCapacityKg`, `prices`, `lit` (authored on every burner, by `lint:light-sources`
(g): never a missing parent), and the plant growth values `growthStage`, `nutrientDraw`, `_flowering`,
`_fruitFill`, `_seedSet`, `_vigor`, `_maturity`, `profile`. The list is global: **`agent` must stay 68 and
`place` 433** in the same commit (none of these fields is in an agent or place cluster today; the gate
proves it). `PASTED_CEILINGS.thing` = the measured count.

Expected ceiling, simulated from today's 3,728: the individual fields remove about 2,230 lines; class
defaults about 320 (`interiorBulk` ~200, `fixedInPlace` ~60, `staffingPolicy` 40, the wand strings 14,
`makerId` 9); kinds and `Part` about 350. **Expect 750–950.** What is left, to itemize in the constant's
comment and the slate: `open` ~45 and `closure` ~19 (a lid's state and a vessel's make, per row);
`gradeBand` ~45; `fixedInPlace` ~50 and `interiorBulk` ~40 on classes where not every row agrees;
`lifecycleState` 39 (plants); `discipline` ~40 (39 are `Stock`'s `scrum`: a counter kind is the idea
pass's, with `serverPositionKeys` 27 and `businessPath` 10); `on` 28; `constructionForm` ~35; `category`
~20; `reserves` ~20; `placements` ~20; `coats` 16; `seasonedFraction` 14; and a trade-field tail of about
300 lines in clusters of 3–11. **Above 1,000, stop and re-census** rather than arm.

**D17 — Small row fixes.** The diving weight belt claims `[waist]`, the diving boots `[feet]`. The four
bandage rows become one commons row `/stuff/thing/bandage`; the lounge and the infirmary place it (three
times in the infirmary by `count:`); grep `bandage-1|bandage-2|bandage-3|lounge/thing/bandage` across
`packages/` first. The wand rows' `makerId` lines are deleted. `IdentifiableThing.ts` and
`/stuff/thing/items/blue-vial` are deleted; `lib/magic/__tests__/Misidentify.test.ts` builds its fixture
from `IdentifiableMixin(Good)` locally (a test-local class, as `BulkVerbs.test.ts` does). The commons anvil:
`generic-objects` does not depend on `trade-smithing`, so `/stuff/thing/gear/anvil` is deleted and
`goods-yards/yard.yaml` places `/trade/smithing/thing/anvil` (`terminus` must depend on `trade-smithing`;
check). `/trade/plumbing/thing/lead-pig` extends `/stuff/thing/lead-pig`.

**D18 — `ScrewPress` offers `press`.** `ScrewPress` = `TurnableMixin(ToolMixin(DurableMixin(PlacingMixin(Good))))`
with the capability set for the class (a constructor line: an array is not a derivable default, and no row
states it). The two wine presses move onto it and drop their `capabilities` line; the tile, cheese and post
presses now offer `press` too (R6). `KitchenTool` moves to the kernel in W3; hospitality's `Muddler` and
`Strainer` extend it and the bar spoon and juicer rows name it in W6.

**Build decisions** (made during the build, after the plan was agreed).

- **The grave is on `Vessel`, not `Station`** (W4 follow-up). The product is *a grave things go in, with no
  lid*: `in` encloses, and `Station` is no Container, so `placements: [in]` was refused. The `Vessel` twin
  (`Staged`, a Container with no `Sealable`) is a hole a body goes into; the row states `fixedInPlace: true`
  (no class default gives it). `terminus` test `necropolis-grave.test.ts`.
- **The winemaking pomace cake stays a `Receptacle`** (D8, status quo): `feed <bed> with pomace` draws bulk,
  and as a solid `Lump` it could no longer feed a bed. Listed under R8.
- **A trap a player sets is not fixed in place** (W8 follow-up). W8 made `Hazard` fixed by default, which also
  closed `get`'s shipped own-trap branch (the setter lifts it back; a stranger is told *it isn't yours, and it's
  live*). The requirements' B is about **authored** traps; recovering your own is status quo (D8). On the model:
  `TrapKit.armBy` unfixes the trap it sets (the shipped `setFixedInPlace`), beside stamping `placedBy`; an authored
  hazard keeps the class default. No controller edit. Tests: `Hazard.test.ts`, `ArmController.test.ts` (real flow).

## ⭐⭐ Host placement

| thing | host | what it claims about the rest of the host set |
|---|---|---|
| the vacuum override | `Flask` (3 rows + `IceBin`) | every flask is vacuum-jacketed. `gas-bladder` is not, and stays as found (D5): 1 of 4 hosts is a row on the wrong class, recorded |
| `fuelSlot()` (gas vessel as fuel) | `Hob` → every `Oven` and `Hearth` | already true of every `Oven`; newly true of the five commons/testbed hearths, where a sealed flammable vessel set on the fire now feeds it. Honest (the method's own docblock: *true of every oven and surprising on none*); 14 of 14 hosts mean it |
| `Placing` (a top) | `Vat` (22 rows + subclasses) | every vat has a top to set things on, including a retting pit and a bleaching green (subclasses). **Owner's eye, R7**: a top on open ground is odd; 2 of ~30 hosts |
| `Placing` (a surface) | `Furniture` (9 rows) | a stool, a bed, a cot and a bedroll all take a cup. Every host means it |
| `Adornment` (can be hung) | `Lamp` (14 rows + `Candle`) | a torch and a flare stack can be hung. The flare is fixed; a hung torch is a wall torch. 10 of 15 hosts are hung at once |
| `Moisture`, `Graded` | `Fuel` (17 rows) | every fuel has a water state and a grade; sulfur and coal carry both unused. **Owner's eye, R5**: 2 of 17 never read them |
| `ToolMixin` (`press`) | `ScrewPress` (5 rows) | every screw press can press for a recipe (R6) |
| `fixedInPlace = true` | the `Thing` twin (10 rows after W6) + `RateBoard`, `DeedDesk` | everything on the bare class is part of a place. All 13 rows mean it |
| `fixedInPlace = true` | `Hazard` (6) and `RiverHazard` (3) | an armed trap is where it was set. `TrapKit` is the carried form and is not a `Hazard` |
| `Sealable` (a lid) | `Chest` gaining the footlocker | already every chest's |
| fire mixins | the kernel `Copper` (1 row) | every laundry copper has a fire under it |
| `Thermal` | `Lump` gaining `Ore` | ore has a temperature; a smelt reads it. Both ore rows mean it |
| `Sampled` | stays on `Ore` (`SampledMixin(Lump)`), **not** on `Lump` | field stone and bone are not assayed: the survey's `Sampled(…)` on `Lump` would answer *nothing to sample* on 19 of 21 lumps |
| kind lines | each kind's rows | only rows that extend by choice |

No guard re-narrows a host set anywhere in this plan. The quiet-no risks are R5–R7, for the owner.

## Convention conformance

Checked 2026-12-03 against `CLAUDE.md` and the gates' headers.

- **`props:` / `cast:`** — no kind carries either (they would stage into every child). Coats hung on the
  re-homed coat pegs stay `props` with `from:` placement.
- **Places, not rooms** — prose says *place*.
- **`<root>/<branch>/`, the five axes** — kernel classes at `/platform/thing/`; `CocktailShaker` at
  `/trade/hospitality/thing/`; kinds at `/stuff/thing/<family>` or the trade's root. No new root.
- **Instanceable** — `Hob` in `lib/fire/` is never a row's class; `Firebox`, `Part`, `Lump`, `Brick`,
  `Bell`, `Cart`, `Watch`, `Signboard`, `KitchenTool` are instanceable and live in `platform/thing/`.
  `lint:instanceable` invariants 1, 11, 12, 17, 18.
- **A class is not an adjective** — `SeedCrop`, `KeptGardenBed`, `KeptRearingTray` replace the adjectives.
- **Module scope** — initializers and declarations only.
- **Import boundary / module categories** — no new category, no exported helper; `Hob` is a Stuff class in
  a subsystem folder that exists. Script changes are in `scripts/`.
- **Verbs on objects; controllers are IO (P5)** — no controller is edited. The lid, the fuel, the surface
  and the fixed state are all answered by the object.
- **P3 refuse / skip / throw** — a row field the new class does not declare fails `lint:instanceable` 12
  and the applier's loud throw (`TemplateApplier` ~323), never a silent drop. A lantern with no oil refuses
  `light` with the shipped line. A closed package refuses nothing (G1): the lid is read by `look`, smell,
  taste and gas, as shipped.
- **P4 no duck typing** — the kernel `Bell` lets the ferry ask `MixinApi.isRingable`, as today; packs that
  extended a pack class now import the kernel's. No `?.()` added.
- **P6 persistence per content** — no row changes staged ↔ live. `Kept*` names say which classes keep.
- **P7 load on use** — a kind loads when a child's chain is read; no boot entry, no table scan
  (`lint:template-scans`, `lint:boot-entries` unchanged).
- **P18** — D9, per default.
- **P19** — `Hob` copies `Oven`'s shape for `Oven`'s reason (a pot set on a flued fire), which holds for a
  hearth. `Part` copies `Tool`'s stack for the two mixins the assembly reads. The lantern kind copies the
  place kinds' shape (walls and roof only → oil only) for the same reason: a kind states what the family
  shares and nothing a row varies.
- **American English** — new names and prose; shipped British identifiers (`Mould`) are not renamed.
- **Gates each wave names and runs** (`.build-phase` = `build` refuses `lint:family`; it runs once at
  code-complete): `lint:row-repeats` · `lint:instanceable` · `lint:pack-extends` · `lint:light-sources` ·
  `lint:module-scope` · `lint:imports` · `lint:mixin-names` · `lint:mixin-clusters` · `lint:one-word` ·
  `lint:command-views` · `lint:counters` · `lint:perishable` · `lint:material-kinds` · `lint:schema` ·
  `lint:drive-scripts` · `lint:wire-content` · `lint:test-bootstrap` · `lint:template-scans` ·
  `lint:boot-entries`, plus `tsc` in `packages/server` and every touched pack (`pnpm -C packages/types
  build` first if a stale `dist` fakes errors).

## Waves

Every wave: merge master if D1 says so → baseline dump → the work → `rows:dump --fold-defaults` →
`rows:diff` as the wave states → the wave's named gates → `pnpm test:near` → each touched pack's vitest →
commit (stage by name) → push. A `rows:diff` line the wave's file does not predict is a stop, not an
allowance to add.

### W0 — tools, census, baselines

**✅ Done 9c3d5ffe92.** `rows:diff --class-map` + checked `change:` (3 new tests); D3 regenerated with exact
importer counts; baselines below. Surprises: coal and sulfur do not light today (no fuel reserve); census 2's
testbed trap / lime-seep were swapped; the practicum rows cannot be named in a kernel test (`lint:test-content`).

1. Merge `origin/master`. `pnpm -C packages/types build`.
2. `scripts/resolved-rows.ts`: `--class-map`, and `change:` checked when stated (D2). Tests in
   `scripts/__tests__/resolved-rows.test.ts`: a mapped class is no difference; an unused map entry fails; a
   wrong `change:` fails.
3. Regenerate D3's reference census and the move table against merged master (a throwaway script in the
   scratchpad that walks `packages docs e2e tools` for each old class path and import specifier). Paste the
   refreshed counts into D3.
4. `rows:dump --fold-defaults > $SCRATCH/w0.json`. Save `lint:row-repeats` output and
   `lint:light-sources --report`.
5. Capture D12's expectation table (every `Firewood`, `Turf`, `Bagasse`, charcoal, cordwood, brash row:
   does it light dry, does it refuse wet) and census 2's and census 4's row lists, into this plan.

**Commit:** `chore(rows): rows:diff learns a class map; thing-rows baselines`.

#### W0 baselines

Captured against merged master (cb50caae04). Scratchpad artifacts (not tracked): `w0.json`
(`rows:dump --fold-defaults`, 3,214 rows), `w0-row-repeats.txt` (arm D 0/0 · agent P 68/68 · place P 432/432 ·
thing P 3,729 lines in 360 clusters, measured · idea P 4,244 in 524, measured), `w0-light.txt`
(`lint:light-sources --report`, 364 lines).

**D12 — every fuel row, as it lights today.** *light* = the `light` verb's ignition as authored / soaked
(`_saturation: 1`); *sodden* = `stoke`'s refusal (held-water penalty over the 150 K drying headroom), as
authored / soaked. Pinned by `platform/thing/__tests__/Fuel.rows.test.ts` (the seed W5 finishes), which mints
each row from its YAML through the `TemplateApplier` with its material's own numbers.

| row | class today | light (authored / soaked) | sodden (authored / soaked) |
|---|---|---|---|
| commons `dry-log`, forestry `log` | `Firewood` (oak) | lit / too-wet | no / yes |
| commons `wet-log` | `Firewood` (oak, `_saturation: 1`) | too-wet / too-wet | yes / yes |
| practicum `practice-dummy`, `tinder-bundle` | `Firewood` (oak) | lit / too-wet | no / yes |
| quarrying `coal` | `Firewood` | **not-flammable** / not-flammable | no / no |
| quarrying `sulfur` | `Firewood` | not-flammable / not-flammable | no / no |
| quarrying `turf` | `Turf` (unseeded: as cut) | too-wet / too-wet | yes / yes |
| sugar `bagasse` | `Bagasse` (unseeded; cane fiber holds 0.5 %) | lit / lit | no / no |
| fuel `charcoal` | `Provision` (`dryness: 0.95`) | not-flammable / not-flammable | no / yes |
| forestry `cordwood` | `Crop` (`dryness: 0.8`) | not-flammable / not-flammable | no / yes |
| forestry `brash` | `Good` | not-flammable / not-flammable | no / yes |

⚠ Three findings for W5. (1) **Coal and sulfur do not light today**: neither row carries `reserves.fuel`, so
fuel remaining is 0 and ignition answers *not flammable* — although coal's own row comment says it lights
(`light coal`). D12's *preserve today's behavior* keeps that; giving them a reserve is a B change nobody has
listed (P16 — raise it, do not invent it). (2) Charcoal, cordwood and brash are not `Combustible` today, so
`light` refuses them; as `Fuel` they become lightable — the B the requirements name for this move. Their
`dryness` seeds already put them below the `dried` band; brash has no seed and is dry by having no
`MoistureMixin` (as `Fuel` it needs one, per D12). (3) The two practicum rows are not named in the kernel test:
`lint:test-content` forbids a kernel test naming `/world/…` content (the allowlist only shrinks). They are the
same as forestry `log` in every number ignition reads; W5 asserts them beside their content or leaves this
table as their record.

**Census 2 — rows that flip to fixed (D10), verified on the dump.** Corrections to the table above in bold.

| class | rows that flip (`fixedInPlace` false today) |
|---|---|
| `platform/thing/Thing` (twin) | `/stuff/thing/fixture/toilet`, campus-farm `byre`, `yard-wall`. **Six** bare-`Thing` rows already state it (delve `lip-post`, dairy `gutter`, Rejection `gas-blow`, `oil-seep`, `salt-spring`, knackers `gut-tub`), not seven; **nine** made goods leave in W6 (`case-half`, `spile`, `copper-kettle` → `Part`; `moulding-sand`, `pulp` → `Lump`; `beeswax-cake`, `rubber-sheet` → `Casting`; `likeness`, `drawn-comb` → `Good`) |
| `RateBoard` | haulage `rate-board` |
| `DeedDesk` | realty `desk`, registry `desk` |
| `JobBoard` | haulage `works-board`, Rejection `pithead-board`, terminal `job-board`, testbed `job-board` (Wharfside `harbor-board` already states it) |
| `Herdbook` | campus-farm `herdbook`; Hearts Delight `calf-register`, `dairy-book`, `flock-book`, `hen-book`, `ox-book`; Rejection `goat-book` |
| `ClaimsRegister` | Rejection `claims-counter` |
| `Hazard` | **four** commons traps (`deadfall`, `pressure-blade`, `spike-pit`, `step-dart`) **and the testbed `trap`** — it is commons `lime-seep` that already states it, not the testbed trap |

23 rows flip in all. ⚠ Only `RateBoard`, `DeedDesk` (and `Signpost`, `StoreBook`) extend the `platform/thing/Thing`
twin today; `JobBoard`, `ClaimsRegister` and `Herdbook` extend `lib/stuff/Thing` and `Trap` extends `Good`, so W8
must re-seat those four on the twin for the default to reach them. `Signpost`'s two rows (commons
`dotted-slate`, delight-road `tinkers-notice`) are movable today and change class in their own wave; the three
`StoreBook` rows already state fixed.

**Census 4 — every `Oven` row, verified.** Exactly the table above: stay `Oven` (10) — creamery `hearth`,
`/stuff/thing/Oven`, `/stuff/thing/Kiln`, `fixture/range`, ceramics `updraft-kiln`, malting `malt-kiln`, quarrying
`limekiln`, rubber `oven`, sericulture `stifling-oven`, smelting `core-oven`; → `Hearth` (4) — quarrying
`brine-hearth`, sugar `arch`, `kettle-arch`, forestry `evaporator`; sugar's `Train` (the one `Oven` subclass in
any source tree) has one row, `jamaica-train`.

### W1 — only a flask is vacuum-insulated

**✅ Done 04bac029fb.** `rows:diff` W0→after: 3,214 rows, one allowance (the thermos `(class)`, `change:` checked).
The two new cases live in `Flask.test.ts` (it has the clock harness); senses gains *a shut bottle's outside reads
its contents*. Every census-1 suite green with no content change (brewing and winemaking are stub packs, no suite).
*D5.* `lib/thermal/Thermal.ts` (the clause, the header, two comments); `platform/thing/Flask.ts` (the
override); delete `Thermos.ts`; `IceBin.ts` imports `Flask`; the university-avenue thermos row names
`Flask`; tests: `platform/__tests__/Flask.test.ts` (shut flask holds for hours, open does not),
`lib/thermal/__tests__/Thermal.senses.test.ts` and `Thermal.power.test.ts` (rewrite every case that used a
generic sealed host as a flask; add *a shut bottle cools like an open one* and *a shut vat tracks its
room*), `platform/thing/__tests__/Sack.test.ts` (drop its vacuum case). Pack suites per census 1.
thermal.md and bulk.md say *flask*.

**Proof:** `rows:diff` with one allowance (`…/university-avenue/thing/thermos · (class)`).
**Acceptance:** the two new unit cases; maturation suites green — a red maturation test here is a vessel
that was relying on being a thermos: fix the content's cellar, never restore the rule.
**Commit:** `fix(thermal): only a flask is vacuum-insulated — a shut bottle cools`.

### W2 — kernel renames (pure)

**✅ Done 227d66a96b.** `rows:diff --class-map` (12 entries) vs the post-W1 dump: 3,214 rows, zero differences
(61 without the map); old-name gate zero. Rewritten by a scratchpad script that resolves every import specifier
exactly; doc mentions in backticks followed the class (fishing's `Trap` left for W3). ⚠ display.md already names a
*retired* `/platform/thing/Screen` (the unrowed wall TV): the name is reused; the sweep may want that line reworded.
*D3.* `Bottle`→`Package` · `Forge`→`Firebox` (twin) · `Firewood`→`Fuel` · `equipment/PortableLight`→`ColdLight`
· `Chair`→`Furniture` · `FoldingChair`→`FoldingFurniture` · `Trap`→`Hazard` · `Paddle`→`HandSign` ·
`Tablet`→`Screen` · `equipment/Handcart`→`Cart` · `PlantableCrop`→`SeedCrop` · `PermanentBed`→`KeptGardenBed`.
No composition changes: `Turf` and `Bagasse` still extend the renamed `Fuel`; `SmeltingFurnace` and `AshPit`
extend the renamed twin.

**Proof:** `rows:diff --class-map w2.yaml`, no allow file, **zero** differences; the old-name gate (D3.7).
**Gates:** `tsc`, `lint:instanceable`, `lint:imports`, `lint:module-scope`, `lint:mixin-clusters`,
`lint:light-sources`, `lint:counters`. `test:near` will be wide (renamed tests): run it once at the end.
**Commit:** `refactor(thing): kernel classes named for what they are — Package, Fuel, Furniture, Hazard, …`.

### W3 — pack renames, and classes that change owner (pure)

**✅ Done 4dff1002b1.** `rows:diff --class-map` (15 entries) vs a fresh dump: 3,214 rows, zero differences; old
paths, specifiers and source-file paths gate zero (one file-path string in `BatchOnHolder.census.test.ts` was only
caught by `test:near` — the gate now greps `.ts` paths too). Sibling unit tests moved with `Watch` and `Bell`.
`trade-painting` dropped its `trade-quarrying` dependency (Lump was its only use). ⚠ `Watch` in the kernel now
names University Avenue's `wind`/`adjust` views (as `Caster`/`Charged` name arcana's); its docstring and time.md say so.

*D3.* Renames: smithing `Stock`→`BarStock` · glass `Sheet`→`GlassSheet` · farming `Spade`→`GardenSpade` ·
fishing `Trap`→`FishTrap` · diving `Bell`→`DivingBell` · arcana `Conduit`→`ManaConduit` · sericulture
`HouseTray`→`KeptRearingTray` · textiles `Copper`→`ScouringCopper` · sugar `Copper`→`SugarCopper`. Into the
kernel, unchanged: quarrying `Lump`, ceramics `Brick`, cooking `KitchenTool`, university-avenue `Watch`,
smelting `Bell`. Out of the kernel: `CocktailShaker` → `trade-hospitality/src/thing/` (the kernel test
`lib/craft/__tests__/ManualBuild.test.ts` builds a test-local `ManualBuildMixin(ToolMixin(Good))`).
Do the diving rename **before** moving smelting's `Bell` in (one commit, but in that order, so no moment has
two `Bell` paths resolving ambiguously in a grep).

**Proof:** as W2. ⚠ A pack mixin name in `requires:` or a `Mixins` constant is not a class path and is not
touched. Each touched pack's `tsc` and vitest.
**Commit:** `refactor(thing): pack classes renamed; Lump, Brick, Bell, Watch and KitchenTool are the kernel's`.

### W4 — containers (B)

**✅ Done 73ba4d4dd2.** `rows:diff --fold-defaults`, generated allow file: 173 allowances (25 `(class)` with
`change:`, 3 kind rows), all used. **Stopped (P16):** the grave stays `Chest` (`in` encloses; `Station` is no
Container, so `placements: [in]` is refused); pomace stays `Receptacle` (a `Lump` cannot `feed` a bed). Kinds made:
`/stuff/thing/sack`, `/stuff/thing/culture-jar` (the stocked commons jar stays its own row), `/trade/farming/thing/sheaf`;
**skipped by D15's rule:** `mixer-bottle` and rubber `mould` (one directory each), `cask` (already the cooper-minted
parent). Decided: moved `Package` rows state their old `primaryKeyword` (D8 — `Package`'s constructor pins *bottle*,
a dead click on every non-bottle package today); coat pegs needed `NPC.dress` to read `getPlaced()` and hang back `from`.

*D6.* Class edits: delete `Sack.ts`; `Vessel` twin = `StagedMixin(VesselBase)`; `Vat` =
`PlacingMixin(…)` outermost, and delete sugar `CuringPot` (its constructor capacity and closure become row
lines) and quarrying `Tub`; delete farming `Rick`; delete Duncan Hall `Footlocker`; `Receptacle`'s docblock
(*an open bulk holder: a bowl, a pan, a bin*).

| rows | → class | lines that change |
|---|---|---|
| milling `flour-sack`, `bran-sack`, `grist-sack` | `Package` | D6 |
| malting `malt-sack`, distribution `malt-sack`, commons `compost-sack`, `soil-sack`, brewing and distilling `spent-grain`, sericulture `frass` | `Package` | none lost; gain a shut lid, `category: sack` by the kind |
| commons `flask-of-vitriol` (drops `bulkMaterial`), fuel `naphtha-flask`, chandlery `lye-flask`, `glycerin-jar`, `soft-soap-jar` | `Package` | — |
| milling `toll-bin` | `Receptacle` | drops `category`; capacity respelled |
| winemaking `pomace` | `Lump` | drops the four bulk keys (a solid cake) |
| commons and dairy `coat-pegs` | `Fitting` | drop `open`; `placements: [from]`; the dairy row's hung coats become `props` with `from:` |
| necropolis `open-plot` | `Station` | `placements: [in]` |
| Duncan Hall `footlocker` | `Chest` | — (D4) |
| farming `rick` (+3 children) | `Vessel` twin | — |
| sugar `curing-pot`, quarrying `bittern-tub` | `Vat` | the pot's capacity and closure stated |

Kinds here: `sack`, `mixer-bottle`, `culture-jar`, `cask`, rubber `mould`, farming `sheaf` (D15).

**Named tests:** `platform/thing/__tests__/Vat.test.ts` *a vat takes a thing on its top*;
`platform/thing/__tests__/Package.test.ts` *a sack starts shut, is counted, carries a grade*; `trade-milling`
(D6); the footlocker restore case (D4); `generic-objects` *a coat hangs from the pegs*; `terminus` *the
grave takes a body in it and has no lid*.
**Proof:** `rows:diff` with the generated allow file: about 26 `(class)` entries with `change:`, the field drops
above, the kinds as `(row)`, and under fold-defaults `open: false` and the census fields the sacks gain.
**Commit:** `refactor(thing): containers — sacks and sealed stock are packages; a vat has a top`.

### W5 — fire and light (B)

**✅ Done afbdedd2d6 · a86010a7a5 · 0838a1273f · 2e961e6239 · a0a1fe474b** (W4 follow-up a171aaa429: the grave is a `Vessel`).
Hob, Fuel (+ the `firewood` kind; every former firewood row and the two minerals seed `dryness: 1`, the no-water
state they lit from), lanterns (+ the `lantern` kind, which also carries the mass, color temperature and details all
ten inherited from the sconce row — and the six that read in the sconce's words restate them, D8), the copper (20 kg
oak, 3 kW, 330 K). Decided: `Campfire` keeps `lit = true` over the cold `Brazier`; `lint:light-sources` (g)/(h) skip
kinds and (h) reads the class's `maxBurnPowerW` literal; charcoal gains a fuel reserve (else *not flammable*).
Surprise: the wiki spoiler snapshot had been stale since W3 (`Brick.clampPosition`).

*D7, D12, D13, D14.* In this order, each a commit:

1. **`Hob`** and the re-seated `Oven`, `Hearth`, `Campfire`, `Train`; `SmeltingFurnace` over the `Firebox`
   twin; delete potash `AshPit` (row → `Firebox`). Rows → `Hearth`: the four of census 4 (the creamery's stays, G3). Rows → `Brazier`: `/world/practicum/brazier` (its three children follow).
   `Oven`'s docblock stops saying *the same composition as Forge*. Proof: allow file of 9 `(class)` entries and
   nothing else (no moved row states a field its new class lacks). ⚠ `heatOutputW`'s default (1500 W) is a
   non-zero number, which `--fold-defaults` never folds: the four hearths' new room heat is
   proved by `Hob.test.ts`, not the diff.
   `feat(fire): Hob — a flued fire you set a pot on; ovens keep the chamber, hearths warm the room`.
2. **`Fuel`** composition, `Turf`/`Bagasse` deleted, rows per D12 (charcoal from `Provision`, cordwood from
   `Crop`, brash from `Good`), the `firewood` kind. `feat(fire): Fuel — charcoal, cordwood and brash burn and do not spoil`.
3. **Light**: `SconceLamp` over `ColdLight`; `Lamp` gains `Adornment`; the ten lanterns (D14); the `lantern`
   kind. `feat(light): lanterns burn oil; a cold light burns nothing`.
4. **The copper** (D13). `feat(laundry): the copper's fire burns fuel`.

**Named tests:** `lib/fire/__tests__/Hob.test.ts` (a pot on a hearth heats; a sealed flammable vessel on a
hob is its fuel; nothing goes in a hearth); `Fuel.rows.test.ts` (D12); `platform/thing/__tests__/Lamp.test.ts`
*a hung lamp lights its place and burns down while hung* and *a lamp out of oil is dark*;
`platform/thing/__tests__/Brazier.test.ts` *a brazier has no seat*; the pack suites of census 3 and 4.
**Gates:** `lint:light-sources` (all ten rooms; clause (g) wants `lit:` on every moved row),
`lint:perishable` (charcoal and cordwood leave it), `lint:instanceable`.

### W6 — goods, parts, tools (B)

**✅ Done 26d8ffb3bd.** `rows:diff` vs the pre-wave dump: 317 allowances, all used (61 `(class)` with `change:`).
D11 held for all forty (no part reached as a tool). Decided: `Part` composes `Assembled` (`lint:bills` 7d refuses a
recipe-made `Durable` without it); the yard places its own anvil row extending smithing's at the commons row's 200 kg
(the lift-gate exemplar); kinds edge-tool, pick, sledge, blade-weapon, bludgeon, firearm — hafted-tool and smithing
`blade` skipped by D15; the anvil and press tests live in `terminus` and the kernel (winemaking has no suite).
⚠ **Stopped (P16):** nothing soils a tool a craft or a manual build uses — `CraftingLogic` ~1116 only *reads* a
tool's cleanliness — so `muddle` leaves the muddler clean; which dirt it leaves is undecided. The muddler is a
`KitchenTool` (soilable, washable, contaminable); the hospitality test proves the wash half only.

*D11, D17, D18.* New `Part.ts`; `Ore` = `SampledMixin(Lump)`; `ScrewPress` (D18); `Muddler` and `Strainer`
extend `KitchenTool`; delete `IdentifiableThing`.

| rows | → class |
|---|---|
| the forty parts (D11) | `Part` |
| smelting `slag` (drops `gradeBand`), farming `marl`, `field-stone`, ranching `bone`; smelting `moulding-sand`, commons `pulp` (from `Thing`) | `Lump` |
| commons `firebrick` | `Brick` |
| apiculture `beeswax-cake`, rubber `rubber-sheet` (from `Thing`) | `Casting` |
| plumbing `lead-sheet` | `MetalCasting` |
| fuel `spent-ash` | `Ash` |
| commons `oakum`, ranching `down` | `TextileStock` |
| forestry `timber` | `Timber` |
| commons `likeness`, apiculture `drawn-comb` (X9) | `Good` |
| hesper `rigging` | `Assembly` |
| the goods yard's anvil (D17) | smithing `Anvil` |
| hospitality `bar-spoon`, `juicer` | `KitchenTool` |
| winemaking `press`, `small-press` | `ScrewPress` (D8, D18) |

After this wave **no made good is on bare `Thing`**: assert it (a list of the ten rows left on the twin,
each a part of a place) in the commit message. Kinds: `edge-tool`, `pick`, `sledge`, `hafted-tool`,
smithing `blade`, the weapon kinds.

**Named tests:** the gather cases (census 5); `platform/thing/__tests__/Part.test.ts` *a head is not a
tool; fitted, the axe is, and keeps the head's edge and name*; `Lump` rows carry no freshness
(`lint:perishable` drops them; a unit case reads `MixinApi.hasFreshness` false); `Casting` *a beeswax cake
melts*; `Brick` *the firebrick has a grade and a green state*; `trade-smithing` *hammer and quench work at
the yard's anvil*; `trade-winemaking` *the press presses*; `trade-hospitality` *a used muddler reads soiled
and washes clean* (⚠ `CraftingLogic` ~1116 soils a `Soilable` tool a craft used; confirm `muddle`'s manual
build reaches that path — if it does not, the soiling call belongs in the build's own tool use, on the
model, and is this wave's work).
**Proof:** allow file: about 60 `(class)` entries, 34 `capabilities` drops, slag's `gradeBand`, `(row)` for the
deleted vial and anvil rows and the new kinds.
**Commit:** `refactor(thing): parts are not tools; raw matter is a Lump; every made good is a Good`.

### W7 — furniture, fixtures, transport, wearables (B)

**✅ Done a9b5fd666e** (W6 follow-up 126237872a: a used kitchen tool is a dirty one — `Tooled.afterUse()`, a
ToolMixin hook the craft's used tools and a manual-build step's instrument take; `KitchenTool` answers with grease, the
only soiling set; `muddle` passes its muddler). `rows:diff`: 3,234 rows, 51 allowances, all used. Decided: the wand kind
lives in arcane-library at `/stuff/thing/wand`; the belt kind states the waist only (the weight belt is ballast); a folded
`FoldingFurniture` offers no placement; the D4 restores capture explicitly (`dropUnit` alone does not). Skipped by D15:
shoulder-bag, the scarf, the diving dress, breastplates/nightshirt, the cursed wand. Probe (drive 16): the far landing
hears the near bell over the `across` exit as a faint directional line — already true under `SignalBell`; the B is the
same-place line. ⚠ The faint line reads *"From the across, …"* (the walk names the source's first-hop exit).

`Furniture` = `…PosturedMixin(SlottedMixin(PlacingMixin(Good)))…`; delete Duncan Hall `Bed` (row →
`Furniture`, D8) ; `Desk extends Fitting`; new `Signboard` (delete `Signpost`, painting `SignBoard`);
`Hazard` (class only; its default is W8's); `RiverHazard extends Hazard`; `SignalBell extends Bell` and
keeps only its `ringSound()` override; the curfew bell and the two ferry bells → `Bell`;
`HaulageRig` = `VehicularMixin(BulkableMixin(Cart))`; campus-farm `handcart` → `Cart`; the gazette's
`screen` is a `Screen` row already (rename) — nothing more; D17's garment, bandage and wand fixes; the
garment, pack, `seat`, `bed` and `wand` kinds.

**Named tests:** `platform/thing/__tests__/Furniture.test.ts` *a cup goes on a stool*, *a folded chair
takes nothing*; the three D4 restore cases; `platform/thing/__tests__/Signboard.test.ts` *a notice is
marked and read*; `platform/thing/__tests__/Bell.test.ts` *a bell rung on a landing is heard across the
water from its direction; a signal bell under water is not placed*; `transport` *a hitched rig still
drives; a handcart hitches and loads*; `trade-diving` *the boots cover the feet, the belt the waist*.
**Proof:** allow file: the `(class)` entries (bed, footlocker is W4's, signs ×3, bells ×3, handcart), the
bandage rows as `(row)`, `slotClaims` on two diving rows, `makerId` on seven wands, the kinds, and for every
row re-parented onto a kind **nothing** (its effective data is unchanged).
**Commit:** `refactor(thing): furniture takes a cup; one Bell, one Signboard, one Cart`.

### W8 — class defaults; a bare Thing is fixed (B)

**✅ Done 5703cfd0a2 · 0465a33363 · cbf854669a · 9c5973d04f** (+ test follow-ups 577696661b, the pack row tests).
W8a: 36 classes' constructor writes → initializers (173 absent → value, generated allow file); `--fix` cut 90 lines,
diff empty. W8b: exactly census 2's 23 flips + the abstract wand kind's two strings (25, generated); `--fix` cut 155
lines, diff empty; the bed and presses keep `false` (the presses now state it). Decided: **not** `Locker` (`CheckRack`
is movable) nor `GlazeTub` `fixedInPlace` (`PaintPot` is movable); **not** `Mould`/`CraftVessel` `interiorBulk` (ceramics
`Cone`, `ClayVessel` hold none) — the subtree, not the class's own rows, is what an initializer reaches; `Feeder` added
(10/10); `Still`'s cast write (invisible to the reader) converted. Surprise: test fixtures used the bare twin as a
portable thing (carrying-fixture `Tool`, ShipWarren's crate) — re-seated on `Good`; GetController's own-trap branch now
reaches only a trap a row unfixes. thing P after W8: 3,362 lines in 350 clusters.

*D9, D10.* W8a then W8b, two commits, `lint:row-repeats --fix` after each (read every comment line the fix
leaves above a cut key). ⚠ Before W8b, re-run the assertion that no made good is on bare `Thing` against
merged master (a sibling build may have added one).

**Named tests:** `Containable.fixed.test.ts` (census 2); `platform/thing/__tests__/Hazard.test.ts` *an
armed trap is not taken; a trap kit is, and sets one*; `trade-shopkeeping` *a counter with no
`staffingPolicy` line serves itself*; `lib/bulk/__tests__` *a receptacle row with no `interiorBulk` line
holds bulk*.
**Proof:** W8a — fold-defaults diff is only *absent → value* on the converted classes (generated allow
file), then the `--fix` commit's diff is **empty** against W8a's dump. W8b — exactly census 2's 23 flips.
**Commits:** `refactor(thing): class defaults are initializers the gate can read` ·
`feat(thing): a bare Thing is fixed in place; counters, receptacles and wands state less`.

### W9 — family kinds finished; arm `thing`

**✅ Done 80af820559 · 3d0502048b** (W8 follow-up 818cfb26cc: a trap you set, you can take back). Re-measured
after W8: thing P 3,362; with D16's fields simulated, 1,054 — over the stop line, so five more kinds that pass
D15's rule (spirit-bottle, riven-timber, floor, paper, glazed-ware; 53 rows) brought it to **994**, armed.
`rows:diff`: the five kinds as `(row)`, nothing else. Decided: a kind may carry a class its rows override (paper,
glazed-ware); `lint:ground` (d) skips an abstract floor kind. ⚠ The margin is thin: the tail is per-row facts
(lid, grade, `interiorBulk`/`fixedInPlace` on split classes) and second axes (fabric, hand) single inheritance cannot share.

*D15, D16.* Re-measure; write D15's final table here; create the remaining kinds and re-parent
(`extends:` + `--fix` per pack; `lint:pack-extends` after each pack). Then `INDIVIDUAL_FIELDS`,
`PASTED_CEILINGS.thing` with its itemized comment, the header's branch list. Tests in
`scripts/__tests__/check-row-repeats.test.ts`: a planted garment row pasting `slotClaims: [torso, arms]`
fails and the line names `/stuff/thing/top`; a row extending the kind does not count; `agent` 68 and
`place` 433 asserted.

**D15's final table** (re-measured after W8: thing P 3,362 lines in 350 clusters; rows extending each kind
counted in the tree). ✅ = exists.

| kind | class | lines | rows · dirs | made |
|---|---|---|---|---|
| `top` · `vest` · `long-coat` · `legwear` · `footwear` · `handwear` · `headwear` | `Garment` | `slotClaims` | 13 · 3 · 2 · 2 · 5 · 3 · 2 | ✅ W7 |
| `belt` · `apron` | `Garment` | `[waist]` + `from` · `[torso, legs]` | 3 · 2 | ✅ W7 |
| `pack` | `Pack` | `[back]` + `from` | 4 | ✅ W7 |
| `edge-tool` · `pick` · `sledge` | `Tool` | capabilities, epoch | 5 · 2 · 2 | ✅ W6 |
| `blade-weapon` · `bludgeon` · `firearm` | `Weapon`/`Launcher` | the hand, `constructionForm` | 6 · 3 · 2 | ✅ W6 |
| `wand` (`/stuff/thing/wand`, arcane-library) | arcana `Wand` | six wand lines | 6 | ✅ W7 |
| `lantern` | `Lamp` | oil, color, details | 10 | ✅ W5 |
| `firewood` | `Fuel` | carbon char, the fuel reserve, `dryness` | 6 | ✅ W5 |
| `sack` · `culture-jar` · farming `sheaf` | `Package` · `Vessel` · as surveyed | `category` | 14 · 4 · 2 | ✅ W4 |
| `seat` · `bed` | `Furniture` | the `sit:1` · `lie:1` slot (+ warmth) | 4 · 3 | ✅ W7 |
| **`/trade/distilling/thing/spirit-bottle`** | `SpiritBottle` | `category: spirit-bottle` | 15 · 2 (Volk in Veshko's yard) | **W9** |
| **`/stuff/thing/riven-timber`** | `Timber` | `constructionForm: riven` | 13 · 3 (carpentry, coopering, forestry) | **W9** |
| **`/stuff/thing/floor`** | `Floor` | the `ground:1` slot | 7 · 5 | **W9** |
| **`/platform/thing/paper`** | `Sheet` (rows keep theirs) | ash char + the fuel reserve | 8 · 3 | **W9** |
| **`/stuff/thing/glazed-ware`** | `CraftVessel` (rows keep theirs) | the lead glaze `coats` (and its pasted comment) | 10 · 5 | **W9** |

Not made, by the rule: `shoulder-bag`, `sheath`, `hafted-tool`, smithing `blade` (one directory, or no
shared line left), `mixer-bottle` and rubber `mould` (one directory), `cask` (already the cooper-minted
parent), the `Kiln` parent and sugar `arch` (their rows share no own line after W5). Not made, by a name or
a dependency: plant pots' slot (farming does not depend on the commons), the pin-tumbler doors (a lock is
not what they are), seasoned wood (`seasonedFraction` crosses riven, sawn, hewn and soap), the knit and
woven fabrics and `hide` (each row already extends its garment kind — single inheritance).
Rows a kind names but that do not extend it, each because extending would change it: the cot (`bed`'s slot
is not its `slots`), the cursed wand (`blessingOdds`, `selfIdentifying`), the diving dress (not a coat),
the sconce (not a lantern), the turning tool (`edge-tool`'s epoch), the smith's hammer (not a sledge),
distribution's malt sack (no commons dependency), the bumbag (`belt`'s `from`), the lanyard (not handwear), the practice dummy (not firewood).

**Proof:** `rows:diff` against W8's dump: only the new kinds as `(row)`.
**Commits:** `refactor(content): thing families — a garment, tool or vessel extends its kind` ·
`feat(lint): arm thing rows`.

### W10 — docs, the drive, the walk, the suite

1. Docs (index files are the sweep's): `templates.md` § *A row states only what is its own* (thing's
   individual fields, the kinds, class defaults are initializers, `thing` armed, the two naming rules
   `Singleton<Base>` / `Kept<Base>`); `lint-family.md`; `thermal.md` and `bulk.md` (the flask; `Package`);
   `fire.md` (`Hob`, `Fuel`'s two wetness states, the copper); `light.md` (`ColdLight`, `Lamp` hung);
   `crafting.md` and `assembly.md` (`Part`, the gather); `spoilage.md` (what left `Provision`);
   `furnishing.md` (`Furniture`, `Chest`, the dorm rows); `hazard.md`; `conveyance.md` (`Cart`);
   `textiles.md` (garment kinds); `content-packs.md` (classes that changed owner); `vocations.md` (the
   lamplighter, one line); row-composition-slate § *What the thing-rows build left* (the ceiling itemized;
   C4's closed firebox on `Oven`; D8's status-quo rows; the sack shape; C5c's unmoved defaults; `gas-bladder` on `Flask` if
   left); api-normalization-slate Part 8 (C6).
2. The blocking drive and the walk (*Test & gate strategy*); append the drive record here.
3. `echo suite > .build-phase`; `lint:family`; the one full `pnpm test`; open the MR. The MR description
   lists the index-file lines the sweep owes (`CLAUDE.md`'s `Chair`/`FoldingChair` example and thing-class
   mentions).

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| a cup on a stool | `put … on` (shipped) | `Placing` on `Furniture` | the row's default `on` placement (confirm `Placing`'s default placements include `on` with no row line; else the `seat`/`bed` kinds state it) | — | `put`'s target `requires` |
| a lantern's oil | `light`, `douse`, `fill … from` (shipped) | `Burner` + `Bulkable` on `Lamp` | D14's lines on each row; the `lantern` kind's `interiorMaterial` | lamp-oil loads by the row's constituent field | `fill` needs a source of lamp oil in reach (the drive hands a cask) |
| a hung lantern lights its place | — | `Adornment` on `Lamp`; the place's `adornments:` slot | unchanged place rows | the fixture light walk (`getFixtureLightSources`) must reconcile a burner (W5 test) | — |
| `hitch` the handcart | `hitch` (transport's) | `Haulable` on `Cart` | the row's class | transport pack loaded with the campus farm | `hitch`'s `requires: HaulableMixin` |
| `hammer` / `quench` at the yard | smithing's verbs | `Anvil`'s `commandContributions` | the yard places smithing's anvil | `terminus` depends on `trade-smithing` | the verbs' own |
| a part fitted | `fit` (shipped) | the whole's `bill` | part rows keep their template paths | — | `fit`'s part match is by template and word |
| a kind's lines | — | — | `extends:` | the kind's pack is a direct dependency (`lint:pack-extends`) | — |
| the kind-naming finding | `lint:row-repeats` | `lint:family` derives it | the tree | — | — |

## Acceptance-criteria coverage

| criterion | waves | proved by |
|---|---|---|
| every thing reads, weighs, holds and works as before, except the B changes | all | `rows:diff` per wave (D2); the pack suites |
| a shop counter serves itself, a bulk vessel holds bulk, without a row saying so | W8 | the two W8 unit tests; drive 1 |
| only a closed flask holds its temperature for hours | W1 | unit; drive 3 |
| an armed trap, a noticeboard and a wall cannot be picked up; a trap kit and every made good can | W6, W8 | drive 10; `Containable.fixed.test.ts`; W6's assertion |
| lanterns burn oil and go dark when empty until refilled; glowcap and battery lights burn nothing; the copper burns fuel and goes cold | W5 | drive 6, 7, 8; `Lamp.test.ts`; `Copper.test.ts` |
| an author adding a garment, tool or vessel writes `extends:` and only what makes it this one | W9 | the re-parented rows are that row; drive 14 |
| an author pasting a family's lines is told which family | W9 | `check-row-repeats.test.ts`; drive 18 |
| no row, code or doc names a retired or old class name | W2–W7, W10 | D3.7's gate per wave; the sweep for index files |
| nothing changes after a restart | W4, W7 | D4's tests; drive 17 |

**Each B, and what proves it** (X7): package, sack → drive 1, 2 · flask → 3 · hearth → 4 · brazier →
`Brazier.test.ts` · fuel → 5, `Fuel.rows.test.ts` · lantern → 6 · copper → 7 · furniture → 9 · dorm desk
fixed → `DormResidence.test.ts` · footlocker lid → D4 test · vat top → `Vat.test.ts` · coat pegs, grave → W4
tests · `Thing` fixed, records → 10 + `Containable.fixed.test.ts` · part → 11 · lump → 12 · brick, casting,
timber → W6 tests · kitchen tool → 13 · anvil → smithing test · garments → 14 · cart → 15 · bell → 16 ·
hazard → 10.

Unmapped: nothing.

## Test & gate strategy

**Unit and pack tests:** named in each wave. **Only the drive can prove:** that renamed and re-homed rows
mint whole things in a booted world, that ten rooms are still lit, that a dorm room and a kept tray come
back from a restart.

**The blocking drive** — `packages/wire/tests/thing-rows.dirty.wire.test.ts` (dirty: it moves the clock
and restarts an owned world; shape and helpers from `place-rows.dirty.wire.test.ts`: `Session`,
`advanceWorldClock`, `restartWorld`, `isOwnedTestWorld`, `declareFile`). A wizard session `wiz` stages; a
player session `p` acts wherever the step says *player*. ⚠ `goto <path>` finds only a **live** place: enter
an unloaded place with `Session.open({ startLocation })`. ⚠ **Log `p` out before every clock jump of an
hour or more and open it again after** (a body awake across long jumps fell asleep in the last drive);
`wiz` reads state across the jump by `eval`. `testharness weather-pin` clear before any light read. *Handed*
means `clone <row> --into me` by `wiz` in a parcel it holds, then `give`.

| step | pace | where / how staged | asserts |
|---|---|---|---|
| 1 a package | instant, player | `p` at the bottling yard's counter (`goods-yards/bottling/thing/stock`): `buy can of cola`; `pour can into glass` (a glass handed); `drink glass` | the three succeed with the can never opened (G1); `look can` reads as a can of cola did (the build records the line before W2 and compares) |
| 2 a sack | instant, staged | handed `/trade/milling/thing/flour-sack` and a bin | `look sack` reads *sealed*; `pour sack into bin` pours with the sack still shut; `eval`: the sack has a census key and the regional census counts it. B2: the pre-W4 sack reads no *sealed* and has no census key |
| 3 only a flask holds heat | short, staged | `wiz` fills `/stuff/thing/vessel/thermos` and a wine bottle with water, stamps both at 360 K, shuts both; `p` logged out; advance 1 hour | flask > 340 K; bottle within 5 K of the room. B2: fails against the pre-W1 build |
| 4 a hearth | instant, staged | **Sugar's `arch`** (verified: a prop of `goods-yards/sugar-house/place/ground/boiling-floor`, an enclosed brick-and-slate room, so its warmth reads; the brine hearths stand on open ground). `Session.open` there; `wiz` stokes and lights the arch. Then `Session.open` at `hearts-delight/creamery/place/floor` | `put pot on arch` succeeds; `put pot in arch` is refused; `eval`: the arch's `getHeatOutputW()` > 0 and the room's heat sources include it. In the creamery: `put pot on hearth` succeeds, the hearth is lit, and the room's temperature is within 2 K of its unlit reading (B2: fails if the row is moved to `Hearth`) |
| 5 fuel | instant, player | a commons `/stuff/thing/Hearth` cloned into a held parcel; handed `dry-log` and `charcoal` | `stoke log into hearth`, `stoke charcoal into hearth` (the shipped fuelling verb; the requirements' *put … on* is its plain-words form), `light hearth`; both burn (`eval` the bed); `look charcoal` has no freshness line |
| 6 a lantern | short, staged | clock to 00:00; `Session.open` at `hearts-delight/silk-house/place/floor`. Later legs: `wiz` sets the lantern's `interiorAmount` to a few millilitres by `eval`; a cask of lamp oil handed | `analyze light` names the lantern; `look lantern`: lit, holds oil; `p` out, advance 1 hour, `p` in: still lit, `interiorAmount` lower. Then staged nearly empty; `p` out, advance 1 hour, `p` in: the lantern is out and `look` reads the room dark. `fill lantern from cask`, `light lantern`: lit, and `analyze light` names it again |
| 7 the laundry copper | short, staged | `Session.open` at `wharfside/lavoir/place/laundry`. Later leg: `wiz` empties its fuel bed by `eval` | the copper is lit and its water is hot (`eval` its temperature; `feel copper`). Bed emptied; `p` out, advance 1 hour, `p` in: not lit, and the water has cooled toward the room. B2: fails against the `copperLit` class, which stays hot with no fuel |
| 8 a cold light | instant, staged | `Session.open` at `rejection/ferrow/winze-foot` | `analyze light` names the glowcap; `eval`: the fixture is not a `Burner` |
| 9 furniture | instant, player | `p` at `/world/lounge/place/bar`: `sit stool`, `stand`, `put cup on stool`; then `Session.open` in a dorm unit (the `admitFor` path `DormResidence.test.ts` uses): `lie bed` | each succeeds |
| 10 fixed in place | instant, player | the terminal hall: `get noticeboard`; `testbed/place/passage`: `get trap`; handed a trap kit: `drop`, `get kit` | refused *fixed in place* ×2; the kit is carried. B2: `get noticeboard` succeeds before W8 (the terminal board states nothing today) |
| 11 a part | instant, staged | handed `/trade/smithing/thing/axe-head` and the felling axe's `helve`: `fit axe-head to helve` | an axe; `eval`: the head alone is not `isTool`; the axe is |
| 12 raw matter | short, staged | handed `field-stone` and `slag`; `p` out; advance 1 day (one call: a day is the bound for a blocking step) | `look` each: no spoilage line; `eval`: no freshness |
| 13 a bar tool | instant, staged | `p` at the lounge bar with a build started: `muddle` (a lime handed), `look muddler`, `wash muddler` (water in reach) | reads soiled, then clean |
| 14 garments | instant, player | handed a `top`-kind shirt and the diving boots: `wear` both, `look me` | the shirt covers torso and arms; the boots the feet |
| 15 a cart | instant, staged | `Session.open` at `eternal/campus-farm/place/yard`: `hitch handcart`, `put sack in handcart` | hitched; loaded |
| 16 a bell | instant, staged | `p` at `estuary/lower-towpath`, a second session at `nesbit-ferry/landing`: `ring bell` | the far session's transcript has the ring with a direction. ⚠ Probe first on today's build whether the far landing hears the near bell at all; if it does not, the step asserts what a `Bell` does where it can be heard and the difference is reported |
| 17 restart | instant, staged | before it, refill and relight the silk house lantern (step 6 leaves it lit); `restartWorld()` | steps 1 and 6's first leg again (lit, holding oil); the dorm bed is there and is lain on; a silk tray's rearing fields equal their pre-restart values (`eval` before and after) |
| 18 the gate | instant, staged | `lint:row-repeats --also <tmp>` with a planted garment row pasting `slotClaims: [torso, arms]` | exits non-zero and names `/stuff/thing/top` |

Every step is `instant` or `short`; none is a span, so no staged twin and no wizard tool is owed. **B2:**
make each check fail once — at least the ones marked, plus step 9 against a
folded chair, step 11 against a `Tool`-class head, step 14 against the pre-fix boots.

**Soak drive:** none. ⚠ **The soak lane is told in the MR description** (R13, R14): census 3's ten
lantern-lit rooms are dark about a night after they load, and census 6's three coppers are cold once their
fuel is gone. An existing soak or blocking drive that reads one of those rooms after a long jump, or washes
hot at a copper, must refill and light first: W5 greps `packages/wire/tests` and `e2e/tests` for each of the
thirteen places and fixes or lists every hit.

**The walk** — `e2e/tests/thing-rows-walk.spec.ts`, once at code-complete: log in; at the lounge bar sit,
set a cup on the stool, read the card; walk into a warming hut and the ropewalk at night and `look` (lit by
their lanterns; the walk's world may be more than a night old, so it refills and lights a lantern it finds
out, which is itself the G2 behavior walked); the diving shop; `get noticeboard` in the terminal; open the inspection card on a lantern
(oil) and on a sack (sealed).

**Suite:** `pnpm test:near` + touched packs' vitest + the wave's named gates at every wave; `lint:family`
and the full `pnpm test` once at code-complete, again at `/finalize`.

## Risks & opens

- **R1 — the ceiling is an estimate** (D16). The itemization is the deliverable; above 1,000, stop.
- **R2 — a shut vessel that was quietly a thermos** (census 1). Maturing vats and casks now track their
  cellar. That is the requirements' rule; a recipe window that only passed because the vessel held its heat
  will show in W1's pack suites. Fix content, never the rule.
- **R3 — mixin order** on `Hearth`, `Campfire`, `Oven` (D7) and `Lamp` (D14).
- **R4 — owner's eye: more things become fixed than the requirements list.** By the rule *a bare `Thing` is
  fixed*: the toilet, the haulage rate board and the two deed desks (subclasses of the twin). And by
  `isFixedInPlace`'s other readers, every newly fixed thing becomes a rope anchor (census 2).
- **R5 — owner's eye: `Fuel`.** Charcoal loses its maker's mark with its spoilage (D12). Sulfur and coal
  carry a moisture state and a grade nothing reads. The `dryness` seeds are new row numbers chosen to
  change nothing.
- **R6 — owner's eye: every screw press offers `press`** (D18), so a recipe that wants a press can be run
  at the cheese press or the tile press.
- **R7 — owner's eye: every vat has a top**, including the retting pit and the bleaching green.
- **R8 — owner's eye: status-quo lines** (D8). The dorm bed and the wine presses stay movable by one row
  line each; the milling sacks stay flexible and cooking's stay blocks; the winemaking pomace cake stays a
  `Receptacle` (a bulk cake `feed` draws from), not a `Lump`. A trap a player arms stays liftable by its setter
  (`armBy` unfixes it); only authored traps are fixed. Say if the merge should win.
- **R9 — owner's eye: lumps become recipe stock** (census 5). Field stone, slag, bone and marl were
  excluded from the gather by `Provision`'s stamp and now are not. Honest (limestone already is), but a
  recipe that takes *any stone* may now take slag.
- **R10 — the sconces** gaining `Wearable` through `ColdLight` (D14): if `wear sconce` is not refused by a
  shipped gate, keep `SconceLamp`'s own composition.
- **R11 — sibling builds.** organism-sleep edits testbed bedding (`/world/testbed/thing/bed`, a `Chair`
  row): W2 renames its class; merge master first and tell build-3 the new name. power-utility (build-1)
  may add rows on `ElectricLight`/`LineAccess` (W8a converts their constructors).
- **R12 — `rows:diff` is blind to arrays and constructors** (D2, D9): the named unit tests are the proof
  there, not a formality.
- **R13 — the soak lane meets dark rooms** (G2, ruled). The warming huts and Hollow Mere's shanties, the
  creamery floor and cellar, the silk house, the Hesper's hold, the ropewalk, the diving shop, the
  colorman's and the lavoir are lit by a lantern that burns about sixteen game hours and then stays out.
  Any drive, soak run or walk that reads one of them after a night finds it dark; a kept tray's rearing and
  a cheese's ripening go on in the dark (neither reads light). The MR description carries census 3 for the
  lane. No stopgap is added.
- **R14 — no hot wash once a copper burns out** (G4, ruled): the lavoir, the bathhouse and the Hinkley
  bathroom. The laundress and the attendant keep working with cold water (`wash` tiers down; it does not
  refuse). The MR description carries census 6.
- **Stop and ask rather than guess:** a `rows:diff` line no file predicts; a pack suite red after W1
  that content cannot honestly fix; a part row a recipe reaches as a tool; the `agent` or `place` count
  moving; a made good on bare `Thing` at W8.

## Deferred seams

- **A lid gate on bulk draws** → bulk.md's open questions (G1 ruled it out of this build: closed means
  sealed).
- **Who keeps the lamps and the copper** → vocations.md (the lamplighter, a real job now); the shipped
  `stokes` brain is the attach point for the copper.
- **A hob as a row's class** (C4) → row-composition-slate: the creamery's closed firebox is an `Oven`
  nothing goes in (G3).
- **A counter kind** for `Stock`'s `discipline`/`serverPositionKeys` → the idea pass.
- **Unmoved unanimous values** (C5c) and **the sack's shape** → row-composition-slate § *What the
  thing-rows build left*.
- **`fixedInPlace`'s three meanings; the gather's `isCrafted` test** → api-normalization-slate Part 8.
- The requirements' own non-goals (hands by body size, underwater sound, fuel's two wetness states,
  affordances as data) leave as the requirements say.

## Critical files

- `docs/requirements/thing-rows-requirements.md`; row-composition-slate §§ *Reuse ledger (thing rows)*,
  *What the thing-rows build left*
- `packages/server/scripts/resolved-rows.ts`, `check-row-repeats.ts`, `pack-roots.ts` (~1178–1395: how a
  default is derived), `check-instanceable-placement.ts` (invariants 1, 11, 12, 17, 18),
  `check-light-sources.ts`, `check-pack-extends.ts`
- `packages/server/src/mud/lib/thermal/Thermal.ts` (~15–30, ~1150–1225); `platform/thing/Flask.ts`
- `lib/spatial/Containable.ts` (~455–480); `platform/idea/cmd/inventory/GetController.ts` (~495–512)
- `lib/fire/Firebox.ts`, `Flued.ts`, `Burner.ts` (`fuelSlot`, `lit`); `platform/thing/Oven.ts`,
  `Hearth.ts`, `Brazier.ts`, `Campfire.ts`, `Lamp.ts`, `Copper.ts`, `WaterFixture.ts` (~150–220)
- `platform/thing/Bottle.ts`, `Sack.ts`, `Vat.ts`, `Chest.ts`, `Tool.ts`, `Chair.ts`, `ScrewPress.ts`,
  `Thing.ts`; `lib/stuff/Thing.ts`, `Good.ts`; `lib/craft/Tool.ts`, `Graded.ts`
- `platform/idea/api/CraftingLogic.ts` (~690–800, ~1110, ~5240); `PersistableLogic.ts` (~1085–1160)
- `packages/content/eternal-university/src/duncan-hall/thing/`, `…/content/…/duncan-hall/unit/room.yaml`
- `packages/content/hearts-delight/content/world/terminus/hearts-delight/creamery/thing/hearth.yaml`,
  `…/silk-house/place/floor.yaml`; `packages/content/generic-objects/content/stuff/thing/fixture/`
- `packages/content/trade-fuel/content/trade/fuel/thing/charcoal.yaml` (the moisture seed)
- `packages/wire/tests/place-rows.dirty.wire.test.ts` (the drive's shape); `e2e/tests/` (a recent walk)
- `git show 6fd56c81c9:docs/plans/place-rows-plan.md` (the precedent plan, with its build notes)

## Drive record

**Blocking drive — 18 / 18 green** (`packages/wire/tests/thing-rows.dirty.wire.test.ts`, owned world on a fresh
database, port 2023; 31/31 incl. B2; restart step stopped in 3.4 s, 152 hosts captured, 0 failed). Two halves are
not drivable as written and are recorded, not faked:

- **1** — `buy "can of cola"` is refused (*isn't for sale*): nothing prices the can (the bottling Stock has
  `prices: {}`; the hand carries cases to the cash-and-carry). The can is handed; it pours shut and is drunk.
- **11** — `fit felling-axe` throws: the Discipline dictionary has **no pack Discipline** (carpentry, mining,
  textiles all absent from `DisciplineCatalogue`) on a fresh boot and after a restart, so every recipe naming one
  fails (*went-wrong*). Not this build's (no build file in its path); reported. The part half is driven: the head
  is not `isTool`; a felling axe is.

What each step found: 2 sealed, pours shut, census key ✓ · 3 flask 357.5 K, bottle 274.3 K = its ambient ·
4 the arch warms its room, nothing goes *in* it; the creamery firebox heats no room · 5 oak and charcoal burn,
no spoilage line · **6 found the defect below** (0.4982 → 0.4663 L over the hour after the fix; staged at 1.25 mL
it goes out, the loft reads dark, filled and lit it is lit) · 7 out after the hour, 329.44 K an hour later —
⚠ owner's eye: 300 kg of copper loses ~0.6 K/h, so "cold" is days · 8 the winze foot is *barely enough to move by*
from the glowcap (dim, never dark), not a burner · 9 stool sit + cup; Katie's lease, `lie bed` · 10 noticeboard and
armed trap *fixed in place*, kit carried · 12 no freshness · 13 *a little greasy*, washed clean with soap ·
14 shirt in torso+arms, boots on the feet (⚠ the lead boots' dressing step runs 508 real s — diving's, not ours) ·
15 sack in, hitched · 16 *"From the across, a faint bell."* at the far landing and the ring beside it ·
17 can, lit lantern with oil, dorm bed lain on, tray rearing equal · 18 names `/stuff/thing/top`.

**Fixes:** `fix(fire)` bf27835626 — **a hung lantern never burned in play**: every light read holds the world still
and a fixture is outside `getContents()`, so nothing reconciled it and G2's lanterns could not go dark. The
presence-gated fire tick now reconciles every lit burner, standing or hung (`Lamp.test.ts`, red without it).
The dairy drives (blocking + soak) refill and light the creamery lantern before the curd read.

**Findings for the owner / soak lane (not fixed):** the 4 h gap rule means an unwatched lantern never drains
across a long jump (R13's "dark about a night after they load" holds only while someone is there); a lantern's
tail is exponential (τ ≈ 8 h below 0.2 kg), so out is ~2 days, dim well before; `lint:wire-content` ceiling 122 →
123 for this drive (test-only ratchet). A sibling's probe world took port 2013 mid-run once; the green run is on 2023.

**B2** (`THING_ROWS_B2=1`, each red as it must be): 3 the bottle (274 K) · 4 the arch (warms its room) · 7 a
fueled copper · 9 a folded camp chair · 10 the noticeboard staged unfixed (picked up) · 11 a `Tool`-class axe ·
14 the shirt · 18 the same garment extending its kind passes the gate.

**Walk record — 4 / 5 stations green** (`e2e/tests/thing-rows-walk.spec.ts`, port 2023 + vite 5183, database
`saxonberg_build2`, one run after the fix): the bar stool seats you and takes a cup (its card names the mug) ·
the Hollow Mere warming shanty at night, lit, its lantern's card *burning lamp-oil* · the dive shop at night, lit,
its lantern's card *holds … oil* · the terminal noticeboard *fixed in place* · a flour sack's card *sealed*. No
lantern was found out, so the refill leg ran only against the dive shop in the probe below.
**Fix:** `fix(command)` — **a hung lantern afforded nothing**: a fixture is outside `getContents()`, so the peers
walk never offered its verbs, and the dive shop's lantern (no other burner in the room) answered `light lantern`
and `douse lantern` with *I don't understand* — once it burned out (G2) it could never be lit again. The shanty
and the silk house only worked because their brazier and hearth lent the verb. The room's fixtures now contribute
`peers` to whoever stands in it (not across an exit); `Lamp.test.ts`, red without it; re-probed live: douse, light.
**Findings (not fixed):** ⚠ **the ropewalk is not a lantern-lit room** — 300 m of open walk (cordage D28), its
lantern burning with 0.49 L in it and the walk *pitch dark* at night, as it was before the build (a 400-intensity
sconce then, 667 now); census 3 and R13 should drop it. The walk marks it an expected failure. A fixture hung
while you stand there lends its verbs only after you next move. `purge-test-characters` skips on this database
(*Pipeline can only have no collection…*), so the walk's characters were not purged.

