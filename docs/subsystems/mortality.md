# Mortality — the dying arc

The other half of every risk system in the game. Nine subsystems could
kill a character; nothing could bring one back. This is the driver
`vitals.md` § Layer 6 deferred and the consequence
[mortal-vessel-slate](../slates/engine/mortal-vessel-slate.md)
designed: **dying as a rescuable state, death as one transition, the corpse
as a forensic object, and the shade as a participant who kept everything
except a body.**

Read [vitals.md](./vitals.md) and [harm.md](./harm.md) first — this drives
their substrate. [sandbox.md](./sandbox.md) matters more than it looks:
death reuses its crossing machinery, backwards.

## ⭐ The grave — `Postmortem.interIn`

`Postmortem` has always run a decay clock and a forensic-readability
curve, and until the consequence build **nothing read the curve and
nothing ended the clock**: a body lay where it fell until the residency
sweep took it.

`interIn(grave)` does three things, each the end of something: the body
moves into the grave, a deed lands on the **deceased's own** chronicle
(being buried is a fact about you, not about the undertaker), and the
corpse **withdraws its eviction objection** — a grave is exactly the
place a body is meant to stop being the world's problem.

⚠ It is on the BODY rather than on the grave or in a funerary Api,
because being interred is something that happens to a corpse: it already
owns the postmortem clock and the eviction opinion, and burial ends both.
Composed on `Creature`, so "every creature can be buried" — honest,
including for a hanging carcass.

Sold as `order burial for <body>` off a necropolis `Tariff`. ⭐ The price is
the dearest of the three services on purpose: the ground is finite, the
digging is real work, and a price that made burying somebody trivial
would make the grave a bin.

## ⭐⭐ The recuperation model — dying diminishes everything, briefly

**Losing a fight and dying are deliberately different punishments.**
Losing costs you along the Disciplines the fight actually used — that is
the game teaching you honestly, and it goes in the ledger as evidence.
Dying is not teaching; it is punishment. So it costs you **across the
board**, it **fades**, and it **writes nothing down**.

The mechanism is one row. `mortality/recovering` — already applied by the
floor route (`passage`) as the price of coming back cheap — authors
`signature: [{kind: expression, bands: 2}]` and `resolution: {by: rest,
atStage: 12}`. `VitalsMixin.expressionSuppression()` derives the live cost
(two bands for six game-hours, one for six more, then clear) and
`AdvancementMixin` applies it at its **four read surfaces**
(`competenceBandFor`, `competenceBands`, `practicingCompetenceCached`,
`competenceDigestCached`).

⚠⚠ **The Transcript is byte-identical before and after.** `chronicle`
shows no new row and nothing is rewritten; only what you can currently
*express* falls. That is the whole difference between punishment and a
lie about your history — and it is what makes the diminishment safe to be
this heavy-handed.

⭐ `competence` shows **both facts at once**: the lowered bands, and a
line saying you are recovering and nothing has been forgotten. A player
who saw only the lowered bands would reasonably believe dying had eaten
their record.

⭐ A **better way back** is the same row at a later stage: a `revive`
service afflicts `recovering` at `stage: 6` — one band, six hours, zero
new rows. That is what a resurrection service sells.

## The shape

```
        threshold crossed              window expires
 alive ─────────────────▶ dying ──────────────────────▶ dead
                           │                              │
              treat ───────┘                    ┌─────────┴─────────┐
           (rescued, not healed)                │                   │
                                             corpse               shade
                                       (material half,      (identity half,
                                        stays, decays)       walks away)
                                                                    │
                                                    reembody ───────┘
                                                   (content's call)
```

Two objects come out of a player's death because two different things have
to happen to them: a body has to lie there and rot so it can be examined,
and an identity has to keep playing.

## ⭐⭐ Neglect kills anybody, and is reported (cast-in-winter W9)

The four NEGLECT deaths — hypothermia, hyperthermia, starvation and
dehydration — run their arc to the dying seam for **every** body. Until
2026-11-29 a rule (`Vitals.diesOfNeglect`) spared the world's cast and the
strays; it is gone, because the world now keeps its cast alive honestly
(see the history note below). A neglect death of a body nobody is playing
is reported on its row's `content-error` channel, naming the place.

⭐ It is metabolism's own line (*starving the world's cast would be a
bug rather than a lesson*) carried to the short
gaps, because nothing in the world takes a Cast home at night, lights its
fire or brings it water. Found by the soak lane (2026-11-26): once resident
bodies integrated continuously, a running world lost its whole cast — the
Delight's dairywoman dead of the cold in her own byre within a game day,
and, at the rates measured, every Cast without an eating brain would have
died of thirst within about four.

## The dying clock

Crossing a lethal threshold no longer kills — it opens a window, and the
**clock** kills. That interval is the whole point: it is the only moment
anyone can intervene, and it turns nine independent "you are now dead"
flips into a state a medic can act on.

`DyingRecord` (condition Kind E, `platform/idea/Condition.ts`) with the
`dying` band between `critical` and `dead`. It persists, so a dying body
evicted and restored is still dying with its accrued time intact.

⭐ **A dying PLAYER dies on the clock** (crowded-rooms D21, 2026-11): the
window's end is one of the deadlines in `Vitals.nextInterestingAt`, so the
body's one-shot alarm (`rescheduleNotify`, booked by `afflict`) runs the
reconcile that expires it — whether or not anything reads them. It used to
be the next Scene rendered to them (the viewer's sight gate reconciled the
body), so death came sooner in a crowd than alone. An NPC's dying still
resolves when it is read (the alarm is a courtesy to a body with a
session). ⚠ Bleed-out onset (`beginDying` at the blood floor) and
sustained-shock relief have no closed-form deadline and still happen only
in a reconcile — named in the silent-write-census slate.

**The window comes from the driver**, not a central table — bleeding out
and freezing to death are not the same length of story, and the producer
that knows the mechanism knows the number:

| cause | window | home |
|---|---|---|
| asphyxiation | 300 s (× the cold factor) | `RESPIRATION_DEFAULTS` |
| electrocution | 300 s | `HARM_DEFAULTS` |
| exsanguination | 300 s | `HARM_DEFAULTS` |
| hypo/hyperthermia | 1800 s | `THERMAL_DEFAULTS` |
| starvation / dehydration / toxin | 3600 s | `METABOLIC_DEFAULTS` |
| a vital organ gone | 30 s | `HARM_DEFAULTS` |
| no opinion (the default) | 180 s | `HARM_DEFAULTS` |

Slow deaths leave the longest chance that someone reaches you. **These are GAME
seconds** (the record ticks on the world clock), set by the one-clock build: at
4.25× a bleed-out's five game minutes are about seventy real seconds.

### The clock runs while you are disconnected

> ⭐ **Why this divergence is the interesting one:**
> [lenses/27-time.md](../lenses/27-time.md) reads the linkdead freeze as
> a **relief principle** rather than a linkdead rule — *you cannot pause
> the world; the world agrees not to charge you for your absence* — which
> makes the dying clock **one of exactly two advertised carve-outs**, the
> other being combat. ⚠ And mistaking this exception for the rule is
> easy, because it is the part that got written up.

**The single most load-bearing divergence in this build.** Every other arm
of `reconcileConditions` freezes while a player is linkdead, so that
being away never costs you anything (a long gap was also dropped until
sleep D14 retired the far-past guard). Applied to the dying clock, that same kindness makes Alt-F4 a
cure for death.

So the dying arm opts out of the freeze, commented loudly at the site.
`Vitals.dying-disconnect.test.ts` pins it, and deliberately exercises a
*bleeding* body in the same fixture: if someone ever "fixes" the divergence
by copying the adjacent `if (linkdead)` block, the freeze assertions still
pass and only the dying ones fail, naming the reason.

⭐ **And the window starts at `beginDying`, not at the first read.** Until
2026-09-22 the record's `tickedAt` was stamped by the first
`reconcileConditions` *after* `beginDying`, so a body nobody read never
moved toward death — the principle held only for watched bodies. A fish
drowning in a hand stayed "dying" indefinitely (the drain's last act
opens the record and cancels itself; nothing reads a fish), and fishing's
`release` put it back into the fishery record as a live count. The stamp
is at `beginDying` now; a reader that needs the expiry in the same
dispatch asks `getDyingRemainingSec()` (the expiry's `ConditionApi.die`
fires async, a beat later) and treats a window with nothing left as dead.

A long gap is honored for the same reason (the far-past guard that once
dropped one elsewhere is retired, sleep D14): it produces the *correct*
answer — you were dying, nobody came, and the reading resolves that when
someone finally looks.

### Dying is incapacitation

`getConsciousness()` reads a dying body as `unconscious`. Without this, six
of the nine drivers left a dying body walking and talking: that readout
only knows blood volume, SpO₂ and head trauma, so cold, heat, hunger,
thirst, toxin and electrocution all read `conscious` right up to death.

## Stabilization

⭐ **Stabilize fast, treat slow** (one-clock, 2026-12-13). A crisis has two
halves: the quick act that stops it getting worse, and the slow treatment
that heals what caused it. A condition's `resolution` names the second; a
cause's **`StabilizingAct`** (`Condition.ts` — `pressure · rescue-breathing ·
chest-compressions · warmth · cooling · water · food`) names the first.

- **The body picks the act; each driver owns its causes.**
  `Vitals.firstAidFor(cause)` / `giveFirstAid(act, by)` are a `@hook` pair:
  Vitals answers `exsanguination` → `pressure` and `electrocution` →
  `chest-compressions`; Respiration the breath's deaths → `rescue-breathing`;
  ThermalRegulation `hypothermia`/`hyperthermia` → `warmth`/`cooling`;
  Metabolic `dehydration`/`starvation` → `water`/`food`. Each changes ITS
  OWN state so its threshold no longer holds, then drops the record through
  `stabilize()`, and chains `super` for the rest. `decerebration` has no
  act.
- **`treat` on a dying body, nothing offered and nothing named**, gives a
  hand act (`pressure`, `rescue-breathing`, `chest-compressions`) at once.
  ⭐ **Ungraded** (R1): anyone's hands do it, an untrained treater's
  included; competence still earns the `nursing` deed (at `formidable`, the
  outcome floored at `partial`) — ⭐ **only for a rescue** (D14): a press
  that cannot hold — an interior bleed still draining — answers *"You can't
  hold …"* and credits nothing, or first aid is a deed farm. Rescue
  breathing gives no breath where the patient cannot breathe (under water,
  a room with no air left; D15) and answers the same. `warm`/`cool` stop a
  thermal clock; water drunk stops a thirst clock with no verb at all (the
  cascade drops the record when the reserve is above zero again). Any other
  cause keeps the graded path below.
- **Self-aid happens before you pass out** (owner ruling G1 a): a dying body
  is always unconscious, so once dying only someone else can save you. But
  bare hands on your own outside bleed that is not yet killing you press it
  shut (`treat me`) — the bleeding stops, nothing is dressed, the wound
  still wants a bandage or stitches. A thirsty body drinks for itself until
  it is dying.
- ⭐ **Pressure holds a bleed only while it is held** (D12): `pressure`
  stamps each wound it stops with `pressedUntil` — **30 game minutes**
  (`HARM_DEFAULTS.PRESSURE_HOLD_SEC`, a playtest default: long enough to
  fetch a dressing). When it passes and the wound is still undressed, the
  reconcile re-opens it through the wound's own `reopen` (a wound that
  clotted under the hand stays shut). A dressing in time ends the question.
  A body at its floor whose wound opens again is losing blood, and re-enters
  the window — honest.
- **The two re-entry rules** that make a rescue hold: the bleed floor opens
  the window only while the body is still **losing** blood by any drain it
  carries (R2, D13) — an undressed bleeding wound, or a condition whose
  signature drains `bloodVolume` (a burn's or a caustic's weep). A body bled
  to its floor whose loss has stopped (pressed, dressed, clotted, a one-time
  over-draw) stays down on low blood until fluids or a transfusion — read
  `critical`, unconscious — but is not dying of it;
  the electrocution floor reads the shocks LEFT after the per-shock pass, so
  a relieved shock cannot re-open it and a live circuit drives the heart
  down again and does.
- For a cause with no hand act (cold, a toxin, thirst) `treat` keeps its
  graded path: a dying body is treatable with **no wound to dress**, the
  graded outcome gates the rescue, and a failed attempt spends the dressing
  without holding them.
- **Rescued, not healed.** `stabilize()` drops the dying record and touches
  nothing else — the wound is still open, the blood is still gone, the cold
  is still cold. A body whose driver's threshold still holds falls back into
  the window on the next reconcile. Stabilizing someone in a snowdrift buys
  them time, not a life.

The words are reason rows in the platform pack
(`documents/reasons/medicine/first-aid-*`, `warm-dying`, `no-wound`) — the
kernel's innate verb words a rescue in a copy of the game without
trade-medicine.

`assess` reports the clock, and **competence buys information, not
outcomes**: a novice sees that someone is going, a competent medic names
what is taking them, a proficient one says how long there is to work with.
No roll, no effect on the clock.

## One transition

`ConditionApi.die(host, cause, spec?)` is the only way anything dies. It
replaced seven scattered sites, three of them byte-identical copy-pasted
`applyDeath` helpers. A scan for `setLifecycleState('dead')` outside tests
returns the transition itself and the explicitly-excepted plant path.

**Ordering:** everything a reader can observe happens in the synchronous
prefix, before the first `await`. The accountability append stays there too
— it is sync fire-and-forget, and combat's own coup choreography reads the
ledger in the same turn as the killing blow. Only the chronicle deed (prose
+ Mongo) is deferred.

### The ledgers never infer

Death is the accountability ledger's biggest producer, and used to be its
biggest gap: only combat wrote there, so eight of the nine ways to die left
no record that anything had happened to anybody.

One call now writes for all of them **without** collapsing accountability's
producers-not-a-chokepoint rule, because consent, killer and terms are
supplied by the producer that knows them. Combat builds its row
(`buildDeathRow`); hypothermia supplies nothing, and `die` writes an
environmental row that **omits `lethality`** — structurally incapable of
deriving as a crime, which is a stronger and more honest statement than
claiming the victim consented to freezing to death.

Attribution rides the dying record, so a bleed-out that finishes long after
the fight resolves still names who struck: by then the session is gone and
nothing else knows.

## Death is the sandbox crossing, backwards

The sandbox forks the **person** out of a body and discards the body.
Death forks the **body** out of a person and discards the person's claim on
it. One protocol (`ForkableMixin`), complementary slice families:

| | sandbox | death |
|---|---|---|
| slices | `Presentation`, `Embodiment`, `ClientState`, `Environment`, `Alias` — the **shell**; `Line` — the character's apps and credentials (the Exchange build) | `Vitals`, `Trauma`, `CauseOfDeath`, `Anatomy` — the **material record** |
| merge path | epistemic only (`Contacts`) | **none** |

### Un-reanimatable by protocol, not policy

`ForkableMixin.applyForkedState` applies a slice by calling
`mergeSlice_<Name>` **on the target**. So if material body-state traveled
that route, every `VitalsMixin` host would need a `mergeSlice_Vitals` —
corpse and living body alike — and that method would be exactly the
"trusted mixin escape" the design forbids. One call, and a corpse walks
again.

Instead the apply side is `adoptMaterialState`: gated to the death
choreography, and deliberately **not** named `mergeSlice_`. The guarantee
falls out of the absence — `forkRuntimeState(corpse, freshBody)` is a
structural no-op, because there is no applier to find. Nobody has to
remember the rule; there is nothing to call.

`material-slices.no-merge.test.ts` walks the prototype chains and fails if
anyone ever adds one. This is the single edit that would silently undo the
design — see [antipatterns.md](../antipatterns.md).

## The corpse

The corpse is cloned from the authored template `/platform/thing/issued/Corpse`,
backed by **`platform/thing/Corpse.ts`**.

⭐⭐⭐ **It is a `Thing`, and that is the first question the taxonomy
asks.** An `Agent` is something capable of acting *on its own behalf* —
the branch exists to distinguish those from things that are not — and for
a non-Agent the second question is Space (`Location`) vs Matter (`Thing`)
vs Information (`Idea`). A corpse cannot act on its own behalf and never
can again, so it is matter. ⚠ It lived on the Agent branch as
`class Corpse extends Creature {}` until 2026-10-05, and three shipped
behaviors were wrong for it the whole time — every consumer of
`Stuff.isAgent()`: **nothing inside a corpse was reachable** (agents are
excluded from `MixinApi.isOpenContainer`, which `mql/scope-walk` and
`PerceptionApi.canReach` both gate on, so the loadout could not be
taken), a body in the dark read as *"someone"* rather than *"something"*,
and `put coin in body` offered no region. `avatar-family-slate` had named
the branch move and scoped it out; its remaining question — whether the
forensic surface wants Creature **anatomy** or a **record** — is answered
here as *anatomy*, because `butcher` reads the species' declared yield
and the wound map arrives through `adoptMaterialState`. A record is a
different build.

⭐ **The sub-rungs were never the question.** `Corpse extends Creature`
stopped one rung below `Actor`, which is where agency-of-ACTION is cut (no
`Mobile`, `Engaged`, `Sensor`, `Perception`, `Combatant`) — but
`Creature`/`Actor`/`Character` are categorization by mixin composition
and carry no taxonomic weight.

⚠⚠ **And the composition is now the statement the class always claimed.**
The old docstring listed "Container, Vitals + BodyPlanSlots, Thermal,
Postmortem, Contaminable" while `extends Creature` quietly granted all of
it — so this subsystem retired *"a dead ewe that cannot be milked"* and
shipped a corpse that **breathed, digested, tired, got dirty, carried a
load, held a posture and could wear a disguise**. `Metabolic`,
`Respiration`, `Exerting`, `Hygiene`, `LoadBearing`, `Posed`, `Slottable`,
`Disguisable` and `ThermalRegulation` are gone; the kept set is a strict
SUBSET of `Creature`'s, so there is no duplicated list to drift.

⭐⭐⭐ **And a carcass REDUCES.** `takenTissues` / `takenLines` mean that
what a butcher took is gone and what they left is still on the body, so a
side can be worked **to order** — lift the loin to sell and come back for
the rest. The body is destructed only when every line of its species'
yield is off it. ⚠ Not durable: no `PersistableMixin`, and a body on a
hook mid-breakdown is not something a reboot owes anybody. See
[butchery.md](./butchery.md).

⭐ **A corpse is made of `flesh`**, authored on the row — because its
*mass* is stamped per-instance by the mint but what it IS is not
per-instance, and `freshnessLoad()` reads `getMaterial()` for the
spoilage activation energy and water activity (it got `null` before).
`flesh`'s own authored comment had already said why: *"Flesh rots. This is
what makes a corpse a clock as well as evidence."* `lint:perishable`
accordingly accepts `PostmortemMixin` beside `GrowingMixin` — a body rots
on its own clock, which `ShelfConsignController` (then `ConsignController`) already treated as the same
law.

Giving the corpse its own class also says the truer thing: a corpse is a
game object with a name, not a
generic creature. Behavior is unchanged — the forensic-Creature role
below is exactly as it was.

The clone is then configured from the body — the `split` shape. What a
corpse *is* is authored; whose it *was* is poured in through the gated
`adoptMaterialState`. A missing template **throws**: a body failing to
appear where someone died would leave a death with no evidence, no loot and
nothing to examine, and forensics simply would not work in that world.

⭐⭐ **This row is every death's body, not only a player's.** `Corpse` also
composes `ContaminableMixin` and carries `conditionAtDeath` — see § One
body, two choreographies for the full stamp list and why each item is
stamped rather than derived.

`PostmortemMixin` on **`Creature`** — the tier whose own doc already names
"a corpse" as a valid bare Creature, and which already brings `Container`
(the loadout), `Vitals` + `BodyPlanSlots` (the wound map) and `Thermal`
(algor mortis, free, as passive drift toward ambient). So the mixin adds a
clock and an eviction opinion, nothing else.

Its clock runs **unguarded**, unlike every living-body clock: those freeze
while a player is linkdead because absence should never cost a living
player anything, but a corpse has no player to protect, and a body left for
a week should be a week gone when someone finds it.

**Decay degrades evidence while the cause stamp stays ground truth.** That
gap is the whole pedagogy of forensics: the examiner reads signs and
concludes, and can be wrong; the stamp is the answer key. Stages run
`fresh → stale → decomposed → spent`, with forensic readability falling
`1 → 0.6 → 0.25 → 0`.

At `spent` the corpse **stops vetoing `canEvict`** rather than destructing
— withdrawing an objection, so goods on it evacuate through shipped
container behavior instead of dying with it.

### ⭐⭐ `sinceDeath()` is public, and butchering reads it

The food-safety build made the clock a second reader's input, and the
reason is worth stating: **a knife must not reset a clock that has been
running since the animal died.** If the cuts' spoilage gauge started at
the butchering, a player could kill a boar, leave it lying three days,
come back, and get *fresh meat* — a free lunch of exactly the shape the
cooking build closed when it made the kill step deposit the dose the
population had already earned. The failure is silent and reads as
generosity.

So `butcher` derives the cuts' initial microbial load from `sinceDeath()`
at the carcass's own temperature. Field dressing is time-critical, and the
cellar earns its keep from the first kill.

⚠ **The two clocks stay separate.** This one stays forensic and keeps its
own stages; spoilage reads it as an *input*. Nothing fuses them, and
`Creature` composes no `FreshnessMixin` — see [spoilage.md](./spoilage.md).

⚠⚠ **And a corpse's species must be WARMED before it is asked anything.**
A `Species` Idea is not resident at boot, and `SpeciesApi.isSentient`
(now `OrganismMixin.isPerson()`, which fails closed) answered **false** for one that is not — so the "you cannot butcher a
person" gate failed *open* on any corpse whose species nobody had touched
yet. The live drive is what found it. `ButcherController` calls
`SpeciesApi.preloadAnatomy` first and refuses outright on a species it
cannot resolve; anything else reading a corpse's species should do the
same. (The reference-Ideas-inert-at-boot trap, third recurrence.)

## One body, two choreographies

race.md's **death ≠ destruction** holds, and the axis is whether an
identity has to leave. Both paths end with a persistent Creature-tier body
in the world — and since the carcass-chain build, both paths end with the
**same kind** of body.

- **NPCs, creatures, beasts** — the body is **replaced by its corpse**:
  the mint runs, then `StuffApi.destruct` takes the dead thing.
- **PCs** — the body divides over that same mint, because only a player
  has an identity waiting to re-enter the world.

`ConditionApi.die` branches on whether the host carries a player identity,
detected structurally (never `instanceof Avatar` — that would be an import
cycle, and a future player-bearing class should behave identically).

### ⚠ Why it is no longer two mechanisms

A beast or an NPC used to be flipped to `dead` *in place* and keep every
mixin it had. It cost nothing and it was wrong: a dead ewe was a ewe that
could no longer be milked, sheared, handled, herded or driven, and a dead
clerk was a clerk with a job. **The realm shows a thing's capabilities**,
so the two deaths read to a player as two kinds of object — one body with
a long list of things it cannot do, one bare body — with nothing to
explain the asymmetry. And the asymmetry was not a design: it was what
fell out of the branch that needed no new machinery.

A corpse's lifecycle is **genuinely a different lifecycle**. It cools, it
decays, it is evidence, it is taken apart, and it is never alive again.
That is not a living body minus some verbs; it is `Corpse`.

⭐ **The mint is lossy on purpose.** A herd place, a tap's standing, a
bond, a job, a brain: none of it survives, because none of it is true of a
body. *"I'd kinda prefer some continuity there even if it means the corpse
isn't lossless."*

### What the corpse carries

Stamped by the shared mint (`mintCorpseFrom`), through the clone's
`dataOverlay`:

| stamped | why it cannot be derived |
|---|---|
| `_speciesPath` · `causeOfDeath` · `diedAtGameSec` | per-instance facts about this death |
| `mass` | ⚠⚠ `Creature.getMass()` falls back to `species.massAt(getAgeDays())`, and a fresh clone's `bornAt` is 0 — an unstamped corpse of a full-grown ewe would dress out as a **newborn lamb** |
| `bornAt` | so the body's age is the age it **died at** |
| `conditionAtDeath` | the `flesh` reserve at the kill — a **stamped number, never a reserve**, because a dead animal's condition cannot change. The butcher is reading what the stockman achieved. |
| `keywords` | the row's `[body, corpse, carcass]` ∪ the dead thing's own **minus a person's name words**, so `butcher ewe` and `look clerk` both find the body and `look tolla` does not (client-surface) |
| `shortDescription` | `body of <stem>` — for a person the **stranger's** stem (`body of a woman`, `body of a sentry`), never their name; an animal keeps its public presentation |
| `ofIdentityPath` | a person's identity path (`''` for an animal) — whose body it was, carried as an identity rather than a name; persistent |

Plus, outside the overlay: `adoptMaterialState` (the gated pour), the
loadout, the place it fell, and `transferContaminationTo` — which is what
keeps the fishing pack's outfall load on the fillet now that a dead fish
is a `Corpse` rather than a dead `Fish`.

### ⚠ The destroyed guard, and why it is first

Every guard in `dieImpl` asks the host a question, and a **destroyed Stuff
answers every question with `undefined`** rather than throwing (the inert
proxy, `api/security.ts`). So `host.isDead()` reads falsy on a body that
has already been replaced, the guard falls through, and the next line
crashes on `getConditions().find`. `if (host.isDestroyed()) return` is
therefore the first line of the transition. Harmless before this build,
because the only destructing death was a player's; now that every death
destructs, a second `die` on one body is the ordinary case.

The same reasoning puts an `isDestroyed()` re-check after **every** await
in the non-player tail: `trade-ranching`'s fox destructs a hen it has
already put in the dying window, and the window's expiry then runs `die`
on a hole.

### ⚠ And `markForRevert()` before the first await

A named animal is `Persistable`. Without a revert mark in the sync prefix,
a periodic capture could write a **dead** body into `holder_snapshots`,
and the boot-time `resetVitalsToSpeciesBaseline` backstop would stand the
destructed pet back up alive. The player path does the same thing at steps
(a) and (g) of `divideBody`; this is the one line that keeps a beast's
path honest.

### Ordering is the substance

`divideBody` is written against specific failures, each commented at its
step:

1. **stop the autosave** — or a periodic capture writes a half-drained body
   over a good snapshot;
2. **take the material slices** — draining is what destroys them;
3. **record the arc on the identity** — never a dead lifecycle on the body;
4. **drain to a clean baseline** — the avatar is *never* flipped to `dead`;
5. **mint the corpse**, hand it the gear — BEFORE the save (money-sweep
   D11): a snapshot taken while the body still carried the gear put it in the
   record as well, and every dead relog and the return stood a second copy of
   everything (coin included) back up. ⭐ **The corpse holds the purse; the
   shade does not.** Coin goes to the corpse with the rest of the gear — a
   purse in a hand is carried over; coin loose on the body, or handed to a
   corpse with no free hand, is set down beside it (and still exists once).
   The house cards the body held are unlinked here
   (`ConditionLogic.releaseHouseLinks`, money-sweep Q3), so a dead holder's
   card pays for nobody;
6. **capture** — the drained, empty body and its arc, before anything is
   destructed; the destroyed-body check follows every await;
7. **revert-and-destruct the old body** — a reverting host with a record is
   **dormant** (money-sweep D11): its contents are destroyed with it, never
   spilled into the room, and coin among them posts no write-off (the record
   holds it). A dead relog takes the same path, so logging in twice while
   dead stands up no second purse. Then, before any new one registers,
   since `PlayerApi` warns-and-returns on a taken slot and `byTemplatePath`
   throws on two live objects at one path;
8. **only now** may the shade take the slot and the sockets — and it is
   **stood up in the room before it is handed them**. `PlayerMixin.enter`
   refuses a body with no container (the spawn contract), and a shade is
   an Avatar, so a shade minted in mid-air throws straight out of the
   dying clock's expiry. Live, that surfaced as the client dropping to
   *"Disconnected — reconnecting…"* at the exact moment of death: the
   rejection took the socket down with the command, and nothing past the
   first step of the arc was reachable. The room is therefore captured at
   step (3) as **both** a durable path (`whereTemplatePath`, for a shade
   that returns at a later login) and a **live ref**, because by (8) the
   body has been destructed and there is nothing left to ask. The login
   path (`embodyForSessionImpl`) always placed its shade; this one did
   not, and no test caught it because none drove death with a live
   connection attached.

**Accepted risk:** between (3) and (8) the drained body is briefly alive at
baseline and still holds its Interactives. Per-account command
serialization makes an interleaved command unlikely and harmless (a healthy
body doing an ordinary thing). Closing it fully would need a socket-parking
step.

## The two ways to persist death

These look alike and behave oppositely, and confusing them is the defect
this build exists to close.

| | behavior |
|---|---|
| `lifecycleState: 'dead'` on a persisted **body** | a dead end. `requiresAnimate` refuses every verb, and the state is itself restored, so the next login restores it again — forever. **This was the live bricking defect.** |
| `Avatar.mortalArc` on the **identity** | always has re-embodiment as an exit. **This is the design.** |

The arc must *also* be durable: without it, logging out would mint a fresh
body and death would cost nothing.

`Avatar.reconcileMortalState` is a permanent backstop that heals a snapshot
which restores a body as dead — the *record*, not just the instance.
Nothing writes that state any more, which is exactly why it is kept: it
holds against code that has not been written yet.

## The shade

An `Avatar` subclass — the whole verb surface has to survive losing a body,
and re-deriving it as a parallel stack would start missing verbs
immediately. **Activations differ; composition does not.**

| | Avatar | ShadeAvatar |
|---|---|---|
| persistence | captures | `shouldPersist() → false` |
| `PlayerApi` slot | held | **held** |
| identity | `/platform/agent/Avatar/<id>` | same |
| material verbs | allowed | refused (`requiresEmbodied`) |
| lifecycle | `alive` | `undead` |
| attunement | a phone (an implant for a guest) | the shade species' innate `AetherMixin` |
| species | chosen at char-gen | **the shade species**, for every shade |

**`undead` is animate without being alive.** `SpeciesLogic.isAnimate`
already admits it, so a shade walks and speaks — ⚠ provided its species
resolves a kingdom. Until the idea-rows build (2026-12) the kingdom was
found by the species row's folder, and the shade row sits outside the
taxonomy folders, so a shade read as *not animate* and every
`requiresAnimate` verb (`open`, `drink`, `say`) refused it; the shade test
stamped its species under `animalia/` and hid the defect. Now the kingdom
is inherited: the shade extends Homo sapiens, whose kind states
`animalia` (race.md); `isLivingBody()` excludes
it, so it does not starve, suffocate, freeze, or die again. race.md shipped
the state unused; this is its first consumer.

**It holds the registry slot**, unlike `SandboxAvatar` — whose rationale is that
the parked field avatar keeps it. In death there is no field avatar. Every
reader of who holds a slot or who is online (channels, presence, social,
the stream) is a platform-half surface that must keep reaching a dead player, so
registration is not merely safe: it is the point.

**Attuned with no hardware.** A ghost wearing a cranial implant would be
silly. ⭐ You lose your body when you die, and every shade is ONE species
(`/nature/idea/species/shade`, the owner's ruling in aether-devices,
2026-11-18): `ConditionLogic.mintShadeFrom` overlays it, and its
`innateMixins` carry `AetherMixin`, so the shade is tuned by the same species
leg as any born-attuned species. The per-host conferral seam it used to
need (when a shade kept the dead person's species) is retired. Re-embodying
restores the body of record, species and all. It is perceptible because *being dead does not log you off* — the
aether is the internet, and a shade is still on it. It is **not** a spirit
field, and a mystical reading of it is a standing correction.

**Transient, and it goes like a body.** A shade does **not** override
`onLinkdead`: a bare drop fires `PlayerDisconnected` and the shade stays,
holding the `PlayerApi` slot, so reconnecting returns you to the *same* shade in
the *same* room. A deliberate sign-out fires `PlayerLoggedOut` and destructs it
(owner, controllers-are-io D30; [connection.md](./connection.md)).

### Logging out as a shade

Three separate mechanisms have to agree, and they do:

| you | what happens |
|---|---|
| **drop** | shade lingers, holding the registry slot |
| **reconnect** | `loadAvatarsForUser` reuses the in-world shade; `embodyForSession` sees no arc on it and passes it straight through |
| **sign out, then log in; or log in after a restart** | the shade is gone (it persists nothing); the identity's snapshot carries the arc, so `embodyForSession` mints a fresh one at the place of death (⚠ not where the ghost had walked to) |

**You are still a shade either way** — that is what makes quitting useless
as an escape from death. And there is no living body kept in reserve to
fall back into: death *destructs* the drained avatar rather than parking
it, so nothing can reconnect you into the person you used to be.

The shade is a *view*; the arc on the identity is the state.

## Function over form, made mechanical

`requiresEmbodied` is the fourth validator sibling (`requiresAnimate`,
`requiresConscious`). The verbs carrying it *are* the embodied half of what
a participant can do; everything else rides the participant and keeps
working no matter what happened to the body. A dead player still talks,
walks the commons, reads the forums and shows up in `who`.

Tagging is by **acts on matter**, not by folder: reading verbs in material
categories (`wallet`, `menu`, `spells`) stay untagged, because
a shade checking its empty pockets touches nothing. `tpa` stays untagged
too — a shade holds no travel credential, so the shipped gate already
refuses it, and a second refusal would just be a worse error message.

`embodied-tagging.test.ts` pins the inventory, so a new verb in a material
category fails until someone decides which half it belongs to.

> ⭐ **2026-10-28 → [site-conditions-slate](../slates/engine/site-conditions-slate.md) § 1** — a
> shade perceives faintly (its senses fixed at *impaired*, capped near *dim*), and nothing heals
> until re-embodiment (the owner).

### What confines a shade

Nothing bespoke. A shade is a baseline vessel with **no keys, no credential
wallet, no gear**, so the shipped `Lockable` / credential machinery keeps it
in the commons by itself. **The shade walks; it never phases.** It goes
anywhere an ordinary member of the public could walk, and nowhere else —
which needs no new access model and never touches parcels.

### ⚠⚠ "A shade cannot advance" is not shipped — it is an ABSENCE

The sentence everyone repeats about a shade is *canon, but it cannot
advance*. Half of that is a rule and half is an accident, and the
avatar-family build measured which:

- **It is canon.** A shade's deeds persist. Every ledger keys on
  `getIdentityPath()`, which a shade threads to the real player, so
  what a ghost does is written down under the person who did it —
  tagged as having happened while ghosted, not discarded. ⛔ The word
  *canon* is therefore the wrong axis name for the family; it
  separates the circle body, not this one.
- **"Cannot advance" has no mechanism.** `AdvancementMixin` holds no
  host state at all — Competence is derive-on-read and the Transcript
  is identity-keyed Documents — so there is no structural barrier to a
  shade accruing. Nothing refuses it. It simply does not come up,
  because a shade has no gear, no keys, and very little it can do.

⭐⭐ **It has to become a declared, liftable property.** Not because
the current behavior is wrong, but because of what it blocks: an
underworld content pack — a ghost doing things that matter, Orpheus —
is *by definition* a shade advancing. A hardcoded absence blocks that
pack before it is designed, and worse, blocks it invisibly: there is
nothing to grep for and nothing to lift.

⚠ Same lesson as the retired verb conferral: **the refusal must exist
in order to be lifted.** A capability a band silently lacks cannot be
granted, and cannot even tell the player it is being withheld. A
declared refusal is the progression UI.

Left as a finding rather than built here — it is a design question
(*what exactly may a ghost accrue, and who lifts it?*) and not a
rename.

## Coming back

`ConditionApi.reembody(shade, container)` is the **entire** engine
involvement, and it is content-facing: a temple, a clinic, a quest, someone
owed a favor — anything that wants to offer a way back calls it when its
own terms are satisfied.

**No route type, no terms vocabulary, no registry.** An earlier design had
all three; they were cut as a schema for content that does not exist yet.
Being a ghost is an authoring space, and a vocabulary written today would
constrain it rather than serve it. Everything a passage might charge or
restore is already expressible: banking charges, containment gives and
takes, a quest gates however it likes. The caller decides **where** (the
argument), **what you keep** (move the items), and **what it costs**.

⭐⭐⭐ **Who gets a minted identity, and what tells two bodies apart.**
A corpse is minted with `asIdentityPath` **only when the deceased had a
MINTED identity of its own** — `getIdentityPath()` is `#identityPath ??
getTemplatePath()`, so when the two are equal nothing was ever minted and
a key built from it would name a ROW the whole flock shares, meaning only
*the Nth body off the ewe row in game-second T*. A beast's corpse is
therefore an ordinary multi-instance clone of `/platform/thing/issued/Corpse`, as
cuts and logs are; nothing reads that row as a singleton.

⚠ **The mint survives where the identity is genuine**, and that case is
why this is a narrowing rather than a deletion: a player can die,
`reembody`, and die again before the first body decays, so **one avatar
owns two coexisting corpses at different states of decay** and
`<gameSecond>` names which death — recorded there by the chronicle's
`['death']` deed and the corpse's own persistent `diedAtGameSec`.

⭐⭐ **And the discrimination a PLAYER uses is presentation, not the key.**
The UX refers to a thing by keyword → the `distinguishing` form → an
ordinal, and nothing in that ladder can name a timestamp. So the decay
band is spoken: `salientFeaturesImpl` appends it, which also makes it a
targeting keyword (`butcher stale`). ⚠⚠ `getDecayStage()` had no
production reader for its whole life before this — the bands were computed
and never said. See
[presentation.md](./presentation.md) § the six forms.

**`reembody` never reads the corpse.** A body decays, can be destroyed, and
does not survive a restart, so a route that consulted one would strand
whoever came back too late — the bricking failure mode in a third costume.
Proved structurally, the same way the material slices prove their own
absence.

### What healing happens, and when

**At death, not at revival.** `divideBody` drains the body to baseline —
every vital to its species baseline, every condition cleared, the cause
nulled — and *then* captures. So the snapshot is already a clean body and
`reembody` simply materializes it. There is no healing step at the far end
because there is nothing left to heal.

That ordering is not incidental. **Revival must clear the lethal state**,
or the next reconcile re-opens the dying window and kills you again — an
infinite death loop. Coming back "in the condition you left in" can never
be literal; some healing is load-bearing, not generous.

### Diminishment, and why the floor has to hurt

A free revival at full strength would make **every** resurrection service
in the world strictly worse than doing nothing. There would be no market
for coming back, because nobody can beat free-and-perfect.

So the cost lives in the **floor route**, not in the transition:

- ⛔ *(a defect against intent — see § What healing happens, and when)* `reembody` hands back a clean body and takes no position on what dying
  should cost — that is the caller's business, which is exactly what lets
  a temple or a clinic offer a better return;
- the `passage` verb, being the cheap way, sets the biological reserves
  (satiation, hydration, endurance) to `RECOVERY_RESERVE_LEVEL` (40%) and
  leaves a `recovering` affliction. It clears itself as metabolism
  refills, so nobody has to build a cure for it.

  ⭐ **A level, never a deduction** (underwater browser walk, 2026-10-20).
  The returned body carries the dead one's reserves, and the floor used
  to subtract 60 from them: a diver who had never drunk came back near
  zero, collapsed, and died of thirst a minute later. The same pass found
  that metabolism, reconciling on read, had already stamped `collapse` on
  the empty reserves before the floor set them, so the floor also
  relieves the floor-effects its level lifts (collapse, starvation,
  dehydration).

Two properties the diminishment must keep, and a service's must too:

- **Unpleasant, never dangerous.** Reserves only, never a vital sign —
  anything that could carry a body back across a lethal threshold would
  re-open the death loop through a side door.
- **Legible.** A player has to feel it, or a service has nothing to
  advertise against.

  Legibility was a *claim* until the end-to-end pass, and the pass found
  it false: `assess` rendered only the band, the dying readout and trauma
  **wounds**, so a freshly re-embodied body read exactly `You look
  unhurt.` The price of dying was invisible to the person who had just
  paid it, and there was nothing for a temple to undercut. `assess` now
  carries an **affliction readout** — signs, not names, on the same
  competence rule as the dying block: an untrained looker sees `unsteady`,
  a competent medic names the condition. (`AssessController`.)

  It degrades on purpose. `observableSigns` and the real name come off the
  authored `Condition` Idea.

  > **⚠ HISTORICAL — closed by `ConditionCatalogue`.** This paragraph used
  > to say "no Condition Idea is live at any path today," which was true
  > when written and is not any more: the condition roster is
  > `ConditionApi`'s declared `needs`, stood at boot (load-on-use W10), so
  > `ConditionApi.conditions().need` resolves `recovering` (and every
  > other condition) by the time anyone can be hurt. See vitals.md
  > § Conditions for the full account — the degrade-to-the-path-leaf
  > fallback is gone; a cold read is loud.

The competitive axis is therefore *how little you are diminished*, and it
needs no engine work: content calls `reembody`, gets the body back, and
applies less than the floor does — or nothing, or a boon.

### The floor

`passage` — zero arguments, always available, afforded only by being
incorporeal. It exists so a player can never be stranded because the
content that would have brought them back does not exist, is unreachable,
or was deleted. Content is free to be better than it.

**There is no wake point.** You come back where you are standing: the
shade walked somewhere, and that is where it takes a body. `reembody` has
no destination argument at all, and nothing is relocated.

⭐ **Except never in the water** (underwater browser walk). A drowned
diver's shade stands on the bed where they died; a body taken there has no
breath in it and drowns again — a loop. `passage` refuses while the shade
is immersed (*"Get out first"*); a shade swims up and climbs out like
anybody.

**The death is told.** The shade's first line says you are dead, where
your body is, and that `passage` takes you back; a death nobody dealt (the
environmental row) also tells the room that the body goes still. Until the
underwater walk a death was silent — the next thing two drowned divers saw
was "Welcome back".

That is a deliberate retreat from an earlier shape that woke you at
`defaultStartLocation`. Two things were wrong with it. A global default
start is not where any *particular* player belongs — that lives in their
own player data — and more to the point, there was no reason to move
anybody: a shade that wants to return somewhere in particular can walk
there first, exactly as a living person would. Content offering a passage
on its own terms walks you to its temple, or moves the body it gets back;
the engine decides where nobody ends up.

## Inside a circle

A vessel's death is real in the holodeck and discarded with it — the point
of a holodeck, and what lets an author test a lethal trap on themselves.
The body leaves a **circle-scoped corpse** and the player is **ejected** to
the field body that was parked all along. No shade, no arc, no snapshot:
minting a real body from inside a circle is the boundary the sandbox exists
to hold.

The discriminator is the receiver's circle stamp, not `instanceof
SandboxAvatar`. `SandboxApi.respawnWireBody` was deleted — no production caller,
and its behavior is now wrong.

If the **field** body dies while its player is parked in a circle, exit
composes with no extra plumbing: a parked avatar still reads as connected,
so the split ran normally and put a shade in the registry slot. The player
exits as a shade.

### Circle-marked rows convict nobody

A hole this build inherited rather than created, but made matter. The PM
policy table classifies `accountability_events` **PASS(mark)**: a row
written from circle context persists carrying `circleScope`, and readers
"may lens the mark". Nothing did. So anyone who could open a circle could
stage a killing and mint a real crime row against a real identity.

Fixed in the **consumer**: `deriveBlame` ignores circle-marked rows.
Derive-on-read re-legislates every row ever written without rewriting one.
The writes still ride the policy table rather than any bespoke suppression
— the table is the sandbox's contract. Chronicle keeps its marked deed,
because "you died in a holodeck" is a true thing about you.

`circleScope` is now **declared** on the event, because
`Document.fromDocument` only reads declared fields: the mark was being
written and silently dropped on the way back.

## What survives a new body

Almost everything, with no carrying mechanism at all — the durable ledgers
key on `getIdentityPath()`, not the object: `ChronicleLogic`, `TraitLogic`,
`BeliefStoreLogic`, `AdvancementLogic`, `RenownLogic`, `AccessRegistry`. So
chronicle, transcript/competence, traits, beliefs, renown, authority, bank
accounts, chattel and parcel titles all come back with you. ⭐ A shade has them
meanwhile: it knows whom the person knew, and learns for them
([belief.md](./belief.md) § Persistence).

> ⛔⛔ **DEFECT AGAINST THE DESIGN INTENT (owner, 2026-10-28).** Resetting *vitals and wounds*
> makes death the cheapest healer in the game: a player with a broken leg or a torn organ is cured
> faster by dying than by any doctor. The owner: *"if death heals you that is absolutely not how
> it's supposed to work … it's supposed to be completely variable, with a whole economy around how
> effective re-embodying is. … Death is not cheap."* The paragraph below describes what ships, not
> what is intended; the vessel's quality is the open design →
> [mortal-vessel-slate](../slates/engine/mortal-vessel-slate.md) § *The vessel is not clean*.

Lost by design — this is the stake, not a leak: **gear and coin** (to the
corpse — exactly the value carried exists afterwards, on the corpse),
**vitals and wounds** (reset — that *is* rebirth), **location,
engagements, posture, combat state**.

## Reading lifecycle state

Three predicates, and picking the wrong one has bitten twice:

- `isAlive()` — exactly `'alive'`.
- `isDead()` — exactly `'dead'`.
- **`isLivingBody()`** — what every survival driver actually wants. Neither
  `!isDead()` (misses `undead`, so a shade starves and freezes) nor
  `isAlive()` (`lifecycleState` defaults to `''`, so an unhydrated body
  would have metabolism silently switched off — this regressed 34 tests
  when tried).

Metabolism had **no** lifecycle guard at all before this build, so corpses
went on metabolizing.

## Files

```
lib/mortality/MortalArc.ts     the durable arc + decay vocabulary
lib/mortality/Postmortem.ts    the corpse clock + canEvict terminus
lib/mortality/Incorporeal.ts   the capability lever (prison reuses it)
lib/mortality/ShadeAvatar.ts         the between-bodies vessel
lib/command/validators/requiresEmbodied.ts
cmd/charactergen/passage.yaml + platform/idea/cmd/charactergen/PassageController.ts
```

`ConditionApi` grew `die` / `embodyForSession` / `reembody`; `VitalsMixin`
grew the dying clock, the material fork slices and `adoptMaterialState`.

## Deferred

- **The underworld.** A `perceptualPlane` axis was built here and then
  **cut**, and the reasoning is worth keeping. It could not do the job it
  was justified by: `Location` does not compose `ConcealableMixin`, so a
  *place* could not be tagged at all — and traversal is gated by
  `Exit.canTraverse()`, not by perception, so a tagged exit was invisible
  rather than impassable. A living player who guessed the exit name walked
  into "the underworld" and stood there seeing nothing.

  What an underworld actually needs is a **traversal gate on
  incorporeality** — rooms are ordinary content, and once the door is
  gated nothing inside needs a plane. That is a smaller primitive, and it
  should be built against a real quest's requirements rather than guessed
  at.

  If the ghost-in-the-tavern beat is wanted later, **concealment already
  abstracts it**: a band only an incorporeal viewer clears rides the
  shipped per-viewer detection face. One system, one mental model for
  players, and no second invisibility axis for authors to track — which
  was the real cost of the cut feature.
- **The re-embodiment service** — decided as lore, unbuilt: contested
  metaphysics, two competing vendors (temple and clinic), coverage as the
  hook. See [mortal-vessel-slate § Absorbed from mortality-slate — The
  re-embodiment service](../slates/engine/mortal-vessel-slate.md). The
  seam it needs is already open: `reembody` returns the body, so a service
  applies its own terms to it.
- ⚠ **The recuperation model — RESOLVED, not deferred.** This bullet used
  to say what diminishment should *be* was undesigned. It is designed and
  shipped: a temporary, fading, across-the-board competence-band
  suppression (`expressionSuppression()`), never a Transcript rewrite. See
  § *The recuperation model* at the top of this doc. Still open: a
  *better* diminishment for a paid service to sell beyond the one
  `recovering`-at-a-later-stage lever already shown there (a wound that
  heals over time, a diminished vessel, a patron's mark) — and the dial
  (`RECOVERY_RESERVE_LEVEL`) remains a placeholder, not a balance decision.
- **The in-circle death arc** — a circle death ejects, so the full arc
  cannot be rehearsed in a holodeck.
- **Corpse custody** (a titled body), **remains** after terminal decay, and
  the coroner economy —
  [end-of-life-slate](../slates/society/end-of-life-slate.md) owns all
  three (since 2026-09-10).
- **Declarative reference lifetimes** —
  [reference-lifetime-slate](../slates/tech-debt/reference-lifetime-slate.md),
  surfaced by this build. `MortalArc` holds **no handle to the corpse**:
  it was redundant (a corpse is laid at the body's own container, so
  "beside your corpse" and "where you fell" are the same room) and
  unreadable when read (a corpse is runtime-only, so a handle could never
  resolve after the restart the field exists to survive). Every field in
  the arc is a durable scalar; nothing in it can be stale by the time it
  is read.
- ⚠ **Corrected — no longer true.** This used to read "the readability
  curve ships; nothing consumes it yet." The `trade-medicine` pack's
  `analyze postmortem` is now that consumer — see § *Forensic
  examination* below.

## ⭐⭐ Forensic examination — `analyze postmortem`

The consequence build (MR!254) shipped the readability curve's first
reader: `analyze postmortem <body>` (`trade-medicine` pack,
`AnalyzePostmortemController`), gated to a dead `PostmortemMixin` +
`Vitals` host.

⭐⭐ **The cause is inferred from the wounds, never read off the stamp.**
The body knows its own `causeOfDeath`; an examiner does not, and handing
that over would make forensics a lookup. The controller shows
`ceil(readability × wounds)` of the trauma list, worst first, and
*infers* a cause from what's visible — the same evidence-vs-answer-key
gap mortality.md's design always intended: the reading can be wrong, and
gets worse as `getForensicReadability()` falls with decay stage
(`fresh 1 · stale 0.6 · decomposed 0.25 · spent 0`). Difficulty is
`1 − readability`, a measurement of the world, not a tag. Competence
gates *what* the examiner can additionally say (the mechanism family at
`competent`, the inferred cause at `proficient`, time-since-death at
`expert`) — the same "competence buys information, not outcomes" rule
stabilization uses. A graded `forensics` `ActSignature` credits the
attempt (`forensics` Discipline, `specializes: [medicine]`).

`analyze patient` (the live diagnostic half, unranked candidates) ships
alongside it in the same pack but belongs to harm.md's medic vertical,
not here.

## A corpse's own identity (2026-09) — #40 unblocked

`mintCorpseFrom` cloned the authored template and stamped **no
identity**, so every corpse in the world shared one
(`/platform/thing/issued/Corpse`). Per-instance facts survived as hydrated
*fields*, which is exactly why nothing looked broken — but two bodies in
a room were **one object** to every identity-keyed ledger: to the
chronicle, to belief, to chattel, to anything that asks *whose is this*.
A necropolis that cannot tell two bodies apart is not a necropolis.

The scheme is `CirculationWarren`'s — a root plus a derived key:
`${corpseRoot}/${deceased}/${diedAtGameSec}`, the deceased's leading
slash dropped so the two compose into segments. ⚠ It has to survive two
things, and the second is the one that catches people:

- **`reembody`** — one person can leave several corpses over a life, so
  the deceased's key alone is not enough; the **moment** is the second
  half;
- **a shared deceased key** — an `Extra` keeps its own identity, so two
  dead sentries genuinely share the first half. Different seconds
  separate them; the same second falls through to an **ordinal**.

⚠ The ordinal asks the **registry** whether the key is taken, which is
what makes it survive a reboot as well as a battle — and is why a test's
corpse stand-in must **stamp** the identity rather than swallow it. A
mock that only records the path tests the wrong branch: the ordinal never
fires, two corpses look distinct in the test, and they collide in the
world.

⚠⚠ **`ConditionApi.die` also used to RETURN before the ledger write on
the circle path**, so an in-circle death wrote no accountability row at
all. The append is hoisted above the circle branch — see
[accountability.md](./accountability.md).

## ⭐ The corpse names its dead per viewer (client-surface, 2026-10-31)

A person's name is **per viewer** — it lives in the belief store, not on
the body — so a corpse minted with the name in its short description and
its keywords told every passer-by who had died, and `look tolla` found
the body of a woman they had never met (#105).

`mintCorpseFrom` now stamps three things instead:

- `shortDescription: body of <ofStem>`, where `ofStem` is the dead as a
  **stranger** names them — `presentationPhrase('stranger')` for a
  persona, the plain presentation for an animal (an animal's name, if it
  had one, is public — `Mouse` to the whole street);
- `ofIdentityPath`: the person's `getIdentityPath()`, persistent;
- keywords without the dead's name words (the tokens of `getName()` and
  `getFullName()`).

`Corpse.describeFor(viewer, form)` tells the name to whoever knew them:
when the viewer is a `BeliefStore` with `knownNameOf(ofIdentityPath)`,
the body reads *the body of Tolla*. ⚠ Only where the base answer is the
plain stranger presentation — every gate the base applies (sight, a
label someone wrote) still wins, so a body you cannot see is still
*something* and a labeled one still reads its label.

## History

Built 2026-07-31 in eight waves. Two decisions reversed during the build,
both recorded above: the shade **is** registered with `PlayerApi` (the
requirements said never, copied from `SandboxAvatar` without its rationale), and
the survival guards read `isLivingBody()` rather than the `!isAlive()` the
plan specified. Three latent defects were found and fixed along the way —
metabolism's missing lifecycle guard, `Avatar.shouldPersist` not chaining
to `super` (which made `markForRevert` dead), and three drivers sharing an
`applyDeath` method name so the outermost shadowed the other two.

## River build (2026-10-21)

A corpse sinks fresh and **floats again** once decomposed
(`Postmortem.buoyantNow()` — true only at the `decomposed` stage); a water
place's `sinks` reads it, and a river's drift fetches the floating body up on
the next bar. See [river.md](./river.md).

## Client surface (2026-10-31)

A corpse carries `ofIdentityPath` and a stranger's stem, drops the dead's
name words from its keywords, and names its dead per viewer through
`Corpse.describeFor` — see § *The corpse names its dead per viewer*.
`docs/plans/client-surface-plan.md` (W0, B5) until it is retired at the
sweep.

## History — the neglect backstop retired (cast-in-winter W9, 2026-11-29)

`Vitals.diesOfNeglect` (true only for a body somebody answered for) gated
the four neglect deaths — hypothermia, hyperthermia, starvation and
dehydration — so the world's cast and its strays shivered and starved and
never died. It is deleted, with its three call-site conditions: since
cast-in-winter the cast is kept alive by the world (a heat budget, the
places a hand may use and the towns' commons, `fends`), not by a rule. A body
nobody is playing that dies of neglect is reported once on its row's
`content-error` channel (`errors`), naming the place (D16), and that is how
the next gap in a post's supply is found.

## The shade's mind (mind build, 2026-12)

The shade carries the person's equanimity ([mind.md](./mind.md)): `mintShadeFrom`'s fork brings it in; the shade
hands it back to the stored body on each change of word and at `onDestruct` (its first `onDestruct` since the reaping
moved to the family), and `reembodyImpl` applies it in memory before its save. With no body, the shade's meter
recovers on its own, unthrottled. A death is a shock to every mind in the place that PERCEIVES it when the dead was a
person, and to whoever the dead was close to (the animal that chose them, or high regard) either way; the killer takes
a fright.

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Persisting death as a dead lifecycle on a player body
> **ap** · reach `local:mortality` · guard `judgment` · caught `after-merge` · live
> **Rule:** Don't let lifecycleState 'dead' persist on a body a player re-enters — record death on the identity (Avatar.mortalArc).

**Don't.** Never let `lifecycleState: 'dead'` round-trip through
`holder_snapshots` for a body a player re-enters.

**Why.** `lifecycleState` is a declared persistent field on
`OrganismMixin`, so it captures and materializes like any other. A restored
dead body cannot act — `requiresAnimate` refuses every verb — and the dead
state is itself what gets restored, so the next login restores it again,
forever. This was a live defect: a player who died was permanently bricked.

**Instead.** Record the death on the **identity**, as `Avatar.mortalArc`.
The two look alike and behave oppositely: arc position always has
re-embodiment as an exit; a dead lifecycle on a body is a dead end. It must
still be durable — without it, logging out would mint a fresh body and
death would cost nothing.

Non-player organisms are unaffected: a dead plant or beast legitimately
persists as dead, because nothing is waiting to re-enter it.

### `!isDead()` or `isAlive()` where you mean "is this a living body?"
> **ap** · reach `local:mortality` · guard `judgment` · caught `drive` · live
> **Rule:** Don't gate living processes on !isDead() or isAlive() — use isLivingBody(), which handles undead and unhydrated state.

**Don't.** Both spellings are wrong for a survival driver, and each has
already caused a real defect.

```ts
if (host.getLifecycleState() === 'dead') return;   // misses `undead`
if (!host.isAlive()) return;                       // catches unhydrated ''
```

**Why.** `undead` is animate *without* being alive — it is the shade's
state — so `!isDead()` lets a bodiless self starve, suffocate, freeze and
die a second time. And `lifecycleState` defaults to the **empty string**,
so `isAlive()` reads `false` for any body whose state was never hydrated:
switching metabolism off for fixtures and partially-constructed clones
alike (this regressed 34 tests when tried).

**Instead.** `Organism.isLivingBody()` — everything runs living processes
except the two states that explicitly mean it does not.

```ts
if (!host.isLivingBody()) return;
```

The reading predicates (`getConditionBand`, `getConsciousness`) are the
exception: they legitimately ask "is this a corpse", and `=== 'dead'` is
correct there. See [mortality.md](./mortality.md) § *Reading
lifecycle state*.

### A `mergeSlice_` for a material fork slice
> **ap** · reach `local:mortality` · guard `judgment` · caught `suite` · live
> **Rule:** Don't add a mergeSlice_ for a material fork slice (Vitals, Trauma...) — material state reaches a body only via gated adoptMaterialState.

**Don't.** Never add `mergeSlice_Vitals`, `mergeSlice_Trauma`,
`mergeSlice_CauseOfDeath` or `mergeSlice_Anatomy` — nor a `mergeSlice_` for
anything added to `MATERIAL_FORK_SLICES` — to any host.

**Why.** `ForkableMixin.applyForkedState` applies a slice by calling
`mergeSlice_<Name>` **on the target**. Material body-state traveling that
route would need such a method on every `VitalsMixin` host, corpse and
living body alike — and that method is the "trusted mixin escape" the fork
protocol explicitly forbids. One call and a corpse walks again.

Today the guarantee is structural rather than procedural:
`forkRuntimeState(corpse, freshBody)` is a **no-op because there is no
applier to find**. Nobody has to remember a rule; there is nothing to call.
Adding one `mergeSlice_` silently converts a protocol guarantee into a
policy someone has to enforce.

**Instead.** Material state reaches a body through
`Vitals.adoptMaterialState(slices)`, which is gated
(`FromTemplate('/platform/idea/api/condition')`) so only the death choreography can
call it, and deliberately **not** named `mergeSlice_` so it stays off the
protocol.

Pinned by `lib/persistence/__tests__/material-slices.no-merge.test.ts`,
which walks the prototype chains and fails on any addition. See
[mortality.md](./mortality.md).
