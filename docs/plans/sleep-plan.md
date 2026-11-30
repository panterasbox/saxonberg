# Sleep — implementation plan

Executes [sleep-requirements](../requirements/sleep-requirements.md): a
third state of consciousness (**asleep**) that takes the body and leaves the
mind's channel; **sleep pressure** as the BODY row's fifth word; **logout as
a night** — one wake reconcile that bills the time away, bounded, with a
floor — and a dropped connection that becomes a sign-out after a grace
window; rest quality that reads what you wore and the night's heat; the
night's sweat; a *does this body sleep* declaration on species; a bedroll, a
nightshirt and warm beds. **Kind:** feature. **Lead end:** kernel (first
consumers: every player's sign-out, the three shipped beds, the campfire).

Seeding slate and reuse ledger:
[sleep-slate § Reuse ledger for the plan — sleep](../slates/engine/sleep-slate.md).

⚠ **One sibling is in flight.** `build/cast-in-winter` (at finalize, not
merged) rewrites the heat budget and adds *out of the story is out of time*
(a subtree clock rebase). Wave W7 is written against its shape and runs
**after a catch-up merge of master once it has landed**. W1–W6 do not touch
it. Never merge the sibling branch itself into `build/sleep`.

---

## Grounding

Verified by opening the files, 2026-11-29, branch `build/sleep` at
`1fb4bceef`. Paths are relative to `packages/server/src/mud/` unless they
start `packages/` or `docs/`. Lines marked **[ciw]** were read with
`git show origin/build/cast-in-winter:<path>` and will move at its merge.

**Consciousness — `lib/vitals/Vitals.ts`**

- `export type Consciousness = 'conscious' | 'unconscious' | 'dead'` (L306).
  It is **derived on every call, never stored**: `getConsciousness()`
  (L2464) reconciles then calls private `consciousnessRead()` (L2470): dead →
  `dead`; a dying record → `unconscious`; `isSedated()` → `unconscious`;
  blood < 0.7 of baseline, SpO₂ at its floor, or a failed brain →
  `unconscious`; else `conscious`.
- `isSedated()` (L2093) is the precedent for a state of consciousness
  **authored as a condition**: true when an active affliction's row declares
  `{ kind: sedation, atStage }`. `denning`
  (`packages/content/platform/content/platform/idea/Condition/dormancy/denning.yaml`)
  is such a row: `signature: [{ kind: sedation, atStage: 0 }]`,
  `resolution: { by: spring }`, signs `[curled-up, deeply-asleep,
  slow-breathing]`. `resolution.by` is a free token (19 distinct values in
  the shipped rows); `packages/server/scripts/check-conditions.ts` holds the
  closed `EFFECT_KINDS` (L54).
- `afflict()` (L4709) is the single door every harm driver uses; it stamps
  `_lastHarmedAt` for a trauma or a shock (L4721). `beginDying()` (L1762) is
  the one opener of the dying arc; it is a plain public method.
- `conditions` is `{ persistent: true, runtimeState: true }` (L1527) — an
  affliction record survives a restart.
- `static markupAugmenters` (L1479) ends with `painAugmenter` (L1453).
- The alarm: `rescheduleNotify()` (L5201) is called from `afflict` and
  `relieve`; `noticePain()` (L3959) runs at the reconcile tail (L3876–3884)
  and keeps `_painNoted · _painUndulled · _painDeepest · _painRelieved`
  (L3916–3922).

**Every reader of consciousness** (18 call sites; none in `packages/client`,
`packages/types` or non-test `packages/wire`). The four that must change are
marked ⭐; the rest already give the honest answer for a sleeper.

| site | reads | asleep should |
|---|---|---|
| `lib/command/validators/requiresConscious.ts` L53 | `=== 'conscious'` | be refused — with its own wording |
| `platform/idea/cmd/movement/LocomotionControllerBase.ts` L309 | `!== 'conscious'` | not land — correct as is |
| `Vitals.ts` L1800 `searchRefusal` | conscious resists | not resist (S5: a careful hand) — correct as is |
| `Vitals.ts` L1913 blood draw | `!== 'conscious'` | be refused — correct as is |
| ⭐ `Vitals.ts` L2199 `painNow()` | `!== 'conscious'` → no pain | **feel pain** (S13: the row still speaks) |
| ⭐ `Vitals.ts` L3328 `operable()` | conscious needs anaesthesia | **count as conscious** (the knife wakes) |
| ⭐ `Vitals.ts` L3902 `noticeGripLost()` | non-conscious drops what it holds | **keep its grip** |
| `lib/respiration/Respiration.ts` L1407 | ears clear only conscious | correct as is |
| `lib/expanse/Expanse.ts` L943 `isManned` | conscious | unmanned — correct as is |
| `lib/place/HaulOut.ts` L157 `isHelpless` | `!== 'conscious'` | helpless — correct as is |
| `platform/idea/api/CombatLogic.ts` L3942, L3960 | `=== "unconscious"` | not downed — correct as is (exact match) |
| `CombatLogic.ts` L5245 coup holder | conscious | correct as is |
| `lib/comms/Comms.ts` L540 `canReadAScreen` | `!== "conscious"` → false | false — **this is S2's phone rule, shipped** |
| `packages/content/trade-diving/src/behavior/tends.ts` L51 | limp | correct as is |
| ⭐ `packages/content/trade-medicine/src/idea/cmd/medical/OperateController.ts` L79 | conscious | **count as conscious** |
| `platform/idea/api/TestHarnessLogic.ts` L498–533 | prints it | prints `asleep` |

**Commands are not gated by consciousness globally.** `requiresConscious` is
opt-in per view: 212 of 391 view files list it. `look`, `listen`, `stand`,
`sit`, `lie`, `open`, `wear`, `attack`, `mount` and ~55 more do not, so an
unconscious body can do them today. `dm`, `reply`, `chat` carry only
`requiresAnimate`. Validators return a **string** (hardcoded wording, no
reason row); they run in `CommandLogic.runValidators`
(`platform/idea/api/CommandLogic.ts` L2193).

**What a body perceives.** One chokepoint: `SensorMixin.onMessage(frame)`
(`lib/message/Sensor.ts` L49) → `filterMessage` (L85) → `handleMessage`.
`filterMessage` drops only frames carrying a `meta.modality` the sensorium
lacks; frames tagged `audience: actor` always pass; most `act.*` frames carry
no modality and are never gated. Nothing reads consciousness. `Avatar`
overrides `filterMessage` (`lib/character/Avatar.ts` L1611) to call
`holdIfUnreachable` first. Speech: `vocalEmit` (`lib/message/Vocal.ts` L156)
sends `topic('speech.vocal').modality('hearing').meta({ acousticDb })` with
`payload: { speaker, text }` to same-room peers (whisper 30 · say 60 ·
shout 90 dB, L64–66) — so **every hearer's frame carries the text**. No hook
named for hearing exists.

**The aether — `lib/comms/Comms.ts`** (Avatar only). `aetherHostNow()`
(L559) finds the tuner; a host's `manifestsAs` is `'known' | 'read'`
(`lib/augmentation/AetherHost.ts` L47). The phone rows
(`packages/content/generic-objects/content/stuff/thing/gear/hollis-pal.yaml`,
`aevex-meridian.yaml`) are `read`; `gear/headset.yaml` and
`thing/AetherImplant.yaml` are `known`; a shade is attuned by
`innateMixins`. **Receiving** through a `read` host is held while
`!canReadAScreen()` (L448, reason `cannot-see`) and flushed later under
*"While you were away…"* (L486). **Sending has no consciousness check.**
Refusals are reason rows `packages/content/platform/content/reasons/aether-*.yaml`.

**Rest.** `Postured.restQualityAsKept()` (`lib/slot/Postured.ts` L165) is
surface × `keptFactor(self)` × `keptFactor(room floor)`; it sits on the
**furniture** and takes no occupant. Two body-side readers each re-derive
"the host I rest on, else 1.0": `Metabolic.currentRestQuality()`
(`lib/metabolism/Metabolic.ts` L2039) and `Vitals.convalescenceFactor()`
(L2551). `Postured.getWarmth()` (L214) defaults 0; only
`…/thing/Campfire.yaml` (9) and `…/fixture/tub.yaml` (4) author it.
`PosedMixin` (`lib/character/Posed.ts`) is composed by **`Creature`**
(`lib/creature/Creature.ts` L212 — its own header still says `Character`):
an animal has a posture too. `posture` and `restingOnPath` persist;
`PersistableLogic.reoccupyRestingHost`
(`platform/idea/api/PersistableLogic.ts` L1506) puts a restored body back in
its bed.

**The clocks that drop a long gap** (each also has a linkdead freeze line
directly above it):

| clock | guard | scope today |
|---|---|---|
| `Metabolic.reconcileMetabolism` L762 | `> 4h && !integratesLongAbsence()` (L836: owned chattel) | **[ciw]** `!isHasInteractive` — only a player's body is guarded |
| `ThermalRegulation` L455, L663 | `> 4h && !billsTheGap()` (L466) | **[ciw]** the same narrowing |
| `Thermal.reconcileThermal` L1501 | regulated bodies, `> 4h` | every body |
| `Vitals` harm L4167 · shock L4276 · affliction L4372 | `> 4h` drops | every body |
| `Respiration` L937, L1039, L1116 | `> 4h` | every body |
| `Caster.reconcileFaculty` L288 | `> 4h` | every body |
| `Wet.reconcileWetness` L347 | `> 4h` when held by a session holder | a player's things only |

The **mend** arm (`Vitals.ts` L4227–4253) has no guard: `mendedAt` integrates
the whole away gap at the `convalescenceFactor()` read on return. The dying
arm never freezes. Linkdead freeze sites: Metabolic L728; ThermalRegulation
L453, L545, L650; Thermal L1481; Vitals L4143 (used at L4160, L4238, L4267,
L4328, L4366); Respiration L928, L1030, L1111; Caster L277; Wet L336.
Metabolism integrates in 60 s slices, 720 at most, the remainder as one
slice (L779–797); `integrateSlice` (L848) runs ten steps and the slow stocks
"ride THIS clock". Starvation opens at satiation 0 and kills after 24 h of
dwell, dehydration after 8 h (`reconcileCascade` L1350).

**[ciw] What cast-in-winter adds** (read on its branch): a `clock: 's'`
field-meta marker (`lib/mixin.ts` L239) on every body stamp;
`Stuff.rebaseClocks(deltaS)` (`lib/stuff/Stuff.ts` L1515, a `@hook`);
`Vitals.rebaseClocks` (L1625) shifting every condition's `tickedAt` — **not
`mendedAt`**; a module-private `rebaseSubtree()` in
`platform/idea/api/ContainmentLogic.ts` (L537) that shifts the declared
fields, runs the hook and moves world-clock wakes for a whole held subtree
— and deliberately skips a player (L518: *"a player is destructed at
sign-out"*). `diesOfNeglect()` is **deleted** there: hunger, thirst and cold
kill any body. `ThermalRegulation.heatBudget(): HeatBudgetReport` (L824) is
a pure read whose `regime` is `drift · neutral · shiver · losing · sweat ·
overheating`; a seat's `warmth` enters as kelvin added to the air in
`effectiveAmbient()` (L1178). It does not touch `lib/slot/Postured.ts`,
`lib/slot/Attired.ts`, `lib/exertion/*`, `Creature.subscribableFields` or
`packages/types`.

**Connection — `lib/character/Avatar.ts`.** `onLinkdead()` (L1765): with
leave intent → `retireSignedOutBody()` (L1918: hold check → save →
`StuffApi.destruct`); without → `save()` and the body **stays, bounded by
nothing** (no timer exists). `signOutHold()` (L1890) returns `parked ·
acting · dying · fighting · in-water · carried`. A return either finds the
linkdead body (`claimForLogin`) or materializes a fresh one
(`platform/agent/PrimaryAvatar.ts` L94–178 → `PersistableApi.materialize`),
after which `Persistable.onRestored()` (`lib/persistence/Persistable.ts`
L197) runs once — implemented by `Creature` (L791). **No game-time sign-out
stamp is stored** (`lastSeen` is wall-clock ms). The game clock is persisted
and **does not advance while the server is down**
(`platform/idea/WorldClockRegistry.ts` L236; scale 12: a game day is two
real hours). The grace-timer precedent is the sandbox's
(`platform/idea/api/SandboxLogic.ts` L659, `sandbox.session.graceMs`).

**The BODY row.** `Exerting.bodyState()` (`lib/exertion/Exerting.ts` L406)
→ `{ breath, hunger, thirst }` — "the reserve bands";
`noteBodyState()` (L426) speaks the breath cue and pokes the row; it runs
after `exert` and from `onMetabolismReconciled()` (L474). `Creature`
assembles the wire field (`lib/creature/Creature.ts` L390) and adds `pain`.
Wire: `packages/types/src/index.ts` L2598. Client:
`packages/client/src/components/frame/Shelf.tsx` L351. Reserves are a
persisted record on `ReservedMixin` (`lib/reserve/Reserved.ts` L233); a
reserve never moves by itself — its owner adjusts it. `Creature`'s
constructor installs the ten biological reserves on every body (L417); the
species-gated precedent is `Caster.installArcaneReserve()`
(`lib/magic/Caster.ts` L230). A slice step is a no-op on a host lacking its
reserve (`partitionLean`, Metabolic L905).

**Species — `platform/idea/species/Species.ts`.** `circadianBand` (L861) has
one reader (the dossier). The boolean precedent is `sentient` (L964). 80
rows author a band. Species rows do not inherit from a clade; only
`shade.yaml` uses `extends:`. The one construct species is
`packages/content/species-and-names/content/stuff/idea/species/constructa/metallica/tutor-bot/mk-iv.yaml`.

**Soil and clothes.** `Hygiene.soilBodyPart(part, kind, amount, by, 'inner')`
(`lib/cleanliness/Hygiene.ts` L281) reaches the innermost worn layer, else
the skin. The sweat producer is `Exerting.exert` (L251–255). `Chair`
composes `SoilableMixin` (`platform/thing/Chair.ts` L43); the dorm bed's
class does **not**
(`packages/content/eternal-university/src/duncan-hall/thing/Bed.ts` L35).
Garments expose `getConstruction()` (`lib/material/Constructed.ts`),
`getMass()`, `getWetnessBand()` (`lib/wetness/Wet.ts` L104);
`Attired.wornStack()` (`lib/slot/Attired.ts` L102) lists them. Covering
forms are `plate · mail · padded · quilted · hide` with `LAYER_DEPTH`
(`lib/material/Construction.ts` L313). **No stiffness read exists.**

**Content.** Beds: `packages/content/generic-objects/content/stuff/thing/fixture/bed.yaml`
(`Chair`, `restQuality: 2.0`), the dorm bed
(`packages/content/eternal-university/content/world/terminus/eternal/duncan-hall/thing/bed.yaml`,
1.5), the cot
(`packages/content/terminus/content/world/terminus/infirmary/thing/cot.yaml`,
1.5, `convalescence: 2.0`). The store's stock is
`packages/content/terminus/content/world/terminus/general-store/counter.yaml`
(`stockLines` + `prices`). `FoldingChair` (`platform/thing/FoldingChair.ts`)
is `FoldableMixin(Chair)`; a folded host refuses a posture slot
(`lib/slot/Slotted.ts` L495); `Chair`'s constructor sets
`fixedInPlace = true`, and `fixedInPlace` is authorable row data
(`lib/spatial/Containable.ts` L303). The testbed
(`packages/content/test-fixtures/content/world/testbed/`) has a lit HALL, a
dark CELLAR, outdoor YARD — and **no bed**.

**Staging tools that exist.** `Session.close()` (sign-out) and
`Session.drop()` (linkdead) — `packages/wire/src/harness/session.ts` L1359,
L1368; return with `Session.open(sameHandle)` (⚠ passing `startLocation`
re-homes the body). `restartWorld()` (`world.ts` L727), `hand()`, `nourish()`,
`pinWeather()`. `testharness clock-advance` (≤ 1 game day), `afflict`,
`body`, `body-wound`, `species` (`TestHarnessLogic.setSpecies` L680 swaps a
live body's species). **Nothing soils a thing.**

**Not verified — W0 probes them** (below).

---

## ⭐⭐ New substrate

No new Api, logic singleton, mixin, hook, registry, document kind or
collection. One value class, one validator, two verbs, one condition row.

| # | addition | ledger row | P1 |
|---|---|---|---|
| N1 | `VitalEffect` kind **`sleep`**; the `asleep` Condition row; `'asleep'` in `Consciousness` | *a body's consciousness — generalize* | **reuses** `sedation`'s mechanism: a state of consciousness is an affliction's effect, so it persists, alarms and stages with no new field |
| N2 | `Vitals.fallAsleep()`, `Vitals.wake(cause, by?)`, `Vitals.doesSleep()`, `sleepAugmenter` | *consciousness*; *others see a sleeper* | members beside `isSedated` and `painAugmenter` |
| N3 | `Species.sleeps` | *who sleeps* — **new data** | the ledger's own word |
| N4 | validator `requiresAwake`; a rule in `lint:command-views` | *consciousness* | *genuinely new* — searched `lib/command/validators/`: nothing separates asleep from unconscious, and widening `requiresConscious` to 60 more views would blind the dying |
| N5 | a sleeper's senses in `SensorMixin.filterMessage`, with the name that wakes | *what wakes a sleeper — reuse as a threshold* | reuses the one delivery chokepoint and `acousticDb` |
| N6 | `asleep` in `AetherRefusalReason` + its reason row | *the mind's channel asleep — read* | one reason on the shipped send refusal |
| N7 | reserve **`sleep`** on `Avatar` (a played body only); `Metabolic` slice step, the recovery throttle, `drainFallow()` | *recovery at rest* | a reserve is the shipped shape for a stock that depletes and refills |
| N8 | value class **`FeltLadder`** | *a felt word + its cue — promote the shared crossing rule* | replaces breath's and pain's private copies; **both are deleted** |
| N9 | `sleepiness?` on `BodyState`; `asleep?` on the row | *a felt word* | extends the shipped row |
| N10 | `Creature.restRead()` | *how good a resting place is — extend* | **replaces** the two body-side copies of "host I rest on" |
| N11 | `Avatar`: `leftAtS`, the wake reconcile in `onRestored`, the drop-grace timer, `connection.dropGraceMs` (two real hours) | *the away gap — replace*; *a dropped connection — extend* | reuses `onRestored`, `retireSignedOutBody`, the sandbox's grace pattern |
| N12 | verbs `sleep`, `wake` (two views, two controllers) | — | *genuinely new* — no `sleep`/`wake` view exists |
| N13 | `testharness soil` | — | a staging tool this build owes |
| N14 | content: `nightshirt`, `bedroll`, `warmth` on three beds, two stock lines, a testbed bed | *the night's heat*; *what you wore* | rows |
| N15 | **[ciw]** the subtree clock walk reachable from a second caller, with a signed delta | *the away gap* | reuses cast-in-winter's `rebaseSubtree`; no second walker |

**P9–P14, per item.**

- **N1** — P9: no command. P10: a row of the shipped `Condition` Idea, not a
  new vocabulary. P11: one reader (`consciousnessRead`). P12: not a synonym
  for `sedation` — sedated is *unconscious*, asleep is wakeable. P13:
  `VitalEffect` is "what a condition does to a body". P14: read only.
- **N2** — P9: `sleep`/`wake`'s help states every refusal. P10: n/a. P11:
  callers do not branch. P12: `wake` is not `relieve` — it relieves only
  rows whose effect is `sleep`, and narrates. P13: Vitals owns
  consciousness. P14: `fallAsleep` changes no posture.
- **N3** — P9: the species dossier shows it. P10: a field on a shipped row.
  P11/P12: n/a. P13: `Species` is "what a kind of body is". P14: none.
- **N4** — P9: a validator is listed in the view, which is the def. P10–P12:
  n/a. P13: validators directory. P14: refuses, never acts.
- **N5** — P9: `sleep`'s help says what you stop perceiving and what wakes
  you. P10: n/a. P11: senders do not branch; the receiver decides. P12: n/a.
  P13: `filterMessage` is "drops what the sensorium cannot perceive". P14:
  drops and says nothing — that is the state the player chose; nothing is
  queued.
- **N6** — P9: `dm`'s help gains one line. P10–P14: one more reason on the
  shipped refusal; the message is held exactly as the others are.
- **N7** — P9: `help` for the BODY row. P10: n/a. P11: n/a. P2: on
  `Avatar`, where every host means it — on `Character` the Cast, and on
  `Creature` every animal, would carry a need nothing lets them meet. P12:
  `drainFallow` is not `basalDrain` — it is basal drain with a floor and no
  recovery, for time past a night. P13: Metabolic owns every reserve's
  clock. P14: a derived slice; nothing chooses.
- **N8** — P9: restates shipped cue rules. P10: a value class, no rows. P11–
  P12: n/a. P13: its one concept is "speak once per worsening, once on
  recovery". P14: holds runtime state only.
- **N9** — P9: a word on a row. P10–P14: n/a.
- **N10** — P9: `sleep`, `lie` help list what makes a night. P10: n/a. P11:
  the two readers stop branching on "have I a host". P12: not a synonym for
  `restQualityAsKept()` — that is the furniture's, this is the body's. P13:
  `Creature` is where posture, clothes and heat meet. P14: a pure read.
- **N11** — P9: sign-out is the client's; the told line is the record.
  P10: n/a. P11: n/a. P12: reuses `retireSignedOutBody`. P13: sign-out
  lives on `Avatar`. P14: ⚠ it lays a standing body down and puts it to
  sleep at restore — stated in the told line, and it is S8.
- **N12** — P9: two views with full help. P10–P13: n/a. P14: `sleep` never
  lies you down (it refuses: *lie down first*).
- **N13** — test-world only (`requiresTestWorld`).
- **N14** — rows; P2 below.
- **N15** — P12: the point is to **not** write a second walker.

---

## ⭐⭐⭐ The surface, by kind

**Api statics** — none. (N15's shape is decided at the catch-up; it may not
be an Api static whose first parameter is a world object —
`lint:object-verbs` holds 0.)

**Mixin methods**

| method | mixin (hosts) | not P1 / P12 / P13 because |
|---|---|---|
| `fallAsleep(): SleepAnswer` | `VitalsMixin` (Creature, Corpse) | writes the conditions Vitals owns; `sleep`'s only model call |
| `wake(cause: WakeCause, by?: Stuff): SleepAnswer` | same | relieves `sleep`-effect rows only; the one way out of sleep for all four causes |
| `doesSleep(): boolean` | same | one read of `Species.sleeps`, asked in three places |
| `restSleep(stepMin)` (protected slice step) | `MetabolicMixin` (Creature) | the eleventh slice step; same shape as `decayWind` |
| `sleepThrottle(): number` (protected) | same | one more multiplicative term in `coupledRecovery` |
| `drainFallow(sec, floorPct): void` | same | basal drain past a night; one caller (the wake reconcile) |
| `sleepinessBand()` | `ExertingMixin` (Creature) | a reserve band beside `breathBand()` |
| `restRead(): RestRead` | `Creature` (class) | replaces two copies |
| `wakeFromAbsence()` (private), `beginDying` override | `Avatar` (class) | the night belongs to the body that signs out |

**Protocols / interfaces** — none.

**Value classes** — `FeltLadder<B>` (`lib/creature/FeltLadder.ts`): an
ordered band list and the band from which it speaks; `note(band)` returns
`'seed' | 'worse' | 'recovered' | null` and keeps *last* and *deepest since
recovery*. Built once per ladder as a runtime-only field by Exerting (breath,
sleepiness) and Vitals (pain). Instance methods only (`lint:lib-statics`).

**Documents, kinds, catalogues** — none. Five reason rows and one Condition
row are rows of shipped kinds.

**Fields**

| field | host | empty on |
|---|---|---|
| `sleeps: boolean = true` | `Species` | false on one shipped row (the construct) |
| reserve `sleep` | `Avatar` (constructor) | never on a played body; **absent on every Cast member and animal** |
| `leftAtS: number` | `Avatar` | never |
| `warmth` | three bed rows | shipped field; authored where a quilt is |
| `sleepiness?`, `asleep?` | the wire `bodyState` | absent unless it says something (S6) |

**Retired**

- **The player's far-past guard, and only the player's** (D14):
  Metabolic's and ThermalRegulation's guard lines with
  `integratesLongAbsence()` and `billsTheGap()` — after cast-in-winter both
  fire for a player's body alone, so nothing else changes when they go;
  Wet's guard (L347, already scoped to a session holder's things); and the
  player's share of the unconditional guards in Vitals ×3, Respiration ×3,
  Caster and passive Thermal, which gain `&& !MixinApi.isHasInteractive(self)`.
  **Every guard on a body nobody plays, and on every thing, stays exactly
  as master and cast-in-winter leave it** (C2).
- **Nothing of the linkdead freeze.** It stays, bounded by the grace
  window (D13).
- `Metabolic.currentRestQuality()`'s and `convalescenceFactor()`'s private
  host lookups (→ `restRead()`).
- `Exerting._notedBreath` / `_deepestBreath` and Vitals' `_painNoted` /
  `_painDeepest` (→ `FeltLadder`).

**The command layer**

| verb | view | controller | args / validators | the player sees |
|---|---|---|---|---|
| `sleep` | `packages/content/platform/content/platform/cmd/posture/sleep.yaml` | `platform/idea/cmd/posture/SleepController.ts` | no args; `requiresAnimate`, `requiresConscious` | *"You fall asleep."* or a refusal |
| `wake` | `…/cmd/posture/wake.yaml` | `…/posture/WakeController.ts` | `target` optional (`scope: ~reachable`, `requires: [VitalsMixin]`); `requiresAnimate` only | wakes yourself, or shakes the named sleeper |
| ~60 body verbs | each view gains `- /lib/command/validators/requiresAwake` | — | — | *"You are asleep."* |
| `dm` · `reply` · `chat` | help line only | — | — | through a phone, asleep: held, and told why |
| `look` at a sleeper | — | `LookController`'s person card "Now:" line | — | *asleep* |
| `testharness soil` | `…/cmd/system/testharness.yaml` | `TestHarnessSoilController.ts` | `target`, `kind`, `amount` | test worlds only |

Controllers stay IO: `SleepController` calls `giver.fallAsleep()` and
refuses with the answer; `WakeController` picks self or target and calls
`wake`. Neither reads posture, species or consciousness.

**Names** — checked against the tree: `asleep`/`sleep` already name dormant
ships and holdings in code (`Ship.goingToSleep`, `lockedWhenAsleep`), never
on a body and never player-facing (requirements § Collisions). No
`FeltLadder`, `sleepiness`, `restRead`, `requiresAwake` or `leftAtS`
exists. The wire word is `sleepiness`, not `pressure` (diving's ears) and
not `tired` (breath's band). `wake` also names thermal's internal alarm
(`armThermalWake`) — private, no collision on the surface. The build runs
`lint:verb-collisions` for `sleep` and `wake`.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Asleep sits beside **sedation** (a
  condition effect read by `consciousnessRead`). Sleep pressure sits beside
  **`wind`** (a slow reserve on Metabolic's clock). The cue sits beside
  breath's and pain's. The night sits beside cast-in-winter's **out of the
  story is out of time** — the same walk, a different delta. The grace
  timer sits beside the sandbox's.
- **C2 — unifying, or adding a head.** Deleted in this build: the player's
  guard in Metabolic and ThermalRegulation with their two predicates, Wet's
  guard, the two rest-quality lookups, the two private ladders.
  **Survivors, each with where it retires:**
  (1) the far-past guard on **every body but a player's** — Vitals harm
  L4167, shock L4276, affliction L4372; Respiration L937, L1039, L1116;
  Caster L288; passive Thermal L1501 — and on **things**: Burner L1577,
  Combustible L294, MechanicalMovement L221. All retire with
  **thermal-slate's one reconcile shape**; this build governs players only
  (owner, 2026-11-29).
  (2) the **linkdead freeze**, all 13 sites — kept on purpose, now bounded
  by the grace window; it retires with absent-body-slate's body that stays
  in the world.
  (3) `Olfactory.freezeNose()` — sensory adaptation, same fate as (2).
  (4) `denning` stays `sedation` — see C5.
  (5) `requiresConscious` and `requiresAwake` are two validators over one
  axis — intended (C4).
- **C3 — generic names.** `restRead` could read as "a record of rest"; it is
  named for the `RestRead` it returns, beside `PainRead`. `leftAtS` is the
  game second a live session last had this body — the persistence record's
  own `writtenAt` and `Avatar.lastSeen` are wall-clock and cannot serve (the
  game clock stops with the server).
- **C4 — look-alikes.** `requiresAwake` ⊂ `requiresConscious`: intended —
  one refuses a sleeper, the other also refuses the unconscious, and the
  ~60 perception and posture verbs must keep working for a dying player.
  `asleep` (wakeable) and `denning`/`anaesthesia` (not) are siblings on
  purpose.
- **C5 — deliberate divergence.** `denning` keeps `sedation`: a hibernating
  bullfrog is not woken by its name; its `deeply-asleep` sign is renamed
  `torpid` so the word *asleep* means one thing. A logged-in sleeper gets
  **no floor** (D12): the floor is absence's protection, and present, the
  player can wake and act.
- **C6 — fault lines** (logged in api-normalization-slate Part 8 at the
  sweep): validators word their refusals as strings while everything else
  uses reason rows; the consciousness axis is asked through six different
  comparisons with no shared predicate.

---

## Plan-level decisions

**D1 · Asleep is a `Consciousness` value, stored as an affliction.**
`Consciousness` becomes `'conscious' | 'asleep' | 'unconscious' | 'dead'`.
`VitalEffect` gains `{ kind: 'sleep' }`; the row
`packages/content/platform/content/platform/idea/Condition/dormancy/asleep.yaml`
authors `signature: [{ kind: sleep }]`, `progression: null`,
`resolution: { by: waking }`, `observableSigns: [asleep, slow-breathing]`.
`consciousnessRead()` returns `'asleep'` **last before `'conscious'`** —
after dead, dying, sedated and the blood/SpO₂/brain reads — so a sleeper who
bleeds out reads unconscious, and the answer is always the deepest true one.
Why a condition and not a field: it persists (AC 14), books and cancels the
alarm, is staged by the shipped `testharness afflict`, shows to `assess`, and
a sleeping draught is later a row. `TemplatePaths.asleep` joins
`lib/paths.ts`.

**D2 · The audit.** The four ⭐ sites in Grounding change from *not
conscious* to *unconscious or dead*; every other site is left and the table
above is copied into `sleep.md` as the record. The widened union makes the
compiler flag any exhaustive switch.

**D3 · `fallAsleep()` and `wake()` on Vitals.**

```ts
export type WakeCause = 'self' | 'shaken' | 'name' | 'harm' | 'return';
export type SleepAnswer =
  | { ok: true }
  | { ok: false; reason: 'does-not-sleep' | 'sleep-standing' | 'asleep' | 'not-asleep' | 'shaker-asleep'; facts: Record<string, never> };
```

- `fallAsleep()`: `!doesSleep()` → `does-not-sleep`; already asleep →
  `asleep`; a `Posed` body standing or mounted → `sleep-standing` (S4 —
  sitting is allowed and priced by the shipped posture base, 0.6);
  otherwise `afflict` the record, say *"You fall asleep."* to self and
  *"{name} falls asleep."* to peers, poke the BODY row.
- `wake(cause, by?)`: not asleep → `not-asleep`; `by` given and not
  conscious → `shaker-asleep`; otherwise `relieve` every affliction whose
  row declares `sleep`, say the cause's line (*"You wake."* · *"{by} shakes
  you awake."* · *"Someone says your name, and you wake."* · *"You wake,
  hurt."*), tell peers *"{name} wakes."*, poke the row. `'return'` is
  silent (the night's line speaks instead, D11).
- **Harm wakes:** in `afflict()`, beside the `_lastHarmedAt` stamp — a
  trauma or a shock landing on an asleep body calls `wake('harm')` after the
  record is pushed. One line at the one door.

**D4 · The body is taken by validators the def shows.** New
`lib/command/validators/requiresAwake.ts`: refuses with *"You are asleep."*
iff `getConsciousness() === 'asleep'`. `requiresConscious` gains the same
wording for that case, ahead of its *not conscious enough* line. Every view
that does not list `requiresConscious` gains `requiresAwake` **unless** its
category is `shell`, `author`, `system` or `stream`, or it is on the mind's
list: `dm`, `reply`, `chat`, `status`, `who`, `score`, `party`, `group`,
`contacts`, `forum`, `calendar`, `standing`, `profile`, `help`, `cancel`,
`wake`, `apps`, and the banking reads `wallet`/`reserve`/`treasury`.
`lint:command-views` (`packages/server/scripts/check-command-views.ts`)
gains the rule — *a view lists `requiresConscious` or `requiresAwake`, or is
exempt by category or by that named list* — so a verb added next month
cannot silently work asleep. The list lives in the script with the reason
for each entry. ⚠ `look` gets `requiresAwake`: asleep, `look` answers *"You
are asleep."* (drive 1).

**D5 · A sleeper's senses, at the one chokepoint.** In
`SensorMixin.filterMessage`, before the modality gate: when the host is a
Vitals body reading `'asleep'`, a frame passes only if it is
`audience: actor` (the body's own cues and its own commands' answers) or it
is an aether frame (`verbal-esp` · `emotive-esp` — `AETHER_MODALITIES`,
today a module constant in `Comms.ts` L184; it moves to `lib/message/Aether.ts`
so both files read one list) on topic `speech.comms` or `speech.channel`. Everything else is dropped — the room, and any world push
carried over the aether (`BroadcastController`'s `session.notice`): that is
S3, enforced where S2 is. Nothing is queued; subscriptions and cards are the
client's and are not frames (S2: never gated). The phone's hold is upstream
and unchanged.
**The name:** before dropping a `hearing` frame whose `meta.acousticDb ≥
SLEEP.WAKE_NAME_DB` (60 — *say*, not *whisper*) and whose `payload.text`
contains the body's own name as a whole word, case-insensitive, the body
`wake('name')`s and the frame passes. The name is the one the body's own
presentation gives (W0 probe 4 names the read).

**D6 · The aether asleep is the tuner's `manifestsAs`, already shipped.**
Receiving through a `read` host is held today when `!canReadAScreen()`, and
`canReadAScreen()` is false for any non-conscious body — so a sleeper's
phone is already quiet and a `known` host already delivers. The build adds
the **send** half: in `sendRefusal()`, a body reading `'asleep'` whose
tuner `manifestsAs === 'read'` is refused with reason `asleep`, held like
every other refusal. Row `reasons/aether-asleep.yaml`: *"Your phone is in
your hand, and you are asleep."* ⚠ Narrowed to asleep on purpose: an
**unconscious** body can still `dm` from a phone today — a shipped hole,
recorded in R8, not widened here.

**D7 · Sleep pressure is a reserve, on the played body (owner,
2026-11-29).** Key `sleep`, unit %, 100 = fully slept, theme `biological`,
**no `floorEffect`** (0 is *exhausted* and nothing more — S6's plateau by
construction). Installed in `Avatar`'s constructor
(`lib/character/Avatar.ts`), and install-if-absent in `onRestored` for
records older than this build. **No Cast member and no animal carries it**:
no pressure, no word, and the throttle never touches them (the shipped
"no-op on a host lacking its reserve" rule — no `isHasInteractive` read
anywhere in the slice). An NPC's sleep, and its reserve with it, is
npc-behavior's (Deferred seams). `Metabolic.restSleep(stepMin)`, the eleventh
slice step: no reserve or `!doesSleep()` → return; asleep → refill at
`SLEEP.REFILL_PCT_PER_H × restRead().quality / SLEEP.REFERENCE_QUALITY`;
otherwise drain at `SLEEP.DRAIN_PCT_PER_H × circadian`.

- `circadian` reads `Species.circadianBand` and the shipped day/night read
  for the hour (W0 probe 5): in the species' active phase
  `SLEEP.ACTIVE_FACTOR`, in its rest phase `SLEEP.REST_FACTOR`;
  `cathemeral`, `aperiodic` and unset → 1. A slice longer than an hour (the
  collapsed remainder) uses 1.
- Bands (`Exerting.sleepinessBand()`): none · `drowsy` · `weary` ·
  `exhausted`. Dials are `sleep.*` AppSetting keys
  (`lib/config/AppSettings.ts`, the `exertion.freshPct` precedent at L2589)
  seeded in `packages/content/platform/content/settings/body.yaml`; this
  plan writes them `SLEEP.X`. **Constraints, each pinned by a unit test:** a diurnal
  body awake from dawn reads `weary` at dusk (16 h) and `exhausted` by the
  next dawn (24 h), where the reserve is at 0; eight hours asleep in the
  shipped bed (clean, dry loose clothes, a neutral heat regime) refills it
  from 0 to full; the same eight hours on a cold bare floor in mail refills
  clearly less.
- **S7:** `coupledRecovery`'s gain is multiplied by `sleepThrottle()` —
  1 above `weary`, `SLEEP.WEARY_RECOVERY` (0.75) at weary,
  `SLEEP.EXHAUSTED_RECOVERY` (0.5) at exhausted; 1 with no reserve. Nothing
  else reads the reserve: no verb refuses, nothing harms.
- **Nothing is exposed for an NPC here.** The requirements' *"exposes an
  NPC's pressure"* is superseded by the owner's answer (R1); when
  npc-behavior adds the reserve to the Cast, `getReserve('sleep')` is the
  input a brain reads (precedent `donates.ts` reading `marrow`).

**D8 · The fifth word and the shared ladder.** `BodyState` gains
`sleepiness?: 'drowsy' | 'weary' | 'exhausted'`, present only when it says
something. `noteBodyState()` runs a second `FeltLadder` for it: worse →
*"You are drowsy."* · *"You are weary."* · *"You are exhausted."*; recovered
(to none) → *"You feel rested."* Breath's cue and pain's crossing move onto
`FeltLadder` in the same wave with their tests unchanged (pain keeps its
*dulled* logic around the ladder). `Creature`'s row adds `asleep: true`
while `getConsciousness() === 'asleep'`. Wire:
`bodyState?: { …; pain?: string; sleepiness?: string; asleep?: boolean }`.
`Shelf.tsx` shows `asleep` first, then breath, hunger, thirst, pain,
sleepiness.

**D9 · One rest read, on the body.** `Creature.restRead(): RestRead`:

```ts
export type RestReason = 'ground' | 'soiled' | 'armor' | 'wet' | 'cold' | 'hot';
export interface RestRead { quality: number; reasons: RestReason[] }
```

`quality = surface × worn × heat`.

- **surface** — the occupied host's `restQualityAsKept()`, else 1.0 with
  reason `ground`; reason `soiled` when the host or floor reads `soiled` or
  worse.
- **worn (S11, derived; no flag)** — over `wornStack()`: a layer whose
  construction form is `plate` → `SLEEP.RIGID_COMFORT`; else worn mass over
  `SLEEP.HEAVY_WORN_KG` → `SLEEP.HEAVY_COMFORT` (mail's 10 kg qualifies, a
  greatcoat must not — pinned by a test over the shipped rows); either →
  reason `armor`. Any worn layer at `wet` or `soaked` →
  `SLEEP.WET_COMFORT`, reason `wet`. Loose dry clothes → 1.
- **heat (W7, [ciw])** — `heatBudget().regime`: `neutral`/`drift` → 1;
  `shiver` → `SLEEP.SHIVER_REST`, `losing` → `SLEEP.LOSING_REST`, reason
  `cold`; `sweat`/`overheating` → their dials, reason `hot`. The bed's
  `warmth` is already in the budget's air term; the beds gain the number.
  Until W7 this term is 1.

`Metabolic.currentRestQuality()` and `convalescenceFactor()` both read
`restRead().quality` and lose their own host lookup. So a patient in plate
convalesces worse too — the ledger's *extend*, applied once.

**D10 · The night's sweat is exertion's producer.** `restSleep` adds the
slept seconds of a reconcile to a runtime counter; Exerting's
`onMetabolismReconciled` override takes it and deposits
`sec × SLEEP.SWEAT_LOAD_PER_H` (doubled in a `sweat`/`overheating` regime)
through the path `exert` uses — `soilBodyPart(trunkSite(), SWEAT, load,
null, 'inner')` — and `SLEEP.BED_SHARE` of it on the occupied host when it
is `Soilable`. Logged in or out, the same slices run, so the same sweat
lands. The dorm `Bed` class gains `SoilableMixin`. Dial constraint: one
night leaves a clean shirt `marked`; about four unwashed nights leave a bed
`soiled`.

**D11 · Logout is a night: the wake reconcile, on `Avatar`.**

*One stored fact.* `leftAtS` (persisted) is the game second a live session
last had this body: `save()` stamps it **only while `isConnected()`**, and
`onLinkdead()` stamps it once, first thing, on both branches. Nothing moves
it while the body is linkdead — so after a drop it is **the moment of the
drop**, however long the window runs (S10).

*At the leaving.* `retireSignedOutBody()`, after its hold checks and before
its save, settles the record to that moment: it reconciles metabolism,
conditions and thermal regulation once (the body is linkdead there, so the
shipped freeze restamps every cursor to now and integrates nothing), then
shifts the held subtree's clocks by `leftAtS − now` (zero for a sign-out,
minus the window for a drop) through N15. The saved body is, cursor for
cursor, the body that dropped.

*At the return.* `Avatar.onRestored()`, after `super`, runs
`wakeFromAbsence()`:

1. `G = now − leftAtS`. `G ≤ SLEEP.BLIP_SEC` (one game hour — five real
   minutes; **not** the drop grace) → return: the body resumes exactly as
   saved. This is a restart (the clock stood still, autosave is at most
   five minutes old) and an immediate relog — and it is why a logged-in
   sleeper is still asleep after a restart (drive 19). `leftAtS === 0` (a
   record older than this build) is `G = 0`.
2. `!doesSleep()` → shift the whole held subtree's clocks by `G` (out of
   time) and return.
3. **Turn in, as of when it left.** A standing or mounted body lies on the
   floor (the shipped `vacatePostureBearingSlots()` + `setPosture(Lie)`); a
   sitting or lying one stays. If not already asleep, afflict the asleep
   record silently.
4. `N = min(G, SLEEP.NIGHT_SEC)` (8 game hours). Shift every clock in the
   held subtree by `G − N` through N15. `mendedAt` is not shifted (its
   `rebaseClocks` leaves it), so **mend keeps billing the gap since the
   body left the world**, as shipped — after a drop that is the gap since
   the window ended: the held window mends nothing, as it does today.
5. Set the runtime `_inNight` flag and reconcile: metabolism, conditions,
   thermal regulation. Each integrates `N`, asleep, where the body lies.
   While `_inNight`: `Avatar.isLinkdead()` answers false (⚠ a
   just-materialized body has no socket yet and would otherwise be held by
   the freeze — W0 probe 10), and `Avatar`'s `beginDying` override records
   the cause and does not open the arc (S9).
6. `drainFallow(G − N, SLEEP.NIGHT_FLOOR_PCT)` — the time past the night
   costs basal food and water down to the floor and nothing else.
7. **Settle the floor.** Satiation and hydration are raised to
   `NIGHT_FLOOR_PCT` if below (15: inside *hungry* and *thirsty*, and at
   `CONDITION_CLEAR_PCT`, so the cascade relieves starvation and
   dehydration on its next pass). Blood volume is raised to
   `SLEEP.NIGHT_BLOOD_FRAC` of baseline if below (0.75 — above the 0.7 at
   which a body goes under: *weak, not dying*). Core temperature is clamped
   into the survivable band. Each held cause's dwell record has `elapsed`
   set to 0. A held cause none of these settles is reported through
   `DiagnosticApi` with the body's identity — loud, and the body still
   lives.
8. Read `restRead()` and tell the night on `self.body`: `quality ≥
   SLEEP.GOOD_NIGHT` → *"You slept well."*; else *"You slept badly — "* +
   the reasons in words (*on the ground*, *in a soiled bed*, *in your
   armor*, *in wet clothes*, *cold*, *too warm*).
9. Clear `_inNight`, `wake('return')`; `leftAtS` is restamped by the
   session's first save.

A night is therefore billed **retroactively, in one place, by the shipped
clocks**; no clock learns about sleep. The dropped body is never billed for the
window it stood held: the window is wound out of its clocks at the leaving,
and the night starts at the drop.

**D12 · The floor is absence's, not sleep's.** A logged-in sleeper lives in
real time with no floor: hunger, cold and an open wound run as they do
awake. Present, the player can `wake` and act (the aether is open); the
floor exists because absent, they cannot. *The bed heals you, the client
does not* is about rates, which are identical.

**D13 · A dropped connection is held, then signs out from the drop (owner,
2026-11-29).** In `Avatar.onLinkdead()`'s no-intent branch: after `save()`,
book `ScheduleApi.schedule(graceMs, …)` whose callback, if the body still
`isLinkdead()`, calls `retireSignedOutBody()` — the sign-out path whole,
including `signOutHold`'s rechecks (fighting, dying, in water, carried,
parked: the body stays, as today). `markSessionStarted` and `claimForLogin`
cancel the handle. `graceMs` is the new setting `connection.dropGraceMs`
(`lib/config/AppSettings.ts`), default **7 200 000 — two real hours**, the
length of a livestream: a streamer whose connection drops mid-show keeps
their place.

- **Through the window the body stands held, exactly as today.** The
  shipped linkdead freeze is **not retired**; it is bounded. Two real hours
  are a game day, and an unfrozen body would be billed a day awake it never
  lived.
- **Reconnecting inside the window** finds the body (`claimForLogin`), not
  a record: nothing is restored, no night is billed, it resumes there.
- **When the window ends** the drop becomes a sign-out, and the night bills
  from `leftAtS` — the drop (D11).

**D14 · Only the player's body loses its far-past guard (owner,
2026-11-29).** The wake reconcile bounds every gap a player's body can
bring back, so the guard has no case left **for that body** — and this
build governs no other.

- Metabolic and ThermalRegulation: cast-in-winter narrowed both guards to
  *a player's body only*. They are deleted with `integratesLongAbsence()`
  and `billsTheGap()`; every other body already integrated there.
- Wet: its guard applies only to a session holder's things. Deleted.
- Vitals (harm, shock, affliction), Respiration ×3, Caster, passive
  Thermal: unconditional today. Each keeps its guard and gains
  `&& !MixinApi.isHasInteractive(self)` — the mirror of cast-in-winter's own
  narrowing, and the same predicate the freeze line directly above each
  already reads. An NPC's, an animal's and an object's clock behave exactly
  as master and cast-in-winter leave them.

The one reconcile shape for every body is thermal-slate's; the survivors
are listed under C2. `metabolism.md`'s "DECIDED 2026-09-30, NOT YET BUILT"
box is rewritten to what shipped: the freeze is bounded, not gone; logout
is a night.

---

## ⭐⭐ Host placement

| addition | host | what composing it claims about every host |
|---|---|---|
| `sleep` effect | `VitalEffect`, on Condition rows | optional per row, like `sedation` (two rows) |
| `fallAsleep` / `wake` / `doesSleep` | `VitalsMixin` — Creature, Corpse | Every living body has a consciousness. A corpse reads `dead` first, so it is never asleep, with no guard. An animal answers `doesSleep()` from its species and could be put to sleep by a later brain — the method does not ask *is this a person* |
| a sleeper's senses | `SensorMixin` | Every sensor that is a Vitals body means it; a non-body sensor (a camera) never reads asleep |
| reserve `sleep` | `Avatar` | Every played body, and every one of them can sleep. **Not** `Character` or `Creature` (P2): the Cast and every animal would answer *exhausted* forever with no way to answer otherwise — a need on a host that cannot meet it. They gain it with their sleep (npc-behavior) |
| `restSleep`, `sleepThrottle` | `MetabolicMixin` — Creature | no-ops without the reserve (the shipped rule), so animals are untouched |
| `sleepiness?` | `Exerting.BodyState` | absent without the reserve |
| `restRead` | `Creature` | Every creature rests somewhere. An animal wears nothing: it reads its surface, worn 1, and its own heat — an honest answer, not a *no* |
| `leftAtS`, the wake reconcile, the grace timer, the `beginDying` hold | `Avatar` | Only a player's body signs out — the host is the narrowing, so the night itself reads no `isHasInteractive` |
| `!isHasInteractive` on eight surviving guards | Vitals · Respiration · Caster · Thermal | ⚠ A narrowing read, taken on purpose (D14): it removes one body from a guard that stays for the rest, in the idiom of the freeze line beside it. It retires with the guards (C2) |
| `Species.sleeps` | `Species` | 80 rows; one answers false. Plants and fungi are `Species` rows with no Creature body, so the field is never read for them |
| `warmth` | bed rows | a shipped `Postured` field |
| `carried-seat` | `Postured.acceptPosture` | True of every rest surface: nobody sits on a chair they are holding |

**The narrowing test.** One read looks like a re-narrowing and is not:
`restSleep`'s `!doesSleep()` is the species declaration the requirements
call for (*one Species row of data says whether it applies*), on a host
that already has the reserve — and it must be a read rather than the
reserve's absence because `testharness species` (and any future polymorph)
changes a live body's species without rebuilding its reserves.

**The quiet form.** `sleeps` answers *yes* on 79 of 80 rows. The reserve is
on played bodies only. `sleepiness` is absent, never *"none"*.

**The mirror.** Nothing is stamped identically on every host: the dials are
settings, the band edges are Exerting's.

---

## Convention conformance

- **`props:` / `cast:`** — the testbed bed is one `props:` line. No
  `container:`, no `populates:`.
- **Locations, not rooms** — no new place.
- **Paths** — rows under `/stuff/thing/…` (generic-objects), the platform
  pack's `/platform/idea/Condition/dormancy/`, views at
  `content/platform/cmd/posture/`, reasons at `content/reasons/`.
- **Module categories** — one value class (`lib/creature/FeltLadder.ts`),
  one validator (`lib/command/validators/requiresAwake.ts`, the validators'
  shipped home, default-exporting like its siblings), three controllers.
  **No new category, no exported helper, no eslint exception.**
- **Module scope** — declarations only.
- **Imports** — no pack `src/` changes except
  `eternal-university`'s `Bed.ts` (imports `SoilableMixin` by package
  specifier) and `trade-medicine`'s `OperateController`.
- **Verbs on objects** — `body.fallAsleep()`, `body.wake()`,
  `body.restRead()`. No `SleepApi`.
- **Inter-Stuff contract** — methods only; mixin state is `private _x`.
- **American English** — *armor*, *color*; the requirements' *"in your
  armour"* ships as *"in your armor"*.
- **P3 refuse / skip / throw** — every `SleepAnswer` refusal has a reason
  row; a host that is not `Soilable` skips the bed's share; a night-held
  death nothing settles is a diagnostic; a restore with `leftAtS === 0`
  (a record older than this build) is treated as `G = 0`.
- **P4 no duck typing** — `MixinApi.isVitals` / `isPosed` / `isAttired` /
  `isSoilable` / `isThermalRegulation` narrowing; no `?.()`.
- **P5 the mixin decides** — the three controllers call one method each.
- **P6 persistence** — the asleep record rides `conditions`, the reserve
  rides `reserves`, `leftAtS` is one named field on `Avatar`. The ladders
  and `_inNight` are runtime only. The bedroll and bed are staged content;
  what they hold of a night is `Soilable`'s shipped state.
- **P7 load on use** — the `asleep` row is `ensure`d where it is afflicted
  (the shipped `ConditionApi.conditions().need` path); reason rows load at
  emit. No boot entry.
- **P8 names** — above.
- **P15** — `wake` takes an optional target instead of a second verb. No
  `sleep --anywhere` option: standing is a refusal the player fixes with
  `lie`.

**Lint gates this build must pass** (run `lint:family` only at
code-complete; between waves run the named ones): `lint:conditions`
(**edited**: `sleep` joins `EFFECT_KINDS`), `lint:condition-arms`,
`lint:command-views` (**edited**, D4), `lint:view-keys` (no new key),
`lint:one-word`, `lint:verb-collisions`, `lint:reason-rows`,
`lint:mixin-clusters` (ceiling 43 — the sleep members must join Vitals'
condition cluster through `this.conditions`; a new island is a finding),
`lint:mixin-names`, `lint:unconsumed-seams`, `lint:field-meta`,
`lint:controller-decisions`, `lint:controller-gates`, `lint:lib-statics`,
`lint:closed-vocabularies`, `lint:silent-catch`, `lint:duck-typing`,
`lint:authored-prose`, `lint:content-refs`, `lint:instanceable`,
`lint:reconcile-chains`, `lint:test-seams`, `lint:test-bootstrap`,
`lint:wire-content`, `lint:drive-scripts`, `lint:module-scope`,
`lint:imports`, `lint:schema` (no new collection), and — after the
catch-up — cast-in-winter's `lint:clock-fields` (`leftAtS` declares
`clock: 's'` — it is a game-time instant, and D11's own shifts must move it
with the rest).

---

## Waves

Each ends at a commit, staged **by name**, message from a file, pushed.
Between waves: `pnpm test:near`, the touched pack's vitest, the named
gates. `pnpm test` once, at code-complete.

### W0 — probes (no source change)

Record each answer in § Risks.

1. Does `PersistableApi.captureAtShutdown()` go through `Avatar.save()`? If
   not, where does it capture, so `leftAtS` is stamped on that path too.
2. How does a wire test set an AppSetting (for `connection.dropGraceMs`)?
3. What tuner does a fresh wire character bear — a phone, an implant, both?
   (drive 3 needs *only a phone* and *a headset worn*.)
4. Which read gives a body's own name for D5 (`getPresentation()` forms;
   see `docs/subsystems/presentation.md` § bare).
5. The synchronous *is it day here* read for D7 (`docs/subsystems/time.md`,
   `CelestialApi`); else the calendar hour.
6. Does a row on `/platform/thing/FoldingChair` with `fixedInPlace: false`
   and a `lie` slot clone, carry, unfold and take a lying body?
7. From a fresh character, how many day-long absences read *hungry*
   (satiation < 25 at 0.02 %/min is ~62 h from full)? (drive 15)
8. Does `lie` on the YARD's ground under `weather-pin snow` put a clothed
   body in a `shiver` regime (after the catch-up)?
9. Does every `rebaseClocks` implementer, and `WorldClockApi.rebaseHost`,
   take a **negative** delta (after the catch-up)? (D11's leaving; R5b)
10. Is a just-materialized Avatar `isLinkdead()` inside `onRestored`
    (before `enter`)? (D11 step 5)

**Commit:** `plan(sleep): W0 probes recorded`.

### W1 — asleep (D1, D2, D3, D15; S1, S13, S14)

> ✅ **W1–W3 done** — one commit, `11b0b8f73`. ⚠ It carries the **W0
> message by mistake** (a stale message file); the classifier refused
> the amend's force-push, so it stands. Its real content is W1–W3 as
> below. Build notes:
> - **B3 · the sleeper hears aether *messages*, not only DMs**: the D5
>   rule passes an aether-modality frame on any of comms' message topics
>   (`speech.comms` · `speech.channel` · `act.emote` — an emote at a
>   distance is the aether too), one list now exported beside
>   `AETHER_MODALITIES` from `lib/message/Aether.ts` (the attunement
>   module), not a new file.
> - **B4 · the name** is read through `NamedMixin` — so it wakes a
>   player and a Cast member; an animal has no name to be called by.
> - **B5 · the mind's list** (lint:command-views' fourth half) is
>   longer than D4's: `charactergen` joins the exempt categories, and
>   `broadcast`, `notify`, `subject`, `soul`, `spells`, `map`, `route`,
>   `house`, `office`, `government`, `title` join the verbs — records,
>   lists and institutions you run through an app, each with its reason
>   in the script. 85 views gained `requiresAwake`.
> - **B6 · waking re-checks the comms hold** (`noticeTuning()` from
>   `wake`), so a phone's held lines flush when the eyes come back.
> - Two refusal rows say *you*: `not-asleep` takes `self`, and
>   `shaker-asleep` reads *"You are in no state to wake anyone."*

- `platform/idea/Condition.ts`: the `sleep` union member.
  `packages/server/scripts/check-conditions.ts`: the kind.
- `…/Condition/dormancy/asleep.yaml`; `denning.yaml`'s sign renamed
  `torpid` and its comment corrected (no code skips its brain's beat).
- `lib/vitals/Vitals.ts`: the type; `consciousnessRead`; the three ⭐ sites;
  `fallAsleep`, `wake`, `doesSleep`; the harm line in `afflict`;
  `sleepAugmenter` (others: *"{They} are asleep."*; self: nothing — the row
  says it). `lib/paths.ts`.
- `OperateController.ts` (⭐ site).
- `platform/idea/species/Species.ts`, `SpeciesLogic.ts`, `mk-iv.yaml`.
- `platform/idea/cmd/perception/LookController.ts` L945–968: *asleep* in the
  person card's "Now:" line; `Posed.currentRest`'s phrase reads *asleep on*
  for a sleeper.
- Reason rows: `does-not-sleep` (*"You do not sleep."*), `sleep-standing`
  (*"Lie down first."*), `asleep` (*"You are asleep."*), `not-asleep`
  (*"{{ who }} is not asleep."*), `shaker-asleep`.
- Tests (`lib/vitals/__tests__/Vitals.sleep.test.ts`): the read's order
  (asleep under dying, sedation, blood loss); each refusal; harm wakes, a
  poison does not; a sleeper feels pain, keeps its grip, needs anaesthesia;
  a sleeper is not downed in a fight; a construct cannot sleep; the record
  round-trips capture/restore.

**Acceptance:** `testharness afflict <body> …/dormancy/asleep` makes a body
read asleep and `look` shows it. **Commit:**
`feat(sleep): asleep — a third state of consciousness, a species says whether it sleeps`.

### W2 — the verbs, and the body taken (D4, D5; S2–S5)

- `sleep.yaml`, `wake.yaml`, `SleepController.ts`, `WakeController.ts`,
  their controller template rows.
- `requiresAwake.ts`; the asleep line in `requiresConscious.ts`; the
  validator line on every non-exempt view (platform pack and every pack's
  `content/**/cmd/`); `check-command-views.ts`.
- `lib/message/Sensor.ts`: D5. `SLEEP` dials' first entries.
- Help: `sleep`, `wake`, `lie` (one line: *then `sleep`*), `look`.
- Tests: `say`/`go`/`get`/`look`/`stand` refused asleep, `dm`/`help`/`wake`
  not; a room emote and an unrelated `say` are dropped; the name at *say*
  wakes, at *whisper* does not, inside another word does not; a broadcast
  is dropped; a `self.body` cue passes; `wake <sleeper>` from a sleeper is
  refused.

**Acceptance:** AC 1, 3, 4, 5. **Commit:**
`feat(sleep): sleep and wake — the body is taken, the room is unseen, your name wakes you`.

### W3 — the aether asleep (D6; S2)

- `lib/comms/Comms.ts`: the `asleep` reason in `sendRefusal`;
  `reasons/aether-asleep.yaml`; `dm.yaml` help.
- Tests: asleep with a worn headset — send and receive; with only a phone —
  send refused and held, receive held, both flushed on waking; a shade
  sends by nature.

**Acceptance:** AC 2. **Commit:**
`feat(sleep): asleep, a phone is in your hand — the mind's tuners stay open`.

### W4 — sleep pressure (D7, D8; S6, S7)

> ✅ **W4–W6 done** — one commit, `c6d0cf038`. Build notes:
> - **B7 · pain keeps its own notice.** `FeltLadder` carries breath and
>   sleepiness (breath's tests unchanged). Pain's recovery is the
>   *undulled* band reaching none, under relief, which is a second axis
>   the ladder does not model; folding it in would have meant editing
>   pain's shipped tests (R15). It stays a C2 survivor, to retire when a
>   ladder gains a relief axis (mind build).
> - **B8 · `restRead()` sits on `VitalsMixin`, not `Creature`.** Both
>   readers (metabolism's recovery and Vitals' convalescence) must reach
>   it, and Vitals cannot import Creature. It returns the host too, so
>   convalescence reads the surface's clinical factor from the same read.
> - **B9 · the night's sweat is deposited in `Metabolic`** (a private
>   `sweatTheNight()` after the reconcile), through the same producer call
>   `exert` uses (`soilBodyPart(trunk, SWEAT, …, 'inner')`). No counter
>   has to cross mixins.
> - **B10 · a carried bedroll refuses through the folded gate**
>   (`Slotted.canOccupy` Part 0.6), with the same words; there is no new
>   `carried-seat` reason, since that would have widened three
>   controllers' wording switches.
> - **B11 · refill scales by posture × rest read** against
>   `sleep.referenceQuality` 2 (the shipped bed, lying). Pinned: 8 h in the
>   bed fills from 0, 8 h on the floor fills less than 60. Drain is
>   3.704 %/h with the rest phase at ×1.25: weary at 16 h from dawn, 0 at
>   24 h. Each slice reads its own hour (`_sliceAtS`).
> - **B12 · the testbed bed is a standalone `Chair` row** (the shipped
>   bed's numbers), so it keeps the testbed's rule that every row sits
>   over a kernel class.
> - **B13 · W6:** the grace callback flips `sessionActive` false and
>   emits `PlayerLoggedOut` before the retire (a linkdead body's session
>   is "live", and `retireSignedOutBody` bails on a live session). The
>   seed is a new settings file, `settings/connection.yaml`.

- `lib/reserve/Reserved.ts` (the key constant only — **not** in
  `defaultBiological()`); `lib/character/Avatar.ts` installs it.
- `lib/metabolism/Metabolic.ts`: `restSleep`, `sleepThrottle`; the slice.
- `lib/creature/FeltLadder.ts`; `Exerting.ts` and `Vitals.ts` moved onto it.
- `Exerting.ts`: `sleepinessBand`, the word, the cue. `Creature.ts`: the
  row. `packages/types/src/index.ts` (rebuild the package). `Shelf.tsx` and
  `Shelf.test.tsx`. `settings/body.yaml`: the `SLEEP` dials.
- Tests: D7's three constraints; nocturnal mirrors diurnal; the cue once
  per worsening and *rested* once; the throttle at each band and nothing
  else changed (a weary body's `canExert`, capacities and verbs read as a
  rested one's — AC 7); a Cast member and an animal have no reserve, no word and an unthrottled
  recovery; a construct with the reserve has no word; breath's and pain's existing cue tests unchanged.

**Acceptance:** AC 6, 7, 12 by unit test. (In a standing world the guard
still drops a jump over four hours until W7.) **Commit:**
`feat(sleep): sleep pressure — the BODY row's fifth word, one ladder for three cues`.

### W5 — rest, traces, goods (D9 less heat, D10, D16, D17; S11–S12, S15)

- `Creature.restRead`; the two readers; `lib/slot/Postured.ts`
  (`carried-seat`); `reasons/carried-seat.yaml`.
- `Metabolic`'s slept-seconds counter; Exerting's deposit; dorm `Bed.ts`.
- Rows: nightshirt, bedroll, `warmth` ×3, `counter.yaml`, testbed `hall.yaml`;
  `packages/wire/src/harness/scaffold.ts` (`BED`).
- `testharness soil`.
- Tests: worn comfort over the shipped mail hauberk, breastplate, jumper,
  greatcoat and the nightshirt; wet; a night marks the shirt, or the
  nightshirt and not the packed shirt; a `Soilable` bed takes its share; a
  soiled bed lowers `restRead`; a carried bedroll refuses; convalescence in
  plate.

**Acceptance:** AC 11, 13. **Commit:**
`feat(sleep): what you wore, the night's sweat, a bedroll and a nightshirt`.

### W6 — the dropped connection is held, then signs out (D13; S10)

Independent of cast-in-winter; runs before the catch-up.

- `Avatar.ts`: `leftAtS` and its two stamps (`save()` while connected,
  `onLinkdead()`); the grace timer and its cancel. `AppSettings.ts`: the
  key, default two real hours; `settings/` seed.
- **The freeze is not touched.**
- Tests: a drop stamps `leftAtS` and books the retire; saves while linkdead
  do not move the stamp; a return inside the window cancels the timer and
  finds the same body, frozen as it stood; at expiry the body retires; each
  hold reason keeps it and rechecks.

**Acceptance:** AC 10's first half. **Commit:**
`feat(sleep): a dropped connection is held two real hours, then signs out`.

### — catch up —

`git fetch`; confirm cast-in-winter is on `origin/master`
(`lib/creature/Attended.ts` exists there); merge master into `build/sleep`;
re-read `ThermalRegulation.ts`, `Metabolic.ts`, `ContainmentLogic.ts`,
`Vitals.rebaseClocks` and `docs/subsystems/thermal.md` **as merged**, and
correct this plan's [ciw] lines in place. If it has not merged, see R3.

### W7 — the night; the player's guard retires (D9 heat, D11, D12, D14; S8, S9)

> ✅ **W7 done** (after the catch-up merge `ad5e95252`; cast-in-winter
> landed as `13a50adfd`). Build notes:
> - **W0 probe 9:** every `rebaseClocks` implementer (Vitals, Thermal,
>   Memorized, Soilable) takes a negative delta. `WorldClockApi.rebaseHost`
>   shifts forward only, and is gated to cast-in-winter's walk. The night
>   needs neither: a materialized body books its wakes afresh, and a
>   retiring one is destructed with them. R5b's fallback was not needed.
> - **N15 is one per-node primitive, `Stuff.shiftOwnClocks(deltaS)`**
>   (declared `clock: 's'` fields, then the `rebaseClocks` hook).
>   cast-in-winter's `rebaseSubtree` now calls it; `Avatar.shiftHeldClocks`
>   is a uniform recursion over it. Its rule is the same; only its
>   recursion differs.
> - **B16 · `leftAtS` declares `clock: false`**: it is the anchor the night
>   bills from, so the night's own shifts must never move it.
> - **B17 · the night is billed in `onRestored`, but told at session start.**
>   The character-select screen materializes every character, so
>   `onRestored` runs before anyone enters the body. The clocks are billed
>   there (so they are right whatever reads them), `leftAtS` moves to that
>   moment, and the told line is held and said in `markSessionStarted`
>   (fresh login only). A character only shown on the select screen hears
>   nothing.
> - **B15 · the rest read's heat term applies only to a sleeper.** Awake,
>   recovery and convalescence read the surface and the clothes as they
>   always did. The rest read is cached once per metabolism reconcile.
> - **D14 as built:** the Metabolic, ThermalRegulation and Wet guards are
>   deleted with `integratesLongAbsence()` and `billsTheGap()`. Vitals ×3,
>   Respiration ×3, Caster and passive Thermal keep their guards with a
>   player exemption (`Vitals.guardsAbsence()`). Tests that pinned the
>   player guard were rewritten to the new rule, each stating old and new
>   (`Metabolic.clock`, `ThermalRegulation.wake`, `ConditionLogic.bleed`).
>   The taps test's beast keeps a test-local copy of the old guard. The
>   linkdead-freeze tests pass unedited.
> - ⚠ **An import-order cycle:** a static `DiagnosticApi` import in `Avatar`
>   broke a suite's module load. It is imported on use, as
>   `Creature.onRestored` does.

- N15: make the subtree clock walk callable from `Avatar`, with a signed
  delta, in the shape the merged code allows. **Stop and ask** if it needs
  a ceiling rise.
- `Avatar.ts`: the settle in `retireSignedOutBody`; `wakeFromAbsence`; the
  `isLinkdead` and `beginDying` overrides.
- `Metabolic.drainFallow`. D14: delete the Metabolic, ThermalRegulation and
  Wet guards and the two predicates; add the player exemption to the eight
  surviving body guards. **No other guard or constant is touched.**
- `Creature.restRead`'s heat term.
- Tests: `G` under the blip resumes; 8 h in a bed → rested, endurance
  full, *slept well*; 8 h on a cold floor in mail → *slept badly — on the
  ground, in your armor, cold*, less refilled; 30 days → exactly the floor,
  one night's recovery, wounds mended by the whole gap; a bleeding cut →
  blood at the floor, no dying record; a parched body + 8 h → not dying and
  the dwell cleared; an unknown held cause → a diagnostic; a construct →
  clocks shifted, nothing billed; a logged-in sleeper gets **no** floor.
  **A drop:** clocks read late in a two-hour window, then the retire, then
  a return ten minutes later → one full night billed from the drop, and no
  hunger for the window. **Every guard on an NPC, an animal and a thing
  reads as before** (a characterization test per surviving site: a
  five-hour gap on a non-player body is still dropped). Rewrite the
  player-body cases in `Vitals.offline-mend` and the gap characterization
  tests to the new rule; leave the non-player cases untouched.

**Acceptance:** AC 8, 9, 10, 14. **Commit:**
`feat(sleep): logout is a night — one wake reconcile, bounded, with a floor; the player's far-past guard retires`.

### W8 — docs made true, the drive, the walk

- New `docs/subsystems/sleep.md` (the state and the audit table, the
  pressure model and its constraints, the night, the floor, the grace,
  what wakes, the tuner rule). Edits: `connection.md` (L543–550, L878–935),
  `metabolism.md` (L181–214: the freeze bounded, logout a night), `harm.md` (the offline
  carve), `vitals.md`, `exertion.md` (the fifth word, `FeltLadder`),
  `thermal.md`, `cleanliness.md`, `furnishing.md` § Sleep as logout,
  `aether-devices.md`, `reserve.md` (also fix its stale key list),
  `generic-objects/…/room/bedroom.yaml`'s comment. ⚠ `CLAUDE.md`'s map line
  is the sweep's.
- `packages/wire/tests/sleep.dirty.wire.test.ts`,
  `sleep.soak.dirty.wire.test.ts`, `e2e/tests/sleep-walk.spec.ts`.
- **B2:** make every checkpoint fail once on purpose.
- Append the drive record.

**Commit:** `test(sleep): the wire drive, the soak file, the walk; docs made true`.
Then `pnpm test` once, and the MR.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| fall asleep | `sleep` (new view) | a platform view: every body has it | `asleep.yaml` | the row is `ensure`d at `afflict` — ⚠ a path typo fails closed and silent: `TemplatePaths.asleep` + a unit test that clones it | `requiresConscious`; `sleep-standing` from the model |
| wake | `wake [target]` | platform view | — | — | ⚠ `target` optional with **no default** — an absent arg must reach the controller as self, not fail the bind (the silent-required-arg class in `instrumentation.md`); a test dispatches bare `wake` |
| the body taken | every body verb | `requiresAwake` on the view | — | validators resolve at view preload — ⚠ a mistyped path is the dead link; `lint:command-views` checks the path resolves | — |
| the room unseen · the name | none | `SensorMixin`, every sensor | `acousticDb`, `payload.text` (shipped) | — | — |
| aether asleep | `dm` · `reply` · `chat` | shipped | `manifestsAs` on tuner rows (shipped) | `reasons/aether-asleep.yaml` loads at emit | — |
| the pressure word | none (a live field) | `Avatar`'s constructor installs the reserve — ⚠ a record saved before this build has no `sleep` key: install-if-absent in `onRestored`, or the word never appears for existing players | `SLEEP` dials in `settings/body.yaml` | the self card subscribes at login; `noteBodyState` pokes | — |
| a night | none (sign-in) | `Avatar.onRestored` | `leftAtS` — ⚠ 0 on old records: treated as no gap | runs once per materialize; **not** on `claimForLogin` (a body still in the world had no night) | — |
| the drop grace | none | `Avatar.onLinkdead` | `connection.dropGraceMs` (two real hours) | the settings seed — ⚠ a missing seed must fall back to the default, never to 0 (an instant retire on every blip) | — |
| the bedroll | `unfold`, `lie` (shipped) | `FoldableMixin` contributes `unfold`; the `lie` slot | the row | the store's `stockLines` clone it | `lie`'s `requires: [PosturedMixin]`; folded refuses in `Slotted.canOccupy` |
| the nightshirt | `wear` (shipped) | `Wearable` | the row; its fabric form row must exist (`lint:content-refs`) | stock line | — |
| warm beds | `lie` | shipped | `warmth:` | — | — |
| who sleeps | `sleep` | — | `sleeps: false` on the row | the species loads with its body | — |

---

## Acceptance-criteria coverage

| AC | waves | proved by |
|---|---|---|
| 1 lie, `sleep`, body verbs refused, room unseen, `wake` | W1, W2 | unit; drive 1, 2, 7 |
| 2 aether by implant/headset/nature, not a phone | W3 | unit; drive 3 |
| 3 nothing reaches a sleeper unasked | W2 | unit (broadcast, room, third-party frames dropped); drive 5 |
| 4 harm, a shake, the name wake; quiet does not | W1, W2 | unit; drive 5–8 |
| 5 others see a sleeper | W1 | unit; drive 4 |
| 6 the word rises, cues once, plateaus, drains, *rested* | W4 | unit (constraints); drive 9, 10 |
| 7 exhaustion slows recovery and nothing else | W4 | the AC 7 unit test; drive 9 |
| 8 sign-out reads as a night, told how it went | W5, W7 | unit; drive 11, 12 |
| 9 no worse than hungry and thirsty, never dying | W7 | unit; drive 15, 16; soak S1 |
| 10 a drop: held for the window, then a sign-out from the drop; holds kept | W6, W7 | unit; drive 17 |
| 11 the night sweats the inner layer and the bed | W5 | unit; drive 13, 14; soak S2 |
| 12 a species that does not sleep | W1, W4 | unit; drive 18 |
| 13 a bedroll, a nightshirt, warm beds, sold | W5 | `lint:content-refs`; drive 20; the walk buys both |
| 14 the same after a restart | W1, W4, W7 | drive 19 |

Nothing is unmapped.

---

## Test & gate strategy

**Unit tests** carry the arithmetic: the consciousness order, the pressure
constraints, the ladder, worn comfort over shipped rows, the night's bound
and each floor. **Only the drive can prove** the sign-out/return and
drop/grace paths over a real socket, the restart, the row repainting, and
the store selling the goods.

**The blocking drive** — `packages/wire/tests/sleep.dirty.wire.test.ts`
(`.dirty.`: it soils a bed and spends stock). Packs: `test-fixtures`,
`generic-objects`, `species-and-names`, `platform`. Every *not woken* and
*no word* checkpoint also asserts the positive state it depends on (the
body **is** asleep; the species **is** the construct), so none passes for
the wrong reason. ⚠ Never pass `startLocation` when reopening a session.
⚠ After a `clock-advance`, issue one command that reads the body and expect
the cue in its output (an alarm booked in real time does not fire on a
jump).

| # | step | pace | asserted | staging |
|---|---|---|---|---|
| 1 | asleep in a bed | instant | player | `lie bed`, `sleep` in HALL |
| 2 | the body is taken | instant | player | — |
| 3 | the mind is not | instant | staged | `hand()` a headset, `wear`; a second session DMs. Then a character with only a phone (W0 probe 3 says how) |
| 4 | seen asleep | instant | player | second session `look`s |
| 5 | quiet doesn't wake | instant | player | second session walks in, `say`s something else; assert still asleep |
| 6 | your name does | instant | player | second session `say`s the name |
| 7 | shaken; and yourself | instant | player | `wake <sleeper>`; then `sleep`, `wake` |
| 8 | harm wakes | instant | staged | `testharness body-wound <sleeper> body.arm.left point <energy>` |
| 9 | the body asks for sleep | short | staged | `nourish`; `clock-advance 16h` → *weary* + one cue; `clock-advance 8h` → *exhausted*; a third jump → no new cue; `stand`, `say`, `go` all work |
| 10 | a night in a good bed | short | player | `lie bed`, `sleep`, `clock-advance 8h`, one `assess` → no word, *rested* once |
| 11 | logout is a night | short | staged | weary, `lie bed`, `close()`, `clock-advance 8h` from a second session, `open()` → in the bed, *slept well*, no word |
| 12 | a bad night | short | staged | `hand()` a mail hauberk, `wear`; YARD under `weather-pin snow`; `close()`; 8 h; `open()` → *slept badly* naming ground, armor, cold; the reserve lower than step 11's |
| 13 | the night's traces | short | staged | step 11 in a shirt → the shirt `marked`, the bed's soil up; again in a nightshirt with the shirt packed → the shirt unchanged |
| 14 | a soiled bed rests worse | staged | staged | `testharness soil <bed> sweat <amount>` to `soiled`; a night → less refilled than step 11 |
| 15 | the floor of a long absence | short | staged | `close()`; day-long jumps (W0 probe 7 says how many — R6); `open()` → *hungry* and *thirsty*, never *starving*/*parched*; `testharness body` shows no dying record |
| 16 | a night never kills | short | staged | `body-wound … edge` to an open bleeding cut; `lie`; `close()`; 8 h; `open()` → conscious, not dying |
| 17 | a dropped connection | short | staged | the window shortened through `connection.dropGraceMs` (W0 probe 2); `drop()` in YARD → body present and held (a second session `look`s; `testharness body` shows hunger unmoved across a `clock-advance`); `open()` inside the window → the same body, no told line. `drop()` again; past the window → gone; hours; `open()` → there, lying, *slept badly — on the ground*, the night counted from the drop. Then `drop()` mid-fight → the body stays |
| 18 | a body that doesn't sleep | instant | staged | `testharness species <name> …/tutor-bot/mk-iv`; a day awake → no word; `sleep` → *You do not sleep.* |
| 19 | restart | short | staged | one session asleep, one weary; `restartWorld()`; reopen → asleep; *weary* |
| 20 | light | instant | player | `look` at the bedroll and the nightshirt in lit HALL; a sleeper in the dark CELLAR still has the BODY row |

**Tools this build owes:** `testharness soil` (D17). Everything else is
shipped. The drop window is staged through the setting, not a new tool.

**The soak drive** — `packages/wire/tests/sleep.soak.dirty.wire.test.ts`
(`pnpm wire:soak sleep`), after merge, never blocking:

- **S1 · a month away** — `span · staged`. Twin: blocking 15, and W7's
  30-day unit test (the arithmetic).
- **S2 · a week of nights** — `span · player`. Twins: blocking 13–14, and
  W5's unit test of the sweat dial (four nights → `soiled`).

**The walk** — `e2e/tests/sleep-walk.spec.ts`, once, at code-complete:
buy a bedroll and a nightshirt at the general store; lie, sleep, see the
BODY row say *asleep* and the room go quiet; DM a friend from a headset;
wake; sign out in the Duncan Hall bed and return to the told line.

**Gates:** the named lints per wave; `test:near` reflexively;
`trade-medicine`'s and `eternal-university`'s vitest where touched; the
client's tests in W4; `pnpm test` exactly once at
code-complete and again at `/finalize`.

---

## Risks & opens

**For the owner — where the plan decides something the requirements left
open, or reads them one way.** Scope is not reopened.

- **R1 · ✅ DECIDED (owner, 2026-11-29): pressure is the played body's
  only.** The reserve is on `Avatar`; the Cast and every animal carry no
  pressure, no word and no throttle. This supersedes the requirements'
  Non-goal line *"this build exposes an NPC's pressure as an input to its
  deliberation"* and S7's last sentence — nothing is exposed; the reserve
  reaches NPCs with their sleep (Deferred seams). No combat or bench number
  moves, so no `test:gym` run is owed.
- **R2 · ✅ DECIDED (owner, 2026-11-29): only the player's body loses its
  far-past guard.** Every guard on a body nobody plays, and on every thing,
  stays as master and cast-in-winter leave it (D14; survivors under C2;
  they retire with thermal-slate's one reconcile shape). The price is a
  player-exemption read at eight guard sites.
- **R3 · cast-in-winter is a real dependency of W7.** It needs the clock
  walk, the heat budget and the narrowed guard. If it has not merged when
  W6 lands, build W8's docs, drive file and walk for AC 1–7, 11–13 and
  AC 10's first half, report, and wait for the merge — do not rebuild its
  walker here.
- **R4 · A logged-in sleeper has no floor (D12).** Asleep and present, you
  can starve or bleed out. The requirements give the floor to absence
  (*"absence must never kill you"*) and say nothing of this case.
- **R5b · The leaving winds the held window out of the clocks with a
  negative shift.** cast-in-winter's walk only ever shifts forward. If W0
  probe 9 finds an implementer that cannot take a negative delta, the
  fallback is a second stored fact on `Avatar` (`heldUntilS`, the game
  second of the retire) and a forward-only shift at the return — recorded
  here so the owner has seen it; the build need not stop.
- **R5c · A drop's held window mends nothing**, and the mend that runs at
  the return counts from the window's end, not the drop — the shipped
  linkdead rule, unchanged.
- **R5 · The bedroll as a row on `FoldingChair`.** If W0 probe 6 fails
  (the constructor's `fixedInPlace` wins, or a carried Chair misbehaves),
  the fallback is a thin class in `generic-objects/src/thing/Bedroll.ts`
  (`FoldableMixin(Chair)` un-fixed) — one instanceable class, no new
  category.
- **R6 · Drive 15 is three day-long jumps** (requirements, updated
  2026-11-29): from a full stomach satiation reads *hungry* after ~62 game
  hours. W0 probe 7 confirms the count from a fresh character.
- **R7 · AC 9 read literally raises a starving body to the floor.** A body
  that signed out *starving* wakes *hungry*. The alternative — never
  worse than it lay down — would let a month away end in death minutes
  after waking. The plan follows the AC.
- **R8 · A shipped hole, left:** an **unconscious** body can `dm` from a
  phone and `look`, `stand` and `attack` (no `requiresConscious` on those
  views). D4 and D6 fix the asleep case only; widening them changes what a
  dying player can do and is not this build's.
- **R9 · `sleeps` defaults true.** *"Every shipped species that sleeps is
  declared so"* is met by the default plus one explicit `false`, not by 79
  edited rows. The shade inherits `true` from sapiens; mind-slate's census
  says a shade *"must declare no body states at all"* — left for the mind
  build.
- **R10 · The wake reconcile is retroactive.** Nothing happens to the body
  at sign-out; the night is billed at the return. Observable behavior is S8
  exactly, and it makes a restart and a quick relog free without a second
  stored fact. A return within five real minutes of an explicit sign-out
  resumes awake with no told line.
- **R11 · The night's heat is the heat at waking.** The budget reads the
  place's air when the body is restored, not across the hours away
  (weather is stateless and the body was not there).
- **R12 · `wind` and the slow stocks** decay for the night's eight hours
  and never for the time past it — the same as eight hours logged in.

**W0 — the probes, answered (build, 2026-11-29).** ✅ W0 done.

1. ❌ `captureAtShutdown` does **not** go through `Avatar.save()` — it walks
   every `PersistableMixin` host and calls `prepareCapture` directly
   (`PersistableLogic.ts` L739). So `leftAtS` cannot be a stamp in `save()`:
   it is an **accessor pair** — the getter answers *now* while
   `isConnected()` and the stored value otherwise; `onLinkdead` writes the
   stored value. Every capture path (autosave, linkdead save, shutdown) then
   records it with no hook. (Decision B1.)
2. A wire test sets an AppSetting with the founder's `config <key> <value>`
   (`economic-bootstrap.dirty.wire.test.ts` L139).
3. A fresh non-guest character carries **only a bound Hollis Pal phone**
   (`config/char-gen.yaml` L31) — a `read` tuner. The implant is a guest's.
   Drive 3's *only a phone* is the default; the headset is `hand()`ed.
4. The body's own name is `getName()` (`lib/description/Named.ts`). Wire
   handles contain hyphens, so the whole-word match treats `[\w-]` as word
   characters.
5. ❌ No synchronous *is the sun up here* read exists (`daylightHere` is
   day *length*). The plan's fallback: the **calendar hour** —
   `(now mod 86 400) / 3600`, day 06–18. (Decision B2; the honest sun is a
   tail for the mind build if pressure ever needs latitude.)
6. A row's `fixedInPlace: false` applies after `Chair`'s constructor sets it
   (data is phase 1 of the applier) — the bedroll is a row; pinned by W5's
   clone test.
7. 0.02 %/min from full reads *hungry* (< 25) after ~62.5 h — three
   day-long jumps; the night's 8 h + `drainFallow` to the floor of 15.
8. *(after the catch-up)*
9. *(after the catch-up)*
10. ✅ A just-materialized Avatar has **no interactives**, so
    `isLinkdead()` is true inside `onRestored` — the override is needed.

**Engineering risks.**

- **R13 · `Vitals.ts`, `Metabolic.ts` and `Avatar.ts` are large and
  shared**, and cast-in-winter touches the first two. W1–W5 edit regions it
  does not (consciousness, the slice list, the row); W7 edits the lines it
  does, after the catch-up.
- **R14 · ~60 view edits in W2** are mechanical; the lint rule is what
  proves the set complete. Run each touched pack's vitest.
- **R15 · The breath and pain refactor onto `FeltLadder`** must leave their
  shipped tests green untouched. If a test needs editing, the ladder is
  wrong, not the test.
- **R16 · Characterization suites pin the guard**
  (`Metabolic.coupled.characterization`, `couplings.characterization`,
  `Vitals.offline-mend`). Only their player-body cases change, each stating
  the old and the new rule in its header. The freeze's tests
  (`Vitals.dying-disconnect`, `ThermalRegulation.wake`) must pass
  **unedited**.
- **R17 · Message order at the return.** The told line must follow the
  login's own arrival text. If the walk shows it first, order it at the
  emit, never with a delay.

**Stop and ask, rather than guess:** a new collection, a new module
category, an eslint exception, any ceiling rise, a stored fact for the night
beyond `leftAtS` and R5b's named fallback, any guard change on a body nobody
plays, any change to what an *unconscious* body may do, or a need to
reimplement cast-in-winter's walk.

---

## Deferred seams

- **Every organism sleeps by its species (owner's preference, review of
  !756):** pressure and the night move from `Character` to `Creature`,
  driven by `circadianBand`, with `Species.sleeps: false` as the switch. A
  hunter waiting for its prey to sleep emerges from that; it lands with the
  brain that sleeps → [organism-sleep-slate](../slates/engine/organism-sleep-slate.md).

- **NPCs could sleep while they are off stage** (owner, 2026-11-29).
  cast-in-winter makes off shift *out of the story*, so an NPC's sleep can
  live there: the time away is its night, billed at its return as a
  player's is. That build adds the `sleep` reserve to the Cast **together
  with** their sleep — never the need without the means. `fallAsleep()` /
  `wake()` are already callable by a brain →
  [npc-behavior-slate](../slates/engine/npc-behavior-slate.md),
  household-lifecycle-slate.
- **The far-past guard on every body but a player's, and on things**
  (Vitals, Respiration, Caster, passive Thermal; Burner, Combustible, the
  mainspring) → thermal-slate's one reconcile shape. D14's
  `!isHasInteractive` reads go with them.
- **A body that stays in the world when its player drops; standing orders**
  → [absent-body-slate](../slates/engine/absent-body-slate.md). The grace
  timer's callback is the one place that would choose *stay* over *retire*;
  the freeze goes when a body may stay.
- **Inns, safe by contract** → [insurance-slate](../slates/society/insurance-slate.md).
- **A sleeping draught; sleep that consolidates learning; sleep as the
  mind's relief** — a toxin row declaring `sleep`; the reserve at waking →
  pharma-slate, [wellbeing-slate](../slates/engine/wellbeing-slate.md) § 5,
  [mind-slate](../slates/engine/mind-slate.md) M6.
- **A construct's charge as its rest** — `sleeps: false` is the declaration
  it needs → [daves-bar-slate](../slates/world/daves-bar-slate.md).
- **The linkdead freeze and `Olfactory.freezeNose`** — bounded here, not
  removed → absent-body-slate.
- **Loud noise that wakes; a stealth contest against a sleeper** — D5's
  threshold is where each attaches → physiology-slate Part 7d.

---

## Critical files

Read first, in this order:

1. `docs/requirements/sleep-requirements.md`;
   `docs/slates/engine/sleep-slate.md` (the ledger)
2. `packages/server/src/mud/lib/vitals/Vitals.ts` — L306, L1479, L1762,
   L2093, L2464–2519, L3876–3922, L4709–4760
3. `packages/server/src/mud/lib/metabolism/Metabolic.ts` — L700–870 (the
   reconcile, the guard, the slice), L1254–1342 (coupled recovery),
   L1350–1395 (the cascade), L2039
4. `packages/server/src/mud/lib/exertion/Exerting.ts` L150–175, L389–480;
   `lib/creature/Creature.ts` L285–290, L390–399, L791
5. `packages/server/src/mud/lib/character/Avatar.ts` — L916 (`save`),
   L1336, L1611, L1765–1826, L1890–1990;
   `lib/persistence/Persistable.ts` L197
6. `packages/server/src/mud/lib/message/Sensor.ts`; `lib/message/Vocal.ts`
   L156–236; `lib/comms/Comms.ts` L419–580
7. `packages/server/src/mud/lib/command/validators/requiresConscious.ts`;
   `packages/server/scripts/check-command-views.ts`, `check-conditions.ts`
8. `packages/server/src/mud/lib/slot/Postured.ts` L129–235;
   `lib/character/Posed.ts`; `lib/slot/Attired.ts` L88–283;
   `lib/cleanliness/Hygiene.ts` L281
9. After the catch-up: `lib/thermal/ThermalRegulation.ts` (`heatBudget`,
   `effectiveAmbient`), `platform/idea/api/ContainmentLogic.ts`
   (`rebaseSubtree`), `lib/stuff/Stuff.ts` (`rebaseClocks`)
10. `packages/wire/src/harness/session.ts` L1359–1368, `world.ts`,
    `scaffold.ts`; `packages/content/platform/content/platform/cmd/system/testharness.yaml`
11. `docs/subsystems/connection.md`, `metabolism.md`, `harm.md`,
    `exertion.md`, `aether-devices.md`; `docs/review-questions.md` (the B
    questions)

---

## Review

- **R-1 (owner, !756): the night is every person's, not the player's.**
  `Character.sleepThroughAbsence` holds it (the shift, the integration,
  the floor, the held death, the told words). `Avatar` keeps only what a
  connection is: `leftAtS`, the drop window, the leaving's wind-back, the
  `isLinkdead` override and the told line. **NPCs carry pressure** (the
  reserve installs on `Character`) **and sleep off stage**: cast-in-winter's
  walk calls the new `Stuff.onReturnedToStory(awayS)` hook after moving the
  clocks, and `Character` sleeps the time away as one night in a bed of its
  own (`Metabolic.setRestElsewhere`), waking where it stands. R1's *"pressure
  on players only"* is superseded. ⚠ An NPC that never leaves the story
  never sleeps yet; that's npc-behavior's next step. The uniform clock walk
  moved to `Stuff.shiftHeldClocks`.

- **R-2 (owner, !756): every organism should sleep by its species,
  implicitly, with a switch to turn it off. Not built here; noted as the
  preference for later.** What ships: the *capacity* is already every body's
  (`VitalsMixin.fallAsleep / wake`, any Creature), and the *declaration* is
  already every species' (`Species.sleeps`, default true, `false` on the
  construct; `circadianBand` on 80 rows). What is still `Character`-only is
  the *pressure* (the reserve) and the *night* (`sleepThroughAbsence`).
  **The preference:** both move down to the body (`Creature`), so any
  organism whose species sleeps carries pressure and sleeps on its
  `circadianBand`, and `sleeps: false` is the switch off. Nothing is authored
  per creature. Content like a hunter waiting for its prey to sleep then
  emerges from the species rows (a diurnal deer sleeps at night) rather than
  being scripted (lens 2: the ordinary case needs no code; lens 1: the
  rhythm is derivable natural history). ⚠ It lands **with** the brain that
  makes an animal lie down and sleep (npc-behavior, alongside an always
  on-stage NPC's sleep), never before it: a need without the means is the P2
  failure R1 was avoiding.

- **R-3 (owner, !756): the eight surviving far-past guards are deleted,
  and every `isHasInteractive` exemption with them.** D14's player
  exemption was a re-narrowing read at eight sites. Their job was gone: a
  player's absence is bounded by the night, an NPC off stage is out of time
  (cast-in-winter), and a body in the story lived its gap. Every body now
  integrates its whole gap (Vitals harm, shock, affliction; Respiration ×3;
  Caster; passive Thermal). Tests that pinned a dropped gap were rewritten
  to the new rule, each stating old and new. The linkdead freeze stays.
  ⚠ Not removed: the `MAX_REASONABLE_GAP_SEC` constants, which tests still
  name as a length; they are dead dials for the sweep.
- **The first full suite** (on `5d60b144d`) found four things, all fixed
  here: the clothing census (+ the nightshirt) and the store's class list
  (+ `FoldingChair`); the new reads crashing on a vitals body with no
  lifecycle (the sleep checks now read the `isSleeping()` record first);
  and the composition panel's snapshot (+ `leftAtS`, `sleeps`).

## Drive record

**First drive, before W7** (2026-11-30, `d0cf1b0c4`, the night's steps 11,
12, 15, 16 and 17's second half skipped behind `SLEEP_NIGHT=1`). What it
found:

1. ⭐ **A sleeper's metabolism was never brought current** (a real defect).
   Every body verb refuses before it reads the body, and a card's read holds
   the world still, so the next reconcile billed the whole night at the state
   then in force: after `wake`, the night was billed awake (no refill, no
   sweat). Fixed: `Vitals` reconciles metabolism at `fallAsleep` and at
   `wake` (reconcile at the change), unit-pinned. ⚠ Until W7 the player's
   far-past guard still drops an unread night over four game hours, and
   W7's D14 closes that.
2. **`sleep` refused a construct as inanimate** before it could say *"You do
   not sleep."* The view drops `requiresAnimate` (`requiresConscious`
   refuses the dead); a giver with no vitals answers `does-not-sleep`.
3. **The harness treated a body that comes back asleep as never arrived**
   (its readiness probe is `look`, which refuses). It now counts *"You are
   asleep."* as arrived.
4. **B14 · asleep, `~here` names nobody**, so a sleeper's DM goes by `reply`
   or to someone in its contacts. Intended: the room is unseen.
5. ⚠ **Not sleep's, recorded for its owner:** in the testbed hall, `dm
   <name>` binds nobody even awake (`dm #id` binds), and an embodied name
   loses its digits. The drive uses ids.

*(the full run follows)* — the blocking drive's output and what it found;
the walk's findings; the soak file's name for the lane
(`sleep.soak.dirty.wire.test.ts`).
