# Sleep — requirements

**Kind:** feature
**Leads from:** kernel (first consumers: every player's sign-out, the beds that
already ship — the general store's bed, the Duncan Hall dorm bed, the
infirmary cot — and the campfire; new content: a bedroll, a nightshirt, warmth
on the beds)

**Logging out is going to bed.** When you come back, your body is what it was
when you lay down plus the night it spent there — a good bed in dry clothes is
a restful night; the doorway in a hauberk is not. And sleep is something a
body *does* while you are still playing: you can lie down, fall asleep, and
keep talking to your friends over the aether while the world goes on around
your unattended body. Awake too long, the body tells you so, the way it tells
you it hurts — felt and read, never a leash.

Seeded by [sleep-slate](../slates/engine/sleep-slate.md) (with its reuse
ledger), [physiology-slate](../slates/engine/physiology-slate.md) Part 7d,
[absent-body-slate](../slates/engine/absent-body-slate.md) § The direction,
[wellbeing-slate](../slates/engine/wellbeing-slate.md) § 5. It is the second
of the mind's inputs (pain → **sleep** → mind): tiredness is a row in the
equanimity table ([mind-slate](../slates/engine/mind-slate.md) M6).

## What sleep IS

Agreed with the owner, 2026-11-29 (*"this is fine"*).

- **Two facts, not one.** Lying in a bed is a **posture** (shipped). Being
  asleep is a **state of consciousness** — a third one, beside awake and
  unconscious. Sleep is not unconsciousness: the sleeping brain filters, it
  does not switch off.
- **Sleep takes your body, not your mind.** Asleep you cannot move, act, see
  or hear the room, or speak aloud. The mind's channel is the aether, and it
  stays open **if the tuner is the mind's** — an implant, the headset worn on
  the head, or a body attuned by nature. A **phone** is held and read with the
  body, so it goes quiet (owner, 2026-11-29). The client — streams, layouts,
  help — is never gated by anything in the world.
- **Logout is sleep.** The time away is a night spent where and how you lay
  down; the bed heals you, the client does not — the same night logged in or
  out.
- **A night is bounded.** Away a month, you wake hungry and thirsty, never
  starving. Absence must never kill you.
- **Sleep pressure** builds while awake and drains while asleep, shaped by
  the species' day rhythm; it is a felt word, it plateaus at *exhausted*, and
  it is never lethal and never forces a player's body down.

## What already exists

The product-level survey (2026-11-29):

- **Verbs.** `lie` (on a bed, a couch, the ground), `sit`, `kneel`, `stand`
  (the only way up); `tend` (sit with someone else's wounds); `undress`,
  `wash`, `bathe`, `wear`/`remove`, `outfit wear`. **No `sleep`, `wake`,
  `rest`, or logout verb**; sign-out is the client's.
- **Resting already pays.** How good a resting place is reads the surface,
  how clean it and the floor are; lying in a bed mends wounds faster (the
  convalescence factor, zero while fighting or freshly harmed) and recovers
  endurance faster. Wound mending already runs across a logout; everything
  else drops any gap over four game hours (about twenty real minutes) as
  absence.
- **The BODY row** words breath, hunger, thirst and pain, each cued once when
  it crosses a band. *Tired* is already a breath word.
- **Signing out** removes the body from the world and restores it on return,
  back in the bed it lay in; a **dropped connection** leaves it standing,
  frozen, with no bound.
- **Places to sleep.** The general store's bed, the Duncan Hall dorm bed, the
  infirmary cot, the campfire, the tub, an armchair. **No bed is warm** (the
  field exists; only the campfire and the tub use it). **No bedroll, no
  nightwear, no inn, no room for rent.** The bedroom archetype's own comment
  promises offline rest that today stops after twenty minutes.
- **Species** declare a day rhythm (diurnal, nocturnal, crepuscular,
  cathemeral, aperiodic) that nothing reads; nothing says whether a body
  sleeps at all.
- **In flight.** cast-in-winter (at finalize) rewrites the body's heat budget
  (clothing per part, shivering, the warmth of a rest place) and narrows the
  away-gap guard to *"every body but a player's"* — leaving the player's
  guard, deliberately, for this build. It also dresses Cast in work and
  off-shift sets; homes, beds and sleep for the Cast are its non-goal,
  pointing here and at household-lifecycle-slate.

**Therefore what is genuinely new here is:** the asleep state and what it
blocks and keeps; one wake reconcile that bills the away time as a bounded
night for the player's body (retiring the player's away-gap guard); the
grace window after a dropped connection, then the drop counting as a
sign-out;
sleep pressure as the BODY row's fifth word; worn comfort and the night's heat
in rest quality; the night's sweat on the inner layer and the bed; a "does
this body sleep" declaration on species; and three pieces of content.

## Goals

- A player can lie down, **fall asleep**, chat over the aether while asleep
  (implant, headset or by nature), be **woken**, and wake.
- **Signing out is a night.** On return the body has slept where it lay, as
  well as that place allowed — and the player is told how the night was.
- **A dropped connection is forgiven briefly**, then it counts as signing
  out where the body stood — the night bills from there.
- **A night has a floor**: however long the absence, the body wakes no worse
  than hungry and thirsty, and a night never opens the dying arc.
- **The body says it needs sleep**: a word on the BODY row that rises with
  hours awake, cued once per worsening, and drains with sleep.
- **How well you slept follows from what was true**: the bed, how clean,
  what you wore, how warm the room.
- **A night leaves its traces**: the sweat is on the innermost layer you wore
  and on the bed's linen.
- **Others see a sleeper**, and a sleeper sees nothing of the room.
- **A species says whether its bodies sleep**; a body that doesn't has no
  pressure word and cannot be put to sleep.
- **Three goods exist**: a bedroll, a nightshirt, and beds with warmth.

## Non-goals

Each with its destination.

- **Inns, rooms for rent, "safe by contract"** → a content build on
  [insurance-slate](../slates/society/insurance-slate.md)'s innkeeper (the
  bed as a logout location; the innkeeper's liability).
- **A signed-out body staying in the world** (to be robbed while away) →
  [absent-body-slate](../slates/engine/absent-body-slate.md). Sign-out still
  removes the body; the sleeper at risk is one who is logged in or whose
  connection dropped.
- **A body that stays in the world when its player drops** — asleep or
  standing, what wakes it, who answers for it awake, and a player setting to
  choose it (*leave my body standing when I drop*), with its standing orders
  (*seek shelter first*) → absent-body-slate. Putting a dropped body to sleep
  only postpones that question: woken, it is an absent body awake (owner,
  2026-11-29).
- **NPCs and animals getting tired, and going to bed** → npc-behavior-slate
  and household-lifecycle-slate. Sleep pressure is the played body's only in
  this build (owner, 2026-11-29): a Cast with pressure and no way to sleep
  would read *exhausted* at its post forever. Note (owner): an NPC could
  sleep while it is off stage — the time out of the story is its night.
- **Sleep consolidating learning** (a good night banks the day's practice) →
  [wellbeing-slate](../slates/engine/wellbeing-slate.md) § 5 and advancement;
  no day bank exists to consolidate yet.
- **Dreams** → nowhere, deliberately. If a dream surface is ever built it is
  content, a place — never a channel the world uses to reach a sleeper.
- **A construct's charge as its rest** (Steward 6) →
  [daves-bar-slate](../slates/world/daves-bar-slate.md); this build ships the
  *does this body sleep* declaration it needs.
- **The Compact compelling logout** → wellbeing-slate.
- **Clothes slept in creasing and wearing** → textiles, if garment
  durability ever wants it.

## Placement

Kernel: the asleep state, the wake reconcile, sleep pressure and the BODY
row are what every body is (one `Species` row of data says whether it
applies). Content in the packs that already own the neighbors: the bedroll
and the nightshirt with the clothes and gear (`generic-objects`), warmth on
the bed rows where they live (`generic-objects`, `eternal-university`,
`terminus`), the general store's stock (`terminus`). **A second bed needs no
code.**

## Collisions

- **Every away-gap guard on the player's body** (metabolism, wounds and
  conditions, heat, breathing, mana, wetness) — and cast-in-winter's freshly
  narrowed guard, which merges first. Wound mending already bills the gap.
- **Everything that reads unconscious as asleep** — the `denning`
  condition's *deeply asleep*, anything refusing an unconscious actor.
- **The linkdead freeze** ([metabolism.md](../subsystems/metabolism.md),
  decided 2026-09-30 to go: a grace window, then a night priced bed >
  campfire > rough). This build is what removes it — a reversal, recorded.
- **`wind`** ("never fades while you are away") — a night does not fade it
  either; unchanged.
- **The beds**: the general store's bed, the dorm bed, the infirmary cot; the
  campfire and the tub; the bedroom archetype (its comment becomes true).
- **The BODY row and its shelf**: *tired* is breath's word; the pressure
  ladder needs its own.
- **The word "asleep"** already names dormant ships, rooms and holdings in
  code and docs; a player never sees those.
- **Steward 6** (not shipped) and the Constructa species rows — the first
  bodies that declare they do not sleep.
- **The directory** never lists a sleeping body's whereabouts (shipped:
  players are listed only by a published residence).

## Surface decisions

Each decided by the lens named; the owner's own words where they decided it.

### S1 · Asleep is a state of consciousness (lens 1)
A third state beside awake and unconscious, on the same axis — so everything
that already asks *is this body conscious* gets an honest answer, and a
sleeping body is not an unconscious one (it can be woken, it is not hurt).
*(physiology-slate 7d: sleep filters, it does not switch off.)*

### S2 · What sleep takes, and what it leaves (lens 1; owner on the phone)
Blocked: moving, acting with the hands, seeing or hearing the room, speaking
aloud. Open: aether talk — `dm`, `tell`, channels — through an implant, a
headset worn on the head, or attunement by nature; **not** through a phone,
which is held and read with the body. Never gated: the client (streams,
layouts, settings, help). *Sleep costs you your body, not your mind.*

### S3 · Nothing reaches a sleeper unasked (lens 4 — values)
A sleeper's open aether carries what they chose: their DMs, their tells, the
channels they joined. Nothing in the world addresses a sleeping body — no
notice, offer or broadcast is pushed into sleep. *(Owner, 2026-11-29,
recalling Schell's dream advertising: the attention company's answer is not
ours — `docs/design-lenses.md`.)*

### S4 · Falling asleep and waking (lens 2 — the command predicts it)
`sleep` puts you to sleep where you are — best lying in a bed, possible lying
anywhere, refused standing (*lie down first*). `wake` wakes you; `wake
<someone>` shakes another sleeper awake. One word each.

### S5 · What wakes a sleeper (lens 1)
Loud or meaningful, never quiet: being harmed, being shaken (`wake`), your
name spoken aloud in the room. Anything quieter — someone walking through,
talking of other things, a careful hand — does not, which is why sleeping in
the open is a risk and a bedroll by the fire is a gamble. *(physiology 7d:
the brain filters.)*

### S6 · Sleep pressure — the fifth word (lens 1; wellbeing § 5 governs 7d)
The BODY row gains a word that appears only when it says something:
*drowsy* · *weary* · *exhausted* (never *tired*, which is breath's). It rises
with time awake — slower or faster by the species' day rhythm and the time of
day — and drains with sleep, faster the better the night. A full waking day
reaches *weary*; staying up through the next night reaches *exhausted*, where
it stops. The cue follows the breath and pain rules: once per worsening, once
when it clears (*"You feel rested."*).

### S7 · What exhaustion costs a player (lens 4 — owner: (a), *"this is fine"*)
Felt, and slow: the body recovers endurance more slowly while weary or
exhausted. It never forces a played body to sleep, never refuses an act, and
never harms. *The bed is a service, never a leash.* Night pressure stays
where it was — light, concealment, fewer witnesses. Pressure is the played
body's only; NPCs and animals are a non-goal.

### S8 · Logout is a night (lens 1; absent-body-slate's direction)
Signing out is lying down to sleep where you are, in the posture you are in.
On return the time away is billed as one night there: pressure drained,
endurance recovered, wounds mended at that place's rest — and you are told
how the night was (*"You slept well."* · *"You slept badly — cold, and in
your armour."*). A body that signs out standing sleeps where it fell, on the
floor. *(Bed > campfire > rough is priced by the world, not by a rule.)*

### S9 · The night's floor (lens 4 — owner: absence must never starve you)
A full night (about eight game hours of sleep) does all a night can. Past
it, the body lies at a floor: it wakes **hungry and thirsty, never starving
or parched**, however long the absence. A night never opens the dying arc —
a body that lay down bleeding wakes weak, not dying. *(insurance-slate: the
cost of where you logged out is inconvenience, never "you died offline".)*

### S10 · A dropped connection is a sign-out, after a grace (lens 7; owner)
A connection that drops is forgiven for a long grace window — **two real
hours** by default, a setting (owner, 2026-11-29: *"at least 30 minutes
probably more like an hour or maybe 2 hours since that's the tentative
length of the livestream"*): a streamer whose connection drops mid-show
keeps their place. Through the window the body stands as it does today,
held as it was (the shipped linkdead hold), and reconnecting inside it
resumes exactly there. After the window the drop **counts as signing out
where the body stood, from the moment it dropped**: it leaves the world exactly
as a sign-out does, and the night bills from there on return (S8). Nothing
is left in the world to wake, rob or answer for. The shipped hold still
keeps a body in the world while it is fighting, dying, in water or being
carried — dropping is never an escape. *(Owner, 2026-11-29: a dropped body
put to sleep still needs an answer for when it is woken — and with that
answer, why sleep it? The in-world absent body, and a setting to keep it,
are absent-body-slate's. The linkdead freeze is bounded by the window
rather than removed: two real hours are a game day, and a body left
standing awake for a game day would be billed for a day it never lived.)*

### S11 · How well you slept (lens 1)
Rest quality, already the surface and how clean it and the floor are, adds
**what you wore** — derived from the clothing: rigid or heavy coverings
(plate, mail) and wet clothes make a poorer night, loose dry clothes cost
nothing; no garment is flagged *sleepwear* — and **the night's heat** —
cast-in-winter's heat budget for the body lying there under what it wore and
what the bed adds. A cold room in a shirt is a bad night; a quilt is a good
one.

### S12 · The night's traces (lens 1; pyjamas as a consequence)
A night's sweat lands on the innermost layer you wore and on the bed's
linen. A shirt slept in is a sweated shirt tomorrow; a nightshirt takes it
and goes to the wash. A bed slept in unwashed goes from clean toward soiled,
and a soiled bed already rests worse. Nothing is required before sleeping.

### S13 · Others see a sleeper (lens 3a)
Looking at a sleeping body says so (*asleep*); a sleeper's own `look` sees
nothing of the room (*you are asleep*) but their body row still speaks
(as pain's does, no light needed).

### S14 · Who sleeps (lens 1; mind-slate census row 11)
A species says whether its bodies sleep, separately from its day rhythm —
an aperiodic body may still sleep. One that does not has no pressure word
and answers `sleep` with *you do not sleep*. Every shipped species that
sleeps is declared so; the constructs are the first that do not.

### S15 · The goods (lens 6 — was the demand there first)
- **A bedroll** — carried, unrolled where you are: a better night than the
  bare ground, worse than a bed. The demand is the road — signing out away
  from home (absent-body-slate: *no bedroll exists, which gives it demand
  from nothing*).
- **A nightshirt** — loose, an inner layer: it takes the night's sweat.
- **Warm beds** — the beds that ship gain warmth (a quilt's worth); the
  general store sells the bedroll and the nightshirt beside its bed.

## Lens pass

1. **Pedagogy.** What it exercises: the two-process model of sleep (pressure
   and rhythm), why sleep is not unconsciousness, heat and clothing at night,
   hygiene's cycle. Every rule derives from what is already modelled; nothing
   is a table. **Discipline:** none new — no rest Discipline exists and none
   is needed; awareness and stealth meet at S5.
2. **Creative expression.** The ordinary case needs no code (a new bed, a new
   nightgown, a warmer quilt are rows); the bespoke case — a construct that
   charges, an inn — attaches at declared seams without breaking the rule.
3a. **Immersion.** A body that stood in a tavern three days without
   hungering was the fiction betraying itself; a body that slept is not.
   Waking is a transition with prose, not a flag.
3b. **Participation.** The economy gains a hole shaped like a bedroll, a
   nightshirt, a laundress's linen round, and — later — an innkeeper.
   *Can the polity do something we did not want?* Yes: build a dormitory and
   sell safe sleep — welcome.
4. **Values.** No logout tax (S8–S9), no leash (S7), nothing pushed into
   sleep (S3). These had no derivable answer and are decided.
5. **Continuity.** A bed answers `lie` and `sleep` in every epoch; a
   bedroll is a camp bed's ancestor; the aether tuner decides who talks in
   their sleep, epoch by epoch, with no new rule.
6. **Economy.** Produces rested bodies and soiled linen; consumes beds,
   bedding, laundry; who pays — the sleeper, with their choice of where. The
   demand (the absent body needs somewhere) was there first.
7. **Governance.** Judges nobody. The grace window is the fairness answer
   to a bad connection (S10). *Gap:* whether the Compact may compel a logout
   is wellbeing-slate's.

## The drive

Every step names its pace — `instant` · `short` (a jump of hours, up to a
game day) · `staged` · `span` (weeks) — and how it is asserted: `player`
(player verbs and tools) or `staged` (wizard setup is fine). The drive stands
in the test scaffold; a bed, a bedroll and a nightshirt are handed or placed.

### Blocking drive

1. **Asleep in a bed** — `instant · player`. Lie in a bed, `sleep`: *"You
   fall asleep."* The BODY row says so; `look` says you are asleep and shows
   nothing of the room.
2. **The body is taken** — `instant · player`. Asleep: `say`, `go`, `get`
   are refused (*you are asleep*).
3. **The mind is not** — `instant · staged`. With a headset worn, `dm` a
   friend and receive their reply while asleep. With only a phone, `dm` is
   refused (*your phone is in your hand, and you are asleep*).
4. **Seen asleep** — `instant · player`. Another player looks at you: *asleep*.
5. **Quiet doesn't wake you** — `instant · player`. Another walks through and
   talks of other things; you sleep on.
6. **Your name does** — `instant · player`. Another says your name aloud:
   you wake (*"Someone says your name, and you wake."*).
7. **Shaken awake; and waking yourself** — `instant · player`. `wake
   <sleeper>` wakes another; asleep again, `wake` wakes you.
8. **Harm wakes you** — `instant · staged`. A wound lands on a sleeper: awake.
9. **The body asks for sleep** — `short · staged`. Awake through a game day
   (clock jumps): the row says *weary*, the cue speaks once; through the next
   night, *exhausted*, and it stops there. Still on your feet, every verb
   works; endurance recovers more slowly.
10. **A night in a good bed** — `short · player`. Asleep in a bed through
    eight game hours: the pressure word is gone, *"You feel rested."* once,
    endurance recovered.
11. **Logout is a night** — `short · staged`. Lie in a bed, sign out, the
    clock jumps eight hours, sign in: you are still in the bed, told *you
    slept well*, rested.
12. **A bad night** — `short · staged`. Sign out on a cold floor in mail;
    return eight hours later: told *you slept badly* and why; less rested
    than step 11.
13. **The night's traces** — `short · staged`. After a night in a shirt, the
    shirt is sweated and the bed's linen marked; after a night in a
    nightshirt, the nightshirt took it and the shirt in the pack is clean.
14. **A soiled bed rests worse** — `staged`. A bed soiled by nights: the next
    night is poorer than in a clean one.
15. **The floor of a long absence** — `short · staged` (the staged twin of
    soak S1). Away three game days in day-long jumps (from a full stomach, hunger takes about 62 game hours): you wake hungry
    and thirsty, not starving or parched.
16. **A night never kills** — `short · staged`. Lie down with an open, bleeding
    cut and sign out; return eight hours later: alive, not dying.
17. **A dropped connection** — `short · staged`. Drop the connection (no
    sign-out) in the open, the grace window shortened by its setting for the drive: within it the body stands there;
    after it, the body is gone from the world as if signed out. Reconnect
    hours later: you wake where you stood, told how the night was (rough,
    on the ground). Drop mid-fight: the body stays, as today.
18. **A body that doesn't sleep** — `instant · staged`. A body of a species
    that does not sleep: no pressure word after a day awake; `sleep` →
    *you do not sleep*.
19. **Restart** — `short · staged`. A sleeper logged in and a weary player:
    restart the world; the sleeper is still asleep, the weary word still
    reads.
20. **Light** — `instant · player`. The new goods are looked at in a lit room
    and read as what they are; a sleeper's row speaks in a dark room.

### Soak drive

- **S1 · A month away** — `span · staged`. Sign out in a bed for thirty game
  days: you wake hungry and thirsty, rested, never starving. *(Twin: blocking
  15.)*
- **S2 · A week of nights** — `span · player`. Seven nights in one bed
  without washing or nightclothes: the linen soils night by night and the
  nights get worse; with a nightshirt changed and washed, they don't.
  *(Twins: blocking 13–14.)*

## Acceptance criteria

Observable from outside the code.

1. A player can lie down and `sleep`; asleep, body verbs are refused and the
   room is unseen; `wake` wakes them.
2. Asleep, aether talk works through an implant, a worn headset or by nature,
   and not through a phone.
3. Nothing reaches a sleeper that they did not ask for.
4. A harm, a shake (`wake <them>`) or their name spoken aloud wakes a
   sleeper; quiet does not.
5. Others see a sleeper as asleep.
6. The BODY row's pressure word rises with time awake, cues once per
   worsening, plateaus at *exhausted*, drains with sleep, and says *rested*
   once.
7. Exhaustion slows recovery and nothing else for a player.
8. Signing out and returning reads as a night where the body lay — told how
   it went, rested by how good the place, the clothes and the warmth were.
9. However long the absence, a body wakes no worse than hungry and thirsty,
   and never dying.
10. A dropped connection is held as it was for a grace window (two real
    hours by default), then counts as a
    sign-out where the body stood (never mid-fight, dying, in water or
    carried); reconnecting wakes it there after the night.
11. A night sweats the innermost layer and the bed; a nightshirt takes it; a
    soiled bed rests worse.
12. A species that does not sleep has no pressure word and cannot sleep.
13. A bedroll, a nightshirt and warm beds exist and are sold.
14. Sleep state and pressure read the same after a restart.

## Cross-references

- [sleep-slate](../slates/engine/sleep-slate.md) (reuse ledger) ·
  [physiology-slate](../slates/engine/physiology-slate.md) Part 7d ·
  [absent-body-slate](../slates/engine/absent-body-slate.md) ·
  [wellbeing-slate](../slates/engine/wellbeing-slate.md) § 5 ·
  [mind-slate](../slates/engine/mind-slate.md) M6 ·
  [insurance-slate](../slates/society/insurance-slate.md) (the bed as a logout location)
- [connection.md](../subsystems/connection.md) · [metabolism.md](../subsystems/metabolism.md) ·
  [harm.md](../subsystems/harm.md) · [thermal.md](../subsystems/thermal.md) ·
  [cleanliness.md](../subsystems/cleanliness.md) · [exertion.md](../subsystems/exertion.md) ·
  [aether-devices.md](../subsystems/aether-devices.md) · [furnishing.md](../subsystems/furnishing.md)
- In flight: cast-in-winter (merges first: the heat budget, the narrowed
  away-gap guard)
