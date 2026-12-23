# Sanitation — requirements

**Kind:** feature
**Leads from:** kernel. **First consumer:** the Pantera's Box Lounge's restroom (downstairs), its reclaimer and **Stew**,
the lounge's steward, who keeps it, all in this build. The Terminus test fixtures are the second consumer: homes, a café
and a shop, draining to the shipped Wharfside outfall.
**Scope estimate:** about ten waves and about 49 blocking-drive steps. Packs touched: platform, generic-objects, arcana,
panterasbox-lounge, morality-commons, trade-plumbing, test-fixtures, the water pack. Shared mechanisms that change:
metabolism gains an output; the beat vocabulary gains three beats (public contract, versioned); dirt remembers who left
it (no new collection). The plan censuses each one's readers.

**Sanitation is a whole system, built tall** (the owner, 2026-12-21: *"take these systems the bar implies and build just
those pieces in full, tall builds not wide … the branch name is 'sanitation' — wouldn't that imply a whole trade staffed
with npcs like anything else we've built?"*). Every body turns what it takes in into waste. Relieving yourself is one
short act, and what matters is where the waste goes and **who keeps the place it goes**. A shared restroom is kept up
by everyone who uses it: ordinary use wears it, the inconsiderate leave it worse, and the attendant and the considerate
clean it. The moral weight of that rides **tropes** measured against **each venue's own norms**. The sink is the
technology and changes from epoch to epoch (open ground, a chamber pot, a water closet to a sewer, an arcane reclaimer).
The waste never becomes an object: it lands as **dirt** or as **liquid in a vessel**.

⭐⭐ **Built general, the restroom first** (the owner, 2026-12-21: *"yes build them general, restroom as first
consumer"*). The restroom is the first instance of six patterns a home, a business, a ship or a station share (*The
general patterns*, below). The substrate is built in its general shape; the only content using it in this build is
the restroom. The next shared kitchen, fitting room or voting booth is rows.

Seeds: [sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) §§ 1–1c (designed);
[bathroom-slate](../slates/world/bathroom-slate.md) § *The restroom guideline*, § *The drop-in room*;
[lounge-slate](../slates/world/lounge-slate.md) § *The restroom*, § *Cleanup*;
[daves-bar-slate](../slates/world/daves-bar-slate.md) § *Steward 6 — "Stew"*;
[tropes-slate](../slates/engine/tropes-slate.md) § 1a (the morality engine), N1–N7.
⚠ [sanitation-slate](../slates/trades/sanitation-slate.md) is litter, impound and salvage, and is not in this build.

Also in this build, because it owns the metabolism code (the owner, 2026-12-21): **#364** (a muted accused dies of
dehydration ~10 game-hours after a full nourish) and **#317** (a cold, shivering body burns less food than a warm one).

## What already exists

- **Metabolism** tracks satiation, hydration and endurance, toxin burdens and blood alcohol; coffee and tea carry a
  `caffeine` nutrient. It shows *hungry/thirsty* through the body's felt ladder (the `BODY` shelf row and one-line cues,
  the sleepiness pattern). It has **no output**: `vomit` is the only way anything leaves. ⚠ Three written *nevers* stand
  against this build: `metabolism.md` § *Deliberately not modeled*, `furnishing.md`'s bathroom row, and the toilet row,
  whose test asserts it does nothing.
- **Pathogens** ship as infection rows (salmonella, E. coli, perfringens, staph, botulinum, wound sepsis). Each row's
  `signature` drains hydration and adds pain; the water goes nowhere.
- **The mind** — equanimity, slowed by the body's feeds `hunger · thirst · tiredness · pain · cold · heat · filth`.
- **Cleanliness** — dirt is state by kind (`manure` is a film carrying E. coli, with an odor); hands take deposits; floors
  band *clean · marked · soiled · filthy*; a filthy floor smells and breeds pests; `sweep`, `dispose`, the midden.
  ⚠ Dirt records **no one**: nothing knows who soiled or who cleaned.
- **Washing** — bare `wash` washes your hands; `wash <garment> in basin`; `wash floor --hard`; soap cleans better.
- **Water** — the disposal conduit (Terminus's Wharfside outfall is a working one) and contamination by kind downstream;
  plumbed taps. **Drains are not modelled**, and a disposal conduit takes no load: its discharge is a constant on its row.
- **Fixtures** — the bathroom room and archetype (basin and tub real, toilet prose); the TPA booth, a one-at-a-time
  enclosure you `go booth` into and `out` of (it does not lock).
- **Employment** — seats, shifts and hourly wages ship (the bathhouse attendant is the precedent); `job apply`,
  `clock on/off`; stock counters and pars; wear (`Durable`) and `repair`.
- **Narrative** — acts, the versioned beat vocabulary (`attempt · aid · give · exchange · harm · kill · yield · spare ·
  abandon · promise · keep · break · resolve`), the trope matcher, and the `morality-commons` roster (four tropes). A
  job's contract already yields *keep* and *break*.
- **The lounge** — a warren of budded rooms around an anchor, Dave's Bar north, an office with the cistern, and the
  **mana main** its magic draws on. It has **no restroom, no cellar, no mana converter**, and **no Steward 6** (designed in
  daves-bar-slate, unbuilt). Pilot, a dog, lives there.
- **Sleep and absence** — the felt sleepiness ladder; logout as a night with a floor. ⚠ No need wakes a sleeper today,
  and no pause mechanic ships: only a dropped connection, the holodeck's parked body and a world held still freeze a
  body.
- **Disciplines** — `domestic-services` (cleaning); `plumbing` (supply pipe and lead joints, no drains).

**Therefore what is genuinely new here is:**
- a body that produces waste and feels it, and one verb to relieve yourself;
- toilets, chamber pots, a building's drain and the reclaimer made real;
- the six general patterns, with the restroom as their first consumer;
- dirt that remembers who left it, and the beats that read it;
- the restroom tropes;
- Stew and the cleaner's seat;
- supplies, and the plumber's half of wear.

The reuse ledger is in the sanitation-and-pollution slate (*Reuse ledger for the plan*).

## Goals

- **Every body that eats and drinks produces waste by its physiology.**
  - Drink more and you go more; sweat more and you go less; alcohol and coffee make you go sooner.
  - The bowel fills from what digestion leaves behind, so fiber is derived.
  - A body's size scales what it holds, and each species declares whether it does this at all.
- **A person feels the need in words**, and it weighs on the mind. They can always hold it, uncomfortably, until the
  limit.
- **Your urine tells your hydration**, to you alone.
- **A gut infection is diarrhea, and its waste carries it.** Unwashed hands pass it on to what they handle: the fecal-oral
  loop, told as a story when it makes someone sick.
- **Where the waste goes:**
  - At any toilet, relieving yourself is one quick act. Where there is none you can still go, and the consequence is
    honest.
  - A water closet flushes down its building's drain to the sewer and the river's load.
  - The lounge's toilets drain to a reclaimer that returns the water to the cistern.
- **Everywhere people stay has somewhere to go.** Every indoor place answers *where do you go here*, and a drop-in
  restroom behind a door makes the answer one row for any author.
- **A shared restroom is a commons kept up by its users.** The dirt remembers who left it, so the game knows who left it worse and who cleaned up after them. The
  restroom tropes judge the avoidable part, against the venue's own norms.
- **The lounge has a working restroom downstairs and someone whose job is keeping it.** That's Stew, in a seat a player
  can take. Supplies run down and are restocked. Toilets wear, and a plumber repairs them.
- **NPCs and animals relieve themselves by the same body.**
- **#364 and #317 are fixed.**

## Non-goals

- **The privy pit, seepage into a well, the cesspit, the night-soil trade** → the frontier
  (sanitation-and-pollution-slate § 1's table, § 3).
- **Saxonberg's Tidewater, its sewer, the Square's public convenience, the city's restrooms** → the next content build
  (saxonberg-city-slate § 8n), which also drives the place check's ceiling to zero across the launch world.
- **Market Street's toilets** — unmodelled, deliberately (§ 1c.4).
- **Stew's kitchen and pizza** → the food build (daves-bar-slate § *The kitchen*). Stew ships here as the lounge's
  steward and cleaner, his tidying round only.
- **A city sanitation department, a health inspector, the sanitary institution** → sanitation-and-pollution-slate § 6.
- **Air pollution, eutrophication, externality economics** → the same slate, §§ 2, 4, 5.
- **The drain trap** (a U-bend's water blocks sewer gas) → the plumbing slate.
- **Lactose intolerance** → the lineage slate. **Laxatives, constipation, opiates** → pharma. **Oral rehydration** →
  medical. **Urinalysis** and urine's industrial uses → medical, pharma and the trades that buy it.
- **Litter boxes, walks and housetraining** → the pets build. Pilot (a lambret, cast in no room yet) is declared
  housetrained until then: his business happens off stage.
- **The watch-mode body mark** → client work. The `BODY` shelf row carries the need in this build.
- **A pause mechanic** → absent-body-slate. A dropped occupant stays where it is (below).
- **Other content on the general patterns** — a shared kitchen, a fitting room, a voting booth, other venue norms (dress,
  noise, smoking) → each a later decision, as rows on this build's substrate.
- **Mocking the Accident** (a player asserting a slight on purpose) → the emote-instrumentation work (go-live #8, with
  the thanks emote). **Customers Only** (code reading a house rule) → its own cross-cutting build. **The Stall Hog** →
  nowhere for now.
- **A tidiness trait axis** — nowhere, deliberately: the restroom tropes write the shipped axes.
- **Graffiti in the stall** → a later expression design.
- **A queue for an occupied stall or door; a multi-occupant drop-in** — nowhere for now.
- **A law requiring businesses to provide restrooms** → the floor's to legislate; the place's answer is what it would
  read.
- **Restroom archetypes, the bathhouse, the mirror, who may use which restroom** → bathroom-slate. The kernel ships no
  access rule.

## The general patterns — built general, the restroom their first consumer

| pattern | the restroom's version | where it recurs (later, as rows) |
|---|---|---|
| **1. A shared space kept up by its users.** Its state is ordinary wear, plus what the inconsiderate leave, minus what cleaners clean; the dirt remembers who left it | the restroom; the lounge's tables (bussing) | the office kitchenette, the break-room fridge, a laundry room, the gym, a campsite, the dorm common room |
| **2. The venue's norms.** An expectation window per place, per dimension, set by its holder as a clause of its house rules, which tropes measure against *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)* | how clean a restroom should be left; staff must wash where food is served | dress codes, a library's quiet, smoking, pets, shoes off at home, a hospital ward (Semmelweis as the norm) |
| **3. A one-person lockable enclosure** | the stall | a fitting room, a shower stall, a phone booth, a voting booth, a confessional; the TPA booth moves onto it |
| **4. A drop-in room behind a door, minted per door** | the drop-in restroom | a changing room, a supply closet, coat check, a private dining room |
| **5. Every place answers where a body's need is met**, as an amenity with a vocabulary | *where do you go here* (the amenity *restroom*, the only entry) | where you sleep, where you get water, where you get warm |
| **6. Upkeep labor.** Supplies restocked from a par; fixtures that wear; a trade that repairs | paper and soap; the plumber | napkins, towels, bulbs, hinges, the handyman |

The atypical cases check that the patterns are real: a ship's head (4, no sewer), a space station's life support (the
reclaimer as a closed loop), a festival's portable toilets (1 under load), a prison cell (5 with no choice in it).

## Placement

- **The body's output, the urge, `relieve`** — kernel (platform pack), innate like `vomit`. A setting turns the whole
  thing off for a private copy.
- **Dirt's memory of who left it, the three new beats** — kernel; the beat vocabulary is public contract,
  bumped deliberately.
- **The venue's norms (pattern 2)** — kernel substrate: a holder's house rules declare expectations as typed clauses,
  naming the places they cover. Tropes read them; the engine never refuses on them. *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)*
- **The enclosure (3), the drop-in door and room (4), the amenity answer (5)** — the commons (generic-objects) on the
  shipped deferred-destination and minted-zone machinery; the amenity answer is the premises' title claim, and the
  place check a content gate over the claims. *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)*
- **Toilet, chamber pot, a building's drain** — the commons and the water pack's disposal side.
- **The reclaimer** — the arcana pack (a working priced by arcane science).
- **The restroom tropes** — `morality-commons` (the roster pack; nothing depends on it).
- **The plumber's drain work** — trade-plumbing, whose discipline grows to drains.
- **The lounge's restroom, Stew, the cleaner seat, supplies** — panterasbox-lounge.
- **Dirt and bulk rows for urine and feces** — the commons, beside `manure`.

## Collisions

- **The lounge's anchor room** gains a stair down to a **restroom level**. There is no cellar: the restroom holds three
  stalls, two basins, and the **reclaimer**, a visible fixture drawing on the lounge's mana main. Dave's Bar shares it.
- **Stew** is new: **Dave's Bar's steward**. He walks every lounge room and the restroom on his round.
- **Market Street** gains paper and soap on an existing shop's shelf; **Dave's Bar's par** gains them, so the runner job
  carries them back.
- **Dave's staff** step away to the restroom and wash up before serving: food safety, and the venue's staff norm.
- **The toilet row** stops being prose. Every bathroom-archetype place (Seznick House, the Hinkley homes) gets a working
  toilet. The Terminus fixtures' homes, café and shop get a drain to the Wharfside outfall.
- **The TPA booth** moves onto the shared enclosure (pattern 3). It does not lock; a stall does.
- **Pilot** — a lambret the lounge keeps, placed in no room yet (go-live #4 puts him in Dave's Bar); his row is declared
  housetrained.
- **The soak drives** — every long clock jump now fills bladders; drives that jump with a logged-in body meet the urge,
  the wake and the limit. The plan censuses them.
- **The prison cell** — content that waits; its toilet is a water closet like any other.

## Where you go — every place answers

Every indoor place answers *where do you go here*, inherited from its building or district:

| answer | what it is | what `relieve` does |
|---|---|---|
| **a staged restroom** | an authored room behind a restroom door (the lounge's; a home's bathroom) | you go in and use a real toilet |
| **a drop-in restroom** | a restroom door with no room authored behind it; the door **mints its own restroom** the first time someone goes through | you go in and use a real toilet, the same as staged |
| **elsewhere** | none here, one nearby (a floor's shared restroom, a city's public convenience) | it tells you where |
| **none** | nothing for the public | it says so, names the nearest elsewhere if there is one, and offers `in` and `here` |

**The restroom door** is one kind of way: a player knows it by its sign (*a door marked RESTROOM*, *WC*, *STAFF ONLY*),
the game by its kind, declared on the door. Staff-only is its lock and the house rule.

**The drop-in restroom** — one generic WC per door: a toilet, a basin, a paper holder, a light and the way `out`. It has
its own zone and **no direction**, so `out` is the only way back. One occupant at a time. It is plain enough to fit
anywhere. Its waste goes where the host place drains. It **keeps nothing**: empty, it restages clean, because nobody is
staffed to it. A staged restroom keeps its dirt, and someone keeps it.

**Where one belongs** — the recommended format (bathroom-slate § *The restroom guideline*). The **place check** requires
an answer per indoor place, even `none`; the count of places with none starts as a **ceiling at today's count** (the
owner, 2026-12-21) and the next content build drives it to zero.

| place | public | staff |
|---|---|---|
| a home or apartment | a staged bathroom | — |
| a dorm or boarding house | elsewhere: a shared restroom on the floor | — |
| a place you stay (a bar, a café, a theater, a courtroom) | a restroom: drop-in, or staged once big | the same |
| a place you pass through (a bank, a shop, a ticket window) | none, pointing at the nearest elsewhere | a drop-in behind a staff door |
| anywhere food is made | — | a basin; staff wash up (the venue's norm) |
| an urban district | the city's choice: a public convenience | — |
| the wild | the ground | — |

A city's public convenience is the elsewhere answer for every public place in its district that has none. **The
backstop**: outdoors you can always go on the ground, and anywhere `in <vessel>` and `here` still work.

## The commons and its keepers

**A shared space's state is the sum of what its users and keepers do** (pattern 1). Ordinary use wears it a little, and
that is nobody's fault (machinery, N1). What a person **avoidably** leaves is remembered on the dirt, against them: not flushing,
`relieve here` on the floor, skipping the paper, missing the bowl at the limit. What a person **cleans that they did
not dirty** is credited to them when they clean it. Both are read against **the venue's norms** (pattern 2): the holder's
house rules declare, per place, the worst state a user may leave it in, and whether staff must wash *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)*. A dive bar's restroom tolerates *marked*; the
lounge expects *clean*; anywhere food is served, staff wash.

**Stew 6 — "Stew"**, the lounge's steward ([daves-bar-slate](../slates/world/daves-bar-slate.md) § *Steward 6*): a
constructed person who holds the lounge's **cleaner seat** and walks a round:
- washes the restroom's floor and basins when they fall past the lounge's norm;
- restocks paper and soap from the bar's stock;
- busses Dave's glassware back to the bar;
- carries anything left on a floor to the **lost-and-found box** at the bar, where title says whose it is: its owner
  takes it back with the shipped `get <thing> from box`, and anyone else is told *That isn't yours.*;
- notices a worn-out toilet and tells Dave (*Stew notes the toilet is broken and tells Dave.*); he does not repair it.

**The cleaner seat** is an ordinary hourly **Dave's Bar** position, the bathhouse attendant's shape, paid from the bar's
account (the owner, 2026-12-21: Stew's work is the bar's — its glasses, its stock, its pizza in the slate). It has
**two places**: Stew holds one, a player can take the other, and **Stew stands down while a player is on shift**. A
player on shift does the same work with the same verbs. If nobody keeps the restroom, it visibly runs down: the standing
vacancy (lens 3b).

**Supplies** (pattern 6) — paper in a holder at each toilet, soap at each basin, each a stock that runs down with use and
is restocked from the bar's par. The bar's par carries paper and soap, bought on Market Street and brought back by
the runner job. `relieve --bowel` with no paper in reach leaves your hands dirtier, which is honest
and derivable. A bare `wash` uses soap when there is some in reach, anywhere (and says *, with soap*); soap
cleans better (shipped).

**Wear** (pattern 6) — a toilet wears with use. A worn toilet won't flush until repaired. `repair` with the plumbing
skill fixes it, and trade-plumbing's discipline grows to drains. Stew reports a broken toilet; he does not repair it.

## The tropes it plays — lens 4's moral reading

Seven tropes. Every trope is measured against the venue's norms, and fires only on the avoidable part. The cast, the venue and the
beats are listed for each; the writes use the shipped trait axes (no tidiness axis).

| trope | cast · venue | the incident (beats) | who knows | writes |
|---|---|---|---|---|
| **Leaving It for the Next Person** | the leaver, the next user · a shared restroom | leaving it worse than the venue's norm (*soil* past norm), found by the next user | the next user, who saw who came out | the leaver: diligence −, compassion −; the next user's regard of them − |
| **Cleaning Up After Someone Else** | the cleaner, unpaid · a shared space | *tidy* of dirt someone else left, off any shift | witnesses | generosity +; witnesses' regard + |
| **Just Doing the Job / Letting It Go** | the seat-holder · their post | the upkeep record while on shift: kept within the norm through the shift (*tidy*), or let it run past (*soil* by neglect). Not the job contract: shift rows there would close the shipped promise tropes on every shift and change digests the Standing Act pins | the employer, the regulars | diligence ±; the employer's regard ± |
| **Didn't Wash Your Hands** | the person, a witness · a restroom; staff where food is served | *soil* of your own hands, recorded when someone sees you leave the restroom unwashed | whoever was at the basins | diligence −; regard −; double for staff where the venue's norm says staff wash |
| **Typhoid Mary** | the carrier, the sick · a kitchen or bar | a pathogen from your unwashed hands, in something you served, made someone sick (*trace*) | revealed later: when the infection's symptoms begin, it is traced to the hands that carried it, and the sick person's chronicle names them (a recognition) | compassion −; renown −; the sick's regard − |
| **Covering for Someone** | the one who had an accident, a witness · anywhere | the limit (fortune, not choice) and a witness who helps clean (*tidy* of their dirt) | the two of them | compassion +; strong regard + |
| **Fouling Someone's Doorstep** | the fouler, the owner · someone else's place, a public street | `relieve here` in another's place (*harm*, shipped) | witnesses, the owner | regard −, renown −; public indecency is the locality's law |

**New beats** (the vocabulary bumps by a version): **`soil`** (a person left a place past its norm, avoidably),
**`tidy`** (a person cleaned dirt they did not leave), **`trace`** (an illness traced to the act that carried it). Each
closes in one step, at the moment the state already holds both people: the dirt remembers who left it (and whether it
was an accident), a shift keeps a tally until `clock off`, and a carried pathogen remembers its source. ⭐ **Nothing is
persisted per use** (the owner, 2026-12-21: *"is it totally necessary we persist this stuff?"*): what a person left lives
as long as the dirt does and is saved with whatever holds it; only a trope that fires writes anything lasting (the trait
record and the chronicle, both shipped). NPCs with a character (the
Cast) are characterized like players; **an Extra never is** — no trait, no regard and no telling written onto an Extra
(a role is a mask), a guard that now covers all the shipped tropes too.

## The surface

### The command sheet

| syntax | does |
|---|---|
| `relieve` | relieve yourself at a toilet in reach (the one you stand at, or in the stall you're in) |
| `relieve in <vessel>` | into a vessel you hold or stand by. The bowel needs a pot-sized, open vessel (a chamber pot, a bucket, a pail); a cup, glass or bottle takes the bladder only |
| `relieve here` | where you stand: the floor or the ground |
| `relieve --bladder` · `relieve --bowel` | only that one, with any of the above; the bare verb does whatever is due |
| `go restroom` · `out` | shipped `go`/`out`: through a restroom door, staged or drop-in, and back |
| `go stall` · `out` · `lock stall` · `unlock stall` | shipped grammar: into a free stall, lock it from inside, out |
| `wash` · `wash floor` · `wash toilet` · `wash basin` | shipped `wash`: hands, and cleaning a restroom (`--hard` scrubs) |
| `put <roll> in <holder>` · `put <soap> in <dish>` | shipped `put`: restock |
| `repair toilet` | shipped `repair`, with the plumbing skill |
| `get <thing> from box` | shipped `get`: claim your own thing from the lost-and-found box (the box lets only its owner take it) |
| `pour <pot> into <toilet>` · `pour <pot> into midden` | shipped `pour`: empty a chamber pot (into a toilet, it flushes) |
| `job apply` · `clock on` · `clock off` | shipped: take the lounge's cleaner seat and work a shift |

### How a person gets the verb

`relieve` is **innate**: every embodied, conscious person has it, as they have `vomit`. Its *where* is what is in reach.
The cleaner's work uses verbs everyone has (`wash`, `sweep`, `put`); the **seat** is what makes it a job, gotten through
the shipped `job apply`. `repair toilet` wants the plumbing skill and a tool, as `repair` does everywhere.

### The transcript

The urge, on the body's felt ladder (each line once, on the way down; the `BODY` row shows *restroom*):

```
You could use a restroom.
You really need to go.
You need to go now.
```

At a toilet, with the urine line (to you alone; *pale* above 60 % hydration, *yellow* 30–60 %, *dark* below 30 %, where
you'd read *thirsty*):

```
> relieve
You use the toilet, and flush. Your urine is pale.
That's better.
```

The lounge restroom:

```
> look
… Stairs lead down to the restroom.
> down
The restroom. Three stalls along one wall, two basins under a long mirror, and at the end a squat brass reclaimer
humming to itself.
> go stall
You step into the stall and close the door.
> lock stall
You lock the stall.
> relieve
You use the toilet, and flush. Your urine is yellow.
That's better.
> out
You unlock the stall and step out.
> wash
You wash your hands at the basin, with soap.
```

(Every bare `wash` with soap in reach adds *, with soap* to the shipped line.)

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
> out
You come out of the restroom.
```

Where you are not at a toilet:

```
> relieve
There's no restroom here. The restroom is downstairs.            (the lounge's rooms)

> relieve
There's no restroom here. The nearest is the public convenience on <street>.
`relieve in <vessel>` or `relieve here` goes anyway.             (a Terminus shop)

> relieve
The restroom's through that door.                                (beside a restroom door)

> relieve
Use a stall.                                                     (in a staged restroom, outside the stalls)
```

Refusals and empty cases:

```
> relieve
You don't need to go.

> go stall
That stall is occupied.

> go restroom
The restroom is occupied.

> relieve in cup
You fill the cup.                       (the bowel, if due, stays due)

> relieve --bowel in cup
A cup won't do for that.

> relieve in cup
The cup isn't empty.

> relieve in pot
You use the chamber pot.

> relieve in pot
The chamber pot is full.

> relieve here
You relieve yourself where you stand.

> relieve
The toilet won't flush.                 (no water, a worn toilet, or the reclaimer has no mana; the bowl keeps it)

> relieve
The toilet is full.                     (an unflushed bowl, full)

> relieve --bowel
You use the toilet, and flush. There's no paper.

(a species that declares none, or the setting off)
> relieve
You don't do that.
```

Diarrhea (a gut infection — salmonella, E. coli, perfringens or staph):

```
Your stomach cramps. You need to go now.
> relieve
You use the toilet, and flush.
…
Your stomach cramps. You need to go now.
```

The limit (no command; it happens): `You can't hold it any longer.` Your underlayer and the floor under you are soiled.
Asleep: `You wake. You need to go now.` After a night's logout, on the first beat: `You could use a restroom.`

On shift as the cleaner:

```
> clock on
<shipped clock-on line>
> wash floor
<shipped wash line>
> put roll in holder
<shipped put line>
```

Lost and found:

```
> get scarf from box
<the shipped get line>

> get scarf from box
That isn't yours.
```

A trope's telling, in the chronicle — third person over the cast's names, as every shipped trope is told, with the
place and the organism named from the incident, never hard-coded (said aloud only when it runs against the grain):

```
{{ leaver }} left {{ place }} worse than they found it, and {{ next }} went in after them.   (Leaving It for the Next Person)
{{ cleaner }} cleaned up a mess in {{ place }} that wasn't theirs.                           (Cleaning Up After Someone Else)
{{ keeper }} kept {{ place }} clean through their shift.                                    (Just Doing the Job)
{{ keeper }} let {{ place }} go on their shift.                                             (Letting It Go)
{{ person }} left {{ place }} without washing their hands, and {{ witness }} saw.           (Didn't Wash Your Hands)
The {{ organism }} that laid {{ sick }} low came from {{ carrier }}'s hands.                      (Typhoid Mary)
{{ helper }} helped {{ helped }} clean up after an accident.                                 (Covering for Someone)
{{ fouler }} fouled {{ owner }}'s home.                                                       (Fouling Someone's Doorstep)
```

### What others see

- A restroom door: *Mara goes into the restroom.* · *Mara comes out of the restroom.* Nothing from behind it.
- A stall: *Mara steps into a stall.* · *Mara steps out of a stall.* · *The toilet flushes.* Never the output.
- At a toilet in the open: *Mara uses the toilet.* · *The toilet flushes.*
- `relieve in <vessel>`: *Mara uses the chamber pot.* · `relieve here`: *Mara relieves herself.*
- The limit: *Mara can't hold it any longer.*
- An NPC: *Dave steps away.* … *Dave comes back.* (any NPC, any post)
- Stew: *Stew mops the restroom floor.* · *Stew restocks the paper.* · *Stew collects the empty glasses.* · *Stew
  carries a scarf to the lost-and-found box.* · *Stew notes the toilet is broken and tells Dave.* `look stew`: his look
  text is his slate's (daves-bar-slate § *Steward 6*), written in this build.
- **Smell** (on `smell` and as the room's air): urine as *stale urine*, feces as *a sewer*; an unflushed bowl, a full pot
  or a soiled floor smells.
- **Look**: a urine-soiled floor reads *urine-stained*; a feces-soiled one *fouled*.

### Names

- **Verb:** `relieve`.
- **The urge:** *could use a restroom · need to go · need to go now*, then *the limit*. The `BODY` row says *restroom*.
- **Things:**
  - *toilet*, *chamber pot*, *stall*;
  - *restroom door* (its sign says *RESTROOM*, *WC* or *STAFF ONLY*), *restroom*;
  - *basin*, *paper holder*, *soap dish*, *the reclaimer*, *the drain*, *lost-and-found box*.
- **Dirt:** *urine* (*urine-stained*), *feces* (*fouled*), beside *manure*. **Bulk:** *urine*, *waste*.
- **The cleaner seat:** *cleaner*. **Stew:** *Steward 6*, known as *Stew*.
- **Beats:** `soil`, `tidy`, `trace`. **Tropes:** as the table above.

### Defaults and settings

- **On by default.** One app setting turns the whole system off for a game; off, `relieve` answers *You don't do that.*
  and no body fills.
- **The limit is long**: most of a game day of ignored warnings past *need to go now*.
- **Rates derive** from intake and the one clock (about two trips in a two-hour session).
- **A venue's norms**: a place no house rule covers expects a restroom left no worse than *marked*. Whether staff must
  wash is **declared in the holder's house rules** (Dave's Bar declares it); it is not derived. A holder may relax or
  tighten either. *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)*
- **Fiber**: the undigested remainder of a food's mass. Rows that list no water read high (bread at 41 %), accepted, and
  fixed when touched.

### Costs and who may

- **Free to use.** A flush draws water from the supply. The lounge's reclaimer separates the water back into the
  cistern and unmakes only the few grams of solids, on the mana main, at a price derived under arcane science.
- **The cleaner seat** — hourly, a Dave's Bar position paid from the bar's account; anyone may apply for the second place.
- **Supplies** — from the bar's stock, on the bar's books, bought on Market Street.
- **Repair** — wants the plumbing skill; a plumber is paid by whoever hires them.
- **Who may use a toilet** — anyone who can reach it; house rules and law govern.
- **A stall or a drop-in** holds one. ~~**A dropped occupant walks out** (traverses `out`), so it never holds a stall.~~
  (retired by the owner 2026-12-23: a dropped body stays where it is; the premises deal with an occupied stall — bathroom-slate § Occupied stalls)

### What happens on its own

- **The bladder and bowel fill** as you digest, for every embodied body in time. Logged out: a night's worth at most.
  Dropped: frozen. ~~…and walked out of any stall or drop-in.~~ (retired by the owner 2026-12-23: a dropped body stays where it is; the premises deal with an occupied stall — bathroom-slate § Occupied stalls)
- **The urge speaks** as its band deepens, and **wakes a sleeper** at *need to go now*: the first need that wakes one.
- **A pressing need slows equanimity's recovery**: a new mind feed, `relief`. It is a drag from *need to go* (0.9) and
  more at *need to go now* (0.75), never a spend. The limit's soiling feeds the shipped `filth`.
- **A gut infection drives the bowel** (salmonella, E. coli, perfringens, staph): its hydration drain leaves as water by
  the bowel. Its waste carries the pathogen onto hands, floor, ground or the sewer load, and hands carrying it
  contaminate what they handle until washed.
- **The limit fires** once, past the long hold.
- **A water closet flushes** as part of `relieve` when its supply, its sink and its wear allow.
- **The reclaimer** returns water to the cistern and unmakes the solids, continuously; with no mana, the toilets won't
  flush.
- **Using a toilet** leaves a little on your hands and, over many uses, on the floor; supplies run down; toilets wear.
- **Stew's round** passes through every room in turn and does what is due.
- **An NPC on stage takes a restroom task** when its need rises, and washes up where its venue's norm says to.
- **An animal goes where it stands** when due (ground outdoors, floor indoors). A housetrained animal (Pilot) goes off
  stage.
- **Tropes close** as their beats arrive, and are told in the chronicle.

### The law's notes

No institution's law changes. Public indecency and *restrooms for customers* are a locality's law or a house rule.
Soiling another's place or person is harm on the shipped accountability record. The cleaner seat's contract is the
shipped job contract.

### The author's surface

- **A species row** declares whether its bodies produce waste, and its `mind:` feeds (`relief` joins
  `kind/hominid` and `Animal`).
- **A premises' amenity answer**, on its title claim (premises-wide, or for one place of it; inherited up the parent
  parcels): a restroom door at a place, the elsewhere it points at, or `none`. *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)*
- **A house rule's norm**: the worst state a restroom may be left in; whether staff wash — a typed clause of a
  provision in the holder's house rules, naming the place it covers. *(amended 2026-12-23, owner: norms are house rules; amenities are the premises' claim)*
- **A restroom door** row: staged (a room behind it) or drop-in (none). Its sign is its words; staff-only is its lock.
- **A toilet** row names its sink (its building's drain, a reclaimer, or none). A **place's drain**: its extent's sewer
  or a reclaimer.
- **Rows for the rest:**
  - an **enclosure** row (a stall; the TPA booth);
  - a **chamber pot** (a vessel);
  - a **reclaimer** with its mana source;
  - **supply** holders and their stock;
  - **an infection row's** `signature` saying its water leaves by the bowel;
  - **a trope** row in a roster pack.

### Who carries it

- **Players, Cast and Extras** — the body, yes.
- **Tropes characterize** players and the Cast, never an Extra.
- **The mind feed** reaches whoever has a mind.
- **Animals** — yes, where they stand. Pilot (a lambret) is housetrained.
- **Shades, constructs and any species that declares none** — no. Stew is a construct: he does not go.
- **The holodeck's parked body** — frozen.

### The examples it ships

| consumer | the story it tells | lens |
|---|---|---|
| the lounge restroom, stalls, basins, the stair | the bar restroom downstairs; occupied means wait; wash your hands | 3a, 1 |
| the reclaimer | the lounge is outside every world and has no river: it closes its water loop, a station's life support on the magic flag | 1, 5 |
| Stew and the cleaner seat | a shared space stays clean because someone's job is keeping it, and the seat is a vacancy you can take | 3b, 6 |
| supplies running out | a restroom consumes paper and soap; no paper, dirtier hands | 6, 1 |
| a worn toilet and the plumber | fixtures wear; a trade repairs them | 1, 3b |
| the restroom tropes | leaving it for the next person, cleaning up after someone, Typhoid Mary: the commons as a story | 4, 1 |
| a Terminus café's drop-in, a shop pointing at a public convenience | a restroom is one row; a city's convenience serves the street | 2, 7 |
| a Terminus home's toilet to the outfall | flush → drain → sewer → the river downstream | 1, 5 |
| a chamber pot | the oldest sink | 5 |
| salmonella's diarrhea | the fecal-oral loop | 1 |
| prunes vs milk | fiber is what you don't digest | 1 |
| the urine line | pale or dark is how people check their water | 1 |
| *breaking the seal* | alcohol and coffee are diuretics | 1, 3a |

### The screen

The `BODY` shelf row gains *restroom* when the need is at least *could use a restroom*. No other client change.

## Surface decisions

1. **One verb, `relieve`**, emptying what is due. `--bladder` and `--bowel` let a player choose (R9). *Lens 2.*
2. **The flush is part of the act**; what matters is whether the toilet can flush. *Lens 1.*
3. **`relieve` refuses with no toilet in reach and says how to go anyway**: going on the floor is a choice you name.
   *Lens 4.*
4. **The limit soils you and the floor and clears the need**, plainly. *Lens 3a, 4.*
5. **A drop-in restroom is a real minted room, never an off-stage step** (the owner). It has its own zone, no direction
   and one occupant, and it keeps nothing. *Lens 3a, 2.*
6. **The place check demands an answer, not a restroom**; it starts as a ceiling (the owner). *Lens 2.*
7. **The need is a mind feed, a drag never a spend** (the owner). *Lens 1, 4.*
8. **Fiber is derived; a gut infection's water leaves by the bowel and its waste carries the pathogen; the urine line
   is your own hydration read** (the owner). *Lens 1.*
9. **Built tall, as a staffed system** (the owner): Stew and the cleaner seat, supplies, wear and the plumber are in.
   Kitchen, Saxonberg, the frontier and institutions are out. *Lens 3b decided the seat; 6 decided supplies.*
10. **Built general, the restroom first** (the owner): six patterns, restroom content only. *Lens 2, 5.*
11. **Moral weight rides tropes against the venue's norms**, on the avoidable part only. Ordinary wear is machinery
    (N1). *Lens 4.*
12. **Three new beats (`soil`, `tidy`, `trace`)**, a versioned bump to the public contract. *Lens 4, 7.*
13. **The lounge restroom keeps its dirt and Stew keeps it**; a drop-in restarts clean because nobody is staffed to it.
    *Lens 3a.*
14. **The reclaimer reclaims**: water back to the cistern, solids unmade, priced by arcane science. Unmaking everything
    would cost about 1,200 τ a visit against a ~300 τ reserve. *Lens 1, 6.*
15. ~~**A dropped occupant walks out of the stall.** No body is moved by fiat; a stall never holds a frozen body.
    *Lens 3a.*~~ (retired by the owner 2026-12-23: a dropped body stays where it is; the premises deal with an occupied stall — bathroom-slate § Occupied stalls)
16. **The stall is a lockable enclosure on a shared base; the TPA booth stays unlocked on the same base.** *Lens 2.*
17. **Pilot is housetrained** until the pets build gives him walks. *Lens 3a.*
18. **Seven tropes, not ten.** Mocking the Accident, Customers Only and the Stall Hog need beats this build does not
    own (an asserted slight, a house rule code can read, a turned-away beat); each has a destination. *Scope: tall in
    this system, not wide into others.*
19. **The job trope reads the upkeep record on shift, not the job contract** — shift rows on the contract ledger would
    close the shipped promise tropes on every shift and change digests the Standing Act pins. *Lens 4, 7.*
20. **Dave's Bar pays the cleaner** — Stew's work is the bar's, and the bar has the account. *Lens 6.*
21. **Stew and a player share the seat**: two places; Stew stands down while a player is on shift. *Lens 3b.*
22. **A bare `wash` uses soap in reach, everywhere.** *Lens 1.*
23. **Paper and soap come from Market Street on the runner job** — the bar's existing supply chain. *Lens 6.*
24. **The lost-and-found box lets only the owner take**, with the shipped `get` (`take` is not a verb; the requirements first named it by mistake). *Lens 2.*
25. **Fouling is harm only where a person owns the place**; a public street waits for public-indecency law. *Lens 7.*
26. **No trope writes regard or a telling onto an Extra**, a guard extended over every shipped trope. *Lens 4
    (doctrine).*
27. **No new collection for upkeep.** Dirt remembers who left it; a shift keeps a transient tally; a pathogen its
    source; every trope closes in one step from that state. A row per toilet use, flush and wash would have been the
    overhead for incidents that almost never become a trope. *Lens 6 (cost), the owner.*
28. **The commons tropes are general, and fire only where a norm is declared.** Dirt anyone leaves on any shared
    surface remembers who left it, but a trope fires only against a place's declared norm for that surface; in this build
    the default norm covers restrooms only, so crumbs on a dining-room floor play nothing until an author gives that
    floor a norm. The tellings name the place and the organism from the incident. *Lens 2 (general, the owner's ruling),
    3a.*

## Lens pass

1. **Pedagogy** — the dominant skill is **sanitation judgment**: where waste goes decides who gets sick. Exercised
   through:
   - water balance (in = out; sweat the difference);
   - diuretics, and fiber as what you don't digest;
   - the fecal-oral route through hands and food (Typhoid Mary);
   - the outfall downstream;
   - the closed water loop.

   The job exercises `domestic-services` and `plumbing`. All of it is derivable. *Invariant.*
2. **Expression** — a restroom is a door row; a staffed one, a seat row; a venue's norms are data. The general patterns
   make the next shared kitchen or fitting room rows. *Grain: the restroom guideline and the default norms.*
3a. **Immersion** — the restroom downstairs, the stall door, the flush, a room that smells when nobody has cleaned it,
   Stew with a mop. Waste shows as a floor's state and a smell, never as objects or a meter.
3b. **Participation** — a public restroom soils from **other people's** use, so the cleaner's demand is real (where
   `vocations.md`'s "cleaning is texture" fails). The seat is held by Stew and takeable by a player; unfilled, the
   restroom runs down.
4. **Values** — the moral reading is **tropes** against the venue's norms (cast · venue · beats · consequence):
   - leaving it for the next person;
   - cleaning up after others;
   - the job kept or let go;
   - unwashed hands, and Typhoid Mary;
   - covering for someone's accident;
   - fouling someone's home.

   Your own squalor is yours. The kernel ships no access rule. *Invariant: the kernel holds no opinion; the roster pack
   does.*
5. **Continuity** — pot → water closet → reclaimer (→ a station's life support): the same `relieve`, a different sink.
   `wash` cleans a floor in every epoch.
6. **Economy** — consumes water, mana, soap, paper and the cleaner's hours; the lounge's operator pays; the demand
   (others' use) was there first. Fertilizer and urine trades are the frontier's.
7. **Governance** — house rules and the locality's law; fouling is harm on the shipped record; a cleaner who lets it go
   is judged by the seat's contract, appealable as any job.

## The drive

Each step: pace (`instant` · `short` · `staged`) and assertion (`player`: player verbs only; `staged`: wizard setup is
fine).

### Blocking drive

1. `instant` `player` — A fresh character in the lounge: `relieve` → *You don't need to go.*
2. `short` `player` — Drink two pints at Dave's Bar and jump an hour: *You could use a restroom.* arrives sooner than for
   a water drinker. The `BODY` row shows *restroom*.
3. `instant` `player` — In a lounge room: `relieve` → *There's no restroom here. The restroom is downstairs.*
4. `instant` `player` — The anchor room's `look` shows the stairs; `down`; `look` in the restroom's own light (stalls,
   basins, the reclaimer).
5. `instant` `player` — `relieve` outside the stalls → *Use a stall.*
6. `instant` `player` — `go stall`, `lock stall`, `relieve` → the flush and the urine line; `That's better.`; `BODY`
   clears.
7. `instant` `player` — A second character in the restroom sees the stall lines and *The toilet flushes.*, nothing else.
8. `instant` `player` — The second character's `go stall` on the occupied one → *That stall is occupied.*
9. `instant` `player` — `out`; hands dirtied (`look` shows it); `wash` at the basin, with soap, cleans them.
10. `instant` `staged` — The reclaimer returned the water to the cistern and unmade the solids; the mana main fell by
    the derived price.
11. `instant` `staged` — With the mana main empty: *The toilet won't flush.*; the bowl smells. Restored: the next flush
    clears it.
12. `instant` `staged` — Empty a stall's paper holder: `relieve --bowel` → *There's no paper.*; hands dirtier.
13. `short` `staged` — Stew's round: he restocks the paper (*Stew restocks the paper.*), mops a floor past the norm,
    busses glassware to the bar, and carries a left scarf to the lost-and-found box; `get scarf from box` returns it
    to its owner, and another player is told *That isn't yours.*
14. `instant` `player` — A player takes the cleaner seat's second place (`job apply`, `clock on`): Stew stands down;
    the player cleans a fouled floor with `wash floor` and restocks with `put`; `clock off`; Dave's Bar pays them;
    Stew resumes.
15. `instant` `staged` — Wear a toilet out: *The toilet won't flush.*; Stew passes: *Stew notes the toilet is broken and
    tells Dave.*; `repair toilet` with the plumbing skill fixes it.
16. `instant` `player` — `relieve in cup` → *You fill the cup.*; `relieve --bowel in cup` → *A cup won't do for that.*;
    a full cup → *The cup isn't empty.*
17. `instant` `player` — `relieve here` → the floor is *urine-stained*; `smell` names it; `sweep`/`wash floor` clear it.
18. `staged` `player` — A body at *need to go now* past the long hold: the limit fires once; underlayer and floor
    soiled; the room sees one line; `wash <underlayer> in basin` cleans it.
19. `instant` `player` — **Covering for Someone**: a witness to the limit washes the floor; both chronicles tell it.
20. `instant` `player` — **Leaving It for the Next Person**: leave a stall unflushed past the lounge's norm; the next
    user enters, finds it, and their regard of you falls; your chronicle tells it.
21. `instant` `player` — **Cleaning Up After Someone Else**: an off-shift player washes that floor; told for them. The
    same act by the cleaner on shift is the job, not generosity.
22. `instant` `staged` — **The venue's norm decides**: the same unflushed stall in a staged dive bar (norm *soiled*)
    plays no trope.
23. `instant` `player` — **Didn't Wash Your Hands**: Dave's staff leaving the restroom unwashed, seen at the basins,
    plays it, heavier for staff.
24. `instant` `player` — A Terminus café: `look` shows *a door marked RESTROOM*; `go restroom` enters a minted restroom
    (`look` in its own light); `relieve`, `wash`, `out`.
25. `instant` `player` — A second character's `go restroom` while the first is inside → *The restroom is occupied.*
26. `instant` `staged` — The café's flush showed up as the Wharfside outfall's load.
27. `instant` `player` — A Terminus shop with none: `relieve` names the public convenience; walk there and use it.
28. `instant` `staged` — The drop-in, left dirtied and empty, restages clean.
29. `instant` `staged` — The place check refuses a place with no answer; `none` passes; the count is at or under the
    ceiling.
30. `short` `player` — Asleep with a rising need: *You wake. You need to go now.*
31. `short` `player` — A long night's logout: *You could use a restroom.* on the first beat, no more than a night's
    worth.
32. ~~`instant` `staged` — Drop an occupant's connection inside a locked stall: they walk out; the stall is free.~~
    (retired by the owner 2026-12-23: a dropped body stays where it is; the premises deal with an occupied stall — bathroom-slate § Occupied stalls)
33. `instant` `player` — A chamber pot: `relieve in pot`; `pour pot into toilet` flushes it.
34. `instant` `player` — A Terminus home's toilet: `relieve` flushes; the outfall's load rose downstream.
35. `short` `staged` — Dave on stage with a rising need: *Dave steps away.* … *Dave comes back.*, having washed (the
    bar's norm).
36. `short` `staged` — An animal indoors soils the floor where it stands; outdoors, the ground; a housetrained one
    does not.
37. `instant` `staged` — A shade, and Stew: no urge ever; `relieve` → *You don't do that.*
38. `instant` `staged` — The setting off: no body fills; `relieve` → *You don't do that.*
39. `instant` `staged` — **#364**: mute a character and open a case against them; nourish; jump ten game hours: alive,
    hydration at the ordinary rate.
40. `short` `staged` — **#317**: a warm and a shivering body, eight game hours: the shivering body spent more satiation.
41. `short` `staged` — A body at *need to go now* recovers equanimity more slowly than after `relieve`; a shade is
    untouched.
42. `instant` `player` — Bread and prunes against milk of the same mass: the first's bowel is fuller.
43. `instant` `player` — Well watered: *pale*; staged short of water: *dark*.
44. `short` `staged` — Salmonella: *Your stomach cramps. You need to go now.*, recurring; each `relieve` drains
    hydration; hands carry salmonella.
45. `instant` `staged` — That character, unwashed, serves a drink: it carries the pathogen; washed first, it does not.
46. `short` `staged` — **Typhoid Mary**: the drink's drinker falls ill; the illness is traced; the server's chronicle
    tells it and their renown falls.
47. `instant` `staged` — The infected waste in the sewer load, and on a floor via `relieve here`, carries the pathogen.
48. `instant` `staged` — **Fouling Someone's Doorstep**: `relieve here` in another player's home is harm on the record.
49. `instant` `player` — **Restart**: everything survives as it was:
    - bladders and bowels;
    - a soiled floor and an unflushed bowl;
    - a cup of urine;
    - a stall's state;
    - supplies' stock and a toilet's wear;
    - the lost-and-found box;
    - Stew on his round;
    - who left the dirt still there, and the tropes told;
    - the café's door, leading to the same minted restroom, empty and clean.

### Soak drive

- `span` — a week of lounge play: Stew's rounds keep the restroom within its norm; with the seat left empty (Stew off
  stage), it runs down.
- `span` — a character over several sessions: the urge fits a session (about two trips) and never nags off-session.
- `span` — supplies over a week: paper and soap run down, are restocked from the bar's par, and the par is refilled by
  the runner job from Market Street.
- `span` — toilets over a month of use: wear arrives, and a repaired toilet works again.
- `span` — the Wharfside outfall's load over a game week, against the river's decay downstream.

## Acceptance criteria

**The body:**
- A player who drinks gets the urge in words; a player who drinks alcohol gets it sooner.
- A player who eats roughage goes more than one who drinks milk.
- A player sees how well watered they are when they relieve themselves.
- A player who badly needs to go steadies more slowly, and normally again once they've gone.
- A player who ignores the urge for most of a game day meets the limit once, plainly.
- The urge wakes a sleeper; a player logging in after a night wakes needing to go, never past a night's worth.

**The lounge restroom:**
- A player can relieve themselves in the lounge's restroom, in a stall that locks and that nobody else can enter while
  they're in it.
- Nobody else perceives more than a stall door and a flush.
- A player's hands are dirty after the toilet and clean after `wash`, and dirtier with no paper.
- The lounge's toilets stop flushing when the mana main runs out, and say so.

**Keeping it:**
- Stew keeps the lounge restroom within its norm, restocks it, busses glasses and fills the lost-and-found box.
- A player can take the cleaner seat beside Stew, and Dave's Bar pays them to do the same.
- A player's thing left on a lounge floor turns up in the lost-and-found box, and only they can take it back.
- A worn toilet stops flushing until a plumber repairs it.

**Tropes:**
- Leaving a restroom fouled for the next person changes how they regard you, and your chronicle says so. Cleaning up
  after someone else does the opposite.
- The same act plays a trope in a venue whose norm forbids it and none where the norm allows it.
- A cook who doesn't wash after salmonella makes someone sick through the food, and is known for it when it is traced.

**Everywhere else:**
- A player in a café sees a restroom door and finds a working restroom of one; a second player waits.
- A player in a shop with no restroom is told where the nearest one is.
- Every indoor place in every pack has an answer to *where do you go here*, or is counted under the ceiling.
- With nowhere to go, the player can still go (into a vessel, or where they stand), and it shows and smells.
- A Terminus house's toilet shows up downstream as the river's load.
- Dave steps away and washes up.
- An animal soils the floor it stands on; a housetrained one doesn't.
- A shade and Stew never need to go.

**The bugs:**
- A muted, accused character does not die of thirst after a full nourish.
- A shivering body burns more food than a warm one.

**Everything above survives a restart.**

## Cross-references

- [sanitation-and-pollution-slate](../slates/trades/sanitation-and-pollution-slate.md) §§ 1–1c, the reuse ledger
- [bathroom-slate](../slates/world/bathroom-slate.md) § *The restroom guideline*, § *The drop-in room*
- [lounge-slate](../slates/world/lounge-slate.md) § *The restroom*, § *Cleanup*
- [daves-bar-slate](../slates/world/daves-bar-slate.md) § *Steward 6 — "Stew"*
- [tropes-slate](../slates/engine/tropes-slate.md) § 1a, N1–N7; [narrative.md](../subsystems/narrative.md)
- [absent-body-slate](../slates/engine/absent-body-slate.md)
- [metabolism.md](../subsystems/metabolism.md), [mind.md](../subsystems/mind.md), [cleanliness.md](../subsystems/cleanliness.md),
  [spoilage.md](../subsystems/spoilage.md), [watershed.md](../subsystems/watershed.md),
  [water-supply.md](../subsystems/water-supply.md), [furnishing.md](../subsystems/furnishing.md),
  [employment.md](../subsystems/employment.md), [exertion.md](../subsystems/exertion.md), [sleep.md](../subsystems/sleep.md),
  [arcane-science.md](../arcane-science.md), [design-lenses.md](../design-lenses.md) § 4
