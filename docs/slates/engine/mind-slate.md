# Mind slate — the equilibrium, and what disturbs it

> **Maturity:** designed · 2026-12-05 (tier 1 scoped and decided 11-28, M1–M5; M6's construct rulings open)

> **Status: UNBUILT** — the trait substrate it builds on shipped, but
> nothing of the equilibrium has: `Sharpness`'s `g(composure)` is still the
> inert `traits-stress` seam (`≡ 1`, [combat.md](../../subsystems/combat.md)
> § the sharpness law), and the consequence build's `Morale` deliberately
> did NOT fill it (`lib/combat/Morale.ts`). No equanimity Reserve, no
> emote-distribution read, no situational or persistent condition in
> code. *(Compacted 2026-09-19 — one stale status block cut, body kept
> whole; ledger: `docs/plans/slate-compaction/unlinked-1.md`.)*
> ⭐ **2026-11-28 — the next build is scoped** (§ *The build, scoped* at the end): tier 1 and its five
> readers; equanimity shows as a felt word; "acting against your traits" comes through the moral pack.
> **Left:** the equanimity Reserve + the stress equilibrium (the deferred
> `traits-stress` build named in trait.md) · the start/stop axis on
> `AbortReason` · emotes as evidence about the ACTOR (rate · range ·
> drift, no new metadata) + where the per-actor emote history lives ·
> reactive vs oscillatory disturbance, derive-on-read · state as a
> relationship (regard-visible, never a readout) · the dials that
> configure "yourself" · situational conditions · persistent conditions
> + shapes · magic as the manifestation channel (the Reeve Line's hole) ·
> the refusals list
> **Size:** a build

**Captured 2026-08-02**, out of the physiology slate's admission that
**the mind is the one part of the experience that is not modelled.**
**Reframed the same day** (below) from a single-condition design into a
general one.

> ⭐⭐⭐⭐⭐ **Build the equilibrium everyone lives in. Conditions are what
> disturbs it.**

The subject is **not** mental illness. It is **the mental state everyone
has**, of which illness is a perturbation — which is both the honest
framing and the one that is entirely codable without settling a single
question about any named condition.

Related: [trait.md](../../subsystems/trait.md) (**the foundation**),
[reserve.md](../../subsystems/reserve.md) (the equanimity Reserve),
[activity.md](../../subsystems/activity.md) (**the start/stop axis**),
[emotes.md](../../subsystems/emotes.md) (**the evidence channel**),
[belief.md](../../subsystems/belief.md) (per-viewer regard — **the
discovery mechanism**), [chronicle.md](../../subsystems/chronicle.md)
(the outside view), [magic.md](../../subsystems/magic.md) (Composure /
the Reeve Line), [physiology-slate](./physiology-slate.md) (the
pharmacology), [mortality.md](../../subsystems/mortality.md) (the
linkdead-freeze precedent).

---

## The hard rule

> **Honest or not at all.**

Modelling this badly is worse than not modelling it. Every mechanic has to
survive: *"is this what it is like, or is this what it looks like from
outside?"* Same bar as `arcane-science.md`'s *nothing may contradict real
science*.

---

## ⭐⭐⭐⭐ Three tiers, and only one is about illness

| Tier | What | Who has it |
|---|---|---|
| **the equilibrium** | stress fills when you act **against yourself**, empties when you live **in accordance with who you are** — ⭐ **and "yourself" is CONFIGURABLE, see § the dials** | **everyone** |
| **situational** | grief, burnout, fear, exhaustion — **reactive, resolves** | anyone, sometimes |
| **persistent** | ⚠ **not all oscillatory** — see § *Shapes* — managed, not cured | some people |

> **Everyone has a mental state. Illness is what happens when the
> equilibrium cannot be reached.**

**The build order falls out**: tier 1 is the substrate and is valuable on
its own **even if no named condition is ever authored.** Tiers 2 and 3 are
**content on a system.**

⭐ This is **CK3's actual insight**, and the good one: **stress comes from
being untrue to yourself**, not from adversity. We have trait positions
**derived from what you actually did**, so *acting against yourself* is
**computable** rather than declared.

---

## The structural problem

The body is simulated and the player **observes** it. The mind is not —
**the player is it.** Therefore:

> ⭐⭐⭐⭐ **A mind condition cannot be a readout, because the thing it
> affects is the reader.**

The mechanism lives in **the channel between the game and the player** —
what you are told, how reliable it is, how the world looks from inside.

### ⭐⭐⭐ And the "avatar has no mind" objection dissolves

**(User: *"the player has a real mind and the avatar doesn't, so I don't
know."*)**

> **The avatar has no mind — and it has no PAIN either. We model pain
> fine.**

⭐ **Pain shipped (MR !719)** — `Vitals.feltPain().band` (`none · sore ·
hurting · agony`) is the read equanimity takes; see harm.md § Pain.

Pain is a fact about the body rendered as a message to the player. A mental
state is a fact about the brain rendered as a change in the channel. **Same
move, one level up.**

> **The condition belongs to the AVATAR. The experience belongs to the
> PLAYER.** Not a compromise — the split the whole game already runs on.

---

## What already exists

| Piece | State |
|---|---|
| **traits** — 17 opposed pairs, derived on read over `disposition_events` | **shipped** |
| **emotes** — SoulMixin, Emote Ideas, EmoteGrammar, three dispatch paths | **shipped, purely social** |
| **the activity framework** — `SustainedEngagement`, slots, **`AbortReason`** | **shipped** |
| **regard / belief** — per-viewer, accumulated | **shipped** |
| **Composure / the Reeve Line** | shipped (magic) |
| **the equanimity Reserve** (stress) | **specified**, deferred to `traits-stress` |
| **the break condition** | **specified**, deferred |
| ⭐ **the cope-drinking → tolerance spiral** | **specified**, deferred |

⭐⭐⭐⭐ **That last row is remarkable** — somebody already saw that
**self-medication is where mental health meets pharmacology** and named
it, before either half of this design existed. It is the exact bridge to
[physiology-slate](./physiology-slate.md) § Part 7h.

> **The mind has a vital sign, an anatomy, and a designed break. Nothing
> READS any of it** — the same finding as the anatomy in the physiology
> slate.

---

## Mechanism 1 — ⭐⭐⭐ the start/stop axis

**(User: *"depression/mania in particular is somewhat expressable through
our sustained activity system — when you're depressed everything just
feels a little bit harder."*)**

The precise version is sharper than "harder":

> **Depression is not SLOWNESS. It is NOT FINISHING.**

**Initiation and persistence, not speed** — and that maps exactly onto
shipped machinery: `SustainedEngagement` plus the **`AbortReason`
vocabulary.** *The activity system already models "you stopped, and here
is why."* **Adding an honest reason costs almost nothing.**

### ⭐⭐⭐ One axis, both directions

> **The ability to START and to STOP.**

- **Depression** — trouble starting, trouble continuing.
- **Mania** — trouble stopping, and too much starting. *(Increased
  goal-directed activity is literally a diagnostic criterion, not a
  metaphor.)*
- **Anxiety, burnout, grief, exhaustion** — all live on the same dial.

> **One mechanic, many conditions.**

---

## Mechanism 2 — ⭐⭐⭐⭐ emotes as EVIDENCE

**(User: *"both may even be measurable through emotes but we've never
talked about making emotes mechanical. right now they're purely
social."*)**

Keep them socially pure. The inversion is the point:

> **Emotes do not DO anything. They are how you are READ.**

**Not output** — the game puppeting your character's expression would
break the agency guard below. **Input**: your expressive history becomes a
**`disposition_events` source**, exactly like every other trait signal,
because **emoting is something you did.**

> ⭐⭐⭐ **The lounge doctrine applied to expression: EVIDENCE IN, NO
> EFFECTS OUT.**

No combat emotes, no buff emotes, nothing to optimise — and it is **the
honest instrument** for the discovery model below, because it is how
people actually read each other:

> **Nobody diagnoses a friend. They notice you stopped laughing.**

Visible to anyone who was there, recordable by the system, **nothing
broadcast.**

### What is already on an `Emote` (checked 2026-08-02)

**(User: *"emotes already have some metadata on them for our reputation
system… it's barely thought out but it's there."* More than barely.)**

- **`valence: number`** — the **signed renown value of the emote AS A
  REACTION** (esteem `+` / notoriety `−`, default `0`); seeded
  cheer/applaud/clap/laugh/grin/agree `+1`,
  scowl/glare/frown/disagree/groan `−1`. Deliberately per-emote, **not** a
  central config map.
- **`tags: string[]`** — the classification hook, consumed by the reaction
  layer for chip grouping (`tags[0]`).
- The renown event carries **"raw, uninterpreted emote + tags (no
  valence/polarity, no score)"** — record raw, interpret at read.

#### ⭐⭐⭐ Which exposes exactly the seam this needs

> **Valence says what the emote means about the TARGET. The mind layer
> needs what it means about the ACTOR.**

Same emote, two readings: laughing at your joke is `+1` esteem **toward
you**; laughing *at all* is evidence **about me**. **One is shipped, the
other is not** — genuinely different axes, not one number reused.

#### ⭐⭐⭐⭐ And the inward read needs NO new metadata

The tempting move is a second field — tagging emotes *depressive* or
*elevated*. ⚠ **Don't.** That is **the topping-mapping failure again**: a
legible label, immediately gameable, turning expression into a
declaration.

> **The signal is in the DISTRIBUTION, not the emote.**

**Rate** (you emote less) · **range** (your repertoire narrows) ·
**drift** (what you reach for changes). All three are **statistics over a
log that already exists**, and none requires labelling a single emote with
a mood.

**Robust in the right way**: you cannot game it by picking sad emotes,
because it is not about *which* — it is about **how much and how varied.**
Which is how people actually notice: *nobody says "he used the sad emote";
they say **"he's been quiet."***

⭐ And `valence` earns a **legitimate second use**: **drift in the mean
valence of your reactions.** Someone who used to cheer and now scowls is
real signal, from a field that already exists, **without reinterpreting
what that field means.**

#### ⭐⭐⭐ Half of this is already scoped under another name

`trait.md`'s deferred list includes **"full-surface disposition-valence
authoring (only a starter set rides authored `ActSignature`s today)."**

**Emoting is an act**; acts carry `ActSignature`s that feed
`disposition_events`. So **emotes-as-disposition-evidence is already
deferred work** — it simply was not described as a mental-health
mechanism. **Mechanism 2 is largely a CONSUMER of an existing item, not a
new ask.**

#### ⚠ The requirements question this leaves

**Where does a durable per-actor emote history live?**
`ReactionRegistry` is **explicitly ephemeral**; only renown taps it into
`renown_events`, which are oriented around the **target**. So the actor's
expressive history may exist there as a side effect, or may need
`disposition_events` to take an emote signature.

**Flagged, not guessed** — it decides whether mechanism 2 is **a read over
existing data** or **needs a new write path.**

---

## Mechanism 3 — ⭐⭐⭐⭐⭐ reactive vs oscillatory

The distinction that separates tier 2 from tier 3, and the reason tier 3
needs new machinery rather than a reskin:

> **Stress is REACTIVE. The chronic conditions are OSCILLATORY.**

| | Stress (tier 1–2) | Chronic (tier 3) |
|---|---|---|
| **shape** | a Reserve that **depletes** | a **phase** that turns |
| **cause** | what happened to you | ⭐ **nothing in particular** |
| **discharge** | the break condition | the episode |
| **role of events** | it *is* the events | **triggers MODULATE; they do not CREATE** |

A stress meter answers *"what happened to you."* **A chronic condition is
the thing that does not need an answer** — people look for a proportionate
cause and often there is not one, and **structural non-reactivity teaches
that better than any text**, because the player will look for the trigger
too and will not find one.

⭐ It also kills the worst failure mode — **randomness as the mechanism.**
Not random: **periodic with perturbation.** Computable, and not a
caricature.

### ⭐⭐⭐⭐ Oscillation is derive-on-read

**Phase as a function of game-time**, from a stored offset and period,
perturbed by the ledger. **No tick**; the alarm layer books the next
transition ([physiology-slate](./physiology-slate.md) § Part 5).

So the state exists **whether anyone is looking or not** — which is the
point:

> ⭐⭐⭐⭐ **The honest property is not the period. It is the INDIFFERENCE.**
> *An episode that politely waits for you to log in is a lie.*

Which makes it **the second thing to opt out of the linkdead freeze**,
alongside the dying clock — the same reason mortality carved that
exception: **some things are not about whether you are watching.**

⭐⭐⭐ **And most of the time, nothing is happening.** Long stretches of
ordinary, punctuated by episodes. Accurate, a large part of **why these
conditions are misunderstood**, and it stops the condition being a costume
you wear.

---

## ⭐⭐⭐⭐ Discovery: state is a RELATIONSHIP, not a readout

**(User: *"discoverability needs to be something you actively engage with.
if the game is mood spam from everyone then no one is important. plus
measuring it requires active engagement anyway."*)**

Nothing is broadcast, so:

> **You can only see a change from a BASELINE YOU ALREADY KNOW.**

A stranger cannot tell. Someone who has known you for months can tell in
one exchange. **Regard and belief are per-viewer**, so what you know about
someone's state is *your* accumulated read, never a property they emit.

Which **kills the spam problem entirely** and makes the companion and
long-relationship work load-bearing: **those relationships are the only
instrument that can read this.**

> ⭐⭐⭐⭐ **Isolation is not punished. It just means nobody can tell.**

No malus, no debuff. **The detection instrument is other people** — so
being alone means the instrument is not there. Bleaker than a penalty and
considerably more accurate.

---

## The channel

> ⭐⭐⭐⭐ **A body condition is something the game TELLS you about. A mind
> condition is something the game DOES NOT.**

A status line models **the outside view** — the exact thing that makes
these conditions misunderstood. **The world's responses change, and your
own readouts do not.**

### ⭐⭐⭐ The chronicle is the outside view

> **The record is how you find out.**

What you actually did, what you actually spent, who actually said what —
how insight is recovered in life, and **the ledger already exists.** It is
also what makes this survivable rather than cruel: **the record does not
lie, and it is always readable.**

### ⭐⭐⭐⭐ The guard: never remove agency — change the TERRAIN

> **Change what is EASY, never what is POSSIBLE.**

Every option you had, you still have; **the gradient tilts.** More
accurate — *people in an episode make choices; they are not puppets* — and
more respectful.

---

## The build: stress's five consumers

> **The meter is specified. NOTHING READS IT.** That is what "stress is
> not exhausted" actually means — not that the meter needs depth, but that
> it has **no consumers**, exactly like the anatomy's four dead seams.

| Surface | What stress does there | Status |
|---|---|---|
| **activity** | harder to start, harder to sustain — **the abort axis** | shipped substrate |
| **emotes** | expression shifts; **others can see it** | shipped substrate |
| **the break** | the Darkest Dungeon discharge — **characterful, not numeric** | specified |
| **regard** | how you treat people, and how they read you | shipped |
| **substances** | ⭐ the **cope spiral**, already named | specified |

**Every surface already exists. The build is the reading, not the
writing.**

---

## Worked example — bipolar I

⚠ **Accuracy authority: the user, who has Bipolar I** and brought the
original brief. **Check lived-experience claims with them before this
becomes requirements** — the same rule as arcane-science's, on a subject
where the expert is in the room. **Opt-in, always.**

⚠ **Do not extrapolate to conditions nobody in the room has authority on.**
**The mechanisms above are general; the content here is not.**

### ⭐⭐⭐⭐⭐ Mania is the MASK verb — the fun IS the symptom

**(The user's own resolution of the fun/honesty tension:** *"mania can be
fun but that's actually kind of a bad thing because in my case it led to
full blown psychosis since I wasn't medicated."***)**

If it plays well — more energy, bolder choices, everything working — and
that is what walks you toward the crash, **the game has modelled the trap
rather than a description of it.** The player *wants* it.

> **The danger is not that mania is fun. It is that it is fun and you do
> not want it to stop.**

Structurally it is [physiology-slate](./physiology-slate.md)'s **mask**
verb: **function now, cost later, and you want it.**

> ⭐⭐⭐⭐ **So the game does not need to punish you for stopping the
> medication. It needs to make you not want to take it.**

**The most common real reason people stop mood stabilisers**, and far
better than a pill timer. ⚠ **With the guard: you must be able to SEE IT
COMING AND CHOOSE ANYWAY.** A surprise is a gotcha; a visible tradeoff
taken because it feels good is **the truth**.

### Depression, and the part that is not fun

**No pretence available.** Two honest mitigations:

- ⭐ **The social layer stays intact** — goal-directed activity is heavy;
  **talking to people is not.** You can be present without being able to
  work.
- ⭐⭐⭐⭐ **The intervention is OTHER PLAYERS** — not a mechanic, **people
  noticing.** What a multiplayer game can do that a single-player one
  structurally cannot.

> **Same test as blood donation: does the game make caring about someone
> worth doing?** If the soft-skills thesis works anywhere it works here —
> **and if it does not work here, that is worth knowing.**

### ⭐⭐⭐⭐⭐ Management, not cure — the pharmacology already fits

**Lithium** has a famously **narrow therapeutic index** — the effective
dose sits close to the toxic one, requiring regular blood monitoring.
**That is [physiology-slate](./physiology-slate.md) § Part 7b exactly**,
with nothing to invent:

- taken **continuously**, not as a cure;
- a window **narrow enough that testing matters**;
- **the physician's product is the MEASUREMENT** — an information vocation
  with a customer who needs it forever;
- **stopping because you feel fine** is mechanically expressible.

⚠ **Which deliberately reopens the physiology slate's chronic boundary**
(*time heals everything except what is gone*):

> **Mental health is where CHRONIC belongs.**

The body returning to baseline is right; **a mind condition managed
indefinitely is also right.** Different rules, for a real reason.

---

## The company we are in

**(User: borrowed from CK3 and Darkest Dungeon — "we're in good company
here.")**

| | The good idea | What we already have |
|---|---|---|
| **CK3** | stress from **acting against your own traits** | trait positions **derived from what you did** ⇒ computable |
| **Darkest Dungeon** | discharge is **characterful, not numeric** — paranoid, hopeless, masochistic | the condition layer + authored `Condition` Ideas |

**Neither has a cycle** — both are purely reactive, which is why tier 3
needs new machinery.

---

## Worked example — ADHD, and what it corrects (2026-08-02)

**(User: *"I know another really common one especially in our target demo
is ADHD. I don't have that personally but let's talk about that one and
see how it fits the abstraction."*)**

⚠ **Authority: NOBODY IN THE ROOM.** Neither the user nor the assistant has
ADHD ⇒ **be more conservative here than with the bipolar material, not
less.** Everything below wants checking with someone who has it before it
becomes requirements.

⚠ **And the caricature to refuse first**, because it changes every
mechanic:

> **ADHD is not a failure to attend. It is a failure to CHOOSE what to
> attend to.** *Hyperfocus and distractibility are the same mechanism, not
> opposites.*

### ⭐⭐⭐⭐ It breaks tier 3 — usefully. Shapes, not oscillation

Tier 3 was written as **oscillatory**. ADHD is **chronic but CONSTANT** —
no cycle, no episodes, no phase. **The tier was over-fitted to the one
condition it was derived from.** Oscillation is a **shape**, not the tier:

| Shape | Character | Example |
|---|---|---|
| **cyclic** | a phase turning over time | the bipolar worked example |
| **constant** | always on, **varying with CONTEXT** | ADHD |
| **triggered** | episodic-reactive | panic |

**One more condition and the taxonomy corrected itself.**

### ⭐⭐⭐⭐⭐ And it fits the start/stop axis BETTER than the example it came from

Executive function **is** initiation, sustaining and switching. But
differently:

> **Depression lowers the whole curve. ADHD makes it DEPEND ON THE TASK.**

Not shifted toward one end — **high variance at both ends at once,
contingent on the task.** Boring task, cannot start. Interesting task,
cannot stop. **Same person, same hour.**

And the modulator is documented rather than invented: attention follows
**novelty, interest, challenge and urgency** rather than importance ⇒

> ⭐ **The deadline works when the plan does not.**

**One modifier on the start/stop axis, keyed to properties activities
already have.**

### ⭐⭐⭐ Hyperfocus is a REAL upside — and unaimable

The first condition here with a genuine advantage, and that is **accurate
rather than compensatory**: sustaining an engagement well past where
anyone else would abort.

> ⚠ **The upside is real and you cannot aim it.**

Not a superpower, not a deficit — **you do not choose when it arrives.**
Threads between the two framings people with ADHD most object to.

### ⭐⭐⭐⭐ Time blindness proves the CHANNEL principle generalises

Poor sense of duration and future time — *now* and *not now* rather than a
graded timeline. **The mechanism is already ours:**

> **The game stops telling you how long you have been doing something.**

**Not a debuff — a channel modification.** Elapsed time and duration
estimates go vague or absent. Good evidence that *the mechanism is the
channel* was **not a bipolar-specific trick.**

### ⭐⭐⭐⭐ The strongest result: THE ENVIRONMENT DETERMINES THE DISABILITY

Tier 1 already houses the heaviest part. CK3's *stress from being untrue
to yourself* is **literally the cost of masking** — performing sustained
conventional function.

So an ADHD character in a role demanding routine sustained work
accumulates stress fast — **not because the work is hard, but because
doing it their way is not permitted.** Put them in varied, urgent or
self-paced work and **the cost disappears.**

> **The condition is constant. The disability depends on the room.**

**The social model of disability, expressed mechanically** — and
structurally true here because **we model environments and employment.**
Most games get this wrong by making the condition the disability; **ours
cannot, because the stress comes from the MISMATCH, not the trait.**

⭐ Arguably the strongest pedagogical result in this slate — **and it
arrived from a condition nobody in the room has**, which is decent
evidence the abstraction is doing real work.

### Rejection sensitivity closes the loop

Commonly reported alongside ADHD though not in the DSM: negative reception
lands disproportionately hard. Mechanically **the same reception signal,
weighted differently per person** — tying mechanism 3 straight to the
reputation surface.

> ⭐⭐⭐ **For an invisible condition, other people's reactions ARE the
> experience** (user). **The reputation work is not a detour from this
> slate; it is half of it.**

---

## ⭐⭐⭐⭐ Mechanism 4 — magic is the manifestation channel

**(User: *"reading about ADHD makes me think it's a natural fit for how
magic works. which is itself another sustained activity but specifically
tuned to mental constitution. that's one place we can make these
conditions actually manifest themselves in the physical world."*)**

### ⭐⭐⭐⭐⭐ The arcane science has a hole exactly where the mind goes

`arcane-science.md`: Mind and Sense effects are **energetically free**
(Landauer, ~3×10⁻²¹ J per bit), so they are **not reserve-limited at
all** — they are limited by **specification**, and:

> **"nobody knows what fixes the specification."**

The field's admitted centre of ignorance. And what fixes specification is
plausibly **the caster's own cognition.**

⭐ **But do not answer it** — that document is right that holding the
question open is the better pedagogy:

> **The mind does not ANSWER the specification problem. It is an
> observable INPUT to it.**

Thaumology can **measure** that casters specify differently and have **no
idea why** — **a correlation without a mechanism**, which is what a mature
science looks like with an open problem, and more useful than a solved
one.

### ⭐⭐⭐ Casting is the purest test of the start/stop axis

Spells carry `castSecondsDefault`, so a cast is **an engagement with a
duration and a fail state** — which makes it the cleanest instrument in
the game for executive function, because **the failure is immediate and
visible** (unlike hauling or crafting).

> ⭐⭐⭐⭐ **Cannot light a lamp on a Tuesday. Flawless when the building is
> burning.**

**The emergency caster** — inconsistent in a **patterned** way, better
under pressure. Accurate (urgency as the activating force) and it makes a
**good character rather than a deficient one.**

### ⭐⭐⭐⭐ It solves the invisibility problem without breaking no-broadcast

> **Your state does not show. Your WORK does.**

Magic never reveals a condition — **your state changes what your magic
does**, so an observer sees an unusual **outcome**, never a diagnosis.
Which is how you actually notice something is wrong with a craftsperson:
**not by looking at them, but at what they made.**

And it obeys the discovery rule exactly: **you can only see the change
from a baseline you know.** *You have watched them cast a hundred times.
Today it is off.*

**The manifestation channel this slate was missing, with no new
doctrine.**

### Two guards

⚠ **Composure vulnerability stays TIER 1.** The Reeve Line says a
**depleted** person is easier to pattern — that is depletion, **not
illness**. Anyone exhausted is easier to sway. Keeping it universal avoids
the genuinely bad note (*"the mentally ill are easier to mind-control"*)
**and is more accurate.**

⚠ **NOT WHICH SPELLS — WHEN.** A condition must never bias you toward
particular **nouns**; *"ADHD casters are good at Fire"* is **astrology.**
It affects **initiation and consistency** — the executive-function axis,
which is the thing that is actually true.

### ⭐⭐⭐ The content answer

**The inquiry substrate is the vehicle: the correlation is a discoverable
research result.** Players can find that mental constitution predicts
specification quality, publish it, and argue about it — **teaching
*correlation without mechanism* by making people live it.**

⚠ **With an edge worth naming rather than avoiding**: in-world researchers
studying and categorising minds is **dark, and it should be.** The
evidence firewall and the consent thread already exist to make that **a
live tension rather than an oversight.**

---

## Worked example — autism, and the decision NOT to model it (2026-08-02)

**(User, who is not autistic but whose father is: *"I want to be extra
careful with this one and for a reason you might not expect… there's a
certain compatibility between autism and a platform that is almost
entirely deterministic and transparent. I don't want to exploit that…
I dunno if I'd actually want to put it in the game."*)**

### The worry, named precisely

Not commercial. **Taxonomic:**

> **If we model procedural excellence as a trait of a NAMED KIND OF
> PERSON, the game asserts that the category is real and that it comes
> with abilities.**

The astrology problem from § ADHD, **with a real-world category
attached** — so the game would be making a claim about actual people.

### ⭐⭐⭐⭐ Structurally it is not tier 3 at all

Bipolar has a **cycle**; ADHD has **task-dependence**. Both are
*dysregulation* — something happening to a baseline. This is not.

> **Autism is not a condition ON the equilibrium. It is a DIFFERENT
> equilibrium.**

Which means **no new machinery**: tier 1 already covers it. *Stress fills
when you act against yourself* — **if "yourself" is configured
differently, the same act costs differently.** That is the entire model.

It is also where § ADHD's *environment determines the disability* stops
being an insight and becomes **the whole thing**: remove the mismatch and
very little "disorder" remains — **which is the position most autistic
people actually hold.**

### ⭐⭐⭐⭐⭐ So: BUILD THE DIALS, NOT THE DIAGNOSIS

Everything it would need decomposes into settings **anyone** could have:

| Dial | What it does |
|---|---|
| **transition cost** | switching context is expensive; **routine is cheap** |
| **sensory load** | crowds, noise, light **drain the equanimity Reserve** |
| **procedural vs improvisational** | following a specification exactly is easy; **abstracting a novel solution is hard** |
| **depth of interest** | sustained engagement far past where others disengage |

**Every one is DIMENSIONAL, not categorical — which is also the actual
science.**

> **BUILD THE DIALS, NOT THE DIAGNOSIS. Let people recognise themselves
> without being named.**

A character who finds the crowded market exhausting, the routine job a
relief, and transitions costly is **a character.** Players who see
themselves in it will. **Nobody is labelled, the game asserts no category,
and the empathy payoff survives completely** — *you play someone like that
and you understand something.* **No diagnosis is required to get there.**

⭐ **These dials earn their place independently**: transition cost and
sensory load are good character differentiation for a game that already
models environments, crowds and routine work. **Build them for their own
sake.**

### ⭐⭐ The general line this revealed

**A rule for everything after:**

> **If it has a SHAPE OVER TIME, model it as a condition. If it is a
> CONFIGURATION, make it a dial.**

Bipolar needs the cycle; ADHD needs the task-dependence — **shapes dials
cannot carry.** Autism is a **stable configuration**, so dials carry it
perfectly and **a condition would be the wrong tool as well as the wrong
politics.**

### ⭐⭐⭐ The text medium cuts both ways — and mostly the good one

**(User: *"in some ways we're levelling the playing field there but in
other ways it's a new challenge."*)** Both true, and the sharper form:

> **Text does not remove social difficulty. It converts IMPLICIT rules
> into EXPLICIT ones.**

Gone: facial expression, tone, body language, eye contact. Added: emote
conventions, channel etiquette, prose register, response timing. **Not
neutral — a convention you can be TAUGHT beats a cue you are supposed to
just GET.** A genuine accessibility property, and **an accident of the
medium rather than anything we designed.**

### ⭐⭐⭐ The accommodation is already in the platform — leave it unnamed

The game is deterministic, transparent, real-unit and
derive-from-principles because **that is good design for everyone** (the
Andy Weir property). That it is *especially* good for some players is **a
consequence, not a feature.**

> **A good accommodation is INVISIBLE. Naming it creates the category it
> was meant to dissolve.**

Say *"this game is good for autistic players"* and we have made a class,
made a claim, and turned a property of the design into a marketing
surface. **Leaving it unnamed keeps it a property.**

### ⚠ THE DECISION

> **Do NOT model autism in the game.**

**Not because it is offensive — because modelling it is strictly worse on
every axis we care about:**

- **less accurate** — the traits are dimensional, not categorical;
- **less respectful** — it asserts a category the game then reinforces;
- **less useful** — the dials serve everyone, the label serves nobody;
- **and it forfeits nothing** — the understanding a player would reach is
  **fully available through the dials.**

> **DO build the dials.** They are a **tier-1 feature** and they stand on
> their own merits.

⭐ **Recorded deliberately**, because *"we considered it and here is why we
did not"* is far more durable than silence — **otherwise someone proposes
it again in a year with none of this context.**

---

## ⚠ What to refuse

| | Why |
|---|---|
| **a stat or a debuff** | reduces a person to a modifier |
| **a visible status readout** | models the **outside** view — the thing that makes it misunderstood |
| **a cure** (for tier 3) | false, and it trivialises the management |
| **a permanent penalty** | cruel, and not what these conditions are |
| **randomness as the mechanism** | patterns and precipitants, not dice — **the one games get wrong every time** |
| **broadcasting state** | mood spam ⇒ **nobody is important** |
| **mechanical emotes** | emotes are **evidence, never effects** |
| **inflicting a named condition unasked** | ⇒ **opt-in, always** |
| **the mentally ill NPC as spectacle** | the worse of the two vehicle failures |
| **biasing a condition toward particular spell NOUNS** | astrology — it is **when and how consistently**, never **what** |
| **composure vulnerability as a CONDITION marker** | it is **depletion** (tier 1, universal), not illness |
| **modelling autism as a condition** | ⚠ **decided against** — see § *the decision*; **dials, not diagnosis** |
| **naming the platform's accommodation** | **a good accommodation is invisible**; naming it creates the category |

**Vehicles, for tier 3: BOTH, NPC FIRST** — the NPC version proves the
behavioural model without altering anyone's play.

---

## Open questions (for requirements)

1. **What empties the meter, concretely?** Tier 1 is the whole build, and
   it lives or dies on this: *living in accordance with your traits* needs
   a real list of acts, not a gesture.
2. **How strongly does the abort axis bite?** Too weak and it is
   invisible; too strong and it is a play-blocker. **Wants tuning against
   a real session.**
3. **Where does durable per-actor emote history live?** (`ReactionRegistry`
   is ephemeral; `renown_events` is target-oriented.) **Decides whether
   mechanism 2 is a read or a new write path.** And over what window does
   the rate/range/drift read run — **the window length IS the
   sensitivity.**
4. **Does the break condition sit on the tier-2 boundary** — i.e. is a
   break how a situational condition is *entered*? *Leans yes.*
5. **The cycle's period and episode length at 12×** (tier 3). Clinical
   episodes run 1–2 weeks minimum; at 12× that is about a real day — never
   stuck, possibly reading as rapid-cycling. **The user's number.**
6. **Is the phase ever visible to the player?** Perhaps
   **retrospectively, in the chronicle** — *you can see the shape of it
   after, never during.* Possibly the most honest available compromise.

## ⭐⭐ The interlock (owner conversation, 2026-11-07; NOT yet built)

Talked out during the smell and taste requirements. **Owner: "one meter is
definitely what we want"**, the equanimity Reserve, as the mental complement of
endurance. This reconciles with [wellbeing](./wellbeing-slate.md): its discomforts
are inputs to this meter, and "wellbeing" is the mirror saying why.

Proposed, not ruled on:

| input | what it does to equanimity | shape |
|---|---|---|
| hunger, thirst, cold, tiredness, pain, grime | throttles recovery (thirst's shipped throttle) | lasts as long as the state |
| being untrue to yourself (CK3) | spends it | event |
| fear, loss, a hated meal | spends it | event |
| a good meal, a bath, company, sleep | restores it, leaves an afterglow | event, scaled by need |

- **Hangry is a throttle, not a drain.** A hungry person has less margin.
- **Copy `exertion.md`'s shape:** a word ladder, a conditioning stock that fades,
  and ordinary strain stopping at a floor. **A break is the mental faint:** sudden,
  from acute shock, and it passes. ⚠ Wellbeing says "no mental breaks" and this
  slate specifies one; this is the proposed reconciliation.
- **Mana stays separate.** Mana is what a caster spends; equanimity is how steady
  anyone is. The live composure read takes both, and low equanimity slows mana's
  recovery: body to mind to magic. `reserve.md`'s "endurance's mirror" wording needs
  fixing.
- **Town and field:** spoilage means you can't pack your favorite meal, preserved
  food feeds you with little relief, and the field spends what town restores.
- ⚠ **The sharpest open point:** the twin of `spent` refusing a step is "you can't
  bring yourself to", the one place this could control a player. Keep it to starting
  long or demanding acts, or drop the refusal.

The first reader's input ships in the smell and taste build: a signed, per-person
liking read, scaled by hunger, plus a record of what you've eaten.

## ⭐⭐⭐ The build, scoped — after the tropes build and the bar (owner, 2026-11-28) **[DECIDED]**

The owner: *"I'm really actually mostly interested in exploring how all this hits the mind slate which
I want to build next as soon as a build agent is free."* Held after the day's bar design
([daves-bar-slate](../world/daves-bar-slate.md) § *What a drink is for*), the
[lounge](../world/lounge-slate.md)'s abstract/concrete split, and the biome, bestiary, surgery and
afterlife designs.

### M1 · The meter is kernel; "acting against yourself" comes through the moral pack

This slate assumed traits computed from what you did. Since the [tropes build](./tropes-slate.md)
**traits are written by tropes, and tropes live in an optional moral pack** (morality-commons; no
load-bearing pack may depend on it). So:

- **Kernel:** the equanimity meter; body states slowing its recovery (hunger, thirst, cold,
  tiredness, pain, grime — the interlock's throttle); liking, company and sleep restoring it; fear and
  shock spending it; the break as the mental faint.
- **Only where a moral pack writes traits:** acting against your own traits spends it. Without a pack,
  equanimity still moves with body, food, company and sleep — the lounge's split again (abstract and
  amoral; concrete with a morality).

### M2 · The build is tier 1 and its five readers

Tiers 2 and 3 are content on the system later (this slate's own build order).

| reader | what equanimity does there |
|---|---|
| **composure** — combat and magic | fills the inert `g(composure)` seam in the sharpness law; low equanimity slows mana's recovery (body → mind → magic) |
| **starting and stopping** long or demanding acts | harder to start, harder to sustain — the abort axis, changing what is easy, never what is possible |
| **emotes** | expression shifts, as evidence, never effects |
| **regard** | others read a change only from their own baseline — the relationship is the instrument |
| **substances** | the cope spiral through the [intoxication-slate](./intoxication-slate.md): relief now; worse sleep and a slower tomorrow; tolerance; dependence, with withdrawal spending equanimity — never against an absent body |

### M3 · ⭐ Tier 1 shows as a felt word; tiers 2 and 3 never show

Equanimity reads as a felt word, the way *tired* does — exertion's word-ladder shape, which the
interlock proposed. A **condition** (tiers 2 and 3) is never shown: the channel principle stands, and
the record is how you find out.

### M4 · How the day's designs land here

- **The bar's loop is the mind's** — a liked drink or meal restores, scaled by need (the liking read
  ships); **company restores**, which gives the lounge a reason that is physics, not game; ⭐ **the
  bartender who knows you is the instrument** — only someone with your baseline can tell you are not
  okay, so being a regular means somebody notices (in the Pantera's Box Lounge, a trope can record it as
  an aid beat).
- **The field spends, the town restores** — fear, the dark ring, a companion's death, field rations with
  little relief (spoilage: you cannot pack your favorite meal); back to a lodge or the bar. The hunt's
  arcs get a rhythm with no rule written.
- **Grief is situational** (tier 2) — a wake is company.
- **The Gage question** ([surgery-specialty-slate](../trades/surgery-specialty-slate.md) S7) has its
  home: a brain injury changes the mind's state, never traits directly.
- **Liston's spectator, dead of fright**, is the break.

### M5 · Not in this build

**The flavor gaps** — solid dishes tasting of their ingredients, heat changing flavor, the missing
sensations, the pantry, a seasoning step — are their own build →
[flavor-slate](../trades/flavor-slate.md). The mind build needs only the liking read, which ships.

### M6 · ⭐ Constructs — what a robot needs (2026-11-29) **[PROPOSED — rulings open]**

The first sentient construct with a job is **Steward 6, "Stew"**, the lounge kitchen's robot
([daves-bar-slate](../world/daves-bar-slate.md) § *The kitchen and Steward 6*). The owner: *"I guess we need to talk
about a robots hierarchy of needs. is socialization one of them because I would opt for now but I'm willing to talk
about it."* The species ships: *Constructa metallica* — sentient, `diet: ~`, `circadianBand: aperiodic`,
lifecycle `powered · unpowered · destroyed`, `reproductiveMode: manufactured`, a steel biped.

#### The principle — no robot mind

**One meter for every mind.** M1's equanimity meter does not fork for constructs. What differs is its **inputs**, and
they are read through two things that already exist:

- **the species row** — *what the body needs*: which body states throttle recovery, which restore it;
- **the traits** — *what the mind wants*: how much company, work done well, novelty weigh for this person.

So a robot is not a special case in the mind code; it is a species whose body declares different states, and a person
whose traits are authored like anyone's. This is the [every-X-needs-exceptions](../../subsystems/sleep.md) rule applied
properly: the exception is **declared on the row**, never an `if construct` in the kernel.

#### Stew's tiers, derived

1. **Charge** — the body's fuel. Low charge **throttles recovery** the way hunger does (hangry is a throttle, not a
   drain); empty is the lifecycle's `unpowered` — not death, not the dying clock. Recharging at the kitchen stand is his
   rest, and his rest is set by his own charge (already decided).
2. **The body's state** — the construct's equivalents of the animal list: **wear** (assembly's localized wear — joints
   and servos worn by the miles he walks), **heat** (the thermal subsystem — a hot kitchen, a hard shift), **grime**
   (cleanliness, shipped — a body is soilable). Each throttles recovery while it lasts, like cold or tiredness.
3. **What restores him** — a full charge, a fresh part fitted, a clean chassis, and **work done well**, weighted by his
   **diligence** trait. That last is his *liking* — the bar's liked drink, for a body with no diet. ⚠ Whether work
   restores *anyone* with high diligence (not only constructs) is the same question; the answer should be yes.
4. **Company** — weighted by **sociability**, exactly as for anyone. ⭐ **Stew's sociability is authored low**, so his
   not socializing is *his personality*, not a robot rule — one trait value changes it, and another construct written
   warm would seek company and be restored by it. This answers the owner's question: socialization is on the ladder, at
   whatever weight the person's traits give it; for Stew, near zero, which is the owner's *"opt for now."*
5. **Purpose and self** — what he saves his leftover pay for (a record for the jukebox, a tip in the bartenders' jar, a
   better part) is the **NPC content pass's** — an NPC decides from who he is, in beats, never an authored schedule.

#### What this asks of the mind build (the plan)

- **The meter's inputs are rows, not a list in code.** M1 names hunger, thirst, cold, tiredness, pain, grime; the build
  makes "which body states throttle recovery" a declaration a species (or its body plan) carries, so a construct row
  lists charge, wear, heat, grime and no kernel file names a robot. ⚠ Census the exceptions first: constructs, the
  shade (`undead`, no body), animals (no moral pack, a simpler mind?), and the aperiodic in sleep.
- **Restorers are rows too.** "A liked meal restores" generalizes to "a liked *thing* restores": the liking read
  already ships for food; the build gives it a second source (a fitted part, a charge topped up, work done well).
- **Traits weight the social and purpose inputs for everyone** — sociability for company, diligence for work. No
  species weights them; the person does.
- **Readers unchanged.** Composure, starting/stopping, emotes, regard, substances (a construct has no substance input
  unless content gives it one — a solvent, a bad firmware patch — which is content, not kernel).
- **The first consumer is Stew.** The mind build's drive should include him: a long round lowers charge and adds wear,
  his recovery slows, a charge and a part restore him, and nothing about him reads "robot" in the code.

#### ⭐ The census — every body the meter must fit (2026-11-29)

Taken from the shipped species rows (`species-and-names` and every trade pack), the three named bodies, and the
absent-body decision. **Every row below is handled on its row or its body — no exception lives in kernel code.**

| # | who | what the rows say today | proposed handling | altitude |
|---|---|---|---|---|
| 1 | **people** — the 17 `Homo` rows, players and Cast | `sentient`, a diet, a circadian band, `alive · dead · undead` | **the base case** — the meter as M1 specifies it | invariant |
| 2 | **a ghoul** (*Homo ghulius*) — and any people with its own body limits | runs cool (`vitalProfile` core 296–312 K) | ⭐ **the precedent, already shipped**: cold's throttle reads the species' own comfort range, so a ghoul in the cold is at ease. Every body input reads its range off the row this way | invariant |
| 3 | **a construct** (*Constructa metallica*, Stew) | `sentient`, `diet: ~`, aperiodic, `powered · unpowered · destroyed` | the row declares its body states — **charge, wear, heat, grime**; unpowered is not dying; see Stew's tiers above | grain |
| 4 | **a shade** (`ShadeAvatar`, *Umbra*) — everyone between dying and re-embodying | `lifecycleStates: [undead]`, **but it `extends:` sapiens and does not override `diet` or `circadianBand`**, so it inherits a human's hunger and day | ⚠ **a finding**: the shade must declare **no body states at all** (it cannot eat, sleep or be cold). Its meter moves only on **mind** inputs: fear and shock spend, company restores — the wake, the people who come for you. Requirements verifies whether `requiresEmbodied` already keeps hunger off it | grain on the row |
| 5 | **a circle body** (`SandboxAvatar`) — the same person in the holodeck | the same person, a sandboxed body | **one meter per person, not per body**: the person carries it into the circle, and the circle's body states feed it while you are there. ⚠ Open: does fear *inside* a circle spend the real meter? Lean: **yes, but only events** (a fright is real to the one who felt it); nothing the circle does to the *body* follows you out — that is the sandbox's taint rule | values (ruling 5) |
| 6 | **an Extra** — a role (*the doorman*), not a person | no name, a role, no persistent identity | lean: **no meter**. An Extra is a role, and a role has no mind to keep steady; the brain reads its authored bounds. When an Extra is promoted to Cast (naming), it gets a meter from then on | grain |
| 7 | **a pet or a working animal** — cat, hog, horse, mule, pit pony, canary | not `sentient`; the bond is regard × handling | lean: **the same meter, body half only** — body states throttle, fear spends, a liked feed and its keeper's company restore; **no traits and no moral input** (no person is acting). A spooked horse under a rider is composure, and that reads the meter | values (ruling 6) |
| 8 | **a wild animal** — wolf, rat, cave-cricket, frog, the fish | not `sentient`; the `wary` brain | the same as 7: fear is already behavior's flee; the meter is what makes a cornered animal break. Lean: **yes, with no new content** — the wild animal's ladder is food, fear, rest | grain |
| 9 | **a colony** — bees, silkworms in a tray | the colony is the animal; only the queen is an individual | **no meter** — a colony's state is the colony's (swarm, abscond, starve), already modeled | invariant |
| 10 | **plants, fungi, yeast** | `diet: photosynthesis · saprotrophy · none` | **no meter** — no mind. ⚠ The meter needs the row to say *whether there is a mind*; `sentient` is not that flag (animals have minds and no sentience). Requirements names the declaration | invariant |
| 11 | **an aperiodic body** — the sperm whale, the construct, every plant | `circadianBand: aperiodic` | ⚠ **a finding — aperiodic is not sleepless.** A whale has no daily rhythm and still sleeps. [sleep.md](../../subsystems/sleep.md)'s *"an aperiodic body feels none"* conflates the two: **whether a body sleeps** must be its own declaration, separate from the band. Stew does not sleep; the whale does | invariant |
| 12 | **an absent player** — logged out or linkdead | decided 2026-09-30, not built: **absence is sleep** ([metabolism](../../subsystems/metabolism.md), absent-body-slate) | the meter follows: away is asleep, and sleep restores at the place's rest quality — bed beats rough. A construct player (if one is ever a pick) would be **powered down at a charger** the same way | grain |
| 13 | **the dying, the unconscious, the broken** | the rescuable dying clock; the faint; the break | the meter does not move while unconscious (no events reach a mind that is out); a break cannot fire while dying. Lean: **the break and the dying clock never stack** | grain |
| 14 | **the dead** — a corpse | the Thing branch; a corpse is matter | **no meter** — the person is a shade (row 4); the body is a thing | invariant |
| 15 | **the animated** — a construct of the dead, a corpse moved by a binding | [afterlife-slate](../world/afterlife-slate.md): *"animated with nobody inside"* | **no meter** — nobody is inside. It is a machine of flesh, not a mind; fear cannot spend what is not there | invariant |

**What the census asks of the build, in one line each:**

- a row says **whether it has a mind** (rows 9, 10, 14, 15 say no) — not `sentient`;
- a row says **which body states feed the meter, and their ranges** (rows 2, 3, 4 differ; the ghoul is the pattern);
- a row says **whether its body sleeps**, apart from its circadian band (row 11);
- a mind's **traits are optional** — animals have a meter and no traits (rows 7, 8); the trait-weighted inputs
  (company, work done well) fall back to a species default;
- the meter belongs to the **person, not the body** (rows 4, 5, 12) — one meter across the primary, shade and circle
  bodies.

#### A playable construct — the future ask (the owner, 2026-11-29)

*"I do think a playable robot species would be something players might ask for if we can make it work and balance it
against all the other organic species."* Not built, not a char-gen pick today. The feasibility sketch, so the mind build
does not close the door:

- ⭐ **Balance from physics, never from a stat.** No species is better; every advantage a construct has carries its
  honest price, the way the arcane science prices magic. The census already makes most of the prices fall out:

  | the construct does not… | …and pays instead |
  |---|---|
  | eat | **charge** — energy bought from the power utility or drawn from a spring. A person eats ~2,000 kcal ≈ 2.3 kWh a day, so the same physics sets the same daily cost: energy is energy, and constructs are the utility's customers as organics are the grocer's |
  | sleep | the charge stand is its rest; ⚠ **logged out away from a charger, the battery runs down to `unpowered`** — the absent-body rule, priced by *where* you left |
  | catch disease or get drunk | it also loses the bar's loop — no liked drink, no cope spiral; liking comes from work and parts |
  | bleed | it **does not heal**: wear accrues and only **repair** clears it — parts and a skilled hand, a player trade with derived demand (Stew's aftermarket, at scale) |
  | tire (wind, lean) | it is **heavy** (encumbrance; it sinks — the underwater rule refuses only the way up), **conducts** (electricity, the wet), **rusts** (decay on steel), and runs hot |

- **Where it does not yet fit — the gaps to design, named not invented:**
  - **char-gen's lineage** — father + mother → you; a construct is `manufactured`, so its lineage is a maker and a
    model line. Needs its own intake.
  - **magic** — can a construct cast? The arcane science has no answer for a made mind.
  - **the afterlife** (ruling 4) — required before the first player construct.
  - **pain or fault** (ruling 3) — decides whether a player construct feels its wounds as organics do.
- ⭐ **Modules, not implants** (the owner: *"robots dont take implants the same way an organic does. they take modules
  that are fitted into their frame"*). An organic **bears** an implant (a slot occupant on the body —
  [aether-devices](../../subsystems/aether-devices.md)); a construct **is an assembly**, so an upgrade is a **module
  fitted into its frame** with assembly's one verb `fit` — a part on its bill, joined, worn, repaired, salvaged
  ([assembly](../../subsystems/assembly.md)). ⭐ **The frame's bays are the balance:** a frame has so many places a
  module fits, so every module is a choice against another — the tuner, the mana cell, a better motor.
- ✅ **The built-in phone — yes** (the owner: *"the builtin phone sounds great"*): a **tuner module**, always on,
  drawing on the construct's own charge — priced in energy, worn and replaced like any part.
- **The physical side — there are no strength or dexterity stats, so it lands as physics** (the owner: *"there's
  probably implications for bodymass and strength and dex and other physical traits"*):
  - **body mass is an authored row value**, not steel's density × a human's volume (that would be ~500 kg; a real biped
    is a hollow frame). Mass decides carrying (capacity scales with mass), sinking, floors, mounts and a blow's weight
    (fists are `massScaled`).
  - **strength is the motors, and motors are parts.** An organic's strength is the `lean` margin, which **trains**; a
    construct has no conditioning stock — ⭐ **organics improve by training, constructs by buying parts.** One
    advancement is labor, the other is capital; the economy prices the upgrade, and a discontinued model's parts are
    scarce.
  - **dexterity is competence plus hands.** Fine work is the transcript's (a mind's evidence, learned like anyone's) and
    the body plan's hands and grip; a construct learns a trade the same way an organic does.
  - **the wind does not apply; heat does** — a hard shift heats the chassis instead of winding it, so the sustained
    limit is cooling, not breath.
- ⭐ **No casting — and it falls out of the arcane science, not a balance switch** (the owner: *"depending on where those
  land, I would think removing the ability to cast from synthetics would be a really good way to balance them"*). The
  law: *living things accumulate mana slowly from their surroundings* — that is where a caster's reserve comes from. A
  construct is not living, so **it has no reserve and cannot cast**; the row simply omits `CasterMixin`. The same law
  cuts both ways: a spell that works on a **living body** (healing, transformation) does nothing to a chassis — repair
  is the only mend.
  - ⭐ **The trickle — the owner's direction, 2026-11-29:** *"I've toyed with the idea of making all magic items draw a
    tiny amount of mana just so you can't use anything at empty."* Derived honestly: mana moves only by contact, so the
    user's hand closes the circuit — **the user's mana keys the working, the item's charge pays for it**. Kinds before
    absolutes (lens 1): it applies to **held items a person works** (a wand, a rod, a ring), never to **fixtures on a
    supply** (the sconce, the TPA terminal, Stew's oven and charger on the spring) — or a non-caster could not light a
    room. A caster at empty can use nothing held: spending yourself out is out of magic, not only out of spells.
  - ✅ **A construct works a held item through a mana-cell module** (ruling 7 — the owner: *"c is cool actually"*). No
    reserve grows in a chassis, so a fitted **mana cell** — bought, kept charged, taking a bay — stands in for the
    reserve and pays the trickle. A **fully charged** item works in a construct's hand only with a charged cell fitted.
    Magic is something a construct **buys**, the same line as its strength. It still **runs on mana** freely (the spring,
    `ManaPowered` the wall socket) — that is a supply, not a worked item.
- **The mind build's only obligation now:** keep the meter's inputs on the row (the census), so a playable construct
  is a species row, an intake and the gaps above — never a second mind.

#### Robot design — what Stew's carve found (2026-11-29)

The first robot carve ([daves-bar-slate](../world/daves-bar-slate.md) § *Stew's carve*) is robot design generally:

- ⚠ **The construct species stands on the organic body.** `tutor-bot/mk-iv` points at `BodyPlan/biped`, built of
  organic modules — so by shipped rules a robot breathes, can drown and has a nose. ⭐ **The fix is rows:** since
  MR !652 a body *is* its body-module documents ([body.md](../../subsystems/body.md)), and senses, breathing, armor,
  gait and what comes off all come from the modules. Construct modules — **a chassis, servos, a sensor head, a battery
  bay, module bays** — make the differences fall out: no lungs (no breathing, no drowning), no nose (no smell), a steel
  integument (armor), `comesOffAs` salvage. Wounds already work: a construct takes an edge wound with no bleed
  (`Vitals`, a sign authored at zero).
- ⭐ **The one new substrate: a *fitted* part.** The body's delta records a part `missing`; a construct needs a part
  **fitted** — a module added into a bay at runtime, with its own wear and its own finish — which is how modules,
  the tuner, the mana cell, motors and aftermarket replacements all land. ⚠ It belongs to the **body**, not
  assembly: assembly composes on goods (tools, weapons, garments), and the bar slate's *"a body is an assembly
  (shipped)"* was wrong (corrected).
- **The model line is the species** — one row per line under a shared `constructa/metallica` parent; a revision is
  a row.
- **The archetype stamp is the factory profile** — a construct's personality baseline is its maker's; the dossier's
  deviation is the person it became.
- **Skills are never installed** (lens 1) — competence is evidence of practice; firmware is a claim.
- **Senses come from fitted sensor modules** — a robot without an olfactory module cannot smell; one can be fitted.
- **Gaps, named:** a **repair Discipline** (the `repair` verb ships, nobody is trained in mending a construct — a
  future player job, the mechanic or roboticist) · a **construct agent kind** (the person kind assumes clothes and an
  organic body) · two brains (**deliver**, **charge**).

#### The open rulings (lens 4 — values; the owner's)

1. **One meter, inputs through species and traits** — accept as the principle? *(lenses 1 and 2 favor it: one model to
   learn, a new construct is rows.)*
2. **Stew's tiers as derived above** — charge · body state · restorers (with work-done-well) · company by trait ·
   purpose left to content.
3. **Pain or fault** — does a construct *suffer* damage (pain spends and throttles, like ours), or only *register* it
   (a fault that throttles but does not hurt)? A values question: it decides whether harming a robot is cruelty.
4. ✅ **DEFERRED — the owner, 2026-11-29:** *"there's no player robots so we dont have to worry about afterlife yet."*
   It becomes load-bearing the day a construct is a char-gen pick (below). Until then: **a destroyed sentient construct**
   — the lifecycle has `destroyed`. Does it get the **afterlife** (the shade, the
   `passage` floor — [afterlife-slate](../world/afterlife-slate.md) covers people and animated built bodies, not a
   sentient machine dying), a **backup** (restore from a saved mind — which makes death cheap for exactly one species),
   or an **ending**? No derivable answer; it must be decided anyway.
5. **Fear inside a circle** (census row 5) — does a fright in the holodeck spend the real meter? Lean: yes for mind
   events, never for the circle's body states.
6. **Animals** (census rows 7–8) — do they carry the meter (body half, no traits, no moral input)? Lean: yes; a
   spooked mount is composure.
7. ✅ **Magic items in a construct's hands — through a mana-cell module** (the owner chose (c) over (a) never and
   (b) its electric charge standing in, which would make charge mana). ⚠ The trickle itself is the owner's direction
   for held items; confirm before the magic-items build makes it law.

## Reuse ledger for the plan (mind requirements, 2026-12-05)

What already does each job the [mind requirements](../../requirements/mind-requirements.md) need, from the 12-05 survey.
Every row is one the plan must account for: reuse, generalize, or say why it is genuinely new.

| need | what already does it | reuse / generalize / new |
|---|---|---|
| the meter's stock | `ReservedMixin` reserves — `sleep` (`SLEEP_RESERVE_KEY`, `lib/reserve/Reserved.ts:91`) and `mana` (`CasterMixin`) are the precedents | reuse: a reserve key |
| its recovery | `Metabolic.coupledRecovery()` over `coupledConsumers()` (`lib/metabolism/Metabolic.ts:1355`); `CasterMixin.coupledConsumers()` appends mana (`lib/magic/Caster.ts:330`) | reuse: one more consumer, after mana |
| body throttles | `sleepThrottle()` (`Metabolic.ts:894`), the hydration throttle; `NPC.discomfort(kind)` bundles cold/thirst/hunger/sleep urgencies (`lib/npc/NPC.ts`) | generalize: add hunger, pain (`Vitals.feltPain`), cold (`ThermalRegulation.isShivering`), filth (Soilable body soil) |
| the felt word | `Exerting.bodyState()` (`lib/exertion/Exerting.ts:447`) + Creature's `bodyState` field (`lib/creature/Creature.ts:401`) + the BODY row (`client …/frame/Shelf.tsx:352`) + `FeltLadder` + `noteBodyState()` on `self.body` | reuse: one more key and ladder |
| combat edge | `Sharpness.ts` `composure` input, read `?? 1` (`lib/combat/Sharpness.ts:52`) | reuse: fill the seam; ⚠ `Morale` stays a separate read (its header forbids filling `g`) |
| magic | `Caster.getComposureFactor()` (`Caster.ts:391`, read by `MagicLogic` as the mental-axis resist); `Faculty.recoveryPerMinFor` | reuse: one more factor; mana recovery already rides the recovery chain |
| the long act's span | `AbortReasonRegistry` (`lib/activity/Engaged.ts:60`); exertion's reach (`canSustainPace`, `canExert`) is the deterministic-limit pattern | reuse: one new abort reason + a span |
| against the grain | `NarrativeLogic` `againstGrain` (`platform/idea/api/NarrativeLogic.ts:243`), told on `self.standing` | reuse: spend at the telling |
| fear events | the producers exist — wounds (`ConditionApi.inflict`), ambush (stealth), a hazard springing (`HazardMixin`), a death (`ConditionApi.die`), a pet's death | ⚠ genuinely new: the spend, and an authored `frightens:` |
| company | `Morale.onlookers` (combat only, `lib/combat/Morale.ts:149`); speech and emotes in a room | ⚠ genuinely new: a "with someone" read |
| liking | `Palate.liking()` (`lib/metabolism/Palate.ts:94`) | reuse |
| alcohol | `Metabolic.getBAC()`; the `intoxicated` condition; `alcohol-tolerance` stock (unread); sleep's rest quality | reuse: relief by BAC, scaled by tolerance; rest quality halved |
| the break | `consciousnessRead()` (`lib/vitals/Vitals.ts:2812`) + a condition with the `sedation` effect (`Condition/metabolism/anaesthesia.yaml`) | reuse: a short faint condition row |
| has a mind | `Species.sleeps` (the organism-sleep precedent for a declaration apart from the band); idea-rows' kind rows | new field, on idea-rows' kinds |
| one meter per person | identity-keyed state (`getIdentityPath()` shared by all three bodies); `ForkableMixin` slices for the circle | the shade shares; the circle forks a copy not on the merge allowlist |
| absence | `Character.sleepThroughAbsence(gapS)` | reuse |
