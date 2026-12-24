# Sanitation — implementation plan

Executes [sanitation-requirements](../requirements/sanitation-requirements.md) at `530851196e` (the tall, general
scope with the planner's seventeen gaps ruled: 49 blocking-drive steps, 5 soak spans). **Kind:** feature. **Lead end:** kernel; first consumer the Pantera's
Box Lounge (the restroom level, the reclaimer, Stew and the cleaner seat), second the Terminus test fixtures draining
to the shipped Wharfside outfall. Every body gains an output on its metabolism and one verb empties it into a sink.
Around that, six general patterns are built in their general shape with the restroom as the only content on them: a
commons whose dirt remembers who left it, a venue's norms as data, a one-person enclosure, a drop-in room
behind a door, an amenity answer per place, and upkeep labor. Seven tropes in `morality-commons` read three new beats.
Bugs #364 and #317 ride along.

The owner ruled every gap the first two drafts raised (requirements, surface decisions 18–26). The one item this revision
found — the requirements named `take`, which is not a verb — is corrected in the requirements to the shipped `get`.

## Grounding

Verified this cycle by opening the files, or by a read-only survey whose load-bearing claims were then re-opened.
`S/` = `packages/server/src/mud/`, `C/` = `packages/content/`.

### What the requirements lean on that does not exist

- **An hourly seat writes nothing on the contract ledger**, and a seat carries no duty a shift is judged by.
  `keep` / `break` come only from gigs (`ContractEvent.occurrences()`, `S/lib/employment/ContractEvent.ts:108-127`);
  `clock on` / `clock off` (`EmploymentLogic.ts:3352-3359`) write no contract, transcript or narrative row. Shift
  rows there would close the three shipped promise tropes on every shift, whose digests the Standing Act pins
  (`C/compact-law/content/law/standing-act.yaml:256-260`). So the job trope is judged from a shift's own tally at `clock off` (D21).
- **No NPC stands down for a player.** Openings are `headcount − holders`, derived (employment.md:739); the only
  fallback is `coveredBy: 'proprietor'`.
- **Wages settle on the Business's own house account** (`getAccountPath()`); the lounge's one Business is "Dave's
  Bar" (`C/panterasbox-lounge/content/world/lounge/idea/business.yaml`, appointing authority Dave; the bartender's
  `wageRate` is 1). The cleaner is a position on it.
- **`take` is not a verb.** The shipped word is `get` (`C/platform/content/platform/cmd/inventory/get.yaml`, `verbs:
  [get]`; "To take something out of a container … name" it with `from`); no view anywhere lists `take`, and
  `lint:one-word` forbids a synonym. A container vetoes a removal by `canRemoveContainable(thing)`
  (`S/lib/spatial/Container.ts:319`).
- **A trope has one telling** (`Trope.telling: TropeTelling | null`, `S/lib/narrative/Trope.ts:71`), written in the
  third person over role names in every shipped row (`"{{ giver }} gave {{ receiver }} something…"`).
- **The bar's par orders are carried by a job.** Each `parLine` names a `supplier` Business and an `exemplar` row
  (the grocer, the greengrocer); `restocks` posts the carriage bounty (`restocks.ts:443`). Market Street's shops
  stock by `stockLines` on a counter (`C/eternal-city/content/world/eternal-city/{merchant,grocer,greengrocer,
  restaurant-supply}/thing/*-counter.yaml`).
- **The trope matcher has no venue.** A trope step's `where:` matches the occurrence's `params` only
  (`TropeCatalogue.ts:70-81`); `occ.where` reaches the chronicle and nothing else. No place carries a norm; house
  rules are prose `law` documents no code reads (`C/panterasbox-lounge/content/law/house-rules.yaml`).
- **Nothing traces an illness.** A pathogen load is `Record<organism, number>` with no source
  (`S/lib/material/Contaminable.ts:203`); the payload's `maker` (`S/lib/craft/Crafted.ts:48`) is who made the batch,
  and `noteMealAccountability` (`Metabolic.ts:1888`) writes a `harm` row against the maker at exposure.
- **Only the harm ledger keeps witnesses** (`AccountabilityLogic.witnessesOf`, `:28-51`); every other source passes
  `[]`. Its `kind` is a closed union of seven, each needing a person victim.
- **The matcher's Extra guard covers trait writes only** (`NarrativeLogic.ts:246-250`); regard and the telling still
  land on an Extra.
- **Bare `wash` spends no soap.** The cleanser arg has no default (`cmd/crafting/wash.yaml`); soap is used when named.
  The shipped lines are "You step to … to wash your hands…" and "You scrub your hands clean under the water."
  (`WashController.ts:127,145`).
- **No paper roll, holder, dish or dispenser exists** in any pack; soap is trade-chandlery's `soap-bar`. The bar's 45
  `parLines` have no soap or paper line. No brain sweeps or walks a round (`patrols` exists, 53 lines, unused by any
  row; `restocks` works in its own room through `forceCommand`).
- **`WaterStore` has no add method**; water returns to it by a pour into its bulk slot
  (`S/platform/thing/WaterStore.ts`, header). **`WaterFixture` is not `Soilable`**, so `wash basin` has no target.
- **`PipeRun` does not wear by use** (frost only); a repair's discipline is derived from the recipe that made the part
  (`crafting.md:1436-1444`), never a field.
- **No lost-and-found exists.** `Locker` (`S/platform/thing/Locker.ts:25`, `HeldGoodsMixin`) holds goods for an owner
  with `checkIn(good, holder, { ticket: false })`; `rack reclaim` returns them on the chattel owner-stamp. A garment
  is chattel (`Good` composes `ChattelMixin`).
- **Pilot** is a lambret (keyword `cat`), cast by no room (`agent/pilot.yaml`); `KeptAnimal` has no housetraining.
- **Stew** is designed in daves-bar-slate `:693-768` (a Cast, `Constructa sapiens`, traits, no socializing); no row
  exists. `ConstructedPerson` (`S/platform/idea/species/ConstructedPerson.ts`) composes no `Fauna`.
- **A dropped body stays where it stands** (`Avatar.onLinkdead`, `S/lib/character/Avatar.ts:2044-2113`: `leaveShifts`,
  then `parked` returns early, then the drop grace). The one show-out precedent is `TpaBooth.showOut`
  (`C/tpa/src/thing/TpaBooth.ts:203-228`: `traverseWithDefault(occupant, out)`, else a teleport).

### The body

- **`MetabolicMixin`** (`S/lib/metabolism/Metabolic.ts:583`) on every `Creature` (`S/lib/creature/Creature.ts:170-260`;
  `HygieneMixin` outermost, `SleepRegulationMixin(ExertingMixin(ThermalRegulationMixin(… EatingMixin(MetabolicMixin(
  SoilableMixin(VitalsMixin(…`). `reconcileMetabolism()` (`:727`) no-ops out of story, held still and with no clock;
  re-stamps while linkdead or not living; batches under 60 game seconds; then `integrateSlice` per game minute
  (`:850`), `reconcileCascade(elapsed)`, `sweatTheNight()` and the hook `onMetabolismReconciled()` (`:838`).
  `integrateSlice`, `absorbDigestion`, `basalDrain`, `routeIntake`, `thermalMultiplier` are `protected` with no
  production override anywhere.
- **Intake.** `routeIntake` (`:1715`) adds `yieldPerLitre × litres` per nutrient TAG (`NUTRIENT_ROUTING`, `:385`: water
  120/L → `hydration`). `caffeine` is a tag on coffee and tea with no route, so it is dropped; a null-reserve route is
  a supported shape (`:1134`). Alcohol is a toxin pool in grams. A food row carries `nutrientAmounts` (mg per
  serving) and `servingKg` (`S/lib/material/Edibility.ts:108,125`); `BlendLabel.amountsOf(payload, blend, hostKg)`
  returns mg for a mass. 101 rows author amounts. No prune row exists.
- **Hydration** drains 0.15 %/min × mass/70 × `thermalMultiplier()` (`basalDrain`, `:1263`); 120 points is a liter.
  Condition rows drain it by `signature: { kind: reserve, reserve: hydration, pctPerHour }`, applied at
  `S/lib/vitals/Vitals.ts:4038`.
- **`vomit`**: view `C/platform/content/platform/cmd/bulk/vomit.yaml` (`category: bulk`), controller
  `S/platform/idea/cmd/bulk/VomitController.ts`, afforded by `MetabolicMixin.commandContributions.self`.
  ⚠ `Vitals.relieve(record)` is already a method (it lifts a condition).
- **The felt ladder.** `FeltLadder` (`S/lib/creature/FeltLadder.ts`); `ExertingMixin.bodyState()` / `noteBodyState()`
  (`S/lib/exertion/Exerting.ts:449,470`); `Creature.bodyWords()` (`Creature.ts:460`) is all the client renders
  (`packages/client/src/components/frame/Shelf.tsx:357-365`, `words.join(" · ")`).
- **The mind.** `MIND_FEEDS` (`S/lib/mind/MindFeed.ts:16`); `MindMixin.setMind` validates a row's words
  (`S/lib/species/Mind.ts:67`); `Animal`'s initializer lists six (`S/platform/idea/species/Animal.ts:20`);
  `kind/hominid.yaml:27` seven; `EquanimityMixin.mindThrottle()` (`S/lib/mind/Equanimity.ts:435`). ⚠ The mind owns
  dials named `mind.relief*` (a drink's relief).
- **Species capabilities are composition** (`S/lib/species/Sleep.ts`: "Composing it IS 'it sleeps'"). `Animal`
  (→ `Person`, `Domesticate`, `AquaticAnimal`) extends `Fauna`; `Insect` extends `Fauna`; `Spirit`,
  `ConstructedPerson`, `Plant`, `Fungus` do not.
- **Sleep and absence.** `WakeCause` (`Vitals.ts:334`) has seven members, no need. `Character.sleepThroughAbsence`
  (`S/lib/character/Character.ts:407-450`) bills one night of slices and shifts the rest; a quantity riding
  `integrateSlice` gets every freeze for free. `settleTheFloor`, `drainFallow`, `NPC.refreshBody`
  (`S/lib/npc/NPC.ts:216`) touch named reserves only.
- **NPC needs.** `S/lib/behavior/fends.ts` (one brain, on `C/generic-objects/content/stuff/agent/person.yaml:34`);
  `NPC.ts:86` `Discomfort = 'cold' | 'thirst' | 'hunger' | 'sleep'`; `seeTo` → `answerFor` → `goToAnswer`
  (teleport, `{ errand: true }`) and `returnFromFending()`. A clock jump runs no brain (behavior.md:705).

### Dirt, hands, washing

- `SoilableMixin.soil(kind, amount, by?, site?)` (`S/lib/cleanliness/Soilable.ts:392`) keeps `by` for blood only
  (`stains`). On a `Contaminable` host it seeds the dirt row's `contaminates`. Hosts: `Lamp`, `Furniture`, `Rug`,
  `Window`, `Bandage`, `CraftVessel`, `Vat`, `Cloth`, `Floor`, `Garment`, `Creature`, `KitchenTool`, and four pack
  classes. Dirt rows: `C/platform/content/dirt/*.yaml` (ten), `DirtKinds` (`S/lib/cleanliness/DirtKind.ts:68`).
- `Hygiene.soilBodyPart(part, kind, amount, by, 'inner')` (`S/lib/cleanliness/Hygiene.ts:307`); `soilFrom(…
  where: 'floor')` (`:233`) silently no-ops with no floor; `handCleanliness()` (`:164`); `washHands(spec?)`.
  `handCleanliness()` is read by `CraftingLogic.kitInoculum` (`S/platform/idea/api/CraftingLogic.ts:1116-1138`,
  generic `KITCHEN_FLORA`), treatment (`Vitals.ts:860`) and the tap (`Producing.ts:1370`). `serve` is `mix` handed
  over, so a served drink passes `kitInoculum`.
- `wash`: target `requires: SoilableMixin`; water defaults to `~reachable:[mixin.WaterDrawableMixin]`; `--hard`.
  The washer's only record is `creditDeed({ discipline: 'domestic-services' })` (`WashController.ts:139`).
  `CleanserUse.spend` takes mass off the soap. `Condition.cleanHolds(subject)`
  (`S/lib/employment/Condition.ts:259`) already answers "is this place clean" for a gig's `clean` clause.

### Fixtures, water, mana, wear

- The toilet row is `class: /platform/thing/Thing`; `S/platform/__tests__/room-archetypes.test.ts:258-273` asserts it
  does nothing. The basin is a `WaterFixture` row (`fixture/water-fixture/basin.yaml`).
- Taps: `WaterFixture` (`S/platform/thing/WaterFixture.ts:156`) resolves premises → `ParcelApi.waterOf` →
  `StuffApi.singleton` → `supply.drawL` (`WaterSupply`, `S/lib/supply/SupplyState.ts:168`, with `serves(path)`).
  The supply citation is a title claim's `waterSource:` (`ParcelRecord.waterSource`,
  `S/lib/parcel/ParcelRecord.ts:336`; `PackLogic.ts:540,3575`). Nothing cites a drain.
- A disposal `Conduit` (`C/water/src/thing/Conduit.ts:135`) has no load intake: `dischargeLoad()` (`:390`) returns
  its row's constant; `WatercourseCatalogue.worldScan` (~`:1314`) is the one caller, with an offline row adapter at
  `:2378`. Contamination is recomputed on read.
- Bulk: one material per slot; closure by material tag; `BulkableApi.transfer` / `drip`. `Midden` holds compost and
  refuses other pours. The pail is `stuff/thing/vessel/pail.yaml` (10 L `CraftVessel`); no chamber pot or cup row in
  generic-objects.
- `ManaPoweredMixin` (`C/arcana/src/lib/ManaPowered.ts:159`): `mainsRef`, `canDraw` / `draw(tau)`, `supplyState()`.
  The lounge's main is `/world/lounge/thing/mana-main`; its cistern `/world/lounge/thing/cistern` stands in the
  office. Heat is delivered at η 0.85, `k = 1 kJ/τ` (`docs/arcane-science.md:470-480`).
- `DurableMixin` (`S/lib/material/Durable.ts`): `wear(amount?)`, `isBroken()` (≤ 0.1), `WEAR_PER_USE` 0.01.
  `repair` (`cmd/crafting/repair.yaml`, `RepairController`, `CraftingApi.repair`) needs `DurableMixin` and a kit in
  reach. trade-plumbing ships `Discipline/plumbing.yaml`, `recipes/lead-pipe.yaml` (`discipline: plumbing`), the
  firepot.

### Doors, zones, enclosures, the lounge

- `DeferredDestinationExit` (`S/lib/boundary/DeferredDestinationExit.ts:56`, `computeDestination()`); row-authored
  `exits:` resolve `destination` eagerly (`Exitable.applyExits`, ~`:792`), so every shipped subclass is installed by
  code. `ZoneMintingMixin` (`S/lib/place/ZoneMinting.ts:57-71`), `CirculationWarren.admit` / `standUpHolding` /
  `wireHubExit` / `sleepHolding` (`S/lib/place/CirculationWarren.ts:337,687`).
- An exit's kind is its template path; `go <word>` scores keywords; `out` is the exit whose direction is `out`; a
  non-cardinal direction is refused inside one zone (`S/lib/place/Location.ts:133-171`).
- The booth chassis is `SingletonMixin(FixtureMixin(SealableMixin(ExitableVessel)))` in the tpa pack
  (`TpaBooth.ts:83`), occupancy in its own `canEnter` (`:152`), *occupied* a literal (`:65`), no self lines.
- `Zone.lookupField` / `lookupAncestorField` (`S/lib/zone/Zone.ts:151,183`); names declared in `fieldMeta` (gate
  `SpatialZone.authoredFields.test.ts`). No `isIndoors`; `roofDefaults()` roofs `Room` / `Hall`.
- `LoungeWarren.wireHostFixtures` (`S/world/lounge/idea/LoungeWarren.ts:254`) wires the host's one way north by code.
- A place is kept by its class (`PersistentRoom` …); `holder_snapshots`, `contract_events`,
  `accountability_events`, `chronicles` are all `reset: wipe`.

### Narrative

- `S/lib/narrative/Beat.ts`: `BEAT_VOCABULARY_VERSION = 2` (`:27`), `DETECTED_BEATS` (`:38-116`, fifteen),
  `BeatOccurrence` (`:134`: `beat, roles, params, witnesses, actId, causeId, at, where, durable`), `BeatSource`
  (`:160`). Pinned by `S/lib/narrative/__tests__/Beat.test.ts:12-31`. The last bump (`resolve`, commit `6d7822f1a3`)
  touched `Beat.ts`, its test, the source row class, `NarrativeLogic.ts`, `roster.test.ts`, `check-tropes.ts`, a
  trope row and docs.
- A durable beat enters only as its saved row: `Document.save` → `afterSave()` → `NarrativeApi.recorded(row)`, which
  re-reads the stored copy (`NarrativeLogic.ts:343-360`). Six sources. Look-back is a switch per beat
  (`lookBackRows`, `:106-143`) and a set (`TropeCatalogue.ts:23`).
- A trope row: `cast`, `plot`, `writes` (trait · regard to a role or `witnesses` · renown), `telling`, `repeat`
  (`S/lib/narrative/Trope.ts`). `morality-commons` ships 21 tropes and three asserted beats; root `/morality`.
  The 19 trait axes include `diligence`, `compassion`, `generosity`, `patience`, `fairness`
  (`S/lib/trait/Disposition.ts:68-93`).
- Gates: `lint:tropes` (`scripts/check-tropes.ts`: rows parse, asserts name shipped beats, nothing depends on the
  roster, every Standing Act Schedule C pin is its trope's digest), `lint:characterization` (trait and renown writes
  outside the matcher at 0, regard at 2, non-durable seats at 3).

### Staff

- `PositionData` (`S/lib/employment/Position.ts:103-333`): `wageRate`, `headcount`, `fulfills`, `duties:
  DutySpec[]` (a `BehaviorSpec` with `while: 'shift' | 'held'`), `coveredBy`, `hiring: 'reviewed' | 'on-the-spot' |
  'members'`. Duties are lent to an NPC holder (`NPC.reconcileSeats` → `Behaved.lendBehaviors`). `ParLine`
  (`S/lib/employment/ParLine.ts`): `{ category, level, unit, supplier?, exemplar? }`, on-hand derived by
  `stockSheetFor`.
- The bathhouse attendant (`C/test-fixtures/content/world/terminus/city/market/bathhouse/idea/business.yaml`):
  `{ key: attendant, hiring: on-the-spot, wageRate: 3, headcount: 1, fulfills: [personal-services] }`, a roster
  slot, and no work brain.
- `BrainMoves.goTo(place)` (`S/lib/behavior/BrainMoves.ts:79`) walks a planned route.

### Gates and tools

`scripts/pack-roots.ts`: `templateRows()`, `effectiveRow()`, `ratchet()` (`:486`).
`scripts/check-location-graph.ts`: `LOCATION_ROOTS` (`:82`), `zoneOf(path)` (`:165`). Staging:
`TestHarnessApi.stage(path, method, args)`, `testharness` subcommands (`pool`, `afflict`, `species`, `soil`, `mind`,
`air-pin`, `setting`), wire helpers `advanceWorldClock`, `nourish`, `restartWorld` (`packages/wire/src/harness/world.ts`).

## ⭐⭐ New substrate

The slate's ledger covers the body and its sinks. The commons, the norms, the beats, the seat, supplies and wear have
no ledger row; their reuse is argued here against requirements § *What already exists*.

| # | piece | where | ledger row, or genuinely new |
|---|---|---|---|
| N1 | `EliminationMixin` | `S/lib/metabolism/Elimination.ts`, on `Creature` | ledger *waste from intake* (**extend**); a mixin by P21; no second clock |
| N2 | `WasteMixin` (species capability) | `S/lib/species/Waste.ts`, composed by `Animal` | ledger *a species' habit* (**generalize** `SleepMixin`'s shape) |
| N3 | `WasteSink` protocol + `WasteLoad` value | `S/lib/supply/WasteSink.ts` | ledger *the flush and the drain* (**extend**): `WaterSupply` reversed; implementers `Conduit`, `Reclaimer`, `Midden` |
| N4 | `Toilet` | `S/platform/thing/Toilet.ts` | genuinely new class (searched `platform/thing`: no bowl on a drain) |
| N5 | `SuppliedMixin` | `S/lib/supply/Supplied.ts` | a pure move out of `WaterFixture` |
| N6 | `Basin` | `S/platform/thing/Basin.ts` = `SoilableMixin(WaterFixture)` | genuinely new, thin: the sheet's `wash basin` needs a soilable basin |
| N7 | `Booth` ~~+ `Vacating` protocol~~ | `S/platform/thing/Booth.ts`, ~~`S/lib/boundary/Vacating.ts`~~ | ledger *the stall* (**generalize**): the tpa chassis, moved to the kernel; ~~and its show-out~~ — the show-out stays the TPA booth's own, private (D140) |
| N8 | `Stall` | `C/generic-objects/src/thing/Stall.ts` = `LockableMixin(Booth)` | pattern 3; the TPA booth stays on `Booth`, unlocked (surface decision 16) |
| N9 | `DropInDoor`, `DropInWarren`, `DropInRoom` | `C/generic-objects/src/{idea,place}/` | pattern 4 on shipped `DeferredDestinationExit`, `CirculationWarren`, `ZoneMintingMixin` |
| N10 | `Amenity` vocabulary + `AmenityAnswer` value | `S/lib/place/Amenity.ts` | pattern 5, genuinely new (searched `lib/place`, `lib/zone`: no per-need place answer) |
| N11 | ~~`UpkeepEvent` + collection `upkeep_events`~~ | — | **dropped at the owner's request, 2026-12-21** (requirements, surface decision 27): no per-use persistence. Its job is done by three pieces of state that already have homes: `leftBy` on `SoilableMixin`'s deposit state, a transient shift tally on `EmployedMixin`, and `carriedFrom` on an infection |
| N12 | beats `soil`, `tidy`, `trace` (`durable: false`); `BEAT_VOCABULARY_VERSION` 3; four new seats on `NarrativeApi.occurred` | `S/lib/narrative/Beat.ts`, `S/api/narrative.ts` (`NON_DURABLE_SEATS`) | the versioned bump the requirements order; the beats enter by the shipped non-durable door |
| N13 | `Reclaimer` | `C/arcana/src/thing/Reclaimer.ts` | ledger *the reclaimer* (reuse `ManaPowered`) |
| N14 | brain `tidies` | `S/lib/behavior/tidies.ts` | genuinely new brain (searched `lib/behavior`: `restocks` stays in one room, `patrols` only walks, nothing cleans) |
| N15 | `lint:restrooms` | `packages/server/scripts/check-restrooms.ts` | genuinely new gate on `ratchet()` |
| N16 | rows | content | reasons; dirt `urine` · `feces`; bulk `urine` · `waste`; exit kind `restroom-door`; drop-in zone, room, warren; stall, toilet, basin, chamber pot, cup, paper roll, paper holder, soap dish, lost-and-found box, reclaimer; Stew; the cleaner position; two par lines; a Market Street shop's two stock lines and exemplars; nine trope rows for the seven tropes; a prune row; a water-closet recipe |
| N17 | ~~a telling per role~~ | — | **dropped**: the tellings are third person over role names (requirements), one line serves every reader, as in the shipped roster |

No new Api, no logic singleton, no new collection, no new folder under `lib/`, no new event. One new static
(`ParcelApi.wasteOf`).

### P10–P13 and P17, per item

| item | P10 | P11 | P12 | P13 |
|---|---|---|---|---|
| N1 | n/a: body state | the body hands one `WasteLoad` to its sink | `excrete`, since `relieve` is `Vitals`' | "what a digesting body puts out", beside `Metabolic`; not `Avatar` or `Character` |
| N2 | n/a | n/a | `SleepMixin`'s twin | the species |
| N3 | n/a | the sink decides in `takeWaste` | not `discharge`, not `takeRefuse` | the sink |
| N4, N6 | n/a | n/a | n/a | "a bowl on a drain"; "a basin that gets dirty" |
| N5 | n/a | n/a | same members, moved | "on its premises' supply" |
| N7, N8 | n/a | `canEnter` decides; `vacate` is one call for a booth and a drop-in | replaces the pack chassis | "a one-person enclosure" |
| N9 | the warren's plan is row data | `computeDestination` decides | not a second `DormDoor` | "a way whose far side is minted per door" |
| N10 | the vocabulary is the engine's own list of bodily needs a place can answer, read by code by name; one word today. A second word needs a body that asks for it, which is code | `Location.amenityAnswer(word)` is one call | n/a | the place |
| `leftBy` (was N11) | state on a surface, not metadata | n/a | `soil`'s shipped `by` argument, now kept; no second writer | "dirt by kind, per site": who left a deposit is a fact about that deposit |
| N12 | n/a | n/a | none of the fifteen says "left a place dirty", "cleaned another's dirt" or "an illness found its source" | `Beat.ts` |
| N13 | n/a | as N3 | n/a | the working |
| N14 | its route and stock are config | acts through each object's own method | not `restocks` (one room, a stock sheet) and not `patrols` (no work) | a brain |

P17: no new event or broadcast. ~~The drop calls the body's own container (`Vacating.vacate`).~~ (D140: a drop does nothing special.) The three beats enter
by `NarrativeApi.occurred`, which is not a broadcast: it hands the occurrence to the matcher, and the matcher writes
only to the people the occurrence names. Each is raised by the one object whose state holds both people (D17).

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | signature | gate | note |
|---|---|---|---|
| `ParcelApi.wasteOf` | `(path: string): { sink: string; parcel: ParcelRecord \| null }` | the gate `waterOf` carries, copied (`S/api/parcel.ts:182`) | the twin of `waterOf` / `powerOf` |
| `NarrativeApi.occurred` (shipped) | unchanged | `NON_DURABLE_SEATS` gains `FromMixin('SoilableMixin')`, `FromMixin('HygieneMixin')`, `FromMixin('EmployedMixin')`, `FromMixin('VitalsMixin')`: three seats become seven. Caller audit in D17: each new seat is the mixin whose own state is the beat's evidence, and none is a controller or an Api | no new static |

### Mixin methods

**`EliminationMixin`** (host `Creature`):

| member | what |
|---|---|
| `producesWaste()` | species has `WasteMixin`, the body is living, the app switch is on |
| `urgeBand()` | `none · could · need · now`; a cramping gut reads `now` |
| `excretionPlanFor(request)` | the decision: what is due, which sink, an `ActPlan` or `{ ok: false, reason, facts }` |
| `excrete(plan)` | empties; hands the load to the sink; spends paper; soils the hands; returns `ExcretionDone` (`urine`, `flushed`, `paper`) |
| `loseControl()` | the limit |
| `emptyUnseen()` | an off-stage return, a housetrained animal, a staged feed: stocks to zero, no deposit |
| five `set…` restore doors | invariants on the setter |
| `protected` overrides with `super` | `integrateSlice`, `absorbDigestion`, `basalDrain`, `routeIntake`, `vomit`, `onMetabolismReconciled`, `drainReserveByEffect` |
| `protected holdsIt()` | false; `Character` overrides true; `KeptAnimal` answers its `housetrained` |

**Members added to shipped hosts:**

| host | member | reason |
|---|---|---|
| `VitalsMixin` | `protected drainReserveByEffect(effect, pct)`; `WakeCause` gains `'need'`; the affliction record gains `carriedFrom?` | the one place a condition's drain lands; where a traced illness keeps its source |
| `SoilableMixin` | `soil(kind, amount, by?, site?, carrying?: CarriedLoads)`; `carriedLoadsAt(site)`; persisted `carried`; `washSite` / `removeSoil` / `sweepUp` take the cleaner as `by?` | a deposit that carries a live load and who it came from (the `stains` precedent); the cleaner is known to the act that cleans |
| `HygieneMixin` | `handInoculum(): CarriedLoads` | what a hand passes on, with its source |
| `ExertingMixin` | `BodyState.relief?`, a third ladder | ledger *the urge, felt in words* |
| `EquanimityMixin` | one branch in `mindThrottle()` | the feed |
| `lib/place/Location` | authored `amenities`, `norms`; `amenityAnswer(word)`; `normFor(dimension)`; `premisesPath()`; `commonsState()` | patterns 5, 2, 1: the place answers |
| the zone class that declares authored fields | authored `amenities`, `norms` | inherited |
| ~~`lib/boundary/Exit`~~ | ~~authored `amenity`~~ — moved to the place's `amenities: { restroom: { via } }` (D139) | the door's kind says what it leads to without loading the far side |
| `PositionData` | `keeps?: string[]` (places the seat keeps to their norm) | pattern 6: what a shift is judged by, as data beside `fulfills` |
| `EmployedMixin` | a transient shift tally (runtime only, never persisted) and `judgeShift()`, called at `clock off` and at an NPC's shift end | *Just Doing the Job* / *Letting It Go*; the contract ledger is untouched |
| `HeldGoodsMixin` (the `Locker`) | `canRemoveContainable` refuses anyone but the held good's owner, with the reason `not-yours` | the lost-and-found box lets only its owner take a thing |
| `KeptAnimal` | authored `housetrained` | Pilot |
| `NPC` | `Discomfort` gains `'relief'`; `answerFor('relief')` | ledger *an NPC's restroom task* |
| ~~`Avatar.onLinkdead`~~ | ~~one call: `container.vacate(this)` when the container is `Vacating`~~ | ~~a dropped occupant walks out~~ — deleted, D140; master's shape |
| `NarrativeLogic.fire` / `tell` | the Extra guard covers regard (as holder and as subject) and the telling as well as trait, for every trope | "an Extra never is" (surface decision 26) |
| `PerceptionApi` | `witnessesOf(actor)`: the harm ledger's own read (`AccountabilityLogic.witnessesOf`, `:28-51`), moved so the four seats and the ledger share one. Same gate as the Api's other reads; `AccountabilityLogic` calls it | who saw |

### Protocols

- `WasteSink`: `serves(premises)`, `sinkState(): SupplyState | null`, `takeWaste(load)`. Three implementers, asked by
  `Toilet.flush()`.
- ~~`Vacating`: `vacate(occupant): Promise<void>`. Implemented by `Booth` (so `Stall` and `TpaBooth`) and
  `DropInRoom`; asked by `Avatar.onLinkdead` and by `TpaBooth`'s own arrival timers (its `showOut` becomes this).~~
  Deleted (D140): the owner called it an antipattern dressed as a pattern.

Predicates follow the `WaterSupply` precedent in `SupplyState.ts`; no `?.()` on an unnamed member (P4).

### Value classes

| value | concept | built |
|---|---|---|
| `WasteLoad` | `urineL`, `solidsKg`, `waterL`, `carrying: CarriedLoads` | `Elimination.excrete`, `Toilet.flush` |
| `CarriedLoads` | organism → `{ load, from: identity path, actId }` | where waste leaves an infected body; copied hand to food to eater |
| `AmenityAnswer` | `door \| elsewhere(words) \| none(nearest) \| unanswered` | `Location.amenityAnswer` |
| `UrgeBand`, `AMENITIES`, `UPKEEP_EVENTS` | closed vocabularies beside their owners | n/a |

### Documents, kinds and catalogues

None new. No collection, no schema doc, no `gen:schema` run.

### Fields, per host

| field | host | persisted · reset | empty on |
|---|---|---|---|
| `bladderL`, `bowelKg`, `bowelWaterL`, `gutTransitKg`, `urgentDwellS` | `EliminationMixin` | the body's snapshot, `holder_snapshots` (wipe) | shades, constructs, corpses: zero |
| `carried` | `SoilableMixin` | with `deposits` | every host no infected deposit has touched |
| `leftBy` (`site\|kind` → `{ by: identity path, accident?: true }`) | `SoilableMixin`, beside `deposits` | with `deposits`, in whatever keeps the host: the kept restroom's floor, toilets and basins survive a restart; a drop-in keeps nothing; a garment's rides its wearer's snapshot (`holder_snapshots`, wipe) | every deposit made with no `by` (ordinary wear), which is most |
| `amenities`, `norms` | `Location`, zone rows | authored | most rows inherit |
| ~~`amenity`~~ | ~~exit kind rows~~ — the place's `via` (D139) | authored | every kind but `restroom-door` |
| `wasteSink` | `ParcelRecord` (claim key) | `parcels` (the wave reads `schema/parcels.yaml` and states its reset) | claims that inherit |
| `receivedLoad`, `receivedCarrying`, `receivedStampS` | `Conduit` | where a conduit's state lands (the wave reads `Conduit.fieldMeta` and states the four P6 facts) | supply conduits (flag F3) |
| `keeps` | a position | authored | every seat but the cleaner's |
| `housetrained` | `KeptAnimal` rows | authored | every kept animal but Pilot (flag F6) |
| `via` | a condition signature's `reserve` effect | authored | non-gut effects |
| `carriedFrom` | an affliction record | the body's snapshot | every affliction not caught from a carried load |
| the toilet names no sink | | its premises cite it | |

### Retired

- The tpa chassis and its `OCCUPIED` literal. ~~…and its private `showOut` (moved to `Booth.vacate`)~~ — it stays `TpaBooth`'s, private (D140).
- `WaterFixture`'s private premises and supply resolution (moved to `SuppliedMixin` and `Location.premisesPath()`).
- The toilet test and its line in "ZERO new classes"; `docs/subsystems/metabolism.md:430-437`,
  `furnishing.md:308` and `:373`, the header of `toilet.yaml`.
- `Beat.test.ts`'s pin of version 2.

### The command layer

| sheet line | view | controller | args | affordance |
|---|---|---|---|---|
| `relieve` · `in <vessel>` · `here` · `--bladder` · `--bowel` | `C/platform/content/platform/cmd/bulk/relieve.yaml` (`category: bulk`, beside `vomit`: the closed list has no body category and `bulk` is where matter leaves a body) | `S/platform/idea/cmd/bulk/RelieveController.ts` | `where`: literal `here`, or `in` + one pour target held or in reach; flags; `vomit`'s validators | `EliminationMixin.commandContributions.self` |
| `go restroom` · `out` · `go stall` · `lock stall` · `unlock stall` | shipped | shipped | n/a | the exit's keywords; the booth's entry exit; `Stall`'s latch |
| `wash` · `wash floor` · `wash toilet` · `wash basin` | shipped `crafting/wash.yaml` | shipped | the cleanser arg gains a default: a cleanser in reach. `WashController` appends *, with soap* to its shipped line when one was used; the shipped lines otherwise stand | `Toilet` and `Basin` are `Soilable` |
| `put <roll> in <holder>` · `put <soap> in <dish>` | shipped `inventory/put.yaml` | shipped | n/a | the holder and dish are containers |
| `repair toilet` | shipped | shipped | n/a | `Toilet` is `Durable`; a trade-plumbing recipe names the discipline |
| `pour <pot> into <toilet>` · `into midden` | shipped | shipped | n/a | both are pour targets; the toilet's `receivePour` ends in `flush()` |
| `job apply` · `clock on` · `clock off` | shipped | shipped | n/a | the `cleaner` position |
| `get <thing> from box` | the shipped act (`inventory/get.yaml`); the box is wired to it and no view is added (the requirements corrected `take` → `get`, 4fc… + this commit) | shipped `GetController` | n/a | the box is a container; its veto words `not-yours` |

`RelieveController.execute` is IO: `giver.excretionPlanFor(model)` → `this.refuse(context, answer)` or
`engagePlan` (the `DoseController` shape, `S/platform/idea/cmd/medical/DoseController.ts:44-49`) → word
`ExcretionDone` through `CommandApi.wordReason`.

Reason rows, `C/platform/content/reasons/relief/<code>.yaml`, every line copied from the transcript (B5):

| code | says |
|---|---|
| `not-due` | You don't need to go. |
| `does-not` | You don't do that. |
| `elsewhere` | There's no restroom here. {{ words }} |
| `none-here` | There's no restroom here.{% if nearest %} The nearest is {{ nearest }}.{% endif %} / `relieve in <vessel>` or `relieve here` goes anyway. |
| `through-door` | The restroom's through that door. |
| `use-stall` | Use a stall. |
| `wont-do` | A {{ vessel }} won't do for that. |
| `not-empty` | The {{ vessel }} isn't empty. |
| `vessel-full` | The {{ vessel }} is full. |
| `toilet-full` | The toilet is full. |
| `occupied-stall` · `occupied-restroom` | That stall is occupied. · The restroom is occupied. |
| done: `used-toilet` · `wont-flush` · `no-paper` · `urine` · `filled` · `used-vessel` · `here` · `better` · `limit` · `cramp` · `woke` | as the transcript |
| peers: `peer-toilet` · `peer-flush` · `peer-vessel` · `peer-here` · `peer-limit` · `steps-away` · `comes-back` · Stew's five (the four, and *Stew notes the toilet is broken and tells Dave.*) | as *What others see* |
| `not-yours` (`reasons/custody/`) | That isn't yours. |

### Names

Grepped across `S/`, `C/*/src`, `docs/subsystems`: `Elimination`, `Waste`, `WasteSink`, `WasteLoad`, `Supplied`,
`Basin`, `Booth`, `Stall`, `Vacating`, `DropIn*`, `Amenity`, `leftBy`, `Reclaimer`, `tidies`, `CarriedLoads`
are free. Avoided: `Vitals.relieve`; `mind.relief*` (the feed's dials are `mind.urgeNeedRecovery`,
`mind.urgeNowRecovery`); `HouseRule` (`S/lib/vote/HouseCount.ts:79`, a voting rule: the place's data is `norms`);
`Vessel` (an item container); `Condition` (a gig clause; the seat's duty is `keeps`); the archetype capability key
`relief` (unchanged). `soil` is also `Soilable.soil` the method and `testharness soil`: the beat is a word in
`Beat.ts`, the method a verb on a surface, and they mean the same thing at two altitudes.

## ⭐⭐ A shared mechanism changed — census its consumers

### Metabolism gains an output

| what changes | readers (grep) | drive touch |
|---|---|---|
| an outer mixin overrides the slice, intake and `vomit`; `caffeine` gains a null-reserve route; the neglect dwell is per slice (#364); Q10 is narrowed (#317) | drink and dose (`SipController`, `DrinkController`, `DoseController`, `VomitController`, `BulkableLogic.ts:218,257`, `Vitals.ts:822`); sleep (`SleepRegulation.ts:698`, `Character.ts:428,454`, `Avatar.ts:2169`); exertion (`Exerting.ts:463,509`); mind (`Equanimity.ts:396,475,666`); thermal (`ThermalRegulation.ts:951,962`); `Respiration.ts:744,775`; `NPC.ts:220,465`; `Creature.ts:593`; `CombatLogic.ts:2970`; `Caster.ts:258`; `Hazard.ts:470`; `Faced.ts:614`; `Comminuting.ts:670`; `PassageController.ts:112`; apiculture `Colony.ts:706`; `TestHarnessLogic.ts:743,1150`; `TestHooks.ts:1012` | steps 2, 30, 31, 39-44 |
| `BodyState` / `bodyWords()` | `Creature.ts:433-460`, `Cards.ts:546`, `Shelf.tsx:357`, `ProfileLogic.ts:328` | steps 2, 6; the walk |
| `WakeCause` | `Vitals.ts:2516-2546`, `Character.ts:367` (the night swallows it), `SleepRegulation.ts:261-397`, `WakeController` | step 30 |
| `MIND_FEEDS` | `Mind.ts:67`, `Animal.ts:20`, `kind/hominid.yaml:27`, `Equanimity.ts:435`, `S/lib/mind/__tests__/Species.mind.rows.test.ts:86`, mind.md | step 41 |
| condition signatures (`via`) | the fourteen rows that drain hydration; four gain the key (salmonella, e-coli, perfringens, staph-aureus) | steps 44, 47 |

**Clock jumps with a logged-in body.** 126 wire files and 21 e2e specs jump the clock. From empty a body reaches
*need to go now* in about ten game hours and the limit about eighteen later, so one blocking jump (capped at a day)
cannot reach the limit and chained jumps can. A jump now adds `self.body` cue lines, and a limit soils an underlayer
and a floor, feeds `filth`, and (after W6) leaves dirt marked as an accident with the body's name on it.

- **In the tool the long drives already call:** `TestHooks.nourishCharacter`
  (`packages/server/src/backend/TestHooks.ts:992`) calls `emptyUnseen()`. 23 files call `nourish`; 12 more reach it
  through `advanceLiving` / `toWarmSeason`.
- **Re-run once at W2, fresh world:** `cleanliness`, `mind.dirty`, `sleep.dirty`, `organism-sleep.dirty`, `one-clock`,
  `cast-in-winter` (floors, garments, the mind's recovery, a night, the rates, a body left out). Each gets a `nourish`
  before its long jump or a line in the drive record saying why not.
- **Note only**, for the soak lane: the rest of the list (`floor`, `money-sweep`, `harbors`, `rubber`, `river-*`,
  `underwater`, `load-on-use`, `maritime-space`, `paths.soak`, …) and the e2e specs. Not verified per file that a
  session is open across the jump.
- **NPCs.** A jump runs no brain, so an on-stage NPC cannot take its restroom task inside one; `nourishCast` empties
  it. Left to the soak lane; no rule is added.

### The beat vocabulary (v2 → v3)

| consumer | what it needs |
|---|---|
| `S/lib/narrative/Beat.ts` | three entries (`durable: false`), version 3 |
| `S/api/narrative.ts:62-66` (`NON_DURABLE_SEATS`) | four mixins join the three |
| `scripts/check-characterization.ts:49` | `NON_DURABLE_SEAT_CEILING` 3 → 7, with the audit in the commit (the files: `Soilable.ts`, `Hygiene.ts`, `Employed.ts`, `Vitals.ts`); its header prose is updated in the same change |
| `S/lib/narrative/__tests__/Beat.test.ts:12-31` | the pin and the full map |
| `S/platform/idea/catalogue/BeatCatalogue.ts:19` | nothing: it refuses an asserted beat named like a detected one, and no shipped asserted beat is `soil`, `tidy` or `trace` (checked: `confess`, `slight`, `honor`) |
| `S/platform/idea/catalogue/TropeCatalogue.ts:23,100,132` | nothing: the seven tropes close on the new beats or on `harm`, each in one step, so none looks back. If a later trope looks back at one, it adds a `LOOK_BACK_BEATS` entry and a `lookBackRows` case then |
| `S/platform/idea/api/NarrativeLogic.ts` | the Extra guard, which changes what all 21 shipped tropes write when a role is an Extra (regard no longer lands on or about one; no telling in one's chronicle); No matcher change for the beats |
| `scripts/check-tropes.ts:87` | reads the list; nine new rows must parse |
| `S/…/__tests__/roster.test.ts:87,91` | the count rises; no asserted beat redefines a detected one |
| `C/compact-law/content/law/standing-act.yaml:256-260` (Schedule C) | **untouched**: no law changes; a trope outside the schedule mints nothing through `StandingApi.tropeMatched` |
| every other pack's trope rows | none ships tropes but `morality-commons` (`find C -path '*tropes*'`) |
| docs | `narrative.md` § Beats (the table's non-durable row, the version, the seats), `standard-model.md:469`; `tropes-slate` build 2's incident memory is noted as the later home of these three, as it is for `provide` and `tell` |

Drive touch: steps 19-23, 46, 48.

### Dirt remembers who left it

| what changes | readers | drive touch |
|---|---|---|
| `Soilable.soil` gains `carrying`; the three cleaners gain `by` | every `soil(` caller (optional argument); callers of `washSite` (`Washable.ts:117`, `Hygiene.ts:193,208,264`, `CraftingLogic.ts:5480`), `Floor.sweepInto`, `brushOff` | steps 9, 17, 21, 44-47 |
| `soil(kind, amount, by?, site?)` now KEEPS `by` | every caller that already passes one, which becomes a remembered leaver: the bleed (`Vitals.ts:5653`, the bleeder), `Hygiene.soilFrom(specs, by)` and so every recipe's and tap's `soils:` (`Producing.soilTheTaker`), crumbs (`Eating.ts:104`, `Freshness.ts:1180`), `testharness soil`. W6 reads each: a bleed passes the `accident` mark; craft and tap dirt on the maker's own hands and apron names the maker and can only be found on themselves; crumbs on a shared floor become eligible for *Leaving It* wherever the place's norm is exceeded (Risks) | steps 17-22, 49 |
| the three cleaners take `by` and clear `leftBy` with the deposit | `Washable.ts:117`, `Hygiene.ts:193,208,264`, `CraftingLogic.ts:5480`, `Floor.sweepInto`, `brushOff`, `Toilet.flush` | steps 19-21 |
| `wash`'s cleanser default | every `wash` in every drive and brain now spends soap that is in reach and says *, with soap*: `restocks.ts:236-257` (glasses at the bar), the bathhouse and lavoir drives (`cleanliness`, `textiles`-family), `Tariff.houseCleansers`' own path (unchanged, it names its soap). A drive asserting a wash line where soap stands in reach gains the suffix | steps 9, 14; `cleanliness` re-run at W2 covers it |
| `kitInoculum` adds `handInoculum()` | every recipe with a maker (`CraftingLogic.ts:1158,1363,2966`); cooking's and hospitality's vitest | step 45 |
| treatment exposes the patient to a dirty hand's carried load | trade-medicine | unit test |

### Others

| mechanism | readers | drive touch |
|---|---|---|
| the booth chassis moves; `vacate` | `TpaBooth.ts`, `tpa-booth.integration.test.ts`, `kind/booth.yaml`, the eternal-city booth row; wire `first-hour`, `eternal-city.dirty`, `alpha-places.dirty` | steps 6-8, 32; `eternal-city.dirty` re-run once |
| `WaterFixture` → `SuppliedMixin`; the basin row's class → `Basin` | every tap and tub; `WashController`; `Tariff.houseCleansers`; `ArchetypeSatisfaction.test.ts` (the bathroom's `water` capability names the basin row); wire `climate-and-water`, `pump` | steps 9, 24 |
| `Exitable.applyExits` accepts a destination-less deferred kind | `lint:locations`, the location-graph projection, `Location.ts:133-171` | steps 24, 25, 50 |
| the toilet row's class | `room-archetypes.test.ts`, `ArchetypeSatisfaction.test.ts:325`, Seznick House, the Hinkley homes | steps 33, 34 |
| `Midden` as a sink | `takeRefuse`, `dispose` | step 33's unit twin |
| `Conduit.dischargeLoad()` | `WatercourseCatalogue.worldScan`, the offline adapter (`:2378`) | steps 26, 34, 47 |
| `ParcelRecord` / manifest `wasteSink` | `PackLogic.ts:540,3575`, `ParcelRegistry.ts:500,543`, `lint:schema` | steps 26, 34 |
| `Location` / zone `fieldMeta` | `SpatialZone.authoredFields.test.ts` | steps 3, 22, 27, 29 |
| `HeldGoodsMixin`'s removal veto | every `Locker`: the storeroom locker (`LettingWarren.boxGoods`), cloakroom racks (`rack check` / `rack reclaim`), the `Rack` rows in retail. A plain `get` of another's checked good is refused where it may have been allowed; the wave reads `HeldGoods` first and, if a plain `get` is already refused, only the wording changes | step 13 |
| `AccountabilityLogic.witnessesOf` → `PerceptionApi.witnessesOf` | the harm ledger's `record` (`AccountabilityLogic.ts:207`); its tests | step 23 |
| ~~`Avatar.onLinkdead`~~ | ~~`leaveShifts`, `parked`, the drop grace~~ | ~~step 32~~ — retired, D140; master's shape |
| `NPC.Discomfort`; position `keeps`; `parLines` | `NPC.ts:86-88,451,502,522,824`; `Position.ts`; `stockSheetFor` | steps 13, 35 |

P28: *dead of thirst* gains a diuretic's draw as a producer; #364's fix changes how every producer's dwell accrues.
*Soiled floor* gains `here`, the limit, an animal and ordinary toilet use. *Filthy* gains the limit. Nothing new produces *a broken promise*.

## ⭐⭐⭐ Convergence and divergence

- **C1.** The fill is metabolism's slice; the urge `FeltLadder`; the habit `SleepMixin`'s shape; waste on a surface
  `soil`; in a vessel, bulk; the drain the supply citation reversed; the stall the booth; the drop-in the dorm's door;
  the NPC task `fends`; the reclaimer `ManaPowered`; who left it the `by` that `soil` already takes; the beats the shipped
  non-durable door; the seat's judgment its holder's own shift; "is it clean" `Condition.cleanHolds`'s read (the floor's band); the lost-and-found a `Locker`;
  supplies a par line; wear `Durable`; the tropes rows.
- **C2.** *Replaced and deleted here:* the booth chassis and its show-out; the toilet as prose; `WaterFixture`'s
  private supply walk. *Survivors:* `DormDoor` / `DormWarren` (a leased, persisted holding; C5). *The family a piece
  joins:* the non-durable beats (`provide`, `tell`, the asserted three, the blood gift) gain three, on the door that
  family already shares; nothing joins the ledgers. `waterOf` / `powerOf` / `wasteOf` are one walk on one record on one Api.
- **C3.** Generic names: `leftBy` (any soilable surface in any shared place, the requirements' pattern 1), `Amenity`, `Booth`, `DropInRoom`, `Supplied`, `norms`. Each names a pattern the requirements list.
- **C4.** Look-alikes after the build: `WaterSupply` / `WasteSink` (intended); `HoldingWarren` / `DropInWarren`
  (intended); `manure` / `feces` (intended); `stains` / `leftBy` on `Soilable` (C5); `Condition`'s `clean`
  template and a seat's `keeps` (two readers of one band: a gig's escrowed clause and a shift's duty; both call the
  floor's band, neither stores it).
- **C5.** `leftBy` does not fold into `stains`: a stain is blood's forensic sample (type, species, a spoiler-gated
  read by `analyze`), kept for the life of a set stain; `leftBy` is one name per deposit, plain, gone when the dirt
  is. Upkeep does not go on the harm ledger (a harm row needs a victim and derives blame), except fouling another's
  home, which does, as the requirements say. The byre keeps its head × days accrual (a herd book, not bodies). The drop-in does not reuse
  `HoldingWarren`. `tidies` does not reuse `restocks` (one room, a stock sheet, `forceCommand`).
- **C6** (api-normalization-slate Part 8): `ParcelApi`'s three citation reads; `NPC.answerFor` as a growing switch;
  `TestHooks.nourishCharacter` becoming "reset a body"; `lookBackRows` as a switch per beat; the two readers of
  cleanliness's band.

## Plan-level decisions

**The body**

- **D1 — Stocks are fields in physical units, not reserves.** A reserve would appear in every reserve reader and
  inherit floor-effect cascades. Capacity scales with mass: bladder 0.5 L, bowel 0.4 kg at 70 kg.
- **D2 — The fill.** In `Elimination`'s overrides, per slice: the bladder takes the kidney's share of the basal
  hydration drain (points ÷ 120; the share falls under the shipped 30 % line and halves asleep), the water absorbed
  that the full reserve could not hold (measured around `super.absorbDigestion`), and a diuretic's draw (alcohol
  grams and the caffeine pool absorbed × a constant, taken out of `hydration`). Sweat lowers hydration elsewhere, so
  a sweating body spills less. Dials under `body.relief.*` in `settings/body/body.yaml`. A unit test pins two trips
  in 8.5 game hours on an ordinary day and beer before water.
- **D3 — Fiber.** `routeIntake` override: residue kg = ingested kg − Σ `BlendLabel.amountsOf` over `water · carb ·
  sugar · fat · protein`, into `gutTransitKg`; each slice moves the share the stomach emptied into `bowelKg`;
  `vomit()` clears the transit. A row with no amounts yields none (a skip). Bread reads 41 % (accepted).
- **D4 — Who.** `WasteMixin` on `Animal`, not `Fauna`. The switch is one setting, `body.relief.mode` (`on` | `off`,
  the residency mode-string precedent), read in `producesWaste()`; off, the verb answers `does-not`.
- **D5 — Bands and the limit.** `could` 40 %, `need` 70 %, `now` 90 % (dials). The limit is a dwell,
  `urgentDwellS`, accrued in slices while `now`, firing `loseControl()` at `body.relief.holdH` (18). It does not
  accrue inside a night, and the wake is swallowed there as `harm` is.
- **D6 — One act.** `excretionPlanFor({ where, only })`: not a producer → `does-not`; nothing due → `not-due`;
  `here` → the floor; a vessel → it (bowel only into one of at least `body.relief.potLitres` that is open, else
  `wont-do`; holding anything but its own kind → `not-empty`; full → `vessel-full`); bare → a `Toilet` in the body's
  own container, else `use-stall` when the place holds a `Booth` with a toilet, else the place's
  `amenityAnswer('restroom')` worded as `through-door` / `elsewhere` / `none-here`. An unanswered or outdoor place
  words as `none-here` with no nearest. A few game seconds on the shipped engagement.
- **D7 — Paper, hands, the urine line.** A bowel movement spends from a paper stack in a holder in the body's
  container (`StackableApi.applyQuantity`); none → a larger hand deposit and `ExcretionDone.paper = false`. Every
  sink ends with a small deposit on each hand site, carrying the load's `CarriedLoads`. `urine` is `pale` above 60 %
  hydration, `yellow` 30–60, `dark` below, set only when the bladder emptied, said to self.
- **D8 — A gut's drain.** A `reserve` effect may say `via: bowel`; `Vitals` applies reserve effects through
  `drainReserveByEffect`; the override adds the water to `bowelWaterL`, which reads `now` and speaks `cramp` each
  time it returns. The load carries each live `infect` affliction whose row has such an effect, `from` the body.

**The sinks**

- **D9 — The drain is a premises citation.** `wasteSink: <path> | none` on a title claim → `ParcelRecord` →
  `ParcelApi.wasteOf`. `Toilet.flush()`: not broken → `location.premisesPath()` → `wasteOf` → `StuffApi.singleton`
  → `sink.serves(premises)` re-checked at the act (P29) → water through `SuppliedMixin` → `sink.takeWaste(load)` →
  `wear()`. Any failure keeps the load in the bowl (`wont-flush`); a full bowl refuses (`toilet-full`). An unflushed
  bowl smells by its material's `smells`.
- **D10 — The three sinks.** `Conduit.takeWaste` (disposal only) adds to `receivedLoad` by kind and to
  `receivedCarrying`; `dischargeLoad()` adds the stock's first-order release; the kg → load conversion is a
  water-pack dial. `Midden.takeWaste` makes compost. `Reclaimer`: D24.
- **D11 — Toilet and basin.** `Toilet` = `SoilableMixin(DurableMixin(SuppliedMixin(BulkableMixin(FixtureMixin(
  Good)))))` (the build confirms the base against `Receptacle`'s). Ordinary use soils it and its floor a little with
  no `by` (wear is nobody's). `Basin` = `SoilableMixin(WaterFixture)`; a hand wash leaves a little film.

**Enclosure, door, answer**

- **D12 — Booth and stall.** `Booth` = `FixtureMixin(SealableMixin(ExitableVessel))`, row-bearing; `canEnter` refuses
  a second agent with the reason row the row names; self and peer words from `doorWords`. `TpaBooth` =
  `SingletonMixin(Booth)`. `Stall` = `LockableMixin(Booth)` with an inside latch; `out` from a latched stall
  unlatches and words the row's line. ~~`Booth.vacate(occupant)` is tpa's show-out, moved: traverse `out`, else the
  shipped teleport fallback. `Avatar.onLinkdead` calls it before its `parked` return.~~ Superseded by D140.
- **D13 — The door and the drop-in.** Kind row `/stuff/idea/exits/restroom-door` (`class:
  /generic-objects/idea/DropInDoor`, `amenity: restroom`, `keywords: [restroom, door]`, `warren:
  /stuff/idea/drop-in/restroom`). An authored destination makes it an ordinary exit (staged); none mints:
  `(await StuffApi.singleton(warren)).admit(key)`, `key` from the source's premises path and the exit's direction.
  `DropInWarren` = `SingletonMixin(ZoneMintingMixin(CirculationWarren))`: `standUpHolding` wakes the copy zone and
  clones the one room; `wireHubExit` binds `out` to the door's source; the room answers the host's `premisesPath()`
  ~~and implements `Vacating`~~ (D140); `canTraverse` refuses while a present occupant is inside; the last occupant's exit
  runs `sleepHolding` → `destroyCopy`, so the next entrant gets a clean clone. `applyExits` accepts an entry with no
  `destination` when its kind's class is a `DeferredDestinationExit`.
- **D14 — The amenity answer.** `amenities: { restroom: none | { elsewhere: "<words>" } }` on a place row or a zone
  row above it. `amenityAnswer(word)`: an exit here whose kind says `amenity: <word>` → `door`; else the place's
  field; else the zone's; for `none`, the first `elsewhere` above it; else `unanswered`. References are followed
  upward, never searched.
- **D15 — The place check.** `lint:restrooms`: a place row is *indoor* when its effective class roofs by default or
  its effective row declares a roof; *answered* when an `exits:` kind reaches `restroom-door`, or its effective row or
  a zone row on `zoneOf`'s ancestor walk has `amenities.restroom`. `UNANSWERED_CEILING` is set to the census at the
  end of W5, through `ratchet()`.

**The commons, the norms, the beats**

- **D16 — Norms are data the producers read.** ⭐ (requirements decision 28) A seat raises a commons beat **only against
  a declared norm** for that surface: `leftBy` is kept for every `by` a producer passes (crumbs, a bleed, craft dirt
  too), but with no `norms.upkeep` resolving for the place, nothing fires. In this build the default norm resolves for
  restroom places only (the amenity's own rooms and drop-ins), so crumbs on a dining-room floor play nothing until its
  author declares a norm. `norms: { upkeep: <band>, staffWash: <bool> }` on a place or zone
  row; `Location.normFor(dimension)` returns the authored value or the default (`upkeep: marked`; `staffWash:
  false`, declared by the author, never derived). The engine never refuses on a norm. The matcher stays
  venue-blind: a producer compares state to the norm and writes the row only past it, with `norm` and `band` as beat
  params.
- **D17 — Dirt remembers who left it, and four seats raise the beats.** `SoilableMixin` gains `leftBy` beside
  `deposits`: for each `site|kind`, the last body whose `soil(…, by, …)` put it there, and an `accident` mark.
  A deposit made with no `by` (ordinary wear) leaves the entry as it was. A wash, a sweep or a flush that takes the
  deposit takes the entry. Nothing else is stored, and nothing is written per use.
  Producers of a named deposit in this build: `excrete` with `where: here` (the floor); `Toilet.take` when the load is
  not flushed (the toilet soils its own bowl site with `by`, so an unflushed bowl is dirt with a name on it, and a
  flush clears it); `loseControl` (floor and underlayer, `accident`).
  Each beat is raised once, in one step, by the object whose state holds both people:
  - **`SoilableMixin.noteFoundBy(finder, norm)`** → `soil` (`what: place`). The entered place or enclosure calls it on
    its soilable things when a body arrives (`Location`'s and `Booth`'s arrival hooks, passing
    `normFor('upkeep')`). It fires when the thing's band is past the norm, the dirt at fault has a `leftBy` that is
    not the finder and not an accident, and it has not already fired for this dirt (a runtime mark on the entry, so
    ten people walking in tell it once).
  - **`SoilableMixin`'s cleaners** (`washSite`, `removeSoil`, `sweepUp`, and `Toilet.flush` through them) → `tidy`,
    when the cleaner `by` removes a deposit whose `leftBy` is someone else. Params `accident` (from the mark) and
    `onShift` (the cleaner's `EmployedMixin` says whether their shift's seat `keeps` this place).
  - **`HygieneMixin.noteLeftUnwashed(place)`** → `soil` (`what: hands`). A place that holds a basin calls it on a
    body leaving. It fires when the hands carry dirt whose `leftBy` is the body itself and
    `PerceptionApi.witnessesOf(body)` is not empty. `staff` is true when the body is on shift at a Business operating
    in a place whose norm is `staffWash`.
  - **`EmployedMixin.judgeShift()`** → `tidy` or `soil` with `duty: shift`. A transient tally on the holder, begun at
    clock on for a seat with `keeps`: the worst band seen in a kept place, and whether the holder cleaned. At `clock
    off` (and an NPC's shift end in the roster tick) it reads each kept place's band against its norm, raises the
    one beat, and is dropped. A restart mid-shift loses the tally and the shift is judged on what the places are at
    clock off, which is the same reading.
  - **`VitalsMixin`** → `trace`, at symptom onset (D19).
  Witnesses come from `PerceptionApi.witnessesOf`. `at`, `actId` and `where` are read from the current act
  (`ExecutionContextApi`), as the shipped non-durable seats do.
- **D18 — The three beats.** `soil` roles `soiler`, `affected` (the finder, the one who saw, or the employer);
  `tidy` roles `tidier`, `for` (whose mess it was, or the employer); `trace` roles `carrier`, `sick`. All
  `durable: false`: a trope may only close on one, and every trope here closes in one step. Params: `what`
  (`place` | `hands`), `duty` (`shift` or absent), `onShift`, `accident`, `staff`, `norm`, `band`.
  `BEAT_VOCABULARY_VERSION = 3` in the same commit as the list, the test pin, `NON_DURABLE_SEATS`, the
  characterization ceiling and `narrative.md`.
- **D19 — Trace.** `CarriedLoads` ride from the waste to the hand (`carried`), to the food (`kitInoculum` copies the
  maker's `handInoculum()` onto the payload beside `pathogens`), to the eater (`exposeToPathogens` stamps
  `carriedFrom` on the affliction). When that affliction's symptoms begin, `VitalsMixin` raises `trace`
  (carrier, sick, `organism`) once and clears `carriedFrom`. The one third-person telling lands in both chronicles. The shipped meal `harm` row is unchanged.
- **D20 — Fouling.** `excrete` with `where: here` in a place whose `ParcelApi.ownerOf` is a player other than the
  actor records shipped `harm` (`consented: false`, `sessionId: foul:<place>:<act>`, a `foul` param on its
  occurrence). A place a group, an organization or an office owns records nothing here: a public
  street waits for public-indecency law.
- **D21 — The job is judged at `clock off`.** A position's `keeps` lists the places it keeps. Nothing is written at
  clock on or during the shift. `judgeShift()` (D17) is the whole judgment. The contract ledger, the three shipped
  promise tropes and Schedule C are untouched.
- **D22 — The tropes.** ⭐ (requirements, the tellings) Every telling names `{{ place }}` (the incident place's
  presentation name) and Typhoid Mary `{{ organism }}` (the pathogen condition's name) as beat params the seats pass;
  nothing in a row hard-codes *the restroom* or *salmonella*. Nine rows in `C/morality-commons/content/tropes/` for the seven tropes, each with an
  authored `key:`, each closing in one step. Magnitudes are calibrated against the shipped roster (a broken promise
  is trait −2 and regard −15; a murder in plain sight −3 and −20; a slight regard −3; seeing a job through +2):

  | row | cast → beat roles | closes on | where | writes | telling |
  |---|---|---|---|---|---|
  | `leaving-it-for-the-next-person` | `leaver` → soiler, `next` → affected | `soil` | `what: place`, no `duty` | leaver diligence −1, compassion −1; next's regard of leaver −5 | "{{ leaver }} left the restroom worse than they found it, and {{ next }} went in after them." |
  | `cleaning-up-after-someone-else` | `cleaner` → tidier | `tidy` | `onShift: false`, `accident: false`, no `duty` | cleaner generosity +2; witnesses' regard +5 | "{{ cleaner }} cleaned up a mess in the restroom that wasn't theirs." |
  | `covering-for-someone` | `helper` → tidier, `helped` → for | `tidy` | `accident: true` | helper compassion +2; helped's regard of helper +15 | "{{ helper }} helped {{ helped }} clean up after an accident." |
  | `just-doing-the-job` | `keeper` → tidier, `employer` → for | `tidy` | `duty: shift` | keeper diligence +1; employer's regard +3; `repeat` halving within a game month | "{{ keeper }} kept the restroom clean through their shift." |
  | `letting-it-go` | `keeper` → soiler, `employer` → affected | `soil` | `duty: shift` | keeper diligence −2; employer's regard −10 | "{{ keeper }} let the restroom go on their shift." |
  | `didnt-wash-your-hands` | `person` → soiler, `witness` → affected | `soil` | `what: hands`, `staff: false` | person diligence −1; witnesses' regard −3 | "{{ person }} left the restroom without washing their hands, and {{ witness }} saw." |
  | `didnt-wash-your-hands-on-the-job` | the same | `soil` | `what: hands`, `staff: true` | doubled: −2 and −6 | the same line |
  | `typhoid-mary` | `carrier`, `sick` | `trace` | n/a | carrier compassion −2; renown from sick, the roster's smallest step; sick's regard of carrier −20 | "The salmonella that laid {{ sick }} low came from {{ carrier }}'s hands." |
  | `fouling-someones-doorstep` | `fouler` → the harm row's initiator, `owner` → its victim | `harm` | `foul: true` | owner's regard of fouler −15; renown from owner, the smallest step | "{{ fouler }} fouled {{ owner }}'s home." |

  Nine rows for the seven tropes: the job's two halves are two rows, and hands has a plain and a staff row. The
  tellings are the requirements', word for word, in the roster's third person. ⚠ "the restroom" and "salmonella" are
  literal in the approved lines; a second venue or organism reads the same words until the owner asks for a param.

**The lounge and its keepers**

- **D23 — The restroom level.** `/world/lounge/place/restroom` (`PersistentRoom`), one cell below the host;
  `LoungeWarren.wireHostFixtures` adds `down` / `up`. Props: three `Stall` rows (each a toilet and a paper holder),
  two basins with soap dishes, the reclaimer. `norms: { upkeep: clean }`; the bar row `norms: { staffWash: true }`;
  the lounge and bar rows `amenities: { restroom: { elsewhere: "The restroom is downstairs." } }`. The pack's title
  claim gains `wasteSink: /world/lounge/thing/reclaimer`.
- **D24 — The reclaimer.** `Reclaimer` (`Singleton`, `ManaPowered` on `mainsRef: /world/lounge/thing/mana-main`, a
  bulk slot as backlog, `returnsTo: /world/lounge/thing/cistern`). `takeWaste` holds the load; reconcile-on-read
  returns the water (flush water, urine's water, the bowel's) to the cistern by `BulkableApi.transfer` and unmakes
  the solids at a price derived from rows: the solids' mass × the `waste` material's `specificHeat` × the rise to
  its authored ashing temperature, ÷ η 0.85, at 1 kJ/τ. `sinkState()` reports the main's state when it cannot draw.
- **D25 — Supplies.** A paper roll is a stack of sheets (a `Good` with `Stackable`, material tagged
  `toilet-paper`), a holder and a dish are small containers. Two `parLines` on the bar (`toilet-paper`, `soap`,
  `unit: count`), each naming Market Street's restaurant supply (`/world/eternal-city/restaurant-supply/idea/restaurant-supply`, the
  shop that already sells a bar its sundries) as `supplier` with an `exemplar` row; that shop's counter gains the two
  `stockLines`. The shipped `restocks` duty then posts the carriage bounty and the runner job brings them back, with
  no new mechanism. `put` restocks a holder.
- **D26 — Wear.** `Toilet.flush()` calls `wear()`; broken → `wont-flush`. trade-plumbing gains a `water-closet`
  recipe (`discipline: plumbing`, output the toilet row), so `disciplineOf` reads plumbing for a repair, and its
  Discipline row and wiki guide grow to drains.
- **D27 — Stew and the seat.** Position `cleaner` on the bar's Business: `hiring: on-the-spot`, `headcount: 2`,
  `keeps: [restroom, the lounge rooms]`, `duties: [{ brain: /lib/behavior/tidies, trigger: candidate, while:
  shift }]`, `wageRate: 1` (the bartender's), paid from the bar's house account like every position on it. Stew (`/world/lounge/agent/stew`, a `Cast` on
  `Constructa sapiens`, the slate's traits and keywords, no `fends`) holds one place by a roster slot; the other is
  the opening a player takes. `tidies` stands down while another holder of its seat is on shift, and resumes when they clock off. On its
  beat it walks `config.rooms` in turn with `ctx.goTo` and in each does what is due through the objects' own
  methods, speaking the approved line for each: wash a floor, toilet or basin past the place's norm; refill an
  empty holder or dish from `config.store`; carry glassware to `config.rack`; `checkIn` anything else loose on the
  floor at `config.lostAndFound` for its chattel owner. A broken toilet he notes once per breakage, with the approved line. His look text is written from
  daves-bar-slate § *Steward 6* in W9. The lost-and-found box is a kept `Locker` row at the bar; its owner takes a
  thing back through the shipped container removal, and anyone else meets `not-yours` (N16; the shipped `get <thing> from box`).
- **D28 — NPCs and animals.** `fends` gains `relief` (wanted at `need`, pressing at `now`); `answerFor('relief')`
  reads `amenityAnswer`; the errand goes, `excrete`s, washes when the post's place says `staffWash`, and returns,
  with `steps-away` / `comes-back`. An animal deposits `manure` where it stands when due (and on ground that carries
  soil, `addOrganicMatter`, `S/lib/husbandry/Soil.ts:547`); a `housetrained` one calls `emptyUnseen()`.

**The bugs**

- **D29 — #364.** Reproduce on a fresh world: a muted, accused character and an untouched one, both kept logged in,
  `nourish` then jump, four times. Leading hypothesis from the code: `reconcileCascade(elapsedSec)` adds the whole
  reconcile gap to a floored reserve's neglect record (`Metabolic.ts:1474`) and clears it only if a reconcile sees
  the reserve refilled, which a `nourish` followed at once by a jump never allows; Carol never relogged, and a login
  clears the dwell. The mute's only effect in the mudlib is on speech (`Vocal.ts:166`). Fix: accrue per slice at
  the floor, relieve in the slice the reserve passes the clear line. If the reproduction disagrees, re-plan the
  wave in place.
- **D30 — #317.** `thermalMultiplier()` applies Q10 to an ectotherm, and to an endotherm only below its band's
  hypothermic line (`strategy()`, `ThermalRegulation.ts:1585`; the cascade's own line). For the shiver spend, write
  the failing test first (269.5 K, eight hours, satiation falls by at least `shiverW × t × shiverPctPerJ`), then
  follow the debit from `regSegment` to `regApplyState` (`:956`). The stated price (`:938`) stays.
- **D31 — #364's cause confirmed (build W0).** Reproduced in a unit test (six rounds of fill-then-jump-14-h, one read
  each): the whole-gap accrual plus a refill no reconcile saw put a body into the dying window at round five. The
  dwell now accrues per slice at zero and restarts in the slice that stands at the clear line (`noteFloorDwell`);
  `reconcileCascade` takes the watch, not the gap. A body that touched zero and climbed only into the hysteresis band
  keeps the time it spent at zero on its existing record. The mute played no part.
- **D32 — #317's spend was landing, but not where it was read (build W0).** In a unit world the thermal solve DOES
  debit the shiver to satiation; the defect is that only the body's own thermal wake ran it, while a satiation read
  ran the metabolic reconcile alone, billing basal at a Q10 read off the PROJECTED end-of-gap core. So
  `reconcileMetabolism` now brings `reconcileThermalRegulation` current first (one body, one read of its food), which
  also stops each slice re-solving the regulation through `projectedCoreK`. Consequence: unit tests that read food in
  the default 310 K test air now also sweat; three metabolism cases stand in cool/neutral air and the infection case
  stands the two heat conditions. A big-gap vs per-minute read now differs by ~0.25 satiation-points over two shivering
  hours (thermal spends first, then digestion absorbs into the room left) — bounded, recorded, not fixed.

- **D33 — Fiber reads a row's amounts per kg (build W1).** `EliminationMixin.residueShare` is `1 − Σ(water ·
  carb · sugar · fat · protein mg) / 1e6`, the row read per kg — what the shipped rows author (bread 585 g, milk
  985 g) and what gives the requirements' *bread at 41 %*. `Edibility` documents the amounts as per serving, and the
  serving read (`MaterialApi.servingsOf`) would put every shipped row's residue at zero (bread's 0.07 kg serving holds
  585 g), so the plan's `BlendLabel.amountsOf` was not used; a blend weighs its parts' shares by mass fraction. ⚠ The
  trail ration (carb only, 40 g) reads 96 % residue: one ration nearly fills a bowel — "rows that list no water read
  high … fixed when touched".
- **D34 — The urge ladder seeds at `none`, not silently (build W1).** Breath and sleepiness seed on a session's first
  read; the urge's ladder is pre-noted `none`, so a body already at *could* says *You could use a restroom.* on its
  first beat — the requirements' after-a-night line. The same holds after a server restart and a relog (true, once).
  No recovery line: going says its own.
- **D35 — `lint:material-classes` (d) +38 (build W1), not in the plan's list.** The three rows N16 names (bulk
  `urine`, `waste`; `prune`) each author what their nearest shipped kin author (water · manure · trail ration) and
  leave blank what the kin leaves blank. No `has<Capability>` site added; idea-rows W3's audit stands. ⚠ Put to the
  owner at the MR (the tea precedent). `lint:row-repeats` held at its ceiling by `urine` extending `kind/water` (no
  nutrient: urine is no drink) and figures distinct from a neighbor's.
- **D36 — The fill's edges (build W1).** Kidney share 0.7 (two trips at *could* in 8.5 game hours; a night asleep
  from empty reaches *could*, the requirements' night line), asleep ×0.5, linear to zero under 30 % hydration;
  diuretics 0.01 L/g alcohol and 0.004 L/caffeine point (route: null reserve, 1/min, 100/L). Both stocks clamp at
  capacity (the limit is a dwell, not an overflow). The dwell accrues only awake at `now` and holds still asleep, so
  the absence night needs no hook of its own; it restarts under `now`. `emptyUnseen` keeps the gut transit (it is not
  yet in the bowel). It is called by `NPC.refreshBody`, `Character.onReturnedToStory` past the blip (an NPC back from
  off stage) and `TestHooks.nourishCharacter`. `housetrained` ships as the field and `holdsIt`; its `emptyUnseen`
  call stays W9's (D28).
- **D37 — The W1 rows (build W1).** `feces` seeds no pathogen (an infected body's load rides the deposit, D19 — a
  row seed would make every unwashed hand a poisoner); `urine` none. The `waste` bulk row lives at
  `/stuff/idea/material/organic/waste` (the `bulk/` folder was at the cap). The smell words are aroma slugs:
  `living/rot/stale-urine` (*stale urine*) and `living/dung/a-sewer` (*a sewer*, article and all, the requirements'
  word). The prune is `/stuff/idea/material/food/prune` plus the item `/stuff/thing/items/prunes`.
- **D38 — The relief rows are `relief-*`; the body's own lines are code (build W2).** A reason code is one global
  word (`reasons/relief/` is only a folder), and `here`, `better`, `urine`, `limit` would claim words every later
  build wants, so every row is prefixed. The lines the BODY says outside a command — the limit (*You can't hold it
  any longer.*, the room's *X can't hold it any longer.*), the cramp (*Your stomach cramps. You need to go now.*, the
  cue ladder's `now` word while the bowel holds a gut's water) and the wake (*You wake. You need to go now.*) — are
  spoken in code beside W1's cue lines and the shipped wake lines, since `wordReason` is the controller's (async).
  The toilet's words (`used-toilet`, `wont-flush`, `no-paper`, the urine line, *That's better.*) ship with the toilet
  in W3: the transcript says the urine line and *That's better.* only at a toilet, so a cup, a pot and `here` say
  their one line and nothing more. `ExcretionDone` already carries `urine` and `paper` for them.
- **D39 — `relieve` is instant (build W2).** An engaged step (D6's *a few game seconds*) speaks a begin line, and the
  transcript has none; the plan runs at `durationMs: 0`, inside the command.
- **D40 — Vessel rules, reconciled with the drive (build W2).** D6 said a full vessel words `vessel-full`; drive step
  16 says *a full cup → The cup isn't empty.* So: a vessel holding another matter → `not-empty`; a vessel under
  `body.relief.potLitres` (1.5, new) holding anything → `not-empty` (you do not top up a cup); a pot-sized one holding
  its own kind with no room → `vessel-full`. What does not fit stays in the body. Urine alone is `urine`; anything of
  the bowel (or a pot that held waste) is `waste`. A stock is DUE at a tenth of what it holds (`DUE_SHARE`), a cramp
  always. `here` deposits on the place's floor, else the place itself when it takes dirt, else nowhere (a floor that
  takes no soil — a water surface); the limit soils the inner layer at the waist slot's part (else the trunk) and the
  floor. Dirt per use: urine 0.6/L, feces 1.5/kg on a floor (twice on the underlayer); hands 0.1 (bladder), 0.12
  (bowel with paper), 0.5 (without). Paper: four sheets from a `toilet-paper`-tagged stack in hand or in the place (a
  holder's roll is placed in the room, so it is in reach).
- **D41 — What the waste carries, and what W2 does not yet do (build W2).** `CarriedLoads` (`lib/cleanliness/`, a
  value over a plain record) rides `Soilable.carried` (site → organism → `{ load, from, actId }`): persisted with the
  deposits in whatever keeps the thing (`holder_snapshots` for a body and what it wears, wiped; a kept room's floor,
  kept), `spoiler: 2`, empty on every thing no infected waste or hand touched. A deposit's carried load goes with the
  dirt by the share a wash, brush or sweep takes. The waste carries each live `infect` affliction whose row drains
  `via: bowel`, at load 1 (the severity a contaminating event deposits; ×`inoculum` is what reaches food). The hands'
  carried loads enter `kitInoculum` and `tendInfection` through `Contamination.contaminate`, and a body takes them in
  by `Metabolic.takeInPathogens` (public, split out of `exposeToPathogens`). ⚠ The SOURCE does not yet ride into the
  food's payload or onto the eater's affliction (`carriedFrom`): that is D19's trace, W6's seat.
- **D42 — Pilot: D28's housetrained call pulled forward (build W2).** With the limit live, a housetrained animal that
  holds it would meet it, since its unseen going was W9's. `KeptAnimal.onMetabolismReconciled` empties it unseen at
  `need`, BEFORE the body's own read, so it is never woken by its need or held to the limit. The rest of D28 (an
  animal going where it stands, `fends`) stays W9's.
- **D43 — `drainReserveByEffect` is a public `@hook` on `Vitals` (build W2).** Typed as a protected override through
  the Vitals class, it collapsed `Creature`'s mixin type to `never` (two declarations of Vitals' privates
  intersecting); a public hook in the interface, called only by the effect channel, is the shape `wake` already has.
  `Condition`'s reserve effect gains `via?: 'bowel'`; salmonella, e-coli, perfringens and staph-aureus state it.
- **D44 — The `need` wake and the ladder (build W2).** `WakeCause` gains `need` (its own line); a sleeper that holds
  it wakes at `now` after the reconcile, and `ExertingMixin.noteUrgeSaid` marks the cue said so *You need to go now.*
  is not said twice. `Character` swallows it inside the night, as it does `harm`.
- **D45 — Food rows read per kg, fixed (build W2; D33's carry-over).** Under D33's per-kg reading, 51 edible rows read
  above 60 % residue because they listed one or two nutrients (a serving's grams, or a g/L sugar Maturing reads). Each
  now states its composition per kg — the trail ration (and its spoiled twin) water 12 % · carb 48 % · protein 15 % ·
  fat 20 %; meat, offal, organ, gut, casing, vell, fish; the fats; honey and fermented honey; malt, grist, green malt,
  steeped barley, kok-saghyz root, root vegetable, dog-bread, black pudding, sausage, blubber; levain and bran gain
  water (and bran fat). ⚠ The worts, musts, mead, white wine, ale and lager gained `water` ONLY: their `sugar` is
  g/L and `Maturing` reads it. Hay reads 64 % honestly (it is roughage). The muscle rows take no `fat` (their
  `composition` carries it). The 51: white, mead, lager-wort, wort, grain-distillers-wort, distillers-wort,
  dark-rum-wort, light-rum-wort, honey-must, white-must, red-must, hay, fermented-honey, kok-saghyz-root,
  steeped-barley, lager, green-malt, ale, malt, grist, casing, vell, root-vegetable, organ, gut, honey, offal,
  stew-meat, the eleven muscles, fish-flesh, spoiled-ration, black-pudding, trail-ration, sausage, blubber,
  olive-oil, tallow, leaf-fat, dog-bread, bran, levain.
- **D46 — `Midden.receivePour` (build W2).** `pour pot into midden` heaps refuse, compost or urine as compost, to what
  the heap holds; anything else pours as into any holder. The `WasteSink` protocol (and `Midden.takeWaste`) is W3's.
- **D47 — `lint:material-classes` (d) +15 (build W2), not in the plan's list.** D25's paper is a material TAGGED
  `toilet-paper`, so a printed sheet or a ream is never spent: one new row, `organic/toilet-paper`, that `extends:`
  paper and authors only its identity. The 15 are paper's own blanks counted again on the child; authoring them would
  invent chemistry paper does not state. Caller audit: no `has<Capability>` site added; the one reader is
  `paperInReach`'s `hasTag`. ⚠ Put to the owner at the MR beside D35. The chamber pot and cup are `Receptacle` rows
  (an open bulk holder by class) — `interiorBulk: true` on two more `CraftVessel` rows rose `lint:row-repeats`.
- **D48 — The toilet's lines (build W3).** A flush says *You use the toilet, and flush.* + the urine clause when the
  bladder went + *There's no paper.* when the bowel went without, then *That's better.* on its own line (the lounge and
  café transcripts). A toilet that won't flush says *The toilet won't flush.* ALONE — the transcript lists it so, and the
  body did go (the bowl keeps it); the room sees *X uses the toilet.* and, only on a flush, *The toilet flushes.*
  ⚠ For the owner: whether *That's better.* also follows *won't flush* and *no paper* (the transcript shows those two
  cases as one line each).
- **D49 — `Toilet` is a `Thing`, not a `Good` (build W3).** `SoilableMixin(DurableMixin(SuppliedMixin(BulkableMixin(
  Thing))))`, `fixedInPlace` — a tap's reason: plumbed in, nobody's chattel. `FixtureMixin` (self-seating) is not
  wanted; rows place it by `props:`. The bowl is its bulk interior (3 L on the row): what it could not flush stands in
  it as `urine` or `waste`, with the parts and the carried pathogens on the payload (`BulkPayload.waste`), so an
  unflushed bowl smells by its material and the next good flush takes it whole. `flushL` (9) is the row's cistern.
  W6's *dirt with a name on it* for an unflushed bowl is still W6's to add on top.
- **D50 — `full` is an outcome (build W3).** Whether a bowl that is full could flush is async, so the plan does not
  refuse: `Toilet.take` answers `flushed · kept · full`, and on `full` nothing went (stocks, paper and hands untouched)
  and the controller words *The toilet is full.* with no room line.
- **D51 — The sewer's load is runtime (build W3; P6, the owner's *nothing persisted per use*).** `Conduit.takeWaste`
  adds `(solids kg + urine L × 0.1) × 3600` load-seconds to a stock in transit that releases first-order over
  3600 game-seconds, read by `dischargeLoad()` beside the row's constant (a ¼-kg flush lifts the outfall's 0.6/s by
  ~¼ at peak). Three in-memory fields, never filed on the water ledger: a restart or an unload loses at most a few
  hours of sewage in transit. Module constants in the water pack, not settings (no dial a player or an operator needs).
  `receivedCarrying()` reads the pathogens in transit for the drive; reaching drawn water stays the deferred seam.
- **D52 — `SuppliedMixin` (build W3).** The whole premises → supply → pipe → head → share resolution moved, plus
  `drawSupplyL`, `supplyAvailableL`, `pipeRunFor` and an `onSupplySettled` hook (a tap brings its hoses current).
  `WaterFixture` keeps its valve (`supplyStateNow` override), hardness, chemistry, bulk overrides and verbs.
  `resolvePremisesPath` asks the end of the containment walk's `Location.premisesPath()`. `lint:silent-catch` fell 2
  (962 → 960, re-pinned).
- **D53 — Who drains where (build W3).** Every Terminus claim on the city intake cites the Wharfside outfall as its
  `wasteSink` (fourteen districts, Seznick House and the bathhouse by inheritance); ⚠ Hinkley Hills' district claim
  does too — the outfall's own extent is the realm root, and the alternative (a cesspit per lot) is the frontier's. The
  realm root does not (it would sewer Hearts Delight and Rejection). A Midden sink serves the parcel it stands on.
- **D54 — `wash` with soap is not W3's (build W3).** The plan's command layer gives bare `wash` a cleanser default
  (soap in reach) and the *, with soap* suffix, but no wave owns it; it lands with the soap dishes (W8). ⚠ Product
  note for the owner: the shipped hand-wash line is *You step to the washbasin to wash your hands.* (begin) and *You
  scrub your hands clean under the water.* (done); the transcript's *You wash your hands at the basin, with soap.* is
  neither, so "adds *, with soap* to the shipped line" needs the owner's word on which line.
- **D55 — `Basin`'s film (build W3).** A wash at a `Basin` (its `drawWaterFor`) leaves 0.003 of `grease` with no name
  on it — thirty-odd washes mark it. The generic washbasin and the bar's glass-wash basin are `Basin` rows; the
  testbed basin, taps, standpipes and the tub stay `WaterFixture`.
- **D56 — the single-line outcomes and the soap line (build, orchestrator; settles D48 and D54).** B5 decides both:
  the transcript shows *The toilet won't flush.* and *You use the toilet, and flush. There's no paper.* each ALONE, so
  neither is followed by *That's better.* — ship as shown. For soap, the requirements' general rule (*every bare `wash`
  with soap in reach adds ", with soap" to the shipped line*, requirements § the surface and § the commons) wins over the
  transcript's paraphrased example: the shipped bare-wash line gains *, with soap*, its words otherwise unchanged. Soap in
  reach for a bare `wash` lands with W8's soap dishes. Flagged for the owner at the MR as a wording the owner has not seen.
- ~~**D57 — `showOut`, not `vacate` (build W4).**~~ **Superseded by D140.** Every vessel already answers `vacate(slot, candidate)` (`Slotted`,
  a seat's), so one object cannot carry the plan's `Vacating.vacate`. The protocol keeps its name (`VacatingMixin`,
  `MixinApi.isVacating`, `Mixins.Vacating`); its one method is `showOut(occupant)` — the TPA booth's own word for the
  same act, now the kernel's. `Avatar.onLinkdead` asks it before the `parked` return, on both the drop and the
  sign-out paths; a guest is destroyed first and never asks.
- **D58 — the latch (build W4).** `Stall` = `LockableMixin(Booth)`: `opensFor(mover)` is true only for whoever is in
  the stall (the bolt is on the inside face), `isLocked()` is the bolt AND an occupant (an empty stall never reads
  locked — after a restart, after the gate took a body out), and the last agent out draws it in
  `onContainableRemoved` — by the way or by the gate alike — and reads the row's `unlatchedWords` (*You unlock the
  stall and step out.*). `out` from an unlatched stall says nothing to the mover (the Move doctrine; the transcript
  gives no line). ⚠ For the owner: `lock stall` from OUTSIDE answers the shipped *You have no key that fits the
  stall.* — no new line was invented; the transcript has none for it.
- **D59 — the occupant's line is the row's (build W4).** `Booth.enteredWords` (said in `onEntered`, before the
  arrival look) carries *You step into the stall and close the door.*; the TPA booth states none (W9: the rider
  reads no line saying they moved). The restroom's lines are the stall kind row's `doorWords` (*X steps into a
  stall.* / *X steps out of a stall.*).
- **D60 — the flush is overheard (build W4).** In a stall the room's peers are the stall's own occupants, so
  `relief-peer-toilet` reaches nobody; `ExcretionDone.enclosure` names the stall the toilet stands in, and
  `RelieveController` hands `Booth.overheard(line)` the new row `relief-peer-flush` (*The toilet flushes.*) — a scene
  from the booth to its place, the `chime()` shape. Never the use, never the output.
- **D61 — *occupied* is a row the class names (build W4).** `Booth.occupiedReason` (authorable, the class's default
  per subclass): the TPA booth's G1 literal moved word for word to `/system/tpa/reasons/booth-occupied`, the stall's
  is `/generic-objects/reasons/occupied-stall`. `canEnter` returns the `EntryVeto` refusal and the crossing words it.
  A `Booth` row naming none throws at the second entry (an authoring error, never a silent admit). `use-stall` is
  the platform row `relief-use-stall`, chosen when the place holds a `Booth` with a `Toilet` in it.
- ~~**D62 — a drop in a TPA booth is a show-out (build W4).**~~ **Superseded by D140** (a drop does nothing special, as on master). `TpaBooth.showOut` overrides the kernel's to keep its
  arrival waits and `shownOutWords`, so a dropped occupant leaves in the booth's show-out words (*The console in the
  TPA booth chimes twice, and X steps out.*) — the TPA booth's existing line for a show-out, now also said on a drop.
- **D63 — `out` is a default alias (build W4).** The transcript's bare `> out` answered *I don't understand 'out'*: a
  vessel's way out is synthesized, never in its exit map, and `out` was no alias. `MobileMixin.defaultAliases` gains
  `out` → `go out` beside the twenty cardinals (removable, as they are) — it serves the stall, the booth, a coach and
  W5's drop-in room alike.
- **D64 — the stall's shape (build W4).** `Stall` composes `PropsMixin` itself: no vessel composes a props half (the
  TPA booth rows' `props:` lines are inert, as they were before this build — untouched, recorded), and a stall is born
  with its toilet. The row states **no `interiorVolume`**: partitions short of the ceiling are no cabin, so the stall
  shares the restroom's air and light (with a volume, the world check found it pitch dark and cold inside); the cost
  is that the occupant's arrival look reads the restroom's description. `register: definite` makes the shipped lock
  line *You lock the stall.* (the transcript's) rather than *You lock a stall.* The paper holder left the stall's
  `props:` (a bare `props` entry encloses, and a `Fitting` is no container): W8 places holders and their rolls.
- **D65 — `lint:reachability` arm R is red on this branch, 6 rows (build W4).** At W3's tip it was 5 (W1/W2's rows:
  prunes, toilet paper, chamber pot, cup, paper holder — commits `28d93eba9e`, `27b8693dd7`); W4 adds the stall. Each
  is reached by W8's restroom/shop rows (and Pilot's prunes by W9). Not fixed by inventing placements here; W8 must
  close all six. ⚠ Also: with several stalls `go stall` binds MQL's first match, which may be the occupied one — the
  sheet's *into a free stall* has no free-stall preference in the shipped grammar. W8 (three stalls) decides.
- **D66 — the cold hall is honest; the drives re-stage (build, orchestrator; diagnosis 2026-12-21).** Master's
  baselines (soak, b4928c0603) show mind step 3 and one-clock 7a–9 green on master and red here; cleanliness (20),
  mind 9/13/15, and the three skipped files (set-by-law setup) are red on master too. The two that are ours come from
  W0's honest shiver billing: the testbed HALL/SHOP are unheated `premises` whose doors stand open to a 268 K winter
  plaza (`scaffold.ts:114`, `hall-doors.yaml open: true`), the harness bodies are undressed, and master's own log reads
  `core 300.46 K, air 269.1 K` (below the 301 K hypothermic line). Shiver at the 3× basal cap (~255 kcal/h total)
  empties a fed body in 5–7 game h; no double billing (one `thermalRegStamp`); `parched` is the dehydration clock
  master's Q10 had cut to 0.42×. → W10 re-stages: dress every person kept in the hall/shop across jumps (`dress()` /
  WINTER_COAT) or feed+water between jumps; mind step 3's `testharness air-pin 293` does not reach the body's air
  (master reads 269.1 K under the pin) — fix the staging or the pin. `Metabolic.ts` unchanged.

- **D67 — one sentence serves `elsewhere` and `none`'s nearest (build W5).** D14 gives `elsewhere` one string, and the
  transcript needs it twice: inherited, *There's no restroom here. The restroom is downstairs.* (a sentence, the
  lounge's); under a `none`, *There's no restroom here. The nearest is the public convenience on <street>.* So an
  elsewhere is the author's whole SENTENCE, and `relief-none-here` says it after its first sentence
  (`{% if nearest %} {{ nearest }}{% endif %}` — W2's row said `The nearest is {{ nearest }}.` around a noun). The
  general store's zone authors *The nearest is the public convenience on the market square.*; its shop floor says
  `none`. Every approved line comes out word for word.
- **D68 — `lint:restrooms` (build W5): a place born with a toilet answers itself.** D15 named two ways to answer (a
  restroom-door kind on an `exits:` entry; `amenities.restroom` on the row or a zone above it); a restroom with
  toilets (the convenience, a home's bathroom, a stall's room) would have counted as unanswered. Answered also: a
  `props:` entry whose class is a `Toilet`, or one born with one (a stall). Indoor is D15's: the class roofs by
  default (a `roofDefaults()` override, derived as `lint:biome-sky` derives it) or the row declares a roof that is not
  `none` — so an undeclared legacy interior (the bakery) is not yet counted, and a roofed open place (the awning) is.
  Census **147 of 155**, pinned as `UNANSWERED_CEILING`; W8's lounge `elsewhere` lowers it (re-pin there). The next
  content build drives it to zero.
- **D69 — the drop-in's shape (build W5; D13 made concrete).** The copy is named by its KEY (`zoneNaming: key`):
  the door's place's premises + `/` + its direction (`/world/terminus/city/market/cafe/restroom`), so the restroom's
  zone stands UNDER its host — inheriting the district's zone chain — and on its parcel (`joins: parcel`); the room is
  `<copy>/room` (`asIdentityPath`, `referenced`: the location graph's copy node and map claims name it). The location
  graph records the copy once per key per run (its rows never change). `DropInWarren` =
  `Singleton(ZoneMinting(CirculationWarren))`; its row authors `extent` (the zone row), `room`, `wayOut` (the kind of
  the room's `out`, whose `messageIn` is *X comes out of the restroom.*). Occupancy counts any body (`isAgent`), not
  only a player's. ⭐ `DropInRoom` is NOT a `WarrenMember`: a body captured in a warren member is landed through the
  warren's HOST, and a drop-in has none — so it keeps its door and warren as runtime refs (`standBehind`). A drop and a
  sign-out walk the occupant out first (D57 — superseded, D140: a dropped body stays in the room); only a crash with somebody inside captures the room, which restores to
  the realm's default start (the shipped backstop). One-at-a-time is the room's `canEnter` (the `Booth` shape), its
  row's `occupiedReason`; its two self lines are the row's `enteredWords` / `leftWords`.
- **D70 — `excretionPlanFor` is async (build W5).** The place's answer walks zones (`ZoneApi.getEnclosingZone`),
  which is async; `RelieveController` awaits it. No other caller.
- **D71 — the light and the two ratchet rises (build W5).** The drop-in hangs a `wall-light` (a `SconceLamp` row,
  `on: true`, `adornments:`), an object because it must burn anywhere a door stands: a place's `lighting:` is the
  WIRED light, read at the row's template path, which for a minted room names no premises (dark everywhere). The
  convenience hangs the same light. Two rises on `lint:row-repeats`, audited in its source: thing +1 (`on: true`, the
  13 other rows are lights in four packs; a kind they all extend is the next content pass's) and idea +2 (the warren
  row's `zoneNaming: key` / `joins: parcel`, which `lint:locations` rule 2 requires AS WRITTEN; the four other rows
  stating both are residential programmes). ⚠ For the owner at the MR beside D35/D47.
- **D72 — kernel seams the plan did not list (build W5, B1).** `DeferredDestinationExit` gains `liveDestination()`
  (the far side THIS exit faulted in, or `null`) and the `destinationRow()` hook (the far side a KIND's row knows),
  which `Exitable.applyExits` binds a destination-less entry with; `DropInDoor.peekDestination` answers the live room
  only (the base reads the shared room ROW's path: with one restroom standing anywhere, every drop-in door of the kind
  would answer it). ⚠ `DormDoor` and `FloorStairExit` share that latent shape (a class row read for a multi-copy far
  side); not changed here — eleven subclasses read the base, and narrowing it for all is its own audit; `ExitInstruction.destination` is
  optional and the floorplan readers treat a destination-less way as leading out of the plan. `Amenities` is the
  validated record value class (the `HorizonOverride` precedent) on `Location` and `SpatialZone`; `AmenityAnswer` is a
  union type. Gate teaching: `lint:census` reads `room`/`wayOut` and resolves `occupiedReason` as a `reasons`
  document; `lint:reachability` cites `in:` (a placement target, as `on`, for W8's rolls). `lint:reachability` arm R
  falls 6 → 5 (the stall is placed by the convenience; prunes, toilet paper, chamber pot, cup, paper holder remain —
  W8/W9's).
- **D73 — the Terminus content (build W5).** The café (`market/cafe`, southeast off the square) — a door marked
  RESTROOM, the first drop-in; the public convenience (`market/convenience`, southwest) — two stalls, a basin, the
  light, *the city's elsewhere*; the general store says `none` and its zone names the convenience. Both rooms
  `extends: /stuff/place/thick-brick-and-slate`. Their descriptions are content.
- **D74 — the drop-in has no paper holder yet (build W5).** The W2 holder row (`/stuff/thing/fixture/fitting/
  paper-holder`, a `Fitting` offering `placements: [in]`) THROWS at clone — `in` encloses and a `Fitting` is no
  container (`Placing.ts:722`) — so no room can be born with it (the reason D64 took it out of the stall, and the first
  world check's *Something went wrong* at `go restroom`). The drop-in room places its toilet, basin and light; the
  holder (and a roll in it) joins when W8 settles the holder's shape (D25 says a small container; the sheet's
  `put roll in holder`). Until then a bowel movement there says *There's no paper.*, honestly.

- **D75 — the census of `by`-passing callers (build W6).** Read site by site, the shipped `by` meant WHOSE
  matter it is (the blood sample's donor), never who left it: the bleed and a wound (`Vitals` — the bleeder; a
  treater's hands — the patient), combat (the target's blood on both bodies), butchery and slaughter (the carcass,
  the animal), a tap (manure and milk — the animal), `testharness soil` (none). ⚠ The plan's crumbs and craft/tap
  "names the maker" were wrong: `leaveCrumbs` and every recipe's `soilFrom` pass no `by` (nobody's). So: a body's
  BLOOD is always an accident (derived in `soil`, the one writer — fortune, not choice); an animal's or a carcass's
  name matches no `person` cast; the limit passes `accident` itself (`soil`'s sixth argument, `soilBodyPart`'s
  seventh). The named, avoidable producers are this build's alone: `relieve here`, a kept bowl, the hands after.
- **D76 — what takes the name (build W6).** A removal takes a deposit's name when the deposit is gone, or when
  somebody (`by`) took at least half of it — a soap wash rarely takes all, and the residue must not keep a washed
  hand "unwashed". A removal by nobody (a rinse, traffic) leaves the name on what remains. A cleaning raises ONE
  `tidy` per leaver however many kinds and sites it took (gathered until its first await). Who washes rides
  `WashSpec.by` (the wash protocol passes the actor; a body's own hand wash passes itself); `sweepUp(by)`,
  `Toilet.take(load, by)`, `flushWith(extra, by)`, `removeSoil(…, by)`.
- **D77 — every commons beat needs a norm, and `onShift` is interim (build W6).** Decision 28 applied to all three
  seats: `tidy` and hands-`soil` fire only where `normFor('upkeep')` resolves (the default: *marked* in a place that
  holds a toilet, standing or in a stall), as found-`soil` does. `onShift` = the cleaner is on shift for a house that
  operates this place (`EmployedMixin.onShiftLocations()`, new) — W7's `keeps` narrows it to the seat's places.
  `staff` (hands) = on shift for a house operating a place whose norm says `staffWash`.
- **D78 — six seats now, seven at W7 (build W6).** `NON_DURABLE_SEATS` gains `SoilableMixin`, `HygieneMixin`,
  `VitalsMixin`; `EmployedMixin` (the shift judged at clock off) lands with `judgeShift()`, since a seat with no
  caller would trip the ratchet's FALLEN check. `NON_DURABLE_SEAT_CEILING` 3 → 6, with the caller audit written in
  `check-characterization.ts` (every file that calls `occurred` and why it is the one place the facts live).
- **D79 — the kept bowl (build W6; D49's carry-over).** What `Toilet.take` keeps soils the toilet's own `bowl` site
  (the floor's rates, D40) with the user's name and the waste's carried load; the flush that takes the bowl clears
  it `by` the flusher — the next user's working flush is a `tidy` for them. ⚠ For the owner: that credits *Cleaning
  Up After Someone Else* to whoever flushes another's bowl (the plan's D17 says so; the requirements do not show it).
- **D80 — the place's arrival hooks (build W6).** `Location` gains `onEntered` / `onExited` (the crossing's post-move
  notices; before this only subclasses had them — `DropInRoom` and `Tombstone` now call `super`). Arrival asks each
  soilable thing here (floor, toilet, basin; never a body) and only when one remembers a leaver, so an ordinary step
  costs a contents scan; `Booth.onEntered` asks its own (a stall's toilet) against its place's norm. Departure asks a
  body carrying its own untold hand dirt, only from a place holding a `Basin`; the witnesses are the room it left
  (perception reads across the doorway — `holdersAdmit` stops at a place). `Toilet`/`Booth`/`Basin`/`Location` are
  imported on use where a static import would put a class above its own base in the graph.
- **D81 — the trace's carry (build W6; D41's carry-over).** The batch a hygienic maker makes carries `handCarried`
  (organism → load, `from` THE MAKER — re-sourced at the food: the hands that put it there are the carrier) for every
  organism the hands carried that survived into it, declared onto `BulkPayload` by `lib/cleanliness/CarriedLoads`;
  `takeInPathogens` stamps `carriedFrom` on the infection it starts (never your own); `VitalsMixin` raises `trace`
  once when the symptoms begin and clears it. ⚠ Only a crafted bulk or plated batch carries it (the bar's `serve`
  is `mix`); the manual build's mint and solid outputs do not, and the craft stamp has no unit test — W10's steps
  44-46 drive it. ⚠ For the owner: `organism` is the pathogen's own word (`salmonella`, `e-coli`), not the
  condition's name (`salmonellosis`), which would read *The salmonellosis that laid…*.
- **D82 — fouling (build W6, D20).** `relieve here` in a place whose `ParcelApi.ownerOf(premisesPath())` is a player
  other than the body records `harm` (`foul:<premises>:<act>`); the harm row's occurrence carries `foul: true` for
  that session prefix alone. A group's, an organization's or an office's place records nothing.
- **D83 — the matcher (build W6).** The Extra guard (`ownsItsIdentity`) now gates regard held BY and ABOUT an Extra
  and the telling in its chronicle, for every trope; a telling's variables add the beat's STRING params (`place`,
  `organism`), roles winning a clash. `PerceptionApi.witnessesOf(actor, { place?, exclude? })` is the harm ledger's
  read, moved (`AccountabilityLogic` calls it); `PerceptionApi` is exempt from `lint:object-verbs`.
- **D84 — `leftBy`'s four facts (build W6, P6).** On `SoilableMixin`, beside `deposits`: lands in whatever keeps the
  host — a body and what it wears in `holder_snapshots` (`reset: wipe`), a kept room's floor and fixtures with their
  keeper; depends on no other collection (identity paths only); empty on every deposit made without a `by`, which is
  nearly all. The told-once mark and the tidy gathering are runtime (P32). No new collection.
- **D85 — the wash names a dirt by its word (build W7).** `WashController.describeOutcome` read `removed`'s and
  `setNow`'s keys, which are dirt PATHS (*the /platform/dirt/feces comes out*); both now go through
  `MaterialApi.dirtKinds().wordOf` — the read `analyze cleanliness` and `sweep` already use — so *the feces comes out*.
  No path reaches a player from that line.
- **D86 — the shift's judgment (build W7; D17, D21).** `PositionData.keeps` — template paths, coerced (a non-path
  throws), round-tripped by `serialize`. The tally is the holder's (`EmployedMixin`, a private `Map`, never in
  `fieldMeta`): per house on shift, each kept place's worst band SEEN — read at the shift's start from places already
  standing (never loaded, P7) and at each clean the hand makes there (the band before it, reported by the dirt's one
  removal door, `removeSoil`, for a floor or a fixed fixture only — never a body or what it wears) — and whether the
  hand cleaned there. Opened by the engine at `clock on` and at a rostered shift's start; judged at `clock off` and at
  the roster tick's shift end; a `clock off` never fails on a judgment. A kept place past its norm NOW, or seen past
  it and never cleaned by this hand (somebody else covered), was let go → `soil` (the worst such place, its band);
  otherwise kept → `tidy` (the first judged place). ONE beat; a place with no norm, or one nobody has stood up, is
  not judged; a seat that keeps nothing raises nothing. The employer role is the house's proprietor, else the house.
  `Location.upkeepBand()` is the read: the worst band of the floor, what stands here and what stands in a stall here.
  ⚠ The plan's *a restart loses the tally* holds: no tally → judged on the clock-off reading alone (tested).
- **D87 — `onShift` narrowed (build W7; D77's interim).** `tidy`'s `onShift` is now *on shift in a seat that `keeps`
  this place* (`EmployedMixin.keepsOnShift()`): a bartender on shift washing the bar's restroom floor cleaned up after
  someone; the keeper on shift did the job. `onShiftLocations()` stays for hands' `staff` (a house operating a place
  whose norm says `staffWash`).
- **D88 — the nine rows (build W7; D22).** The commons seven in `morality-commons/content/tropes/commons/` (the folder
  cap: 21 + 9 = 30 > 25); Typhoid Mary and Fouling stay flat (23). The table's *no `duty`* is said by the seats'
  param shapes, not by the rows: a shift's beats carry `duty` and never `what`, `onShift` or `accident`, so a row that
  names `what: place` or `onShift: false` cannot match one (the matcher has no *absent* condition and needs none).
  *The smallest step* of renown is `frown` (a shipped emote, −1). Both hands rows are titled *Didn't Wash Your Hands*.
  `check-tropes` and `roster.test` read a shipped dir's subfolders. Schedule C is untouched (no row is in it).
- **D89 — the seventh seat (build W7; D78).** `NarrativeApi`'s `NON_DURABLE_SEATS` gains `EmployedMixin`, and
  `NON_DURABLE_SEAT_CEILING` 6 → 7 with its caller audit in `check-characterization.ts` (the holder holds the tally,
  the seat's `keeps` and the employer; its one caller is `EmploymentLogic`). `openShiftTally`/`judgeShift` are gated to
  the employment engine (`FromTemplate('/platform/idea/api/employment')`), `noteShiftCleaning` to `SoilableMixin`.
- **D90 — the Sump (build W7; drive steps 14, 22).** A staged dive bar in test-fixtures: the zone
  `/world/terminus/city/market/dive-bar` declares `norms: { upkeep: soiled }`; its bar room off the square's free
  `northwest`, a staged restroom east of it behind the `restroom-door` kind (one stall, a basin; a cardinal way — a
  named way must cross zones, and the first boot died on `out`), a `premises` kind row and its
  own lamp (the wall-light adornment would have been a third pasted line, `lint:row-repeats`), and a Business whose
  `keeper` seat (on the spot, 1z) `keeps` the restroom — a seat a drive can take. Both rooms answer where you go
  (`lint:restrooms` holds at 147).
- **D91 — the Extra guard admitted no player (build W7; a W6 defect, and species F1's trait check before it).**
  `ownsItsIdentity` asked *is the durable handle the identity path?*, but a signed-in player's durable handle is the
  spine's `<row>#<key>` (`Persistable.getDurableHandle`), never their identity — so in a world NO trope wrote a
  trait, a regard or (since W6) a telling for any player; the unit suites' bodies are not persistable and passed. Now:
  a body owns its identity when it has a minted one (identity ≠ row: a player, a named animal), or, sharing its row's
  path, when it is a singleton (its durable handle is that path: a Cast member). An Extra (no handle) and a herd's
  head (identity = row, handle `<row>#<key>`) are still skipped. Pinned in `roster.test` (a body whose handle is
  `<row>#<key>`); found by W7's world check, where every trope matched and none wrote.

- **D92 — into a free stall: the vessel decides (build W8; D65's carry-over).** `ExitableVessel.entryFor(mover)` (a
  `@hook`, default its own `getEntryExit()`) is what `go <vessel>` crosses (`LocomotionControllerBase`); `Booth`
  answers, when somebody else is in it, the entry of the first free booth OF ITS ROW standing in the same place, and
  its own door (which words *That stall is occupied.*) only when every one is taken. Neither the controller nor the
  binder chooses among vessels. ⚠ For W10 and the owner: with three stalls a second person's `go stall` walks into a
  free one, so drive step 8's *That stall is occupied.* is read with every stall taken.
- **D93 — paper and soap in reach (build W8; D74, D54's carry-overs).** A **fitted holder** is a kind
  (`/stuff/thing/kind/fitted-holder`: `/platform/thing/Vessel`, `fixedInPlace`) — a small open container, so a roll
  is IN it; the paper holder extends it and is born with a roll (`props:`), the soap dish extends it and is born
  empty (the lounge's own dish row is born with the chandlery's bar). Every stall row and the drop-in room place a
  holder. `Elimination.paperInReach` reads `PerceptionApi.reach` (`inventory`, `peers` — one level into open things),
  not a hand-rolled scan; a bare `wash`'s cleanser slot defaults to `~reachable:[material.soap]` and the controller
  drops a DEFAULTED cleanser when things are named (ruling 22: bare only); a hands wash with a cleanser says
  *, with soap* on the shipped begin line (D56).
- **D94 — the owner-only veto (build W8, F7).** `Container.canRemoveContainable(thing, to?)` — the kernel hook now
  hears where the thing is going (`ContainmentLogic` passes it). `HeldGoodsMixin` refuses `not-yours` (a reason ROW,
  *That isn't yours.*) when the thing has a holding on THIS fixture's book and the person at the far end (`to` or
  the first agent holding it) is neither the one it is held for nor its stamped owner; a move with no person at the
  far end is not a taking. The holding closes when the good leaves (`onContainableRemoved`). `get` words a veto that
  names a reason row by that row (`CommandApi.wordReason`), a sentence as it stands (the till). **Census:** `rack
  reclaim` and a consignment sale close the holding BEFORE the move — unchanged; the Stock counter's par goods hold
  no holding — unchanged; LettingWarren's boxed goods are refused to everyone but the tenant (that is what boxing
  for a tenant means); ⚠ a CONSIGNED good on a shelf, which a plain `get` took as theft (permitted, recorded), is now
  refused *That isn't yours.* — F7's reach, recorded for the owner. A `CheckRack.test` case pins the veto.
- **D95 — a locker is built in (build W8).** `Locker.fixedInPlace = true` (the class's own docstring said *a fixed
  holder*); three locker rows dropped the line (`lint:row-repeats`). ⚠ The lounge's weapons-check rack, which stated
  nothing, is fixed in place now.
- **D96 — the reclaimer (build W8, D24).** `Reclaimer` (`/system/arcana/thing/Reclaimer`) =
  `Singleton(WasteSink(ManaPowered(Slotted(Charged(Reserved(Bulkable(Thing)))))))`; `takeWaste` returns the flush,
  the urine and the bowel's water (1 − `dryFraction` 0.25) to `returnsTo` by `BulkableApi.transfer` through its own
  slot, then unmakes the backlog's dry solids at `dry kg × c(waste row) × (ashingK 773 − 293) ÷ η 0.85 ÷ 1 kJ/τ`
  (≈ 75 τ for a 0.15 kg stool) by `draw`; what it cannot pay for waits in its bulk slot. The plan's *the waste
  material's authored ashing temperature*: no material field exists, so `ashingK` is the reclaimer's row field.
  `sinkState()` is the line's `supplyState()` (a shut main → `off` → *The toilet won't flush.*). `serves` = the
  parcel its row stands under. `returnsTo` is a citation (`lint:reachability`) and read by the census. P6: its
  backlog lands in the restroom's `holder_snapshots` record (`reset: wipe`), empty on almost every save.
- **D97 — the restroom is a kept Locale (build W8, D23).** `PersistentHall`, not `PersistentRoom` —
  `lint:locations` holds `PersistentLocation` to rooms a player furnishes; one row, one place, one record keyed by its
  path. Its stairs are wired by `LoungeWarren.wireHostFixtures` (`down` / `up`, a live ref back to the host) and
  unwired with the bar's. The answer *The restroom is downstairs.* is the `/world/lounge` ZONE's `amenities:` (the
  lounge rooms, the bar, the office in one line). Its lamp is the lounge's own row (`row-repeats`: a third
  wall-light line). The anchor room's description gains *Stairs lead down to the restroom.*
- **D98 — the supplies (build W8, D25).** The bar's par: `toilet-paper` 600 (sheets — three rolls), `soap` 4 (bars),
  both from Restaurant Supply. Its counter stocks paper by the SHEET (a stack's count and price are per piece: par
  2400, 0.01 z — a roll is 2 z) through its own exemplar row, and the chandlery's `soap-bar` itself at 3 z (the
  general store's price; a restaurant-supply soap row extending it would need a pack dependency, `lint:pack-extends`).
  The Terminus general store (test fixtures) stocks the chamber pot (3), the cup (1) and prunes (1), so arm R's five
  are all reached here — prunes too, not W9. ⚠ Every price and par is a number the requirements do not give.
- **D100 — a restored container's born-with set goes whole (build W8; a kernel defect the restart found).**
  `PersistableLogic.clearSeededContents` destructs what a re-cloned content item was seeded holding before the record
  is applied — one level only, so a stall's seeded paper holder, destructed, set its own seeded roll down in the
  stall: every restored stall gained a stray roll. It now destructs depth-first (`destructSeeded`). Any staged
  container that stages a staged container had the defect.
- **D99 — ratchets (build W8).** `lint:restrooms` 147 → 144 (the lounge's rooms answer); `lint:reason-rows` 958 → 957
  (the `not-yours` row also words the parcel registry's code); `lint:row-repeats` thing 848 → 846. No rise.
- **D101 — the owner-only veto is a LOCKER's (build W9; fixes W8's D94).** `canRemoveContainable` and the book
  following the good moved from `HeldGoodsMixin` to `Locker`: a good held FOR somebody in a kept locker (the
  lost-and-found box, a check rack, a landlord's storeroom) leaves only with them; a consignment shelf composes the
  same custody base and asks nothing again, so a consigned good taken off a shelf is theft — permitted and recorded,
  its listing still standing — exactly as on master (soft limits; `Consignment.test` pins it, `CheckRack.test`'s
  veto case now runs on a real `Locker`).
- **D102 — a refused `get` says its reason once (build W9).** `GetController` remembers a container's refusal for
  the dispatch: a second refused match is tried silently and no *Nothing picked up.* follows (two items in the box,
  one *That isn't yours.*). Narrow: only the container veto; the carry refusals are unchanged.
- **D103 — a toilet wears in its VALVE (build W9; D26 re-shaped).** `mendOnePiece` prices a one-piece mend by the
  whole's mass (a broken 70 kg toilet wanted ~80 kg of its own stock), so `Toilet` composes `Assembled` and the
  toilet row's bill names one `role: wear` part, a leather `flush-valve` (`/stuff/thing/flush-valve`, generic-objects,
  0.2 kg). `repair toilet` mends it with a mending kit and leather stock; the trade it reads is the VALVE's recipe —
  trade-plumbing's `flush-valve` (leather, a cutting edge, `discipline: plumbing`), in place of D26's `water-closet`
  recipe, which would not have reached a part line. The Discipline row and the wiki guide grow to drains.
- **D104 — `tidies` (build W9, N14, D27).** One act a beat, in order: hand over what it carries (a player's good into
  the box by `checkIn(good, keeper, { ticket: false })` — the keeper is who left it there, the owner takes it back by
  the stamp; the house's glasses set down in the bar, where `restocks` busses them, not on the counter), note a broken
  toilet once a breakage, wash one surface `Location.pastNorm()` names with the room's own water (`CraftingApi.wash`,
  `by` the keeper — the `tidy` seat sees the job), fill an empty holder from what it carries, take what it WANTS from
  the back bar when it passes, collect the house's empty glasses (a vessel of one of the house's par categories) and
  a player's thing left where its owner is not; with nothing due for `dwell` (600 game s) take the next way of
  `round`. A ROUND OF WAYS (`south, down, up, north`), not `ctx.goTo`: the lounge's ways are wired at runtime by its
  warren. Not presence-gated (an empty restroom is still kept). Stands down by `Organization.isSeatManned(seat,
  besides)` (the new optional argument). Its words are the row's config. ⚠ **Product gap:** the requirements give no
  line for Stew restocking SOAP or washing a basin or toilet; those acts are silent.
- **D105 — the cleaner seat (build W9, D27).** `label: cleaner` (the approved noun; a label is required), `keeps:` the
  restroom only — the lounge rooms are copies of one row, which `keptAt` cannot read by path. Stew holds one place by
  a roster slot round the clock (station the bar): **24 z a day** from the bar's account; the opening advance (170)
  was not re-sized — the owner's number, noted on the row.
- **D106 — Stew's row (build W9).** A `Cast` on Constructa sapiens with no `extends:` (no person kind: no `fends`, no
  student clothes), `name: Stew`, `alternateNames: [Steward 6]`, the slate's keywords and dispositions (`honesty` for
  the slate's *candor*, the trait vocabulary's word), his look text written from the slate. No apron garment: no apron
  row the lounge depends on (the look text names it). Cast in the bar.
- **D107 — an NPC who needs to go (build W9, D28).** `fends` reads `relief` (`need` wanted, `now` pressing, no
  `because` — the post sees only the move). The errand follows the body's own answer: `excretionPlanFor`'s refusals
  now carry facts — the stall's word (`relief-use-stall`), the door's way (`relief-through-door`), the place
  (`relief-elsewhere`'s `at`) — and the NPC types `relieve`, `go <stall>`/`relieve`/`out`, or goes through the door;
  an elsewhere is an errand teleport the post sees as *steps away* and the return as *comes back* (the move's cause
  words). It washes when its post's `staffWash` says so. ⭐ An `amenities:` elsewhere may name its place (`at:`), the
  lounge zone's does; an author surface addition the requirements' *the elsewhere it points at* describes.
- **D108 — an animal goes where it stands (build W9, D28's rest).** A body that does not hold it (`holdsIt` false),
  at `need`, soils the floor or ground — urine as urine, the bowel as `manure` — by nobody (an animal is not judged by
  the commons), with no line, and is emptied. No `addOrganicMatter`: nothing shipped converts a dung mass to a soil's
  organic-matter fraction, and swept manure already goes to the field. The kernel tests' bodies hold it by default now
  (a `Person` fixture); the animal case is pinned.
- **D110 — what the world found (build W9).** (1) The restroom's floor was the default EARTH floor — *Water on a
  floor like this only makes mud* — so neither a player's `wash floor` nor Stew's mop could clear it, and Stew mopped
  every beat: the restroom row now lays a worked terracotta floor, and `tidies` washes a surface once a visit and never
  one its kind refuses (`washRefusal`). (2) A hand on an errand types no alias: `out` is a player's (D63), so the NPC
  goes `go out`. (3) ⚠ For W10's step 15: `stage(toilet, 'setCondition', …)` on an ASSEMBLED toilet lowers the
  whole's own gauge, which `repair` (`mendAssembly`) never restores — a staged toilet stays broken after a sound mend
  (*It's already sound*). Real wear goes to the valve line and mends (`Toilet.test` pins wear → broken → mend →
  flushes); the drive needs a stage door for a line's wear, or the kernel's assembly mend should restore an
  undecayed whole — not decided here. (4) `clock off` is refused in the restroom (*You'd have to be where they
  work*): the restroom is not an operating location of Dave's Bar, so the cleaner clocks on and off at the bar.
- **D109 — ratchets and gates (build W9).** No ratchet rose. `lint:reachability` classifies two new config fields as
  CITATIONS (`holder`, `lostAndFound`). The lounge seed tests name Stew.
- **D111 — a place the seat keeps is where it works (build W10a; D110 (4)).** `clock on`/`clock off` count, for each
  seat held, the places its `keeps` lists as that seat's working places (`EmploymentLogic.clockImpl`): the lounge's
  cleaner clocks on and off in the restroom; a bartender of the same house still clocks at the bar. `apply-clock.test`
  pins both halves (proven red without the fix).
- **D112 — a stage door for wear (build W10a; D110 (3)).** `stage(path, 'wear', n)`: `TestHarnessLogic`'s stageable
  methods gain a Durable's `wear`, so an assembly wears in the part its bill says wears (the toilet's valve) and
  `repair` mends it. `mendAssembly` is unchanged.
- **D113 — the drop-in restroom's floor (build W10a).** The drop-in room lays a worked terracotta floor (`floor:` on
  `drop-in-restroom/room`): behind a door over a farm's earth too, a restroom's floor is never the ground's. The other
  new restrooms were checked in the world: the lounge's (terracotta, W9), the convenience and the Sump (plain floors
  that wash). A third pasted `floor:` line on the convenience would have risen `lint:row-repeats` (place 419 → 422),
  so it was not added — its floor washes as it is.
- **D114 — the census drives re-staged (build W10a; D66).** mind step 3: both bodies dressed (`dress`) and the fed one
  fed before the hour; mind step 11: the gin absorbs for thirty game minutes, then both sleepers' bladders and bowels
  are emptied (`stage … setBladderL 0`) before bed; one-clock: the medic is dressed in `beforeAll` and fed and watered
  (`nourish`) before steps 4 and 7a–9. `testharness air-pin` was not touched (one-clock 3 reads green with it).
- **D115 — a shut stall is the room's for light and smell, never sound (build W10a).** The drive found every thing in a
  shut stall reading *something* (`look toilet`, and `repair toilet`/`smell toilet` naming *something*): a shut vessel
  drops its way from every walk. `ExitableVessel.passesShut(channel)` (a `@hook`, false) is asked by
  `getObviousNeighbours` when the walk names its channel (`ObviousNeighbourOptions.channel`, passed by the vision and
  smell walks); `Stall` answers light and smell (its row: *partitions that stop a foot short of the ceiling*) and keeps
  its sound in, so nobody outside hears more than the door and the flush. `Stall.test` pins it (proven red).
- **D116 — the toilet's bill names its bowl (build W10a; D103's carry-over).** `look toilet` read *It is made of a
  leather valve.*: the bill named only its wear part. The row now names a structural porcelain `bowl`
  (`/stuff/thing/toilet-bowl`, a `Part` row in generic-objects) beside the valve — *It is made of a porcelain bowl and a
  leather valve.*; wear still goes to the valve (the declared `wear` part).
- **D117 — the test tools the drive owed (build W10a).** `testharness body` reports `elimination` (bladder, bowel,
  urge, whether the kind voids) and `reserves` (satiation, hydration %); `testharness afflict` with an infection row
  takes the organism in as a load (`takeInPathogens`, load 1) — a bare affliction record with no `pathogenLoad` cleared
  at the next read, so a staged salmonella never took.
- **D118 — `lint:wire-content` 139 → 140 (build W10a, test-only).** `sanitation.dirty` drives the lounge restroom, the
  café's drop-in, the convenience, the Sump and a newbie-wilds cottage — the restrooms the build shipped are its
  subject; the scaffold has none.
- **D119 — the limit's floor was nobody's accident (build W10a; a W6 defect).** `Floor.soil` overrode the dirt's
  `soil` with five arguments and dropped the sixth, `accident`: the limit soiled the floor as an ordinary mess, so a
  witness washing it played *Cleaning Up After Someone Else*, never *Covering for Someone*. The floor passes it through;
  `Floor.test` pins it (proven red).
- **D120 — the underlayer is what the legs wear (build W10a; D5's limit).** `underlayerPart` read the waist slot's part
  — a biped's waist is a carry slot with none — then the trunk's root part, which nothing is worn on: the limit soiled
  bare skin under the trousers. Now: the waist slot's part, else the first limb the body walks on (legwear covers it),
  else the trunk.
- **D121 — the first beat after a night's logout says the urge (build W10a; the transcript's *After a night's logout,
  on the first beat: You could use a restroom.*).** The night a logout bills is reconciled before the socket is
  listening, so the ladder's *worse* was said to nobody and the player read nothing. `Avatar.enter` (a fresh login, not a
  reconnect) now has the body retell its urge after the night's line: `Exerting.retellUrge()` starts the urge ladder
  again from nothing and says the band as it stands (the cramp when cramping).
- **D122 — a valve worn thin won't flush; it never wears through first (build W10a; D103's carry-over).** A toilet broke
  only when its valve wore THROUGH — the same threshold that FAILS a count-1 member — and `repair` refuses a failed
  member (*The valve has failed… Fit a new valve.*), so no worn toilet was ever repairable in play (the unit test mended
  the line directly); with the valve failed the flushes wore the bowl. `Toilet.isBroken` adds: a wear-role line at or
  under `VALVE_WORN_AT` (0.3) — no flush, so no more wear, and `repair toilet` mends it. `Toilet.test` pins it (proven
  red). The drive stages wear 0.75.
- **D123 — Stew picks up only what his hands hold (build W10a; D104's carry-over).** Two empty pints in the restroom:
  he collected both, the second was set down (*Stew sets a pint glass down.*), and the next beat collected it again —
  a keeper going round in a circle on the spot, who never reached the bar, the box or the back bar again. `tidies` asks
  the carrier first (`wouldSetDown`) for glasses, left things and the supplies it fetches.
- **D124 — a restroom errand ends when it is done (build W10a; D107's carry-over).** `fends` saw to the worst
  discomfort each beat and went back only when nothing pressed; Dave, shivering in the unheated lounge, relieved himself
  and then stayed in the restroom dressing for the cold forever (*Dave steps away.*, never *comes back*). Away on a
  restroom errand (`NPC.isAwayForRelief`) with the need answered, the brain goes back to the post (*goes back to work*)
  and sees to the rest from there. `NPC.relief.test` pins it (proven red).
  Back at the post by any other road (the roster tick brings a hand to its station), the errand is over: no
  *comes back* from where it already stands.
- **D125 — a round step refused is skipped (build W10a; D104's carry-over).** `tidies` held on a refused way and tried it
  again every beat; the round's place in it is runtime (P32), so a keeper restored in the lounge began at `south` — the
  bar's way, which the lounge does not have — and never moved again. A refused way is skipped and tried next time round.
- **D126 — hands that come up clean carry nothing (build W10a; D41's carry-over).** What a site's dirt carried went with
  it by the share taken, counted over everything on the site — a soap wash leaves a film, so hands scrubbed *clean*
  kept a share of the salmonella, and the drink made after washing still carried it (drive step 45). A site whose band
  is `clean` after a removal keeps no carried load. `Elimination.relieve.test` pins it (proven red).
- **D127 — three errors the drive's server log showed (build W10a).** (1) A session closed in a stall: `onLinkdead`
  walked the body out while it was being retired and threw on the destroyed body — a body SIGNED OUT leaves the world and
  the stall with it, so it is walked out only on a drop. (2) The place's departure hook read a drop-in room the last
  body's leaving had already torn down (`holdsBasin` on a destroyed place). (3) `DropInWarren.sleepHolding` read a torn
  holding's zone as `null` when it is `undefined`. Each guarded. ⚠ Not ours, seen beside them: `EmploymentLogic: house
  card issue failed — actor.getCarriedContents is not a function` (twice).
- **D128 — the errand's way back presses (build W10a; D124's carry-over).** Back from the restroom, *goes back to work*
  was `wanted` and tied with the rail (`restocks`), which won — a barkeep stood in the restroom restocking from there.
  Away on a restroom errand with the need answered, the way back is `pressing`.
- **D129 — an NPC washes by its work's norm, not only its post's (build W10a; D107's carry-over).** Dave keeps the
  office, whose norm says nothing; the bar's says staff wash, and he is on shift for the house that operates it. The
  wash-up read only the post, so Dave came back unwashed. `Hygiene.washesForWork()` (the hands beat's own rule, now
  public) is read beside the post's norm. `NPC.relief.test` pins it (proven red).
- **D130 — a worn toilet stays worn across a restart (build W10a; the AC *Everything above survives a restart*).** A
  restore applies one merged field blob, the parts before the whole's own gauge; `Assembled.setCondition` sets every
  line with the whole, so the replayed gauge (1) mended every worn line — the worn toilet flushed after the restart.
  An unchanged own gauge now moves no line (the runtime callers that restore a set change it). `Assembled.decay.test`
  pins a worn part through capture and restore (proven red).
- **D131 — a made body runs on no food and keeps no heat (build W10b; the W10a finding *Stew starves*).** Stew's
  species composes no `Physiology`, yet his body drained food and water like anyone's and he read *the body of Steward
  6* in two game days. `Organism.isMadeBody()`: a body on a machine's lifecycle — `powered`, `unpowered`,
  `destroyed`, the states the constructed people's row declares and Stew's row stands in. Metabolism
  (`runsOnFood`) runs no digestion, basal drain, flesh, lean, micronutrient or marrow step for it, and its coupled
  recovery costs no fuel (endurance still comes back); thermal regulation (`regulatesHeat`) lets its core drift to the
  air with no shiver, sweat, work heat or thermal harm. It stays a living body in every other sense (it acts, tires,
  is harmed; `isLivingBody` is unchanged). ⚠ Not keyed on the absent `Physiology` capability: 121 test files build a
  living body on the bare `Species` base, and that gate turned their bodies off (first-aid's hypothermia went red).
  Every construct: the one row (`constructa/constructa/sapiens`) is cited in content by Stew alone; the three drives
  that make a player a construct (`testharness species` in sleep, species, organism-sleep) leave its lifecycle
  `alive`, so nothing changes for them. `Metabolic.construct.test` pins it (proven red). The drive no longer feeds Stew
  (`nourishCast(STEW)` ×7 gone); step 37 reads his food and water at 100 with no condition.
- **D132 — the lounge stands in its pocket's air (build W10b; the W10a finding *the lounge is cold*).** With no biome
  the lounge's rooms fell through to the root, which an enclosed room reads as the CLIMATE at its site — December:
  the bar 278 K, the restroom 273 K. The lounge is a pocket dimension (daves-bar-slate), so it now states its outside
  air: `/world/lounge/idea/biome` (extends `universe`, 299 K), cited by a kind row `place/kind/pocket-room` (abstract)
  that the lounge room, the office and the restroom extend; the bar extends the hospitality bar and cites it itself
  (`lint:row-repeats` place 419 holds). Rows only — no heater exists that runs unattended (every `SpaceHeating` class
  burns fuel). The lounge pack depends on `base-library` now (the `extends`). 299 K, not 295: the W10b probe read
  every fresh body in the starting clothes (0.49 clo) shivering 22–27 W at 295 K in the bar and the restroom. On the
  merge point (b4928c0603) the bar, lounge and office rows carry no biome or heat source either — **as cold there**;
  the restroom is this branch's.
- **D133 — mind step 3 was the cold feed, read honestly (build W10b; the W10a census's unexplained red).** The probe:
  both bodies `regime: shiver` in the hall's 269 K air (winter coat on), urge `none`, rest 1, not filthy, no pain —
  the ×0.75 is the `cold` feed. Master passed because its metabolic slices read `isShivering()` before the heat budget
  was brought current (#317's D32 fixed that order), so the hour's shiver went unread. Not a defect of ours; the drive
  re-stages: dressed, `air-pin 295`, two hours to settle, then the bodies (one-clock step 3's precedent) → fed 77.5
  steady, lean 73.5 unsettled. ⚠ For the owner: dressed and seated at 293 K a body still shivers ~3 W (need 87 W
  against 84 usable) and the mind takes the whole ×0.75 for it — the drag is binary on any shiver. Step 16 now reads
  the wolf before staging it (the two settling hours left its stamp stale, and the read after the stage recovered it
  away).
- **D134 — `lint:wire-content` 140 → 141 (build W10c, test-only).** `sanitation.soak.dirty` runs the requirements'
  span steps over the lounge restroom and Stew, the bar's par and Market Street's restaurant supply, and the
  Wharfside outfall — the soak's subjects; the scaffold has none. The paths soak's +1 is the precedent.
- **D135 — the soak, as written (build W10c).** Six spans, not five: the requirements' first span has two halves and
  the second (Stew off stage, by `testharness vanish`) takes him away, so it is the last `it`. The month of wear runs
  before the week of supplies, so each starts on a sound valve. Every jump ≤ 6 game hours (`advanceLiving`, which
  feeds and empties the founder); a visitor signs in for its visit and out after it. The river is read as a person
  reads it — `analyze water` with the test kit on the Wharfside bank and the estuary reach (banded: nothing · traces ·
  fouled) — because the watercourse catalogue is outside the founder's eval sandbox from `/world/terminus`; the
  outfall's own load (`dischargeLoad`) is read by `eval`. Probed on the walk's world before commit (a temporary
  file, deleted): every read answers; a committee on `/world/eternal-city` cannot be seated (the PM's office holds
  it). Not run end to end (the soak lane's, after merge).
- **D136 — the walk's two reds were the walk's (build W10c).** The drop-in's look lands after the move's line (the
  client looks on arrival), and a refusal's backticked commands are shown as written — the convention of every reason
  row with a command in it (`court`, `calendar`, `poll`), not this build's to change.
- **D137 — the bowl is unmade by design (build, code-complete; `lint:bills`).** D116's `/stuff/thing/toilet-bowl`
  joins `UNMADE_PARTS` beside the firebrick: porcelain is shaped and fired, no recipe by design (ceramics M1), and the
  valve is the wear part (D103), so a mend never needs a bowl made. The list grew by one — listed for the owner.
- **D138 — Stew's dossier (build, code-complete; `lint:dossiers`, ceiling 0).** W9's new Cast row carried none:
  `archetype: steward` and a two-line prologue from daves-bar-slate § Steward 6 (a discontinued aevex model who ended
  up in Dave's pocket bar). Provisional, like the staff's, for the go-live content pass.
- **D139 — `Exit.amenity` moved to the place (owner, review).** A field on every way answered *no* on all but the
  restroom-door kind (P2, F6a). The place names its door instead: `amenities: { restroom: { via: <its exits: entry> }
  }` on the café and the Sump's bar room; a zone refuses `via` (it has no ways); `amenityAnswer` resolves it live
  (`getExit`, built) and answers the same `door`. `lint:restrooms` reads the declaration (a `via` naming none of the
  row's entries answers nothing); its count holds at 144.
- **D140 — Vacating deleted; a drop is nothing special (owner, review).** The owner (2026-12-23): Vacating *"feels
  like a hack but it's the worst kind of hack because its dressed up as a real pattern we should follow and it's
  totally not, it's an antipattern if anything … in real life whoever manages the premises unlocks the door and either
  uses force or calls the authorities."* Deleted: `lib/boundary/Vacating.ts`, `Mixins.Vacating`,
  `MixinApi.isVacating`, the call in `Avatar.onLinkdead` (master's shape restored), the kernel `Booth`'s `showOut` /
  `showOutCause` and its `Vacating` composition, `DropInRoom`'s `showOut` and composition, the stall's show-out test,
  and drive step 32 (requirements surface decision 15 and its two surface lines retired in place). The TPA booth keeps
  master's behavior exactly: its own clocks (`arrivalWaitS + showOutWaitS`) and `clearForArrival` see an occupant
  out, through a PRIVATE `TpaBooth.showOut`; a drop there does nothing special (D62 reverted). A dropped body stays
  where it stands, in a stall or a drop-in like anywhere else. The real pattern is written into bathroom-slate
  § Occupied stalls (the house's key, the constabulary, the player's own setting). The drive is 48 steps.
- **D141 — this branch's six new Api statics state `SecurityPolicies.Public` (master merge, 2026-12-23; `lint:api-gates`).** Master's new gate counts an Api static with no stated gate; ours added six (`MixinApi.hasWaste/isElimination/isWasteSink/isSupplied`, `ParcelApi.wasteOf`, `PerceptionApi.witnessesOf`), 1536 over the ceiling 1530. Caller audit: the four predicates are pure type checks; `wasteOf` is the twin of the ungated `waterOf` (read by `Toilet` and `ParcelRegistry.test`); `witnessesOf` is read by `AccountabilityLogic`, `HygieneMixin`, `SoilableMixin` and answers nothing the public `perceives` does not. `Public` is the behavior each already had by fallback, now stated; no rise. Narrowing `witnessesOf` to its three callers is possible but would change a gate with no world run in review — left for /finalize's audit.
- **D142 — `MixinApi.isSupplied` deleted (owner, review 2026-12-23).** No caller ever narrowed on it; `SuppliedMixin`
  stays (the supply resolution moved out of `WaterFixture`, two hosts), and so does `Mixins.Supplied` (`lint:mixin-names`).

## ⭐⭐ Host placement

| piece | host | claims | share that answers yes |
|---|---|---|---|
| `EliminationMixin` | `Creature` | every body has a bladder and bowel | every living body of an `Animal`-class species; not shades, constructs (Stew), corpses: about 3 body kinds in a dozen. **F1** |
| `WasteMixin` | `Animal` species class | every animal kind produces waste | all `Animal`, `Person`, `Domesticate`, `AquaticAnimal` rows; a fish's deposit meets water. **F2** |
| received-load fields | `Conduit` | every conduit can take waste | one shipped disposal row; every other conduit is supply. **F3** |
| `carried` | `SoilableMixin` | any soilable surface can carry a sourced load | sixteen host classes; non-empty only where infected waste or an infected hand has touched. **F4** |
| `amenities`, `norms` (authored) | `Location`, zone | a place says where you go and what it expects | authored data; most inherit |
| `amenityAnswer`, `normFor`, `premisesPath`, `commonsState` | `Location` | every place answers | all for `normFor` (a default) and `premisesPath`; `amenityAnswer` is asked indoors. **F5** |
| `amenity` | every exit kind | any way can lead to an amenity | one kind row of the shipped dozens. Authored data, but on every exit. **F6a**  → moved to the place, D139 |
| `housetrained` | `KeptAnimal` | any kept animal may be | one row (Pilot). **F6** |
| `keeps` | every position | any seat may keep places | one seat. Authored data beside `fulfills` |
| `Basin` = `Soilable(WaterFixture)` | basin rows | a basin gets dirty | all basin rows; taps, pumps and the tub are untouched |
| `Toilet` (`Soilable`, `Durable`, `Supplied`) | toilet rows | all | all |
| `Booth` | stalls, the TPA booth | one occupant ~~, shown out~~ (D140) | all; the latch is `Stall`'s alone |
| ~~`Vacating` call~~ | ~~`Avatar.onLinkdead`~~ | ~~a drop empties an enclosure~~ | deleted, D140 |
| the shift's upkeep row | `EmploymentLogic` | a shift can be judged | only seats with `keeps` |
| the owner-only veto | `HeldGoodsMixin` | a held good leaves only with its owner | every `Locker` and rack: all mean it (that is what holding for someone is). **F7** |
| `'need'` wake | any sleeper that holds | persons | an animal goes when due |
| `relief` discomfort | `NPC` | an NPC can need to go | those whose species produces |
| `carriedFrom` | an affliction record | an illness can know its source | infections caught from a carried load only |

No guard re-narrows a host: `producesWaste()` is the species capability read, the shape `doesSleep()` has.

## Convention conformance

- `props:` / `cast:` for every placement; no `container:`. Locations, not rooms; kept by class (P6).
- Namespaces: kernel under `S/platform/thing`, `S/lib/{metabolism,species,supply,place,boundary,behavior}`;
  generic-objects' classes under `/generic-objects/…` with rows in the commons; arcana's `Reclaimer` at
  `/system/arcana/thing/Reclaimer`; dirt rows in `C/platform/content/dirt/`; bulk rows in base-library; tropes in
  `/morality`; the recipe in trade-plumbing; lounge rows under `/world/lounge`.
- The `S/lib/upkeep/` folder and the `upkeep_events` collection an earlier draft proposed are **dropped at the
  owner's request, 2026-12-21**. No new module category, folder or collection.
- Module scope declares; no free helper; no new `eslint-disable`. Packs import the kernel by specifier only;
  generic-objects imports neither water nor arcana; nothing imports `morality-commons` (`lint:tropes`).
- Verbs on objects: `body.excrete`, `toilet.flush`, `sink.takeWaste`, `location.amenityAnswer`. ~~`booth.vacate`~~ (D140).
- **P3** every failure is a reason row, a recorded skip, or a typed throw checked first. `Hygiene.soilFrom`'s silent
  no-op is not used for `here`. **P4** `WasteSink` ~~, `Vacating`~~ (D140). **P5** above. **P7** sink, warren, supply, store
  load by `StuffApi.singleton` on authored paths; no boot entry (Stew acts while watched; the bar's Business is
  already booted). **P18 / P20** no value leaves a row. **P19** `Reclaimer` is one object (its state is its own),
  not the TPA's Business-plus-works split. **P21** `Elimination` is a mixin. **P22** no shim; the toilet and basin
  rows change class and `content` is `keep`, so the MR notes a content reset. **P23** n/a. **P24** above. **P25**
  amenities, norms, sinks, seats and tropes are rows; the second instance of each pattern is named in the
  requirements' table and needs rows only. **P26** the booth move's citer census is
  `grep -rn "TpaBooth\|BoothChassis"` plus tests that build `tpa/src/thing` paths from pieces. **P27** n/a.
  **P29** a titleholder authors `norms`, `amenities` and `wasteSink`: norms are read by tropes only and can refuse
  nothing; `serves` is re-checked at the flush; a home-authored `norms: { upkeep: clean }` can make a visitor's act
  a trope there, which is the venue's norm working. **P30** nothing is per connection. **P31** `leftBy.by` and
  `carriedFrom` are identity paths, read by the beat seats (attribution that something reads); no name is stored;
  the lasting attribution is the trope's own write to the trait record and the chronicle. **P32** in memory only: the ladders' last
  band, a booth's arrival timers, a live drop-in copy (re-minted clean), a shift's tally (D17 says what a restart does to it), `noteFoundBy`'s
  told-once mark (after a restart one more arrival may tell it once more), `tidies`' place on its round (it starts the
  round again; step 49's "Stew on his round" is met by his standing on stage and resuming). **P33** no private
  record.
- **Gates:** `lint:family` whole. Watch `lint:tropes`,
  `lint:characterization` (no write outside the matcher; the non-durable seat ceiling rises 3 → 7 by the named
  audit, never by a quotation), `lint:schema` (`ParcelRecord`'s field only), `lint:instanceable`,
  `lint:mixin-names`, `lint:mixin-clusters` (`Soilable`, `Vitals`, `Location`), `lint:lib-statics`,
  `lint:object-verbs`, `lint:one-word`, `lint:command-views`, `lint:folders`, `lint:row-repeats`, `lint:locations`,
  `lint:reachability`, `lint:data-ideas`, `lint:counters`, and the new `lint:restrooms`.

## Waves

Each ends green on `pnpm test:near`, the touched packs' vitest and `lint:family`, at one commit.

- ✅ **W0 — the two bugs.** D29, D30. `Metabolic.ts`, `ThermalRegulation.ts`, tests. **Done** — #364 as hypothesized
  (D31); #317 = Q10 narrowed in `Metabolic.thermalMultiplier` + the metabolic reconcile brings the thermal one current
  (D32) — `a5b2ff7edb`. `ThermalRegulation.ts` needed no change. ⚠ Cold bodies now spend their shiver whenever food is read: a jumped
  world's NPCs get hungrier in the cold, and a body that runs out stops shivering (build-3's hypothermia report).
- **W1 — the body fills.** N1 (fill, bands, fields, the night, `emptyUnseen`), N2, D1-D5 without the limit's
  effects, the caffeine route, the `BODY` word, the cue, the mind feed (0.9 / 0.75), `housetrained`,
  `NPC.refreshBody`, the test hook, dirt and bulk rows (*urine-stained*, *fouled*, *stale urine*, *a sewer*), a
  prune row. The limit cannot fire yet.
  ✅ **Done** — `EliminationMixin` on `Creature` (outer of `Metabolic`), `WasteMixin` on `Animal`, the `relief` feed,
  the `BODY` word and cue, eleven `body.relief.*` and two `mind.urge*` settings, the rows; D33–D37. Surprise: the
  rows' nutrient amounts are per kg in practice (D33), and three material rows cost `lint:material-classes` +38 (D35).
  ⚠ W2: `waste` is at `organic/waste`; a housetrained animal accrues the hold until W9 empties it. `28d93eba9e`.
  Boot: a world on this worktree's old DB died at boot (energy's `GridCatalogue.armSourceRefresh` → `EventApi.on`
  before the EventRegistry bootstrapped) with and without W1 and without W0's metabolism change — a stale DB, not
  this branch; after `reset:db` the world boots and signs in. `platform-smoke`'s `chat list` check fails on that
  world (no `/platform/help` channel) — untouched by this branch, not investigated.
- ✅ **W2 — `relieve`.** The view, controller and reason rows; D6-D8; `loseControl`; the `'need'` wake; `carried` with
  its source; `handInoculum` into `kitInoculum` and treatment; the chamber pot, cup, paper roll and holder rows;
  `Midden` as a sink. The six census drives.
  **Done** — D38–D47, `27b8693dd7`. Surprises: the vessel rules had to follow drive step 16 over D6 (D40); a protected
  override typed through Vitals collapsed `Creature` to `never`, and so did a `carriedAt` name already private on
  `Carrying` (hence `carriedLoadsAt`, D43); 51 food rows, not one, read the ration's way (D45). A world booted on a
  reset DB: sign-in, `look`, `relieve` (*You don't need to go.*), a staged need (*There's no restroom here.* + the
  backticked line), `relieve here` (the floor *soiled, fouled and urine-stained*, the room smells of *a sewer*), a
  named vessel not there (*You don't see any 'cup' here.*). ⚠ W3+: the census drives are red for reasons recorded in
  the drive record below — none reads the urge or the limit except mind step 11; a W0-era cold body starves in a long
  logged-in jump (one-clock's medic falls unconscious), which W10's drive must stage around.
- ✅ **W3 — the water closet.** N3-N6, D9-D11; `wasteSink` end to end; `Location.premisesPath()`; the toilet and basin
  rows; the archetype test rewritten; the three *nevers* reworded; the Terminus claims.
  **Done** — D48–D55. `WasteSinkMixin` + `WasteLoad` (Conduit, Midden; the reclaimer is W8's), `ParcelApi.wasteOf`
  over the claim key, `SuppliedMixin` out of `WaterFixture`, `Toilet` (a bowl that keeps what it cannot flush) and
  `Basin`, `relieve` at a toilet with the approved lines; every city district and Hinkley Hills drain to the outfall.
  Surprise: a toilet's FULL bowl can only be known at the act (the flush is async), so `full` is an outcome, not a plan
  refusal (D50). ⚠ W8: soap-in-reach for bare `wash` and its *, with soap* are unassigned in the plan — they belong with
  the soap dishes (D54). W2's *hands don't show on `look me`* did not reproduce: after `relieve` at a toilet with no
  paper, `look me` reads *Your hands are soiled, fouled.* (the world below); a bare `wash` without soap leaves a feces
  film (*not clean yet*), which is drive step 9's soap, W8's.
- ✅ **W4 — the enclosure.** N7, N8, D12; tpa's chassis deleted; `Avatar.onLinkdead`'s call.
  **Done** — D57–D65. Kernel `Booth` (`/platform/thing/Booth`, ~~`Vacating(`~~`Fixture(Sealable(ExitableVessel))`~~)~~) +
  ~~the `Vacating` protocol~~; `TpaBooth` = `Singleton(Booth)` (behavior unchanged — its suite and a world ride: in, *Someone
  is in the booth.*, out, a drop shown out); `Stall` = `Props(Lockable(Booth))` + the `stall` row; `use-stall` and the
  overheard flush wired in `excretionPlanFor`/`RelieveController`. Surprises: `vacate` was already `Slotted`'s
  (`showOut`, D57); bare `out` was never a verb (D63); a vessel's `props:` was inert and a volumed stall pitch dark
  (D64). World (reset DB, `WIRE_PORT=2019`, a temporary probe, deleted): every stall line of the transcript word for
  word, *The toilet flushes.* heard outside and *uses the toilet* not, a dropped latched occupant walked out.
  ⚠ **Superseded in review (D140):** `Vacating` deleted, and with it the drop's show-out (D57, D62); the TPA
  booth's show-out is its own clocks' again, private, as on master.
- ✅ **W5 — the door, the drop-in, the answer, the gate.** N9, N10, N15, D13-D15; `applyExits`; the Terminus café,
  shop and public convenience.
  **Done** — D67–D74. `Amenity` (the closed word list, `Amenities` the validated record, `AmenityAnswer` the union),
  `Location.amenityAnswer` + `amenities:` on places and spatial zones, `Exit.amenity`; `relieve` words the four answers
  (`through-door`, `elsewhere`, `none-here` with its nearest); the drop-in (`DropInDoor` / `DropInWarren` /
  `DropInRoom` in generic-objects, a destination-less `exits:` entry through `applyExits`); `lint:restrooms` at 147;
  the café, the convenience and the shop. Surprises: an elsewhere must be a whole sentence to serve both answers
  (D67); a minted room's wired `lighting:` would read dark (D71); the W2 paper holder row throws at clone, so the
  drop-in has none until W8 (D74). `098e8cdaff`.
- ✅ **W6 — the commons, the norms, the beats.** N12, D16-D20: `leftBy` and its census of `by`-passing callers; the
  three cleaners' `by`; `noteFoundBy`, `noteLeftUnwashed`, the `trace` seat; `PerceptionApi.witnessesOf`;
  `NON_DURABLE_SEATS` and the characterization ceiling; the matcher's Extra guard; `Beat.test.ts`; `narrative.md` § Beats in
  the same commit as the version.
  **Done** — D75–D84. Beat vocabulary v3 (`soil`/`tidy`/`trace`, non-durable), six seats (EmployedMixin's is W7's),
  `Norms` + `Location.normFor` (places and spatial zones), `leftBy` on `SoilableMixin`, the place's and the stall's
  arrival/departure hooks, the kept bowl, the trace's carry, fouling. Surprises: the shipped `by` was the blood
  sample's DONOR everywhere (D75), and a soap wash leaves residue, so "takes the name" is half, not all (D76).
  `e7199ae706`. ⚠ W7: add `EmployedMixin` to `NON_DURABLE_SEATS` and the ceiling 6 → 7 with `judgeShift()`; narrow
  `onShift` to `keeps`; the trope rows read `what`/`duty`/`staff`/`accident`/`onShift`/`foul` as written here and
  `{{ place }}` / `{{ organism }}` from the params. ⚠ W10: the wash's done line names a dirt kind by its PATH (*the
  /platform/dirt/feces comes out*) — `WashController.describeOutcome` joins `removed`'s keys; not W6's, seen in the
  world.
- ✅ **W7 — the seat's judgment and the tropes.** `keeps`, the shift tally and `judgeShift()`, D21, D22 (nine rows); `roster.test.ts`; a staged dive bar in the fixtures for step 22.
  **Done** — D85–D91. `PositionData.keeps`, the holder's runtime tally and `judgeShift()` at `clock off` and the
  roster tick's shift end (`EmployedMixin`, the seventh seat, ceiling 6 → 7), `onShift` narrowed to `keeps`, the nine
  rows (the commons seven in `tropes/commons/`), the Sump in test-fixtures, the wash's dirt words (`d964055352`). Surprise: the matcher's
  Extra guard refused every PLAYER in a world (D91) — no trope had written anything for a player; fixed here.
  ⚠ W8/W10: a bladder alone on a floor reads *a little urine-stained* (`marked`), which is the default restroom norm —
  only a bowel, or more, plays *Leaving It* there; the hands seat fires on norm-presence alone (a dive bar's
  unwashed hands are still seen). The Sump's crown account is empty (*could not pay you*), honestly; step 14 stages
  the bar's own account.
- ✅ **W8 — the lounge.** D23-D25, N13: the restroom level, the stair, the reclaimer, holders, dishes, the two par lines, the Market Street shop's stock lines and exemplars, the
  lost-and-found box and `HeldGoods`' owner-only veto.
  **Done** — D92–D100. The restroom (`PersistentHall`, D97) down the host's stairs, three stalls each with a toilet
  and a holder born with a roll, two basins and their dishes, the arcana `Reclaimer` (D96); a free stall chosen by the
  booth (D92); paper and soap in reach (D93); the owner-only veto as a `not-yours` row (D94); the par lines and Market
  Street's stock (D98); all five arm-R rows reached (prunes too). Surprises: the restart doubled every stall's roll —
  a kernel restore cleared seeded contents one level deep (D100); the plan's `PersistentRoom` is for furnished rooms
  (D97); a stack is stocked and priced by the piece (D98). ⚠ W9: Stew's `config.lostAndFound` checks in with
  `checkIn(good, owner, { ticket: false })`; the box's `rack` verbs are a Locker's (D95); step 8 reads with every stall
  taken (D92).
- ✅ **W9 — the keepers.** D26-D28, N14: the recipe and discipline, Stew, the `cleaner` position, `tidies`, `fends`,
  animals.
  **Done** — D101–D110. The veto moved to `Locker` (consignment theft as on master) and a refused `get` says its
  reason once; the toilet wears in a leather valve its bill names (D26's whole-toilet mend would have drawn ~80 kg of
  stock), mended under plumbing by the valve's recipe; Stew, the cleaner seat and `tidies`; NPCs step away to the
  restroom; animals go where they stand. ⚠ W10/the owner: no approved line for Stew restocking soap or washing a
  basin/toilet (silent); Stew costs the bar 24 z a day; the drive's step 13 restocks paper from the back bar.
- 🟡 **W10a — the fixes and the blocking drive.** ✅ Done (part b — the soak drive, the walk, help, the docs — is
  next). D111–D130: four fixes the brief named (D111–D114) and sixteen the drive found (D115–D130), each a red first;
  `packages/wire/tests/sanitation.dirty.wire.test.ts` (49 steps). Surprises: the lounge is COLD (bar 278 K, restroom
  273 K *as cold as outside*) and every body in it shivers — the drive stages around it, and NPC errands had to come
  home despite it (D124); Stew, a constructed person, starves (below); twelve full runs at ~20 min where narrowed reruns
  would have done (the watchdog's lesson, `8d7e24191b`).
- 🟡 **W10b — Stew, the lounge's air, mind step 3.** ✅ Done (D131–D133): a made body runs on no food and keeps no heat
  (the lifecycle, not the absent capability — the capability gate broke 121 fixtures' living bodies); the lounge
  states its pocket's air at 299 K (295 still shivered the starting clothes); mind step 3 was the honest cold feed,
  re-staged warm. Surprise: the thermal model's comfort for half a clo is ~26 °C, and the mind's cold drag is whole for
  a 3 W shiver.
- ✅ **W10c — the soak drive, the walk, help, the docs, the record run.** Done (D134–D136):
  `sanitation.soak.dirty.wire.test.ts` (six spans, typechecked, its reads probed — not run end to end),
  `e2e/tests/sanitation-walk.spec.ts` (green in Chromium: the lounge restroom, the café's drop-in, the store's answer,
  `help relieve`), `docs/subsystems/sanitation.md` and the sanitation sections of ten others, the CLAUDE.md line, and
  the record run (§ Drive record). Surprise: the house's advance funds the gin, vodka and sugar a fresh rail orders
  first, so the restroom's par lines wait on the till — the soak's supplies span will say so (below, for the owner).
- ✅ **W10 — the drive, the walk, the docs.** (W10a–c; the full `pnpm test` is the code-complete run, not a wave's.) `packages/wire/tests/sanitation.dirty.wire.test.ts` (49 steps; 48 since D140 retired step 32),
  `sanitation.soak.dirty.wire.test.ts` (5 spans), `e2e/tests/sanitation-walk.spec.ts`, help for `relieve`, a new
  `docs/subsystems/sanitation.md` and the edits to the subsystem docs the build touched. Then the one full
  `pnpm test`.

W0 is independent. W1 → W2 → W3 chain. W4 and W5 need W3. W6 needs W2 (producers) and W3 (the unflushed bowl); it
does not need W4 or W5. W7 needs W6. W8 needs W3, W4, W6. W9 needs W5, W7, W8. After W2 a body can always go; every
later wave adds a sink, a place or a reader.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `relieve` | `bulk/relieve.yaml` | `EliminationMixin.commandContributions.self`; a binder test types the verb | reason rows | on use | `where` optional; no required arg without a default |
| a toilet | bare `relieve` | the toilet in the body's container | the row's class; the premises' `wasteSink` | sink and supply at flush | n/a |
| a stall | `go stall`, `lock stall` | the booth's entry exit; `Stall`'s latch | `stall` kind row, `props:` | with its room | shipped |
| a restroom door | `go restroom` | the kind row's keywords | an `exits:` entry naming the kind | the warren on first traverse | n/a |
| the answer | (the refusal's words) | `Location.amenityAnswer` | `amenities:` declared in `fieldMeta` | zone lookup | n/a |
| norms | n/a | `Location.normFor` at each producer | `norms:` declared in `fieldMeta` | zone lookup | n/a |
| who left it | n/a | `soil`'s `by`, from the three producers in D17 | `leftBy` in `Soilable.fieldMeta` (persistent, runtime state) with its restore door | with its host | n/a |
| a beat | n/a | the four seats; each must be in `NON_DURABLE_SEATS` or `occurred` throws (a unit test raises each through the real gate) | `Beat.ts` | n/a | n/a |
| a trope | n/a | closing beat index (`TropeCatalogue.closingOn`) | the row, installed with the pack | the catalogue on a beat | `where:` params spelled as the producer writes them (a misspelled param never matches and says nothing: each trope gets a unit test that fires it) |
| the reclaimer | (the flush) | the claim's `wasteSink` | its row, `mainsRef`, `returnsTo` | at flush | n/a |
| the cleaner seat | `job apply`, `clock on` | the position on the Business | `business.yaml` | the booted Business | shipped |
| Stew's round | n/a | the seat's `duties` lent by `reconcileSeats` | `tidies` config | the beat | n/a |
| repair | `repair toilet` | `Durable` + a kit in reach | the recipe naming plumbing | `RecipeCatalogue.recipeFor` | shipped |
| lost and found | shipped `get <thing> from box` | the box is a container in reach | the box row; the good's owner-stamp | with the bar | shipped |
| the NPC task | n/a | `fends` on `person.yaml` | n/a | the beat | n/a |
| the mind feed | n/a | `mind:` rows | `MIND_FEEDS` | species on use | n/a |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| the body: urge, alcohol sooner, roughage, the urine read, the mind, the limit, the wake and the night | W1, W2 |
| the lounge restroom: a locking stall, a door and a flush only, hands and paper, no mana no flush | W2, W4, W8 |
| Stew keeps it, restocks, busses, fills the box; a player takes the seat and is paid | W8, W9 |
| a worn toilet waits for a plumber | W3, W9 |
| leaving it fouled, cleaning up after someone | W6, W7 |
| the same act, two venues | W6, W7 |
| an unwashed cook, traced | W2, W6, W7 |
| a thing left on a lounge floor turns up in the box, and only its owner takes it back | W8, W9 |
| a café's door, a shop's answer | W5 |
| every indoor place answers, or is under the ceiling | W5 |
| with nowhere to go | W2 |
| a house's toilet downstream | W3 |
| Dave steps away and washes | W9 |
| an animal soils; Pilot does not | W1, W9 |
| a shade and Stew never go | W1, W9 |
| the two bugs | W0 |
| a restart | W3-W9 (step 49) |

Every criterion maps.

## Test & gate strategy

**Unit:** the fill and the session rate; the diuretic; fiber; the night; every `excretionPlanFor` branch; the
limit's dwell and its freezes; paper; `carried` with its source through hand, food and eater, cleared by a wash;
`drainReserveByEffect`; `Toilet.flush` against fakes, its wear and its full bowl; `Conduit.takeWaste` and the
release arithmetic (the outfall's week against the river's decay is proved here); `Reclaimer` returning water,
pricing solids, backing up; `Booth` occupancy and `vacate`; `Stall`'s latch; `DropInWarren` mint, occupied, restage;
`amenityAnswer` and `normFor` over a zone chain; `leftBy` kept, overwritten, cleared and restored; each of the four seats through the real `occurred` gate, firing
and not firing (own dirt, an accident, within the norm, already told); one test per trope
that fires it and one that does not (the dive bar's norm); `judgeShift()` both ways and after a restart mid-shift; `tidies` over a
two-room fixture (a month of flushes wearing a toilet is arithmetic here); the gate's own fixtures; #364; #317.

**Blocking drive** (each checkpoint failed once on purpose first):

| steps | pace | staged by |
|---|---|---|
| 1, 3-9 | instant | player verbs; `stage(body, 'setBladderL', …)` only to make a need due |
| 2 | short | `advanceWorldClock('1h')`; a water drinker beside |
| 10, 11 | instant | read the cistern's level, the reclaimer's backlog and the main's τ; `stage` the main to zero and back |
| 12 | instant | `stage` the holder empty |
| 13 | short | `stage` a holder empty, `testharness soil` a floor, drop a glass and a scarf; wait Stew's beats (`realMsFor`); the owner and a second player each try the box |
| 14 | instant | `job apply`, `clock on` (Stew's duty stands down), player verbs, `clock off` (it resumes); read the wage posting on the bar's account |
| 15 | instant | `stage(toilet, 'setCondition', 0.05)`; wait one of Stew's beats for his line; a plumber staged by `testharness competence` with the firepot |
| 16, 17 | instant | player verbs after a staged need |
| 18 | staged | `stage(body, 'setUrgentDwellS', hold − 60)`, one short advance |
| 19-23 | instant | two or three sessions; the dive bar is a fixture place with `norms: { upkeep: soiled }`; read chronicles and regard |
| 24-29 | instant | the Terminus fixtures; read the conduit; `lint:restrooms` on a fixture row and the tree |
| 30, 31 | short | a staged need then `sleep` and an advance; a session closed across a night |
| ~~32~~ | ~~instant~~ | ~~close a session inside a latched stall~~ — retired, D140 |
| 33, 34 | instant | player verbs; `analyze water` downstream |
| 35, 36 | short | `stage` Dave's and an animal's stocks; a second animal staged `housetrained` beside the first |
| 37, 38 | instant | `testharness species`; `testharness setting body.relief.mode off` |
| 39 | instant | the paths drive's mute and case; `nourish`; four chained jumps |
| 40, 41 | short | `testharness air-pin`; `testharness mind` |
| 42, 43 | instant | eat and advance through digestion; `testharness pool` hydration |
| 44-47 | short / instant | `testharness afflict` salmonella with incubation staged past; `serve` unwashed and washed; the drinker's incubation staged past for 46 |
| 48 | instant | a fixture home titled to a second player |
| 49 | instant | `restartWorld()` |

No blocking step is a span. **Soak** (after merge, the soak lane): the five spans; the supplies span runs the whole loop: the holder, the bar's par, the
bounty, Market Street, the runner. **Browser walk** once at code-complete: the `BODY` word, the stall,
the drop-in, a refusal's backticked commands, a chronicle telling.

`pnpm test` runs at code-complete and at `/finalize` only.

## Risks & opens

- **The tellings' person** — settled: the requirements now give every telling in the third person over role names,
  as every shipped trope row is; Typhoid Mary needs one line, so N17 (`telling.as`) is dropped.
- **The owner-only veto on `HeldGoods`** reaches every locker and rack. Read the mixin and its tests before changing
  it; if racks rely on a plain `get` by the clerk, the veto admits the holding Business's on-shift staff as the
  shipped `rack reclaim` path does.
- **The runner loop needs the shop to carry the exemplar rows** and the bounty to be claimable; the blocking drive
  stages stock at the bar, and only the soak span runs the loop end to end.
- **The lounge commons may refuse dirt** (lounge-slate § *Cleanup*); read `S/world/lounge/__tests__/lounge-floors.test.ts`
  before step 17 is written against it. Stew's "mops a floor past the norm" needs a floor that takes soil.
- **A parked holodeck body** returns from `onLinkdead` early today; the `vacate` call goes before that return, and the
  build checks the park path does not also need it.
- **The offline conduit adapter** cannot see a received load; steps 26 and 34 load the outfall by flushing.
- **The non-cardinal rule** runs when an exit is added; a destination-less door is checked at mint instead.
- **`out` from a staged same-zone restroom** must be an exit the bare verb finds; check whether `out` matches a
  keyword before authoring the fixtures' staged rooms. The lounge's is `up`.
- **Keeping `by` reaches producers that already pass one.** A bleed is marked an accident in W6. Crumbs dropped by
  an eater on a shared floor, past the place's norm, become *Leaving It for the Next Person* for whoever walks in
  next. That is pattern 1 working on a dining room, and it is new behavior outside a restroom whose telling says
  "the restroom" (the planner's report raises it).
- **Non-durable means no look-back and no memory.** A beat that fires while the roster pack is not installed, or
  while the affected person's body is not loaded, is gone. tropes-slate build 2's incident memory is where these
  three get a ledger.
- **`witnessesOf` moving to `PerceptionApi`** adds a static to an Api; if `lint:object-verbs` or a ceiling counts
  it, the alternative is each seat asking the harm ledger's logic through `AccountabilityApi`, decided by the
  caller audit.
- **The underlayer's site** is the part the `waist` slot covers, else `trunkSite()`.
- **Load units** on the conduit are dimensionless; the conversion dial is calibrated against the outfall's 0.6/s.
- **#364's hypothesis may be wrong**; then that half re-plans and #317 lands alone.
- **NPC hypothermia in jumped worlds** (build-3's sweep-1, wave 7: Dave, Pemby, Odell, Berta and the Rejection staff die
  within 2–7 game days). Build-3 owns clothing, shelter and brains; if its cause lands in `Metabolic.ts` or the shiver
  and heat-spend path, it hands that part here, and it joins W0 beside #317 (one thermal fix, one drive step).
- Stop and ask: any line, name or number a person perceives that the requirements do not give.

## Deferred seams

- Privy, cesspit, seepage, night soil: `WasteSink` →
  [sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) §§ 1, 3.
- A sewer's carried load reaching drawn water: `Conduit.receivedCarrying` →
  [disease-slate](../slates/engine/disease-slate.md).
- Other amenities (sleep, water, warmth): a word in `AMENITIES` and a body that asks.
- Other norms (dress, quiet, smoking): a dimension and a producer that reads it.
- Other drop-ins and enclosures: rows → [bathroom-slate](../slates/world/bathroom-slate.md) § *The drop-in room*.
- Walks and litter: `holdsIt()` and `housetrained` → [pets.md](../subsystems/pets.md)'s next build.
- Stew's kitchen, charging and deliveries → [daves-bar-slate](../slates/world/daves-bar-slate.md).
- The pause → [absent-body-slate](../slates/engine/absent-body-slate.md). ~~`Vacating` is the attach point~~ (D140: deleted; what a dropped body does is the player's setting — bathroom-slate § Occupied stalls).
- The watch-mode mark → client work.

## Critical files

1. `docs/requirements/sanitation-requirements.md`.
2. `S/lib/metabolism/Metabolic.ts` (`:583-935`, `:1108-1300`, `:1447-1500`, `:1700-1960`, `:2131-2176`),
   `S/lib/metabolism/BlendLabel.ts`, `S/lib/thermal/ThermalRegulation.ts` (`:915-965`, `:1585`).
3. `S/lib/exertion/Exerting.ts` (`:160-200`, `:405-520`), `S/lib/creature/Creature.ts` (`:170-260`, `:433-470`),
   `S/lib/creature/FeltLadder.ts`, `S/lib/creature/KeptAnimal.ts`.
4. `S/lib/species/Sleep.ts`, `S/lib/species/Mind.ts`, `S/lib/mind/MindFeed.ts`, `S/lib/mind/Equanimity.ts`
   (`:427-460`).
5. `S/lib/vitals/Vitals.ts` (`:334`, `:850-872`, `:2516-2560`, `:4010-4050`, `:5285`), `S/lib/character/Character.ts`
   (`:340-470`), `S/lib/character/Avatar.ts` (`:2044-2130`), `S/lib/npc/NPC.ts`, `S/lib/behavior/{fends,restocks,
   patrols,BrainMoves,brain}.ts`.
6. `S/lib/cleanliness/{Soilable,Hygiene,CleanserUse}.ts`, `S/platform/idea/cmd/crafting/WashController.ts`,
   `S/platform/idea/api/CraftingLogic.ts` (`:1100-1180`), `S/lib/material/Contaminable.ts`,
   `S/lib/craft/Crafted.ts`.
7. `S/platform/thing/{WaterFixture,WaterStore,Midden,Locker,PipeRun}.ts`, `S/lib/supply/`, `S/api/parcel.ts`,
   `S/lib/parcel/ParcelRecord.ts`, `S/platform/idea/api/PackLogic.ts` (`:540`, `:3575`),
   `S/lib/material/Durable.ts`.
8. `C/water/src/thing/Conduit.ts`, `C/water/src/idea/WatercourseCatalogue.ts`, the outfall row,
   `C/test-fixtures/pack.yaml` (`:106-210`).
9. `C/tpa/src/thing/TpaBooth.ts`, `S/lib/boundary/{ExitableVessel,DeferredDestinationExit,Exitable,Exit}.ts`,
   `S/lib/spatial/Sealable.ts`, `S/lib/place/{CirculationWarren,ZoneMinting,Location}.ts`, `S/lib/zone/Zone.ts`,
   `C/test-fixtures/src/eternal/duncan-hall/idea/DormDoor.ts`.
10. `S/lib/narrative/{Beat,Trope}.ts` and `__tests__/`, `S/platform/idea/api/NarrativeLogic.ts`,
    `S/platform/idea/catalogue/{TropeCatalogue,BeatCatalogue}.ts`, `S/lib/employment/ContractEvent.ts`,
    `S/lib/accountability/AccountabilityEvent.ts`, `S/platform/idea/api/AccountabilityLogic.ts`,
    `C/morality-commons/content/`, `packages/server/scripts/check-{tropes,characterization}.ts`.
11. `S/lib/employment/{Position,ParLine,Condition}.ts`, `S/platform/idea/api/EmploymentLogic.ts` (`:3352`),
    the `HeldGoods` mixin behind `S/platform/thing/Locker.ts`, `C/eternal-city/content/world/eternal-city/restaurant-supply/`, the lounge's and the bathhouse's `business.yaml`.
12. `C/arcana/src/lib/ManaPowered.ts`, `S/world/lounge/idea/LoungeWarren.ts`, the lounge pack,
    `docs/slates/world/daves-bar-slate.md` (`:693-768`).
13. `packages/server/scripts/{pack-roots,check-location-graph,check-biome-sky}.ts`,
    `packages/server/src/schema/{contract_events,accountability_events}.yaml`.
14. `packages/wire/src/harness/world.ts`, `packages/server/src/backend/TestHooks.ts` (`:992`),
    `S/api/test-harness.ts`.

## Time to merge (updated 2026-12-21, build start)
| remaining step | depends on | est. | basis |
|---|---|---|---|
| W0–W9 (waves, one agent at a time) | — | ~10–14 h | standing !890's waves ran 45–90 min each |
| W10 drive (49 steps) + walk + docs | W9 | ~2 h | standing's drive took ~1 h; this one is larger |
| W10a (actual, 2026-12-22) | W9 | ~8.5 h | 4 fixes + 16 found; 12 full drive runs (~20–28 min each) — see the drive record |
| W10b soak drive + walk + help + docs | W10a | ~3 h | the walk is new; the docs are a new subsystem doc |
| W10c (actual, 2026-12-22) | W10b | ~1 h | writing ~25 min; walk 7 min with its boot; the soak probe 8 min; the record run 27 min (49/49 first time) |
| lint:family at code-complete | W10 | 10 min | table |
→ ≈ 12–16 h to code-complete MR · risks: W5 (drop-in rooms) and W6 (seat ceiling 3 → 7) are the novel ones.

master ledger: master 642e08c8c9..b4928c0603: brings `packages/wire/tests/paths.soak.dirty.wire.test.ts` only · drive/walk: untouched · suite: n/a · cost: 0.

master 8637f07f9d..25aa2c2583 (merge 44cdf50bfe, 2026-12-23; sweep-1 + cms, 175 commits): brings 616 non-doc files (+18,424/−2,270) — server 414 (the #375 split: `Mobile.traverse` is the bare crossing, `LocomotionApi.go` the act — cascade, `beforeTraverse`, engagement, the place's `canExit`; `traverseWithDefault` retired; #301 bodies moved by something else teleport/cross in its words; #326 a body that cannot act does not deliberate; #357 the held core projection; cms W8 one canonical mixin order across ~540 stacks + 7 new gates: mixin-order, mixin-shadows, api-gates, host-escapes, roster-stations, soak-drives, stuff-surface), scripts 32, client 22 (cms + cards), content ~70 (mixin reorders; every NPC `person` wears a jumper; the bar room answers to `dave's`, not `bar`; bar-spoon/stool lose `bar`), wire harness 3 (soak-only lived jumps; reference packages) · the merge's own fixes: our 7 new stacks reordered by `--fix` (resolution diff 0), direction markers on Elimination/Exerting, our 6 new Api statics state `Public` (D141), Stall.test → `go` · drive/walk: TOUCHED — every step where a body moves goes through the new `go`: 4 (`down`), 6/8/9/20/21/25 (the stall's enter, the occupied refusal, `out`), 24/28 (the café's drop-in door), 27 (the walk to the convenience), 13/14/35 (Stew's round and Dave's errand by `BrainMoves`), and the walk's three tests; the jumper reaches Stew, Dave and Sal (steps 13, 35, 45) but no player (step 40's cold body is a player, `dress` gives a coat); nothing else the drive reads moved (Elimination, Toilet, WasteSink, Soilable, NarrativeLogic, Employed, ParcelLogic only reordered or untouched) · unit cover green: Stall, DropInRoom, tpa-booth.integration, Conduit · suite: re-runs (fingerprinted) at /finalize, not now · cost: ~37 min (merge + resolution 12, tsc 2×2, gates ~4, test:near 19, packs 3).

## Review wave R1 — norms are house rules, amenities are the premises' (owner, 2026-12-23)

The owner in review of !918 (2026-12-23): *"Norm on every Zone feels off. and a lot of the stuff on Location and not
Locale? … I just suspect somethings off with how broadly stuff is being applied. the amenities thing is also specific
to like certain places only."* The direction below is the owner's (*"yes do it in this MR"*); this section is its
engineering. It supersedes D14, D16 (where the norm is declared and read), D80, D139 (where the door is named) and the
`Location`/`SpatialZone` lines of § Fields, per host. D15/D68 (`lint:restrooms`) keep their rule and change their
source. No code is written by this section. Server paths below are under `S/`.

### ⛔ Product gaps — for the owner before the sub-wave named

Everything here is something a person reads or an author types that the requirements' surface does not carry. None is
decided below; each sub-wave says which it waits on.

- ✅ **Owner's answers (2026-12-23, "yes take all four"):** Q1 — the drafts as written (*"Staff wash their hands before
  they serve."* · *"Leave the restroom as clean as you found it."* · *"Nobody here minds the state of the restroom."* ·
  *House Rules of the Sump*). Q2 — `norm:` on a provision; `amenities:` and `amenitiesAt:` on a title claim. Q3 — accept:
  an open unflushed toilet is found by its next user. Q4 — amend the six requirements sentences in place, dated.
- **Q1 — the words of the new house-rule provisions** (blocks R1a's content commit). House rules are public law
  (house-rules-act/0.2) and a provision is its `text`. Three are needed: the lounge's *staff wash* (Dave's Bar), the
  lounge's *restroom left clean*, the Sump's *restroom tolerates soiled* — and the Sump needs an instrument `title`.
  Drafts, the owner's to change: *"Staff wash their hands before they serve."* · *"Leave the restroom as clean as you
  found it."* · *"Nobody here minds the state of the restroom."* · *House Rules of the Sump*.
- **Q2 — three authored names** (blocks R1a and R1d): the provision's typed block (`norm:` below, holding `upkeep`,
  `staffWash`, `at`), and the title claim's two keys (`amenities:` for the premises, `amenitiesAt:` for one place of
  it). The values inside them are the shipped ones, unchanged.
- **Q3 — somebody else's dirt on a fixture that stands OPEN in a room** (blocks R1c). Today any arrival in any place
  scans its contents, so the next person in finds an unflushed toilet that stands in no stall (a home's bathroom). With
  the scan gone, R1c's two triggers are the stall you step into and the floor you step onto. An open-standing toilet or
  basin is then found by nobody on arrival. Either that is accepted, or it is found at another moment (when it is next
  used, say) — a different telling. No drive step reads it (20 uses a stall; 17, 19, 21 the floor); shipped content with
  the case: Terminus homes.
- **Q4 — the requirements' own sentences.** Six say a PLACE declares its norms or its amenity answer: pattern 2's row
  (l. 139), § Placement (l. 154–157), l. 223, the default (l. 500), the author's surface (l. 548–549). The approved
  direction contradicts them; R1e amends them in place, dated, as decision 15 was — the owner confirms the wording
  there.

### Grounding (verified 2026-12-23, tip `48fa28168b`)

**What exists and already does the job**

- **House rules are a shipped law instrument that no code reads.** `C/panterasbox-lounge/content/law/house-rules.yaml`
  (`enactment.process: proprietary`, `body: the lounge group`, `status: draft`; provisions with `enforcement:` and
  `cites:`; provision 1.2 *Be nice.* is already `enforcement: norm`). The kind is `C/compact-law/content/kinds/law.yaml`
  (`shipped: { dir: law }`; *"`process: proprietary` + `body:` the holder = house rules … at `<extent>/law/`"*). The Act
  is `C/compact-law/content/law/house-rules-act.yaml` — 0.1 *a law document at `<extent>/law/`, binding everyone within
  the extent*; 1.4 *breaking one is never a crime*.
- **One reader of law as provisions:** `platform/idea/catalogue/LawCatalogue.ts`. `parse()` reads five typed blocks
  (`parameter`, `award`, `trope`, `counting`, `weight`) into value classes in `lib/governance/Law.ts`; `enforcement:`
  is not read at all. Its index (`build()`) lists `/compact/law` only (P29: a body's own laws set no setting, pay
  nothing, schedule nothing). `ensure(path)` (from `lib/document/DocumentCatalogue.ts`) parses any `law` document by
  path; a provision is live unless the instrument is `model|repealed|superseded|suspended`, the provision `repealed`,
  or its `state` starts `uncodified` — so `draft` house rules are in force. `forget()` is called by
  `AppApi.projectLaw` (installer, enactment); the `law` kind is deliberately not `catalogued`, so
  `DocumentLogic`'s per-kind `forget` (l. 565, 1445, 1701) does not reach it.
- **Lib mixins already reach a catalogue** by a type import and its path (`lib/archetype/Archetype.ts`,
  `lib/magic/Caster.ts`, `lib/perception/Lighting.ts`).
- **The premises citation.** `lib/parcel/ParcelRecord.ts` carries `waterSource`, `wasteSink` (sanitation D9),
  `powerSource`, `powerOrder` (a `string[]`), `demandResponse`, `powerPayer`; `TitleClaim` mirrors them;
  `api/pack.ts` `RequiredTitle` + `platform/idea/api/PackLogic.ts` (l. 478–570 validation, l. 3615 claim build) read
  them off `requires.title[]`; `platform/idea/registry/ParcelRegistry.ts` `grant()` writes a new row and fills a
  citation an existing row lacks (l. 518–560); `waterOf`/`wasteOf` (l. 196–238) resolve longest-prefix, then walk
  `parentParcel` for the first row that cites. `ParcelApi.waterOf/wasteOf/powerOf` take a PATH. No claim field is a
  map today; none names a place below its extent. `Location.premisesPath()` (`lib/place/Location.ts` l. 336) is what a
  fixture asks the registry with: the persistence key of a keyed room, else the template path.
- **Sub-parcels under a district exist** (`C/test-fixtures/pack.yaml` l. 116: `/world/terminus/city/market/bathhouse`,
  `parentParcel: …/market`). Nothing in R1 needs a new one.

**What R1 removes or moves**

- `lib/place/Location.ts` l. 95–306: fields `amenities`, `norms` (both `authorable`); `getAmenities/setAmenities`,
  `amenityAnswer`, `amenitiesOf`, `getNorms/setNorms`, `normFor`, `holdsToilet`, `holdsBasin`, `upkeepBand`,
  `pastNorm`, `keptSurfaces`, `onEntered`, `onExited`, `commonsSurfaces`. Every arrival in every place runs
  `commonsSurfaces()` (floor + a contents scan); every departure of a body with its own hand dirt runs `holdsBasin()`.
- `lib/zone/SpatialZone.ts` l. 90–92, 300–328: `amenities`, `norms` and their four accessors, on every spatial zone.
- `lib/place/Norm.ts` (`Norms`, `NormRecord`, `NormDimension`), `lib/place/Amenity.ts` (`AMENITIES`, `Amenities`,
  `AmenityAnswer`, whose `door` holds an `Exit`).
- `onEntered`/`onExited` are an OPTIONAL `Exitable` protocol (`lib/boundary/Exitable.ts` l. 238–240), called by
  `Mobile.traverse`'s post-move block (`lib/spatial/Mobile.ts` l. 808–813). Before D80 only subclasses had them.
  Other implementers, none of them commons: `platform/place/Tombstone.ts`, `platform/thing/Booth.ts`,
  `C/tpa/src/thing/TpaBooth.ts`, `C/water/src/place/BankPatch.ts`, `lib/place/WaterPlace.ts`,
  `lib/expanse/FrameSited.ts`, `world/substation/FloodedCell.ts`, `C/generic-objects/src/place/DropInRoom.ts`.
  `Tombstone` and `DropInRoom` call `super` only because D80 put a body on `Location`.
- The same post-move block already asks the arrival floor directly (`toFloor.receiveTraffic(mover)`, cleanliness D15:
  *"the floor is a fixture and is asked directly, never searched"*), and calls the mover's `onTraversed(exit)` —
  implemented by `lib/respiration/Respiration.ts` l. 946 and `lib/place/Cartographer.ts` l. 152, each chaining to the
  prototype below. `Exit.getSource()` exists (`lib/boundary/Exit.ts` l. 609).
- `SoilableMixin` already finds its own place and reads the norm itself on the `tidy` path
  (`lib/cleanliness/Soilable.ts` l. 755–759, `commonsPlace()`), while `noteFoundBy(finder, norm, place)` is handed both.

**Who authors them today** (`git grep -n "norms:\|amenities:" packages/content`)

| row | says | under claim |
|---|---|---|
| `C/panterasbox-lounge/content/world/lounge.yaml` (zone) | `amenities.restroom: { elsewhere: The restroom is downstairs., at: /world/lounge/place/restroom }` | `/world/lounge` |
| `…/lounge/place/bar.yaml` | `norms: { staffWash: true }` | `/world/lounge` |
| `…/lounge/place/restroom.yaml` | `norms: { upkeep: clean }` | `/world/lounge` |
| `C/test-fixtures/…/city/general-store.yaml` (zone) | `amenities.restroom: { elsewhere: The nearest is the public convenience on the market square. }` | `…/city/general-store` |
| `…/general-store/shop-floor.yaml` | `amenities.restroom: none` | same |
| `…/city/market/cafe.yaml` | `amenities.restroom: { via: restroom }` | `…/city/market` |
| `…/city/market/dive-bar.yaml` (zone) | `norms: { upkeep: soiled }` | `…/city/market` |
| `…/market/dive-bar/bar.yaml` | `amenities.restroom: { via: east }` | `…/city/market` |

Comments only: `…/market/convenience.yaml`, `…/dive-bar/restroom.yaml`,
`C/generic-objects/content/stuff/idea/exits/restroom-door.yaml`, `C/generic-objects/src/idea/DropInDoor.ts`.

### Decisions

- **D143 — a norm is a typed clause of a house-rule provision.** `LawCatalogue.parse` reads a sixth block, `norm:
  { upkeep?: <soil band>, staffWash?: <bool>, at?: <absolute path> }`, into `NormClause` (`lib/governance/Law.ts`,
  beside `AwardClause`: its `ProvisionRef`, the two dimensions, `at`). Refused by citation, as the other five are: an
  unknown key, a band outside `SOIL_BANDS`, a non-boolean, an `at` that is not under the document's own extent (the
  path before `/law/` — house-rules-act/1.2, *no house rule reaches past the holder's extent*), a `norm:` on a
  provision whose `enforcement` is not `norm` (the owner: *an expectation with no enforcement*), or on an instrument
  whose `enactment.process` is not `proprietary`. `at` omitted means the whole extent. `Law.getNorms()` returns the live
  ones. `lib/place/Norm.ts` is deleted; nothing else keeps its types.
- **D144 — the norm read is the catalogue's, by path.** `LawCatalogue.normAt(paths: readonly string[])` →
  `{ upkeep: SoilBand | null; staffWash: boolean }`. For the covering parcel of the first path
  (`ParcelApi.coveringParcelOfSync`) and each `parentParcel` above it (the `waterOf` walk, seen-set included): the
  proprietary `law` documents under `<extent>/law/` (`DocumentApi.list`, the range read `build()` uses), parsed and
  kept per extent. A clause applies when its `at` is a prefix of any given path; per dimension the longest `at` wins,
  the nearer parcel before the farther, and two clauses tied on one dimension raise one diagnostic and the first in
  path order stands (the `parameters` rule). Callers pass the place's `premisesPath()` and its template path (the pair
  `Soilable` l. 761 already builds). P29 is untouched: a norm moves no setting, pays nothing, schedules nothing, and
  the Compact's index does not hold it. The per-extent memory is dropped by `forget()`; ⚠ see risk 2.
- **D145 — the commons is a value, not a place's methods.** `lib/cleanliness/Commons.ts` (the "named value-object" row
  of the module table; requirements pattern 1's own noun, and `Commons.test.ts` already carries it): `new
  Commons(place)`, no statics, no state but the place. `surfaces()` (the floor, what stands here, what stands in a stall
  here; never a body — `commonsSurfaces` + `keptSurfaces`), `upkeep()` (D144's authored band, else *marked* when the
  place holds a toilet, standing open or in a stall, else `null` — the restroom default stays derived and stays the
  only default), `staffWash()`, `band()` (was `upkeepBand`), `past()` (was `pastNorm`), `holdsBasin()`. `Toilet`,
  `Booth`, `Basin` are imported on use exactly as `Location` does today (`Booth` will import `Commons`).
  It composes on nothing, so a place that nobody asks about does nothing.
- **D146 — each reader builds one where it reads.** `SoilableMixin` (the `tidy` path, and `noteFoundBy`, which now
  takes the finder alone and resolves its own `commonsPlace()` and norm — the same shape as its `tidy` path);
  `HygieneMixin.noteLeftUnwashed(place)` (the `upkeep() !== null` and `holdsBasin()` gates) and
  `onShiftWhereStaffWash` (D144 by PATH — no `findByTemplatePath`, so an unloaded post is still read);
  `EmployedMixin` (both `upkeepBand` reads and `judgeShift`'s norm); `NPC` l. 647; `lib/behavior/tidies.ts` l. 207;
  `platform/thing/Booth.ts` l. 152–170 (its scan stays, the norm lookup goes into `noteFoundBy`).
- **D147 — the crossing asks two things it already has in hand.** `Location.onEntered`/`onExited` are deleted, and
  `DropInRoom` and `Tombstone` stop calling `super` (the baseline for `Tombstone.ts` is the branch's own merge point,
  per file — CLAUDE.md worktree rule 7). Arrival: in `Mobile.traverse`'s post-move block, beside
  `toFloor.receiveTraffic(mover)`, the arrival floor is asked `hasLeftBy()` and, only when it has, `noteFoundBy(mover)`
  — outside `receiveTraffic`, whose early returns (no feet, a floor that takes no soil) are about tracking dirt in, not
  finding it. `Booth.onEntered` keeps asking its own. Departure: `HygieneMixin` gains `onTraversed(via)`, chaining to
  the prototype below as `Cartographer` does; a body with its own dirt on its hands
  (`carriesOwnDirtOnHands()`, the check that is first today) asks `noteLeftUnwashed(via.getSource())`. If the mixin
  order makes that chain unsafe on any composing host, the fallback is one line in the same post-move block beside
  `fromFloor.soilFeetOf(mover)`. Per crossing in a place nobody has fouled: one field read on the floor already in
  hand and one on the mover; no contents scan, no norm read. ⚠ Q3.
- **D148 — an amenity is a citation on the premises' title.** `ParcelRecord` gains `amenities` (the premises' record:
  `{ restroom: none | { elsewhere, at? } }` — the shape a zone row had, checked by `new Amenities(raw, 'zone')`
  unchanged) and `amenitiesAt` (place template path → `{ restroom: { via } | none | { elsewhere, at? } }` — the shape a
  place row had, checked by `new Amenities(raw)` unchanged, each key under the claim's extent). `TitleClaim`,
  `RequiredTitle`, `PackLogic`'s validation and claim build, `ParcelRegistry.grant` (new row; fill a row that has
  neither) and `schema/parcels.yaml` follow `wasteSink` line for line. `lib/place/Amenity.ts` moves to
  `lib/parcel/Amenity.ts`; `AmenityAnswer`'s `door` carries the way's NAME (`{ kind: 'door'; via: string }`), so the
  value no longer imports `Exit`, and the `'place' | 'zone'` holder words become `'place' | 'premises'`.
- **D149 — `ParcelApi.amenityOf(premises, need, place?)`** (→ `ParcelLogic` → `ParcelRegistry`, `SecurityPolicies.Public`
  stated, D141's rule; the twin of `wasteOf`, a path first, never a world object). Returns `{ via: string | null;
  answer }`: `via` is the covering row's `amenitiesAt[place]` way for the need, when it names one; `answer` is what
  stands without it — the place entry's `none`/elsewhere, else the covering row's `amenities`, else each `parentParcel`
  above; a `none` keeps walking for the first elsewhere as its `nearest`; nothing anywhere is `unanswered`. This is
  `amenityAnswer`'s order with *zone above* read as *premises, then parent parcel*.
- **D150 — the one reader resolves the door.** `EliminationMixin.noToiletHere` (`lib/metabolism/Elimination.ts` l.
  601–620, the only caller of `amenityAnswer`) asks `amenityOf(room.premisesPath(), 'restroom', room.getTemplatePath())`,
  answers `door` when `room.getExit(via)` stands built, and `answer` otherwise — today's fall-through for a way that is
  gone or unbuilt. The three refusal rows and `NPC`'s two errand cases (l. 610–625) read the same facts.
- **D151 — `lint:restrooms` reads the claims.** Indoor is unchanged. Answered: `amenitiesAt[<row path>].restroom` in
  any manifest (a `via` must still name one of the row's own `exits:` entries); or the longest-prefix claim over the
  row's path, or a `parentParcel` above it, declares `amenities.restroom`; or the row is born with a toilet. The
  finding's words name the claim. `UNANSWERED_CEILING` stays **144**; `--report` before and after must list the same
  rows, and a row that moves is explained by name in the drive record (a zone's reach and a path prefix's are not
  always the same set — risk 3).
- **D152 — content moves value for value.** Nothing a player reads changes but by Q1 (new provisions exist) and Q3.
- **D153 — the Sump's house rules ship at the pack's root** (build R1a). A pack ships a `law` document only at
  `<root>/law/<file>` (`shipped: { dir: law }`, no `at: path`), so a deeper extent is not reachable from a pack: the
  plan's fallback stands — `/world/terminus/law/sump-house-rules`, `at: /world/terminus/city/market/dive-bar`. The
  market's parcel walks up to `/world/terminus`; one holder (the Terminus municipality) holds both, so 1.2 holds.
- **D154 — a law write goes live at the funnel** (build R1a; risk 2). `DocumentLogic`'s save and delete tell the
  resident `LawCatalogue` to forget the path (`forgetLaw`, by the kind's name, an `instanceof DocumentCatalogue` narrowing — the kind stays un-`catalogued`, so a
  private draft keeps its readers). `LawCatalogue.forget(paths)` drops the house-rule norms always and the Compact's
  index only when a path lies under `/compact/law/` (or none is named — `projectLaw`'s call), so a holder's edit never
  re-reads the Compact. Tested in `DocumentLogic.funnel.test.ts`.
- **D155 — a tie is settled when an extent's rules are read** (build R1a). Two clauses tied on one dimension cover the
  same paths only when their `at` is the same, so the tie is found once per read of `<extent>/law/` (one diagnostic, the
  first in path order stands) rather than on every ask. A `norm:` that states neither dimension is refused.
- **D156 — `noteFoundBy` filters before it reads the law** (build R1b). It is `async` now (the house rules are a
  document read); the sync scan for somebody else's untold, unaccidental dirt runs first, so a thing whose only dirt is
  the finder's own, an accident's or already told reads no rule at all. The `soil` beat's facts are unchanged.
- **D157 — the departure is asked in the crossing, not on `HygieneMixin.onTraversed`** (build R1c; D147's fallback).
  The `onTraversed` chain is a duck-typed probe at every link (`typeof inner === 'function'` on the base prototype —
  `Respiration`, `Cartographer`), and a third copy would be a new probe in the diff (the brief's P4: fixed in the wave,
  never added). So `crossExit`, beside the feet, asks `MixinApi.isHygienic(mover) && mover.carriesOwnDirtOnHands()` →
  `noteLeftUnwashed(source)` — typed narrowing, the hygiene still decided on the mixin. `noteLeftUnwashed` now takes the
  place left (any `Stuff`) and owns both gates D146 named: a `Location`, a basin there (`Commons.holdsBasin`), then the
  upkeep. Nothing joins the `onTraversed` chain, so risks 4 and 5 cannot fire; `witness.test.ts` holds the order.
- **D158 — Q3: an open toilet's bowl is found at its next use** (build R1c; the owner's answer). `Toilet.take(load,
  by)` asks `noteFoundBy(by)` first, when the bowl remembers anybody, and awaits it before the flush can take the dirt
  — so the beat order is *soil* then *tidy*, as it was when the arrival scan found it. A stall's toilet was found on
  stepping in and is told once; the user's own dirt is never theirs to find. A basin standing open is not found on
  arrival any more (the owner's Q3 named the toilet only). ⭐ **Basins too (the owner, 2026-12-23):** `Basin.drawWaterFor` asks
  `noteFoundBy(actor)` the same way before the wash, so a dirty basin is found by the next one who washes at it — the
  same call, the same beat, the same norm gate; still never on arrival. Tested in `Toilet.test.ts` (red without it).

- **D159 — the citation carries the way's name; the answer has no door** (build R1d). `ParcelApi.amenityOf` returns
  `AmenityCitation { via, answer }` and `AmenityAnswer` is `elsewhere | none | unanswered` — D148's *"`door` carries the
  way's NAME"* became the citation's `via`, since the registry never sees a way: `noToiletHere`, the one reader that
  holds the place, takes `room.getExit(via)` while it stands built and otherwise words the answer. `lib/parcel/Amenity.ts`
  imports nothing.
- **D160 — a place's entry is found up the walk, and its `none` reads its own row's premises** (build R1d). The first
  row on the covering-then-parent walk with an `amenitiesAt` entry for the place gives `via` and its `none`/elsewhere;
  a place's `none` names the nearest elsewhere starting at that same row's `amenities` (the premises stands above the
  place), a premises' `none` from the row after it. The first registry test caught the off-by-one (`nearest: null`
  where the general store's shop floor needs the store's elsewhere).
- **D161 — P6 for the two fields** (build R1d). `ParcelRecord.amenities` / `.amenitiesAt` land in `parcels` (`reset:
  wipe`), written only by `grant` from a claim (a new row, or one that says nothing of amenities — never overwritten)
  and re-granted at the next install; they mirror and owe against no other collection; `null` on every row but the
  three claims that author them (the lounge, the general store, the market). Mongo keys are place paths (no `.` in
  any; a dotted path would want the list form).
- **D162 — `lint:restrooms` reads the manifests itself** (build R1d). The `check-water-posture` reader, inline (a
  script, not the mudlib): `amenitiesAt[<row path>]` in any manifest (a `via` still names one of the row's `exits:`),
  else the longest-prefix claim or a parent parcel's `amenities`, else a toilet. `--report` before and after: the same
  144 rows, byte for byte (`diff` empty). Positive control: the lounge claim's `amenities` renamed → 147 (its three
  indoor rooms), restored → 144.

- **D163 — the re-drive's set is the touched steps plus what they stand on, and 19 stands on 15–17** (build R1e).
  Named (R1 and #375's `go`): 3, 4, 6, 8, 9, 13, 14, 19–25, 27–29, 35. Prerequisites: 1, 2, 5, 7 (Ana's body and the
  restroom's first users), 10–12 (the paper holder 13 reads empty), 18 (Liz and Max, whom 19 reads), 26 (between 24's
  outfall reading and 27). The first run skipped 15–17, which moved the clock under Stew: his round reached the
  restroom inside 18's ten minutes and mopped Liz's accident — and its name — before Max's wash (the drive heard
  *Steward 6 mops the restroom floor.*). In record order (1–19) 19 is green; no code changed. A narrowed drive
  through Stew's restroom keeps every step between the ones it names.
- **D164 — a telling names only whom its chronicle's owner saw or knows** (finalize audit). `tellingVars` is per owner
  now: the owner's own role reads them; another party reads the name the owner KNOWS (`knownNameOf`), else — seen in
  the incident — the handle they were seen as, else *someone*. "Seen" is a new optional `BeatOccurrence.perceived`
  (identity → identities), stated by the producer that knows: the hands beat (the witnesses saw the soiler; the
  soiler saw only those it perceives), the commons beats (perceived among the parties as raised), the trace (`{}`: an
  illness has no eye). Absent (every durable ledger beat — a fight, a gift), the parties were present to one another,
  so a stranger reads as their handle, never their true name. The rows' words are unchanged.
- **D165 — a `by` names its doer: the participant contract** (finalize audit). `soil` / `removeSoil` /
  `Toilet.take` / `Toilet.flushWith` and Hygiene's `soilFrom` / `soilHands` / `soilBodyPart` admit a `by` only when it
  names nobody, the call is the thing's own code (`SelfOnly`), the caller names itself (`SelfSubject`), or the person
  acting is named (new `SecurityPolicies.ActorSubject(i)` — a controller completing its giver's pour). `soil` also
  admits a Hygiene body (its own deposits on what it wears and stands on, its doors gated alike); the Hygiene trio
  also admits `CombatLogic` (a struck body bleeds: `by` the target). `markLeftByTold` admits only a Hygiene body that
  is the deposit's leaver. Census: every production caller passed one of these with no change; 30 test sites now
  call as their doer (`withRootContext`). Residual, recorded not fixed: `washSite(spec.by)` and `Washable.wash`'s
  `req.actor` still carry a cleaner unchecked (possession is capability).
- **D166 — only a toilet's flush hands a sink its load** (finalize audit). `WasteSink.takeWaste` is
  `FromModule('/platform/thing/Toilet', includeSubclasses)`; the overrides (`Reclaimer`, `Conduit`, `Midden`) answer
  to it. The census found one production caller (`Toilet.flushWith`); a pour and a relief reach a sink only through
  the toilet they went into.
- **D167 — the sewer forgets whose** (finalize audit, P31). `Conduit` keeps `load.carrying.anonymous()` (new
  `CarriedLoads.anonymous()`: the same organisms and loads, `from` `''`, no act); `receivedCarrying().organisms()`
  reads as before.
- **D168 — "told" is saved with the dirt** (finalize audit, P32). `LeftBy` is `{ by, accident?, told? }` again (W6's
  shape); the runtime `leftByTold` Set is gone, `setLeftBy` restores `told`, and fresh dirt is untold. It rides the
  same field (`leftBy`, in whatever keeps the thing; empty on nearly every row). NarrativeApi's header now says what
  IS persisted: `leftBy`, `carriedFrom`, `handCarried`.
- **D169 — one place decides who hears a flush** (finalize audit, P5/P17). `Toilet.heardFlushing(beside)`: a shut
  stall's place hears the row's words (`relief-peer-flush`, unchanged); those beside the toilet hear them too only
  when the act's own line did not tell them (a pour does, a relieve's `relief-peer-toilet` already says it). Both
  `take` and the pour go through it; the controller no longer emits, and `ExcretionDone.enclosure` is gone. A pour
  in a stall is now overheard outside, as a use is.
- **D170 — the two kindness tropes diminish** (finalize audit). *Cleaning Up After Someone Else* takes Just Doing
  the Job's window (`{ window: 2592000, falloff: 0.5 }`, no counterparty in its cast); *Covering for Someone* takes
  Tending the Stranger's (`{ window: 2592000, falloff: 0.5, per: helped }`, per the one helped). Nothing pins their
  digests.
- **D171 — NPC relief is one act a beat** (finalize audit). `seeToRelief` types one command: `go <stall>` (marks the
  round `stall`), or `relieve` (round → `out` in a stall, else `wash`). `returnFromFending` walks the rest a beat at a
  time: `go out`, then the post's or the work's wash (D124/D129), then the post. `isAwayForRelief` is true while the
  round is `out`/`wash`, so the way back presses (D128) and other discomforts wait (D124).
- **D172 — `test-fixtures` depends on `compact-law`** (finalize audit, `lint:document-kinds`). The Sump's house rules
  are a `law` document, and the kind is compact-law's; declaring it again would be a second owner. package.json +
  lockfile, as W10b did for the lounge and base-library.
- **D173 — the norm suite runs on synthetic rules; the shipped rows are parsed beside them** (finalize audit,
  `lint:test-content`). `LawCatalogue.norms.test.ts` and `DocumentLogic.funnel.test.ts` use `/test/**` (rules shaped
  as the lounge's and the Sump's); the parse of the shipped lounge and Sump rows moved to
  `test-fixtures/src/city/market/__tests__/house-rules.test.ts`.
- **D174 — the layering finding is filed, not fixed** (finalize audit): lib/ substrate's on-use `instanceof` of
  platform classes (Commons→Booth/Toilet/Basin; Soilable/Hygiene/Employed/NPC→Location) — #384.
- **D175 — the suite's six are the tests catching up, not the rows** (finalize, full suite): the spoiler snapshot
  takes this build's 17 fields (`SoilableMixin.carried` at 2 beside `stains`; the rest 0, review log entry written);
  urine's `once-living` is honest (lime on a privy), so the corrosion test names it a non-food gain; Restaurant
  Supply's paper and soap (D25/D98) join the market test's list, which now takes an absolute path for another pack's
  good — § 6d itself is unchanged; the input-mode test's cold `preloadAll` timed out under suite load (6.2 s at
  load 13, 2.8 s alone, nothing this branch changed) and gets a 30 s budget.

### New and retired substrate (P1, P10–P13, P17)

| item | P1 — what already does its job | P10 | P11 | P12 | P13 |
|---|---|---|---|---|---|
| `norm:` clause + `NormClause` | house rules (shipped, unread) and `LawCatalogue.parse`'s typed blocks; searched `enforcement`, `house-rules`, `settingAt`/`local-law` (a seat's dial on a legal parameter — not a holder's rule) | the rule IS a `law` document | readers ask one call | replaces `Norms`, adds no second | n/a (value) |
| `LawCatalogue.normAt` | the catalogue's own lookups (`parameter`, `method`) | — | one read for both dimensions' callers | replaces `normFor` | n/a |
| `Commons` | *genuinely new as a class*; replaces seven `Location` methods. Searched `lib/cleanliness`, `lib/ground` (`Floor`), `Exposure` (a computed value about a place) | none stored | callers do not branch on place class | replaces, 1:1 | n/a |
| `ParcelRecord.amenities`, `.amenitiesAt` | `waterSource`/`wasteSink` and the parent walk | fields on the `parcels` Document | `amenityOf` hides place vs premises vs parent | replaces the two row fields | n/a |
| `ParcelApi.amenityOf` | `waterOf`/`wasteOf` | — | one call | replaces `amenityAnswer` | n/a |
| `HygieneMixin.onTraversed` | `Mobile`'s mover hook, two implementers | — | — | — | *"the body's hygiene"*: the body walking its own dirt out is its header's sentence |

Retired: `Location.amenities/norms` and fourteen members; `SpatialZone.amenities/norms` and four accessors;
`lib/place/Norm.ts`; `Location.onEntered/onExited`; `noteFoundBy`'s `norm` and `place` parameters. No new mixin, Api
class, logic singleton, document kind, collection, event or broadcast (P17: none). `Mixins` is untouched.

### Host placement (P2)

- **Norms: no host.** A norm is a provision; the places it covers are named by the provision. Of ~155 indoor rows,
  three state one today. Putting the read on `Room`/`PersistentRoom` instead (the rung `PlumbedMixin` sits on) was
  weighed and declined: it still answers *nothing expected* on nearly every room, and pattern 1's later cases (a
  campsite) are not rooms.
- **Amenities: the parcel row**, beside the other things a premises cites. Every parcel may carry one; most districts
  will, since the answer is asked of every indoor place under them (`lint:restrooms` drives the count to zero).
- **`Commons`: composed on nothing.** It claims nothing about any class.
- **`HygieneMixin.onTraversed`:** on the hosts `HygieneMixin` already composes; it claims that any hygienic body may
  carry its own dirt out of a room, which is that mixin's subject. Its first line is the existing field check.
- **The floor's arrival ask** adds no member to `FloorMixin` or `SoilableMixin`; it calls two that exist.
- **Narrowing guards added: none.** `Location` loses its imports of `Toilet`, `Booth`, `Basin`, `Soilable`.

### The surface, by kind

**What an author writes — the bar's norm** (`C/panterasbox-lounge/content/law/house-rules.yaml`; key name Q2, text Q1):

```yaml
  - id: "2"
    title: Dave's Bar
    provisions:
      # …2.1–2.3 as shipped…
      - id: "2.4"
        text: >-
          <Q1 — the owner's words>
        enforcement: norm
        norm: { staffWash: true, at: /world/lounge/place/bar }
        deliberation: [sanitation D23 — declared by the author, never derived]
  - id: "3"
    title: The restroom
    provisions:
      - id: "3.1"
        text: >-
          <Q1 — the owner's words>
        enforcement: norm
        norm: { upkeep: clean, at: /world/lounge/place/restroom }
```

The Sump's is a second instrument in `C/test-fixtures/content/law/` (the pack's root is `/world/terminus`, a claimed
extent the market's parcel walks up to), one provision with `norm: { upkeep: soiled, at:
/world/terminus/city/market/dive-bar }`. The builder checks first whether a pack may ship a `law` document at a
deeper extent; either way the read is the same walk.

**The café's amenity** (`C/test-fixtures/pack.yaml`, the market's existing claim; key names Q2):

```yaml
    - extent: /world/terminus/city/market
      parentParcel: /world/terminus
      # …holder, landUse, feeder, waterSource, wasteSink as shipped…
      amenitiesAt:
        /world/terminus/city/market/cafe:         { restroom: { via: restroom } }
        /world/terminus/city/market/dive-bar/bar: { restroom: { via: east } }
```

The general store's claim: `amenities: { restroom: { elsewhere: The nearest is the public convenience on the market
square. } }` and `amenitiesAt: { /world/terminus/city/general-store/shop-floor: { restroom: none } }`. The lounge's:
`amenities: { restroom: { elsewhere: The restroom is downstairs., at: /world/lounge/place/restroom } }`.

**Api statics:** `ParcelApi.amenityOf` (+1, gated `Public`). **Catalogue:** `LawCatalogue.normAt`. **Value classes:**
`NormClause`, `Commons`; `Amenities` moved. **Mixin methods:** `HygieneMixin.onTraversed` (+1);
`SoilableMixin.noteFoundBy(finder)` (two parameters fewer). **Fields:** `ParcelRecord.amenities`, `.amenitiesAt`.
**Command layer, reasons, help topics, settings, beats, tropes:** unchanged. **Studio:** the two `authorable` fields
leave `Location` and `SpatialZone`'s schema with the fields.

### Census of consumers

| consumer | today | after |
|---|---|---|
| `lib/cleanliness/Soilable.ts` l. 532, 755–759 | `noteFoundBy(finder, norm, place)`; `place.normFor('upkeep')` | `noteFoundBy(finder)`; `new Commons(place).upkeep()` |
| `lib/cleanliness/Hygiene.ts` l. 424–430, 465–476 | `place.normFor('upkeep')`; `where.normFor('staffWash')` on a found place | `Commons` gates; `normAt([path]).staffWash` |
| `lib/employment/Employed.ts` l. 618, 660–662 | `upkeepBand()`, `normFor('upkeep')` | `Commons.band()`, `.upkeep()` |
| `lib/npc/NPC.ts` l. 610–625, 647 | errand facts; `post.normFor('staffWash')` | same facts; `Commons(post).staffWash()` |
| `lib/behavior/tidies.ts` l. 207 | `room.pastNorm()` | `new Commons(room).past()` |
| `platform/thing/Booth.ts` l. 152–170 | scan, then `place.normFor` | scan, then `noteFoundBy(mover)` |
| `lib/metabolism/Elimination.ts` l. 604 | `room.amenityAnswer('restroom')` | D150 |
| `lib/spatial/Mobile.ts` l. 808–825 | calls the place's hooks | + the floor ask (D147) |
| `C/generic-objects/src/place/DropInRoom.ts` l. 115–123, `platform/place/Tombstone.ts` l. 101 | `super.onEntered/onExited` | no `super` |
| `scripts/check-restrooms.ts` | rows and zone rows | manifests (D151) |
| tests | `lib/place/__tests__/Location.amenity.test.ts` (7 cases) → a `ParcelRegistry` amenity test + an `Elimination` door case; `lib/cleanliness/__tests__/Commons.test.ts` (calls `r.onEntered`) → drives the two triggers; `platform/thing/__tests__/Toilet.test.ts` l. 277–279; `platform/idea/cmd/employment/__tests__/apply-clock.test.ts`; `Tombstone.test.ts` (unchanged calls); a new `LawCatalogue` norm-clause test (parse, refusals, nearest-wins, the walk) |
| `packages/wire/tests/sanitation.soak.dirty.wire.test.ts` l. 216 | `r.upkeepBand()`, `r.pastNorm()` by `eval` | the same two reads through `Commons` |
| docs | `docs/subsystems/sanitation.md`, `cleanliness.md`, `location.md`, `narrative.md` name the row fields → rewritten in R1e; `parcel.md`, `water-supply.md § premises citation`, `governance.md` (house rules now read by code — the first typed clause outside the Compact's root), `lint-family.md` (`lint:restrooms`' source) gain the new facts |

**Drive steps that read a norm or an amenity** (requirements § drive script): **13** (Stew mops a floor past the norm),
**14** (the player on the seat; `clock off` judges against it), **19–21** (the three place tropes in the lounge),
**22** (the Sump: the same stall plays nothing), **23** (hands, heavier for staff), **24** (the café's door), **27** (the
shop names the convenience), **29** (the place check and its count), **35** (Dave washes — the bar's norm), and the
lounge's bare `relieve` line (*The restroom is downstairs.*). The `span` check (*Stew's rounds keep the restroom within
its norm*) and the walk's restroom leg read the same. R1e re-drives these once, after the whole wave (the reconciled
rule: stale steps, one re-drive after the batch), on a fresh world.

### Convention conformance

- **Module categories:** no new category, no free helper, no new Api class or logic singleton. `Commons` is a value
  class in its subsystem's `lib/` folder (risk 1 says why this is the nearest fit and what the alternative is).
- **Methods are the contract; verbs live on objects:** `amenityOf` takes paths (`lint:object-verbs` stays 0).
- **Persistence per content:** a house rule is a pack-installed document; the amenity rides the `parcels` row, written
  by `grant` only (no runtime setter is added — nothing on the surface asks for one).
- **Gates this wave must pass:** `lint:family` whole; by name `lint:restrooms` (144, same rows), `lint:api-gates` (no
  rise: `amenityOf` states its gate), `lint:lib-statics` (no static on `Commons`/`NormClause`), `lint:schema`
  (`parcels.yaml` says the two fields), `lint:closed-vocabularies` (`AMENITIES` at its new path), `lint:imports`,
  `lint:module-scope`, `lint:instanceable` (no row keeps `norms:`/`amenities:`), `lint:row-repeats`, `lint:laws`,
  `lint:folders`. No ceiling rises; one that would is a finding, not an edit.
- **Tests:** `pnpm test:near` + `C/generic-objects`, `C/panterasbox-lounge`, `C/test-fixtures`, `C/compact-law`
  vitest per sub-wave. The full suite is not run in this wave (review round; CLAUDE.md).
- **American English; no `.js` imports; stage by name.**

### Sub-waves

Each ends at a commit and leaves the branch green on `test:near` + `lint:family`.

- **R1a — the norm clause** (waits on Q1, Q2). `NormClause`, the sixth block in `parse`, `Law.getNorms()`,
  `LawCatalogue.normAt`, its test; the lounge's two provisions and the Sump's instrument. Nothing reads it yet.
  *Accept:* the lounge's house rules parse with two norms; `normAt` answers `clean` at the lounge restroom, `staffWash`
  at the bar, `soiled` at both Sump rooms, nothing in the market square; each refusal in D143 is a test. **~50 min.**
  ✅ **Done (build R1a, 2026-12-23, ~10 min wall).** `NormClause` + the `norm:` block + `LawCatalogue.normAt` (async — every
  reader already awaited `normFor`) in `LawCatalogue.norms.test.ts` (22 cases); the lounge's 2.4/3.1 and *House Rules of
  the Sump* with the owner's words. Risk 2 was real (a `DocumentApi.save` of a law never reached the reader) — fixed
  at the write funnel (D154); risk 3 asserted in `LoungeWarren.test.ts` (host, budded room, bar, kept restroom). D153–D155.
- **R1b — the commons reads leave `Location`.** `Commons`; the six readers (D146); `noteFoundBy(finder)`; delete
  `Location`'s norm half (`norms`, `getNorms/setNorms`, `normFor`, `holdsToilet`, `holdsBasin`, `upkeepBand`,
  `pastNorm`, `keptSurfaces`), `SpatialZone.norms`, `Norm.ts`, and the three `norms:` rows, in one commit (a row
  cannot keep a field its class lost). `Location.onEntered/onExited` stay for this commit, building a `Commons`.
  *Accept:* `Commons.test.ts`, `Toilet.test.ts`, `apply-clock.test.ts` green with their norms authored as house
  rules; `git grep -n "normFor\|pastNorm\|upkeepBand\|getNorms" packages` is empty. **~80 min.**
  ✅ **Done (build R1b, 2026-12-23, ~10 min wall).** `lib/cleanliness/Commons.ts` (surfaces · upkeep · staffWash · band ·
  past · holdsBasin); the six readers switched; `noteFoundBy(finder)` is async and reads its own place's rules only when
  somebody else's untold dirt is on it (D156); `Location`'s and `SpatialZone`'s norm half, `Norm.ts` and the three
  `norms:` rows gone in one commit. The grep is empty but for `Law.getNorms()` — D143's own name, a law's not a place's.
  `Booth` no longer imports `Location` (risk 6 needs no `Commons` import there either). The three tests author their
  norms as house rules through a stubbed `DocumentApi.list` + `ParcelApi.coveringParcelOfSync`.
- **R1c — the crossing** (waits on Q3). D147: the floor ask, `HygieneMixin.onTraversed`, the two hooks and
  `commonsSurfaces` off `Location`, `super` calls out of `DropInRoom` and `Tombstone`. *Accept:* `Commons.test.ts`
  drives a real `traverse` for *found on the floor*, *found in a stall* and *left unwashed*; a spy shows a crossing
  between two clean places reads no contents and no law; `witness.test.ts` order unchanged. **~50 min.**
  ✅ **Done (build R1c, 2026-12-23, ~25 min wall + the verification batch).** The two asks sit in `crossExit` — the
  module-private bare crossing in `lib/spatial/Mobile.ts` that `Mobile.traverse` runs and `LocomotionApi.go` (the act,
  after #375) reaches through it, so riders, led animals and carried bodies pass it too — right after
  `toFloor.receiveTraffic(mover)`: the arrival floor's `hasLeftBy()` → `noteFoundBy(mover)`, and the departure as D157
  (not `onTraversed`). `Location.onEntered/onExited` and `commonsSurfaces` gone; `DropInRoom` keeps its words without
  `super`; `Tombstone.ts` restored from the merge point `5f7ca7ebc6` (only W6 had touched it). Q3: `Toilet.take` finds
  somebody else's unflushed bowl for its next user before the flush (D158). `Commons.test.ts` drives real `traverse`
  crossings (floor, stall, hands, a clean crossing with spies on the floor's `noteFoundBy`, `Commons` and `normAt`);
  mutation-checked (both asks disabled → the floor and hands cases go red). Risk 4/5 do not arise (D157).
  **R1 verification (once, after R1c, tip before the R1c commit):** server tsc 0 errors (462 s, then 131 s after a
  test-type fix), wire tsc 0 (9 s); `pnpm test:near` 1084 files / 11125 tests green (2236 s — wide because `Mobile` and
  `Location` are near everything); test-fixtures 294 ✓ (78 s), generic-objects 54 ✓ (14 s) — panterasbox-lounge,
  compact-law and morality-commons have no vitest; gates laws, closed-vocabularies, duck-typing, lib-statics,
  object-verbs, mixin-order, mixin-names, api-gates, stuff-surface, host-escapes, characterization, tropes, row-repeats,
  folders, instanceable, field-meta, content-refs, module-scope, imports ✓; restrooms 144 / 144 ✓; silent-catch went
  959/958 on the malformed-rule catch and is 958 ✓ after it reports through `DiagnosticApi.record` directly.
- **R1d — amenities on the claim** (waits on Q2; independent of R1a–c). D148–D151, the four manifests' entries, the
  five rows' `amenities:` and both zone/place fields deleted, comments in `restroom-door.yaml`, `DropInDoor.ts`,
  `convenience.yaml`, `dive-bar/restroom.yaml`. *Accept:* the seven `Location.amenity` cases pass as registry cases
  (door, elsewhere, `none` with and without a nearest, unanswered, a `via` whose way is unbuilt falls through);
  `lint:restrooms --report` lists the same 144 rows; `git grep -n "amenityAnswer\|getAmenities" packages` is empty.
  **~90 min.**
  ✅ **Done (build R1d, 2026-12-23, ~10 min of code + the verification batch).** `lib/place/Amenity.ts` →
  `lib/parcel/Amenity.ts` (holder words `'place' | 'premises'`; no `Exit` import); `ParcelRecord.amenities` /
  `.amenitiesAt` with checked setters; `TitleClaim`, `RequiredTitle`, `PackLogic` (a malformed record or a place key
  outside the extent refuses the manifest), `ParcelRegistry.grant` (new row; fill a row that says neither);
  `ParcelApi.amenityOf` (`Public`, stated) → `ParcelLogic` → the registry walk; `noToiletHere` resolves the way.
  Content value for value: the lounge's `amenities` on its claim, the general store's `amenities` + the shop floor's
  `amenitiesAt`, the market's `amenitiesAt` for the café and the Sump's bar; `amenities:` gone from five rows and from
  `Location`/`SpatialZone`. The seven old cases: the four walk cases + the door/`via` + a keyed room + the grant fill
  in `ParcelRegistry.test.ts`, the two door/fall-through cases in `Elimination.relieve.test.ts`, the record's checks in
  `Amenity.test.ts`. The grep is empty but for `ParcelRecord.getAmenities`/`getAmenitiesAt` — the record's own
  readers, not a place's. `lint:restrooms --report`: identical before and after (D162). D159–D162.
  **R1d verification (once, the R1d tree):** server tsc 0 (133 s), wire tsc 0 (10 s); the four touched unit files 97
  ✓ (19 s; one red first — D160 — fixed, 65/65 on the registry file); `pnpm test:near` 1073 files / 11056 tests green
  (≈ 31 min, 49 targets — wide since `Location` and `PackLogic` are near everything); test-fixtures 294 ✓ (72 s),
  generic-objects 54 ✓ (15 s); gates restrooms 144/144, api-gates 1530/1530, laws, closed-vocabularies 4/4,
  duck-typing 424/424 + 0/0, lib-statics 327/327, object-verbs 0, mixin-order, stuff-surface 26/26, host-escapes 0,
  field-meta, schema, content-refs 0, location-graph (82 s), row-repeats, folders 288/288, instanceable, imports,
  module-scope, silent-catch 958/958 ✓ — no ceiling moved.
- **R1e — docs, the requirements lines (Q4), the re-drive.** The eight subsystem docs above; the drive steps named
  above plus the walk's restroom leg, once, on a reset DB; the drive record; `lint:family`; `test:near`.
  *Accept:* every named step passes with its approved line word for word. **~75 min** (a full drive run was 20–28 min).
  ✅ **Done (build R1e, 2026-12-23).** Docs: `sanitation.md` (the amenity answer rewritten as the premises' word,
  norms as house rules, `Commons`, the crossing's two asks, the gates' tests), `location.md` (a place carries neither),
  `parcel.md` (the two fields), `water-supply.md` (the premises' facts: water, drain, restroom), `cleanliness.md`,
  `narrative.md`, `employment.md`, `behavior.md`, `spatial.md` (no place hook on a plain `Location`),
  `app-settings.md` (the `norm:` clause — the first typed clause read outside the Compact) and `governance.md` (house
  rules read by code). The six requirements sentences (pattern 2's row, § Placement ×2, § The commons, the default,
  the author's surface ×2) amended in place, dated (Q4). The re-drive and the walk: § Drive record, *R1e*. D163.

**≈ 5 ¾ h**, one agent, in the order a → b → c → d → e (d may go first if Q1 is slow).

### Risks

1. **`Commons` is a value class that looks at a live place.** The alternatives are worse by this repo's own rules: a
   mixin on a place rung answers *no* on most of its hosts (the review's complaint), and an Api static taking a place
   is `lint:object-verbs`. If review reads it as a helper in a class's clothes, the fallback is the same six members on
   `FloorMixin` (every place has exactly one floor, and it is the first commons surface) — a rename, not a redesign.
2. **A house rule edited at runtime may not go live.** `LawCatalogue.forget` is reached only through
   `AppApi.projectLaw`; the `law` kind is not `catalogued`. R1a's test writes a house-rule document through
   `DocumentApi` and reads the new norm; if it is stale, the fix belongs where a `law` document outside the Compact's
   root is written, and is recorded as a decision.
3. **A zone's reach is not a path prefix.** The lounge's rooms answered through their zone chain; they now answer
   because their path is under `/world/lounge`. A minted or keyed room whose `premisesPath()` is a persistence key
   outside its claim's extent would stop answering. R1a and R1d each assert the lounge bar's, restroom's and a budded
   host room's `premisesPath()` and template path against the claim and the clause; the drop-in restroom has neither
   and falls to the toilet default, as it does today.
4. **A dev database keeps its old parcel rows.** `grant` fills a row that has no amenity and never overwrites one
   (the `wasteSink` rule). Pre-alpha: the drive runs on a reset DB and the deploy resets content; no shim.
5. **`HygieneMixin.onTraversed` joins a chain two other mixins share.** A missed prototype call silences
   respiration's reassess or the map. R1c's test asserts all three fire on one crossing; D147 names the fallback.
6. **Import direction.** `Booth` → `Commons` → (`Booth`, `Toilet`, `Basin` on use). Static imports there would close a
   cycle; keep them on use, as `Location` has them now.
7. **Master moving** under a five-hour wave: `ParcelRegistry`, `PackLogic` and `LawCatalogue` are shared files. Merge
   master before R1a and before R1d; read what it brings first.

## Drive record

*(appended at build time)*

**W2 census (2026-12-21, one fresh world on a reset DB, `WIRE_PORT=2019`, 41 min; tip `27b8693dd7`'s code but for
the multi-act tweak):** 6 files failed, 1 passed (the W2 smoke); 30 failed · 25 passed · 47 skipped. None of these is
judged against master's merge point (no second world was booted), so none is called pre-existing:

- `cleanliness.dirty` — 20 ✗ / 3 ✓. The drive buys a dozen things first and now meets *Your hands are full — you set
  … down.*, so it never holds its apron or gloves; everything downstream reads clean. Carrying, not relief; no step
  reads the urge. Owed: the drive re-staged around carrying (not W2's).
- `mind.dirty` — 5 ✗ / 12 ✓. Step 3 (fed lifts to steady within the hour): a probe shows the hall's body SHIVERING
  at +1 h with no urge at all (73.7 %), so the cold slows it, not `relief`. Step 11 (a night slept drunk): ✗ by W2 —
  two 50 ml gins draw ~0.3 L into the bladder, the sleeper wakes at *need to go now* mid-night (D44), and the
  drive's own `wake` then answers *You are not asleep.* — W10 gives that step a relief or an empty bladder before
  bed. Steps 9, 13, 15: a faint count, a give's telling and an `eval` that answered `went-wrong` — not read further.
- `one-clock.dirty` — 5 ✗ / 9 ✓. Steps 7a–9: the medic, logged in across the file's jumps, is *not conscious*; a
  probe body in the testbed hall reads *starving · parched* by +16 h of jumps while shivering (W0's #317 spend now
  lands). Not the urge or the limit (the probe is awake, `consciousness: full`, at *restroom*).
- `sleep.dirty`, `organism-sleep.dirty`, `cast-in-winter.dirty` — every step skipped: their `beforeAll` sets
  `moderation.automod.newAccount.burst` and is refused `set-by-law` in this world. Harness, not W2; not run.

**W3 world (2026-12-21, reset DB, `WIRE_PORT=2019`, boot 110–124 s, three boots; a temporary probe file, deleted):** the
founder cloned a toilet and a washbasin into the Terminus Registry office (the city-intake + outfall claim). Fresh
`relieve` → *You don't need to go.*; staged bladder 0.4 L + bowel 0.25 kg → *You use the toilet, and flush. Your urine is
pale. There's no paper.* / *That's better.* (the room's pipe stood up, the main drew, the outfall took it); `look me`
→ *Your hands are soiled, fouled.*; `wash` → *You step to … to wash your hands.* … *You wash your hands, but they are
not clean yet.*; a second staged bladder → *You use the toilet, and flush. Your urine is pale.* / *That's better.*
⚠ Unread: the second session's peer lines (the office was pitch dark at that hour; the probe's listen saw nothing) —
W10's drive reads them in a lit room. ⚠ A Seznick House bathroom cannot be a `startLocation` (a room joins a unit
copy, never the row). World stopped by the harness; nothing left on 2019.

**W4 world (2026-12-21, reset DB before each boot, `WIRE_PORT=2019`, a temporary probe file, deleted; six boots, ~3 min
each, the last green):** the founder cloned `/stuff/thing/fixture/stall` into the Terminus Registry office (it came with
its toilet). Mara, a staged bladder: `relieve` → *Use a stall.*; `go stall` → *You step into the stall and close the
door.* (Dana: *… steps into a stall.*); `lock stall` → *You lock the stall.*; Dana `go stall` → *That stall is
occupied.*; `relieve` → *You use the toilet, and flush. Your urine is dark.* / *That's better.* (Dana: *The toilet
flushes.* only); `out` → *You unlock the stall and step out.* (Dana: *… steps out of a stall.*). Dana in, latched, her
connection dropped → Mara reads *… steps out of a stall.* and walks in. TPA: a rider `go booth` at the eternal-city
corner, `tpa register`, `teleport lounge`, `teleport "market street"` → inside the booth; a second player `go booth` →
*Someone is in the booth.*; `out` → the street reads *The console in the TPA booth chimes, and … steps out.*; the
second in, dropped → *The console in the TPA booth chimes twice, and … steps out.* Nothing listens on 2019 after.

**W5 world (2026-12-21, reset DB before each boot, `WIRE_PORT=2019`, a temporary probe file, deleted; four boots, the
first three finding the light's key (`adornments:`, not `props:`) and the W2 paper holder that throws at clone (D74),
the last green but its night step):** Ana in the new Terminus café: `look` → *… A door marked RESTROOM stands at the
back.*; a staged bladder, `relieve` → *The restroom's through that door.*; `go restroom` → *You go into the restroom.*
and the minted room's own look, *A small, clean restroom: a toilet, a basin under a mirror, a light. The only way is
out.* (Bo, in the café: *… goes into the restroom.*); `relieve` → *You use the toilet, and flush. Your urine is pale.* /
*That's better.* (the café's premises drained it); Bo `go restroom` → *The restroom is occupied.*; `out` → *You come out
of the restroom.* (Bo: *… comes out of the restroom.*), and Bo walks in. `relieve here` inside → the floor *a little
urine-stained*; out and back in → a clean floor (the room went with its zone and was minted again). Ana in the room,
her connection dropped → Bo walks in (she was walked out). Cy at the general store: *There's no restroom here. The
nearest is the public convenience on the market square.* + the backticked line; at the bakery (no answer anywhere
above it) *There's no restroom here.* + the backticked line; at the convenience *Use a stall.*, `go stall`, *You use
the toilet, and flush. Your urine is pale.* / *That's better.* Night (run 3, 23:00): the room's `look` reads its
description in its own light. ⚠ Run 4's night step met D66's cold (a 20-hour jump, undressed: *not conscious enough*),
not W5. `feel` in the room: *as cold as outside* — the café is unheated too (its door stands open), so the room is as
warm as its host, honestly. A restart (`restartWorld`): Dee's `go restroom` from the café → *You go into the
restroom.*, `out` → *You come out of the restroom.* Nothing listens on 2019 after.

**W6 world (2026-12-22, reset DB before each boot, `WIRE_PORT=2019`, `WIRE_BOOT=1`, a temporary probe file, deleted;
three boots, ~2 min each, the first two finding the eval's parcel):** Ana in the Terminus public convenience, a staged
bowel, `relieve here` → *You relieve yourself where you stand.*; the floor (read by the founder's `eval --on floor`,
seated on the market's committee) remembers her: `[{kind: /platform/dirt/feces, by: <Ana>, accident: false, told:
false}]`. Ana out `northeast`; Bo in from the square → the entry reads `told: true` (the place's arrival hook, the
restroom's default norm `marked`, the `soil` beat handed to the matcher; no trope row ships until W7). Bo `wash floor`
→ *You wash a featureless plain floor; the /platform/dirt/feces comes out. It is still marked.* and the floor's names
are gone (`[]` — the `tidy` path). No `commons:` / `narrative:` / security error in the server log (one
`StandingApi.flushPlay` denial at the world's shutdown, `AppBootstrap`, not read further). Nothing listens on 2019
after.

**W7 world (2026-12-22, reset DB before each boot, `WIRE_PORT=2019`, `WIRE_BOOT=1`, a temporary probe file, deleted;
four boots, ~3 min each):** boot 1 died — the Sump's restroom and bar joined by `out`/`restroom` in one zone (*a
non-cardinal direction requires a different zone*), so `east`/`west` now; boot 2 had every beat reach the matcher
and no trope write (D91); boot 3 confirmed it with a log line per judgment; boot 4 green. Ana at the Sump: `job apply`
→ *You are taken on as barback at the Sump. …*; `clock on`; `go restroom` (the kind's words take the east way); Bo,
staged, `relieve here` and out; Ana `wash floor` → *… the urine comes out. It comes up clean.* (D85); `clock off` →
her chronicle *Ana kept the restroom clean through their shift.*; again with the floor staged filthy → *Ana let the
restroom go on their shift.* Bo walking out of the restroom unwashed, Ana at the basins → both chronicles *Bo left the
restroom without washing their hands, and Ana saw.* The Sump (norm *soiled*): Bo's `relieve here` (*a little
urine-stained*), Cy in → nothing. The public convenience (default *marked*): Bo, a staged bladder and bowel, `relieve
here`, out; Cy in → both chronicles *Bo left the public convenience worse than they found it, and Cy went in after
them.* (A bladder alone reads *a little urine-stained* = *marked*, within the default, and plays nothing.) Nothing
listens on 2019 after.

**W8 world (2026-12-22, reset DB before each boot, `WIRE_PORT=2019`, `WIRE_BOOT=1`, a temporary probe file, deleted;
three boots, ~7 min each):** Ana in the lounge: `look` → *… Stairs lead down to the restroom.* (exits *north and
down*); `relieve` → *You don't need to go.*; a staged bladder → *There's no restroom here. The restroom is
downstairs.*; `down` → the room's own look, *The restroom. Three stalls along one wall, two basins under a long
mirror, and at the end a squat brass reclaimer humming to itself.*; `relieve` → *Use a stall.*; `go stall` → *You step
into the stall and close the door.*; `lock stall` → *You lock the stall.*; Bo `go stall` → into a FREE stall (the same
line); Ana `relieve` → *You use the toilet, and flush. Your urine is pale.* / *That's better.*; `out` → *You unlock the
stall and step out.*; `wash` → *You step to a washbasin to wash your hands, with soap.* / *You scrub your hands clean
under the water.* (boot 1 read *with soap and soap* — both dishes bound; the nearest only now). The cistern read
3800.40 L after a 9 L flush (the water came back). A bowel with a roll in the holder → *You use the toilet, and
flush.* (196 sheets left); the roll at one sheet, used up, then → *You use the toilet, and flush. There's no paper.*;
the mana main shut → *The toilet won't flush.*; opened → the next flush clears it. At the bar, two mugs checked into
the lost-and-found box for Ana: Bo `get mug from box` → *That isn't yours.* (and the shipped *Nothing picked up.*);
Ana's → *You pick up a mug.* ×2. A restart: the restroom reads back stall by stall (a holder used up stays empty, the
others 200 sheets; boot 2 found a stray roll in every stall — D100), the box still holds Ana's mug, Bo is refused it.
At 23:13 the restroom's `look` reads in its own light. Nothing listens on 2019 after.


**W10a — the blocking drive, `sanitation.dirty.wire.test.ts` (2026-12-22, `WIRE_PORT=2019`, `reset:db` before every
full run, a fresh boot 135–195 s):** twelve full runs, 25 → 36 → 38 → 41 → 46 → 45 → 47 → 47 → 48 → 47 green of 49
as each batch of fixes landed (the reds were sixteen defects in the build — D115–D130 — and the drive's own staging);
then narrowed reruns of the failing steps only.

*The final full run (10:54, 28 min, 47/49):* 1 ✓ (2s) · 2 ✓ (11s) · 3 ✓ (2s) · 4 ✓ (6s) · 5 ✓ (1s) · 6 ✓ (4s) ·
7 ✓ (1s) · 8 ✓ (8s) · 9 ✓ (5s) · 10 ✓ (3s) · 11 ✓ (5s) · 12 ✓ (12s) · 13 ✓ (64s) · 14 ✓ (28s) · 15 ✓ (14s) ·
16 ✓ (4s) · 17 ✓ (8s) · 18 ✓ (18s) · 19 ✓ (4s) · 20 ✓ (11s) · 21 ✓ (16s) · 22 ✓ (12s) · 23 ✓ (28s) · 24 ✓ (9s) ·
25 ✓ (3s) · 26 ✓ (0s) · 27 ✗ (3s) · 28 ✓ (12s) · 29 ✓ (15s) · 30 ✓ (11s) · 31 ✓ (68s) · 32 ✓ (15s) · 33 ✓ (7s) ·
34 ✓ (1s) · 35 ✓ (127s) · 36 ✓ (14s) · 37 ✓ (6s) · 38 ✓ (13s) · 39 ✓ (132s) · 40 ✓ (120s) · 41 ✓ (51s) ·
42 ✓ (138s) · 43 ✓ (12s) · 44 ✓ (85s) · 45 ✓ (28s) · 46 ✓ (58s) · 47 ✓ (6s) · 48 ✓ (7s) · 49 ✗ (300s, timed out).
Both reds were the drive's: step 27's two-line approved answer checked as one line (a batch edit), and step 49's
restart outran the default 300 s. Fixed, then a narrowed rerun on a fresh DB (steps 1–20, 27, 49): 27 ✓ (14s),
49 ✓ (389s), 19 ✗ — the witness's one wash left the floor *still marked* and no telling was raised, so the drive
washes until it comes up — and 17–19 again on a fresh DB: 3/3 ✓. Step 42's jump cut 4 h → 1 h (138 s → 14 s; ✓
alone). Steps 39 (10 h) and 40 (8 h) keep the requirements' own spans.

*B2 — every checkpoint can fail:* the sixteen D115–D130 defects each failed a step first; deliberately, step 43
(pale / dark) went red with `body.relief.mode off` and again with the mana main shut, and green restored.

*What the drive found and the build fixed:* D111–D130 above. *Recorded for the owner (not fixed here):*
- ⚠⚠ **Stew starves.** A `ConstructedPerson` has no `Physiology`, yet the body's metabolism drains satiation and
  hydration like anyone's: by two game days he reads *the body of Steward 6* to a stranger, alive in no sense the
  world honors. The drive feeds him (`nourishCast`). A metabolism gate on the species' capability is a kernel
  decision (and the soak's *a week of lounge play* will meet it).
- ⚠ **The lounge is cold**: the bar 278 K, the restroom 273 K (*as cold as outside*); every body shivers, NPCs fend
  for the cold forever. W0's honest shiver billing made it matter; heating the lounge is a world decision.
- **The wash's begin line for a fixed thing** — *You take a featureless plain floor to a washbasin.*, *You take a
  toilet to a washbasin.* — is master's line for a carried thing; a floor and a toilet need words (product gap).
- **Inside a stall there is no `wash`** (no water): a toilet is washed from the room with the stall opened (`open
  stall`, `wash toilet`); and `wash toilet` takes the toilet's film, never the kept BOWL — an unflushed bowl is
  cleared by the next flush only.
- **Stew is *Steward 6* to anybody who does not know him**, and he introduces himself to nobody: the approved
  *Stew …* lines are an acquaintance's. The drive reads either name.
- **The vessel lines name the row**: *You fill the tin cup.* / *A tin cup won't do for that.* (the transcript's
  *the cup*).
- Master's, seen: *You drink the a pale, bright lager.*; `EmploymentLogic: house card issue failed —
  actor.getCarriedContents is not a function` in the server log.

*Census (one run each, fresh DB):* `mind.dirty` 13/17 — red 3, 9, 13, 15; 11 ✓ now (D114). 9, 13 and 15 are master's
(D66). ⚠ Step 3 stays red and is NOT explained: fed and lean both climb 68 → 75 / 72 in the hour (unsettled), the
same numbers dressed, with the air held at 293 K, and fed beforehand — so neither the cold nor the meal decides it, and
no urge stands (fresh bodies). Left for part b / the owner: run it on master's merge point fresh-to-fresh before
calling it either side's. `one-clock.dirty` 13/14 — 7a–9 ✓ now; 13 red
on the founder, logged in and undressed across step 12's game day (too cold to `analyze`) — re-staged (dressed, fed
before the restart): a narrowed 12–13 rerun gets past `analyze time` and fails only on the calendar entry step 11
writes (skipped by the narrowing) — the full file is part b's census.

*Gates (W10a):* tsc (server, generic-objects, wire) clean; eslint on every changed file 0 errors; `pnpm test:near`
10650 passed, 1 failed → `check-lineage-keys` (W9's `tidies` restock keyed a holder on `getTemplatePath()`; now
`getIdentityPath()`, the gate 0/0 ✔); the lint gates wire-content (139 → 140, D118), test-content, drive-scripts,
reachability, row-repeats, folders, instanceable, mixin-names, duck-typing, lib-statics, object-verbs, reason-rows,
silent-catch, module-scope, imports, restrooms — all green.

**W10b — one fresh world (`reset:db`, `WIRE_PORT=2019`, 2026-12-22).** `mind.dirty` whole (1847 s with the boot; the
long ones are its nights and restart): 14/17 — **3 ✓** (fed 77.5 steady, lean 73.5), 9 and 15 ✗ (master's, D66), 16
✗ → re-staged (D133) and ✓ alone (28 s); 13 ✓ now. Then on the same world, `sanitation.dirty` narrowed to the lounge
and Stew (`-t 'step (1|…|9|13|14|15|35|37) \['`): 1–9 ✓, 14 ✓, 15 ✓, **37 ✓** (Stew, never fed across mind.dirty's
jumps and these: food and water 100, no condition); 13 ✗ (Ana's glasses are dropped in step 12, skipped by the
narrowing; a rerun with 10–12 met the world mind.dirty and the first pass had left — stalls held, ways refused); 35 ✗
— Dave falls asleep instead of going (his sleep 3.7 % after mind.dirty's two days of jumps on shift; air 299 K, no
cold): world history, for the part-b record run. The probe (24 h jump, 730 s): bar 299.4 K · restroom 299.4 · office
299.4, a fresh body standing in the bar and one seated in the restroom both `neutral`; Stew `drift` at the air, not
shivering, food · water · endurance 100 before and after the day. Nothing listens on 2019 after.

*Gates (W10b):* tsc server (303 s) and wire (25 s) clean; eslint on the changed files clean; `pnpm test:near` (1953 s,
beside the world) 10857 passed, 1 failed → `check-wire-content` (the temporary probe file; deleted, 11/11 ✓);
`Metabolic.construct.test` + `first-aid.test` 22/22; lints row-repeats, species-classes, material-classes,
light-sources, biome, biome-sky, envelope, locations, duck-typing, lib-statics, object-verbs, folders, instanceable,
wire-content, test-content, silent-catch, module-scope, mixin-names, imports, mixin-clusters — all green.

**W10c — the record run, `sanitation.dirty.wire.test.ts` (2026-12-22 15:39–16:06, `reset:db`, `WIRE_BOOT=1
WIRE_PORT=2019`, one fresh world, tip `6a6f48cc6d`): 49/49 ✓, 1467 s wall (tests 1314 s, the boot ~150 s).** ⚠ Since D140 the drive is **48 steps** (step 32 retired, its number kept); the record below is the 49-step run. No
step failed, so nothing was re-run. Steps 13 and 35 — W10b's watch (Dave slept instead of going after long on-shift
jumps) — are green in the full run: Stew's round and Dave's errand both completed, so W10b's 35 red was the narrowed
run's world (mind.dirty's two days of jumps before it), not a defect of Dave's duty or his sleep.

1 ✓ (2s) · 2 ✓ (12s) · 3 ✓ (2s) · 4 ✓ (6s) · 5 ✓ (1s) · 6 ✓ (4s) · 7 ✓ (1s) · 8 ✓ (8s) · 9 ✓ (5s) · 10 ✓ (3s) ·
11 ✓ (5s) · 12 ✓ (12s) · 13 ✓ (69s) · 14 ✓ (31s) · 15 ✓ (18s) · 16 ✓ (4s) · 17 ✓ (9s) · 18 ✓ (18s) · 19 ✓ (6s) ·
20 ✓ (11s) · 21 ✓ (15s) · 22 ✓ (9s) · 23 ✓ (26s) · 24 ✓ (8s) · 25 ✓ (3s) · 26 ✓ (0s) · 27 ✓ (10s) · 28 ✓ (8s) ·
29 ✓ (17s) · 30 ✓ (11s) · 31 ✓ (56s) · 32 ✓ (13s) · 33 ✓ (7s) · 34 ✓ (1s) · 35 ✓ (94s) · 36 ✓ (10s) · 37 ✓ (6s) ·
38 ✓ (13s) · 39 ✓ (98s) · 40 ✓ (78s) · 41 ✓ (49s) · 42 ✓ (14s) · 43 ✓ (7s) · 44 ✓ (53s) · 45 ✓ (97s) · 46 ✓ (99s) ·
47 ✓ (10s) · 48 ✓ (12s) · 49 ✓ (261s).

Over a minute, and why: 13 (Stew's round — a beat, and eleven game minutes when it changed nothing), 31 (a night's
logout), 35 (Dave's beats until he is back), 39 and 40 (#364's ten hours and #317's eight — the requirements' own
spans), 45 and 46 (incubation staged past, then the drink's), 49 (the restart). Each is a clock jump or a restart;
only 13 and 35 could shrink, by fewer idle beats.

**W10c — the browser walk, `e2e/tests/sanitation-walk.spec.ts` (2026-12-22 15:26–15:33, `reset:db`, a server on 2019
with `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, vite on 5179):** boot 210 s; one run, 1 ✓ (the lounge, 11 s) 2 ✗; the
two reds were the walk's own (D136), fixed, and the two re-run ✓ (café 6 s, store 4 s). Seen in Chromium: `help
relieve`; the stairs line; the BODY row reading *restroom* after a staged need and letting go after; every lounge
restroom line word for word through `wash`, with soap; the café's door, the drop-in's look, the flush, `out`; the
store's answer with its backticked way to go anyway. Then a temporary probe of the soak's reads on the same world
(deleted; D135) — it found the eternal-city committee, the back bar's placed stock and the sandboxed catalogue, and
that a fresh rail's first `restocks` beat posts gin 83, vodka 73 and sugar 4 and no restroom line (below). Nothing
listens on 2019 or 5179 after either world.

*For the owner (W10c):*
- ⚠ **The restroom's par lines wait on the till.** On a fresh world the bar's advance (170) funds the first lines
  `restocks` reads — gin, vodka, sugar (160) — and the paper and soap (about 9 and 15 with carriage) are not ordered
  until the till refills; Stew's seat draws 24 a day from the same account, and a seat unpaid for its stand days
  walks off the job. The soak's S1 (a week, Stew on the books) and S4 (the runner) will meet this on the soak lane;
  the house's money is the owner's ruling (money-integrity-slate), not a sanitation fix.
- The soak file is written, typechecked and probed, not run (the soak lane's, after merge).

*Gates (W10c):* tsc wire (25 s) and e2e (8 s) clean; eslint on the two new files clean; `lint:wire-content` 141/141
(D134), `lint:test-content`, `lint:drive-scripts` (0/0), `lint:deploy-needs` ✔; `check-wire-content.test` 11/11. Server
tsc not re-run: the only server-package change is that gate's ceiling constant and its comment.

**R1e — the review re-drive (2026-12-23, `reset:db` before each world, `WIRE_BOOT=1 WIRE_PORT=2019`, the R1d tree
`89b12f04fb`):** the record is 48 steps (step 32 retired); R1 and the master merge's `go` (#375) touched these, re-run
once after the whole wave (D163 for the set).

- **Run 1 (14:40–14:50, 509 s wall, tests 309 s):** steps 1–14, 18–29, 35 → 26 ✓, 1 ✗. 1 ✓ (2s) · 2 ✓ (10s) · 3 ✓
  (2s — *There's no restroom here. The restroom is downstairs.*, from the lounge's claim) · 4 ✓ (5s) · 5 ✓ (1s) · 6 ✓
  (4s) · 7 ✓ (1s) · 8 ✓ (8s) · 9 ✓ (5s) · 10 ✓ (3s) · 11 ✓ (5s) · 12 ✓ (10s) · 13 ✓ (64s) · 14 ✓ (26s) · 18 ✓ (18s)
  · 19 ✗ (12s) · 20 ✓ (11s) · 21 ✓ (16s) · 22 ✓ (9s) · 23 ✓ (29s) · 24 ✓ (8s — *The restroom's through that door.*,
  from the market's `amenitiesAt`) · 25 ✓ (3s) · 26 ✓ (0s) · 27 ✓ (10s — the store's elsewhere and the shop floor's
  `none`) · 28 ✓ (8s) · 29 ✓ (14s — 144 of 158) · 35 ✓ (22s). Step 19's red: D163 (Stew's round mopped Liz's
  accident first; the narrowed run's timeline).
- **Re-run (14:52–14:58, 370 s wall, tests 211 s):** steps 1–19 in record order → 19/19 ✓ — 15 ✓ (18s) · 16 ✓ (5s) ·
  17 ✓ (11s) · 18 ✓ (21s) · 19 ✓ (6s); 1–14 as above within a second or two (13: 65s, 14: 27s).
- **Over a minute:** 13 only (Stew's round — a beat and eleven game minutes when it changed nothing), as in the record.
- **Ran in R1e:** 1–29 and 35 (29 steps), every one green in its last run. **Stand from the 49/49 record run:** 30,
  31, 33, 34, 36–49 — none reads a norm or an amenity answer: 30/31 the urge across sleep and logout (31's walk
  through the café's door is 24/25/28's crossing, green here), 33/34/47 a flush through `Toilet.take` (R1c's
  pre-flush `noteFoundBy` fires only when the bowl remembers somebody else — 20 reads exactly that, and 6, 10, 11
  flush through the same call, all green), 36 an animal's deposit (no crossing reads it), 37/38 the `does-not`
  refusal (decided before any amenity), 39–43 the body's stocks, 44–46 the infection and its trace (hands and a
  drink — no place reads), 48 `relieve here` in a home (harm, no norm), 49 the restart (R1d's fields are re-granted
  from the claims, which a reset world and three boots here did).
- **The walk** (`e2e/tests/sanitation-walk.spec.ts`, 15:05–15:06, `reset:db`, a server on 2019 with
  `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, vite on 5179; boot ≈ 7 min): 3/3 ✓ in 31 s — the lounge's restroom (the
  stairs, BODY, *The restroom is downstairs.*, the stall, the flush, the wash), the café's drop-in door, the store's
  *There's no restroom here. The nearest is the public convenience on the market square.* and its backticked way.
  Nothing listens on 2019 or 5179 after (the two listeners stopped by PID).

**F1 — the finalize record run (2026-12-23, `reset:db` before each world, `WIRE_BOOT=1 WIRE_PORT=2019`; the tree after
the finalize audit batch `4a5cbf3500`, the master merge `fb5af45b44` and the telling fix `009fb91871`):** the record is
48 steps (step 32 retired). One full run, every step green; nothing found, nothing fixed between runs.

- *First attempt (19:48–20:03):* no step ran — the world did not answer `/healthz` inside the 900 s boot budget (the box
  at load 26–36: two sibling builds' suite and typecheck). Not a sanitation defect; the DB was reset and the run
  repeated with `WIRE_BOOT_TIMEOUT=2400000`.
- **The record run (20:04–20:47, 2595 s wall; boot ≈ 570 s, tests 1852 s): 48/48 ✓.** 1 ✓ (4s) · 2 ✓ (17s) ·
  3 ✓ (3s) · 4 ✓ (8s) · 5 ✓ (1s) · 6 ✓ (5s) · 7 ✓ (1s) · 8 ✓ (14s) · 9 ✓ (6s) · 10 ✓ (4s) · 11 ✓ (6s) · 12 ✓ (13s) ·
  13 ✓ (78s) · 14 ✓ (33s) · 15 ✓ (16s) · 16 ✓ (5s) · 17 ✓ (10s) · 18 ✓ (19s) · 19 ✓ (6s) · 20 ✓ (13s) · 21 ✓ (19s) ·
  22 ✓ (12s) · 23 ✓ (34s) · 24 ✓ (10s) · 25 ✓ (4s) · 26 ✓ (0s) · 27 ✓ (13s) · 28 ✓ (9s) · 29 ✓ (30s) · 30 ✓ (13s) ·
  31 ✓ (58s) · 33 ✓ (9s) · 34 ✓ (2s) · 35 ✓ (143s) · 36 ✓ (29s) · 37 ✓ (7s) · 38 ✓ (10s) · 39 ✓ (125s) · 40 ✓ (90s) ·
  41 ✓ (148s) · 42 ✓ (37s) · 43 ✓ (12s) · 44 ✓ (130s) · 45 ✓ (39s) · 46 ✓ (143s) · 47 ✓ (9s) · 48 ✓ (13s) ·
  49 ✓ (435s).
- *Over a minute, and why:* 13 (Stew's round), 35 (Dave's beats), 39/40 (the requirements' ten- and eight-hour spans),
  41 and 44 (clock jumps), 46 (incubation then the drink), 49 (the restart, a second boot on a busy box). All clock
  jumps or a restart, as in W10a; the box's load stretched 41 and 49 most.
- *The telling fix* (`NarrativeLogic.ts` `told()`, D164's follow-up): a telling is rendered once per reader and its
  first letter raised after substitution (*A tall woman left the restroom …*); unit-tested red first
  (`NarrativeLogic.test.ts`, *a telling is a sentence*) and `roster.test.ts`'s expectations raised; the drive's telling
  regexes are case-insensitive, so 19, 20, 22, 46 and 48 read the new lines unchanged.
- **The walk** (`e2e/tests/sanitation-walk.spec.ts`, 20:51–21:00, `reset:db`, a server on 2019 with
  `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, vite on 5179; boot ≈ 400 s): 3/3 ✓ in 31 s (no retries) — the lounge
  restroom (20 s), the café's drop-in door (17 s), the store's answer (15 s). Nothing listens on 2019 or 5179 after
  (server and vite stopped by PID).
