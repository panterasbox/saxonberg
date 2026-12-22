# Sanitation — implementation plan

Executes [sanitation-requirements](../requirements/sanitation-requirements.md) at `4fc91163d7` (the tall, general
scope with the planner's seventeen gaps ruled: 49 blocking-drive steps, 5 soak spans). **Kind:** feature. **Lead end:** kernel; first consumer the Pantera's
Box Lounge (the restroom level, the reclaimer, Stew and the cleaner seat), second the Terminus test fixtures draining
to the shipped Wharfside outfall. Every body gains an output on its metabolism and one verb empties it into a sink.
Around that, six general patterns are built in their general shape with the restroom as the only content on them: a
commons with a record of who soiled and who cleaned, a venue's norms as data, a one-person enclosure, a drop-in room
behind a door, an amenity answer per place, and upkeep labor. Seven tropes in `morality-commons` read three new beats.
Bugs #364 and #317 ride along.

The owner ruled every gap the first two drafts raised (requirements, surface decisions 18–26). One item found in this
revision is in the planner's report and marked **[OPEN]** below: the requirements call `take` a shipped verb, and it
is not one.

## Grounding

Verified this cycle by opening the files, or by a read-only survey whose load-bearing claims were then re-opened.
`S/` = `packages/server/src/mud/`, `C/` = `packages/content/`.

### What the requirements lean on that does not exist

- **An hourly seat writes nothing on the contract ledger**, and a seat carries no duty a shift is judged by.
  `keep` / `break` come only from gigs (`ContractEvent.occurrences()`, `S/lib/employment/ContractEvent.ts:108-127`);
  `clock on` / `clock off` (`EmploymentLogic.ts:3352-3359`) write no contract, transcript or narrative row. Shift
  rows there would close the three shipped promise tropes on every shift, whose digests the Standing Act pins
  (`C/compact-law/content/law/standing-act.yaml:256-260`). So the job trope reads the upkeep record (D21).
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
| N7 | `Booth` + `Vacating` protocol | `S/platform/thing/Booth.ts`, `S/lib/boundary/Vacating.ts` | ledger *the stall* (**generalize**): the tpa chassis and its show-out, moved to the kernel |
| N8 | `Stall` | `C/generic-objects/src/thing/Stall.ts` = `LockableMixin(Booth)` | pattern 3; the TPA booth stays on `Booth`, unlocked (surface decision 16) |
| N9 | `DropInDoor`, `DropInWarren`, `DropInRoom` | `C/generic-objects/src/{idea,place}/` | pattern 4 on shipped `DeferredDestinationExit`, `CirculationWarren`, `ZoneMintingMixin` |
| N10 | `Amenity` vocabulary + `AmenityAnswer` value | `S/lib/place/Amenity.ts` | pattern 5, genuinely new (searched `lib/place`, `lib/zone`: no per-need place answer) |
| N11 | `UpkeepEvent` + collection `upkeep_events` | `S/lib/upkeep/UpkeepEvent.ts`, `packages/server/src/schema/upkeep_events.yaml` | pattern 1, genuinely new ledger; the seventh `BeatSource`. Searched: `accountability_events` is harm with a person victim; no ledger knows who cleaned |
| N12 | beats `soil`, `tidy`, `trace`; `BEAT_VOCABULARY_VERSION` 3 | `S/lib/narrative/Beat.ts` | the versioned bump the requirements order |
| N13 | `Reclaimer` | `C/arcana/src/thing/Reclaimer.ts` | ledger *the reclaimer* (reuse `ManaPowered`) |
| N14 | brain `tidies` | `S/lib/behavior/tidies.ts` | genuinely new brain (searched `lib/behavior`: `restocks` stays in one room, `patrols` only walks, nothing cleans) |
| N15 | `lint:restrooms` | `packages/server/scripts/check-restrooms.ts` | genuinely new gate on `ratchet()` |
| N16 | rows | content | reasons; dirt `urine` · `feces`; bulk `urine` · `waste`; exit kind `restroom-door`; drop-in zone, room, warren; stall, toilet, basin, chamber pot, cup, paper roll, paper holder, soap dish, lost-and-found box, reclaimer; Stew; the cleaner position; two par lines; a Market Street shop's two stock lines and exemplars; eight trope rows for the seven tropes; a prune row; a water-closet recipe |
| N17 | a telling per role | `S/lib/narrative/Trope.ts`, `TropeCatalogue.parse`, `NarrativeLogic.tell` | a small extension of the shipped telling: `telling.as: { <role>: text }` beside `text`. Needed because Typhoid Mary's carrier and its sick person read different sentences. The digest covers cast, plot and repeat, so no pinned digest moves |

No new Api and no logic singleton. One new static (`ParcelApi.wasteOf`). One new collection. No new event.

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
| N11 | a ledger of events, not metadata: a Document with a collection, the shape every ledger has | producers call one `record` | not a second accountability ledger (C5) | the record |
| N12 | n/a | n/a | none of the fifteen says "left a place dirty", "cleaned another's dirt" or "an illness found its source" | `Beat.ts` |
| N13 | n/a | as N3 | n/a | the working |
| N14 | its route and stock are config | acts through each object's own method | not `restocks` (one room, a stock sheet) and not `patrols` (no work) | a brain |

P17: no new event or broadcast. The drop calls the body's own container (`Vacating.vacate`); the record's beats reach
the matcher by the shipped `afterSave` path.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | signature | gate | note |
|---|---|---|---|
| `ParcelApi.wasteOf` | `(path: string): { sink: string; parcel: ParcelRecord \| null }` | the gate `waterOf` carries, copied (`S/api/parcel.ts:182`) | the twin of `waterOf` / `powerOf` |
| `UpkeepEvent.record` (static on the record class, the `AccountabilityApi.record` shape folded onto its Document) | `(fields: UpkeepFields): Promise<void>` | `@CallSecurity` admitting the producers by module: `FromModule` for `Elimination`, `Soilable`, `Toilet`, `Hygiene` and `Location` (P24: one row appended; nothing rewritten). ⚠ If `lint:lib-statics` counts it, the write moves behind `NarrativeApi` as `noteUpkeep` with the same gate; the wave does the caller audit | producers, not a chokepoint, as accountability.md has it |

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
| `SoilableMixin` | `soil(kind, amount, by?, site?, carrying?: CarriedLoads)`; `carriedAt(site)`; persisted `carried`; `washSite` / `removeSoil` / `sweepUp` take the cleaner as `by?` | a deposit that carries a live load and who it came from (the `stains` precedent); the cleaner is known to the act that cleans |
| `HygieneMixin` | `handInoculum(): CarriedLoads` | what a hand passes on, with its source |
| `ExertingMixin` | `BodyState.relief?`, a third ladder | ledger *the urge, felt in words* |
| `EquanimityMixin` | one branch in `mindThrottle()` | the feed |
| `lib/place/Location` | authored `amenities`, `norms`; `amenityAnswer(word)`; `normFor(dimension)`; `premisesPath()`; `commonsState()` | patterns 5, 2, 1: the place answers |
| the zone class that declares authored fields | authored `amenities`, `norms` | inherited |
| `lib/boundary/Exit` | authored `amenity` | the door's kind says what it leads to without loading the far side |
| `PositionData` | `keeps?: string[]` (places the seat keeps to their norm) | pattern 6: what a shift is judged by, as data beside `fulfills` |
| `EmploymentLogic` clock off and the roster tick's shift end | for a seat with `keeps`, write one upkeep row: `kept` or `neglected` | *Just Doing the Job* / *Letting It Go* read the upkeep record; the contract ledger is untouched |
| `HeldGoodsMixin` (the `Locker`) | `canRemoveContainable` refuses anyone but the held good's owner, with the reason `not-yours` | the lost-and-found box lets only its owner take a thing |
| `KeptAnimal` | authored `housetrained` | Pilot |
| `NPC` | `Discomfort` gains `'relief'`; `answerFor('relief')` | ledger *an NPC's restroom task* |
| `Avatar.onLinkdead` | one call: `container.vacate(this)` when the container is `Vacating` | a dropped occupant walks out |
| `NarrativeLogic.fire` / `tell` | the Extra guard covers regard (as holder and as subject) and the telling as well as trait, for every trope | "an Extra never is" (surface decision 26) |
| `AccountabilityEvent` | an eighth kind, `traced`; `occurrences()` maps it to `trace` | where harm's provenance already lives |

### Protocols

- `WasteSink`: `serves(premises)`, `sinkState(): SupplyState | null`, `takeWaste(load)`. Three implementers, asked by
  `Toilet.flush()`.
- `Vacating`: `vacate(occupant): Promise<void>`. Implemented by `Booth` (so `Stall` and `TpaBooth`) and
  `DropInRoom`; asked by `Avatar.onLinkdead` and by `TpaBooth`'s own arrival timers (its `showOut` becomes this).
- `BeatSource` (shipped): `UpkeepEvent` joins it.

Predicates follow the `WaterSupply` precedent in `SupplyState.ts`; no `?.()` on an unnamed member (P4).

### Value classes

| value | concept | built |
|---|---|---|
| `WasteLoad` | `urineL`, `solidsKg`, `waterL`, `carrying: CarriedLoads` | `Elimination.excrete`, `Toilet.flush` |
| `CarriedLoads` | organism → `{ load, from: identity path, actId }` | where waste leaves an infected body; copied hand to food to eater |
| `AmenityAnswer` | `door \| elsewhere(words) \| none(nearest) \| unanswered` | `Location.amenityAnswer` |
| `UrgeBand`, `AMENITIES`, `UPKEEP_EVENTS` | closed vocabularies beside their owners | n/a |

### Documents, kinds and catalogues

One new record class with a collection: `UpkeepEvent` (`upkeep_events`, `reset: wipe`, like the five wiped ledgers
whose tropes it joins; depends on no kept collection). Fields: `event` (`left · found · tidied · unwashed · kept · neglected`), `place`
(identity path), `thing` (the fixture's leaf, or `floor`), `by`, `of` (whose dirt, on `found` and `tidied`),
`avoidable`, `accident`, `band`, `norm`, `onShift`, `staff`, `witnesses`, `actId`, `causeId`, `at`. An index on
`(place, thing, at)`. `pnpm gen:schema` regenerates `Collections`, the policy table and the reset table;
`lint:schema` holds them. The record is public facts about acts in a place: its `COLLECTION_POLICIES` entry copies
`contract_events`' (the wave states the copied policy in its commit).

### Fields, per host

| field | host | persisted · reset | empty on |
|---|---|---|---|
| `bladderL`, `bowelKg`, `bowelWaterL`, `gutTransitKg`, `urgentDwellS` | `EliminationMixin` | the body's snapshot, `holder_snapshots` (wipe) | shades, constructs, corpses: zero |
| `carried` | `SoilableMixin` | with `deposits` | every host no infected deposit has touched |
| `amenities`, `norms` | `Location`, zone rows | authored | most rows inherit |
| `amenity` | exit kind rows | authored | every kind but `restroom-door` |
| `wasteSink` | `ParcelRecord` (claim key) | `parcels` (the wave reads `schema/parcels.yaml` and states its reset) | claims that inherit |
| `receivedLoad`, `receivedCarrying`, `receivedStampS` | `Conduit` | where a conduit's state lands (the wave reads `Conduit.fieldMeta` and states the four P6 facts) | supply conduits (flag F3) |
| `keeps` | a position | authored | every seat but the cleaner's |
| `housetrained` | `KeptAnimal` rows | authored | every kept animal but Pilot (flag F6) |
| `via` | a condition signature's `reserve` effect | authored | non-gut effects |
| `carriedFrom` | an affliction record | the body's snapshot | every affliction not caught from a carried load |
| the toilet names no sink | | its premises cite it | |

### Retired

- The tpa chassis, its `OCCUPIED` literal and its private `showOut` (moved to `Booth.vacate`).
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
| `take <thing> from box` | **[OPEN]** no `take` view exists; the shipped act is `get <thing> from <box>` (`inventory/get.yaml`). The plan wires the box to the shipped `get` and adds no view | shipped `GetController` | n/a | the box is a container; its veto words `not-yours` |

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
`Basin`, `Booth`, `Stall`, `Vacating`, `DropIn*`, `Amenity`, `UpkeepEvent`, `Reclaimer`, `tidies`, `CarriedLoads`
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
and a floor, feeds `filth`, and (after W6) writes an `upkeep_events` row.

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
| `S/lib/narrative/Beat.ts` | three entries (`durable: true`), version 3 |
| `S/lib/narrative/__tests__/Beat.test.ts:12-31` | the pin and the full map |
| `S/platform/idea/catalogue/BeatCatalogue.ts:19` | nothing: it refuses an asserted beat named like a detected one, and no shipped asserted beat is `soil`, `tidy` or `trace` (checked: `confess`, `slight`, `honor`) |
| `S/platform/idea/catalogue/TropeCatalogue.ts:23,100,132` | nothing: the seven tropes close on the new beats or on `harm`, each in one step, so none looks back. If a later trope looks back at one, it adds a `LOOK_BACK_BEATS` entry and a `lookBackRows` case then |
| `S/platform/idea/api/NarrativeLogic.ts` | the Extra guard, which changes what all 21 shipped tropes write when a role is an Extra (regard no longer lands on or about one; no telling in one's chronicle); `tell` reads a per-role telling. No matcher change for the beats |
| `scripts/check-tropes.ts:87` | reads the list; eight new rows must parse, two with `telling.as` |
| `S/…/__tests__/roster.test.ts:87,91` | the count rises; no asserted beat redefines a detected one |
| `C/compact-law/content/law/standing-act.yaml:256-260` (Schedule C) | **untouched**: no law changes; a trope outside the schedule mints nothing through `StandingApi.tropeMatched` |
| every other pack's trope rows | none ships tropes but `morality-commons` (`find C -path '*tropes*'`) |
| docs | `narrative.md` § Beats (the table, the version, "seven sources"), `standard-model.md:469`, `tropes-slate` |

Drive touch: steps 19-23, 46, 48.

### Dirt gains a record

| what changes | readers | drive touch |
|---|---|---|
| `Soilable.soil` gains `carrying`; the three cleaners gain `by` | every `soil(` caller (optional argument); callers of `washSite` (`Washable.ts:117`, `Hygiene.ts:193,208,264`, `CraftingLogic.ts:5480`), `Floor.sweepInto`, `brushOff` | steps 9, 17, 21, 44-47 |
| producers write `upkeep_events` | new; nothing read a record before | steps 19-23, 50 |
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
| the telling (`Trope`, `tell`) | 21 shipped rows use `text` only and are unaffected; `roster.test.ts`, `check-tropes.ts` parse the new key | step 46 |
| `AccountabilityEvent` kind `traced` | every `switch` on `kind` (`AccountabilityEvent.ts:436-478`, blame derivation in `AccountabilityLogic`), the `conduct` and court readers of the ledger | step 46 |
| `Avatar.onLinkdead` | `leaveShifts`, `parked`, the drop grace | step 32 |
| `NPC.Discomfort`; position `keeps`; `parLines` | `NPC.ts:86-88,451,502,522,824`; `Position.ts`; `stockSheetFor` | steps 13, 35 |

P28: *dead of thirst* gains a diuretic's draw as a producer; #364's fix changes how every producer's dwell accrues.
*Soiled floor* gains `here`, the limit, an animal and ordinary toilet use. *Filthy* gains the limit. Nothing new produces *a broken promise*.

## ⭐⭐⭐ Convergence and divergence

- **C1.** The fill is metabolism's slice; the urge `FeltLadder`; the habit `SleepMixin`'s shape; waste on a surface
  `soil`; in a vessel, bulk; the drain the supply citation reversed; the stall the booth; the drop-in the dorm's door;
  the NPC task `fends`; the reclaimer `ManaPowered`; the record a ledger that is a `BeatSource`; the seat's judgment
  the same record; "is it clean" `Condition.cleanHolds`'s read (the floor's band); the lost-and-found a `Locker`;
  supplies a par line; wear `Durable`; the tropes rows.
- **C2.** *Replaced and deleted here:* the booth chassis and its show-out; the toilet as prose; `WaterFixture`'s
  private supply walk. *Survivors:* `DormDoor` / `DormWarren` (a leased, persisted holding; C5). *The family a piece
  joins:* the ledgers. `UpkeepEvent` is the seventh `BeatSource`; asked whether it should be `AccountabilityEvent`,
  the answer is C5. `waterOf` / `powerOf` / `wasteOf` are one walk on one record on one Api.
- **C3.** Generic names: `UpkeepEvent` ("who left it worse and who cleaned it", any shared place, the requirements'
  pattern 1), `Amenity`, `Booth`, `DropInRoom`, `Supplied`, `norms`. Each names a pattern the requirements list.
- **C4.** Look-alikes after the build: `WaterSupply` / `WasteSink` (intended); `HoldingWarren` / `DropInWarren`
  (intended); `manure` / `feces` (intended); `AccountabilityEvent` / `UpkeepEvent` (C5); `Condition`'s `clean`
  template and a seat's `keeps` (two readers of one band: a gig's escrowed clause and a shift's duty; both call the
  floor's band, neither stores it).
- **C5.** The record is not the harm ledger: a harm row needs a victim and derives blame; most upkeep rows have no
  victim and are credit as often as debit. Fouling another's place **does** go on the harm ledger, as the
  requirements say. The byre keeps its head × days accrual (a herd book, not bodies). The drop-in does not reuse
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
  water-pack dial. `Midden.takeWaste` makes compost. `Reclaimer`: D17.
- **D11 — Toilet and basin.** `Toilet` = `SoilableMixin(DurableMixin(SuppliedMixin(BulkableMixin(FixtureMixin(
  Good)))))` (the build confirms the base against `Receptacle`'s). Ordinary use soils it and its floor a little with
  no `by` (wear is nobody's). `Basin` = `SoilableMixin(WaterFixture)`; a hand wash leaves a little film.

**Enclosure, door, answer**

- **D12 — Booth and stall.** `Booth` = `FixtureMixin(SealableMixin(ExitableVessel))`, row-bearing; `canEnter` refuses
  a second agent with the reason row the row names; self and peer words from `doorWords`. `TpaBooth` =
  `SingletonMixin(Booth)`. `Stall` = `LockableMixin(Booth)` with an inside latch; `out` from a latched stall
  unlatches and words the row's line. `Booth.vacate(occupant)` is tpa's show-out, moved: traverse `out`, else the
  shipped teleport fallback. `Avatar.onLinkdead` calls it before its `parked` return.
- **D13 — The door and the drop-in.** Kind row `/stuff/idea/exits/restroom-door` (`class:
  /generic-objects/idea/DropInDoor`, `amenity: restroom`, `keywords: [restroom, door]`, `warren:
  /stuff/idea/drop-in/restroom`). An authored destination makes it an ordinary exit (staged); none mints:
  `(await StuffApi.singleton(warren)).admit(key)`, `key` from the source's premises path and the exit's direction.
  `DropInWarren` = `SingletonMixin(ZoneMintingMixin(CirculationWarren))`: `standUpHolding` wakes the copy zone and
  clones the one room; `wireHubExit` binds `out` to the door's source; the room answers the host's `premisesPath()`
  and implements `Vacating`; `canTraverse` refuses while a present occupant is inside; the last occupant's exit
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

- **D16 — Norms are data the producers read.** `norms: { upkeep: <band>, staffWash: <bool> }` on a place or zone
  row; `Location.normFor(dimension)` returns the authored value or the default (`upkeep: marked`; `staffWash:
  false`, declared by the author, never derived). The engine never refuses on a norm. The matcher stays
  venue-blind: a producer compares state to the norm and writes the row only past it, with `norm` and `band` as beat
  params.
- **D17 — The record and its producers.** `UpkeepEvent.record` appends one row. Producers:
  - `left`: `excrete` with `where: here`; leaving a toilet's container with one's own load unflushed in the bowl;
    `loseControl` (`accident: true`, `avoidable: false`). Written with `by`, `thing`, the act id.
  - `found`: when a body enters a place or an enclosure holding an open `left` by someone else and the thing's band
    is past `normFor('upkeep')`. Roles: `of` the leaver, `by` the finder (the witness). This row is the `soil` beat.
  - `tidied`: a cleaner's `washSite` / `sweepUp` / `flush` of another's load that closes open `left` rows not their
    own; `onShift` is true when the cleaner is on a shift whose seat `keeps` this place; `witnesses` by the harm
    ledger's own `witnessesOf` read. This row is the `tidy` beat.
  - `unwashed`: a body leaves a place that holds a basin with soiled hands and at least one witness present; `staff`
    is true when it is on shift at a Business operating in a place whose norm is `staffWash`. This row is a `soil`
    beat with `what: hands`; `staff: true` is what the staff trope row's doubled writes key on.
  - `kept` / `neglected`: at the end of a shift on a seat with `keeps` (a player's `clock off`, an NPC's shift end in
    the roster tick), one row: `kept` when every kept place's worst band is within its norm, else `neglected`. `by`
    is the holder, `of` the Business's appointing authority. `kept` is a `tidy` beat and `neglected` a `soil` beat,
    each with `duty: shift`.
  "Whose dirt" is read from the open `left` rows for `(place, thing)`, by the ledger (nothing cached, a restart loses
  nothing). No who-left-it state is added to `Soilable`.
- **D18 — The three beats.** `soil` roles `soiler`, `affected` (the finder, the one who saw, or the employer);
  `tidy` roles `tidier`, `for` (whose mess it was, or the employer); `trace` roles `carrier`, `sick`.
  `UpkeepEvent.occurrences()` maps `found`, `unwashed` and `neglected` → `soil`; `tidied` → one `tidy` per soiler;
  `kept` → `tidy`. Params: `what` (`place` | `hands`), `duty` (`shift` or absent), `onShift`, `accident`, `staff`,
  `norm`, `band`. `BEAT_VOCABULARY_VERSION = 3` in the same commit as the list, the test pin and `narrative.md`.
- **D19 — Trace.** `CarriedLoads` ride from the waste to the hand (`carried`), to the food (`kitInoculum` copies the
  maker's `handInoculum()` onto the payload beside `pathogens`), to the eater (`exposeToPathogens` stamps
  `carriedFrom` on the affliction). When that affliction's symptoms begin, the body writes an `AccountabilityEvent`
  of kind `traced` (carrier, sick, organism, the carrying act as cause), which is the `trace` beat. The telling
  lands in both chronicles, each in its own words (N17). The shipped meal `harm` row is unchanged.
- **D20 — Fouling.** `excrete` with `where: here` in a place whose `ParcelApi.ownerOf` is a player other than the
  actor records shipped `harm` (`consented: false`, `sessionId: foul:<place>:<act>`) A place a group, an organization or an office owns records nothing here: a public
  street waits for public-indecency law.
- **D21 — The job is judged on the upkeep record.** A position's `keeps` lists the places it keeps. Nothing is
  written at clock on. At the shift's end the `kept` / `neglected` row of D17 is the whole judgment. The contract
  ledger, the three shipped promise tropes and Schedule C are untouched.
- **D22 — The tropes.** Eight rows in `C/morality-commons/content/tropes/` for the seven tropes, each with an
  authored `key:`, each closing in one step. Magnitudes are calibrated against the shipped roster (a broken promise
  is trait −2 and regard −15; a murder in plain sight −3 and −20; a slight regard −3; seeing a job through +2):

  | row | closes on | where | writes | telling (`text`, or `as` per role) |
  |---|---|---|---|---|
  | `leaving-it-for-the-next-person` | `soil` | `what: place`, no `duty` | soiler diligence −1, compassion −1; affected's regard of soiler −5 | "You left the restroom worse than you found it, and Mara went in after you." |
  | `cleaning-up-after-someone-else` | `tidy` | `onShift: false`, `accident: false`, no `duty` | tidier generosity +2; witnesses' regard +5 | "You cleaned up a mess in the restroom that wasn't yours." |
  | `covering-for-someone` | `tidy` | `accident: true` | tidier compassion +2; `for`'s regard of tidier +15 | "You helped Mara clean up after her accident." |
  | `just-doing-the-job` | `tidy` | `duty: shift` | tidier diligence +1; `for`'s regard +3; `repeat` halving within a game month, so a kept shift is quiet praise and never a faucet | "You kept the restroom clean through your shift." |
  | `letting-it-go` | `soil` | `duty: shift` | soiler diligence −2; affected's regard −10 | "You let the restroom go on your shift." |
  | `didnt-wash-your-hands` | `soil` | `what: hands`, `staff: false` | soiler diligence −1; witnesses' regard −3 | "You left the restroom without washing your hands, and Mara saw." |
  | `didnt-wash-your-hands-on-the-job` | `soil` | `what: hands`, `staff: true` | the same, doubled: −2 and −6 | the same line |
  | `typhoid-mary` | `trace` | n/a | carrier compassion −2; renown from `sick`, at the roster's smallest step; sick's regard of carrier −20 | `as: { carrier: "The salmonella that laid Iffy low came from your hands.", sick: "Your salmonella came from Dave's hands." }` |
  | `fouling-someones-doorstep` | `harm` | the param D20's row sets (`foul: true`) | victim's regard of fouler −15; renown from the victim, the smallest step | "You fouled Iffy's home." |

  That is nine lines for eight row files: the job's two halves are two rows, and hands has a plain and a staff row.
  ⚠ The shipped tellings are third person over role names (`{{ promiser }} gave their word…`); the transcript's are
  second person. W7's first act is to read how the chronicle renders the reader's own role (`NarrativeLogic.tell`,
  `Persona.recordDeed`). If it already says "You", the rows are authored in the shipped form and render as the
  transcript; if it does not, that is a line the requirements approve and the code cannot yet say, and the wave
  stops and asks rather than rewording either.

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
  thing back through the shipped container removal, and anyone else meets `not-yours` (N16, **[OPEN]** for the word
  `take`).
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

## ⭐⭐ Host placement

| piece | host | claims | share that answers yes |
|---|---|---|---|
| `EliminationMixin` | `Creature` | every body has a bladder and bowel | every living body of an `Animal`-class species; not shades, constructs (Stew), corpses: about 3 body kinds in a dozen. **F1** |
| `WasteMixin` | `Animal` species class | every animal kind produces waste | all `Animal`, `Person`, `Domesticate`, `AquaticAnimal` rows; a fish's deposit meets water. **F2** |
| received-load fields | `Conduit` | every conduit can take waste | one shipped disposal row; every other conduit is supply. **F3** |
| `carried` | `SoilableMixin` | any soilable surface can carry a sourced load | sixteen host classes; non-empty only where infected waste or an infected hand has touched. **F4** |
| `amenities`, `norms` (authored) | `Location`, zone | a place says where you go and what it expects | authored data; most inherit |
| `amenityAnswer`, `normFor`, `premisesPath`, `commonsState` | `Location` | every place answers | all for `normFor` (a default) and `premisesPath`; `amenityAnswer` is asked indoors. **F5** |
| `amenity` | every exit kind | any way can lead to an amenity | one kind row of the shipped dozens. Authored data, but on every exit. **F6a** |
| `housetrained` | `KeptAnimal` | any kept animal may be | one row (Pilot). **F6** |
| `keeps` | every position | any seat may keep places | one seat. Authored data beside `fulfills` |
| `Basin` = `Soilable(WaterFixture)` | basin rows | a basin gets dirty | all basin rows; taps, pumps and the tub are untouched |
| `Toilet` (`Soilable`, `Durable`, `Supplied`) | toilet rows | all | all |
| `Booth` | stalls, the TPA booth | one occupant, shown out | all; the latch is `Stall`'s alone |
| `Vacating` call | `Avatar.onLinkdead` | a drop empties an enclosure | only what a connection can mean; a body outside an enclosure does nothing |
| the shift's upkeep row | `EmploymentLogic` | a shift can be judged | only seats with `keeps` |
| the owner-only veto | `HeldGoodsMixin` | a held good leaves only with its owner | every `Locker` and rack: all mean it (that is what holding for someone is). **F7** |
| `'need'` wake | any sleeper that holds | persons | an animal goes when due |
| `relief` discomfort | `NPC` | an NPC can need to go | those whose species produces |
| `carriedFrom` | an affliction record | an illness can know its source | infections caught from a carried load only |

No guard re-narrows a host: `producesWaste()` is the species capability read, the shape `doesSleep()` has.

## Convention conformance

- `props:` / `cast:` for every placement; no `container:`. Locations, not rooms; kept by class (P6).
- Namespaces: kernel under `S/platform/thing`, `S/lib/{metabolism,species,supply,place,boundary,upkeep,behavior}`;
  generic-objects' classes under `/generic-objects/…` with rows in the commons; arcana's `Reclaimer` at
  `/system/arcana/thing/Reclaimer`; dirt rows in `C/platform/content/dirt/`; bulk rows in base-library; tropes in
  `/morality`; the recipe in trade-plumbing; lounge rows under `/world/lounge`.
- ⚠ `S/lib/upkeep/` is a **new subsystem folder** for one record class. CLAUDE.md asks that a new folder be
  proposed: it is proposed here (the pattern-1 record has no home in `cleanliness`, `employment` or `narrative`).
  No new module category.
- Module scope declares; no free helper; no new `eslint-disable`. Packs import the kernel by specifier only;
  generic-objects imports neither water nor arcana; nothing imports `morality-commons` (`lint:tropes`).
- Verbs on objects: `body.excrete`, `toilet.flush`, `sink.takeWaste`, `location.amenityAnswer`, `booth.vacate`.
- **P3** every failure is a reason row, a recorded skip, or a typed throw checked first. `Hygiene.soilFrom`'s silent
  no-op is not used for `here`. **P4** `WasteSink`, `Vacating`. **P5** above. **P7** sink, warren, supply, store
  load by `StuffApi.singleton` on authored paths; no boot entry (Stew acts while watched; the bar's Business is
  already booted). **P18 / P20** no value leaves a row. **P19** `Reclaimer` is one object (its state is its own),
  not the TPA's Business-plus-works split. **P21** `Elimination` is a mixin. **P22** no shim; the toilet and basin
  rows change class and `content` is `keep`, so the MR notes a content reset. **P23** n/a. **P24** above. **P25**
  amenities, norms, sinks, seats and tropes are rows; the second instance of each pattern is named in the
  requirements' table and needs rows only. **P26** the booth move's citer census is
  `grep -rn "TpaBooth\|BoothChassis"` plus tests that build `tpa/src/thing` paths from pieces. **P27** n/a.
  **P29** a titleholder authors `norms`, `amenities` and `wasteSink`: norms are read by tropes only and can refuse
  nothing; `serves` is re-checked at the flush; a home-authored `norms: { upkeep: clean }` can make a visitor's act
  a trope there, which is the venue's norm working. **P30** nothing is per connection. **P31** `by` / `of` on the
  record are identity paths, attribution on a ledger; no name is stored. **P32** in memory only: the ladders' last
  band, a booth's arrival timers, a live drop-in copy (re-minted clean), `tidies`' place on its round (it starts the
  round again; step 49's "Stew on his round" is met by his standing on stage and resuming). **P33** no private
  record.
- **Gates:** `lint:family` whole. Watch `lint:schema` (the new collection), `lint:tropes`,
  `lint:characterization` (no new write outside the matcher; no new `occurred` seat), `lint:instanceable`,
  `lint:mixin-names`, `lint:mixin-clusters` (`Soilable`, `Vitals`, `Location`), `lint:lib-statics`,
  `lint:object-verbs`, `lint:one-word`, `lint:command-views`, `lint:folders`, `lint:row-repeats`, `lint:locations`,
  `lint:reachability`, `lint:data-ideas`, `lint:counters`, and the new `lint:restrooms`.

## Waves

Each ends green on `pnpm test:near`, the touched packs' vitest and `lint:family`, at one commit.

- **W0 — the two bugs.** D29, D30. `Metabolic.ts`, `ThermalRegulation.ts`, tests.
- **W1 — the body fills.** N1 (fill, bands, fields, the night, `emptyUnseen`), N2, D1-D5 without the limit's
  effects, the caffeine route, the `BODY` word, the cue, the mind feed (0.9 / 0.75), `housetrained`,
  `NPC.refreshBody`, the test hook, dirt and bulk rows (*urine-stained*, *fouled*, *stale urine*, *a sewer*), a
  prune row. The limit cannot fire yet.
- **W2 — `relieve`.** The view, controller and reason rows; D6-D8; `loseControl`; the `'need'` wake; `carried` with
  its source; `handInoculum` into `kitInoculum` and treatment; the chamber pot, cup, paper roll and holder rows;
  `Midden` as a sink. The six census drives.
- **W3 — the water closet.** N3-N6, D9-D11; `wasteSink` end to end; `Location.premisesPath()`; the toilet and basin
  rows; the archetype test rewritten; the three *nevers* reworded; the Terminus claims.
- **W4 — the enclosure.** N7, N8, D12; tpa's chassis deleted; `Avatar.onLinkdead`'s call.
- **W5 — the door, the drop-in, the answer, the gate.** N9, N10, N15, D13-D15; `applyExits`; the Terminus café,
  shop and public convenience.
- **W6 — the commons, the norms, the beats.** N11, N12, D16-D20; the schema doc and `gen:schema`; the three
  cleaners' `by`; `AccountabilityEvent`'s kind; the matcher's Extra guard; `Beat.test.ts`; `narrative.md` § Beats in
  the same commit as the version.
- **W7 — the seat's judgment and the tropes.** `keeps`, the shift-end row, D21, D22 (eight rows), N17; `roster.test.ts`; a staged dive bar in the fixtures for step 22.
- **W8 — the lounge.** D23-D25, N13: the restroom level, the stair, the reclaimer, holders, dishes, the two par lines, the Market Street shop's stock lines and exemplars, the
  lost-and-found box and `HeldGoods`' owner-only veto.
- **W9 — the keepers.** D26-D28, N14: the recipe and discipline, Stew, the `cleaner` position, `tidies`, `fends`,
  animals.
- **W10 — the drive, the walk, the docs.** `packages/wire/tests/sanitation.dirty.wire.test.ts` (49 steps),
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
| the record | n/a | the producers in D17 | `upkeep_events` in `Collections` | n/a | n/a |
| a beat | n/a | `UpkeepEvent.afterSave` → `NarrativeApi.recorded` | `Beat.ts` | the matcher re-reads the stored row | n/a |
| a trope | n/a | closing beat index (`TropeCatalogue.closingOn`) | the row, installed with the pack | the catalogue on a beat | `where:` params spelled as the producer writes them (a misspelled param never matches and says nothing: each trope gets a unit test that fires it) |
| the reclaimer | (the flush) | the claim's `wasteSink` | its row, `mainsRef`, `returnsTo` | at flush | n/a |
| the cleaner seat | `job apply`, `clock on` | the position on the Business | `business.yaml` | the booted Business | shipped |
| Stew's round | n/a | the seat's `duties` lent by `reconcileSeats` | `tidies` config | the beat | n/a |
| repair | `repair toilet` | `Durable` + a kit in reach | the recipe naming plumbing | `RecipeCatalogue.recipeFor` | shipped |
| lost and found | shipped `get <thing> from box` (**[OPEN]**: the sheet says `take`) | the box is a container in reach | the box row; the good's owner-stamp | with the bar | shipped |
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

Every criterion maps. The one open item is a word (`take`), not a capability.

## Test & gate strategy

**Unit:** the fill and the session rate; the diuretic; fiber; the night; every `excretionPlanFor` branch; the
limit's dwell and its freezes; paper; `carried` with its source through hand, food and eater, cleared by a wash;
`drainReserveByEffect`; `Toilet.flush` against fakes, its wear and its full bowl; `Conduit.takeWaste` and the
release arithmetic (the outfall's week against the river's decay is proved here); `Reclaimer` returning water,
pricing solids, backing up; `Booth` occupancy and `vacate`; `Stall`'s latch; `DropInWarren` mint, occupied, restage;
`amenityAnswer` and `normFor` over a zone chain; each `UpkeepEvent` producer and `occurrences()`; one test per trope
that fires it and one that does not (the dive bar's norm); the shift's `kept` and `neglected` rows; `tidies` over a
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
| 32 | instant | close a session inside a latched stall |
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

- **`take` is not a shipped verb** ([OPEN]). The plan uses the shipped `get <thing> from box`. A `take` view would be
  a second word for `get`, which `lint:one-word` refuses; a `defaultAliases` entry on `get` is the only sanctioned
  form of another word and is a product call.
- **The tellings' person.** See D22's warning: second person in the transcript, third in every shipped row.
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
- **`lint:lib-statics`** may count `UpkeepEvent.record`; the answer is the caller audit and a home on `NarrativeApi`,
  never `@internal`.
- **The underlayer's site** is the part the `waist` slot covers, else `trunkSite()`.
- **Load units** on the conduit are dimensionless; the conversion dial is calibrated against the outfall's 0.6/s.
- **#364's hypothesis may be wrong**; then that half re-plans and #317 lands alone.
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
- The pause: `Vacating` is the attach point → [absent-body-slate](../slates/engine/absent-body-slate.md).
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

## Drive record

*(appended at build time)*
