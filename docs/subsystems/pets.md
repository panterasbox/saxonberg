# Pets — an animal kept for itself

The kept-animal substrate: a stray on a lane that a player can come to care
about, and the moment it stops being *a* cat and becomes *your* cat. This
doc is the source of truth for `lib/creature/KeptAnimal.ts`,
`lib/husbandry/{Bonded,Feeder,OfferEngagement}.ts`, the three kernel
brains `lib/behavior/{follows,feeds,homes}.ts`, and the five verbs. Built
2026-09-15 → 09-17 (MR !257); the plan is retired, its decisions live here.

**Read first:** [ranching.md](./ranching.md) (the animal economy this
sits beside — three roles, not three classes), [belief.md](./belief.md)
(regard; per-viewer memory), [residency.md](./residency.md) (the pin —
what loads a pet), [persistence.md](./persistence.md) (a kept animal is a
body that keeps its own record). ⭐ The lens pass that shaped the last round:
[design-lenses.md](../design-lenses.md) — *owning a pet is about its needs,
not the owner's*, and that is a choice the sim must force, not a sentence.

---

## The shape of it

**A `KeptAnimal` is a rung, not a kind.** One kernel class the cat, the
collie (`WorkingAnimal = HandledMixin(KeptAnimal)` in trade-ranching) and
the canary all clone from. What separates it from the body it
extends is not biology but that somebody could come to care about *this
particular one*, and the world is willing to remember which one it was.
Kernel, not a pack: its three composers have no common pack ancestor.

⭐ **It stands on `lib/creature/Actor` since the base-class narrowing
(2026-09-30)** — *a body that acts* — and it was the rung's **third
consumer**, which is the promotion threshold this project uses. It had
been composing three of `Actor`'s five by hand (`Engaged`, `Mobile`,
`Sensor`, each with its own comment about why a pet needs it) while
`Character` composed the same three for people; two composition sites of
one set is the shape that says the host is a level up.

⭐⭐ **The cat gained `Combatant` and `Perception` in the move, and that
corrected an asymmetry rather than promoting anything.**
`AttackController` gates its target on `Vitals && Engaged`, so a pet
could always be ATTACKED — what it lacked was the half that answers. A
cat that can fight back is the honest reading of an animal you can
corner. ⚠ It still composes no `Vocal`, `Soul`, `Persona`, `Employed`,
`Caster` or `CommandGiver`: a pet is not a person, which is the whole
objection to building it on `Character`, and a test asserts the absence
as a pair with the gain.

The stack, outer → inner (and ⚠ the order is load-bearing — see
*PostRegistration is innermost*):

```
Persistable   once kept (it chose somebody) it keeps itself — a body
  Behaved     it decides things: follows · feeds · homes
    Bonded    the bond, the home, the verbs           ⟵ the point
      Status  legible attention
      BeliefStore  its opinion of you — the bond's first factor
      Handling     how tractable it is — the second       ⟵ SIBLINGS
        Engaged · Mobile · Sensor · Named · Creature
```

`BeliefStore` and `Handling` are composed side by side, never nested:
`BondedMixin` narrows to both with `MixinApi` rather than demanding them,
so a host that forgets one degrades to "no bond".

**A second companion species is two rows and no code**: an agent row
naming `/platform/agent/KeptAnimal` with `handling:` and three brains,
and a species row carrying the dials.

**Why the bond composes per class, not on `Creature`.** The build
considered moving `BeliefStoreMixin` down to `Creature` so no author's
tameable animal could fail silent, and rejected it twice over: the studio
is mixin-aware (`describeClass` / `listMixins` / `scaffoldClass`), so an
author is not blind at the moment of the mistake; and universal
composition makes the capability **unfalsifiable** — no row can be *wrong*
about it, so no gate can check it. *Can it be won over* has three answers
and the middle one is content: **true** (composes it, species says
winnable) · **false** (composes it, species says no — the dragon, the
magic-taming case) · **null** (does not compose it; the question does not
apply). Composing it everywhere collapses `false` into `true`-with-a-zero
and destroys `null`. So it composes where the concept is true, on the
codebase's own idiom (`Livestock`+`Producing`, `WorkingAnimal`+`Handled`),
and `lint:kept-animals` is what makes the three states safe. Making a pet
a `Character` instead was also rejected: that stack drags in `Caster`,
`Vocal` and `Employed` — a sheepdog that casts, speaks and holds a job.

⭐ **A kept animal can also carry a mark.** `BrandedMixin` composes on
`KeptAnimal` (whose class body answers `pinsResidency`), so a pet, a canary, a `WorkingAnimal` and a
fishmonger's tank fish can all be branded — whose herd this is, resolved
when it is read. It reached this rung in the base-class narrowing build,
from `Creature`, where it had been marking every player character too.
See [corpo.md](./corpo.md) for the mark and
[ranching.md](./ranching.md) for why the host moved.

## The bond — not a new number

`bond = regard/100 × handling`, and only affection counts (regard ≤ 0 is
*no* bond, never a negative one). Two things that already shipped,
multiplied — and the **asymmetry** is the design: regard never decays,
handling decays to a species floor (`Handling.ts`, ~a game month per
band). An animal you abandoned and came back to has not forgotten you and
is *harder to work with*. **It becomes difficult, not feral.**

The two factors are earned differently, and that is the whole feeding
design (below): proximity and routine buy tractability; only a hand buys
affection. *The floor stays delegable and the bond does not* — a friend
who keeps the bowl filled while you are away keeps your cat alive and
approachable and wins none of it.

Constants (`Bonded.ts`): `TOUCH_BAND = 'wary'` · `FOLLOW_BOND = 0.5` ·
`NAME_BOND = 0.6` · `PET_REGARD = 6` · `HAND_FEED_REGARD = 10` ·
`ILL_FROM_HAND_REGARD = −25` · `HOME_DAYS = 3` · `SURPLUS_SATIATION = 70`
· `HUNGRY_SATIATION = 40` · `TRUSTED_REGARD = 10` · `APPROACH_MS = 6000`
· `BORN_HUNGRY_SATIATION = 30` · `TRAIL_LENGTH = 16`.

## Species carries the dials

On `Species` (species-and-names): `handlingRange {floor, ceiling}`
(what handling can reach — a cat's ceiling is 0.9, a canary's 0.8),
`biddability` (0–1, **nullable** — a species that declares none is *not
askable at all*, not "average"; a cat's is 0.1, a collie's 0.9), and
`feedingStyle` over `hand · ground · graze · bowl · trough · hopper`
(`setFeedingStyle` throws on an unknown rung). `FeederKind` on a vessel
is `bowl | trough | hopper`; `FeederMixin` carries `feederKind`,
`offerings()` and `lastFilledBy`, and the shipped vessels are the saucer,
the trough and the hopper.

`lint:kept-animals` gates the triangle in three directions: a dial the
kernel cannot read; a bonded species with no biddability; a vessel rung
no row provides. It follows a pack's `const Base = Mixin(X)` and
`@saxonberg/server/mud/…` specifiers.

⚠ **The species must be warm.** `getSpecies()` is a live-only lookup and
`requiresAnimate` warms the *actor's* species, never the animal's — so an
unwarmed dial reads ABSENT, and absent means *not in this conversation*:
a refusal shape indistinguishable from a correct one. Every dial read as
absent live while every refusal-shaped test passed anyway, until `offer`
answering `no-hand-rung` to a cat was found by driving.

⭐ **The warm is the READER's, since 2026-10-01.** It sat on
`Bonded.onCreate` for one build; warming a shared reference row somebody
else authored is not hydration (nothing is remembered about this
instance, there is no capture side, and `preloadAnatomy` already had nine
callers doing it beside the reads that need it). `offer`, `call`, `stay`,
`pet` and the deliberation beat each warm what they are about to read.

⚠⚠ **The brains could not warm themselves, and that is why the BEAT
does it.** `urgency()` is synchronous for most brains and is what decides
whether `act` runs at all: an unwarmed `feedsBy('ground')` answers false
→ `urgency` returns `idle` → `act` is never called → the warm `act` would
have done never happens. *A read path cannot fault in the thing it gates
itself on.* `Behaved._deliberate` warms once per beat, before any brain
is asked anything.

## Feeding is a ladder, and the rungs are a species fact

| rung | what happens | credits |
|---|---|---|
| **ground / bowl** | food left where it can reach it after you step back; `feeds` eats it on cadence | `handle(FEED_HANDLING_QUALITY = 0.25)`, **no regard** |
| **hand** | `offer` — it takes it from your hand | `handle(0.5)` + regard, **paced by need** |

**Need paces the bond.** A hand-feed's regard is `HAND_FEED_REGARD ×
deficit`, deficit read *before* the meal lands: a starving animal gives
the whole of it, one nearly full gives almost nothing, one at surplus
refuses. Affection cannot be farmed faster than the animal gets hungry —
the relationship runs at *its* pace. Being made ill (a contaminated meal
from your hand, `ILL_FROM_HAND_REGARD`) is not hunger-weighted.

**`wouldEat(food)` — four refusals, one sentence.** `not-edible` ·
`not-hungry` (satiation ≥ 70) · `turned` (freshness band) · `sensed-bad`
(pathogen load over the species' nose threshold — keen 0.1 · normal 0.35 ·
dull never). ⚠⚠ Every refusal renders identically: *"sniffs at it and
turns away."* An animal that told you why would be a contamination
detector you can read off. The reason is for the code, never the prose.

## ⭐⭐ The offer is a moment — the animal decides

`offer <food> to <animal>` is *the give that can be refused* (a person answers for themself:
[metabolism.md](./metabolism.md) § A meal). After the
food itself is judged, the animal answers on one of three rungs —
`Bonded.offerRung(person)`, deterministic from its handling band and its
regard for **this** person (each can stand in for the other one rung):

| rung | when | what happens |
|---|---|---|
| `hand` | steady+ · or wary and it knows you (`TRUSTED_REGARD`) | takes it now |
| `approach` | wary and a stranger · or flighty and it knows you | ⭐ **the taming scene**: `OfferEngagement` holds your `hands` for `APPROACH_MS`; keep still and it comes and takes it (a hand-feed); step out, give the food away or `cancel` and *"it does not come"* |
| `after-you-go` | wild · or a species with no `hand` rung · or somebody who made it ill | the food is set down; the brain decides later |

⚠ A wild animal never comes close enough to sniff, so the set-down rung
runs *before* the food refusal. Lazy revalidation, like every v1 activity:
the beat checks same room · food still in hand · still willing at
completion, and every way of it not working out reads the same.

No reptilian brain: the appraisal is the same shape as `wouldComply` — a
threshold over measured state, closed outcomes, and a player learns the
animal by watching it decide.

## The animal acts — three kernel brains

All three are `cadence:` / `departure` brains in `lib/behavior/`,
authored per row (`behaviors:`), and ⚠ a brain reads the animal's state
through `Bonded`, never a number the player could see.

- **`feeds`** (cadence 60s). Eats from a feeder of its rung or, for a
  ground-feeder, loose food. **It steps back**: below `steady` it eats
  only when every person in the room is one it knows
  (`feelsSafeToEatAmong`) — *"it waits until you step back"* is a
  mechanism, and the loop it promises (set it down, walk away, come back,
  it is gone) exists. **It asks**: hungry (`isHungry`), nothing it can get
  at, somebody here → it goes to whoever is present — the one it likes
  best if several, a stranger if that is who there is — and says so once
  on the transition; `look` reads *"It is at your feet, looking up at
  you."* It never begs while food it is only waiting on lies there.
  ⚠⚠ **The guard:** with nothing to eat and nobody owning it, the beat
  returns *before touching metabolism* — a hunger read reconciles, and an
  unstamped stray would starve in an afternoon of uptime. So only a
  stamped animal asks; the lane's stray does not beg because, by the same
  guard, it does not get hungry. Food from a **bowl** also credits
  `creditHomeCandidate` — home moves where it is fed, over `HOME_DAYS`
  distinct game days.
- **`follows`** (`departure`). Goes after a person it is bonded to
  (`FOLLOW_BOND`) when they leave; balks at an armed `Hazard` with a
  cause-free line; `waiting` holds it. Following someone home once is the
  naming gate.
- **`homes`** (cadence 90s). Steps toward the earliest reachable of
  `[home, ...trail]`. ⭐ Memory, not navigation: `rememberPlace` keeps a
  trail of `TRAIL_LENGTH` places, rewinds on revisit, clears at home. An
  animal carried somewhere it has never been genuinely **cannot get
  back, and nothing announces it** — the BFS this replaced made *lost*
  impossible. Pathfinding for every consumer is
  [pathfinding-slate](../slates/builds/pathfinding-slate.md).

**Born hungry.** `reserves` is engine-written, so a row cannot say a
stray is thin because it is hungry; `Bonded.onCreate` seeds an
**unkept** animal at `BORN_HUNGRY_SATIATION`. A kept one restores its own
reserves from its record over this.

## A pet asleep (organism-sleep, 2026-12)

A pet sleeps as every body whose species sleeps does
([sleep.md § The rule](sleep.md)): on its kind's rhythm (the cat is
crepuscular and naps through the day in bouts of an hour and a half,
fourteen hours in all; the dog sleeps by night), by its **body's** rule
rather than any brain, and while it sleeps its brains are silent — it
neither follows, nor begs, nor walks home. It beds down in its kind's
**cover** if some is in its own place: a fixture whose keyword its
species' `cover` names (the cat's `[basket, straw]`, the dog's `[straw,
basket]`; the farm's `straw-bedding`), else on the ground where it stands.

- **What wakes it.** A cat and a dog are **light** sleepers: someone
  coming into its place at a walk or a run wakes it, a `sneak` does not; a
  shout, `wake <pet>`, harm and **its own name said aloud** do
  (`Vitals.rouse`, the name rule the person's sensor used to hold, now the
  body's — so a named pet answers to it as a person does).
- **Its attention lapses.** Falling asleep of itself (by its rule or its
  placement) clears the status its work set — an old collie asleep no
  longer reads *"Now: watching the stock"*.
- **What its keeper sees.** `look` reads *asleep on the straw*; `assess`
  on a pet gives its tiredness in the BODY row's words (*"Mouse is
  drowsy."*), and nothing when it is rested.
- ⚠⚠ **The guard holds.** The sleep stock keeps its own clock off the
  metabolism and is read from the stored reserve, never through
  `getReserve` (which reconciles the metabolism): a stray that sleeps a day
  is not one hour hungrier for it.

## The verbs — afforded by the animal

`pet · call · stay · name · offer` (`social/` and `inventory/`), conferred
by **`BondedMixin.commandContributions.peers`** — a static on the mixin,
so `KeptAnimal` and `WorkingAnimal` both afford them and neither shadows
the other. ⚠ A row's `commandContributions:` is dead silently.

- **`pet`** — refuses below `TOUCH_BAND` (*it moves off*), names no
  threshold and no number; `PET_REGARD` when it allows it.
- **`call [name]`** — ⭐ an **acoustic emission** (`Scene.toAudible` +
  `AudienceGather.gather`, `CALL_DB = 85`): no target; whatever hears you
  decides. `answersTo()` matches name or keyword; `wouldComply` is a
  threshold on `bond` against `biddability`, so a cat never comes however
  devoted and a collie comes once well bonded; a busy animal *"is X, and
  does not come"*. The refusal never reads as a shortfall.
- **`stay`** — a **gesture**: it needs the animal to see *you*
  (`PerceptionApi.perceives(animal, actor)`), so in the dark you can know
  where your dog is and have no way to signal it. Freed from `combat`'s
  `intervene` alias.
- **`name <animal> <name>`** — the name and the title in one act:
  `setName` (public to everybody — an animal's name is not a person's)
  and `stampChattel`. ⭐ The name is public; its **kind** is not (species
  build, G1): a stranger reads a named lambret as *Pilot, something like a
  cat* — the name, and the kind at the rung of the tree that viewer can tell
  it to — until told (`point pilot`) or until they can read its marks
  ([race.md](./race.md) § *A creature is named to the rung you can tell*) (title and chain of title). ⭐ **Naming confers no persistence**
  (persistence-model D8, 2026-11-24): the animal already keeps itself if
  it is kept (below), and the name is captured with it. Two gates, one sentence: bond ≥ `NAME_BOND` and *it has
  followed you home at least once* — *"It has not chosen you."* Witnessed
  by everything that can perceive it (the `introduce` shape), which is the
  second route home. A connected player's name may not be taken.
- **`offer <food> to <animal>`** — above.

**A stray is free.** Real, present, interactable, and the world keeps no
record whatsoever; its regard for you lives until the restart. That is
the feature.

## Persistence — a kept animal is a body that keeps itself

⭐⭐ **Kept is the bond's own fact, never its name** (persistence-model D8,
2026-11-24). `Bonded.isKept()` is derived: the animal has followed
somebody it is bonded to, or earned a home (`followedKeys.length > 0 ||
homeEarnedDay >= 0`). At that transition `keepSelf()` mints its explicit
key (a uuid, or `cast:<line>#<uuid>` for an animal a `cast:` line staged —
§ below) and captures it, so from then on it is a **keyed
`Persistable`** (scope = its template path) writing its own record —
`KeptAnimal.shouldPersist()` is `isKept()` **or its key is explicit**: a
body stood back up by its key at the pin roll is not yet kept until its
record restores, and asking `isKept` alone opted it out of its own restore
(it came back a nameless stray standing nowhere — organism-sleep drive). Bonding is the animal's own
act, not a wand: a named stray keeps nothing, and a kept animal nobody
named keeps itself. Where it stands is its own `HostPlacement` (anchor +
`via`; [persistence.md](./persistence.md)); it re-captures when it changes
place (`KeptAnimal.onMoved`). It is `Behaved` cast, so a room's container
slice skips it and never carries a copy.

**Why a keyed clone, and not the two other shapes.** A pet is an
instance of `setPersistenceKey`'s own examples (a leased dorm unit) —
nothing was invented for it. Two shapes were rejected.
*Minting a singleton the way `Avatar` does*: `Avatar`'s templatePath-as-
identity predates `identityPath`, `Persistable.ts` carries three Avatar
carve-outs, and it is the worst thing in the tree to pattern-match on;
worse, identity and durability must arrive together or neither — a unique
identity path on a non-durable clone would have the belief write-through
keying durable regard records to dogs that evaporate at reboot, with
nothing to reap them. *Seed + sparse overlay* (the herdbook's seeded-head
model, `HerdRegistry.headSample`): right for a herd, wrong here — a pet's overlay is most of what the
animal is (name, bond, transcript, who it remembers), and a seed-only
stray has no container coordinator, so it is not in the room at all and
nobody can `look` at it. Hence **a stray is an ordinary unkeyed clone and
becoming kept adds the key** — clone → keyed clone, never clone →
singleton or seed → snapshot. (Until 2026-11-24 the NAME verb added the
key — naming was "the promotion"; the owner ruled a name a wand, and the
key moved to the bond.)

**What loads it** is [residency.md § the load half](./residency.md):
`KeptAnimal.pinsResidency()` answers true, its record carries `pinned:
true` (`holder_snapshots`), and `ResidencyWarden` stands every pinned host
up once at boot (`PersistableApi.pinned()`). Pinning, not swap — no room asks
for what stands in it. ⭐ A kept animal that began as a room's `cast:` line
says which line it stands in for: the staging walk stamps each persistable
cast clone with its line (`Persistable.setCastLine`, `<host handle>/<part>`
— the keyed prop's own shape), and `keepSelf` mints the key under it
(`cast:<line>#<uuid>`). So the line mints no second stray beside the pinned
animal, while a duplicate line, or the same row cast in another place,
still mints its own; the pinned set is read once per staging pass. ⚠ A
kept animal keyed before this (a bare uuid) no longer suppresses its line.
The mechanism is [persistence.md § Props and cast](./persistence.md). Who may honour a pin is
[eager-residency-slate](../slates/tech-debt/eager-residency-slate.md).

`[mine]` (MQL) is the explicit stamp, or title over an extent — never
author, never group — and ⭐ it says **what** is yours, never **where**.
`find world:mine` naming a place would make a companion a tracking device
and a thief a bloodhound; if that assertion ever fails, the fix is never
the test.

## Belief, recognition, age

- **Recognition withholds names from persons only** — an animal's name is
  public (`RecognitionLogic`, narrowed `isOrganism → isPersona`), and ⭐ an
  animal keeps its authored keywords as targeting handles after naming
  (`look cat` still reaches Mouse); a person is targetable only by what
  you perceive them as, which is the whole of disguise.
- **A role-filler holds no personal regard** (`keepsPersonalRegard()`
  false on `platform/agent/Extra`); a `Cast` NPC's regard survives a
  restart under a **durable unique** `viewerKey` — see
  [belief.md](./belief.md).
- **Age.** `senescent` is a life stage that reads as old; death of age
  (`reconcileSenescence`, `age ≥ lifespanMax × 365`) bites for
  animals that are **not persons** only (`isPerson()`) ([race.md](./race.md)).

## What the drives found, and where the doctrine is written

Eight review rounds, four defects that shipped green, two design
reversals, and a lens pass. The durable lessons:

- **A refusal is only honest if something lifts it** — the cat shipped
  untameable while every suite was green. The wire files assert the lift.
- **Prose asserting behaviour the model does not back** is the immersion
  lens's failing pattern, and it shipped twice ("it waits until you step
  back", "it moves off as you look at it" over nothing).
- **The marker-mixin ordering trap, ⛔ now unwriteable.**
  `onCreate`'s `onCreate` never called `super`, so
  composed above a layer with its own hook that layer was silently dead —
  which is exactly what happened to `Bonded` here. Fixed at the root in
  2026-10-01: the hook is a terminal `onCreate` on `Stuff`, dispatched
  unconditionally, with no marker to misplace
  ([antipatterns.md](../antipatterns.md)).
- **The room never pulls.** A per-room "who stands in me" query at
  `onCreate` was tried and reversed the next day.

The drives are `packages/wire/tests/pets.wire.test.ts` (clean) and
`pets-offer.dirty.wire.test.ts` (buys rations with founder coin; the four
beats). The restart half — a stranger sees the named cat with her owner
offline — is a two-boot run and stays manual.

## Open — the tail

`pets-slate` Wave 2: the accept/refuse hook for verbs other than `offer`
(the appraisal feeding `pet`/`call`/`stay`), the off-screen resolution +
digest, home range, pet combat staging, breeding. Findings offered:
nothing on Hinkley Lane yields food a stray would take (the producer gap,
recorded green in the wire file); a plain room's `cast:` re-mints its
stray on every load once the first is named.

**Findings from the fishing drive (2026-09-18), for the pets/furnishing
tail:**

- **A kept animal in a vessel does not travel with the vessel.** Its
  placement is captured at naming (the bowl, on the square's floor, by
  `via`); carry the bowl away and the next boot's pin roll stands the
  animal up at the last captured placement — loose in the room, since
  the anchor is gone — while the bowl restores into the owner's
  `inventory`. Two boots, reproduced twice. The vessel's move should
  recapture (or re-place) what is keyed inside it.
- **A dropped chattel on a public floor restores into the owner's
  inventory**, not where it was dropped (the same two boots).
- **`PersistableMixin.cleanupOnDestruct` on a destructed unkeyed
  animal** logs `host.getDeepContents is not a function` — every
  released fish; the capture backstop runs on an inert proxy.
- `find … mine` and the `inventory` scope do not reach into a carried
  open container: a carp in a bowl in your hand cannot be named by MQL.
- The kernel change this build made: `peers` affordances now reach one
  level into an open container standing in the room, both ways
  (`CommandLogic.applyContainmentDeltaImpl`), as the `peers` scope
  already did.

**From the fishing review round (2026-09-22):** `KeptAnimal` gained a
second naming gate (since ceramics W2 held by the animal itself:
`Bonded.canBeNamedBy(hand, by)` asks `hasChosen(by)` while it is unnamed,
and `NameController` only words the refusal) — `Bonded.hasChosen()` = bond + followed **or** an
earned home (`homeEarnedDay`: three distinct fed days in one vessel move
`home` there) and there now; `homeKeyOf(container)` keys a stamped chattel
by its chattel id (every fish bowl was one home by template path);
`takesFromHand` is what the `'surface'` feeding rung means for a carp. The
fish is the first kept animal that is also `Contaminable`. ⚠ Risk 7 stands:
a keyed animal inside a moved vessel restores loose, and a dropped chattel
restores to inventory (the drive's restart step).

## History — kept by the bond, not the name (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): D8 moved a
pet's record from naming to the bond (`Bonded.isKept` / `keepSelf`), the
pin from the `chattel` row to its own record, and retired the estate
reference that carried it. The fishing-drive findings above about the
owner's `inventory` restore predate this and describe the retired estate.
