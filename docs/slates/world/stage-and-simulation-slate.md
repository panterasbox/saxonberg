# Stage and simulation slate — one arrow of time, and the stories told on it

> **Status: UNBUILT** — designed at high level 2026-10-29 with the owner. What ships: the world
> clock, one game-time axis at a runtime scale ([time.md](../../subsystems/time.md)); age as a date
> (`bornAt`) and the species age curve ([race.md](../../subsystems/race.md)); the Cast/Extra rungs —
> a person against a role ([identity.md](../../subsystems/identity.md)); per-zone celestial profiles;
> the sandbox circle as a bounded stage ([sandbox.md](../../subsystems/sandbox.md)); one identity
> over several named bodies, for players ([avatar-family-slate](../engine/avatar-family-slate.md)); restaging
> (*"anything staged gets restaged"*, the owner, 2026-10-28). Nothing expresses *the same place at
> another time*.
> **Left:** Coordinated Metaversal Time as the one arrow · derived locality clocks and their
> registry · every age a date with one owner · role age, aged by recasting · the three rules against
> dissociation · lifespans paced to be witnessed · the time-shifted zone (the relation, the derived
> clock, one identity with a body per era, what crosses) · staging in place as the alternative
> **Size:** a build

Siblings: [pace-slate](../engine/pace-slate.md) (whose attention a duration fits) ·
[lineage-slate](../society/lineage-slate.md) (the player's age band) ·
[mortal-vessel-slate](../engine/mortal-vessel-slate.md) Thesis 8 (ecology-level against narrative-level
cycling) · [household-lifecycle-slate](./household-lifecycle-slate.md) (succession).

## 0. The ask **[DECIDED — the owner]**

*"This application is a simulation. It wants to just run and keep its own internal state; it's not
started and it's never finished, it just responds to whatever users input into it through the
command bus. And if there were never a user it'd still be a simulation. That's one end of things.
But on the other end is that we're not just a simulation, we're a medium for narratives to be told.
Narratives are staged; they have beginnings, middles and ends. Unless you're Richard Linklater you
don't make a movie for 18 years — you get a few different actors to play the kid at different ages
and stitch them together. … Staged things also then need to be re-staged, or even de-staged
(struck). The simulation suggests one aging model, but the stage wants another. … There's no reason
we have to only track one number."*

## 1. ⭐⭐⭐ One arrow — Coordinated Metaversal Time **[DECIDED — the owner]**

*"What I want, at least to start with, is a single 'Coordinated Metaversal Time', MTC, and it runs
across all dimensions and realities as a single arrow — which I guess implies that the metaverse
experiences entropy, but whatever, we can figure out what that means for us. If individual
localities want to run their own clocks, I'd prefer they be derived, and we can provide some
registry or catalog for time zones and such."*

- **MTC is the world clock** — one game-time axis for every place, circle and realm, related to real
  time by the scale ([pace-slate](../engine/pace-slate.md)).
- **A locality's clock is derived, never independent** — an offset, a calendar, a celestial
  profile, read off MTC. The registry is a catalog of these, the same shape as every other
  catalogue (rows, warmed on read).
- **One arrow** — nothing in the design moves MTC backward. measurement.md's A16 (every
  reconcile-on-read consumer tolerates a backward clock) stays as a *defence* against test seams
  and restores, never a design permission.
- ⭐ **"Ten years later" is a derived clock, not time travel** (§ 5): MTC still runs one way.

## 2. Two kinds of time **[DECIDED — the owner]**

**Simulated time** — one continuous *t*, never started, never finished, running whether anyone
watches. **Story time** — a narrative's own position: beginnings and endings, jumps, *"ten years
later"*. Continuous media have hosted staged time for a long while, each with its dissociation:

| medium | how | the seam |
|---|---|---|
| film | Linklater shoots for twelve years; everyone else recasts the kid | the cut hides it |
| soap operas | the child leaves on vacation and returns 17, played by a new actor | a known convention |
| comics | the sliding timescale — perpetually 28, the origin moving forward | dates mean nothing |
| MMOs | the boss respawns; phasing shows players different states | *"I killed it yesterday"* |

⭐ **Repeat consumption is the model, not the exception** — the owner: *"the best movies are usually
watched over and over again by their more appreciative viewers, or books that people read over and
over."* A staged story is rewatched; what is per-viewer is only the viewer's own memory of it.

## 3. ⭐⭐⭐ Every age is a date, with one owner **[DECIDED — the owner: "all of this mostly works for me"]**

race.md's *age is a date* generalized — several notions of age, no extra clocks:

| age | the date | owned by |
|---|---|---|
| body | born, read through the species curve | the simulation |
| tenure | arrived in the world | the simulation |
| your time | played since creation | the player's own clock |
| ⭐ **role** | the age a story declares — *"the boy, eight"* | **a staging** |

Content writes around whichever interests it. **Role age is aged by recasting**: the Extra rung is
already a role different bodies fill; a story strikes the eight-year-old son and stages the
twenty-two-year-old, as film and soaps do.

### The three rules against dissociation

1. **A character's age has one owner** — the simulation or a staging, never both. A household
   declares which; an innkeeper on a curve with a son recast on a story's schedule is the tear.
2. **A staging's change is told, never silent** — the *"ten years later"* card; the press, the
   ticker, *while you were away*.
3. **One view shows one version** — a divergence lives inside a bounded stage (a circle, an
   instance, a time-shifted zone); otherwise it *is* the world, for everyone in the room.

## 4. ⭐⭐ Lifespans are paced to be witnessed **[DECIDED — the owner: "I buy this more"]**

A lifespan's length is set by **who should see the arc complete**, not by realism. The owner: *"I
dunno if 15 months for a dog is necessarily a bad thing … the pet playing out in your time basically
means it'll outlive their interest in the game for most people — unless they get it already aged."*

| arc | who should see it complete | pace |
|---|---|---|
| a pet's life | its owner, in about a year of play | the calendar (a dog: ~15 real months) |
| an NPC household's generations | the regulars | the calendar |
| livestock | the farmer, many times | the calendar |
| a player character | nobody — it has no arc | — (the age band, [lineage-slate](../society/lineage-slate.md)) |

A pet's **needs** stay on absence pace (fed by a bowl through a weekend away); its **life** is on the
calendar. Adopting an old animal is choosing a short arc on purpose. **Open:** the owner away for
months — a grave told gently in *while you were away*, or a kennel arranged before leaving.

## 5. ⭐⭐ The time-shifted zone **[DECIDED — the owner's preferred form; the model LEAN]**

The owner: *"I'd probably do something like a 'ten years later' exit on a room to a new zone that
represents the same locations, just shifted in time. We probably need a way to express that in the
model. … You could stay in the same zone and just swap out NPCs — I like my way better, but who knows
without actually seeing it built and applied."*

What the model needs:

- **A relation between two extents** — *this zone is that zone, ten years on*: the same localities
  by the same names, so the address and the map say *"Terminus, ten years later"*, not *"another
  town"*.
- **A derived clock** (§ 1) — MTC plus ten years for the date; the hour and the season still
  MTC's.
- ⭐ **The same people in older bodies** — the son in the later zone is the *same identity* as the
  boy, so belief and the chronicle carry: a player who met the boy recognizes the man. One identity
  with a body per era — the avatar family's precedent, extended to Cast NPCs.
- **What crosses** — players and what they carry walk through; the present does not flow forward
  into an authored later zone. Whether anything a player does now ever appears ten years on is the
  open design question.

**Staging in place** — the same zone, NPCs swapped — is the same machinery without the exit; both
are author choices once staging is expressible — that machinery is [staging-slate](../platform/staging-slate.md).

## 6. The lens pass

1. **Pedagogy** — timescale and dating are honest: one arrow, derived local clocks.
2. **Expression** — authors stage stories with their own time, by exit or in place, on one model.
3. **Immersion** — one view, one version; changes told. **Participation** — stories rewatched,
   remembered per viewer.
4. **Values** — a pet's death is an arc, not a punishment schedule; the absent owner is the hard
   case.
5. **Continuity** — every realm on one arrow.
6. **Economy** — none directly.
7. **Governance** — the scale is the polity's; MTC is not.

## 7. Open

1. **NPCs a player has a history with** — should they lean simulated, so nobody is recast out from
   under a relationship?
2. **What crosses** a time-shifted exit, in either direction.
3. **The absent pet owner** — a grave, a kennel, or both by arrangement.
4. **What entropy means here** — the owner's *"we can figure out what that means for us"*.

## ⭐⭐⭐ Staging, made concrete at the bar: the set, the cast, and scenes (2026-12-22) **[DECIDED — the owner: "yes to all three"]**

The owner: *"we've said that persistent content and staged content are like two approaches but I think that probably
handwaves a lot … looking at tolla, we can basically dest the entire NPC every day when they leave the bar to 'sleep'
… we're not restaging the bar, we're staging like one shift at the bar. and each shift is its own scene that all uses
the same set."* Worked on the alpha's real content only (the lounge, Dave's Bar, Market Street), out of the routines
conversation ([npc-behavior-slate](../engine/npc-behavior-slate.md) § Routines).

**It builds on:**
- the persistence model's two facts (*whose part is it*, the warren as stage manager; *does its inside keep*), and
  *unloading or rebooting is a restage* ([persistence-model-slate](../engine/persistence-model-slate.md),
  [persistence.md](../../subsystems/persistence.md) § Who keeps what);
- the lounge's sleep design: at logout the body is retired, and on return the night is billed and the body restored
  ([lounge-slate](./lounge-slate.md) § The alpha);
- residency's eviction of the cold tail ([residency.md](../../subsystems/residency.md)).

### The vocabulary

| | what it is | at the bar | across time |
|---|---|---|---|
| **the set** | a place and everything it stages | the rail, the stools, the back bar, the office, the cellar | **restaged only when unloaded or rebooted, never per shift.** While anyone is around, it keeps running |
| **the set's kept parts** | containers whose insides keep | the stock behind the bar, the lost-and-found box, the tablet's sheet | survive any restage |
| **the cast** | named persons | Tolla, Jory, Wren, Bev, Ambrose, Dave, Stew | **never restaged.** A person persists as identity plus record, and **enters and exits** scenes |
| **extras** | roles, not persons | none at the bar | minted fresh per scene, with no record |
| **strays** | things set down where nothing keeps | a glass on the lounge floor | lost at restage, unless bussed first |
| **a scene** | a span of time on a set, with a cast and the set's practice | **one shift** | opens with a ritual (the 6:00 handoff) and closes with one (the 14:00 handoff) |

**The set persists; scenes are staged on it.** The bar is not restaged; one shift at a time is staged on it.

### The cast exits and enters, like a player's logout and login

- **Exit:** the cast member walks to the lounge's teleport console, and the room sees them go. Their body is
  **captured** (what they carry, their clothes, hunger, sleep pressure, purse) and then **freed from memory**. Gone,
  not asleep somewhere.
- **Offstage is reconciled, never simulated.** At the next entry, the offstage time is **billed**, as a player's night
  is: they slept by their body's rule, ate (paid from their purse), and their story activities advanced (a little more
  carving on Tolla's token). It is computed from the record and the elapsed time, never rolled
  ([uncertainty.md](../../uncertainty.md): what someone did is never a draw).
- **Entry:** restored from the record, arriving through the console, narrated. Never materialized.
- **Always kept:** the ledgers (trait evidence, regard, transcript, chronicle), money (the bank ledger), the body's
  record. **Dropped at exit:** position and current intention, which the scene's closing ritual closes out anyway.

### How a scene is expressed

| needed | what expresses it |
|---|---|
| a set and its parts | the warren as stage manager; the row's props |
| kept parts | `Container.isKept`, lockers, kept counters |
| cast persistence | the Cast's minted identity and body record (a body keeps itself) |
| **a scene's call sheet** | **the roster slot**: who, which station, which hours |
| **a scene's state** | **the shift's ledger lines**: the till count reconciled at the handoff. A scene's state is what its closing ritual records |
| freeing memory | residency eviction; capture-then-destruct at a cast member's exit |

**Revised the same day (the owner):** *"I'm not against a Scene class, but I don't wanna add one for ones sake. I think
it helps to be able to reason about our content like a theater production but that metaphor only gets us so far … I
like when the model is expressive because it's really good for reporting and the data science end of things. if we
attach a bunch of metadata to scenes that help us build better content down the road, then it was worth it. I
certainly plan to use the word 'scene'."*

- **"Scene" is the working word** for a span of time on a set with a cast.
- **The lean: a scene *record*, not a live scene object.** At its closing ritual, a scene writes one record: a declared
  document, under records-as-documents. The shift's ledger lines become part of a richer record, carrying the metadata
  that helps build better content:
  - **the call sheet:** cast, roles, station, span, the set, the practice's version;
  - **attendance:** how many players were present, and for how long;
  - **the acts:** orders served, **invitations made and how many were answered** (whether the bar is actually sparking
    conversation), norms kept and broken, incidents (an 86);
  - **the economy:** sales, and the till over or short;
  - **the people:** regard moved, and focus (how many watched whom).
- ⚠ **Measurement's rules apply** ([measurement.md](../../measurement.md)): the engine measures, and authors read
  **aggregates**. A scene record never becomes a score of any person.
- **A live `Scene` class waits** until something at runtime needs one.

### Owed (the build list for proving the bar)

1. NPC exit and entry through the console, narrated. Today the roster's `offShift: out` drops a cast member silently
   and fetches them back unseen.
2. The offstage bill for the Cast: their whole offstage day, as players have for the night.
3. A home on the record for story state that advances offstage (the token's progress), as the narrative lender's state.

### How it ties to the rest of the session

- **Practice:** the set holds the practice, and each scene performs it.
- **Routines:** the scene boundary is where the seat's activities start and stop. Offstage, only the body's and the
  story's activities run, and only as a bill.
- **Focus:** what you watch is a scene's acts.
- **The two facts** decide what of the set survives. The cast always survives.
- **The house notices:** regard is a ledger, so it survives every exit.
