# Clinical medicine — blood, the operating table, and the two hands of care

> **Status: PARTIAL** — ✅ shipped as the clinical-medicine build, MR !290
> (2026-09); what remains is the retirement. All
> three legs landed: the **blood loop** (type/draw/store/transfuse + the
> `marrow` reserve → [blood.md](../../subsystems/blood.md)), the **operation
> catalogue** over a durative `operate` + the foreign-body wound
> ([harm.md](../../subsystems/harm.md)), and the **`medicine`/`nursing`**
> profession split + the nurse seat; plus `prescribe`→`administer`, a
> personal `calendar` ([calendar.md](../../subsystems/calendar.md)), and the
> autarky supply (physic garden → simples → `steep`).
> **Left:** only this slate's retirement — every residual thread now has
> another home: the blood-bank economy → [blood-slate](../engine/blood-slate.md)
> (itself mostly shipped); cold storage →
> [cold-chain-slate](./cold-chain-slate.md); surgery →
> [surgery-specialty-slate](./surgery-specialty-slate.md); labs →
> [sampling-and-labs-slate](./sampling-and-labs-slate.md); pharma →
> [pharma-slate](./pharma-slate.md); the calendar →
> [personal-calendar-slate](../engine/personal-calendar-slate.md); **veterinary** →
> [health-vertical-slate](./health-vertical-slate.md); the **NGN anchor**
> and the **SBAR / deteriorating patient** →
> [medic-judgment-slate](./medic-judgment-slate.md). Salvage § Open
> questions and § Adjacent verticals into their homes, repoint the three
> inbound links, then delete.
> **Size:** a tail — the retirement.

The recovery build made a body that heals and a clinic that treats. It left
two holes it deliberately did not fill: a **rupture bleeds you out with only
a one-tick field `operate` to stop it**, and **lost blood only comes
part-way back by rest** (`PLASMA_RESTORE_CEILING_FRAC = 0.85`, held on
purpose). This build fills both — blood you can give and receive, and
operations that are real procedures — and in doing so splits the medical
trade into the two professions it has always implied.

---

## Findings from the pain build (MR !719, 2026-11-29)

Found by the pain drive, left for this trade:

- **Drinking a remedy reaches no band.** A drink's toxin dose is
  `absorbed × potency / bodyMass`, so a whole pot of willow tea drunk moves
  the analgesia burden by ~0.007 against a first band at 1. `dose` (which
  injects the row's amount straight to the burden) works; drinking the same
  tea does nothing. One `toxicity.amount` field means two things — per dose
  for `dose`, per kg for a drink.
- **`antibiosis` (1/min) and `anaesthesia` (3/min) clear in game MINUTES**,
  as analgesia did (1.5/min — fixed to 0.008/min by the pain build, so a dose
  holds about two game hours). Check each against how long the remedy should
  last.

## The thesis

> ⭐⭐⭐⭐⭐ **Blood is the resource a body runs out of, an operation is the
> act that spends it to save it, and the two hands at the table — the doctor
> who intervenes and the nurse who keeps you alive while it happens — are
> different practices, not one job at two skill levels.**

Three claims that make this one build, not three:

1. **Blood + operations are the same loop.** An operation costs blood; a
   fighter loses blood; transfusion is the counterplay that buys the time to
   finish. Build either alone and it is half a mechanic. The combat payoff —
   a medic with compatible blood on hand keeps a bleeding fighter in the
   fight — is the reason blood matters here and not just in a clinic.
2. **Surgery is a *catalogue of operations*, not a theatre.** We are
   **not** building the abstract operating-theatre/team meta as a system
   (user direction, 2026-09-24). We are building concrete operations, each a
   gameplay loop with real inputs and a real during-state. Anaesthesia,
   asepsis and instrument grade enter as **per-operation inputs**, not as a
   designed subsystem.
3. **Nursing is its own Discipline.** Recovery already shipped the seam:
   the **carer** (continuous presence that buys recovery *rate*) versus the
   **treater** (the episodic intervention). Care is a genuinely different
   competency from diagnosis and surgery, and a nurse should advance *as a
   nurse* on the axis recovery already made valuable.

---

## What already exists (do not rebuild)

- **Blood as a vital** — `bloodVolume` (`lib/vitals`), drained by every bleed
  toward the exsanguination window ([harm.md](../../subsystems/harm.md)).
  Platform. The transfusion *door* does not exist yet.
- **The `PLASMA_RESTORE_CEILING_FRAC = 0.85` seam** (`Metabolic.ts`) — rest
  restores lost blood only part-way, ON PURPOSE, so transfusion has a reason
  to exist. ⚠ This build honours it: transfusion is how you close the last
  15%, not rest.
- **`operate`** (recovery, `trade-medicine`) — the one-tick field act that
  closes a rupture. The honest minimum; this build deepens it into the first
  row of the operation catalogue (durative, blood-costing, interruptible).
- **The carer/treater seam** — `TendingEngagement` + `_setCarer` (the nurse
  role, mechanically) vs `applyTreatment` (the doctor role). Already distinct
  in code; this build names them.
- **The `medicine` Discipline** (platform content) + `competenceBandFor` /
  `creditDeed`. The doctor's axis. No `nursing` Discipline yet.
- **The medical `Business`** — the Terminus infirmary, one `physician`
  position + roster + appointing authority. No nurse position, no blood bank.
- **[blood-slate](../engine/blood-slate.md)** — the deep blood design (genotype/
  phenotype endowment, per-`Species` allele frequencies, the compatibility
  cost curve, screening, gift-credits, the blood-bank shortage economy). This
  umbrella takes the **combat/clinical core** from it and DEFERS the deep
  economy back to it (see Leg 1).
- **[medic-judgment-slate](./medic-judgment-slate.md)** — diagnosis as the
  graded act. Stays its own thread; this build consumes its `assess` surface,
  does not re-own it.
- **The `nurses.ts` brain** — currently used by the *physician* NPC. The
  naming already conflates the two roles; Leg 3 sorts it out.
  ⚠⚠ **And it has never run.** Found at the template-inheritance sweep
  (2026-09-26) by reading a live boot log: the infirmary's `physician`
  and `nurse` rows write `{ brain: …, cadenceMs: 20000 }`, and
  `cadenceMs:` is not a key `Behaved._parseTrigger` understands — the
  spec has no `trigger:` at all, so every one of them is skipped with
  `bad trigger 'undefined'` and the brain is never wired. The
  physician's `shifts` spec is skipped the same way. The correct form
  is `trigger: cadence:20s`; `trade-ranching`'s `farm-dog.yaml` already
  carries a comment diagnosing exactly this key, so the infirmary is
  the copy that was never fixed. Left here rather than fixed at a sweep
  because turning two never-run brains on is a behaviour change this
  build should own, not a docs pass.

> **Therefore what is genuinely new here is:** blood you can draw, store and
> transfuse (with type + a real incompatibility reaction); a catalogue of
> concrete operations over a durative, blood-costing `operate`; and the
> `nursing` Discipline + the nurse position that formalises the shipped
> carer seam — all filed into the right namespaces.

---

## Leg 1 — Blood (the combat spine)

**In this build:**
- **Blood type as a heritable endowment.** Platform, sits with species/race
  (per-`Species` allele frequencies, `untested` until tested). A `test` act
  learns your own type.
- **Compatibility + the incompatibility reaction.** Platform (harm/vitals).
  Wrong-type transfusion is a graded harm, not a lookup failure — the
  values/consequence hook. Non-hierarchical across species; a volume-expander
  floor (saline buys time without cells).
- **The acts:** `draw` (needle/kit → a blood unit), store (a blood unit as a
  `Bulkable`/`Contaminable` good with a shelf life), `transfuse` (the line →
  raises `bloodVolume`). `trade-medicine`, instrument-afforded like `operate`.
- **Donation as the supply.** Giving costs the donor's biological `Reserve`
  and reads on the body; rest brings it part-way back (the 0.85 seam).
- **The combat loop.** A bleeding fighter + a compatible unit on hand =
  transfusion buys survival/uptime. Blood as a carried, stockpiled,
  spend-under-pressure resource. This is the leg's reason to exist.

**Deferred (stays in [blood-slate](../engine/blood-slate.md)):** the blood-**bank
economy** — the shortage summons, the recipient→donor loop, gift-only
chronicle/renown credits, formal screening programs, the disposition/trait
payoffs. Supply exists (draw→store→transfuse); the institution's *social
economy* is a later cut.

---

## Leg 2 — Operations (concrete, not the theatre)

**Deepen `operate`** from the one-tick stub into a **durative, interruptible
engaged step with a during-clock that consumes blood** — the patient keeps
bleeding while you work, so a severe case on a low-blood body is a race, and
transfusion (Leg 1) is the thing that buys you the time. Then a **catalogue
of operations**, each a row, not a new engine per operation.

**The row shape** (what makes an operation "game out"):
*the wound/condition it addresses · the instrument · the competence gate
(which Discipline, which band) · the blood it costs · the during-clock /
duration · the failure mode (interrupted, under-skilled, dirty field) · the
anaesthesia input (conscious vs not — pain and thrash if not).*

**The starting catalogue** (combat-adjacent; refine at requirements):
| operation | addresses | seam |
|---|---|---|
| **bleed control** | an arterial/heavy bleed still draining | the caustic "still-happening" during-model; the first thing a medic does |
| **foreign-body extraction** | an embedded round/blade/splinter | the injury→wound the ranged/combat build leaves |
| **amputation** | a limb too destroyed to save | ⭐ the clean seam to the future **prosthetics/augmentation** build — we do the REMOVAL (`severPart`, shipped), that build does the replacement |
| **rupture repair** | the internal bleed `operate` shipped for | deepen the shipped verb into row #1 |
| **compound-fracture setting** | a break that broke the skin | beyond a `splint`; the surgical version |

**Out (deferred):** the abstract theatre/team/anaesthesia *meta as a
system*. Anaesthesia is a per-operation input here, not a designed subsystem;
the surgical *team* (an assistant passing instruments, a dedicated
anaesthetist) is a richness a later build can add on top of the catalogue.
⭐ This is the deliberate re-pitch of the earlier surgery draft: operations
that game out, not surgery as a concept.

---

## Leg 3 — The two professions

- **`nursing` Discipline** (NEW, platform content) — advances on the **care**
  axis: the continuous carer loop recovery already made valuable (tend,
  dress, administer meds/blood, monitor, keep the field clean). A nurse
  advances by *keeping people alive and comfortable over time*, not by
  cutting. `creditDeed` on the tending acts.
- **`medicine` Discipline** (exists) — the doctor's axis: diagnose
  (`assess`/medic-judgment), operate (the catalogue), prescribe/dose, make
  the transfusion decision.
- **Two positions in the medical `Business`** — the infirmary gains a
  `nurse` position beside `physician`, each gated on its own Discipline; the
  business gains a blood-bank dimension (donation intake + a store of units).
- **Fix the conflation** — the `nurses.ts` brain currently drives the
  *physician*. Sort the brains: a nurse brain that tends/administers on the
  care axis, a doctor brain that diagnoses/intervenes.

⭐ The two roles are **complementary at the table**: the doctor operates
(spends blood, races the clock), the nurse keeps the patient alive during and
after (transfuses, tends, buys rate). This is the game's natural
two-person clinical scene, and it is combat-relevant (a field medic pair).

---

## Filing — the pass this build owes (your "file it correctly")

A first-class part of the build: put each piece in its honest namespace.

| layer | what lands there |
|---|---|
| **platform / kernel** (`lib/vitals`, `lib/harm`, `lib/race`) | how the body works: blood type (heritable), the transfusion *effect* on `bloodVolume`, the incompatibility *reaction*, blood loss during an operation |
| **platform content** (`Discipline/`) | the *skills*: `nursing` (new) + `medicine` (exists) |
| **`trade-medicine`** (pack) | the *acts*, instrument-afforded: `draw` · `transfuse` · `test` · the operation catalogue over a deepened `operate`; the needle / line / blood unit |
| **business + `employment`** | the *professions* + supply: the nurse & physician positions, the blood-bank dimension on the medical Business |

⭐ The test that keeps it honest: a second clinic (or a battlefield tent)
needs **zero pack code** — it is rows + positions. Biology never lives in the
pack; the pack only holds the acts and the instruments.

---

## Lens pass (`docs/design-lenses.md`)

1. **Pedagogy** — two Disciplines now exercised: `nursing` (care over time)
   and `medicine` (diagnosis + intervention). Blood-type compatibility is a
   real, derivable rule (a genuine ABO-shaped teachable, non-hierarchical
   across species). The operation catalogue teaches triage and sequencing
   under a bleed clock.
2. **Creative expression** — operations are authored rows; a second clinic
   is rows + positions; the ordinary case (stop a bleed) needs no code, the
   bespoke (a species-specific operation) is a row.
3. **Immersion & roleplay** — the two-hand clinical scene (doctor + nurse),
   the field-medic pair, the race against a bleed clock. Emerges from the
   sim, never a gauge.
4. **Values & self-improvement** — consent to operate (the unconscious
   emergency exception → [accountability.md](../../subsystems/accountability.md));
   the wrong-type transfusion as a real harm; who is licensed to cut (the
   College of Physic, [health-vertical](./health-vertical-slate.md)); giving
   blood as a cost borne for another.
5. **Technology & magic (epochs)** — blood transfusion and asepsis are
   modern markers; the arcane fork already exists (the `mend` spell). The
   dials (type known/unknown, anaesthesia available or not) sit per-operation,
   so one engine spans battlefield-crude to modern.
6. **Economy & governance** — blood as a produced/consumed resource
   (donation → store → transfuse); the surgeon and nurse as two scarce
   `employment` vocations; care priced by the shipped `labourIndexed` tariff.

---

## Collisions

- **recovery / harm.md** — `operate`, `applyTreatment`, the carer/treater
  seam, the bleed model, `severPart`, the 0.85 plasma ceiling. Build ON
  them; do not fork the treatment primitive.
- **[blood-slate](../engine/blood-slate.md)** — this umbrella takes the combat core;
  the deep economy stays there. Keep them in sync.
- **combat / ranged** ([combat.md](../../subsystems/combat.md),
  [ranged.md](../../subsystems/ranged.md)) — the bleed-out that transfusion
  answers; foreign-body extraction addresses the wounds they leave; the field
  medic pair.
- **augmentation** ([augmentation-slate](../engine/augmentation-slate.md)) —
  amputation is the removal seam; that build owns the replacement
  (prosthetics). We stop at the stump.
- **[medic-judgment-slate](./medic-judgment-slate.md)** — diagnosis stays
  its own thread; we consume `assess`.
- **The infirmary Business** (Terminus) — gains the nurse position + the
  blood-bank dimension; a first venue, not a new place.
- **[mind-slate](../engine/mind-slate.md) / [psychology-slate](../society/psychology-slate.md)**
  — mental health is explicitly OUT of this thread (less physiological). The
  only future bridge is combat trauma.

---

## Open questions (for requirements, not now)

1. **How many operations ship in v1?** The five above, or a tighter three
   (bleed control · extraction · rupture) with amputation/compound-fracture
   as fast-follows?
2. **Blood unit shape** — a `Bulkable` liquid good, a `Contaminable`
   (it can be tainted / go off), and a `Stackable` store? How much of the
   spoilage/contamination stack does a blood unit reuse?
3. **Species compatibility** — how far does cross-species blood go? Same-clade
   only, a graded penalty, or the volume-expander floor for all? (blood-slate
   has the cost-curve design.)
4. **Nurse vs doctor affordance boundary** — exactly which acts each
   Discipline gates. First cut: nurse = tend/dress/administer/transfuse/
   monitor; doctor = diagnose/operate/prescribe. Where does transfusion sit
   (both?).
5. **The during-clock's floor** — how deep before it becomes a dexterity
   minigame? Hold the line: a situation the sim resolves from honest inputs
   (skill, blood, field, anaesthesia, severity), never a twitch/QTE
   ([uncertainty.md](../../uncertainty.md)).

---

## Adjacent verticals — design-considered, deferred

- **Veterinary medicine** — NOT a separate trade and NOT a substrate
  question: the clinical substrate is **species-agnostic** (`VitalsMixin`
  on `Creature`, blood per-`Species`), so vet is a **Discipline branch**
  (`veterinary` under `health`) applying the same acts to an animal
  patient. The constraint that keeps it open: no medical act gates on
  personhood. Its own future slate; collides with husbandry/ranching/pets.
- **The pedagogy anchor (an ed-tech partner).** ⭐ Nursing here is the
  **NGN/NCLEX clinical-judgment cycle** (recognize cues → prioritize → act
  → evaluate), and it honours the teachability boundary — the sim teaches
  the **decision**, the real practicum owns the **motor** (phlebotomy/
  surgical hands), and the partner's catalog owns the **referent** (real pharmacology;
  our drugs are invented on purpose). A `nursing` competence is a portable
  Transcript row — the federation's transferable-competence promise. This
  is why nursing is a flagship education vertical.
- **The SBAR handoff + the shift-long deteriorating-patient lab quest**
  (NGN Q5) — the **scenario layer** (eternal-university / demo /
  health-vertical), riding this build's two-role scene and worsening
  clocks. The build leaves the seam; it does not build the scenario.

## Cross-references

- [blood-slate](../engine/blood-slate.md) — the deep blood design (deferred economy).
- [recovery-slate](../engine/recovery-slate.md) — where `operate`, the carer/treater
  seam, `medicine`, and the 0.85 plasma ceiling shipped.
- [health-vertical-slate](./health-vertical-slate.md) — the College of
  Physic (who may cut), public health, the teaching theatre.
- [medic-judgment-slate](./medic-judgment-slate.md) — diagnosis (not this
  build's).
- [augmentation-slate](../engine/augmentation-slate.md) — the prosthetics the
  amputation seam feeds.
- [physiology-slate](../engine/physiology-slate.md) — the body's function/intervention
  substrate.
- [harm.md](../../subsystems/harm.md) · [vitals.md](../../subsystems/vitals.md)
  · [mortality.md](../../subsystems/mortality.md) — the body.
- [advancement.md](../../subsystems/advancement.md) — the Discipline catalog
  (`nursing` is new here) · [employment.md](../../subsystems/employment.md) —
  positions · [reserve.md](../../subsystems/reserve.md) — the donation cost ·
  [race.md](../../subsystems/race.md) — heritable blood type.
- [design-lenses.md](../../design-lenses.md) — the six-lens pass above.
