# Header test — full pass (P13): every other mixin ≥400 lines + every *Logic ≥800 lines

Scope: 93 mixins (108 mixin files ≥400 lines, minus the 15 in the first pass; Avatar is not a mixin file) + 40 Logic singletons = **133 files**.
Host counts = non-test files calling `FooMixin(`. Branch counts are by hand (type-narrowing guards discounted); raw grep hit counts in hdr_data.json.

---

## Group 8
### StandingLogic.ts (2998 lines, logic)
1. Header: the logic singleton behind StandingApi: standing reads, the facts the law pays for, the floor's reads, and the one append-only standing ledger for three chambers.
2. Api: packages/server/src/mud/api/standing.ts
3. Misfits: presentation, ~700 lines: ledger tables and receipts written as text (`wordLine`/`columnsOf`/`tabulate`/`tropeRows`/`payRows`/`ledgerImpl` ~623–910; `drawColumnsOf`…`receiptImpl`/`awardsImpl`/`linesImpl` + words helpers ~2088–2560). Callers 5 (the standing controllers, FrontRoutes). Home: those controllers. Account resolution, ~120 lines (`accountOfIdentity`, `identitiesOf`, `actingAccount`, `holdersOfAccount`, `accountOf*`): which User an identity belongs to. Home: lib/identity/User.ts / AccountLink.ts.
4. Host-kind branches: ~0 (the hits are ledger-line `line.kind`; narrowing only at :291, :613).
5. Verdict: SPLIT — ~820 lines / 27% would move

### MagicLogic.ts (2485 lines, logic)
1. Header: the casting core. One pipeline (gates → spend → effects → provenance → credit), item discharge, and effect executors that are thin wrappers over gated Apis.
2. Api: packages/server/src/mud/api/magic.ts
3. Misfits: identification bookkeeping, ~130 lines (`decoyNameForImpl`, `identifiableSubject`, `learnClassOf`, `noteUseIdentification` ~1985–2080, the body of `execIdentify`). It writes BeliefStore records directly. Callers 3. Home: lib/identification/Identifiable.ts / lib/belief/BeliefStore.ts.
4. Host-kind branches: ~2 real out of 86. Worst MagicLogic.ts:1043–1054 `absorbWasteHeat`, which picks by endpoint kind (ThermalRegulation, then Charged, Thermal, Combustible).
5. Verdict: HEALTHY — ~130 lines / 5% would move

### TestHarnessLogic.ts (1839 lines, logic)
1. Header: test-world staging behind TestHarnessApi, all `@TestOnly`.
2. Api: packages/server/src/mud/api/test-harness.ts
3. Misfits: domain physics re-derived, ~110 lines. `stageDying` (~1130–1212) holds a recipe per crisis; home: a `stageCrisis(cause)` seam in lib/mortality. `stageWear` (~1546–1580) holds the hull and bilge trajectory; home: a stage seam on Ship beside `stageHull`/`stageBilge`. Callers 1 each.
4. Host-kind branches: 0 that select behavior (59 throw-guards and report fields).
5. Verdict: HEALTHY — ~110 lines / 6% would move

### BulkableLogic.ts (1225 lines, logic)
1. Header: moves continuous matter between slots: transfer, ingest, drip, amount parsing, closure.
2. Api: packages/server/src/mud/api/bulk.ts
3. Misfits: `loseReceiver` ~55 lines (945–1000), ceramics S13 (a vessel melts or burns under a pour); home: lib/fire/Combustible.ts + lib/mould. `tryInoculate`/`strainTagOf` ~40 lines (1035–1075), the fermentation pitch rule; home: lib/maturation/Maturing.ts. Contamination blend inside `transfer` ~50 lines (~600–650); home: lib/material/Contaminable.ts. Callers 1 each.
4. Host-kind branches: ~8. Worst BulkableLogic.ts:567–620: an isFaced/isThermal/isMould/isContaminable/isMaturing run on `toHolder`, which should be one `onPourReceived` hook.
5. Verdict: SPLIT — ~145 lines / 12% would move
Patterns: P2, P3

### WaterPlace.ts (1099 lines, mixin)
1. Header: this place IS a water. Its depth and state come from the cited water's level; support, swimming and sinking are decided per occupant.
2. Hosts: 7
3. Misfits: ship overboard, ~12 lines in `onEntered` (857–866): isVoyaging → `noteOverboard`. Callers 1. Home: an override on the ship's exit hook (Voyaging).
4. Host-kind branches: ~3. Worst WaterPlace.ts:949–956 `immerseArrival`: isBurner/isCombustible → douse, isAttired → immerse, isWet → wet, isBulkable → fill. That wants an `onImmersed` hook.
5. Verdict: HEALTHY — ~15 lines / 1% would move
Patterns: P3

### Employed.ts (980 lines, mixin)
1. Header: an actor's employment records. Pure storage and CRUD plus the derived conferral read.
2. Hosts: 1
3. Misfits: the sanitation shift tally, ~120 lines (`shiftTallies`, `keepsOnShift`/`keptAt`, `openShiftTally`, `noteShiftCleaning`, `judgeShift`, ~586–700). It reads the Commons soil band and raises soil/tidy beats. Callers 6 (EmploymentLogic ×4, Soilable ×2). Home: lib/cleanliness/Commons.ts.
4. Host-kind branches: 1. Employed.ts:872 `onWageRefused`: `isAvatarStuff(self)` → a player gets a message, an NPC walks off. That wants an override on the NPC/PlayerAvatar host.
5. Verdict: SPLIT — ~120 lines / 12% would move
Patterns: P3

### SandboxLogic.ts (881 lines, logic)
1. Header: holodeck orchestration: session lifecycle, discard and sweep, circle mint, the wire-body crossing, seeding.
2. Api: packages/server/src/mud/api/sandbox.ts
3. Misfits: none.
4. Host-kind branches: 0 (6 narrowing guards).
5. Verdict: HEALTHY — 0%

### AccessLogic.ts (865 lines, logic)
1. Header: can/canAtPath/canMutateZone, readers and privacy audiences, wizard axes, the registry pointer.
2. Api: packages/server/src/mud/api/access.ts
3. Misfits: none clear. Borderline: the readers "told" naming (`personNamed`…`toldOf`, ~520–617, ~100 lines) builds display names.
4. Host-kind branches: 0. The `holder.kind` dispatch at :227–232 is the documented owner-kind dispatch.
5. Verdict: HEALTHY — 0%

### Tangible.ts (675 lines, mixin)
1. Header: the material reference(s) for physical Stuff: a bulk material plus per-Detail overrides, and mass.
2. Hosts: 4
3. Misfits: `leaveImpression` + `provenanceOf` + `presentNameOf`, ~85 lines (76–100, 570–620): casting impressions (ceramics/mould M9). Callers 5 (Mould, Weapon, trade-carpentry Pattern/PatternStock). Home: lib/mould/Mould.ts. `getIgnitionPointK`/`getWetIgnitionPenaltyK`, ~45 lines (621–666): ignition physics. Callers 1. Home: lib/fire/Combustible.ts.
4. Host-kind branches: 3, all in the impression code. Worst Tangible.ts:572 (`isAgent` → face likeness); also :84 isChattel/isCrafted, isCredentialWallet/isAssembled.
5. Verdict: SPLIT — ~130 lines / 19% would move
Patterns: P2, P3

### Wearable.ts (624 lines, mixin)
1. Header: can be worn on a body-plan slot (the header is stale: it does not mention fit or clo).
2. Hosts: 9
3. Misfits: `alterPlanFor`, ~45 lines (456–498): the tailoring trade's alter act (mending tool rate, `tailoring.alter.baseMs`, seam allowance). Callers 2 (trade-tailoring AlterController, tailors brain). Home: trade-tailoring src/lib.
4. Host-kind branches: 0.
5. Verdict: HEALTHY — ~45 lines / 7% would move
Patterns: P2

### Display.ts (507 lines, mixin)
1. Header: a screen that shows one source to everyone who can see it; what it admits, who may drive it, the per-viewer projection.
2. Hosts: 2
3. Misfits: none (`isCarriedBy` serves the `held` pairing).
4. Host-kind branches: 0.
5. Verdict: HEALTHY — 0%

### Contacts.ts (485 lines, mixin)
1. Header: per-Avatar named lists of durable identifiers, plus your groups as a resident read.
2. Hosts: 1
3. Misfits: none. Minor: the player-vs-identity id-set logic is duplicated at :310 and :329.
4. Host-kind branches: 0.
5. Verdict: HEALTHY — 0%

### Cash.ts (456 lines, mixin)
1. Header: conserved bearer value: a money stack with sealed quantity writes and write-off on destruct.
2. Hosts: 1
3. Misfits: none. 4. Branches: 0. 5. Verdict: HEALTHY — 0%

### Dyed.ts (424 lines, mixin)
1. Header: a thing that has been through a dye bath: the application stack, the derived color, fading.
2. Hosts: 2
3. Misfits: none. 4. Branches: 0. 5. Verdict: HEALTHY — 0%

## Group 6
### ModerationLogic.ts (3301, logic)
1. Header: the realm's enforcement surface: acts, the append-only record and its reads, the conduct code, grants and reach, the subject resolver; automod and the Twitch half are named in the Api.
2. Api: packages/server/src/mud/api/moderation.ts
3. Misfits: Twitch transport `twitchIdOf/twitchProfileOf/twitchChannelOf/twitchPlan` ~100 lines (~2972–3068), 3 callers. Home: StreamLogic. `wayOut` ~75 lines (~1214–1290), a breadth-first walk over exits (routing). Home: lib/place/Traversal or LocomotionLogic.
4. Host-kind branches: ~3. Worst ModerationLogic.ts:316–337 `grantsOf` (Employed, then Organization).
5. Verdict: SPLIT (mild) — ~175 / 5%
### PersistableLogic.ts (2407, logic)
1. Header: the persistence spine: capture, materialize and compose a host's runtime state into holder_snapshots.
2. Api: packages/server/src/mud/api/persistable.ts
3. Misfits: `keyedRoomOfStructure` ~30 lines (~425–455), ship/expanse knowledge (standUpCraft, isVoyaging → watchRoom), 1 caller. Home: ExpanseLogic or a Ship placement-anchor override.
4. Host-kind branches: ~10 (placement-anchor rules by isHasInteractive/isBehaved/isWarrenMember/isAddressable/isSingleton, 215–281, 691). Worst PersistableLogic.ts:441 (a ship case inside the spine).
5. Verdict: HEALTHY — ~30 / 1%
Patterns: P3
### RecognitionLogic.ts (1431, logic)
1. Header: viewer-aware naming: recognition, disguise, belief, the rung read, tellings. Stale: says "behind RecognitionApi", which does not exist.
2. Api: none (api/recognition.ts absent)
3. Misfits: the sleep affix in `decorate` (279–297, isVitals → sleepWhere) and `decayWord` (373–380, isPostmortem), ~30 lines. Home: a status/presentation override on Vitals/Postmortem. The rung read (588–1043, ~455 lines) is cohesive.
4. Host-kind branches: ~8. Worst RecognitionLogic.ts:286.
5. Verdict: HEALTHY — ~30 / 2%
Patterns: P3
### Soilable.ts (1344, mixin)
1. Header: dirt by kind on the layer an act reached: deposits, bands, stains, wash chemistry, clean tiers.
2. Hosts: 18
3. Misfits: commons-beat machinery (`noteFoundBy`, `noteKeeperCleaned`, `takeLeftBy`→`noteTidiedBy`, `commonsPlace`, `perceivedAmong`, `raiseCommonsBeat`; ~554–600 + ~753–877, ~170 lines): sanitation norms, soil/tidy tropes, the cleaner's shift. Callers: noteFoundBy 4, hasLeftBy 4. Home: lib/cleanliness/Commons.ts (exists, 121 lines). Pathogen kill in `holdAtHeat*` (~20 lines). Home: lib/material/Contaminable.ts.
4. Host-kind branches: ~9. Worst Soilable.ts:960/967 (`isFloor` makes brushOff refuse; this wants an override on lib/ground/Floor.ts). Also isEmployed keeper checks at 716 and 808.
5. Verdict: SPLIT — ~190 / 14%
Patterns: P3
### Attired.ts (1115, mixin)
1. Header: a body with clothes on, and the reads that fall out of what it wears.
2. Hosts: 2 (Creature, Corpse)
3. Misfits: body-plan site reads `partsServing/footSites/trunkSite/leafParts` ~40 lines (callers 0/3/8/3). Home: lib/slot/BodyPlanSlots.ts. Hands `handSites/handSlots/heldThings` ~35 lines (callers 13/35/16). Home: lib/slot/Carrying.ts.
4. Host-kind branches: ~1. Worst Attired.ts:1101.
5. Verdict: SPLIT (mild) — ~75 / 7%
### Detailed.ts (1007, mixin)
1. Header: hierarchical examinable sub-parts. 2. Hosts: 10. 3. Misfits: none (stale detailRoot comment).
4. Branches: 1, Detailed.ts:727 (isIdentifiable → unidentifiedDetailRootFor). 5. HEALTHY — 0%
### Moisture.ts (930, mixin)
1. Header: the water state of matter (moisture × solute → a_w) and the acts and air that change it. 2. Hosts: 13.
3. Misfits: none. 4. Branches: 0 real. 5. HEALTHY — 0%
### Organism.ts (794, mixin)
1. Header: biological identity: species, age, lifecycle, sex.
2. Hosts: 5 (Creature, Plant, Corpse, apiculture Colony, Hive)
3. Misfits: `slaughterRefusal`/`slaughter` ~55 lines (~690–740), the ranching/butchery act on a mixin that plants and bee colonies compose. Callers 2 (trade-ranching SlaughterController) + the Livestock override. Home: trade-ranching src/agent/Livestock.ts.
4. Branches: 2 (705 isNamed, 717 isHygienic killer gets bloodied). Worst Organism.ts:717.
5. Verdict: SPLIT (small) — ~55 / 7%
Patterns: P2
### Exerting.ts (731, mixin)
1. Header: one exertion event for every producer, read into endurance, wind, lean and heat.
2. Hosts: 1 (Creature)
3. Misfits: the urge ladder `noteUrgeSaid/retellUrge/isCrampingBody/urgeBandOf` + URGE_CUE/URGE_CRAMP ~60 lines (callers Elimination.ts:958, Avatar.ts:1630). Home: lib/metabolism/Elimination.ts. `sleepinessBand` + the cue ladder ~40 lines (callers 6). Home: lib/sleep/SleepRegulation.ts.
4. Branches: 3. Worst Exerting.ts:553 (isElimination && producesWaste).
5. Verdict: SPLIT — ~110 / 15%
Patterns: P1 (urge and sleep cues ride onMetabolismReconciled → noteBodyState, though Elimination and SleepRegulation sit next door)
### Hazard.ts (612, mixin)
1. Header: a self-resolving trap. 2. Hosts: 1. 3. Misfits: none. 4. Branches: 0 real. 5. HEALTHY — 0%
### Solution.ts (499, mixin)
1. Header: a material that dissolves or holds what is dissolved. 2. Hosts: 7. 3. Misfits: none (the sugar facts are row data). 4. Branches: 0. 5. HEALTHY — 0%
### Stackable.ts (490, mixin)
1. Header: fungible stacks: one Stuff, N units, split/merge by stack identity.
2. Hosts: 19
3. Misfits: per-mixin merge vetoes in `canMergeWith` (~270–345): fired (Thermal), coats (Faced), flaws (Integrity), green state (Greenware, ceramics), Labelled, Identifiable. With the signature helpers `firedSignature/flawSignature/greenSignature/coatSignature` (~418–455) that is ~110 lines. canMergeWith has 14 callers. Home: a `stackSignature()` hook that each owning mixin overrides.
4. Branches: 6. Worst Stackable.ts:292 (isGreenware decides merging in the kernel stack).
5. Verdict: SPLIT — ~110 / 22%
Patterns: P2, P3
### Integrity.ts (457, mixin)
1. Header: how whole an article is (impact, thermal shock, ring, grade after faults). 2. Hosts: 2. 3. Misfits: none. 4. Branches: 0 real. 5. HEALTHY — 0%
### Citizen.ts (428, mixin)
1. Header: a played body is a citizen of the Compact. 2. Hosts: 1. 3. Misfits: none. 4. Branches: 0. 5. HEALTHY — 0%

## Group 1
### CraftingLogic.ts (5609, logic)
1. Header: "the craft-resolve surface: the force that mints particles". Inputs are consumed and a stamped output is cloned from a recipe.
2. Api: packages/server/src/mud/api/crafting.ts
3. Misfits:
   - Assembly ops, which preserve identity (the opposite of minting): `repairImpl`…`refireGate` ~3852–4617 (~765 lines), `salvageImpl`…`partInReachFor` ~4618–4890 (~390), `fitImpl/mintMember/salvageByJoints` ~5008–5430 (~425). Home: a new AssemblyLogic (assembly.md), with the per-piece mends on Durable/Assembled.
   - Bar glass and ice ~280 lines (543–665, 1545–1703). Home: trade-hospitality src/lib.
   - Kitchen microbiology ~320 lines (1077–1460). Home: lib/material/Contaminable.ts / Freshness.ts.
   - Doneness and edible output ~150 lines. Home: trade-cooking src/lib or lib/butchery.
   - `wash` (12 lines). Home: Soilable.
   - `leatherHardRefusal` at 4896 duplicates Greenware's.
4. Host-kind branches: ~30 of 222. Worst CraftingLogic.ts:721 (the generic input gatherer special-cases isSeasoning/isMeltable/edible); also 2711, 5154 (wood seasoning) and 4897 (ceramics).
5. Verdict: KITCHEN SINK — ~2370 / 42%
Patterns: P2, P3
### Mould.ts (1496, mixin)
1. Header: a vessel that decides the shape of what sets in it, plus the envelope (chill, wetness, Chvorinov).
2. Hosts: 3 (Mould, trade-potash IronPot, trade-dairying Hoop)
3. Misfits: metal founding (`mintRunner` ~1412–1450 + the misrun/runner arm) ~40 lines, marginal. Home: trade-smelting src/lib. Key-ward copy in castInto (~8 lines), a credential concern.
4. Branches: ~3 of 82. Worst Mould.ts:575 (isTwoPiece by isAssembled).
5. Verdict: HEALTHY — ~45 / 3%
### CmsLogic.ts (1364, logic)
1. Header: one gated CMS navigation/read/write surface over three backends, plus the save go-live split.
2. Api: packages/server/src/mud/api/cms.ts
3. Misfits: content read policy `canRead/canReadOwn/zoneIsOpen/isMark` ~50 lines (390–437). Home: AccessLogic. `validateBehaviorPaths` ~45 lines (208–250). Home: behavior/Template validation. `heldByWords` ~17 lines. Home: ParcelLogic.
4. Branches: ~3. Worst CmsLogic.ts:255 (holder-kind wording).
5. Verdict: HEALTHY — ~110 / 8%
### CelestialLogic.ts (1116, logic)
1. Header: sky queries over world time plus pure solar/lunar geometry. 2. Api: api/celestial.ts
3. Misfits: `lampDuskFactor` (263–267), a street-lamp dial, 3 callers. Home: lib/perception/PublicLighting.ts.
4. Branches: 0. 5. HEALTHY — ~5 / <1%
### CourtLogic.ts (1014, logic)
1. Header: the realm's court for moderation cases. 2. Api: api/court.ts
3. Misfits: `actWords/actNoun` ~30 lines (880–940). Home: moderation's reason rows. `courtDayMoved` ~12 lines (it republishes broadcast apps). Home: livestream.
4. Branches: ~2. Worst CourtLogic.ts:880. 5. HEALTHY — ~45 / 4%
### Bonded.ts (932, mixin)
1. Header: an animal that can be won over (bond = regard × handling), with home, waiting and following.
2. Hosts: 1 (KeptAnimal)
3. Misfits: `canEat/wouldEat/foodRefusal` ~60 lines (804–863), the generic will-it-eat decision. Callers in 3 files (OfferController, OfferEngagement, feeds brain). Home: lib/metabolism/Eating.ts.
4. Branches: 0 real. 5. HEALTHY — ~60 / 6%
### ScriptLogic.ts (803, logic)
1. Header: run/define/cancel for msh scripting. 2. Api: api/script.ts
3. Misfits: the JS eval sandbox (`mintEvalScratchImpl`, `refuseImports`, `isMethodNamedImport`, `timedOut`, `isThenable`, `compileSandboxed/runSandboxed/mintEvalScratch`) ~210 lines; it is TypeScript eval, not msh. ~7 call sites (EvalScript, EvalController, Author, execution-context, security). Home: ShellLogic or an author/eval logic.
4. Branches: 0. 5. Verdict: SPLIT — ~210 / 26%
### SleepRegulation.ts (730, mixin)
1. Header: sleep pressure on the body's own clock. 2. Hosts: 1
3. Misfits: `mayLieDown` (436–447) walks worn tack for a Line held by an agent (being led). Home: an `isLed()` on the carrying/cordage side.
4. Branches: 1. SleepRegulation.ts:442 (`instanceof Line`). 5. HEALTHY — ~15 / 2%
### Marked.ts (602, mixin)
1. Header: a thing that bears marks; read = perceive + decode. 2. Hosts: 19+
3. Misfits: the paper writing kit `handFor/passagesFor/inkInHand/spendInk/teachRecipes` ~65 lines (387–448), called only by Sheet and Book. Home: a shared paper-leaf base. `letterInPaint` ~30 lines (557–584), the painting trade. Home: Faced/Signboard.
4. Branches: ~1. Marked.ts:564 (isFaced gate for paint lettering).
5. Verdict: SPLIT — ~95 / 16%
Patterns: P2
### Improvable.ts (512, mixin)
1. Header: land is a maintained state. 2. Hosts: 2 (Tract, Turbary). 3. Misfits: `limesWith/spreadLime` ~15 lines (farming, marginal). 4. Branches: 0 (proper overrides). 5. HEALTHY — ~15 / 3%
### ManaPowered.ts (488, mixin, arcana)
1. Header: the wall socket (a device runs on mana from a cell, the mains or a caster). 2. Hosts: 3. 3. none. 4. 0 (the supply-kind branch is the header's). 5. HEALTHY — 0%
### LineFrame.ts (453, mixin)
1. Header: a river's line as a Frame with refusing defaults. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### Greenware.ts (425, mixin)
1. Header: an unfired clay body and its water. 2. Hosts: 6. 3. Misfits: none (CraftingLogic:4896 re-implements its leatherHardRefusal). 4. 0. 5. HEALTHY — 0%

## Group 3
### EmploymentLogic.ts (4959, logic)
1. Header: organizations, positions, rosters, an actor's employment, plus a Business's trading.
2. Api: packages/server/src/mud/api/employment.ts
3. Misfits: the stock sheet (`perceivedGoods/matchesCategory/goodsForImpl/stockSheetForImpl` ~1684–1800, ~125 lines), retail par stock, callers 7. Home: lib/retail/Stock.ts. `settleSale` ~55 lines (4905–4958), venue sale + tax via BankingApi.settle, callers 12. Home: BankingLogic / the retail Stock path.
4. Branches: ~6 (isBusiness vs Organization at 1190, 1238, 1312, 3334; isPublisher 916; isCoolbox 1708). Worst EmploymentLogic.ts:916 (label by publisher-vs-org; wants a host label override).
5. Verdict: HEALTHY — ~180 / 4%
Patterns: P3
### WeatherLogic.ts (1943, logic)
1. Header: a stateless, deterministic weather deviation field ("no simulation, no tick, no stored weather state").
2. Api: packages/server/src/mud/api/weather.ts
3. Misfits, all driven from the scheduled onBoundary/onStormTick:
   - `wetOccupants` ~25 lines (1360–1385). Home: Wet/Attired.
   - `findRoomFloor/freshWaterMaterial/maintainPuddle` ~60 lines (1386–1443). Home: ground Floor / Bulkable.
   - The cloud-dim stamp onto AmbientLit ~25 lines. Home: AmbientLit.
   - Storm strikes `stormRoll/runStormFanout/pickAttractor/conductivityOf/fireStrike` ~150 lines (1444–1597). Home: ElectricityLogic + LightningStrike.
4. Branches: 3. Worst WeatherLogic.ts:1368 (isAttired vs isWet picks the rain path; wants an `exposeToRain` hook).
5. Verdict: SPLIT — ~260 / 13%
Patterns: P1, P3
### Working.ts (1374, mixin, trade-mining)
1. Header: a room somebody cut, and every read a mine needs. 2. Hosts: 2. 3. none. 4. 1 (Working.ts:957 instanceof MineWarren, defensible). 5. HEALTHY — 0%
### Freshness.ts (1196, mixin)
1. Header: the spoilage gauge μ = μ_max·f_T·f_aw. Stale: says "Provision only" though trade-tanning Hide composes it. 2. Hosts: 2
3. Misfits: `ingestPayload` ~30 lines (1040–1066), the metabolism payload (which also puts an eat-payload on a Hide). Home: a Provision override / lib/metabolism. `rotAwayIfLong` ~30 lines (1162–1190) destroys rotten food into floor crumbs from inside reconcileFreshness. Home: a cleanliness/Floor hook.
4. Branches: 1 (871 isThermal, acceptable). 5. HEALTHY — ~70 / 6%
Patterns: P1
### Organization.ts (1028, mixin)
1. Header: the org chart, the same for a ministry, a shop or a newspaper. 2. Hosts: 2
3. Misfits: `stockSheetFor` (~10 lines, 1011–1018) casts this to BusinessStuff. Callers 3. Home: BusinessMixin.
4. Branches: 0. 5. HEALTHY — ~10 / 1%
### Comminuting.ts (955, mixin)
1. Header: reduce matter, then separate it into product and residue. 2. Hosts: 1 (trade-milling GristMill); the stamp mill that justified the kernel placement does not exist.
3. Misfits: the lead-dust dose (~10 lines, 668–672 + 905–913), painter's colic. Placement: by the kernel test the whole mixin belongs in trade-milling/src/lib.
4. Branches: 0. 5. HEALTHY — ~10 / 1% (or 100% if it moves to the pack)
Patterns: P2
### Fractionating.ts (869, mixin)
1. Header: an interior that yields ordered fractions under a schedule. 2. Hosts: 3. 3. none. 4. 0. 5. HEALTHY — 0%
### ThermalDose.ts (745, mixin)
1. Header: cooking dose as an F-value integral. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### Butcherable.ts (593, mixin)
1. Header: a dead body that keeps a ledger of what is still on it. 2. Hosts: 1 (Corpse)
3. Misfits: `PELT_FLAW + flawThePelt + dayFractionAt` ~60 lines (479–565), tanning-trade pelt grading. Home: a hook on trade-tanning Hide.
4. Branches: 0. 5. Verdict: SPLIT — ~60 / 10%
Patterns: P2
### Persistable.ts (547, mixin)
1. Header: the persistence-spine host capability. 2. Hosts: 27
3. Misfits: `_castLine` + get/set (~12 lines), cast membership. Callers 2. Home: Staged/Bonded. Stale header point 1.
4. Branches: 0. 5. HEALTHY — ~12 / 2%
### DonationBank.ts (469, mixin)
1. Header: a civic bank of donated perishable units, "deliberately not blood-specific". That claim is false.
2. Hosts: 1 (trade-medicine BloodWindow)
3. Misfits: blood compatibility and transfusion `takeCompatibleUnitFor/hasCompatibleUnitFor/transfuseInto` ~70 lines (callers 3, incl. the kernel's Tariff.ts:644/652), the `gaveBlood` beat ~25 lines, the blood-worded `recordCustody` ~40 lines. Home: trade-medicine src/lib / a BloodWindow override.
4. Branches: 0. 5. Verdict: SPLIT — ~140 / 30% (or the whole file to trade-medicine)
Patterns: P2
### LoadBearing.ts (451, mixin)
1. Header: the encumbrance gauge. 2. Hosts: 1. 3. none.
4. Branches: 1. LoadBearing.ts:212 (`instanceof Vessel ? getTransmissionFactor()`, which wants a Container default). 5. HEALTHY — 0%
Patterns: P3

## Group 5
### BankingLogic.ts (4192, logic)
1. Header: the monetary substrate: cash, accounts, the append-only ledger, the central-bank faucet/sink (with the reserve doors).
2. Api: packages/server/src/mud/api/banking.ts
3. Misfits: `priceIndexImpl` ~50 lines (averages PricedOffer asks; retail), 3 callers. Snapshot-format parsing `asObject/sliceFields/snapshotCoinOf` ~110 lines (2543–2652). Home: PersistableLogic. `houseCardDeclines` ~10 lines. Home: EmploymentLogic.
4. Branches: ~3. Worst BankingLogic.ts:2292. 5. HEALTHY — ~170 / 4%
### BiomeLogic.ts (1974, logic)
1. Header: the biome substrate: lookup, the outward chain, sky exposure. 2. Api: api/biome.ts
3. Misfits: `restampThermalContentsOf` ~10 lines (its only caller is WeatherLogic:944). `columnHeightOf/suctionHeadFor` are deliberately here.
4. Branches: ~1. BiomeLogic.ts:591 (isBurner routes vented vapor). 5. HEALTHY — ~10 / <1%
Patterns: P3
### Store.ts (1395, mixin)
1. Header: a holder whose contents are a ledger (one StoreLine per pool key, a heat sink). Custody gets one trailing sentence.
2. Hosts: 2 (Stockpile, trade-haulage Warehouse)
3. Misfits: the custody cluster ~480 lines (~794–1277: getBusinessPath, isStaffOnShift, custodianIn, deposit, writeBearerPaper, receive, withdraw, drawForHouse, receipts/claims, payOut, credit*, newReceipt/fileReceipt, bringHouseCurrent) + houseDaysOfSupply/noteDraw; business custody and receipts. ~5 callers. Home: a custody mixin beside lib/storage/StoreBook.ts.
4. Branches: ~1 (Store.ts:799 isEmployed). 5. Verdict: SPLIT — ~500 / 36%
### Carrying.ts (1214, mixin)
1. Header: what a carrying body knows about the things on it, and where an arrival goes. 2. Hosts: 3. 3. none.
4. Branches: ~3. Carrying.ts:329 (isHauling). 5. HEALTHY — 0%
### MaterialLogic.ts (1045, logic)
1. Header: per-Material classification queries (plus attenuation, which the Api names as future surface).
2. Api: packages/server/src/mud/api/material.ts
3. Misfits:
   - Electricity primitives (`ohmsCurrent, jouleHeat, bodyResistance, contactResistance, seriesResistanceOfCoveringStack, resolveShock`) ~160 lines. Callers ElectricityLogic 5 + 3. Home: ElectricityLogic.
   - Trauma banding (`resolveTrauma, previewBand, severityToBand`) ~180 lines. Callers Condition 1, Combat 3, +2. Home: ConditionLogic.
   - `dryingCrackRiskOf` ~15 lines (ceramics). Home: Greenware.
4. Branches: 0. 5. Verdict: SPLIT — ~355 / 34%
Patterns: P2
### CompactLogic.ts (968, logic)
1. Header: the Compact meta-institution: the office face, committee reads, membership, franchise. 2. Api: api/compact.ts
3. Misfits: `rollNamed` ~35 lines. Home: FloorLogic. `inJuryPoolImpl` ~17 lines. Home: CourtLogic.
4. Branches: 0. 5. HEALTHY — ~50 / 5%
### ResidencyLogic.ts (880, logic)
1. Header: scheduled object self-maintenance: the eviction sweep and the reset sweep.
2. Api: packages/server/src/mud/api/residency.ts
3. Misfits: the spawn sweep (`runSpawnSweep, regionStockFor, rollBlessing, collectSpawnCandidates, isCirculatingClass, readPerRegionCap/readSpawnMode, install/start/spawnNow`) ~330 lines. It is world population (census-gated distribution and blessing odds), not self-maintenance; 3 callers. Home: its own logic or MagicLogic. `pinNow` ~40 lines. Home: PersistableLogic.
4. Branches: ~1 (416 isBlessable). 5. Verdict: SPLIT — ~370 / 42%
Patterns: P1 (spawning rides the residency sweep's scheduler)
### Containable.ts (758, mixin)
1. Header: anything that lives inside a Container. 2. Hosts: 2
3. Misfits: `dripSlots` ~25 lines (bulk drip catching), 6 callers. Home: Bulkable.
4. Branches: ~1 (304 canEvict). 5. HEALTHY — ~25 / 3%
### Perceiver.ts (650, mixin)
1. Header: "owns the verbs of perception (look, scry)". Stale: the verbs are elsewhere. 2. Hosts: 1 (Character)
3. Misfits: the navigation-card sections (`navigation, localitiesSection, zoneSection, horizonSection, youSection, buildingSection, waysSection, placeSection`) ~405 lines (246–650), importing address, government, weather and celestial. Callers 3, all in WhereaboutsSource. Home: platform/idea/source/WhereaboutsSource.ts.
4. Branches: ~2 (231/239, capability-optional). 5. Verdict: KITCHEN SINK by share — ~405 / 62%
### Pumping.ts (576, mixin)
1. Header: a displacement machine that moves a fluid. 2. Hosts: 1. 3. none. 4. 2 (sanctioned by the header). 5. HEALTHY — 0%
### Voyaging.ts (548, mixin)
1. Header: a craft that holds a course across an expanse. 2. Hosts: 1. 3. none (the berth @hook defaults are the right shape). 4. 0. 5. HEALTHY — 0%
### Wet.ts (482, mixin)
1. Header: the cross-cutting wetness gauge. 2. Hosts: 3. 3. none. 4. 0. 5. HEALTHY — 0%
### Tanning.ts (446, mixin, trade-tanning)
1. Header: a hide becomes leather by standing in something. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%

## Group 9
### ContractLogic.ts (2961, logic)
1. Header: the gated surface for the work-contract (gig) substrate: post, claim, fulfill, the board.
2. Api: packages/server/src/mud/api/contract.ts
3. Misfits: the whole "credit face" block, under its own banner at ~L1459 and running to ~L2695 (~1240 lines), + 17 public forwarders (~130 lines). It holds issueLoan, openingAdvance, the Arrival Note (issueNote, onWageLanded, recoverNote, reconcileNotes), unclaimed, arrears (power-utility), repayment, reconcileLoans/repossess, windowDefaultRate, treasuryPaper and instrumentsOf. 53 external call sites. Home: a CreditLogic/CreditApi (credit.md), which does not yet exist.
4. Branches: ~6 (party kind: feePayeeOf 364, accountOfParty 1543, labelOfParty 1560). Worst ContractLogic.ts:1592 (faceOf switch on record.kind).
5. Verdict: SPLIT — ~1370 / 46%
### StreamLogic.ts (2496, logic)
1. Header: the unified relay + tuning surface (tune/watch, the target grammar, the relay table, per-platform transports).
2. Api: packages/server/src/mud/api/stream.ts
3. Misfits: the livestream (Rodney broadcast) half:
   - Program documents ~400 lines.
   - Tokens and broadcast log ~70.
   - Goals and signals pollers ~280.
   - Crawl, ticker and arrival ~330.
   - Alerts ~100.
   - Away/standby grammar ~110.
   - ~62 call sites.
   - Home: a BroadcastLogic (none exists), plus ProgramCatalogue. livestream.md documents this placement; the Api header does not.
4. Branches: ~2. Worst StreamLogic.ts:2427/2453 (gatherCrawl: Warren vs container, `instanceof JobBoard`).
5. Verdict: SPLIT — ~1300 / 52%
### ConditionLogic.ts (1844, logic)
1. Header: the condition surface (trauma and afflictions), keystone the gated `inflict`.
2. Api: packages/server/src/mud/api/condition.ts
3. Misfits: the mortality arc (~L339–366 + L370–1466, ~1120 lines): die/dieImpl, shockWitnesses, reportNeglectDeath, divideBody, the corpse/part/shade mints, embodyForSession (connection), reembody, death/return deeds, ejectFromCircle (sandbox). Callers: die 16, reembody 6, embodyForSession 3. Home: a MortalityLogic (lib/mortality already holds MortalArc, Postmortem, Incorporeal). releaseHouseLinks (~646–660). Home: a death hook on Employed.
4. Branches: ~6. Worst ConditionLogic.ts:647 (releaseHouseLinks by isEmployed inside the death transition).
5. Verdict: SPLIT — ~1120 / 61%
Patterns: P3
### Floor.ts (1225, mixin)
1. Header: this Thing is the ground you stand on (keywords, posture slot, material ladder, derived kind, the look sentence).
2. Hosts: 1
3. Misfits: cleanliness ~200 lines (sweepInto/sweepUp/getSweepsInto/setStrewn 518–612; takesSoil, cleaningMethod, strew*, hasPests, receiveTraffic, soilFeetOf 867–1012; CleaningMethod types), ~10 callers. Home: a floor-soil mixin in lib/cleanliness beside Sweepable/Soilable. Ranching byre manure `setStalls/reconcileStalls` ~35 lines (918–952), driven by a herdbook tally. Home: trade-ranching src/lib.
4. Branches: 0 real. 5. Verdict: SPLIT — ~270 / 22%
Patterns: P1 (reconcileStalls is ranching's manure clock, run from the floor's reconcile), P2
### SaxonbergClient.ts (1104, mixin)
1. Header: our client's vocabulary (tabs, cards, cockpit modes, the shelf). 2. Hosts: 2
3. Misfits: `refreshDisplays` ~27 lines (783–810), display pairing, ~4 callers. Home: lib/display/Display.ts.
4. Branches: 0. 5. HEALTHY — ~27 / 2%
### Propertied.ts (986, mixin)
1. Header: dynamic runtime properties. 2. Hosts: 4. 3. none. 4. 0. 5. HEALTHY — 0%
### ContainmentLogic.ts (900, logic)
1. Header: the object-movement surface and the policy above setContainer. 2. Api: api/containment.ts
3. Misfits: out-of-story clock rebasing `crossStory/hasStampBelow/rebaseSubtree` ~70 lines (501–567). Home: an onMoved override on Containable. `resolveLanding` ~30 lines (337–366), 5 callers. Home: lib/place/Warren.ts.
4. Branches: ~4. Worst ContainmentLogic.ts:342–346 (instanceof Warren / hasMixin(Lounge) picks the landing); also 584–598 (Exitable/WaterPlace special cases).
5. Verdict: HEALTHY — ~100 / 11%
Patterns: P3
### OpenWorking.ts (857, mixin, trade-quarrying)
1. Header: a place whose wall is a section through the ground. 2. Hosts: 2. 3. none. 4. 0. 5. HEALTHY — 0%
### Rearing.ts (663, mixin, trade-sericulture)
1. Header: a silkworm rearing carried by its tray. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### Comms.ts (626, mixin)
1. Header: a person's comms at a distance. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### Durable.ts (534, mixin)
1. Header: the condition axis: wear by use plus decay marks that cap it. 2. Hosts: 40
3. Misfits: seedHistory replays dye fade (isDyed → bleach) and wetness (~12 lines); seedDecay hands decay.whole.fade to Dyed (~12 lines). Home: overrides on Dyed/Wet reading the same stays.
4. Branches: ~3. Worst Durable.ts:417. 5. HEALTHY — ~25 / 5%
Patterns: P3
### Alias.ts (483, mixin)
1. Header: per-instance command aliases. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### AmbientLit.ts (447, mixin)
1. Header: the inherent ambient light a Container exposes. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### Posed.ts (418, mixin)
1. Header: actor-side posture state. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%

## Group 4
### PackLogic.ts (4575, logic)
1. Header: the content-pack installer: discover, read and gate packs, the ownership-scoped three-way reconcile, the requires phase, the boot manifest.
2. Api: packages/server/src/mud/api/pack.ts
3. Misfits: title-claim field validation in `readRequires` ~150 lines (~480–635: landUse, areaM2, feeder, powerBand, waterSource, wasteSink, amenities, powerSource/Order/Payer, parentParcel). Home: a TitleClaim reader in lib/parcel/ParcelRecord.ts. `projectLaw` ~25 lines. Home: AppLogic. `isKeptLive` ~12 lines. Home: ContainmentLogic. 7 dead imports.
4. Host-kind branches: 0, but ~10 `strategy.kind ===` branches the KindStrategy object should carry. Worst PackLogic.ts:4365–4375.
5. Verdict: HEALTHY — ~195 / 4%
### PerceptionLogic.ts (1957, logic)
1. Header: what a viewer can perceive (modalities, perceives/perceived, concealment/discovery, search, observe, light band).
2. Api: packages/server/src/mud/api/perception.ts
3. Misfits: horizon (`horizonImpl, craftAboard, seeingFrom, expanseAt, isDarkAt, riverSightings, roomOf`, COMPASS_POINTS, horizonFor/glance) ~290 lines; callers 5 + 3. Home: NavigationLogic (it owns skylineNow) / ExpanseLogic. Reach (`reachOf, canReach, reachableAmong, reach, refusesReach, tierOfImpl`) ~185 lines, which the file's own doc says "is not perception"; callers 7/2/9. Home: ContainmentLogic.
4. Branches: ~3. Worst PerceptionLogic.ts:1135 (isAuthor viewer → builder lens); also 858, 904.
5. Verdict: SPLIT — ~475 / 24%
### Producing.ts (1379, mixin)
1. Header: taps fill from the production slice of the energy budget; three behaviors and the feedback law; a tap mints nothing.
2. Hosts: 3 (Livestock, Hive, SapStandard)
3. Misfits: air temperature and daylight at the host's place (`windowAirK, tapAirPlace, bringTapAirCurrent`, `daylightFraction` — a "sync twin" of CelestialApi — `siteOfHost, airPlaceOf`) ~130 lines with two duplicate outward Atmospheric walks. Home: BiomeLogic / CelestialLogic. Milker's hand (`soilTheTaker`, `stampTheHand`/MILKING_INOCULUM) ~52 lines of dairy and cleanliness rules. Home: a post-take hook overridden on trade-ranching Livestock.
4. Branches: 4 (354, 365, 379 isOrganism; 1043 isAgent) though Hive/SapStandard already override productionFactor. Worst Producing.ts:1043.
5. Verdict: SPLIT — ~180 / 13%
Patterns: P2, P3
### BeliefStore.ts (1203, mixin)
1. Header: a dumb, realm-namespaced keyed bag of BeliefRecords, "pure CRUD, no intelligence".
2. Hosts: 2
3. Misfits: `heardAssertion` ~37 lines (a narrative beat only). Home: NarrativeLogic. The natural-history exercise in `noteSeen` ~15 lines. Home: PerceptionLogic observe. The `tell` beat in `learnIdentityOf` ~25 lines (6 callers). Home: RecognitionLogic.
4. Branches: 1 (BeliefStore.ts:490, the persistence key by host).
5. Verdict: SPLIT (small) — ~77 / 6%
### IllustrationLogic.ts (1035, logic)
1. Header: images in the engine (pens, hung images, labels, the PM's commission/approve/spend). 2. Api: api/illustration.ts
3. Misfits: naming helpers `commonNameOf/properNameOf/rowField/disguised/possessiveOf` ~55 lines (re-derived presentation; possessiveOf duplicates RecognitionLogic). `stagedBy` ~13 lines. Home: TemplateLogic. `exhibitedAt` imports EmbodyController (a logic reaching into a controller).
4. Branches: 2. Worst IllustrationLogic.ts:809. 5. HEALTHY — ~70 / 7%
### SocialLogic.ts (962, logic)
1. Header: attention management (notify rules, ruleFor, occupant formatter, presence relay). 2. Api: api/social.ts
3. Misfits: `wornFeatureOf` ~10 lines (parses the distinguishing string). 4. 0. 5. HEALTHY — ~10 / 1%
### Colony.ts (870, mixin, trade-apiculture)
1. Header: the colony IS the organism; strength, queen, stores, temper. 2. Hosts: 2
3. Misfits: `resolveOutside/restampOutside` ~35 lines (a third copy of the outward air walk). Home: BiomeLogic. `workingWithSmoke` ~18 lines (a carrying read).
4. Branches: 0 (host differences go through hooks — the good pattern). 5. HEALTHY — ~55 / 6%
### Contaminable.ts (752, mixin)
1. Header: the second population, contamination as an EVENT. 2. Hosts: 12
3. Misfits: `Contamination.hostTemperatureK/hostWaterActivity` ~30 lines restate Freshness's host reads. Home: Freshness.
4. 0. 5. HEALTHY — ~30 / 4%
### Cartographer.ts (644, mixin)
1. Header: I keep a map of the places I perceive. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### Charged.ts (551, mixin)
1. Header: a battery. 2. Hosts: 8. 3. none. 4. 1 (Charged.ts:366 isVitals host). 5. HEALTHY — 0%
### ManualBuild.ts (497, mixin)
1. Header: the vessel-as-buffer for a step-by-step craft. Stale: hosts now include Ingot, Bloom, DoughTrough, CookPot. 2. Hosts: 5
3. Misfits: annealing in `takeHeat` (~6 lines, smithing). Home: Tempered. `bankWorkpiece` ~23 lines (Ingot/Bloom). Home: an Ingot override. BUILD_KINDS hardcodes shaker/mixing-glass/pot.
4. Branches: 2. Worst ManualBuild.ts:245 (isTempered(self)). 5. HEALTHY — ~32 / 6%
Patterns: P2, P3
### Stand.ts (459, mixin, trade-forestry)
1. Header: standing timber as a cover over a place. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### BroadcastRecord.ts (444, mixin)
1. Header: the record a broadcast keeps. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%

## Group 7
### FloorLogic.ts (3126, logic)
1. Header: a body's floor: bills, house counts and certification, the executive's window, elections. 2. Api: api/floor.ts
3. Misfits: law-provision parsing `provisionsOf/pays/payingCitations` ~45 lines, which re-parse law data by hand. Home: lib/governance/Law.ts. `dateWords` ~10 lines. Home: DefaultCalendar. Elections (~540 lines) are named in the header.
4. Branches: 0. 5. HEALTHY — ~55 / 2%
### DocumentLogic.ts (2407, logic)
1. Header: the store is kind-agnostic: it persists {path, owner, kind, data}, never inspects data, and each kind's consumer owns the meaning.
2. Api: packages/server/src/mud/api/document.ts
3. Misfits: per-kind privileged writers that contradict the header:
   - Access tokens ~150 lines (5 callers). Home: AccessTokenLogic.
   - Stream tokens, programs and records ~150 (8). Home: StreamLogic.
   - Press release and paper edition ~130 (7). Home: PressLogic.
   - Illustration ~30. Home: IllustrationLogic.
   - `saveAsBusiness` ~70 (6). Home: EmploymentLogic.
   - Calendar + instrument ~80.
   - Maps ~60. Home: location-graph.
   - Harbor berth roll ~65. Home: the transport pack's harbor.
   - `enactLaw/lawsOfBill` ~95. Home: FloorLogic.
   - Cause: there is no generic `fileKept` rail, so each kind got a pinned writer here.
4. Branches: 0. 5. Verdict: KITCHEN SINK — ~830 / 34%
Patterns: P2
### FastTravel.ts (1626, mixin, tpa)
1. Header: a node in the fast-travel network (direction, routes, destination, advance policy, arrival room). 2. Hosts: 1
3. Misfits: ticket selling and agency (`ticketsOn, sellTicket, printTicket, issueTicket, issueOnJoining, handOver, freeOrRefusal, agencyOf, listNames`) ~185 lines (~952–1135), 4 callers. Home: tpa/src/thing/TicketWindow.ts + lib/AgencyGrant.ts.
4. Branches: 2. Worst FastTravel.ts:1559 (instanceof TpaBooth); also :1291 instanceof Avatar.
5. Verdict: SPLIT — ~185 / 11%
### Faced.ts (1308, mixin)
1. Header: a good has faces and a face carries coats. 2. Hosts: 4 (Building and Ship override hooks correctly)
3. Misfits: pasted paper labels `pasteOn/releaseDampGlue` ~45 lines. Home: Coating/paper. Lead dose to bare hands in coatPlanFor ~8 lines. Home: lib/material/Paint.ts.
4. Branches: 0. 5. HEALTHY — ~55 / 4%
Patterns: P2
### Equanimity.ts (1136, mixin)
1. Header: how steady this mind is: one meter. 2. Hosts: 5
3. Misfits: `reliefGrams` ~15 lines (a Widmark BAC integral). Home: lib/metabolism. `mindOverheating` heat-read caching + the `_mindHeatHolding` wrapper inside the reconcileMetabolism override ~25 lines. Home: ThermalRegulation's heatBudget memo.
4. Branches: 0 (gating by species data — correct). 5. HEALTHY — ~40 / 4%
Patterns: P1
### RenownLogic.ts (994, logic)
1. Header: renown append/read and recompute. 2. Api: api/renown.ts. 3. none. 4. 0. 5. HEALTHY — 0%
### Slotted.ts (942, mixin)
1. Header: "I expose slots that things can occupy". 2. Hosts: 13
3. Misfits: beast tack in `openSlotFor` ~24 lines. Anatomy/trauma + folded gates in `canOccupy` ~20 lines. Home: the existing `canOccupyReason` hook, overridden on Vitals/Foldable.
4. Branches: 5. Worst Slotted.ts:489 (`isVitals(host) && isSlotDisabledByAnatomy` although the hook exists); also 400, 404, 501, 551.
5. Verdict: HEALTHY — ~45 / 5%
Patterns: P3
### HasLine.ts (787, mixin)
1. Header: this person has a line (apps installed, credentials issued). 2. Hosts: 1
3. Misfits: the Exchange storefront catalogue (`listings, listingWord, listingFor, offered, appGiving, appNamed, storeView, nameOf`) ~110 lines, 5 callers. Home: AppLogic / AppWorks.
4. Branches: 0. 5. HEALTHY (borderline) — ~110 / 14%
### Placing.ts (739, mixin)
1. Header: a Stuff that offers placements. 2. Hosts: 19. 3. `airExposure` ~15 lines (drying; arguably fits). 4. 0. 5. HEALTHY — ~15 / 2%
### Shore.ts (600, mixin)
1. Header: this place is beside a named water. 2. Hosts: 10
3. Misfits: `depthWords` ~20 lines. Home: WaterPlace. `tideWords` ~20 lines. Home: WaterSource.
4. Branches: 2. Worst Shore.ts:455 (isFrameSited). 5. HEALTHY — ~40 / 7%
### Adornable.ts (523, mixin)
1. Header: host of a fixtures collection. 2. Hosts: 2
3. Misfits: way-boundary capture/restore (`way:<dir>`, waysOf) ~30 lines. Home: Exitable's own captureSlice. `hasMixinNamed` re-implements MixinApi.
4. Branches: 0. 5. HEALTHY — ~40 / 8%
### Supplied.ts (484, mixin)
1. Header: it gives what its supply gives (premises → supply → head → draw). 2. Hosts: 2. Note: the lib mixin imports platform classes (Street, PipeRun, WaterStore).
3. Misfits: none.
4. Branches: 3. Worst Supplied.ts:255/311 (`roomOf() instanceof Street` hard-codes public outlets; wants a place hook overridden on Street).
5. Verdict: HEALTHY — ~15 / 3%
Patterns: P3
### GridPowered.ts (452, mixin, energy)
1. Header: works only while its premises' meter is live. 2. Hosts: 4. 3. none (two duplicate containment walks). 4. 0. 5. HEALTHY — 0%
### Palate.ts (419, mixin)
1. Header: the mouth of a person. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%

## Group 0
### CombatLogic.ts (5754, logic)
1. Header: the combat rules engine (poise, exchange, tempo loop, inflict routing, narration, brain call, resolution). 2. Api: api/combat.ts
3. Misfits: hand-act timing `handActSecondsFor/switchSecondsFor/outOf` ~60 lines (carrying placement). Home: lib/combat/WeaponSwitch.ts or Carrying. `wearWeaponOnStrike + instrumentDeliveryScale` ~90 lines (weapon grade, durability, keenness). Home: the weapon's Durable/Keen face. `blameFor*` pass-throughs ~25 lines. Home: AccountabilityLogic. Blood soiling in commitInflict ~12 lines. Home: a Hygienic hook. Separately, ranged (~370), coup (~300) and formations (~300) fit the header but are file-sized, each with its own doc.
4. Branches: 3 real of 124. Worst CombatLogic.ts:1741 (`instanceof Creature` decides endurance); also 1730, 575.
5. Verdict: SPLIT — ~190 / 3% misplaced (+ ~970 file-sized)
Patterns: P3
### Maturing.ts (1411, mixin)
1. Header: the durative transform on a VESSEL, reconciled on temperature × time.
2. Hosts: 4 (Vat, trade-painting GluePot, trade-chandlery SoapKettle, trade-quarrying SaltPan)
3. Misfits: `reconcileEvaporativeWindow` (1115–1252) + `evaporativeApertureM2` (255–276), ~160 lines of saltern physics. Only SaltPan needs it, and it is called from reconcileFerment:573. Home: a SaltPan override in trade-quarrying src/lib, or lib/material/Evaporation.ts.
4. Branches: 0. 5. Verdict: SPLIT — ~160 / 11%
Patterns: P1, P2
### VoteLogic.ts (1261, logic)
1. Header: one substrate for every vote. 2. Api: api/vote.ts
3. Misfits: show coupling `onAir/voteMoved` ~35 lines. Home: StreamLogic/the broadcast app. Court-jury path knowledge `juryOf/ownerOf/inWordOf/ownedCase` + constants ~45 lines. Home: CourtLogic via an owner-words hook. Roll-to-account in `readRoll` ~40 lines (raw User.find; 5 callers). Home: the roll owners' Apis.
4. Branches: 2. Worst VoteLogic.ts:1101–1126. 5. Verdict: SPLIT — ~120 / 10%
Patterns: P3
### LocomotionLogic.ts (1192, logic)
1. Header: mode resolution, eligibility, enablement, passthrough, engageAround, the `go` act. 2. Api: api/locomotion.ts
3. Misfits (all in the `cascade` check sequence): driving-hands wording ~20 lines (Drivable), cart passage load + diagnostic ~20 (Hauling), `awkwardGate` ~25 (LoadBearing/Carrying), led-animal refusal ~15 (Carrying).
4. Branches: 4. Worst LocomotionLogic.ts:340; the cascade asks each capability inline instead of collecting gate hooks.
5. Verdict: HEALTHY — ~80 / 7%
Patterns: P3
### AppLogic.ts (990, logic)
1. Header: application-level ops (settings; operator ops such as reboot). 2. Api: api/app.ts
3. Misfits: law-parameter wording helpers ~60 lines (130–192). Home: LawParameter/LawCatalogue. 4. 0. 5. HEALTHY — ~60 / 6%
### Combatant.ts (916, mixin)
1. Header: I can fight. 2. Hosts: 1. 3. none. 4. 0. 5. HEALTHY — 0%
### FireLogic.ts (856, logic)
1. Header: the combustion driver. 2. Api: api/fire.ts
3. Misfits: `incandescenceOf` ~15 lines (a glow-color table; 5 callers: glass, smithing, ceramics). Home: lib/thermal. Burner lighting refusals in igniteImpl ~20 lines. Home: a Burner lightRefusal.
4. Branches: 2. Worst FireLogic.ts:276 (ignite/douse branch Burner vs Combustible). 5. HEALTHY — ~35 / 4%
Patterns: P3
### Environment.ts (653, mixin)
1. Header: per-instance settings + session vars, schema declared on the owning mixin. 2. Hosts: 1
3. Misfits: the `cards.window/keep` schema entries ~45 lines, which break its own schema-on-owner rule. Home: lib/connection/ClientState.ts.
4. 0. 5. HEALTHY — ~45 / 7%
### Cultivable.ts (636) — Header: ground that holds plants. Hosts 2. Misfits none. Branches 0. HEALTHY — 0%
### Dispositioned.ts (511) — Header: personality owner face. Hosts 1. none. 0. HEALTHY — 0%
### Caster.ts (485, mixin)
1. Header: the anatomical casting faculty. 2. Hosts: 1
3. Misfits: `CASTING_VERB_YAMLS` (line 74) hardcodes arcana pack verb views in a kernel mixin (~5 lines). Home: the arcana pack / SpellCatalogue.
4. 0. 5. HEALTHY — ~5 / 1%
### Sward.ts (455, trade-farming) — standing grass. Hosts 1. none. 0. HEALTHY — 0%
### Workspace.ts (420) — cwd + workspace settings. Hosts 1. none. 0. HEALTHY — 0%

## Group 2
### CommandLogic.ts (5539, logic)
1. Header: the command framework (view types, definition cache, View → Model → Controller pipeline). 2. Api: api/command.ts
3. Misfits: pronoun and focus memory `slotForGenderRouting + updatePlayerFocus + resolvePronounFragment` ~185 lines (5296–5479); 5 in-file call sites. Home: lib/command/Focused.ts (FocusedMixin already owns setFocus/getPronounMemory).
4. Branches: ~4. Worst CommandLogic.ts:5062/5085 (`!isForSale` decides whether contents afford verbs; wants a container hook).
5. Verdict: HEALTHY — ~185 / 3%
Patterns: P3
### StudioLogic.ts (1543, logic) — composition surface. Misfits none. Branches 0. HEALTHY — 0%
### NavigationLogic.ts (1374, logic)
1. Header names only "canonical direction table, aliases, cartesian offsets"; the Api has grown the graph, the map and routing.
2. Api: packages/server/src/mud/api/navigation.ts
3. Misfits: routing (`routeBetween/routeOnMap/routeOverEdges/reachFrom/costMatrix` + legsOf/planOver/modeBreak/rebuildPlan) ~540 lines (537–1074), 6 callers. Home: lib/place/Traversal.ts or a routing Logic. The per-player map document (recordPlace … forgetSessionMap, readMapRows/saveMapRow) ~300 lines, 21 callers. Home: the map's own Logic, kept apart for the evidence firewall.
4. Branches: 0. 5. Verdict: KITCHEN SINK — ~840 / 61%
### Behaved.ts (1184, mixin)
1. Header: the automation layer (behaviors: specs to triggers, slot contention). 2. Hosts: 3
3. Misfits: `seedDispositions` ~25 lines. Home: lib/trait/Dispositioned.ts.
4. Branches: ~2 (692/696, sleep gate on deliberate; defensible). 5. HEALTHY — ~25 / 2%
### Elimination.ts (986, mixin)
1. Header: what a digesting body puts out, the urge, the relief act. 2. Hosts: 1
3. Misfits: place-side lookups of the relief act ~110 lines (`noToiletHere` 599–627, `toiletInReach/stallInReach` 777–800, `groundUnder`, `paperInReach`, `noteFouling`). Home: lib/cleanliness/Commons.ts (it already has holdsToilet).
4. Branches: ~0 (animal vs person is already an `@hook holdsIt()` — the good pattern). 5. Verdict: SPLIT — ~110 / 11%
### Advancement.ts (899, mixin) — Header stale ("owns no fields"). Hosts 1. Misfits none; isVitals/isExerting guards are dead on the single host. HEALTHY — 0%
### Broadcast.ts (843, mixin) — the stream on the Rodney app. Hosts 1. none (the isCitizen expressionRefusal block is copied 3×). 0. HEALTHY — 0%
### ConsignmentShelf.ts (722, mixin)
1. Header: the store's brokerage over real ownership (consignment, the consignor's ask, supplier terms). 2. Hosts: 2
3. Misfits: generic counter-sale machinery ~180 lines: piece claims (163–205), the trade-only counter gate (206–268), sale words and handover (640–722). Callers: Stock 16, tpa FastTravel 3, tidies brain 2. Home: lib/retail/ForSale.ts.
4. Branches: 1. ConsignmentShelf.ts:234 (isAttendant(self) ? getSkin). 5. Verdict: SPLIT — ~180 / 25%
### Visible.ts (570) — target-shape description. Hosts 14. none (frightens borderline). 0. HEALTHY — 0%
### Hygiene.ts (548, mixin)
1. Header: how a body is kept clean. 2. Hosts: 1
3. Misfits: commons and house-rule observation `noteLeftUnwashed + washesForWork + onShiftWhereStaffWash` ~75 lines (staffWash norm, shifts, soil beat); callers Mobile.ts:839, NPC.ts:650. Home: lib/cleanliness/Commons.ts.
4. 0. 5. Verdict: SPLIT — ~75 / 14%
### Persona.ts (473, mixin)
1. Header: the claimed self-narrative (bio, chronicle face). 2. Hosts: 1
3. Misfits: avatar image get/set/choose ~50 lines, the player's out-of-fiction mark. Home: the player body / the PlayerMixin sweep-2 is splitting out.
4. 0. 5. Verdict: SPLIT — ~50 / 11%
### Combustible.ts (446) — combustion capability. Hosts 7. none. 0. HEALTHY — 0%
### PricedOffer.ts (405, mixin)
1. Header: the venue's price list (stale: `collect` has folded in). 2. Hosts: 3
3. Misfits: payer-side `canSettle + payRefusal` ~20 lines (14 callers); these only forward to BankingApi.canSettle.
4. 0. 5. HEALTHY — ~20 / 5%

---
## Roll-up
133 files covered (93 mixins, 40 Logics). 85 have a misfit; ~16,800 misplaced lines in total.
Verdicts: KITCHEN SINK 4 (CraftingLogic, NavigationLogic, DocumentLogic, Perceiver by share). SPLIT ~38. The rest HEALTHY, 48 of them with 0 lines to move.
Top 15 by misplaced lines: CraftingLogic 2370 · ContractLogic 1370 · StreamLogic 1300 · ConditionLogic 1120 · NavigationLogic 840 · DocumentLogic 830 · StandingLogic 820 · Store 500 · PerceptionLogic 475 · Perceiver 405 · ResidencyLogic 370 · MaterialLogic 355 · Floor 270 · WeatherLogic 260 · ScriptLogic 210.
Missing homes, a subsystem with a doc but no Logic: CreditLogic (credit.md), Broadcast/LivestreamLogic (livestream.md), MortalityLogic (mortality.md), AssemblyLogic (assembly.md), a routing/map Logic (location-graph.md), a spawn Logic (magic-items.md).
Stale headers: RecognitionLogic (no Api), NavigationLogic, Perceiver, Freshness, DonationBank (its claim is false), ManualBuild, Advancement, Wearable, PricedOffer, Persistable, Visible.
