# Sanitation & pollution slate — what bodies and fires leave behind, and who pays for it

> **Maturity:** §§ 1–1c designed (the build's seed, 2026-12-21) · §§ 2–6 sketched

> **Status: PARTIAL** — §§ 1–1c SHIPPED in the sanitation build (!918, 2026-12-23): the body's output for every body, `relieve`, the water closet and its sinks (sewer, reclaimer, midden), the commons and its tropes → [sanitation.md](../../subsystems/sanitation.md). Left: §§ 2–6 below (privy and cesspit, night soil, air pollution, the externality economics).
> *(was: UNBUILT —* designed at high level 2026-10-20 with the owner, out of the gap
> walk (*"connected to our plumbing stuff and also stewardship stuff"*). A **gathering
> slate**: much is designed elsewhere, mapped in § 0, and this slate owns what nobody
> does. ⚠ **No excretion model exists** — metabolism has no output — so the sanitation
> story has had no source.
> **Left:** bodily waste for every body, and its sinks (the privy that fouls the well) ·
> air pollution — the zoning slate's emission model, smog, acid rain · the night-soil
> loop · the externality economics (nuisance, Coase, Pigou, the cap) · the sanitary
> institution · the nutrient's destination (eutrophication)
> **Size:** a build

## 0. The map — what exists, and where

| piece | where | state |
|---|---|---|
| ⭐ **water pollution** — contamination **by kind** (`organic` decays downstream, `persistent` never does, `sediment`, `nutrient` accumulates), as a **concentration** (a dry month is a dirty month), *"the map is the argument"* (an outfall above an intake), no sensory tell, the counterplay ladder (move the intake, boil, pay for treatment) | [watershed.md](../../subsystems/watershed.md) | ✅ ships |
| the sewer as the reversed conduit; the water closet; Snow's cholera; the Great Stink | [running-water-slate](./running-water-slate.md) | slated |
| ⭐ **nuisance as measurable** — *"'is this a nuisance at my house' is a query, not an opinion"*; *Euclid v. Ambler*; the certified instrument as a zoning mechanic; **the emission model over `signalAt`** | [zoning-slate](../society/zoning-slate.md) | designed; the emission model unbuilt |
| dirt as state; the midden and heap; soot in the flue; dust in the air; pests from debris | [cleanliness.md](../../subsystems/cleanliness.md) | ✅ ships |
| waste's route to destruction; ⭐ **the dump** | [waste-slate](./waste-slate.md) | slated |
| contagion, hygiene, density's price | [disease-slate](../engine/disease-slate.md) | partial |
| the smoke ordinance; the Alkali Act | [potash](./potash-slate.md), [chemical-works](./chemical-works-slate.md) | slated |
| *"where the nitrate goes is a civics build's (D18)"* | [soil.md](../../subsystems/soil.md) | the loss leg ships |

**This slate owns** bodily waste, air pollution, the night-soil loop, the externality
economics, the sanitary institution and the nutrient's destination. Water pollution stays
watershed's, waste's route the waste slate's, contagion the disease slate's, and
**privacy** is its own conversation (next).

## 1. ⭐⭐⭐ Every body produces waste **[DECIDED — option b, the owner]**

The owner reopened the call that players do not (NPCs could): *"most games don't make you
poo but some do. ONI does and that's actually been where a lot of our design comes from."*
Without human waste, cholera, the cesspit, the night-soil men, the Great Stink and Snow's
pump have no source; in *Oxygen Not Included* colonists foul the floor without an
outhouse, and germs and polluted ground follow — much of why its base-building matters.

Three options were weighed: **a.** NPCs only; **b.** every body produces it, the
meaningful decisions are infrastructure and place; **c.** a full need on a timer. **b is
decided** — lens 1 needs the source, lens 3a wants bodies to be bodies, and stewardship's
engagement rule rejects c (*never a chore on a timer*).

- **Metabolism produces waste** for every body.
- **Relieving is a simple, felt act** — urgency through
  [wellbeing](../engine/wellbeing-slate.md)'s discomfort channel; never punishing.
- ⚠ **Tone** — at the limit the body will not wait and you go where you are: honest, and
  plain, never humiliating. Its handling belongs to the **privacy** conversation.
- ⭐ **What matters is where it goes** — each sink's consequence derived:

| sink | consequence |
|---|---|
| **the privy pit** | fills, and **seeps into groundwater** — ⭐ **a privy near a well fouls the well**, the classic rural epidemic, through the [irrigation slate](./irrigation-slate.md)'s groundwater law |
| **the cesspit** | emptied by the **night-soil man** and sold to farms (§ 3) |
| **the water closet** | to the sewer, to the outfall — the reversed conduit, shipping |
| **the open ground** | fouls water and spreads disease |

The meaningful decisions are a **settlement's** — build privies, pay the night-soil man,
lay the sewer — the decisions ONI makes interesting.

### 1a. ⭐⭐⭐ Made real, before the alpha (2026-12-12) **[DECIDED — the owner]**

The owner: *"I wanna have this talk now and I think it should be done before the alpha ideally"* — *"without it there's
some things that don't make sense pedagogically"* — and: *"we need answers to answering your metabolism no matter how
you engage with the game."*

**The body — derivable.** Metabolism already tracks intake (the digestion buffer, hydration —
[metabolism.md](../../subsystems/metabolism.md)); waste falls out of it: **the bladder fills from what you drink** less
what you sweat and breathe off (drink more, go more; a hot day, less); **the bowel from what food leaves undigested**, by
mass. ⭐ **Alcohol and coffee are diuretics** — *breaking the seal* at Dave's Bar is true physiology. A species declares
its habit as it does for sleep (a ghoul, a shade declare none); body mass scales capacity.

**How often — the one clock.** On the world clock at **4.25×** ([pace-slate](../engine/pace-slate.md) § 5a) an honest
body fits a session — about one meal and a couple of trips in two hours — with no second clock and no fudged
physiology.

**The urge, felt in words, never a meter** — *you could use a restroom* → *you really need to go* → *you need to go
now* — then **the limit**, where the body will not wait (§ 1's tone: honest, plain, never humiliating). ⚠ *Lean:* set the
limit long at alpha (most of a game day of ignored warnings) — the alpha has no laundry
([textiles-slate](./textiles-slate.md) § *Nudity, undergarments*). An urge past its threshold **wakes a logged-in
sleeper**, as other needs do; you wake, honestly.

**The morning.** A logout is a night: at most a night's worth accrues and the floor holds, so **you wake needing to go**,
as you wake hungry — the owner's morning routine. Nothing happens while you are away; a pause freezes it
([absent-body-slate](../engine/absent-body-slate.md) § *Three ways to be in the game*).

**What regulates wanting to go and not being able to** — never a refusal from the engine:
1. **the body** — you can always hold it, uncomfortably, to the limit;
2. **the fixture** — a stall holds one and locks; **occupied means you wait** (a real queue on a busy night); a paused
   body never holds one;
3. **the place's law and house rules** — the engine never forbids going on a floor (code never legislates culture); the
   consequence does: the floor soiled (cleanliness ships), the house rule (*restrooms for customers*) and its staff, the
   city's law (public indecency);
4. **your situation** — restrained, in custody, aboard a vessel with no head; the act takes a few seconds, so mid-fight you
   are exposed while you go.

**Fights — no special rule** (the owner: *"if you're going into a long fight you should probably try and go beforehand,
that's just good business"*): the body does not wait because you are busy. (A rule that needs never escalate in an
encounter was proposed and declined.)

**Privacy and the SFW narrator** ([textiles-slate](./textiles-slate.md) § *Nudity, undergarments* item 2): in a
restroom the stall door is the privacy — the room sees *"Mara steps into a stall"*; nothing is narrated beyond *"uses the
toilet"*, never the output. In the open the room sees one plain line; doing it **at** someone is conduct (the harm
principle). Smell is honest and plain — an uncleaned restroom smells.

**The use cases:**

| how you are engaged | the answer |
|---|---|
| playing | the urge in words; going is one quick act at any toilet |
| asleep in-game | the urge wakes you |
| logged out | a night's worth at most; you wake needing to go |
| dropped, idle, paused | frozen (absent-body-slate § *Three ways*) |
| in a fight | no exemption — go beforehand |
| watching a stream (watch mode) | honest; shown quietly (a status icon, never a line over the video) — get up at the break |
| in prison | the cell's toilet ([prison-slate](../society/prison-slate.md) § 0i) |
| in the holodeck | ⚠ for the plan: the parked field body frozen, as a pause |
| a guest | honest, like anyone |
| a long voyage | a ship needs a **head** — content |
| another species | the species' declared habit |
| NPCs | option b — every body: an on-stage NPC deliberates a restroom task, as it does sleep (the bartender steps away); off stage is out of time |

**Where it goes at alpha** — every toilet a **water closet to a sewer** (Saxonberg, Market Street, the prison; the
lounge through its cellar plumbing). The privy, the cesspit and the night-soil trade come with the frontier (§ 3).
**The lounge's restroom** — stairs from the anchor room (the owner: *"I kind of want it up/down stairs from the anchor
room"*) — **downstairs** (ruled), beside the cellar's plumbing (cistern, mana converter), a few lockable stalls serving the
whole lounge ([lounge-slate](../world/lounge-slate.md)).

### 1b. ⭐⭐ What waste IS, and where it lands (2026-12-12) **[DECIDED — the owner: *"yes allow it, write it up"*]**

The owner: *"Do animals shit and what happens when they do. Is it any different than players/characters? Does it spawn
feces and can you pee into a cup? … Remember here that people will fill rooms with shit if we let them. Maybe we're okay
with that, we just need to think about the content we're designing on its own terms."*

**The precedent already ships** ([cleanliness.md](../../subsystems/cleanliness.md)): **`manure` is a dirt kind** — a
film, *dung-spattered*, carrying **E. coli**, with an **odor** — not an object; the **byre fouls by head × days**; and the
cleanup chain is real — sweep the floor into a **heap** (muck), `dispose` into a **midden**, which becomes **compost**
(a bulk material), which feeds the soil's **nitrogen and organic matter** ([soil.md](../../subsystems/soil.md); the
law pack's nitrogen-cycle row).

### Lens pass
1. **Pedagogy** — water balance; **fecal-oral disease** (E. coli already rides manure); the nitrogen cycle; Snow's
   pump; **urinalysis** (a sample says something true). Dominant: sanitation judgment — where waste goes decides who
   gets sick.
2. **Expression** — no new item kinds: dirt rows, bulk materials, fixtures. Constant: physiology and matter. Variable:
   a place's facilities (water closet, privy, chamber pot, litter box) — the author's.
3a. **Immersion** — waste shows as dirt already does: the floor's state and a smell, never a pile of objects; the
   narrator plain ([textiles-slate](./textiles-slate.md) § *Nudity* item 2).
3b. **Participation** — the night-soil man, the mucker, the dog walker, the restroom attendant, the plumber, a city's
   sanitation department.
4. **Values** — squalor in your own space is yours (soft limits); fouling another's is harm; smell and a soiled floor are
   the signals, never a meter.
5. **Continuity** — chamber pot and privy → cesspit → water closet and sewer → treatment plant: the same act, a
   different sink.
6. **Economy** — fertilizer (night soil to farms, the byre's muck to compost); ⭐ urine was an industrial input — fullers
   bought it, tanners used it, saltpeter came from it (Vespasian's urine tax, *pecunia non olet*); consumes water and
   labor; the demand existed first.
7. **Governance** — fouling another's place or person is harm on the shipped harm-consent ledger
   ([accountability.md](../../subsystems/accountability.md)), under house rules and a city's public-health law;
   appealable.

### Rulings
1. **Animals produce waste, as the byre already shows** — every animal body deposits where it stands: outdoors the
   ground takes it as fertility, indoors the floor is soiled with manure. A pet uses a **litter box** or a **walk**;
   **housetraining** is a pet behavior grown from the bond ([pets.md](../../subsystems/pets.md)). Off-stage animals are
   out of time. *Lens 1.*
2. **People by the same mechanism; the difference is the sink** — a person chooses a fixture; an animal goes where it is,
   unless trained. *Lens 1.*
3. ⭐ **No discrete feces objects, ever.** Waste lands two ways: **as the floor's dirt** (a feces kind beside manure —
   swept into a heap, disposed into a midden) or **as bulk in a vessel** (a toilet bowl to the sewer, a privy pit, a
   chamber pot, a litter tray). Matter is conserved and collectable — night soil can be sold — and nothing spawns items.
   *Lenses 1, 2.*
4. **You can pee into a cup** — urine is a bulk liquid any vessel holds, with real chemistry: analyzable (urinalysis,
   through `analyze`), it smells, and drinking it is honest and a bad idea. Its industrial uses (fulling, tanning,
   saltpeter) are content for later. *Lens 1.*
5. **Filling a room is bounded by physiology** — you produce only what you ate and drank, a few hundred grams a day — and a
   floor's soiling is a **band**, never a count of objects. Past it, a filthy floor **smells**, breeds **pests**
   (cleanliness derives them), and **spreads disease**. Throwing a cup of urine at someone soils them — harm.
6. ⭐ **Your own room's squalor is allowed** (the owner: *"yes allow it"*) — soft limits; the consequences answer it: smell,
   pests and disease, which reach neighbors through the air and the water, and in time public-health law.

### 1c. ⭐⭐ Working restrooms and sewers at alpha (2026-12-12) **[DECIDED — the owner]**

**The sewer half-ships** ([watershed.md](../../subsystems/watershed.md) § *A sewer is the same object reversed*): a
`Conduit` carries water between an **extent** and a **reach**; **disposal is supply reversed** — from the extent, outfalling
into the river — and the outfall is real: **contamination by kind** downstream (organic decays with distance, nutrient
accumulates; *an outfall above an intake* is a fact about terrain nobody wrote). Nothing inside an extent is modelled —
*coverage is legal, connection is physical* — and a tap already knows whether it is on the main
([water-supply.md](../../subsystems/water-supply.md), `PlumbedMixin`).

1. **A water closet is mostly wiring** — using it puts the waste, as bulk, into the bowl (§ 1b); **flushing** draws from the
   supply and carries the load down the **extent's sewer** to its outfall, into the shipped contamination model. **No sewer,
   no water closet** — that place needs a privy or a cesspit (the frontier, § 1).
2. ⭐ **The lounge: an arcane reclaimer** (the owner: *"reclaimer for the lounge"*) — the lounge is outside every world, so
   it has no river to drain to. A reclaimer in the cellar **unmakes waste on the cellar's mana**, priced as any working is
   ([arcane-science.md](../../arcane-science.md) — conservation holds globally; the price to be derived under its rules). The
   lounge already runs its water and lights on mana; its disposal is the one magical system of the place outside
   everything.
3. ⭐ **Saxonberg: the Tidewater** (the owner: *"author a river for saxonberg"*, *"the Tidewater"*) — a broad **tidal**
   river along the city's west edge, where the Potomac runs past the Mall (the shipped water models tides; the Potomac at
   DC is tidal). **The city's intake is upstream** (a supply conduit to Saxonberg's extent — the taps, the prison's basin);
   **the sewer's outfall is downstream** (a disposal conduit). Put the outfall above the intake and the city would sicken
   itself — Snow's lesson, kept by laying it out right. **The prison is on the city's sewer.** Content only: a watercourse
   row with a couple of reaches, the intake and the outfall as named conduits, and **an embankment room** on the west
   edge — a stone quay above the water ([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8n).
4. **Market Street — unmodelled for now** (the owner: *"leave market street unmodeled for now"*): it is in Eternal City, a
   different world, so it cannot drain to the Tidewater; its toilets drain out of the world until Eternal City has a river
   of its own.

**The restroom, as a room** (the lounge's, downstairs — [lounge-slate](../world/lounge-slate.md) § *The restroom*):
- **stalls** — each a small lockable space with a water closet; occupied means you wait; a paused body never holds one;
- ⭐ **basins — washing your hands is the fecal-oral lesson.** Using the toilet leaves a little on your hands (cleanliness
  models hand deposits; E. coli rides them); washing it off is the lesson, and it matters most for anyone serving food —
  Dave's staff washing up is food safety, not flavor;
- **it soils over time** like any floor and fixture; Steward 6's tidying round covers it (lounge-slate § *Cleanup*).

## Reuse ledger for the plan (2026-12-21 — bodies and sanitation requirements)

Every concept the build needs, and what already does it. Each row is one the plan must account for.

| the build needs | already does it | reuse or generalize |
|---|---|---|
| waste from intake | `MetabolicMixin`'s digestion buffer + hydration (`lib/metabolism/Metabolic.ts`) | **extend**: an output side on the same buffer; no second body clock |
| the urge, felt in words | `FeltLadder` + the `BODY` shelf row (`lib/exertion/Exerting.ts` `bodyState`/`noteBodyState`, sleepiness's ladder) | **reuse**: a fourth band set on the same ladder |
| the urge waking a sleeper | sleep's wake rule for needs (`sleep.md`) | reuse |
| a logout accrues a night at most; the pause freezes | absent-body's three ways, sleep's logout-as-a-night | reuse |
| a species' habit | the species row's sleep habit (`race.md`) | **generalize** the same declaration |
| waste as floor dirt / hand dirt | `CleanlinessApi` `soil(kind, …)` + dirt-kind rows (`manure` carries E. coli, odor) | reuse: two new dirt rows, no new mechanism |
| waste as liquid in a vessel | bulk materials + `Vessel` | reuse: two bulk material rows |
| the stall | `TpaBooth` (`Singleton(Fixture(Sealable(ExitableVessel)))`, tpa pack) | ⚠ **generalize**: a stall is the same enclosure with no console; it cannot live in the tpa pack. The plan decides whether the enclosure moves to the commons |
| the flush and the drain | `Conduit` disposal side (`watershed.md`), `PlumbedMixin` (`water-supply.md`) | **extend**: a building drain is a service run reversed |
| the reclaimer | `ManaPowered` (arcana `lib/`), the lounge cellar's mana converter | reuse |
| an NPC's restroom task | sleep's NPC night task (`behavior.md` `TaskKind`) | reuse |
| an animal fouling where it stands | the byre's fouling by head × days (`cleanliness.md`) | **generalize** from byre to any animal body |
| washing hands, garments | `wash` (bare = hands), `WashController` | reuse, unchanged |
| empty a pot | `pour` | reuse, unchanged |
| soiling another is harm | `accountability_events` | reuse |

## 2. ⭐⭐ Air pollution **[DECIDED]**

Water carries contamination; the air carries nothing yet. This is the
[zoning slate](../society/zoning-slate.md)'s unbuilt **emission model over `signalAt`**:

- **Every burner emits** — smoke and soot from the flue (ships) spread and settle: ⭐ **soot
  on the washing on the line** (cleanliness deposits from the air); the city's smoke and
  lamps washing out the stars.
- **Sulfur dioxide** from coal — ⭐ **acid rain eats limestone and marble**
  ([masonry](./masonry-and-concrete-slate.md)).
- ⭐ **The inversion** — cold air trapped under warm holds smoke at ground level; the London
  smog of December 1952 killed about four thousand people in a week (later estimates run
  far higher) and produced the **Clean Air Act (1956)**. Derivable if
  [weather](../../subsystems/weather.md)'s temperatures can describe an inversion.
- **Air carries no kind of its own** at first — smoke, soot and sulfur, each read by the
  senses that can (smell ships) and by instruments.

## 3. ⭐⭐ The night-soil loop **[DECIDED]**

- **Night soil returned nitrogen and phosphorus to farms** — the cesspit's contents,
  carted by night and sold: **someone's income**, closing human waste back to
  [soil](../../subsystems/soil.md)'s reserves.
- ⭐ **The sewer broke the loop** — flushing it to the river ended the return, which is part
  of why farming turned to guano and then synthetic fertilizer. A real, derivable story
  about where nutrients go.

## 4. The nutrient's destination — eutrophication **[DECIDED]**

Soil's open D18: nitrate leached from fields and sewage in still water feed algae, starve
the water of oxygen, and kill fish — landing on [fishing](../../subsystems/fishing.md)'s
habitat fit. It closes a seam two shipped systems left open.

## 5. ⭐⭐⭐ The economics of an externality **[DECIDED — lens 6, lens 7]**

The settlement model: waste is honest *"only as an externality — a spill that already costs
somebody."* Three real answers, each a polity's choice and each a lesson:

- **Nuisance law** — the neighbor sues; the measurable reading is the evidence (zoning).
- ⭐ **Coase** — with clear rights and cheap bargaining, the polluter and the neighbor reach
  the efficient result **whoever holds the right**: a counterintuitive economics lesson,
  playable between players.
- ⭐ **Pigou** — the polity **taxes the emission**, priced from measurement; or a **cap with
  tradeable permits** — the zoning slate's *"cap at the boundary"*.

## 6. The sanitary institution **[DECIDED — lens 7]**

Chadwick's *Report on the Sanitary Condition of the Labouring Population* (1842) led to the
**Public Health Act (1848)** — the **medical officer of health** and the **sanitary
inspector**: the three-layer measurement pattern (the engine measures, an institution
certifies, a polity imposes) applied to public health. Beside it, the Alkali Act (1863),
the Clean Air Act (1956), and *Rylands v Fletcher*'s strict liability
([flooding-slate](../engine/flooding-slate.md)).

## 7. The lens pass (2026-10-20)

1. **Pedagogy** — ⭐ the **fecal-oral route**, and **hands as a vector** (Semmelweis, 1847:
   doctors washing their hands cut maternity deaths sharply — the wash ships; spoilage's
   contamination is event-seeded, so dirty hands carrying pathogens is a contact event);
   dilution and its limit (organic decays, persistent does not — shipped); the nutrient
   loop and the sewer that broke it; eutrophication; smoke, sulfur, acid rain, the
   inversion; externality economics.
2. **Expression** — a town's sanitation is its character (Rejection's open drains,
   Terminus's sewers); the privy's design (pit, earth closet — dry earth sprinkled over —
   water closet); ordinances as a polity's authored law.
3. **Immersion** — ⭐ **a town smells of its sanitation**, derived from what is there (the
   cesspits, the tannery, the river) — the Great Stink becomes a reading; the night-soil
   cart at night; soot-blackened stone. **Participation** — the night-soil man, the dustman,
   the scavenger, the sewer worker (the Victorian **tosher**, searching sewers for lost
   coins), the sanitary inspector, the medical officer; the nuisance suit; Coase bargaining
   between players; ⭐ the polity fouling upstream on purpose (Rejection already does), or
   cutting the sewer budget.
4. **Values** — dignity and privacy; ⭐ **who lives downwind and downstream** — the LULU
   usually sits beside the poor (environmental justice); the sewer's cost against its lives
   saved; the warm coal fire against clean air.
5. **Continuity** — privy and cesspit → earth closet → water closet and sewer → treatment
   works; smoke → ⭐ **smokeless fuel** (London's smokeless zones burned **coke**, which the
   retort ships) → gas → electric. The same acts; **the consequence moves** — from your
   yard, to the river, to the plant.
6. **Economy** — night soil as a sold fertilizer; the cesspit-emptying fee; the sewer as
   public works (Bazalgette — the [markets](../society/markets-slate.md) faucet); the dump's fee and
   scavengers; treatment as capital; pollution taxes as revenue; permits as tradeable
   assets.
7. **Governance** — nuisance suits with measurable evidence; the Public Health Act; the
   Clean Air Act; the Alkali Act; *Rylands*; Coase against Pigou as the polity's choice;
   who pays for the sewer (rates); where the LULU is sited.

## 8. Open

1. **The excretion model** — its rate on metabolism, and the urgency band on wellbeing.
2. **The limit** — what happens when the body will not wait (tone; privacy's conversation).
3. **The air field** — how emission spreads over `signalAt`, and whether an inversion is
   derivable from weather.
4. **Seepage** — a privy's load reaching an aquifer, and how far.
5. **Permits** — a document kind, or rows on a polity's ordinance.
