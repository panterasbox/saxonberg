# Bathroom slate — presence without function

> **Maturity:** partial · the restroom guideline designed; the archetype set, mirror and bathhouse sketched (2026-12-21)

> **Status: PARTIAL** — the bathroom ROOM shipped as one of furnishing's
> four archetypes (`/goods/furniture/place/room/bathroom` + the `bathroom`
> capability archetype: toilet prose · basin real water · tub a real
> affordance — [furnishing.md § The LOD
> ladder](../../subsystems/furnishing.md)); the substrates it rides
> (bulk, Sealable/Lockable, thermal, belief/recognition) all shipped.
> Nothing else here has.
> **Left:** the washing/cleanliness state · the mirror self-recognition
> read · the interior lock as a consequence · the closed restroom
> archetype set + district skins · the Detail / Fixture / Venue rungs ·
> the bathhouse venue · water-as-utility metering (⚠ watershed made
> domestic metering a non-goal) · the frontier water gradient (pump ·
> well · bucket) · the legacy segregation conventions
> **Size:** a build

**Captured 2026-08-01** from a design conversation. The governing
observation is prior art's unanimous lesson, named here **the toilet
paradox**: in games, the *presence of the room* carries all the
immersion and the *function of waste* carries none of it (Fallout
drinks from its sinks, immersive sims hide in the stalls, Animal
Crossing furnishes toilets — nobody excretes; the one franchise that
simulates bladders is the one that feels like a tamagotchi).

## Doctrine

- ⚠ **Superseded** (2026-10-20, made real 2026-12-12 — [sanitation-and-pollution-slate](../trades/sanitation-and-pollution-slate.md)
  § 1, § 1a): **every body produces waste**, and a toilet becomes a real fixture. The line below is history.
- **No waste** — shipped as decided: the toilet is prose-LOD and
  composes no capability mixin
  ([furnishing.md § The LOD ladder](../../subsystems/furnishing.md)).
- **Bathrooms exist anyway**, because they earn their rooms four
  ways, each hooked to a shipped system (below).

## The four functions

1. **Water** — a tap is a bulk-substrate fixture (fill / pour /
   drink, all shipped). Honest cost: the tap draws on the venue's
   water **utility** (diegetic money, per the stewardship slate's
   utilities line) — hydration free-to-cheap for patrons, a real
   line on the building's books.
2. **Washing [DECIDED: yes, as state]** — wetness's indoor cousin.
   **Enabling, never a decay meter** (wanna, not hafta: washing
   opens doors; filth never nags). The seams that make it worth
   having: **medical hygiene** (the medic vertical — "wash your
   hands" being real; *nurses will like that*), scent/trace and the
   stealth systems (rinsing the gallery-flood shift off), food
   service.
   ⭐ *(2026-09-18)* **Soap** is the consumable that makes this state
   reachable — the chandler's second product,
   [rendering-slate § 8](../trades/rendering-slate.md); the **bathhouse** rides
   hospitality as a venue archetype, next door to the gym archetype the
   nutrition & fitness build ships.
3. **The mirror** — "how do others see me right now" is a real
   query the belief/recognition substrate can answer, pointed at
   yourself. Checking a disguise in a mirror is honest mechanics in
   perfect flavor.
4. **Privacy** — a small lockable room (Sealable/Lockable shipped):
   changing, stashing, hiding, the quiet conversation. The
   immersive-sim lesson: the bathroom is secretly a gameplay room.

## ⭐⭐⭐ The restroom guideline — where one goes, and what form (2026-12-12) **[DECIDED — the owner: *"yes write it up"*]**

The owner: *"We need to decide what our guidelines are for restrooms in content … it feels weird to make a bank or something
that's like 1 room for the whole bank, and then 1 room for the restroom. But if the bank is like 5 rooms and 1 of them is
the restroom then it doesn't feel so off. I dunno, it's up to every content author in the end, but I feel like we should
have some recommended format to try to encourage continuity between areas."* Waste is real
([sanitation-and-pollution-slate](../trades/sanitation-and-pollution-slate.md) § 1a–1c), so the LOD ladder below — written
when it was not — needs this on top: a restroom that is only a sentence cannot be used. **A recommended format — the
grain, not a rule**; an author may depart from it.

**1. Whether a place has one follows from how long people stay** — what decides it in life (a bank has no public restroom
because nobody stays; a bar does). At 4.25× a body goes about twice a session ([pace-slate](../engine/pace-slate.md) § 5a):

- **places you pass through** — a bank branch, a shop counter, a ticket window: **none for the public**;
- **places you stay** — a bar, a café, a theater, the lounge, a courtroom you sit in all afternoon: **yes**;
- **workplaces** — a staff restroom (staff stay all shift);
- **anywhere food is made or served** — **a basin for the staff** (food safety — the fecal-oral lesson, § 1c);
- **homes** — always: most business happens at home (the bathroom archetype ships);
- **the wild** — your business.

**2. Its form follows the building's size:**

| the place | the restroom |
|---|---|
| a small place you stay in (a café, a small bar) | **a WC closet** — one lockable, one-person enclosure off the room, placed as a prop (the TPA booth's pattern — fast-travel-slate § *The TPA console*): a door at the back, not a whole room |
| a bigger place or a crowd (the lounge, a courthouse, the prison, an office) | **a restroom room** with stalls and basins |
| a district | **a public convenience** — the city's (3) |
| a home | its bathroom |

**3. Public conveniences are civic infrastructure, and that is a lesson** — civic infrastructure *redistributes a private
capability* ([design-lenses.md](../../design-lenses.md) § 7): a city that builds public restrooms lets everyone relieve
themselves; a city that does not gets *customers only* signs, alleys used as toilets, soiled streets and disease. A city
**may** build them per district — the floor's to legislate — and the consequences of not are honest.

**4. The alpha:**
- **the lounge and Dave's Bar** — the downstairs restroom serves both (lounge-slate § *The restroom*);
- **Market Street** — shops you pass through: none (its sewer is unmodeled anyway);
- **Saxonberg** — a **WC closet** in the Buttonwood (a café); **staff restrooms** at the Post, the Studios and the
  watch-house; **a restroom** in the Courthouse; **bathrooms** in Residence Row's homes; **none** at the Central Bank; and
  **one public convenience on the Square** — the city's own choice ([saxonberg-city-slate](./saxonberg-city-slate.md));
- **the prison** — the cell's toilet ([prison-slate](../society/prison-slate.md) § 0i).

Who may use which restroom stays **the localities' to legislate** (§ *The bathroom debate*, below) — the kernel ships no
access rule.

## ⭐⭐ The drop-in room — a door that mints its own room (2026-12-21) **[DECIDED — the owner]**

The owner: *"I dont really like moving players to null deliberately … why not just mint them a restroom … it needs to be
generic enough to fit anywhere and we probably have to reject multi-occupancy for now. … we'll want to repeat this
pattern again with other archetypes. … every restroom its own zone because we can't derive directionality … if you want
a restroom built into your zone with directionality then make your own, this is just supposed to be some general
purpose drop in."*

A **drop-in room** is a door with no room authored behind it; the door mints one generic room of its archetype, per door,
in its own zone with no direction (`out` is the only way back), one occupant at a time, keeping nothing. The restroom is
the first (the sanitation build). ⭐ **The pattern repeats** — a changing room, a supply closet — each archetype its own
decision.

## ⭐⭐ Occupied stalls — the premises deal with it (2026-12-23) **[DECIDED — the owner]**

The sanitation build shipped a `Vacating` protocol: a dropped connection inside a stall or a drop-in walked its body
out. The owner deleted it in review (MR !918, plan D140): *"feels like a hack but it's the worst kind of hack because its
dressed up as a real pattern we should follow and it's totally not, it's an antipattern if anything … in real life
whoever manages the premises unlocks the door and either uses force or calls the authorities."*

A dropped body stays where it stands — in a stall or a drop-in as anywhere else. An occupied stall is a problem for
people, not for code:

- **(a) The house's key opens its own stalls.** A premises keyholder — the staff — can unlock a stall's latch from
  outside. Keys and locks already ship ([boundary.md § Locks & keys](../../subsystems/boundary.md)); what is left is the
  stall latch honoring the house's key (today it opens only from the inside face, sanitation D58).
- **(b) Removing a person is the constabulary's** — `mod eject`
  ([moderation.md](../../subsystems/moderation.md)), a seat acting under law with its record and its reversal rate;
  never code moving a body.
- **(c) A player may choose what their body does on a drop** — stay, step out, go home. That is the long-term answer,
  and it is a player setting, not a place's rule (→ [absent-body-slate](../engine/absent-body-slate.md)).

Lenses that decided it: **3b participation** — the premises keeper is a role, and the economy has a keeper-shaped
hole a rule would have filled; **7 governance** — the keeper acts on their own premises, and removing a person is an
office with a named criterion and an appeal; **2 creative expression** — the player chooses what their own body does.
⭐ The same three answers serve a **connected camper**: someone awake in a stall all night is unlocked by the house or
ejected by the constabulary, and no drop-only rule could ever have reached them.

## The LOD ladder [DECIDED]

| Rung | What ships | Where |
|---|---|---|
| **Detail** | a prose detail ("a washroom door behind the counter"), not enterable | ⚠ *was* the default for 1–2 room venues — now a **WC closet** where people stay (§ *The restroom guideline*) |
| **Fixture** | a washstand/tap in the room | venues where the function matters but a room doesn't (aid post, kitchen) |
| **Room** | a real restroom, cloned from the archetype set | gridded buildings |
| **Venue** | **the bathhouse** — a social institution and a real business (attendant, employment, services, regulars) | one per city says more than four hundred closets |

## The water-tech gradient [DECIDED]

**Municipal taps downtown; pumps and wells at the frontier.** City
venues meter water as a utility; frontier water is free but
effortful (the pump, the well, the bucket — vessels and bulk carry
it). The gradient makes the bathhouse *matter* more the further out
you are, and gives the frontier its honest texture.

## The archetype set — deferred to its own design session

Restrooms will be a **small closed set of cloned archetypes**
(house pattern: like the Material library — curated, small), and
because every restroom in the world will be one of these few rooms,
**the archetypes must be genuinely cool** — disproportionate craft
in disproportionately reused rooms. **[USER: "that's going to be a
rich design session" — deliberately NOT designed in this slate.]**
Candidate roster to seed that session, nothing more: the public
restroom, the washroom, the privy/outhouse, the bathhouse chamber.
District/register skins on top of the closed set.

## The bathroom debate — a designed obstacle course for the legislature

**(User, 2026-08-01: bathrooms should *force* "the bathroom
debate.")** The laboratory thesis pointed at its sharpest real-world
target — and the design forces the debate without pre-answering it:

- **Kernel neutrality is the forcing function.** The engine ships
  NO facility-access rule — nothing gendered, nothing
  species-gated, nothing hardcoded. Room access is what it already
  is: locality law over the existing access machinery. Any rule
  that exists must have been *made* — by someone, through process,
  on the record, appealable. The legislature inherits no answer;
  it can legislate one, delegate one, or own the silence.
- **Body diversity makes it material; the allegory doctrine makes
  it survivable.** Species and body plans make facility design an
  *honest* material question (fixtures built for one plan genuinely
  don't serve another) — and per the species-as-race-allegory
  doctrine (defamiliarized, anti-essentialist), the staged debate
  runs over fictional categories no real player IS. The structure
  of the argument — who was this built for, who decides, what does
  "separate" cost — is fully experienced; no real person's identity
  is the chip on the table.
- **The provocation is legacy content.** The world ships with
  inherited conventions nobody voted for: the old bathhouse's
  traditional segregated sides, facilities obviously built for one
  body plan, a new species with no convention at all. The debate
  starts because the world already contains unexamined answers —
  exactly like ours did.
- **The federalism layer is part of the course.** Municipal law
  (localities differ; Tiebout sorting) vs. a floor-level right (an
  amendment-library candidate)? *Which layer decides* is half the
  pedagogy.

**The rail (standing, from the prison slate's guardrail):** the
in-fiction debate is legitimate governance content; real-conduct
harassment of real players is meta, always, and never wears the
debate as a costume.

## Open questions (for the archetype session / requirements)

1. **Cleanliness representation** — what exactly the washing state
   is (a band? a trace/scent clear? per-body-part?) and which
   systems read it first (medical hygiene seems the launch
   consumer).
2. **Hot water** — a bath wants heated water, and the thermal
   substrate is shipped: the bathhouse furnace is a real furnace.
   Whether hot/cold matters mechanically (comfort? treatment?) or
   is archetype flavor.
3. **Bathhouse placement** — Terminus authors one (the incumbent
   city's texture); Saxonberg deliberately doesn't (the committee's
   call, per the unfurnished-capital doctrine).
4. **Mirror mechanics** — the exact read surface (self-directed
   recognition describe) and whether it's the mirror fixture's
   affordance or a general verb the mirror merely flavors.
5. **The legacy conventions to ship** — which inherited
   segregation conventions the launch content carries (the
   bathhouse sides; the one-body-plan facilities), chosen so the
   debate is inevitable but no configuration reads as our
   endorsement. The archetype session should design these
   deliberately.
