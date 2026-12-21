# Bodies and sanitation — implementation plan

Executes [sanitation-requirements](../requirements/sanitation-requirements.md) as amended through `6a26611d48`
(the mind feed `relief`; fiber derived; a gut infection is diarrhea carrying its pathogen; the urine line; 36
blocking-drive steps). **Kind:** feature. **Lead end:** kernel; first consumer the Pantera's Box Lounge restroom and
reclaimer, second the Terminus test fixtures draining to the shipped Wharfside outfall. Every body gains an output side
on its metabolism, one verb (`relieve`) empties it into a sink, and the sinks are a floor, a vessel, a water closet on
its premises' drain, and an arcane reclaimer. Bugs #364 and #317 ride along because this build owns the metabolism code.

⛔ **The build does not start until the owner has answered the product gaps** in the planner's report (they are not
repeated here as decisions). Where a wave depends on one, it is marked **[GAP n]** and the code shape is ready to take
the answer as a word or a number.

## Grounding

Verified this cycle by opening the files. `S/` = `packages/server/src/mud/`, `C/` = `packages/content/`.

### Requirements premises the code contradicts (facts; the gaps they open are in the report)

- **No Steward 6 exists.** No agent row, no brain, no rounds: `grep -rli steward C/panterasbox-lounge S/world` is empty.
  The lounge's cast is `dave` (proprietor), `mara · remy · sloane · augie` (barkeeps), `pilot` (a `KeptAnimal`). No
  kernel brain tidies (`S/lib/behavior/`: 30 brains, none sweeps).
- **The lounge has no cellar and no mana converter.** Places are `bar`, `lounge`, `office`
  (`C/panterasbox-lounge/content/world/lounge/place/`). The cistern (`thing/cistern.yaml`,
  `/platform/thing/SingletonWaterStore`) stands in the office. Mana arrives by `thing/mana-main.yaml`
  (`extends /system/arcana/thing/mana-main`, seated in the warren) which feeds the TPA terminal by `mainsRef`. The
  lights are a `SconceLamp` and `NeonSign`s, not mana. `ManaConverter` (`C/arcana/src/thing/ManaConverter.ts:41`) is
  mana → electricity and has one row, in the testbed.
- **No need wakes a sleeper today.** `WakeCause` (`S/lib/vitals/Vitals.ts:334`) is `self | shaken | name | harm |
  return | disturbed | nap`; hunger, thirst and cold never call `wake`. The urge is the first need that does.
- **No pause mechanic ships.** absent-body-slate § *Three ways* is designed; code has linkdead (`Avatar.onLinkdead`,
  `S/lib/character/Avatar.ts:2044`, body stays where it stands, clocks frozen, two-hour drop grace), the holodeck's
  `parked`, and `worldHeldStill`. Nothing else freezes a body.
- **The client has no body status mark.** The `BODY` shelf row renders `bodyState.words.join(" · ")`
  (`packages/client/src/components/frame/Shelf.tsx:357-365`); watch mode (`layouts/ModeStage.tsx:753`) shows no body
  state of any kind.
- **The TPA booth does not lock** (`C/tpa/src/thing/TpaBooth.ts:35-38`: "a seal, not a lock"; `Sealable` only), tells
  the entrant nothing (self lines: none), and words *occupied* as a TS literal (`:65`, "Someone is in the booth.").
- **A disposal `Conduit` takes no load.** `dischargeLoad()` (`C/water/src/thing/Conduit.ts:390`) returns the row's
  constant `dischargeLoadPerSecond`; the only caller is `WatercourseCatalogue.worldScan` (~`:1314`). Contamination is
  recomputed on read (`contaminationAt`, `:1168`), never stored.
- **Nothing cites a drain.** The supply side is a title claim's `waterSource:` in a `pack.yaml`
  (`ParcelRecord.waterSource`, `S/lib/parcel/ParcelRecord.ts:336`; `ParcelApi.waterOf`, `S/api/parcel.ts:182`,
  longest prefix then parent). `water-supply.md:243` defers the drain to this build.

### The body

- **`MetabolicMixin`** (`S/lib/metabolism/Metabolic.ts:583`, 2,176 lines) on every `Creature`
  (`S/lib/creature/Creature.ts:170-260`: `…SleepRegulationMixin(ExertingMixin(ThermalRegulationMixin(AttendedMixin(
  ThermalMixin(RespirationMixin(EatingMixin(MetabolicMixin(SoilableMixin(VitalsMixin(ReservedMixin(…`; `HygieneMixin`
  outermost). Persistent fields `digestionPools · solidVolume · liquidVolume · toxinBurdens · metabolicClockStamp
  (clock:'s') · lastMealLabel · toxinMakers`. `reconcileMetabolism()` (`:727`) no-ops out of story, held still, with no
  clock; re-stamps while linkdead or not living; batches under `STEP_SEC` (60); then `integrateSlice` per game minute
  (`:850`: `absorbDigestion → basalDrain → coupledRecovery → clearBurdens → …`), `reconcileCascade(elapsed)`,
  `sweatTheNight()`, and the hook `onMetabolismReconciled()` (`:838`, overridden by `ExertingMixin`).
  `integrateSlice`, `basalDrain`, `absorbDigestion`, `routeIntake`, `thermalMultiplier` are `protected` and have **no
  production override** anywhere (three test-only `basalDrain` overrides in `S/lib/metabolism/__tests__/`).
- **Intake.** `ingest` → `routeIntake(material, litres, payload, hostKg)` (`:1715`): each nutrient TAG present adds
  `yieldPerLitre × litres` to its pool (`NUTRIENT_ROUTING`, `:385`: water 120/L → `hydration`, carb · sugar · fat →
  `satiation`, protein, vitamin-c). ⚠ `caffeine` is a tag on coffee and tea
  (`C/trade-cooking/content/trade/cooking/idea/material/{coffee,tea}.yaml`) with **no route**: `routeTag` returns null
  and it is dropped at intake. A null-reserve route ("drains but delivers nowhere") is a supported shape (`:1134`).
  Alcohol is a toxin pool (`digestionPools['alcohol']`, grams) drained by `absorbToxin` (`:1166`).
- **Mass facts for fiber.** A food material carries `nutrientAmounts` (tag → mg per serving) and `servingKg`
  (`S/lib/material/Edibility.ts:108,125`; `MaterialApi.servingKgOf`); `BlendLabel.amountsOf(payload, blend, hostKg)`
  (`S/lib/metabolism/BlendLabel.ts:115`) returns tag → mg for a mass of a blend. Bread: `{carb: 500000, protein:
  85000}`; milk: `{fat: 34000, protein: 33000, sugar: 48000, water: 870000}`. 101 rows author `nutrientAmounts`.
- **Hydration** drains at `BASAL_HYDRATION_PER_MIN` 0.15 × mass/70 × `thermalMultiplier()` (`basalDrain`, `:1263`);
  120 points is a liter; a full bar empties in ~11 game hours; `DEHYDRATION_LETHAL_SEC` is 61 h at the floor, then a
  one-hour dying window. `ThermalRegulation` debits hydration for sweat and satiation for shivering
  (`regApplyState`, `S/lib/thermal/ThermalRegulation.ts:956`). 14 condition rows drain hydration by
  `signature: { kind: reserve, reserve: hydration, pctPerHour }`, applied in `Vitals` (`S/lib/vitals/Vitals.ts:4038`);
  they include non-gut rows (`hyperthermia`, `wound-sepsis`, `transfusion-reaction`, `salt-poisoning`, `methanol`).
- **`vomit`** is the model for an innate body verb: view `C/platform/content/platform/cmd/bulk/vomit.yaml`
  (`category: bulk`, validators `requiresAnimate · requiresConscious · requiresEmbodied`), controller
  `S/platform/idea/cmd/bulk/VomitController.ts`, afforded by `MetabolicMixin.commandContributions.self`.
  ⚠ **`relieve` is already a method name**: `Vitals.relieve(record)` lifts a condition (called at `Metabolic.ts:1490`,
  `Vitals.ts:864`). The new body act must not reuse it.
- **The felt ladder.** `FeltLadder` (`S/lib/creature/FeltLadder.ts:28`); `ExertingMixin.bodyState()` /
  `noteBodyState()` (`S/lib/exertion/Exerting.ts:449,470`) with one ladder per need (`_breathLadder`,
  `_sleepinessLadder`), cues on topic `self.body`, and an MQL poke on change. `Creature.subscribableFields.bodyState`
  (`Creature.ts:433-449`) adds `words: bodyWords()` (`:460`), which is all the client renders.
- **The mind.** `MIND_FEEDS` (`S/lib/mind/MindFeed.ts:16`, seven words); `MindMixin.setMind` validates a row's words
  (`S/lib/species/Mind.ts:67`); `Animal`'s class initializer lists six (`S/platform/idea/species/Animal.ts:20`);
  `kind/hominid.yaml:27` lists seven; `EquanimityMixin.mindThrottle()` (`S/lib/mind/Equanimity.ts:435`) multiplies one
  dial per feed (hungry ¾ · sore 0.9 · filthy 0.9 …). Composers: `Avatar`, `Cast`, `KeptAnimal`, `Beast`. ⚠ The mind
  already owns dial keys named `mind.relief*` (a drink's relief, `mindReliefPerGram`, `_mindReliefTold`).
- **Species capabilities are composition.** `Fauna` composes `SleepMixin` (`S/lib/species/Sleep.ts`: "Composing it IS
  'it sleeps': the authored `sleeps` flag is retired"). Classes: `Animal` (`Mind + Sentience` over `Fauna`), `Person`,
  `Domesticate`, `AquaticAnimal` extend `Animal`; `Insect` extends `Fauna`; `Spirit`, `ConstructedPerson`, `Plant`,
  `Fungus` do not extend `Fauna`.
- **Sleep and absence.** `Character.sleepThroughAbsence(gap)` (`S/lib/character/Character.ts:407-450`): night =
  `min(gap, 28800)`, `shiftHeldClocks(gap − night)`, one night of slices asleep (`_inNight`), `drainFallow`,
  `settleTheFloor`, `wake('return')`. A quantity that rides `integrateSlice` gets the linkdead freeze, the
  out-of-story and held-still no-ops and the night for free; `settleTheFloor`, `drainFallow`, `NPC.refreshBody`
  (`S/lib/npc/NPC.ts:216`) and `sleepOffStage` touch named reserves only.
- **NPC needs.** One brain, `S/lib/behavior/fends.ts` (`kind: 'body'`), declared once on
  `C/generic-objects/content/stuff/agent/person.yaml:34`. `NPC.ts:86` `type Discomfort = 'cold' | 'thirst' | 'hunger'
  | 'sleep'`; `seeTo(kind)` (`:522`) → `answerFor(kind)` (`:824`) → `goToAnswer`, which **teleports** (`{errand:
  true}`) and records `_fendingFrom`; `returnFromFending()` (`:642`). `docs/subsystems/behavior.md:705`: "A clock jump
  runs no brain." An animal settles its own sleep (`SleepRegulation.sleepsOfItself()` true; `Character` overrides
  false, `Character.ts:340`).

### Dirt, hands, pathogens

- `SoilableMixin.soil(kind, amount, by?, site?)` is the one writer (`S/lib/cleanliness/Soilable.ts:392`); on a
  `Contaminable` host it seeds the dirt document's `contaminates`. A per-deposit record exists for one kind only:
  `stains` (blood's sample, `keepSample`). Dirt kinds are documents (`C/platform/content/dirt/*.yaml`, ten rows;
  `DirtKinds` constants, `S/lib/cleanliness/DirtKind.ts:68`); `manure.yaml` carries `contaminates: { e-coli: 0.3 }`
  and an odor.
- `Hygiene.soilFrom([{kind, amount, where}])` (`S/lib/cleanliness/Hygiene.ts:233`): `where: 'floor'` reaches
  `room.getFloor()` and is a **silent no-op** when the container is not `Adornable` or has no floor;
  `soilBodyPart(part, kind, amount, by, 'inner')` (`:307`) soils the innermost covering, or the skin with nothing
  worn. The biped plan has no pelvis part; `trunkSite()` is `body.torso`; the `waist` and `legs` slots exist.
  `Floor.takesSoil()` is false on a water surface or ice.
- **Hands pass on nothing specific today.** `handCleanliness()` (`Hygiene.ts:164`) is read at three places:
  `CraftingLogic.kitInoculum` (`S/platform/idea/api/CraftingLogic.ts:1116-1138`; a dirty hand adds generic
  `KITCHEN_FLORA`), treatment (`Vitals.ts:860`; a dirty hand re-inoculates an existing infection) and the tap
  (`Producing.ts:1370`). `serve` is `mix` handed over (`C/trade-hospitality/src/idea/cmd/crafting/ServeController.ts`
  extends `MixController`), so a served drink goes through `kitInoculum`. The body is not `Contaminable`.
  `Metabolic.exposeToPathogens(payload)` (`:1841`, protected) is the one door from a load to an infection.
- The byre fouls by head × days off a herd BOOK (`S/lib/ground/Floor.ts:909-946`), not off bodies.

### Fixtures, water, mana

- The toilet row is `class: /platform/thing/Thing` (`C/generic-objects/content/stuff/thing/fixture/toilet.yaml`);
  `S/platform/__tests__/room-archetypes.test.ts:258-273` asserts it does nothing, `:74-101` lists it under "adds ZERO
  new classes". `archetypes/bathroom.yaml`: `relief` needs `presence: toilet` (a keyword match,
  `S/lib/archetype/Archetype.ts:587`).
- Taps: `WaterFixture` (`S/platform/thing/WaterFixture.ts:156`) resolves its premises by walking to the top room and
  using its persistence key, else its template path (`resolvePremisesPath`, `:254`), then `ParcelApi.waterOf`, then
  `StuffApi.singleton` on the supply and `supply.drawL` (kernel shape `WaterSupply`, `S/lib/supply/SupplyState.ts:168`,
  with `serves(path)`). It affords `wash` to peers (`wash`'s water arg defaults to
  `~reachable:[mixin.WaterDrawableMixin]`). `PlumbedMixin` (`S/lib/supply/Plumbed.ts:68`) is on `Room` /
  `PersistentRoom` and knows nothing of drains.
- Bulk: a slot holds one material; there is no "liquids only" field (closure by material tag,
  `BulkableLogic.ts:184`); `BulkableApi.transfer` / `drip` (`S/api/bulk.ts`), `setBulkMaterial` + `setBulkAmount`
  (the midden's own writes, `S/platform/thing/Midden.ts:53`). `Midden extends Receptacle` holds compost, so a pour of
  anything else answers `material-mismatch` today. `BulkPayload.pathogens` exists. No chamber pot or cup row exists in
  generic-objects (the pail is `stuff/thing/vessel/pail.yaml`, a `CraftVessel`).
- `ManaPoweredMixin` (`C/arcana/src/lib/ManaPowered.ts:159`): `mainsRef`, `canDraw(tau)` / `draw(tau)` all-or-nothing,
  `supplyState()`. Arcane science prices heat delivery at η 0.85 with `k = 1 kJ/τ` (`docs/arcane-science.md:470-480`).

### Doors, zones, enclosures

- `DeferredDestinationExit` (`S/lib/boundary/DeferredDestinationExit.ts:56`): `protected abstract
  computeDestination()`; `Mobile.traverse` runs `canTraverse` before `resolveDestination()`
  (`S/lib/spatial/Mobile.ts:691`). Ten subclasses; all are installed by code (`Exitable.installExit`) because
  row-authored `exits:` resolve `destination` eagerly (`Exitable.applyExits`, ~`:792`).
- Copies: `ZoneMintingMixin` (`S/lib/place/ZoneMinting.ts:57-71`: `wakeCopyZone`, `destroyCopy`, `recordCopy`,
  `zoneNaming: key | under-row`, `joins: parcel | berth | frame`); `CirculationWarren.admit(key)`
  (`S/lib/place/CirculationWarren.ts:337`) → `standUpHolding` → `wireHubExit`; `sleepHolding` (`:687`). A copy zone
  keeps nothing; rooms are cloned from plan rows with `zoneFrom`.
- An exit's kind is its template path (`exit.getTemplatePath()`); there is no door exit kind, a door is a boundary row
  named by `door:`. `go <word>` scores `Exit.getKeywords()`; `out` is the exit whose direction is `out`. A non-cardinal
  direction is refused unless the two ends are in different zones (`S/lib/place/Location.ts:133-171`).
- The booth chassis is `SingletonMixin(FixtureMixin(SealableMixin(ExitableVessel)))` in the tpa pack
  (`TpaBooth.ts:83`); one occupant is its own `canEnter` (`:152`). The kernel has no row-bearing `ExitableVessel`.
- `Zone.lookupField` / `lookupAncestorField` (`S/lib/zone/Zone.ts:151,183`); every looked-up name is declared in a zone
  class's `fieldMeta` (gate `S/lib/zone/__tests__/SpatialZone.authoredFields.test.ts`). There is no `isIndoors`;
  `roofDefaults()` roofs `Room` / `Hall` (`S/lib/biome/Atmospheric.ts:684`), and `exposure().isOutside()` is the
  runtime read.
- The lounge's host room is wired by code: `LoungeWarren.wireHostFixtures` (`S/world/lounge/idea/LoungeWarren.ts:254`)
  adds the one north way to Dave's Bar; satellites bud horizontally and "never vertically" (`:64`).
- A place is kept by its class (`/platform/place/PersistentRoom` …); `holder_snapshots` is `reset: wipe`.

### Gates

`scripts/pack-roots.ts` gives `templateRows()`, `effectiveRow()` (the `extends:` algebra) and `ratchet(gate, label,
count, ceiling, …)` (`:486`; fails above the ceiling and when the count falls below it).
`scripts/check-location-graph.ts` has `LOCATION_ROOTS` (`:82`) and `zoneOf(path)` (`:165`, nearest ancestor zone row).
No gate resolves a zone-inherited field statically today (`check-ground.ts:452` says so).

## ⭐⭐ New substrate

| # | piece | where | ledger row, or genuinely new |
|---|---|---|---|
| N1 | `EliminationMixin` | `S/lib/metabolism/Elimination.ts`, composed on `Creature` | ledger *waste from intake* (**extend**). A mixin by P21: three persisted fields, its own bands and a limit. It adds no clock: it overrides `MetabolicMixin`'s protected slice and rides `metabolicClockStamp` |
| N2 | `WasteMixin` (species capability) | `S/lib/species/Waste.ts`, composed by `Animal` | ledger *a species' habit* (**generalize**): the `SleepMixin` shape, composition is the declaration |
| N3 | `WasteSink` (kernel protocol) + `WasteLoad` (value) | `S/lib/supply/WasteSink.ts` | ledger *the flush and the drain* (**extend**): the reverse of `WaterSupply` in the same folder. Three implementers (`Conduit`, `Reclaimer`, `Midden`), one asker (`Toilet`) |
| N4 | `Toilet` | `S/platform/thing/Toilet.ts` | genuinely new class; searched `platform/thing` (no bowl-and-flush fixture; `WaterFixture` is an outlet and affords `wash`) |
| N5 | `SuppliedMixin` | `S/lib/supply/Supplied.ts` | a pure move OUT of `WaterFixture` (premises → citation → supply → draw), so `Toilet` composes it without becoming a tap. Not new behavior |
| N6 | `Booth` | `S/platform/thing/Booth.ts` (+ `LockableMixin`) | ledger *the stall* (**generalize**): the tpa chassis moved to the kernel; `TpaBooth` extends it and the chassis is deleted from the pack |
| N7 | `DropInDoor`, `DropInWarren`, `DropInRoom` | `C/generic-objects/src/{idea,place}/` | ledger rows are requirements § Placement (dorm's pattern): `DeferredDestinationExit` + `CirculationWarren` + `ZoneMintingMixin`, all shipped. Generic by name: the restroom is rows |
| N8 | `Reclaimer` | `C/arcana/src/thing/Reclaimer.ts` | ledger *the reclaimer* (reuse `ManaPowered`); implements N3 |
| N9 | `lint:restrooms` | `packages/server/scripts/check-restrooms.ts` | genuinely new gate; census-then-ratchet on `ratchet()` |
| N10 | reason rows `reasons/relief/*`, dirt rows `urine` · `feces`, bulk rows `urine` · `waste`, exit kind `restroom-door`, zone + room rows for the drop-in, fixture rows | content | rows only |

No new Api, no logic singleton, no registry, no catalogue, no document kind, no event, no hook with one implementer.

### P10–P13 and P17, per item

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 no synonym | P13 on the host whose sentence it fits |
|---|---|---|---|---|
| N1 | n/a: body state | the body asks its sink `takeWaste`; one call for floor, vessel and toilet (D6) | `excrete`, because `relieve` is `Vitals`' condition call | "what a digesting body puts out" beside `MetabolicMixin`; not on `Avatar`, `Character` or `Metabolic` itself |
| N2 | n/a: a capability | n/a | the `SleepMixin` twin, no second flag | species: "the kind produces waste" |
| N3 | n/a: a protocol | the destination decides inside `takeWaste`; `Toilet` never asks what its sink is | not `discharge` (the conduit's rate read) and not `takeRefuse` (items) | the sink |
| N4 | n/a | flush is one call | n/a | "a bowl on a drain" |
| N5 | n/a | n/a | the same members, moved | "a fixture on its premises' supply" |
| N6 | n/a | `canEnter` decides occupancy | replaces the pack chassis; one enclosure | "a one-person enclosure you step into" |
| N7 | the warren's plan is its row's data | `computeDestination` decides | not a second `DormDoor`: that one is a test-fixture class for a lease | door: "a way whose far side is minted per door" |
| N8 | n/a | as N3 | n/a | "a working that unmakes what reaches it" |
| fields | see *Fields* | | | |

P17: **no new event or broadcast.** The stall's release reads its occupant's presence at the question (D11); the urge
and the limit speak through `MessageApi.scene` to self and peers.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | signature | gate | why not P1/P12/P13 |
|---|---|---|---|
| `ParcelApi.wasteOf` | `(path: string): { sink: string; parcel: ParcelRecord \| null }` | the gate `waterOf` carries, copied (read it at `S/api/parcel.ts:182` and its logic twin in `ParcelLogic`) | the twin of `waterOf` / `powerOf` on the Api that owns premises citations; not a new Api |

No other static. `TestHarnessApi` gains nothing: the staged states go through the shipped generic
`TestHarnessApi.stage(path, method, args)` (`@TestOnly`).

### Mixin methods

**`EliminationMixin`** (host: `Creature`, so every `Avatar`, `Cast`, `Extra`, `KeptAnimal`, `Beast`, pack livestock
body, `ShadeAvatar` and `Corpse`; the last two answer through the shipped `isLivingBody()` guard and N2):

| member | what |
|---|---|
| `producesWaste(): boolean` | `MixinApi.hasWaste(species)` and `isLivingBody()` and the app switch (D4) |
| `urgeBand(): UrgeBand` | `none · could · need · now`, the deeper of bladder and bowel; a cramping gut reads `now` |
| `excretionPlanFor(request): ExcretionAnswer` | the decision (P5): what is due, which sink, an `ActPlan` or a refusal `{ ok: false, reason, facts }` |
| `excrete(plan): ExcretionDone` | empties, hands the load to the sink, soils the hands, reports `urine: pale \| yellow \| dark \| null` and `flushed` |
| `loseControl(): void` | the limit: underlayer and floor, one line each way, need cleared |
| `emptyUnseen(): void` | an off-stage return and a staged feed: the stocks go to zero with no deposit (called by `NPC.refreshBody` and the test hook `nourishCharacter`) |
| `setBladderL · setBowelKg · setBowelWaterL · setGutTransitKg · setUrgentDwellS` | restore doors, invariants on the setter |
| `protected` overrides with `super`: `integrateSlice`, `absorbDigestion`, `basalDrain`, `routeIntake`, `vomit`, `onMetabolismReconciled`, `drainReserveByEffect` | the fill (D2), fiber (D3), diarrhea (D8), the cue and the limit |
| `protected holdsIt(): boolean` | false here (an animal goes when due); `Character` overrides true (the `sleepsOfItself` precedent, reversed) |

**Existing mixins that gain a member:**

| host | member | reason |
|---|---|---|
| `VitalsMixin` | `protected drainReserveByEffect(effect, pct)`; the `'reserve'` case calls it; `WakeCause` gains `'need'` | the one place a condition's drain lands; `Elimination` overrides it for an effect that says `via: bowel` |
| `SoilableMixin` | `soil(kind, amount, by?, site?, carrying?: PathogenLoads)`; `carriedAt(site): PathogenLoads`; persisted `carried` | a deposit that carries a live load: the `stains` precedent (blood's sample) generalized one step, on the mixin whose sentence is "dirt by kind, per site" |
| `HygieneMixin` | `handInoculum(): PathogenLoads` | what a hand passes on: the dirt rows' `contaminates` × load plus `carriedAt(hand)`; read by `kitInoculum` and treatment |
| `ExertingMixin` | `BodyState.relief?`, a third `FeltLadder` | ledger *the urge, felt in words* (reuse) |
| `EquanimityMixin` | one more branch in `mindThrottle()` | the feed |
| `lib/place/Location` | `restroomAnswer(): Promise<RestroomAnswer>`; `premisesPath(): string`; authored `restroom` | the place answers where you go and which premises it stands on (a drop-in answers its host's) |
| `Zone` (the class whose `fieldMeta` declares authored fields) | authored `restroom` | inherited answer |
| `NPC` | `Discomfort` gains `'relief'`; `answerFor('relief')` | ledger *an NPC's restroom task* (reuse) |

### Protocols

`WasteSink` (`S/lib/supply/WasteSink.ts`): `serves(premises: string): boolean` · `sinkState(): SupplyState | null`
(null = working) · `takeWaste(load: WasteLoad): void`. Implemented by `Conduit` (disposal only), `Reclaimer`,
`Midden`. Asked by `Toilet.flush()` and by `EliminationMixin` for the midden pour. The predicate follows whatever
`WaterSupply` uses today; the build reads `SupplyState.ts` and copies it (P4: no `?.()`).

### Value classes

| value | concept | built |
|---|---|---|
| `WasteLoad` | what leaves a body or a bowl: `urineL`, `solidsKg`, `waterL`, `pathogens: PathogenLoads` | by `Elimination.excrete`, by `Toilet.flush` from its bowl |
| `RestroomAnswer` | `{ kind: 'door', exit } \| { kind: 'elsewhere', words } \| { kind: 'none', nearest: string \| null } \| { kind: 'unanswered' }` | by `Location.restroomAnswer()` |
| `UrgeBand`, `URGE_BANDS` | the ladder's words | a vocabulary export beside the mixin |

### Documents, kinds and catalogues

None new. Dirt rows are the shipped `dirt` documents; reasons are the shipped reason rows.

### Fields, per host

| field | host | persisted where · reset | empty on |
|---|---|---|---|
| `bladderL`, `bowelKg`, `bowelWaterL`, `gutTransitKg`, `urgentDwellS` | `EliminationMixin` (every body) | the body's snapshot, `holder_snapshots` (`reset: wipe`); depends on no kept collection | bodies whose species has no `WasteMixin` (shades, constructed people, corpses): zero, never written |
| `carried` | `SoilableMixin` | with `deposits`, same record | every host with no infected deposit: `{}` (the `stains` shape) |
| `restroom` | `Location` rows, zone rows | content rows (authored) | authored data; most places inherit |
| `wasteSink` | `ParcelRecord` (title claim key `wasteSink:`) | `parcels`; read the collection's `reset:` in `packages/server/src/schema/parcels.yaml` and state it in the wave | claims that inherit (the `waterSource` shape) |
| `receivedLoad`, `receivedPathogens`, `receivedStampS` | `Conduit` | wherever a `Conduit`'s runtime state lands today (the build reads `Conduit.fieldMeta` and its row's keeping, and states the four P6 facts in W3) | **supply conduits** (P2 flag F3) |
| `backlogL` (its bulk slot), no new stamp | `Reclaimer` | a kept fixture of the kept restroom level | n/a |
| `via` | a condition signature's `reserve` effect entry | content rows | effects that are not a gut's |
| `wasteSink` is not a field of `Toilet` | | the toilet names nothing: its premises cite the sink (D9) | |

### Retired

- `TpaBooth`'s chassis line and its `OCCUPIED` literal (the reason row replaces it).
- `WaterFixture.resolvePremisesPath`, `citedSourcePath`, `ensureSupply` and the `_resolution` state move to
  `SuppliedMixin` (same names; `resolvePremisesPath` becomes `Location.premisesPath()` plus the walk).
- The toilet test (`room-archetypes.test.ts:258-273`) and its line in the "ZERO new classes" list.
- Three written *nevers*: `docs/subsystems/metabolism.md:430-437`, `docs/subsystems/furnishing.md:308` (and `:373`'s
  "toilet (prose)"), the header of `toilet.yaml`.

### The command layer

| sheet line | view | controller | args | affordance |
|---|---|---|---|---|
| `relieve` · `relieve in <vessel>` · `relieve here` · `--bladder` · `--bowel` | `C/platform/content/platform/cmd/bulk/relieve.yaml` (`category: bulk`, beside `vomit`; the category list is closed and `bulk` is where matter leaves a body) | `S/platform/idea/cmd/bulk/RelieveController.ts` | `where`: literal `here`, or `in` + an MQL one of a pour target held or in reach; flags `bladder`, `bowel`; validators as `vomit` | `EliminationMixin.commandContributions.self` |
| `go restroom` · `out` · `go stall` · `out` | shipped `go`, `out` | shipped | n/a | the exit's keywords; the booth's entry exit |
| `lock stall` · `unlock stall` | shipped `boundary/lock.yaml` | shipped `LockController` | n/a | `Booth` composes `LockableMixin` with an inside latch |
| `wash` | shipped | shipped | n/a | the basin |
| `pour <pot> into <toilet>` · `into midden` | shipped `pour` | shipped | n/a | `Toilet` and `Midden` are pour targets |

`RelieveController.execute` is IO only: `const answer = giver.excretionPlanFor(model)`; `if (!answer.ok) return
this.refuse(context, answer)`; `await this.engagePlan(context, answer, …)` (the `DoseController` shape,
`S/platform/idea/cmd/medical/DoseController.ts:44-49`), then words `ExcretionDone` through
`CommandApi.wordReason`. It chooses nothing.

Reason rows (`C/platform/content/reasons/relief/<code>.yaml`), each line copied from the requirements' transcript
word for word (B5):

| code | says | facts |
|---|---|---|
| `not-due` | You don't need to go. | |
| `does-not` | You don't do that. | |
| `no-toilet` | There's no toilet here. `relieve in <vessel>` or `relieve here` goes anyway. | |
| `none-here` | There's no restroom here.{% if nearest %} The nearest is {{ nearest }}.{% endif %} + the second line | `nearest` |
| `elsewhere` | There's no restroom here. {{ words }} | `words` |
| `vessel-full` | The {{ vessel }} is full. | `vessel` |
| `occupied-stall` | That stall is occupied. | |
| `occupied-restroom` | The restroom is occupied. | |
| done lines: `used-toilet` (You use the toilet, and flush.) · `wont-flush` (The toilet won't flush.) · `filled` (You fill the {{ vessel }}.) · `used-vessel` (You use the {{ vessel }}.) · `here` (You relieve yourself where you stand.) · `better` (That's better.) · `urine` (Your urine is {{ word }}.) · `limit` (You can't hold it any longer.) · `cramp` (Your stomach cramps. You need to go now.) · `woke` (You wake. You need to go now.) | | |
| peers: `peer-toilet` · `peer-flush` · `peer-vessel` · `peer-here` · `peer-limit` · NPC `steps-away` · `comes-back` | as the requirements' *What others see* | `who`, `vessel` |

⚠ Lines the sheet does not have are in the report's gaps; none is added here.

### Names

`excrete` / `Elimination` / `Waste` / `WasteSink` / `WasteLoad` / `Booth` / `DropIn*` / `Reclaimer` / `Supplied`
were grepped across `S/`, `C/*/src` and `docs/subsystems`: no existing class, mixin or Api static carries any of
them. Collisions found and avoided: `Vitals.relieve` (the method), `mind.relief*` (the drink's dials; the feed's
dials are `mind.urgeNeedRecovery` / `mind.urgeNowRecovery`), `relief` the archetype capability key (unchanged, it now
names a real affordance), `Vessel` (item container, not bulk).

## ⭐⭐ A shared mechanism changed — census its consumers

| mechanism | what changes | readers (grep) | drive touch |
|---|---|---|---|
| `MetabolicMixin`'s slice | an outer mixin overrides `integrateSlice` / `absorbDigestion` / `basalDrain` / `routeIntake` / `vomit`; `caffeine` gains a null-reserve route; the neglect dwell is per slice (#364); Q10 is narrowed (#317) | drink and dose (`SipController`, `DrinkController`, `DoseController`, `VomitController`, `BulkableLogic.ts:218,257`, `Vitals.ts:822`); sleep (`SleepRegulation.ts:698`, `Character.ts:428,454`, `Avatar.ts:2169`); exertion (`Exerting.ts:463,509`); mind (`Equanimity.ts:396,475,666`); thermal (`ThermalRegulation.ts:951,962`); respiration (`Respiration.ts:744,775`); `NPC.ts:220,465`; `Creature.ts:593`; `CombatLogic.ts:2970`; `Caster.ts:258`; `Hazard.ts:470`; `Faced.ts:614`; `Comminuting.ts:670`; `PassageController.ts:112`; apiculture `Colony.ts:706`; `TestHarnessLogic.ts:743,1150`; `TestHooks.ts:1012` | steps 2, 20, 21, 28, 29, 31; the existing `Metabolic.*.test.ts` files stay green unedited |
| `BodyState` / `bodyWords()` | a `relief` band; the word *restroom* | `Creature.ts:433-460`, `Cards.ts:546` (`SHELF_SUBSCRIPTION`), `Shelf.tsx:357`, `ProfileLogic.ts:328`, `Exerting.ts:470` | steps 2, 4; the browser walk |
| `WakeCause` | `'need'` | `Vitals.ts:2516-2546` (the line switch), `Character.ts:367` (the night swallows it as it does `harm`), `SleepRegulation.ts:261-397`, `WakeController` | step 20 |
| `MIND_FEEDS` | `'relief'` | `Mind.ts:67` (row validation), `Animal.ts:20`, `kind/hominid.yaml:27`, `Equanimity.ts:435`, `S/lib/mind/__tests__/Species.mind.rows.test.ts:86`, `docs/subsystems/mind.md:22-25,92-93` | step 30 |
| `Soilable.soil` | an optional fifth argument; `washSite` / `removeSoil` / `holdAtHeat` clear `carried` with the deposit | every `soil(` caller is unaffected by an optional argument; the three clearers are in `Soilable.ts` | steps 7, 33, 34, 35 |
| `CraftingLogic.kitInoculum` | the maker's branch adds `handInoculum()` | every recipe with a maker (`:1158`, `:1363`, `:2966`) | step 34; cooking's and hospitality's own vitest |
| treatment (`Vitals.ts:850-872`) | a dirty hand also exposes the patient to what it carries | trade-medicine | unit test; no drive step asks it (requirements name the wound; note in Risks) |
| the booth chassis | moves to the kernel; gains a latch and reason rows | `C/tpa/src/thing/TpaBooth.ts`, `tpa-booth.integration.test.ts`, `kind/booth.yaml`, `eternal-city/…/tpa-booth.yaml`, wire drives that ride a booth (`first-hour`, `eternal-city.dirty`, `alpha-places.dirty`) | steps 4-6, 22; re-run `eternal-city.dirty` once at W4 |
| `WaterFixture` | supply resolution moves to `SuppliedMixin`; premises come from `Location.premisesPath()` | every tap: `WaterFixture` rows, `Tub`, `WashController`, `S/platform/thing/__tests__/WaterFixture*.test.ts`; wire `climate-and-water`, `pump` | steps 7, 14 (the drop-in's basin runs on the café's supply) |
| `Exitable.applyExits` | accepts an entry with no `destination` when the kind's class is a `DeferredDestinationExit` | `lint:locations` / `check-location-graph.ts` (projects exits), the location-graph projection, `Location.ts:133-171` (the non-cardinal rule) | steps 14, 15, 36 |
| the toilet row's class | `Thing` → `Toilet` | `room-archetypes.test.ts`, `ArchetypeSatisfaction.test.ts:325`, every bathroom clone (Seznick House, the Hinkley Hills homes) | steps 23, 24 |
| `Midden` | implements `WasteSink`; a pour of `waste` or `urine` becomes compost | `Midden.takeRefuse`, the `dispose` verb, cleanliness's drive | step 23's twin in the unit test; step 12 (`dispose`) |
| `Conduit.dischargeLoad()` | adds what it has received | `WatercourseCatalogue.worldScan` (~`:1314`) and the **offline row adapter** (`:2378-2391`), which reads rows and cannot see received load (Risks) | steps 16, 24, 35; soak 3 |
| `ParcelRecord` / pack manifest | `wasteSink` | `PackLogic.ts:540,3575`, `ParcelRegistry.ts:500,543`, `lint:schema` | steps 16, 24 |
| `Location` / zone `fieldMeta` | `restroom` | `SpatialZone.authoredFields.test.ts` | steps 14, 17, 19 |
| `NPC.Discomfort` | `'relief'` | `NPC.ts:86-88,451,502,522,824`, `fends.ts` (`consumes`), `refreshBody` (`:216`) | step 25 |
| **a mixin on `Creature`** | it changes no walk: a body lives where it lived | none | n/a |

**Clock jumps with a logged-in body** (requirements § Collisions). 126 wire files and 21 e2e specs jump the clock.
From empty, a body reaches *need to go now* in roughly ten game hours and the limit about eighteen later (D5), so a
single blocking jump (capped at a day, `TestHarnessApi.BLOCKING_JUMP_CAP_S`) cannot reach the limit; chained jumps
can. What each meets:

- **The cue** arrives as extra `self.body` lines after a jump. A drive that asserts a whole transcript slice after a
  jump can see it.
- **The limit** soils the underlayer and the floor and feeds `filth`.
- **Mitigation, in the tool the long drives already call:** `TestHooks.nourishCharacter`
  (`packages/server/src/backend/TestHooks.ts:992`) calls `emptyUnseen()` ("as anyone living through those days
  would"), so `nourish`, `nourishCast` and `advanceLiving` keep their meaning. 23 files call `nourish` directly and 12
  more through `advanceLiving` / `toWarmSeason`.
- **Drive touch at W2** (each run once, fresh world, with the build's change): `cleanliness`, `mind.dirty`,
  `sleep.dirty`, `organism-sleep.dirty`, `one-clock`, `cast-in-winter`. These assert floors, garments, the mind's
  recovery, a night, the rates and a body left out. Each gets a `nourish` before its long jump or a note in the drive
  record saying why it needs none.
- **Note only** (jump, no body assertion; the soak lane sees them after merge): the remaining files in the survey's
  list (`floor`, `money-sweep`, `harbors`, `rubber`, `river-*`, `underwater`, `load-on-use`, `maritime-space`,
  `documents-path-identity`, `paths.soak`, …) and the 21 e2e specs. The planner did not verify per file that a session
  is open across the jump; the build greps `Session.open` beside each jump for the six above only.
- **NPCs in a jump.** A jump runs no brain, so an on-stage NPC cannot take its restroom task during one. Between jumps
  the beat runs and `fends` answers. A soak that steps a day at a time can still walk an on-stage cast to the limit;
  `nourishCast` empties them. Recorded for the soak lane, not solved by a rule (a rule that NPCs never reach the limit
  would be a product decision).

P28 (what else produces the state): *dehydrated to death* is produced by basal drain, sweat, a condition's drain and
now a diuretic's draw; #364's fix changes how the dwell accrues for all four (D13). *Soiled floor* gains two
producers (`here`, the limit) and an animal body; pests, the smell and `sweep` read the band and need no change.
*Filthy* (`isFilthy`) gains the limit as a producer; `mind`'s `filth` feed reads it unchanged.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** The fill is metabolism's own slice. The urge is `FeltLadder`. The species habit is
  `SleepMixin`'s shape. Waste on a surface is `soil`. Waste in a vessel is bulk. The drain is the supply citation
  reversed (`waterSource` → `wasteSink`, `WaterSupply` → `WasteSink`). The stall is the booth. The drop-in is the
  dorm's door. The NPC task is `fends`. The reclaimer is `ManaPowered`. The gate is `ratchet()`.
- **C2 — unifying, or a head.** *Replaces:* the booth chassis (deleted from tpa in W4); the toilet-as-prose (row
  changed, test deleted in W3); `WaterFixture`'s private supply resolution (moved, not copied, in W3). **Survivor:**
  `DormDoor` / `DormWarren` in test-fixtures stay beside `DropInDoor` / `DropInWarren`. They are a leased holding with
  a persisted programme; a drop-in keeps nothing and has one room. No retirement is planned (C5). *The family a piece
  joins:* reserves (`satiation`, `hydration`, `sleep`, `equanimity`) are one map; the bladder and bowel are **not**
  reserves (D1). `waterOf` / `powerOf` / `wasteOf` are three reads of one inherit walk on one record, which is the
  shipped family shape on one Api, not three Apis.
- **C3 — generic names.** `DropInRoom`, `Supplied`, `Booth` are the generic ones. `Booth` is what the object is
  (requirements: "the booth's pattern"). `Supplied` says "on its premises' supply". `DropInRoom` exists only to answer
  `premisesPath()` with its host's; if the build finds `MintedZone` can carry that answer, the class goes.
- **C4 — look-alikes after this build.** `WaterSupply` and `WasteSink` (intended: the same pipe, two directions, one
  folder). `HoldingWarren` and `DropInWarren` (intended, C5). `manure` and `feces` dirt rows (intended: requirements
  name both; an animal deposits `manure`, a person `feces`).
- **C5 — deliberate divergence.** The byre's head × days accrual stays: its animals are a filed herd book, not bodies,
  so there is nothing to reconcile. The ledger's "generalize from byre to any animal body" is met by every animal
  BODY depositing through the same `soil` writer, not by converting the book. The drop-in does not reuse
  `HoldingWarren` (residence pack; persisted programme, lease, parcel join).
- **C6 — fault lines** for api-normalization-slate Part 8: `ParcelApi.waterOf` / `powerOf` / `wasteOf` could be one
  `citationOf(path, utility)`; `NPC.answerFor` is a growing switch over needs; `TestHooks.nourishCharacter` is turning
  into "reset a body".

## Plan-level decisions

- **D1 — The stocks are fields in physical units, not reserves.** `bladderL`, `bowelKg`, `bowelWaterL` on
  `EliminationMixin`. A reserve would appear in every reserve reader (`getReserves`, staging by key, reserve
  displays), would inherit floor-effect cascades, and the old *never* was written against "a tracked reserve".
  Capacity scales with mass (`× mass / 70`): bladder 0.5 L, bowel 0.4 kg at the reference mass. Stocks clamp at
  capacity.
- **D2 — The fill, derived, with no second clock.** In `Elimination`'s overrides, per slice:
  - *bladder* += the kidney's share of the basal hydration drain (points ÷ 120 = liters; the share falls as hydration
    falls under the shipped thirsty line, 30 %), **plus** the water absorbed this slice that the full hydration reserve
    could not hold (measured around `super.absorbDigestion`: the water pool's fall minus the reserve's rise), **plus**
    a diuretic's draw: grams of alcohol and the caffeine pool absorbed this slice × a liters-per-unit constant, taken
    out of `hydration` and put in the bladder (conservation). Sweat spends hydration elsewhere
    (`ThermalRegulation`), so a sweating body sits lower and spills less: *sweat more, go less* falls out. Asleep, the
    kidney's share is halved (so a night lands in *could*).
  - *bowel*: D3.
  - Constants are `AppSettings` dials under `body.relief.*` (tier B, `settings/body/body.yaml`), read with the file's
    own `dial()`. A unit test pins the requirement: a body on three meals and 1.8 L a game day goes about twice in
    8.5 game hours, and two pints of beer bring the first cue sooner than the same water.
  - `caffeine` gains a `NUTRIENT_ROUTING` entry with `reserve: null` so its pool drains and can be read.
- **D3 — Fiber is the remainder of the mass.** `Elimination` overrides `routeIntake`: after `super`, residue kg =
  ingested kg − Σ `BlendLabel.amountsOf(payload, material, kg)` over `water · carb · sugar · fat · protein` (mg →
  kg), floored at zero, added to `gutTransitKg`. Each slice moves the share of `gutTransitKg` that the stomach
  emptied (the fall of `solidVolume + liquidVolume` across `super.absorbDigestion`) into `bowelKg`. `vomit()` clears
  the transit. A row with no `nutrientAmounts` yields no residue (a read that finds nothing skips, P3); the wave
  counts those rows and records the number.
- **D4 — Who produces: composition, and one switch.** `WasteMixin` is composed by `Animal` (so `Person`,
  `Domesticate`, `AquaticAnimal`), not by `Fauna` (so not `Insect`), `Spirit`, `ConstructedPerson`, `Plant` or
  `Fungus`. A fish's deposit meets a floor that takes no soil. The whole-game switch is one `AppSettings` key read in
  `producesWaste()` **[GAP 9: the key's name and form]**.
- **D5 — Bands, the cue, the limit.** `urgeBand()` reads each stock's fill: `could` at 40 %, `need` at 70 %, `now` at
  90 % (dials). `ExertingMixin` gains `_urgeLadder = new FeltLadder(URGE_BANDS, 'could')` and the three cue lines;
  `bodyWords()` adds *restroom* when the band is not `none`. The limit is a **dwell**: `urgentDwellS` accrues slice
  seconds while the band is `now` and resets when it is not; at `body.relief.holdH` (18 game hours: "most of a game
  day") `loseControl()` fires once from `onMetabolismReconciled`. A dwell rides the slices, so linkdead, out of
  story, held still and the fallow part of an absence add nothing; inside a night (`_inNight`) it does not accrue and
  the wake is swallowed, as `harm` is.
- **D6 — One act, three sinks, decided on the body.** `excretionPlanFor({ where, only })`:
  1. `!producesWaste()` → `does-not`. Nothing due (each stock under `body.relief.duePct`) → `not-due`.
  2. `where: 'here'` → the floor (or ground) under the body.
  3. `where: vessel` → that pour target. Bowel goes into it only when it takes solids **[GAP 10d: the rule]**;
     otherwise the bladder's share alone, and the bowel stays due. Full → `vessel-full`.
  4. bare → a `Toilet` in the body's own container (the room you stand in, or the stall you are in). None → the
     place's answer worded as `elsewhere` / `none-here` / `no-toilet` **[GAP 10a: which line when]**.
  The plan is an `ActPlan` of a few game seconds on the shipped engagement, so it can be interrupted by the shipped
  abort. `excrete` builds one `WasteLoad` and hands it to the sink: `Toilet.take(load)` then `flush()`; a vessel by
  `setBulkMaterial` / `setBulkAmount` with `pathogens` on the payload (`urine` alone, else `waste`); the floor by
  `soil(URINE | FECES, load, self, '', carrying)`. Every sink ends with `soilBodyPart(hand, FECES | URINE, small, self,
  'outer', carrying)` on each hand site. A vessel is never asked what it is (P11).
- **D7 — The urine line.** `ExcretionDone.urine` is set when `bladderL` was emptied: `dark` under the shipped thirsty
  line (hydration < 30 %), else `pale` / `yellow` **[GAP 14: where pale ends]**. Sent to self only.
- **D8 — A gut's drain leaves by the bowel.** A signature `reserve` effect may say `via: bowel`. `Vitals` applies
  every reserve effect through `drainReserveByEffect`; `Elimination`'s override adds the drained points ÷ 120 to
  `bowelWaterL`. `bowelWaterL` above a small line reads `now` and speaks the `cramp` line each time it returns after
  an `excrete`. The load's `pathogens` are the body's live `reach: infect` afflictions' `pathogenLoad`s whose row
  carries a `via: bowel` effect. `salmonella.yaml` gets the key **[GAP 7: the spelling, and which other rows]**.
- **D9 — The drain is a premises citation.** A title claim's `wasteSink: <path> | none` (parsed beside `waterSource`
  in `PackLogic`, stored on `ParcelRecord`, read by `ParcelApi.wasteOf`). `Toilet.flush()`: `premises =
  location.premisesPath()` → `ParcelApi.wasteOf` → `StuffApi.singleton` (load on use, P7) → `sink.serves(premises)`
  re-checked at the act (P29: a titleholder cannot point a drain at a sink that does not serve them) → water drawn
  through `SuppliedMixin` → `sink.takeWaste(load)`. No sink, a sink reporting a state, or no water → the bowl keeps
  the load and `ExcretionDone.flushed` is false (`wont-flush`); an unflushed bowl smells by its material's `smells`.
  `Toilet` is a pour target, so `pour <pot> into <toilet>` lands in the bowl **[GAP 10e: does a pour flush]**.
- **D10 — The sinks.** `Conduit.takeWaste` (disposal only; a supply conduit answers `serves` false) adds to
  `receivedLoad` by kind (`organic` from solids, `nutrient` from urine) and to `receivedPathogens`; `dischargeLoad()`
  returns the row's rate plus the received stock's first-order release since `receivedStampS`. The conversion from kg
  to the catalogue's load units is a water-pack dial the build sets so one household is visible in `analyze water`
  and small beside the city's 0.6/s. `Reclaimer` (`Singleton`, `ManaPowered`, a bulk slot as its backlog):
  `takeWaste` adds to the backlog; a reconcile-on-read unmakes backlog while `canDraw` pays; `sinkState()` reports
  the mana main's state when it cannot draw **[GAP 8: the price's derivation]**. `Midden.takeWaste` turns the load
  into compost (its `takeRefuse` arithmetic) and keeps `pathogens` on its payload.
- **D11 — The stall.** `Booth` (`S/platform/thing/Booth.ts`) = `LockableMixin(FixtureMixin(SealableMixin(
  ExitableVessel)))`, row-bearing, **not** a singleton (a restroom has several; `TpaBooth` becomes
  `SingletonMixin(Booth)`). Occupancy is `canEnter`: refused while a **present** agent is inside, worded by a reason
  row the row names (`occupied-stall`; tpa's row keeps its words through its own reason row). *Present* excludes a
  linkdead body and a parked one; the latch is the occupant's and reads as unlatched when no present occupant is
  inside. That is the whole of "a paused body never holds one": no event, no move of a body **[GAP 5: pause, and
  whether sharing a stall with a frozen body is the intended release]**. The inside latch needs no key; `out` from a
  latched stall unlatches first and words the row's line. Self lines come from the row's `doorWords`.
- **D12 — The restroom door and the drop-in.** One exit kind row, `/stuff/idea/exits/restroom-door` (`class:
  /generic-objects/idea/DropInDoor`, `keywords: [restroom, door]`, `warren: /stuff/idea/drop-in/restroom`); an
  author's door row `extends:` it for its sign. `DropInDoor.computeDestination()`: an authored destination →
  that place (a staged restroom: an ordinary exit of the same kind); none → `(await
  StuffApi.singleton(warren)).admit(key)` with `key` derived from the source place's premises path and the exit's
  direction, so a restart mints the same identity. `DropInWarren` = `SingletonMixin(ZoneMintingMixin(
  CirculationWarren))`; its row names the zone row, the room row and the reason row for *occupied*.
  `standUpHolding` wakes the copy zone (`zoneNaming: under-row`; `joins` chosen from `zone.md` so the copy claims no
  place in the host's graph) and clones the one room; `wireHubExit` binds the room's `out` to the door's source;
  the room's `premisesPath()` answers the host's. `DropInDoor.canTraverse` refuses while the copy has a present
  occupant. When the last occupant leaves (`Exitable.onExited` on the room), `sleepHolding` → `destroyCopy`: the next
  entrant gets a clean clone, which is "keeps nothing". `Exitable.applyExits` learns one thing: an entry with no
  `destination` is legal when its kind's class extends `DeferredDestinationExit`. A second drop-in archetype is a
  warren row, a zone row, a room row and a kind row (P25).
- **D13 — #364.** Reproduce first on a fresh world, twice: a muted, accused character and an untouched one, each kept
  logged in with no relog, `nourish` then jump, repeated across four jumps (the paths drive's shape). **Leading
  hypothesis, from the code:** the mute is not the cause (`grep` for a mute's effect in `S/lib` and `S/platform`
  finds only `Vocal.ts:166`). `reconcileCascade(elapsedSec)` adds the **whole reconcile gap** to a floored reserve's
  neglect record (`Metabolic.ts:1474`), not the time spent at the floor, and it clears the record only when a
  reconcile happens to see the reserve at or above 15 %. A `nourish` followed at once by a jump is never seen (the
  next reconcile is batched under 60 game seconds), so each jump adds its full length to the same record; 61 hours
  arrive in four jumps. Carol is the one cast member who never relogged (a login runs `settleTheFloor` →
  `clearNeglectDwell`). **Fix:** accrue the dwell per slice, only for slices that end at the floor, and relieve the
  record in the slice the reserve passes the clear line. If the reproduction shows the mute matters after all, the
  wave stops and re-plans in place.
- **D14 — #317.** (a) `thermalMultiplier()` applies Q10 to an ectotherm at any core, and to an endotherm only below
  the species band's hypothermic line (`getVitalBand('coreTemperature').survivableMin` plus the shipped onset
  margin; the build reads `ThermalRegulation`'s cascade lines and uses the same one). `strategy()`
  (`ThermalRegulation.ts:1585`) is the read. (b) The shiver spend: write the failing unit test first (a body at
  269.5 K, one 8-hour `reconcileThermalRegulation`, assert satiation fell by at least `shiverW × t ×
  shiverPctPerJ`), then follow the debit from `regSegment`'s `sat` to `regApplyState`. The price (`:938`) is stated
  and stays.
- **D15 — The place's answer.** Authored `restroom:` on a place row or any zone row above it: `none`, or
  `{ elsewhere: "<the sentence or phrase the place says>" }` **[GAP 10f: key spellings]**. `Location.restroomAnswer()`:
  an exit of the restroom-door kind here → `door`; else the place's own field; else `getZone().lookupField
  ('restroom')`. For `none` it continues with `lookupAncestorField` for the first `elsewhere` above (the city's
  convenience): references are followed upward, never searched (P7). Nothing inherited and no door → `unanswered`.
- **D16 — The place check.** `lint:restrooms` (`scripts/check-restrooms.ts`), on `templateRows()` + `effectiveRow()`:
  a place row (`LOCATION_ROOTS`) is *indoor* when its effective class roofs by default (`Room`, `Hall`,
  `PersistentRoom`, …) or its effective row declares a `roof:` other than `none`; it is *answered* when an `exits:`
  entry's kind reaches `restroom-door` by `extends:`, or its effective row has `restroom:`, or a zone row on
  `zoneOf(path)`'s ancestor walk has it. `UNANSWERED_CEILING` is an in-file constant set to the census at the end of
  W5, through `ratchet()`. The header says what the gate protects and that the next content build drives it to zero.
- **D17 — NPCs and animals.** `fends` gains `relief` as a fifth `Discomfort`: wanted at `need`, pressing at `now`.
  `answerFor('relief')` reads `restroomAnswer()` of the place the NPC is in; a `door` or an authored restroom place is
  the errand's target, the shipped `goToAnswer` teleport takes it there, it `excrete`s at the toilet, washes at a
  basin in reach (`Hygiene.washHands`), and `returnFromFending()` brings it back, with the two approved lines
  **[GAP 12: the line for a post that is not a bar]**. No answer → it holds, like anyone. An animal (`holdsIt()`
  false) deposits when a stock is due: `MANURE` on the floor it stands on, and on ground that carries soil,
  `addOrganicMatter` (`S/lib/husbandry/Soil.ts:547`); no line (none is approved).
- **D18 — The lounge.** A new kept room, `/world/lounge/place/restroom` (`class: /platform/place/PersistentRoom`, so
  its floor, stalls and bowls keep their state), one cell below the host. `LoungeWarren.wireHostFixtures` adds the
  `down` / `up` pair beside the bar's way (the host-only fixture pattern; satellites reach it through the host).
  Props: stalls (rows extending a generic-objects `stall` kind, each with a toilet), basins, and the reclaimer
  **[GAP 2: how many stalls and basins, whether the reclaimer is seen, the room's words]**. The pack's title claim
  gains `wasteSink: /world/lounge/thing/reclaimer`; the reclaimer's `mainsRef` is the shipped
  `/world/lounge/thing/mana-main`. The `lounge` and `bar` rows answer `restroom: { elsewhere: … }`. ⛔ Nothing tidies
  it **[GAP 1]**.

## ⭐⭐ Host placement

| piece | host | what composing it claims | share that answers yes |
|---|---|---|---|
| `EliminationMixin` | `Creature` | every body has a bladder and a bowel | every living body of an `Animal`-class species: all players, all Cast and Extras, kept animals, beasts, livestock bodies. No: shades, constructed people, corpses (3 body kinds of roughly a dozen). Not `Character` (animals go too), not `Avatar` (P13). **Flag F1** |
| `WasteMixin` | `Animal` (species) | every animal kind produces waste | all rows of `Animal`, `Person`, `Domesticate`, `AquaticAnimal`; a fish answers yes and its deposit goes nowhere in water. **Flag F2** |
| `holdsIt()` | `Elimination`, overridden on `Character` | a person holds, an animal does not | n/a: a rule, both answers used |
| `receivedLoad` + two | `Conduit` | every conduit can receive waste | **only disposal conduits** (one shipped row, `city-outfall`; every other `Conduit` row is supply). The class already hosts `dischargeLoadPerSecond` and `dischargeKind` on the same terms. **Flag F3** |
| `carried` | `SoilableMixin` | any soilable surface can carry a live load | empty until an infected deposit lands; the `stains` precedent. Authored-data carve-out does not apply (it is state): **Flag F4** |
| `restroom` (authored) | `Location`, zone | a place says where you go | authored data: most rows inherit; the carve-out applies |
| `restroomAnswer()`, `premisesPath()` | `Location` | every place can answer both | every place answers `premisesPath()` truly; outdoors `restroomAnswer()` is not asked by the gate and reads `unanswered` or an inherited district answer. **Flag F5** |
| `wasteSink` | `ParcelRecord` | a premises cites its drain | as `waterSource`: inherited by most claims |
| `SuppliedMixin` | `WaterFixture`, `Toilet` | the fixture draws from its premises | all of both |
| `LockableMixin` on `Booth` | every booth, the TPA's included | a booth can be latched from inside | the stall rows yes; the TPA booth gains a latch its doc comment says it does not want (`TpaBooth.ts:35`). If the owner wants it latch-free, `Stall` becomes `LockableMixin(Booth)` in generic-objects. **Flag F6** |
| `Toilet` | its rows | n/a | all |
| `relief` Discomfort | `NPC` | every NPC body can need to go | those of an `Animal`-class species; `producesWaste()` false returns no discomfort |
| `'need'` wake | any sleeper | the urge wakes whoever sleeps and holds | persons; an animal never reaches `now` asleep (it goes when due) |

No guard re-narrows a host. `producesWaste()` is the species capability read, the shape `doesSleep()` has.

## Convention conformance

- **`props:` / `cast:`** for every new placement (stalls, toilets, basins, the reclaimer); no `container:`.
- **Locations, not rooms**; the restroom level is a `PersistentRoom` by class (persistence chosen per content, P6).
- **Namespaces.** Kernel classes under `S/platform/thing` and `S/lib/{metabolism,species,supply}`; generic-objects'
  classes under its root (`/generic-objects/idea/DropInDoor`, `/generic-objects/idea/DropInWarren`,
  `/generic-objects/place/DropInRoom`) with rows in the commons (`/stuff/idea/exits`, `/stuff/idea/drop-in`,
  `/stuff/thing/fixture`, `/stuff/thing/vessel`, `/stuff/place/room`); arcana's `Reclaimer` at
  `/system/arcana/thing/Reclaimer`; dirt rows in `C/platform/content/dirt/`; bulk rows in
  `C/base-library/content/stuff/idea/material/bulk/`.
- **Module scope declares**; no new module category, no free helper, no new `eslint-disable`.
- **Imports.** Packs import the kernel by package specifier. generic-objects does not import the water pack or
  arcana; the lounge's `package.json` already depends on arcana and needs nothing of the water pack.
- **Verbs on objects**: `body.excrete`, `toilet.flush`, `sink.takeWaste`, `location.restroomAnswer`.
- **P3** every failure is a reason row, a recorded skip (a food row with no amounts; a floor that takes no soil) or a
  typed throw (`takeWaste` on a sink that does not serve the premises is a programmer's error, checked first).
  ⚠ `Hygiene.soilFrom`'s silent no-op is not used for `here`: the body reaches the floor itself and, where there is
  none, the plan answers a refusal the build words from the shipped lines or records as a gap.
- **P4** `WasteSink` is the kernel protocol between generic-objects, water and arcana. **P5** above. **P6** above.
  **P7** the sink, the warren and the supply load by `StuffApi.singleton` on an authored path; no boot entry.
- **P18 / P20** no value moves off a row. **P22** no shim: the toilet row changes class and `content` is `keep`, so
  the MR notes a content reset at deploy. **P23** n/a. **P24** no write to an unloaded record; `Conduit` and
  `Reclaimer` write their own fields. **P25** no code table: sinks, doors, warrens and answers are rows. **P26** the
  booth move is one class file; the citer census is `grep -rn "TpaBooth\|BoothChassis"` plus the tests that build
  `tpa/src/thing` paths from pieces (W4 lists them before moving). **P27** n/a. **P30** nothing is per connection.
  **P31** no field names a person. **P32** in memory only: the ladders' last band (first note after a restart is
  silent, the shipped rule), a booth's arrival timers (shipped), the drop-in's live copy (re-minted clean, which the
  requirements ask for). **P33** no private record.
- **Gates this build must pass:** `lint:family` whole, with attention to `lint:instanceable`, `lint:module-scope`,
  `lint:imports`, `lint:mixin-names` (`Mixins.Elimination`, `Mixins.Waste`, `Mixins.Supplied`), `lint:mixin-clusters`
  (`Soilable`, `Vitals`, `Location` each gain members), `lint:object-verbs`, `lint:lib-statics`, `lint:one-word`,
  `lint:command-views`, `lint:folders` (`platform/thing` and `reasons/` counts), `lint:row-repeats`, `lint:schema`,
  `lint:locations`, `lint:reachability`, `lint:data-ideas`, `lint:boundary-roles`, `lint:counters`, and the new
  `lint:restrooms`. A ceiling that would rise gets a caller audit, never `@internal`.

## Waves

Each wave ends green on `pnpm test:near`, the touched packs' vitest and `lint:family`, at one commit.

- **W0 — the two bugs.** D13, D14. Files: `S/lib/metabolism/Metabolic.ts`, `S/lib/thermal/ThermalRegulation.ts`,
  new tests beside them. Acceptance: the fresh-world reproduction of #364 fails before and passes after; the
  shivering body spends more satiation than the warm one over eight hours in a unit test. Commit
  `fix(metabolism): the neglect dwell counts floor time; Q10 only below a hypothermic core (#364 #317)`.
- **W1 — the body fills.** N1 (fill, bands, fields, setters, the night, `emptyUnseen`), N2, D1-D5 without the
  limit's effects, the caffeine route, `BodyState.relief`, the cue, the mind feed (`MIND_FEEDS`, `Animal`'s
  initializer, `hominid.yaml`, `mindThrottle` **[GAP 6: the two numbers]**), `NPC.refreshBody`, the test hook,
  `Mixins` constants, dials. A `prune` food material row with `nutrientAmounts` (no prune row exists in any pack;
  step 31 eats one), beside the dried fruit the build finds in the food materials. The dirt rows and bulk rows **[GAP 10g: their adjectives and smell words]**. Acceptance:
  the rate test, the diuretic test, the fiber test (bread and prunes against milk of the same mass), the night test
  (a night from empty lands in `could`), a shade stays at zero. ⚠ The limit does not fire yet (`loseControl` is W2),
  so this commit cannot soil anything.
- **W2 — `relieve`, the floor, a vessel, the limit, the loop through hands.** The view, the controller, the reason
  rows, D6 for `here` and `in`, D7, `loseControl`, the `'need'` wake, `Soilable.carried`, `Hygiene.handInoculum`,
  `kitInoculum` and treatment, D8 with `Vitals.drainReserveByEffect`, the chamber pot and cup rows, `Midden` as a
  sink. The six census drives. Acceptance: unit tests for each refusal and each sink; drive steps 1, 10-13, 20, 21,
  30-34 pass on a dev world.
- **W3 — the water closet and the drain.** N3, N4, N5, D9, D10's `Conduit`, `wasteSink` end to end
  (`PackLogic`, `ParcelRegistry`, `ParcelRecord`, `ParcelApi.wasteOf`), `Location.premisesPath()`, the toilet row,
  the archetype test rewritten to assert what the toilet now does, the three *nevers* reworded, the Terminus title
  claims that get `wasteSink: …/city-outfall` (the homes' and the café's extents). Acceptance: steps 23, 24, 35's
  sewer half; `WaterFixture`'s tests untouched and green.
- **W4 — the stall.** N6, D11; tpa's chassis deleted; reason rows; the generic-objects `stall` kind row. Acceptance:
  `tpa-booth.integration.test.ts` green with only its imports changed; a latched stall refuses a second entrant and
  admits one when its occupant is linkdead; `eternal-city.dirty` re-run once.
- **W5 — the door, the drop-in, the answers, the gate.** N7, D12, D15, D16; `applyExits`; the Terminus café's door,
  the shop's `none`, the public convenience **[GAP 10h: its name and where it stands]**; `lint:restrooms` with its
  ceiling. Acceptance: steps 14, 15, 17, 18, 19.
- **W6 — the reclaimer and the lounge.** N8, D18. Acceptance: steps 3-9.
- **W7 — NPCs and animals.** D17. Acceptance: steps 25, 26; Dave's two lines.
- **W8 — the drive, the walk, the docs.** `packages/wire/tests/sanitation.dirty.wire.test.ts` (36 steps),
  `sanitation.soak.dirty.wire.test.ts`, `e2e/tests/sanitation-walk.spec.ts`, help topics for `relieve`, a new
  `docs/subsystems/sanitation.md` plus the edits to `metabolism.md`, `mind.md`, `cleanliness.md`, `water-supply.md`,
  `watershed.md`, `furnishing.md`, `boundary.md`, `zone.md`, `behavior.md`, `sleep.md` (index lines in `CLAUDE.md`
  are the sweep's). The watch-mode mark **[GAP 4]**. Then the one full `pnpm test` at code-complete.

W0 is independent. W1 → W2 → W3 are a chain. W4 and W5 depend on W3 (a stall and a drop-in each hold a toilet) but
not on each other. W6 needs W3 and W4. W7 needs W5. Each lands by itself: after W2 a body can always go (floor,
vessel); every later wave adds a sink.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `relieve` | `bulk/relieve.yaml` | `EliminationMixin.commandContributions.self` (merged with `MetabolicMixin`'s; a binder test types the verb, never instantiates the controller) | reason rows | reasons word on use | `where` optional; `in` needs a pour target; no required arg without a default |
| the urge | n/a | `ExertingMixin.noteBodyState` | dials seeded in `settings/body/body.yaml` | on reconcile | n/a |
| a toilet | bare `relieve` | the toilet in the body's container | `toilet.yaml` → `class: /platform/thing/Toilet`; the premises' `wasteSink` claim | sink and supply by `StuffApi.singleton` at flush | n/a |
| a stall | `go stall`, `lock stall` | the booth's entry exit (`go`'s `~reachable:[class.ExitableVessel]` scope); `LockableMixin` | `stall` kind row + `props:` | staged with its room | `lock`'s shipped validators |
| a restroom door | `go restroom` | the exit's keywords from the kind row | an `exits:` entry naming the kind | the warren on first traverse | n/a |
| the drop-in | (the door) | `DropInDoor.computeDestination` | warren row, zone row, room row | `admit(key)` | n/a |
| the answer | `relieve` (refusal wording) | `Location.restroomAnswer()` | `restroom:` on a place or zone row, declared in `fieldMeta` | zone lookup | n/a |
| the reclaimer | (the flush) | `wasteSink` claim | `reclaimer.yaml`, `mainsRef` | `StuffApi.singleton` at flush | n/a |
| the NPC task | n/a | `fends` on `person.yaml` (shipped) | none new | the beat | n/a |
| the mind feed | n/a | `mind:` on `hominid.yaml`; `Animal`'s initializer | `MIND_FEEDS` | species on use | n/a |
| the gut's route | n/a | `via: bowel` on a condition row | `salmonella.yaml` | the condition on affliction | n/a |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| the urge in words; alcohol sooner | W1 |
| the lounge stall that locks; nobody perceives more than a door and a flush | W4, W6 |
| a café's restroom door, a room of one, a second player waits | W5 |
| a shop with none says where | W5 |
| every indoor place has an answer | W5 (the gate and its ceiling; zero is the next content build's, per the requirements) |
| hands dirty after, clean after `wash` | W2 |
| with nowhere to go you can still go; it shows and smells | W2 |
| the limit, once, plainly | W2 |
| the urge wakes a sleeper; a night's worth at most | W1, W2 |
| the lounge's toilets stop flushing without mana | W6 |
| a Terminus house's toilet shows downstream | W3 |
| Dave steps away and washes up | W7 |
| an animal soils the floor | W7 |
| a shade never needs to go | W1 |
| a muted, accused character does not die of thirst | W0 |
| a shivering body burns more | W0 |
| a pressing need slows steadying | W1 |
| roughage against milk | W1 |
| the urine line | W2 |
| salmonella is diarrhea; an unwashed cook passes it on | W2 |
| everything survives a restart | W3, W4, W5, W6 (step 36) |

Unmapped: **the soak drive's first step** (Steward's rounds keep the restroom short of *filthy*) has nothing to run
against [GAP 1]; **the watch-mode mark** [GAP 4].

## Test & gate strategy

**Unit** (beside the source): the fill arithmetic and the session rate; the diuretic; fiber; the night; every
`excretionPlanFor` branch; the limit's dwell and its freezes (linkdead, out of story, `_inNight`); `carried` cleared
by a wash; `handInoculum` through `kitInoculum`; `drainReserveByEffect`; `Toilet.flush` against a fake `WasteSink`
and a fake supply; `Conduit.takeWaste` and the release arithmetic (the game week of a household's use against the
river's decay is proved here, by arithmetic); `Reclaimer` paying and backing up; `Booth` occupancy with an absent
occupant; `DropInWarren` mint, occupied, restage; `restroomAnswer` over a zone chain; the gate's own fixtures (a row
with no answer fails, `none` passes); #364 and #317. Every test touching the wired runtime imports `test-bootstrap`.

**Blocking drive** (`sanitation.dirty.wire.test.ts`; each checkpoint is made to fail once before it is trusted, B2):

| step | pace | staged by |
|---|---|---|
| 1 | instant | n/a |
| 2 | short | `advanceWorldClock('1h')`; a second character on water for the comparison |
| 3-7 | instant | player verbs; `stage(body, 'setBladderL', …)` only to make the need due for 4 |
| 8 | instant | read the reclaimer's backlog and the mana main's τ through `stage` getters |
| 9 | instant | `stage` the mana main's charge to zero, then back |
| 10-12 | instant | player verbs after a staged need |
| 13 | staged | `stage(body, 'setUrgentDwellS', hold − 60)` then one short advance: the limit is never waited for |
| 14-15, 17 | instant | player verbs in the Terminus fixtures |
| 16, 24 | instant | read `city-outfall`'s received load; `analyze water` downstream |
| 18 | instant | `testharness soil` on the drop-in's floor, leave, re-enter |
| 19 | instant | run `lint:restrooms` against a fixture row and the tree |
| 20 | short | `stage` a need just under `now`, `sleep`, advance |
| 21 | short | close the session, advance a night and more, reopen |
| 22 | instant | close the session of a character in a latched stall (the shipped drop), then a second character enters **[GAP 5]** |
| 23 | instant | player verbs |
| 25 | short | `stage` Dave's need, wait a beat (`realMsFor`) |
| 26 | short | `stage` an animal's stock due indoors and outdoors |
| 27 | instant | `testharness species` to a shade |
| 28 | instant | a mute and an open case by the paths drive's own steps; `nourish`; four chained jumps |
| 29 | short | `testharness air-pin` cold on one of two bodies; an 8-hour advance |
| 30 | short | `testharness mind` to the same level on a body at `now` and one relieved; a shade beside them |
| 31 | instant | `eat`/`drink` then advance through digestion (the advance is the step's only clock use) |
| 32 | instant | `testharness pool` hydration low for the second read |
| 33 | short | `testharness afflict` salmonella with its incubation staged past |
| 34-35 | instant | `serve` unwashed, then washed; read the drink's, the floor's and the conduit's loads |
| 36 | instant | `restartWorld()` |

No blocking step is a span. **Soak drive** (`sanitation.soak.dirty.wire.test.ts`, the soak lane, after merge): the
session-rate span and the outfall's week; the lounge week is blocked on GAP 1. **Browser walk**
(`e2e/tests/sanitation-walk.spec.ts`, once, at code-complete): the `BODY` row's word, the stall, the drop-in, the
refusal with the two backticked commands rendering as written.

`pnpm test` runs at code-complete and at `/finalize` only.

## Risks & opens

- **The lounge commons may refuse dirt.** lounge-slate § *Cleanup* says the cushions keep none; the build reads
  `S/world/lounge/__tests__/lounge-floors.test.ts` and the `Lounge` floor before step 12 is written against the
  lounge. If the floor takes no soil, step 12 runs where one does, and that is recorded.
- **Pilot.** The lounge's dog is a `KeptAnimal` of an `Animal`-class species: after W7 it soils the lounge where it
  stands. That follows from the requirements; nothing in this plan stops it.
- **The offline conduit adapter** (`WatercourseCatalogue.ts:2378`) reads rows, so a received load is invisible while
  the outfall is not loaded. Steps 16 and 24 load it by flushing. If `analyze water` reads through the adapter, W3
  loads the conduit on the read's path rather than adding state to rows.
- **The non-cardinal rule** (`Location.ts:133`) runs when an exit is added; a destination-less door has no far zone to
  compare. W5 teaches the rule that a deferred destination is checked at mint.
- **`out` from a staged restroom in the same zone** needs an exit the bare `out` verb finds. The build checks whether
  `out` matches a keyword or only the direction before authoring the lounge's and the fixtures' staged rooms.
- **`commandContributions` is static**, so the app switch cannot withdraw the verb unless the affordance layer has a
  conditional form. The build reads `command-routing.md § affordance`; if there is none, "off" refuses (GAP 9 covers
  the wording).
- **The underlayer's site.** The plan soils the innermost layer at the part the `waist` slot covers, falling back to
  `trunkSite()`. If the biped plan maps `waist` to no part, the trunk it is, and the wave says so.
- **Load units.** The catalogue's load is dimensionless; D10's conversion is a dial the build calibrates against the
  authored 0.6/s. A number that makes one household swamp or vanish is a tuning miss, not a design one.
- **Bread counts its own water as fiber** (its row lists no `water` amount), so its remainder is 41 %. The fiber test
  asserts the order (bread and prunes above milk), not a magnitude.
- **A dirty hand and a wound.** The requirements name it; no drive step asks it. It is built and unit-tested in W2.
- **The reproduction of #364 may clear the hypothesis.** Then W0's #364 half stops and re-plans; #317 lands alone.
- Stop and ask, do not guess: any line not in the transcript; any name a player or author reads.

## Deferred seams

- The privy, cesspit, seepage and night soil: `WasteSink` is the attach point →
  [sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) §§ 1, 3.
- A sewer's pathogens reaching drawn water: `Conduit.receivedPathogens` is stored and not yet read downstream →
  [disease-slate](../slates/engine/disease-slate.md).
- Urinalysis: `urine` is a bulk material with a payload → the medical and pharma slates.
- Litter and housetraining: `holdsIt()` is the override → [pets.md](../subsystems/pets.md)'s next build.
- Other drop-in rooms: a warren row each → [bathroom-slate](../slates/world/bathroom-slate.md) § *The drop-in room*.
- The pause: `Booth`'s *present* test is the one place to change →
  [absent-body-slate](../slates/engine/absent-body-slate.md).
- A queue for a stall: none.

## Critical files

Read first, in this order:

1. `docs/requirements/sanitation-requirements.md` (all of it, as amended).
2. `packages/server/src/mud/lib/metabolism/Metabolic.ts` (`:583-935`, `:1108-1300`, `:1447-1500`, `:1700-1790`,
   `:2131-2176`), `lib/metabolism/Eating.ts`, `lib/metabolism/BlendLabel.ts`.
3. `lib/exertion/Exerting.ts` (`:160-200`, `:405-520`), `lib/creature/FeltLadder.ts`, `lib/creature/Creature.ts`
   (`:170-260`, `:433-470`).
4. `lib/species/Sleep.ts`, `lib/species/Mind.ts`, `lib/mind/MindFeed.ts`, `lib/mind/Equanimity.ts` (`:427-460`).
5. `lib/vitals/Vitals.ts` (`:334`, `:850-872`, `:2516-2560`, `:4010-4050`), `lib/character/Character.ts`
   (`:340-470`), `lib/npc/NPC.ts` (`:86`, `:216`, `:451-670`, `:824`), `lib/behavior/fends.ts`.
6. `lib/cleanliness/Soilable.ts`, `lib/cleanliness/Hygiene.ts`, `platform/idea/api/CraftingLogic.ts` (`:1100-1180`).
7. `platform/thing/WaterFixture.ts`, `lib/supply/SupplyState.ts`, `lib/supply/Plumbed.ts`, `api/parcel.ts`,
   `lib/parcel/ParcelRecord.ts`, `platform/idea/api/PackLogic.ts` (`:540`, `:3575`), `platform/thing/Midden.ts`.
8. `packages/content/water/src/thing/Conduit.ts`, `water/src/idea/WatercourseCatalogue.ts` (`:241-300`, `:1168`,
   `:1314`, `:2378`), `test-fixtures/…/wharfside/thing/city-outfall.yaml`, `test-fixtures/pack.yaml` (`:106-210`).
9. `packages/content/tpa/src/thing/TpaBooth.ts`, `lib/boundary/ExitableVessel.ts`, `lib/spatial/Sealable.ts`.
10. `lib/boundary/DeferredDestinationExit.ts`, `lib/boundary/Exitable.ts` (`:193`, `:300-380`, `:780-900`),
    `lib/place/CirculationWarren.ts`, `lib/place/ZoneMinting.ts`, `platform/idea/zone/MintedZone.ts`,
    `test-fixtures/src/eternal/duncan-hall/idea/DormDoor.ts`, `lib/zone/Zone.ts`, `lib/place/Location.ts`.
11. `packages/content/arcana/src/lib/ManaPowered.ts`, `world/lounge/idea/LoungeWarren.ts`, the lounge pack's
    `pack.yaml` and `content/world/lounge/`.
12. `packages/server/scripts/pack-roots.ts`, `scripts/check-location-graph.ts`, `scripts/check-biome-sky.ts`.
13. `packages/wire/src/harness/world.ts`, `packages/server/src/backend/TestHooks.ts` (`:992`),
    `packages/server/src/mud/api/test-harness.ts`.

## Drive record

*(appended at build time)*
