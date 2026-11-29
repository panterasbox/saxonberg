# Pain — implementation plan

Executes [pain-requirements](../requirements/pain-requirements.md): pain as a
**derived read** of a body's wounds and hurting conditions, through its
nerves, under its relief — felt by the body (a word on the BODY row, a cue
naming the place, a character when you look at yourself), read by others (a
wince, a medic's placement), and paid by a conscious patient on the table.
Nothing is stored and no capability changes. **Kind:** feature. **Lead end:**
kernel (first consumers: the shipped wounds, the Delve's step-dart, willow
tea, `operate`).

Seeding slate and reuse ledger:
[physiology-slate § Reuse ledger for the plan — pain](../slates/engine/physiology-slate.md#reuse-ledger-for-the-plan--pain).

---

## Grounding

Verified by opening the files, 2026-11-29, branch `build/pain` at `0e81da915`.
Paths are relative to `packages/server/src/mud/` unless they start `packages/`.

**The wound model — `platform/idea/Condition.ts`**

- `TraumaType` (L103) is a closed ten-word union. `Trauma` (L163) carries
  `type · site · severity · bleeding? · dressed? · agentActive? · foreignBody?
  · tickedAt · mendedAt · careQuality? …`. No pain field anywhere.
- `VitalEffect` (L755) is the **effect channel**: `vital` and `reserve` are
  integrated; `function`, `expression`, `convalescence`, `sedation`
  (`atStage`), `analgesia` (`relief`), `clearance` are **read, never
  integrated**. A `Condition` row authors `signature: VitalEffect[]`; a wound
  type declares the same thing as `TraumaBehavior.signature` (L917: *"the
  Kind-B twin of a `Condition` row's `signature`, and the same channel"*).
  Every trauma behavior already carries one `function` entry whose weight
  lives in `HARM_DEFAULTS.FUNCTION_LOSS_PER_SEVERITY` (L406).
- `TRAUMA_BEHAVIOR: Record<TraumaType, TraumaBehavior>` (L1531). `dressed`
  means *treated*, per type: dressed laceration, **set** fracture (L1138),
  **rewarmed** frostbite (L1444), **closed** (operated) rupture (L1322).
  A rupture does not mend untreated and bleeds like a laceration into the
  cavity (L1325) — an untreated rupture kills on a clock.
- Severity scale in use: clot 0.5 · fracture impairs at 0.5 · blunt ruptures
  an organ at 1 · **a fracture at 1.5 is compound and `splint` refuses it**
  (`COMPOUND_FRACTURE_SEVERITY`) · avulsion floor 2 · sever 4.
- `HARM_DEFAULTS.CONSCIOUS_DURATION_SCALE` 1.5 / `CONSCIOUS_EFFICACY_SCALE`
  0.8 (L331).
- `Condition` (the Idea, L1640) has `signature`, `observableSigns`,
  `toxinBehavior`. The `analgesia` union member's own comment (L829) promises
  *"scale by `1 − relief`"* and *"`look`/`assess` (the pain is dulled)"* —
  neither exists.

**The body — `lib/vitals/Vitals.ts` (4,875 lines)**

- Header sentence: *"the body's biological state: vital signs … the derived
  health readouts, and the active-condition collection and anatomy deltas …
  there is no stored health scalar."* Composers: `Creature`
  (`lib/creature/Creature.ts` L209) and `Corpse` (`platform/thing/Corpse.ts`
  L127).
- `analgesiaRelief()` (L2015): max `relief` over active afflictions. It
  **ignores `stage`** (unlike `isSedated()` L1986, which honors `atStage`).
  A toxin-driven affliction record exists only while its burden is at or
  above its lowest band (`lib/metabolism/Metabolic.ts` L1408–1470), so
  presence ⇒ stage ≥ 1.
- `consciousnessRead()` (L2227): dead → `dead`; a dying record or
  `isSedated()` → `unconscious`; then blood/SpO₂/brain.
- The nerve walk (L2440–2540): `conduitFunction(key)` is 0 when the part is
  missing or its worst wound reaches `CONDUIT_TOLERANCE + CONDUIT_RANGE`
  (1 + 2 = severity 3); `upstreamFunction` recurses over `parent`,
  `innervatedBy` **and** `suppliedBy` together. `innervatedBy` is authored
  only where the supply diverges from the tree
  (`packages/content/species-and-names/content/stuff/idea/species/BodyPlan/biped.yaml`
  L89–90: arms → `body.torso.spine.upper`, legs → `body.torso.spine.lower`).
- `lib/species/Body.ts`: `isInterior(key)` (L312 — a conduit or a part that
  `governs`), `interiorChildrenOf` (L353). The biped torso module
  (`packages/content/species-and-names/content/body-modules/torso-biped.yaml`)
  holds heart, lungs, spine ×2, liver, kidneys directly under the torso —
  **there is no chest/belly split and no region word on any part.**
- `partPhrase(key)` (L1262, module-local): `body.arm.left.hand` → *"left
  hand"*.
- `static markupAugmenters` (L1373): `missingPartsAugmenter`,
  `sensesAugmenter` (self only — `host !== viewer` returns), `scarsAugmenter`,
  `shellAugmenter`. These append lines to a body's long description — the
  only place `look` says anything about a body's state.
- ⚠ `CONDITION_BAND_PHRASE` (L247) is **not** `look`'s line: its only readers
  are `AssessController` and `FightAssessController`.
- `reconcileConditions()` (L3623) returns at once under
  `ExecutionContextApi.worldHeldStill`, else runs `reconcileConditionsNow()`
  then `noticeGripLost()` — a runtime-only "was" tracker run at the tail of
  every reconcile (L3637). This is the shipped *notice on reconcile* pattern.
- **The D19 alarm** (L4780–4873): `nextInterestingAt()` (a pure read; today
  only the sepsis `symptomsAt` and the dying window), `rescheduleNotify()`
  (books one `ScheduleApi.schedule` one-shot, **interactive bodies only**),
  `onNotifyFire()` (reconciles, says a line, rebooks). Called from `afflict`
  (L4400) and `relieve` (L4409) only. Its comment (L4805): *"nothing
  incidental reconciles a body any more"* — so a change nobody reads is not
  told without the alarm.
- `afflict()` (L4358) pushes the record; `ConditionLogic` runs the type's
  `onset` **after** it (`platform/idea/api/ConditionLogic.ts` L1535).
  `applyTreatment()` (L4611) runs the type's `resolve`.
- `operable()` (L3062) is where the body answers an operation — *"the body
  decides … this controller words none"*; refuses `needs-anaesthesia` when
  the op row says `anaesthesia: required` and the patient is conscious.

**The BODY row and its cues**

- `lib/exertion/Exerting.ts`: `bodyState()` (L406) → `{breath, hunger,
  thirst}`; `noteBodyState()` (L426) — breath cue on a crossing (first read
  silent; only deeper than since recovery), and a
  `SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, {durableSubject})`
  when the words change. Called after `exert` and from
  `onMetabolismReconciled`.
- **The row is assembled on `Creature`**, not in Exerting:
  `Creature.subscribableFields` (`lib/creature/Creature.ts` L380) reads
  `{ ...c.bodyState(), build: c.bodyBuildPhrase() }`.
- Wire shape: `packages/types/src/index.ts` L2573
  `bodyState?: { breath; hunger; thirst; build }`. Client:
  `packages/client/src/components/frame/Shelf.tsx` L345 (`case "body"`), row
  description L152; test `__tests__/Shelf.test.tsx` L234.
- Every body mixin speaks its **own** `self.body` cue from its own
  reconcile: Exerting (breath), `lib/thermal/ThermalRegulation.ts` L1345,
  `lib/respiration/Respiration.ts`.

**The readers**

- `platform/idea/cmd/perception/AssessController.ts`: self reads at full
  fidelity; interior wounds named only at real `medicine` competence
  (`realMedBand`, L239); the untrained self line *"Something is wrong inside;
  you cannot tell what."* (L279). Affliction signs: first `observableSigns`
  entry unless competent (L173).
- `packages/content/trade-medicine/src/idea/reading/PatientReading.ts`
  (`analyze patient`): untrained → *something is wrong*; novice → the union
  of `observableSigns`; competent → candidates by sign overlap.
- `packages/content/trade-medicine/src/idea/cmd/medical/OperateController.ts`
  L83–91: the only `analgesiaRelief()` reader — `> 0` → duration × 0.8;
  conscious → duration × 1.5, efficacy × 0.8, computed in the controller.

**Content**

- `packages/content/platform/content/platform/idea/Condition/metabolism/`:
  `analgesia.yaml` (`relief: 0.6`; bands at burden 1 and 3),
  `alcohol.yaml` (`signature: []`; five BAC bands, severities 1–5),
  `venom.yaml` (`observableSigns: [swelling, pain, weakness]`).
  `respiration/squeeze.yaml` (`observableSigns: [wincing, hand-to-ear]`).
  A grep for `pain`/`wincing` in every Condition row's signs finds only
  these two.
- `packages/content/trade-medicine/content/trade/medicine/idea/material/willow-tea.yaml`:
  `toxicity: [{ type: analgesia, amount: 2 }]`.
- `packages/content/generic-objects/content/stuff/thing/traps/step-dart.yaml`:
  `channel: point, energy: 2`, feet, **`embeds: a poisoned needle`** and a
  `venom` dose of 4. At severity ≥ 0.4 the wound is a **`foreign-body`**, not
  a puncture, and venom's lowest band is 3 — so the dart lands a foreign body
  *and* an envenomation. A boot mitigates it through the fold.
- `packages/content/trade-medicine/content/operations/`: **`rupture-repair`,
  `amputation`, `compound-fracture` are `anaesthesia: required`**;
  `extraction` (the foreign body) and `bleed-control` are `advised`;
  `castration` is `none`.
- The splint verb is `splint` (view
  `packages/content/trade-medicine/content/trade/medicine/cmd/medical/set.yaml`,
  `SetController`); the item is `…/trade/medicine/thing/splint.yaml`. `warm`
  (`platform/idea/cmd/medical/WarmController.ts`) needs a **burning** fire in
  reach; the ward has `ward-brazier.yaml` and `ward-lamp.yaml`
  (`packages/content/terminus/content/world/terminus/infirmary/thing/`).

**Staging tools that exist** (`packages/content/platform/content/platform/cmd/system/testharness.yaml`,
`platform/idea/api/TestHarnessLogic.ts` L563; test worlds only)

- `testharness body-wound <body> <part> <channel> [magnitude]` — through the
  channel's own fold, as in play: `blunt` on an organ → rupture at severity
  ≥ 1, `blunt` on a boned part → fracture, `cold` → frostbite, `point` →
  puncture.
- `testharness afflict <body> <condition path> [stage]` — a toxin-backed row
  is dosed to its top band.
- `testharness body <body>` (a read) · `testharness clock-advance <dur>`
  (≤ 1 game day outside soak).
- `practice <discipline> hard success` (competence), `/auth/test-hand`
  (clone into hands), `restartWorld` (`packages/wire/src/harness/world.ts`
  L725), `fundedAccount` (`scaffold.ts` L218). Precedent drive:
  `packages/wire/tests/clinical-medicine.dirty.wire.test.ts`.

**Gates that read these files** (`packages/server/scripts/`):
`check-conditions.ts` holds a closed `EFFECT_KINDS` list (L54) and per-kind
value checks; `check-condition-arms.ts` counts a `for…of` over a condition
subset with a game-time cursor as an arm; `check-mixin-clusters.ts`
(ceiling 42); `check-controller-decisions.ts` (arithmetic in controllers);
`check-silent-catch.ts` (a census).

**Not verified — W0 probes them:** whether any Delve room is dark; whether
the ward brazier is burning; what severity the dart lands through a new
character's footwear; how many game minutes a severity-1 rupture leaves
before the patient goes under; whether the self card's `bodyState` read runs
under `worldHeldStill`.

---

## ⭐⭐ New substrate

No new mixin, Api, logic singleton, class, hook, registry, document kind,
verb, view, view key, collection or lint gate. Seven additions, each a
member of something shipped:

| # | addition | ledger row | P1 |
|---|---|---|---|
| N1 | `VitalEffect` kind **`pain`** — `{ kind, perSeverity, treated?, character, site? }` | *per-type weight + character* and *a hurting condition* | **generalizes** venom's static `pain` sign and squeeze's `wincing` into one declaration both kinds of condition make; the two static signs are **removed** (the specific is gone) |
| N2 | `atStage?` on the **`analgesia`** effect | *relief* | reuses `sedation`'s field so alcohol's deeper bands can carry relief |
| N3 | `Vitals.feltPain()` and `Vitals.painSign()`, with `PAIN_BANDS` / `PainBand` / `Hurt` / `PainRead` beside `ConditionBand` in `Vitals.ts` | *the hurt itself*, *whether a part can feel*, *interior = regional*, *unconscious feels nothing* | *genuinely new* read — searched `pain`, `hurt`, `wince`, `agony` across `lib/`, `platform/`, `api/` and every pack `src/`: nothing computes it |
| N4 | private `noticePain()` on `VitalsMixin`, run at the reconcile tail, timed by the shipped D19 alarm | *the felt word + cue* | reuses `noticeGripLost`'s call site, the alarm, and the `self.body` topic; **no hook** |
| N5 | `painAugmenter` in `VitalsMixin.markupAugmenters` | *self look + others' sign* | one more entry in a shipped list |
| N6 | `strain: { duration, efficacy }` on `operable()`'s ok answer | *conscious operation* | **replaces** the controller's binary and its two scale reads — net arithmetic leaves the controller |
| N7 | `pain?` on the `bodyState` wire shape; `HARM_DEFAULTS` pain dials | *the felt word + cue* | extends the shipped row |

**P9–P14, per item.**

- **N1 `pain` effect** — P9: no command involved; the row's own YAML states
  it. P10: not a table nothing writes — it is one more member of the effect
  channel every condition already authors; the closed trauma table stays in
  code because the trauma vocabulary is closed (the shipped rule,
  `Condition.ts` L921). P11: one reader (`feltPain`) treats both declarers
  alike; no caller branches. P12: no synonym — nothing declares pain today.
  P13: `VitalEffect`'s sentence is *"what a condition DOES to a body"*; pain
  is that. P14: read only, never integrated.
- **N2 `atStage` on analgesia** — P9: n/a. P10: a field on a shipped effect.
  P11/P12: `analgesiaRelief()` stays the one read. P13: same sentence as
  `sedation.atStage`. P14: absent means *whenever present*, which is today's
  behavior for the one shipped row.
- **N3 `feltPain` / `painSign`** — P9: surfaces only through `look`,
  `assess`, `analyze patient` and the BODY row, whose help texts W3 updates.
  P10: n/a. P11: callers do not branch on trauma vs affliction. P12:
  `painSign()` is not a synonym for `getConditionBand()` — that is damage,
  this is what the body feels and shows (they diverge under relief, which is
  the build's point). P13: *"derived health readouts … no stored scalar"* —
  it is one. P14: derived on every call; nothing cached.
- **N4 `noticePain`** — P9: the cue rules are the shipped breath rules and
  go in `help` beside them. P10: n/a. P11/P12: n/a. P13: every body mixin
  speaks its own `self.body` cue (grounding). P14: it speaks and pokes; it
  changes no state a read depends on.
- **N5 `painAugmenter`** — P9: `look`'s help says a body's look shows what it
  shows. P10–P12: n/a. P13: sits with the four body augmenters. P14: none.
- **N6 `strain`** — P9: `operate`'s help already says a conscious patient is
  harder; W4 adds *relief eases it*. P10: n/a. P11: the controller stops
  asking the body two questions and multiplying. P12: no new call. P13:
  `operable` is *the body decides*. P14: none.
- **N7 wire field + dials** — P9: a word on a row. P10: `HARM_DEFAULTS` is
  the shipped dial block, not a new vocabulary. P11–P14: n/a.

---

## Plan-level decisions

**D1 · The read lives on `Vitals`, as two public methods.** `feltPain():
PainRead` (what the body feels) and `painSign(): 'wincing' | 'agony' | null`
(what anyone can see). Vitals owns every input — traumas, afflictions, the
nerve walk, relief, consciousness. No Api wrapper (one object's read), no new
mixin (it would compose on exactly Vitals' hosts and read only Vitals'
state). Nothing is stored; each call derives.

```ts
export const PAIN_BANDS = ['none', 'sore', 'hurting', 'agony'] as const;
export interface Hurt {
  /** The part named to the body: the site, or — for an interior site — its
   *  nearest exterior ancestor. `null` when a condition's row gives none. */
  place: string | null;
  /** True when the source is interior: worded as a region, never the organ. */
  deep: boolean;
  /** How it hurts — a noun phrase: "a stinging pain", "a deep ache". */
  character: string;
  band: PainBand; // felt, after relief; never a number on the surface
}
export interface PainRead { band: PainBand; hurts: Hurt[]; dulled: boolean }
```

`hurts` is worst first and holds only sources at `sore` or above after
relief. Bands only on the public surface (the `functionAt` precedent — the
scalar stays private).

**D2 · One declaration channel for both sources: a `pain` `VitalEffect`
(N1).** A wound type declares it in `TraumaBehavior.signature`, beside its
`function` entry, with the weight in a new `HARM_DEFAULTS.PAIN_PER_SEVERITY`
table (the `FUNCTION_LOSS_PER_SEVERITY` twin); a `Condition` row authors it
in `signature`. Intensity is the wound's `severity` or the affliction's
`intensityOf(record)` (shipped, `Vitals.ts` L1245).

- `perSeverity` — pain per unit of intensity.
- `treated?` — the weight once the wound is `dressed`; absent → unchanged.
  **Trauma only.**
- `character` — a noun phrase.
- `site?` — where a **condition** hurts, a `body.*` key; absent → no place.
  A body without that part → no place (a skip, P3).

This reads the ledger's *"a row, not a table in code"* against requirements
S5 *"declared with its behavior"*; the requirements are later and govern —
see Risks R9.

Starting dials (the build tunes; the **constraints** are what must hold):

| type | perSeverity | treated | character |
|---|---|---|---|
| burn | 1.5 | — | a burning pain |
| caustic | 1.5 | — | a burning pain |
| fracture | 2.0 | 0.5 | a sharp, deep pain |
| avulsion | 1.5 | 1.2 | a tearing pain |
| rupture | 1.5 | 0.8 | a deep ache |
| laceration | 0.8 | 0.65 | a stinging pain |
| puncture | 0.8 | 0.65 | a stinging pain |
| foreign-body | 0.8 | — | a stabbing pain |
| contusion | 0.4 | — | an ache |
| frostbite | **0** | 1.5 | a burning pain |

Band edges on the felt total: `sore ≥ 0.4 · hurting ≥ 1.0 · agony ≥ 2.5`
(`HARM_DEFAULTS.PAIN_BAND_AT`). Constraints, each pinned by a unit test:

1. A splintable fracture can read agony: `1.3 × 2.0 ≥ 2.5` (a fracture at
   1.5 is compound and cannot be splinted — grounding), and set it reads
   sore: `1.3 × 0.5 < 1.0`.
2. Willow tea's 0.6 drops **exactly one band** across the bulk of each band:
   the edges are in ratio 2.5 = 1 / (1 − 0.6).
3. A rupture at its threshold severity (1) is `hurting`, and under willow tea
   is `sore` — so the wince goes (drive 5, 8).
4. Frozen frostbite contributes nothing; rewarmed at severity ≥ 1.7 is agony.

**D3 · The combine rule (S2).** `total = worst + min(0.5 × worst,
0.2 × Σ others)`, then `felt = total × (1 − relief)`. The worst source sets
the band; any number of lesser ones can lift it at most half again. The
share and cap are `HARM_DEFAULTS` dials. A healed wound is gone from
`conditions`, so pain follows healing with no rule; scars are not read.

**D4 · Nerves (S6): a part whose nerve path is cut contributes nothing.**
A new private walk beside `upstreamFunction` follows **only** the nerve
supply: the part's `innervatedBy`, else its nearest ancestor's that authors
one, recursively through each conduit's own supply. Sensation is lost when
any conduit on that path has `conduitFunction === 0` (missing, or wound
severity ≥ 3 — the same read that makes the function axis `lost`). Partial
damage passes pain whole: neuropathic pain is a non-goal. ⚠ Not
`functionScalar`: that mixes in the blood supply and the limb chain, and a
tourniquet does not stop a hand hurting. A condition's `site` is gated the
same way.

**D5 · Unconscious feels and shows nothing.** `consciousnessRead() !==
'conscious'` → `{ band: 'none', hurts: [], dulled: false }`. That covers
dead, dying, sedated and collapsed in one read; a `Corpse` therefore answers
*none* through the model, not through a guard.

**D6 · Where (S4).** Exterior site → `place` is the site. Interior site →
`place` is the nearest ancestor that is not interior, `deep: true`. The cue
and the look line render it with `partPhrase`. The region word is therefore
the exterior part's own name (*torso*, *head*) — see Risks R2 on *"belly"*.

**D7 · Relief (S8, S9).** `analgesiaRelief()` honors an optional `atStage`
(N2): an entry counts when `record.stage >= (e.atStage ?? 0)`.
`alcohol.yaml` gains `{ kind: analgesia, relief: 0.3, atStage: 2 }`,
`{ relief: 0.5, atStage: 3 }`, `{ relief: 0.7, atStage: 4 }`. The strongest
governs (the shipped `max`). `dulled` is true when relief > 0 and the
undulled total is at `sore` or above.

**D8 · The cue is Vitals' own, on the shipped notice-on-reconcile site,
timed by the shipped alarm.** `noticePain()` runs at the tail of
`reconcileConditions()` beside `noticeGripLost()` — one call site. It keeps
three runtime-only fields (never persisted, so a restart's first read is
silent): the last felt band, the deepest felt band since recovery, whether
relief was in force.

- First read of a session: seed silently.
- Felt band rose **and** is deeper than the deepest since recovery → one
  line naming the worst hurt: *"Your left foot is hurting."* · *"Something
  deep in your torso is hurting."* · no place → *"You are hurting."* (`sore`
  → *is sore*; `agony` → *is agony* / *You are in agony.*)
- Relief went from none to some while the undulled band is `sore` or above →
  *"The pain is dulled."* once; no crossing line in the same notice.
- **Recovery is the undulled band reaching `none`** — then *"The pain has
  eased."* once, and the deepest mark resets. A band that falls to `none`
  only because of relief is not recovery: when the relief wears off the
  word climbs back with no *dulled* line, and the crossing line fires only
  if it is now deeper than the mark (drive 17).
- The word changed → `SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null,
  { durableSubject })`, exactly as `noteBodyState` does.
- Lines go `MessageApi.scene(self).topic('self.body').toSelf(…)`. **No new
  empty `catch`** — narrow on the predicate the scene needs instead
  (`lint:silent-catch` is a census).
- A fast bail first: no conditions and nothing noted → return.

Timeliness, since nothing incidental reconciles a body: `nextInterestingAt()`
gains two terms, both pure reads —

1. **now**, when the pain read differs from what was last noted (a wound, a
   dose, a splint or a thaw just landed and nobody has been told). The alarm
   fires at once, after the current command's own narration.
2. **`now + HARM_DEFAULTS.PAIN_REREAD_SEC`** (start at 300 game seconds)
   while the undulled band is above `none` or relief is in force. This is
   the slate's own cadence table (*injured / medicated → minutes*, Part 5):
   the read is **booked**, on interactive bodies only, and stops when the
   body is neither hurt nor medicated. A closed-form crossing time is not
   derivable — each type's `mend` is its own closure and the convalescence
   factor moves with bed, carer and spell — so the alarm samples. See R6.

`rescheduleNotify()` is additionally called from `applyTreatment()` and
`leaveWoundOpen()` (they change `dressed` without passing `afflict`), and
from `noticePain()`'s silent seed (so a body restored already hurt books its
re-read). `onNotifyFire()` needs no pain code: its reconcile runs the tail.

⚠ `noticePain` and `nextInterestingAt` use the non-reconciling internal
read, under `_reconcilingConditions`, as `noticeGripLost` does. ⚠ The pain
read uses array methods and no game-time cursor — `lint:condition-arms`
would count a `for…of` with one as a sixth arm.

**D9 · The BODY row is extended where it is assembled.** `Creature`'s
`bodyState` field becomes `{ ...c.bodyState(), build, ...(pain ? { pain } :
{}) }` with `pain` the word `sore` · `hurting` · `in agony`. `Exerting` is
not touched: its `BodyState` is *"the reserve bands"* and pain is not a
reserve. The ledger's *extend the same row and cue rules* is met at the row
(Creature, types, Shelf) and by D8 restating the rule; see R11.

**D10 · `look` (S7 drive 3, S10).** `painAugmenter(text, host, viewer)`:

- `host === viewer`: one line per `Hurt` — *"You feel a stinging pain in
  your left foot."* · deep: *"You feel a deep ache somewhere deep in your
  torso."* · no place: *"You feel a burning pain."* — then *"The pain is
  dulled."* when `dulled`.
- otherwise: `painSign()` → *wincing* / *in agony*, one sentence in the
  neighbors' register; `null` adds nothing. `sore` never shows.

Others' wince needs light because the long description does; the BODY row
and cue need none (S11) — no light read anywhere in pain.

**D11 · The medic's read (S10).** `assess` gains one block from
`feltPain()`/`painSign()`: self → the same lines as `look`; another body →
untrained and novice read the sign and the **worst** hurt's place (*"Ada is
in pain — the torso."*) only when `painSign()` is non-null; competent and up
read every hurt with its character. `analyze patient` adds the same
placement line after its wounds line. Both readers **append the body's pain
sign to the signs they show**, and `venom.yaml` drops `pain` and
`squeeze.yaml` drops `wincing` from `observableSigns` — the sign is now the
body's, so masking hides it (a static sign could not be masked).

**D12 · The conscious operation (S12).** `operable()`'s ok answer carries
`strain`: unconscious → `{ duration: 1, efficacy: 1 }`; conscious →
`duration = 1 + (CONSCIOUS_DURATION_SCALE − 1) × (1 − relief)`,
`efficacy = 1 − (1 − CONSCIOUS_EFFICACY_SCALE) × (1 − relief)`.
`OperateController` multiplies by `answer.strain.*` and loses
`analgesiaRelief() > 0`, the `× 0.8` and both `conscious ? …` reads.

**D13 · Conditions that hurt, shipped in this build.** `venom.yaml`:
`{ kind: pain, perSeverity: 0.5, character: a burning ache }` — no `site`
(R3). `squeeze.yaml`: `{ kind: pain, perSeverity: <calibrated>, character:
a stabbing pain, site: body.head }` — the build reads the squeeze's stage
scale in `lib/respiration/` and sets the weight so the depth at which its
shipped line speaks reads `hurting`. `site`'s shipped consumer is this row.

---

## ⭐⭐ Host placement

| addition | host | what composing it claims about every host |
|---|---|---|
| `feltPain` / `painSign` / `noticePain` | `VitalsMixin` | Hosts are `Creature` and `Corpse`. Every living body means it (S13: *everybody has it*). A corpse answers *none* through D5's consciousness read — the one host that always says no, and it says so by being dead, with no guard. An animal with no interactive never hears a cue and books no alarm (`rescheduleNotify`'s shipped gate), and still shows the sign. |
| `painAugmenter` | `VitalsMixin.markupAugmenters` | Same hosts; a corpse shows no wince (D5). |
| `pain` effect | `VitalEffect` (declared by `TraumaBehavior.signature` and `Condition.signature`) | **Every one of the ten wound types declares it** — none answers *never* (frostbite is 0 only while frozen). On `Condition` rows it is optional and most rows omit it, as with every other read kind (`sedation` is on two rows). `treated` is meaningful only on a trauma and `site` only on a condition: `check-conditions` refuses `treated` on a row; a trauma's `site` is ignored by construction (the wound has its own). |
| `atStage` on `analgesia` | the effect | Optional; one shipped row (alcohol) uses it. |
| `strain` | `operable()`'s answer | Every operation on every body has one; `{1, 1}` is the honest answer for an unconscious patient, not a *no*. |
| `pain?` on `bodyState` | `Creature`'s subscribable field | Present only when there is pain (S7). |

**The narrowing test.** No guard re-narrows a host set: there is no *is this
a player*, *is this a biped* or *is this alive* check in the read. The two
places a host differs — interactive (the alarm) and conscious (D5) — are
shipped reads, not new guards.

**The quiet form.** Of everything composing Vitals, every living one answers
yes the moment it is wounded. **The mirror** (a value identical on every
host): the weights are per wound *type*, held on the type; nothing is
stamped per body.

---

## Convention conformance

Checked at plan time against `CLAUDE.md` and the tree.

- **No content placement changes**: no `props:`/`cast:` edits, no Locations,
  no new template rows, no namespace root. Three shipped Condition rows are
  edited in place (`venom`, `squeeze`, `alcohol`).
- **Module categories**: nothing new. Types and constants land in
  `Vitals.ts` and `Condition.ts`; the augmenter is module-local like its
  four neighbors. **No exported helper, no new file under `src/mud/`** other
  than tests.
- **Module scope**: declarations only.
- **Import boundary**: `trade-medicine` already imports `Vitals` and
  `Condition` by package specifier; no new specifier is needed. Confirm
  `PainRead`/`Hurt` are reachable through the existing `lib/vitals/Vitals`
  export path.
- **Verbs on objects**: every read is a method on the body.
- **Inter-Stuff contract**: readers call `feltPain()` / `painSign()`; no
  field access. Mixin state is TypeScript `private` with a `_` prefix (no
  `#` on a Stuff host).
- **American English** in every line and name.
- **P3 refuse / skip / throw**: a condition `site` the body lacks → skip to
  no place; an unknown effect kind or a malformed `pain` entry →
  `lint:conditions` fails the build; `feltPain` on a body with no anatomy →
  hurts with `place: null` (a read that finds nothing). No swallowed error.
- **P4 no duck typing**: `PatientReading` and `OperateController` narrow
  with `MixinApi.isVitals` and call typed methods; no `?.()`.
- **P5 the mixin decides**: band, combine, nerves, relief, sign and strain
  are all the body's. The two medic readers only choose which lines an
  audience gets, as they do for wounds today. `OperateController` loses
  arithmetic.
- **P6 persistence**: nothing new is persisted. The three notice fields are
  runtime only and absent from `fieldMeta`.
- **P7 load on use**: a condition row is warmed when its affliction lands
  (shipped); the pain read uses `ConditionApi.conditions().need(path)` like
  `isSedated`. No boot entry, no roster scan.
- **P8 names**: `feltPain`, `painSign`, `PainBand`, `Hurt`, `PainRead`,
  `strain`. No class is added. No verb is added.

**Lint gates this build must pass** (`pnpm -C packages/server lint:family`
runs all): `lint:conditions` (**edited**: `pain` joins `EFFECT_KINDS` with
value checks; `analgesia` accepts a numeric `atStage`), `lint:condition-arms`
(must still read its current count), `lint:mixin-clusters` (pain members
must join Vitals' condition cluster through `this.conditions`; a new island
is a finding, not a ceiling rise), `lint:controller-decisions` (may fall),
`lint:silent-catch`, `lint:unconsumed-seams`, `lint:closed-vocabularies`,
`lint:duck-typing`, `lint:lib-statics`, `lint:authored-prose`,
`lint:content-refs`, `lint:drive-scripts`, `lint:wire-content`,
`lint:test-bootstrap`, `lint:module-scope`, `lint:imports`. Client: the
package's own lint and `Shelf.test.tsx`.

---

## Waves

Each ends at a commit, staged **by name**. Gate between waves:
`pnpm test:near`, `trade-medicine`'s vitest where touched, and
`lint:family`. `pnpm test` runs once, at code-complete.

### W0 — probes (no source change) — ⏩ FOLDED INTO THE DRIVE

> **Build note.** The five probes need a standing world; they are answered
> by the drive's first run (W5) and recorded in the drive record, not as a
> separate boot. Probe 5 (`worldHeldStill` on the card read) was routed
> around in code instead: `feltPain()` reads as the body stands and never
> reconciles, and the notice is seeded *before* a change lands (see W2's
> note), so neither the BODY row nor the cue depends on it.

Answer the five unverified facts in a standing world and record them in
this plan's Risks section:

1. `look` in each Delve room — is any dark? (drive 2)
2. Is the ward brazier burning? (drive 10)
3. What does the step-dart land on a new character — type, severity, and
   does venom reach its first band? (`testharness body <handle>` after
   walking it) (drive 1, 3)
4. A severity-1 liver rupture via `testharness body-wound <h>
   body.torso.liver blunt <energy>`: how many game minutes until the patient
   is no longer conscious, at the wire world's clock scale? (drive 4–8, 13)
5. Does the self card's `bodyState` read run under `worldHeldStill`? (D8's
   silent seed; drive 15)

**Commit:** `plan(pain): W0 probes recorded`.

### W1 — the declaration and the read (D1–D7, D13) — ✅ DONE `9494084ed`

> **Build note.** As planned, plus: (1) `feltPain()` does **not**
> reconcile — it reads as the body stands (the `capacityAsStands` rule; a
> `look` at another body must never integrate it). (2) The nerve walk also
> checks every conduit *up the tree* from the nerve, so a high spine cut
> numbs the legs (the lower spine hangs off the upper in the fixture) — a
> nerve-only `innervatedBy` walk missed it. (3) ⚠ **Pre-existing defect**:
> `squeeze` and `burst-eardrum` were afflicted at stage 0 under the decay
> law and relieved on their first reconcile — they never did anything.
> They now land at 1 and 3 (burst's decay rate is ~3 game days from 3).
> (4) `burst-eardrum` also declares pain (*a sharp ache*, the head) — its
> own cue says *"a stab of pain"*. (5) The squeeze's weight is 1.2 per
> stage (hurting when it lands, sore as it fades); its site is the head.

- `platform/idea/Condition.ts`: the `pain` union member; `atStage?` on
  `analgesia`; `HARM_DEFAULTS.PAIN_PER_SEVERITY`, `PAIN_TREATED_PER_SEVERITY`,
  `PAIN_BAND_AT`, `PAIN_OTHERS_SHARE`, `PAIN_OTHERS_CAP`, `PAIN_REREAD_SEC`;
  a `pain` entry in each of the ten behaviors' `signature`; fix the
  `analgesia` comment to name its real readers.
- `lib/vitals/Vitals.ts`: `PAIN_BANDS` and the types; `feltPain()`,
  `painSign()`; the private nerve-only walk; `analgesiaRelief()` honoring
  `atStage`; `applyEffects`' switch gains `case 'pain'` beside `function`
  (a read — ignored there). Interface entries with doc comments.
- `packages/server/scripts/check-conditions.ts`: the `pain` kind and its
  checks (`perSeverity` number, `character` non-empty string, `site` a
  `body.` key if present, **no `treated`**); `analgesia.atStage` numeric if
  present.
- Content: `venom.yaml`, `squeeze.yaml` (D13), `alcohol.yaml` (D7).
- Tests (`lib/vitals/__tests__/Vitals.pain.test.ts`, importing
  `test-bootstrap`): each type's band at reference severities; D2's four
  constraints; the combine cap; treated easing (set fracture, dressed
  laceration, rewarmed frostbite, embedded vs extracted foreign body);
  interior → exterior `place` + `deep`; a leg wound under a severity-3
  lower-spine fracture contributes nothing while an arm wound still does;
  unconscious and dead → none; relief scaling; alcohol at stages 1–4; a
  condition with and without `site`, and on a body lacking the part.
- **AC 12 test**: for a wounded body, `functionAt` of every part,
  `capacity` of every body capacity, `getConditionBand()`,
  `expressionSuppression()` and `canExert` read identically with relief 0
  and relief 0.6 — and a grep-shaped assertion in the plan's review: no
  file under `lib/combat/`, `lib/exertion/`, `lib/locomotion/` or
  `lib/slot/` references `feltPain` or `painSign`.

**Acceptance:** the read is correct and nothing yet shows it.
**Commit:** `feat(pain): the felt-pain read — wounds and conditions, through nerves, under relief`.

### W2 — the body tells you (D8, D9) — ✅ DONE `f8419ea86`

> **Build note.** The seed is taken **before** a change (`afflict`,
> `applyTreatment`, `leaveWoundOpen` call `seedPainBeforeChange`), else a
> body's first wound would be its silent first read. A restored body that
> already hurts is seeded by its first reconcile, silently. The cue speaks
> only to an interactive **sensor** (the Respiration `bodyCue` gate — no
> new empty `catch`). Both alarm terms are skipped for a body nobody plays
> and for an unconscious one (else NOW would never settle). No help page
> documents the BODY row's cues, so W2's help line went into the row's
> own tooltip text (`Shelf.tsx` desc) and the subsystem docs.

- `lib/vitals/Vitals.ts`: the three runtime fields; `noticePain()` at the
  reconcile tail; the two `nextInterestingAt()` terms; `rescheduleNotify()`
  from `applyTreatment`, `leaveWoundOpen` and the silent seed.
- `lib/creature/Creature.ts`: `pain` on the `bodyState` field.
- `packages/types/src/index.ts`: `pain?: string`; rebuild the types package
  (a stale `dist` reads as phantom type errors).
- `packages/client/src/components/frame/Shelf.tsx`: push `b.pain` after
  thirst; the row description gains *pain*. `Shelf.test.tsx`: a case with
  and a case without.
- `packages/content/platform/content/settings/body.yaml`: nothing — the
  pain dials are `HARM_DEFAULTS`, where the wound dials live.
- Tests (`Vitals.painCue.test.ts`): first read silent; a crossing speaks
  once and names the place; a second wound in the same band is silent;
  deeper speaks; relief onset says *dulled* once and no crossing line;
  relief expiry climbs back silently unless deeper; recovery says *eased*
  once and resets the mark; an unconscious body is silent; a non-interactive
  body books no alarm; `nextInterestingAt()` returns *now* on an unnoted
  change and `now + PAIN_REREAD_SEC` while hurt, `null` when well.
- Help: the page that documents the BODY row's breath cue gains the pain
  word and its three lines (find it with `grep -rn "winded" packages/content/platform/content`).

**Acceptance:** AC 1, 2, 5 (felt half), 6, 7, 9, 10, 11 hold in a standing
world by hand. **Commit:** `feat(pain): the BODY row's pain word and its cues`.

### W3 — look, and the medic's read (D10, D11) — ✅ DONE `8185255e3`

> **Build note.** Others never see `sore`, a competent medic included —
> S10 read literally, and it is what makes *"a masked rupture lists with no
> pain line"* true. `analyze patient`'s placement line reads at every band
> (a wince is plain to anybody); `patient.yaml` has no help text to amend.
> The look line for others is *"They are wincing."* (no pronoun guess).

- `lib/vitals/Vitals.ts`: `painAugmenter`, appended to `markupAugmenters`.
- `platform/idea/cmd/perception/AssessController.ts`: the pain block; the
  sign appended to the non-named affliction line.
- `packages/content/trade-medicine/src/idea/reading/PatientReading.ts`: the
  placement line; the sign appended to the novice sign set **shown** (not to
  the set candidates are matched on).
- Help text: `…/cmd/perception/assess.yaml`, `look.yaml`, and the `patient`
  reading row (`packages/content/trade-medicine/content/trade/medicine/idea/reading/patient.yaml`).
- Tests: the augmenter for self (each character, deep, dulled) and for
  another viewer (hurting → wincing, agony, sore → nothing, masked →
  nothing); assess at untrained / competent on a surface hurt and a rupture;
  a masked rupture still listed by a competent assess with no pain line.

**Acceptance:** AC 3, 4, 5 (seen half). **Commit:**
`feat(pain): look lists your hurts; others see a wince; a medic places it`.

### W4 — the conscious operation (D12) — ✅ DONE `aafaf2ba5`

> **Build note.** ⚠ One behavior change beyond the plan's arithmetic: the
> old controller applied analgesia's × 0.8 duration **even to an
> unconscious patient**; the strain of an unconscious patient is `{1, 1}`.
> `lint:controller-decisions` fell 501 → 499 and is re-pinned.

- `lib/vitals/Vitals.ts`: `strain` on `operable()`'s ok answer and its
  `OperableAnswer` type.
- `packages/content/trade-medicine/src/idea/cmd/medical/OperateController.ts`:
  consume it; delete the binary.
- `…/trade/medicine/cmd/medical/operate.yaml`: one help sentence.
- Tests: `strain` at relief 0, 0.6 and 1, conscious and not; the existing
  `Vitals.sedation.test.ts` and the pack's operate tests still pass with the
  new numbers (a conscious, undulled operation is unchanged at × 1.5 / × 0.8;
  a dulled one moves from × 1.5 × 0.8 = 1.2 to 1 + 0.5 × 0.4 = 1.2 duration
  — equal by coincidence at 0.6 — and efficacy from 0.8 to 0.92).

**Acceptance:** AC 8. **Commit:**
`feat(pain): a conscious operation costs by one minus the patient's relief`.

### W5 — docs made true, the drive, the walk (S14)

- Docs: `docs/subsystems/harm.md` L173 (*frostbite reserved* → ships,
  rewarmed) and a pain section; `vitals.md` (the read, the notice, the
  alarm terms); `metabolism.md` (analgesia's real readers, alcohol's
  relief); `exertion.md` (the BODY row's fourth word). ⚠ `CLAUDE.md`'s map
  lines are left to the sweep.
- `packages/wire/tests/pain.dirty.wire.test.ts` — the blocking drive
  (below). `packages/wire/tests/pain.soak.dirty.wire.test.ts` — the soak
  drive.
- `e2e/tests/pain-walk.spec.ts` — the browser walk: steps 1, 3, 5, 7 in a
  browser (BODY row shows the word; the cue is in the log; `look` shows the
  wince; the row drops after tea). Precedent:
  `e2e/tests/organism-biology-walk.spec.ts`.
- **B2**: make every checkpoint fail once on purpose before trusting green.
- Append the drive record below.

**Acceptance:** the blocking drive is green and the walk ran.
**Commit:** `test(pain): the wire drive, the soak file, the walk; docs made true`.
Then `pnpm test` once, and the MR.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| BODY row pain word | none (a live field) | every `Creature` has the `bodyState` field | `feltPain()` over shipped wounds | the self card subscribes at login; `noticePain` pokes on a change | n/a |
| the cues | none | `self.body` topic, shipped | D8 | the D19 alarm books the read; ⚠ interactive bodies only | n/a |
| self look | `look me` (shipped) | `markupAugmenters` on `VitalsMixin` | `feltPain()` | n/a | n/a |
| the wince | `look <person>` (shipped) | same list | `painSign()` | n/a | the viewer's light, by `look` itself |
| the medic's placement | `assess`, `analyze patient` (shipped) | shipped (`assess` on every body; `analyze` flat over the `patient` reading row) | `feltPain()` | the reading row is warmed by `ReadingCatalogue` (shipped) | competence, read in each reader |
| a row that hurts | none | n/a | `signature: [{ kind: pain … }]` | the row warms when its affliction lands (shipped) — ⚠ `lint:conditions` must know the kind or the build fails; the interpreter skipping an unknown kind is the silent failure this guards |
| a drink dulls | `drink` (shipped) | shipped | `alcohol.yaml` `analgesia` entries with `atStage` | same | n/a |
| the eased operation | `operate` (shipped) | the surgical kit, shipped | `strain` on `operable()` | n/a | n/a |

No new verb, so no view, no `commandContributions` entry and no `requires:`.
The two links that can fail silent here are **load** on the cue (a change
nobody reads — closed by D8's *now* term) and **data** on a row (an effect
kind the lint does not know — closed by editing `check-conditions`).

---

## Acceptance-criteria coverage

| AC | waves | proved by |
|---|---|---|
| 1 word + cue once per worsening | W1, W2 | unit (cue rules); drive 1 |
| 2 an interior injury hurts in a region | W1, W2 | unit; drive 4 |
| 3 `look` at yourself lists hurts with character | W3 | unit; drive 3 |
| 4 others see a wince; a medic places it | W3 | unit; drive 5, 6 |
| 5 willow tea dulls felt + seen, says so once, wound unchanged | W1–W3 | unit; drive 7, 8 |
| 6 splint eases; rewarmed frostbite burns; no nerve, no pain | W1, W2 | unit; drive 9, 10, 11 |
| 7 being drunk dulls | W1 | unit; drive 12 |
| 8 a conscious operation eased by relief | W4 | unit; drive 13 |
| 9 a condition authored to hurt hurts, no code | W1 | unit over a test row; drive 14 |
| 10 the same after a restart | W2 | drive 15 |
| 11 a mended wound's pain goes, said once | W2 | unit; drive 16 |
| 12 no capability changes | W1 | the AC 12 unit test; the no-reader check |

Nothing is unmapped.

---

## Test & gate strategy

**Unit tests** carry the arithmetic: bands, the combine rule, D2's four
constraints, nerves, relief, the cue state machine, `strain`. **Only the
drive can prove** the alarm tells a real player in time, the row repaints,
and the restart.

**The blocking drive** — `packages/wire/tests/pain.dirty.wire.test.ts`
(`.dirty.`: it springs the one-shot dart, harvests the garden, spends ward
stock). `declareFile` packs: `terminus`, `trade-medicine`, `newbie-wilds`,
`generic-objects`, `species-and-names`, `trade-forestry`, `base-library`,
plus the lounge pack for step 12. Every checkpoint that reads pain also
asserts the character **is conscious** — an unconscious body reads *none*,
which would pass the *no pain* steps for the wrong reason.

| # | step | pace | assertion | staging tool |
|---|---|---|---|---|
| 1 | a trap hurts | instant | player | none — walk into corridor-1; assert the word matches W0's probed severity and the cue names a foot |
| 2 | in the dark | instant | player | none if W0 finds a dark Delve room; else see R7 |
| 3 | look at yourself | instant | player | none |
| 4 | an injury inside | instant | staged | `testharness body-wound <B> body.torso.liver blunt <energy>` |
| 5 | the wince | instant | player | none (both in the lit ward) |
| 6 | the medic places it | instant | staged | `practice medicine hard success` × 8 for the competent reader |
| 7 | willow tea | short | player | none — harvest, steep, drink, as `clinical-medicine.dirty` does |
| 8 | the mask hides the sign | short | staged | step 4's wound; tea from step 7's batch |
| 9 | a splint | instant | staged | `testharness body-wound <C> body.arm.left blunt <energy>` to a fracture of severity 1.3–1.45; the splint by `/auth/test-hand` |
| 10 | frostbite's trap | instant | staged | `testharness body-wound <D> body.arm.left.hand cold <magnitude>`; `warm` at the ward brazier |
| 11 | nerves | instant | staged | `testharness body-wound <E> body.torso.spine.lower blunt <energy>` to severity ≥ 3 (a fracture — it does not bleed), then `… body.leg.left.foot point …`, and a control wound on an arm that **does** hurt |
| 12 | a drink | short | player | `fundedAccount` for the tab; a wound from an earlier step |
| 13 | on the table | short | staged | see R1 — `operate … for extraction` on a conscious patient carrying the dart's needle, twice (two patients, or one re-staged), undulled then after tea; compare the two durations and efficacies |
| 14 | a venom | instant | staged | `testharness afflict <F> /platform/idea/Condition/metabolism/venom` |
| 15 | restart | short | staged | `restartWorld()`; reopen the sessions |
| 16 | it eases | instant | staged | a small `point` wound, then `testharness clock-advance` (within the one-day limit) and one `assess` — real mending, no severity-lowering tool |
| 17 | relief wears off | short | player | `testharness clock-advance` past the tea's clearance, then one `assess` |

**Tools this build owes: none.** Every staged state is reachable with the
shipped `testharness` subcommands. Two cautions the file must honor:

- `clock-advance` moves the whole world's clock. Run the rupture steps
  (4–6, 8) to completion **before** any advance, on characters not needed
  afterwards.
- An alarm is booked in real milliseconds and a clock jump does not fire it.
  After an advance the test issues one command that reads the body
  (`assess`) and expects the cue in that command's output.

**The soak drive** — `packages/wire/tests/pain.soak.dirty.wire.test.ts`
(`pnpm wire:soak pain`), after merge, never blocking:

1. A puncture left alone over game days steps down and says *eased* once —
   `span · player`. Its staged twin is blocking step 16.
2. A dulled, untreated rupture over a game day: the patient feels little
   while the dying arc runs — `span · staged`. Its staged twin is blocking
   step 8 plus the shipped mortality unit tests.

**The walk** — `e2e/tests/pain-walk.spec.ts`, once, at code-complete.

**Gates**: `lint:family` after every wave; `test:near` reflexively; the
`trade-medicine` pack's vitest in W3 and W4; the client's tests in W2;
`pnpm test` exactly once at code-complete (and again at `/finalize`).

---

## Risks & opens

**Where the requirements do not fit the code — for the owner's eye.** Scope
is not reopened; each is implemented as stated here and recorded.

- **R1 · Drive step 13 cannot run as written.** `rupture-repair` is
  `anaesthesia: required`, so `operable()` refuses a conscious patient. The
  conscious operations are `extraction` and `bleed-control` (`advised`).
  The plan drives step 13 with **extraction of the dart's needle** — the
  Delve's own wound — which proves the same thing (S12, AC 8). Changing the
  op row is content design, not this build's.
- **R2 · *"Something deep in your belly"*.** No part carries a region word
  and the biped torso has no chest/belly split, so the region is the
  nearest exterior part's own name: *"Something deep in your torso is
  hurting."* A belly would be new authored data on body modules. The drive
  asserts `/deep in your torso/`.
- **R3 · *"Hurts at the bite"* (drive 14) vs S4's *"the place its row
  gives"*.** An affliction record has no site, and a venom row cannot know
  where the bite was. The plan follows S4: venom's row gives no place, so
  its cue is *"You are hurting."*; when a bite's wound exists (the dart) the
  wound names the place by itself. Carrying a bite site onto the record
  means a new stored field plumbed through the toxin burden.
- **R4 · The dart does not *sting*.** It embeds a needle, so the wound is a
  `foreign-body` (*a stabbing pain*) with an envenomation beside it, not a
  puncture. Drive 1 and 3 assert on the place and on whatever W0's probe
  shows the dart lands; the requirements' *"stings"* is illustrative.
- **R9 · The ledger's *"a row, not a table in code"*** for per-type weights
  is superseded by requirements S5 and Placement (*"declared beside its
  behavior"*). The weights are `HARM_DEFAULTS` dials read by the closed
  table.
- **R11 · The ledger says *extend `noteBodyState`*.** The plan extends the
  **row** (Creature, types, Shelf) and puts the cue in Vitals, because the
  row is assembled on `Creature`, `Exerting`'s sentence is *what working
  does to a body*, and each body mixin already speaks its own `self.body`
  cue. The crossing rule is therefore stated twice (breath, pain). A third
  ladder — sleep's tiredness is next — is the signal to promote one shared
  value object; this build does not invent it at two.

**Engineering risks.**

- **R5 · The rupture patient is on a clock.** An untreated rupture bleeds
  like a laceration; W0 measures how long the patient stays conscious. If
  steps 4–8 do not fit, stage the rupture immediately before each group on
  a fresh character, or hold the patient with the shipped `transfuse`.
  Never weaken the bleed.
- **R6 · The booked re-read is a sample, not a prediction. ✅ DECIDED (owner, 2026-11-29): the 5-game-minute re-check — no closed-form time-to-band.** D8's second
  alarm term re-reads a hurt or medicated interactive body every
  `PAIN_REREAD_SEC` game seconds. It is the slate's own cadence and it is a
  hint, never a fact — but it is a recurring booked read where the shipped
  alarm had only exact deadlines. If the owner wants exact crossings only,
  the alternative is giving each `TraumaBehavior` a closed-form
  *time-to-severity* and the toxin burden a *time-to-level*; that is a
  larger change and the build should stop and ask rather than start it.
- **R7 · Delve darkness is unverified.** If no Delve room is dark, drive 2
  runs wherever W0 finds the nearest dark place a new player can walk to;
  if none exists, stop and say so — do not stage a dark room.
- **R8 · The first read after a restart.** D8's silent seed books the
  re-read, but only if the login read is not under `worldHeldStill` (W0
  probe 5). If it is, book from the body's own come-live path instead (find
  the caller that restores `conditions`), not from a new hook.
- **R10 · `Vitals.ts` and `Condition.ts` are large and shared.**
  `build/cast-in-winter` reworks cold; expect merge contact near the
  frostbite behavior and thermal reads. Catch up from master before W1 and
  again before the drive.
- **R12 · Removing `pain` and `wincing` from two rows' static signs**
  changes which candidates `analyze patient` offers for those conditions
  (they match on their remaining signs). Run the pack's `PatientReading`
  tests; a changed differential is expected and should be read, not
  re-pinned blind.
- **R13 · Message order.** The crossing cue rides the alarm at delay 0, so
  it should follow the trap's own narration. If the walk shows it arriving
  first, fix the order at the alarm, never by a delay.

**Stop and ask, rather than guess:** anything that would add a stored field,
a new verb, a new view key, a ceiling rise on any gate, or a second reader of
pain outside the four the requirements name.

---

## Deferred seams

Attach points this build leaves clean; the design lives in the slates named.

- **Pain as an input to the mind** — `feltPain().band` is the read
  equanimity will take → [mind-slate](../slates/engine/mind-slate.md). If it
  needs the scalar, it asks then.
- **Pain on use, neuropathic, chronic, referred** → D4's nerve walk and
  D2's per-type entry are where each attaches →
  [physiology-slate](../slates/engine/physiology-slate.md) Part 4.
- **Tolerance; new painkillers; local numbing** — a row's `analgesia`
  entry; a per-site relief would join D4's gate →
  [pharma-slate](../slates/trades/pharma-slate.md).
- **NPCs and animals acting on pain** — `painSign()` is readable by a brain
  today; nothing reads it → [npc-behavior-slate](../slates/engine/npc-behavior-slate.md).
- **A region word (belly, chest)** and **a bite site on an affliction** (R2,
  R3) → notes for physiology-slate at the sweep.
- **One shared crossing rule** for the body's word ladders (R11) → the sleep
  build's plan.

---

## Critical files

Read first, in this order:

1. `docs/requirements/pain-requirements.md`
2. `packages/server/src/mud/platform/idea/Condition.ts` — L755–850 (the
   effect channel), L895–945 (`TraumaBehavior`), L1531 (the table), L287–500
   (`HARM_DEFAULTS`)
3. `packages/server/src/mud/lib/vitals/Vitals.ts` — L1245–1380 (intensity,
   `partPhrase`, augmenters), L1986–2025 (sedation, relief), L2221–2290
   (consciousness), L2440–2545 (the nerve walk), L3062–3085 (`operable`),
   L3600–3660 (reconcile + `noticeGripLost`), L4358–4410 (`afflict`),
   L4611 (`applyTreatment`), L4780–4873 (the alarm)
4. `packages/server/src/mud/lib/exertion/Exerting.ts` L380–480 (the cue
   rule being restated) and `lib/creature/Creature.ts` L370–390 (the row)
5. `packages/server/src/mud/platform/idea/cmd/perception/AssessController.ts`
6. `packages/content/trade-medicine/src/idea/reading/PatientReading.ts` and
   `…/src/idea/cmd/medical/OperateController.ts`
7. `packages/server/scripts/check-conditions.ts`,
   `check-condition-arms.ts`
8. `packages/wire/tests/clinical-medicine.dirty.wire.test.ts` and
   `packages/content/platform/content/platform/cmd/system/testharness.yaml`
9. `packages/client/src/components/frame/Shelf.tsx` L345;
   `packages/types/src/index.ts` L2573
10. `docs/subsystems/harm.md`, `vitals.md`, `exertion.md`,
    `metabolism.md`; `docs/review-questions.md` (the B questions)

---

## Drive record

**Blocking drive** — `packages/wire/tests/pain.dirty.wire.test.ts`, owned
world on port 2016, four runs (2026-11-29). **Final: 16 / 17 requirement
steps green; step 9 (the splint) red on finding F1 — fixed in review (owner:
"fix the thing"), to be re-driven at `/finalize`.**

⚠ **The drive stands in the `/world/testbed` scaffold**, not the Delve and
the infirmary the requirements name: `lint:wire-content` refuses a new drive
naming locality content (docs/testing.md § The scaffold). It stages what it
consumes — the passage trap re-armed, wounds through each channel's own fold,
the tea steeped from a handed pot and bark, the shop hearth lit by `light`.
The content consumers are the **walk's**: `e2e/tests/pain-walk.spec.ts`,
**2 / 2 green** in a browser — the Delve's step-dart on a bare foot (the BODY
row word, the cue naming the foot, `look me`), and a hurt liver in the
infirmary ward dulled by analgesia (cue, row hurting → sore).

How each step is made: 1–3 player (the trap, in the dark) · 4 staged (a
blunt blow to the liver **bruises** it — a rupture comes only through a
fractured torso, whose own pain would be the worst hurt; a bruised liver is
the internal injury with no wound in sight) · 5–6 player (others name the
body by `#id`: a handle is not a name a stranger sees) · 7 player (`steep`,
then `dose me with pot`) · 8 player · 9 staged — **F1** · 10 player (`light
hearth`, `warm by hearth`) · 11 staged · 12 staged (alcohol dosed to band 3)
· 13 measured: the two operations' real durations, 101 250 vs 81 000 ms =
0.8 = 1.2 / 1.5 · 14 staged · 15 restart, a fresh body with a fracture · 16–17
a clock jump of 6 h / 15 m.

**What the drive found** — fixed in this MR except F5 (clinical-medicine's dose model):

- **F1 (pre-existing, harm model) — FIXED in review on the owner's word.**
  `response.blunt.fractureThreshold` (1.5) equals `COMPOUND_FRACTURE_SEVERITY`
  (1.5), so **no blunt blow ever lands a fracture `splint` will take** (*"That
  break is too bad for a splint. It wants surgery."*). The compound line
  rose to 2.5 (and `compound-fracture`'s `minSeverity` with it): a bone breaks
  before it is driven through the skin, so a closed break 1.5–2.5 is the
  splint's. Lowering the break threshold instead would have changed how
  often bones break in every fight. A unit test pins compound > break.
- **F2 (pre-existing) — `Metabolic.introduceToxin`.** It added the dose to a
  body whose metabolism clock was stale, so the next read integrated the gap
  after the dose and cleared it; and it derived no condition until something
  next reconciled metabolism (nothing incidental does). `dose` said *"You take
  a dose"* and left nothing. Both fixed; unit-tested red-then-green.
- **F3 (pre-existing) — analgesia's clearance** was 1.5 burden per game
  **minute**: a dose of willow tea was gone in about a minute, before any
  relief could be felt. Now 0.008/min (one dose holds its band ~2 game hours).
  ⚠ `antibiosis` (1/min) and `anaesthesia` (3/min) look the same — not changed;
  a finding for clinical-medicine.
- **F4 (pre-existing) — `warm` bound only a thing itself burning**
  (Combustible); a lit hearth, furnace or forge is a Burner and answered
  *"won't burn"*. It takes either now (view + controller).
- **F5 (pre-existing) — drinking a remedy reaches no band**: a drink's dose
  is divided by body mass, so a pot of willow tea drunk moves the burden ~0.007
  against a band at 1. Not changed (clinical-medicine's dose model); `dose` is
  the remedy's verb and the drive uses it.
- **F6 (staging tool) — `testharness afflict` on a store-raw toxin** (alcohol:
  grams stored, bands read in BAC) landed at stage 0. It now doses in steps to
  the asked-for stage.
- **B2 caught one false green**: step 13 first passed on a refusal containing
  the word *"operation"*; it now compares the engagements' durations.

**Soak drive** — `packages/wire/tests/pain.soak.dirty.wire.test.ts`
(`pnpm wire:soak pain`), for the soak lane after merge.
