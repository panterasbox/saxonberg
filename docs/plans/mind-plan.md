# Mind — implementation plan

Executes [mind-requirements](../requirements/mind-requirements.md) (as corrected 2026-12-05): one meter,
**equanimity**, on every mind — what spends it, what slows its recovery, what restores it, the felt word, the break,
and four readers. **Kind:** feature. **Leads from:** kernel. Seeded by
[mind-slate](../slates/engine/mind-slate.md) § *The build, scoped* and its § *Reuse ledger for the plan*.

⛔ **This build waits for idea-rows (build-2, `origin/build/idea-rows`) to merge.** W0 is the stop check. The plan is
written against that branch's end state (read at `3f41a119b6`, 2026-12-05).

## Product gaps (P16)

**None open.** The first draft listed nine and a revision one more; each was closed in the requirements on 2026-12-05
(the session decided them by lens and recorded them there; the owner's own rulings are the four in the requirements'
*Surface decisions*). Every perceivable thing below is in the requirements' surface. Being on shift is not a long act
(only the acts done on shift are), and sharpness is read in the drive with the wizard tools, so § *Requirements
findings* is empty.

## Grounding

Verified by opening the file, 2026-12-05, on `reqs/mind` (= master `431ff14abe` + the requirements). Paths under
`packages/server/src/mud/` unless rooted.

**The classes a meter could sit on**
- `lib/creature/Creature.ts:168–245` — `CreatureBase` composes (outer → inner) `Palate · Olfactory · Hygiene ·
  Postmortem · … · SleepRegulation · Exerting · ThermalRegulation · Attended · Thermal · Respiration · Eating ·
  Metabolic · Soilable · Vitals · Reserved · Posed · … · Organism · Propertied(Agent)`. `Creature` is also the base of
  `platform/thing/Corpse`, trade-sericulture's `Silkworm` and trade-ranching's `Livestock`
  (`ProducingMixin(HandledMixin(HandlingMixin(ChattelMixin(BrandedMixin(Creature)))))`) — none of which act.
- `lib/creature/Actor.ts:88–92` — `CombatantMixin(PerceptionMixin(MobileMixin(EngagedMixin(SensorMixin(Creature)))))`;
  its header: *a body that ACTS — a wolf, a horse, and every person*.
- `lib/character/Character.ts:113–125` — `Advancement(CommandGiver(Hauler(Caster(Memorized(Soul(Vocal(Perceiver(
  Gendered(Dispositioned(Persona(Status(BeliefStore(Hiding(Employed(Carrying(Actor))))))))))))))))`. Traits
  (`DispositionedMixin`) and magic (`CasterMixin`) are **Character**-level; an animal has neither.
- `lib/npc/NPC.ts:58–60` — `PropsMixin(CostumedMixin(BehavedMixin(Character)))`. `platform/agent/Extra.ts` `extends NPC`
  and overrides one declared rung fact, `keepsPersonalRegard(): false`. `platform/agent/Cast.ts` = `CastMixin(NPC)`;
  `lib/npc/Cast.ts:127` — `CastMixin extends SingletonMixin(NamedMixin(Base))`. `platform/agent/Mercenary.ts` is one
  line, `PartyMemberMixin(NPC)` — neither rung. Pack classes `Editor`, `TicketClerk`, `Pilot` extend `Cast`.
- `lib/character/Avatar.ts:181–240` — the three bodies' shared chain; composes `ForkableMixin`, `PersistableMixin`
  and `PartyMemberMixin`. `platform/agent/ShadeAvatar.ts` (`IncorporealMixin(Avatar)`, `shouldPersist() → false`,
  lifecycle `undead`); its header at `:105–125`: a bare drop leaves the shade standing (linkdead, like a body), a
  sign-out destructs it, it has no `onDestruct` of its own, and *"the next login re-mints from the arc"*.
  `platform/agent/sandbox/SandboxAvatar.ts`, `platform/agent/PrimaryAvatar.ts`.
- Animals: `platform/agent/Beast.ts:42` = `BehavedMixin(Actor)`; `platform/agent/DraftAnimal.ts:82` extends `Beast`;
  `lib/creature/KeptAnimal.ts:94–119` = `Persistable(Chattel(Branded(Behaved(Bonded(Status(Handling(BeliefStore(
  Named(Actor)))))))))`; packs' `Fish` and `WorkingAnimal` extend `KeptAnimal`.

**The stock, its recovery and its word**
- `lib/reserve/Reserved.ts:71–91` — `BIOLOGICAL_RESERVE_KEYS`; `SLEEP_RESERVE_KEY = 'sleep'`, installed by the body, not
  in the default set. `Reserve` carries a `theme` and a `floorEffect`.
- `lib/sleep/SleepRegulation.ts` (652 lines) — the P21 precedent: one mixin, `static _mixinName`, two persisted fields
  with `clock: 's'`, `installSleepReserve()` called by the composer's constructor and its own `onRestored`, a
  closed-form `reconcileSleep()` on its own stamp reading the **stored** reserve (never `getReserve`), a game-clock
  alarm (`WorldClockApi.at(…, { host, tag })`) re-armed in `comeIntoView()`, and overrides of `reconcileMetabolism()`
  and `sleepinessBand()` that bring it current first. ⭐ **Its numbers are `AppSettings` keys** — `AppSettingKeys.sleep*`
  (`lib/config/AppSettings.ts:2662…`, `sleep.drainPctPerH` and its siblings, each with an entrenchment tier at
  `:3495…`), read through a file-local `dial(key, fallback)` whose fallback is the seeded literal, and seeded in
  `packages/content/platform/content/settings/body.yaml`.
- `lib/metabolism/Metabolic.ts:411–422` `CoupledConsumer { key, unit, maxPerMin, satiationCost, hydrationCost }`;
  `:1324` `coupledConsumers()` (a `@hook`: override and `super`-append); `:1356–1414` `coupledRecovery(stepMin)` —
  `gain = maxPerMin × stepMin × POSTURE_BASE[posture] × currentRestQuality() × hydrationThrottle × spo2Throttle() ×
  sleepThrottle()`, capped by room and by what the tanks can pay. `POSTURE_REST_BASE` (`lib/character/Posed.ts:42`) is
  `lie 1.0 · sit 0.6 · kneel 0.5 · mounted 0.3 · stand 0.2`. `:894` `sleepThrottle()` = `0.75` weary, `0.5` exhausted.
  The hydration throttle is inline (`hydration / 30`, clamped). **There is no hunger throttle.** `:702–760`
  `reconcileMetabolism()` returns early for a body out of the story, a held world, a linkdead player and **any body
  that is not `isLivingBody()`** — so a shade never runs `coupledRecovery`.
- `lib/magic/Caster.ts:330–352` appends the `mana` consumer; `:391–395` `getComposureFactor()`; read by
  `platform/idea/api/MagicLogic.ts:2257–2262` (`composureFactorOf`).
- `lib/exertion/Exerting.ts:447–466` `bodyState()` → `{ breath, hunger, thirst, sleepiness? }`; hunger is `hungry` under
  25% satiation, `starving` at 0. `:468–505` `noteBodyState()` speaks ladder cues on `self.body` and pokes the durable
  subject on a change. `lib/creature/FeltLadder.ts` returns `seed · worse · recovered · null`: one `recovered` for the
  whole climb. `lib/creature/Creature.ts:401–415` — the `bodyState` subscribable field. Client:
  `packages/client/src/components/frame/Shelf.tsx:352–366`; wire type `packages/types/src/index.ts:2714`.
- `lib/character/Character.ts:411–450` `sleepThroughAbsence(gapS)` — shifts every `clock: 's'` field by the time past
  one night, lies the body down asleep, then calls `reconcileMetabolism()`.

**The inputs**
- `lib/vitals/Vitals.ts:2603` `feltPain()`; `:5047` `afflict(condition): boolean` — the one door a trauma record
  comes through; `:1903` `isDying()`; `:2806–2862` `consciousnessRead()` — `unconscious` when dying, when an active
  affliction's signature has `sedation` at its stage (`:2198`), on blood loss, SpO₂ or a failed brain; `asleep` last.
- `lib/thermal/ThermalRegulation.ts:518` `isShivering()`. `lib/cleanliness/Hygiene.ts` — hands and per-part soil;
  **no whole-body read**.
- `lib/metabolism/Palate.ts:181–205` `tongue(flavor, opts): Savor` computes the `Liking`;
  `lib/metabolism/Eating.ts:118–131` `readBeforeEating(food)` (private: flavor → `tongue` → `recordExposure`) feeds
  `eat()`'s outcome; `platform/idea/cmd/bulk/EatController.ts:83–96` `wentDownLine(word, hungerHelped)` (private
  static) is the liking line. `platform/idea/cmd/bulk/DrinkController.ts` transfers and calls `BulkableApi.ingest`
  itself, reads no liking, and says `You drink the <x>.`
- Alcohol: `Metabolic.getBAC()` (`:1922`); `Condition/metabolism/alcohol.yaml` (bands from 0.03 g/dL);
  `Metabolic.ts:1158–1168` feeds the `alcohol-tolerance` reserve at absorption; nothing reads it.
  `Metabolic.ingest(material, amount, phase, payload, hostKg)` (`:1618`) is the body's one swallow seam.
- Traits: `lib/trait/Disposition.ts:74,84` — `sociability`, `boldness`; `Dispositioned.traitPosition(axis)` is async.

**The readers' seams**
- `lib/combat/Sharpness.ts:52–78` — `composure?: number`, read `?? 1`. The one production caller,
  `platform/idea/api/CombatLogic.ts:1091–1099` `sharpnessFor(state)`, passes none and memoizes on the combatant's
  state. `lib/combat/Morale.ts:45–50` says it is not `g`. `platform/idea/cmd/combat/FightStatusController.ts:48` —
  sharpness reaches a player only as fog on the foe's poise line; no controller prints it.
- `lib/activity/Engaged.ts:60–82` — the five framework abort reasons (declaration-merged into `@saxonberg/types`),
  and ⭐ `ExerciseActivity` — *"an engagement that IS WORK … opt-in: a fight or a conversation is simply not one"*:
  `{ exercise: Exercise | null; exercisedOn? }`. Only `lib/craft/ManualBuildStep.ts` implements it today.
  `platform/idea/SchedulerRegistry.ts:92–102` — `isExerciseActivity` requires a real `Exercise`; `OWN_ENDINGS =
  cancelled · replaced · preconditions-changed` are the only endings that record abandoned work (`:625`), which
  `morality-commons`' `walking-off-the-job` reads; `:550,599` pro-rata exertion at a terminate.
- `lib/craft/ActPlan.ts` + `lib/command/CommandController.ts:270–335` (`engagePlan`) — every planned act becomes one
  `ManualBuildStep`, effect at completion; an aborted step applies nothing. No shipped carving runs two game hours.
- Other engagements (by `implements`): durative — `CastActivity`, `StudyActivity`, `OperationEngagement`,
  `SearchActivity`, `DressingStep`, `OfferEngagement`, `HazardActivity`, `BehaviorBeat`, `Coup`; sustained —
  `TendingEngagement`, `Journey` (transport), `WheelEngagement` (trade-cordage), `Voyage`, `Propel`,
  `FishingEngagement`, `BelayEngagement`, `HorizonWatch`, `HotWorkWatch`, `AttendanceEngagement`,
  `DialogueConversation`, `CombatParticipantHold`, the three `Respiration*`. A shift is **not** among them
  (`lib/employment/Employed.ts`: clocked-on is state).
- `platform/idea/api/NarrativeLogic.ts:231–283` — `againstGrain` is the body whose trait write ran against its lean,
  and the telling is said on `self.standing` only then. `scripts/check-characterization.ts` counts
  `.imprintFromTrope(`, `RenownApi.append(`, `.adjustRegard(` / `.setRegard(`, `NarrativeApi.occurred(` only.

**Fear's producers, company's evidence, the bodies**
- `lib/hazard/Hazard.ts:306–372` — the three `resolve*` each call `spring()`, `narrateSpring(victim)`,
  `deliverHarm(victim)`.
- `platform/idea/api/CombatLogic.ts:4881` — `opts.ambush = await PerceptionApi.resolveAmbush(initiator, target)`;
  `:1167` is where an ambushed defender's poise is eroded — the ambush has a victim and a moment there.
- `lib/husbandry/Bonded.ts:245–265,771` — the bond is asked of the animal: `hasChosen(person)`, `bondWith(person)`.
  `lib/party/PartyMember.ts` — one `activePartyPath` per member.
- `lib/spatial/Containable.ts:271` — the optional `onMoved(from, to)` witness on the moved thing.
- `lib/behavior/Behaved.ts:831–867,926–932` — every `Sensor` receives `handleMessage(frame)`; the topic says speech or
  emote, and `ReactionApi.actInfo(frame.meta.commandId).subjectId` recovers who acted.
- `platform/idea/api/ConditionLogic.ts:1113–1139` `mintShadeFrom` — clones the shade, then
  `PersistableApi.forkRuntimeState(avatar, shade)`; `:1219–1270` `reembodyImpl` destructs the shade, loads the body of
  record from its snapshot, saves it. `lib/persistence/Forkable.ts` — slices by method name; `mergeSlice_<Name>` is
  also the applier on a fork's target. `platform/idea/api/SandboxLogic.ts:90` `EPISTEMIC_MERGE_ALLOWLIST =
  ['Contacts']`.
- `api/persistable.ts:229` `storedField(scope, mixin, field)` — reads one field of a stored record *"with nothing
  loaded … a question about someone who is not here"*. **There is no write twin.**
  `packages/server/src/schema/holder_snapshots.yaml` — `reset: wipe`.

**Rows**
- Species kinds on master: `packages/content/species-and-names/content/stuff/idea/species/kind/{mammal, hominid,
  cetacean, bird, fish, amphibian, arthropod}.yaml`; `species/shade.yaml` extends `…/homo/sapiens`.
  `platform/idea/species/Species.ts:979,987` — `sentient`, `sleeps`.
- **idea-rows' end state** (`git show origin/build/idea-rows:…`): `kind/animal` (new, parent of mammal, bird, fish,
  amphibian, arthropod), `kind/plant`, `kind/fungus` **in base-library**; `kind/hominid` states `sentient: true`; the
  bee (`…/apis/mellifera`, trade-apiculture) and the silkworm extend `kind/animal` directly; the tutor-bot
  (`constructa/metallica/tutor-bot/mk-iv`) has no kind; the hog is `…/suidae/sus/domesticus` in species-and-names.
- Conditions: `…/platform/idea/Condition/metabolism/anaesthesia.yaml` (`signature: [{ kind: sedation, atStage: 2 }]`),
  `…/metabolism/collapse.yaml`, `…/dormancy/asleep.yaml`.
- The Sunken Delve is the `newbie-wilds` pack: `content/world/newbie-wilds/delve/vestibule.yaml` (the mouth, a
  `Locale`: *"the corridor runs north into the dark"*) and `corridor-1.yaml`; its dart is the commons'
  `packages/content/generic-objects/content/stuff/thing/traps/step-dart.yaml`.
- Tropes: `packages/content/morality-commons/content/tropes/` — 20 rows.
- Staging: `…/platform/cmd/system/testharness.yaml` has `afflict`, `soil`, `body`, `body-wound`, `body-kill`,
  `clock-advance`, `species`. Nothing sets a trait position, a reserve level or equanimity. Wire files are
  `packages/wire/tests/<name>.dirty.wire.test.ts` with `DIRTY_REASON` and `declareFile({ packs })`;
  `tropes-no-roster.dirty.wire.test.ts` is the precedent for a world without the moral pack.

**W0 checks** (not opened, or opened and inconclusive) — each with what the build does if it fails:

| check | if it fails |
|---|---|
| an NPC's `say` frame carries `meta.commandId` (`lib/behavior/BrainMoves.ts` shows none by grep) | company from Dave is dead: root the brain's move so its frame carries one (the fix is in how the move is rooted, never a second subject path). Stop and re-plan W4 if that is more than the move's root. |
| `LookController` has a single success point for a looked-at target | the call to `behold` goes at each success branch; if there are more than three, add it to the model method they share instead |
| a server shutdown destructs, or otherwise visits, a live shade | the handback (D4) also runs from the shutdown capture's walk of live hosts; if neither reaches a shade, stop and re-plan D4 |
| `PartyMember`'s read of the active party is a method | use it; a field read from another Stuff is not allowed — add the getter |
| the registry lets a framework-fired reason end an engagement whose `interruptibleBy` omits it | `lost-the-thread` joins the framework-intrinsic set |

## ⭐⭐ New substrate

| new thing | ledger row | reuse / generalize / new |
|---|---|---|
| **`EquanimityMixin`** (`lib/mind/Equanimity.ts`) | *the meter's stock*, *the felt word*, *one meter per person*, *fear events*, *company* | **genuinely new**, in `SleepRegulationMixin`'s shape (P21). Searched `lib/` for `equanim`, `stress`, `composure`, `morale`: only `Sharpness`'s unused input, `Morale` (derived, per fight) and the three composures. |
| reserve key `equanimity` | *the meter's stock* | **reuse** `ReservedMixin`. |
| `CoupledConsumer.throttle?: number` | *its recovery*, *body throttles* | **generalize** by one optional field. |
| `HygieneMixin.isFilthy()` | *body throttles* (filth) | **new method**. |
| `FeltLadder` — a `better` answer (opt-in) | *the felt word* | **generalize**. |
| `PalateMixin.takeMouthful(food)` | *liking* | **generalize**: `Eating`'s private `readBeforeEating`, promoted. |
| `MouthfulController` (`platform/idea/cmd/bulk/`) | *liking* | **new base class**, base-only like `ManualBuildController`: holds `wentDownLine` so `eat` and `drink` word a liking with one sentence table. |
| `Species.mind` | *has a mind* | **new field**, on idea-rows' kinds. |
| `VisibleMixin.frightens` | *fear events* (authored) | **new field**. |
| abort reason `lost-the-thread` + the registry's span | *the long act's span* | **reuse** `AbortReasonRegistry` and the shipped `ExerciseActivity` declaration; the span is new registry behavior. |
| **`PersistableApi.storeField(scope, mixin, field, value)`** | *one meter per person* | **genuinely new static** — the write twin of the shipped `storedField`; searched `api/persistable.ts`'s sixteen statics. Needed because a shade persists nothing and its person's body is not loaded while they are dead. |
| condition row `/platform/idea/Condition/mind/faint` | *the break* | **reuse**: the shipped `sedation` signature. |
| `AppSettingKeys.mind*` + `settings/mind.yaml` | — | **reuse** the dial pattern sleep uses. |
| `testharness mind`, `testharness trait`, `testharness reserve` | — | **new subcommands** on the existing verb. |
| help topics `equanimity`, `the-break`; `docs/subsystems/mind.md` | — | content and the subsystem doc. |

**No new logic singleton, registry, catalogue, hook, document kind or player command.** One new mixin, one Api static,
one controller base. Every ledger row is accounted for: those above, plus `Palate.liking`, `consciousnessRead`,
`sleepThroughAbsence`, `againstGrain`, `getComposureFactor` and `Sharpness`, reused in the decisions.

### P10–P13, per item

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 no synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| `EquanimityMixin` | n/a — state and rules | n/a | nothing holds a mental stock | its own header: *how steady this mind is* |
| `jolt(size, cause)` | n/a | producers narrow and call one method | not `afflict` (no condition), not `adjustReserve` (scales, coalesces, may break) | the mixin |
| `behold(sight)` | n/a | the mind asks any sight the same question | not `look` (an act of the giver's; this is what the sight did to you) | the mixin — the habituation record is the mind's |
| `CoupledConsumer.throttle` | n/a | the chain multiplies whatever each states | the chain's throttles are body-wide; this is the consumer's | *one reserve the keystone rebuilds* |
| `Hygiene.isFilthy()` | n/a | n/a | `handCleanliness` is hands only | *the body's hygiene* |
| `Palate.takeMouthful` | n/a | `eat`, `taste` and `drink` call it alike | replaces `readBeforeEating` (deleted) | *what this mouth makes of a thing* |
| `MouthfulController` | n/a | n/a | holds the one sentence table two controllers would otherwise copy | a controller base: words, no rule |
| `Species.mind` | a row field, read off the species | n/a | not `sentient`, not `sleeps` | *what a kind of body is* |
| `Visible.frightens` | a scalar on the thing's own row | read by the acts that already walk `Visible` | none | a property of a **sight** (D9a) |
| `lost-the-thread` | n/a | n/a | not `cancelled` — not the actor's choice, must not record abandoned work | the activity vocabulary |
| `PersistableApi.storeField` | n/a | n/a | not `capture` (needs a live host) | the Api whose sentence is *the record is opaque to everybody but this Api* |
| `faint` row | a `Condition` row | n/a | not `collapse`, not `asleep` | conditions |

P17: **no new global event and no broadcast.** The break's room line is one scene to the place's occupants; company
rides frames a `Sensor` already receives.

## ⭐⭐⭐ The surface, by kind

### Api statics
- `PersistableApi.storeField(scope: string, mixin: string, field: string, value: unknown): Promise<void>` — on the Api
  that already owns `storedField`; gated `FromTemplate` to the shade's class and tests (a participant contract, not
  `ApiOnly`): nothing else has a reason to write a record it has not loaded.
- `TestHarnessApi.setMind`, `seedTrait`, `setReserve`; `bodyReport` gains `mind` (level, word) and `sharpness` (in a
  fight).

### Mixin methods — `EquanimityMixin`

Hosts: `lib/character/Avatar`, `CastMixin`, `platform/agent/Mercenary`, `platform/agent/Beast`,
`lib/creature/KeptAnimal` (D1).

| method | what | not P1 / P12 / P13 |
|---|---|---|
| `installEquanimityReserve(): void` | the reserve, if this kind has a mind and it is absent | `installSleepReserve`'s shape |
| `hasMind(): boolean` | the species declares one | the row's answer |
| `equanimityBand(): EquanimityBand` | `steady · unsettled · frayed · ragged`, brought current | `sleepinessBand`'s twin |
| `reconcileEquanimity(): void` | own stamp: company, afterglow, and a bodiless mind's passive recovery | own clock, like `reconcileSleep` |
| `jolt(size: Jolt, cause: JoltCause): Promise<void>` | **the one spend** | the only writer that lowers the stock |
| `behold(sight: Stuff): Promise<void>` | an authored sight, at most once a game day | the one reader of `frightens` |
| `equanimityFactor(reader: 'sharpness' \| 'composure' \| 'mana'): number` | the bite, by word | three readers, one question |
| `longActSpanS(): number \| null` | how long a long act runs now | the registry's one question |
| `noteCompany(other: Stuff): Promise<void>` | an exchange with `other`, here, now | the company read's only writer |
| `forkSlice_Equanimity()` / `mergeSlice_Equanimity(slice)` | the level, carried into a shade or a circle body | `Forkable`'s convention |
| overrides (chain `super`): `coupledConsumers`, `reconcileMetabolism`, `bodyState`, `noteBodyState`, `afflict`, `handleMessage`, `onMoved`, `takeMouthful`, `ingest`, `wake`, `comeIntoView`, `onRestored` | where the meter meets the body | each is the shipped seam for its fact |

Private: `mindThrottle()`, `breakNow()`, `comeRound()`, `armAlarm()`, `refreshTemper()`, `companySecondsIn(from, to)`.
About 25 members and 4 persisted fields — a mixin, by P21's own count.

Other classes: `Hygiene.isFilthy(): boolean`; `Palate.takeMouthful(food: Stuff): Savor | null`;
`Caster.coupledConsumers` states `throttle`; `Caster.getComposureFactor` multiplies the factor in;
`ShadeAvatar.onDestruct()` hands the meter back (D4).

### Protocols / interfaces
`CoupledConsumer` (+`throttle?`); `BodyState` and the wire `bodyState` (+`mind?`). `ExerciseActivity` is implemented
by more engagements (D11), unchanged. No new protocol.

### Value classes
None. `Jolt = 'start' | 'fright' | 'shock'`, `JoltCause`, `EquanimityBand`, `MindFeed` are types in
`lib/mind/Equanimity.ts`.

### Documents, kinds and catalogues
None new. One `Condition` row, two help topics, one settings file.

### Fields

| field | host | persisted | collection · reset | empty on |
|---|---|---|---|---|
| `reserves.equanimity` | the five composing classes | with the body's reserves | `holder_snapshots` · wipe | no host that has a mind |
| `equanimityStampS` (`clock: 's'`) | `EquanimityMixin` | yes | same | 0 until first read |
| `faintUntilS` (`clock: 's'`) | `EquanimityMixin` | yes | same | 0 except during a faint |
| `frightSeen: Record<string, number>` | `EquanimityMixin` | yes (D9a) | same | `{}` on every mind that has met no marked sight today |
| `_afterglowUntilS`, `_afterglowStrength`, `_company`, `_boldWeight`, `_companyWeight`, `_sleptDrunk`, `_ladder`, `_alarm`, `_lastJolt` | `EquanimityMixin` | no (runtime) | — | — |
| `mind` | `Species` | row data | — | every plant and fungus (the class default) |
| `frightens` | `Visible` | row data | — | nearly every visible thing (D9a) |

None of the persisted values mirrors or owes against a collection with another reset rule.

### Retired
`Eating.readBeforeEating` (→ `Palate.takeMouthful`); `EatController.wentDownLine` (→ `MouthfulController`). The
sentences in `Sharpness.ts` and `Morale.ts` that call the composure seam inert. reserve.md's *"endurance's mirror"*
for mana.

### The command layer
**The command sheet is empty, and so is this.** No view, verb or option for players. `EatController` and
`DrinkController` extend `MouthfulController`; `drink` calls `takeMouthful` and appends the same liking sentence `eat`
gives. `LookController` calls `giver.behold(target)` after a successful look — a call, no rule. The three
`testharness` subcommands are scaffolding in the `system` category.

### Names
- `Equanimity` / `equanimity`, `lib/mind/`, `jolt`, `behold`, `faint`, `mind:`, `frightens:`, `storeField`,
  `MouthfulController` — each grepped across `packages/server/src/mud`, the packs' `src/`, the command categories and
  `docs/subsystems`: free.
- `steady` ⚠ is also a mana band word in `Caster.getFacultyView`; they never share a line (mana is on `spells`).
- `composure` is **not** used for anything new.

## ⭐⭐ A shared mechanism changed — the consumer census

| mechanism | the change | every reader (grep, 2026-12-05) | drive step |
|---|---|---|---|
| **`coupledRecovery`** | each consumer's gain is multiplied by its own `throttle ?? 1` | `endurance` (breath, `canExert`, the run that breaks), `mana` (`Caster`), `equanimity` (new). `Metabolic.coupled.characterization.test.ts` holds the shipped behavior. | 3, 8; and step 3 asserts the hungry twin's **breath** recovers as fast as the fed twin's (endurance is untouched) |
| **`Caster.coupledConsumers` / `getComposureFactor`** | mana's entry states a throttle; the factor gains a multiplier | `MagicLogic.composureFactorOf`, `Caster.getFacultyView` (`spells`), `reconcileFaculty` | 8 |
| **`Sharpness`** | `composure` is passed | `CombatLogic.sharpnessFor` (blows, fog, `combatStateLineFor`), the gym benches | 7, 16; W5 runs `pnpm test:gym` once — a bench fighter is steady, so no number may move |
| **`SchedulerRegistry`** | an engagement that is work may end early with `lost-the-thread` | every `ExerciseActivity` after D11: `ManualBuildStep` (all planned acts and the step verbs), `CastActivity`, `StudyActivity`, `OperationEngagement`, `TendingEngagement`, `Journey`, `WheelEngagement`. Every other engagement is untouched by construction. | 6 (a carve); one registry test per implementing type, and one per non-implementing type proving it is never cut |
| **`ExerciseActivity`** | more implementers, all with `exercise: null` | `SchedulerRegistry.isExerciseActivity` (needs a real `Exercise`, so no new abandoned-work record and no new trope match) | 13's without-the-pack half; a registry test |
| **`bodyState` / `noteBodyState` / the BODY row** | one more key and ladder | `Creature.subscribableFields`, `Cards.ts` self card, `Shelf.tsx` | 1, 2 |
| **`Vitals.afflict`** | a trauma record also jolts | `ConditionApi.inflict`, hazards, combat, `testharness body-wound`, the corpse's `adoptMaterialState` (a corpse has no mixin) | 2 |
| **`handleMessage`** | a mind notes who spoke | `Behaved` (brains), `Avatar` (delivery) — both chain `super` | 4, 5 |
| **`eat` / `drink` / `taste`** | the mouthful goes through `takeMouthful`; `drink` gains the liking sentence | `EatController`, `FeedController`, `DrinkController`, `SipController`, `TasteController`, the NPC `eats` behavior | 4, 11 |
| **Species rows** | `mind` on the kinds | `Species` appliers, `rows:diff`, `lint:row-repeats` | 16, 14 |
| **Fork slices** | one more slice | `mintShadeFrom`, the sandbox crossing, `reembodyImpl` | 14, 15 |
| **`ShadeAvatar` teardown** | an `onDestruct` where there was none | sign-out, `reembodyImpl`, the circle's force-exit of a dead player (`ConditionLogic.ts:509`) | 14 |

**A class that gains a mixin changes which walks reach it:** no host changes where it lives or which list it is in.
The one new walk is over a place's contents at a death (D9). **P20:** nothing moves off a row; `mind` is new and read
through the species object, never by a row query (W1 greps `findWhereDataHas` and the gates for `mind`).

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** Sleep pressure (`SleepRegulationMixin`) — mirrored, dials included. Endurance and
  mana (coupled recovery) — joined. `ExerciseActivity` (*this engagement is work*) — reused as the long-act
  declaration. `storedField` — given its twin. `Morale` — left alone. `NPC.discomfort` — the same body states as
  behavior urgencies, a different question.
- **C2 — Unifying, or adding a head?** `readBeforeEating` → `takeMouthful` and `wentDownLine` → `MouthfulController`:
  both originals **deleted** in W4. No survivor.
- **C3 — Generic names.** None.
- **C4 — Look-alikes after this build.** `SleepRegulationMixin` and `EquanimityMixin` — intended siblings.
  `sleepThrottle` and `mindThrottle` — intended (the body's; the consumer's). `storedField` / `storeField` — a pair.
  `NPC.discomfort` and `mindThrottle` both read hunger, thirst, cold, tiredness — **debt at a third reader** (C6).
- **C5 — Deliberate divergence.** Equanimity costs no satiation or hydration in the chain (D6): the surface prices
  recovery in hours, and *starving* must halve it, not stop it. `Morale` does not read the meter (D15). A bodiless
  mind's passive recovery is the mixin's own, not the chain's (D6) — the chain is the body's.
- **C6 — Fault lines for the Api pass.** `DrinkController` still does the transfer and `ingest` itself (no body
  `drink()` beside `eat()`); `discomfort` vs `mindThrottle`; `Caster` narrowing to a mixin its own subclasses compose.
  Log in api-normalization-slate Part 8 at `/finalize`.

## Plan-level decisions

**D1 — Host: five composition points, no guard.** `EquanimityMixin` composes on exactly the classes whose instances
are a mind: `lib/character/Avatar` (all three bodies), **inside `CastMixin`** (`SingletonMixin(NamedMixin(
EquanimityMixin(Base)))`), `platform/agent/Mercenary` (`PartyMemberMixin(EquanimityMixin(NPC))` — a hired party member
is a person), `platform/agent/Beast` (so `DraftAnimal`) and `lib/creature/KeptAnimal` (so `Fish`, `WorkingAnimal`).
No single point gives the set: `NPC` and `Actor` include every `Extra`; `Creature` includes corpses, silkworms and
ranched stock. `Extra`, `Livestock`, `Silkworm` and `Corpse` compose nothing and need no code. `Equanimity.hosts.test.ts`
walks every instanceable agent class (kernel and packs) and asserts the set, so a new root that forgets fails a test.

**D2 — The species gates and feeds it; sentience splits the person half.** `Species.mind: readonly MindFeed[] | null`
(class default `null` = no mind). A row writes a list, `mind: []` (a mind with no body) or `mind: none` (over an
inherited list); `setMind` **throws** on an unknown word. With no mind the mixin installs no reserve and answers
`steady` / 1 / `null`. The word and its cue, the break, the span and the trait weights apply only where the species is
`sentient` (the shipped flag `Morale` gates on), so *an animal never faints and has no word* is a row fact. Rows after
idea-rows:

| row | pack | line |
|---|---|---|
| `kind/animal` | species-and-names | `mind: [hunger, thirst, tiredness, pain, cold, filth]` — inherited by every animal and people |
| `kind/plant`, `kind/fungus` | species-and-names, base-library | **nothing** — the class default is no mind; a stated `none` is a default-equal line `lint:row-repeats` cuts |
| `apis/mellifera`, `bombyx/mori` | trade-apiculture, trade-sericulture | `mind: none` |
| `species/shade` | species-and-names | `mind: []` |
| `constructa/metallica/tutor-bot/mk-iv` | species-and-names | `mind: []` |

**D3 — The stock is a reserve, read stored.** Key `equanimity`, 0–100 `%`, theme `'mind'`, `floorEffect: null`,
installed full. Bands: steady ≥ 75, unsettled ≥ 50, frayed ≥ 25, ragged below; a band is left upward only 2 points
past its line, so a level resting on a line does not speak twice. Read as `this.reserves[KEY]`, never `getReserve`.

**D4 — One meter per person.**
- *Primary body:* the reserve and the stamps are in its `holder_snapshots` record.
- *Circle body:* the crossing's fork carries the slice in; `Equanimity` is **not** added to
  `EPISTEMIC_MERGE_ALLOWLIST`, so exit discards it. A test pins the allowlist.
- *Shade, in:* `mintShadeFrom`'s `forkRuntimeState` carries the slice (the mixin's `mergeSlice_Equanimity` is the
  applier), at death and at every login while dead.
- *Shade, back — one path for re-embody, sign-out and shutdown:* `ShadeAvatar.onDestruct()` (chaining `super`) reads
  the person's stored `reserves` (`PersistableApi.storedField(identity, Mixins.Reserved, 'reserves')`), sets its
  `equanimity` entry to the shade's, and writes it back with `PersistableApi.storeField`. Fire-and-forget, as
  `Avatar.onDestruct`'s own save is. `reembodyImpl` **also** applies the slice in memory to the restored body before
  its `save()`, so the two writes carry the same value and their order cannot matter. A linkdead shade is still
  standing and loses nothing. (W0 checks the shutdown path.)

**D5 — Restart and absence.** Step 18 is the snapshot. Step 17 needs no code in `Character`: `sleepThroughAbsence`
shifts `equanimityStampS` and runs `reconcileMetabolism` asleep and lying, where the chain's consumer gains at the
place's rest quality. Company and afterglow are runtime and do not cross an absence.

**D6 — Passive recovery is one more coupled consumer; a bodiless mind recovers on the mixin's clock.** The mixin's
`coupledConsumers()` appends `{ key: 'equanimity', unit: '%', maxPerMin, satiationCost: 0, hydrationCost: 0,
throttle: this.mindThrottle() }`. The chain supplies posture, rest quality (*sleep restores, a bed beats rough
ground*), thirst (the existing throttle) and tiredness (¾, ½ — the shipped numbers). `reconcileEquanimity()`, which
the mixin's `reconcileMetabolism` override runs **first and regardless**, integrates company and afterglow on
`equanimityStampS` — and, for a body the chain never runs (`!isLivingBody()`: the shade), passive recovery at the
reference rate with no factor at all: no posture, no rest, no throttle, because there is no body. The test is the one
`Metabolic` itself uses, not a species name. Zero fuel cost is deliberate (C5). The mixin composes inside `Caster`, so
the consumer order is endurance, equanimity, mana; with no fuel cost the order changes nothing.

**D7 — The new throttles are the consumer's own.** `mindThrottle()` multiplies, for each feed the species lists:
hunger (hungry ¾, starving ½), pain (sore 0.9, hurting ¾, agony ½), cold (`isShivering()` ¾), filth (`isFilthy()`
0.9). `thirst` and `tiredness` are valid feed words whose throttles are the chain's. Endurance and mana state no
throttle of this kind and recover as today.

**D8 — Drink.** *Relief:* the mixin's `ingest` override, after `super`, credits `reliefPerGram × grams of ethanol
swallowed × (1 − tolerance%)` and says `The <drink> takes the edge off.` when it credits anything — each swallow, as
the surface now says. *The night:* while the body is asleep with alcohol at or above the first band, **this
consumer's** throttle is halved and `_sleptDrunk` is set; the `wake` override says `You wake, but the sleep did you
less good than it should have.` once. The `sleep` stock, endurance and mana are untouched.

**D9 — Fear is one method; producers narrow and call it.** `jolt(size, cause)`: ignored unless conscious; spends
`start · fright · shock` (10 · 30 · 60 as seeded), × the boldness weight (0.6 bold … 1.4 cautious; 1 with no traits;
refreshed from `traitPosition('boldness')` in the call, which is why it is async); **coalesces** — a second jolt in
the same game second spends only its excess over the first and says nothing more (a dart is a trap *and* a wound; the
transcript shows one line); says the size's line on `self.body` (`You start.` · `Your heart is hammering.` · `A cold
shock goes through you.`) unless it breaks (D10); then `noteBodyState()`. Producers:

| producer | seam | size |
|---|---|---|
| a wound | the mixin's own `afflict` override, for a `trauma` record `super` accepted | severity < 0.2 start · < 0.5 fright · else shock |
| a trap | `HazardMixin.narrateSpring` → the victim | the hazard's own `frightens ?? 'fright'` |
| an ambush | `CombatLogic` where the ambushed defender's poise is eroded (`:1167`) | fright |
| a death seen | `ConditionLogic`'s die choreography → each conscious mind in the place; only when the dead is `sentient` | shock |
| a pet or companion's death | the same site → a mind in the place the dead animal `hasChosen`, or one sharing the dead's active party — one jolt, not two, for a party member who was also seen | shock |
| an authored sight | `behold` (D9a) | the row's |
| against the grain | `NarrativeLogic`, beside the telling | fright |

**D9a — `frightens` is on `VisibleMixin`, and habituation is the mind's, persisted.** `Visible.frightens: Jolt | null
= null`, authorable; `setFrightens` throws on an unknown word. It is a property of a **sight**, read by the acts that
already walk `Visible` — arriving (`onMoved` beholds the place), `look` (the controller's call), a hazard springing —
and its empty default on most hosts is the accepted quiet-empty share `illustration` already has there. `behold(sight)`
reads it, skips if `frightSeen[key]` is under a game day (86,400 s) old, else stamps and jolts. The key is the sight's
`getIdentityPath()` (stable across a restart; two clones of one row are one sight). **Persisted, not runtime:** an
Avatar is destructed at sign-out, so a runtime record would let the same doorway frighten again on every login, and
the rule is *once per game day*. It rides the body's snapshot, is wiped with it at the nightly reset (no older than
the rule needs), and entries past a day are pruned at each write, so it holds at most the marked sights met today.
A sprung trap is not an authored sight for this purpose: it is spent, and jolts whenever it springs.

**D10 — The break.** In `jolt`, a `shock` arriving on a mind that is **already ragged**, `sentient`, conscious and not
dying breaks it: afflict `/platform/idea/Condition/mind/faint` (signature `sedation`, no observable signs — an
onlooker's `assess` reads the shipped *unconscious*), set `faintUntilS = now + 45` game seconds, arm the alarm, say
the two lines. The alarm — or the first reconcile past the stamp, so a restart mid-faint comes round — relieves it and
says the two come-round lines. The spend still lands, so both come round ragged. A `Cast`, a `Mercenary` and a player
can; an `Extra` has no mixin and an animal is not sentient.

**D11 — The long act's span is the registry's, for engagements that are work.** `longActSpanS()`: none at steady and
unsettled, an hour at frayed, a quarter hour at ragged. The declaration is the shipped one, `ExerciseActivity` (*an
engagement that IS WORK … a fight or a conversation is simply not one*): an engagement that owns an `exercise`
property is work. At `start`, for an actor with a mind and a span: a **durative** work engagement longer than
`mind.longActSec` (300 game seconds) and longer than the span, or a **sustained** work engagement, gets a second
clock handle at the span that terminates it with `lost-the-thread`; the registry then says `You lose the thread and
stop.` to the actor on `self.body`. Each engagement's own `onAbort` does what it does for any interruption — nothing
is banked, nothing is resumable, and starting the act again starts it. Exertion is pro-rated as for any terminate.
**The reason is not in `OWN_ENDINGS`**, so no abandoned-work record is written. Deterministic: a function of the band
at the start, exertion's reach shape. Implementers after this build: `ManualBuildStep` (already), and — each stating
`exercise: null`, a pure declaration that records nothing — `CastActivity`, `StudyActivity`, `OperationEngagement`,
`TendingEngagement`, transport's `Journey`, trade-cordage's `WheelEngagement`. Walking, talking, fighting, breathing,
belaying, sailing and watching declare nothing and are never cut. A shift is not an engagement, and the requirements no longer list it.

**D13 — Company.** The mixin's `handleMessage` override: for a speech or emote frame whose subject
(`ReactionApi.actInfo`) is another body with a mind in the same place, both conscious — `this.noteCompany(subject)`
and `subject.noteCompany(this)`. `noteCompany` reconciles, stamps `_company[identity] = now`, and refreshes the
sociability weight (0.5 shy … 1.5 gregarious; 1 with no traits). `reconcileEquanimity` credits `companyPctPerH ×
weight × hours` for the part of the gap in which some stamped companion is within 1800 s of their stamp, still here
and conscious. `onMoved` reconciles and clears the map. A runtime `Map` — nothing durable, by design. An animal's
company is its keeper by the same path: the bonded animal hears the frame.

**D14 — A liked mouthful.** `takeMouthful` returns the `Savor`; the mixin's override sets an **afterglow** when
`liking.score > 0`: strength = score × need (1, or 1.5 when `hungerRaises()`), lasting 1800 s, `max`-ed with any in
force — never stacked. `reconcileEquanimity` credits `afterglowPctPerH × strength` while it lasts.

**D15 — Readers.** `equanimityFactor`: sharpness and composure `0.95 · 0.85 · 0.7`, mana `0.75 · 0.75 · 0.5`.
*Sharpness:* `sharpnessFor` passes `composure: MixinApi.isEquanimity(c) ? c.equanimityFactor('sharpness') : 1` and
stays memoized — the word at the fight's start sets the edge, as the surface says. *Magic:* `getComposureFactor()`
multiplies the factor in; mana's consumer states it as `throttle`. *Animals:* only sharpness can reach one. *Morale:*
untouched — a deferred seam.

**D16 — The word.** `bodyState()` adds `mind` (absent at steady, and for a non-sentient body); `noteBodyState()` notes
it on a `FeltLadder` built with the new option and says the table's line (`worse` → the band's worsening cue; `better`
→ the reached band's recovery cue; `recovered` → `You feel steady again.`). The client pushes `b.mind` after
`b.sleepiness`. While watched, the mixin arms one game-clock alarm at the next band line (closed form, 60 s to an
hour) so an idle player hears the change — `armSleepAlarm`'s shape.

**D17 — The numbers are operator dials exactly as sleep's are.** Sleep's are `AppSettings` keys with a code fallback
(Grounding), so the mind's are too: `AppSettingKeys.mind*` (`mind.recoveryPctPerH`, the three band lines, the three
jolt sizes, `mind.companyPctPerH`, `mind.afterglowPctPerH`, `mind.reliefPerGram`, the throttle and reader tables,
`mind.longActSec`, `mind.faintSec`), each with its entrenchment tier (B, as sleep's), seeded in
`packages/content/platform/content/settings/mind.yaml`, read through the file's own `dial(key, fallback)`. Seeds:
recovery 9.4 points an hour at the reference (seated, rest quality 1 — frayed's middle to steady in four hours; the
chain's `maxPerMin` is that ÷ 60 ÷ 0.6); company 12/h; afterglow 12/h at strength 1; relief 0.5 per gram. W6 tunes
the seeds against the drive; unit tests pin the arithmetic, not the numbers.

## ⭐⭐ Host placement

| thing | host | what composing it claims | yes-share |
|---|---|---|---|
| `EquanimityMixin` | `Avatar`, `CastMixin`, `Mercenary`, `Beast`, `KeptAnimal` | *this is a mind* | all — every species these bodies wear inherits `kind/animal`, bar the tutor-bot (`mind: []`, still a mind). No guard. |
| the person half (word, break, span, traits) | inside the mixin, on `species.isSentient()` | a person's mind is felt and can break | row data: every people yes, every animal no |
| `Species.mind` | `Species` | a kind of body has a mind, or not | animals yes (about 45 of 88), plants and fungi no by default |
| `CoupledConsumer.throttle` | the consumer record | a consumer may have a rate of its own | 2 of 3 |
| `Hygiene.isFilthy` | `HygieneMixin` | a body can be filthy all over | every body |
| `Palate.takeMouthful` | `PalateMixin` | a mouth takes a mouthful | every body that eats |
| `frightSeen` | `EquanimityMixin` | a mind remembers what startled it today | every mind; empty on most |
| `Visible.frightens` | `VisibleMixin` | any sight may frighten | a handful of rows; the empty default is the same accepted share as `illustration` on that mixin (D9a) |
| `ShadeAvatar.onDestruct` | `ShadeAvatar` | a shade hands its mind back | the only body that persists nothing and stands for a person who does |

The corpse has no `mergeSlice_Equanimity`, so the death fork cannot hand a mind to a body.

## Convention conformance

- **`props:` / `cast:`** — fixtures and Delve rows use them; no `populates:`, no `container:`.
- **Locations, not rooms** — `behold` fires on arrival in a *place*.
- **Path pattern and axes** — the mixin is kernel `lib/mind/`; the condition row and settings are the platform's;
  species lines sit where their rows live; fixtures under `/world/testbed`.
- **Module scope declares** — constants and types only; the reserve is installed by the composer's constructor and
  `onRestored`, alarms from `comeIntoView`.
- **Import boundary / module categories** — one mixin, one controller base, three test controllers, rows. No new Api,
  logic singleton, free exported helper or category. `storeField` is a static on an existing Api with its logic in
  `PersistableLogic` (the split is kept).
- **Verbs on objects** — `mind.jolt(…)`, `mind.behold(…)`, `mind.noteCompany(…)`.
- **Privacy** — TypeScript `private` with `_` for runtime state (a mixin on a proxied host cannot use `#`).
- **Inter-Stuff contract** — methods only; W0 adds a getter if the party read is a field.
- **American English** throughout.
- **P3 refuse / skip / throw** — an unknown `mind:` or `frightens:` word throws at apply; a body with no mind skips
  (steady, 1, `null`); a jolt on an unconscious mind is a skip; the fire-and-forget `jolt` from the sync `afflict`
  override and the shade's handback both catch into `DiagnosticApi`, never swallow; `storeField` on a scope with no
  record throws.
- **P4 no duck typing** — `Mixins.Equanimity` + `MixinApi.isEquanimity`; work is detected by the declared
  `ExerciseActivity` property the registry already narrows on, with a typed guard beside `isExerciseActivity`. The
  `typeof` probes at `Caster.ts:257` and `Exerting.ts:507` are not copied (`lint:duck-typing` may fall, not rise).
- **P5 the mixin decides** — controllers word answers; the registry asks the actor one question.
- **P6 persistence** — four persisted values, all on the body's own record (the Fields table says which collection,
  its reset, the dependency and the empty share for each).
- **P7 load on use** — `mind` off the species the body already holds; `frightens` off the thing entered or looked at;
  the faint row by `ensure` at the break. No boot entry, no search.
- **Gates:** `lint:family`, and by name `lint:mixin-names`, `lint:mixin-clusters`, `lint:instanceable`,
  `lint:row-repeats`, `lint:characterization` (counts unchanged), `lint:duck-typing`, `lint:view-keys`,
  `lint:command-views`, `lint:reason-rows`, `lint:data-ideas`, `lint:module-scope`, `lint:imports`,
  `lint:test-bootstrap`, `lint:schema`, `lint:reachability`, and whichever gate holds the `AppSettings` key ↔ yaml ↔
  tier agreement (found in W0 from `lint:family --list`).

## Waves

Each ends at a commit, green on `pnpm test:near` + the touched packs' vitest + `lint:family`.

### W0 — the gate
1. `./tools/wt-status`. Branch `build/mind` from `origin/master` — **do not wait for idea-rows** (owner, 2026-12-05:
   it is ~3 hours out). Its kernel overlap with this build is three files (`Species.ts`, `Creature.ts`,
   `SpeciesLogic.ts`); everything else it does is rows.
2. Run the five *W0 checks*; correct this plan in place.
3. Run `Metabolic.coupled.characterization.test.ts`; record it green.
**Commit:** `plan(mind): W0 — grounded`.

✅ **W0 done (12-05).** Branched `build/mind` from `reqs/mind` (= master + these docs). Characterization 7/7 green.
The five checks:
1. **An NPC's speech carries no `commandId`** — a brain's `ctx.say` calls `host.say` outside any command frame, and
   `Vocal` registers a reactable act only inside one; emote payloads carry no actor at all. **D13 re-planned:** company
   is noted on the **speaker's** side — the mixin overrides `say`/`whisper`/`shout` (on an ok result) and
   `emote`/`emoteFree`, and notes company with every conscious mind sharing the place (for a non-sentient listener,
   only if it `hasChosen` the speaker — the keeper). Symmetric: both sides are stamped. No frame-shape change, no second
   subject path, and players and NPCs go through the same methods. The `handleMessage` override is dropped.
2. **`LookController` has one dispatch point** (`execute`): `behold` is called there for a resolved target that is the
   place or a thing (not `look in`, not a detail).
3. **Shutdown does not visit a shade** (the sweep skips hosts that opt out of persistence; nothing destructs it).
   **D4 re-planned:** the shade also hands the meter back **whenever its word changes** (a band crossing — a few writes a
   session), besides `onDestruct`. A restart while dead loses only drift inside one word.
4. **`PartyMember.getActivePartyPath()`** is a method — used.
5. **The registry's `terminate` reads no `interruptibleBy`** — a framework reason ends any engagement. Pass. Note:
   `terminate` pro-rates exertion only for the own endings; `lost-the-thread` joins that list (you did the work up to
   the stop), without joining `OWN_ENDINGS`.

⭐ **The idea-rows split.** W1 lands `Species.mind` (the field, its setter and reads, the class default *no mind*) and
tests it on fixture species; **D2's row declarations on the kind rows move to the start of W6.** Before W6: idea-rows
must be on `origin/master` (`…/species/kind/animal.yaml`). Merge master into `build/mind`, resolve
`Species.ts`/`Creature.ts`, re-verify every Grounding line idea-rows touched, then write D2's rows on its kinds. Until
then no real species has a mind, so nothing outside the unit tests changes behavior. If idea-rows has still not landed
when W5 is done, stop there and report — never write the declarations on the pre-idea-rows rows.

What idea-rows changes, from build-2 (12-05, !785), to grep for at that merge: the kinds are at
`/stuff/idea/species/kind/{animal,plant,fungus}`, with `kind/fungus` in base-library rather than species-and-names.
The bee and the silkworm **extend `kind/animal`**, so their `mind: none` overrides an inherited list rather than
stating a default. `_parentCladePath` is deleted, and kingdom is `Species.kingdom` on the kinds. `adultMass` absorbs
`baseMass`, and `thermalStrategy` is on Species. The hog is one row, the commons' `Sus domesticus`. Re-check any W1–W5
code or fixture that reads one of these.

### ✅ W1–W5 done (12-05) — build notes

Landed as one commit (`feat(mind): equanimity — one meter on every mind (W1–W5)`) plus lint fixes; the waves share one
mixin, so splitting the commit bought nothing. Decisions the build made (each also in the MR):
- **B1 — the mixin's constraint is abstract-capable** (`abstract new (...) => EquanimityHost`, the returned class
  `abstract`): two hosts compose it over abstract classes (`ShelledCharacter`, `NPC`), and `NestingConstructor` refuses
  an abstract base. `CastMixin`'s constraint narrowed to `MixinConstructor<EquanimityHost>` so it can nest it.
- **B2 — the reserve is installed lazily, not in a constructor:** a body's species is not known at construction (the
  applier sets it after), so `installEquanimityReserve()` runs at the first read and in `onRestored`. No composer
  changed its constructor.
- **B3 — company is noted by the speaker** (W0 check 1): `Vocal`'s emit and `Soul`'s room emote call
  `speaker.noteExchange()`; no `handleMessage` override.
- **B4 — the shade hands the meter back on each word change and at `onDestruct`** (W0 check 3); `storeField` is gated
  `FromMixin(Mixins.Equanimity)`.
- **B5 — no `testharness trait`:** `seedTraitClaims` is self-only, the one honest door. The drive's bold and shy twins
  are fixture Cast rows with authored dispositions (W6).
- **B6 — against the grain spends silently** (`jolt(…, { silent: true })`): the transcript's line is the trope's
  telling, and *Your heart is hammering.* would be a second, wrong line. It now spends whether or not the trope has a
  telling.
- **B7 — `taste` takes no mouthful:** only `eat` and `drink` call `takeMouthful`; a taste is a sample, and an afterglow
  from licking a spoon is not in the surface.
- **B8 — a drink's relief line is queued a microtask** so it follows the verb's own *You drink the gin.*
- **B9 — `mind.*` dials** are 34 keys, tier B, in `settings/mind.yaml`; `isFilthy` is the area-weighted skin soil at the
  `soiled` line.
- **B10 — a lost thread pro-rates exertion** like the own endings, without joining `OWN_ENDINGS`.
- Surprise: inserting the new import at the TOP of `Avatar`/`Cast`/`KeptAnimal`'s import lists changed module
  evaluation order and broke `lint:does-nothing` with tsx's `__name` (a cycle through `Vitals`); imports go last.

### ✅ idea-rows merged (12-06, acd0cde6ae)

Master merged into `build/mind`: its `kind/animal` took the mind line (the build's own interim `kind/animal`, written on
the old kinds, was replaced by idea-rows' — the seven kind-row conflicts resolved to theirs plus the line), `kind/hominid`
keeps `filth`, and the bee and the silkworm — now under `kind/animal` — state `mind: none`. Rows test and the row gates
green.

### ✅ The content review, built (12-05, after the MR opened)

The owner walked all seventeen examples through the lenses (requirements § *Content review*) and they were rebuilt:
- **Surprise sizes fear.** A wound: none for consent (an operation hold; a non-lethal bout you opened — `terms.consented
  && non-lethal && initiator === you`), one size smaller in any other fight, full otherwise and when ambushed. A trap you
  perceived or placed: one smaller (read before the spring). The ambush: a start for every mind in the place that does
  not perceive the attacker (in the mind's `onSessionEntered`). A death: perceived only; the killer (the attribution's
  `killer`) a fright; a companion = the bond or regard ≥ `mind.companionRegard`.
- **Habituation**: `frightSeen` holds `{ steps, at }`; a day's meeting takes a size off, capped where the sight reaches
  nothing; a week away gives one back.
- **Against the grain** by band (defined start, entrenched fright), symmetric — the reason in mind.md.
- **Feeds**: `heat` (overheating regime) added; `filth` moved to `kind/hominid`.
- **Sleep** ×`mind.sleepFactor` on the consumer's `maxPerMin` (the throttle clamps to 1, so the factor rides the rate).
- **Company**: `noteUtterance(speaker)` on every mind in the place, called by the speaking verbs whoever spoke (Extras
  included); two-way (heard ∧ spoke-among within the window); a negative-regard speaker is not heard as company.
- **Drink**: relief integrated over the dose against the Widmark BAC it brings (taper to 0 at `mind.reliefNoneBac`);
  the line once a bout.
- **Composure** in the Reeve Line's slope (`m · e`), floor kept; a line in arcane-science.md.
- **Mana** 0.9 / 0.75 / 0.5.
- **The long act** is a stretch (×1.5 / ×2) on durative work longer than `mind.longActSec`, applied by the registry to
  the completion clock, the progress fraction and the started note; `lost-the-thread` and the span are removed; the
  three sustained engagements' `ExerciseActivity` declarations are reverted (they cannot stretch). Drive step 6 drives
  `study` (a 20-minute act).
- **No faint immersed past the surface**; a climb holds no state to test (recorded); fights honest.

### ⏸ Stopped at W5 (12-05), as § W0 says — idea-rows (!785) open and mergeable, not on master

Done ahead of it, none of it on the rows: the Delve mouth's `frightens: start`; the testbed's mind fixtures
(`agent/mind-witness` kind — Cast over the stand-in — with `mind-plain` Pell, `mind-bold` Bram, `mind-shy` Wren, and
`mind-hireling` a Mercenary); the player guide `base-library … wiki/guide/equanimity.md` (the help topics' home — the
sleep build's precedent is a guide page, so the plan's two help topics are its sections); `docs/subsystems/mind.md`.
**Next, once idea-rows lands:** merge master, re-check the grep list above, write D2's rows, the bowl recipe (or the
nearest shipped act over an hour), the wire drive + no-roster half + soak file, the walk, the doc paragraphs, then
`lint:family`, the MR, the suite.

### W1 — the meter, the word, the bodies (D1–D5, D16, D17)
- `lib/mind/Equanimity.ts`: the reserve, bands with hysteresis, `hasMind`, `equanimityBand`, `bodyState` /
  `noteBodyState` overrides, the fork slices, `onRestored`, the alarm. `Mixins.Equanimity`, `MixinApi.isEquanimity`.
  `AppSettingKeys.mind*`, tiers, `settings/mind.yaml`.
- Compose at the five sites; each composer's constructor calls `installEquanimityReserve()`.
- `Species.mind`, `setMind`, `getMindFeeds`, `hasMind` (D2's row edits wait for W6).
- `FeltLadder`: constructor option `{ everyStep: true }` and the `better` answer; existing ladders unchanged.
- `PersistableApi.storeField` + `PersistableLogic`; `ShadeAvatar.onDestruct`; `reembodyImpl`'s in-memory handoff. A
  test pins `EPISTEMIC_MERGE_ALLOWLIST`.
- `packages/types` `bodyState.mind?`; `Shelf.tsx` pushes it after sleepiness.
- `testharness mind <body> [<word>|<0–100>]`, `testharness pool <body> <key> <pct>`; `body` reports `mind`.
- Tests: `Equanimity.test.ts` (bands, hysteresis, each cue once), `Equanimity.hosts.test.ts`,
  `Species.mind.rows.test.ts`, `FeltLadder.test.ts`, the fork (shade in; back at re-embody, at sign-out, at shutdown;
  circle in and not back), `storeField` (round trip with `storedField`; throws with no record), a capture/materialize
  round trip.
**Acceptance:** drive steps 1, 15, 18; step 14's death and disconnect.
**Commit:** `feat(mind): equanimity — one meter on every mind, felt as a word`.

### W2 — recovery (D6, D7, D8's night)
- `CoupledConsumer.throttle`; `coupledRecovery` multiplies it. The mixin's `coupledConsumers`, `mindThrottle`,
  `reconcileMetabolism` override, the bodiless passive term. `Hygiene.isFilthy()` (total body soil over the dirty line
  in cleanliness.md § clean tiers; no new word).
- The drunken night: the halved throttle, `_sleptDrunk`, the `wake` line.
- Tests: the characterization suite untouched and green; `Equanimity.recovery.test.ts` — each throttle alone and
  multiplied, posture and rest quality, a shade recovers at the bare rate whatever is "wrong" with it, the absence
  night in a bed vs on the ground, the drunk night at half; **endurance, mana and the `sleep` stock gain identically**
  with and without hunger, pain, shivering, filth and drink.
**Acceptance:** steps 3, 17, 11's second half.
**Commit:** `feat(mind): the body slows its recovery; sleep restores it`.

### W3 — fear and the break (D9, D9a, D10)
- `jolt`, coalescing, the three lines, `refreshTemper`. The `afflict` override. `Visible.frightens`; `behold` and
  `frightSeen`; `onMoved`; `LookController`'s call; `HazardMixin.narrateSpring`; the ambush site; the die choreography
  (witnesses, the bonded keeper, the party); `NarrativeLogic` beside the telling.
- `Condition/mind/faint.yaml`; `breakNow`, `comeRound`, `faintUntilS`, the four lines.
- `testharness trait <body> <axis> <valence>` (a claim through `seedTraitClaims`; confirm `lint:characterization`'s
  counts stay).
- Tests: sizes × boldness; coalescing says one line; unconscious and dying ignore; a sight frightens once, again after
  a game day, not again after a sign-out or a restart inside the day; the break only from ragged and only on a shock;
  a non-sentient body never breaks; a restart mid-faint comes round; an `Extra` beside a death does nothing; a
  `Mercenary` faints; a party member's death shocks once.
**Acceptance:** steps 2, 9, 10, 13.
**Commit:** `feat(mind): fear spends it; a shock on an empty mind is the break`.

### W4 — restorers (D8's relief, D13, D14)
- `handleMessage` override, `noteCompany`, the company and afterglow terms, the sociability weight.
- `Palate.takeMouthful` (delete `Eating.readBeforeEating`; `eat`, `taste` and `DrinkController` call it);
  `MouthfulController` with `wentDownLine` (delete it from `EatController`); `drink` appends the sentence.
- The `ingest` override: relief by ethanol and tolerance, the line.
- Tests: company only with an exchange, only within the half hour, only while both are here and conscious; shy vs
  gregarious; an NPC counts; afterglow does not stack; relief falls with tolerance; `eat`'s outcome and words
  unchanged; `drink` words a liked, an indifferent and a disliked drink as `eat` would.
**Acceptance:** steps 4, 5, 11's first half, 12, 14's company.
**Commit:** `feat(mind): company and a liked drink restore it`.

### W5 — readers (D11, D15)
- `CombatLogic.sharpnessFor`; `Caster.getComposureFactor` and its consumer's `throttle`. Correct the two header
  comments that call the seam inert.
- `lost-the-thread` in `Engaged.ts`'s declaration merge; the registry's span handle and its line; the six
  engagements declare `ExerciseActivity` with `exercise: null` (two are in packs: transport, trade-cordage — their own
  vitest runs).
- Tests: the span by band, durative and sustained; a short work step is never cut; one test per non-declaring
  engagement type proving it is never cut; no abandoned-work record on `lost-the-thread`, and none from a cancelled
  cast or journey either (the `null` exercise); starting again runs the whole act; sharpness by band, memoized;
  composure and mana by band. `pnpm test:gym` once.
**Acceptance:** steps 6, 7, 8, 16.
**Commit:** `feat(mind): the edge dulls, mana slows, a long act runs short`.

### W6 — content, the drive, the docs
- **First:** the idea-rows merge and D2's row declarations (§ W0, *The idea-rows split*).
- **test-fixtures** (`/world/testbed`): a fighting animal and its twin (a `Beast` on a shipped species); a `bowl`
  carving recipe of two game hours; a liked and a disliked drink; a bed and bare ground; a `Cast`, a `Mercenary` and
  an `Extra` witness.
- **newbie-wilds**: `delve/vestibule.yaml` gains `frightens: start`. The commons' `step-dart` keeps the hazard default
  (a stated `frightens: fright` would be a default-equal line `lint:row-repeats` cuts).
- Help topics `equanimity` and `the-break`; `docs/subsystems/mind.md` (new file — the index lines in `CLAUDE.md` and
  the roadmap are the sweep's); correct `reserve.md`; one paragraph each in sleep.md, combat.md, magic.md,
  activity.md, metabolism.md, persistence.md (`storeField`) and mortality.md (the shade's handback).
- `packages/wire/tests/mind.dirty.wire.test.ts`, `mind-no-roster.dirty.wire.test.ts`,
  `mind.soak.dirty.wire.test.ts`; `e2e/tests/mind-walk.spec.ts`. Tune the seeds against the drive.
- B2: break every checkpoint once on purpose. Then the one full `pnpm test`, the MR.
**Commit:** `test(mind): the blocking drive and the browser walk` · `docs(mind): the subsystem doc`.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| the word | none — the BODY row and the `self.body` cue | the `self` card's `bodyState` field (already subscribed) | `bodyState().mind` | the body's own reserve | — |
| a mind at all | — | the composing class (D1) | `mind:` inherited from `kind/animal` | the species is the body's constituent, already ensured | `setMind` throws on a bad word |
| an authored fright | `go`, `look` (shipped) | none new | `frightens:` on the row | read off the place or thing in hand | `setFrightens` throws on a bad word |
| the break | — | — | `Condition/mind/faint` | `ensure` at the break (test it on a fresh boot: a cold row must not make the first faint silent) | — |
| a long act's span | the act's own verb | — | the engagement's `exercise` property | — | — |
| drink's liking | `drink` (shipped) | — | `takeMouthful` | the taste modality, as `eat` loads it | — |
| the dials | `config` (shipped) | the operator's, as sleep's | `settings/mind.yaml` | `AppApi.setting`, code fallback when unwarmed | — |
| staging | `testharness mind\|trait\|reserve` | the test world's grant | — | — | `requires: VitalsMixin` on the body arg |

Each fails closed and silent in a known way, and each has its catch: a class that forgets the mixin (the hosts test),
a kind that loses the line (the rows test), an engagement that forgets the declaration (the per-type registry tests),
a faint row not ensured (the fresh-boot test), a dial key with no yaml (the settings gate).

## Acceptance-criteria coverage

| criterion | wave |
|---|---|
| no word when nothing is wrong; one appears, spoken once, after a fright | W1, W3 |
| the same fright moves a cautious person more than a bold one | W3 |
| a hungry, tired or hurt person stays unsettled where a fed, rested one recovers | W2 |
| a liked drink and company restore faster than being alone; less for a shy person | W4 |
| frayed, a long act stops partway with an honest line and can be started again; nothing refused | W5 |
| a frayed fighter's sharpness reads lower; a ragged caster's mana returns slower and they are easier to pattern | W5 |
| from ragged, seeing a death makes a player, a Cast NPC or a mercenary faint under a minute, seen by the room; never while dying, never lethal, never from ordinary strain | W3 |
| a drink lifts the word now and costs a worse night; a tolerant drinker gets less | W4, W2 |
| with the moral pack, acting against your lean spends; without it, not | W3 |
| the shade keeps the word, has no body inputs, and keeps what changed across a disconnect; a circle fright does not follow you out | W1, W2 |
| an animal's fear dulls its fighting, and it never faints | W3, W5 |
| the word survives logout (as a night) and a restart | W1, W2 |
| nobody else sees the word; no number anywhere | W1 — asserted in the drive: `look`, `assess`, the room and a second session's cards show nothing for a frayed person |

Unmapped: none. Being on shift is not a long act (requirements, corrected 12-05).

## Test & gate strategy

**Unit tests** prove the arithmetic (every band line, throttle, size, weight and span), the host set, the rows, the
fork slices and handback, and that the shared chain is unchanged for endurance and mana. **Only the drive can prove**
the cue reaching an idle player, the row on the client, company from real speech, the restart, the absence, the shade
across a disconnect, the circle. `pnpm test` runs once at code-complete (W6) and once at `/finalize`; every wave
between is `test:near`, the packs' vitest and `lint:family`.

**The wire file is dirty.** `mind.dirty.wire.test.ts`, packs `platform, test-fixtures, species-and-names,
base-library, generic-objects, morality-commons, trade-hospitality, saxonberg-lounge, arcana, newbie-wilds` (W0
confirms the list boots). `DIRTY_REASON`: *"frightens, feeds, tires and kills testbed people and an animal, leaves
trait claims and drink tolerance on its characters, and restarts the world; a re-run finds them as it left them."* It
resets its database every run (the organism-sleep retro's rule). `mind-no-roster.dirty.wire.test.ts` (no
`morality-commons`) is step 13's second half.

| step | pace | setup · assertion | staged with |
|---|---|---|---|
| 1 fresh is steady | instant | player | — |
| 2 a fright unsettles; the bold twin does not | instant | staged | `testharness trait <twin> boldness <+>`; `testharness body-wound` |
| 3 the body slows recovery | short | staged | `testharness mind … unsettled`; `testharness pool <b> satiation 10`, `… sleep 30`; `testharness clock-advance 1h`. Also: both twins' breath recovers alike |
| 4 company and a liked drink | short | staged · player | `testharness mind … frayed`; then `order`, `drink`, `say` at Dave's Bar; a twin alone |
| 5 the shy twin | short | staged | `testharness trait <twin> sociability <−>` |
| 6 a long act runs short and starts again | short | staged | `testharness mind … frayed`; the testbed bowl; `clock-advance`. `carve` again begins it from the start |
| 7 the edge dulls | instant | staged | `testharness mind` before the fight; read with `testharness body` (`sharpness`) — see finding F1 |
| 8 magic | short | staged | `testharness mind … ragged`; `testharness pool <b> mana 10`; `clock-advance`; `spells` |
| 9 the break | instant | staged | `testharness mind … ragged` on a player, a Cast and a mercenary; `testharness body-kill` a fourth; an Extra stands by |
| 10 never while dying | instant | staged | `testharness afflict` to dying + `mind ragged` + `body-kill` another |
| 11 relief and its cost | short | staged | `testharness mind … frayed`; `drink`; twins `sleep` a night (`clock-advance 8h`), one after drinking |
| 12 tolerance | instant | staged | `testharness pool <twin> alcohol-tolerance 80` |
| 13 against the grain | instant | player | the lean is built in the test by play with shipped tropes, then crossed (for instance `seeing-it-through`, then `walking-off-the-job`) |
| 14 the shade | short | staged | `mind frayed`, `body-kill` self; a visitor speaks; `clock-advance`; **sign out and in while dead** and read the word |
| 15 the circle | instant | staged | enter a circle, `body-wound` there, step out |
| 16 an animal | instant | staged | `testharness mind <animal> ragged` vs a calm twin; a staged fight; `body-kill` a person beside it — it does not faint |
| 17 logout is a night | short | staged · player | `testharness mind … frayed`; log out in a bed and on the ground, `clock-advance 8h`, log in |
| 18 a restart keeps it | instant | staged | `mind frayed`, restart, log in |

**Blocking drive:** all eighteen, plus the walk — `e2e/tests/mind-walk.spec.ts`, on a freshly booted world: step 2 in
the Sunken Delve (the mouth says `You start.`; north, the dart says `Your heart is hammering.` and `You feel
unsettled.`; walking back in the same day says nothing at the mouth), step 4 at Dave's Bar, and the BODY row read on
the screen.
**Soak drive:** `mind.soak.dirty.wire.test.ts` — *a week in the field holds at the floor* (`span`). Its staged twin is
blocking steps 3 and 9; its arithmetic is a unit test in `Equanimity.recovery.test.ts`.

## Risks & opens

- **R1 — the dependency.** idea-rows is unmerged. W1–W5 proceed without it; D2's rows and the drive wait for it (W6).
  If its kinds change shape before it lands, D2's table is re-derived at W6.
- **R2 — company depends on a `commandId` on every speech frame** (the first W0 check).
- **R3 — `jolt` is async under a sync door.** `afflict` is synchronous; the jolt is fired and caught, so its line
  lands a tick after the wound's — the transcript's order, but tests must wait for it.
- **R4 — the shade's handback writes a record it did not load.** `storeField` is the first such write. It reads and
  rewrites the whole `reserves` map, so it must not race a capture of the same record: there is none while the person
  is dead (the body is not loaded), and `reembodyImpl`'s save carries the same value. The shutdown path is a W0 check.
- **R5 — a two-hour act cannot be finished while frayed.** With nothing resumable, a frayed person's carve stops at
  the hour every time; they must recover first. That is the surface as ruled; it will be noticed in the walk.
- **R6 — a lost thread mid-operation or mid-tending** ends it as any interruption does; whatever those engagements
  do on abort happens. W5's tests record what each does, so the MR shows it rather than discovering it.
- **R7 — tuning.** *About four hours* is at one posture; a standing person recovers at a third of a seated one (the
  chain's shipped posture base). If the walk reads as too slow on its feet, bring that back as an observation.
- **R8 — the constructs.** A body that lists no feeds still passes through the chain's thirst and tiredness
  throttles. No construct body is in play; the construct build owns it.
- **Stop and ask rather than guess:** any line of prose not in the requirements' transcript; any ratchet rise in game
  code; any reader that turns out to need the meter of a body the five hosts do not cover.

## Deferred seams

- **Emotes as evidence, the baseline read** → *mind-is-read* (mind-slate mechanism 2). Attach point: `_company` is the
  runtime shadow of the exchange history that build stores.
- **Morale reads the meter** → mind-slate. Attach point: `MoraleInputs`, one more optional input.
- **Constructs' feeds**, and opting a consumer out of the chain's thirst and tiredness → the construct build
  (mind-slate M6). Attach point: `MindFeed`, `CoupledConsumer`.
- **How a frightened animal breaks** → pets-slate. Attach point: `jolt` already spends on a non-sentient mind; the
  `wary` brain may read `equanimityBand()`.
- **Ranched stock that comes to act** → pets-slate / ranching: it gains the meter by becoming a class that composes
  it, never by a flag.
- **A shift under the span** → mind-slate, with employment (a shift is state, not an engagement).
- **Resumable work** → nowhere, deliberately (decided at requirements, by lens: no new substrate for a tilt).
- **Dependence and withdrawal** → intoxication-slate. Attach point: `ingest`'s relief.
- **Work done well as a restorer** → mind-slate M6. Attach point: `reconcileEquanimity`'s restorer terms.
- **A resilience stock, the dials, tiers 2 and 3** → mind-slate.
- **A shared "body states as bands" read** for `NPC.discomfort` and `mindThrottle` → api-normalization-slate Part 8.

## Requirements findings

None open. F1 (sharpness read with `assess`) and F2 (a shift as a long act) were corrected in the requirements on
2026-12-05.

## Critical files

Read first, in this order:
1. `docs/requirements/mind-requirements.md` — § The surface, § The drive.
2. `packages/server/src/mud/lib/sleep/SleepRegulation.ts` — the shape to mirror, whole, with its `dial()` and
   `AppSettingKeys.sleep*` in `lib/config/AppSettings.ts` and `packages/content/platform/content/settings/body.yaml`.
3. `packages/server/src/mud/lib/metabolism/Metabolic.ts` — `:400–422`, `:695–830`, `:880–900`, `:1300–1415`, `:1610–1640`.
4. `packages/server/src/mud/lib/exertion/Exerting.ts:415–512` and `lib/creature/FeltLadder.ts`.
5. `packages/server/src/mud/lib/creature/Creature.ts:160–250,390–415`, `lib/creature/Actor.ts`,
   `lib/character/Avatar.ts:181–240,1909–1990`, `lib/npc/Cast.ts`, `platform/agent/{Beast,Extra,Mercenary,ShadeAvatar}.ts`,
   `lib/creature/KeptAnimal.ts`.
6. `packages/server/src/mud/platform/idea/SchedulerRegistry.ts` (start, terminate, `OWN_ENDINGS`,
   `isExerciseActivity`), `lib/activity/Engaged.ts:60–82`, `lib/craft/ManualBuildStep.ts`,
   `lib/command/CommandController.ts:230–335`.
7. `packages/server/src/mud/platform/idea/api/ConditionLogic.ts:1100–1280`, `lib/persistence/Forkable.ts`,
   `api/persistable.ts:220–285`, `platform/idea/api/PersistableLogic.ts:1700–1720`.
8. `packages/server/src/mud/lib/combat/Sharpness.ts`, `platform/idea/api/CombatLogic.ts:1086–1100,1160–1170,4875–4885`,
   `lib/magic/Caster.ts:320–400`.
9. `packages/server/src/mud/platform/idea/api/NarrativeLogic.ts:225–285`, `lib/hazard/Hazard.ts:295–372`,
   `lib/behavior/Behaved.ts:829–932`, `lib/husbandry/Bonded.ts:240–270`, `lib/party/PartyMember.ts`.
10. `packages/server/src/mud/lib/metabolism/{Palate,Eating}.ts`,
    `platform/idea/cmd/bulk/{EatController,DrinkController}.ts`.
11. `packages/content/species-and-names/content/stuff/idea/species/kind/` and `species/shade.yaml`;
    `packages/content/newbie-wilds/content/world/newbie-wilds/delve/vestibule.yaml`.
12. `docs/subsystems/{sleep,exertion,activity,sandbox,mortality,identity,persistence}.md`; `docs/review-questions.md`.

## Drive record

**Run 9 (12-06, after idea-rows and the content review), fresh database, owned world on 2033:** 16 of 17 tests green —
requirement steps 1–14 and 16–18 driven green (13's with-pack half). Open: **step 15** (the circle) — its read of the
parked field body was refused at the sandbox boundary; now read through the harness by id, to re-run alone on a fresh
world; **step 13's no-roster half** (`mind-no-roster.dirty.wire.test.ts`, its own world without `morality-commons`).

**Step 15 re-run alone (12-06), fresh world: green.** Inside the circle the mind fell to 40; the person's parked body
outside stayed at 100. (The harness names a handle's OWN body and is field-scoped, and an MQL `me` from inside a circle
trips #219 — so the circle player is a wizard and stages and reads its circle body through its own `eval`.)

**Master merged again (12-06): privacy-holes (!792)** — clean; type check clean, the mind and stretch tests green.

**Still owed:** step 13's no-roster half; the browser walk (needs the box to itself); `lint:family`; the full suite;
then the drive record line (`.suite/drive-green`) — steps 1–18 driven green across run 9 + the step-15 re-run.

What the drive found, across nine runs:
- the cue's first change was silent (a ladder seeds on its first note) → seeded from the stored level before a change;
- a `Cast` row is a singleton, so `clone` refuses it → the twins are mercenaries, the Cast witness the porter;
- drink and study rows lie outside a test login's extent → testbed `dram` (an opened gin, `liquidTight` — `open` drains)
  and `primer` fixtures; `test-fixtures` depends on trade-distilling and arcane-library;
- a wounded drive body bled to death in a later clock jump and its death (honestly) shocked the hall → the drive signs
  wounded bodies out (an offline body is frozen);
- the faint is under a minute of GAME time — seconds of wire time — so the room's lines are its record;
- the world clock does not run while the server is down: a restart costs a mind nothing;
- **pre-existing, filed #219**: walking out of a circle (`go out`) errors at a sandbox boundary in
  `NavigationLogic.innermostNow`, and the standing circle body then breaks the shutdown sweep.
