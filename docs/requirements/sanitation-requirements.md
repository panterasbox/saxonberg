# Bodies and sanitation — requirements

**Kind:** feature
**Leads from:** kernel. **First consumer:** the Pantera's Box Lounge's restroom (downstairs) and its cellar reclaimer, in
this build. The Terminus test fixtures' house bathrooms are the second consumer; they drain to the shipped Wharfside outfall.
**Scope estimate:** about seven waves and about 36 blocking-drive steps. Packs touched: platform, generic-objects,
arcana, panterasbox-lounge, test-fixtures, the water pack. One shared mechanism changes: metabolism gains an output, so
the plan censuses metabolism's readers.

Every body turns what it takes in into waste. Relieving yourself is one short act, and what matters is where the waste
goes. The sink is the technology, and it changes from epoch to epoch: open ground, a chamber pot, a water closet to a
sewer, an arcane reclaimer. The waste never becomes an object. It lands as **dirt** (on a floor, the ground, your hands)
or as **liquid in a vessel** (a toilet bowl, a pot, a cup). The model the slates decided is that bodies are bodies and
the meaningful decisions are infrastructure and place, never a chore on a timer.

Seeds: [sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) §§ 1, 1a, 1b, 1c (designed);
[bathroom-slate](../slates/world/bathroom-slate.md) § *The restroom guideline* (decided);
[lounge-slate](../slates/world/lounge-slate.md) § *The restroom*. ⚠ [sanitation-slate](../slates/trades/sanitation-slate.md)
is litter, impound and salvage. It is not in this build.

Also in this build, because it owns the metabolism code (the owner, 2026-12-21, by the orchestrator's dispatch):
**#364** (a muted accused dies of dehydration ~10 game-hours after a full nourish) and **#317** (a cold, shivering body
burns less food than a warm one).

## What already exists

- **Metabolism** tracks satiation, hydration and endurance, toxin burdens and blood alcohol. It shows *hungry/thirsty*
  through the body's felt ladder (the `BODY` shelf row and one-line cues, the sleepiness pattern). It has **no output**:
  food is "consumed into the abstraction", and `vomit` is the only way anything leaves. ⚠ Three written *nevers* stand
  against this build: `metabolism.md` § *Deliberately not modeled* ("will not become one"), `furnishing.md`'s bathroom
  row ("no waste, as a standing decision"), and the toilet row, whose test asserts it does nothing.
- **Cleanliness** ships the rest of the waste chain. Dirt is state by kind (`manure` is a film carrying E. coli, with an
  odor). Hands take deposits. The floor bands are *clean · marked · soiled · filthy*. A filthy floor smells and breeds
  pests. You `sweep` into a heap and `dispose` it into a midden, which becomes compost.
- **Washing**: a bare `wash` washes your hands; `wash <garment> in basin`; `bathe`. Clean hands are already the medic's
  rule.
- **Water**: the watershed ships the **disposal conduit** ("a sewer is the same object reversed") and contamination by
  kind downstream. Terminus's Wharfside outfall is a working one. Water supply ships plumbed taps (`PlumbedMixin`);
  **drains are not modelled.**
- **Fixtures**: the bathroom room and archetype (basin and tub real, toilet prose); the midden; the TPA booth, a
  one-at-a-time lockable enclosure you `go booth` into and `out` of.
- **The lounge** runs its water and lights on the cellar's mana. It has **no restroom** today.
- **Sleep and absence**: a felt sleepiness ladder, the urge-wakes-a-sleeper rule for needs, logout as a night with a
  floor, the pause freezing a body.
- **Disciplines**: `domestic-services` (cleaning). No sanitation discipline.

**Therefore what is genuinely new here is** a body that produces waste and feels it, one verb to relieve yourself, the
toilet and chamber pot made real, a building's drain onto a sewer, and the lounge's reclaimer. The restroom with stalls
and basins is mostly composition of what ships. The reuse ledger is in the sanitation-and-pollution slate (*Reuse ledger
for the plan*).

## Goals

- Every body that eats and drinks produces waste by its physiology. Drink more and you go more; sweat more and you go
  less; alcohol and coffee make you go sooner. A body's size scales what it holds. Each species declares whether it does
  this.
- A person feels the need in words that get more pressing, and can always hold it, uncomfortably, until the limit.
- **The bowel fills from what digestion leaves behind**: food mass not absorbed as water, carbohydrate, sugar, fat or
  protein. That remainder is fiber and roughage, so bread and prunes leave more than milk, with no new nutrient on any
  food row.
- **A gut infection is diarrhea, and its waste carries it.** An infection's hydration drain leaves by the bowel: the
  need comes urgently and again and again, and the waste carries the pathogen onto your hands and into whatever takes
  it (a floor, the ground, a toilet's sewer). Unwashed hands pass it on to what you handle, food included: the
  fecal-oral loop, the cholera lesson.
- **Your urine tells your hydration**, to you alone: pale, yellow, dark.
- A pressing need weighs on the mind: it slows equanimity's recovery, as hunger does (`mind.md`).
- At any toilet, relieving yourself is one quick act. Where there is no toilet you can still go, and the consequence is
  honest.
- A water closet flushes its load down its building's drain to a sewer, and the sewer's outfall carries it into the
  river's shipped contamination model. The lounge's toilets drain to a reclaimer that unmakes the waste on mana.
- Using a toilet dirties your hands a little, and washing them is the fecal-oral lesson, taught by what dirty hands do.
- **Everywhere people stay has somewhere to go.** Every indoor place answers *where do you go here*, and a drop-in
  restroom behind a door makes the answer cheap for any author, so facilities are common enough for roleplay.
- The Pantera's Box Lounge has a working restroom downstairs: lockable stalls and basins, soiling over time and tidied.
- NPCs and animals relieve themselves by the same body.
- #364 and #317 are fixed. A muted body drinks and lives; a shivering body burns more food than a warm one.

## Non-goals

- **The privy pit, seepage into a well, the cesspit and the night-soil trade** → the frontier
  ([sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) § 1's table and § 3). No alpha
  place needs them.
- **Saxonberg's Tidewater, its intake, outfall and embankment, and the city's restrooms** → the next content build
  (saxonberg-city-slate § 8n; bathroom-slate § *The restroom guideline* 4). Content waits (the owner, 2026-12-21).
- **Market Street's toilets** — unmodelled, deliberately (§ 1c.4).
- **Lactose intolerance** → the lineage slate's inherited taste loci (lactase persistence), then a row on milk.
- **Laxatives, constipation, opiates** → the pharma slate. **Oral rehydration** (water, salt and sugar) → the medical
  slate. **Asparagus, beet and spicy food** → flavor content later.
- **Urinalysis** (analyzing urine) and urine's industrial uses (fulling, tanning, saltpeter) → the medical and pharma
  slates, and the trades that buy it.
- **Litter boxes and housetraining** → [pets.md](../subsystems/pets.md)'s next build. Until then a pet goes where it
  stands.
- **Air pollution, eutrophication, externality economics, the sanitary institution** →
  sanitation-and-pollution-slate §§ 2, 4, 5, 6.
- **Restroom archetypes, the bathhouse, the mirror, and who may use which restroom** → bathroom-slate. The kernel ships
  no access rule, deliberately.
- **A queue for an occupied stall or door** — nowhere for now. Occupied means you wait and try again.
- **A multi-occupant drop-in restroom** — nowhere for now; a restroom for a crowd is staged content.
- **Other drop-in rooms** (a changing room, a supply closet) → the pattern is named here and recorded in
  [bathroom-slate](../slates/world/bathroom-slate.md); each later archetype is its own decision.
- **Answers for Saxonberg, Market Street and the rest of the launch world** → the next content build, which drives the
  place check's ceiling to zero.
- **A law requiring businesses to provide restrooms** → the floor's to legislate; the place's answer is what such a law
  would read.

## Placement

- **The body's output and the urge** — kernel. Any private copy of the game with bodies wants this. It is physiology on
  metabolism, and the setting decides whether it is on (Defaults, below).
- **The `relieve` verb** — kernel (platform pack). It is innate, like `vomit`.
- **The water closet, the chamber pot and a building's drain** — the commons (`/stuff`, generic-objects) and the water
  pack's disposal side. A second restroom is rows only; no pack code.
- **The restroom door and the drop-in restroom** — the commons (generic-objects), on the shipped minted-zone and
  deferred-destination machinery (the dorm's pattern). A restroom door anywhere is one row.
- **The place check** (every indoor place answers) — a content gate over every pack's places.
- **The reclaimer** — the arcana pack (`/system/arcana`), because it is a working priced by arcane science. A second
  reclaimer is a row.
- **The lounge's restroom** — the panterasbox-lounge pack's content.
- **Feces and urine as dirt kinds and bulk materials** — rows beside `manure` in the commons.

## Collisions

- **The lounge's anchor room** gains a stair down. The lounge is a warren with budded rooms; the restroom joins the
  cellar level beside the cistern and the mana converter. Steward 6's rounds already tidy the lounge, and now include the
  restroom.
- **Dave's Bar** shares the lounge's restroom (bathroom-slate 4). Dave's staff are the food-safety case: a bartender
  steps away to the restroom and washes up before serving.
- **The toilet row** stops being prose. Every place cloned from the bathroom archetype gets a working toilet: Seznick
  House and the Hinkley Hills homes in the test fixtures. They have no drain, so the build gives the Terminus fixtures'
  homes one, to the Wharfside outfall.
- **The prison cell** ([prison-slate](../slates/society/prison-slate.md) § 0i) is content that waits. Its toilet is a
  water closet like any other.
- **The soak drives**: every long clock jump now fills bladders. Drives that jump time with a logged-in body meet the
  urge, the wake and the limit. The plan censuses them.
- **The bathroom capability archetype's `relief`** (presence: toilet) becomes a real affordance.

## Where you go — every place answers

**Every indoor place answers one question: where do you go here?** The answer is inherited from the building or the
district, so an author writes it once. There are four answers:

| answer | what it is | what `relieve` does |
|---|---|---|
| **a staged restroom** | an authored room behind a restroom door: the lounge's stalls and basins, a home's bathroom | you go in and use a real toilet |
| **a drop-in restroom** | a restroom door with no room authored behind it. The door **mints its own restroom** the first time someone goes through | you go in and use a real toilet, the same as staged |
| **elsewhere** | none here, one nearby: the dorm's restroom down the hall, a city's public convenience | it tells you where |
| **none** | nothing for the public | it says so, names the nearest elsewhere if there is one, and offers `in` and `here` |

**The restroom door** is one kind of way. A player knows it by its sign (*a door marked RESTROOM*, *a WC door*, *a door
marked STAFF ONLY*). The game knows it by its kind, declared on the door, so nothing has to load the far side to answer
*is this a restroom*. A closet door is just a door. Staff-only is the door's lock and the house rule, which ship.

**The drop-in restroom** (the owner, 2026-12-21: *"just mint them a restroom … some general purpose drop in you can give
players and NPCs"*):
- one generic WC, minted **per door**, the first time anyone goes through: a toilet, a basin, a light, and the way `out`;
- **its own zone, with no direction.** It does not pretend to sit anywhere in the host's plan, and `out` is the only way
  back. An author who wants a restroom built into their plan stages one;
- **one occupant at a time.** The door holds one; *occupied* means you wait;
- **plain enough to fit anywhere**: no window, no view, no style. It reads right behind a café counter or a bank's staff
  door;
- **its waste goes where the host place drains**: the place's sewer or reclaimer. A place with neither gets a toilet
  that won't flush;
- **it keeps nothing.** Empty, it restages clean, so it needs no cleaner and never fills with dirt. A staged restroom
  keeps its state and soils like any room;
- **the pattern repeats**: a drop-in room behind a door, minted per door. The restroom is the first; others come one at a
  time.

**Where one belongs** — the recommended format (bathroom-slate § *The restroom guideline*, now with an answer per place).
The **place check** requires every indoor place to resolve an answer, even an explicit `none`; *which* answer stays the
author's. ⭐ It starts as a **ceiling at today's count** of places with no answer (the owner, 2026-12-21: *"yes
ceiling it, content build drives it to zero"*): this build answers the lounge and the test-fixture places its drive
uses, the count may only fall, and the next content build drives it to zero:

| place | public | staff |
|---|---|---|
| a home or apartment | a staged bathroom (the archetype ships) | — |
| a dorm or boarding house | elsewhere: a shared restroom on the floor, staged | — |
| a place you stay: a bar, a café, a theater, a courtroom | a restroom: drop-in, or staged once it is big or crowded | the same |
| a place you pass through: a bank, a shop, a ticket window | none, pointing at the nearest elsewhere | a drop-in behind a staff door |
| anywhere food is made | — | a basin; staff wash up |
| an urban district | the city's choice: a public convenience, staged or drop-in | — |
| the wild | the ground | — |

⭐ **A city's public convenience is the elsewhere answer for every public place in its district that has none.** That is
how a city makes facilities common, and a city that builds none gets *customers only* signs and alleys
(bathroom-slate 3).

**The backstop**, as the null location is sleep's: outdoors you can always go on the ground, and anywhere `in <vessel>`
and `here` still work. Nobody is ever unable to relieve the need. The answers make sure that where people stay, they
never have to.

## The surface

### The command sheet

| syntax | does |
|---|---|
| `relieve` | relieve yourself at a toilet in reach: the one you stand at, or the one in the stall you're in |
| `relieve in <vessel>` | into a vessel you hold or stand by: a chamber pot, a bucket, a cup |
| `relieve here` | where you stand: on the floor or the ground |
| `relieve --bladder` · `relieve --bowel` | only that one, with any of the above; the bare verb does whatever is due |
| `go restroom` · `out` | shipped `go`/`out`: through a restroom door, staged or drop-in, and back |
| `go stall` · `out` | shipped grammar (the booth's), unchanged: step into a free stall, step out |
| `lock stall` · `unlock stall` | shipped `lock`/`unlock`, from inside |
| `wash` | shipped: bare `wash` washes your hands |
| `pour <pot> into <toilet>` · `pour <pot> into midden` | shipped `pour`: empty a chamber pot |

One verb, `relieve`. It empties whatever is due: bladder, bowel or both. A vessel that holds only liquid (a cup) takes
only the bladder's share, and anything else stays due. It takes a few seconds and can be interrupted.

### How a person gets the verb

**Innate**: every embodied, conscious person has `relieve`, as they have `vomit`. Its *where* comes from what is in
reach: a toilet, a vessel, or the floor (`here`). A body that does not produce waste (its species declares none) is told
so.

### The transcript

The urge, as the body's felt ladder. Each line speaks once, on the way down, and the `BODY` shelf row shows the band:

```
You could use a restroom.
You really need to go.
You need to go now.
```

At a toilet:

```
> relieve
You use the toilet, and flush. Your urine is pale.
That's better.
```

The urine line reads your hydration: *pale* (well watered) · *yellow* · *dark* (you're short of water, at the line
where you'd read *thirsty*). It is said only when the bladder was emptied, and only to you.

With a gut infection (salmonella, say), the urge comes fast and comes back:

```
Your stomach cramps. You need to go now.
> relieve
You use the toilet, and flush.
…
Your stomach cramps. You need to go now.
```

In the lounge restroom:

```
> go stall
You step into the stall and close the door.
> lock stall
You lock the stall.
> relieve
You use the toilet, and flush.
That's better.
> out
You unlock the stall and step out.
> wash
You wash your hands at the basin.
```

A drop-in restroom behind a café counter:

```
> look
… A door marked RESTROOM stands at the back.
> go restroom
You go into the restroom.
A small, clean restroom: a toilet, a basin under a mirror, a light. The only way is out.
> relieve
You use the toilet, and flush.
That's better.
> wash
You wash your hands at the basin.
> out
You come out of the restroom.
```

Where there is none:

```
> relieve
There's no restroom here. The nearest is the public convenience on the Square.
`relieve in <vessel>` or `relieve here` goes anyway.

> relieve
There's no restroom here. The restroom is down the hall.

> go restroom
The restroom is occupied.
```

Refusals and empty cases:

```
> relieve
You don't need to go.

> relieve
There's no toilet here. `relieve in <vessel>` or `relieve here` goes anyway.

> go stall
That stall is occupied.

> relieve in cup
You fill the cup.                          (bladder only; the bowel, if due, stays due)

> relieve in pot
You use the chamber pot.

> relieve in pot
The chamber pot is full.

> relieve here
You relieve yourself where you stand.

> relieve
The toilet won't flush.                    (no water, or the reclaimer has no mana; the bowl keeps it)

(a species that declares none)
> relieve
You don't do that.
```

At the limit, the body will not wait (no command; it happens):

```
You can't hold it any longer.
```

Your worn underlayer and the floor under you are soiled. The need clears.

Asleep:

```
You wake. You need to go now.
```

After a logout of a night or longer:

```
You could use a restroom.                  (on the first beat after login, like waking hungry)
```

### What others see

- A restroom door: *Mara goes into the restroom.* · *Mara comes out of the restroom.* Nothing from behind it.
- At a toilet in the open (a home): *Mara uses the toilet.* · *The toilet flushes.*
- A stall: *Mara steps into a stall.* · *Mara steps out of a stall.* Nothing from inside it beyond *The toilet flushes.*
  — never the output.
- `relieve in <vessel>` in company: *Mara uses the chamber pot.*
- `relieve here`: *Mara relieves herself.*
- The limit: *Mara can't hold it any longer.*
- An NPC: *Dave steps away to the restroom.* … *Dave washes his hands and comes back to the bar.*
- **Smell**: a soiled floor, an unflushed bowl or a full pot smells, plainly, on `smell` and as the room's air (as manure
  already does).

### Names

`relieve` (verb). The urge bands: *could use a restroom · need to go · need to go now*, and *the limit*. On the `BODY`
row: *restroom*. Things: *toilet* (the water closet), *restroom door* (its sign says *RESTROOM*, *WC* or *STAFF ONLY*), *the restroom*, *chamber pot*, *stall*, *restroom*, *basin*, *the reclaimer*, *the
drain*. Dirt kinds: *urine*, *feces*, beside the shipped *manure*. Bulk: *urine*, *waste* (a flushed or potted load).

### Defaults and settings

- **On by default**, for every body whose species declares it. An app setting turns it off for a whole game (a private
  copy may not want it). Off means no output, no urge and no verb line.
- **The limit is long**: most of a game day of ignored warnings past *need to go now* (the slate's alpha lean, because
  the alpha has no laundry service).
- **Rates derive** from intake and the one clock (4.25×), about two trips in a two-hour session. No separate dial per
  rate.

### Costs and who may

- **Free.** A flush draws a little water from the supply. The lounge's reclaimer draws the cellar's mana, at a price
  derived under arcane science's rules (conservation holds globally).
- **Who may use a toilet**: anyone who can reach it. The kernel ships no access rule; house rules and law govern.
- **A stall** is one at a time. A paused body never holds one: the stall releases it.

### What happens on its own

- **The bladder and bowel fill** as you digest, for every embodied body in time. Frozen when logged out, dropped, idle
  or paused (absent-body-slate § *Three ways*), except that a logout accrues **a night's worth at most**.
- **The urge speaks**, each time the band deepens.
- **The urge wakes a sleeper** at *need to go now*.
- **A gut infection drives the bowel**: its hydration drain becomes water in the bowel, so the need jumps to *need to go
  now* and returns while the infection runs. Whatever the waste lands on — your hands, a floor, the ground, a sewer's
  load — carries the pathogen. Hands carrying it contaminate what they handle (food you serve or cook, a wound you
  treat) until washed.
- **A pressing need slows equanimity's recovery** — a new mind feed, `relief`, beside `hunger · thirst · tiredness ·
  pain · cold · heat · filth`: a drag from *need to go* (more at *need to go now*), never a spend — discomfort, not fear.
  Relieving yourself only removes the drag; there is no bonus for going. The limit's soiling feeds the shipped `filth`.
- **The limit fires** once, past the long hold.
- **A water closet flushes** as part of `relieve` when its supply and its sink both work.
- **The reclaimer unmakes what reaches it** on the cellar's mana, continuously. With no mana, what reaches it waits, and
  the toilets won't flush.
- **Using a toilet leaves a little on your hands**, and a little on the restroom's floor over many uses. The room soils
  like any floor.
- **An NPC on stage takes a restroom task** when its need rises, as it does for sleep, and washes up after. Off-stage
  bodies are out of time.
- **An animal goes where it stands** when its need is due: outdoors onto the ground (fertility), indoors onto the floor.

### The law's notes

- No institution's law changes. **Public indecency** and **restrooms for customers** stay content: a locality's law or a
  house rule, through the shipped house-rules and harm machinery. Soiling another's place or person is harm on the
  accountability ledger, which ships.

### The author's surface

- A **species row** declares whether its bodies produce waste (`none` for a shade or a construct), as it declares sleep.
- A **place's answer** — inherited from its building or district: a restroom door here, the elsewhere it points at, or
  `none`. The place check refuses a place with no answer.
- A **restroom door** is one row: with a room behind it (staged) or without (drop-in). Its sign is its words. Staff-only
  is its lock.
- A **toilet row** names its sink: its building's drain (a water closet), or none (an unplumbed toilet doesn't flush).
- A **place's drain**: a building is on its extent's sewer, or on a reclaimer. Authored like the supply side.
- A **chamber pot** is a vessel row. A **stall** is an enclosure row, the booth's pattern.
- A **reclaimer** is a fixture row with its mana source.

### Who carries it

- **Players, Cast and Extras**: yes, the same body. The mind feed reaches whoever has a mind (players, Cast, kept
  animals, beasts) by the species row's `mind:` list: `kind/hominid` and `Animal` gain `relief`; a shade and the
  constructed people declare no feeds.
- **Animals**: yes; they go where they stand. Pets' litter boxes come later.
- **Shades, constructs, the undead and any species that declares none**: no, by the species row.
- **The holodeck's parked field body**: frozen, as a pause.

### The examples it ships

| consumer | the story it tells | lens |
|---|---|---|
| the lounge restroom: stalls, basins, a stair down from the anchor room | the bar restroom downstairs; occupied means wait; wash your hands | 3a, 1 |
| the cellar reclaimer | the lounge is outside every world and has no river, so its waste is unmade on mana: the one magical system of a place outside everything | 1 (arcane science), 5 |
| a Terminus home's toilet to the Wharfside outfall | the water closet is mostly wiring: flush → drain → sewer → the river downstream | 1, 5 |
| a drop-in restroom behind a Terminus café's counter | a restroom is one row for any author: the common case, no plan needed | 2 |
| a Terminus shop with none, pointing at a Terminus public convenience | where you pass through, there is none; the city's convenience serves the street | 1, 7 |
| a chamber pot (generic-objects) | the oldest sink: a vessel you empty somewhere, and where you empty it matters | 5 |
| Dave washing up | food safety is the fecal-oral lesson, not flavor | 1, 3b |
| salmonella's diarrhea | the fecal-oral loop: a sick cook who doesn't wash makes the next person sick | 1 |
| prunes and bread vs milk | fiber is what you don't digest, and it is what fills the bowel | 1 |
| the urine line | pale or dark is how people actually check their water | 1 |
| a cup | you can pee into a cup: urine is a liquid any vessel holds | 1 |
| *breaking the seal* | alcohol and coffee are diuretics: true physiology at Dave's Bar | 1, 3a |

### The screen

The `BODY` shelf row gains a *restroom* line when the need is at least *could use a restroom*, the same way sleepiness
shows. Watch mode shows it as a quiet status mark only, never a line over the video.

## Surface decisions

1. **One verb, `relieve`, not two.** It empties what is due. Two verbs (urine and feces) would be crude and make the
   player manage a split nobody needs. The cup is the one place the split shows, and it falls out of what a cup holds.
   *Lens 2.*
2. **The flush is part of the act.** A separate `flush` verb is a chore with nothing to decide. What matters is whether
   the toilet *can* flush (water, sink), and a toilet that can't, says so. *Lens 1.*
3. **Stalls reuse the booth.** `go stall`, `out`, `lock`: one-at-a-time enclosures already ship. No queue; *occupied*
   is the honest wait. *Lens 2.*
4. **`relieve` refuses with no toilet in reach and says how to go anyway.** The engine never forbids. It makes going on
   the floor a choice you name (`here`), not an accident of a bare verb. *Lens 4 (soft limits).*
5. **The limit soils you and the floor, and clears the need.** It is plain, never humiliating; one line to the room.
   Garments wash with the shipped `wash`. *Lens 3a, 4.*
6. **Privy, cesspit and seepage wait for the frontier.** No alpha place needs them, and the well-fouling privy wants the
   groundwater law the frontier brings. *Scope by verification.*
7. **A drop-in restroom is a real room, never an off-stage step.** The owner, 2026-12-21: *"I dont really like moving
   players to null deliberately … why not just mint them a restroom."* A player reasons about where they are; a
   minted room keeps that honest. *Lens 3a.*
8. **The drop-in has its own zone and no direction.** Direction cannot be derived for a room the author never placed,
   so it does not pretend; `out` is the only way. *Lens 2.*
9. **One occupant per drop-in; keeps nothing.** Multi-occupancy and a dirt record wait for staged content, where an
   author chose them. *Lens 2.*
10. **The place check demands an answer, not a restroom.** The author keeps every option, including `none`; only the
    question cannot be skipped. *Lens 2, 4 (enable, never impose).*
11. **`--bladder` and `--bowel` let a player choose** what the bare verb would pick (R9). *Lens 2.*
12. **The need is a mind feed, a drag and never a spend** (the owner, 2026-12-21). The slate routed the urge through
    the discomfort channel, which is the mind's feeds; a drag frays you only alongside something else, and relief is no
    reward, so going never becomes a loop to farm. *Lens 1, 4.*
13. **Fiber is derived, not authored**: the undigested remainder of a food's mass. No nutrient tag is added; a food
    row's mass and macros already answer it. *Lens 1, 2.*
14. **A gut infection's water leaves by the bowel, and the waste carries the pathogen.** The infection rows already
    drain hydration; this gives the drain somewhere to go and closes the fecal-oral loop through hands, floors and the
    sewer. *Lens 1.*
15. **The urine line is the player's own hydration read** — three words on the shipped hydration lines, to you alone.
    *Lens 1, 3a.*
16. **The reclaimer, when out of mana, backs up the toilets rather than failing silently.** That is the honest
   consequence, and it makes the cellar's mana budget legible. *Lens 1, 6.*

## Lens pass

The slate's 2026-12-12 pass (sanitation-and-pollution § 1b) stands; this scope adds:

1. **Pedagogy** — water balance (in = out, sweat the difference); diuretics; the fecal-oral route through hands; the
   sewer's outfall downstream. Dominant: *where waste goes decides who gets sick.* Invariant.
2. **Expression** — no new item kinds: dirt rows, bulk materials, fixture rows. A second restroom, reclaimer or sewer is
   rows. Grain: the restroom guideline.
3a. **Immersion** — the restroom downstairs, the stall door, the flush; waste shows as a floor's state and a smell,
   never objects. **3b. Participation** — the staff washing up; Steward's rounds; later the plumber, the attendant, the
   night-soil man.
4. **Values** — your own squalor is yours; fouling another's is harm; the narrator is plain. The kernel ships no
   facility-access rule. Invariant.
5. **Continuity** — pot → water closet → reclaimer: the same act, a different sink. The verb answers the same on every
   rung.
6. **Economy** — consumes water and mana; Steward's labor. The fertilizer and urine trades wait for the frontier.
7. **Governance** — house rules and public-indecency law are the localities'; soiling is harm on the shipped ledger.

## The drive

Each step is tagged with its pace (`instant` · `short` · `staged` · `span`) and how its assertion is made (`player`
means player verbs only; `staged` means wizard setup is fine).

### Blocking drive

1. `instant` `player` — A fresh character in the lounge: `relieve` → *You don't need to go.*
2. `short` `player` — Drink two pints at Dave's Bar; jump about an hour. The first cue *You could use a restroom.*
   arrives sooner than for a character who drank water (*breaking the seal*). The `BODY` row shows *restroom*.
3. `instant` `player` — `look` in the anchor room shows the way down; go down to the restroom; `look` in its own light
   (stalls, basins, the smell of a clean room: none).
4. `instant` `player` — `go stall`, `lock stall`, `relieve` → *You use the toilet, and flush.* *That's better.* `BODY`
   clears.
5. `instant` `player` — A second character in the room sees *Mara steps into a stall.* … *The toilet flushes.* … and
   nothing else.
6. `instant` `player` — The second character tries `go stall` on the occupied one → *That stall is occupied.*
7. `instant` `player` — `out`; your hands are dirtied (`look` at your hands shows it); `wash` at the basin cleans them.
8. `instant` `staged` — The reclaimer received the load and unmade it; the cellar's mana fell by the derived price.
9. `instant` `staged` — Drain the cellar's mana; `relieve` in a stall → *The toilet won't flush.* The bowl smells. Restore
   the mana: the next flush clears it.
10. `instant` `player` — With no toilet in reach (the lounge commons): `relieve` → the no-toilet refusal naming `in` and
    `here`.
11. `instant` `player` — `relieve in cup` → *You fill the cup.* The cup holds urine (`look cup`). A due bowel stays due.
12. `instant` `player` — `relieve here` → the floor is soiled (`look` shows it; `smell` names it). `sweep` and `dispose`
    clear it.
13. `staged` `player` — Stage a body at *need to go now* plus the long hold: the limit fires once, *You can't hold it any
    longer.*; the underlayer and floor are soiled; the room sees one line. `wash <underlayer> in basin` cleans it.
14. `instant` `player` — A Terminus café: `look` shows *a door marked RESTROOM*; `go restroom` enters a minted
    restroom (`look` in its own light); `relieve`, `wash`, `out`.
15. `instant` `player` — A second character tries `go restroom` while the first is inside → *The restroom is occupied.*
16. `instant` `staged` — The café's flush reached the café's drain and showed up as Terminus's outfall load.
17. `instant` `player` — A Terminus shop with none: `relieve` names the public convenience; walk there and use it.
18. `instant` `staged` — The drop-in restroom, left empty and dirtied by staging, restages clean.
19. `instant` `staged` — The place check: a place with no answer is refused by the content gate; explicit `none`
    passes; the count of places with no answer is at or under the ceiling.
20. `short` `player` — Asleep in the lounge with a rising need: the urge wakes you (*You wake. You need to go now.*).
21. `short` `player` — Log out for a long night and back in: *You could use a restroom.* on the first beat, and no more
    than a night's worth accrued.
22. `instant` `staged` — Pause a body inside a locked stall: the stall releases it.
23. `instant` `player` — A chamber pot (a Terminus home): `relieve in pot`; `pour pot into toilet`; the pot is empty.
24. `instant` `player` — A Terminus home's toilet: `relieve` flushes; the Wharfside outfall's organic load rose
    downstream (read through the shipped reading).
25. `short` `staged` — Dave on stage with a rising need: *Dave steps away to the restroom.* … *Dave washes his hands and
    comes back to the bar.*
26. `short` `staged` — An animal indoors with a due need soils the floor where it stands; outdoors, the ground.
27. `instant` `staged` — A species that declares none (a shade): no urge ever; `relieve` → *You don't do that.*
28. `instant` `staged` — **#364**: mute a character and open a case against them; nourish; jump ten game hours: alive,
    and hydration fell at the ordinary rate.
29. `short` `staged` — **#317**: two bodies, one warm and one shivering in cold air, eight game hours: the shivering body
    spent more satiation.
30. `short` `staged` — A body at *need to go now* recovers equanimity more slowly than the same body after
    `relieve` (read through the shipped mind reading); a shade's equanimity is untouched.
31. `instant` `player` — Two characters: one eats bread and prunes, one drinks milk of the same mass; the first's bowel
    is fuller after digestion (the urge arrives first).
32. `instant` `player` — Well watered, `relieve` says *pale*; staged short of water, it says *dark*.
33. `short` `staged` — Infect a character with salmonella: the need jumps to *need to go now* and returns; each
    `relieve` drains hydration as the infection's water; the character's hands carry salmonella afterwards.
34. `instant` `staged` — That character, unwashed, serves a drink: the drink carries the pathogen. Washed first, it
    does not.
35. `instant` `staged` — The infected waste in a staged toilet's sewer load, and on a floor via `relieve here`, carries
    the pathogen.
36. `instant` `player` — **Restart** the world: a body's bladder and bowel, a soiled floor, an unflushed bowl, a cup of
    urine and a locked stall's state come back as they were (an empty stall comes back unlocked and free). The café's
    door leads to the same minted restroom, empty and clean.

### Soak drive

- `span` — a week of ordinary play in the lounge: the restroom soils and Steward's rounds keep it short of *filthy*.
- `span` — a character played across several sessions over days: the urge fits a session (about two trips) and never
  nags off-session.
- `span` — the Terminus outfall's load over a game week of a house's use, against the river's shipped decay downstream.

## Acceptance criteria

- A player who drinks gets the urge in words, and a player who drinks alcohol gets it sooner.
- A player can relieve themselves in the lounge's restroom, in a stall that locks and that nobody else can enter while
  they're in it.
- Nobody else perceives more than a stall door and a flush.
- A player in a café sees a restroom door, goes in, and finds a working restroom of one; a second player waits.
- A player in a shop with no restroom is told where the nearest one is.
- Every indoor place in every pack has an answer to *where do you go here*.
- A player's hands are dirty after the toilet and clean after `wash`.
- With nowhere to go, the player can still go (into a vessel, or where they stand), and the floor or vessel shows it and
  smells.
- A player who ignores the urge for most of a game day meets the limit once, plainly.
- The urge wakes a sleeper. A player logging in after a night wakes needing to go, never past a night's worth.
- The lounge's toilets stop flushing when the cellar's mana runs out, and say so.
- A Terminus house's toilet shows up downstream as the river's load.
- Dave steps away to the restroom and washes up.
- An animal soils the floor it stands on.
- A shade never needs to go.
- A muted, accused character does not die of thirst after a full nourish.
- A shivering body burns more food than a warm one.
- A player who eats roughage goes more than one who drinks milk.
- A player sees how well watered they are when they relieve themselves.
- A player with salmonella has diarrhea, and a cook who doesn't wash afterwards passes it on through the food.
- A player who badly needs to go steadies more slowly, and steadies normally again once they've gone.
- Everything above survives a restart.

## Cross-references

- [sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) §§ 1–1c
- [bathroom-slate](../slates/world/bathroom-slate.md) § *The restroom guideline*
- [lounge-slate](../slates/world/lounge-slate.md) § *The restroom*, § *Cleanup*
- [absent-body-slate](../slates/engine/absent-body-slate.md) § *Three ways to be in the game*
- [metabolism.md](../subsystems/metabolism.md), [cleanliness.md](../subsystems/cleanliness.md),
  [watershed.md](../subsystems/watershed.md), [water-supply.md](../subsystems/water-supply.md),
  [furnishing.md](../subsystems/furnishing.md), [exertion.md](../subsystems/exertion.md) (the felt ladder, the `BODY` row),
  [sleep.md](../subsystems/sleep.md), [arcane-science.md](../arcane-science.md)
