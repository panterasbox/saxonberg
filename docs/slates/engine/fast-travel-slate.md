# Fast-travel slate (working doc)

> **Maturity:** designed · 2026-12-09 (§ The TPA's words decided 12-03; its board, `tpa register` and registration by arrival are the first-hour build's)

> **Status: PARTIAL** — v1 shipped (network · credential · on-demand
> travel), and the TPA reform (2026-09-02) added fares and a gate `status`
> derived from supply → [fasttravel.md](../../subsystems/fasttravel.md)
> **Left:** wayfinding (published schedules + route maps as Readables — the
> `scheduled`/`cycle` advance modes and the Terminus hub shipped) · terminals
> that WEAR · the maintenance round the self-governing Authority now owes ·
> disruption events / rerouting / sabotage (beyond a cut or closed line) ·
> ⭐ **mana priced by the supply's owner, a flat network fee, whole-zorkmid parts** (§ *Whose mana*,
> 2026-11-29 — replaces the supply-derived rate) ·
> cross-restart credential durability (no body section here — the design is
> fasttravel.md § Credential caveat (v1))
> ⭐ **2026-11-17 direction** (§ *Carriers, tickets and mass*, at the end): carriers lease gates,
> the bearer ticket and the starting ticket, mass-and-container pricing, "walk first" as one
> carrier's policy, precision only off the network.
> **Size:** a wave

Working slate for **fast travel** — the *Eternal City Teleport Authority*
network (the *Eternal City* naming is historical — the pack is
realm-neutral `/system/tpa`). Teleport-based transit across the world, distinct from the
**locomotion** subsystem (physical room-to-room movement). The lounge-
exit and home-routing (char-gen/onboarding) ride this.

The load-bearing decisions:

1–4 — the directed network of public terminals · public infrastructure with
   the last mile on foot · scan-to-register · the implant + card credential —
   shipped → [fasttravel.md](../../subsystems/fasttravel.md) § The network
   model, § The two halves, § Unlock = scan-to-register.

5. **Living infrastructure (intent now, loop later).** Terminals/routes
   are **stateful, designed to be disruptable** (breakdowns, maintenance,
   delays, congestion, sabotage). The *seam* exists; the maintenance/
   disruption **loop is a later wave** — it's the fun, not the v1.

See also:

- [docs/slates/onboarding-slate.md](../client/onboarding-slate.md) /
  [docs/subsystems/char-gen.md](../../subsystems/char-gen.md) — the **lounge
  terminal** + dorm-lobby home-routing ride this network; the lounge-exit
  is the first/simplest terminal use.
- [docs/slates/augmentation-slate.md](./augmentation-slate.md) — the
  **credential as an implant module** (a travel augment); cards as the
  alternative.
- [docs/subsystems/spatial.md](../../subsystems/spatial.md) /
  [zone.md](../../subsystems/zone.md) — terminals are locations; teleport
  is the existing mechanism the travel act reuses.
- [docs/subsystems/locomotion.md](../../subsystems/locomotion.md) —
  **distinct**: locomotion is physical movement; fast travel is
  network teleport. The last-mile walk uses locomotion.
- [time.md](../../subsystems/time.md) — drives
  **scheduled** terminals (later mode).
- [docs/subsystems/messaging.md](../../subsystems/messaging.md) /
  [message-rendering-slate.md](../client/message-rendering-slate.md) /
  language — published **schedules + route maps** are Readables; a route
  map is a layout/diagram (later).
- [docs/slates/access-slate.md](../platform/access-slate.md) — the credential
  authorizes travel; some terminals/routes may be gated.
- [docs/design-philosophy.md](../../design-philosophy.md) — liberal diegesis
  (the Authority, scan-to-register, living infrastructure).

---

## Principle

1–4 shipped (above).
5. **Built to be living infrastructure** — dynamic seam now, disruption
   loop later.

---

## Why teleport (and why it's magic)

Why teleport and not a train → graduated to
[fasttravel.md](../../subsystems/fasttravel.md) § Why teleport, and not a
train.

So the network's *reach is the un-genre thesis made navigable*: the
departures board lists places that have no business on the same map, and
that incongruity is exactly the "you're in for anything" promise in
concrete, walkable form. The route map is a content surface for it (see
the EU staging Stop) — most stops mundane, a few impossible, the lines
running *out* past the edge of any one reality.

*Naming note superseded* — the pack is realm-neutral `/system/tpa`,
content-named the Teleport Authority (fasttravel.md intro); "Eternal" is
the EU slate's question alone.

---

## The model

Shipped → [fasttravel.md](../../subsystems/fasttravel.md) § The two halves,
§ The network model, § Targeting and the departures board, § The verbs,
§ Timetable & advance policy (the `scheduled` / `cycle` advance modes
shipped as mechanism; no shipped row authors one yet).

---

## The lounge tie

*Superseded by the code* — the lounge terminal is `both`, comped, and routes
to the Terminus arrival gate; the born-with floor (lounge · Terminus · the
crossroads) replaces state-routing, and home is a walk from campus, not a
dorm-lobby terminal → fasttravel.md § Unlock = scan-to-register (born-with
floor), § Terminus; residence.md.

---

## What it reuses vs reveals

**Reveals (deferred subsystems / seams):**
1. ~~**Economy / currency / fees** — v1 is free/comped.~~ *Superseded*: fares,
   the network fee, the arrival surcharge and the mana charge shipped →
   fasttravel.md § The transit-fare economy.
2. **Object condition / maintenance / repair** *(later loop).* The
   living-infrastructure dynamism (breakdowns, maintenance, disruption,
   sabotage) is a stateful-device + repair pattern — a later wave. The
   *seam* (terminals/routes are stateful) exists now; the loop doesn't.
3. **Scheduled mode + published schedules/route-maps/hubs** — the bus-
   station style + wayfinding content; later (ties world-clock +
   Readables + the onboarding signs).

---

## Open questions / forks (mostly settled)

All six settled and shipped — 1 both (a `TravelCard` + the born-with
`CredentialWalletUpdate`: fasttravel.md § The two halves) · 2 scan-to-register
(§ Unlock) · 3 fees: *deferred* was overtaken — fares shipped (§ The
transit-fare economy) · 4 the seam shipped and `status` now DERIVES from
supply; only wear + the round remain (§ Seams & deferred surface) · 5
on-demand shipped, and the `scheduled`/`cycle` modes as mechanism
(§ Timetable & advance policy) · 6 per-terminal `directionality` content
(§ The two halves; Terminus is the first to use `arrival`).

---

## Build order

**Wave 1 — the minimal network + the lounge.** Shipped → fasttravel.md.

**Wave 2 — scheduled mode + wayfinding.** Scheduled terminals (world-
clock); published schedules + route maps (Readables); transport hubs.

**Wave 3+ — living infrastructure.** The condition/maintenance/disruption
loop (breakdowns, repair, delays, rerouting, sabotage); the Authority as
a faction/maintainer. **(Economy/fees land whenever that subsystem does.)**

---

## What this slate does NOT cover

- **Locomotion** (physical movement) — a separate subsystem; the last-
  mile walk uses it.
- ~~**The economy** — fees are a deferred hook; v1 is free/comped.~~ Fares
  shipped (fasttravel.md § The transit-fare economy).
- **The maintenance/disruption *loop*** — later; the stateful seam is here.
- **Char-gen / onboarding** — they *consume* the lounge/lobby terminals;
  defined in their slates.
- **The author/housing content** — the dorm/lobby are content; this just
  places terminals in public nodes.

## ⭐⭐⭐ Carriers, tickets and mass — a direction, not decisions **[LEAN; owner direction 2026-11-17]**

Talked through with the owner while designing the walk from the lounge to the campus (the TPA
station is on that path; [university-avenue-slate](../world/university-avenue-slate.md)). The owner:
*"Now's the time to fuck with shit before there's a real network riding on any of it,"* and *"we
can revisit any of it."*

### The lens: who holds which extent

The owner: power is exactly what write access to an extent gives you. *"Some extents control the
network and some control just the individual nodes, and then there's other shared content. How
it's all divvied up determines what parties control what interests in the entire experience and
can do things like set rates or issue tickets."*

What ships already has two interests: **the network** (the Authority, self-governing over the TPA
pack's own extent, taking a network fee) and **the node** (the business operating each departure
terminal fixture, taking the rest of the fare; for Terminus, the city).

The direction maps onto how air travel actually splits:

| layer | who holds the extent | what writing to it lets them do |
|---|---|---|
| **the fabric**: the physics of teleporting, its workings, mana | the arcana system | what any teleport costs; which workings exist |
| **the station**: a terminal building | **the place** (Terminus holds its station; the lounge its terminal) | lease gates, set the station's rules, collect rent |
| **a carrier**: usually a corpo | the carrier's own extent | its gates' equipment, routes, timetables, fares, tickets, whether it takes cargo |
| **the Authority** | the TPA's own extent | open: standards and a common board above the carriers, or one carrier among several (the public line) |

### Carriers

- **A departure gate is a carrier's gate.** Each carrier runs its own timetable, so the hub feels
  busy because carriers compete. The owner likes *"one terminal for arrivals, and then different
  departure gates each running their own schedule of departures … it makes the thing feel busy, like
  a real passenger hub."*
- **A dark gate is unleased.** A gate coming back into service because a carrier moved in, or a
  new destination was built, is a world event; keep at least one dark.
- **Regional and interdimensional carriers are route sets:** a regional line runs inside a realm;
  an interdimensional line connects realms through the lounge, where every realm connects. This is a
  business and content distinction, **not** a physical one: the aether is everywhere and crosses
  every boundary (it carries comms), unless an author deliberately shuts it off in a bounded space.
- **Cargo is a carrier's decision.** Freight carriers lease the wharf cargo terminal's gates
  ([logistics-slate § Cargo through terminals](../trades/logistics-slate.md)).
- ⭐ **"Walk first, then ride" becomes one carrier's policy, not a law of the network.** The public
  line keeps it (you register a place by going there). Another carrier sells tickets to places
  you've never been; another carries only members, or the invited.

### The ticket — a bearer token, not a credential

> **Partly shipped (first-hour !821):** the paper ticket for one named trip (`TravelTicket`), sold by whoever serves a
> ticket window (`TicketWindow`; Terminus's office, Tootie's seat), taken at boarding only when the stop is not already
> on the rider's pass, and recording the stop on arrival. A ticket covers one passenger on the meter, whoever holds it.
> **Not built:** the intake's bootstrap ticket and any NPC handing one out (the attach point is `FastTravel.sellTicket`'s
> tail — minting without the settlement is a second, gated door there), carriers other than the TPA, and mass pricing.

- **A new kind of thing:** a printed paper ticket (the paper system ships) for one named trip,
  **consumed by the carrier at boarding**. No registration, no wallet. The torn ticket stub already
  in the crossing's gutter is what's left of one.
- **⭐ Bootstrap every new character with one:** intake hands you a ticket from the lounge to
  Terminus, the operator's welcome, on whichever carrier runs that route. You arrive by ticket, the
  way first trips work for everyone.
- **A first trip registers the place** for carriers whose policy is walk-first, so a ticket buys an
  introduction to a place, never ongoing access.
- **Money versus experience.** The owner: *"I'd prefer the big content unlocks in this game come
  from experiences and not just money."* Money buys tickets from carriers that sell them;
  **experiences get you onto the others**: a members-only carrier, a guild's own line, an invitation
  from a resident (letters of introduction, visas), a class trip, a job posted abroad. The most
  interesting places can be the ones a ticket can't reach. Entry to Saxonberg, the capital, is its
  extent holder's policy.

### Mass, not height and not distance

- **⛔ Height climbed is out.** The shipped cost (mass × gravity × height climbed) is physically
  true under the postulate but tiny, makes a downhill hop free, and ignores what matters; the owner
  calls it nonsense. (arcane-science.md carries a revision note.)
- **⛔ Distance is out.** Latitude and longitude mean something only on one world, and nothing in
  the models measures how far each thing is from every other thing.
- **⭐ Mass is the cost.** *"Passenger travel is pretty cheap but freight goes up with mass. And
  maybe you pay for how much shit you're carrying too, or even by the type of containers you have,
  like your carry-ons on a plane."*
  - a passenger fare covers a person plus a **personal allowance** (the carry-on);
  - past the allowance you pay **by weight and by container class** (a crate, a pallet, a container:
    the unit loads), each its own rate;
  - freight goes through cargo carriers.
- **The story, if wanted:** the more matter moved, the more the working must hold in place.
- **A mass-based cost doesn't depend on which world you're on**, so interdimensional travel can use
  the same working: a point for unifying on one fabric. Unifying is the lean, not a requirement.
- **The money and mana arrangement stays as shipped** (the fare to the carrier; mana from the
  terminal's own supply or the traveller's, by the traveller's choice). It is complicated, and open
  to revisiting.

### The network is reliable; precision is for casting

The terminal is effectively the caster, which is why the network is predictable. The owner does not
want to touch the network's reliability. Precision belongs to ad-hoc casting
([spellbook-slate § Precision](./spellbook-slate.md)).

### Open

0. ⭐ **The headquarters is in Saxonberg** (2026-11-18,
   [saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8a) — the network's window, whichever
   way open 1 goes.
1. **What becomes of the Authority:** the public carrier that keeps walk-first, or a standards body
   above the carriers.
2. **Who runs the lounge's routes:** the operator's own carrier (the lounge is the operator's brand),
   or an interdimensional corpo leasing its terminal.
3. **Gate leases:** what a station charges, and who may lease.
4. **The container classes and their rates.**
5. **The starting ticket's issuer** and what it says on it. ⭐ *For the demo (2026-11-29): Dave, by hand,
   when he takes you on as a runner — the ticket to Eternal City* ([eternal-city-slate](../world/eternal-city-slate.md)
   § 6f–6g). Lounge → Terminus at intake remains the long-term shape.


## ⭐⭐ Whose mana, and what a ride costs (2026-11-29) **[DECIDED — the owner]**

Held in the Eternal City design ([eternal-city-slate](../world/eternal-city-slate.md)), when the
lounge's terminal came to draw on the bar cellar's free node
([daves-bar-slate](../world/daves-bar-slate.md) § *Demand at the bar*). Ruled in two passes the same
day; ⚠ **the second reverses the first's point 3** (*"pay the TPA or find another supply … the
economics of it aren't a factor"*), on the owner's second look: *"since locating the TPA terminals
themselves is where the real authority and power lies, then whoever gets power to them should set the
rate."* Rulings — *"yes to all four, network fee 0"*:

1. **A ride's mana is set by the route alone** — how a terminal is fed never changes how much a ride
   takes.
2. ⭐ **Mana is priced by whoever owns the supply, at the rate they post, and paid to them.** The TPA
   posts its own batteries' rate; the owner of any other battery or line posts theirs — *"maybe the TPA
   usually charges 1z but for a particular terminal the mana supplier is charging 5z and gouging you."*
   **Your own mana is free.** There is no market rate: each owner says what theirs costs, zero
   included.
3. **The TPA's flat network fee** — per route, independent of mana, 0 allowed — and the shipped
   **arrival surcharge** stays the destination's. Three parts, each with one owner; the board shows one
   total with the breakdown (*Market Street · 6z (mana 5z · Hesk's line · network 1z)*), so gouging is
   visible and the polity can regulate it later (lens 7).
4. **Posted parts are whole zorkmids, rounded up; a free part stays free** — the house convention
   since money is stored in hundredths ([currency-slate](../society/currency-slate.md) § *The
   hundredth*).
5. **The balance is the route's τ against a reserve** (the shipped bands: 80 · 120 · 180 τ, refilling
   in ~75–89 game minutes). At ~100 τ a hop a non-caster must pay, a low-band caster cannot cover it,
   and a mid or high caster can but arrives empty — so 1z is worth paying, and a gouging supplier makes
   a reserve worth spending. *"none of this works if the mana costs are so trivial that the player
   always pays them itself."* The route's τ is the dial.
6. **Physics is not economics** — a ride drawn through the bar's line still comes out of the node's one
   rate, the same that runs the fridge.

**The demo's prices:** Dave posts **0** for his line, so the hop out of the lounge costs nothing; the
TPA's batteries charge about **1z per 100 τ**; the network fee is **0**. The hop back from Eternal City
is about 1z. Prices sit at *1z ≈ $1, and nothing costs less than a buck* — today's shipped fares
(*Gate A → crossroads 15 + 2*) are on the old scale and are re-priced with the content.

⚠ **Against the shipped reform** ([fasttravel.md](../../subsystems/fasttravel.md)): the route `fee`
(split to the TPA as `networkFee`) and the destination `surcharge` ship and stay. What changes: the
mana charge's rate is **posted by the supply's owner** rather than derived from the supply mode
(`manaRatePerTau()`: the line 0.002, cells 0.01 per τ, *"neither number was chosen"*), and it is
**paid to that owner** rather than to the departure operator; a supply (bay cell, main, contact) carries
its owner. AC13's *two gates, two prices* survives in a new form — by who supplies, at their price.
Code work, unscheduled.

## ⭐⭐ The TPA's words, and knowing a trip's needs before you go (2026-12-03) **[DECIDED — the owner]**

Raised writing the first-hour guide (`guide:getting-around`). The owner: *"I dont really care for the 'register' verb it
feels very unintuitive. register what? like until you get denied you wouldn't even know you need a credential … we
dont want people finding about this for the first time when they're denied we want them to know what trips require what
and plan for it."*

1. **`teleport` stays one verb — the act** (one verb per act; the `scry` precedent). A network, a spell or a wand is a
   means behind the same word, each resolving the destination its own way.
2. ⭐ **The Teleport Authority's transactions are subcommands of its noun, `tpa`** (the owner: *"whats wrong with
   'tpa'"* — it names the institution, as `house`, `job` and `mod` do; *terminal* names only a machine):
   - **`tpa`** — standing at a terminal: its departures board (what bare `teleport` reads today moves here — the board
     is the Authority's);
   - **`tpa register`** — the on-foot case: an explicit act at the machine writes this stop onto your pass (replaces the
     bare `register`, which said nothing about what was registered).
3. ⭐ **Arriving by the network registers the stop** — the owner: arriving on foot and being registered *"didn't feel
   right … but if you're arriving via TPA travel then thats better."* You engaged the terminal to get there.
4. ⭐ **The board shows what each trip needs, before you go** — for every stop: **the fare**, **whether you can go**
   (registered ✓ · not yet ✗ — reach it once, on foot or by another route), and **anything else it needs** (a pass, a
   carrier). Planning a trip is reading the board; nobody learns a requirement by being refused. `route` shows the same
   for any hop in a plan.
5. **The born-with floor stands** (the lounge, the city's arrival terminal, the paid starter destination), so a fresh
   player can get out and home.
6. **A go-live build item** — the guide's page 4 is written against this.

> **Shipped — the first-hour build (!821, 2026-12-11).** 1, 2, 4 and 5 as decided: `tpa` is the board (each stop's whole
> fare, its parts — gate · network · arrival · mana — and ✓ / ✓ ticket / ✗ with the reason in words), `tpa register`
> replaces `register` (which is gone, no alias), bare `teleport` says *Teleport where?*. ⚠ 3 shipped **through the
> ticket** (owner, 12-10: *"we wanted tickets for this"*): arriving **on a ticket** records the stop; a pass ride cannot
> reach a stop the pass does not have, so arriving by the network otherwise records nothing new. See
> `docs/subsystems/fasttravel.md` § *The board, the quote and the ticket*. **Still open:** `route` showing a TPA hop's
> needs (`FastTravel.quoteRide` is the read to call); a read-ahead for a channeled ride (whether the traveller can fuel
> it is decided only by trying); the fare reform's three parts and the supply owner's mana (§ *Whose mana* — the board
> shows today's four); `procure card` folding under `tpa` at the ticket window (then `TicketClerk` affords nothing and
> goes).

## ⭐⭐ The TPA console — what a terminal looks like, and the jump (2026-12-11; corrected 2026-12-12) **[DECIDED — the owner: *"this works, its gonna need a build"*]**

Designed room by room for Market Street ([eternal-city-slate](../world/eternal-city-slate.md) § Rooms). The owner:
*"the terminal is usually very modest in its placement. a terminal at a crossroads just on the corner of the street would
be common. we don't need every terminal encased in some grand structure like the TPA terminal in Terminus. I actually
imagine the standard is more like a small closet or kiosk, private but very modest and meant to blend into its
surroundings like infoboards at a zoo or aquarium."* Look: steampunk and art deco (*"very bioshocky to me"*) in a
timeless-noir city — the look borrowed, the specifics ours; styling, not steam power (it runs on mana and the street's
power).

⭐ **Correction (the owner, 2026-12-12): *"it's a console, and sometimes we put it in an ExitableVessel, but it's always
a console."*** The first write-up made *the booth* the terminal. The terminal is **the console**, always; a booth is an
optional enclosure some places put around one.

1. **The terminal is always the console** — street furniture on a corner, in a square, in a room, painted to match its
   place. Terminus's university-district hub is the grand exception, not the rule. A new terminal anywhere is one row in
   a place's props (lens 2 — no room carved, no exits wired).
2. **The console.** A waist-high cabinet of brass riveted to green enamel, the
   Authority's mark (a stylized gate inside a ring) in its grille; a **glass tube** on top is the status lamp (the
   shipped readiness — steady when ready, dimmer in the amber band, dark below the arming floor); a **needle gauge** for
   the gate's charge; a **small screen** behind glass (the board); a **brass lever** — you pull to go; the cells live in
   its base (its hum answers `listen`). A **brass plate** in the floor beside it marks where to stand.
3. **Sometimes in a booth** — a place that wants privacy encloses its console in a small booth, an `ExitableVessel`
   placed as a prop (the coach is the precedent; sandbox's public-booth rule, *"a phone booth, not a claim"*, the same
   word): you `go booth`; inside has air, a seal (its folding door), an authored volume, ribbed glass that hides who is
   inside. **The enclosure is the place's choice; the console in it is the same console.** Market Street's corner
   and Saxonberg's Square enclose theirs (eternal-city-slate § Rooms, saxonberg-city-slate § 8l); the lounge's one
   console stands free in its commons and handles arrivals and departures both (location.md § *Where the terminal stands*).
4. **The TPA's jump always looks the same** — its signature — while every other teleport in the game (spells, items) is
   its author's to describe. Plain, because it is read dozens of times a session (the owner: *"dont get too flowery
   here"*):
   - you: *The console chimes.* — then the new place, as any move;
   - watching someone leave: *Sasha pulls the lever at the TPA console. It chimes, and she's gone.* (in a booth: *Sasha
     steps into the TPA booth. The console chimes.*);
   - watching someone arrive: *The TPA console chimes, and Sasha is standing beside it.* (in a booth: *The console in the
     TPA booth chimes, and Sasha steps out.*)
   - **taught once:** a character's first jump ever gets the full line — *You pull the lever. Something in the cabinet
     hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.* — and never again.
5. **In a booth, one at a time — the booth enforces its own house rule** (a freestanding console needs none: nobody
   stands *in* a console, so nothing fills up) (the House Rules Act: the owner's premises, the owner's
   rule; the machine is the staff, as Dave is the bar's — there is no clerk work, so no clerk):
   - **after arriving**, an occupant who stays is asked to step out, then shown out after a short wait: *The console
     chimes twice and the door folds open.*;
   - **an inbound traveler takes priority** — an idle occupant is shown out first, so an arrival never fails;
   - **a repeat blocker goes on the Authority's list** (Dave's machinery) and the booths refuse them for a while —
     appealable;
   - **harassment** (following someone to block them) is conduct — `report`, the Constabulary;
   - ⚠ **violence is not privileged**: removal is the owner's and its staff's (Harm Act 3.6), so a player who drags a
     loiterer out commits a harm the record reads as a crime.
6. **For the plan to confirm:** a rider arrives **at the console** — in its place's room for a freestanding one, inside
   the booth for an enclosed one; the seat/arrival path must work with a vessel host as well as a room or the lounge's
   warren. The board label is authored where the console sits in a vessel (a vessel has no address); a booth is fixed in
   place (a vessel's on-move weather reset never fires).

## ⭐⭐ Ticket agencies — who may issue tickets to where (2026-12-12) **[DECIDED — the owner: *"automatic, they keep it, write it up"*]**

The owner, on who reaches Saxonberg in the alpha: *"I dunno if I want people going to Saxonberg yet that aren't mods. I
do think the TPA may want some more specialized bylaws for certain members of certain institutions or offices that get
special treatment on its lines. I hesitate to make it too complicated, I feel like ticketing solves most of this without
making the terminals too big of a deal … the TPA should issue them authority to make tickets to Saxonberg or something."*

1. **The TPA appoints agents.** An **agency** is a grant held on the TPA Authority: *this organization may issue
   tickets to this stop, to these people.* A transit authority's ticket agents (a travel agent, an employer's
   commuter-pass office) are the real model. It is data on the Authority — the handle pattern
   ([api-normalization-slate](../tech-debt/api-normalization-slate.md) § The handle audit) — and nothing is
   special-cased in a console.
2. **The console asks one question, unchanged:** does this rider hold a ticket for that stop, or a registration? Who may
   *issue* tickets is the TPA's record. A newcomer sees a stop on the board they cannot reach yet — honest, and a little
   enticing.
3. **The alpha's two agencies:**

   | agent | issues tickets to | to whom | how |
   |---|---|---|---|
   | **Dave's Bar** | Market Street | its runners | **by hand** — Dave, in person: *"On the house. Don't get lost."* ([eternal-city-slate](../world/eternal-city-slate.md) § 6f item 4, § 6g) — now an agency, not a special case |
   | **the Moderators' Guild** | **Saxonberg** | its members | **automatically, on joining** (the owner: *"automatic"*) — the guild is not a bar, and joining the moderators needs no ritual |

4. **A first trip registers the stop for good** (the shipped rule — the ticket buys an introduction, never ongoing
   access). **A mod who leaves the guild keeps Saxonberg** (the owner: *"they keep it"*); undoing a registration would
   be a new mechanic for little gain.
5. **Saxonberg is not on anyone's starting list.** The born-with floor stays the lounge alone
   ([fasttravel.md](../../subsystems/fasttravel.md) § *Unlock = scan-to-register*); in the alpha only moderators reach
   the capital. (Rejected the same day: Saxonberg on everyone's floor as *a citizen's right to reach the seat of
   government*.) More stops and more agents are more grants on the same record — the *specialized bylaws* the owner
   named, without making the terminals a bigger deal.
6. **For the plan:** the shipped `TicketWindow`/`TravelTicket` (first-hour !821) is the issuing surface a hand agency
   uses (§ *The ticket*); an automatic agency mints on the guild's join through the same gated door
   (`FastTravel.sellTicket`'s tail, the slate's noted attach point).
