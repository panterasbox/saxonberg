# Combat

The **1v1 fight** — a witnessed, terms-bound session that runs a fast
tactical minigame (**poise**) at an **emergent tempo**, writes every
consequence through the shipped substrate ([vitals](./vitals.md),
[harm](./harm.md), [materials-response](./materials-response.md)), and
narrates each beat per-viewer. Combat is a **consumer**, not a new physics:
it computes no damage and stores nothing lasting on the `Creature`. It
picks a *mechanism* (a `Channel`), a *site*, and an *energy*, and routes
them through `ConditionApi.inflict`; the covering stack returns the trauma
type and severity. The one genuinely-new engine piece is **poise**; the
rest is a combat-specific arrangement of existing seams.

This doc is the source of truth for **cycle 1, builds 1 + 2** (the terminal
1v1 core, then its consequence/progression half). Build 2 adds the layer
that gives a fight lasting stakes: a **person** is only *defeated* by the
winning blow (killing them is the separate, interruptible **coup**), who is
to **blame** for a death is derived from an append-only ledger (a consented
duel is lawful; an imposed lethal attack on the unwilling is a crime), and
every exchange **advances** the fighter (combat `Discipline`s + a costed
`fight assess`). **Cycle 2** turns the 1v1 into an N-party melee — a threat
graph, join/merge, focus-fire, the `defend` family (one act the fighter
decides — `Combatant.defend`: cover up, stay a coup, or interpose;
controller-liquidity W7c), fleeing, and the party
friend/foe seam (see [§ Cycle 2](#cycle-2--multi-party-the-threat-graph--the-party-seam)
+ [party.md](./party.md)); the client card and NPC-vs-NPC crews are later.
Design surface lives in
[combat-slate](../slates/engine/combat-slate.md) +
[combat-experience-slate](../slates/engine/combat-experience-slate.md).

## The session — a `SustainedEngagement`, the dialogue twin

A **combat session** (`lib/combat/CombatSession.ts`) is a plain class
implementing `SustainedEngagement` — a near-exact structural clone of
`DialogueConversation` ([npc-dialogue](./npc-dialogue.md)). It is **not**
`Stuff`, never `StuffApi.create`d; it lives in the `SchedulerRegistry`
active set keyed to a combatant, exactly like `DialogueConversation` /
`RespirationDrain`. It holds the two combatants, their `CombatTerms`, each
side's transient `CombatantState`, the beat counter, and the resolution.

Two-sided, like a conversation: the session holds the `body` slot on
combatant A, and a companion `CombatPartnerHold` holds `body` on combatant
B (so both are genuinely occupied — movement is vetoed — and destroying or
aborting either tears the whole fight down through mutual-idempotent
cancel). The fight drives itself on a **real-time beat**: one
`ScheduleApi.recurring` every `combat.tickSeconds` (3 **real** seconds),
owned by the session rather than any participant's game-time emission, so
the cadence is the same at any world-clock scale (4.25× since the
one-clock build) — a fight is played at the keyboard. (The 1v1 build
first rode a game-time `ScheduledEmission`; the N-party rework below moved
it off.) `tick()` runs at a well-defined root but carries **no**
`commandId` (the narration mints its own). ⚠ What a fight *does* to a body
— bleeding — stays game time, reconciled on read. Resolution/teardown routes through a single
`onAbort`; combat augments the `AbortReasonRegistry` (`combat-resolved`)
from its own module (the declaration-merge pattern).

The session is deliberately **thin**: it owns lifecycle + state and forwards
every *rule* (exchange resolution, poise mutation, narration, resolution)
to the gated `CombatApi`/`CombatLogic` pair. `tick()` is the only per-beat
entry; it calls `CombatApi.advance(this)`.

**Why a coroutine, never a worker thread — settled, not reopened.** JS
can't share the mutable Stuff graph a fight touches (Characters, vitals,
loadout, live-ref threat edges, the Location); threading combat would mean
an isolate-with-a-copy, serialize-in/merge-out. Combat's boundary is also
intrinsically fluid — it merges (a third party joins), splits (a chase
fragments the party), and leaks into the world every beat — so it needs a
*stable* boundary to lock around, and combat has the least stable one in
the game: the worst threading candidate, not the best. And there is no CPU
pressure to relieve (a beat is microseconds of arithmetic + a scene
compose, every few seconds; the bottleneck is I/O). The single game
thread's cooperative interleaving already gives non-blocking concurrency
with zero race surface; the only discipline this needs is **bounded
beats** (no single tick does unbounded work).

## Poise — the one new subsystem

`lib/combat/Poise.ts` — a fast, **session-scoped, banded** tactical gauge,
one per combatant, that evaporates at session end and **never touches the
`Creature`**. The model:

- Base autocombat **erodes** both sides each exchange.
- Committing a gambit **spends** the actor's own poise (overextend) —
  aggression has a price.
- Crossing the break floor arms a **binary, timed opening**
  (`{open, expiresAtTick}`) — the combatant reads `open` for a bounded
  number of ticks, then, unexploited, the window lapses.
- Defensive/reactive play (a **defend** beat) **restores** poise, capped by
  the `endurance` reserve ([metabolism](./metabolism.md) / `lib/reserve/Reserved.ts`)
  — a gassed fighter can't buy it back.

⭐⭐ **Poise stays combat-scoped — rejected, not merely undone.** The
consequence build's design conversation proposed generalizing `Poise`
into a universal contest metric — running negotiations, trials, crises
and performances on the same `steady → pressed → reeling → broken →
open` machine, since the class is already a pure state machine with no
combat in it. Rejected, for three reasons worth keeping on file so the
idea isn't re-proposed: (1) it's the hitpoint error one level up — the
case against HP is that it's a contest model wearing a health costume,
and putting the contest costume on *everything* is the same flattening
in better clothes; (2) adversarial is a special case, not the general
one — the weather isn't trying to beat you, rot isn't an opponent, and
modelling an indifferent world as an antagonist is a lie; (3) it
smuggles back a unidimensional counter — one universal contest metric
*is* that counter, and bands instead of numbers only hide it better.
Every branch keeps its own **incommensurable** metric instead (combat
measures poise, brewing and smelting measure grade, farming measures
yield, an office measures standing) — they meet at goods, money and
standing, never at a shared gauge. What *does* generalize is narrower:
the **terms** primitive (`lethality`/`stopCondition`/`consent`) is a
legal concept combat is only the first consumer of, not a combat
mechanic — lifting it to sit beside the contract/governance substrate is
still open (no such lift has happened).

⭐ **The three clocks, and why no abstract health metagame is needed.**
Poise (one fight, recovers in seconds by conceding tempo) answers *am I
dictating terms*; the endurance reserve (one day, recovers with rest and
food — [metabolism](./metabolism.md)) answers *can I keep fighting*;
wounds (days–weeks, recover with treatment and time — [harm](./harm.md))
answer *what happened to me*. Advancement buys only the first clock,
never the second: a veteran doesn't survive a knife to the neck by
having more health to lose — he doesn't lose the poise contest, so the
knife never lands, and when he does lose it (ambushed, outnumbered,
gassed) it kills him exactly as fast as it kills anybody.

**Bands, not numbers** across the whole surface: the raw scalar is private;
the only readout is `band()` (`steady | pressed | reeling | broken | open`)
and the binary `isOpen()`. Band thresholds + magnitudes are injected by the
session from `combat.*` AppSettings, so `Poise` stays a pure, tunable state
machine with no I/O (unit-tested standalone).

### ⭐⭐ The wound ceiling — staying cut keeps you losing

`Poise.lowerCeiling(to)` / `ceiling()`, and `restore` capped by
**`min(enduranceRatio, ceiling)`** — the tighter of the two wins. Two
independent caps saying different things: how gassed you are, and how badly
you are hurt.

Until the consequence build, **a landed wound made no tactical difference
at all.** The fight was decided by pressure alone and the injury was
bookkeeping happening beside it: a cut fighter bought their footing back
exactly as readily as an untouched one, so breaking off to heal was a
forfeit rather than a decision — which is why armour read as immunity and a
fight had no shape between *fine* and *down*. `applyWoundToPoise`
(`CombatLogic`, called from inside `commitInflict` and its shock twin, so a
future blow path inherits the edge instead of silently missing it) lowers
the ceiling on a `bites` / `bites-deep` outcome. A `grazes` does not cap,
so trading light blows stays a contest of pressure and **armour buys a
margin in the contest rather than immunity**. `combat.wound.ceilingFloor`
bounds a body full of wounds; the ceiling is a ratchet (a wound does not
un-happen mid-fight) and is seeded at session open from the body's live
trauma, so a fight picked while already cut starts already capped.

⚠⚠ **A wound deliberately does NOT spend poise, and that is a measured
finding.** The design first had it do both — cost footing now *and* cap
recovery. But **the exchange that delivers a wound has already eroded the
target**, scaled by the attacker's weapon and reach: that *is* "getting hit
costs you footing". A second, wound-sized erosion double-counts one event,
and every measurable effect of the double count was harmful — it compressed
a 3-beat crew fight to 2, i.e. **below the length at which formation policy
can express itself at all** (the interception pass runs at beat-top), and
no dial value cleared the gym's focus-fire cell that was not within a factor
of two of inverting it again. With the spend at zero and the ceiling live,
that cell reads *better* than it did before. What a wound uniquely says is
that **it persists**; that is the ceiling, and the ceiling is enough.

## ⭐⭐ Morale — whether a fighter still wants to be in this fight

`lib/combat/Morale.ts` — a **derived read, never a stored scalar**. No
gauge, nothing to drain, nothing to buff, nothing persisting past the
beat: a pure function of state the session already keeps, computed fresh
whenever anybody asks. The `Sharpness` shape, and deliberately so —
"never stored morale points" is structural here rather than a convention.

**Why it exists.** `DEFAULT_TERMS.stopCondition` has always been
`"yield"`, and **nothing ever enforced it**: no brain, no NPC and no
content class had ever called `yieldFight` or `offerBreak`. Every fight
ran to incapacitation whatever the terms said, and the non-fighter's only
honest exit from violence was to win it.

**What it reads** — how badly the fight has gone, which is *not* the
question the poise band answers:

- the poise band **and its trend** (`bandSeen`, the cross-beat baseline
  the session already keeps) — reeling-and-climbing reads differently
  from reeling-and-falling;
- ⭐ **what you have taken** (`woundsTaken`) — a fighter cut three times
  over with briefly-steady footing is in trouble, and no poise read can
  say so;
- how outnumbered you are, and whether your side is going down;
- the best-off live foe's band — losing to somebody untouched is worse
  than trading with somebody reeling;
- ⭐ **the terms.** Lethal terms lower a *person's* break point, because
  dying is worse than losing and a person knows it. **A beast does not
  read terms at all**;
- ⭐⭐ **who is standing there watching** — see below.

Three bands (`resolute | shaken | breaking`) because a fourth would be a
gauge. Dials `combat.morale.*`. Narrated on the beat it worsens
(`CombatNarration.narrateMorale`), on its own cross-beat baseline
(`CombatantState.moraleSeen`) — riding the poise comparison would silence
exactly the transitions that matter, since wounds and allies falling move
morale without moving a band.

⚠ **It is not `Sharpness`'s `g(composure)`.** That seam stays inert and
empty; it has two prior claimants (combat-experience T5, the mind slate's
`traits-stress`) and folding morale into it would settle their question by
accident. Morale answers *should I still be here*; sharpness answers *how
well am I fighting*.

⚠⚠ **It never seizes a player's decision.** The `combatant` brain reads
it and acts — yields to a foe who can take one, runs from one who cannot,
accepts a standing break offer when shaken. A player's morale is
computed, narrated and readable, and then the player decides. The engine
models the stakes; the choice stays theirs.

### ⭐⭐ Onlookers — third parties break up fights, and it took no verb

`MoraleInputs.onlookers` is a count of **live sentients sharing the room
who are not in the session** (`onlookersOf` in `CombatLogic`). A fight in
front of people is a fight somebody is about to stop, and both ends know
it — so it adds pressure to **both**, the winner included. The winner has
the better reason: harm in front of witnesses is harm on somebody's
account, and `accountability_events` has been recording exactly that all
along.

⭐ **This is what makes *where* you fight a decision.** A taproom brawl
gets broken up; an alley one does not. Nobody authored either — it falls
out of who happens to be standing there.

**Two steps, not a count** (`combat.morale.onlookerWeight` 0.15,
`combat.morale.crowdAt` 3): half weight when one or two are watching,
full at a crowd. The categorical difference is *nobody saw* → *somebody
saw*; a crowd is worth a little more again because a crowd is likelier to
wade in. Banded for the same reason the output is — six watchers versus
seven is not a distinction anybody feels. Full weight is worth roughly
one extra foe, which is enough to matter and never enough to drown out
how the fight is actually going.

⭐ **It is not a persuasion check, a reputation read or a roll.** The
engine counts bodies in a room, which it can do honestly, and counts
nothing about what anybody said. There is deliberately **no perception
gate** — a hidden watcher still counts, because concealment hides you
from a `look` rather than from the room, and the alternative is a
per-combatant perception sweep every beat of every fight.

⚠ A beast does not care who is looking — the same person gate that
covers the terms. Corpses do not watch; **a shade does**. And the other
*fighters* are never onlookers: they are the fight, and being outnumbered
is already paid for.

⚠⚠ **The predicate is `!isDead()`, never `isAlive()`.** `lifecycleState`
defaults to the empty string, so an unhydrated or unauthored body reads
not-*alive* while standing right there — `Organism.isLivingBody` carries
the same warning, and this read cost a green test to rediscover it.

### ⚠ Why there is no verb for talking a fight down

`fight parley` shipped in the consequence build and was **cut in its own
MR review**. It spent the beat like `defend` and dissolved the edge of a
foe reading `shaken` or `breaking`.

The objection that killed it: **the engine cannot measure natural
language, so the words were decorative.** You typed `fight parley`, the
engine consulted `Morale`, and whatever you actually *said* was never
read. Its docstring denied being a social minigame three separate times,
which is what code does when it is one — and this game has no persuasion
check anywhere, so the first one should not have arrived as a combat
subcommand.

It was redundant besides. A foe whose nerve has gone → **the opponent's
brain's call**, not a word you type. Both want out → `break`. You want
out and they do not → `yield`, or walk and take the parting shot.

⭐ **Fleeing is the model.** It is not a verb: you type `north`, and
`disengageImpl` resolves the traverse as a break with parting shots. You
do the ordinary thing and the sim prices it. The onlooker read above is
the same shape — nothing to type, and the room decides.

### ⭐ A beast does not take a yield

`yieldFight` is **refused with prose** when every live foe is
not a person. Surrender is a contract and one of the parties has to be
able to hold up their end; a wolf that accepted one would be a lie the
player would notice the moment it kept eating them. The non-fighter's
exits against an animal are the honest ones — back down (which it
ignores), run, or somebody intervening.

⚠ Personhood is a capability a species class composes (`Person`,
`ConstructedPerson`, `Spirit` — species build, 2026-12; it was the
`Species.sentient` flag, default false), so a new huntable animal is still
one row. Before this build nothing in combat read it on the yield path, so a
test fixture with a bare `Species` was quietly a beast — which is why
`makeFighter` in `CombatLogic.test.ts` defaults its species to a person and
the cull's beast opts out explicitly.

### ⚠⚠ Two pre-existing defects the wound work measured

Neither is caused by the wound ceiling — both were **already live and
already pinned** — but both were characterized while measuring it, and
they are recorded here because the next person to touch these numbers will
meet them.

**1. The mutual-exhaustion limit cycle.** `decideOutcome` refuses an
offensive gambit from an `overextended` actor (`broken` or `open`), and a
whiff costs `whiffPenalty`, which keeps them there. So once **every** live
fighter is under the break floor, no offensive outcome can resolve and the
fight can only expire at `combat.maxBeats` as a **draw**. The engine is
fully deterministic, so a symmetric matchup falls into a stable anti-phase
cycle rather than drifting out of it. Two of the gym's six canonical pins
already record it in their own names — `feinter-vs-turtle@untrained → draw
in 201 beats`, `spear-vs-dagger@competent → draw in 201 beats`.

**2. The band is read twice, inconsistently.** `resolveExchange` reads the
actor's band at beat-top to pick the intent (an overextended fighter covers
up and catches their breath *"which is what keeps a fight from
stalemating"*), then erodes both sides, then `decideOutcome` re-reads the
band. A fighter fit to strike at beat-top can therefore be refused a few
lines later for overextension **caused by their own strike** — the beat is
wasted, the whiff penalty opens them further, and the next beat is refused
for the same reason.

⚠⚠ **The named two-line fix was tried in 2026-09-16 and MEASURED. Do not
try it again without reading this.** Passing the beat-top band into
`decideOutcome` does **not** clear the stall — `feinter-vs-turtle@untrained`
still draws at exactly 201 beats — and it **breaks** a formations cell
(*"MA emergent: with the master, the apprentice survives a foe they cannot
beat alone"*). It was reverted. The earlier note that it "measurably
reduces the stalling" is not borne out; the consequence build's instinct
that it bought nothing was right.

⭐⭐ **And defect 1's mechanism is sharper than recorded above.** The
recovery path that is supposed to break the cycle —

```ts
actorState.queuedGambit ?? (overextended ? "defend" : "strike")
```

— fires **only for autocombat**. A QUEUED gambit wins outright, so a
fighter who intends something every beat never covers up and never
catches their breath. The gym's feinter policy queues `feint` on every
beat, so neither side ever recovers and both stay under the break floor
until the session expires. That is the whole of the 201-beat draw, and it
means the limit cycle is not really about the whiff penalty: **it is
about intent overriding recovery.**

⚠ Whether a queued gambit *should* be deferred when its owner is
overextended is a real design question with a wide blast radius — every
pin, the whole balance matrix, and the question of whether a player who
typed a gambit may be told "you are too winded, you cover up instead".
It is not a bug fix, and it is deliberately not taken here.

⚠ Relatedly: **`test:gym` cells have been RED on master** for some time.
`test:gym` is its own CI job and is not part of `pnpm test`, which is how
they stayed red.

- ✅ **The two species size-table cells are FIXED** (2026-09-16). Not a
  balance drift at all: `Creature.seedMassFromBodyPlan` reached past
  `Species.getBaseMass()` — documented as *"the one accessor every reader
  goes through"* and naming that function as one of exactly three — to the
  BODY PLAN's accessor, skipping the species layer. Every playable species
  therefore massed `biped`'s 70 kg: a halfling and a dragonborn carried the
  same, cooled at the same rate and punched with the same energy. It hid
  because `massAt` (husbandry's maturation curve) answers first and is
  right for animals, which all author `adultMass`, while no playable
  hominid does — so `massAt` returned 0 for exactly the rows whose
  `baseMass` was then dropped. The pinned snapshot was the correct
  pre-regression table and passes untouched.
- ⚠ **`combat-gym — the parry seam is dead` is still red**, and its name
  remains the finding. See defect 1 above for the mechanism.

> ⚠⚠ **The emergent clock is also the interface's hardest problem**
> (noted 2026-09-30, [lens #62](../lenses/62-transparency.md)). Schell
> asks whether players *“continue to use the interface well in stressful
> situations, or start fumbling”* — and a typed interface against a tempo
> accumulator is fumbling by construction: a gamepad player mis-presses, a
> typist mis-**spells**. ⭐⭐⭐ The design's answer is not a faster
> interface but **moving the input out of the pressure window**: a
> **gambit** is a standing instruction, **terms** are agreed in advance,
> and a [formation](./combat-formations.md) is a policy picked from
> presets. Three features, one idea — *decide now, execute later*.
> ⚠ The residual exposure is the **unanticipated** moment, which a gambit
> by definition does not cover.

## Tempo — emergent cadence

`lib/combat/Tempo.ts` — **no attacks-per-round scalar**. Each combatant
accrues tempo at a *derived* rate and acts when the accumulator crosses a
whole exchange; the fractional remainder **carries**, so a faster fighter
simply acts more often (combat-slate #15). The rate is a pure product of
the three inputs that exist today — **encumbrance × endurance ×
competence** — times **weapon balance**, a neutral-default data hook
(`balanceFactor` on `lib/equipment/Weapon`) the deferred weapon-playstyle
cycle populates from construction without touching the function. Competence
is neutral in build 1 (combat `Discipline`s land in build 2); the seam is
live. The shape lives as one function so the load-bearing competence→cadence
curve is isolated and `combat.*`-tunable.

## Terms & consent

`lib/combat/CombatTerms.ts` — a value-object holding **lethality**
(non-lethal / lethal) × **stop-condition** (first-blood / yield /
incapacitation / death) × free-text **stakes** + the consent/initiation
record. Terms are consented like introductions: standing combat settings
pre-answer the handshake silently, and the pure `reconcile(mine, theirs)`
returns `agreed` (fold silently) or `conflict` (prompt) — conflict is
*only* a lethality mismatch (someone brings lethal to your non-lethal). A
frictionless bar scuffle opens with no prompt. `AttackController` runs the
reconcile, prompts a live defender's `Interactive` on conflict, and — when
the defender is an NPC with no session to consent — **imposes** the terms
`consented: false` (the crime marker build 2's blame ledger reads).

## The exchange — consequence through materials-response

`CombatLogic.commitInflict` builds an `InflictSpec {mechanism: Channel,
site, energy}` and calls `ConditionApi.inflict` ([harm](./harm.md)). Combat
picks the **channel** (from the resolved instrument — a wielded weapon's
delivery channel, or a species' innate attack; an innate now rides the
**same delivery split** as a weapon, so a `heat` innate builds a heat spec
and a **`shock` innate delivers through the instrument seam's drain** with
no mechanical primary at all — see
[combat-hooks.md](./combat-hooks.md) § the species vocabulary), the
**site** (torso by default; a called shot to the head on an open window),
and an **energy** derived from the target's **poise band** at the moment of
the blow (an open window earns the hardest hit — a `combat.energy.*` dial),
scaled by the **bounded instrument-delivery scale** (the crafting-branches
coupling): a weapon strike's energy is multiplied by
`MaterialApi.gradeConditionScale(grade, condition)` (the ONE quality
formula the covering stack already folds — Settled-4: quality scales the
response, never its shape), × the weapon's `keennessDeliveryFactor()` on
edge/point channels (the working-surface axis — see
[crafting.md](./crafting.md)), × `MaterialApi.materialScale(material,
channel)` — **what it is made of, on the channel it is used on** —
clamped down to `crafting.brokenDeliveryFloor` when the weapon
`isBroken()`.

⭐⭐ The material term is new with the metallurgy build, and it retires a
documented asymmetry: the material's scale used to be analyze-only, so
`analyze response` told a player a bronze blade was worse than a steel
one and the exchange disagreed. Steel is the reference (scale exactly
1.0), so
every shipped matchup is byte-identical and the gym is unchanged either
side of the fold; iron ×0.83 on an edge, bronze ×0.77, copper ×0.70.

⚠⚠ A weapon with **no material at all is neutral here, not zero**, and
the asymmetry with the covering side is deliberate: there a null
material is *no covering* and zero is right, here the weapon is present
and only our knowledge of it is missing. Scaling by zero would let one
unauthored content field silently delete combat.

It computes **no damage**;
`inflict` resolves the covering stack outside-in
and returns the trauma type + severity, or `null` (deflected). Armor
coverage measurably changes the outcome (a plated torso turns an edge a
bare one wouldn't) — that is entirely materials-response, not combat.

**Wear-on-use** (Law 2, the repair economy's producers): a landed weapon
strike wears its weapon (`crafting.wear.weaponPerStrike`) and dulls an
edge/point working surface (`crafting.keenness.wearPerUse`); on the
struck side, each covering layer that attenuates a mechanical blow wears
(`crafting.wear.armorPerBlow`, in `ConditionLogic`'s fold). `repair`
restores condition, `sharpen` restores keenness — two independent axes.

## Extension hooks — the combat-hooks grammar

Combat carries a declared **wizard-facing extension tier** (the
combat-hooks build): `@hook` seams across three surfaces — **instrument**
(`CombatReactiveMixin`, the one marker mixin the engine scans for:
`onWielded`/`onUnwielded`, the `augmentInflict` compute hook, the
strike/struck/parry/bypass witnesses), **participant** (`CombatantMixin`
no-op terminals — session entered, exchange resolved, band changed,
downed, defeated, defeated-foe, coup begun), and **venue** (optional
`CombatVenue` Location hooks — opened, blood drawn, resolved) — at fixed
points of the beat lifecycle, with consequences funneled through the
engine-drained `CombatHookContext` queue and the whole engine lint-locked
against per-dynamic carve-outs (`check-combat-dynamics`). The gated
**`combatant.influenceCombat`** bridge (stagger/expose/steady) is the external
state-instruction surface. The seams exist here; the **choreography, the
determinism contract, the enchantment-via-shadows boundary, and the
species combat vocabulary live in
[combat-hooks.md](./combat-hooks.md)** — read that before writing any
combat dynamic.

The outcome is **deterministic given information** (poker, not slots): the
exchange result is a function of poise + instruments, never a die roll. An
overextended actor **whiffs** (self-opens); a steady, armed defender
**parries** (and may **riposte** — see reactive dispatch); an open window is
**exploited** (the decisive break → the target is downed). The "crit" is an
*earned* opening, not a dice event.

## Gambits — affordances, attempt-time gated

`lib/combat/Gambit.ts` — the demonstrative set (`strike` / `disarm` /
`subdue` / `shove` + the reactive `riposte`) as **descriptors**, not a
bespoke registry: a gambit asserts a `{capability, band}` requirement
(channels-not-nouns) and whether it routes through `inflict`. Instruments =
body parts + a wielded weapon; a strike needs a **usable melee instrument**
(a wielded weapon in a functional, non-`disarmed` grip, or a
species-declared innate attack — `Species.naturalAttacks[]`, a
**multi-attack list rotated deterministically by beat**, with the legacy
single `Combatant.naturalAttackChannel` kept as a byte-preserving
fallback; the natural profile derives from the body, and a species can
afford existing gambits bodily — see
[combat-hooks.md](./combat-hooks.md) § the species vocabulary).

**Attempt-time cross-gating** (`combatant.gambitEligibility`): a gambit needing
an impaired slot is *rejected when attempted* (`Vitals.isSlotImpairedByTrauma`
→ the wielding grip's `bodyPart`), and `disarm` is rejected when the
opponent is unarmed. This is the "injury edits the menu" behaviour — the
visible menu-greying is a client-card concern, deferred with the card; the
terminal build needs only the reject. **Fisticuffs shipped (the bar-fight
build):** every humanoid (`homo/*` clade) species row declares a
mass-scaled blunt **fist** on `naturalAttacks` (`massScaled: true`), so a
disarmed or bare-handed humanoid still `strike`s/`shove`s/`subdue`s — a
heavier build hitting harder (`commitInflict` scales inflict energy by
`clamp(baseMass / combat.natural.energyRefMassKg, min, max)`, the flag no
shipped beast carries, so beasts are byte-identical). ⚠ Since the
textiles build that `baseMass` is read through **`Species.getBaseMass()`**
(own, else the plan's), so a dragonborn's fist is ~1.79× a gnome's rather
than every playable species sharing one 70 kg punch. The
`combat.natural.largeBodyMassKg` threshold (150) is **not crossed by any
playable species** — the dragonborn is closest at 125, deliberately, so
size costs without silently granting ogre reach; `species-mass.bench`
asserts it. An unarmed exchange
additionally credits the **`unarmed`** Discipline (the `blades` pattern —
`melee-combat` always, `unarmed` on an innate instrument, `blades` on an
edge/point one).

`lib/combat/CombatFlags.ts` — the session-scoped flag set (`disarmed` /
`prone` / `grappled` / `inspired`), set by control gambits, gone at session
end.

**The sanctuary gate (the bar-fight build).** A room may forbid a fight
from opening in it — the `CombatSanctuary` interface
(`lib/combat/CombatHookContext.ts`), deliberately a *sibling* of
`CombatVenue`, never a member: the reactive venue hooks witness a fight
(and may punish one) but can never veto it; a sanctuary is the one place
a fight cannot open at all. `combatSanctuaryRefusal(initiator, defender)`
is presence-dispatched at the very top of `openSessionImpl`, before any
state is built, so a non-null return is a clean refusal (no session, no
holds, no ledger) surfaced as `reason: "sanctuary"` + `refusal` prose
through the initiate result to `AttackController`. Every fight-starter
funnels through `initiate → openSessionImpl`, so one consultation covers
the attack verb, ambush brains, thrown attacks, and forced NPC commands;
`join`/`merge` need no gate. First implementer: the lounge's `LoungeMixin`
(combat-free by mechanism — the social commons; the Bar and office are
other classes and stay fair game).

**Backing down + the bum's rush (`fight break` / `fight rush`).** `fight
break` offers a mutual stand-down: it resolves the actor's beat as a
`defend` (offering under fire is a real risk) and posts an offer good for
the current + next beat (`CombatantState.breakOfferedBeat`); when both
ends of a threat edge hold a fresh offer the edge dissolves, and a fully
edgeless session resolves as a **draw** — no victor, no defeat, no yield
loser (yield concedes and records a loss; break does not — which is what
makes backing down chooseable). Multi-party: a partial break drops only
the now-edgeless combatants. `fight rush <direction>` is the bum's rush —
a control winner throws a `grappled` foe out through an exit (leaves the
session, carried through the way by the bare crossing — `Mobile.traverse`
with the rush's own words, no act of the thrown body's — lands
`Postures.Lie`); a general control-win outcome, not a Dave feature. The
way's own say holds: a shut, locked or climb-only way refuses the throw
(`no-exit`; the hold stands and the beat is not spent). Being a full
crossing, the throw fires the thrown body's arrival effects in the room
it lands in (`onTraversed`: a `walked` map edge; that room's hazards).
⚠ **Corrected 2026-09-23:** it sets the posture with `setPosture`, **not**
`transferPosture` — so the field reads *lie* while the body occupies no
posture-bearing slot. It is lying on nothing, which passes only because most
rooms have no floor to lie on. When the ground build gives every Location a
floor, this becomes a one-line honesty fix (`transferPosture`) and the first
place a floor's material matters in a fight →
[ground.md](./ground.md).

**Reactive dispatch (X)** — the session consults a defender's reactive
affordances at `parried` / `whiff` / `grab`. "Reactive" is a net-new
notion (every `CommandDefinition` is actor-initiated); combat carries the
marker on the `Gambit` descriptor and filters eligibility. A parry fires the
defender's `riposte` (an offensive counter, weapon-only — a disarmed
defender can't riposte).

## Narration — the fight as an arc

`lib/combat/CombatNarration.ts` — the adapter that turns a resolved exchange
into **per-viewer** prose (Thesis 17). Per the plan's [VERIFIED-CORRECTION],
a single `Scene` fans by audience *bucket* and gives every peer the same
body (only per-viewer *naming* is automatic), so the adapter **loops the
room's witnesses and emits one `Scene` per perception tier**
(`MessageApi.scene(viewer).topic('act.combat').meta({commandId}).
toSelf(body).send()`, the `SocialLogic` presence-relay pattern) — combatants
read the precise band, bystanders a hedged clause. It mints its own
`commandId` (`SecurityApi.uuid()` — the beat runs in a detached scheduler
root) and calls `ReactionApi.noteReactableAct` itself on **dramatic beats
only** (`act.combat` is in `REACTABLE_TOPICS`; tick/pressed stay
silent).

The line is composed from the **tactical state** so the feed reads as a
**beginning → middle → end** arc, not a repeating template:

- It **escalates with the defender's poise band** — feeling-out (a composed
  guard) → pressure (`reeling under it`) → the break
  (`Its guard breaks wide — … through the gap`). The poise arc *is* the arc.
- Phrasing **rotates by beat** (channel verbs, wound words, parry lines) and
  verbs **conjugate per tier** (no "a wolf *land* a blow"); the defender's
  possessive is a **pronoun** for a combatant viewer (no name repetition).
- **State changes are surfaced**: an exploited opening reads as the break, a
  freshly-cracked guard is called out, control gambits name the flag.
- The **resolution names the cause** of the fall, read from the victim's
  worst wound (`bled white` / `skull broken` / `beaten past enduring`) —
  **every** resolution announces itself through one `endWith()` chokepoint,
  so a fight never just stops (the silent bleed-out gap, fixed).

The **flavor lookup** (`lib/combat/CombatFlavor.ts`) is a `{aspect, key,
channel, outcome}` table (`aspect ∈ material | species | gear | biome`) —
**NOT** fields on `Material` (which has a closed `fieldMeta`'s persistent entries list,
and one lookup serves material *and* species/gear/biome fragments layered by
generality). A miss is the common case and costs nothing — the frame is
always complete without a fragment (graceful default). Build 1 realises the
table as an authored code constant with the content-pack schema; migrating
it to a boot-warmed content catalogue is a follow-up (no consumer change).

## The enemy — a combat brain, invoked directly

`lib/behavior/combatant.ts` — the default enemy fighter (the `brain`
category). Unlike witness/cadence brains, the session invokes it **directly**
at its decision points by hand-building a minimal `BrainContext` and calling
`act` (bypassing `_runAct`'s slot-contention / presence machinery —
acceptable, the session owns its own concurrency). Asymmetric by design: the
full directed-autocombat loop is player-side; the enemy is brain-driven and
simply *picks a gambit* through `combatant.queueGambit`, holding fire when
overextended so the engine's defend-and-recover default takes over. A
non-player combatant (no live `Interactive`) is auto-detected as
brain-driven.

## Command surface — `attack` + `fight`

New command category **`combat`**. Two verbs (consolidated from the
initial seven per MR review — see [§ History](#history)):

- **`attack <target> [--lethal] [--to <stop>]`** (`AttackController`) —
  opens a fight; runs the terms handshake.
- **`fight`** (one controller per subcommand over `FightControllerBase` —
  controllers-are-io D9) — everything *inside* a fight: bare `fight` (or
  `fight status`, `FightStatusController`) is the at-a-glance read (own poise/condition/flags/wounds at full fidelity
  + the banded, perception-gated opponent read — all bands, never numbers);
  the eleven gambit words (`strike | feint | close | advance | withdraw |
  disarm | subdue | shove | bash | sweep | entangle`) are ONE act,
  `FightGambitController`, which queues the word (`queueGambit(name)`;
  queued intent, resolved on the next beat); `fight defend` routes to
  `DefendController` — the same act as bare `defend` — and covers up and recovers poise
  (capped by endurance) instead of attacking — the autocombat default
  handed to the player as a deliberate choice, so they can play the
  patient defender on purpose (the build-1 balance finding: a steady armed
  defender's parry-and-riposte beats a blind aggressor); `break`, `rush`,
  `switch` (the target must be `WieldableMixin`), `draw`, `finish` and
  `yield` are one controller each (`Fight<Sub>Controller`).

Both verbs are contributed by **`CombatantMixin`** (`lib/combat/Combatant.ts`,
composed on **`lib/creature/Actor`** since the base-class narrowing —
*a body that acts* — so a wolf and a cat fight back as well as a person)
as static `self` affordances; ⚠ the affordances are `self`-bucket, so
they are inert on anything that is not a `CommandGiver` — which no rung
below `Character` composes, and a test says so. the gambit
subcommands reject at attempt-time. `CombatantMixin` also carries the
`naturalAttackChannel` field (now the **legacy single-attack fallback**
under `Species.naturalAttacks[]` — see
[combat-hooks.md](./combat-hooks.md)) and a banded,
perception-safe `look` augmenter (the combat-state line while a fight is
live). The `wield`/`unwield` affordance — shipped as verbs with the
"Weapon is holdable" build but deferred at the affordance layer — is wired
here on `WieldableMixin` (arming yourself is a combat prerequisite;
[embodiment](./embodiment.md)).

## The demonstrator — the treeline cull

`attack` a brain-driven **wolf** (`/stuff/idea/species/wolf` quadruped +
`/world/newbie-wilds/agent/wolf`, a `wolfshead` bounty) in **the treeline**
(`/world/newbie-wilds/crossroads/treeline`, off the crossroads hub, reached
via the char-gen `startLocation` override, no inbound exit wired — content-
area standup stays clean). Pick up + wield the dropped steel dagger, `attack
wolf --lethal`, and the poise/gambit fight runs to a lethal resolution
(not a person → no consent, no blame; the cull). This is the "reachable in a
demonstrator context" acceptance, live in shipped content.

## `CombatApi` / `CombatLogic`

The gated pair (`api/combat.ts` + `platform/idea/api/CombatLogic.ts` at
`/platform/idea/api/combat`, `FromModule('/api/combat#CombatApi')`) is the **sole
entry** to lifecycle / gambit-resolution / poise-mutation / advance /
narration, mirroring `ConditionApi ↔ ConditionLogic`. `CombatLogic`'s class
methods are thin gated entry points; the rules engine lives in
module-private functions (the `ConditionLogic` precedent — nothing routes
through the instance proxy mid-algorithm). All tuning is `combat.*`
AppSettings seeded from `config/app-settings.yaml` (no code defaults):
tick, poise thresholds/costs, tempo shape, per-band inflict energy,
max-beats.

## Build 2 — consequence & progression

Build 1 makes a fight *happen*; build 2 makes it *matter*. The exchange
engine is unchanged — build 2 hangs consequence off the resolution seams.

### `isPerson` — the person / beast axis

A body's `OrganismMixin.isPerson()` (`isPersonBody` in `CombatLogic`) answers
whether its species composes `Personhood` — the peoples, the constructed
people and the shade are persons; the wolf, the frog and a plant are not —
and **fails closed** (a body citing a cold species is a person). It was
`SpeciesApi.isSentient` over a `sentient` flag until the species build
(2026-12; [race.md](./race.md) § *The species decomposition*). It is the key
to the **three-case** severity of a defeat (`CombatLogic.handleDown`):

- **not a person + lethal** → the **cull**: the winning blow finishes the
  beast (stage 2 skipped), no consent, no blame (build 1, unchanged);
- **person + lethal** → the fight resolves at `incapacitation` (the poise
  contest only *defeats*); the kill is the separate **coup** (below);
- **person + non-lethal** (or an unauthorized finish) → `incapacitation`,
  nobody dies.

⚠ The cull is reached only by a poise-contest down. A beast downed by its
**wounds** (`checkVitalsResolution`) ends at incapacitation, not the cull —
the species drive staged a wolf that bled white or had its bones broken in
every run, and master behaves the same.

### Two-stage death — the coup

`lib/combat/Coup.ts` — a `DurativeActivity` (the `ManualBuildStep`
precedent) that holds the victor's `body` for `combat.coupSeconds`
game-time. Killing a downed **person** is not the winning blow; it is a
slow, telegraphed, **interruptible** killing stroke begun *after* the fight
resolves at incapacitation (deferred one tick via `ScheduleApi.schedule(0)`
so the session frees the `body` slot first). On completion the kill lands
(`setLifecycleState('dead')` + a `causeOfDeath` stamp + the death
attribution row + the resolution consumers); on abort the victim is spared.
`CombatNarration` gives it its own **telegraph** ("stands over the fallen …
the stroke poised") and **stayed** lines. The new `combat-intervened` abort
reason is declaration-merged from `Coup.ts` (the `combat-resolved`
precedent). `coupEligible` re-checks co-presence + not-already-dead at both
start and completion, so dragging the victim clear also spares them.

The coup follows **incapacitation, however it was reached** — both the
poise-contest down (`handleDown`) *and* a bleed-to-unconscious by attrition
(`checkVitalsResolution`) begin it for a person loser under lethal terms.
(The attrition path was the common outcome in the live demo — the
defender-advantage from build 1 means a straight fight usually ends by
accumulated wounds rather than a clean poise break — so wiring the coup to
attrition too is what makes the two-stage death reliably *reachable*.)

**`intervene <target> | stay`** (`combat/intervene.yaml` +
`InterveneController`, afforded by `CombatantMixin`) cancels a live coup in
the room — matched by **victim or executioner**, so a bystander can stop the
killer, a friend can shield the fallen, and the victor can stay their *own*
hand (mercy). This is the moral crux: not-killing is a move you can play.

### The blame ledger (derive-on-read) — now the shared accountability ledger

> **History (stealth & deployables build).** This ledger was **extracted
> out of combat** into a harm-agnostic substrate — `lib/accountability/`,
> collection renamed `combat_attribution_events` → `accountability_events`,
> `CombatAttributionEvent` → `AccountabilityEvent` — so ambush, sprung
> traps, and combat all feed *one* crime derivation. Combat migrated onto
> it **byte-identically** (a pinned regression pins every combat verdict
> unchanged) and is now the ledger's first *consumer*, not its owner. The
> `death`-row rule below is verbatim; the substrate adds a `harm` kind for
> non-combat producers. See [accountability.md](./accountability.md).

An append-only `Document` (the `RenownEvent`/`AuthoringEvent` shape; durable
ids are `templatePath`s). Combat never stamps a "murderer" flag; it records
the objective facts and **derives** culpability on read. Combat's three
writers, no others: `opened` (initiator + terms + consent + sentience, at
`openSession`), `violated` (the standalone crime marker, written at
initiation when lethal terms are *imposed* on a non-consenting person),
and `death` (victim + killer + the terms in force) — each now delegating to
`AccountabilityApi.record`. The pure reader `deriveBlame(rows)` takes the
**earliest** terminal row (the `ProvenanceApi.authorOf` rule) and returns
the killer plus `crime` — for a `death` row, **true iff a person was
killed under lethal terms they did not consent to**. Surfaced by
`CombatApi.blameFor(victimId)` / `attributionFor(sessionId)`, both thin
delegations to `AccountabilityApi`. Re-legislating what counts as a crime
re-scores history without rewriting a row. Writers are fire-and-forget (the
ledger never blocks a beat).

### Consent posture — the handshake made real

Build 1's `AttackController` already read `combat.lethality` /
`combat.stopCondition` standing settings, but **no schema declared them** —
so no one could hold a lethal standing and a consented *lethal* duel was
impossible (every lethal attack was imposed → crime). Build 2 makes the
posture readable from **two surfaces**, because the two audiences carry it
differently:

- **players** — the `combat.lethality` / `combat.stopCondition` **settings
  schema** on `CombatantMixin` (`Enum`, defaults `non-lethal`/`yield`),
  which a player sets at runtime (`settings set combat.lethality lethal`).
  Settings only resolve for `Environment` hosts.
- **NPCs** — the authored `CombatantMixin` **fields** `standingLethality` /
  `standingStopCondition`. An NPC **isn't an `Environment`**, so it can't
  carry a setting override — a duelist authors its posture in these fields
  instead (`standingLethality: lethal`).

`standingTerms` reads both: either surface declaring `lethal` makes the
combatant bring lethal terms. So the gentleman duelist's authored
`lethal` posture **matches** a `--lethal` challenge → the terms reconcile
silently to a **consented** duel (no prompt, no crime). The same stroke
against a townsperson at the non-lethal default is imposed, and the
`violated` marker fires. *(This NPC-can't-hold-a-setting gap was found and
fixed during the live demo — the settings-only approach the plan assumed
never reached NPCs.)*

### Resolution consumers

At every win / kill, `runResolutionConsumers` (defensive, best-effort): a
`recordDeedDeed` for the victor (a **deed**, or a **crime**-tagged
line for an unlawful kill) + a `adjustRegardRegard` nudge from every
room witness (`combat.regard.duelWin` for a clean win, the negative
`combat.regard.unlawfulKill` when the room recoils from a murderer). The
global "X killed Y" presence relay stays deferred — the room-scoped death
narration already announces it.

### Advancement + `assess`

Two combat `Discipline`s are seeded as data (the `bartending` precedent,
auto-harvested by `DisciplineCatalogue`): `melee-combat` (skill) and
`blades` (specializes it). Each resolved exchange mints the **player
side's** own `ActSignature` (self-credit; difficulty from the target's
poise band, outcome from the exchange result; `blades` additionally
credited on an edge/point instrument) via `creditSignature`,
fire-and-forget. **`fight assess <foe>`** (`FightAssessController`; it was
`assess`'s mid-fight branch until controller-liquidity W7b — `assess` is the
medical examination now, in a fight or out) delegates to `actor.assessCombat` —
a **costed** read (it spends your next exchange, `queuedGambit = 'assess'`)
that mints a combat signature and returns the opponent's banded tactical
state (poise / flags / armed / condition). Bands, never numbers.

### The demonstrator — the consented duel

`attack` **the gentleman out of the fog who works with a knife** (the
crossroads bounty the board already names): `/world/newbie-wilds/agent/
duelist` — a human whose standing terms are lethal, waiting in the
**fog hollow** (`/world/newbie-wilds/crossroads/hollow`, one step west of
the treeline). He takes up a knife from the duelling-stone via the new
`arms` brain (`lib/behavior/arms.ts` — wield the nearest reachable weapon;
no NPC-arming engine change). `attack the gentleman --lethal` → the terms
agree silently (a consented duel) → win the poise fight → he is **defeated,
not killed** → the coup **telegraphs** → you let it land (a *lawful* kill —
chronicle deed, a small regard cost) **or** `intervene` to spare him. The
**crime** leg is reachable without extra content: `attack` any
non-consenting person (a townsperson) `--lethal` → the `violated` marker →
`blameFor` returns `crime: true`.

## Cycle 2 — multi-party (the threat graph + the party seam)

The 1v1 core goes plural. The fight becomes an **N-participant melee** and
reads friend-from-foe off the party operational core through one narrow
seam (see [party.md](./party.md)).

- **The session is now a plain N-container**, not a `SustainedEngagement`.
  `CombatSession` holds a `Map<Stuff, CombatantState>`, a `CombatGraph`,
  and its own **real-time** beat via `ScheduleApi.recurring` (the beat no
  longer rides any participant's game-time emission — so a participant
  leaving never orphans the tick, and the cadence is pace-independent of
  world-clock scale, the coupling the 1v1 live demo exposed). **Bleed stays
  game-time** (harm reconcile-on-read untouched). Every participant carries
  one **uniform `CombatParticipantHold`** on `body`; a departure removes
  just that participant, dissolving only when a side empties. `sessionFor`
  is a uniform participant-hold lookup.
- **The threat graph** (`lib/combat/CombatGraph.ts`, pure/unit-tested) is a
  directed who-attacks-whom graph. Each `ThreatEdge` carries its **own**
  `CombatTerms` — a duel and an interloper's unlawful blow in the *same*
  session carry different terms (the per-edge blame foundation). Death /
  blame sites read `termsFor(session, killer, victim)` (the killing edge's
  terms, falling back to the session's for the degenerate 1v1);
  `CombatantState.lastStruckBy` names the killing edge for an attrition
  death.
- **Sides + join / merge.** Each participant's `PartyApi.sideOf` is frozen
  on its node at open/join; the exchange loop is **side-driven**
  (`pickTarget`: a foe is anyone not on the actor's side). `CombatApi.join`
  adds a participant + `body` hold + a mutual edge; `CombatApi.merge` folds
  two colliding fights (holds reparent onto the survivor). `AttackController`
  is the handshake: attack someone already fighting → join; attack from
  mid-fight → draw the target in; two fights collide → merge; else open.
- **Focus-fire** (the balance fix / turtle-breaker): a target's poise
  erosion scales with `graph.edgeCount(target)` (each attacker beyond the
  first adds `combat.focusFire.erosionPerEdge`), and a defender pressed by
  ≥ `combat.focusFire.suppressRecoveryAt` attackers can't spend a beat
  recovering — the lone turtle beats one but loses to two.
- **The `defend` family** — one canonical `defend` verb over three
  cardinalities: `defend` (cover up = the self gambit), `defend <fallen>`
  (stay a coup = the old `intervene`/`stay`, kept as aliases), `defend
  <ally>` (interpose — `interposer.defendAlly` joins if needed and
  `CombatGraph.redirect`s a foe's edge off the ally onto the interposer).
- **Fleeing** — combat's resolution of a **locomotion attempt made while
  engaged** (not a verb, not a mode). `actor.disengage()`, called from
  `CombatantMixin.beforeTraverse` — the mover's say inside the act,
  `LocomotionApi.go`, after the gates pass and before anything moves (so
  every mover flees the same way, an NPC brain and a `Journey` leg as
  much as a player's `go`; it used to be controller code that only a
  player reached) — is a no-op when not fighting
  else an **opposed-lite** break: a focus-fire pin vetoes it, foes still
  locked on get a **parting shot** (same materials-response inflict, at
  `combat.flee.partingShotEnergy`), success removes the actor and the
  traverse proceeds. Individual only.
- **The NPC ally** — the `combatant` brain is side-aware (acts only while a
  live foe remains; targeting stays the engine's job). A new **`backs-up`**
  brain gets a party NPC *into* a fight: it watches for a party-mate who
  has drawn steel and `CombatApi.join`s on their side. The **demonstrator**
  is a recruitable `Mercenary` sellsword at the treeline: `party form`,
  `party enlist the sellsword`, walk west, `attack the gentleman --lethal`
  → she backs you up for a consented **2v1** in the hollow.

The reachable multi-party demonstrator is the 2v1 above; an NPC-vs-NPC
**crew** (two NPCs sharing a side without a live player forming the party)
needs a durable-party standup/seeder and is deferred. **Split** (a fight
fragmenting into two sessions on edge removal) has no acceptance criterion
and is deferred until a demo produces genuine fragmentation.

## The experience pass — poker, not slots (the feint, the fog, the gym)

Builds 1+2 make a fight *happen* and *matter*, but the exchange had a dead
seam the live demos exposed: **a steady armed defender always parries, so
blind patience beat aggression** and there was no read-and-react tension.
The experience pass makes the exchange **poker, not slots** — the outcome is
determined by inputs you can't fully *see* (you lose because you *misread*,
never because a die spiked) — closes rock-paper-scissors so patience is no
longer a free win, and ships the tool that *proves* the balance.

**The feint** (`Gambit.ts` `feint`, the read/deception channel). A feint
inflicts nothing; it presents as bait and reads the *defender's*
commitment. A **committed** defender — a steady, armed turtle poised to
parry, exactly who patience-as-dominant-strategy relies on — who fails to
**read** the bait over-commits and cracks their own guard (`feint-bit`):
the defender loses `combat.poise.feintBitPenalty` (enough to break a steady
guard, arming their opening via the existing `Poise.lower` crossing), the
feinter pays only the small `combat.poise.feintCost`, and the opening is
cashed on the feinter's **next strike** through the unchanged `exploit`
path (the two-beat feint→exploit, no new inflict site). A defender who
**reads** it (competence-gated) or isn't committed (an aggressor, not
turtling) isn't fooled (`feint-read`, the bait wasted). This closes
**strike ▸ feint ▸ defend ▸ strike**: a feint beats a turtle, patience
beats blind aggression, aggression beats a feinter.

**The fog** (`lib/combat/CombatFog.ts`, pure, deterministic). The read is
*epistemic* — you see the opponent's poise **fogged by your own sharpness**.
`CombatFog.perceive(trueBand, sharpness, feinting)` distorts deterministically
(no RNG): a dull reader under-reads (band shifts one step toward `steady`)
and **mistakes a feint for a real opening** (`open`); a sharp reader sees the
true band and the feint's **tell**. Two surfaces carry the fogged read:
the **free** `fight` status opponent line (`actor.perceiveCombat` — no cost,
no side-effects), and the **costed** `fight assess` (`Combatant.assessCombat`
wraps `perceive` and adds the beat cost + the melee-read `ActSignature`).
The **same** `CombatFog.reads(sharpness)` gate decides both the fog's tell
and whether a defender bites a feint, so "the fog says open" and "I bit the
feint" can never contradict. **The fog is the only dice; skill shrinks it.**

⭐ **A third surface: `look` at a fighter** (client-surface D3, B2).
`Combatant.combatStateLineFor(viewer)` → `CombatLogic.combatStateLineFor`
(gated `CombatantCallers`) is what `combatStateAugmenter` prints on a
combatant's description — `In combat — <band>, <flags>, down.` — and it
reads **by viewer**:

- a **participant** in the same session reads the target at their own
  `sharpnessFor(viewerState)` — exactly the fog the `fight` status line
  and the narration give them;
- a **bystander** (no state in that session) reads at the **untrained
  floor**, `Sharpness.resolve({ competenceBand: 'untrained' })` — honest
  in the one direction that matters: it under-reads toward `steady` and
  never over-reads;
- a combatant looking at **themself** reads their own poise **unfogged**.

Flags and `down` pass unfogged — they are visible acts. The read lives
on the combatant rather than as a `CombatApi.readingOf(viewer, target)`
static because the augmenter already holds the host and
`lint:object-verbs` holds world-object-first Api statics at zero. ⚠ The
augmenter is synchronous and a viewer's lived combat band is async, so a
bystander's *trained* eye is a deferred seam, not a silent omission.

**Sharpness** (`lib/combat/Sharpness.ts`, pure). One scalar,
`f(competence) · g(composure)`, modulating **both** poise recovery (a
sharper fighter recovers more per defensive beat) and the read-fog.
`g(composure)` is the **inert** `traits-stress` seam (`≡ 1` today — a
stubbed composure composes without touching the exchange engine). Competence
is snapshotted **synchronously at open** (`CombatOpenOptions.competenceBands`,
keyed on `templatePath`; `AttackController` awaits `competenceBandFor`
*before* opening — the async band can't be read mid-beat, and reading it once
keeps a single session deterministic). Bare/test/gym/NPC paths default to
`untrained`.

**Zero new aleatory randomness.** No to-hit / damage / crit dice; severity
stays the deterministic materials-response function, a "miss" stays a
*caused* event, the crit stays the **earned** opening (with the called shot
to the exposed part). **A single session is bit-for-bit deterministic** —
the property the gym rides.

**The dramatic arc** (Thesis 2). Every beat carries a
`BeatIntensity` — `roar` at a threshold crossing (first-blood /
the break, cracked or exploited / the down or kill — `CombatSession.bloodDrawn`
fires the first-blood roar once), `murmur` for an ordinary hit, `silent`
otherwise. It **volume-gates the crowd**: `CombatNarration` marks an act
reactable (`noteReactableAct`) only on murmur/roar, and scales the narration
swell — "the crowd roars" *is* the engagement feedback that the beat
mattered. (The reactions substrate carries no per-act weight, so intensity
gates *whether* the reactable act fires + the prose swell, not a counter;
an empty-room roar is the swell, and an automated bystander crowd is
deferred.)

**The combat gym** (`scripts/combat-gym.ts` + `scripts/__tests__/combat-gym.test.ts`).
Because a session is a deterministic single-thread coroutine, a whole fight
runs **headless, to resolution, with no scheduler** — loop
`CombatApi.advance`. A **dev tool** (no Api, no verb, no world state; the
`scripts/` precedent) that runs a matrix of skill × policy × loadout
matchups and reads the outcome distribution. It is the **balance regression
guard**: it asserts the parry seam is dead (a feint beats a low-competence
turtle; blind aggression still loses to one; an expert *reads* the feint and
isn't cracked), a contested win-rate (no policy sweeps), single-session
determinism, and **NPC ≈ PC** parity (the same model fights itself to a
decisive result). Variation is the matrix, never RNG. This de-risks the
competence→exchange-rate curve (combat-slate OQ1 — "numbers are the risk";
the gym is how you find them).

## Weapon playstyle & the hand-slot economy

A weapon is a **derived playstyle bundle**, never a stat block. From its
*shape* — `Construction` (form) × `Material` × `mass` × `length` × the
hand-slot claim count — a pure {@link WeaponProfile} (`lib/combat/`) computes
five axes, each an **input to a system that already exists** (no parallel
weapon engine):

- **balance** ← `mass`. Light = an **exploiter** (fast tempo, cheap commit —
  it *cashes* openings); heavy = a **guard-breaker** (slow, high poise damage,
  expensive commit — it *creates* them). The numeric getters
  (`tempoFactor`/`poiseDamageFactor`/`overextendFactor`) are what
  `CombatLogic` multiplies into `Tempo.rateFor` (the seam the old inert
  `balanceFactor` occupied — retargeted, the field kept only so old rows
  hydrate) and the exchange's erosion / inflict energy.
- **reach** ← `length` (a real magnitude, symmetric with `mass`). A banded
  class (`short`/`medium`/`long`) drives a **geometry-free engagement-range
  tier** on `CombatGraph`: each pair carries a band from the
  `close · reach · near · far` ladder
  (`ThreatEdge.range`, `setRange`/`rangeBetween` keeping both directed edges
  in sync). A longer weapon **controls until closed** — a genuinely out-ranged
  attacker (a 2-rank gap) is simply **out of range** and *whiffs* (offence AND
  riposte); reach-advantaged actors resolve first (a stable reach-order sort).
  ⚠ The ranged build widened that tier to four bands and moved the
  OPENING band off reach rank onto the room's real size — see
  [ranged.md](./ranged.md). Reach still decides who controls the gap;
  it no longer decides where the fight starts, and `close` is now an
  alias for `advance`.
  **Closing** is a tempo-costed opposed beat (the `close` gambit), *contested*
  by a composed, longer reach-holder; a reach-holder's `defend` re-opens
  distance. Inside (`close`) the term **reverses** — the dagger/unarmed owns
  the clinch, the spear is a liability. Per-edge, so a 2v1 carries mixed ranges.
- **guard** ← form (× a light material term). A crossguard parries + ripostes;
  the two **guardless** forms (`guard: none`, new weapon-delivery forms) can't
  self-guard, so a guard-breaker **bypasses** their steady defence: `flail`
  (blunt, a chained head) and `whip` (a cutting-lash `edge`, and the **long-
  reach extreme** — it controls at `reach` and is helpless inside). Rides the
  existing steady-guard → parry → riposte seam (the binary `targetCanParry`
  became a guard-graded read).
- **handedness** ← the `slotClaims` count (a 2H weapon claims both grips).
- **delivery** ← the `Construction` delivery form (unchanged).

Surfaced as **bands/pips** (`analyze weapon`, a combat-owned `analyze`
subcommand + a playstyle-pips `markupAugmenter` on `Weapon`); an
`check-inert-weapon` CI lint (the `check-does-nothing` sibling) guards that no
seeded weapon derives an inert profile.

**Shield = wielded armor-construction** (no `ShieldMixin`): a `Wieldable`
carrying an *armor* `Construction`. `ConditionApi.inflict` folds it into the
materials-response covering stack as **directional** front cover (the
`shieldFacing` hint — strong facing one foe, bypassed by a flank under
focus-fire keyed on `graph.incomingEdges`), it grants its holder a large
**guard** bonus (`combat.offhand.guardBonus`), it **costs a hand**, and it is
**sunderable** (`DurableMixin` — a worn-out shield turns less).

**The hand-slot economy** — two hands as a live allocation:
- **Switch** (`fight switch <weapon>`) — a vulnerable durative beat
  (`lib/combat/WeaponSwitch.ts`, a beat-driven countdown, NOT a scheduler
  activity, since the participant already holds `body`): guard down, no
  instrument, for `combat.switch.seconds`, then the grip swaps + tempo
  re-derives.
- **Sidearm draw** (`fight draw`) — a *fast* switch to a sheathed (`sidearm`
  slot) / carried backup: **disarm becomes a tempo setback, not a fight-ender**
  (the `combatant` brain draws when disarmed).
- ⭐⭐ **A hand act in a fight is the switch's guarded beat, priced by
  holder** (size and carrying D16; W10 D-W10-5, 2026-11-14). On a carrier,
  `fight switch` and `fight draw` call `Carrying.ready(item)` — into a FREE
  hand only (a hand in the way is refused `hands-needed`, naming `drop`
  (free) and `unwield`/`put` (a beat)); they reach only what is ON your
  person (`switch.target.scope: [inventory]`). In a session `ready` starts
  `Combatant.beginWeaponSwitch(item)` — guard down, no instrument — for
  ONE half: the thing coming out of its holder (`outOf`). And every
  inventory hand act is the same guarded beat (`CommandController.guarded`
  → `Combatant.beginHandAct(seconds, land)`, `WeaponSwitch`'s optional
  `land`): `put` (out of where it is + into where it goes), `get` from a
  holder or the floor, `wield`, `unwield` (a reach), `remove` of a pack
  (`combat.switch.seconds`), `open`/`close` of a holder on you
  (`combat.unfasten.seconds`). `drop` is 0 and never a beat. Dials: a shaped
  holder (`shapedTo` — a holster, a scabbard), a `from` clip or a non-hand
  slot (`sidearm`) **`combat.draw.seconds`** (1.5); an open pocket, an
  unshaped pouch, the floor **`combat.reach.seconds`** (3); a SHUT holder or
  buttoned chamber is refused — opening it is its own unfasten beat; packed
  → refused. The act lands at the beat's end; a second one while one is
  live is `already-switching`. Outside a session nothing waits
  (D-W10-13). An instrument is used where it sits — `measure` in a fight
  takes no beat.
- **Two hands by weight, two by use** — `Carrying.wieldPlanFor` decides a
  grip from the holder's own carry capacity and stature; a weapon row
  claims two hands only when its *use* needs two (bow, musket, spear), so
  an ogre swings a greatsword one-handed and a gnome needs both for a
  longsword. `equip`/`wield` read `wieldPlanFor` (the slots, or
  `too-heavy` / `hands-needed` / `hands-on-cart`). A shield is
  slung on the `back` slot (`Shield.fitsSlot('back')`).
- **Dual-wield** — two weapons: the off-hand adds a guard bonus **band-gated**
  on competence (a novice fumbles it — a net penalty; you grow into it, the
  experience-pass competence seam).

**Weapon-shaped gambits** ("the weapon edits the menu" beside "injury edits
the menu"): `bash` (shield-afforded), `sweep` (hafted-afforded), and
`entangle` (whip-afforded — wraps the lash to bind a foe `grappled`; the
whip's real weapon, since it fights by *control* not the sting of the lash)
carry equipment requirements (`affordedByForm`/`affordedByShield` on
`GambitSpec`), gated at `eligibilityImpl` like any gambit; `analyze weapon`
lists a form's afforded moves.

**Determinism** is preserved — every axis is a deterministic function of the
tactical state (no new RNG); the **gym** gains a weapon × allocation matrix
(the `GymLoadout` axis) asserting no loadout strictly dominates + single-
session reproducibility with weapons (each matrix cell runs in a reset clean
world — a session is deterministic, but a matrix must not accumulate the prior
fight's objects). All tunables are `combat.weapon.*` / `combat.reach.*` /
`combat.switch.*`/`combat.draw.*`/`combat.reach.seconds`/`combat.unfasten.seconds`/`combat.offhand.*`/`combat.dualWield.*`
AppSettings. Content: the `steel-spear`/`steel-warhammer`/`steel-flail`/
`steel-sword`/`steel-shield`/`leather-whip` arms (in `/stuff/thing/arms/`) + the
`sidearm` biped slot.

## The mind's edge (mind build, 2026-12)

`Sharpness`'s `g(composure)` is filled: `CombatLogic.sharpnessFor` passes the fighter's equanimity factor
([mind.md](./mind.md)) — `0.95 · 0.85 · 0.7` unsettled · frayed · ragged — memoized with the rest, so the word at
the fight's start sets the edge and a fright mid-fight does not re-dull it. The edge is the combatant's own answer —
`Combatant.fightComposure()`, a terminal the mind overrides — so the engine stays hook-shaped. An ambush sets the
fight's `ambushed` flag on the defender, which the mind reads in `onSessionEntered`: a fright for the target, a start for
each mind in the place that did not perceive the attacker.
`Morale` does not read the meter (a deferred seam).

## Deferred

Named at their sites; nothing inherited:

- **Later cycles** — ranged & thrown weapons (a whole engagement mode of its
  own), the deep grapple/choke control game, spatial formation/geometry, a
  weapon crafting/repair economy, full morale / de-escalation, stealth,
  pursuit / the chase (wayfaring) and coordinated party-retreat (rout/rally),
  non-humanoid bestiary, death/recovery + moderation, and the client
  `CombatCard` (and the contextual gambit affordances — terse verbs afforded
  only in a fight — that supersede the static ones). Party formation-roles
  **landed** — the combat-formations build (see
  [combat-formations.md](./combat-formations.md)): `formation` document
  presets over a total party-face resolution chain, the three hooks
  (allocation / interception / coup governance), the `command` Discipline,
  and the `party adopt` / `fight finish` surface.
- **The composure/luck axis itself** (`traits-stress`) — the bidirectional
  stress ↔ inspiration emotional reserve that fills `Sharpness`'s
  `g(composure)`. The experience pass leaves only the inert modulation seam;
  the axis, its accrual pipe, and the estimator are deferred.
- **A broader deception menu** — false-opening, guard-baiting, bluff-stacking.
  The feint is the one read gambit this pass; the wider mind-game is deferred.
- **Split** — connected-component recompute on edge removal spawning a
  second session; deferred (no criterion requires it) until fragmentation
  is real.
- ⭐ **The no-presence-freeze seam has a lens.**
  [lenses/27-time.md](../lenses/27-time.md) files it as one of the two
  deliberate exceptions to *absence never costs a living player* — *you
  can't rage-quit a fight* — and argues the answer to its cost is not a
  blanket freeze but **player-authored disconnect behaviour** (disengage
  or flee on standing instructions), which preserves the reason while
  removing most of the bill.
- **Known engine seams** — the `act.combat` topic wants a client
  font-register mapping. The beat loop has **no presence-freeze** — a fight
  ticks on against a linkdead combatant until `combat.maxBeats` forces a
  draw (bounded, not a leak; "you can't rage-quit a fight" may even be
  wanted). A parting-shot **narration** (the inflict is mechanical today) is
  a small polish. An **automated bystander crowd** (so an empty-room duel
  still draws a reacting audience) is a behavior concern, out of scope.

## Cross-references

- **Substrate consumed:** [vitals](./vitals.md), [harm](./harm.md),
  [materials-response](./materials-response.md), [activity](./activity.md),
  [reactions](./reactions.md), [metabolism](./metabolism.md),
  [behavior](./behavior.md), [belief](./belief.md),
  [messaging](./messaging.md), [prose](./prose.md).
- **Structural precedent:** [npc-dialogue](./npc-dialogue.md) (the
  `DialogueConversation` `SustainedEngagement` twin).
- **Design surface:** [combat-slate](../slates/engine/combat-slate.md),
  [combat-experience-slate](../slates/engine/combat-experience-slate.md),
  [combat-tactics-slate](../slates/engine/combat-tactics-slate.md),
  [party-slate](../slates/engine/party-slate.md).

## History

- **Cycle 1, build 1** (`feature/combat-core`, MR !131) — the terminal 1v1
  core: the session/hold/tick, `Poise`/`Tempo`/`CombatTerms`/`CombatFlags`/
  `Gambit`, the exchange-through-`inflict`, gambits-as-affordances +
  attempt-time gating + reactive dispatch, the arc-driven per-viewer
  narration + flavor lookup, the `combatant` brain, `CombatApi`/`CombatLogic`,
  the `attack` + `fight` command surface, and the treeline cull demonstrator.
  Incidental fixes forced by the live demo: the `wield`/`unwield` affordance
  (`WieldableMixin`), the missing `/platform/idea/registry/ParcelRegistry` seed (a latent
  fresh-DB bootstrap failure), the silent-fight-end bug, and the flat
  narration. `CombatantMixin` was composed onto `Character` (it moved to
  the `Actor` rung in 2026-09); `Weapon` gained
  `balanceFactor`; `act.combat` joined `REACTABLE_TOPICS`.
- **Cycle 1, build 2** (`feature/combat-consequence`) — consequence &
  progression: `isSentient` (a `Species` flag, now `isPerson` + the three-case defeat),
  the two-stage **coup** (`Coup` `DurativeActivity` + the `intervene`
  verb + `combat-intervened`), the derive-on-read **blame ledger**
  (`CombatAttributionEvent` in `combat_attribution_events` +
  `deriveBlame` + `CombatApi.blameFor`), the real **consent handshake**
  (the `combat.lethality`/`combat.stopCondition` settings schema build 1
  read but never declared), the resolution consumers (chronicle
  deed/crime + regard), combat `Discipline`s (`melee-combat`/`blades`) +
  per-exchange `ActSignature` + the costed combat `assess`, the
  `fight defend` gambit, and the **consented-duel** demonstrator (the
  gentleman duelist + the fog hollow + the `arms` brain). Three new
  `combat.*` dials (`coupSeconds`, `regard.duelWin`, `regard.unlawfulKill`).
  **Two fixes forced by the live demo:** the coup was wired to fire on a
  bleed-to-unconscious incapacitation too (not only a poise-contest down),
  since the defender-advantage means fights usually end by attrition; and
  NPC consent moved from a settings-only approach (settings only resolve
  for `Environment`s — which NPCs aren't) to authored
  `standingLethality`/`standingStopCondition` fields on `CombatantMixin`.
- **Cycle 2** (`feature/multi-party-combat`) — the 1v1 goes plural (see
  [§ Cycle 2](#cycle-2--multi-party-the-threat-graph--the-party-seam)):
  `CombatSession` rewritten from a `SustainedEngagement` to a plain
  N-container with a real-time `ScheduleApi.recurring` tick + uniform
  `CombatParticipantHold`s; the `CombatGraph` value-object (per-edge terms
  + `lastStruckBy` attribution); side-driven targeting frozen from the new
  **party** seam (`PartyApi.sideOf`/`areAllied` — see [party.md](./party.md));
  `join`/`merge`; focus-fire poise economy (3 `combat.focusFire.*`/`flee.*`
  dials); the canonical `defend` family (`intervene`/`fight defend` become
  aliases; `defend <ally>` via `CombatGraph.redirect`); fleeing as an
  opposed-lite disengage at the movement controller's pre-traverse gate;
  the side-aware `combatant` brain + the `backs-up` brain + the 2v1
  Mercenary-sellsword demonstrator. The whole **party operational core**
  (`lib/party/`, `PartyApi`/`PartyLogic`, `PartyRegistry`, the `parties`
  collection, the `party:` grouping provider, the `party` verb) landed in
  the same build.
- **Experience pass** (`feature/combat-experience`) — the exchange becomes
  poker, not slots (see [§ The experience pass](#the-experience-pass--poker-not-slots-the-feint-the-fog-the-gym)):
  the **feint** gambit (`feint-bit`/`feint-read`, the two-beat feint→exploit
  reusing the earned-opening path) closing rock-paper-scissors and killing
  the always-parries seam; the deterministic competence-hedged **fog**
  (`CombatFog`) fed into `assess`; the `f(competence)·g(composure)`
  **`Sharpness`** scalar modulating recovery + fog (composure the inert
  `traits-stress` seam) snapshotted at open via `CombatOpenOptions`; the
  **beat-intensity** arc (`BeatIntensity` silent/murmur/roar +
  `CombatSession.bloodDrawn`) volume-gating the crowd; and the **combat
  gym** (`scripts/combat-gym.ts` + bench) proving the parry seam dead +
  single-session determinism + NPC≈PC parity. Six new `combat.*` dials
  (`poise.feintCost`/`poise.feintBitPenalty`/`fog.readSharpness`/
  `fog.clearSharpness`/`sharpness.min`/`sharpness.max`). `Gambit` grew a
  `feint` kind; `fight feint` joined the gambit surface. **Two fixes forced
  by the live run:** the fog was only on the costed `assess` path, so the
  free `fight` status still showed the raw opponent band — split a free
  `CombatApi.perceive` out of `assess` and used it in the status read; and
  `assess` had never been added to `PerceiverMixin`'s affordances (it was
  categorized as a perception verb, its AssessController branches wired, but
  it dispatched "I don't understand" for every character) — afforded it
  alongside `look`/`scry`/`feel`, and fixed a "They looks unhurt" number
  disagreement in its combat-read prose.
- **Weapon playstyle & the hand-slot economy** (`feature/weapon-playstyle`,
  MR !140) — a weapon becomes a **derived playstyle bundle** (see [§ Weapon
  playstyle & the hand-slot economy](#weapon-playstyle--the-hand-slot-economy)):
  `WeaponProfile` (reach/balance/guard/handedness/delivery from form × material
  × `mass` × `length` × hand-claims), the geometry-free `reach|close` tier on
  `CombatGraph`, shield-as-wielded-armor in the covering stack, the switch/
  sidearm/dual-wield hand-slot economy, and the `bash`/`sweep`/`entangle`
  weapon-shaped gambits. `analyze weapon` + a `check-inert-weapon` lint; the
  gym gained a weapon × allocation matrix; 23 new `combat.weapon.*`/`reach.*`/
  `switch.*`/`draw.*`/`offhand.*`/`dualWield.*` dials. Two **design→impl
  shifts** worth recording: (1) `WeaponSwitch` is a **beat-driven
  value-object, not a scheduler `DurativeActivity`** as the plan proposed — a
  combat participant already holds the whole `body` engagement slot, so a
  second `body`-claiming activity would conflict; the vulnerable window
  (`resolveInstrument` returns null for N beats) is unchanged. (2) The
  reach **out-of-range whiff** is gated on a genuine 2-rank gap
  (`REACH_OUT_OF_RANGE_GAP`), so a 1-rank gap (sword-vs-dagger, weapon-vs-
  natural) stays a mild energy nudge and the wolf/cull fights are unperturbed.
  A follow-on added the `whip` delivery form (guardless, long-reach extreme)
  + its `entangle` gambit. The generic arms/armor/gear/clothes/items seeds
  were relocated out of `domain/eternal/` into `/platform/… + /stuff/` in the same branch.
- **Combat hooks** (`feature/combat-hooks`) — the extension grammar (see
  [§ Extension hooks](#extension-hooks--the-combat-hooks-grammar) and
  [combat-hooks.md](./combat-hooks.md)): `CombatReactiveMixin` +
  `CombatHookContext` + the `CombatVenue` interface; every engine dispatch
  site wired byte-parity-gated; the **Energized migration** (the
  `isEnergized` branch deleted from `commitInflict` — the stun baton now
  shocks through its own `augmentInflict`, pinned byte-identical); the
  `check-combat-dynamics` lint; **`CombatApi.influence`** +
  `Poise.exposeWindow`; **non-mechanical innates** (`commitShockInflict`,
  the electric eel armed); the **species combat vocabulary**
  (`Species.naturalAttacks[]`/`affordedGambits`, beat-keyed rotation, the
  body-derived natural profile replacing the five unarmed fallback
  literals); and the gym's hooked determinism cell. Four new dials
  (`combat.influence.*` ×3, `combat.natural.largeBodyMassKg`).
- **Client surface** (`build/client-surface`, 2026-10-31) — the combat
  line on `look` reads by viewer (`Combatant.combatStateLineFor`): a
  bystander at the untrained floor, a participant at their own
  sharpness, your own poise unfogged. See
  `docs/plans/client-surface-plan.md` (D3, B2) until it is retired at the
  sweep.
- **Size and carrying** (`build/size-and-carrying`, 2026-11-12,
  `39d4ba23e..50f562ed4`) — readying generalized the weapon switch to any
  item and priced it by holder (two new dials, `combat.reach.seconds` and
  `combat.unfasten.seconds`); grip became derived (two hands by weight)
  or authored (two by use), and the arms rows were audited to match.
