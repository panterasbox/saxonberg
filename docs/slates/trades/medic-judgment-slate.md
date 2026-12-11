# Medic-judgment slate (working doc) — clinical reasoning as the graded act

> **Status: PARTIAL** — the honest body shipped →
> [harm.md](../../subsystems/harm.md),
> [mortality.md](../../subsystems/mortality.md),
> [advancement.md](../../subsystems/advancement.md); `Tariff` + `order
> treatment` shipped (MR!254); the reasoning layer did not — `treat` still
> auto-picks the worst bleeding wound (harm.md § the medic vertical) and
> grades outcome, not decision.
> **Left:** stop auto-selecting (player picks target + modality) · cues
> without names on `assess`/`analyze` · triage under the deterioration
> clocks · decision-graded `ActSignature` sub-checks · the
> clinical-judgment competence (channel vs own Discipline) · the
> unfolding NGN-timeline patient · the SBAR handoff · the NPC medic brain
> behind `order treatment` · the ed-tech claim-feed
> **Size:** a build

See also:

- [inquiry-slate.md](../society/inquiry-slate.md) — **the template.** Same
  epistemic spine ("truth is demonstrated, not stated"); this is its
  specific-patient register, alongside deduction's specific-past-event one.
- [deduction-slate.md](../world/deduction-slate.md) — sibling: investigate a
  **specific case** by demonstrated evidence. The medic investigates a
  **present** patient the same way.
- [../../subsystems/harm.md](../../subsystems/harm.md),
  [../../subsystems/mortality.md](../../subsystems/mortality.md),
  [../../subsystems/metabolism.md](../../subsystems/metabolism.md) — the
  **honest mechanism** this rides. Already built; the reasoning layer is
  what's missing.
- [../../subsystems/advancement.md](../../subsystems/advancement.md) — the
  **Competence / Discipline / `ActSignature`** spine the graded decisions
  bank into (the `medicine` Discipline, harm.md:225-227).
- [college-slate.md](../society/college-slate.md) — the **Practical / Deed**
  assessment modes and the **nursing lab quest**: this slate *is* that
  quest, applied to the world's own medic.

---

## The gap, precisely

Three verbs, no judgment:

- **`assess`** (harm.md:210-224) — a perception-gated **readout**; no roll,
  no effect. Signs are shown; and mortality already degrades the affliction
  readout to **signs-before-names** (mortality.md:422-431) — good, keep it.
- **`treat`** (harm.md:196-204) — dresses **"a body's worst bleeding
  wound," auto-selected.** The player never triages, forms a differential,
  or chooses the modality (instrument/medicine branches deferred,
  harm.md:190-194).
- **`undress`** (harm.md:206-209) — the clot gate; the one existing
  timing judgment.

Grading is `dressingQuality × medicine band × difficulty` — the **outcome**,
reading no decision the player made. Diagnostic-under-uncertainty exists
only as **deferred forensics** for corpses (mortality.md:198-200).

## The NGN scaffold (reuse, not invent)

Real nursing licensure grades the **NGN Clinical Judgment Measurement
Model**: **recognize cues → analyze → prioritize hypotheses → generate
solutions → take action → evaluate.** An NGN-style unfolding case (a
*Nurses' Notes* timeline over which the patient's state changes, and
sequenced questions walking that exact cycle) is the exemplar. That cycle
is the loop below; the unfolding-case structure is its content scaffold.

## ⭐ This slate owns the diagnosis surface (settled 2026-09-15)

> **Merged on contact.** [health-vertical](./health-vertical-slate.md)
> carried *"what the diagnose surface actually is"* as its **defining
> design problem** and offered a hypothesis-recording verb or a chart
> object. This slate had already answered it in the opposite direction —
> and the two documents sat beside each other for six weeks without
> either noticing.
>
> ⭐ **The answer is this slate's, and the reasoning is the pedagogy
> lens.** Naming a condition for credit tests whether the player has
> memorised the engine's condition vocabulary. Acting correctly on a
> *novel* presentation tests whether they can read a body. Only the
> second is derivable from principles, and only the second survives a
> wiki.
>
> health-vertical now keeps the world medicine is practised in —
> institutions, outbreaks, prevention, the veterinary track — and points
> here for the graded act. **Two slates, one subject each.**

## The clinical-judgment loop

The **answer key is the sim** — the honest body (harm/mortality/metabolism).
You recover the right care the way inquiry recovers a law: by acting and
letting reality grade you. Two keystones, lifted from inquiry-slate.md:75-88:

1. **The engine exposes cues, never the diagnosis.** `assess`/`analyze`
   give *this patient's* signs and measurements — data — never the
   condition name or the correct action. (mortality's signs-before-names is
   this keystone already half-built.) The moment a tool prints "lacerated
   femoral artery — apply pressure," judgment is dead. So it never does.
2. **Judgment is gated by *action on the patient*, not by stating the
   diagnosis.** No NLP, no naming the condition for credit. You **recognize
   the cue, prioritise the problem, and choose the intervention**; the
   patient's **honest physiology confirms or refutes** — the right call
   stabilises them, the wrong one lets the real problem deteriorate on its
   clock. Correctly caring for a *novel* presentation is proof of the
   judgment, ungameable by memorization, and trivial to build (the sim
   already computes the body's response). This is inquiry's predict-gate in
   the patient register: **the deed is the decision; the body is the grade.**

So the graded act moves from **outcome** (dressing quality) to **decision
quality** — did you read the cue, prioritise the right problem, pick the
intervention the honest body rewards — recorded as the `ActSignature`
Q-matrix's per-decision sub-checks (advancement.md:96-101, `recordSignature`
:184), banding a **clinical-judgment** competence.

## The pieces

| Piece | What it is | Reuses |
|---|---|---|
| **Stop auto-selecting** | `treat` requires the player to *choose* the target + modality (which wound, which patient, which intervention) — the auto-pick of "the worst bleeding wound" (harm.md:198) is removed. This alone restores the decision. | harm.md `treat` |
| **Cues, not answers** | `assess`/`analyze` expose signs + measurements, **withhold the condition name and the correct action** (extend mortality's signs-before-names, mortality.md:422-431). | harm/perception `assess` |
| **Triage under a clock** | multiple wounds/patients → the player *prioritises*; the **honest deterioration clocks** (the dying window mortality.md:36-59, bleed rate harm.md) make mis-prioritisation *consequential* — treat the wrong problem first and the right one worsens. | mortality dying clocks + harm bleed |
| **Decision → consequence grade** | the intervention's effect **is the sim's honest response**; grade the *decision* by whether the body improved, **never a roll**. | harm/vitals reconcile-on-read |
| **Clinical-judgment competence** | a Discipline (or a channel on `medicine`, harm.md:225-227) banded from the decision sub-checks — the "recognise / prioritise / intervene / evaluate" Q-matrix, not the outcome. | advancement Competence + `ActSignature` |
| **The unfolding case** | a patient NPC whose modelled state **deteriorates on a timeline** (the NGN 0815→0930 shape) — recognise→prioritise→act→**evaluate** over time, as a lab quest / live scenario. | classroom lab quest (college-slate) + behavior/NPC |
| **SBAR handoff (multi-player)** | communicate the patient's state to the incoming shift / provider; **they act on what you told them** — miscommunication → wrong downstream call. The real nursing competency a solo quiz can't touch. | comms / npc-dialogue + party |

## The honesty rails (and the design tension it resolves)

- **This consciously extends the "competence buys *information*, not
  *judgment*" axis** the vocations sit on (fidelity-audit §1) — but **stays
  in the ethos**: judgment is graded by **consequence** (the honest body's
  response), *never a roll*. Competence still buys the *reading* (`assess`
  acuity); the new thing is that the reading feeds a **decision with a
  consequence**. No RNG; no gating-by-course.
- **Rehearsal, not the licensure instrument.** NCLEX/NGN and the
  student-teaching-style performance assessments are external and
  human/agency-scored. This is a **practice and confidence space**, never
  the exam (practice scales; it does not replace the regulated practicum).
- **Real human anatomy/pharmacology is out of scope by design** (the
  teachability boundary: the game models *a* body, not *the human* body).
  This teaches clinical *reasoning* on the honest fictional body; the real
  A&P facts stay external **reference**.

## Content-agnostic (build now) vs. supply (wait)

The judgment loop needs **no real-medicine facts** — it teaches clinical
*reasoning* on the game's own honest physiology, which the sim already
computes. So it ships **before any licensing deal**, exactly the "our own
systems ARE curriculum … build the machine now, fill it later" pattern
(vocations.md). Licensed/real content (real drugs, real A&P) extends it as
reference later; it is never a prerequisite.

## Build order

1. **Withhold the answer** — `assess`/`analyze` give signs + numbers, not
   names or actions; `treat` stops auto-selecting (player chooses target +
   modality). *Restores the decision; smallest change, unblocks everything.*
2. **Grade the decision by consequence** — the intervention's effect is the
   body's honest response; the graded sub-check is the *choice*, not the
   dressing quality.
3. **Triage under the clock** — multiple problems/patients + the
   deterioration clocks make prioritisation consequential.
4. **Clinical-judgment competence** — the `ActSignature` sub-checks
   (recognise/prioritise/intervene/evaluate) band into a Discipline.
5. **The unfolding case + SBAR handoff** — the NGN-timeline patient
   scenario as a lab quest; the multi-player handoff.
6. **The ed-tech claim-feed** — the witnessed judgment deed corroborates
   / informs a partner's nursing mastery record — the bidirectional
   synergy, once an integration exists.

1–4 ship on today's substrate (harm/mortality/advancement); 5 rides the
classroom composition; 6 waits on the integration.

## Open questions

- **How is the "differential" represented without NLP?** Same answer as
  inquiry's predict-gate: it's **action-based** — you don't name the
  hypothesis, you *act* on it and the body grades you. Confirm this fully
  covers "analyze" (the second NGN step) or whether a lightweight
  cue→hypothesis selection (choose from surfaced possibilities, not free
  text) is needed.
- **`medicine` Discipline vs. a new `clinical-judgment` Discipline** — is
  reasoning a channel on `medicine`, or its own leaf? (Mirrors the
  inquiry-slate's "scientific-method Discipline" question.)
- **How much triage before it's busywork?** The clock must make
  prioritisation matter without turning into reflex-twitch; tune against
  the dying-window durations (mortality.md:36-59).
- **Grading the SBAR communication** — the lived handoff is
  consequence-gradable (did the receiver act correctly on what you sent?);
  the *quality* of the communication itself may need the essay/viva layer
  (college-slate Essay mode).
- **Does the same loop generalise to the `vet`?** The audit flagged the vet
  as the closest medic-adjacent judgment seam ("observation without
  self-report"); this loop may serve it with no new design.

---

## ⭐ Hand-off from the consequence build (MR!254, 2026-09-10)

**The NPC medic — the missing half of the paid treatment.** The build
shipped `Tariff` (a priced service, `SERVICE_KINDS = repair · treatment ·
burial`), the Terminus infirmary, and `order treatment` reaching the
service branch. What it does **not** ship is somebody on the other side
of the counter who is any good.

An NPC that renders `treatment` on `order` needs a brain that makes this
slate's clinical decision — read the body, choose among candidate
conditions, pick a treatment that matches. `Tariff.services` is where
`treatment` slots in, and the vocabulary is already closed and waiting.

⭐ The interesting consequence: **a bad NPC medic is a real thing to
model.** `analyze patient` deliberately returns candidates *plural and
unranked*, so an NPC choosing among them can be honestly wrong — which
is a better clinic than one that always heals.


## From GitLab #38 — B9 — The clinic's reasoning layer: the player decides what's wrong and what to do first (moved 2026-12-11)

> Filed 2026-08-10; moved here when issues became defects only. The issue text, as filed:

**Gameplay this enables:** somebody comes in hurt and you have to work out what's actually wrong before you can treat it. Every other game's healer asks *how much healing do I apply*; this one asks *what is wrong with them*.

## Already ships — do not rebuild

- `harm.md` — `ConditionApi.inflict`, five trauma behaviors, reconcile-on-read wounds, outside-in wound resolution
- **11 `Condition` seeds carrying `observableSigns`, with overlapping signs** — which is what makes differential diagnosis *emerge* rather than be scripted. Nearly the whole cost is already paid.
- `mortality.md` — the rescuable dying clock, the corpse as a forensic Creature, the stabilization seam
- `assess` / `treat` / `undress` verbs; the Discipline catalog and Transcript

## Net-new engine work

- ⭐ **The diagnosis surface.** `health-vertical-slate` states it flatly: *"there is no diagnosis surface at all."* This is the single largest gap in the health family.
- **The judgment loop — and this is a fidelity fix, not an addition.** The vertical fidelity audit found the medic teaches *how to treat a wound* while the discipline grades *how to decide what's wrong and what to do first*: today `treat` dresses "a body's worst bleeding wound" — **the sim auto-selects the target**, so the prioritize/differential step is deleted and the graded deed reads no decision the player made. Replace with recognize cues → analyze → prioritize → act → evaluate, graded by **honest physiological consequence, never a roll**.
- **Instruments** — the certified-instrument gate that turns assessment into a vocation.

## ⚠ This build unblocks a claim we currently can't make

Until it lands, **no triage or clinical-reasoning claim may be staged anywhere** — including the education-video track, where health is presently excluded for exactly this reason. The mechanism is honest; the reasoning layer is not there yet.

## Demo content

The clinic · the aid post · a patient with two plausible diagnoses.

## Acceptance

- [ ] **Completeness:** treatment consumes supplies; the vocation is paid by patients, not minted.
- [ ] **Cross-system check** — expected: the diagnosis surface serves the vet track for free (observation without self-report), the forensic examiner, and the deferred `causeOfDeath` determination; the judgment loop is the reference implementation the finance and science verticals copy.
- [ ] Competence buys **information**, not outcomes — the reading feeds a decision the *player* makes and is graded on.
- [ ] Ends playable.

## Notes

**Sizing:** ~6.5k. **Readiness:** T2.

**Slates:** `medic-judgment-slate` · `health-vertical-slate` · `study-com-vertical-fidelity-audit.md` §2 (the gap, stated with the code anchors) · `harm.md`, `mortality.md`.
