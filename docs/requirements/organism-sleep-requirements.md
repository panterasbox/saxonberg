# Organism sleep — requirements

**Kind:** feature
**Leads from:** kernel (first consumers: the world's living animals — the cat, the sheepdog Moss, the farm dog, the
wolf, the frog, the pit pony and canary, the ox, the draft horse, the mule — and every on-stage person through `fends`)
**Scope estimate:** about six waves · 18 blocking-drive steps · the platform pack, species-and-names, generic-objects,
test-fixtures and the animal-bearing packs' rows · one shared mechanism changes (`fends`, the deliberation every person
runs), so the plan owes a census of every person row that removes or overrides it.

Sleep shipped (MR !756) for **people only**, and only a player ever lies down: an on-stage NPC carries sleep pressure
it can never pay, and no animal is ever tired or asleep. This build gives the need to **every body whose species
sleeps**, on that species' own rhythm, and gives every such body a way to answer it — a person by the same verbs a
player uses, an animal where it lies or in cover by its kind. It is the census the mind build needs (tiredness is its
first body-state input that exists for every body), and the world fact the hunting build will stand on: a deer is
asleep because it is a deer at night. Seeding slate: [organism-sleep-slate](../slates/engine/organism-sleep-slate.md)
(maturity: designed). Reuse ledger: that slate's *Reuse ledger for the plan*.

## What already exists

- **Asleep as a state, for every body**: falling asleep, waking (by a name said aloud, harm, a shake, oneself), the
  room dropped from a sleeper's senses, `look` showing *asleep* — [sleep.md](../subsystems/sleep.md). Any body can
  already *be* asleep; nothing but a player ever puts one there.
- **The pressure and the night, for people**: the `sleep` reserve, its words (*drowsy · weary · exhausted*) on the
  BODY row, the rest read (surface × worn × heat), the logout night, a night slept off stage for a Cast member back
  from cast-in-winter's walk.
- **The rhythm, authored**: `circadianBand` on 80 species rows — diurnal (people, dog, horse, cattle, sheep, goat, hog,
  canary…), nocturnal (rat, bullfrog, wolf, kobold), crepuscular (cat, most fish, several peoples), cathemeral (cave
  cavy, cave cricket), aperiodic (plants, yeast, the whale, the construct). The pressure already drains faster in a
  species' rest phase. `Species.sleeps` exists; only the construct says `false`.
- **`fends`**: the person kind's one deliberation over the body — cold, thirst, hunger — going where the house or town
  answers the need and using it by player verbs, not presence-gated. Inherited from `/stuff/agent/person`; a person who
  must not fend removes it on their row.
- **`frequents`**: a person goes to a place at set hours and takes a seat — the authored routine.
- **Animal brains**: `homes` (a bonded animal walks home by memory), `wary` (one wild row, the wolf), the kept-animal
  brain (four rows). Most animal rows have no brain at all.
- **Off stage**: an NPC out of the story is out of time, and returns having slept one night's worth (sleep, !756).
- **In flight**: agent-rows (row thinning, no species fields), hiring (applications, guilds), the-exchange — none
  touches sleep, species rhythm or `fends`.

**Therefore what is genuinely new here is:** the pressure on every sleeping body, not only people; a person on stage
who answers it; an animal that answers it by its rhythm, where it lies or in its kind's cover; a species declaring its
cover; and the census fixes (the whale sleeps; the shade does not).

## Goals

- Every body whose species sleeps grows tired awake and rested asleep, on its species' rhythm; `sleeps: false` on the
  species row turns it off.
- A person on stage answers tiredness the way they answer cold: off stage if their routine takes them there, to their
  bed if they have one, and otherwise **where they are** — on the street if that is where the author left them.
- A person who must not sleep on duty says so on their row (a watch), and stays up through it.
- An animal sleeps in its rest phase when tired — where it stands, or in its kind's cover if any is in reach — and a
  kept animal in its bedding.
- **Sleep is honest to the animal** (owner, 2026-12-01: *"it should at least be honest as best we can"*): each species
  sleeps its own daily amount (a horse about 3 hours, cattle about 4, a dog 12–14, a cat 12–16, a person about 8), in
  its own bouts (a cat naps through the afternoon, a person sleeps once), and a horse dozes standing.
- **A body sleeps when its clock and its pressure agree** — person and animal alike: in its species' rest phase, tired
  enough is enough; outside it, only exhaustion puts it to sleep. A drowsy person at two in the afternoon does not go
  to bed.
- **A sleeping animal wakes as its kind does**: a light sleeper (most prey, a dog, a cat) wakes when someone comes near
  at a walk; sneaking gets you close; a deep sleeper (a big predator) wakes only to a shake, harm or a loud noise. A
  name said aloud wakes a pet that knows it.
- The world tells the truth about a sleeping body everywhere a player looks: `look`, the room, the BODY row for a
  player's own animal (`assess` on a pet).
- A content author can see when their person sleeps rough because nothing gave them a home.

## Non-goals

- **The rest of the hunt** — the first blow on an unready body, tracking a sleeper to its bed, the kill → the
  hunting-and-foraging design (open). ⚠ The *approach* is in this build (a light sleeper wakes to a walk, sneaking gets
  close), because without it every sleeping animal would be dishonestly easy to walk up to.
- **Herd sentinels, one-hemisphere sleep (dolphins, some birds), dreaming** → noted in the slate, nowhere now.
- **New animals or new wild places** (a deer, a wood with cover for it) → the hunting build's content; this build's
  first consumers are the animals that live in the world today.
- **A home for every NPC** → nowhere, deliberately (owner, 2026-12-01): off stage is an acceptable answer, and a person
  with neither stage-exit nor bed sleeps rough, visibly.
- **The mind's reading of tiredness** → the mind build (mind-slate M1–M5), which this build feeds.
- **Dreams, insomnia, sleep disorders, sleeping pills** → physiology-slate / intoxication-slate, unchanged.
- **Animal sleep postures as prose variety** (a cat curls, a horse sleeps standing) beyond what one row line says →
  nowhere now; a species' sleeping line is a row value, so it is content, not a build.

## Placement

Kernel: the pressure moving to every body, the species' rhythm deciding sleep, `fends`' fourth discomfort, the animal
brains answering it. Content: the species rows that declare `sleeps` and their kind's cover (species-and-names), the
kept animals' bedding (the packs that keep them), the person kind's default. A second animal needs **no code**: a
species row says when its kind sleeps and where it beds down. A second sleepless kind is one row line.

## Collisions

- **Every on-stage person** (the bar's crew, shopkeepers, the Constabulary's seats, the Prime Minister's office): they
  gain a fourth discomfort. Those with an off-shift already leave the story and sleep there. Those who never leave —
  the census the plan owes — sleep in a bed their house provides if one exists, else where they stand. **Who lives
  there:** Dave and the bar cast (the reference venue), the lounge's people. A person who must stay awake declares a
  watch.
- **The cat, the sheepdog Moss, the farm dog** (kept, `homes`): they sleep at night — Moss at Hearts Delight, the cat
  where its home is. A pet's owner finds it asleep.
- **The wolf** (newbie wilds, `wary`): its row says `nocturnal`, but wolves are mostly **crepuscular** (dawn and dusk,
  shifting to night near people) — the row is corrected. Players who meet it at midday or midnight may find it asleep,
  and it sleeps deep enough that a quiet approach can reach it.
- **The frog** (Hollow Mere, nocturnal), **the canary and the pit pony** (the mine), **the ox, the draft horse, the
  mule** (ranching, transport): they sleep on their rhythm and their own amounts (the horses and the mule about three
  hours, in short bouts, mostly standing). ⚠ In harness or under a rider an animal does not **lie down**, but a horse
  or mule dozes standing in the shafts, as it really does.
- **The fishery's fish and the whale**: fish rows are crepuscular and sleep; a fish in a keepnet or a tank sleeps where
  it is. The whale is aperiodic and sleeps when its pressure says.
- **The shade** (`ShadeAvatar`): inherits a human's rhythm today and must not sleep.
- **The testbed**: its cat stands in for the drive; a stray, a bed and a hall it can sleep in are already there.

## The surface

### The command sheet

No new verb. A person NPC sleeps by the player's verbs (`lie`, `sleep`, `wake`) — the ones the player has. A player
wakes an animal the way they wake a person: `wake <animal>`.

| verb | change |
|---|---|
| `wake <animal>` | now finds a sleeping animal (it found only sleeping people) |
| `look <animal>`, `look` | a sleeping animal reads *asleep*, in its place |
| `assess <pet>` | a kept animal's tiredness reads in words, as its hunger does |
| `testharness body <animal>` | reads an animal's sleep pressure and rest (staging) |

### The transcript

```
> look
The farmyard
... Moss lies curled on the straw, asleep.

> wake moss
You shake Moss gently. Moss wakes, and looks at you.

> look wolf                                   (midday, the newbie wilds)
A grey wolf, lying in the bracken, asleep.

> look                                        (walking into the farmyard)
... Moss lifts his head from the straw, awake.   (a dog sleeps light: your footsteps woke him)

> sneak                                       (the newbie wilds, the wolf asleep)
> look wolf
A grey wolf, lying in the bracken, asleep.       (a wolf sleeps deep; you came softly)

> look horse
The draft horse stands hipshot in the shafts, dozing.

> assess cat
The cat is well fed, and drowsy.
```

A person with no home, after a long shift on stage (what a passer-by sees):

```
> look
The plaza
... A ragged porter lies on the cobbles, asleep.
```

A person with a bed in their routine, at night:

```
(room)  Augie yawns, and heads off home.
(home)  Augie lies down on the bed, and falls asleep.
```

A person on a watch, exhausted: stays at the post; nothing is said until they are asked (`look augie` reads *weary*,
like a player).

### What others see

- Falling asleep and waking are seen by the room as they are for a player: *Moss lies down on the straw and falls
  asleep.* · *The wolf stirs, and wakes.*
- A sleeper is listed in the room *asleep*, with where it lies (*on the cobbles*, *on the straw*, *in the bracken*).
- A person leaving to sleep says so as they go (*heads off home*, *goes to bed*), the way a person leaving for the fire
  does today.

### Names

- **watch** — the row declaration that a person stays awake on duty. *(It replaces the slate's "declared watch".)*
- **sleep need** — a species' hours of sleep a day.
- **bout** — how long one sleep lasts for a species (a cat's nap, a person's night).
- **sleeps standing** — a species that dozes on its feet (horse, mule), lying down only for a short deep sleep.
- **light · deep** — a species' sleep depth: what it takes to wake it.
- **cover** — what a species beds down in (*bracken*, *straw*, *a burrow*), a species row's list of place or fixture
  kinds.
- The words stay the sleep build's: *drowsy · weary · exhausted*, *asleep*.

### Defaults and settings

- A species sleeps unless its row says `sleeps: false`. Aperiodic species sleep when their pressure says, at any hour.
- Sleep need, bout length, standing and depth default **by class** (mammal, bird, fish, insect…) and a species row may
  say its own; a person's defaults are the shipped sleep build's (about 8 hours, one bout, lying, a name wakes them).
- Sleep depth defaults to **light**; a species says `deep` (the wolf, a big cat).
- A species with no cover named sleeps where it stands.
- A person with no watch sleeps when exhaustion wins over work (urgency: drowsy → wanted, weary → pressing, exhausted
  → critical — the same bands `fends` gives thirst).
- The cadences are the shipped sleep dials; nothing new is tuned per animal except by its row.

### Costs and who may

None. Waking an animal is anyone's act, as waking a person is. A kept animal's bedding is the keeper's to provide.

### What happens on its own

- **When a body sleeps** — one rule, person and animal: in its rest phase and tired, it sleeps; out of it, only when
  exhausted. It sleeps a bout of its kind's length and wakes; it sleeps again while still tired.
- **What wakes an animal** — the person rules (a shake, harm, a loud noise, its name if it is a pet that knows it),
  and for a **light** sleeper someone coming into its place at a walk or run; sneaking does not. A **deep** sleeper
  wakes only to the person rules.
- **A person** (every beat of the one deliberation): when the rule above says sleep and not on a watch, sees to sleep — goes off stage if
  the routine ends the shift; else goes to a bed the house or town provides, lies down, sleeps; else lies down where
  they are and sleeps. Wakes rested, and returns to their post as from the fire.
- **An animal** (its brain's beat): when the rule says sleep, beds down — into its kind's cover if one is within
  reach, else where it stands (standing, for a kind that sleeps standing) — for a bout. In harness or ridden it never
  lies down; a kind that sleeps standing dozes there.
- **The author's signal**: a person sleeping rough because neither a routine nor a bed answered records one
  author-visible diagnostic naming the row (once per row per day, not per night).

### The author's surface

- A **species row** may say, beside `sleeps` and `circadianBand`: its daily **sleep need**, its **bout** length,
  **sleeps standing**, its sleep **depth** (`light` · `deep`) and its **cover** — every one optional, defaulted by
  class. The shipped animal rows are given honest values (the census the plan owes), and the wolf's band becomes
  `crepuscular`.
- A **person row** may declare a **watch** (hours on which they stay awake), or remove `fends` as today.
- A **routine** that includes sleep is a `frequents` row naming a bed's place and the night's hours, taking a bed as it
  takes a stool.
- A **kept animal's** bedding is a fixture in its home (straw, a basket), which its rest read already prices.

### The screen

None — the BODY row's sleep words ship.

## Surface decisions

### Does every NPC need a bed? — No.
**Answer:** off stage is an acceptable sleep (the NPC is out of time and sleeps there); a routine can take them to a
bed; otherwise they sleep **where they are**, visibly — on the street if that is where the author left them. **Why:**
owner, 2026-12-01: *"I'd rather see a bunch of homeless people napping everywhere loudly than burying sleep
deprivation somewhere it won't be seen until it bites back."* Lens 3a (the fiction cannot hide the gap) and soft
limits (code never legislates the author's choice).

### Is the rough sleeper told to anyone? — Yes, to the author.
**Answer:** one diagnostic per row per day on the author's channel. **Why:** lens 2 — the bespoke case must be
reachable; an author who never meant their porter to be homeless needs to learn it without walking the streets at
night.

### Does an animal use the same reserve and throttle as a person? — Yes, with its own amounts (slate open question 1).
**Why:** lens 1 — one model; a tired animal recovers slower exactly as a tired person does, and the mind's census gives
animals the same body half of the meter. But the amount is the species': daily need and bout length are row values,
because a cat sleeping a person's single eight hours is the first thing a cat owner would see is false.

### When does a body sleep? — When its clock and its pressure agree.
**Why:** lens 1 — sleep is set by two processes, the pressure and the body clock; a person does not go to bed drowsy
at two in the afternoon, and a night-shift sleeper struggles by day. One rule for every body.

### What wakes a sleeping animal? — Its kind's depth (owner, 2026-12-01: in this build).
**Answer:** light sleepers (the default; most prey, dogs, cats) wake when someone comes near at a walk; sneaking
reaches them; deep sleepers wake only as a person does. **Why:** lens 1 — prey sleep lightly because they are prey;
lens 3a — without it every sleeping animal is dishonestly easy to walk up to. The rest of the hunt stays with hunting.

### Is cover authored or derived from habitat? — Authored on the species row (slate open question 2).
**Why:** lens 2 — the ordinary case (no cover named) needs nothing: the animal sleeps where it stands; naming cover is
one line. Habitat derivation needs a habitat model the world does not have yet; it can derive the list later without
changing the field.

### A night porter: a watch, or removing `fends`? — A watch (slate open question 3).
**Why:** removing `fends` also stops them drinking and warming. A watch keeps them answering every other need and
staying up through their hours — and a porter who dozes past a watch is content a row can choose.

### A working animal: does it sleep in harness? — It dozes, it does not lie down.
**Answer:** in harness, ridden or led, no animal lies down; a kind that sleeps standing (horse, mule) dozes where it
stands. **Why:** lens 1 — a horse's stay apparatus lets it sleep on its feet and it lies down only briefly for deep
sleep; lens 3a — the mule does not drop in the shafts.

## Lens pass

1. **Pedagogy** — natural history becomes derivable: when an animal sleeps is its kind's rhythm, which a field guide
   states and the world honors; the Discipline is observation (the future hunter's tracking and fieldcraft).
2. **Creative expression** — the ordinary case needs nothing (a species row already carries its rhythm; a person
   already fends); the bespoke case is a line (`sleeps: false`, a cover list, a watch, a bed in a routine). ✔
3. **Immersion · participation** — a meadow at night has sleeping animals in it; a city has sleepers in doorways when
   its authors left them there. Players can participate (wake the wolf; tuck a pet in straw; build a shelter for the
   homeless — the gap is visible, so the polity can answer it).
4. **Values** — the homeless-sleeper ruling is a values call, made by the owner: honesty over tidiness.
5. **Continuity** — sleep is the same in every epoch; what changes is the bed, priced by the shipped rest read.
6. **Economy** — produces demand for beds, bedding and shelter (the general store's bed and bedroll, straw for kept
   animals); nobody pays for the world's rough sleepers except whoever chooses to.
7. **Governance** — none: nothing here judges a person.

## The drive

Stands in the testbed (`lint:wire-content`), staging tiredness and the hour with wizard tools; the world's animals are
the walk's.

### Blocking drive

1. **A tired cat sleeps** — `short · staged`. The testbed cat, tired (staged), at its rest hour: within a few beats it
   lies down and sleeps; `look` reads *asleep*, the room saw it lie down.
2. **Cover when it has it** — `short · staged`. A species naming cover, with cover in reach: it beds down there; with
   none, where it stands.
3. **Its rhythm decides** — `short · staged`. A nocturnal animal, equally tired: at noon it sleeps, at midnight it
   stays up (until exhausted).
4. **A light sleeper hears you** — `instant · player`. A player walks into the sleeping cat's place: it wakes. Again
   asleep, the player `sneak`s in: it sleeps on, and the room's events do not reach it.
5. **A deep sleeper does not** — `instant · staged`. A deep-sleeping kind (the wolf's row): a player walks in beside it
   and it sleeps on; a shout, `wake wolf` or harm wakes it.
6. **Woken by name** — `instant · player`. A named pet asleep wakes when its keeper says its name aloud.
7. **Its own amount, in bouts** — `short · staged`. Over a staged day the cat sleeps many short bouts adding up to its
   kind's need; a person sleeps one bout of about eight hours.
8. **The clock and the pressure** — `short · staged`. A drowsy person at two in the afternoon stays up; the same person
   at night goes to bed; exhausted at noon, they sleep.
9. **A kept animal in its bedding** — `short · staged`. A kept animal with straw in its home sleeps on it; `assess` on
   it reads its tiredness before and none after.
10. **Standing in the shafts** — `short · staged`. A tired draft horse, hitched: it dozes standing (`look` reads
   *dozing*), never lies down; a hitched ox (lies-down kind) stays awake until unhitched, then lies down.
11. **A person with a bed** — `short · staged`. A Cast member with a bed in their routine, tired at night: says they are
   going, goes, lies on the bed, sleeps, wakes rested, comes back to the post.
12. **A person with nothing** — `short · staged`. A Cast member with no routine and no bed, exhausted: lies down where
    they are and sleeps; a passer-by sees them asleep on the floor; the author's diagnostics name the row, once.
13. **A watch** — `short · staged`. A person with a watch, exhausted during it: stays awake at the post; `look` reads
    *exhausted*; after the watch ends, they sleep.
14. **Off stage still counts** — `short · staged`. A Cast member whose shift ends goes off stage and returns rested (the
    shipped path, unchanged).
15. **Thirst still wins** — `short · staged`. A person both parched and drowsy drinks first; urgency, not order.
16. **The switch off** — `instant · staged`. A construct and the shade: never tired, never sleep, `sleep` refused as
    today; the whale (aperiodic) does get tired and sleeps.
17. **Restart** — `short · staged`. A sleeping animal and a sleeping person across a world restart: both still asleep
    where they lay; a weary animal still weary.
18. **Light** — `instant · player`. A sleeper in a dark room: the room still lists it *asleep* to whoever can see; in no
    light, as the room says for anything unseen.

### Soak drive

- **S1 · A week of nights** — `span`. A week of game time on a running world: every placed animal sleeps on its rhythm
  (the wolf by day, Moss by night), no person ends exhausted, rough sleepers are where the author left them, and nobody
  dies of it.

## Acceptance criteria

- Walking the world at night, a player finds diurnal animals asleep and nocturnal ones awake, and at noon the reverse;
  each is listed *asleep* where it lies, a horse dozing on its feet.
- A cat naps through the day; a horse sleeps a few short hours; a person sleeps once, at night.
- Walking up to a sleeping dog or cat wakes it; sneaking does not; a wolf asleep in the bracken can be reached at a
  walk.
- A player can wake any sleeping animal by `wake`, by saying a pet's name, or by hurting it.
- A sleeping animal does not see, follow or react to a player beside it.
- On-stage people are never seen exhausted except on a declared watch: they sleep off stage, in a bed, or where they
  stand.
- A person with no home sleeps where the author left them, in view, and the author's diagnostics say so.
- A working animal never lies down in harness.
- The construct and the shade never sleep; the whale does.
- After a restart, everything asleep is still asleep, where it lay.

## Cross-references

- [organism-sleep-slate](../slates/engine/organism-sleep-slate.md) — the design and its reuse ledger
- [sleep.md](../subsystems/sleep.md) · [behavior.md](../subsystems/behavior.md) · [pets.md](../subsystems/pets.md) ·
  [stealth.md](../subsystems/stealth.md) · [time.md](../subsystems/time.md)
- [mind-slate](../slates/engine/mind-slate.md) — the census this build answers (rows 4, 6, 7, 8, 11)
